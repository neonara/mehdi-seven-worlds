"""
bazooka.glb: an original shoulder launcher and its rocket, modelled from nothing for this game. Not copied from any
product or downloaded asset. No third-party licence.

  blender -b --factory-startup --disable-autoexec --python scripts/assets/weapons/build_bazooka.py -- public/assets/weapons/bazooka.glb

Modelled with Y toward the muzzle, Z up, X right; exported muzzle -Z, up +Y. Origin = the middle of the pistol grip.
Parts under `Gun`: body (everything fixed), rocket (in the tube, slides out of the muzzle); empty Muzzle.
Wear is painted per vertex: olive paint rubbed to steel at the rims, grime underneath.
"""
import math
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

OUT = sys.argv[sys.argv.index('--') + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
BORE = 0.105  # above the grip
SIGHT = BORE + 0.082  # the middle of the telescopic sight
MATS = {
    'olive': ((0.105, 0.115, 0.055), 0.62, 0.25),
    'steel': ((0.10, 0.10, 0.105), 0.42, 0.85),
    'dark': ((0.022, 0.022, 0.024), 0.7, 0.3),
    'wood': ((0.17, 0.075, 0.03), 0.6, 0.0),
    'brass': ((0.42, 0.27, 0.08), 0.38, 0.9),
    'glass': ((0.03, 0.055, 0.11), 0.08, 0.6),
    'red': ((0.34, 0.03, 0.02), 0.55, 0.1),
}
materials = {}
for name, (rgb, rough, metal) in MATS.items():
    m = bpy.data.materials.new('bazooka_' + name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    c = m.node_tree.nodes.new('ShaderNodeVertexColor')
    c.layer_name = 'Color'
    mix = m.node_tree.nodes.new('ShaderNodeMix')
    mix.data_type, mix.blend_type = 'RGBA', 'MULTIPLY'
    mix.inputs[0].default_value = 1
    mix.inputs[7].default_value = (*rgb, 1)
    m.node_tree.links.new(c.outputs['Color'], mix.inputs[6])
    m.node_tree.links.new(mix.outputs[2], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value, b.inputs['Metallic'].default_value = rough, metal
    materials[name] = m


def lathe(profile, mat, sides=28, axis=(0, BORE), smooth=True):
    """(y, r) pairs turned about the bore."""
    bm = bmesh.new()
    rings = [[bm.verts.new((axis[0] + r * math.cos(k / sides * math.tau), y, axis[1] + r * math.sin(k / sides * math.tau)))
              for k in range(sides)] for y, r in profile]
    for a, b in zip(rings, rings[1:]):
        for k in range(sides):
            f = bm.faces.new((a[k], a[(k + 1) % sides], b[(k + 1) % sides], b[k]))
            f.smooth = smooth
    return bm, mat


def block(at, size, mat, turn=0.0, bevel=0.004):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.transform(bm, matrix=Matrix.Translation(at) @ Matrix.Rotation(turn, 4, 'X') @ Matrix.Diagonal((*size, 1)), verts=bm.verts)
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, profile=0.5, affect='EDGES')
    return bm, mat


def loop(path, r, mat, sides=8):
    """A bent rod in the plane x = const."""
    bm = bmesh.new()
    rings = []
    for i, p in enumerate(path):
        t = (Vector(path[min(i + 1, len(path) - 1)]) - Vector(path[max(i - 1, 0)])).normalized()
        n = t.cross(Vector((1, 0, 0)))
        rings.append([bm.verts.new(Vector(p) + (Vector((1, 0, 0)) * math.cos(a) + n * math.sin(a)) * r)
                      for a in (k / sides * math.tau for k in range(sides))])
    for a, b in zip(rings, rings[1:]):
        for k in range(sides):
            bm.faces.new((a[k], a[(k + 1) % sides], b[(k + 1) % sides], b[k])).smooth = True
    return bm, mat


def build(name, pieces, pivot=(0, 0, 0)):
    me = bpy.data.meshes.new(name)
    whole = bmesh.new()
    used = []
    for bm, mat in pieces:
        if mat not in used:
            used.append(mat)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        verts = {v: whole.verts.new(v.co - Vector(pivot)) for v in bm.verts}
        for f in bm.faces:
            g = whole.faces.new([verts[v] for v in f.verts])
            g.smooth, g.material_index = f.smooth, used.index(mat)
        bm.free()
    whole.to_mesh(me)
    whole.free()
    for mat in used:
        me.materials.append(materials[mat])
    layer = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    for i, v in enumerate(me.vertices):
        p = v.co + Vector(pivot)
        n = noise.noise(p * 38) * 0.5 + noise.noise(p * 110) * 0.3
        rub = max(0.0, noise.noise(p * 17 + Vector((9, 3, 1)))) * 0.8
        under = 0.75 if p.z < BORE - 0.03 else 1.0
        s = max(0.35, min(1.0, (0.72 + n * 0.45 + rub * 0.35) * under))
        layer.data[i].color = (s, s, s, 1)
    ob = bpy.data.objects.new(name, me)
    ob.location = pivot
    scene.collection.objects.link(ob)
    return ob


R0, RI = 0.043, 0.038
ys = [-0.24 + 0.68 * k / 34 for k in range(35)]
pieces = [
    lathe([(y, R0) for y in ys], 'olive'),
    lathe([(y, RI) for y in reversed(ys)], 'dark'),
    # muzzle ring, bands and the flared venturi at the back
    lathe([(0.415, R0), (0.417, 0.051), (0.448, 0.053), (0.452, 0.05), (0.452, 0.039), (0.42, RI)], 'steel'),
    lathe([(0.20, R0), (0.202, 0.047), (0.222, 0.047), (0.224, R0)], 'steel'),
    lathe([(-0.06, R0), (-0.058, 0.047), (-0.036, 0.047), (-0.034, R0)], 'steel'),
    lathe([(-0.205, R0), (-0.235, 0.046), (-0.285, 0.064), (-0.30, 0.071), (-0.303, 0.067), (-0.26, 0.05), (-0.235, RI)], 'steel'),
    # wooden heat guard round the front half
    lathe([(0.055, R0), (0.057, 0.0485)] + [(0.057 + 0.12 * k / 8, 0.0495) for k in range(9)] + [(0.179, 0.0485), (0.181, R0)], 'wood'),
    # grip, frame, trigger and guard
    block((0, -0.008, 0.0), (0.03, 0.042, 0.105), 'wood', turn=0.24, bevel=0.008),
    block((0, 0.012, 0.057), (0.028, 0.13, 0.022), 'steel'),
    block((0, 0.032, 0.036), (0.008, 0.008, 0.03), 'dark', turn=-0.25, bevel=0.002),
    loop([(0, 0.012, 0.045), (0, 0.022, 0.016), (0, 0.045, 0.010), (0, 0.066, 0.020), (0, 0.07, 0.048)], 0.003, 'steel'),
    # shoulder rest
    block((0, -0.15, 0.04), (0.034, 0.085, 0.05), 'dark', bevel=0.01),
    block((0, -0.15, 0.07), (0.022, 0.05, 0.03), 'steel'),
    # telescopic sight on two rings: objective bell in front, eyepiece behind, two turrets
    lathe([(-0.075, 0.0165), (-0.075, 0.021), (-0.04, 0.0215), (-0.03, 0.016), (-0.022, 0.0135), (0.105, 0.0135), (0.135, 0.022), (0.185, 0.0245), (0.19, 0.0245), (0.19, 0.0205)], 'dark', sides=24, axis=(0, SIGHT)),
    lathe([(-0.072, 0.0168), (-0.071, 0.0005)], 'glass', sides=24, axis=(0, SIGHT)),
    lathe([(0.184, 0.0208), (0.186, 0.012), (0.187, 0.0005)], 'glass', sides=24, axis=(0, SIGHT)),
    lathe([(-0.066, 0.0212), (-0.065, 0.0222), (-0.055, 0.0222), (-0.054, 0.0212)], 'steel', sides=24, axis=(0, SIGHT)),
    lathe([(-0.006, 0.0135), (-0.005, 0.0165), (0.009, 0.0165), (0.01, 0.0135)], 'steel', sides=20, axis=(0, SIGHT)),
    lathe([(0.074, 0.0135), (0.075, 0.0165), (0.089, 0.0165), (0.09, 0.0135)], 'steel', sides=20, axis=(0, SIGHT)),
    block((0, 0.002, BORE + 0.054), (0.014, 0.015, 0.03), 'steel', bevel=0.002),
    block((0, 0.082, BORE + 0.054), (0.014, 0.015, 0.03), 'steel', bevel=0.002),
    block((0, 0.042, BORE + 0.044), (0.02, 0.13, 0.008), 'steel', bevel=0.002),
    block((0, 0.042, SIGHT + 0.017), (0.014, 0.014, 0.014), 'steel', bevel=0.003),
    block((0.017, 0.042, SIGHT), (0.014, 0.014, 0.014), 'steel', bevel=0.003),
    # firing cable from the grip to the back
    loop([(0.03, -0.02, 0.062), (0.038, -0.07, 0.07), (0.044, -0.13, 0.088), (0.047, -0.2, 0.1)], 0.003, 'dark'),
]
# painted warning band
pieces.append(lathe([(0.372, R0 + 0.0004), (0.373, R0 + 0.001), (0.391, R0 + 0.001), (0.392, R0 + 0.0004)], 'red'))

rocket = [
    lathe([(0.50, 0.0005), (0.497, 0.006), (0.485, 0.012), (0.478, 0.0135)], 'brass'),
    lathe([(0.478, 0.0135), (0.462, 0.021), (0.442, 0.028), (0.42, 0.033), (0.395, 0.0355), (0.36, 0.0355), (0.345, 0.03), (0.335, 0.019)], 'olive'),
    lathe([(0.402, 0.0357), (0.401, 0.0362), (0.39, 0.0362), (0.389, 0.0357)], 'red'),
    lathe([(0.335, 0.019), (0.2, 0.018), (0.195, 0.012), (0.195, 0.0005)], 'steel', sides=16),
]
for k in range(4):
    fin = block((0, 0.22, 0.026), (0.002, 0.045, 0.018), 'steel', bevel=0.0006)
    bmesh.ops.rotate(fin[0], cent=(0, 0, 0), matrix=Matrix.Rotation(k * math.pi / 2, 3, 'Y'), verts=fin[0].verts)
    bmesh.ops.translate(fin[0], vec=(0, 0, BORE), verts=fin[0].verts)
    rocket.append(fin)

gun = bpy.data.objects.new('Gun', None)
scene.collection.objects.link(gun)
parts = [build('body', pieces), build('rocket', rocket, (0, 0.35, BORE))]
muzzle = bpy.data.objects.new('Muzzle', None)
muzzle.location = (0, 0.5, BORE)
scene.collection.objects.link(muzzle)
for ob in (*parts, muzzle):
    ob.parent = gun
print('TRIS', {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in parts})
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_animations=False,
                          export_vertex_color='ACTIVE', export_cameras=False, export_lights=False)
