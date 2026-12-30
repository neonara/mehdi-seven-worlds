"""
Studio renders of an exported weapon GLB, so that what is shown is what was written.

  blender -b --factory-startup --disable-autoexec --python render_weapon.py -- <weapon.glb> <out dir> <prefix> <handgun|rifle|source>

Writes <prefix>-3q.png, <prefix>-side.png, <prefix>-top.png, <prefix>-exploded.png (parts pulled apart along
their travel axes), <prefix>-magout.png (magazine dropped, slide/bolt cycled back) and <prefix>-rear.png.
Offsets are given in glTF axes (muzzle -Z, up +Y, right +X) and converted to Blender's Z-up.
"""
import math
import os
import sys

import bpy
from mathutils import Vector

SRC, OUT, PREFIX, KIND = sys.argv[sys.argv.index('--') + 1:][:4]
os.makedirs(OUT, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
if SRC.endswith('.gltf') or SRC.endswith('.glb'):
    bpy.ops.import_scene.gltf(filepath=SRC)
scene = bpy.context.scene


def gl(v):
    """glTF (x, y, z) -> Blender (x, -z, y)."""
    return Vector((v[0], -v[2], v[1]))


meshes = [o for o in scene.objects if o.type == 'MESH']
by_name = {o.name.split('.')[0]: o for o in scene.objects}
rest = {o: o.location.copy() for o in scene.objects}

EXPLODED = {
    'handgun': {'slide': (0, 0.045, 0.10), 'magazine': (0.06, -0.075, 0.0), 'trigger': (0, -0.02, -0.03),
                'hammer': (0, 0.03, 0.05)},
    'rifle': {'bolt': (0, 0.06, 0.16), 'magazine': (0, -0.09, -0.035), 'trigger': (0, -0.05, 0.0)},
    'bazooka': {'rocket': (0, 0, -0.3)},
    'source': {},
}[KIND]
MAGOUT = {
    'handgun': {'slide': (0, 0, 0.03), 'magazine': (0, -0.11, 0.0)},
    'rifle': {'bolt': (0, 0, 0.07), 'magazine': (0, -0.20, -0.03)},
    'bazooka': {'rocket': (0, 0, -0.3)},
    'source': {},
}[KIND]


def apply(offsets):
    for o, p in rest.items():
        o.location = p
    for name, off in offsets.items():
        ob = by_name.get(name)
        if ob is not None:
            # node offsets are in the parent's (Gun) frame; the importer keeps that as local axes of the root
            ob.location = rest[ob] + gl(off) if ob.parent is None else rest[ob] + ob.parent.matrix_world.to_3x3().inverted() @ gl(off)
    bpy.context.view_layer.update()


scene.render.engine = 'BLENDER_EEVEE'
scene.eevee.taa_render_samples = 48
scene.view_settings.view_transform = 'AgX'
scene.view_settings.exposure = 0.9
world = bpy.data.worlds.new('w')
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes['Background']
bg.inputs['Color'].default_value = (0.035, 0.042, 0.06, 1)
bg.inputs['Strength'].default_value = 1.0


def light(name, kind, at, energy, color=(1, 1, 1), size=1.0, aim=(0, 0, 0)):
    data = bpy.data.lights.new(name, kind)
    data.energy, data.color = energy, color
    if kind == 'AREA':
        data.size = size
    obj = bpy.data.objects.new(name, data)
    obj.location = at
    obj.rotation_euler = (Vector(aim) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(obj)


light('key', 'AREA', (-0.9, -1.1, 1.2), 45, (1.0, 0.94, 0.86), 0.9)
light('fill', 'AREA', (1.1, -0.8, 0.5), 18, (0.70, 0.80, 1.0), 1.0)
light('rim', 'AREA', (0.6, 1.0, 1.1), 55, (0.60, 0.72, 1.0), 0.6)
light('top', 'AREA', (0.0, 0.0, 1.6), 20, (1, 1, 1), 1.2)

floor = bpy.data.meshes.new('floor')
floor.from_pydata([(-90, -90, -0.5), (90, -90, -0.5), (90, 90, -0.5), (-90, 90, -0.5)], [], [(0, 1, 2, 3)])
matte = bpy.data.materials.new('floor')
matte.use_nodes = True
matte.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.06, 0.065, 0.07, 1)
matte.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.9
floor.materials.append(matte)
floor_obj = bpy.data.objects.new('floor', floor)
scene.collection.objects.link(floor_obj)

camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
scene.collection.objects.link(camera)
scene.camera = camera


def bounds():
    lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
    for o in meshes:
        for c in o.bound_box:
            w = o.matrix_world @ Vector(c)
            lo = Vector(map(min, lo, w))
            hi = Vector(map(max, hi, w))
    return lo, hi


def shoot(name, direction, ortho=None, lens=85, w=1600, h=900, pad=1.12, up=(0, 0, 1)):
    """Frame every mesh corner: aim the camera along -direction, then fit the extent in camera space."""
    lo, hi = bounds()
    centre = (lo + hi) / 2
    d = Vector(direction).normalized()
    size = max((hi - lo).length, 0.01)
    camera.location = centre + d * size * 3
    camera.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    if up != (0, 0, 1):  # looking straight down: +Y (the muzzle) toward the top of the picture
        camera.rotation_euler = (0.0, 0.0, math.pi / 2)  # muzzle (+Y) to the right
    camera.data.sensor_width = 36
    scene.render.resolution_x, scene.render.resolution_y = w, h
    bpy.context.view_layer.update()
    corners = [o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
    inv = camera.matrix_world.inverted()
    cam = [inv @ c for c in corners]
    aspect = w / h
    if ortho:
        camera.data.type = 'ORTHO'
        xs, ys = [c.x for c in cam], [c.y for c in cam]
        camera.data.ortho_scale = max(max(xs) - min(xs), (max(ys) - min(ys)) * aspect) * pad
        shift = Vector(((max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2, 0))
        camera.location = camera.matrix_world @ shift
    else:
        camera.data.type = 'PERSP'
        camera.data.lens = lens
        half = 18 / lens  # tan of the horizontal half-angle on a 36 mm sensor
        back = max(max(abs(c.x) * pad / half, abs(c.y) * pad * aspect / half) + c.z for c in cam)
        camera.location = camera.location + d * back
    scene.render.filepath = os.path.join(OUT, f'{PREFIX}-{name}.png')
    bpy.ops.render.render(write_still=True)


# floor sits just under the lowest point
lo, hi = bounds()
floor_obj.location.z = lo.z - 0.01 + 0.5

# muzzle is +Y in Blender; the gun's right is +X. A viewer on the gun's right is at +X.
apply({})
shoot('side', (1, 0, 0.0), ortho=True)
shoot('3q', (0.75, -0.55, 0.42), lens=90)
shoot('top', (0, 0, 1), ortho=True, up=(0, 1, 0), h=700)
shoot('rear', (0.35, -1, 0.25), lens=80, w=1200, h=1200)
shoot('left', (-1, 0, 0.0), ortho=True)
apply(MAGOUT)
shoot('magout', (1, 0, 0.0), ortho=True)
apply(EXPLODED)
shoot('exploded', (0.75, -0.55, 0.42), lens=70, w=1800, h=1000)
print('rendered')
