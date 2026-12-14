"""The first-person view model: Mehdi's arms, the flashlight and their clips.

  blender -b --factory-startup --disable-autoexec --python build_arms.py -- \\
      <mehdi-test.glb from build_test.py> <mehdi-arms.glb>

The file it writes holds the arms only, with the eye at the origin looking forward
(-Z in the game), so the game can simply place it on the camera.
"""
import math
import os
import random
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

SRC, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
# The painted textures are kept beside the source model, not beside what ships.
TEXTURES = os.path.dirname(os.path.abspath(SRC))
random.seed(7)
rng = np.random.default_rng(7)

# The vertical field of view the poses are drawn for. The game keeps the arms at
# this width whatever the world camera does (ArmsView.tsx: ARMS_FOV).
FOV = 58.0
FOCAL = 360 / math.tan(math.radians(FOV / 2))  # pixels, on a 1280x720 screen

# --- Load the arms and rig ----------------------------------------------------
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
scene = bpy.context.scene
scene.render.fps = 30
rig = next(o for o in scene.objects if o.type == 'ARMATURE')
arms = bpy.data.objects['MehdiArms']
for o in list(scene.objects):
    if o not in (rig, arms):
        bpy.data.objects.remove(o)
rig.animation_data_clear()
for action in list(bpy.data.actions):
    bpy.data.actions.remove(action)
for bone in rig.pose.bones:
    bone.custom_shape = None
    bone.rotation_mode = 'QUATERNION'
    bone.rotation_quaternion = (1, 0, 0, 0)
    bone.location = (0, 0, 0)

ARM_PARTS = ('upperarm', 'forearm', 'hand', 'thumb', 'index', 'middle', 'ring', 'pinky')
SIDES = (('L', 1), ('R', -1))

# Only the chain that carries the arms is needed.
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')
keep = set()
for bone in rig.data.edit_bones:
    if bone.name.startswith(ARM_PARTS):
        while bone:
            keep.add(bone.name)
            bone = bone.parent
for bone in list(rig.data.edit_bones):
    if bone.name not in keep:
        rig.data.edit_bones.remove(bone)
bpy.ops.object.mode_set(mode='OBJECT')

head_of = {b.name: b.head_local.copy() for b in rig.data.bones}

# The importer splits vertices along seams; join them and drop the stored normals.
bpy.context.view_layer.objects.active = arms
if arms.data.has_custom_normals:
    bpy.ops.mesh.customdata_custom_splitnormals_clear()
bm = bmesh.new()
bm.from_mesh(arms.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
# The old watch is replaced.
names = [m.name for m in arms.data.materials]
old_watch = [f for f in bm.faces if names[f.material_index].startswith(('strap', 'watchface'))]
bmesh.ops.delete(bm, geom=old_watch, context='FACES')
bm.to_mesh(arms.data)
bm.free()

# The hands reference shows broad hands and forearms: a little more than the base mesh.
HANDS, FOREARMS = 1.20, 1.09
HAND_PARTS = ('hand', 'thumb', 'index', 'middle', 'ring', 'pinky')
group_names = [g.name for g in arms.vertex_groups]
for v in arms.data.vertices:
    side = 'L' if v.co.x > 0 else 'R'
    elbow, wrist = head_of[f'forearm.{side}'], head_of[f'hand.{side}']
    hand = sum(g.weight for g in v.groups if group_names[g.group].startswith(HAND_PARTS))
    fore = sum(g.weight for g in v.groups if group_names[g.group].startswith('forearm'))
    t = min(max((v.co - elbow).dot(wrist - elbow) / (wrist - elbow).length_squared, 0), 1)
    hub = elbow.lerp(wrist, t)
    v.co += (v.co - hub) * (FOREARMS - 1) * min(fore, 1) + (v.co - wrist) * (HANDS - 1) * min(hand, 1)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')
for bone in rig.data.edit_bones:
    if bone.name.startswith(HAND_PARTS):
        side = bone.name[-1]
        wrist = head_of[f'hand.{side}']
        bone.head, bone.tail = (wrist + (point - wrist) * HANDS for point in (bone.head.copy(), bone.tail.copy()))
bpy.ops.object.mode_set(mode='OBJECT')
head_of = {b.name: b.head_local.copy() for b in rig.data.bones}


# Against the reference the fingers are a little short and slight for the palm.
FINGER_LENGTH = {'index': 1.13, 'middle': 1.07, 'ring': 1.05, 'pinky': 1.04, 'thumb': 1.03}
FINGER_GIRTH = 1.10
chains = {}
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')
for side, s in SIDES:
    for finger in FINGER_LENGTH:
        bones = [rig.data.edit_bones[f'{finger}{i}.{side}'] for i in (1, 2, 3)]
        base = bones[0].head.copy()
        chains[finger, side] = base, (bones[2].head - base).normalized()
bpy.ops.object.mode_set(mode='OBJECT')
for v in arms.data.vertices:
    push = Vector()
    for g in v.groups:
        name = group_names[g.group]
        finger, side = name.split('.')[0][:-1], name[-1]
        if (finger, side) not in chains:
            continue
        base, axis = chains[finger, side]
        rel = v.co - base
        ahead = rel.dot(axis)
        push += (axis * max(ahead, 0) * (FINGER_LENGTH[finger] - 1)
                 + (rel - axis * ahead) * (FINGER_GIRTH - 1) * min(max(ahead / 0.02 + 0.5, 0), 1)) * g.weight
    v.co += push
bpy.ops.object.mode_set(mode='EDIT')
for (finger, side), (base, axis) in chains.items():
    for i in (1, 2, 3):
        bone = rig.data.edit_bones[f'{finger}{i}.{side}']
        bone.head, bone.tail = (point + axis * max((point - base).dot(axis), 0) * (FINGER_LENGTH[finger] - 1)
                                for point in (bone.head.copy(), bone.tail.copy()))
bpy.ops.object.mode_set(mode='OBJECT')
head_of = {b.name: b.head_local.copy() for b in rig.data.bones}


def segment(name, side):
    child = {'upperarm': 'forearm', 'forearm': 'hand', 'hand': 'middle1'}[name]
    return head_of[f'{name}.{side}'], head_of[f'{child}.{side}']


def along(point, a, b):
    return (point - a).dot(b - a) / (b - a).length_squared


def dorsal_rest(side, s):
    """The direction the back of the hand faces in the rest pose."""
    wrist = head_of[f'hand.{side}']
    return ((head_of[f'index1.{side}'] - wrist).cross(head_of[f'pinky1.{side}'] - wrist) * s).normalized()


def save_jpeg(name, rgb):
    height, width = rgb.shape[:2]
    image = bpy.data.images.new(name, width, height, alpha=True)
    rgba = np.ones((height, width, 4), np.float32)
    rgba[..., :3] = np.clip(rgb[::-1], 0, 1)
    image.pixels.foreach_set(rgba.ravel())
    path = os.path.join(TEXTURES, f'{name}.jpg')
    image.filepath_raw, image.file_format = path, 'JPEG'
    scene.render.image_settings.quality = 90
    image.save()
    bpy.data.images.remove(image)
    loaded = bpy.data.images.load(path)
    loaded.name = name
    return loaded


def material(name, color=(255, 255, 255), rough=0.6, metal=0.0, image=None, emit=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = False
    bsdf = mat.node_tree.nodes['Principled BSDF']
    linear = [((c / 255) / 12.92 if c / 255 <= 0.04045 else (((c / 255) + 0.055) / 1.055) ** 2.4) for c in color]
    bsdf.inputs['Base Color'].default_value = (*linear, 1)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if image:
        node = mat.node_tree.nodes.new('ShaderNodeTexImage')
        node.image = image
        mat.node_tree.links.new(node.outputs['Color'], bsdf.inputs['Base Color'])
    if emit:
        bsdf.inputs['Emission Color'].default_value = (*[c / 255 for c in emit], 1)
        bsdf.inputs['Emission Strength'].default_value = 1.0
    return mat


def value_noise(points, cell, seed):
    """Smooth 0..1 noise over 3D points, with features about `cell` metres across."""
    grid = points / cell
    base = np.floor(grid).astype(np.int64)
    f = grid - base
    f = f * f * (3 - 2 * f)
    total = np.zeros(len(points))
    for corner in range(8):
        offset = np.array([(corner >> k) & 1 for k in range(3)])
        c = base + offset
        h = (c[:, 0] * 73856093) ^ (c[:, 1] * 19349663) ^ (c[:, 2] * 83492791) ^ (seed * 2654435761)
        h = (h ^ (h >> 13)) * 1274126177
        value = ((h ^ (h >> 16)) & 0xFFFF) / 0xFFFF
        weight = np.prod(np.where(offset == 1, f, 1 - f), axis=1)
        total += value * weight
    return total


# --- Skin: unwrap, then paint from the position of each texel -----------------
SIZE = 2048
SKIN = (212, 146, 110)  # sampled from the hands reference
names = [m.name for m in arms.data.materials]
skin_faces = {p.index for p in arms.data.polygons if names[p.material_index].startswith(('skin', 'nail'))}
nail_faces = {p.index for p in arms.data.polygons if names[p.material_index].startswith('nail')}
for v in arms.data.vertices:
    v.select = False
for e in arms.data.edges:
    e.select = False
for p in arms.data.polygons:
    p.select = p.index in skin_faces
for o in scene.objects:
    o.select_set(o == arms)
bpy.context.view_layer.objects.active = arms
bpy.context.tool_settings.mesh_select_mode = (False, False, True)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.006)
bpy.ops.object.mode_set(mode='OBJECT')

mesh = arms.data
mesh.calc_loop_triangles()
uvs = np.array([d.uv for d in mesh.uv_layers.active.data])
coords = np.array([v.co for v in mesh.vertices])
normals = np.array([v.normal for v in mesh.vertices])
PARTS = ('index', 'middle', 'ring', 'pinky', 'thumb', 'hand', 'forearm')
vertex_part = np.zeros((len(mesh.vertices), len(PARTS)))
for v in mesh.vertices:
    for g in v.groups:
        stem = arms.vertex_groups[g.group].name.split('.')[0].rstrip('123')
        if stem in PARTS:
            vertex_part[v.index, PARTS.index(stem)] += g.weight
vertex_part /= vertex_part.sum(1, keepdims=True) + 1e-9
part = np.zeros((SIZE, SIZE, len(PARTS)))
position = np.zeros((SIZE, SIZE, 3))
normal = np.zeros((SIZE, SIZE, 3))
is_nail = np.zeros((SIZE, SIZE), bool)
covered = np.zeros((SIZE, SIZE), bool)
for tri in mesh.loop_triangles:
    if tri.polygon_index not in skin_faces:
        continue
    uv = uvs[list(tri.loops)] * SIZE
    lo = np.floor(uv.min(0) - 1).astype(int).clip(0, SIZE - 1)
    hi = np.ceil(uv.max(0) + 1).astype(int).clip(0, SIZE - 1)
    xs, ys = np.meshgrid(np.arange(lo[0], hi[0] + 1) + 0.5, np.arange(lo[1], hi[1] + 1) + 0.5)
    (x0, y0), (x1, y1), (x2, y2) = uv
    area = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
    if abs(area) < 1e-9:
        continue
    a = ((y1 - y2) * (xs - x2) + (x2 - x1) * (ys - y2)) / area
    b = ((y2 - y0) * (xs - x2) + (x0 - x2) * (ys - y2)) / area
    c = 1 - a - b
    inside = (a > -0.02) & (b > -0.02) & (c > -0.02)
    if not inside.any():
        continue
    row = SIZE - 1 - ys[inside].astype(int)  # image rows run downwards
    col = xs[inside].astype(int)
    weight = np.stack([a[inside], b[inside], c[inside]], 1)
    position[row, col] = weight @ coords[list(tri.vertices)]
    normal[row, col] = weight @ normals[list(tri.vertices)]
    part[row, col] = weight @ vertex_part[list(tri.vertices)]
    is_nail[row, col] = tri.polygon_index in nail_faces
    covered[row, col] = True

P = position[covered]
N = normal[covered]
N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
NAIL = is_nail[covered]
side_of = np.where(P[:, 0] > 0, 1, -1)


def colour(rgb):
    return np.array(rgb, float) / 255


def blend(base, other, amount):
    return base + (colour(other) - base) * np.clip(amount, 0, 1)[:, None]


skin = np.tile(colour(SKIN), (len(P), 1))
dorsal = np.zeros(len(P))
for side, s in SIDES:
    mine = side_of == s
    dorsal[mine] = N[mine] @ np.array(dorsal_rest(side, s))
palm = np.clip(-dorsal * 1.4, 0, 1)
skin = blend(skin, (224, 162, 134), palm)
skin = blend(skin, (200, 132, 96), np.clip(dorsal, 0, 1) * 0.5)


def joint(name):
    return np.array(head_of[name])


for side, s in SIDES:
    mine = side_of == s
    wrist = joint(f'hand.{side}')
    for finger in ('thumb', 'index', 'middle', 'ring', 'pinky'):
        j1, j2, j3 = (joint(f'{finger}{i}.{side}') for i in (1, 2, 3))
        tip = j3 + (j3 - j2) * 0.95
        for at, sigma, strength in ((j1, 0.010, 0.55), (j2, 0.0085, 0.75), (j3, 0.0065, 0.45)):
            d = np.linalg.norm(P - at, axis=1)
            redness = np.exp(-(d / sigma) ** 2) * np.clip(dorsal + 0.3, 0, 1) * strength * mine
            skin = blend(skin, (188, 96, 76), redness)
        skin = blend(skin, (214, 122, 104), np.exp(-(np.linalg.norm(P - tip, axis=1) / 0.014) ** 2) * 0.55 * mine)
        # Creases across the two finger joints.
        for at, before, after in ((j2, j1, j3), (j3, j2, tip)):
            axis = (after - before) / np.linalg.norm(after - before)
            d = (P - at) @ axis + (value_noise(P, 0.004, 3) - 0.5) * 0.0016
            near = (np.linalg.norm(P - at, axis=1) < 0.015) & mine
            for offset, depth in ((-0.0024, 0.55), (0.0002, 1.0), (0.0027, 0.45)):
                crease = np.exp(-((d - offset) / 0.00065) ** 2) * depth * near
                skin = blend(skin, (128, 70, 50), crease * np.where(dorsal > 0, 0.6, 0.45))
        # Veins and tendons on the back of the hand, very faint.
        if finger != 'thumb':
            ab = j1 - wrist
            t = np.clip((P - wrist) @ ab / (ab @ ab), 0, 1)
            wiggle = (value_noise(P, 0.012, 5) - 0.5)[:, None] * 0.006
            d = np.linalg.norm(P + wiggle - (wrist + t[:, None] * ab), axis=1)
            back = np.clip(dorsal, 0, 1) * mine * np.sin(t * math.pi)
            skin = blend(skin, (146, 112, 106), np.exp(-((d - 0.001) / 0.0022) ** 2) * back * 0.2)
            skin = blend(skin, (206, 148, 116), np.exp(-((d - 0.006) / 0.0028) ** 2) * back * 0.18)

# Mottling at three sizes, so it does not read as one flat colour.
for cell, strength, seed in ((0.03, 0.10, 11), (0.007, 0.085, 12), (0.0016, 0.075, 13)):
    n = value_noise(P, cell, seed) - 0.5
    skin *= 1 + n[:, None] * strength * np.array([0.8, 1.1, 1.2])

# Hair on the back and outer side of the forearms, lying towards the hand.
hair_points = []
for side, s in SIDES:
    elbow, wrist = segment('forearm', side)
    axis = (wrist - elbow).normalized()
    ne = np.array(axis)
    t = (P - np.array(elbow)) @ np.array(wrist - elbow) / (wrist - elbow).length_squared
    where = np.flatnonzero((side_of == s) & (t > -0.05) & (t < 0.9) & (dorsal > -0.35))
    for index in rng.choice(where, 800, replace=False):
        surface, n = P[index], N[index]
        flat = ne - n * (ne @ n) + rng.normal(0, 0.5, 3)
        flat -= n * (flat @ n)
        flat /= np.linalg.norm(flat)
        length = rng.uniform(0.005, 0.011)
        for k in np.linspace(0, 1, 9):
            hair_points.append((surface + flat * length * k + n * 0.0004 * math.sin(k * math.pi), 1 - 0.55 * k))
tree = KDTree(len(hair_points))
for i, (p, _) in enumerate(hair_points):
    tree.insert(p, i)
tree.balance()
hair = np.zeros(len(P))
forearm_texel = np.zeros(len(P), bool)
for side, s in SIDES:
    elbow, wrist = segment('forearm', side)
    t = (P - np.array(elbow)) @ np.array(wrist - elbow) / (wrist - elbow).length_squared
    forearm_texel |= (side_of == s) & (t > -0.1) & (t < 0.97)
for index in np.flatnonzero(forearm_texel):
    _, i, d = tree.find(P[index])
    if d < 0.0006:
        hair[index] = (1 - d / 0.0006) * hair_points[i][1]
skin = blend(skin, (112, 72, 50), hair * 0.42)

# Skin detail from the hands reference itself: its left hand, seen from the back,
# for both hands, and its bare right forearm for both forearms. Keypoints are in
# the photograph's own pixels. Only the detail is taken: the photograph's lighting
# is divided out, and the colour under it stays SKIN.
REFERENCE = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(SRC)))),
                         'First-Person Medical Scrub Hands.png')
FINGERS_2D = {  # knuckle, two joints, tip; then half the finger's width
    'index': ([(590, 240), (652, 150), (690, 112), (722, 94)], 25),
    'middle': ([(526, 232), (580, 135), (620, 114), (646, 101)], 24),
    'ring': ([(481, 247), (514, 162), (540, 137), (559, 128)], 22),
    'pinky': ([(437, 275), (458, 212), (475, 196), (486, 188)], 17),
    'thumb': ([(530, 438), (650, 392), (734, 355), (792, 325)], 30),
}
FINGERS_3D_HALF = {'index': 0.0115, 'middle': 0.0115, 'ring': 0.0112, 'pinky': 0.0100, 'thumb': 0.0130}
WRIST_2D = (462, 432)
FOREARM_2D = ((1297, 632), (1425, 830))  # wrist, then towards the elbow
FOREARM_2D_HALF = 62


def blurred(a, radius):
    """A near-Gaussian blur: three running means each way."""
    for _ in range(3):
        for axis in (0, 1):
            pad = [(radius + 1, radius) if i == axis else (0, 0) for i in range(a.ndim)]
            total = np.cumsum(np.pad(a, pad, mode='edge'), axis=axis)
            n = a.shape[axis]
            a = (np.take(total, range(2 * radius + 1, 2 * radius + 1 + n), axis=axis)
                 - np.take(total, range(n), axis=axis)) / (2 * radius + 1)
    return a


source = bpy.data.images.load(REFERENCE)
width2d, height2d = source.size
buffer = np.empty(width2d * height2d * 4, np.float32)
source.pixels.foreach_get(buffer)
photo = buffer.reshape(height2d, width2d, 4)[::-1, :, :3].astype(float)
bpy.data.images.remove(source)
r, g, b = photo[..., 0], photo[..., 1], photo[..., 2]
is_skin = ((r - b > 0.12) & (r > g) & (r > 0.25)).astype(float)
local = blurred(photo * is_skin[..., None], 14) / (blurred(is_skin, 14)[..., None] + 1e-6)
detail = np.where(is_skin[..., None] > 0, photo / (local + 1e-6), 1.0)
detail = np.clip(detail, 0.62, 1.38)
# Creases, veins and redness a little wider than that, as colour only.
wide = blurred(photo * is_skin[..., None], 55) / (blurred(is_skin, 55)[..., None] + 1e-6)
tone = np.where(is_skin[..., None] > 0, local / (wide + 1e-6), 1.0)
tone = np.clip(tone, 0.82, 1.15)


def sample(image, xy):
    x = np.clip(xy[:, 0], 0, image.shape[1] - 1.001)
    y = np.clip(xy[:, 1], 0, image.shape[0] - 1.001)
    x0, y0 = x.astype(int), y.astype(int)
    fx, fy = (x - x0)[:, None], (y - y0)[:, None]
    return ((image[y0, x0] * (1 - fx) + image[y0, x0 + 1] * fx) * (1 - fy)
            + (image[y0 + 1, x0] * (1 - fx) + image[y0 + 1, x0 + 1] * fx) * fy)


def mirrored(v, low, high):
    """Folds a coordinate back and forth so that it stays within low..high."""
    span = high - low
    v = np.mod(v - low, 2 * span)
    return low + np.where(v > span, 2 * span - v, v)


def onto_chain(points, joints3, joints2, half3, half2, dorsal_axis, thumb_side, thumb_2d):
    """Photo pixels for points lying round a chain of bones."""
    best = np.full(len(points), np.inf)
    out = np.zeros((len(points), 2))
    for i in range(len(joints3) - 1):
        a, b = joints3[i], joints3[i + 1]
        axis = (b - a) / np.linalg.norm(b - a)
        along3 = (points - a) @ axis
        low = -0.03 if i == 0 else 0.0
        high = np.linalg.norm(b - a) + (0.012 if i == len(joints3) - 2 else 0.0)
        clamped = np.clip(along3, low, high)
        away = points - (a + clamped[:, None] * axis)
        distance = np.linalg.norm(away, axis=1)
        nearer = distance < best
        best[nearer] = distance[nearer]
        side3 = np.cross(dorsal_axis, axis)
        side3 /= np.linalg.norm(side3)
        if side3 @ thumb_side < 0:
            side3 = -side3
        a2, b2 = np.array(joints2[i], float), np.array(joints2[i + 1], float)
        dir2 = (b2 - a2) / np.linalg.norm(b2 - a2)
        side2 = np.array((-dir2[1], dir2[0]))
        if side2 @ thumb_2d < 0:
            side2 = -side2
        across = np.clip((points - a) @ side3 / half3, -0.92, 0.92) * half2
        place = a2 + (b2 - a2) * (clamped / np.linalg.norm(b - a))[:, None] + side2 * across[:, None]
        out[nearer] = place[nearer]
    return out


def thin_plate(source3, target2):
    """A smooth map from points on the back of the hand to the photograph."""
    source3, target2 = np.array(source3), np.array(target2, float)
    n = len(source3)

    def kernel(a, b):
        d = np.linalg.norm(a[:, None] - b[None], axis=2)
        return d * d * np.log(d + 1e-12)

    system = np.zeros((n + 3, n + 3))
    system[:n, :n] = kernel(source3, source3) + np.eye(n) * 1e-6
    system[:n, n] = system[n, :n] = 1
    system[:n, n + 1:] = source3
    system[n + 1:, :n] = source3.T
    weights = np.linalg.solve(system, np.vstack([target2, np.zeros((3, 2))]))
    return lambda p: kernel(p, source3) @ weights[:n] + weights[n] + p @ weights[n + 1:]


photo_ratio = np.ones((len(P), 3))
photo_cover = np.zeros(len(P))
weights = part[covered]
for side, s in SIDES:
    wrist = joint(f'hand.{side}')
    back = np.array(dorsal_rest(side, s))
    lateral = joint(f'index1.{side}') - joint(f'pinky1.{side}')
    lateral /= np.linalg.norm(lateral)
    reach = joint(f'middle1.{side}') - wrist
    reach /= np.linalg.norm(reach)
    across = lateral - reach * (lateral @ reach)
    across /= np.linalg.norm(across)
    mine = np.flatnonzero((side_of == s))
    points = P[mine]
    total = np.zeros((len(mine), 3))
    amount = np.zeros(len(mine))

    def add(weight, place):
        global total, amount
        ratio = sample(detail, place) * sample(tone, place)
        total += ratio * weight[:, None]
        amount += weight

    for k, finger in enumerate(('index', 'middle', 'ring', 'pinky', 'thumb')):
        j1, j2, j3 = (joint(f'{finger}{i}.{side}') for i in (1, 2, 3))
        chain = [j1, j2, j3, j3 + (j3 - j2) * 0.95]
        keys2, half2 = FINGERS_2D[finger]
        thumb_2d = np.array((1.0, 0.6)) if finger != 'thumb' else np.array((-0.4, -1.0))
        thumb_side = across if finger != 'thumb' else -across + reach
        w = weights[mine, k] ** 2
        if w.any():
            add(w, onto_chain(points, chain, keys2, FINGERS_3D_HALF[finger], half2, back, thumb_side, thumb_2d))

    # The back of the hand, between the wrist and the knuckles.
    def flat(p):
        return np.stack([(p - wrist) @ reach, (p - wrist) @ across], -1)

    knuckles = [joint(f'{f}1.{side}') for f in ('index', 'middle', 'ring', 'pinky')]
    control3 = [flat(wrist), flat(wrist + across * 0.040), flat(wrist - across * 0.038)]
    control2 = [WRIST_2D, (520, 455), (402, 398)]
    for point, finger in zip(knuckles, ('index', 'middle', 'ring', 'pinky')):
        control3.append(flat(point))
        control2.append(FINGERS_2D[finger][0][0])
    control3 += [flat(joint(f'thumb1.{side}')), flat(joint(f'thumb2.{side}')),
                 flat(knuckles[0] + across * 0.016), flat(knuckles[3] - across * 0.014)]
    control2 += [FINGERS_2D['thumb'][0][0], FINGERS_2D['thumb'][0][1], (622, 262), (408, 292)]
    w = weights[mine, PARTS.index('hand')] ** 2
    add(w, thin_plate(control3, control2)(flat(points)))

    # The forearm, wrapped from the back of the arm round to its sides.
    elbow, end = (np.array(v) for v in segment('forearm', side))
    axis = (end - elbow) / np.linalg.norm(end - elbow)
    up = back - axis * (back @ axis)
    up /= np.linalg.norm(up)
    other = np.cross(axis, up)
    from_wrist = (end - points) @ axis
    radial = points - (end - from_wrist[:, None] * axis)
    angle = np.arctan2(radial @ other, radial @ up)
    a2, b2 = (np.array(v, float) for v in FOREARM_2D)
    dir2 = (b2 - a2) / np.linalg.norm(b2 - a2)
    side2 = np.array((-dir2[1], dir2[0]))
    per_metre = np.linalg.norm(b2 - a2) / 0.17
    along2 = mirrored(from_wrist * per_metre, 0, np.linalg.norm(b2 - a2))
    across2 = mirrored(angle * np.linalg.norm(radial, axis=1) * per_metre * 0.8, -FOREARM_2D_HALF, FOREARM_2D_HALF)
    w = weights[mine, PARTS.index('forearm')] ** 2
    add(w, a2 + dir2 * along2[:, None] + side2 * across2[:, None])

    photo_ratio[mine] = total / (amount[:, None] + 1e-9)
    # All round the forearm; on the hand only where the back and sides are.
    hand_share = 1 - weights[mine, PARTS.index('forearm')]
    photo_cover[mine] = (1 - hand_share * (1 - np.clip((dorsal[mine] + 0.55) / 0.6, 0, 1))) * (amount > 1e-6)

# Where the photograph is used it takes the place of the painted creases and hairs.
base_tone = colour(SKIN) * (1 + (value_noise(P, 0.02, 41) - 0.5)[:, None] * 0.05)
skin = skin + (base_tone * photo_ratio - skin) * (photo_cover * 0.92)[:, None]

# Nails: pink, pale towards the free edge.
tips = []
for side, s in SIDES:
    for finger in ('thumb', 'index', 'middle', 'ring', 'pinky'):
        j2, j3 = joint(f'{finger}2.{side}'), joint(f'{finger}3.{side}')
        tips.append((j3, (j3 - j2) / np.linalg.norm(j3 - j2), np.linalg.norm(j3 - j2) * 0.95))
nail_index = np.flatnonzero(NAIL)
past = np.zeros(len(nail_index))
for k, i in enumerate(nail_index):
    j3, direction, length = min(tips, key=lambda tip: np.linalg.norm(P[i] - tip[0]))
    past[k] = ((P[i] - j3) @ direction) / length
nail_rgb = np.tile(colour((214, 134, 118)), (len(nail_index), 1))
nail_rgb = blend(nail_rgb, (222, 176, 156), (past - 0.8) * 4)
nail_rgb = blend(nail_rgb, (224, 162, 142), (0.25 - past) * 4)
skin[nail_index] = nail_rgb

texture = np.tile(colour(SKIN), (SIZE, SIZE, 1))
texture[covered] = skin
filled = covered.copy()
for _ in range(10):  # bleed past the island edges so seams do not show
    for shift in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        moved = np.roll(filled, shift, (0, 1))
        take = moved & ~filled
        texture[take] = np.roll(texture, shift, (0, 1))[take]
        filled |= take
skin_mat = material('arm_skin', rough=0.55, image=save_jpeg('mehdi_arm_skin', texture))

# --- Sleeves: navy scrub cloth, soft folds and a stitched hem -----------------
NAVY = (19, 33, 94)  # renders as the reference's (25, 37, 86) in neutral light
yy, xx = np.mgrid[0:512, 0:512]
flat = np.stack([xx.ravel(), yy.ravel(), np.zeros(512 * 512)], 1).astype(float)
weave = ((xx + yy) % 4 < 2) * 0.05 - 0.025
grain = value_noise(flat, 2.0, 21).reshape(512, 512) - 0.5
blotch = value_noise(flat, 60.0, 22).reshape(512, 512) - 0.5
cloth = colour(NAVY) * (1 + weave + grain * 0.22 + blotch * 0.14)[..., None]
cloth_image = save_jpeg('mehdi_arm_cloth', cloth)
cloth_mat = material('arm_cloth', rough=0.88, image=cloth_image)
hem_mat = material('arm_hem', (16, 28, 80), rough=0.85)
# Cotton, not satin: little sheen, or grey light washes the colour out.
for mat in (cloth_mat, hem_mat):
    mat.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0.15

names = [m.name for m in arms.data.materials]
bm = bmesh.new()
bm.from_mesh(arms.data)
uv_layer = bm.loops.layers.uv.active
bm.faces.ensure_lookup_table()
sleeve_index = next(i for i, n in enumerate(names) if n.startswith('scrubs'))
sleeve = [f for f in bm.faces if f.material_index == sleeve_index]


def forearm_of(co):
    side = 'L' if co.x > 0 else 'R'
    elbow, wrist = segment('forearm', side)
    return elbow, wrist, along(co, elbow, wrist)


# The reference's sleeve reaches a little past the elbow: draw the open end down
# the forearm, keeping it loose over the skin underneath.
HEM = 0.22  # fraction of the forearm
skin_bm = bm.copy()
skin_bm.faces.ensure_lookup_table()
bmesh.ops.delete(skin_bm, geom=[f for f in skin_bm.faces if not names[f.material_index].startswith('skin')],
                 context='FACES')
skin_bvh = BVHTree.FromBMesh(skin_bm)
skin_bm.free()
for v in {v for f in sleeve for v in f.verts}:
    elbow, wrist, t = forearm_of(v.co)
    if t <= -0.12:
        continue
    new_t = -0.12 + (t + 0.12) * (HEM + 0.12) / (0.11 + 0.12)
    old_axis, new_axis = elbow.lerp(wrist, t), elbow.lerp(wrist, new_t)
    radial = v.co - old_axis
    direction = radial.normalized()
    hit, _, _, _ = skin_bvh.ray_cast(new_axis + direction * 0.12, -direction, 0.12)
    under = (hit - new_axis).length if hit else 0.03
    v.co = new_axis + direction * (under + 0.0065)

# Close-fitting above the elbow too: that part is nearest the eye.
for v in {v for f in sleeve for v in f.verts}:
    if forearm_of(v.co)[2] <= -0.12:
        side = 'L' if v.co.x > 0 else 'R'
        a, b = segment('upperarm', side)
        hub = a.lerp(b, min(max(along(v.co, a, b), 0), 1))
        v.co = hub + (v.co - hub) * 0.86

# Finer near the hem, where the silhouette is seen close up.
near_hem = {e for f in sleeve for e in f.edges if forearm_of(f.calc_center_median())[2] > -0.14}
bmesh.ops.subdivide_edges(bm, edges=list(near_hem), cuts=1, smooth=0.6, use_grid_fill=True)
bm.normal_update()
sleeve = [f for f in bm.faces if f.material_index == sleeve_index]
sleeve_verts = list({v for f in sleeve for v in f.verts})
pts = np.array([v.co for v in sleeve_verts])
folds = (value_noise(pts, 0.035, 31) - 0.5) * 0.009 + (value_noise(pts, 0.014, 32) - 0.5) * 0.003
for v, fold in zip(sleeve_verts, folds):
    if not v.is_boundary:
        v.co += v.normal * float(fold)
for f in sleeve:
    for loop in f.loops:
        co = loop.vert.co
        elbow, wrist, t = forearm_of(co)
        loop[uv_layer].uv = (t * 1.6, math.atan2(co.z - elbow.z, co.y - elbow.y) / math.tau * 2)

# The hem: a doubled band around the open end.
deform = bm.verts.layers.deform.active
edges = [e for f in sleeve for e in f.edges if e.is_boundary and forearm_of((e.verts[0].co + e.verts[1].co) / 2)[2] > 0.0]
edges = list(dict.fromkeys(edges))
hem_index = len(arms.data.materials)
rings = {}


def ring(v):
    """The band's cross-section at one vertex of the opening: out, back, in."""
    if v not in rings:
        elbow, wrist, t = forearm_of(v.co)
        axis = (wrist - elbow).normalized()
        out = v.co - (elbow + (wrist - elbow) * t)
        out = out.normalized()
        made = []
        for radial, back in ((0.0030, 0.0), (0.0034, 0.016), (0.0008, 0.0175)):
            new = bm.verts.new(v.co + out * radial - axis * back)
            for group, value in v[deform].items():
                new[deform][group] = value
            made.append(new)
        rings[v] = [v, *made]
    return rings[v]


for edge in edges:
    a, b = (ring(v) for v in edge.verts)
    for i in range(3):
        face = bm.faces.new((a[i], b[i], b[i + 1], a[i + 1]))
        face.material_index = hem_index
        face.smooth = True
bmesh.ops.recalc_face_normals(bm, faces=[f for f in bm.faces if f.material_index == hem_index])
# Skin well inside the sleeve is never seen, and would poke through it as the elbow bends.
hidden = [f for f in bm.faces if f.material_index < len(names) and names[f.material_index].startswith('skin')
          and all(forearm_of(v.co)[2] < HEM - 0.07 for v in f.verts)]
bmesh.ops.delete(bm, geom=hidden, context='FACES')
for f in bm.faces:
    f.smooth = True
bm.to_mesh(arms.data)
bm.free()

for i, m in enumerate(list(arms.data.materials)):
    if m.name.startswith(('skin', 'nail')):
        arms.data.materials[i] = skin_mat
    elif m.name.startswith('scrubs'):
        arms.data.materials[i] = cloth_mat
arms.data.materials.append(hem_mat)

# --- Watch: left wrist, fitted to the arm -------------------------------------
body_bm = bmesh.new()
body_bm.from_mesh(arms.data)
arm_bvh = BVHTree.FromBMesh(body_bm)

strap_mat = material('watch_strap', (16, 16, 18), rough=0.7)
case_mat = material('watch_case', (34, 35, 40), rough=0.28, metal=0.85)
screen_mat = material('watch_screen', (8, 10, 14), rough=0.2)


def new_object(name, bm, mat, bone):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    scene.collection.objects.link(obj)
    me.materials.append(mat)
    if not me.uv_layers:
        me.uv_layers.new(name='UVMap')
    me.uv_layers.active.name = 'UVMap'
    group = obj.vertex_groups.new(name=bone)
    group.add(range(len(me.vertices)), 1.0, 'REPLACE')
    obj.parent = rig
    obj.modifiers.new('rig', 'ARMATURE').object = rig
    return obj


def rounded_box(name, at, frame, size, bevel, mat, bone, segments=3):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=segments, profile=0.6, affect='EDGES')
    bmesh.ops.transform(bm, matrix=Matrix.Translation(at) @ frame.to_4x4(), verts=bm.verts)
    for f in bm.faces:
        f.smooth = True
    return new_object(name, bm, mat, bone)


elbow, wrist = segment('forearm', 'L')
axis = (wrist - elbow).normalized()
centre = elbow.lerp(wrist, 0.865)
up = dorsal_rest('L', 1)
up = (up - axis * up.dot(axis)).normalized()
across = axis.cross(up).normalized()


def radius_at(point, direction):
    hit, _, _, _ = arm_bvh.ray_cast(point + direction * 0.12, -direction, 0.12)
    return (hit - point).length if hit else 0.028


bm = bmesh.new()
STEPS = 28
loops = []
for k in range(STEPS):
    angle = k / STEPS * math.tau
    direction = up * math.cos(angle) + across * math.sin(angle)
    r = max(radius_at(centre + axis * o, direction) for o in (-0.01, 0, 0.01))
    loops.append([
        bm.verts.new(centre + axis * o + direction * (r + lift))
        for o, lift in ((-0.0105, 0.0006), (-0.0095, 0.003), (0.0095, 0.003), (0.0105, 0.0006))
    ])
for k in range(STEPS):
    a, b = loops[k], loops[(k + 1) % STEPS]
    for i in range(3):
        face = bm.faces.new((a[i], b[i], b[i + 1], a[i + 1]))
        face.smooth = True
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
watch = [new_object('strap', bm, strap_mat, 'forearm.L')]
top = centre + up * (radius_at(centre, up) + 0.0085)
frame = Matrix((across, axis, up)).transposed()
if frame.determinant() < 0:
    frame = Matrix((-across, axis, up)).transposed()
watch.append(rounded_box('case', top, frame, (0.038, 0.043, 0.0115), 0.0048, case_mat, 'forearm.L'))
watch.append(rounded_box('screen', top + up * 0.0058, frame, (0.0325, 0.0375, 0.0012), 0.00055, screen_mat, 'forearm.L', 1))
watch.append(rounded_box('crown', top + across * 0.0205 + axis * 0.006, frame, (0.004, 0.011, 0.006), 0.0018, case_mat, 'forearm.L', 2))
body_bm.free()

# --- Flashlight: a black metal torch in the right fist ------------------------
torch_body = material('torch_body', (58, 60, 66), rough=0.36, metal=0.65)
torch_grip = material('torch_grip', (14, 14, 16), rough=0.75, metal=0.3)
torch_lens = material('torch_lens', (255, 240, 200), rough=0.1, emit=(255, 238, 200))

wrist = head_of['hand.R']
knuckles = [head_of[f'{f}1.R'] for f in ('index', 'middle', 'ring', 'pinky')]
lateral = (knuckles[0] - knuckles[3]).normalized()
forward = (sum(knuckles, Vector()) / 4 - wrist).normalized()
back = dorsal_rest('R', -1)
TILT = math.radians(30)  # a handle lies slantwise across a palm
torch_axis = (lateral * math.cos(TILT) + forward * math.sin(TILT)).normalized()
grip = (sum(knuckles, Vector()) / 4).lerp(wrist, 0.20) - back * 0.028
side_axis = torch_axis.orthogonal().normalized()
other = torch_axis.cross(side_axis)


def lathe(profile, segments, mat, ridged=False):
    """A turned shape along the torch: (distance along, radius) pairs."""
    bm = bmesh.new()
    loops = []
    for n, (z, r) in enumerate(profile):
        loops.append([
            bm.verts.new(grip + torch_axis * z + (side_axis * math.cos(k / segments * math.tau)
                                                   + other * math.sin(k / segments * math.tau))
                         * (r * (0.93 if ridged and k % 2 else 1)))
            for k in range(segments)
        ])
    for a, b in zip(loops, loops[1:]):
        for k in range(segments):
            face = bm.faces.new((a[k], a[(k + 1) % segments], b[(k + 1) % segments], b[k]))
            face.smooth = False if ridged else True
    bm.faces.new(list(reversed(loops[0])))
    bm.faces.new(loops[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return new_object('part', bm, mat, 'hand.R')


torch = [
    lathe([(-0.082, 0.0125), (-0.079, 0.0158), (-0.062, 0.0158), (-0.060, 0.0138), (-0.048, 0.0138)], 20, torch_body),
    lathe([(-0.048, 0.0150), (0.042, 0.0150)], 28, torch_grip, ridged=True),
    lathe([(0.042, 0.0138), (0.078, 0.0142), (0.096, 0.0232), (0.128, 0.0240), (0.130, 0.0214)], 20, torch_body),
    lathe([(0.130, 0.0190), (0.1312, 0.0184)], 20, torch_lens),
    rounded_box('switch', grip + torch_axis * 0.028 + (back * 0.0155),
                Matrix((torch_axis.cross(back).normalized(), torch_axis,
                        torch_axis.cross(back).normalized().cross(torch_axis))).transposed(),
                (0.009, 0.014, 0.005), 0.0022, torch_grip, 'hand.R', 2),
]


def join(objects, into):
    for o in scene.objects:
        o.select_set(False)
    for o in objects:
        o.select_set(True)
    into.select_set(True)
    bpy.context.view_layer.objects.active = into
    bpy.ops.object.join()


join(watch, arms)
arms.data.name = 'MehdiArms'
join(torch[1:], torch[0])
torch_object = torch[0]
torch_object.name = torch_object.data.name = 'Torch'
TORCH_GRIP, TORCH_AXIS = grip.copy(), torch_axis.copy()
for obj in (arms, torch_object):
    print(obj.name, 'TRIANGLES', sum(len(p.vertices) - 2 for p in obj.data.polygons),
          'unweighted', sum(1 for v in obj.data.vertices if not v.groups))

# --- Put the eye at the origin, looking along Blender +Y (the game's -Z) ------
EYE = Vector((0, head_of['head'].y - 0.055 if 'head' in head_of else -0.07, 1.66))
to_view = Matrix.Rotation(math.pi, 4, 'Z') @ Matrix.Translation(-EYE)
for obj in (arms, torch_object):
    obj.data.transform(to_view)
rig.data.transform(to_view)
bpy.context.view_layer.update()
head_of = {b.name: b.head_local.copy() for b in rig.data.bones}


def P3(px, py, depth):
    """The point drawn at pixel (px, py) of a 1280x720 screen, `depth` metres ahead."""
    return Vector(((px - 640) / FOCAL * depth, depth, -(py - 360) / FOCAL * depth))


def V(right, up, ahead):
    return Vector((right, ahead, up))


# --- Posing -------------------------------------------------------------------
def world(name):
    return rig.pose.bones[name].head.copy()


def apply(name, change):
    """Transform a posed bone about armature space; its children follow."""
    bpy.context.view_layer.update()
    pb = rig.pose.bones[name]
    pb.matrix = change @ pb.matrix
    pb.scale = (1, 1, 1)  # rounding would otherwise build up over hundreds of frames
    bpy.context.view_layer.update()


def about(pivot, turn):
    return Matrix.Translation(pivot) @ turn.to_matrix().to_4x4() @ Matrix.Translation(-pivot)


def aim(name, a, b, direction):
    """Turn `name` so that the line from joint a to joint b points along direction."""
    now = (world(b) - world(a)).normalized()
    apply(name, about(world(name), now.rotation_difference(direction.normalized())))


def back_of_hand(side, s):
    w = world(f'hand.{side}')
    return ((world(f'index1.{side}') - w).cross(world(f'pinky1.{side}') - w) * s).normalized()


def twist_angle(now, want, axis):
    now = now - axis * now.dot(axis)
    want = want - axis * want.dot(axis)
    return math.atan2(axis.dot(now.cross(want)), now.dot(want))


def bend(name, degrees, axis):
    """Rotate a finger joint about an axis through its root."""
    bpy.context.view_layer.update()
    apply(name, about(rig.pose.bones[name].head.copy(), Quaternion(axis, math.radians(degrees))))


def elbow_at(pixel, wrist, length):
    """The point drawn at `pixel` that is a forearm's length from the wrist."""
    ray = P3(pixel.x, pixel.y, 1)
    a, b = ray.length_squared, ray.dot(wrist)
    disc = b * b - a * (wrist.length_squared - length * length)
    depth = (b - math.sqrt(disc)) / a if disc > 0 else b / a
    return ray * max(depth, 0.08)


def solve(side, s, spec):
    wrist, pixel, fingers, back, curls, thumb = spec
    for bone in rig.pose.bones:
        if bone.name.endswith('.' + side):
            bone.rotation_quaternion = (1, 0, 0, 0)
            bone.location = (0, 0, 0)
            bone.scale = (1, 1, 1)
    bpy.context.view_layer.update()
    length = (world(f'hand.{side}') - world(f'forearm.{side}')).length
    elbow = wrist - (wrist - elbow_at(pixel, wrist, length)).normalized() * length
    # The shoulder is behind, below and outside the elbow, out of sight.
    upper = -V(-0.28 * s, -0.78, -0.56)
    aim(f'upperarm.{side}', f'upperarm.{side}', f'forearm.{side}', upper)
    apply(f'upperarm.{side}', Matrix.Translation(elbow - world(f'forearm.{side}')))
    aim(f'forearm.{side}', f'forearm.{side}', f'hand.{side}', wrist - elbow)
    # Half the roll happens at the shoulder, so the forearm does not wring the sleeve.
    axis = (wrist - elbow).normalized()
    roll = twist_angle(back_of_hand(side, s), back, axis)
    upper_axis = (world(f'forearm.{side}') - world(f'upperarm.{side}')).normalized()
    apply(f'upperarm.{side}', about(elbow, Quaternion(upper_axis, roll * 0.5)))
    aim(f'forearm.{side}', f'forearm.{side}', f'hand.{side}', wrist - elbow)
    roll = twist_angle(back_of_hand(side, s), back, axis)
    apply(f'forearm.{side}', about(elbow, Quaternion(axis, roll)))
    aim(f'hand.{side}', f'hand.{side}', f'middle1.{side}', fingers)
    hand_axis = (world(f'middle1.{side}') - world(f'hand.{side}')).normalized()
    apply(f'hand.{side}', about(world(f'hand.{side}'),
                                Quaternion(hand_axis, twist_angle(back_of_hand(side, s), back, hand_axis))))
    lateral = (world(f'index1.{side}') - world(f'pinky1.{side}')).normalized()
    palm = -back_of_hand(side, s)
    # The turn about the knuckle line that takes a straight finger towards the palm.
    reach = (world(f'middle1.{side}') - world(f'hand.{side}')).normalized()
    closing = lateral if (Quaternion(lateral, 0.5) @ reach).dot(palm) > 0 else -lateral
    for k, finger in enumerate(('index', 'middle', 'ring', 'pinky')):
        for i in (1, 2, 3):
            bend(f'{finger}{i}.{side}', curls[k * 3 + i - 1], closing)
    # The thumb folds across towards the base of the middle finger.
    for i, share in ((1, 0.6), (2, 0.9), (3, 0.9)):
        name = f'thumb{i}.{side}'
        bpy.context.view_layer.update()
        pb = rig.pose.bones[name]
        goal = world(f'middle1.{side}').lerp(world(f'ring1.{side}'), 0.3) + palm * 0.02
        axis = (pb.tail - pb.head).normalized().cross((goal - pb.head).normalized())
        if axis.length > 1e-4:
            bend(name, thumb * share, axis.normalized())


def per_joint(curls):
    """One angle for each finger (index to pinky) spread over its three joints."""
    return [amount * share for amount in curls for share in (0.85, 1.15, 0.8)]


def spec(px, py, depth, elbow, fingers, back, curls, thumb):
    return [P3(px, py, depth), Vector((*elbow, 0)), V(*fingers), V(*back), per_joint(curls), thumb]


def mirror(s, x):
    return x if s > 0 else 1280 - x


def rest(s, px=405, py=525, depth=0.50, curls=(14, 20, 26, 32), thumb=12, elbow=(40, 820),
         fingers=(0.28, 0.86, 0.42), back=(0.24, 0.42, -0.88)):
    """A relaxed, ready arm. Left and right are mirror images."""
    return spec(mirror(s, px), py, depth, (mirror(s, elbow[0]), elbow[1]),
                (fingers[0] * s, fingers[1], fingers[2]), (back[0] * s, back[1], back[2]), curls, thumb)


def mix(a, b, t):
    t = min(max(t, 0), 1)
    t = t * t * (3 - 2 * t)
    return [a[0].lerp(b[0], t), a[1].lerp(b[1], t), a[2].lerp(b[2], t), a[3].lerp(b[3], t),
            [x + (y - x) * t for x, y in zip(a[4], b[4])], a[5] + (b[5] - a[5]) * t]


def keys(t, *frames):
    """frames: (time 0..1, spec) pairs in order."""
    for (t0, a), (t1, b) in zip(frames, frames[1:]):
        if t <= t1:
            return mix(a, b, (t - t0) / (t1 - t0))
    return frames[-1][1]


def shift(pose, right=0.0, up=0.0, ahead=0.0, elbow=0.5):
    offset = V(right, up, ahead)
    moved = pose[1] + Vector((right, -up, 0)) * (1400 * elbow)  # the elbow is kept in screen pixels
    return [pose[0] + offset, moved, *pose[2:]]


FIST = (78, 86, 92, 104)
TAU = math.tau


def idle(t, s):
    return shift(rest(s), up=0.004 * math.sin(t * TAU), ahead=0.003 * math.cos(t * TAU))


def walk(t, s):
    swing = math.sin(t * TAU) * s  # the arms swing against each other
    bob = abs(math.sin(t * TAU))
    return shift(rest(s), right=0.008 * swing * s, up=0.012 * bob + 0.012 * swing - 0.008, ahead=0.040 * swing)


def running(s):
    return rest(s, 425, 535, 0.48, curls=(55, 66, 72, 78), thumb=30, elbow=(0, 870),
                fingers=(0.20, 0.45, 0.87), back=(-0.90, 0.40, -0.18))


def run(t, s):
    swing = math.sin(t * TAU) * s
    bob = abs(math.sin(t * TAU))
    return shift(running(s), right=-0.020 * swing * s, up=0.038 * swing + 0.012 * bob - 0.012,
                 ahead=0.075 * swing, elbow=0.15)


def raised(s):
    return rest(s, 330, 455, 0.50, curls=(8, 12, 16, 22), thumb=0, elbow=(0, 700),
                fingers=(0.10, 0.78, 0.62), back=(0.15, 0.55, -0.82))


def jump(t, s):
    return keys(t, (0, rest(s)), (0.25, shift(rest(s), up=-0.035)), (1, raised(s)))


def land(t, s):
    low = rest(s, 370, 640, 0.46, curls=(20, 28, 34, 40))
    return keys(t, (0, raised(s)), (0.35, low), (1, rest(s)))


def crouched(s):
    return rest(s, 445, 575, 0.53, curls=(30, 38, 44, 50), thumb=18, elbow=(80, 780),
                fingers=(0.30, 0.42, 0.86), back=(0.24, 0.80, -0.55))


def crouch(t, s):
    return shift(crouched(s), up=0.003 * math.sin(t * TAU))


def crouch_walk(t, s):
    swing = math.sin(t * TAU) * s
    return shift(crouched(s), up=0.008 * abs(math.sin(t * TAU)), ahead=0.028 * swing)


def wrap(side, s):
    """How far each finger joint bends to lie round the torch's handle, not through it."""
    grip, axis = to_view @ TORCH_GRIP, to_view.to_3x3() @ TORCH_AXIS
    wrist = head_of[f'hand.{side}']
    back = ((head_of[f'index1.{side}'] - wrist).cross(head_of[f'pinky1.{side}'] - wrist) * s).normalized()
    lateral = (head_of[f'index1.{side}'] - head_of[f'pinky1.{side}']).normalized()
    reach = (head_of[f'middle1.{side}'] - wrist).normalized()
    closing = lateral if (Quaternion(lateral, 0.5) @ reach).dot(-back) > 0 else -lateral
    angles = []
    for finger, radius in (('index', 0.025), ('middle', 0.025), ('ring', 0.0245), ('pinky', 0.023)):
        chain = [head_of[f'{finger}{i}.{side}'] for i in (1, 2, 3)]
        chain.append(chain[2] + (chain[2] - chain[1]) * 0.95)
        for joint_at in range(3):
            pivot = chain[joint_at]
            best = None
            for degrees in range(0, 111, 2):
                turn = Quaternion(closing, math.radians(degrees))
                end = pivot + turn @ (chain[joint_at + 1] - pivot)
                off = ((end - grip) - axis * (end - grip).dot(axis)).length
                if best is None or off < best[0]:
                    best = (off, degrees, turn)
                if off <= radius:
                    best = (off, degrees, turn)
                    break
            angles.append(best[1])
            chain[joint_at + 1:] = [pivot + best[2] @ (c - pivot) for c in chain[joint_at + 1:]]
    print('GRIP', side, angles)
    return angles


GRIP = wrap('R', -1)


def gripped(s, pixel, depth, elbow, aim_at, roll):
    """
    A fist round the torch, described by where the torch should point rather than
    by the hand: `aim_at` is that direction for the right arm, and `roll` turns
    the fist about it, from thumb straight up towards the back of the hand up.
    """
    axis = V(aim_at[0] * -s, aim_at[1], aim_at[2]).normalized()
    down = V(0, -1, 0)
    down = (down - axis * down.dot(axis)).normalized()
    down.rotate(Quaternion(axis, math.radians(roll) * s))
    fingers = axis * math.sin(TILT) + down * math.cos(TILT)
    across = axis * math.cos(TILT) - down * math.sin(TILT)  # towards the thumb
    back = fingers.cross(across).normalized()
    if back.x * -s < 0:
        back.negate()
    return [P3(mirror(s, pixel[0]), pixel[1], depth), Vector((mirror(s, elbow[0]), elbow[1], 0)),
            fingers, back, list(GRIP), 34]


def holding(s):
    """The right fist round the torch, held out ahead."""
    return gripped(s, (402, 492), 0.50, (-40, 700), (-0.24, 0.34, 0.91), 34)


def torch(t, s):
    return shift(holding(s), up=0.004 * math.sin(t * TAU), ahead=0.002 * math.cos(t * TAU))


def torch_walk(t, s):
    return shift(holding(s), right=0.013 * math.sin(t * TAU), up=0.020 * abs(math.sin(t * TAU)) - 0.012,
                 ahead=0.008 * math.sin(t * TAU))


def torch_run(t, s):
    return shift(holding(s), right=0.030 * math.sin(t * TAU), up=0.046 * abs(math.sin(t * TAU)) - 0.045,
                 ahead=0.040 * math.sin(t * TAU))


def torch_click(t, s):
    pressed = shift(holding(s), up=-0.012, ahead=-0.008)
    pressed[5] = 62
    return keys(t, (0, holding(s)), (0.4, pressed), (1, holding(s)))


def reach_to(s, px, py, depth, curls, thumb):
    return rest(s, px, py, depth, curls=curls, thumb=thumb, elbow=(130, 750),
                fingers=(0.14, 0.72, 0.68), back=(0.15, 0.64, -0.75))


def interact(t, s):
    reach = reach_to(s, 560, 440, 0.64, (6, 10, 16, 24), 4)
    press = reach_to(s, 570, 430, 0.68, (12, 16, 22, 28), 8)
    return keys(t, (0, rest(s)), (0.38, reach), (0.55, press), (1, rest(s)))


def pickup(t, s):
    open_hand = reach_to(s, 555, 475, 0.63, (4, 8, 12, 18), 0)
    closed = reach_to(s, 560, 500, 0.64, (62, 70, 74, 78), 34)
    taken = rest(s, 500, 660, 0.42, curls=(66, 74, 78, 82), thumb=38, elbow=(80, 830))
    return keys(t, (0, rest(s)), (0.32, open_hand), (0.46, closed), (0.74, taken), (1, rest(s)))


def fist(s, px, py, depth, elbow):
    return rest(s, px, py, depth, curls=FIST, thumb=42, elbow=elbow,
                fingers=(0.15, 0.40, 0.90), back=(-0.95, 0.30, -0.1))


def attack(t, s):
    wound = fist(s, 260, 420, 0.40, (-60, 700))
    strike = fist(s, 605, 385, 0.66, (190, 720))
    return keys(t, (0, rest(s)), (0.28, wound), (0.48, strike), (0.60, strike), (1, rest(s)))


def torch_attack(t, s):
    wound = shift(holding(s), right=0.09 * -s, up=0.10, ahead=-0.09)
    strike = gripped(s, (560, 420), 0.60, (150, 710), (-0.30, -0.12, 0.94), 45)
    return keys(t, (0, holding(s)), (0.30, wound), (0.50, strike), (0.62, strike), (1, holding(s)))


def guard(s):
    return rest(s, 315, 390, 0.42, curls=(30, 42, 52, 60), thumb=18, elbow=(10, 760),
                fingers=(0.12, 0.93, 0.34), back=(-0.55, 0.22, -0.80))


def damage(t, s):
    return keys(t, (0, rest(s)), (0.16, guard(s)), (0.45, shift(guard(s), up=-0.02, ahead=-0.015)), (1, rest(s)))


def torch_damage(t, s):
    flinch = shift(holding(s), right=0.05 * -s, up=0.05, ahead=-0.08)
    return keys(t, (0, holding(s)), (0.18, flinch), (1, holding(s)))


def showcase(t, s):
    """The pose of the hands reference, for comparing the model against it."""
    if s > 0:
        return spec(356, 338, 0.47, (30, 720), (0.50, 0.86, 0.08), (-0.28, 0.24, -0.93), (4, 9, 14, 20), 0)
    return spec(968, 462, 0.46, (1250, 760), (-0.62, 0.78, 0.06), (0.60, 0.42, -0.68), (22, 46, 62, 70), 20)


# name: (frames, pose for each side)
CLIPS = {
    'idle': (90, idle), 'walk': (30, walk), 'run': (20, run), 'jump': (12, jump), 'land': (14, land),
    'crouch': (90, crouch), 'crouch_walk': (36, crouch_walk), 'torch': (90, torch),
    'torch_walk': (30, torch_walk), 'torch_run': (20, torch_run), 'torch_click': (10, torch_click),
    'interact': (16, interact), 'pickup': (22, pickup), 'attack': (15, attack),
    'torch_attack': (16, torch_attack), 'damage': (18, damage), 'torch_damage': (16, torch_damage),
    'showcase': (2, showcase),
}

# A further script may add what else he holds, and its clips, before anything is
# solved (scripts/assets/pipe/pipe_arms.py, a prototype). Without one, this file
# builds exactly the arms and torch.
extras = []
for extension in sys.argv[sys.argv.index('--') + 1:][2:]:
    with open(extension) as fh:
        exec(compile(fh.read(), extension, 'exec'))

# Every pose is solved first: with clips already attached to the rig, Blender
# re-applies them while a pose is being solved and undoes part of it.
poses = {}
for name, (length, function) in CLIPS.items():
    poses[name] = []
    for frame in range(length + 1):
        for side, s in SIDES:
            solve(side, s, function(frame / length, s))
        poses[name].append({b.name: (b.rotation_quaternion.copy(), b.location.copy()) for b in rig.pose.bones})

rig.animation_data_create()
for name, frames in poses.items():
    action = bpy.data.actions.new(name)
    action.use_fake_user = True
    rig.animation_data.action = action
    previous = {}
    for frame, held in enumerate(frames):
        for bone in rig.pose.bones:
            q, location = held[bone.name]
            q = q.copy()
            if bone.name in previous:
                q.make_compatible(previous[bone.name])
            previous[bone.name] = q
            bone.rotation_quaternion, bone.location = q, location
            bone.keyframe_insert('rotation_quaternion', frame=frame)
            if bone.name.startswith('upperarm'):
                bone.keyframe_insert('location', frame=frame)
    track = rig.animation_data.nla_tracks.new()
    track.name = name
    strip = track.strips.new(name, 0, action)
    if hasattr(strip, 'action_slot') and action.slots:
        strip.action_slot = action.slots[0]
    track.mute = True
    rig.animation_data.action = None
    print('CLIP', name, len(frames) - 1)

for bone in rig.pose.bones:
    bone.rotation_quaternion = (1, 0, 0, 0)
    bone.location = (0, 0, 0)
bpy.context.view_layer.update()

markers = []
for name, ahead in (('TorchLens', 0.132), ('TorchAim', 0.232)):
    marker = bpy.data.objects.new(name, None)
    scene.collection.objects.link(marker)
    marker.parent, marker.parent_type, marker.parent_bone = rig, 'BONE', 'hand.R'
    bpy.context.view_layer.update()
    marker.matrix_world = Matrix.Translation(to_view @ (TORCH_GRIP + TORCH_AXIS * ahead))
    markers.append(marker)

for o in scene.objects:
    o.select_set(o in (rig, arms, torch_object, *markers, *extras))
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_animations=True,
                          export_animation_mode='ACTIONS', export_skins=True, export_influence_nb=4,
                          export_yup=True, export_image_format='AUTO', export_def_bones=False)
print('WROTE', OUT, os.path.getsize(OUT))
