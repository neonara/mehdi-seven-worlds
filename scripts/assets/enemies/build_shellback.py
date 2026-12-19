"""
Shellback: the large armoured bug.  Original work, CC0, built from nothing, to the approved design in
game_media/review/combat-expansion-12-16/large-bug.html.

  blender -b --factory-startup --disable-autoexec --python build_shellback.py -- [out.glb]

Node hierarchy of rigid parts (identity rest rotations, pivots at the joints), no skin, no clips:
  Bug > body > (plate_1..plate_5, belly, Weak, Front)
      > head > (jaw_L, jaw_R, Eyes)
      > scythe_L > scythe_L_lower, scythe_R > scythe_R_lower
      > leg_L2 > leg_L2_lower, leg_L3 > ..., leg_R2 > ..., leg_R3 > ...
Plates hinge about X at their front edge: a NEGATIVE rotation about X lifts the rear edge up and back.
Blender axes while building: X right, Y forward (head), Z up (glTF: head toward -Z, Y up).
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
from enemy_common import (Atlas, Part, SIZE, TAU, catmull, create_objects, ellipsoid, eye_material,  # noqa: E402
                          export_glb, fbm, grid, make_image, merge, mix, paint, rgb, save_preview, smooth, spike,
                          textured_material, triangle_count, tube, vnoise)

ROOT = os.path.dirname(os.path.abspath(__file__))
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = args[0] if args else os.path.abspath(os.path.join(ROOT, '../../../public/assets/enemies/shellback.glb'))
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)

# 1024 x 1024 atlas.  Plates get a wide, short band each; limbs are narrow tall strips.
tiles = {f'plate{i}': (0, i * 96, 1024, 96) for i in range(5)}
tiles.update({
    'under': (0, 480, 512, 128), 'body': (512, 480, 512, 128),
    'belly': (0, 608, 512, 192), 'head': (512, 608, 512, 192),
    'scythe_up': (0, 800, 192, 224), 'scythe_lo': (192, 800, 192, 224),
    'leg_up': (384, 800, 128, 224), 'leg_lo': (512, 800, 128, 224), 'jaw': (640, 800, 128, 224),
    'eye': (768, 800, 64, 64), 'tooth': (832, 800, 64, 64),
})
atlas = Atlas(tiles)

# ------------------------------------------------------------- the dome ----
DZ = 0.04  # everything sits this much higher than first drawn
YC, A_LEN, RX, RZ, Z0 = -0.125, 0.66, 0.52, 0.44, 0.30 + DZ
M_E, N_E = 2.4, 2.5          # superquadric exponents along the length and across the section
PHI0, PHI1 = -0.18, math.pi + 0.18


def sq(x, e):
    return math.copysign(abs(x) ** (2.0 / e), x)


def dome(alpha, phi, rx=RX, rz=RZ, a=A_LEN, z0=Z0):
    c = sq(math.cos(alpha), M_E)
    return np.array((rx * c * sq(math.cos(phi), N_E), YC + a * sq(math.sin(alpha), M_E), z0 + rz * c * sq(math.sin(phi), N_E)))


def alpha_of_y(y):
    yn = max(-0.995, min(0.995, (y - YC) / A_LEN))
    return math.asin(math.copysign(abs(yn) ** (M_E / 2.0), yn))


def dome_at(y, phi):
    """Point on the dome and its outward normal, for a given y and section angle."""
    al = alpha_of_y(y)
    p = dome(al, phi)
    e = 1e-3
    da = dome(al + e, phi) - dome(al - e, phi)
    dp = dome(al, phi + e) - dome(al, phi - e)
    n = np.cross(da, dp)
    n /= max(np.linalg.norm(n), 1e-12)
    if np.dot(n, p - np.array((0, YC, Z0))) < 0:
        n = -n
    return p, n


# ----------------------------------------------------------------- plates ----
Y_FRONT, PLATE_L, STEP = 0.47, 0.285, 0.2275
B_THICK = 0.016
EE = 3.0
PLATE_NU, PLATE_NV = 16, 20


def tmap(v):
    return 0.5 - 0.5 * math.cos(math.pi * v)


def fshape(t):
    w = abs(2 * t - 1)
    return max(1 - w ** 4.5, 0.0) ** (1 / 4.5)


def make_plate(i):
    half = PLATE_L / 2
    yf = Y_FRONT - i * STEP
    yc = yf - half
    off = -0.011 * i

    def fn(u, v):
        th = u * TAU
        t = tmap(v)
        f = fshape(t)
        ratio = sq(math.cos(th), EE)
        sh = sq(math.sin(th), EE)
        h = B_THICK * f ** 1.4 * sh
        if sh > 0:
            h += 0.013 * f * (1 - ratio ** 2) * sh
        p, n = dome_at(yc + half * f * ratio, PHI0 + t * (PHI1 - PHI0))
        return tuple(p + n * (h + off))

    def attr(u, v):
        th = u * TAU
        ratio = sq(math.cos(th), EE)
        return ((1 - ratio) / 2, tmap(v), i / 4.0, 1.0 if math.sin(th) > 0 else 0.0)

    def uvfn(iu, jv):
        th = iu / PLATE_NU * TAU
        return (tmap(jv / PLATE_NV), (1 + sq(math.cos(th), EE)) / 2)

    def tilefn(iu, jv):
        return f'plate{i}' if math.sin((iu + 0.5) / PLATE_NU * TAU) >= 0 else 'under'

    ch = grid(fn, PLATE_NU, PLATE_NV, f'plate{i}', pole0=True, pole1=True, attr=attr, uvfn=uvfn, tilefn=tilefn)
    top_z = dome_at(yf, math.pi / 2)[0][2] + off + B_THICK * 0.5
    return ch, (0.0, yf, top_z)


# ------------------------------------------------------------------ belly ----
def belly_fn(u, v):
    phi = u * TAU
    al = (v - 0.5) * math.pi
    c = sq(math.cos(al), 2.2)
    rib = 1 + 0.045 * math.cos(al * 12.0)
    s = math.sin(phi)
    rz = 0.32 if s > 0 else 0.135
    x = 0.45 * c * sq(math.cos(phi), 2.4) * rib
    z = Z0 + rz * c * sq(s, 2.4) * rib
    return (x, YC + 0.585 * sq(math.sin(al), 2.2), z)


belly = grid(belly_fn, 18, 16, 'belly', pole0=True, pole1=True, attr=lambda u, v: (v, u, 0, 0))

# ------------------------------------------------------------ body (belts) ----
body_chunks = []
for side in (-1, 1):
    pts = []
    for al in (-1.08, -0.8, -0.45, -0.1, 0.25, 0.6, 0.92):
        p = dome(al, PHI0 + 0.03 if side > 0 else PHI1 - 0.03)
        p = p - np.array((side * 0.045, 0, 0.0))
        pts.append(p)
    body_chunks.append(tube(pts, lambda t: 0.038 - 0.014 * abs(2 * t - 1) ** 2, 'body', sides=7, rings=9,
                            attr=lambda u, t: (t, 0, 0, 0)))
LEG_Y = {2: 0.13, 3: -0.33}
for side in (-1, 1):
    for n_, y in LEG_Y.items():
        body_chunks.append(ellipsoid((side * 0.45, y, 0.255 + DZ), (0.10, 0.11, 0.08), 'body', nu=12, nv=7))
    body_chunks.append(ellipsoid((side * 0.31, 0.40, 0.265 + DZ), (0.105, 0.105, 0.105), 'body', nu=12, nv=7))
body_chunks.append(ellipsoid((0, 0.43, 0.30 + DZ), (0.27, 0.14, 0.20), 'body', nu=14, nv=8))
body = merge(body_chunks)

# ------------------------------------------------------------------- head ----
HC = np.array((0.0, 0.60, 0.245 + DZ))
HR = np.array((0.155, 0.165, 0.095))


def head_shape(p):
    c = np.array(p) - HC
    yn = c[1] / HR[1]
    c[2] *= 1.0 - 0.18 * float(smooth(0.0, 1.0, np.array(yn)))      # chin slopes under
    c[0] *= 1.0 - 0.15 * float(smooth(0.2, 1.0, np.array(yn)))
    c[2] += 0.012 * math.exp(-((yn - 0.35) ** 2) * 6) * (1 if c[2] > 0 else 0)  # brow
    return HC + c


head_mesh = ellipsoid(HC, HR, 'head', nu=18, nv=11, shape=head_shape, exponent=2.3)
eyes = []
for x, yv, zv, r in ((0.30, 0.92, 0.28, 0.021), (0.66, 0.66, 0.34, 0.017)):
    for s in (-1, 1):
        d = np.array((s * x, yv, zv))
        d /= np.linalg.norm(d)
        pos = HC + HR * d * 0.97
        pos[2] += 0.004
        eyes.append(ellipsoid(pos, (r, r * 0.8, r), 'eye', nu=8, nv=5, mat=1))


def jaw(side):
    px, py, pz = side * 0.075, 0.735, 0.205 + DZ
    pts = [(px, py, pz), (px - side * 0.002, py + 0.075, pz - 0.035), (px - side * 0.045, py + 0.150, pz - 0.050),
           (px - side * 0.085, py + 0.165, pz - 0.012)]
    ch = tube(pts, lambda t: 0.033 * (1 - t) ** 0.8 + 0.004, 'jaw', sides=6, rings=6, round0=True,
              attr=lambda u, t: (t, 0, 0, 0))
    return ch, (px, py, pz)


# ---------------------------------------------------------------- scythes ----
def scythe(side):
    """A heavy pincer arm (v2, after the owner's reference): a thick upper arm forward and out, a forearm that
    sweeps down and in to a hooked claw, spikes on the outer edge and teeth on the inner. At rest it hangs low in
    front; a positive rotation about X raises the claw for the windup."""
    S = np.array((side * 0.34, 0.40, 0.27 + DZ))
    E = np.array((side * 0.50, 0.60, 0.40 + DZ))
    up_pts = [S, np.array((side * 0.42, 0.50, 0.37 + DZ)), E]
    upper = tube(up_pts, lambda t: 0.105 - 0.010 * t + 0.014 * smooth(0.8, 1.0, np.array(t)), 'scythe_up', sides=8,
                 rings=4, round0=True, round1=True, attr=lambda u, t: (t, 0, 0, 0))
    lo = [E, np.array((side * 0.56, 0.74, 0.34 + DZ)), np.array((side * 0.50, 0.92, 0.18 + DZ)),
          np.array((side * 0.30, 1.06, 0.045 + DZ)), np.array((side * 0.14, 1.04, -0.01 + DZ))]

    def rr(t):
        r = 0.125 * (1 - 0.94 * t ** 2.1) + 0.0045 + 0.012 * (1 - smooth(0.0, 0.14, np.array(t)))
        return (r, r * (1 - 0.28 * float(smooth(0.0, 0.5, np.array(t)))))

    lower = tube(lo, rr, 'scythe_lo', sides=8, rings=12, round0=True, up=(1, 0, 0), attr=lambda u, t: (t, 0, 0, 0))
    pos, tan = catmull(lo, 30)
    extra = []
    for k in (14, 18, 22, 26):  # teeth along the inside of the hook
        tg = np.array(tan[k])
        inward = np.array((-side * 0.8, 0.25, 0.45))
        inward -= tg * np.dot(inward, tg)
        inward /= np.linalg.norm(inward)
        f = k / 30
        base = np.array(pos[k]) + inward * (0.05 * (1 - f) + 0.004)
        extra.append(spike(base, inward * 0.8 + tg * 0.5, 0.034 * (1 - 0.5 * f), 0.012, 'tooth', sides=4))
    for k in (5, 9, 13):  # spikes along the outer edge
        tg = np.array(tan[k])
        out = np.array((side * 0.9, -0.1, 0.5))
        out -= tg * np.dot(out, tg)
        out /= np.linalg.norm(out)
        extra.append(spike(np.array(pos[k]) + out * 0.05, out * 0.75 + tg * 0.45, 0.075 - 0.02 * k / 13, 0.022, 'tooth', sides=5))
    # the fixed finger of the pincer, opposing the hook
    k = 9
    tg = np.array(tan[k])
    inward = np.array((-side * 0.7, 0.45, 0.1))
    inward -= tg * np.dot(inward, tg)
    inward /= np.linalg.norm(inward)
    extra.append(spike(np.array(pos[k]) + inward * 0.09, inward * 0.55 + tg * 0.85, 0.20, 0.034, 'tooth', sides=6))
    return upper, merge([lower] + extra), S, E


def tail_spike():
    """A curved spike off the rear plate, up and back."""
    base, n = dome_at(-0.60, math.pi / 2)
    b = np.array(base) + n * 0.01
    pts = [b, b + np.array((0, -0.16, 0.05)), b + np.array((0, -0.34, 0.16)), b + np.array((0, -0.46, 0.34))]
    return tube(pts, lambda t: 0.085 * (1 - t) ** 0.9 + 0.004, 'tooth', sides=7, rings=8, round0=True,
                attr=lambda u, t: (t, 0, 0, 0))


# ------------------------------------------------------------------- legs ----
def walker(side, name, y, k):
    dy = 0.07 * (1 if k == 2 else -1)
    hip = np.array((side * 0.40, y, 0.27 + DZ))
    knee = np.array((side * 0.60, y + dy * 0.9, 0.60 + DZ))
    mid = np.array((side * 0.64, y + dy * 2.2, 0.30))
    foot = np.array((side * 0.60, y + dy * 3.6, 0.016))
    up_pts = [hip, (hip + knee) / 2 + np.array((0, 0, 0.045)), knee]
    upper = tube(up_pts, lambda t: 0.066 - 0.012 * t + 0.012 * smooth(0.75, 1.0, np.array(t)), 'leg_up', sides=7, rings=3,
                 round0=True, round1=True, attr=lambda u, t: (t, 0, 0, 0))
    lower = tube([knee, mid, foot], lambda t: (0.056 - 0.034 * t ** 0.7 if t < 1 else 0.018) + 0.008 * (1 - smooth(0, 0.14, np.array(t))),
                 'leg_lo', sides=7, rings=6, round0=True, attr=lambda u, t: (t, 0, 0, 0))
    pos, tan = catmull([knee, mid, foot], 20)
    spikes = []
    for f in (0.22, 0.42):
        i = int(f * 20)
        tg = np.array(tan[i])
        out = np.array((side * 0.6, 0.0, 0.8))
        out -= tg * np.dot(out, tg)
        out /= np.linalg.norm(out)
        spikes.append(spike(np.array(pos[i]) + out * 0.02, out * 0.7 + tg * 0.5, 0.05 - 0.03 * f, 0.016, 'tooth', sides=5))
    lower = merge([lower] + spikes)
    return hip, knee, upper, lower


# -------------------------------------------------------------- hierarchy ----
BODY_PIVOT = (0.0, -0.15, 0.40 + DZ)
HEAD_PIVOT = (0.0, 0.45, 0.26 + DZ)
parts = [Part('Bug', (0, 0, 0), empty=True), Part('body', BODY_PIVOT, 'Bug').add(body)]
for i in range(5):
    ch, piv = make_plate(i)
    parts.append(Part(f'plate_{i + 1}', piv, 'body').add(*([ch, tail_spike()] if i == 4 else [ch])))
parts.append(Part('belly', (0.0, YC, Z0), 'body').add(belly))
parts.append(Part('Weak', (0.0, YC, 0.20 + DZ), 'body', empty=True))
front_pt = dome_at(0.30, math.pi / 2)[0]
parts.append(Part('Front', (0.0, 0.30, front_pt[2] + 0.02), 'body', empty=True))
parts.append(Part('head', HEAD_PIVOT, 'Bug').add(merge([head_mesh]), merge(eyes)))
parts.append(Part('Eyes', (0.0, 0.745, 0.285 + DZ), 'head', empty=True))
for side, sn in ((-1, 'L'), (1, 'R')):
    ch, piv = jaw(side)
    parts.append(Part(f'jaw_{sn}', piv, 'head').add(ch))
    up, lo, S, E = scythe(side)
    parts.append(Part(f'scythe_{sn}', S, 'Bug').add(up))
    parts.append(Part(f'scythe_{sn}_lower', E, f'scythe_{sn}').add(lo))
    for k, y in LEG_Y.items():
        hip, knee, up, lo = walker(side, f'leg_{sn}{k}', y, k)
        parts.append(Part(f'leg_{sn}{k}', hip, 'Bug').add(up))
        parts.append(Part(f'leg_{sn}{k}_lower', knee, f'leg_{sn}{k}').add(lo))

# --------------------------------------------------------------- painting ----
CHITIN = rgb('#2a2016')
CARAPACE = rgb('#4a3622')
EDGE = rgb('#8f6a40')
RUST = rgb('#8a4a24')
MOSS = rgb('#4d5b2c')
BELLY = rgb('#d9c39a')
BONE = rgb('#d9c39a')


def streak(P, f, seed):
    """Noise stretched along Z: dribbles running down a surface."""
    Q = P * np.array((1.0, 1.0, 0.18), np.float32)
    return fbm(Q, f, 4, seed)


def paint_plate(P, N, A, uv, idx):
    s, t = A[:, 0], A[:, 1]
    edge_t = np.minimum(t, 1 - t)
    m = fbm(P, 9.0, 5, 3 + idx)
    col = mix(CHITIN * 1.8, CARAPACE * 2.7, np.clip((m - 0.30) * 2.2, 0, 1))
    col = col * (0.82 + 0.4 * fbm(P, 38.0, 3, 9 + idx))[..., None]
    # growth ridges parallel to the rear edge
    ridges = 0.5 + 0.5 * np.sin((s * 26.0 + fbm(P, 6.0, 3, idx) * 3.0) * TAU / 2.0)
    col = col * (0.88 + 0.16 * ridges)[..., None]
    # tucked front edge is shaded; plate edge on the rear lip and along the skirts
    col = col * (0.55 + 0.45 * smooth(0.02, 0.22, s))[..., None]
    lip = smooth(0.86, 0.985, s) * (0.65 + 0.5 * fbm(P, 30.0, 3, 5))
    skirt = (1 - smooth(0.020, 0.075, edge_t)) * (0.7 + 0.5 * fbm(P, 26.0, 3, 8))
    edge = np.clip(np.maximum(lip, skirt), 0, 1)
    col = mix(col, EDGE * 1.25 * (0.8 + 0.6 * fbm(P, 50.0, 3, 6))[..., None], edge * 0.95)
    # rust seams under the rear lip, bleeding downward; cracks
    seam = (1 - smooth(0.0, 0.030, np.abs(s - 0.80))) * (0.5 + 0.7 * streak(P, 7.0, 12))
    ooze = smooth(0.50, 0.70, streak(P, 11.0, 14 + idx)) * smooth(0.58, 0.88, s) * 0.8
    crack = 1 - smooth(0.0, 0.016, np.abs(fbm(P, 11.0, 4, 31 + idx) - 0.5))
    rust = np.clip(np.maximum(seam * 0.9, ooze) + crack * 0.7, 0, 1)
    col = mix(col, RUST * (0.8 + 0.5 * fbm(P, 45.0, 3, 2))[..., None], rust * 0.85)
    # moss, thick on the upper shoulders and in the hollows
    patch = smooth(0.50, 0.64, fbm(P, 6.5, 4, 21 + idx)) * smooth(0.15, 0.65, N[:, 2]) * (1 - edge * 0.7)
    fine = 0.65 + 0.7 * fbm(P, 70.0, 3, 4)
    col = mix(col, MOSS * 0.95 * fine[..., None], patch * 0.9)
    # mud near the ground
    mud = smooth(0.45, 0.22, P[:, 2]) * (0.5 + 0.6 * fbm(P, 20.0, 3, 17))
    col = mix(col, rgb('#2a1f14') * 0.9, np.clip(mud, 0, 1) * 0.6)
    wet = smooth(0.50, 0.64, fbm(P, 5.0, 3, 40 + idx))
    rough = 0.60 - 0.22 * wet
    rough = np.where(edge > 0.5, 0.62, rough)
    rough = np.where(patch > 0.2, 0.92, np.where(rust > 0.5, 0.72, rough))
    beads = vnoise(P, 190.0, 77) > 0.93
    rough = np.where(beads, 0.08, rough)
    col = np.where(beads[..., None], mix(col, np.array((0.55, 0.5, 0.42), np.float32), np.full(len(col), 0.5, np.float32)), col)
    return col, rough


def paint_under(P, N, A, uv):
    m = fbm(P, 12.0, 4, 61)
    col = mix(EDGE * 0.8, CARAPACE * 1.2, np.clip((m - 0.3) * 2, 0, 1))
    col = mix(col, RUST * 0.7, smooth(0.55, 0.7, fbm(P, 8.0, 3, 62)) * 0.7)
    col = col * (0.7 + 0.5 * fbm(P, 45.0, 3, 63))[..., None]
    return col, np.full(len(P), 0.6, np.float32) - 0.2 * smooth(0.5, 0.7, m)


def paint_body(P, N, A, uv):
    m = fbm(P, 14.0, 5, 71)
    col = mix(CHITIN * 1.6, CARAPACE * 2.4, np.clip((m - 0.3) * 2.0, 0, 1))
    col = mix(col, RUST * 0.8, smooth(0.62, 0.74, fbm(P, 9.0, 3, 72)) * 0.7)
    patch = smooth(0.52, 0.66, fbm(P, 10.0, 4, 73)) * smooth(-0.1, 0.5, N[:, 2])
    col = mix(col, MOSS * 0.85, patch * 0.8)
    col = col * (0.8 + 0.4 * fbm(P, 60.0, 3, 74))[..., None]
    return col, 0.55 + 0.35 * patch - 0.2 * smooth(0.4, 0.6, fbm(P, 6.0, 3, 75))


def paint_belly(P, N, A, uv):
    m = fbm(P, 10.0, 5, 81)
    col = BELLY * (0.92 + 0.22 * m)[..., None]
    col = mix(col, rgb('#c9b184'), smooth(0.55, 0.75, fbm(P, 5.0, 3, 82)) * 0.5)
    ribs = 0.5 + 0.5 * np.cos(A[:, 0] * math.pi * 12.0 * 1.0 + 0.0)
    col = col * (0.62 + 0.38 * (1 - (1 - ribs) ** 2))[..., None]
    veins = 1 - smooth(0.0, 0.018, np.abs(fbm(P, 14.0, 4, 83) - 0.5))
    col = mix(col, rgb('#9a6a58'), veins * 0.45)
    col = mix(col, rgb('#8d8a52'), smooth(0.66, 0.80, fbm(P, 7.0, 3, 84)) * 0.3)
    rough = 0.36 + 0.3 * fbm(P, 30.0, 3, 85)
    return col, rough


def paint_head(P, N, A, uv):
    m = fbm(P, 12.0, 5, 91)
    col = mix(CHITIN * 1.8, CARAPACE * 2.6, np.clip((m - 0.3) * 2.0, 0, 1))
    c = P - HC
    brow = smooth(0.0, 0.07, c[:, 1]) * smooth(0.0, 0.7, N[:, 2])
    col = mix(col, EDGE * 0.9, brow * 0.4)
    patch = smooth(0.54, 0.68, fbm(P, 9.0, 4, 92)) * smooth(0.1, 0.6, N[:, 2])
    col = mix(col, MOSS * 0.9, patch * 0.7)
    col = mix(col, RUST * 0.8, smooth(0.64, 0.76, fbm(P, 12.0, 3, 93)) * 0.5)
    col = col * (0.8 + 0.4 * fbm(P, 55.0, 3, 94))[..., None]
    return col, 0.55 - 0.2 * smooth(0.4, 0.6, fbm(P, 6.0, 3, 95)) + 0.35 * patch


def paint_limb(P, N, A, uv, seed, pale_tip, moss_k, base):
    t = A[:, 0]
    m = fbm(P, 16.0, 5, seed)
    col = mix(base * 1.0, base * 2.0, np.clip((m - 0.3) * 2.0, 0, 1))
    col = col * (0.8 + 0.4 * fbm(P, 55.0, 3, seed + 1))[..., None]
    patch = smooth(0.52, 0.66, fbm(P, 9.0, 4, seed + 2)) * smooth(0.0, 0.5, N[:, 2]) * moss_k
    col = mix(col, MOSS * (0.7 + 0.6 * fbm(P, 70.0, 3, 3))[..., None], patch * 0.85)
    col = mix(col, RUST * 0.85, smooth(0.62, 0.74, fbm(P, 12.0, 3, seed + 3)) * 0.55)
    rough = 0.42 - 0.2 * smooth(0.45, 0.62, fbm(P, 7.0, 3, seed + 4)) + 0.5 * patch
    if pale_tip:
        tip = smooth(0.84, 0.95, t)
        col = mix(col, BONE * (0.85 + 0.25 * fbm(P, 60.0, 2, seed + 5))[..., None], tip)
        rough = np.where(tip > 0.5, 0.30, rough)
    return col, rough


def paint_joint_limb(P, N, A, uv, seed, joint_lo, joint_hi, moss_k):
    col, rough = paint_limb(P, N, A, uv, seed, False, moss_k, CARAPACE * 1.2)
    t = A[:, 0]
    j = np.maximum(1 - smooth(0.0, joint_lo, t), smooth(joint_hi, 1.0, t)) if joint_lo else smooth(joint_hi, 1.0, t)
    col = mix(col, EDGE * 1.1, j * 0.8)
    return col, np.where(j > 0.4, 0.45, rough)


def paint_jaw(P, N, A, uv):
    t = A[:, 0]
    col = mix(CARAPACE * 1.2, BONE * 0.9, smooth(0.45, 0.95, t))
    col = col * (0.85 + 0.3 * fbm(P, 60.0, 3, 5))[..., None]
    return col, 0.32 - 0.1 * smooth(0.5, 1.0, t)


def paint_eye(P, N, A, uv):
    return np.ones((len(P), 3), np.float32) * rgb('#7a5018'), np.full(len(P), 0.2, np.float32)


painters = {f'plate{i}': (lambda P, N, A, uv, i=i: paint_plate(P, N, A, uv, i)) for i in range(5)}
painters.update({
    'under': paint_under, 'body': paint_body, 'belly': paint_belly, 'head': paint_head,
    'scythe_up': lambda *a: paint_joint_limb(*a, 101, 0.0, 0.88, 0.6),
    'scythe_lo': lambda *a: paint_limb(*a, 111, True, 0.5, rgb('#4a3825')), 'tooth': lambda P, N, A, uv: (np.ones((len(P), 3), np.float32) * BONE * 0.55 * (0.8 + 0.4 * fbm(P, 60.0, 3, 8))[..., None], np.full(len(P), 0.5, np.float32)),
    'leg_up': lambda *a: paint_joint_limb(*a, 121, 0.0, 0.8, 0.4),
    'leg_lo': lambda *a: paint_joint_limb(*a, 131, 0.18, 1.5, 0.3),
    'jaw': paint_jaw, 'eye': paint_eye,
})
color, rough = paint(parts, atlas, painters)
if os.environ.get('ENEMY_PREVIEW'):
    save_preview(color, os.environ['ENEMY_PREVIEW'])
mr = np.dstack([np.ones_like(rough), rough, np.zeros_like(rough)])
albedo = make_image('T_Shellback_base', color)
mrimg = make_image('T_Shellback_mr', mr, data=True)
materials = [textured_material('M_Shellback_chitin', albedo, mrimg), eye_material('M_Shellback_eyes')]

create_objects(parts, materials, atlas)
print('SHELLBACK triangles', triangle_count(parts))
export_glb(OUT)
print('wrote', OUT)
