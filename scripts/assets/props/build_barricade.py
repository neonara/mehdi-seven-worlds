"""PROP_Barricade: a hastily built, breakable wooden roadblock. Original work, CC0.

  blender -b --factory-startup --disable-autoexec --python scripts/assets/props/build_barricade.py \\
      [-- public/assets/props/PROP_Barricade.glb]

Two posts hammered into the ground (the left one leaning), five weathered planks
nailed across them, two diagonal braces, rusted nail heads, splinters, moss on the
lower planks and a torn strip of dark cloth caught on a nail.

Conventions (the game relies on them): metres, glTF Y-up, standing on y = 0, centred on
x = 0 and z = 0, wide face towards +Z (Blender -Y), width along X. Root node `Barricade`;
children `plank_1`..`plank_5` (bottom to top), `post_L`, `post_R`, `brace_1`, `brace_2`
and `cloth`. Every part is its own mesh whose node origin is at the part's own centre and
whose node has no rotation (the tilt is baked into the vertices), so the game can show the
intact barricade and then fling the planks away by moving their nodes.

Every texel is painted here (no shipped texture is used): one 1024 base-colour atlas, one
packed 1024 metallic-roughness atlas, two glTF materials (timber, cloth).
"""
import math
import os
import random
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.abspath(args[0] if args else 'public/assets/props/PROP_Barricade.glb')
WORK = os.path.join(os.environ.get('BARRICADE_WORK', '/tmp'), 'barricade_tex')
os.makedirs(WORK, exist_ok=True)
random.seed(7)
RNG = np.random.default_rng(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
TAU = math.tau
SIZE = 1024

# --- Atlas layout (rows are top-down; the top of a band is the top of the part) --------------
BANDS = {
    'plank_1': (0, 128), 'plank_2': (128, 256), 'plank_3': (256, 384), 'plank_4': (384, 512), 'plank_5': (512, 640),
    'post_L': (640, 720), 'post_R': (720, 800), 'brace': (800, 864),
}
MISC = (864, 1024)                       # 160 rows of 160 px tiles
TILES = {'endgrain': 0, 'fresh': 160, 'iron': 320, 'cloth': 480, 'mud': 640}
TILE = 160


def band_v(name, f):
    r0, r1 = BANDS[name]
    return 1 - (r1 - f * (r1 - r0)) / SIZE


def tile_uv(tile, fu, fv):
    """fu, fv in 0..1 inside a misc tile (kept off the tile edge)."""
    c0 = TILES[tile]
    return ((c0 + 8 + fu * (TILE - 16)) / SIZE, 1 - (MISC[1] - 8 - fv * (TILE - 16)) / SIZE)


# --- Painting ---------------------------------------------------------------------------------


def smooth(t):
    return t * t * (3 - 2 * t)


def vnoise(h, w, cy, cx, seed):
    """Value noise, `cy` x `cx` pixel features, tiling horizontally."""
    rng = np.random.default_rng(seed)
    nx, ny = max(1, round(w / cx)), max(1, round(h / cy))
    grid = rng.random((ny + 2, nx))
    xs, ys = np.arange(w) * nx / w, np.arange(h) * ny / h
    x0, y0 = xs.astype(int), ys.astype(int)
    fx, fy = smooth(xs - x0), smooth(ys - y0)
    x1, y1 = (x0 + 1) % nx, y0 + 1
    top = grid[y0][:, x0] * (1 - fx) + grid[y0][:, x1] * fx
    bot = grid[y1][:, x0] * (1 - fx) + grid[y1][:, x1] * fx
    return top * (1 - fy[:, None]) + bot * fy[:, None]


def hexc(s):
    s = s.lstrip('#')
    return np.array([int(s[i:i + 2], 16) for i in (0, 2, 4)], float) / 255


def mixc(a, b, t):
    return a + (b - a) * np.clip(t, 0, 1)[..., None]


def blob(h, w, cx, cy, rx, ry):
    return np.sqrt(((np.arange(w)[None, :] - cx) / rx) ** 2 + ((np.arange(h)[:, None] - cy) / ry) ** 2)


def wood_band(seed, h, w, dark, light, grey=0.3, knots=(), cracks=(), moss=0.0, dirt=0.0, grad=None, rust_spots=(), edge=True):
    """Weathered timber, grain along x. `grad` is 1 near the ground."""
    dark, light = hexc(dark), hexc(light)
    y = np.arange(h)[:, None] * np.ones((1, w))
    warp = vnoise(h, w, 40, 260, seed) * h * 0.55 + vnoise(h, w, 6, 90, seed + 1) * 3
    for kx, ky, rx, ry in knots:
        d = blob(h, w, kx, ky, rx * 2.4, ry * 2.4)
        warp += np.sign(y - ky) * 9 * np.exp(-d * d * 0.5)
    spacing = 5 + (seed % 4)
    pos = (y + warp) / spacing
    ring = np.abs(np.sin(pos * math.pi)) ** 4
    fibre = vnoise(h, w, 1.6, 150, seed + 2) * 0.55 + vnoise(h, w, 1, 40, seed + 3) * 0.45
    fine = vnoise(h, w, 1, 9, seed + 4)
    t = 0.40 * ring + 0.42 * fibre + 0.18 * fine
    col = mixc(light, dark, t * 1.25 - 0.05)
    # Silvered, rain-bleached patches.
    silver = hexc('#6b665b')
    g = np.clip((vnoise(h, w, 30, 320, seed + 5) - 0.35) * 2.2, 0, 1) * grey
    col = mixc(col, silver * (0.8 + fibre[..., None] * 0.3), g * 0.75)
    # Water stains running down the board.
    stain = np.clip((vnoise(h, w, 110, 14, seed + 6) - 0.55) * 3, 0, 1) * (0.4 + vnoise(h, w, 20, 300, seed + 7))
    col *= (1 - 0.2 * stain)[..., None]
    for kx, ky, rx, ry in knots:
        d = blob(h, w, kx, ky, rx, ry)
        m = np.clip(1 - d, 0, 1)
        col = mixc(col, dark * 0.42 * (0.75 + 0.25 * np.sin(d * 12)[..., None]), smooth(m) * 0.95)
    xs = np.arange(w)
    for cy_, xa, xb, depth in cracks:
        line = cy_ + (vnoise(1, w, 1, 40, seed + int(xa))[0] - 0.5) * 4.0
        taper = np.clip(np.minimum(xs - xa, xb - xs) / 40.0, 0, 1)
        m = np.exp(-(((y - line[None, :]) / 0.85) ** 2)) * taper[None, :]
        col *= (1 - 0.82 * depth * m)[..., None]
        lip = np.exp(-(((y - line[None, :] + 1.7) / 1.0) ** 2)) * taper[None, :]
        col = mixc(col, light * 1.25, lip * 0.18 * depth)
    if edge:  # arrises are darker, damper
        e = np.clip(np.minimum(y, h - 1 - y) / (h * 0.09), 0, 1)
        col *= (0.72 + 0.28 * e)[..., None]
    col *= (0.86 + 0.16 * vnoise(h, w, 18, 70, seed + 8))[..., None]
    col = col * 0.74 * np.array([0.98, 0.99, 1.04])   # wet, dark timber
    if grad is not None:
        mud = np.clip(grad * 2.0 + (vnoise(h, w, 8, 40, seed + 9) - 0.5) * 0.9 - 0.7, 0, 1) * dirt
        speck = np.clip((vnoise(h, w, 2, 4, seed + 10) - 0.55) * 6, 0, 1) * grad * dirt
        col = mixc(col, hexc('#2a2017') * (0.8 + fine[..., None] * 0.4), np.maximum(mud, speck * 0.8))
        m = np.clip((vnoise(h, w, 22, 130, seed + 11) * 0.8 + vnoise(h, w, 5, 30, seed + 12) * 0.35 + grad * 0.95 - 0.8) * 5, 0, 1) * moss
        tone = vnoise(h, w, 2, 3, seed + 13) * 0.6 + vnoise(h, w, 10, 25, seed + 14) * 0.5
        mosscol = mixc(hexc('#2c3818'), hexc('#52622d'), tone - 0.25)
        col = mixc(col, mosscol, m * 0.92)
        rim = np.clip(m * (1 - m) * 4, 0, 1)
        col = mixc(col, hexc('#232d12'), rim * 0.35)
    rust = hexc('#8a4a24')
    for cx_, cy_ in rust_spots:  # halo round a nail head and the streak it leaves
        halo = np.exp(-(blob(h, w, cx_, cy_, 6, 6) ** 2))
        col = mixc(col, rust * 0.7, halo * 0.4)
        run = np.exp(-(((np.arange(w)[None, :] - cx_) / 2.2) ** 2)) * np.clip((y - cy_) / 6, 0, 1) * np.exp(-np.clip(y - cy_, 0, None) / 26)
        run *= 0.6 + 0.4 * vnoise(h, w, 4, 2, int(cx_) + seed)
        col = mixc(col, hexc('#4a2a14'), run * 0.65)
    return col


def tile_endgrain(seed):
    d = blob(TILE, TILE, TILE * (0.3 + 0.4 * RNG.random()), TILE * (0.2 + 0.6 * RNG.random()), 1, 1) / TILE * 9
    d = d + vnoise(TILE, TILE, 12, 14, seed) * 1.2
    rings = np.abs(np.sin(d * math.pi)) ** 3
    col = mixc(hexc('#4e3f2e'), hexc('#241d15'), rings * 0.8 + vnoise(TILE, TILE, 2, 3, seed + 1) * 0.3 - 0.1)
    col = mixc(col, hexc('#4a4438'), np.clip(vnoise(TILE, TILE, 40, 40, seed + 2) - 0.4, 0, 1))
    return col


def tile_fresh(seed):
    """Pale, torn inner wood: splinter ends and the broken plank."""
    fibre = vnoise(TILE, TILE, 1.5, 60, seed) * 0.6 + vnoise(TILE, TILE, 1, 8, seed + 1) * 0.4
    col = mixc(hexc('#86704e'), hexc('#5a4630'), fibre * 1.3 - 0.3)
    return mixc(col, hexc('#4a3c2c'), np.clip((vnoise(TILE, TILE, 20, 30, seed + 2) - 0.55) * 3, 0, 1) * 0.6)


def tile_iron(seed):
    base = mixc(hexc('#3c2a20'), hexc('#8a4a24'), vnoise(TILE, TILE, 5, 5, seed) * 1.3 - 0.1)
    base = mixc(base, hexc('#7a4220'), np.clip((vnoise(TILE, TILE, 3, 3, seed + 1) - 0.62) * 4, 0, 1))
    return mixc(base, hexc('#26211f'), np.clip((vnoise(TILE, TILE, 24, 24, seed + 2) - 0.6) * 3, 0, 1) * 0.7)


def tile_cloth(seed):
    yy, xx = np.mgrid[0:TILE, 0:TILE]
    weave = 0.55 + 0.25 * np.sin(xx * 1.7) * np.sin(yy * 1.7) + 0.2 * np.sin(xx * 0.4 + vnoise(TILE, TILE, 12, 12, seed) * 5)
    col = hexc('#332d29') * weave[..., None] * (0.7 + 0.6 * vnoise(TILE, TILE, 10, 14, seed + 1))[..., None]
    col = mixc(col, hexc('#3a2a22'), np.clip((vnoise(TILE, TILE, 30, 30, seed + 2) - 0.55) * 3, 0, 1) * 0.5)  # old stain
    return mixc(col, hexc('#171513'), np.clip((vnoise(TILE, TILE, 4, 4, seed + 3) - 0.6) * 4, 0, 1))


def tile_mud(seed):
    return mixc(hexc('#2a2017'), hexc('#4a3a28'), vnoise(TILE, TILE, 4, 4, seed) * vnoise(TILE, TILE, 30, 30, seed + 1) * 1.6)


def paint_atlas(nails):
    """Returns (colour (1024,1024,3) in sRGB 0..1, mr (1024,1024,3) packed R=1 G=rough B=metal)."""
    img = np.zeros((SIZE, SIZE, 3))
    rough = np.full((SIZE, SIZE), 0.9)
    metal = np.zeros((SIZE, SIZE))
    gradrow = lambda h, w, frm: np.clip((np.arange(h)[:, None] - frm * h) / ((1 - frm) * h), 0, 1) * np.ones((1, w))
    gradcol = lambda h, w, span: np.clip(1 - np.arange(w)[None, :] / span, 0, 1) * np.ones((h, 1))
    spec = {
        # name: (dark, light, grey, knots, cracks, moss, dirt, grad kind)
        'plank_1': ('#2e241b', '#5a4731', 0.35, [(210, 50, 16, 8), (770, 78, 12, 6)], [(40, 60, 330, 1.0), (88, 560, 880, 0.8)], 1.0, 1.0, 'row'),
        'plank_2': ('#3a3026', '#675542', 0.5, [(520, 64, 14, 8)], [(70, 150, 520, 0.9), (36, 700, 960, 1.0)], 0.7, 0.6, 'row'),
        'plank_3': ('#42372b', '#6a553f', 0.55, [(300, 70, 12, 7), (860, 40, 10, 6)], [(52, 400, 700, 1.0)], 0.0, 0.0, None),
        'plank_4': ('#352b21', '#5e4c38', 0.45, [(640, 60, 15, 9)], [(60, 80, 420, 1.0), (90, 760, 1000, 0.8)], 0.0, 0.0, None),
        'plank_5': ('#3d3226', '#6a5640', 0.6, [(130, 56, 11, 7), (720, 70, 13, 8)], [(46, 300, 640, 1.0)], 0.0, 0.0, None),
        'post_L': ('#2b2219', '#4e3d2c', 0.35, [(520, 36, 10, 8)], [(24, 120, 480, 1.0), (50, 600, 900, 0.8)], 0.45, 1.0, 'col'),
        'post_R': ('#30271d', '#54422f', 0.4, [(430, 40, 12, 8)], [(30, 200, 560, 1.0)], 0.3, 1.0, 'col'),
        'brace': ('#4a3c2c', '#6a553f', 0.5, [(300, 34, 8, 6), (800, 30, 7, 6)], [(32, 100, 330, 0.9)], 0.0, 0.2, None),
    }
    for i, (name, (r0, r1)) in enumerate(BANDS.items()):
        dk, lt, gr, knots, cracks, moss, dirt, gk = spec[name]
        h, w = r1 - r0, SIZE
        grad = gradrow(h, w, 0.45) if gk == 'row' else gradcol(h, w, 300) if gk == 'col' else None
        spots = [(int(c), int(r)) for (n, c, r) in nails if n == name]
        band = wood_band(31 + i * 17, h, w, dk, lt, gr, knots, cracks, moss, dirt, grad, spots)
        img[r0:r1] = band
        lum = band @ np.array([0.3, 0.55, 0.15])
        wet = np.clip((vnoise(h, w, 20, 200, 90 + i) - 0.4) * 1.6, 0, 1)
        rough[r0:r1] = np.clip(0.9 - 0.3 * wet + (0.5 - lum) * 0.1, 0.4, 1.0)
        mossy = (band[..., 1] > band[..., 0] * 1.12) & (band[..., 1] > band[..., 2] * 1.5)
        rough[r0:r1][mossy] = 0.98
        for (n, c, r) in nails:
            if n == name:
                m = np.exp(-blob(h, w, c, r, 5, 5) ** 2)
                metal[r0:r1] = np.maximum(metal[r0:r1], m * 0.5)
                rough[r0:r1] = np.where(m > 0.3, 0.6, rough[r0:r1])
    m0, m1 = MISC
    for tile, fn, seed, rg, mt in (('endgrain', tile_endgrain, 51, 0.92, 0.0), ('fresh', tile_fresh, 52, 0.85, 0.0),
                                   ('iron', tile_iron, 53, 0.62, 0.55), ('cloth', tile_cloth, 54, 1.0, 0.0),
                                   ('mud', tile_mud, 55, 0.7, 0.0)):
        c0 = TILES[tile]
        img[m0:m1, c0:c0 + TILE] = fn(seed)
        rough[m0:m1, c0:c0 + TILE] = rg
        metal[m0:m1, c0:c0 + TILE] = mt
    img[m0:m1, 800:] = hexc('#3a2e22')
    img += (RNG.random(img.shape) - 0.5) * 0.015
    mr = np.stack([np.ones_like(rough), rough, metal], -1)
    return np.clip(img, 0, 1), mr


def save_image(name, rgb, colorspace, quality):
    image = bpy.data.images.new(name, SIZE, SIZE, alpha=True)
    rgba = np.ones((SIZE, SIZE, 4), np.float32)
    rgba[..., :3] = rgb[::-1]
    image.pixels.foreach_set(rgba.ravel())
    path = os.path.join(WORK, name + '.jpg')
    image.filepath_raw, image.file_format = path, 'JPEG'
    scene.render.image_settings.quality = quality
    scene.render.image_settings.file_format = 'JPEG'
    image.save()
    bpy.data.images.remove(image)
    loaded = bpy.data.images.load(path)
    loaded.name = name
    loaded.colorspace_settings.name = colorspace
    loaded.pack()
    return loaded


# --- Geometry ---------------------------------------------------------------------------------
# A part is a sweep of a chamfered rectangle along local +X; per-loop UVs go into the atlas.

def section(w, t, c):
    """(y, z) corners of a chamfered rectangle: front (-y) face first, then top, back, bottom."""
    return [(-t / 2, -w / 2 + c), (-t / 2, w / 2 - c), (-t / 2 + c, w / 2), (t / 2 - c, w / 2),
            (t / 2, w / 2 - c), (t / 2, -w / 2 + c), (t / 2 - c, -w / 2), (-t / 2 + c, -w / 2)]


# v (as a fraction of the band) at each section corner, per edge (start, end).
FACE_V_PLANK = [(0.12, 0.88), (0.88, 0.92), (0.92, 0.96), (0.96, 0.88), (0.88, 0.12), (0.12, 0.08), (0.08, 0.04), (0.04, 0.12)]
FACE_V_POST = [(0.1, 0.9), (0.9, 0.93), (0.93, 0.07), (0.07, 0.1), (0.1, 0.9), (0.9, 0.93), (0.93, 0.07), (0.07, 0.1)]


def sweep(bm, rings, sec, face_v, band, length, u_off, caps):
    """rings: dicts with x and optional sy, sz, dy, dz, roll, xj (per-corner x offsets), shear, j (jitter)."""
    uv = bm.loops.layers.uv.verify()
    n = len(sec)
    allv = []
    for r in rings:
        row = []
        for k, (y, z) in enumerate(sec):
            y, z = y * r.get('sy', 1.0), z * r.get('sz', 1.0)
            roll = r.get('roll', 0.0)
            y, z = y * math.cos(roll) - z * math.sin(roll), y * math.sin(roll) + z * math.cos(roll)
            j = r.get('j', 0.0)
            row.append(bm.verts.new(Vector((r['x'] + r.get('xj', [0] * n)[k] + r.get('shear', 0.0) * z,
                                            y + r.get('dy', 0.0) + random.gauss(0, j),
                                            z + r.get('dz', 0.0) + r.get('kz', {}).get(k, 0.0) + random.gauss(0, j)))))
        allv.append(row)
    for i in range(len(rings) - 1):
        ua, ub = (rings[i]['x'] + length / 2) / 2.0 + u_off, (rings[i + 1]['x'] + length / 2) / 2.0 + u_off
        for k in range(n):
            k2 = (k + 1) % n
            f = bm.faces.new((allv[i][k], allv[i][k2], allv[i + 1][k2], allv[i + 1][k]))
            va, vb = face_v[k]
            for loop, (u, v) in zip(f.loops, ((ua, va), (ua, vb), (ub, vb), (ub, va))):
                loop[uv].uv = (u, band_v(band, v))
    ys = [c[0] for c in sec]
    zs = [c[1] for c in sec]
    ymax, zmax = max(map(abs, ys)) + 1e-6, max(map(abs, zs)) + 1e-6
    for end, row, rev in ((0, allv[0], True), (1, allv[-1], False)):
        f = bm.faces.new(row[::-1] if rev else row)
        for loop in f.loops:
            k = row.index(loop.vert)
            loop[uv].uv = tile_uv(caps[end], 0.5 + 0.5 * ys[k] / ymax, 0.5 + 0.5 * zs[k] / zmax)
    return allv


def pyramid(bm, base, tip, width, thick, tile='fresh'):
    """A splinter: a long thin four-sided spike from `base` towards `tip`."""
    uv = bm.loops.layers.uv.verify()
    axis = (tip - base).normalized()
    side = axis.cross(Vector((0, 1, 0)))
    if side.length < 1e-3:
        side = axis.cross(Vector((1, 0, 0)))
    side.normalize()
    up = axis.cross(side).normalized()
    corners = [base + side * width / 2 + up * thick / 2, base - side * width / 2 + up * thick / 2,
               base - side * width / 2 - up * thick / 2, base + side * width / 2 - up * thick / 2]
    vs = [bm.verts.new(c) for c in corners]
    t = bm.verts.new(tip)
    faces = [bm.faces.new((vs[i], vs[(i + 1) % 4], t)) for i in range(4)] + [bm.faces.new(vs[::-1])]
    for f in faces:
        for loop, (a, b) in zip(f.loops, ((0.1, 0.2), (0.9, 0.2), (0.5, 0.8), (0.5, 0.5))):
            loop[uv].uv = tile_uv(tile, a, b)


def nail_head(bm, x, y, z, r, shank=0.0):
    """A rusty round head on a face looking towards -y (y is the face's surface)."""
    uv = bm.loops.layers.uv.verify()
    sides = 7
    low = [bm.verts.new((x + r * math.cos(k / sides * TAU), y + 0.002, z + r * math.sin(k / sides * TAU) * 0.95)) for k in range(sides)]
    ax, az = random.uniform(-0.15, 0.15), random.uniform(-0.15, 0.15)
    top = [bm.verts.new((x + r * 0.78 * math.cos(k / sides * TAU) + az * 0.002, y - 0.0045 - random.uniform(0, 0.0012),
                         z + r * 0.74 * math.sin(k / sides * TAU) + ax * 0.002)) for k in range(sides)]
    faces = [bm.faces.new((low[k], low[(k + 1) % sides], top[(k + 1) % sides], top[k])) for k in range(sides)]
    faces += [bm.faces.new(top), bm.faces.new(low[::-1])]
    for f in faces:
        for loop in f.loops:
            loop[uv].uv = tile_uv('iron', random.random(), random.random())
    if shank:  # a long nail standing out, bent over near its tip
        s = 0.0024
        p0 = Vector((x, y - 0.004, z))
        p1 = p0 + Vector((0, -shank * 0.6, 0))
        p2 = p1 + Vector((0.012, -shank * 0.4, -0.01))
        for a, b in ((p0, p1), (p1, p2)):
            d = (b - a).normalized()
            sd = d.cross(Vector((0, 0, 1))).normalized() * s
            up = d.cross(sd).normalized() * s
            va = [bm.verts.new(v) for v in (a + sd + up, a - sd + up, a - sd - up, a + sd - up)]
            vb = [bm.verts.new(v) for v in (b + sd * 0.8 + up * 0.8, b - sd * 0.8 + up * 0.8, b - sd * 0.8 - up * 0.8, b + sd * 0.8 - up * 0.8)]
            fs = [bm.faces.new((va[i], va[(i + 1) % 4], vb[(i + 1) % 4], vb[i])) for i in range(4)]
            fs += [bm.faces.new(vb), bm.faces.new(va[::-1])]
            for f in fs:
                for loop in f.loops:
                    loop[uv].uv = tile_uv('iron', random.random(), random.random())


def finish(bm, matrix, name, material, orient=True, core=None):
    """Apply `matrix`, centre the part on its bounding box, smooth, and return the object."""
    bmesh.ops.transform(bm, matrix=matrix, verts=bm.verts)
    if orient:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.verts.ensure_lookup_table()
    body = bm.verts[:core] if core else bm.verts   # `core`: leave a standing nail out of the centring
    lo = Vector((min(v.co[i] for v in body) for i in range(3)))
    hi = Vector((max(v.co[i] for v in body) for i in range(3)))
    centre = (lo + hi) / 2
    bmesh.ops.translate(bm, vec=-centre, verts=bm.verts)
    for f in bm.faces:
        f.smooth = True
    for e in bm.edges:
        e.smooth = not (len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(30))
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(material)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = centre
    scene.collection.objects.link(obj)
    return obj


def rotY(a):
    return Matrix.Rotation(a, 4, 'Y')


def rotX(a):
    return Matrix.Rotation(a, 4, 'X')


# --- The design --------------------------------------------------------------------------------
PLANK_Y = -0.106                      # centre of the plank layer (front is -y = +Z in glTF)
POST_X = (-0.78, 0.80)
PLANKS = [  # z, length, width, thickness, angle (deg, in the plane), x offset, tilt (deg)
    dict(z=0.155, L=1.94, w=0.195, t=0.043, ang=0.7, dx=0.010, tilt=0.8, bow=0.006, uoff=0.13),
    dict(z=0.415, L=1.88, w=0.168, t=0.040, ang=-1.5, dx=-0.025, tilt=-1.2, bow=-0.005, uoff=0.57),
    dict(z=0.690, L=1.96, w=0.208, t=0.046, ang=1.9, dx=0.015, tilt=0.5, bow=0.007, uoff=0.31, broken=True),
    dict(z=0.950, L=1.84, w=0.180, t=0.041, ang=-0.9, dx=0.030, tilt=1.5, bow=-0.006, uoff=0.79),
    dict(z=1.200, L=1.92, w=0.190, t=0.044, ang=2.3, dx=-0.012, tilt=-0.7, bow=0.005, uoff=0.44),
]
CLOTH_NAIL = dict(plank=3, x=-0.33, zf=0.80)    # on plank_4, near its top edge

for i, p in enumerate(PLANKS):
    p['name'] = f'plank_{i + 1}'
    p['c'] = 0.011 + 0.003 * (i % 3)
    p['M'] = Matrix.Translation((p['dx'], PLANK_Y + random.uniform(-0.003, 0.003), p['z'])) @ rotY(-math.radians(p['ang'])) @ rotX(math.radians(p['tilt']))
    nails = []   # two beside each post, staggered, in plank-local coordinates
    inv = p['M'].inverted()
    for px in POST_X:
        for s in (-1, 1):
            wx = px + s * 0.028 + random.uniform(-0.006, 0.006)
            loc = inv @ Vector((wx, PLANK_Y, p['z']))
            zl = s * p['w'] * 0.2 + random.uniform(-0.01, 0.01)
            nails.append((loc.x, zl, 0.0093 + random.uniform(-0.0008, 0.001)))
    p['nails'] = nails
cn = PLANKS[CLOTH_NAIL['plank']]
cn['nails'].append((CLOTH_NAIL['x'], cn['w'] * (CLOTH_NAIL['zf'] - 0.5) * 0.9, 0.0125))
PLANKS[2]["shank"] = (0.42, -0.02)   # a long bent nail standing out of plank_3

BRACES = [dict(name='brace_1', a=(-0.83, 0.075), b=(-0.06, 1.17), w=0.082, t=0.034, uoff=0.0, bow=0.007),
          dict(name='brace_2', a=(0.89, 0.11), b=(0.20, 1.10), w=0.075, t=0.032, uoff=0.5, bow=-0.006)]
for b in BRACES:
    d = Vector(b['b']) - Vector(b['a'])
    b['L'], b['ang'] = d.length + 0.05, math.atan2(d.y, d.x)
    b['centre'] = (Vector(b['a']) + Vector(b['b'])) / 2
    b['M'] = Matrix.Translation((b['centre'].x, PLANK_Y - 0.021 - 0.004 - 0.017 - 0.002, b['centre'].y)) @ rotY(-b['ang'])
    nails = []
    for pl in PLANKS:   # a nail where the brace crosses each plank
        zc = pl['z'] + random.uniform(-0.02, 0.02)
        if b['a'][1] + 0.03 < zc < b['b'][1] - 0.03:
            xl = (zc - b['centre'].y) / math.sin(b['ang'])
            nails.append((xl, random.uniform(-0.012, 0.012), 0.009))
    nails.insert(0, (-b['L'] / 2 + 0.055, 0.0, 0.0095))
    nails.append((b['L'] / 2 - 0.05, 0.0, 0.0095))
    b['nails'] = nails

POSTS = [dict(name='post_L', base=(-0.78, 0.006), lean=-3.6, L=1.33, w=0.150, t=0.170, uoff=0.0, roll=0.04, bow=0.008),
         dict(name='post_R', base=(0.80, 0.0), lean=0.9, L=1.32, w=0.146, t=0.168, uoff=0.0, roll=-0.03, bow=-0.006)]

# nail positions (atlas px) for painting rust haloes
paint_nails = []
for p in PLANKS:
    for xl, zl, r in p['nails']:
        col = ((xl + p['L'] / 2) / 2.0 + p['uoff']) % 1 * SIZE
        f = 0.5 + 0.76 * zl / (p['w'] - 2 * p['c'])
        paint_nails.append((p['name'], col, 128 * (1 - f)))
for b in BRACES:
    for xl, zl, r in b['nails']:
        col = ((xl + b['L'] / 2) / 2.0 + b['uoff']) % 1 * SIZE
        paint_nails.append(('brace', col, 64 * (1 - (0.5 + 0.76 * zl / b['w']))))

print('painting atlas ...')
colour, mr = paint_atlas(paint_nails)
base_img = save_image('barricade_albedo', colour, 'sRGB', 84)
mr_img = save_image('barricade_mr', mr, 'Non-Color', 80)


def make_material(name, with_mr, double_sided=False, rough=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = nodes['Principled BSDF']
    tex = nodes.new('ShaderNodeTexImage')
    tex.image = base_img
    links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    if with_mr:
        t2 = nodes.new('ShaderNodeTexImage')
        t2.image = mr_img
        sep = nodes.new('ShaderNodeSeparateColor')
        links.new(t2.outputs['Color'], sep.inputs['Color'])
        links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
        links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])
    else:
        bsdf.inputs['Roughness'].default_value = rough
        bsdf.inputs['Metallic'].default_value = 0.0
    mat.use_backface_culling = not double_sided
    return mat


wood_mat = make_material('barricade_timber', True)
cloth_mat = make_material('barricade_cloth', False, double_sided=True, rough=1.0)

root = bpy.data.objects.new('Barricade', None)
scene.collection.objects.link(root)
objects = []


def ring_set(L, n_mid, ends, jitter, bow, seed=0):
    """Rings along a part of length L: bevelled ends, a gently bowed and twisted middle."""
    rs = random.Random(seed)
    xs = [-L / 2, -L / 2 + 0.045] + list(np.linspace(-L / 2 + 0.14, L / 2 - 0.14, n_mid)) + [L / 2 - 0.045, L / 2]
    rings = []
    for i, x in enumerate(xs):
        if 1 < i < len(xs) - 2:
            x += rs.uniform(-0.012, 0.012)
        tt = (x + L / 2) / L
        r = dict(x=float(x), dz=bow * math.sin(math.pi * tt) + rs.uniform(-0.0012, 0.0012), dy=0.004 * math.sin(tt * 5 + seed),
                 sz=1 + 0.035 * math.sin(tt * 7 + seed) + rs.uniform(-0.012, 0.012), sy=1 + rs.uniform(-0.03, 0.03),
                 roll=0.02 * math.sin(tt * 4 + seed), j=jitter)
        if i in (0, len(xs) - 1):
            r.update(sy=ends, sz=ends, j=jitter * 1.5)
        rings.append(r)
    return rings


def snap_end(rings, L, depth, shrink):
    """Replace the last two rings by a ragged break at +x."""
    rings.pop(-2)
    rings[-2]['x'] = L / 2 - depth * 1.3
    rings[-1].update(x=L / 2, sy=shrink[0], sz=shrink[1], dy=0.005, xj=[-random.uniform(0.0, depth) for _ in range(8)])


# --- planks ------------------------------------------------------------------------------------
for i, p in enumerate(PLANKS):
    bm = bmesh.new()
    sec = section(p['w'], p['t'], p['c'])
    rings = ring_set(p['L'], 9, 0.9, 0.0016, p['bow'], seed=i * 5 + 1)
    # sawn ends are never square, and chipped at a corner
    rings[0]['shear'], rings[-1]['shear'] = random.uniform(-0.12, 0.12), random.uniform(-0.12, 0.12)
    for ring in (rings[0], rings[-1]):
        xj = [0.0] * 8
        for k in random.sample(range(8), 2):
            xj[k] = random.uniform(0.012, 0.034) * (1 if ring is rings[0] else -1)
        ring['xj'] = xj
    for _ in range(3):   # chipped, gnawed edges
        at = random.randrange(2, len(rings) - 2)
        k = random.choice((2, 3, 6, 7))
        dz = random.uniform(0.012, 0.026) * (-1 if k < 4 else 1) * -1
        for rr, f in ((rings[at], 1.0), (rings[at + 1], 0.5)):
            rr.setdefault('kz', {})[k] = dz * f
    caps = ['endgrain', 'endgrain']
    if p.get('broken'):   # the right end is snapped: ragged and pale
        snap_end(rings, p['L'], 0.1, (0.8, 0.86))
        caps[1] = 'fresh'
    sweep(bm, rings, sec, FACE_V_PLANK, p['name'], p['L'], p['uoff'], caps)
    if p.get('broken'):
        for k, ang in ((1, 0.18), (2, 0.35), (5, -0.2), (6, -0.35)):
            y, z = sec[k]
            base = Vector((p['L'] / 2 + rings[-1]['xj'][k] - 0.004, y * 0.8 + 0.005, z * 0.86))
            pyramid(bm, base, base + Vector((random.uniform(0.04, 0.07), random.uniform(-0.012, 0.012), random.uniform(-0.01, 0.014))),
                    random.uniform(0.008, 0.016), random.uniform(0.004, 0.008))
    for xl, zl, r in p['nails']:
        nail_head(bm, xl, -p['t'] / 2, zl, r)
    core = None
    if 'shank' in p:
        core = len(bm.verts)
        nail_head(bm, p['shank'][0], -p['t'] / 2, p['shank'][1], 0.0085, shank=0.07)
    objects.append(finish(bm, p['M'], p['name'], wood_mat, core=core))

# --- posts -------------------------------------------------------------------------------------
for i, p in enumerate(POSTS):
    bm = bmesh.new()
    sec = section(p['w'], p['t'], 0.03)
    rings = ring_set(p['L'], 12, 0.86, 0.0022, p['bow'], seed=40 + i)
    rings[0].update(sy=0.9, sz=0.9)
    for r in rings:   # hewn, not turned: the section wanders
        r['roll'] = p['roll'] * math.sin((r['x'] + 0.6) * 2.1)
    snap_end(rings, p['L'], 0.085, (0.9, 0.9))   # the top is split and frayed where it was hammered
    sweep(bm, rings, sec, FACE_V_POST, p['name'], p['L'], p['uoff'], ['endgrain', 'fresh'])
    for k in random.sample(range(8), 3):
        y, z = sec[k]
        base = Vector((p['L'] / 2 + rings[-1]['xj'][k] - 0.004, y * 0.8, z * 0.8))
        pyramid(bm, base, base + Vector((random.uniform(0.03, 0.05), random.uniform(-0.01, 0.01), random.uniform(-0.012, 0.012))),
                random.uniform(0.01, 0.02), random.uniform(0.006, 0.01))
    bx, bz = p['base']
    M = Matrix.Translation((bx, 0, bz)) @ rotY(math.radians(p['lean'])) @ Matrix.Translation((0, 0, p['L'] / 2)) @ rotY(-math.pi / 2)
    objects.append(finish(bm, M, p['name'], wood_mat))

# --- braces ------------------------------------------------------------------------------------
for i, b in enumerate(BRACES):
    bm = bmesh.new()
    sec = section(b['w'], b['t'], 0.009)
    rings = ring_set(b['L'], 4, 0.9, 0.0014, b['bow'], seed=70 + i)
    sgn = 1 if i == 0 else -1
    rings[0]['shear'], rings[-1]['shear'] = 0.9 * sgn, -0.7 * sgn   # ends cut square to the post
    sweep(bm, rings, sec, FACE_V_PLANK, 'brace', b['L'], b['uoff'], ['endgrain', 'endgrain'])
    for xl, zl, r in b['nails']:
        nail_head(bm, xl, -b['t'] / 2, zl, r)
    objects.append(finish(bm, b['M'], b['name'], wood_mat))

# --- the cloth: a torn strip hanging off the nail on plank_4 -----------------------------------
bm = bmesh.new()
uv = bm.loops.layers.uv.verify()
p4 = PLANKS[3]
nx, nz = p4['nails'][-1][0], p4['nails'][-1][1]
pin = p4['M'] @ Vector((nx, -p4['t'] / 2 - 0.0035, nz))
cols, rows_, Lc = 4, 9, 0.36
grid = []
for r in range(rows_):
    t = r / (rows_ - 1)
    width = 0.075 + 0.03 * math.sin(t * 2.6) - 0.02 * t
    row = []
    for c in range(cols + 1):
        s = c / cols - 0.5 + (random.uniform(-0.06, 0.06) if 0 < c < cols else 0) * (r > 0)
        x = pin.x + s * width + 0.028 * math.sin(t * 3.2) * t + 0.004 * s
        z = pin.z - t * Lc + ((random.uniform(0, 0.03) + 0.09 * (c / cols)) if r == rows_ - 1 else 0) + (0.02 * (c / cols) * t if r == rows_ - 2 else 0)
        y = pin.y - 0.004 - 0.016 * math.sin(t * 2.2) - 0.005 * t - 0.005 * math.sin(c * 1.7 + t * 4) * t
        row.append(bm.verts.new((x, y, z)))
    grid.append(row)
for r in range(rows_ - 1):
    for c in range(cols):
        f = bm.faces.new((grid[r][c], grid[r][c + 1], grid[r + 1][c + 1], grid[r + 1][c]))
        t0, t1 = r / (rows_ - 1), (r + 1) / (rows_ - 1)
        for loop, (a, b_) in zip(f.loops, ((c / cols, t0), ((c + 1) / cols, t0), ((c + 1) / cols, t1), (c / cols, t1))):
            loop[uv].uv = tile_uv('cloth', a, 1 - b_)
tail = grid[-1]
for c in (0, 2):   # ragged tongues at the torn end
    a, b_ = tail[c], tail[c + 1]
    tip = bm.verts.new(((a.co.x + b_.co.x) / 2 + random.uniform(-0.01, 0.01), a.co.y - 0.004, a.co.z - random.uniform(0.05, 0.09)))
    f = bm.faces.new((a, b_, tip))
    for loop, (u, v) in zip(f.loops, ((0.2, 0.3), (0.5, 0.3), (0.35, 0.05))):
        loop[uv].uv = tile_uv('cloth', u, v)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
if sum(f.normal.y for f in bm.faces) > 0:   # face the viewer (-y)
    bmesh.ops.reverse_faces(bm, faces=bm.faces)
objects.append(finish(bm, Matrix.Identity(4), 'cloth', cloth_mat, orient=False))

for obj in objects:
    obj.parent = root
    obj.matrix_parent_inverse = Matrix.Identity(4)

# --- stats and export --------------------------------------------------------------------------
print('TRIANGLES', sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objects))
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=False, export_yup=True, export_animations=False,
                          export_image_format='AUTO', export_cameras=False, export_lights=False)
print('WROTE', OUT, os.path.getsize(OUT))
