"""Studio stills of the first-person arms, from the eye.

  blender -b --factory-startup --python render_arms.py -- <mehdi-arms.glb> <out dir> clip:fraction[,...]
"""
import math
import os
import sys

import bpy
from mathutils import Vector

SRC, OUT, WANTED = sys.argv[sys.argv.index('--') + 1:][:3]
os.makedirs(OUT, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30
bpy.ops.import_scene.gltf(filepath=SRC)
rig = next(o for o in scene.objects if o.type == 'ARMATURE')
torch = bpy.data.objects['Torch']

scene.render.engine = 'BLENDER_EEVEE'
scene.eevee.taa_render_samples = 48
scene.view_settings.view_transform = 'Standard'
scene.render.resolution_x, scene.render.resolution_y = 1280, 720
world = bpy.data.worlds.new('w')
scene.world = world
world.use_nodes = True
background = world.node_tree.nodes['Background']
background.inputs['Color'].default_value = (0.145, 0.155, 0.175, 1)  # the reference's grey


def light(name, at, energy, color, size):
    data = bpy.data.lights.new(name, 'AREA')
    data.energy, data.color, data.size = energy, color, size
    obj = bpy.data.objects.new(name, data)
    obj.location = at
    obj.rotation_euler = (Vector((0, 0.45, -0.1)) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(obj)


light('key', (0.55, -0.15, 0.55), 10.2, (1.0, 0.95, 0.9), 0.6)
light('fill', (-0.7, 0.1, 0.1), 2.7, (0.85, 0.9, 1.0), 0.9)
light('rim', (-0.3, 0.9, 0.35), 4.8, (0.8, 0.86, 1.0), 0.5)

camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
scene.collection.objects.link(camera)
scene.camera = camera
camera.rotation_euler = (math.radians(90), 0, 0)  # at the origin, looking along +Y
camera.data.sensor_fit = 'VERTICAL'
camera.data.angle = math.radians(58)
camera.data.clip_start = 0.02

rig.animation_data_create()
for track in rig.animation_data.nla_tracks:
    track.mute = True
for item in WANTED.split(','):
    clip, fraction = item.split(':')
    action = bpy.data.actions[clip]
    rig.animation_data.action = action
    if action.slots:
        rig.animation_data.action_slot = action.slots[0]
    start, end = action.frame_range
    frame = start + (end - start) * float(fraction)
    scene.frame_set(int(frame), subframe=frame % 1)
    torch.hide_render = not (clip.startswith('torch') or clip == 'showcase_torch')
    scene.render.filepath = os.path.join(OUT, f'{clip}-{fraction.replace(".", "")}.png')
    bpy.ops.render.render(write_still=True)
print('rendered')
