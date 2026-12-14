"""
Studio renders of the exported model, so what is shown is what was actually written.

  blender -b --factory-startup --python render_watcher.py -- <watcher-raw.glb> <out dir> [views|clips|all]
"""
import math
import os
import sys

import bpy
from mathutils import Vector

SRC, OUT, WHAT = (sys.argv[sys.argv.index('--') + 1:] + ['all'])[:3]
os.makedirs(OUT, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
scene = bpy.context.scene
scene.render.fps = 30
rig = next(o for o in scene.objects if o.type == 'ARMATURE')
body = next(o for o in scene.objects if o.type == 'MESH' and o.find_armature() == rig)
for o in list(scene.objects):
    if o.type == 'MESH' and o != body:  # the importer's bone shapes
        o.hide_render = True
for mat in body.data.materials:
    # Match the game: cut-out alpha for the frayed cloth.
    if 'cloth' in mat.name:
        mat.surface_render_method = 'DITHERED'
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
        bsdf = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
        link = bsdf.inputs['Alpha'].links[0]
        source = link.from_socket
        step = nodes.new('ShaderNodeMath')
        step.operation = 'GREATER_THAN'
        step.inputs[1].default_value = 0.5
        links.new(source, step.inputs[0])
        links.new(step.outputs[0], bsdf.inputs['Alpha'])

scene.render.engine = 'BLENDER_EEVEE'
scene.eevee.taa_render_samples = 48
scene.view_settings.view_transform = 'AgX'
# Brighter than the game, so that the shapes can be judged. The village shots show it as played.
scene.view_settings.exposure = 1.4
world = bpy.data.worlds.new('w')
scene.world = world
world.use_nodes = True
background = world.node_tree.nodes['Background']
background.inputs['Color'].default_value = (0.16, 0.17, 0.19, 1)
background.inputs['Strength'].default_value = 1.0


def light(name, kind, at, energy, color=(1, 1, 1), size=1.0, aim=(0, 0, 1.3)):
    data = bpy.data.lights.new(name, kind)
    data.energy, data.color = energy, color
    if kind == 'AREA':
        data.size = size
    obj = bpy.data.objects.new(name, data)
    obj.location = at
    obj.rotation_euler = (Vector(aim) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(obj)
    return obj


light('key', 'AREA', (-2.2, -2.6, 3.0), 150, (1.0, 0.95, 0.88), 1.4)
light('fill', 'AREA', (2.8, -2.0, 1.2), 45, (0.72, 0.80, 1.0), 2.0)
light('rim', 'AREA', (1.4, 2.4, 2.9), 180, (0.60, 0.72, 1.0), 0.8)
light('rim2', 'AREA', (-2.4, 1.6, 1.6), 70, (0.75, 0.80, 1.0), 0.8)

floor = bpy.data.meshes.new('floor')
floor.from_pydata([(-20, -20, 0), (20, -20, 0), (20, 20, 0), (-20, 20, 0)], [], [(0, 1, 2, 3)])
matte = bpy.data.materials.new('floor')
matte.use_nodes = True
matte.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.09, 0.095, 0.10, 1)
matte.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.9
floor.materials.append(matte)
scene.collection.objects.link(bpy.data.objects.new('floor', floor))

camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
scene.collection.objects.link(camera)
scene.camera = camera


def aim(at, look, lens=70, ortho=None):
    camera.location = at
    camera.rotation_euler = (Vector(look) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    camera.data.type = 'ORTHO' if ortho else 'PERSP'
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
    scene.frame_set(int(action.frame_range[0] + seconds * 30))


if WHAT in ('views', 'all'):
    pose('idle', 0)
    aim((0, -8, 1.17), (0, 0, 1.17), ortho=2.55)
    render('front.png', 800, 1280)
    aim((8, 0, 1.17), (0, 0, 1.17), ortho=2.55)
    render('side.png', 800, 1280)
    aim((2.6, -5.2, 1.5), (0, 0, 1.17), lens=85)
    render('three-quarter.png', 800, 1280)
    aim((-0.16, -1.55, 1.93), (0, -0.14, 2.04), lens=110)
    render('head.png', 900, 900)
    pose('alert', 0.9)
    bone = rig.pose.bones['hand.L']
    hand = rig.matrix_world @ bone.tail
    aim((hand.x + 0.55, hand.y - 1.15, hand.z + 0.12), (hand.x + 0.01, hand.y, hand.z - 0.02), lens=75)
    render('hand.png', 900, 900)

if WHAT in ('clips', 'all'):
    lengths = {a.name: (a.frame_range[1] - a.frame_range[0]) / 30 for a in bpy.data.actions}
    scene.eevee.taa_render_samples = 12
    aim((3.9, -5.6, 1.6), (0, -0.05, 1.12), lens=72)
    for clip, seconds in lengths.items():
        frames = 24
        for i in range(frames):
            pose(clip, seconds * i / frames)
            render(f'frames/{clip}-{i:02d}.png', 360, 440)
print('rendered')
