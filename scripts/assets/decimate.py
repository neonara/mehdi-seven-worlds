"""
Blender collapse decimation, for thin or layered shapes that meshoptimizer tears
apart at our budgets. Run by optimise.mjs:
  blender -b --factory-startup --python decimate.py -- <in.gltf> <out.glb> <tris> <join 0|1>
"""
import sys

import bpy

src, out, target, join = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)

meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']


def activate(objects):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]


def triangles(o):
    o.data.calc_loop_triangles()
    return len(o.data.loop_triangles)


if join == '1' and len(meshes) > 1:
    activate(meshes)
    bpy.ops.object.join()
    meshes = [bpy.context.view_layer.objects.active]

for o in meshes:
    activate([o])
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=1e-5)
    bpy.ops.object.mode_set(mode='OBJECT')

# One ratio for every part keeps detail evenly spread. The margin absorbs rounding.
ratio = min(1.0, int(target) / sum(triangles(o) for o in meshes) * 0.995)
for o in meshes:
    activate([o])
    modifier = o.modifiers.new('decimate', 'DECIMATE')
    modifier.ratio = ratio
    modifier.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=modifier.name)

bpy.ops.export_scene.gltf(filepath=out, export_format='GLB')
