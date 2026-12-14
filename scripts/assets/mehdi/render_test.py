"""
Studio renders of the exported test model, so what is shown is what was actually written.

  blender -b --factory-startup --python render_test.py -- <mehdi-test.glb> <out dir> [views|arms|clips|all]
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Vector

SRC, OUT, WHAT = (sys.argv[sys.argv.index('--') + 1:] + ['all'])[:3]
os.makedirs(os.path.join(OUT, 'frames'), exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
scene = bpy.context.scene
scene.render.fps = 30
rig = next(o for o in scene.objects if o.type == 'ARMATURE')
body = scene.objects['Mehdi']
arms = scene.objects['MehdiArms']
for o in list(scene.objects):
    if o.type == 'MESH' and o != body:
        o.hide_render = True
for mat in body.data.materials:
    mat.use_backface_culling = False

scene.render.engine = 'BLENDER_EEVEE'
scene.eevee.taa_render_samples = 48
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.view_settings.exposure = 0.35
world = bpy.data.worlds.new('w')
scene.world = world
world.use_nodes = True
background = world.node_tree.nodes['Background']
background.inputs['Color'].default_value = (0.062, 0.066, 0.079, 1)  # the references' grey
background.inputs['Strength'].default_value = 1.0


def light(name, at, energy, color=(1, 1, 1), size=1.0, aim_at=(0, 0, 1.3)):
    data = bpy.data.lights.new(name, 'AREA')
    data.energy, data.color, data.size = energy, color, size
    obj = bpy.data.objects.new(name, data)
    obj.location = at
    obj.rotation_euler = (Vector(aim_at) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(obj)


light('key', (-1.6, -2.6, 2.7), 85, (1.0, 0.95, 0.9), 1.4)
light('fill', (2.4, -2.4, 1.6), 42, (0.82, 0.87, 1.0), 2.0)
light('rim', (1.6, 2.0, 2.6), 110, (0.75, 0.82, 1.0), 0.8)
light('rim2', (-2.0, 1.4, 1.8), 55, (1.0, 0.85, 0.75), 0.8)

camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
scene.collection.objects.link(camera)
scene.camera = camera


def aim(at, look, lens=70, ortho=None):
    camera.location = at
    camera.rotation_euler = (Vector(look) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    camera.data.type = 'ORTHO' if ortho else 'PERSP'
    camera.data.clip_start = 0.02
    if ortho:
        camera.data.ortho_scale = ortho
    else:
        camera.data.lens = lens


def render(name, width, height):
    scene.render.resolution_x, scene.render.resolution_y = width, height
    scene.render.filepath = os.path.join(OUT, name)
    bpy.ops.render.render(write_still=True)


def pose(clip, seconds):
    rig.animation_data_create()
    for track in rig.animation_data.nla_tracks:
        track.mute = True
    action = bpy.data.actions[clip]
    rig.animation_data.action = action
    if action.slots:
        rig.animation_data.action_slot = action.slots[0]
    frame = action.frame_range[0] + seconds * 30
    scene.frame_set(int(frame), subframe=frame % 1)


floor = bpy.data.meshes.new('floor')
floor.from_pydata([(-20, -20, -0.001), (20, -20, -0.001), (20, 20, -0.001), (-20, 20, -0.001)], [], [(0, 1, 2, 3)])
matte = bpy.data.materials.new('floor')
matte.use_nodes = True
matte.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.075, 0.078, 0.09, 1)
matte.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.8
floor.materials.append(matte)
floor_obj = bpy.data.objects.new('floor', floor)
scene.collection.objects.link(floor_obj)

if WHAT in ('views', 'all'):
    floor_obj.hide_render = True
    pose('idle', 0)
    aim((0, -6, 0.93), (0, 0, 0.93), ortho=1.95)
    render('front.png', 700, 1280)
    aim((-6, 0, 0.93), (0, 0, 0.93), ortho=1.95)  # his right side
    render('side_right.png', 700, 1280)
    aim((6, 0, 0.93), (0, 0, 0.93), ortho=1.95)  # his left side, as in the profile reference
    render('side.png', 700, 1280)
    aim((0, 6, 0.93), (0, 0, 0.93), ortho=1.95)
    render('back.png', 700, 1280)
    aim((2.3, -3.6, 1.35), (0, 0, 0.93), lens=78)
    render('three-quarter.png', 700, 1280)
    aim((0, -1.5, 1.64), (0, 0, 1.62), lens=112)
    render('face.png', 900, 900)
    aim((0.75, -1.25, 1.66), (0, -0.02, 1.60), lens=125)
    render('face-three-quarter.png', 900, 900)
    aim((1.5, -0.05, 1.62), (0, -0.02, 1.60), lens=125)
    render('face-side.png', 900, 900)

if WHAT in ('clips', 'all'):
    floor_obj.hide_render = False
    scene.eevee.taa_render_samples = 12
    for name in ('idle', 'walk', 'run', 'jump', 'land', 'crouch', 'crouch_walk', 'attack', 'flashlight'):
        action = bpy.data.actions[name]
        length = (action.frame_range[1] - action.frame_range[0]) / 30
        aim((4.2, -3.3, 1.35), (0, -0.05, 0.98), lens=68)
        loops = name in ('idle', 'walk', 'run', 'crouch', 'crouch_walk', 'flashlight')
        for i in range(16):
            pose(name, length * i / (16 if loops else 15))
            render(f'frames/{name}-{i:02d}.png', 320, 440)

if WHAT in ('arms', 'all'):
    # First-person arms: the model's own arms and hands, placed relative to the eye.
    floor_obj.hide_render = True
    rig.animation_data_clear()
    body.hide_render = True
    arms.hide_render = False
    for mat in arms.data.materials:
        mat.use_backface_culling = False

    pose('fp_idle', 0)  # the view-model pose stored in the file
    head = rig.matrix_world @ rig.data.bones['head'].head_local
    eye = Vector((0, head.y - 0.055, 1.66))

    def view(x, y, depth):
        """A point in front of the eye: x to screen right, y up, depth forward, in metres."""
        return eye + Vector((-x, -depth, y))

    camera.location = eye
    camera.rotation_euler = (math.radians(90), 0, math.pi)  # looking where he looks
    # The backs of the hands face the eye, so this view needs its own light from behind it.
    light('fp-key', (0.5, eye.y + 0.55, 2.25), 9, (1.0, 0.93, 0.85), 0.7, aim_at=view(0, -0.05, 0.45))
    light('fp-fill', (-0.7, eye.y + 0.35, 1.55), 3, (0.82, 0.88, 1.0), 0.9, aim_at=view(0, -0.1, 0.45))
    camera.data.type = 'PERSP'
    camera.data.sensor_fit = 'VERTICAL'
    camera.data.angle = math.radians(70)  # the game's field of view
    camera.data.clip_start = 0.03
    background.inputs['Color'].default_value = (0.16, 0.17, 0.19, 1)
    render('arms.png', 1280, 720)
print('rendered')
