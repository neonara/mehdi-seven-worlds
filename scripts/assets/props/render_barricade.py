"""Re-imports PROP_Barricade.glb and renders review stills (3/4, front, exploded), plus a node-origin test.

  blender -b --factory-startup --disable-autoexec --python scripts/assets/props/render_barricade.py -- \\
      public/assets/props/PROP_Barricade.glb game_media/review/combat-expansion-12-16/models
"""
import math
import os
import sys

import bpy
from mathutils import Vector

glb, out = [os.path.abspath(a) for a in sys.argv[sys.argv.index('--') + 1:][:2]]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
scene = bpy.context.scene
parts = {o.name: o for o in scene.objects}
print('IMPORTED', sorted(parts))


def world_bbox(o):
    cs = [o.matrix_world @ Vector(c) for c in o.bound_box]
    return [min(c[i] for c in cs) for i in range(3)], [max(c[i] for c in cs) for i in range(3)]


# Node origin test: each part's origin vs its own bounding-box centre (Blender axes: y is depth, z up).
for n in sorted(parts):
    if parts[n].type == 'MESH':
        lo, hi = world_bbox(parts[n])
        c = [(lo[i] + hi[i]) / 2 for i in range(3)]
        o = parts[n].matrix_world.translation
        print('ORIGIN', n, 'offset from bbox centre (m):', [round(o[i] - c[i], 4) for i in range(3)], 'rotation:', [round(v, 4) for v in parts[n].rotation_euler])

# Move plank_3 and confirm only it changes.
before = {n: world_bbox(o) for n, o in parts.items() if o.type == 'MESH'}
parts['plank_3'].location += Vector((0.3, -0.5, 0.2))
bpy.context.view_layer.update()
moved = [n for n, o in parts.items() if o.type == 'MESH' and world_bbox(o) != before[n]]
print('MOVE TEST changed:', moved)
parts['plank_3'].location -= Vector((0.3, -0.5, 0.2))

scene.render.engine = 'BLENDER_EEVEE'
scene.eevee.taa_render_samples = 48
scene.view_settings.view_transform = 'Standard'
scene.render.resolution_x, scene.render.resolution_y = 1280, 900
world = bpy.data.worlds.new('w')
scene.world = world
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.05, 0.06, 0.08, 1)
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 1.0
bpy.ops.mesh.primitive_plane_add(size=8, location=(0, 0, 0))
ground = bpy.context.object
gm = bpy.data.materials.new('mud')
gm.use_nodes = True
gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.045, 0.035, 0.028, 1)
gm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.9
ground.data.materials.append(gm)
camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
scene.collection.objects.link(camera)
scene.camera = camera
camera.data.lens = 40


def light(name, at, energy, tint, size=1.5):
    data = bpy.data.lights.new(name, 'AREA')
    data.energy, data.color, data.size = energy, tint, size
    o = bpy.data.objects.new(name, data)
    scene.collection.objects.link(o)
    o.location = at
    o.rotation_euler = (-Vector(at) + Vector((0, 0, 0.6))).to_track_quat('-Z', 'Y').to_euler()


# front is Blender -y
light('key', (1.8, -2.6, 2.4), 220, (1.0, 0.9, 0.78))
light('fill', (-2.5, -1.5, 1.0), 60, (0.75, 0.85, 1.0), 2.5)
light('rim', (-0.5, 2.2, 1.8), 120, (0.7, 0.8, 1.0))


def shot(name, at, look, lens=40):
    camera.data.lens = lens
    camera.location = at
    camera.rotation_euler = (Vector(look) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    scene.render.filepath = os.path.join(out, f'barricade-{name}.png')
    bpy.ops.render.render(write_still=True)


os.makedirs(out, exist_ok=True)
shot('3q', (2.5, -3.0, 1.55), (0, 0, 0.62), 45)
shot('front', (0, -4.4, 0.8), (0, 0, 0.66), 45)
shot('detail', (-0.5, -1.35, 0.95), (-0.25, 0, 0.62), 50)
# exploded: planks flung forward and apart
for i in range(1, 6):
    p = parts[f'plank_{i}']
    p.location += Vector(((i - 3) * 0.12, -0.9 - 0.25 * i, 0.5 + 0.05 * (i % 2)))
    p.rotation_euler = (0.3 * (i - 3), 0.2 * i, 0.4 * (i - 3))
shot('exploded', (3.0, -5.2, 2.3), (0, -0.8, 0.65), 40)
