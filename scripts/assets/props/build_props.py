"""PROTOTYPES, awaiting approval: the fuel canister, mechanical gear, bell rope and key fragment.

  blender -b --factory-startup --disable-autoexec --python scripts/assets/props/build_props.py -- \\
      game_media/trials/props

Writes one GLB each, studio stills and report.json there. Everything is made
here; the rust is the village's own CC0 texture (public/assets/textures/T_Rust_albedo),
and the other surfaces are painted by this script. Origins: canister, gear and
rope stand on y = 0; the fragment is centred on its middle.
"""
import json
import math
import os
import random
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

OUT = os.path.abspath(sys.argv[sys.argv.index('--') + 1])
RUST = os.path.abspath('public/assets/textures/T_Rust_albedo.webp')
os.makedirs(OUT, exist_ok=True)
random.seed(11)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
TAU = math.tau
SIZE = 512

# --- Textures -----------------------------------------------------------------


def noise(cell, seed, sx=1.0, sy=1.0):
    """Tiling value noise over the texture, features about `cell` pixels."""
    rng = np.random.default_rng(seed)
    nx, ny = max(1, round(SIZE * sx / cell)), max(1, round(SIZE * sy / cell))
    grid = rng.random((ny, nx))
    x = np.arange(SIZE) * nx / SIZE
    y = np.arange(SIZE) * ny / SIZE
    x0, y0 = x.astype(int), y.astype(int)
    fx, fy = x - x0, y - y0
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    x1, y1 = (x0 + 1) % nx, (y0 + 1) % ny
    top = grid[y0][:, x0] * (1 - fx) + grid[y0][:, x1] * fx
    bottom = grid[y1][:, x0] * (1 - fx) + grid[y1][:, x1] * fx
    return top * (1 - fy[:, None]) + bottom * fy[:, None]


def rust():
    source = bpy.data.images.load(RUST)
    buffer = np.empty(SIZE * SIZE * 4, np.float32)
    source.pixels.foreach_get(buffer)
    bpy.data.images.remove(source)
    return buffer.reshape(SIZE, SIZE, 4)[::-1, :, :3].astype(float)


def colour(c):
    return np.array(c, float) / 255


def mix(a, b, t):
    return a + (b - a) * np.clip(t, 0, 1)[..., None]


def picture(name, rgb):
    image = bpy.data.images.new(name, SIZE, SIZE, alpha=True)
    rgba = np.ones((SIZE, SIZE, 4), np.float32)
    rgba[..., :3] = np.clip(rgb[::-1], 0, 1)
    image.pixels.foreach_set(rgba.ravel())
    path = os.path.join(OUT, f'{name}.jpg')
    image.filepath_raw, image.file_format = path, 'JPEG'
    scene.render.image_settings.quality = 88
    image.save()
    bpy.data.images.remove(image)
    loaded = bpy.data.images.load(path)
    loaded.name = name
    return loaded


def material(name, image=None, color=(255, 255, 255), rough=0.6, metal=0.0, glow=None, strength=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (*(colour(color) ** 2.2), 1)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if image:
        node = mat.node_tree.nodes.new('ShaderNodeTexImage')
        node.image = image
        mat.node_tree.links.new(node.outputs['Color'], bsdf.inputs['Base Color'])
    if glow:
        bsdf.inputs['Emission Color'].default_value = (*(colour(glow) ** 2.2), 1)
        bsdf.inputs['Emission Strength'].default_value = strength
    return mat


def paint_red():
    """Old red paint on a can: faded, streaked, chipped through to rust."""
    paint = colour((122, 38, 30)) * (0.82 + noise(90, 1) * 0.3)[..., None]
    paint = mix(paint, colour((70, 24, 20)), (noise(24, 2, sy=0.12) - 0.55) * 2.2)
    chips = np.clip((noise(34, 3) * 0.6 + noise(9, 4) * 0.4 - 0.66) * 9, 0, 1)
    return mix(paint, rust() * colour((150, 112, 92)), chips)


def iron():
    """Rusted iron, rubbed bright in places."""
    base = rust() * colour((140, 118, 108))
    bright = colour((96, 92, 88)) * (0.8 + noise(5, 8, sy=0.2) * 0.4)[..., None]
    return mix(base, bright, (noise(60, 9) * 0.7 + noise(14, 10) * 0.3 - 0.58) * 5)


def hemp():
    """Three strands twisted: slanting stripes with fibres."""
    y, x = np.mgrid[0:SIZE, 0:SIZE] / SIZE
    strand = np.abs(np.sin((x * 3 + y * 8) * math.pi))
    rope = colour((140, 116, 82)) * (0.45 + 0.6 * strand ** 0.6)[..., None]
    return rope * (0.82 + noise(3, 12) * 0.36)[..., None]


def wool():
    """The sally: faded red and undyed wool in slanting bands, very fluffy."""
    y, x = np.mgrid[0:SIZE, 0:SIZE] / SIZE
    band = ((x * 2 + y * 3) % 1.0) < 0.5
    cloth = np.where(band[..., None], colour((128, 34, 34)), colour((178, 164, 134)))
    return cloth * (0.66 + noise(4, 13) * 0.45 + noise(24, 14) * 0.2)[..., None]


def brass():
    """Old brass: brown tarnish in the hollows, gold where hands have been."""
    base = colour((176, 136, 62)) * (0.85 + noise(40, 15) * 0.3)[..., None]
    base = mix(base, colour((74, 54, 30)), (noise(30, 16) * 0.6 + noise(8, 17) * 0.4 - 0.48) * 4)
    return mix(base, colour((232, 196, 112)), (noise(70, 18) - 0.66) * 4)


# --- Geometry -----------------------------------------------------------------


def box_uv(bm, scale):
    # Named, so that every part shares one layer: verify() would call its own something else.
    uv = bm.loops.layers.uv.get('UVMap') or bm.loops.layers.uv.new('UVMap')
    for face in bm.faces:
        n = face.normal
        axis = max(range(3), key=lambda i: abs(n[i]))
        a, b = [i for i in range(3) if i != axis]
        for loop in face.loops:
            loop[uv].uv = (loop.vert.co[a] * scale + axis * 0.31, loop.vert.co[b] * scale)


class Model:
    def __init__(self, name):
        self.name, self.bm, self.materials = name, bmesh.new(), []

    def slot(self, mat):
        if mat not in self.materials:
            self.materials.append(mat)
        return self.materials.index(mat)

    def add(self, part, mat, scale=3.0, smooth=False, uv=True):
        bmesh.ops.recalc_face_normals(part, faces=part.faces)
        part.normal_update()
        if uv:
            box_uv(part, scale)
        for face in part.faces:
            face.material_index, face.smooth = self.slot(mat), smooth
        data = bpy.data.meshes.new('part')
        part.to_mesh(data)
        part.free()
        self.bm.from_mesh(data)
        bpy.data.meshes.remove(data)

    def done(self):
        data = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(data)
        assert len(data.uv_layers) == 1, f'{self.name}: {[layer.name for layer in data.uv_layers]}'
        for mat in self.materials:
            data.materials.append(mat)
        obj = bpy.data.objects.new(self.name, data)
        scene.collection.objects.link(obj)
        return obj


def box(at, size, bevel=0.0, turn=None, segments=2):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    if bevel:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=segments, profile=0.5, affect='EDGES')
    bmesh.ops.transform(bm, matrix=Matrix.Translation(at) @ (turn or Matrix.Identity(4)), verts=bm.verts)
    return bm


def turned(profile, sides, at=(0, 0, 0), turn=None, uv_u=1.0, uv_v=4.0, twist=0.0, lobes=0.0, caps=True):
    """Rings of (height, radius) about Z, with its own wrapped UVs."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    rings = [[bm.verts.new((r * (1 + lobes * (k % 2)) * math.cos(k / sides * TAU + twist * i),
                            r * (1 + lobes * (k % 2)) * math.sin(k / sides * TAU + twist * i), z))
              for k in range(sides)] for i, (z, r) in enumerate(profile)]
    for i, (a, b) in enumerate(zip(rings, rings[1:])):
        for k in range(sides):
            face = bm.faces.new((a[k], a[(k + 1) % sides], b[(k + 1) % sides], b[k]))
            for loop, (du, dv) in zip(face.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
                loop[uv].uv = ((k + du) / sides * uv_u, profile[i + dv][0] * uv_v)
    if caps:
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])
    bmesh.ops.transform(bm, matrix=Matrix.Translation(at) @ (turn or Matrix.Identity(4)), verts=bm.verts)
    return bm


def ring(radius, thick, segments, sides, at=(0, 0, 0), turn=None, sweep=TAU, start=0.0):
    """A torus, or part of one, in the XZ plane."""
    bm = bmesh.new()
    closed = sweep >= TAU - 1e-6
    count = segments if closed else segments + 1
    rings = []
    for i in range(count):
        a = start + sweep * i / segments
        centre = Vector((math.cos(a), 0, math.sin(a))) * radius
        out = centre.normalized()
        rings.append([bm.verts.new(centre + (out * math.cos(k / sides * TAU) + Vector((0, 1, 0)) * math.sin(k / sides * TAU)) * thick)
                      for k in range(sides)])
    for i in range(segments):
        a, b = rings[i], rings[(i + 1) % count]
        for k in range(sides):
            bm.faces.new((a[k], a[(k + 1) % sides], b[(k + 1) % sides], b[k]))
    if not closed:
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])
    bmesh.ops.transform(bm, matrix=Matrix.Translation(at) @ (turn or Matrix.Identity(4)), verts=bm.verts)
    return bm


ry = lambda a: Matrix.Rotation(a, 4, 'Y')
rx = lambda a: Matrix.Rotation(a, 4, 'X')

# --- The fuel canister: a 20 litre jerrycan ------------------------------------
red = material('can_paint', picture('can_paint', paint_red()), rough=0.45, metal=0.35)
dark = material('can_iron', picture('prop_iron', iron()), rough=0.55, metal=0.6)
W, D, H = 0.33, 0.16, 0.42
can = Model('Canister')
can.add(box((0, 0, H / 2), (W, D, H), bevel=0.028), red, scale=2.2, smooth=True)
for side in (-1, 1):  # the pressed cross on each face
    for angle in (-0.93, 0.93):
        can.add(box((0, side * (D / 2 + 0.001), H * 0.45), (0.34, 0.012, 0.026), bevel=0.005, turn=ry(angle), segments=1), red, scale=2.2)
    can.add(box((0, side * (D / 2 + 0.001), H * 0.45), (0.075, 0.016, 0.075), bevel=0.006, segments=1), red, scale=2.2)
can.add(box((0, 0, 0.004), (W + 0.006, 0.02, 0.012), bevel=0.003, segments=1), dark)  # welded seam
can.add(box((0, 0, H + 0.001), (W * 0.9, 0.014, 0.008)), dark)
for y in (-0.045, 0.0, 0.045):  # three carrying bars
    can.add(box((-0.03, y, H + 0.052), (0.17, 0.016, 0.016), bevel=0.006, segments=1), red)
    for x in (-0.108, 0.048):
        can.add(box((x, y, H + 0.024), (0.016, 0.016, 0.052), bevel=0.004, segments=1), red)
can.add(turned([(0, 0.036), (0.035, 0.034), (0.036, 0.042), (0.058, 0.042), (0.062, 0.03)], 14,
               at=(0.115, 0, H - 0.004), turn=ry(0.32)), dark, uv=False)
can.add(box((0.14, 0, H + 0.066), (0.05, 0.018, 0.008), turn=ry(0.32)), dark)

# --- The gear -------------------------------------------------------------------
# Darker and duller than the can's fittings: on a lit stone wall, bright iron washes out.
gear_iron = material('gear_iron', picture('gear_iron', iron() * 0.5), rough=0.78, metal=0.4)
TEETH, TIP, ROOT, INNER, THICK = 18, 0.19, 0.16, 0.118, 0.05
CENTRE = Vector((0, 0, TIP))


def toothed_rim():
    bm = bmesh.new()
    outline = []
    for i in range(TEETH):
        a = i / TEETH * TAU
        step = TAU / TEETH
        outline += [(a, ROOT), (a + step * 0.16, TIP), (a + step * 0.46, TIP), (a + step * 0.62, ROOT)]
    layers = {}
    for y in (-THICK / 2, THICK / 2):
        layers[y] = ([bm.verts.new(CENTRE + Vector((math.cos(a) * r, y, math.sin(a) * r))) for a, r in outline],
                     [bm.verts.new(CENTRE + Vector((math.cos(a) * INNER, y, math.sin(a) * INNER))) for a, _ in outline])
    (front_out, front_in), (back_out, back_in) = layers[-THICK / 2], layers[THICK / 2]
    n = len(outline)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((front_out[i], front_out[j], front_in[j], front_in[i]))
        bm.faces.new((back_out[j], back_out[i], back_in[i], back_in[j]))
        bm.faces.new((back_out[i], back_out[j], front_out[j], front_out[i]))
        bm.faces.new((front_in[i], front_in[j], back_in[j], back_in[i]))
    return bm


gear = Model('Gear')
gear.add(toothed_rim(), gear_iron, scale=3.5)
gear.add(turned([(-0.038, 0.03), (-0.036, 0.047), (0.036, 0.047), (0.038, 0.03)], 20, at=CENTRE, turn=rx(math.pi / 2), caps=False), gear_iron, scale=4)
gear.add(turned([(-0.038, 0.02), (0.038, 0.02)], 12, at=CENTRE, turn=rx(math.pi / 2), caps=False), gear_iron, scale=4)
for y in (-0.038, 0.038):  # the hub's faces, round its bore
    gear.add(ring(0.025, 0.006, 20, 6, at=CENTRE + Vector((0, y, 0))), gear_iron, scale=4)
for i in range(5):
    a = i / 5 * TAU + math.pi / 2
    mid = CENTRE + Vector((math.cos(a), 0, math.sin(a))) * 0.082
    gear.add(box(mid, (0.08, 0.024, 0.03), bevel=0.006, turn=ry(-a), segments=1), gear_iron, scale=4)

# --- The bell rope --------------------------------------------------------------
rope_mat = material('rope_hemp', picture('rope_hemp', hemp()), rough=0.95)
sally_mat = material('rope_sally', picture('rope_sally', wool()), rough=1.0)
timber = material('rope_timber', color=(62, 46, 34), rough=0.9)
TOP = 4.2
rope = Model('BellRope')
steps = 56
rope.add(turned([(0.62 + (TOP - 0.62) * i / steps, 0.016) for i in range(steps + 1)], 8, uv_u=1, uv_v=2.6, twist=0.42, lobes=0.22), rope_mat, uv=False, smooth=True)
rope.add(turned([(1.28, 0.018), (1.31, 0.036), (1.36, 0.043), (1.50, 0.040), (1.66, 0.046), (1.80, 0.040), (1.86, 0.030), (1.90, 0.018)],
                12, uv_u=1, uv_v=2.2, lobes=0.07), sally_mat, uv=False, smooth=True)
# The end is doubled back into a loop and whipped.
rope.add(ring(0.085, 0.014, 20, 6, at=(0, 0, 0.54)), rope_mat, scale=6, smooth=True)
rope.add(turned([(0.60, 0.02), (0.605, 0.03), (0.70, 0.028), (0.705, 0.017)], 10, uv_v=6), rope_mat, uv=False)
# A wheel in a timber bracket, where it goes up into the tower.
rope.add(ring(0.085, 0.022, 18, 8, at=(-0.085, 0, TOP)), dark, scale=5, smooth=True)
for y in (-0.045, 0.045):
    rope.add(box((-0.085, y, TOP), (0.05, 0.016, 0.05)), dark)
    rope.add(box((-0.2, y, TOP + 0.02), (0.28, 0.03, 0.08), bevel=0.008, segments=1), timber)

# --- The key fragment: the bow of a great key, snapped from its shank -----------
gold = material('fragment_brass', picture('fragment_brass', brass()), rough=0.36, metal=0.75, glow=(255, 190, 96), strength=0.16)
ember = material('fragment_mark', color=(255, 214, 140), rough=0.4, glow=(255, 196, 110), strength=2.2)
key = Model('KeyFragment')
key.add(ring(0.055, 0.011, 30, 8, at=(0, 0, 0.03)), gold, scale=7, smooth=True)
key.add(ring(0.032, 0.0055, 24, 6, at=(0, 0, 0.03)), gold, scale=7, smooth=True)
for a in (math.pi / 2, math.pi / 2 + 1.9, math.pi / 2 - 1.9):  # three lobes
    at = Vector((math.cos(a) * 0.074, 0, 0.03 + math.sin(a) * 0.074))
    key.add(ring(0.017, 0.007, 14, 6, at=at), gold, scale=8, smooth=True)
for a in (0.0, math.pi / 2, math.pi, math.pi * 1.5):
    key.add(box((math.cos(a) * 0.043, 0, 0.03 + math.sin(a) * 0.043), (0.024, 0.009, 0.007), bevel=0.0025, turn=ry(-a), segments=1), gold, scale=8)
key.add(turned([(-0.05, 0.0085), (-0.042, 0.015), (-0.034, 0.0105), (-0.025, 0.0095)], 12, caps=False), gold, scale=8, smooth=True)
stem = turned([(-0.108, 0.0095), (-0.05, 0.0085)], 12)
for v in stem.verts:  # snapped: the break is ragged and slanting
    if v.co.z < -0.1:
        v.co.z += v.co.x * 1.4 + random.uniform(-0.009, 0.011)
key.add(stem, gold, scale=8)
# One mark of seven.
key.add(turned([(-0.008, 0.008), (0.008, 0.008)], 10, at=(0, 0, 0.03), turn=rx(math.pi / 2)), ember, scale=8)

objects = [m.done() for m in (can, gear, rope, key)]

report = {}
for obj in objects:
    for o in scene.objects:
        o.select_set(o == obj)
    path = os.path.join(OUT, f'{obj.name}.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True,
                              export_animations=False, export_image_format='AUTO')
    corners = [Vector(c) for c in obj.bound_box]
    report[obj.name] = {
        'triangles': sum(len(p.vertices) - 2 for p in obj.data.polygons),
        'bytes': os.path.getsize(path),
        'size_m': [round(max(c[i] for c in corners) - min(c[i] for c in corners), 3) for i in range(3)],
    }
with open(os.path.join(OUT, 'report.json'), 'w') as fh:
    json.dump(report, fh, indent=1)
print('PROPS', json.dumps(report))

# --- Studio stills --------------------------------------------------------------
scene.render.engine = 'BLENDER_EEVEE'
scene.eevee.taa_render_samples = 48
scene.view_settings.view_transform = 'Standard'
scene.render.resolution_x, scene.render.resolution_y = 640, 640
world = bpy.data.worlds.new('w')
scene.world = world
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.12, 0.13, 0.15, 1)
camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
scene.collection.objects.link(camera)
scene.camera = camera
camera.data.lens = 85
lights = []
for name, at, energy, tint in (('key', (1.2, -1.4, 1.4), 45, (1.0, 0.92, 0.82)), ('fill', (-1.6, -0.6, 0.5), 16, (0.8, 0.86, 1.0)),
                               ('rim', (-0.4, 1.4, 1.2), 30, (0.75, 0.83, 1.0))):
    data = bpy.data.lights.new(name, 'AREA')
    data.energy, data.color, data.size = energy, tint, 0.8
    light = bpy.data.objects.new(name, data)
    scene.collection.objects.link(light)
    lights.append((light, Vector(at)))
for obj in objects:
    for other in objects:
        other.hide_render = other != obj
    corners = [Vector(c) for c in obj.bound_box]
    low = Vector(tuple(min(c[i] for c in corners) for i in range(3)))
    high = Vector(tuple(max(c[i] for c in corners) for i in range(3)))
    centre = (low + high) / 2
    if obj.name == 'BellRope':
        centre = Vector((0, 0, 1.2))  # the part a hand reaches
        extent = 1.7
    else:
        extent = max(high - low)
    for light, offset in lights:
        light.location = centre + offset
        light.rotation_euler = (-offset).to_track_quat('-Z', 'Y').to_euler()
    way = Vector((0.55, -1.0, 0.38)).normalized()
    camera.location = centre + way * extent * 3.4
    camera.rotation_euler = (-way).to_track_quat('-Z', 'Y').to_euler()
    scene.render.filepath = os.path.join(OUT, f'studio-{obj.name}.png')
    bpy.ops.render.render(write_still=True)
