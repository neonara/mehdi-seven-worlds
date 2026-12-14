"""
The Watcher, built from nothing: geometry, textures, skeleton, weights and clips.
Original work, so there is no third-party licence to record.

  blender -b --factory-startup --python build_watcher.py -- <out dir>

Writes watcher-raw.glb (compress it with optimise_watcher.mjs) and watcher-clips.json.
Blender axes: Z up, it faces -Y (glTF +Z), its own left is +X.
"""
import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector, noise

OUT = sys.argv[sys.argv.index('--') + 1]
os.makedirs(OUT, exist_ok=True)
FPS = 30
TAU = math.tau

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = FPS


def smooth(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


def jitter(x, y, z, scale=1.0):
    return noise.noise(Vector((x, y, z)) * scale)


# ---------------------------------------------------------------- skeleton ----

SIDES = {'L': 1, 'R': -1}
BONES = {}  # name: (head, tail, parent)


def bone(name, head, tail, parent=None):
    BONES[name] = (Vector(head), Vector(tail), parent)


bone('root', (0, 0, 0), (0, 0, 0.1))
bone('hips', (0, 0.02, 1.14), (0, 0.02, 1.30), 'root')
bone('spine', (0, 0.02, 1.30), (0, 0.045, 1.56), 'hips')
bone('chest', (0, 0.045, 1.56), (0, 0.0, 1.86), 'spine')
bone('neck', (0, 0.0, 1.86), (0, -0.095, 1.99), 'chest')
bone('head', (0, -0.095, 1.99), (0, -0.13, 2.22), 'neck')

FINGER_SPREAD = [-0.052, -0.018, 0.016, 0.047]
FINGER_LENGTH = [(0.135, 0.125), (0.160, 0.150), (0.150, 0.140), (0.115, 0.110)]

for s, x in SIDES.items():
    bone(f'clavicle.{s}', (0.04 * x, 0.0, 1.82), (0.21 * x, 0.0, 1.825), 'chest')
    bone(f'upperarm.{s}', (0.21 * x, 0.0, 1.825), (0.30 * x, 0.025, 1.31), f'clavicle.{s}')
    bone(f'forearm.{s}', (0.30 * x, 0.025, 1.31), (0.335 * x, -0.045, 0.80), f'upperarm.{s}')
    bone(f'hand.{s}', (0.335 * x, -0.045, 0.80), (0.338 * x, -0.062, 0.69), f'forearm.{s}')
    for i, (spread, (a, b)) in enumerate(zip(FINGER_SPREAD, FINGER_LENGTH)):
        base = Vector((0.338 * x, -0.062 + spread, 0.705))
        mid = base + Vector((-0.012 * x, -0.012 + spread * 0.25, -a))
        tip = mid + Vector((-0.030 * x, -0.045 + spread * 0.15, -b * 0.92))
        bone(f'finger{i}a.{s}', base, mid, f'hand.{s}')
        bone(f'finger{i}b.{s}', mid, tip, f'finger{i}a.{s}')
    bone(f'thumb_a.{s}', (0.318 * x, -0.085, 0.772), (0.295 * x, -0.145, 0.695), f'hand.{s}')
    bone(f'thumb_b.{s}', (0.295 * x, -0.145, 0.695), (0.275 * x, -0.165, 0.600), f'thumb_a.{s}')
    bone(f'thigh.{s}', (0.11 * x, 0.02, 1.12), (0.11 * x, 0.02, 0.60), 'hips')
    bone(f'shin.{s}', (0.11 * x, 0.02, 0.60), (0.11 * x, 0.02, 0.09), f'thigh.{s}')
    bone(f'foot.{s}', (0.11 * x, 0.02, 0.09), (0.12 * x, -0.19, 0.025), f'shin.{s}')

L_THIGH, L_SHIN = 0.52, 0.51

# ---------------------------------------------------------------- geometry ----

MATERIALS = ['cloth', 'skin', 'matte', 'glint']
verts, faces, face_uvs, face_mats, weights = [], [], [], [], []
shades = {}  # vertex index: brightness, 1 when absent


def add_vert(co, w):
    verts.append(Vector(co))
    total = sum(w.values()) or 1.0
    weights.append({k: v / total for k, v in w.items() if v > 1e-4})
    return len(verts) - 1


def add_face(ids, uvs, mat):
    faces.append(ids)
    face_uvs.append(uvs)
    face_mats.append(MATERIALS.index(mat))


def add_grid(rows, mat, closed=True, flip=False):
    """rows: list of rings, each a list of (co, weights, (u, v))."""
    ids = [[add_vert(co, w) for co, w, _ in ring] for ring in rows]
    n = len(rows[0])
    for r in range(len(rows) - 1):
        for c in range(n if closed else n - 1):
            d = (c + 1) % n
            quad = [ids[r][c], ids[r + 1][c], ids[r + 1][d], ids[r][d]]
            uv = [list(rows[r][c][2]), list(rows[r + 1][c][2]), list(rows[r + 1][d][2]), list(rows[r][d][2])]
            if d == 0:
                uv[2][0] += 1.0
                uv[3][0] += 1.0
            if flip:
                quad.reverse()
                uv.reverse()
            add_face(quad, uv, mat)
    return ids


def chain_weights(points, names, s, blend=0.07):
    """Weights for distance `s` along a polyline whose segments belong to `names`."""
    lengths = [(points[i + 1] - points[i]).length for i in range(len(names))]
    start = 0.0
    out = {}
    for i, (name, length) in enumerate(zip(names, lengths)):
        lo, hi = start, start + length
        inside = 1.0
        if i > 0:
            inside *= smooth(lo - blend, lo + blend, s)
        if i < len(names) - 1:
            inside *= 1 - smooth(hi - blend, hi + blend, s)
        if inside > 0:
            out[name] = inside
        start = hi
    return out or {names[-1]: 1.0}


def path_point(points, s):
    for i in range(len(points) - 1):
        length = (points[i + 1] - points[i]).length
        if s <= length or i == len(points) - 2:
            d = (points[i + 1] - points[i]).normalized()
            return points[i] + d * s, d
        s -= length


def tube(points, names, radius, mat, sides=10, rings=12, uv_v=(1.0, 0.0), end=None, ripple=0.0, blend=0.07, cap=False):
    """A lofted tube; `radius(t)` takes 0..1 along it, `end(angle)` lengthens or shortens the far end."""
    total = sum((points[i + 1] - points[i]).length for i in range(len(points) - 1))
    rows = []
    for r in range(rings + 1):
        t = r / rings
        ring = []
        for c in range(sides):
            a = c / sides * TAU
            s = total * t * (end(a) if end else 1.0)
            centre, d = path_point(points, s)
            side = d.orthogonal().normalized()
            # Keep the seam in the same place from ring to ring.
            side = (Vector((1, 0, 0)) - d * d.x).normalized() if abs(d.x) < 0.9 else side
            other = d.cross(side)
            rr = radius(t) * (1 + ripple * jitter(centre.x * 3 + math.cos(a), centre.z * 9, math.sin(a) * 2, 1.7))
            co = centre + (side * math.cos(a) + other * math.sin(a)) * rr
            ring.append((co, chain_weights(points, names, s, blend), (c / sides, lerp(uv_v[0], uv_v[1], t))))
        rows.append(ring)
    ids = add_grid(rows, mat, flip=True)
    if cap:
        for ring, row, flip in ((ids[0], rows[0], False), (ids[-1], rows[-1], True)):
            centre = sum((v[0] for v in row), Vector()) / len(row)
            mid = add_vert(centre, row[0][1])
            for c in range(sides):
                tri = [ring[c], ring[(c + 1) % sides], mid]
                if flip:
                    tri.reverse()
                add_face(tri, [[0.5, row[0][2][1]]] * 3, mat)


def profile(keys, z):
    """Piecewise-linear lookup in rows of (z, a, b, c), z descending."""
    if z >= keys[0][0]:
        return keys[0][1:]
    for hi, lo in zip(keys, keys[1:]):
        if z >= lo[0]:
            t = (hi[0] - z) / (hi[0] - lo[0])
            return tuple(lerp(a, b, t) for a, b in zip(hi[1:], lo[1:]))
    return keys[-1][1:]


def body_weights(x, y, z):
    """How cloth hanging on the body follows it."""
    s = 'L' if x >= 0 else 'R'
    w = {}
    if z > 1.60:
        arm = smooth(0.12, 0.30, abs(x)) * smooth(1.60, 1.80, z)
        w['chest'] = 1 - arm * 0.75
        w[f'clavicle.{s}'] = arm * 0.45
        w[f'upperarm.{s}'] = arm * 0.30
    elif z > 1.38:
        t = smooth(1.38, 1.60, z)
        w['chest'], w['spine'] = t, 1 - t
    elif z > 1.10:
        t = smooth(1.14, 1.38, z)
        w['spine'], w['hips'] = t, 1 - t
    else:
        leg = 0.97 * smooth(1.14, 0.84, z)
        left = smooth(-0.07, 0.07, x)
        low = 0.8 * smooth(0.72, 0.46, z)
        w['hips'] = 1 - leg
        for side, share in (('L', left), ('R', 1 - left)):
            w[f'thigh.{side}'] = leg * share * (1 - low)
            w[f'shin.{side}'] = leg * share * low
    return w


def garment(keys, hem, cols, rows, fold, seed, offset=0.0, gap=None):
    """A hanging layer: `keys` shape it by height, `hem(angle)` is where each column ends."""
    top = keys[0][0]
    out = []
    for r in range(rows + 1):
        t = r / rows
        ring = []
        for c in range(cols):
            a = c / cols * TAU  # 0 is the front
            bottom = hem(a)
            z = lerp(top, bottom, t)
            rx, ry, cy = profile(keys, z)
            depth = smooth(0.0, 0.75, t)
            phase = jitter(seed + z * 1.4, math.cos(a), math.sin(a), 1.3) * 2.6
            wave = 0.62 * math.sin(7 * a + phase + seed) + 0.38 * math.sin(15 * a - phase * 1.7 + z * 3)
            swell = 1 + fold * depth * wave + 0.05 * jitter(math.sin(a) * 4, math.cos(a) * 4, z * 7 + seed)
            x = math.sin(a) * (rx + offset) * swell
            y = cy - math.cos(a) * (ry + offset) * swell
            ring.append((Vector((x, y, z)), body_weights(x, y, z), (c / cols * 3.0, 1 - t)))
        out.append(ring)
    for ring in out:  # the u tiles three times, so the seam wraps at 3 rather than 1
        for i, (co, w, uv) in enumerate(ring):
            ring[i] = (co, w, uv)
    ids = [[add_vert(co, w) for co, w, _ in ring] for ring in out]
    for r in range(rows):
        for c in range(cols):
            d = (c + 1) % cols
            if gap and gap((c + 0.5) / cols * TAU, (r + 0.5) / rows):
                continue
            uv = [list(out[r][c][2]), list(out[r + 1][c][2]), list(out[r + 1][d][2]), list(out[r][d][2])]
            if d == 0:
                uv[2][0] = uv[3][0] = 3.0
            add_face([ids[r][c], ids[r + 1][c], ids[r + 1][d], ids[r][d]], uv, 'cloth')


def strip(anchor, length, width, sway, w, seed, mat='cloth', segments=5):
    """A torn ribbon of cloth hanging from `anchor`."""
    outward = Vector((anchor.x, anchor.y, 0)).normalized()
    across = outward.cross(Vector((0, 0, 1)))
    rows = []
    for i in range(segments + 1):
        t = i / segments
        centre = anchor + Vector((0, 0, -length * t)) + outward * (sway * t * t) + across * (0.03 * jitter(seed, t * 4, 0.3))
        half = across * (width * (1 - 0.75 * t) / 2)
        u = seed % 1.0
        rows.append([(centre - half, w, (u, 0.62 * (1 - t))), (centre + half, w, (u + 0.12, 0.62 * (1 - t)))])
    add_grid(rows, mat, closed=False)


# --- robe, shoulder cape, hanging rags

ROBE = [(1.90, 0.075, 0.070, -0.005), (1.82, 0.215, 0.125, 0.005), (1.70, 0.200, 0.140, 0.025),
        (1.50, 0.148, 0.112, 0.035), (1.28, 0.140, 0.110, 0.022), (1.02, 0.190, 0.158, 0.020),
        (0.72, 0.255, 0.235, 0.020), (0.30, 0.320, 0.295, 0.035)]


def robe_hem(a):
    front = math.exp(-((math.atan2(math.sin(a), math.cos(a))) / 0.30) ** 2)
    tatters = 0.15 * max(0.0, math.sin(11 * a + 1.3)) ** 5 + 0.09 * max(0.0, math.sin(23 * a)) ** 7
    return 0.40 + 0.11 * jitter(math.sin(a) * 2.3, math.cos(a) * 2.3, 0.7) - tatters + front * 0.42


garment(ROBE, robe_hem, cols=54, rows=26, fold=0.17, seed=1.0)

CAPE = [(1.94, 0.085, 0.085, -0.02), (1.86, 0.235, 0.150, -0.005), (1.76, 0.285, 0.175, 0.015),
        (1.62, 0.285, 0.195, 0.035), (1.35, 0.265, 0.215, 0.060)]


def cape_hem(a):
    back = (1 - math.cos(a)) / 2
    tatters = 0.12 * max(0.0, math.sin(9 * a + 0.4)) ** 3 + 0.07 * jitter(math.sin(a) * 5, math.cos(a) * 5, 2.0)
    return lerp(1.66, 1.38, back ** 1.6) - tatters


garment(CAPE, cape_hem, cols=48, rows=9, fold=0.11, seed=4.0, offset=0.012)

for i in range(20):
    a = TAU * (i + 0.5 * jitter(i * 0.7, 0.2, 0.9)) / 20
    cape = i % 2 == 0
    z = (cape_hem(a) if cape else robe_hem(a)) + 0.19
    rx, ry, cy = profile(CAPE if cape else ROBE, z)
    anchor = Vector((math.sin(a) * rx * 1.02, cy - math.cos(a) * ry * 1.02, z))
    length = 0.26 + 0.16 * abs(jitter(i * 1.9, 0.4, 0.1) * 2)
    if not cape:
        length = min(length, z - 0.12)
    strip(anchor, length, 0.055, 0.008, body_weights(anchor.x, anchor.y, anchor.z - length * 0.3), i * 0.37)

# --- arms, sleeves, legs, neck

for s, x in SIDES.items():
    shoulder, elbow, wrist = BONES[f'upperarm.{s}'][0], BONES[f'forearm.{s}'][0], BONES[f'hand.{s}'][0]
    # The sleeve covers the upper arm, so the arm only starts above the elbow.
    knob = lambda t: 1 + 0.55 * math.exp(-((t - 0.27) / 0.05) ** 2) + 0.35 * math.exp(-((t - 0.99) / 0.035) ** 2)
    tube([shoulder.lerp(elbow, 0.65), elbow, wrist], [f'upperarm.{s}', f'forearm.{s}'],
         lambda t: lerp(0.040, 0.021, t) * knob(t), 'skin', sides=9, rings=22, ripple=0.14, uv_v=(2.0, 0.0))

    start = shoulder + Vector((-0.040 * x, 0.005, -0.028))
    cut = elbow.lerp(wrist, 0.45)
    sleeve_end = lambda a, k=x: 1.0 - 0.10 * max(0.0, math.sin(5 * a + k)) ** 2 - 0.09 * abs(jitter(a * 3, k, 0.4))
    tube([start, elbow, cut], [f'upperarm.{s}', f'forearm.{s}'],
         lambda t: lerp(0.064, 0.050, smooth(0.0, 0.45, t)) + 0.030 * smooth(0.6, 1.0, t),
         'cloth', sides=16, rings=14, uv_v=(1.0, 0.02), end=sleeve_end, ripple=0.30, blend=0.10)
    for i in range(4):
        at = elbow.lerp(wrist, 0.22 + i * 0.07) + Vector((0.035 * x * math.cos(i * 2.1), 0.04 * math.sin(i * 2.1) + 0.02, -0.01))
        strip(at, 0.17 + 0.05 * (i % 3), 0.045, 0.02, {f'forearm.{s}': 1.0}, 7.3 + i + x)

    hip, knee, ankle = BONES[f'thigh.{s}'][0], BONES[f'shin.{s}'][0], BONES[f'foot.{s}'][0]
    leg_knob = lambda t: 1 + 0.45 * math.exp(-((t - 0.50) / 0.05) ** 2) + 0.3 * math.exp(-((t - 0.99) / 0.04) ** 2)
    tube([hip, knee, ankle], [f'thigh.{s}', f'shin.{s}'],
         lambda t: lerp(0.062, 0.027, t) * leg_knob(t), 'skin', sides=8, rings=16, ripple=0.12, uv_v=(2.0, 0.0))
    # Rags bound round the shins.
    tube([knee.lerp(ankle, 0.35), knee.lerp(ankle, 0.90)], [f'shin.{s}'],
         lambda t: lerp(0.040, 0.034, t), 'cloth', sides=10, rings=6, ripple=0.35, uv_v=(0.75, 0.45))

    ball = Vector((0.118 * x, -0.135, 0.028))
    heel = Vector((0.11 * x, 0.052, 0.038))
    tube([ankle + Vector((0, 0.004, 0.045)), ankle + Vector((0, -0.004, -0.028)), ball], [f'shin.{s}', f'foot.{s}'],
         lambda t: lerp(0.030, 0.027, t) + 0.010 * math.exp(-((t - 0.28) / 0.14) ** 2), 'skin', sides=8, rings=9,
         cap=True, blend=0.03)
    tube([ankle + Vector((0, 0, -0.022)), heel], [f'foot.{s}'], lambda t: lerp(0.034, 0.024, t), 'skin',
         sides=8, rings=3, cap=True)
    for i in (-1, 0, 1):
        a = ball + Vector((0.020 * i, 0, 0))
        b = a + Vector((0.016 * i * x * x, -0.095 + 0.015 * abs(i), -0.008))
        tube([a, b, b + Vector((0.004 * i, -0.040, -0.014))], [f'foot.{s}', f'foot.{s}'],
             lambda t: lerp(0.016, 0.002, t), 'skin', sides=5, rings=5, cap=True)

tube([Vector((0, 0.01, 1.80)), Vector((0, -0.035, 1.94)), Vector((0, -0.10, 2.02))], ['chest', 'neck'],
     lambda t: 0.052 - 0.012 * math.sin(t * math.pi), 'skin', sides=10, rings=10, ripple=0.25)

# --- head: a face that is nearly not there

HEAD = Vector((0, -0.112, 2.078))


def head_point(a, e):
    """a: around from the front, e: elevation."""
    d = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
    front = max(0.0, -d.y)
    jaw = 1 - 0.38 * smooth(0.05, -0.85, d.z)
    co = Vector((d.x * 0.074 * jaw, d.y * 0.090 * (0.9 + 0.1 * jaw), d.z * (0.108 if d.z > 0 else 0.118)))
    socket = sum(math.exp(-(((d.x - k * 0.37) / 0.23) ** 2 + ((d.z - 0.06) / 0.18) ** 2)) for k in (-1, 1)) * front
    cheek = sum(math.exp(-(((d.x - k * 0.46) / 0.17) ** 2 + ((d.z + 0.34) / 0.20) ** 2)) for k in (-1, 1)) * front
    mouth = math.exp(-((d.x / 0.20) ** 2 + ((d.z + 0.56) / 0.09) ** 2)) * front
    brow = math.exp(-((d.z - 0.27) / 0.09) ** 2) * front
    nose = math.exp(-((d.x / 0.09) ** 2 + ((d.z + 0.15) / 0.18) ** 2)) * front
    co.y += socket * 0.040 + cheek * 0.015 + mouth * 0.017 - brow * 0.012 - nose * 0.010
    co *= 1 + 0.035 * jitter(d.x * 5, d.y * 5, d.z * 5)
    # Only the cheekbones, nose and chin catch any light at all.
    shade = 0.15 + 0.06 * nose + 0.08 * smooth(-0.60, -0.95, d.z) - 0.19 * min(1.0, socket) - 0.10 * mouth
    shade *= 1 - 0.65 * smooth(0.20, 0.65, d.z)  # the hood's shadow over the brow
    return HEAD + co, socket, mouth, max(0.003, shade)


rows = []
HEAD_ROWS, HEAD_COLS = 20, 28
for r in range(HEAD_ROWS + 1):
    e = lerp(math.pi / 2 - 0.02, -math.pi / 2 + 0.02, r / HEAD_ROWS)
    ring = []
    for c in range(HEAD_COLS):
        a = c / HEAD_COLS * TAU
        co, socket, mouth, light = head_point(a, e)
        ring.append((co, {'head': 1.0}, (c / HEAD_COLS, 1 - r / HEAD_ROWS)))
        shades[len(verts) + r * HEAD_COLS + c] = light
    rows.append(ring)
ids = [[add_vert(co, w) for co, w, _ in ring] for ring in rows]
for r in range(HEAD_ROWS):
    for c in range(HEAD_COLS):
        d = (c + 1) % HEAD_COLS
        uv = [list(rows[r][c][2]), list(rows[r + 1][c][2]), list(rows[r + 1][d][2]), list(rows[r][d][2])]
        if d == 0:
            uv[2][0] = uv[3][0] = 1.0
        add_face([ids[r][c], ids[r + 1][c], ids[r + 1][d], ids[r][d]], uv, 'matte')

for k in (-1, 1):  # two faint points of light, deep in the sockets
    centre = HEAD + Vector((k * 0.026, -0.069, 0.010))
    tube([centre + Vector((0, 0, 0.0019)), centre + Vector((0, 0, -0.0019))], ['head'],
         lambda t: 0.0003 + 0.0018 * math.sin(t * math.pi), 'glint', sides=6, rings=4)

# --- hood: deep, peaked, falling onto the shoulders


def hood_surface(shrink, mat, flip):
    rows = []
    cols, depth = 40, 14
    for r in range(depth + 1):
        t = r / depth  # 0 rim, 1 back of the head
        ring = []
        for c in range(cols):
            a = c / cols * TAU  # 0 is the crown
            up, side = math.cos(a), math.sin(a)
            r_t = profile([(1.0, 0.012, 0, 0), (0.86, 0.098, 0, 0), (0.6, 0.158, 0, 0), (0.25, 0.168, 0, 0),
                           (0.0, 0.140, 0, 0)], t)[0]
            y = lerp(-0.298, 0.078, t)
            x = side * r_t * 0.90
            z = HEAD.z + 0.008 + up * r_t * (1.12 if up > 0 else 1.0)
            low = smooth(0.1, -0.85, up)  # the lower edge drapes onto the chest
            x *= 1 + 0.55 * low
            z -= low * (0.075 + 0.02 * t)
            y += low * 0.085 * (1 - t)
            peak = math.exp(-(a if a < math.pi else TAU - a) ** 2 / 0.35)
            z += peak * (0.042 * math.sin(math.pi * min(1.0, t * 1.15)) - 0.02 * (1 - t))
            y += peak * 0.050 * smooth(0.55, 1.0, t) - peak * 0.012 * (1 - smooth(0.0, 0.3, t))
            crease = 0.07 * jitter(side * 3.1, up * 3.1, t * 4.5) + 0.035 * math.sin(9 * a + t * 7)
            co = Vector((x, y, z))
            co = HEAD + (co - HEAD) * ((1 + crease * (0.4 + t)) * shrink)
            chest = smooth(2.02, 1.86, co.z)
            w = {'head': (1 - chest) * 0.85, 'neck': (1 - chest) * 0.15, 'chest': chest}
            ring.append((co, w, (c / cols * 2.0, lerp(0.5, 0.98, t))))
        rows.append(ring)
    ids = [[add_vert(co, w) for co, w, _ in ring] for ring in rows]
    for r in range(depth):
        for c in range(cols):
            d = (c + 1) % cols
            uv = [list(rows[r][c][2]), list(rows[r + 1][c][2]), list(rows[r + 1][d][2]), list(rows[r][d][2])]
            if d == 0:
                uv[2][0] = uv[3][0] = 2.0
            quad = [ids[r][c], ids[r][d], ids[r + 1][d], ids[r + 1][c]]
            uv = [uv[0], uv[3], uv[2], uv[1]]
            if flip:
                quad.reverse()
                uv.reverse()
            add_face(quad, uv, mat)
    return ids


hood_surface(1.0, 'cloth', False)
for ring in hood_surface(0.93, 'matte', True):
    shades.update({i: 0.004 for i in ring})

# --- hands: modelled as overlapping volumes, fused, then reduced


def segment_distance(p, a, b):
    ab = b - a
    t = min(1.0, max(0.0, (p - a).dot(ab) / ab.length_squared))
    return (p - a - ab * t).length


def capsule(bm_verts, bm_faces, a, b, ra, rb, sides=8, rings=4):
    d = (b - a).normalized()
    side = d.orthogonal().normalized()
    other = d.cross(side)
    start = len(bm_verts)
    stations = [(-0.7, 0.45), (-0.35, 0.85)] + [(i / rings, 1.0) for i in range(rings + 1)] + [(1.35, 0.85), (1.7, 0.45)]
    for t, k in stations:
        radius = lerp(ra, rb, min(1.0, max(0.0, t))) * k
        if t < 0:
            centre = a + d * (t * ra)
        elif t > 1:
            centre = b + d * ((t - 1) * rb)
        else:
            centre = a.lerp(b, t)
        for c in range(sides):
            angle = c / sides * TAU
            bm_verts.append(centre + (side * math.cos(angle) + other * math.sin(angle)) * radius)
    n = len(stations)
    for r in range(n - 1):
        for c in range(sides):
            d2 = (c + 1) % sides
            i = start + r * sides
            bm_faces.append([i + c, i + d2, i + sides + d2, i + sides + c])
    bm_faces.append([start + c for c in reversed(range(sides))])
    bm_faces.append([start + (n - 1) * sides + c for c in range(sides)])


for s, x in SIDES.items():
    hv, hf = [], []
    wrist, knuckle = BONES[f'hand.{s}'][0], BONES[f'hand.{s}'][1]
    capsule(hv, hf, wrist + Vector((0, 0, 0.04)), wrist, 0.020, 0.028)
    names = [f'hand.{s}', f'forearm.{s}']
    for i in range(4):
        base, mid = BONES[f'finger{i}a.{s}'][:2]
        tip = BONES[f'finger{i}b.{s}'][1]
        capsule(hv, hf, wrist + Vector((0, FINGER_SPREAD[i] * 0.3, -0.012)), base, 0.021, 0.016)
        capsule(hv, hf, base, mid, 0.0135, 0.0105)
        capsule(hv, hf, mid, tip, 0.0105, 0.0055)
        capsule(hv, hf, base, base.lerp(mid, 0.08), 0.0175, 0.016)  # knuckle
        capsule(hv, hf, mid.lerp(base, 0.06), mid.lerp(tip, 0.06), 0.0140, 0.0138)  # joint
        names += [f'finger{i}a.{s}', f'finger{i}b.{s}']
    ta, tm = BONES[f'thumb_a.{s}'][:2]
    tt = BONES[f'thumb_b.{s}'][1]
    capsule(hv, hf, wrist, ta, 0.022, 0.019)
    capsule(hv, hf, ta, tm, 0.0165, 0.0125)
    capsule(hv, hf, tm, tt, 0.0125, 0.0060)
    capsule(hv, hf, tm.lerp(ta, 0.08), tm.lerp(tt, 0.08), 0.0158, 0.0155)
    names += [f'thumb_a.{s}', f'thumb_b.{s}']

    mesh = bpy.data.meshes.new('hand')
    mesh.from_pydata(hv, [], hf)
    obj = bpy.data.objects.new('hand', mesh)
    scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    remesh = obj.modifiers.new('fuse', 'REMESH')
    remesh.mode, remesh.voxel_size = 'VOXEL', 0.0052
    relax = obj.modifiers.new('relax', 'SMOOTH')
    relax.factor, relax.iterations = 0.5, 2

    def evaluated():
        return obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()

    dense = evaluated()
    dense.calc_loop_triangles()
    reduce = obj.modifiers.new('reduce', 'DECIMATE')
    reduce.ratio = min(1.0, 1800 / len(dense.loop_triangles))
    final = evaluated()
    final.calc_loop_triangles()

    base_index = len(verts)
    segments = [(n, BONES[n][0], BONES[n][1]) for n in names]
    for v in final.vertices:
        co = v.co.copy()
        near = sorted(((segment_distance(co, a, b), n) for n, a, b in segments))[:3]
        w = {n: 1.0 / (d + 0.004) ** 5 for d, n in near}
        add_vert(co, w)
    for tri in final.loop_triangles:
        cos = [final.vertices[i].co for i in tri.vertices]
        us = [math.atan2(c.y - wrist.y, c.x - wrist.x) / TAU + 0.5 for c in cos]
        if max(us) - min(us) > 0.5:
            us = [u + 1 if u < 0.5 else u for u in us]
        add_face([base_index + i for i in tri.vertices], [[u, c.z * 2.5] for u, c in zip(us, cos)], 'skin')
    bpy.data.objects.remove(obj)

    # Long dark nails, hooked inwards.
    tips = [f'finger{i}b.{s}' for i in range(4)] + [f'thumb_b.{s}']
    for name in tips:
        head, tail, _ = BONES[name]
        d = (tail - head).normalized()
        hook = tail + d * 0.028 + Vector((-0.012 * x, -0.004, -0.004))
        first = len(verts)
        tube([tail - d * 0.006, tail + d * 0.014, hook], [name, name],
             lambda t: lerp(0.0064, 0.0004, t), 'matte', sides=5, rings=4, blend=0.004)
        shades.update({i: 0.02 for i in range(first, len(verts))})

# ---------------------------------------------------------------- textures ----

rng = np.random.default_rng(1717)


def value_noise(size, fx, fy):
    """Tiles in both directions."""
    grid = rng.random((fy, fx))
    y, x = np.mgrid[0:size, 0:size].astype(np.float32)
    x, y = x * fx / size, y * fy / size
    x0, y0 = x.astype(int), y.astype(int)
    tx, ty = x - x0, y - y0
    tx, ty = tx * tx * (3 - 2 * tx), ty * ty * (3 - 2 * ty)
    at = lambda i, j: grid[j % fy, i % fx]
    top = at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx
    bottom = at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx
    return top * (1 - ty) + bottom * ty


def fbm(size, fx, fy, octaves=4):
    total, amp, norm = 0, 1.0, 0.0
    for o in range(octaves):
        total = total + value_noise(size, fx << o, fy << o) * amp
        norm += amp
        amp *= 0.55
    return total / norm


def normal_from(height, strength):
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength
    n = np.dstack([-dx, -dy, np.ones_like(height)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return n * 0.5 + 0.5


def image(name, rgb, alpha=None, data=False):
    h, w = rgb.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=alpha is not None)
    if data:
        img.colorspace_settings.name = 'Non-Color'
    rgba = np.ones((h, w, 4), np.float32)
    rgba[..., :3] = np.clip(rgb, 0, 1)
    if alpha is not None:
        rgba[..., 3] = alpha
    img.pixels.foreach_set(rgba.ravel())
    img.filepath_raw = os.path.join(OUT, f'{name}.png')
    img.file_format = 'PNG'
    img.save()
    img.pack()
    return img


def colour(c):
    return np.array(c, np.float32) / 255


def mix(a, b, t):
    return a + (b - a) * t[..., None]


# Cloth. v = 0 (first row) is the hem: mud, fraying and holes live there.
N = 1024
v = (np.arange(N, dtype=np.float32) / N)[:, None] * np.ones((1, N), np.float32)
x = np.arange(N, dtype=np.float32)[None, :] * np.ones((N, 1), np.float32)
y = x.T
warp = fbm(N, 16, 16)
weave = (np.sin((x + warp * 14) * TAU / 5.0) * 0.5 + np.sin((y + warp * 11) * TAU / 5.0) * 0.5) * 0.5 + 0.5
threads = value_noise(N, 420, 40) * 0.6 + value_noise(N, 40, 420) * 0.4
creases = fbm(N, 20, 5, 4)
stain = smooth_np = np.clip((fbm(N, 6, 6, 5) - 0.50) * 5, 0, 1)
cloth = colour((31, 30, 31)) * (0.72 + 0.34 * weave + 0.30 * (threads - 0.5))[..., None]
cloth = mix(cloth, colour((15, 14, 15)), stain * 0.85)
worn = np.clip((fbm(N, 9, 9, 5) - 0.56) * 4, 0, 1) * np.clip((threads - 0.45) * 3, 0, 1)
cloth = mix(cloth, colour((74, 72, 70)), worn * 0.55)
cloth *= (0.80 + 0.40 * creases)[..., None]
mud = np.clip((0.34 - v) * 4 + (fbm(N, 14, 14, 4) - 0.5) * 2.2, 0, 1)
cloth = mix(cloth, colour((36, 33, 30)) * (0.7 + 0.6 * warp)[..., None], mud * 0.65)

fray = value_noise(N, 150, 6) * 0.65 + value_noise(N, 340, 24) * 0.35
alpha = np.ones((N, N), np.float32)
alpha[fray * 0.17 > v + 0.004] = 0
holes = (fbm(N, 24, 18, 4) > 0.705) & (v < 0.42) & (fbm(N, 5, 5) > 0.45)
alpha[holes] = 0

height = weave * 0.20 + creases * 3.2 + threads * 0.25 + stain * 0.2
wet = np.clip((fbm(N, 7, 7, 4) - 0.52) * 5, 0, 1)
rough = 0.93 - 0.36 * wet
cloth_maps = (image('T_Watcher_cloth_albedo', cloth, alpha),
              image('T_Watcher_cloth_normal', normal_from(height, 1.6), data=True),
              image('T_Watcher_cloth_rough', np.dstack([np.ones_like(rough), rough, np.zeros_like(rough)]), data=True))

# Skin: bloodless, blotched, veined.
M = 512
mottle = fbm(M, 8, 8, 5)
veins = np.clip(1 - np.abs(fbm(M, 7, 11, 4) - 0.5) * 22, 0, 1)
bruise = np.clip((fbm(M, 5, 5, 4) - 0.55) * 4, 0, 1)
pores = value_noise(M, 170, 170)
skin = colour((100, 98, 95)) * (0.66 + 0.68 * mottle)[..., None]
skin = mix(skin, colour((66, 56, 68)), veins * 0.55)
skin = mix(skin, colour((76, 58, 52)), bruise * 0.65)
grime = np.clip((fbm(M, 12, 12, 5) - 0.54) * 5, 0, 1)
skin = mix(skin, colour((38, 33, 28)), grime * 0.7)
skin_maps = (image('T_Watcher_skin_albedo', skin),
             image('T_Watcher_skin_normal', normal_from(mottle * 2.2 + veins * 0.7 + pores * 0.35, 1.5), data=True),
             None)

# ---------------------------------------------------------------- materials ----


def material(name, maps=None, color=(0.5, 0.5, 0.5), roughness=0.8, specular=0.25, emission=None, strength=0.0):
    mat = bpy.data.materials.new(f'M_Watcher_{name}')
    mat.use_nodes = True
    mat.use_backface_culling = False
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = nodes['Principled BSDF']
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Specular IOR Level'].default_value = specular
    bsdf.inputs['Base Color'].default_value = (*color, 1)
    if maps:
        albedo, normal, rough = maps
        tex = nodes.new('ShaderNodeTexImage')
        tex.image = albedo
        shade = nodes.new('ShaderNodeAttribute')
        shade.attribute_name = 'shade'
        tint = nodes.new('ShaderNodeMix')
        tint.data_type, tint.blend_type = 'RGBA', 'MULTIPLY'
        tint.inputs['Factor'].default_value = 1.0
        links.new(tex.outputs['Color'], tint.inputs['A'])
        links.new(shade.outputs['Color'], tint.inputs['B'])
        links.new(tint.outputs['Result'], bsdf.inputs['Base Color'])
        if albedo.depth == 32:
            links.new(tex.outputs['Alpha'], bsdf.inputs['Alpha'])
        nmap = nodes.new('ShaderNodeTexImage')
        nmap.image = normal
        bump = nodes.new('ShaderNodeNormalMap')
        links.new(nmap.outputs['Color'], bump.inputs['Color'])
        links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
        if rough:
            rmap = nodes.new('ShaderNodeTexImage')
            rmap.image = rough
            split = nodes.new('ShaderNodeSeparateColor')
            links.new(rmap.outputs['Color'], split.inputs['Color'])
            links.new(split.outputs['Green'], bsdf.inputs['Roughness'])
    if emission:
        bsdf.inputs['Emission Color'].default_value = (*emission, 1)
        bsdf.inputs['Emission Strength'].default_value = strength
    return mat


materials = [
    material('cloth', cloth_maps, specular=0.08),
    material('skin', skin_maps, roughness=0.62, specular=0.18),
    material('matte', skin_maps, roughness=1.0, specular=0.0),
    material('glint', color=(0.01, 0.01, 0.01), roughness=0.4, emission=(0.62, 0.68, 0.62), strength=0.7),
]

# ---------------------------------------------------------------- assemble ----

arm_data = bpy.data.armatures.new('WatcherRig')
rig = bpy.data.objects.new('WatcherRig', arm_data)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')
for name, (head, tail, parent) in BONES.items():
    b = arm_data.edit_bones.new(name)
    b.head, b.tail = head, tail
    if parent:
        b.parent = arm_data.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')

mesh = bpy.data.meshes.new('Watcher')
mesh.from_pydata(verts, [], faces)
for mat in materials:
    mesh.materials.append(mat)
uv_layer = mesh.uv_layers.new(name='UVMap')
for poly, uvs, index in zip(mesh.polygons, face_uvs, face_mats):
    poly.material_index = index
    poly.use_smooth = True
    for loop, uv in zip(poly.loop_indices, uvs):
        uv_layer.data[loop].uv = uv
assert len(mesh.polygons) == len(faces), 'a face was rejected'
shade_layer = mesh.color_attributes.new('shade', 'FLOAT_COLOR', 'POINT')
for i, v in enumerate(mesh.vertices):
    k = shades.get(i)
    if k is None:
        x_, z_ = abs(v.co.x), v.co.z
        if x_ > 0.15:  # arms: in the dark inside the sleeve, grimy at the fingers
            k = (1.0 - 0.78 * smooth(1.02, 1.14, z_)) * (1.0 - 0.55 * smooth(0.66, 0.45, z_))
        else:  # legs, neck and feet: dark under the robe
            k = 1.0 - 0.72 * smooth(0.42, 0.62, z_)
    shade_layer.data[i].color = (k, k, k, 1)
body = bpy.data.objects.new('Watcher', mesh)
scene.collection.objects.link(body)
body.parent = rig
groups = {name: body.vertex_groups.new(name=name) for name in BONES if name != 'root'}
for i, w in enumerate(weights):
    best = sorted(w.items(), key=lambda kv: -kv[1])[:4]
    total = sum(k for _, k in best)
    for name, k in best:
        groups[name].add([i], k / total, 'REPLACE')
body.modifiers.new('rig', 'ARMATURE').object = rig

# ---------------------------------------------------------------- animation ----

REST = {b.name: b.matrix_local.to_quaternion() for b in arm_data.bones}


def rot(x=0.0, y=0.0, z=0.0):
    """About the model's axes. +x leans an upright bone forward and swings a hanging one back."""
    return Quaternion((0, 0, 1), z) @ Quaternion((0, 1, 0), y) @ Quaternion((1, 0, 0), x)


def arm(pose, s, swing=0.0, out=0.0, elbow=0.0, wrist=0.0, curl=0.25, twist=0.0):
    k = SIDES[s]
    pose[f'upperarm.{s}'] = (swing, -out * k, twist * k)
    pose[f'forearm.{s}'] = (elbow, 0, 0)
    pose[f'hand.{s}'] = (wrist, 0, 0)
    for i in range(4):
        c = curl * (0.8 + 0.18 * i)
        pose[f'finger{i}a.{s}'] = (-c * 0.35, c * k, 0)
        pose[f'finger{i}b.{s}'] = (-c * 0.55, c * 1.15 * k, 0)
    pose[f'thumb_a.{s}'] = (curl * 0.2, curl * 0.45 * k, 0)
    pose[f'thumb_b.{s}'] = (curl * 0.3, curl * 0.6 * k, 0)


def legs(pose, hips, feet):
    """Two-bone IK in the side view. feet: {side: (forward, height, toe pitch)}."""
    hy, hz = hips['y'], hips['z']
    pitch = pose['hips'][0]
    for s, (forward, height, toe) in feet.items():
        f = forward + hy
        down = 1.12 + hz - height
        dist = min(L_THIGH + L_SHIN - 1e-4, max(0.12, math.hypot(f, down)))
        base = math.atan2(f, down)
        a = math.acos(max(-1, min(1, (L_THIGH ** 2 + dist ** 2 - L_SHIN ** 2) / (2 * L_THIGH * dist))))
        b = math.acos(max(-1, min(1, (L_SHIN ** 2 + dist ** 2 - L_THIGH ** 2) / (2 * L_SHIN * dist))))
        thigh, shin = base + a, base - b
        pose[f'thigh.{s}'] = (-thigh - pitch, 0, 0)
        pose[f'shin.{s}'] = (thigh - shin, 0, 0)
        pose[f'foot.{s}'] = (shin + toe, 0, 0)


def gait(phase, speed, period, duty, lift):
    """Where each foot is; during stance it moves back at exactly the ground speed."""
    stride = speed * period * duty
    feet = {}
    for s, offset in (('L', 0.0), ('R', 0.5)):
        p = (phase + offset) % 1.0
        if p < duty:
            q = p / duty
            feet[s] = (stride / 2 - stride * q, 0.09, 0.0)
        else:
            q = (p - duty) / (1 - duty)
            forward = -stride / 2 + stride * (q * q * (3 - 2 * q))
            feet[s] = (forward, 0.09 + lift * math.sin(math.pi * q), 0.55 * math.sin(math.pi * q) * (1 - q))
    return feet


PLANTED = {'L': (0.03, 0.09, 0.0), 'R': (-0.05, 0.09, 0.0)}


def stance(t):
    """The way it holds itself when nothing is happening."""
    breath = math.sin(TAU * t / 4)
    pose = {'hips': (0.03, 0, 0), 'spine': (0.12 + 0.015 * breath, 0, 0), 'chest': (0.17 + 0.025 * breath, 0, 0),
            'neck': (0.10, 0, 0), 'head': (-0.18, 0.10, 0)}
    arm(pose, 'L', swing=-0.07, out=0.07, elbow=-0.14, curl=0.28)
    arm(pose, 'R', swing=-0.10, out=0.06, elbow=-0.20, curl=0.34)
    return pose, {'y': 0.0, 'z': -0.035}, PLANTED


def idle(t):
    pose, hips, feet = stance(t)
    sway = math.sin(TAU * t / 4)
    pose['head'] = (-0.18, 0.10 + 0.13 * sway, 0.10 * math.sin(TAU * t / 4 + 1.2))
    # A sudden, wrong little twitch once a loop.
    twitch = math.exp(-((t - 2.7) / 0.07) ** 2)
    pose['head'] = (pose['head'][0] - 0.10 * twitch, pose['head'][1] + 0.30 * twitch, pose['head'][2])
    for s in SIDES:
        arm(pose, s, swing=-0.08 + 0.02 * sway, out=0.065, elbow=-0.17,
            curl=0.30 + 0.22 * math.sin(TAU * t / 2 + SIDES[s]) * smooth(1.0, 2.0, t) * smooth(4.0, 3.0, t))
    hips = {'y': 0.012 * sway, 'z': -0.035}
    return pose, hips, feet


def walk(t, speed=1.3, period=1.1, duty=0.60, crouch=0.11, lift=0.13):
    p = t / period
    s2 = math.sin(TAU * p)
    pose = {'hips': (0.08, 0.03 * s2, 0.08 * s2), 'spine': (0.14, -0.02 * s2, -0.05 * s2),
            'chest': (0.20, -0.02 * s2, -0.09 * s2), 'neck': (0.12, 0, 0.02 * s2), 'head': (-0.34, 0.08, 0.02 * s2)}
    for s, k in SIDES.items():
        swing = 0.20 * math.cos(TAU * p) * k
        arm(pose, s, swing=swing - 0.10, out=0.08, elbow=-0.18 - 0.08 * max(0, -swing), curl=0.30)
    hips = {'y': 0.0, 'z': -crouch + 0.022 * math.cos(2 * TAU * p)}
    return pose, hips, gait(p, speed, period, duty, lift)


def run(t):
    speed, period, duty = 4.2, 0.64, 0.36
    p = t / period
    s2 = math.sin(TAU * p)
    pose = {'hips': (0.24, 0.04 * s2, 0.12 * s2), 'spine': (0.22, 0, -0.08 * s2), 'chest': (0.24, 0, -0.14 * s2),
            'neck': (0.04, 0, 0), 'head': (-0.62, 0.14, 0.03 * s2)}
    for s, k in SIDES.items():
        pump = math.cos(TAU * p) * k
        arm(pose, s, swing=-0.45 + 0.40 * pump, out=0.14, elbow=-0.70 - 0.25 * pump, wrist=-0.2,
            curl=0.02 + 0.10 * max(0, pump))
    hips = {'y': -0.02, 'z': -0.15 + 0.05 * math.cos(2 * TAU * p + 0.9)}
    return pose, hips, gait(p, speed, period, duty, 0.26)


def alert(t):
    """It straightens, and its head arrives before the rest of it."""
    pose, hips, feet = stance(0)
    head = smooth(0.0, 0.16, t)
    body_up = smooth(0.12, 0.55, t)
    shake = 0.035 * math.sin(t * 55) * math.exp(-((t - 0.45) / 0.25) ** 2)
    pose['spine'] = (0.12 - 0.13 * body_up, 0, 0)
    pose['chest'] = (0.17 - 0.16 * body_up, 0, 0)
    pose['neck'] = (0.10 - 0.02 * head, 0, 0)
    pose['head'] = (-0.18 + 0.10 * head, 0.10 + 0.34 * head + shake, 0)
    for s in SIDES:
        arm(pose, s, swing=-0.07 + 0.10 * body_up, out=0.07 + 0.14 * body_up, elbow=-0.14 - 0.14 * body_up,
            curl=0.28 - 0.30 * body_up)
    hips = {'y': 0.0, 'z': -0.035 + 0.03 * body_up}
    return pose, hips, feet


def investigate(t):
    """A low, quick creep, nosing from side to side."""
    pose, hips, feet = walk(t, speed=2.2, period=0.85, duty=0.54, crouch=0.17, lift=0.18)
    scan = math.sin(TAU * t / 1.7)
    pose['spine'] = (0.28, 0, pose['spine'][2])
    pose['chest'] = (0.34, 0, pose['chest'][2] + 0.14 * scan)
    pose['neck'] = (0.10, 0, 0.28 * scan)
    pose['head'] = (-0.62, 0.30 * scan, 0.42 * scan)
    arm(pose, 'L', swing=-0.60 + 0.12 * scan, out=0.16, elbow=-0.45, curl=0.10)
    arm(pose, 'R', swing=-0.42 - 0.12 * scan, out=0.14, elbow=-0.65, curl=0.22)
    return pose, hips, feet


def search(t):
    """Stooped, turning its whole upper body, one hand feeling ahead."""
    look = math.sin(TAU * t / 4)
    reach = smooth(0.4, 1.4, t) - smooth(2.6, 3.6, t)
    pose = {'hips': (0.16, 0, 0.07 * look), 'spine': (0.26, 0, 0.11 * look), 'chest': (0.30, 0, 0.13 * look),
            'neck': (0.06, 0, 0.36 * look), 'head': (-0.50, 0.28 * math.sin(TAU * t / 2), 0.56 * look)}
    arm(pose, 'L', swing=-0.20 - 0.45 * reach, out=0.02, elbow=-0.30 - 0.60 * reach, wrist=-0.35 * reach,
        curl=0.30 - 0.25 * reach)
    arm(pose, 'R', swing=-0.22, out=0.12, elbow=-0.40, curl=0.45 + 0.20 * math.sin(TAU * t))
    return pose, {'y': 0.02 * look, 'z': -0.20}, {'L': (0.16, 0.09, 0), 'R': (-0.18, 0.09, 0)}


def world_of(pose, names):
    q = Quaternion()
    for name in names:
        v = pose.get(name, (0, 0, 0))
        q = q @ (v if isinstance(v, Quaternion) else rot(*v))
    return q


def aimed(pose, s, upper, fore):
    """Arm rotations that point the two bones along the given directions."""
    parents = world_of(pose, ['hips', 'spine', 'chest', f'clavicle.{s}'])
    out, above = {}, parents
    for name, target in ((f'upperarm.{s}', upper), (f'forearm.{s}', fore)):
        rest = (BONES[name][1] - BONES[name][0]).normalized()
        out[name] = rest.rotation_difference(above.inverted() @ Vector(target).normalized())
        above = above @ out[name]
    return out


def attack(t):
    """0.8 s of warning with both claws raised beside its head, a fast rake down, then a slow recovery.
    It stays narrower than a house door (1.6 m) and below its lintel (2.4 m)."""
    up = smooth(0.0, 0.50, t)
    strike = smooth(0.77, 0.92, t)
    back = smooth(1.25, 2.00, t)
    base, _, _ = stance(0)
    tremor = 0.05 * math.sin(t * 48) * smooth(0.35, 0.65, t) * (1 - strike)
    lean = -0.16 * up * (1 - strike) + 0.15 * strike
    pose = {'hips': (0.03 + lean * 0.4, 0, 0), 'spine': (0.12 + lean * 0.8, 0, 0), 'chest': (0.17 + lean, 0, 0),
            'neck': (0.10, 0, 0), 'head': (-0.18 - 0.20 * up - 0.28 * strike, 0.10 + tremor * 2, 0)}
    for s in SIDES:
        arm(pose, s, wrist=-0.30 * up + 0.45 * strike, curl=lerp(lerp(0.28, -0.18, up), 0.62, strike))
    for name in pose:
        if not name.startswith(('upperarm', 'forearm')):
            rest = base.get(name, (0, 0, 0))
            pose[name] = tuple(lerp(a, b, back) for a, b in zip(pose[name], rest))
    for s, k in SIDES.items():
        # The arms are blended as directions, not as joint rotations: rotations would
        # carry them out sideways on the way, wider than the doorway.
        hang = (Vector((0.10 * k, 0.02, -1.0)), Vector((0.07 * k, -0.14, -1.0)))
        drawn = (Vector((0.34 * k, 0.78, -0.22 + tremor)), Vector((0.04 * k, -0.80, 0.58)))
        raked = (Vector((0.10 * k, -0.42, -0.90)), Vector((0.03 * k, -0.55, -0.83)))
        upper, fore = (
            h.normalized().lerp(d.normalized(), up).lerp(r.normalized(), strike).lerp(h.normalized(), back)
            for h, d, r in zip(hang, drawn, raked))
        posed = aimed(pose, s, upper, fore)
        weight = smooth(0.0, 0.3, up) * (1 - smooth(0.7, 1.0, back))
        for name in (f'upperarm.{s}', f'forearm.{s}'):
            pose[name] = rot(*base[name]).slerp(posed[name], weight)
    hips = {'y': lerp(0.05 * up * (1 - strike) - 0.12 * strike, 0.0, back),
            'z': lerp(-0.035 - 0.07 * strike, -0.035, back)}
    step = strike * (1 - back)
    return pose, hips, {'L': (0.03 + 0.34 * step, 0.09 + 0.10 * math.sin(math.pi * step), 0), 'R': PLANTED['R']}


def stunned(t):
    """Knocked back off the blow, its arms flung loose behind it, then it gathers itself, stooped,
    shaking its head. The first half second is what a light hit shows."""
    hit = smooth(0.0, 0.13, t)
    settle = smooth(0.30, 0.95, t)
    reel = hit * (1 - settle)
    shake = math.sin(t * 24) * math.exp(-max(0.0, t - 0.5) * 1.6) * settle
    sway = math.sin(TAU * t / 1.5)
    lean = -0.24 * reel + 0.07 * settle
    pose = {'hips': (0.03 + lean * 0.4, 0.05 * sway * settle, 0.16 * reel),
            'spine': (0.12 + lean * 0.8, 0.14 * reel + 0.07 * sway * settle, 0.22 * reel),
            'chest': (0.17 + lean, 0.10 * reel, 0.34 * reel + 0.08 * sway * settle),
            'neck': (0.10 - 0.08 * reel + 0.04 * settle, 0.24 * reel, 0.22 * reel),
            'head': (-0.18 - 0.10 * reel + 0.10 * settle, 0.10 + 0.50 * reel, 0.48 * reel + 0.24 * shake)}
    base, _, _ = stance(0)
    for s, k in SIDES.items():
        arm(pose, s, wrist=0.35 * reel, curl=lerp(0.28, -0.10, reel) + 0.20 * settle)
        # The arm on the side that was hit flies furthest. Blended as directions, so that
        # neither swings out wider than a doorway on the way.
        far = 1.0 if k < 0 else 0.55
        hang = (Vector((0.10 * k, 0.02, -1.0)), Vector((0.07 * k, -0.14, -1.0)))
        flung = (Vector((0.30 * k, 0.45 + 0.40 * far, -0.80 + 0.35 * far)),
                 Vector((0.20 * k, 0.20 + 0.30 * far, -0.90)))
        loose = (Vector((0.12 * k, -0.22, -1.0)), Vector((0.05 * k, -0.42, -0.90)))
        upper, fore = (h.normalized().lerp(f.normalized(), hit).lerp(low.normalized(), settle)
                       for h, f, low in zip(hang, flung, loose))
        posed = aimed(pose, s, upper, fore)
        weight = smooth(0.0, 0.12, t)
        for name in (f'upperarm.{s}', f'forearm.{s}'):
            pose[name] = rot(*base[name]).slerp(posed[name], weight)
    hips = {'y': 0.17 * reel + 0.04 * settle, 'z': -0.035 - 0.07 * reel - 0.07 * settle}
    return pose, hips, {'L': (0.08, 0.09, 0), 'R': (-0.30 * hit + 0.08 * settle, 0.09, 0)}


def drift(t):
    """Going back: slow, heavy, head down."""
    pose, hips, feet = walk(t, speed=1.5, period=1.0, duty=0.60, crouch=0.14, lift=0.08)
    p = t / 1.0
    pose['spine'] = (0.20, pose['spine'][1], 0)
    pose['chest'] = (0.28, pose['chest'][1] * 2, pose['chest'][2])
    pose['neck'] = (0.28, 0, 0)
    pose['head'] = (-0.14, 0.18 + 0.06 * math.sin(TAU * p), 0)
    for s, k in SIDES.items():
        arm(pose, s, swing=-0.20 + 0.10 * math.cos(TAU * p - 0.6) * k, out=0.05, elbow=-0.08, curl=0.40)
    return pose, hips, feet


# name: (function, seconds, loops, ground speed the feet match)
CLIPS = {
    'idle': (idle, 4.0, True, 0),
    'walk': (walk, 1.1, True, 1.3),
    'run': (run, 0.64, True, 4.2),
    'alert': (alert, 1.2, False, 0),
    'investigate': (investigate, 1.7, True, 2.2),
    'attack': (attack, 2.0, False, 0),
    'stunned': (stunned, 3.0, False, 0),
    'search': (search, 4.0, True, 0),
    'return': (drift, 1.0, True, 1.5),
}

rig.animation_data_create()
previous = {}
for name, (fn, seconds, loops, speed) in CLIPS.items():
    action = bpy.data.actions.new(name)
    rig.animation_data.action = action
    frames = max(1, round(seconds * FPS))
    previous.clear()
    for frame in range(frames + 1):
        t = seconds * frame / frames
        if loops and frame == frames:
            t = 0.0
        pose, hips, feet = fn(t)
        legs(pose, hips, feet)
        for pb in rig.pose.bones:
            r = REST[pb.name]
            value = pose.get(pb.name, (0, 0, 0))
            q = r.inverted() @ (value if isinstance(value, Quaternion) else rot(*value)) @ r
            if pb.name in previous:
                q.make_compatible(previous[pb.name])
            previous[pb.name] = q.copy()
            pb.rotation_mode = 'QUATERNION'
            pb.rotation_quaternion = q
            pb.keyframe_insert('rotation_quaternion', frame=frame)
            if pb.name == 'hips':
                pb.location = r.inverted() @ Vector((0, hips['y'], hips['z']))
                pb.keyframe_insert('location', frame=frame)
    track = rig.animation_data.nla_tracks.new()
    track.name = name
    nla = track.strips.new(name, 0, action)
    if hasattr(nla, 'action_slot') and action.slots:
        nla.action_slot = action.slots[0]
    track.mute = True
    rig.animation_data.action = None

for pb in rig.pose.bones:
    pb.rotation_quaternion = (1, 0, 0, 0)
    pb.location = (0, 0, 0)

triangles = sum(len(f) - 2 for f in faces)
bpy.ops.export_scene.gltf(
    filepath=os.path.join(OUT, 'watcher-raw.glb'), export_format='GLB', export_animations=True,
    export_animation_mode='ACTIONS', export_skins=True, export_influence_nb=4, export_yup=True)
with open(os.path.join(OUT, 'watcher-clips.json'), 'w') as fh:
    json.dump({n: {'seconds': s, 'loop': lo, 'groundSpeed': sp} for n, (_, s, lo, sp) in CLIPS.items()}, fh, indent=2)
print(f'WATCHER triangles={triangles} vertices={len(verts)} bones={len(BONES)} clips={len(CLIPS)}')
