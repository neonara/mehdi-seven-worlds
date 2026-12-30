"""The arms' poses for World 2: the storm lantern in the right hand, the paraffin can in the left, and later the
key fragment.

  blender -b --factory-startup --disable-autoexec --python carry.py -- <arms.glb> <build_arms.py> <out.glb> [stills dir]

It poses the arms already shipped, with build_arms.py's own solver, and writes only the clips and the two places
things are held: no mesh, no texture.
"""
import ast
import math
import os
import sys

import bpy
from mathutils import Matrix, Quaternion, Vector

ARMS, BUILD, OUT, *STILLS = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30
bpy.ops.import_scene.gltf(filepath=ARMS)
rig = next(o for o in scene.objects if o.type == 'ARMATURE')
rig.animation_data_clear()
for action in list(bpy.data.actions):
    bpy.data.actions.remove(action)
for bone in rig.pose.bones:
    bone.rotation_mode = 'QUATERNION'
    bone.rotation_quaternion, bone.location, bone.scale = (1, 0, 0, 0), (0, 0, 0), (1, 1, 1)
bpy.context.view_layer.update()
head_of = {b.name: b.head_local.copy() for b in rig.data.bones}
SIDES = (('L', 1), ('R', -1))
TAU = math.tau
FOCAL = 360 / math.tan(math.radians(29))
WANT = {'P3', 'V', 'world', 'apply', 'about', 'aim', 'back_of_hand', 'twist_angle', 'bend', 'elbow_at', 'solve', 'per_joint', 'mix', 'keys', 'shift'}
tree = ast.parse(open(BUILD).read())
tree.body = [n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name in WANT]
assert {n.name for n in tree.body} == WANT
exec(compile(tree, BUILD, 'exec'))

LANTERN_SCALE = 0.8
CAN_SCALE = 0.8


# Four fingers hooked under a thin handle, each a little tighter than the one before.
HOOK = [58, 88, 48, 62, 92, 50, 66, 94, 52, 70, 94, 54]


def handle(side, radius):
    """Where a handle of this radius lies in the hook: its middle, its line towards the thumb, and the back of the hand."""
    w = head_of[f'hand.{side}']
    k = [head_of[f'{f}1.{side}'] for f in ('index', 'middle', 'ring', 'pinky')]
    back_way = ((k[0] - w).cross(k[3] - w) * (1 if side == 'L' else -1)).normalized()
    line = (k[0] - k[3]).normalized()
    closing = line if (Quaternion(line, 0.5) @ (k[1] - w)).dot(-back_way) > 0 else -line
    rests = []
    for f, finger in enumerate(('index', 'middle', 'ring', 'pinky')):
        chain = [head_of[f'{finger}{i}.{side}'] for i in (1, 2, 3)]
        chain.append(chain[2] + (chain[2] - chain[1]) * 0.95)
        for j in range(3):
            turn = Quaternion(closing, math.radians(HOOK[f * 3 + j]))
            chain[j + 1:] = [chain[j] + turn @ (c - chain[j]) for c in chain[j + 1:]]
        # On the inside of the middle bone, where the weight hangs.
        bone = (chain[2] - chain[1]).normalized()
        inside = chain[0] - chain[1]
        inside = (inside - bone * inside.dot(bone)).normalized()
        rests.append(chain[1].lerp(chain[2], 0.5) + inside * (0.0088 + radius))
    at = (rests[1] + rests[2]) / 2
    line = (rests[0] - rests[3]).normalized()
    return at, line, back_way


HOLD_R = handle('R', 0.009 * LANTERN_SCALE)
HOLD_L = handle('L', 0.0115 * CAN_SCALE)
HOOK_R = HOOK_L = HOOK


def marker(name, side, hold):
    """x along the handle towards the thumb, y out of the back of the hand."""
    at, line, up = hold
    up = (up - line * up.dot(line)).normalized()
    o = bpy.data.objects.new(name, None)
    scene.collection.objects.link(o)
    o.parent, o.parent_type, o.parent_bone = rig, 'BONE', f'hand.{side}'
    bpy.context.view_layer.update()
    m = Matrix((line, up, line.cross(up))).transposed().to_4x4()
    m.translation = at
    o.matrix_world = m
    return o


extras = [marker('LanternHold', 'R', HOLD_R), marker('CanHold', 'L', HOLD_L)]


def carried(side, px, py, depth, elbow, line, back, angles, thumb):
    """`line` is where the handle points on the thumb's side, `back` where the back of the hand faces: (right, up, ahead)."""
    line = V(*line).normalized()
    back = V(*back)
    back = (back - line * back.dot(line)).normalized()
    s = 1 if side == 'L' else -1
    # index x pinky * s is the back of the hand, with the index on the thumb's side.
    fingers = (back.cross(line) * s).normalized()
    return [P3(px, py, depth), Vector((*elbow, 0)), fingers, back, list(angles), thumb]


def lantern(px=950, py=402, depth=0.52, elbow=(1225, 830)):
    return carried('R', px, py, depth, elbow, (-0.86, 0.04, -0.42), (-0.12, 0.92, -0.30), HOOK_R, 44)


def can(px=285, py=470, depth=0.52, elbow=(-20, 850)):
    return carried('L', px, py, depth, elbow, (0.88, 0.02, -0.36), (0.10, 0.93, -0.28), HOOK_L, 44)


def both(right, left):
    return lambda t, s: left(t) if s > 0 else right(t)


def breath(pose, t):
    return shift(pose, up=0.004 * math.sin(t * TAU), ahead=0.002 * math.cos(t * TAU))


def stepped(pose, t, side, up, ahead):
    return shift(pose, right=side * math.sin(t * TAU), up=up * abs(math.sin(t * TAU)) - up * 0.6, ahead=ahead * math.sin(t * TAU))


def flinch(t):
    return keys(t, (0, lantern()), (0.2, shift(lantern(), right=0.045, up=0.045, ahead=-0.06)), (1, lantern()))


def free(px=330, py=668):
    """The left hand with nothing in it: low and loose, out of the way of what the lantern shows."""
    curls = per_joint((24, 34, 42, 50))
    return [P3(px, py, 0.50), Vector((20, 900, 0)), V(0.30, 0.52, 0.80), V(-0.30, 0.78, -0.55), curls, 2]



def piece(px=395, py=530):
    """The key fragment held up by its stem, thumb uppermost, its ring clear of the fist."""
    return carried('L', px, py, 0.50, (60, 900), (0.10, 0.97, -0.18), (-0.88, 0.05, -0.42), HOOK_L, 40)


CLIPS = {
    'carry_idle': (90, both(lambda t: breath(lantern(), t), lambda t: breath(can(), t))),
    'carry_walk': (30, both(lambda t: stepped(lantern(), t, 0.010, 0.018, 0.012), lambda t: stepped(can(), t, 0.010, 0.016, -0.026))),
    'carry_run': (20, both(lambda t: stepped(lantern(955, 425), t, 0.022, 0.040, 0.030), lambda t: stepped(can(280, 492), t, 0.018, 0.040, -0.050))),
    'carry_damage': (16, both(flinch, lambda t: can())),
    'free_idle': (90, both(lambda t: lantern(), lambda t: breath(free(), t))),
    'free_walk': (30, both(lambda t: lantern(), lambda t: stepped(free(), t, 0.010, 0.016, -0.040))),
    'free_run': (20, both(lambda t: lantern(), lambda t: stepped(free(350, 640), t, 0.020, 0.040, -0.070))),
    'piece_idle': (90, both(lambda t: lantern(), lambda t: breath(piece(), t))),
    'piece_walk': (30, both(lambda t: lantern(), lambda t: stepped(piece(), t, 0.010, 0.016, -0.026))),
    'piece_run': (20, both(lambda t: lantern(), lambda t: stepped(piece(385, 555), t, 0.018, 0.040, -0.050))),
}


poses = {}
for name, (length, function) in CLIPS.items():
    poses[name] = []
    for frame in range(length + 1):
        for side, s in SIDES:
            solve(side, s, function(frame / length, s))
        poses[name].append({b.name: (b.rotation_quaternion.copy(), b.location.copy()) for b in rig.pose.bones})

if STILLS:
    # Close stills with stand-ins for the handles, to see how the fingers lie.
    def bar(hold, radius, half, side):
        bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=half * 2, vertices=24)
        o = bpy.context.object
        m = bpy.data.materials.new('bar'); m.diffuse_color = (1, 0.3, 0.05, 1); o.data.materials.append(m)
        o.parent = hold
        o.rotation_euler = (0, math.pi / 2, 0)
        return o
    bar(extras[0], 0.009 * LANTERN_SCALE, 0.033 * LANTERN_SCALE, 'R'); bar(extras[1], 0.0115 * CAN_SCALE, 0.042 * CAN_SCALE, 'L')
    for n in ('Pipe', 'Torch'):
        if n in bpy.data.objects: bpy.data.objects[n].hide_render = True
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.light = 'STUDIO'; scene.display.shading.color_type = 'MATERIAL'
    scene.display.shading.show_cavity = True
    scene.render.resolution_x, scene.render.resolution_y = 800, 450
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); scene.collection.objects.link(cam); scene.camera = cam
    cam.data.sensor_fit = 'VERTICAL'; cam.data.clip_start = 0.01
    held = poses['carry_idle'][0]
    for b in rig.pose.bones: b.rotation_quaternion, b.location = held[b.name]
    bpy.context.view_layer.update()
    r, l = extras[0].matrix_world.translation.copy(), extras[1].matrix_world.translation.copy()
    views = {'eye': (Vector(), Vector((0, 1, 0)), 58), 'r-eye': (Vector(), r, 22), 'r-under': (r + V(0.05, -0.28, 0.12), r, 40), 'r-front': (r + V(-0.1, -0.03, 0.34), r, 34),
             'l-eye': (Vector(), l, 22), 'l-under': (l + V(0.25, -0.18, 0.1), l, 40)}
    for n, (at, to, fov) in views.items():
        cam.location = at; cam.rotation_euler = (to - at).to_track_quat('-Z', 'Y').to_euler(); cam.data.angle = math.radians(fov)
        scene.render.filepath = os.path.join(STILLS[0], n + '.png'); bpy.ops.render.render(write_still=True)
    for o in list(scene.objects):
        if o.type == 'CAMERA' or o.name.startswith('Cylinder'): bpy.data.objects.remove(o)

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
for bone in rig.pose.bones:
    bone.rotation_quaternion, bone.location = (1, 0, 0, 0), (0, 0, 0)
bpy.context.view_layer.update()
for o in scene.objects:
    o.select_set(o in (rig, *extras))
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_animations=True,
                          export_animation_mode='ACTIONS', export_yup=True, export_def_bones=False)
print('WROTE', OUT, os.path.getsize(OUT))
