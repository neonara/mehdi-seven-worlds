"""
Studio renders of an exported enemy GLB (what was written, not the build scene).

  blender -b --factory-startup --disable-autoexec --python render_enemy.py -- <in.glb> <out dir> <prefix> [pose]

pose (optional): none | flared  (Shellback: plates flared and scythes raised; also used by the pose test)
Writes <prefix>_34.png, _side.png, _front.png, _top.png (and _closeup.png).
"""
import math
import os
import sys

import bpy
from mathutils import Vector

a = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT, PREFIX = a[0], a[1], a[2]
POSE = a[3] if len(a) > 3 else 'none'
os.makedirs(OUT, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
scene = bpy.context.scene


def rot(name, x=0.0, y=0.0, z=0.0):
    o = bpy.data.objects[name]
    o.rotation_mode = 'XYZ'
    o.rotation_euler = (math.radians(x), math.radians(y), math.radians(z))


if POSE == 'flared':
    for i, ang in enumerate((-16, -24, -32, -40, -46), 1):
        rot(f'plate_{i}', x=ang)
    # scythes raised overhead, elbows opened
    for n in ('scythe_L', 'scythe_R'):
        rot(n, x=28)
        rot(n + '_lower', x=25)

meshes = [o for o in scene.objects if o.type == 'MESH']
bpy.context.view_layer.update()
lo = Vector((1e9,) * 3)
hi = Vector((-1e9,) * 3)
for o in meshes:
    for c in o.bound_box:
        w = o.matrix_world @ Vector(c)
        lo = Vector(map(min, lo, w))
        hi = Vector(map(max, hi, w))
centre = (lo + hi) / 2
size = max(hi - lo)

scene.render.engine = 'BLENDER_EEVEE'
scene.eevee.taa_render_samples = 48
scene.view_settings.view_transform = 'AgX'
scene.view_settings.exposure = 0.7
world = bpy.data.worlds.new('w')
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes['Background']
bg.inputs['Color'].default_value = (0.10, 0.11, 0.13, 1)
bg.inputs['Strength'].default_value = 1.0


def light(name, kind, at, energy, color=(1, 1, 1), sz=1.0):
    d = bpy.data.lights.new(name, kind)
    d.energy, d.color = energy, color
    if kind == 'AREA':
        d.size = sz
    o = bpy.data.objects.new(name, d)
    o.location = centre + Vector(at) * size
    o.rotation_euler = (centre - o.location).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(o)


k = (size * 3.0) ** 2 / 9.0
light('key', 'AREA', (-1.2, 1.4, 1.8), 60 * k, (1.0, 0.93, 0.82), 1.4 * size)
light('fill', 'AREA', (1.8, 1.0, 0.8), 22 * k, (0.72, 0.80, 1.0), 2.0 * size)
light('rim', 'AREA', (0.8, -1.8, 1.6), 70 * k, (0.6, 0.72, 1.0), 1.0 * size)
light('rim2', 'AREA', (-1.6, -1.0, 0.9), 30 * k, (0.75, 0.8, 1.0), 1.0 * size)

floor = bpy.data.meshes.new('floor')
floor.from_pydata([(-20, -20, 0), (20, -20, 0), (20, 20, 0), (-20, 20, 0)], [], [(0, 1, 2, 3)])
fm = bpy.data.materials.new('floor')
fm.use_nodes = True
fm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.045, 0.045, 0.05, 1)
fm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.8
floor.materials.append(fm)
scene.collection.objects.link(bpy.data.objects.new('floor', floor))

cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
scene.collection.objects.link(cam)
scene.camera = cam


def aim(direction, lens=70, ortho=False, dist=3.2, look=None):
    look = look if look is not None else centre
    d = Vector(direction).normalized()
    cam.location = look + d * size * dist
    cam.rotation_euler = (look - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam.data.type = 'ORTHO' if ortho else 'PERSP'
    if ortho:
        cam.data.ortho_scale = size * 1.35
    else:
        cam.data.lens = lens


def shot(name, w=1200, h=900):
    scene.render.resolution_x, scene.render.resolution_y = w, h
    scene.render.filepath = os.path.join(OUT, f'{PREFIX}_{name}.png')
    bpy.ops.render.render(write_still=True)


# Blender axes after import: the creature faces +Y, its right is +X, up is Z.
aim((0.75, 0.85, 0.55), lens=65, dist=3.0)
shot('34')
aim((1, 0, 0.12), lens=60, dist=3.4)
shot('side')
aim((0, 1, 0.18), lens=60, dist=3.4)
shot('front')
aim((0, 0.001, 1), lens=60, dist=3.4)
shot('top')
if POSE == 'flared':
    aim((0.85, 0.45, 0.12), lens=70, dist=2.4)
    shot('low')
    aim((0.4, -0.7, 0.8), lens=70, dist=2.4)
    shot('rear')
if POSE == 'none':
    aim((0.55, 0.9, 0.45), lens=90, dist=2.0, look=centre + Vector((0, size * 0.12, -size * 0.05)))
    shot('closeup')
print('rendered', PREFIX)
