"""
Pose test: load the EXPORTED GLBs, rotate hinges by hand, check the joints and render.

  blender -b --factory-startup --disable-autoexec --python pose_test_enemies.py -- <public/assets/enemies dir> <out dir>

For each rotated node it checks, numerically, that
  * the node's own origin (its hinge) did not move,
  * its child hinge moved exactly as a rigid rotation about the hinge predicts,
  * the mesh still touches the hinge (nearest vertex within a few cm), so nothing detached.
Hinge axes used (Blender axes: X right, Y forward, Z up; glTF swaps to Y up, head toward -Z):
  Shellback plates      about X, NEGATIVE angle lifts the rear edge up and back
  Shellback scythes     about X, positive raises the hook, positive on the _lower folds it up
  Shellback leg knees   about Y (the forward axis), the leg plane is lateral
  Crawler leg knees     about the horizontal axis perpendicular to the leg's outward direction
"""
import math
import os
import sys

import bpy
from mathutils import Euler, Matrix, Quaternion, Vector

SRC, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
os.makedirs(OUT, exist_ok=True)


def load(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, name))
    bpy.context.view_layer.update()
    return {o.name: o for o in bpy.context.scene.objects}


def origin(o):
    return o.matrix_world.translation.copy()


def nearest_vertex(o, point):
    m = o.matrix_world
    return min((m @ v.co - point).length for v in o.data.vertices)


def rotate(o, axis, deg):
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = Quaternion(axis, math.radians(deg))
    bpy.context.view_layer.update()


def farthest(o, point):
    m = o.matrix_world
    return max((m @ v.co for v in o.data.vertices), key=lambda w: (w - point).length)


def check(label, objs, node, axis, deg, child=None, parent=None, tol=0.03):
    """Rotate `node` about its own hinge and verify the joint."""
    o = objs[node]
    before_o = origin(o)
    before_c = origin(objs[child]) if child else None
    tip0 = farthest(o, before_o)
    rest_rot = o.matrix_world.to_3x3().copy()
    rotate(o, axis, deg)
    after_o = origin(o)
    hinge_moved = (after_o - before_o).length
    msg, ok = [f'hinge moved {hinge_moved:.6f}'], hinge_moved < 1e-5
    if child:
        expect = before_o + (o.matrix_world.to_3x3() @ rest_rot.inverted()) @ (before_c - before_o)
        err = (origin(objs[child]) - expect).length
        msg.append(f'child follows (error {err:.6f})')
        ok = ok and err < 1e-4
    touch = nearest_vertex(o, after_o)
    msg.append(f'own mesh to hinge {touch * 100:.1f} cm')
    ok = ok and touch < tol
    if parent:
        d = nearest_vertex(objs[parent], after_o)
        msg.append(f'parent mesh to hinge {d * 100:.1f} cm')
        ok = ok and d < tol
    tip1 = farthest(o, after_o)
    msg.append(f'far tip moved {(tip1 - tip0).length * 100:.0f} cm (dz {(tip1.z - tip0.z) * 100:+.0f})')
    print(f'{label:32s} {node:15s} {deg:+4.0f} deg  ' + '  '.join(msg) + ('  OK' if ok else '  FAIL'))
    return ok


def stage(objs, centre, size):
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE'
    scene.eevee.taa_render_samples = 40
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.exposure = 0.7
    world = bpy.data.worlds.new('w')
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.10, 0.11, 0.13, 1)
    k = (size * 3.0) ** 2 / 9.0
    for name, at, e, col in (('key', (-1.2, 1.4, 1.8), 60, (1, .93, .82)), ('fill', (1.8, 1.0, 0.8), 22, (.72, .8, 1)),
                             ('rim', (0.8, -1.8, 1.6), 70, (.6, .72, 1)), ('rim2', (-1.6, -1.0, .9), 30, (.75, .8, 1))):
        d = bpy.data.lights.new(name, 'AREA')
        d.energy, d.color, d.size = e * k, col, size * 1.5
        o = bpy.data.objects.new(name, d)
        o.location = centre + Vector(at) * size
        o.rotation_euler = (centre - o.location).to_track_quat('-Z', 'Y').to_euler()
        scene.collection.objects.link(o)
    fl = bpy.data.meshes.new('f')
    fl.from_pydata([(-20, -20, 0), (20, -20, 0), (20, 20, 0), (-20, 20, 0)], [], [(0, 1, 2, 3)])
    fm = bpy.data.materials.new('f')
    fm.use_nodes = True
    fm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.045, 0.045, 0.05, 1)
    fl.materials.append(fm)
    scene.collection.objects.link(bpy.data.objects.new('floor', fl))
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    scene.collection.objects.link(cam)
    scene.camera = cam
    return cam


def shots(cam, centre, size, prefix, views):
    scene = bpy.context.scene
    for name, d, dist, lens in views:
        d = Vector(d).normalized()
        cam.location = centre + d * size * dist
        cam.rotation_euler = (centre - cam.location).to_track_quat('-Z', 'Y').to_euler()
        cam.data.lens = lens
        scene.render.resolution_x, scene.render.resolution_y = 1200, 900
        scene.render.filepath = os.path.join(OUT, f'{prefix}_{name}.png')
        bpy.ops.render.render(write_still=True)


def bounds(objs):
    lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
    for o in objs.values():
        if o.type == 'MESH':
            for c in o.bound_box:
                w = o.matrix_world @ Vector(c)
                lo, hi = Vector(map(min, lo, w)), Vector(map(max, hi, w))
    return (lo + hi) / 2, max(hi - lo)


results = []

# ------------------------------------------------------------- shellback ----
objs = load('shellback.glb')
print('--- Shellback')
X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)
for i, ang in ((1, -30), (3, -38), (5, -45)):
    results.append(check('plate hinge (flare, rear lifts)', objs, f'plate_{i}', X, ang))
results.append(check('scythe shoulder (raise)', objs, 'scythe_L', X, 35, child='scythe_L_lower', tol=0.06))
results.append(check('scythe elbow (fold up)', objs, 'scythe_L_lower', X, 55, parent='scythe_L', tol=0.07))
results.append(check('scythe shoulder (sweep)', objs, 'scythe_R', Z, -25, child='scythe_R_lower', tol=0.06))
results.append(check('walking leg hip (swing)', objs, 'leg_L3', Z, 30, child='leg_L3_lower', tol=0.06))
results.append(check('walking leg knee (foot lifts)', objs, 'leg_R2_lower', Y, 45, parent='leg_R2', tol=0.06))
results.append(check('jaw (open)', objs, 'jaw_L', Z, 30, tol=0.06))
centre, size = bounds(objs)
cam = stage(objs, centre, size)
shots(cam, centre, size, 'pose_test_shellback', [('34', (0.8, 0.9, 0.5), 3.0, 65), ('side', (1, 0.0, 0.12), 3.2, 60),
                                                  ('front', (0.15, 1, 0.2), 3.2, 60)])

# ---------------------------------------------------------------- crawler ----
objs = load('crawler.glb')
print('--- Crawler')
az = math.radians(62)
knee_axis_L2 = (math.cos(az), math.sin(az), 0.0)    # horizontal, perpendicular to the leg's outward direction
results.append(check('leg knee fold (L2)', objs, 'leg_L2_lower', knee_axis_L2, -55, parent='leg_L2', tol=0.03))
az3 = math.radians(106)
results.append(check('leg knee fold (R3)', objs, 'leg_R3_lower', (-math.cos(az3), math.sin(az3), 0.0), 40, parent='leg_R3', tol=0.03))
results.append(check('leg hip swing (L1)', objs, 'leg_L1', Z, 35, child='leg_L1_lower', tol=0.03))
results.append(check('fang open', objs, 'jaw_L', Z, 35, tol=0.03))
results.append(check('head yaw', objs, 'head', Z, 20, child='jaw_R', tol=0.03))
centre, size = bounds(objs)
cam = stage(objs, centre, size)
shots(cam, centre, size, 'pose_test_crawler', [('34', (0.75, 0.85, 0.55), 3.0, 65), ('top', (0, 0.001, 1), 3.4, 60)])
print('POSE TEST', 'ALL OK' if all(results) else 'FAILURES')
