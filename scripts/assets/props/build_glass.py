"""The glass props: a dark wine/medicine bottle and a squat preserve jar, both breakable.

  blender -b --factory-startup --disable-autoexec --python scripts/assets/props/build_glass.py -- build
  blender -b --factory-startup --disable-autoexec --python scripts/assets/props/build_glass.py -- render

`build` writes public/assets/props/PROP_Bottle.glb and PROP_Jar.glb. `render` re-imports those two
exported files and writes the 3/4 views and the shards to
game_media/review/combat-expansion-12-16/models/glass-*.png, so what is shown is what was written.

Original work, built entirely by this script (CC0). The only borrowed pixels are the village's own CC0
rust texture (public/assets/textures/T_Rust_albedo.webp) on the jar lid; every other texture is painted here.

Conventions the game relies on: metres, Y-up, standing on y = 0, centred on x = z = 0. Root node `Bottle` /
`Jar`. Glass materials are named `*_glass` (glTF BLEND, double sided); opaque parts are not. Each root also
carries five `shard_N` child nodes, flat glass slivers hidden inside the wall of the body while it is whole.
"""
import json
import math
import os
import random
import struct
import sys
import tempfile

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

TAU = math.tau
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
PROPS = os.path.join(ROOT, 'public/assets/props')
REVIEW = os.path.join(ROOT, 'game_media/review/combat-expansion-12-16/models')
RUST = os.path.join(ROOT, 'public/assets/textures/T_Rust_albedo.webp')
MODE = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else 'build'
TMP = tempfile.mkdtemp(prefix='glass_tex_')


def colour(c):
    return np.array(c, float) / 255


def lin(c):
    return tuple(float(x) for x in colour(c) ** 2.2)


# --- Textures -----------------------------------------------------------------


def noise(size, cell, seed, sx=1.0, sy=1.0):
    """Tiling value noise, features about `cell` pixels."""
    rng = np.random.default_rng(seed)
    nx, ny = max(1, round(size * sx / cell)), max(1, round(size * sy / cell))
    grid = rng.random((ny, nx))
    x = np.arange(size) * nx / size
    y = np.arange(size) * ny / size
    x0, y0 = x.astype(int), y.astype(int)
    fx, fy = x - x0, y - y0
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    x1, y1 = (x0 + 1) % nx, (y0 + 1) % ny
    top = grid[y0][:, x0] * (1 - fx) + grid[y0][:, x1] * fx
    bottom = grid[y1][:, x0] * (1 - fx) + grid[y1][:, x1] * fx
    return top * (1 - fy[:, None]) + bottom * fy[:, None]


def mix(a, b, t):
    return a + (b - a) * np.clip(t, 0, 1)[..., None]


def picture(name, rgba, jpeg=True):
    """rgba: (h, w, 4) in 0..1, row 0 at the top. Saved as PNG and reloaded so the exporter embeds it."""
    h, w = rgba.shape[:2]
    image = bpy.data.images.new(name, w, h, alpha=True)
    image.pixels.foreach_set(np.clip(rgba[::-1], 0, 1).astype(np.float32).ravel())
    path = os.path.join(TMP, f'{name}.{"jpg" if jpeg else "png"}')
    image.filepath_raw, image.file_format = path, 'JPEG' if jpeg else 'PNG'
    bpy.context.scene.render.image_settings.quality = 82
    image.save()
    bpy.data.images.remove(image)
    loaded = bpy.data.images.load(path)
    loaded.name = name
    return loaded


def rgba_of(rgb, alpha=None):
    out = np.ones(rgb.shape[:2] + (4,))
    out[..., :3] = rgb
    if alpha is not None:
        out[..., 3] = alpha
    return out


def glass_dust(name, tint, dust, alpha_clean, seed):
    """128 px modulation of the glass: clean and dark in the upper wall, grey dust and thumb streaks lower down.
    Multiplies the material's flat colour, so it only ever dims it; the flat colour is the dusty look."""
    n = 64
    v = np.linspace(1, 0, n)[:, None] * np.ones((1, n))  # row 0 is the top of the object: v = 1
    amount = noise(n, 20, seed) * 0.6 + noise(n, 6, seed + 1) * 0.4
    amount = amount * (0.25 + 0.9 * (1 - v) ** 1.5)  # more dust low down
    streak = noise(n, 4, seed + 2, sx=1.0, sy=0.15)  # vertical streaks, where rain or a finger ran
    amount = np.clip(amount + (streak - 0.55) * 0.9, 0, 1)
    t = np.clip((amount - 0.30) * 1.5, 0, 1) * 0.75
    rgb = mix(np.broadcast_to(colour(tint), (n, n, 3)), np.broadcast_to(colour(dust), (n, n, 3)), t)
    alpha = alpha_clean + (1 - alpha_clean) * t
    return picture(name, rgba_of(rgb, alpha), jpeg=False)


def paper_label(name):
    """Worn paper with a ruled frame and lines of illegible scribble; no real letters anywhere."""
    n = 256
    y, x = np.mgrid[0:n, 0:n] / n
    paper = colour((188, 170, 132)) * (0.8 + noise(n, 40, 31) * 0.3 + noise(n, 6, 32) * 0.12)[..., None]
    paper = mix(paper, colour((96, 70, 40)), (noise(n, 55, 33) - 0.62) * 3.5)  # damp stains
    ink = np.zeros((n, n))
    rng = np.random.default_rng(34)
    frame = (np.minimum.reduce([x, 1 - x, y, 1 - y]) > 0.07) & (np.minimum.reduce([x, 1 - x, y, 1 - y]) < 0.085)
    ink += frame
    ink += ((y > 0.5) & (y < 0.515) & (x > 0.14) & (x < 0.86)) * 0.9
    ink += (((x - 0.5) ** 2 / 0.05 + (y - 0.3) ** 2 / 0.018) < 1) * (((x - 0.5) ** 2 / 0.05 + (y - 0.3) ** 2 / 0.018) > 0.78) * 0.8
    for row, (top, bottom) in enumerate(((0.22, 0.38), (0.56, 0.62), (0.66, 0.72), (0.76, 0.82), (0.86, 0.90))):
        freq = rng.uniform(70, 130)
        phase = rng.uniform(0, 6)
        wave = 0.5 * (top + bottom) + 0.3 * (bottom - top) * np.sin(x * freq + phase) * np.sin(x * freq * 0.37 + row)
        band = (np.abs(y - wave) < 0.008) & (x > 0.16) & (x < 0.84 - rng.uniform(0, 0.25))
        ink += band * 0.75
    ink *= noise(n, 4, 35) > 0.28  # the ink is flaking
    rgb = mix(paper, colour((40, 28, 20)), np.clip(ink, 0, 1) * 0.85)
    edge = np.minimum.reduce([x, 1 - x, y, 1 - y])
    rgb = rgb * np.clip(0.55 + edge * 7, 0, 1)[..., None]  # darker, frayed edges
    return picture(name, rgba_of(rgb))


def cork_tex(name):
    n = 128
    base = colour((166, 128, 86)) * (0.72 + noise(n, 5, 41) * 0.4 + noise(n, 2, 42) * 0.2)[..., None]
    base = mix(base, colour((96, 66, 40)), (noise(n, 4, 43) - 0.7) * 6)  # dark pores
    return picture(name, rgba_of(base))


def amber_murk(name):
    n = 128
    base = colour((190, 96, 14)) * (0.65 + noise(n, 30, 51) * 0.5)[..., None]
    base = mix(base, colour((62, 32, 10)), (noise(n, 12, 52) - 0.45) * 2.2)
    base = mix(base, colour((196, 130, 44)), (noise(n, 7, 53) - 0.7) * 3)
    return picture(name, rgba_of(base))


def rust_tex(name):
    n = 256
    if os.path.exists(RUST):
        source = bpy.data.images.load(RUST)
        w, h = source.size
        buf = np.empty(w * h * 4, np.float32)
        source.pixels.foreach_get(buf)
        bpy.data.images.remove(source)
        img = buf.reshape(h, w, 4)[::-1, :, :3].astype(float)[::w // n, ::w // n][:n, :n]
    else:
        img = colour((120, 64, 30)) * (0.5 + noise(n, 20, 61)[..., None])
    img = img * colour((150, 100, 66)) * (0.6 + noise(n, 30, 62) * 0.5)[..., None]
    img = mix(img, colour((34, 26, 24)), (noise(n, 5, 64) - 0.62) * 4)  # pitting and old black paint
    stripe = noise(n, 14, 63, sy=0.1)  # runs from under the seam
    img = mix(img, colour((52, 30, 20)), (stripe - 0.62) * 3)
    return picture(name, rgba_of(img))


# --- Materials -----------------------------------------------------------------


def material(name, image=None, color=(255, 255, 255), alpha=1.0, rough=0.6, metal=0.0, blend=False, spec=0.5):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (*lin(color), 1)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    bsdf.inputs['Alpha'].default_value = alpha
    bsdf.inputs['Specular IOR Level'].default_value = spec
    if image:
        node = mat.node_tree.nodes.new('ShaderNodeTexImage')
        node.image = image
        mat.node_tree.links.new(node.outputs['Color'], bsdf.inputs['Base Color'])
        if blend:
            mat.node_tree.links.new(node.outputs['Alpha'], bsdf.inputs['Alpha'])
    if not blend:
        mat.use_backface_culling = True
    if blend:
        mat.surface_render_method = 'BLENDED'
        mat.use_backface_culling = False
        mat.use_transparency_overlap = True
    return mat


# --- Geometry -----------------------------------------------------------------


def new_bm():
    bm = bmesh.new()
    bm.loops.layers.uv.new('UVMap')
    return bm


def lathe(profile, sides, at=(0, 0, 0), knurl=0.0, zrange=None, uspan=1.0, twist=0.0):
    """Rings of (height, radius) about Z, going round counter-clockwise. A radius of 0 closes to a point.
    Winding follows the profile: up the outside gives outward faces, and down the inside faces the cavity."""
    bm = new_bm()
    uv = bm.loops.layers.uv['UVMap']
    z0, z1 = zrange or (min(p[0] for p in profile), max(p[0] for p in profile))
    rings = []
    for i, (z, r) in enumerate(profile):
        if r <= 1e-9:
            rings.append([bm.verts.new((0, 0, z))] * sides)
        else:
            rings.append([bm.verts.new((r * (1 + knurl * (k % 2)) * math.cos(k / sides * TAU + twist * i),
                                        r * (1 + knurl * (k % 2)) * math.sin(k / sides * TAU + twist * i), z))
                          for k in range(sides)])
    for i, (a, b) in enumerate(zip(rings, rings[1:])):
        for k in range(sides):
            corners = [(a[k], (k, profile[i][0])), (a[(k + 1) % sides], (k + 1, profile[i][0])),
                       (b[(k + 1) % sides], (k + 1, profile[i + 1][0])), (b[k], (k, profile[i + 1][0]))]
            unique, seen = [], set()
            for vert, key in corners:
                if vert not in seen:
                    seen.add(vert)
                    unique.append((vert, key))
            if len(unique) < 3:
                continue
            face = bm.faces.new([v for v, _ in unique])
            flat = len({round(v.co.z, 6) for v, _ in unique}) == 1
            for loop, (_, (kk, zz)) in zip(face.loops, unique):
                if flat:  # a disc or washer: planar, so the texture does not streak into the pole
                    loop[uv].uv = (0.5 + loop.vert.co.x * 4, 0.5 + loop.vert.co.y * 4)
                else:
                    loop[uv].uv = (kk / sides * uspan, (zz - z0) / (z1 - z0))
    bmesh.ops.transform(bm, matrix=Matrix.Translation(at), verts=bm.verts)
    return bm


def blob(centre, radii, seed, rough=0.2, segs=8, rings=5):
    bm = new_bm()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=1.0, calc_uvs=True)
    rng = random.Random(seed)
    for v in bm.verts:
        bump = 1 + rng.uniform(-rough, rough)
        v.co = Vector((v.co.x * radii[0] * bump, v.co.y * radii[1] * bump, v.co.z * radii[2] * bump)) + Vector(centre)
    return bm


def label_strip(r, arc_centre, arc_half, z0, z1, segments, seed):
    """A worn paper label wrapped round the body, its top edge ragged and one corner torn."""
    bm = new_bm()
    uv = bm.loops.layers.uv['UVMap']
    rng = random.Random(seed)
    cols = []
    for i in range(segments + 1):
        a = arc_centre - arc_half + 2 * arc_half * i / segments
        top = z1 + rng.uniform(-0.003, 0.002)
        if i >= segments - 1:
            top -= 0.014 * (i - segments + 2) / 2  # the torn corner
        cols.append([bm.verts.new((math.cos(a) * r, math.sin(a) * r, z)) for z in (z0, (z0 + top) / 2, top)])
    for i in range(segments):
        for j in range(2):
            face = bm.faces.new((cols[i][j], cols[i + 1][j], cols[i + 1][j + 1], cols[i][j + 1]))
            for loop, (du, dv) in zip(face.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
                loop[uv].uv = ((i + du) / segments, (j + dv) / 2)
    return bm


class Model:
    def __init__(self):
        self.bm, self.materials = new_bm(), []

    def add(self, part, mat, crease=50):
        if mat not in self.materials:
            self.materials.append(mat)
        index = self.materials.index(mat)
        bmesh.ops.recalc_face_normals(part, faces=part.faces)
        for face in part.faces:
            face.material_index = index
        for edge in part.edges:  # smooth everywhere except across edges sharper than `crease` degrees
            edge.smooth = not (len(edge.link_faces) == 2 and edge.calc_face_angle(0) > math.radians(crease))
        data = bpy.data.meshes.new('part')
        part.to_mesh(data)
        part.free()
        self.bm.from_mesh(data)
        bpy.data.meshes.remove(data)

    def done(self, name):
        for face in self.bm.faces:
            face.smooth = True
        data = bpy.data.meshes.new(name)
        self.bm.to_mesh(data)
        for mat in self.materials:
            data.materials.append(mat)
        obj = bpy.data.objects.new(name, data)
        bpy.context.scene.collection.objects.link(obj)
        return obj


def shard(name, mat, at, normal, size, seed):
    """A thin irregular flat sliver (3 or 4 corners, one or two triangles) lying across `normal` at `at`."""
    rng = random.Random(seed)
    corners = rng.choice((3, 4))
    angles = sorted(rng.uniform(0, TAU) for _ in range(corners))
    while min(b - a for a, b in zip(angles, angles[1:] + [angles[0] + TAU])) < 0.9:  # no needles
        angles = sorted(rng.uniform(0, TAU) for _ in range(corners))
    stretch = rng.uniform(1.0, 1.7)
    pts = [(math.cos(a) * size * rng.uniform(0.5, 1.0) * stretch, math.sin(a) * size * rng.uniform(0.5, 1.0), 0) for a in angles]
    bm = new_bm()
    uv = bm.loops.layers.uv['UVMap']
    verts = [bm.verts.new(p) for p in pts]
    bm.faces.new(verts)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    for face in bm.faces:
        for loop in face.loops:
            loop[uv].uv = (0.5 + loop.vert.co.x / (size * 4), 0.5 + loop.vert.co.y / (size * 4))
    data = bpy.data.meshes.new(name)
    bm.to_mesh(data)
    bm.free()
    data.materials.append(mat)
    for p in data.polygons:
        p.use_smooth = False
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = at
    obj.rotation_euler = Vector(normal).to_track_quat('Z', 'Y').to_euler()
    obj.rotation_euler.rotate_axis('Z', rng.uniform(0, TAU))
    return obj


def assemble(root_name, body_obj, shards):
    root = bpy.data.objects.new(root_name, None)
    bpy.context.scene.collection.objects.link(root)
    for o in [body_obj] + shards:
        o.parent = root
    return root


def export(root, path):
    for o in bpy.context.scene.objects:
        o.select_set(False)
    for o in [root] + list(root.children_recursive):
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True,
                              export_animations=False, export_image_format='AUTO', export_apply=False)
    patch_glb(path)


def patch_glb(path):
    """Belt and braces: glass is alphaMode BLEND and double sided whatever the exporter decided."""
    raw = open(path, 'rb').read()
    magic, version, _ = struct.unpack('<4sII', raw[:12])
    jlen, _jtype = struct.unpack('<II', raw[12:20])
    doc = json.loads(raw[20:20 + jlen])
    for mat in doc['materials']:
        if 'glass' in mat['name']:
            mat['alphaMode'] = 'BLEND'
            mat['doubleSided'] = True
    blob_json = json.dumps(doc, separators=(',', ':')).encode()
    blob_json += b' ' * (-len(blob_json) % 4)
    rest = raw[20 + jlen:]
    out = struct.pack('<4sII', magic, version, 12 + 8 + len(blob_json) + len(rest)) \
        + struct.pack('<II', len(blob_json), 0x4E4F534A) + blob_json + rest
    open(path, 'wb').write(out)


# --- The bottle ---------------------------------------------------------------


def build_bottle():
    glass = material('bottle_glass', glass_dust('bottle_dust', (82, 98, 62), (255, 250, 235), 0.82, 7),
                     color=(52, 62, 34), alpha=0.62, rough=0.14, blend=True, spec=0.7)
    cork_m = material('bottle_cork', cork_tex('bottle_cork_tex'), rough=0.95)
    label_m = material('bottle_label', paper_label('bottle_label_tex'), rough=0.9)

    H = 0.300
    # One closed profile: out and up the outside, over the lip, down the inside to the base (wall about 3 mm).
    outer = [(0.007, 0.0), (0.0, 0.031), (0.004, 0.0392), (0.012, 0.0405), (0.140, 0.0405), (0.165, 0.0385),
             (0.185, 0.0320), (0.200, 0.0222), (0.212, 0.0150), (0.222, 0.0132), (0.262, 0.0130), (0.270, 0.0172),
             (0.282, 0.0178), (0.2865, 0.0150)]
    inner = [(0.2865, 0.0104), (0.262, 0.0098), (0.224, 0.0105), (0.205, 0.0165), (0.186, 0.0275), (0.163, 0.0345),
             (0.148, 0.0368), (0.030, 0.0372), (0.014, 0.0330), (0.014, 0.0)]
    body = Model()
    body.add(lathe(outer + inner, 20, zrange=(0, 0.2865)), glass, crease=32)
    body.add(lathe([(0.256, 0.0), (0.256, 0.0092), (0.285, 0.0101), (0.2955, 0.0118), (0.300, 0.0112), (0.300, 0.0)], 12), cork_m, crease=35)
    body.add(label_strip(0.0410, -math.pi / 2 + 0.05, 1.25, 0.052, 0.128, 9, 3), label_m)
    obj = body.done('Bottle_body')

    # Hidden in the cork, which is opaque: they are slivers standing on the bottle's axis at different turns.
    shards = []
    for i, (z, a, tilt) in enumerate(((0.276, 0.3, 0.0), (0.279, 1.4, 0.25), (0.274, 2.5, -0.2),
                                      (0.278, 3.6, 0.15), (0.275, 4.9, -0.3)), 1):
        n = Vector((math.cos(a), math.sin(a), tilt)).normalized()
        shards.append(shard(f'shard_{i}', glass, (0.0004 * math.cos(a), 0.0004 * math.sin(a), z), n, 0.0043, 100 + i))
    return assemble('Bottle', obj, shards)


# --- The jar ------------------------------------------------------------------


def build_jar():
    glass = material('jar_glass', glass_dust('jar_dust', (150, 170, 150), (255, 250, 235), 0.75, 17),
                     color=(96, 126, 100), alpha=0.42, rough=0.12, blend=True, spec=0.7)
    rust_m = material('jar_lid_rust', rust_tex('jar_lid_rust_tex'), rough=0.66, metal=0.6)
    amber_m = material('jar_contents', amber_murk('jar_contents_tex'), rough=0.35)

    outer = [(0.003, 0.0), (0.0, 0.032), (0.005, 0.0525), (0.014, 0.0551), (0.100, 0.0551), (0.114, 0.0535),
             (0.126, 0.0480), (0.140, 0.0425), (0.150, 0.0436), (0.155, 0.0430)]
    inner = [(0.155, 0.0385), (0.140, 0.0388), (0.128, 0.0430), (0.116, 0.0490), (0.104, 0.0516), (0.030, 0.0516),
             (0.016, 0.0480), (0.010, 0.0430), (0.010, 0.0)]
    body = Model()
    body.add(lathe(outer + inner, 22, zrange=(0, 0.155)), glass, crease=32)
    # The screw lid: a knurled skirt, then the flat top with a pressed rim.
    body.add(lathe([(0.1465, 0.0465), (0.1470, 0.0487), (0.1500, 0.0495), (0.1740, 0.0495), (0.1775, 0.0488),
                    (0.1800, 0.0440), (0.1800, 0.0)], 16, knurl=0.014), rust_m, crease=18)
    # Contents: murky preserve, a liquid with fruit breaking the surface.
    body.add(lathe([(0.0112, 0.0380), (0.0200, 0.0490), (0.0700, 0.0495), (0.0960, 0.0490),
                    (0.0985, 0.0300), (0.0990, 0.0)], 12, zrange=(0.01, 0.1)), amber_m)
    body.add(blob((-0.014, 0.010, 0.0960), (0.026, 0.022, 0.020), 5, 0.16), amber_m)
    body.add(blob((0.020, -0.012, 0.0930), (0.020, 0.018, 0.016), 6, 0.16, segs=8, rings=4), amber_m)
    obj = body.done('Jar_body')

    # Hidden inside the opaque contents: flat slivers lying at different angles through the jar's middle.
    shards = []
    for i, (z, a, tilt, off) in enumerate(((0.040, 0.5, 0.3, 0.012), (0.055, 1.7, -0.4, 0.010), (0.068, 2.9, 0.2, 0.014),
                                           (0.048, 4.0, 0.5, 0.011), (0.062, 5.3, -0.2, 0.013)), 1):
        n = Vector((math.cos(a), math.sin(a), tilt)).normalized()
        shards.append(shard(f'shard_{i}', glass, (off * math.cos(a + 1.2), off * math.sin(a + 1.2), z), n, 0.0105, 200 + i))
    return assemble('Jar', obj, shards)


# --- Build --------------------------------------------------------------------


def build():
    random.seed(7)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    os.makedirs(PROPS, exist_ok=True)
    root = build_bottle()
    export(root, os.path.join(PROPS, 'PROP_Bottle.glb'))
    for o in [root] + list(root.children_recursive):
        bpy.data.objects.remove(o)
    root = build_jar()
    export(root, os.path.join(PROPS, 'PROP_Jar.glb'))
    print('BUILT')


# --- Render: re-import the exported files, rainy night village lighting -----------


def render():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    os.makedirs(REVIEW, exist_ok=True)
    props = {}
    for name, x in (('Bottle', -0.11), ('Jar', 0.11)):
        before = set(scene.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(PROPS, f'PROP_{name}.glb'))
        new = set(scene.objects) - before
        root = next(o for o in new if o.name.startswith(name) and o.parent is None)
        root.location.x = x
        props[name] = root

    scene.render.engine = 'BLENDER_EEVEE'
    scene.eevee.taa_render_samples = 64
    scene.eevee.use_raytracing = True
    scene.view_settings.view_transform = 'AgX'
    scene.render.resolution_x, scene.render.resolution_y = 900, 900
    world = bpy.data.worlds.new('night')
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (0.010, 0.016, 0.035, 1)
    bg.inputs['Strength'].default_value = 0.25

    # Wet cobbles: dark, glossy.
    floor_m = bpy.data.materials.new('wet')
    floor_m.use_nodes = True
    b = floor_m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (0.006, 0.008, 0.011, 1)
    b.inputs['Roughness'].default_value = 0.32
    bpy.ops.mesh.primitive_plane_add(size=30)
    floor = bpy.context.object
    floor.data.materials.append(floor_m)

    def emitter(name, at, size, rgb, strength, face=(0, 0, 0)):
        bpy.ops.mesh.primitive_plane_add(size=1)
        o = bpy.context.object
        o.name = name
        o.scale = (size[0], size[1], 1)
        o.location = at
        o.rotation_euler = (Vector(face) - Vector(at)).to_track_quat('Z', 'Y').to_euler()
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        bs = m.node_tree.nodes['Principled BSDF']
        bs.inputs['Base Color'].default_value = (0, 0, 0, 1)
        bs.inputs['Emission Color'].default_value = (*rgb, 1)
        bs.inputs['Emission Strength'].default_value = strength
        o.data.materials.append(m)
        o.visible_camera = False  # seen only in reflections and refractions
        return o

    # Lit windows far behind, a lantern to one side: what the glass will actually pick up.
    emitter('window_a', (-0.5, 1.4, 0.35), (0.5, 0.35), (1.0, 0.62, 0.28), 8, (-0.1, 0, 0.1))
    emitter('window_b', (0.65, 1.5, 0.3), (0.3, 0.45), (1.0, 0.7, 0.35), 5, (0.1, 0, 0.1))

    lights = []
    for lname, kind, at, energy, tint, size in (
            ('moon', 'AREA', (-0.5, 0.9, 1.3), 28, (0.55, 0.68, 1.0), 1.2),
            ('lantern', 'POINT', (0.55, -0.45, 0.22), 7, (1.0, 0.58, 0.22), 0.05),
            ('rim', 'AREA', (0.4, 0.9, 0.6), 14, (0.5, 0.65, 1.0), 0.6)):
        data = bpy.data.lights.new(lname, kind)
        data.energy, data.color = energy, tint
        if kind == 'AREA':
            data.size = size
        else:
            data.shadow_soft_size = size
        o = bpy.data.objects.new(lname, data)
        scene.collection.objects.link(o)
        o.location = at
        o.rotation_euler = (Vector((0, 0, 0.1)) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()

    camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
    scene.collection.objects.link(camera)
    scene.camera = camera
    camera.data.lens = 70

    def shot(filename, target, distance, way=(0.5, -1.0, 0.45), res=(900, 900)):
        scene.render.resolution_x, scene.render.resolution_y = res
        w = Vector(way).normalized()
        camera.location = Vector(target) + w * distance
        camera.rotation_euler = (-w).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(REVIEW, filename)
        bpy.ops.render.render(write_still=True)

    def only(*names):
        for n, root in props.items():
            for o in [root] + list(root.children_recursive):
                o.hide_render = n not in names

    def hide_shards(hidden):
        for root in props.values():
            for o in root.children_recursive:
                if o.name.startswith('shard_'):
                    o.hide_render = hidden

    only('Bottle')
    props['Bottle'].location.x = 0
    shot('glass-bottle-3q.png', (0, 0, 0.14), 0.9)
    shot('glass-bottle-front.png', (0, 0, 0.14), 0.9, way=(0.0, -1.0, 0.12))
    only('Jar')
    props['Jar'].location.x = 0
    shot('glass-jar-3q.png', (0, 0, 0.09), 0.62)
    shot('glass-jar-front.png', (0, 0, 0.09), 0.62, way=(0.0, -1.0, 0.1))
    only('Bottle', 'Jar')
    props['Bottle'].location.x, props['Jar'].location.x = -0.07, 0.08
    shot('glass-pair.png', (0, 0, 0.12), 1.1, res=(1100, 800))

    # The shards, as the game might scatter them: lifted out of the walls, lying where they fell.
    only('Bottle', 'Jar')
    rng = random.Random(9)
    for n, root in props.items():
        for o in root.children:
            if o.type == 'MESH' and not o.name.startswith('shard_'):
                o.hide_render = True
    for n, root in props.items():
        root.location.x = 0
        for i, o in enumerate([c for c in root.children if c.name.startswith('shard_')]):
            o.parent = None
            o.matrix_world = Matrix.Identity(4)
            o.rotation_mode = 'XYZ'
            o.location = Vector((-0.07 + i * 0.036, -0.02 if n == 'Bottle' else 0.03, 0.001))
            o.rotation_euler = (0, 0, rng.uniform(0, TAU))
            o.scale = (1, 1, 1)
            o.hide_render = False
    shot('glass-shards.png', (0.0, 0.005, 0.0), 0.42, way=(0.0, -0.5, 1.0), res=(1100, 800))
    print('RENDERED')


if MODE == 'build':
    build()
else:
    render()
