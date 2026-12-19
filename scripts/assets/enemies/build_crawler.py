"""
Crawler: a small dark, glossy-wet, mossy-brown crawling bug.  Original work, CC0, built from nothing.

  blender -b --factory-startup --disable-autoexec --python build_crawler.py -- [out.glb]

Node hierarchy of rigid parts (identity rest rotations, pivots at the joints), no skin, no clips:
  Bug > body, head > (jaw_L, jaw_R, Eyes), leg_L1..4 > leg_Ln_lower, leg_R1..4 > leg_Rn_lower
Blender axes while building: X right, Y forward, Z up (glTF: head toward -Z, Y up).
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
from enemy_common import (Atlas, catmull, Part, SIZE, TAU, create_objects, ellipsoid, eye_material, export_glb, fbm,  # noqa: E402
                          grid, spike, make_image, save_preview, merge, mix, paint, rgb, smooth, textured_material, triangle_count,
                          tube, vnoise)

ROOT = os.path.dirname(os.path.abspath(__file__))
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = args[0] if args else os.path.abspath(os.path.join(ROOT, '../../../public/assets/enemies/crawler.glb'))
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)

atlas = Atlas({
    'abdomen': (0, 0, 1024, 480),
    'head': (0, 480, 512, 288),
    'leg_up': (512, 480, 128, 288),
    'leg_lo': (640, 480, 128, 288),
    'fang': (768, 480, 128, 288),
    'eye': (896, 480, 64, 64),
    'spin': (896, 560, 64, 64),
    'spine': (960, 480, 64, 64),
})

# ------------------------------------------------------------------ layout ----
AB_C = np.array((0.0, -0.125, 0.14))
AB_R = (0.096, 0.142, 0.106)
HD_C = np.array((0.0, 0.078, 0.104))
HD_R = (0.066, 0.082, 0.047)
BODY_PIVOT = (0.0, -0.09, 0.14)
NECK = (0.0, 0.012, 0.106)


def abdomen_shape(p):
    p = np.array(p, np.float64)
    c = p - AB_C
    yn = c[1] / AB_R[1]
    taper = 0.70 + 0.30 * float(smooth(1.0, -0.25, np.array(yn)))
    c[0] *= taper
    c[2] *= taper
    # a high rounded hump behind the middle, a soft pedicel in front
    c[2] += 0.018 * math.exp(-((yn + 0.25) ** 2) * 3.0) * (1 if c[2] > 0 else 0.3)
    q = (p * 40.0).reshape(1, 3)
    c += (vnoise(q, 1.0, 3)[0] - 0.5) * 0.008 * np.array((1, 1, 1))
    # faint transverse wrinkles
    c *= 1.0 + 0.020 * math.sin(yn * 13.0)
    for sx in (-1, 1):
        if c[2] > 0:
            c[2] += 0.011 * math.exp(-((c[0] / AB_R[0] - sx * 0.42) ** 2 * 9 + (yn - 0.05) ** 2 * 9))
    return AB_C + c


abdomen = ellipsoid(AB_C, AB_R, 'abdomen', nu=24, nv=14, shape=abdomen_shape, exponent=2.15)

# two small spinnerets under the tail
spin = [ellipsoid((s * 0.012, AB_C[1] - AB_R[1] * 0.80, AB_C[2] - 0.034), (0.0085, 0.017, 0.0085), 'spin', nu=6, nv=4)
        for s in (-1, 1)]


def head_shape(p):
    p = np.array(p, np.float64)
    c = p - HD_C
    yn = c[1] / HD_R[1]
    # broad shield behind, narrower and lower in front, a raised brow
    w = 0.80 + 0.20 * float(smooth(1.0, -0.6, np.array(yn)))
    c[0] *= w
    c[2] *= 1.0 - 0.12 * float(smooth(0.2, 1.0, np.array(yn)))
    c[2] += 0.006 * math.exp(-((yn - 0.45) ** 2) * 6.0) * (1 if c[2] > 0 else 0)
    return HD_C + c


head_shell = ellipsoid(HD_C, HD_R, 'head', nu=16, nv=10, shape=head_shape, exponent=2.3)


def head_surface(x, y):
    """Z of the top of the head shell at (x, y), by sampling the real surface."""
    best, best_d = None, 1e9
    for p in head_shell.verts:
        d = (p[0] - x) ** 2 + (p[1] - y) ** 2 + (0 if p[2] > HD_C[2] else 1)
        if d < best_d:
            best, best_d = p, d
    return best[2]


eye_defs = [  # x, y, radius
    (0.017, 0.147, 0.0090), (0.034, 0.124, 0.0062), (0.039, 0.099, 0.0048)]
eyes = []
for x, y, r in eye_defs:
    for s in (-1, 1):
        z = head_surface(s * x, y)
        eyes.append(ellipsoid((s * x, y, z + 0.002), (r, r, r * 0.9), 'eye', nu=8 if r > 0.008 else 6, nv=5 if r > 0.008 else 4, mat=1))


# palps: short stubby sensory limbs beside the fangs
def palp(s):
    pts = [(s * 0.030, 0.140, 0.092), (s * 0.044, 0.168, 0.080), (s * 0.040, 0.190, 0.058), (s * 0.034, 0.198, 0.040)]
    return tube(pts, lambda t: 0.0075 - 0.0038 * t + 0.002 * math.exp(-((t - 0.45) ** 2) * 25), 'fang', sides=6, rings=4,
                attr=lambda u, t: (t, 0, 0, 0))


palps = [palp(-1), palp(1)]


def fang(s):
    px, py, pz = s * 0.019, 0.142, 0.084
    pts = [(px, py, pz), (px - s * 0.001, py + 0.016, pz - 0.014), (px - s * 0.005, py + 0.026, pz - 0.034),
           (px - s * 0.010, py + 0.028, pz - 0.055)]
    ch = tube(pts, lambda t: 0.0150 * (1 - t) ** 0.75 + 0.0016 if t < 1 else 0.0016, 'fang', sides=6, rings=5,
              cap0=True, cap1=True, attr=lambda u, t: (t, 1, 0, 0))
    return ch, (px, py, pz)


# ------------------------------------------------------------------- legs ----
HIP_Z = 0.092
LEGS = [  # azimuth from forward (deg), hip y, hip x, reach, knee height
    (24, 0.124, 0.036, 0.205, 0.212),
    (62, 0.098, 0.046, 0.215, 0.226),
    (106, 0.068, 0.048, 0.220, 0.226),
    (148, 0.038, 0.040, 0.235, 0.216),
]


def leg_geometry(side, k):
    az, hy, hx, reach, kh = LEGS[k]
    a = math.radians(az)
    d = np.array((side * math.sin(a), math.cos(a), 0.0))
    hip = np.array((side * hx, hy, HIP_Z))
    out = lambda f, z: hip + d * reach * f + np.array((0, 0, z - HIP_Z))
    knee = out(0.40, kh)
    # the knee kicks a little forward on the front pair and back on the rear pair
    knee = knee + np.array((0, (1.5 - k) * 0.012, 0))
    up_pts = [hip, out(0.14, HIP_Z + 0.055) + (0, 0.004 * (1.5 - k), 0), knee]
    mid = out(0.70, 0.112)
    low_pts = [knee, mid, out(0.88, 0.052), out(1.00, 0.0) + np.array((0, 0, 0.0016))]
    upper = tube(up_pts, lambda t: 0.0128 - 0.0036 * t + 0.0042 * smooth(0.78, 1.0, np.array(t)), 'leg_up', sides=7,
                 rings=3, round1=True, attr=lambda u, t: (t, k, side, 0))

    def low_r(t):
        return (0.0100 - 0.0058 * t ** 0.7 if t < 1 else 0.0026) + 0.0030 * (1 - smooth(0.0, 0.16, np.array(t)))

    lower = tube(low_pts, low_r, 'leg_lo', sides=7, rings=6, round0=True, attr=lambda u, t: (t, k, side, 0))
    # little spines on the shin, pointing up and toward the foot
    pos, tan = catmull(low_pts, 24)
    spines = []
    for f in (0.30, 0.48, 0.66):
        i = int(f * 24)
        tg = np.array(tan[i])
        upv = np.array((0, 0, 1.0))
        nrm = upv - tg * np.dot(upv, tg)
        nrm /= np.linalg.norm(nrm)
        bn = np.cross(tg, nrm)
        for sgn in (-1, 1):
            dirv = nrm * math.cos(0.9) + bn * sgn * math.sin(0.9)
            rr = low_r(f)
            base = np.array(pos[i]) + dirv * rr * 0.6
            tip = base + (dirv * 0.8 + tg * 0.6) * (0.026 - 0.012 * f)
            spines.append(spike(base, dirv * 0.8 + tg * 0.6, 0.026 - 0.012 * f, rr * 0.30, 'spine'))
    lower = merge([lower] + spines)
    return hip, knee, upper, lower


# ------------------------------------------------------------------ parts ----
parts = []
bug = Part('Bug', (0, 0, 0), empty=True)
body = Part('body', BODY_PIVOT, 'Bug').add(merge([abdomen] + spin))
head = Part('head', NECK, 'Bug').add(merge([head_shell] + palps), merge(eyes))
parts += [bug, body, head]
for s, name in ((-1, 'jaw_L'), (1, 'jaw_R')):
    ch, piv = fang(s)
    parts.append(Part(name, piv, 'head').add(ch))
parts.append(Part('Eyes', (0.0, 0.130, 0.128), 'head', empty=True))
for side, sname in ((-1, 'L'), (1, 'R')):
    for k in range(4):
        hip, knee, upper, lower = leg_geometry(side, k)
        n = f'leg_{sname}{k + 1}'
        parts.append(Part(n, hip, 'Bug').add(upper))
        parts.append(Part(n + '_lower', knee, n).add(lower))


# --------------------------------------------------------------- painting ----
CHITIN = rgb('#2a1d13')
CHITIN2 = rgb('#54402a')
MOSS = rgb('#69803a')
RUST = rgb('#b0602c')
JOINT = rgb('#8a5a30')


def base_chitin(P, N, seed, moss_amount=1.0):
    m = fbm(P, 38.0, 5, seed)
    m2 = fbm(P, 11.0, 4, seed + 5)
    col = mix(CHITIN, CHITIN2, np.clip((m - 0.20) * 2.4, 0, 1))
    col = col * (0.85 + 0.3 * m2)[..., None]
    patch = smooth(0.40, 0.56, fbm(P, 15.0, 4, seed + 9)) * smooth(-0.3, 0.30, N[:, 2]) * moss_amount
    fine = 0.55 + 0.6 * fbm(P, 90.0, 3, seed + 3)
    col = col * 1.0
    col = mix(col, MOSS * fine[..., None] * 0.8, patch * 0.9)
    wet = smooth(0.40, 0.62, fbm(P, 9.0, 3, seed + 21))
    rough = 0.46 - 0.26 * wet
    rough = rough + 0.45 * patch
    # wet beads
    beads = vnoise(P, 260.0, seed + 31) > 0.90
    rough = np.where(beads, 0.06, rough)
    col = np.where(beads[..., None], mix(col, np.array((0.55, 0.5, 0.42), np.float32), np.full(len(col), 0.55, np.float32)), col)
    return col, rough, patch


def paint_abdomen(P, N, A, uv):
    col, rough, patch = base_chitin(P, N, 11)
    col = col * 1.3
    c = P - AB_C
    xn = c[:, 0] / AB_R[0]
    yn = c[:, 1] / AB_R[1]
    dorsal = smooth(0.15, 0.55, N[:, 2])
    # chevron bands down the back, fading toward the sides
    chev = np.mod(yn * 4.6 + np.abs(xn) * 2.6 + 3.0, 1.0)
    band = smooth(0.0, 0.10, chev) * (1 - smooth(0.24, 0.40, chev))
    lim = (1 - smooth(0.45, 0.78, np.abs(xn))) * smooth(-0.95, -0.55, yn) * (1 - smooth(0.35, 0.80, yn))
    rust = band * lim * dorsal * (0.6 + 0.4 * smooth(0.35, 0.65, fbm(P, 60.0, 3, 7)))
    # a pair of spots up front and a dim stripe along the spine
    for sx in (-1, 1):
        d = np.sqrt((xn - sx * 0.22) ** 2 + ((yn - 0.32) * 0.8) ** 2)
        rust = np.maximum(rust, (1 - smooth(0.07, 0.15, d)) * dorsal)
    rust = np.maximum(rust, (1 - smooth(0.02, 0.06, np.abs(xn))) * dorsal * lim * 0.5)
    rust = rust * (1 - patch * 0.6)
    col = mix(col, RUST * 0.85, rust * 0.9)
    rough = np.where(rust > 0.4, 0.38, rough)
    under = smooth(-0.1, -0.7, N[:, 2])
    col = mix(col, rgb('#2a1d14') * 0.8, under * 0.5)
    return col, rough


def paint_head(P, N, A, uv):
    col, rough, patch = base_chitin(P, N, 23, 0.6)
    col = col * 1.2
    c = P - HD_C
    # a pale-rust brow ridge, a dark central groove
    groove = 1 - smooth(0.002, 0.007, np.abs(c[:, 0]))
    col = mix(col, rgb('#0b0805'), groove * 0.8 * smooth(-0.02, 0.01, c[:, 1] + 0.02))
    brow = smooth(0.03, 0.065, c[:, 1]) * smooth(0.2, 0.7, N[:, 2]) * (1 - smooth(0.0, 0.03, np.abs(np.abs(c[:, 0]) - 0.02)) * 0.0)
    col = mix(col, JOINT * 0.9, brow * 0.35)
    return col, rough


def paint_leg(P, N, A, uv, upper):
    col, rough, patch = base_chitin(P, N, 41 if upper else 57, 0.7 if upper else 0.35)
    col = col * 0.95
    t = A[:, 0]
    joint = smooth(0.80, 0.97, t) if upper else (1 - smooth(0.04, 0.20, t))
    col = mix(col, JOINT, joint * 0.8)
    rough = np.where(joint > 0.3, 0.42, rough)
    if not upper:
        ring = np.mod(t * 5.0, 1.0)
        col = col * (1 - 0.25 * (smooth(0.0, 0.05, ring) * (1 - smooth(0.12, 0.20, ring))))[..., None]
        tip = smooth(0.84, 1.0, t)
        col = mix(col, rgb('#0d0907'), tip * 0.8)
    return col, rough


def paint_fang(P, N, A, uv):
    t = A[:, 0]
    base = mix(rgb('#2d2116'), rgb('#9a7a44'), smooth(0.45, 1.0, t))
    base = base * (0.8 + 0.4 * fbm(P, 70.0, 3, 5))[..., None]
    return base, 0.3 - 0.15 * smooth(0.5, 1.0, t)


def paint_spin(P, N, A, uv):
    return np.ones((len(P), 3), np.float32) * rgb('#3a2c1e'), np.full(len(P), 0.5, np.float32)


def paint_eye(P, N, A, uv):
    return np.ones((len(P), 3), np.float32) * rgb('#7a5018'), np.full(len(P), 0.2, np.float32)


painters = {
    'abdomen': paint_abdomen, 'head': paint_head, 'leg_up': lambda *a: paint_leg(*a, True),
    'leg_lo': lambda *a: paint_leg(*a, False), 'fang': paint_fang, 'spin': paint_spin, 'spine': paint_spin, 'eye': paint_eye,
}
color, rough = paint(parts, atlas, painters)
if os.environ.get('ENEMY_PREVIEW'):
    save_preview(color, os.environ['ENEMY_PREVIEW'])
mr = np.dstack([np.ones_like(rough), rough, np.zeros_like(rough)])
albedo = make_image('T_Crawler_base', color)
mrimg = make_image('T_Crawler_mr', mr, data=True)
materials = [textured_material('M_Crawler_chitin', albedo, mrimg), eye_material('M_Crawler_eyes')]

objs = create_objects(parts, materials, atlas)
print('CRAWLER triangles', triangle_count(parts))
export_glb(OUT)
print('wrote', OUT)
