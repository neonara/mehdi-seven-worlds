"""
TEST build of the Mehdi character, for judging the workflow. Not the final model.

  blender -b --factory-startup --disable-autoexec --python build_test.py -- <base meshes .blend> <game_media> <out .glb>

Base body: "Body Male - Realistic" from Blender Studio's Human Base Meshes (CC0, Dan Ulrich).
Face texture and colours: projected from the reference portrait in game_media. Everything
else (hair, glasses, scrubs, shoes, stethoscope, badge, watch, rig, animations) is made here.
"""
import math
import os
import random
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector
from mathutils.bvhtree import BVHTree

BASE, MEDIA, OUT = sys.argv[sys.argv.index('--') + 1:][:3]
random.seed(7)
rng = np.random.default_rng(7)
SCALE = 1.024  # with the longer legs below, this puts the eyes at the game's 1.65 m

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# --- Base mesh ---------------------------------------------------------------
with bpy.data.libraries.load(BASE) as (src, dst):
    dst.collections = [c for c in src.collections if c == 'Body Male - Realistic']
objects = list(dst.collections[0].all_objects)
for o in objects:
    scene.collection.objects.link(o)
    for m in list(o.modifiers):
        o.modifiers.remove(m)
body = next(o for o in objects if o.name == 'GEO-body_male_realistic')
eyes = [o for o in objects if o != body]
bpy.context.view_layer.update()
origin = body.matrix_world.translation.copy()
for o in objects:
    o.data = o.data.copy()
    o.data.transform(Matrix.Translation(-origin) @ o.matrix_world)
    o.parent = None
    o.matrix_world = Matrix.Identity(4)

# Keep the face sets (which body part each face is) under a name that survives edits.
face_sets = [d.value for d in body.data.attributes['.sculpt_face_set'].data]
part = body.data.attributes.new('part', 'INT', 'FACE')
for i, v in enumerate(face_sets):
    part.data[i].value = v

HEAD = {17, 22, 7, 8, 4, 5, 2, 3}
NAILS = {67, 71, 75, 79, 83, 87, 91, 95, 99, 103}

# --- Fit the face to the portrait -------------------------------------------
# Reference pixels (portrait is 1312x1199): x = (u - 643)/2698, z = 1.5729 - (v - 427.7)/2698
PX = 2698.0


def img_to_model(u, v):
    return ((u - 643) / PX, 1.5729 - (v - 427.7) / PX)


LANDMARKS = [  # (x, z) on the base mesh  ->  pixel in the portrait
    # eyes: outer and inner corner, upper and lower lid
    ((-0.0469, 1.5723), (518.5, 431.5)), ((-0.0189, 1.5691), (585, 437.5)),
    ((-0.0344, 1.5776), (552.5, 416)), ((-0.0344, 1.5675), (552.5, 444)),
    ((0.0472, 1.5723), (771, 426)), ((0.0189, 1.5691), (699, 436.5)),
    ((0.0344, 1.5776), (736, 413)), ((0.0344, 1.5675), (736, 441)),
    # nose
    ((0.0, 1.5416), (640, 548)), ((-0.0192, 1.5336), (592.5, 550)), ((0.020, 1.5336), (690, 549)),
    ((0.0, 1.5296), (640, 567.5)),
    # lips
    ((-0.0296, 1.5013), (577.5, 632.5)), ((0.0296, 1.5013), (717.5, 627.5)), ((0.0, 1.5027), (645, 635)),
    ((0.0, 1.508), (642.5, 616)), ((0.0, 1.4936), (642.5, 665)),
    # outline, ears, brows
    ((0.0, 1.460), (645, 760)), ((-0.063, 1.503), (473, 620)), ((0.063, 1.503), (827, 617)),
    ((-0.0756, 1.573), (447, 440)), ((0.0756, 1.573), (845, 437)),
    ((-0.0907, 1.565), (403, 441)), ((0.0907, 1.565), (895, 437)),
    ((-0.0835, 1.527), (452, 545)), ((0.0835, 1.527), (847, 540)),
    ((-0.036, 1.590), (535, 385)), ((0.036, 1.590), (745, 379)),
]
ANCHORS = [(0.0, 1.684), (0.0, 1.642), (-0.15, 1.36), (0.15, 1.36), (-0.06, 1.40), (0.06, 1.40),
           (-0.12, 1.69), (0.12, 1.69)]


def tps(src, dst):
    n = len(src)
    u = lambda r: np.where(r > 0, r * r * np.log(np.maximum(r, 1e-9)), 0.0)
    k = u(np.linalg.norm(src[:, None] - src[None], axis=2)) + np.eye(n) * 1e-7
    p = np.hstack([np.ones((n, 1)), src])
    a = np.block([[k, p], [p.T, np.zeros((3, 3))]])
    w = np.linalg.solve(a, np.vstack([dst, np.zeros((3, 2))]))
    return lambda q: np.hstack([u(np.linalg.norm(q[:, None] - src[None], axis=2)),
                                np.ones((len(q), 1)), q]) @ w


source = np.array([l[0] for l in LANDMARKS] + ANCHORS)
target = np.array([img_to_model(*l[1]) for l in LANDMARKS] + ANCHORS)
warp = tps(source, target - source)
co = np.array([v.co[:] for v in body.data.vertices])
move = warp(co[:, [0, 2]])
t = np.clip((co[:, 2] - 1.40) / 0.05, 0, 1)
move *= (t * t * (3 - 2 * t))[:, None]
for v, d in zip(body.data.vertices, move):
    v.co.x += d[0]
    v.co.z += d[1]
body.data.update()

for o in [body] + eyes:
    o.data.transform(Matrix.Scale(SCALE, 4))
    for p in o.data.polygons:
        p.use_smooth = True


# --- Small helpers -----------------------------------------------------------
def load_pixels(path):
    image = bpy.data.images.load(path)
    w, h = image.size
    data = np.empty(w * h * 4, dtype=np.float32)
    image.pixels.foreach_get(data)
    return data.reshape(h, w, 4)[::-1, :, :3].copy()  # top row first, stored (sRGB) values


def save_image(name, rgb, quality=92):
    h, w = rgb.shape[:2]
    image = bpy.data.images.new(name, w, h, alpha=True)
    data = np.ones((h, w, 4), dtype=np.float32)
    data[..., :3] = np.clip(rgb[::-1], 0, 1)
    image.pixels.foreach_set(data.ravel())
    path = os.path.join(os.path.dirname(OUT), f'{name}.png')
    image.filepath_raw, image.file_format = path, 'PNG'
    image.save()
    bpy.data.images.remove(image)
    loaded = bpy.data.images.load(path)
    loaded.pack()
    return loaded


def linear(c):
    return tuple(((v / 255 + 0.055) / 1.055) ** 2.4 if v > 10 else v / 255 / 12.92 for v in c)


def material(name, color=(200, 200, 200), rough=0.7, metal=0.0, image=None, normal=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (*linear(color), 1)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    bsdf.inputs['Specular IOR Level'].default_value = 0.3
    if image:
        node = nodes.new('ShaderNodeTexImage')
        node.image = image
        links.new(node.outputs['Color'], bsdf.inputs['Base Color'])
    return mat


def noise(size, cells, seed):
    """Smooth value noise, 0..1."""
    grid = np.random.default_rng(seed).random((cells + 1, cells + 1))
    x = np.linspace(0, cells, size, endpoint=False)
    i = x.astype(int)
    f = x - i
    f = f * f * (3 - 2 * f)
    top = grid[i][:, i] * (1 - f) + grid[i][:, i + 1] * f
    low = grid[i + 1][:, i] * (1 - f) + grid[i + 1][:, i + 1] * f
    return top * (1 - f[:, None]) + low * f[:, None]


# --- Reference colours and glasses removal ----------------------------------
portrait = load_pixels(os.path.join(MEDIA, 'Cinematic Portrait of a Doctor in Scrubs.png'))


def patch(u0, v0, u1, v1):
    return np.median(portrait[v0:v1, u0:u1].reshape(-1, 3), axis=0)


SKIN = (patch(600, 300, 690, 330) + patch(505, 545, 545, 570) * 1 + patch(740, 545, 780, 570) + patch(600, 840, 690, 870)) / 4
BEARD = patch(625, 735, 665, 752) * 0.6 + SKIN * 0.4
HAIR = np.array([52, 33, 24]) / 255


def segment_mask(shape, strokes):
    h, w = shape
    yy, xx = np.mgrid[0:h, 0:w]
    mask = np.zeros(shape, bool)
    for points, width in strokes:
        for (ax, ay), (bx, by) in zip(points, points[1:] or points):
            dx, dy = bx - ax, by - ay
            t = np.clip(((xx - ax) * dx + (yy - ay) * dy) / max(dx * dx + dy * dy, 1e-6), 0, 1)
            mask |= np.hypot(xx - ax - t * dx, yy - ay - t * dy) <= width / 2
    return mask


def grid(points):
    """Points read off the 2x face crop used for measuring."""
    return [(340 + x / 2, 240 + y / 2) for x, y in points]


frames = segment_mask(portrait.shape[:2], [
    (grid([(232, 378), (250, 352), (300, 328), (370, 320), (450, 324), (510, 343), (546, 375), (551, 420),
           (541, 470), (511, 521), (460, 561), (400, 583), (340, 579), (285, 551), (249, 500), (232, 440), (232, 378)]), 17),
    (grid([(652, 374), (690, 336), (750, 311), (830, 309), (900, 321), (950, 344), (969, 380), (963, 450),
           (936, 516), (886, 558), (820, 577), (750, 567), (694, 527), (659, 470), (646, 420), (652, 374)]), 17),
    (grid([(540, 378), (575, 367), (615, 367), (656, 378)]), 17),
    (grid([(183, 310), (205, 368), (250, 378)]), 20), (grid([(1046, 288), (1000, 357), (955, 362)]), 20),
    (grid([(212, 376), (240, 378)]), 18), (grid([(960, 360), (995, 358)]), 18),
    (grid([(530, 440), (524, 462), (536, 482)]), 16), (grid([(668, 432), (674, 455), (684, 486)]), 16),
])
clean = portrait.copy()
ys, xs = np.nonzero(frames)
clean[frames] = SKIN
for i in range(500):
    around = (np.roll(clean, 1, 0) + np.roll(clean, -1, 0) + np.roll(clean, 1, 1) + np.roll(clean, -1, 1)) / 4
    clean[ys, xs] = around[ys, xs]
clean[ys, xs] += (rng.random(len(ys)) - 0.5)[:, None] * 0.04
# The photo's eyes must not be painted onto the lids; the eyeballs provide them.
gy, gx = np.mgrid[0:portrait.shape[0], 0:portrait.shape[1]]
apertures = np.zeros(portrait.shape[:2], bool)
for cx, cy, rx, ry in ((552, 431, 31, 11), (735, 427, 33, 12)):
    apertures |= ((gx - cx) / rx) ** 2 + ((gy - cy) / ry) ** 2 <= 1
ys, xs = np.nonzero(apertures)
clean[apertures] = SKIN * 0.72
for i in range(250):
    around = (np.roll(clean, 1, 0) + np.roll(clean, -1, 0) + np.roll(clean, 1, 1) + np.roll(clean, -1, 1)) / 4
    clean[ys, xs] = around[ys, xs]


def inside(poly, u, v):
    hit = np.zeros(u.shape, bool)
    for (ax, ay), (bx, by) in zip(poly, poly[1:] + poly[:1]):
        cross = ((ay > v) != (by > v)) & (u < (bx - ax) * (v - ay) / (by - ay + 1e-9) + ax)
        hit ^= cross
    return hit


FACE_OUTLINE = [(462, 318), (520, 280), (640, 272), (760, 280), (826, 318), (846, 385), (866, 388), (893, 410),
                (887, 470), (860, 535), (838, 545), (830, 615), (803, 690), (745, 745), (690, 768), (600, 768),
                (548, 742), (492, 690), (468, 620), (455, 545), (432, 540), (408, 470), (406, 405), (440, 392), (450, 320)]
NECK_OUTLINE = [(510, 690), (505, 820), (560, 890), (730, 890), (795, 820), (790, 690), (690, 770), (600, 770)]

# --- Head texture: cylindrical unwrap, filled from the portrait ---------------
me = body.data
parts = np.array([d.value for d in me.attributes['part'].data])
head_faces = [p.index for p in me.polygons
              if parts[p.index] in HEAD and p.center.z > 1.36 * SCALE]
Z0, ZH = 1.33, 0.38  # the whole neck, so nothing wraps round to the hair
uv_layer = me.uv_layers.active.data


def cylinder_uv(point):
    angle = math.atan2(point.x, -(point.y - 0.0 * SCALE))
    return angle / (2 * math.pi) + 0.5, (point.z / SCALE - Z0) / ZH


for index in head_faces:
    poly = me.polygons[index]
    uvs = [cylinder_uv(me.vertices[v].co) for v in poly.vertices]
    if max(u for u, _ in uvs) - min(u for u, _ in uvs) > 0.5:
        uvs = [(u + 1 if u < 0.5 else u, v) for u, v in uvs]
    for loop, uv in zip(poly.loop_indices, uvs):
        uv_layer[loop].uv = uv

SIZE_W, SIZE_H = 2048, 1024
pos = np.zeros((SIZE_H, SIZE_W, 3))
nor = np.zeros((SIZE_H, SIZE_W, 3))
filled = np.zeros((SIZE_H, SIZE_W), bool)
depth = np.zeros((SIZE_H, SIZE_W))
normals = [v.normal.copy() for v in me.vertices]
for index in head_faces:
    poly = me.polygons[index]
    loops = list(poly.loop_indices)
    for k in range(1, len(loops) - 1):
        tri = [loops[0], loops[k], loops[k + 1]]
        p = np.array([(uv_layer[l].uv.x * SIZE_W, (1 - uv_layer[l].uv.y) * SIZE_H) for l in tri])
        verts = [me.loops[l].vertex_index for l in tri]
        d = (p[1, 1] - p[2, 1]) * (p[0, 0] - p[2, 0]) + (p[2, 0] - p[1, 0]) * (p[0, 1] - p[2, 1])
        if abs(d) < 1e-9:
            continue
        x0, x1 = int(p[:, 0].min()) - 1, int(p[:, 0].max()) + 2
        y0, y1 = max(0, int(p[:, 1].min()) - 1), min(SIZE_H, int(p[:, 1].max()) + 2)
        if x1 <= x0 or y1 <= y0:
            continue
        xx, yy = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5)
        a = ((p[1, 1] - p[2, 1]) * (xx - p[2, 0]) + (p[2, 0] - p[1, 0]) * (yy - p[2, 1])) / d
        b = ((p[2, 1] - p[0, 1]) * (xx - p[2, 0]) + (p[0, 0] - p[2, 0]) * (yy - p[2, 1])) / d
        c = 1 - a - b
        ok = (a >= -0.02) & (b >= -0.02) & (c >= -0.02)
        if not ok.any():
            continue
        row = (yy[ok] - 0.5).astype(int)
        col = (xx[ok] - 0.5).astype(int) % SIZE_W
        weights = np.stack([a[ok], b[ok], c[ok]], 1)
        points = weights @ np.array([me.vertices[v].co[:] for v in verts])
        radius = np.hypot(points[:, 0], points[:, 1])
        wins = radius > depth[row, col]
        row, col = row[wins], col[wins]
        depth[row, col] = radius[wins]
        pos[row, col] = points[wins]
        nor[row, col] = weights[wins] @ np.array([normals[v][:] for v in verts])
        filled[row, col] = True

x, y, z = (pos[..., i] / SCALE for i in range(3))
ny = nor[..., 1] / np.maximum(np.linalg.norm(nor, axis=2), 1e-9)
u = 643 + x * PX
v = 427.7 - (z - 1.5729) * PX


def smooth(a, b, value):
    t = np.clip((value - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# Where there is no photo: plain skin, beard along the jaw, hair colour on the scalp.
grain = (noise(SIZE_W, 512, 1)[:SIZE_H] - 0.5)[..., None]
blotch = (noise(SIZE_W, 48, 2)[:SIZE_H] - 0.5)[..., None]
fill = SKIN + grain * 0.07 + blotch * 0.05
jaw = smooth(1.445, 1.457, z) * (1 - smooth(1.505, 1.525, z)) * smooth(0.035, 0.05, np.abs(x)) * (1 - smooth(-0.01, 0.01, y))
stubble = noise(SIZE_W, 700, 3)[:SIZE_H]
fill = fill * (1 - (jaw * (0.45 + 0.55 * stubble))[..., None]) + (BEARD * 0.55 + SKIN * 0.45) * (jaw * (0.45 + 0.55 * stubble))[..., None]
hairline = np.interp(y, [-0.11, -0.085, -0.055, -0.035, -0.012, 0.01, 0.06], [1.645, 1.632, 1.612, 1.60, 1.575, 1.55, 1.52])
ear = (np.abs(x) > 0.074) & (z < 1.60) & (y > -0.045) & (y < 0.012)
scalp = smooth(hairline - 0.006, hairline + 0.006, z) * np.where(ear, 0, 1)
sideburn = smooth(0.064, 0.072, np.abs(x)) * smooth(1.53, 1.55, z) * (1 - smooth(-0.04, -0.03, y)) * smooth(-0.065, -0.05, y)
scalp = np.maximum(scalp, sideburn * 0.85)
fill = fill * (1 - scalp[..., None]) + (HAIR + grain * 0.12) * scalp[..., None]

ui = np.clip(u.astype(int), 0, portrait.shape[1] - 1)
vi = np.clip(v.astype(int), 0, portrait.shape[0] - 1)
on_face = inside(FACE_OUTLINE, u, v)
on_neck = inside(NECK_OUTLINE, u, v) & ~on_face
weight = smooth(0.25, 0.68, -ny) * on_face + smooth(0.45, 0.85, -ny) * 0.7 * on_neck
# The photo's own hair hangs over the top of the forehead; keep that out.
weight *= 1 - smooth(1.622, 1.652, z)
for _ in range(14):  # soft edges between photo and plain skin
    weight = (weight * 2 + np.roll(weight, 3, 0) + np.roll(weight, -3, 0) + np.roll(weight, 3, 1) + np.roll(weight, -3, 1)) / 6
head_rgb = fill * (1 - weight[..., None]) + clean[vi, ui] * weight[..., None]
head_rgb[~filled] = SKIN
for _ in range(6):  # bleed past the edges of the unwrap
    head_rgb[~filled] = ((np.roll(head_rgb, 1, 0) + np.roll(head_rgb, -1, 0) + np.roll(head_rgb, 1, 1)
                          + np.roll(head_rgb, -1, 1)) / 4)[~filled]
head_image = save_image('mehdi_head', head_rgb)

skin_rgb = SKIN + (noise(512, 128, 4) - 0.5)[..., None] * 0.06 + (noise(512, 24, 5) - 0.5)[..., None] * np.array([0.035, 0.015, 0.015])
skin_mat = material('skin', rough=0.62, image=save_image('mehdi_skin', skin_rgb))
head_mat = material('head', rough=0.6, image=head_image)
nail_mat = material('nail', tuple(np.clip(SKIN * 255 + [8, 2, 4], 0, 255)), rough=0.35)
me.materials.clear()
for m in (skin_mat, head_mat, nail_mat):
    me.materials.append(m)
head_set = set(head_faces)
for p in me.polygons:
    p.material_index = 1 if p.index in head_set else 2 if parts[p.index] in NAILS else 0

# --- Eyes --------------------------------------------------------------------
yy, xx = np.mgrid[0:128, 0:128]
r = np.hypot(xx - 63.5, yy - 63.5) / 64  # 1.0 = eyeball radius
eye_rgb = np.ones((128, 128, 3)) * np.array([205, 190, 182]) / 255
iris = np.array([84, 52, 30]) / 255 * (0.8 + 0.5 * noise(128, 40, 6))[..., None]
eye_rgb = np.where((r < 0.45)[..., None], iris, eye_rgb)
eye_rgb[(r >= 0.39) & (r < 0.45)] *= 0.55
eye_rgb[r < 0.17] = 0.03
eye_mat = material('eye', rough=0.12, image=save_image('mehdi_eye', eye_rgb))
for eye in eyes:
    centre = sum((v.co for v in eye.data.vertices), Vector()) / len(eye.data.vertices)
    radius = max((v.co - centre).length for v in eye.data.vertices)
    layer = eye.data.uv_layers.active.data
    for poly in eye.data.polygons:
        for loop in poly.loop_indices:
            p = eye.data.vertices[eye.data.loops[loop].vertex_index].co - centre
            back = p.y > 0
            layer[loop].uv = (0.02, 0.02) if back else (0.5 + p.x / radius / 2, 0.5 + p.z / radius / 2)
    eye.data.materials.clear()
    eye.data.materials.append(eye_mat)


# --- Skeleton ----------------------------------------------------------------
def centre_of(part_id):
    faces = [p for p, v in zip(body.data.polygons, parts) if v == part_id]
    return sum((p.center for p in faces), Vector()) / len(faces)


def S(x, y, z):
    return Vector((x, y, z)) * SCALE


BONES = {  # name: (head, tail, parent)
    'hips': (S(0, 0, 0.92), S(0, 0, 1.02), None),
    'spine': (S(0, 0, 1.02), S(0, 0, 1.17), 'hips'),
    'chest': (S(0, 0, 1.17), S(0, 0.005, 1.39), 'spine'),
    'neck': (S(0, 0.005, 1.42), S(0, -0.012, 1.50), 'chest'),
    'head': (S(0, -0.012, 1.50), S(0, -0.012, 1.68), 'neck'),
}
FINGERS = {'thumb': (80, 84), 'index': (76, 88), 'middle': (72, 92), 'ring': (68, 96), 'pinky': (64, 100)}
for side, sx, index in (('L', 1, 0), ('R', -1, 1)):
    P = lambda x, y, z: S(x * sx, y, z)
    BONES.update({
        f'clavicle.{side}': (P(0.025, -0.01, 1.39), P(0.15, 0.012, 1.375), 'chest'),
        f'upperarm.{side}': (P(0.165, 0.012, 1.355), P(0.285, 0.016, 1.10), f'clavicle.{side}'),
        f'forearm.{side}': (P(0.285, 0.016, 1.10), P(0.375, -0.07, 0.875), f'upperarm.{side}'),
        f'hand.{side}': (P(0.375, -0.07, 0.875), P(0.41, -0.095, 0.815), f'forearm.{side}'),
        f'thigh.{side}': (P(0.092, -0.005, 0.90), P(0.132, -0.012, 0.49), 'hips'),
        f'shin.{side}': (P(0.132, -0.012, 0.49), P(0.17, 0.045, 0.092), f'thigh.{side}'),
        f'foot.{side}': (P(0.17, 0.045, 0.092), P(0.212, -0.065, 0.022), f'shin.{side}'),
        f'toe.{side}': (P(0.212, -0.065, 0.022), P(0.232, -0.125, 0.014), f'foot.{side}'),
    })
    for finger, first in FINGERS.items():
        c1, c2, c3 = (centre_of(first[index] + i) for i in range(3))
        joints = [c1 - (c2 - c1) / 2, (c1 + c2) / 2, (c2 + c3) / 2, c3 + (c3 - c2) / 2]
        parent = f'hand.{side}'
        for i in range(3):
            BONES[f'{finger}{i + 1}.{side}'] = (joints[i], joints[i + 1], parent)
            parent = f'{finger}{i + 1}.{side}'

arm_data = bpy.data.armatures.new('MehdiRig')
rig = bpy.data.objects.new('MehdiRig', arm_data)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')
for name, (head, tail, parent) in BONES.items():
    bone = arm_data.edit_bones.new(name)
    bone.head, bone.tail = head, tail
    if parent:
        bone.parent = arm_data.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')

for o in scene.objects:
    o.select_set(False)
body.select_set(True)
rig.select_set(True)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
unweighted = sum(1 for v in body.data.vertices if not v.groups)
print('unweighted vertices', unweighted)


def bind(obj, bone):
    """Rigid: the whole object follows one bone."""
    obj.vertex_groups.clear()
    group = obj.vertex_groups.new(name=bone)
    group.add(range(len(obj.data.vertices)), 1.0, 'REPLACE')
    obj.parent = rig
    obj.modifiers.new('rig', 'ARMATURE').object = rig


for eye in eyes:
    bind(eye, 'head')

# The base mesh is more muscular than the reference: slim the arms towards their bones.
arm_parts = {20: 'upperarm', 21: 'upperarm', 11: 'forearm', 12: 'forearm'}
slim = {}
for poly, kind in zip(body.data.polygons, [d.value for d in body.data.attributes['part'].data]):
    if kind in arm_parts:
        for v in poly.vertices:
            slim[v] = arm_parts[kind]
for index, segment in slim.items():
    co = body.data.vertices[index].co
    a, b, _ = BONES[f"{segment}.{'L' if co.x > 0 else 'R'}"]
    t = min(max((co - a).dot(b - a) / (b - a).length_squared, 0), 1)
    axis = a.lerp(b, t)
    amount = 0.09 * math.sin(math.pi * min(max(t, 0.06), 0.94))
    body.data.vertices[index].co = axis + (co - axis) * (1 - amount)
body.data.update()

# --- Clothes: shells taken from the body, so they move with it ----------------
body_bvh = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())
parts = np.array([d.value for d in body.data.attributes['part'].data])


def arm_t(point):
    """How far along the upper arm, 0 at the shoulder and 1 at the elbow."""
    side = 'L' if point.x > 0 else 'R'
    a, b, _ = BONES[f'upperarm.{side}']
    return (point - a).dot(b - a) / (b - a).length_squared


def is_top(c, part_id, margin=0.0):
    z = c.z / SCALE
    if part_id in (20, 21):
        return arm_t(c) < 0.56 - margin * 8
    if part_id in (11, 12):
        return False
    if z < 0.865 + margin or z > 1.47:
        return False
    if part_id not in (1, 19, 18, 17):
        return False
    if part_id == 17:  # neck set reaches the shoulders: take only the low part
        return z < 1.425 - margin and abs(c.x) / SCALE > 0.055
    # V neck
    return not (c.y < 0.01 and z > 1.305 - margin + abs(c.x) / SCALE * 2.3)


def is_pants(c, part_id, margin=0.0):
    z = c.z / SCALE
    return part_id in (18, 19, 23, 24, 15, 16, 13, 14) and z < 0.955 - margin and z > 0.085 + margin


def is_shoe(c, part_id, margin=0.0):
    return (part_id in (13, 14, 15, 16) or 25 <= part_id <= 63) and c.z / SCALE < 0.105 - margin


def shell(name, chooses, offset, smoothing, mat, minimum, radius=None, decimate=1.0, snap=None, hang=None):
    obj = body.copy()
    obj.data = body.data.copy()
    obj.name = name
    scene.collection.objects.link(obj)
    keep = [chooses(p.center, parts[p.index]) for p in body.data.polygons]
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep[f.index]], context='FACES')
    if snap:  # straight necklines, cuffs and hems rather than the faces' staircase
        for v in bm.verts:
            if v.is_boundary:
                v.co = snap(v.co)
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * offset
    for _ in range(smoothing):
        inner = [v for v in bm.verts if not v.is_boundary]
        bmesh.ops.smooth_vert(bm, verts=inner, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.normal_update()
    for v in bm.verts:
        if radius:  # hang straight from the hip instead of clinging to the leg
            side = 'L' if v.co.x > 0 else 'R'
            for bone in (f'thigh.{side}', f'shin.{side}'):
                a, b, _ = BONES[bone]
                t = (v.co - a).dot(b - a) / (b - a).length_squared
                if 0.08 < t <= 1.0 or (bone.startswith('shin') and t > 0):
                    axis = a + (b - a) * min(t, 1)
                    out = v.co - axis
                    want = radius(bone, t)
                    if out.length < want:
                        v.co = axis + out.normalized() * want
        if hang:
            hang(v.co)
        hit, normal, _, _ = body_bvh.find_nearest(v.co)
        if hit is not None and (v.co - hit).dot(normal) < minimum:
            v.co = hit + normal * minimum
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.material_index = 0
        p.use_smooth = True
    if decimate < 1:
        mod = obj.modifiers.new('less', 'DECIMATE')
        mod.ratio = decimate
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_move_to_index(modifier=mod.name, index=0)
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return obj


NAVY = (30, 40, 94)


def cloth_image(name, seed):
    folds = noise(512, 10, seed) - 0.5
    fine = noise(512, 256, seed + 1) - 0.5
    rgb = np.array(NAVY) / 255 * (1 + folds * 0.22 + fine * 0.16)[..., None]
    return save_image(name, rgb)


scrub_mat = material('scrubs', rough=0.85, image=cloth_image('mehdi_scrubs', 11))
pants_mat = material('trousers', rough=0.85, image=cloth_image('mehdi_trousers', 21))
trim_mat = material('trim', (24, 32, 76), rough=0.85)

def snap_top(co):
    x, y, z = co / SCALE
    if abs(x) > 0.19 and arm_t(co) > 0.42:
        a, b, _ = BONES[f"upperarm.{'L' if x > 0 else 'R'}"]
        return co + (b - a) * (0.56 - arm_t(co))
    if z < 0.91:
        return Vector((co.x, co.y, 0.862 * SCALE))
    line = 1.303 + abs(x) * 2.3
    if y < 0.01 and line < 1.435 and abs(z - line) < 0.05:
        return Vector((co.x, co.y, line * SCALE))
    return co.copy()


def hang_top(co):
    """A scrub top falls straight from the chest instead of following the waist."""
    x, y, z = co / SCALE
    if 0.855 < z < 1.2 and abs(x) < 0.21:
        reach = math.hypot(x / 0.168, y / 0.122)
        if 0.2 < reach < 1:
            co.x /= reach
            co.y /= reach


def snap_pants(co):
    z = co.z / SCALE
    if z < 0.14:
        return Vector((co.x, co.y, 0.083 * SCALE))
    if z > 0.92:
        return Vector((co.x, co.y, 0.952 * SCALE))
    return co.copy()


top = shell('top', lambda c, i: is_top(c, i, -0.008), 0.014, 18, scrub_mat, 0.010, snap=snap_top, hang=hang_top)
pants = shell('trousers', lambda c, i: is_pants(c, i, -0.006), 0.012, 30, pants_mat, 0.008, snap=snap_pants,
              radius=lambda bone, t: SCALE * (0.088 - 0.012 * min(t, 1) if bone.startswith('thigh')
                                              else 0.076 - 0.014 * min(t, 1)))


def forearm_t(point):
    """How far along the forearm, 0 at the elbow and 1 at the wrist."""
    side = 'L' if point.x > 0 else 'R'
    a, b, _ = BONES[f'forearm.{side}']
    return (point - a).dot(b - a) / (b - a).length_squared


def is_fp_sleeve(c, part_id):
    """The first-person hands reference shows sleeves down to the elbow."""
    if part_id in (20, 21):
        return arm_t(c) > 0.2
    return part_id in (11, 12) and forearm_t(c) < 0.13


def snap_fp_sleeve(co):
    if forearm_t(co) > -0.1:
        a, b, _ = BONES[f"forearm.{'L' if co.x > 0 else 'R'}"]
        return co + (b - a) * (0.11 - forearm_t(co))
    return co.copy()


fp_sleeve = shell('fp_sleeve', is_fp_sleeve, 0.013, 10, scrub_mat, 0.011, snap=snap_fp_sleeve)


def mesh_object(name, verts, faces, mat, uvs=None, smooth_faces=True):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(v) for v in verts], [], faces)
    mesh.materials.append(mat)
    layer = mesh.uv_layers.new(name='UVMap').data
    if uvs:
        flat = [uv for face in uvs for uv in face]
        for i, uv in enumerate(flat):
            layer[i].uv = uv
    for p in mesh.polygons:
        p.use_smooth = smooth_faces
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    return obj


def tube(name, points, radius, mat, sides=6, closed=False):
    points = [Vector(p) for p in points]
    verts, faces = [], []
    n = len(points)
    up = Vector((0, 0, 1))
    for i, p in enumerate(points):
        ahead = points[(i + 1) % n] if closed or i + 1 < n else p
        behind = points[i - 1] if closed or i > 0 else p
        d = (ahead - behind).normalized()
        a = d.cross(up if abs(d.z) < 0.9 else Vector((1, 0, 0))).normalized()
        b = d.cross(a)
        r = radius(i / max(n - 1, 1)) if callable(radius) else radius
        verts += [p + (a * math.cos(k / sides * math.tau) + b * math.sin(k / sides * math.tau)) * r for k in range(sides)]
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        for k in range(sides):
            m = (k + 1) % sides
            faces.append((i * sides + k, i * sides + m, j * sides + m, j * sides + k))
    return mesh_object(name, verts, faces, mat)


def spline(points, per=5, closed=False):
    """Catmull-Rom through the points."""
    pts = [Vector(p) for p in points]
    out = []
    n = len(pts)
    for i in range(n if closed else n - 1):
        p0, p1, p2, p3 = (pts[(i + k) % n] if closed else pts[min(max(i + k, 0), n - 1)] for k in (-1, 0, 1, 2))
        for s in range(per):
            t = s / per
            out.append(0.5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                              + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    if not closed:
        out.append(pts[-1])
    return out


# Hem and neckline trim on the top.
def boundary_loops(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    edges = {e for e in bm.edges if e.is_boundary}
    loops = []
    while edges:
        e = edges.pop()
        chain = [e.verts[0], e.verts[1]]
        while True:
            nxt = next((f for f in chain[-1].link_edges if f in edges), None)
            if not nxt:
                break
            edges.remove(nxt)
            chain.append(nxt.other_vert(chain[-1]))
        loops.append([v.co.copy() for v in chain])
    bm.free()
    return loops


trims = []
for i, loop in enumerate(boundary_loops(top)):
    if len(loop) > 8:
        t_obj = tube(f'trim{i}', loop, 0.0042, trim_mat, sides=4, closed=True)
        trims.append(t_obj)

# Weight anything made from scratch by copying the nearest body vertex.
from mathutils.kdtree import KDTree

tree = KDTree(len(body.data.vertices))
for v in body.data.vertices:
    tree.insert(v.co, v.index)
tree.balance()
group_names = [g.name for g in body.vertex_groups]
# Taken now: parts of the body are removed further down.
source_weights = [[(group_names[g.group], g.weight) for g in v.groups] for v in body.data.vertices]


def borrow_weights(obj):
    groups = {}
    for v in obj.data.vertices:
        _, index, _ = tree.find(v.co)
        for name, weight in source_weights[index]:
            if name not in groups:
                groups[name] = obj.vertex_groups.new(name=name)
            groups[name].add([v.index], weight, 'REPLACE')
    obj.parent = rig
    obj.modifiers.new('rig', 'ARMATURE').object = rig


for o in trims:
    borrow_weights(o)

top_bvh = BVHTree.FromObject(top, bpy.context.evaluated_depsgraph_get())
pants_bvh = BVHTree.FromObject(pants, bpy.context.evaluated_depsgraph_get())


def on_cloth(bvh, x, z, lift, back=False):
    """A point just in front of the cloth at (x, z)."""
    start = Vector((x, 1.0 if back else -1.0, z))
    hit = bvh.ray_cast(start, Vector((0, -1 if back else 1, 0)))[0]
    if hit is None:
        hit = bvh.find_nearest(Vector((x, 0.12 if back else -0.14, z)))[0]
    return hit + Vector((0, lift if back else -lift, 0))


def patch_on(name, bvh, x0, x1, z0, z1, lift, mat, uv=False, across=4, down=4):
    verts, faces, uvs = [], [], []
    for j in range(down + 1):
        for i in range(across + 1):
            verts.append(on_cloth(bvh, x0 + (x1 - x0) * i / across, z0 + (z1 - z0) * j / down, lift))
    for j in range(down):
        for i in range(across):
            a = j * (across + 1) + i
            faces.append((a, a + 1, a + across + 2, a + across + 1))
            uvs.append([(i / across, j / down), ((i + 1) / across, j / down),
                        ((i + 1) / across, (j + 1) / down), (i / across, (j + 1) / down)])
    return mesh_object(name, verts, faces, mat, uvs if uv else None)


for k, (x0, x1, z0, z1) in enumerate(((-0.155, -0.045, 0.925, 1.045), (0.045, 0.155, 0.925, 1.045), (0.052, 0.142, 1.232, 1.325))):
    x0, x1, z0, z1 = (value * SCALE for value in (x0, x1, z0, z1))
    borrow_weights(patch_on(f'pocket{k}', top_bvh, x0, x1, z0, z1, 0.005, scrub_mat))
    edge = [on_cloth(top_bvh, x0 + (x1 - x0) * i / 6, z1, 0.007) for i in range(7)]
    borrow_weights(tube(f'pocketedge{k}', edge, 0.0024, trim_mat, sides=4))
    for side_x in (x0, x1):
        seam = [on_cloth(top_bvh, side_x, z0 + (z1 - z0) * i / 5, 0.006) for i in range(6)]
        borrow_weights(tube(f'pocketseam{k}{side_x > 0}{side_x:.3f}', seam, 0.0014, trim_mat, sides=3))

for sx, side in ((1, 'L'), (-1, 'R')):  # cargo pockets on the outside of each thigh
    a, b, _ = BONES[f'thigh.{side}']
    verts, faces = [], []
    for j in range(5):
        t = 0.55 + j * 0.085
        axis = a.lerp(b, t)
        for i in range(5):
            y = -0.055 + i * 0.027
            start = Vector((sx * 1.0, axis.y + y, axis.z))
            hit = pants_bvh.ray_cast(start, Vector((-sx, 0, 0)))[0] or pants_bvh.find_nearest(start)[0]
            edge = i in (0, 4) or j in (0, 4)
            verts.append(hit + Vector((sx * (0.006 if edge else 0.02), 0, 0)))
    for j in range(4):
        for i in range(4):
            q = (j * 5 + i, j * 5 + i + 1, (j + 1) * 5 + i + 1, (j + 1) * 5 + i)
            faces.append(q if sx < 0 else q[::-1])
    bind(mesh_object(f'cargo{side}', verts, faces, pants_mat, smooth_faces=False), f'thigh.{side}')
    bind(tube(f'flap{side}', [verts[15 + i] + Vector((sx * 0.004, 0, 0)) for i in range(5)], 0.0032, trim_mat, sides=4), f'thigh.{side}')

# Sneakers: a smooth last wrapped round each foot, so no toes show through.
shoe_mat = material('sneaker', (188, 186, 182), rough=0.6)
sole_mat = material('sole', (150, 148, 145), rough=0.8)
for sx, side in ((1, 'L'), (-1, 'R')):
    foot = [v.co.copy() for v in body.data.vertices if v.co.x * sx > 0 and v.co.z < 0.07 * SCALE]
    heel_y, toe_y_end = max(p.y for p in foot), min(p.y for p in foot)
    heel = sum((p for p in foot if p.y > heel_y - 0.03), Vector()) / sum(1 for p in foot if p.y > heel_y - 0.03)
    tip = sum((p for p in foot if p.y < toe_y_end + 0.03), Vector()) / sum(1 for p in foot if p.y < toe_y_end + 0.03)
    heel.y, tip.y = heel_y + 0.012, toe_y_end - 0.014
    heel.z = tip.z = 0
    along = tip - heel
    across = Vector((-along.y, along.x, 0)).normalized()
    stations = [0.0, 0.05, 0.16, 0.3, 0.45, 0.6, 0.74, 0.86, 0.95, 1.0]
    widths = [0.026, 0.043, 0.051, 0.05, 0.052, 0.058, 0.059, 0.053, 0.038, 0.016]
    heights = [0.07, 0.102, 0.112, 0.118, 0.1, 0.082, 0.068, 0.058, 0.046, 0.032]
    ring_size, verts, faces = 14, [], []
    for t, w, h in zip(stations, widths, heights):
        spring = max(t - 0.7, 0) * 0.05  # the toe lifts off the ground a little
        for k in range(ring_size):
            a = k / ring_size * math.tau
            c, sn = math.cos(a), math.sin(a)
            side_off = math.copysign(abs(c) ** 0.6, c) * w * SCALE
            up = (math.copysign(abs(sn) ** 0.6, sn) + 1) / 2 * (h * SCALE - spring)
            verts.append(heel + along * t + across * side_off + Vector((0, 0, spring + up)))
    for i in range(len(stations) - 1):
        for k in range(ring_size):
            m = (k + 1) % ring_size
            faces.append((i * ring_size + k, i * ring_size + m, (i + 1) * ring_size + m, (i + 1) * ring_size + k))
    faces.append(tuple(range(ring_size))[::-1])
    faces.append(tuple(range((len(stations) - 1) * ring_size, len(stations) * ring_size)))
    shoe = mesh_object(f'shoe{side}', verts, faces, shoe_mat)
    shoe.data.materials.append(sole_mat)
    bm = bmesh.new()
    bm.from_mesh(shoe.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(shoe.data)
    bm.free()
    for p in shoe.data.polygons:
        p.material_index = 1 if p.center.z < 0.03 * SCALE else 0
    laces = [heel + along * t + Vector((0, 0, h * SCALE + 0.002)) for t, h in ((0.45, 0.1), (0.6, 0.082), (0.72, 0.07))]
    lace_objects = [tube(f'lace{side}{i}', [p - across * 0.022, p + Vector((0, 0, 0.004)), p + across * 0.022], 0.0028, sole_mat, sides=4)
                    for i, p in enumerate(laces)]
    toe_y = BONES[f'toe.{side}'][0].y
    for part_obj in [shoe] + lace_objects:
        foot_group = part_obj.vertex_groups.new(name=f'foot.{side}')
        toe_group = part_obj.vertex_groups.new(name=f'toe.{side}')
        for v in part_obj.data.vertices:
            w = min(max((toe_y - v.co.y) / 0.03 + 0.5, 0), 1)
            foot_group.add([v.index], 1 - w, 'REPLACE')
            toe_group.add([v.index], w, 'REPLACE')
        part_obj.parent = rig
        part_obj.modifiers.new('rig', 'ARMATURE').object = rig

# Body hidden under the clothes is removed, keeping a margin at every opening.
covered = [p.index for p in body.data.polygons
           if parts[p.index] != 0 and (is_top(p.center, parts[p.index], 0.022)
                                       or is_pants(p.center, parts[p.index], 0.02)
                                       or is_shoe(p.center, parts[p.index], 0.0))]
bm = bmesh.new()
bm.from_mesh(body.data)
bm.faces.ensure_lookup_table()
bmesh.ops.delete(bm, geom=[bm.faces[i] for i in covered], context='FACES')
bm.to_mesh(body.data)
bm.free()

# --- Hair: a solid volume with curled locks lying on it -----------------------
from mathutils import noise as mnoise

hair_mats = [material(f'hair{i}', c, rough=r) for i, (c, r) in
             enumerate([((40, 25, 18), 0.75), ((60, 38, 25), 0.6), ((84, 55, 36), 0.55)])]
parts = np.array([d.value for d in body.data.attributes['part'].data])


def hairline_at(y):
    return float(np.interp(y / SCALE, [-0.11, -0.085, -0.055, -0.035, -0.012, 0.01, 0.06],
                           [1.645, 1.634, 1.614, 1.60, 1.575, 1.548, 1.515])) * SCALE


def top_ness(co):
    return min(max((co.z / SCALE - 1.628) / 0.045, 0), 1) * min(max((0.074 - abs(co.x) / SCALE) / 0.025, 0), 1)


ears_clear = lambda c: not (abs(c.x) / SCALE > 0.072 and c.z / SCALE < 1.602 and -0.045 < c.y / SCALE < 0.012)
scalp = [p.index for p in body.data.polygons
         if parts[p.index] == 17 and p.center.z > hairline_at(p.center.y) and ears_clear(p.center)]
volume = body.copy()
volume.data = body.data.copy()
volume.name = 'hairvolume'
scene.collection.objects.link(volume)
volume.modifiers.clear()
bm = bmesh.new()
bm.from_mesh(volume.data)
bm.faces.ensure_lookup_table()
keep = set(scalp)
bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.index not in keep], context='FACES')
bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=1, use_grid_fill=True)
bm.normal_update()
normals_now = {v: v.normal.copy() for v in bm.verts}
for v in bm.verts:
    top_amount = top_ness(v.co)
    front = min(max((-v.co.y / SCALE - 0.035) / 0.055, 0), 1)
    lump = mnoise.noise(v.co * 55) * (0.004 + 0.007 * top_amount) + mnoise.noise(v.co * 130) * 0.0025
    thick = 0.0035 if v.is_boundary else 0.007 + 0.026 * top_amount + 0.008 * top_amount * front + lump
    v.co += normals_now[v] * thick
    # The quiff: the top is pushed up, forward and over to his left.
    if not v.is_boundary:
        v.co += Vector((0.008, -0.006 * front, 0.008 * front)) * top_amount
for _ in range(2):
    bmesh.ops.smooth_vert(bm, verts=[v for v in bm.verts if not v.is_boundary], factor=0.4,
                          use_axis_x=True, use_axis_y=True, use_axis_z=True)
bm.to_mesh(volume.data)
bm.free()
volume.data.materials.clear()
volume.data.materials.append(hair_mats[0])
for p in volume.data.polygons:
    p.material_index = 0
    p.use_smooth = True
mod = volume.modifiers.new('less', 'DECIMATE')
mod.ratio = 0.45
bpy.context.view_layer.objects.active = volume
bpy.ops.object.modifier_apply(modifier='less')
volume.vertex_groups.clear()
volume_bvh = BVHTree.FromPolygons([v.co.copy() for v in volume.data.vertices], [list(p.vertices) for p in volume.data.polygons])
volume_faces = list(volume.data.polygons)
volume_points = [v.co.copy() for v in volume.data.vertices]
volume_normals = [v.normal.copy() for v in volume.data.vertices]
face_data = [(list(p.vertices), p.area, p.center.copy()) for p in volume_faces]
bind(volume, 'head')

areas = np.array([area * (1 + 1.6 * top_ness(c)) for _, area, c in face_data])
chosen = rng.choice(len(face_data), 430, p=areas / areas.sum())
strands = {0: ([], []), 1: ([], []), 2: ([], [])}


def lock(root, flow, length, width, lift, phase, shade, free=False):
    points, p = [root], root
    step = length / 5
    for s in range(1, 6):
        hit, n, _, _ = volume_bvh.find_nearest(p)
        heading = (flow - n * flow.dot(n)).normalized() if not free else flow.normalized()
        side = heading.cross(n).normalized()
        p = p + heading * step + side * math.sin(phase + s * 1.5) * step * 0.55
        if not free:
            hit, n2, _, _ = volume_bvh.find_nearest(p)
            p = hit + n2 * (0.0015 + lift * math.sin(math.pi * s / 6) + 0.0012 * s * lift / 0.006)
        else:
            p = p + Vector((0, 0, -0.0018 * s))
        points.append(p)
    verts, faces = strands[shade]
    base = len(verts)
    for s, point in enumerate(points):
        hit, n, _, _ = volume_bvh.find_nearest(point)
        ahead = points[min(s + 1, 5)] - points[max(s - 1, 0)]
        side = ahead.cross(n).normalized()
        half = width * (1 - (s / 5.4) ** 2) / 2
        verts += [point - side * half, point + n * half * 0.55, point + side * half]
    for s in range(5):
        a, b = base + s * 3, base + (s + 1) * 3
        faces += [(a, a + 1, b + 1, b), (a + 1, a + 2, b + 2, b + 1)]


for face_index in chosen:
    ids, _, _ = face_data[face_index]
    w = rng.dirichlet(np.ones(len(ids)))
    root = sum((volume_points[i] * float(k) for i, k in zip(ids, w)), Vector())
    n = sum((volume_normals[i] * float(k) for i, k in zip(ids, w)), Vector()).normalized()
    amount = top_ness(root)
    # Top: swept up and across. Sides and back: short, combed back and down.
    flow = Vector((0.75, 0.55, 0.2) if root.x > -0.025 else (-0.65, 0.5, 0.15)) if amount > 0.3 else Vector((0, 0.55, -0.6))
    flow += Vector((rng.random() - 0.5, rng.random() - 0.5, rng.random() - 0.5)) * 0.5
    lock(root + n * 0.001, flow, (0.02 + 0.035 * amount) * (0.75 + 0.5 * rng.random()), 0.0065 + 0.004 * amount,
         0.0025 + 0.007 * amount * rng.random(), rng.random() * math.tau, int(rng.choice(3, p=[0.5, 0.36, 0.14])))
for k in range(16):  # loose curls over the forehead
    x = (-0.045 + 0.0065 * k + 0.004 * (rng.random() - 0.5)) * SCALE
    start = Vector((x, -0.2, (1.662 + 0.008 * rng.random()) * SCALE))
    hit = volume_bvh.find_nearest(start)[0]
    lock(hit, Vector((0.5 + rng.random() * 0.4, -0.55, -0.35)), 0.022 + 0.016 * rng.random(), 0.0042, 0.004,
         rng.random() * math.tau, int(rng.choice(3, p=[0.45, 0.4, 0.15])), free=True)
for shade, (verts, faces) in strands.items():
    bind(mesh_object(f'hair{shade}', verts, faces, hair_mats[shade], smooth_faces=False), 'head')

# --- Glasses -----------------------------------------------------------------
frame_mat = material('frames', (18, 18, 20), rough=0.3, metal=0.6)
head_bvh = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())


def face_front(x, z):
    hit = head_bvh.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0)))[0]
    return hit.y if hit else -0.1


cz = 1.5615 * SCALE
half_w, half_h = 0.0308 * SCALE, 0.0268 * SCALE
lens_y = min(face_front(sx * 0.038 * SCALE + dx, cz + dz) for sx in (-1, 1)
             for dx in (-0.02, 0, 0.02) for dz in (-0.018, 0, 0.018)) - 0.011
ears_y = -0.012 * SCALE
for sx in (-1, 1):
    rim = []
    for k in range(32):
        a = k / 32 * math.tau
        c, s = math.cos(a), math.sin(a)
        px = math.copysign(abs(c) ** 0.86, c) * half_w * (1 + 0.05 * s)
        pz = math.copysign(abs(s) ** 0.9, s) * half_h
        rim.append(Vector((sx * 0.0385 * SCALE + px, lens_y + (abs(px) ** 2) * 3, cz + pz)))
    bind(tube(f'rim{sx}', rim, 0.00185, frame_mat, sides=5, closed=True), 'head')
    outer = Vector((sx * 0.0685 * SCALE, lens_y + 0.004, cz + 0.013))
    temple = spline([outer, (sx * 0.079 * SCALE, lens_y + 0.018, cz + 0.016),
                     (sx * 0.0845 * SCALE, -0.055 * SCALE, cz + 0.016),
                     (sx * 0.0880 * SCALE, ears_y, cz + 0.011),
                     (sx * 0.0845 * SCALE, ears_y + 0.022, cz - 0.012)], per=4)
    bind(tube(f'temple{sx}', temple, 0.0017, frame_mat, sides=4), 'head')
bridge = spline([(-0.0095 * SCALE, lens_y, cz + 0.010), (0, lens_y - 0.002, cz + 0.0155), (0.0095 * SCALE, lens_y, cz + 0.010)], per=4)
bind(tube('bridge', bridge, 0.0016, frame_mat, sides=4), 'head')

# --- Stethoscope, badge, watch -----------------------------------------------
rubber = material('rubber', (16, 16, 18), rough=0.45)
steel = material('steel', (190, 192, 196), rough=0.28, metal=1.0)
S_ = SCALE


def chest(x, z, lift=0.011):
    return on_cloth(top_bvh, x * S_, z * S_, lift)


neck_back = Vector((0, 0.063, 1.462)) * S_
right = [neck_back, Vector((-0.055, 0.035, 1.462)) * S_, Vector((-0.085, -0.02, 1.432)) * S_,
         chest(-0.092, 1.385), chest(-0.098, 1.32), chest(-0.093, 1.265)]
left = [neck_back, Vector((0.055, 0.035, 1.462)) * S_, Vector((0.085, -0.02, 1.432)) * S_,
        chest(0.094, 1.385), chest(0.098, 1.34)]
for name, path in (('steth_r', right), ('steth_l', left)):
    borrow_weights(tube(name, spline(path, 6), 0.0055 * S_, rubber, sides=6))
fork = chest(-0.093, 1.265)
for k, dx in enumerate((-0.026, 0.02)):
    ear_tube = [fork, chest(-0.093 + dx, 1.215), chest(-0.093 + dx * 0.8, 1.165), chest(-0.093 + dx * 0.1, 1.135)]
    borrow_weights(tube(f'earpiece{k}', spline(ear_tube, 5), 0.0028 * S_, steel, sides=5))
piece = chest(0.098, 1.33, 0.016)
disc = [piece + Vector((math.cos(k / 14 * math.tau) * 0.017, 0, math.sin(k / 14 * math.tau) * 0.017)) for k in range(14)]
borrow_weights(tube('chestpiece', disc, 0.0065, steel, sides=6, closed=True))
face = mesh_object('chestpiece_face', [p + Vector((0, -0.004, 0)) for p in disc], [list(range(14))[::-1]], steel)
borrow_weights(face)

action_ref = load_pixels(os.path.join(MEDIA, 'Doctor Investigates the Shadows.png'))
badge_image = save_image('mehdi_badge', action_ref[574:657, 918:967])
badge_mat = material('badge', rough=0.35, image=badge_image)
badge = patch_on('badge', top_bvh, 0.072 * S_, 0.125 * S_, 1.188 * S_, 1.268 * S_, 0.009, badge_mat, uv=True, across=2, down=2)
borrow_weights(badge)
borrow_weights(tube('clip', [chest(0.098, 1.29, 0.011), chest(0.098, 1.266, 0.012)], 0.004, steel, sides=5))

strap = material('strap', (20, 20, 22), rough=0.6)
glass = material('watchface', (8, 9, 12), rough=0.08)
a, b, _ = BONES['forearm.L']
axis = (b - a).normalized()
at = a.lerp(b, 0.87)
u_axis = axis.cross(Vector((0, -1, 0))).normalized()
v_axis = axis.cross(u_axis).normalized()


def forearm_radius(direction):
    hit = head_bvh.ray_cast(at + direction * 0.12, -direction, 0.12)[0]
    return (hit - at).length if hit else 0.029


ring = [at + d * (forearm_radius(d) + 0.0018) for d in
        (u_axis * math.cos(k / 20 * math.tau) + v_axis * math.sin(k / 20 * math.tau) for k in range(20))]
band = [p + axis * shift for p in ring for shift in (-0.0115, 0.0115)]
watch_parts = [mesh_object('strap', band, [(2 * k, 2 * ((k + 1) % 20), 2 * ((k + 1) % 20) + 1, 2 * k + 1) for k in range(20)], strap)]
outward = Vector((1, 0, 0.35))
outward = (outward - axis * outward.dot(axis)).normalized()
centre = at + outward * (forearm_radius(outward) + 0.008)
ex, ey = axis, outward.cross(axis).normalized()


def box(name, centre, hx, hy, hz, mat, bevel=0.3):
    verts = []
    for dz in (-hz, hz):
        k = 1 - (bevel if dz > 0 else 0)
        for dx, dy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            verts.append(centre + ex * dx * hx * k + ey * dy * hy * k + outward * dz)
    faces = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return mesh_object(name, verts, faces, mat, smooth_faces=False)


watch_parts.append(box('watchcase', centre, 0.0215, 0.019, 0.0065, strap, 0.15))
watch_parts.append(box('watchglass', centre + outward * 0.0068, 0.0175, 0.0155, 0.001, glass, 0.05))
for o in watch_parts:
    bind(o, 'forearm.L')

# --- One mesh per use: the whole body, and the first-person arms -------------
meshes = [o for o in scene.objects if o.type == 'MESH' and o != fp_sleeve]
for o in meshes:
    if o.parent != rig:
        o.parent = rig
    if not any(m.type == 'ARMATURE' for m in o.modifiers):
        o.modifiers.new('rig', 'ARMATURE').object = rig
    if o.data.uv_layers:
        o.data.uv_layers.active.name = 'UVMap'
    for extra in [a for a in o.data.attributes.keys() if a.startswith('.sculpt')]:
        o.data.attributes.remove(o.data.attributes[extra])
for o in scene.objects:
    o.select_set(False)
for o in meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = body
bpy.ops.object.join()
body.name = 'Mehdi'
# The originals also belong to the library's own collection, so joining leaves them behind.
for o in [o for o in bpy.data.objects if o.type == 'MESH' and o not in (body, fp_sleeve)]:
    bpy.data.objects.remove(o)
rig.name = 'MehdiRig'

# --- Proportions: the reference is longer in the leg than the base mesh -------
CROTCH = 0.82 * SCALE


def longer_legs(co):
    co.z = co.z * 1.045 if co.z < CROTCH else co.z + CROTCH * 0.045


for v in body.data.vertices:
    longer_legs(v.co)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')
for bone in arm_data.edit_bones:
    head, tail = bone.head.copy(), bone.tail.copy()
    longer_legs(head)
    longer_legs(tail)
    bone.head, bone.tail = head, tail
bpy.ops.object.mode_set(mode='OBJECT')

# --- First-person arms: the same arms and hands, sleeved to the elbow ---------
for v in fp_sleeve.data.vertices:
    longer_legs(v.co)
arms = body.copy()
arms.data = body.data.copy()
arms.name = 'MehdiArms'
scene.collection.objects.link(arms)
names = [g.name for g in arms.vertex_groups]
ARM_BONES = ('upperarm', 'forearm', 'hand', 'thumb', 'index', 'middle', 'ring', 'pinky')
on_arm = [sum(g.weight for g in v.groups if names[g.group].startswith(ARM_BONES)) for v in arms.data.vertices]
upper = [sum(g.weight for g in v.groups if names[g.group].startswith('upperarm')) for v in arms.data.vertices]
cloth = {i for i, m in enumerate(arms.data.materials) if m.name.startswith(('scrubs', 'trim'))}
bm = bmesh.new()
bm.from_mesh(arms.data)
bm.verts.ensure_lookup_table()
bm.faces.ensure_lookup_table()
# The short sleeve goes (the long one replaces it), and so does the skin the long one covers.
hidden = [f for f in bm.faces if f.material_index in cloth or all(upper[v.index] > 0.6 for v in f.verts)]
doomed = [v for v in bm.verts if on_arm[v.index] < 0.55]
bmesh.ops.delete(bm, geom=hidden, context='FACES_ONLY')
bmesh.ops.delete(bm, geom=[v for v in doomed if v.is_valid], context='VERTS')
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
bm.to_mesh(arms.data)
bm.free()
if fp_sleeve.data.uv_layers:
    fp_sleeve.data.uv_layers.active.name = 'UVMap'
for extra in [a for a in fp_sleeve.data.attributes.keys() if a.startswith('.sculpt')]:
    fp_sleeve.data.attributes.remove(fp_sleeve.data.attributes[extra])
fp_sleeve.parent = rig
if not any(m.type == 'ARMATURE' for m in fp_sleeve.modifiers):
    fp_sleeve.modifiers.new('rig', 'ARMATURE').object = rig
for o in scene.objects:
    o.select_set(False)
fp_sleeve.select_set(True)
arms.select_set(True)
bpy.context.view_layer.objects.active = arms
bpy.ops.object.join()
print('ARMS TRIANGLES', sum(len(p.vertices) - 2 for p in arms.data.polygons),
      'unweighted', sum(1 for v in arms.data.vertices if not v.groups))

# --- Animations --------------------------------------------------------------
scene.render.fps = 30
rest = {b.name: b.matrix_local.to_3x3() for b in arm_data.bones}
FLOOR_BONES = [f'{n}.{s}' for n in ('foot', 'toe') for s in 'LR']
rest_floor = min(min(arm_data.bones[n].head_local.z, arm_data.bones[n].tail_local.z) for n in FLOOR_BONES)


def rot(x=0, y=0, z=0):
    return (x, y, z)


def base_pose():
    """Arms hanging beside the body rather than the mesh's A shape."""
    pose = {}
    for side, s in (('L', 1), ('R', -1)):
        pose[f'upperarm.{side}'] = [4, 17 * s, 0]
        pose[f'forearm.{side}'] = [-10, 4 * s, 0]
        for finger in ('index', 'middle', 'ring', 'pinky'):
            for i in (1, 2, 3):
                pose[f'{finger}{i}.{side}'] = [0, 14 * s, 0]
        pose[f'thigh.{side}'] = [0, 2.5 * s, 0]
        pose[f'foot.{side}'] = [0, -2.5 * s, 0]
    return pose


def add(pose, bone, x=0, y=0, z=0):
    old = pose.get(bone, [0, 0, 0])
    pose[bone] = [old[0] + x, old[1] + y, old[2] + z]


def legs(pose, side, thigh, knee, ankle=None):
    """thigh < 0 swings forward; knee > 0 bends; the sole is kept level unless told."""
    add(pose, f'thigh.{side}', x=thigh)
    add(pose, f'shin.{side}', x=knee)
    add(pose, f'foot.{side}', x=-(thigh + knee) if ankle is None else ankle)


def idle(t):
    p = base_pose()
    breath = math.sin(t * math.tau)
    add(p, 'chest', x=-1.2 * breath)
    add(p, 'head', x=0.8 * breath)
    for s in ('L', 'R'):
        add(p, f'upperarm.{s}', x=1.0 * breath)
    return p, 0


def gait(t, stride, knee, arm, elbow, lean, bounce):
    p = base_pose()
    add(p, 'spine', x=lean * 0.5)
    add(p, 'chest', x=lean * 0.5, z=5 * math.sin(t * math.tau))
    add(p, 'hips', z=-4 * math.sin(t * math.tau))
    add(p, 'head', x=-lean * 0.7)
    for side, offset in (('L', 0.0), ('R', 0.5)):
        phase = (t + offset) * math.tau
        swing = math.cos(phase)
        thigh = -stride * swing - lean * 0.2
        # Most bend while the leg swings through, a little as it takes the weight.
        bend = 6 + knee * max(0, -math.sin(phase)) ** 1.5 + knee * 0.18 * max(0, math.sin(phase * 2))
        legs(p, side, thigh, bend, ankle=-(thigh + bend) + 12 * math.sin(phase))
        add(p, f'upperarm.{side}', x=arm * swing)
        add(p, f'forearm.{side}', x=-elbow - 12 * max(0, -swing))
    return p, bounce * abs(math.sin(t * math.tau))


def walk(t):
    return gait(t, 27, 55, 20, 6, 4, 0.022)


def run(t):
    return gait(t, 42, 100, 42, 68, 14, 0.07)


def crouched(p, amount):
    for side in 'LR':
        legs(p, side, -68 * amount, 118 * amount)
        add(p, f'upperarm.{side}', x=-22 * amount)
        add(p, f'forearm.{side}', x=-45 * amount)
    add(p, 'spine', x=18 * amount)
    add(p, 'chest', x=12 * amount)
    add(p, 'neck', x=-12 * amount)
    add(p, 'head', x=-14 * amount)


def crouch_idle(t):
    p = base_pose()
    crouched(p, 1.0)
    add(p, 'chest', x=-1.2 * math.sin(t * math.tau))
    return p, 0


def crouch_walk(t):
    p = base_pose()
    crouched(p, 0.82)
    for side, offset in (('L', 0.0), ('R', 0.5)):
        phase = (t + offset) * math.tau
        step = math.cos(phase)
        add(p, f'thigh.{side}', x=-18 * step)
        add(p, f'shin.{side}', x=26 * max(0, -math.sin(phase)))
        add(p, f'foot.{side}', x=18 * step - 26 * max(0, -math.sin(phase)))
    return p, 0.012 * abs(math.sin(t * math.tau))


def ease(a, b, t):
    t = min(max(t, 0), 1)
    return a + (b - a) * t * t * (3 - 2 * t)


def keys(t, *points):
    """Piecewise smooth: points are (time, value)."""
    for (t0, a), (t1, b) in zip(points, points[1:]):
        if t <= t1:
            return ease(a, b, (t - t0) / (t1 - t0))
    return points[-1][1]


def airborne(p, tuck):
    for side, more in (('L', 1.0), ('R', 0.6)):
        legs(p, side, -48 * tuck * more, 80 * tuck * more, ankle=18 * tuck)
        add(p, f'upperarm.{side}', x=-38 * tuck, y=(-16 if side == 'L' else 16) * tuck)
        add(p, f'forearm.{side}', x=-35 * tuck)


def jump(t):
    """Crouch, push off, tuck. Lift is where the game's physics puts the body."""
    p = base_pose()
    dip = keys(t, (0, 0), (0.22, 0.5), (0.34, 0.0), (1, 0))
    crouched(p, dip)
    tuck = keys(t, (0, 0), (0.3, 0), (0.7, 1), (1, 0.9))
    airborne(p, tuck)
    lift = keys(t, (0, 0), (0.3, 0), (0.75, 0.55), (1, 0.52))
    return p, lift


def land(t):
    p = base_pose()
    tuck = keys(t, (0, 0.8), (0.22, 0), (1, 0))
    airborne(p, tuck)
    crouched(p, keys(t, (0, 0), (0.18, 0), (0.42, 0.62), (1, 0)))
    return p, keys(t, (0, 0.3), (0.22, 0), (1, 0))


def attack(t):
    p = base_pose()
    wind = keys(t, (0, 0), (0.3, 1), (0.55, 0), (1, 0))
    hit = keys(t, (0, 0), (0.3, 0), (0.55, 1), (0.7, 1), (1, 0))
    add(p, 'chest', x=8 * hit, z=-30 * wind + 28 * hit)
    add(p, 'spine', z=-10 * wind + 10 * hit)
    add(p, 'head', z=26 * wind - 26 * hit)
    add(p, 'upperarm.R', x=35 * wind - 92 * hit, y=-18 * wind + 8 * hit)
    add(p, 'forearm.R', x=-105 * wind - 8 * hit)
    add(p, 'upperarm.L', x=-28 * wind + 12 * hit)
    add(p, 'forearm.L', x=-55 * wind - 30 * hit)
    for finger in ('index', 'middle', 'ring', 'pinky'):
        for i in (1, 2, 3):
            add(p, f'{finger}{i}.R', y=-62 * max(wind, hit))
    legs(p, 'L', -16 * hit, 18 * hit)
    legs(p, 'R', 10 * hit, 6 * hit)
    return p, 0


def flashlight(t):
    """Right arm out with the torch, as in the action reference."""
    p = base_pose()
    breath = math.sin(t * math.tau)
    add(p, 'spine', x=7)
    add(p, 'chest', x=5, z=-14)
    add(p, 'head', x=-6, z=18)
    add(p, 'upperarm.R', x=-62 + breath, y=-6)
    add(p, 'forearm.R', x=-32)
    add(p, 'upperarm.L', x=-6)
    add(p, 'forearm.L', x=-24)
    for finger in ('index', 'middle', 'ring', 'pinky'):
        for i in (1, 2, 3):
            add(p, f'{finger}{i}.R', y=-55)
    legs(p, 'L', -24, 30)
    legs(p, 'R', 16, 14)
    return p, 0


CLIPS = {  # name: (frames, function, loops)
    'idle': (60, idle, True), 'walk': (32, walk, True), 'run': (20, run, True),
    'jump': (18, jump, False), 'land': (16, land, False), 'crouch': (60, crouch_idle, True),
    'crouch_walk': (36, crouch_walk, True), 'attack': (24, attack, False), 'flashlight': (60, flashlight, True),
}

rig.animation_data_create()
for bone in rig.pose.bones:
    bone.rotation_mode = 'QUATERNION'


def apply_pose(pose, lift):
    for bone in rig.pose.bones:
        x, y, z = pose.get(bone.name, (0, 0, 0))
        world = (Euler((math.radians(x), 0, 0)).to_matrix()
                 @ Euler((0, math.radians(y), 0)).to_matrix()
                 @ Euler((0, 0, math.radians(z))).to_matrix())
        r = rest[bone.name]
        bone.rotation_quaternion = (r.inverted() @ world @ r).to_quaternion()
        bone.location = (0, 0, 0)
    bpy.context.view_layer.update()
    # Feet on the ground (or `lift` above it), whatever the knees are doing.
    lowest = min(min(rig.pose.bones[n].head.z, rig.pose.bones[n].tail.z) for n in FLOOR_BONES)
    rig.pose.bones['hips'].location = rest['hips'].inverted() @ Vector((0, 0, rest_floor - lowest + lift))


for name, (length, function, loops) in CLIPS.items():
    action = bpy.data.actions.new(name)
    action.use_fake_user = True
    rig.animation_data.action = action
    previous = {}
    for frame in range(length + 1):
        t = (frame / length) % 1.0 if loops else frame / length
        pose, lift = function(t)
        apply_pose(pose, lift)
        for bone in rig.pose.bones:
            q = bone.rotation_quaternion.copy()
            if bone.name in previous:
                q.make_compatible(previous[bone.name])
                bone.rotation_quaternion = q
            previous[bone.name] = q
            bone.keyframe_insert('rotation_quaternion', frame=frame)
        rig.pose.bones['hips'].keyframe_insert('location', frame=frame)
    track = rig.animation_data.nla_tracks.new()
    track.name = name
    strip = track.strips.new(name, 0, action)
    if hasattr(strip, 'action_slot') and action.slots:
        strip.action_slot = action.slots[0]
    track.mute = True
    rig.animation_data.action = None

# --- First-person view model: arms placed relative to the eye ----------------
for bone in rig.pose.bones:
    bone.rotation_mode = 'QUATERNION'
    bone.rotation_quaternion = (1, 0, 0, 0)
    bone.location = (0, 0, 0)

from mathutils import Matrix, Quaternion
# From the rest pose: the bones may still be posed by the last clip keyed.
bpy.context.view_layer.update()
eye = Vector((0, arm_data.bones['head'].head_local.y - 0.055, 1.66))

def view(x, y, depth):
    """A point in front of the eye: x to screen right, y up, depth forward, in metres."""
    return eye + Vector((-x, -depth, y))

def world_head(name):
    return rig.matrix_world @ rig.pose.bones[name].head

def apply(name, change):
    """Apply a world-space transform to a posed bone (its children follow)."""
    bpy.context.view_layer.update()
    pb = rig.pose.bones[name]
    pb.matrix = rig.matrix_world.inverted() @ change @ rig.matrix_world @ pb.matrix
    bpy.context.view_layer.update()

def about(pivot, turn):
    return Matrix.Translation(pivot) @ turn.to_matrix().to_4x4() @ Matrix.Translation(-pivot)

def point(name, direction):
    """Turn a posed bone so that it lies along `direction` (world space)."""
    bpy.context.view_layer.update()
    current = (rig.matrix_world @ rig.pose.bones[name].matrix).to_3x3() @ Vector((0, 1, 0))
    apply(name, about(world_head(name), current.normalized().rotation_difference(direction.normalized())))

def twist(side, lateral):
    """Roll the forearm until the little-finger-to-index line points along `lateral`."""
    axis = (world_head(f'hand.{side}') - world_head(f'forearm.{side}')).normalized()
    now = world_head(f'index1.{side}') - world_head(f'pinky1.{side}')
    now -= axis * now.dot(axis)
    want = lateral - axis * lateral.dot(axis)
    angle = math.atan2(axis.dot(now.cross(want)), now.dot(want))
    apply(f'forearm.{side}', about(world_head(f'forearm.{side}'), Quaternion(axis, angle)))

# A first-person view model: the arms are placed relative to the eye, not to the
# shoulders, as the hands reference frames them (elbows low, hands mid-screen).
ARMS = {
    'L': ((-0.205, -0.110, 0.180), (-0.222, 0.008, 0.420), (-0.30, -0.60, -0.74),
          (0.12, 0.72, 0.66), (1.0, -0.20, 0.0)),
    'R': ((0.205, -0.115, 0.185), (0.268, -0.085, 0.425), (0.30, -0.55, -0.78),
          (0.08, 0.70, 0.66), (-0.75, 0.66, 0.0)),
}
for side, (elbow, wrist, upper, fingers, lateral) in ARMS.items():
    elbow, wrist = view(*elbow), view(*wrist)
    # `upper` runs from the elbow back to the shoulder; the bone points the other way.
    point(f'upperarm.{side}', eye - view(*upper))
    apply(f'upperarm.{side}', Matrix.Translation(elbow - world_head(f'forearm.{side}')))
    point(f'forearm.{side}', wrist - elbow)
    twist(side, view(*lateral) - eye)
    point(f'hand.{side}', view(*fingers) - eye)

def curl(side, finger, degrees):
    """Bend a finger towards the palm, taking the palm to be where the thumb is."""
    axis = (world_head(f'index1.{side}') - world_head(f'pinky1.{side}')).normalized()
    for i in (1, 2, 3):
        name = f'{finger}{i}.{side}'
        bpy.context.view_layer.update()
        pb = rig.pose.bones[name]
        before = pb.matrix.copy()
        matrix = rig.matrix_world @ before
        head = matrix.translation
        results = []
        for sign in (1, -1):
            turn = Matrix.Rotation(math.radians(degrees * sign), 4, axis)
            pb.matrix = rig.matrix_world.inverted() @ Matrix.Translation(head) @ turn @ Matrix.Translation(-head) @ matrix
            bpy.context.view_layer.update()
            results.append(((rig.matrix_world @ pb.tail - world_head(f'thumb2.{side}')).length, pb.matrix.copy()))
        pb.matrix = min(results, key=lambda r: r[0])[1]

for finger, left, right in (('index', 4, 24), ('middle', 7, 38), ('ring', 10, 46), ('pinky', 12, 52)):
    curl('L', finger, left)
    curl('R', finger, right)
bpy.context.view_layer.update()

held = {b.name: (b.rotation_quaternion.copy(), b.location.copy()) for b in rig.pose.bones}
action = bpy.data.actions.new('fp_idle')
action.use_fake_user = True
rig.animation_data.action = action
for frame in range(0, 91, 3):
    lift = Vector((0, 0, 0.004 * math.sin(frame / 90 * math.tau)))  # breathing
    for bone in rig.pose.bones:
        bone.rotation_quaternion, bone.location = held[bone.name]
        bone.keyframe_insert('rotation_quaternion', frame=frame)
        if bone.name.startswith('upperarm'):
            bone.location = bone.location + bone.bone.matrix_local.to_3x3().inverted() @ lift
            bone.keyframe_insert('location', frame=frame)
track = rig.animation_data.nla_tracks.new()
track.name = 'fp_idle'
strip = track.strips.new('fp_idle', 0, action)
if hasattr(strip, 'action_slot') and action.slots:
    strip.action_slot = action.slots[0]
track.mute = True
rig.animation_data.action = None

for bone in rig.pose.bones:
    bone.rotation_quaternion = (1, 0, 0, 0)
    bone.location = (0, 0, 0)

triangles = sum(len(p.vertices) - 2 for p in body.data.polygons)
by_material = {}
for p in body.data.polygons:
    name = body.data.materials[p.material_index].name
    by_material[name] = by_material.get(name, 0) + len(p.vertices) - 2
print('TRIANGLES', triangles, by_material)
print('BONES', len(arm_data.bones), 'HEIGHT', round(max(v.co.z for v in body.data.vertices), 3))

bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_animations=True,
                          export_animation_mode='ACTIONS', export_skins=True, export_influence_nb=4,
                          export_yup=True, export_image_format='AUTO')
print('WROTE', OUT, os.path.getsize(OUT))
