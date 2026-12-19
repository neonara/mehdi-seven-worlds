"""
rifle.glb: an original selective-fire assault rifle, modelled from nothing for this game. Not copied from any product,
CAD file or downloaded asset; the marks painted on it are invented stencils, not real trademarks. No third-party licence.

  blender -b --factory-startup --disable-autoexec --python scripts/assets/weapons/build_rifle.py -- \\
      public/assets/weapons/rifle.glb [review dir for the texture atlas]

Blender axes while modelling: X = the gun's right, Y = toward the muzzle, Z = up. The glTF exporter turns that into the
game's convention (muzzle -Z, up +Y, right +X). Origin = the middle of the pistol grip. Metres.

Parts (each a direct child of `Gun`): body (every fixed part), bolt (carrier + charging handle, travels back = +Z),
magazine (curved, drops down/forward), trigger (turns about X at its pin); empties Muzzle, Eject, HandGuard.

Everything is built from bmesh primitives (extruded side profiles, lathes, sweeps), bevelled, with a few boolean cuts
(ejection port, charging slot, magwell, handguard vents, stock windows, flash-hider slots). One texture atlas is
unwrapped with Smart UV Project and painted procedurally from the position of every texel (the same way the arms are
painted): worn gunmetal and olive/black polymer, edge wear from distance to bevelled edges, ambient occlusion from ray
casts, scratches along the barrel, rust, mud, stencil marks. Base colour and a packed occlusion/roughness/metal map,
both 1024 JPEG.
"""
import math
import os
import sys
import tempfile

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector, bvhtree, kdtree

ARGS = sys.argv[sys.argv.index('--') + 1:]
OUT = ARGS[0]
REVIEW = ARGS[1] if len(ARGS) > 1 else None
SIZE = 1024
QUICK = os.environ.get('RIFLE_QUICK') == '1'  # geometry only, flat colours

X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))
AX = 0.0925  # bore axis height above the grip centre
PID = {'receiver': 0, 'barrel': 1, 'olive': 2, 'black': 3, 'bolt': 4, 'sight': 5}

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


# ---------------------------------------------------------------- primitives ------------------------------------------
class Part:
    """A bmesh made of primitives that share one material class."""

    def __init__(self, name, kind):
        self.name, self.pid = name, PID[kind]
        self.bm = bmesh.new()

    def add(self, other):
        bmesh.ops.recalc_face_normals(other, faces=other.faces)
        vmap = {v: self.bm.verts.new(v.co) for v in other.verts}
        for f in other.faces:
            self.bm.faces.new([vmap[v] for v in f.verts])
        other.free()
        return self

    def to_object(self, location=(0, 0, 0)):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        me = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(me)
        self.bm.free()
        ob = bpy.data.objects.new(self.name, me)
        scene.collection.objects.link(ob)
        ob.location = location
        ob['pid'] = self.pid
        return ob


def bevel(bm, width, segments=1, min_angle=0.5):
    edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0.0) > min_angle]
    if edges and width > 0:
        bmesh.ops.bevel(bm, geom=edges, offset=width, offset_type='OFFSET', segments=segments, profile=0.5,
                        affect='EDGES')
    return bm


def prism(profile, x0, x1, width=0.0015, segments=1):
    """A side profile [(y, z), ...] extruded across x from x0 to x1."""
    bm = bmesh.new()
    face = bm.faces.new([bm.verts.new((x0, y, z)) for y, z in profile])
    moved = bmesh.ops.extrude_face_region(bm, geom=[face])
    bmesh.ops.translate(bm, verts=[v for v in moved['geom'] if isinstance(v, bmesh.types.BMVert)],
                        vec=(x1 - x0, 0, 0))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bevel(bm, width, segments)


def box(centre, size, width=0.0012, segments=1, rot=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    m = Matrix.Translation(centre)
    if rot is not None:
        m = m @ rot.to_4x4()
    m = m @ Matrix.Diagonal((size[0], size[1], size[2], 1))
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    return bevel(bm, width, segments)


def sweep(path, sections, ref=X, caps=True):
    """Rings of (a, b) points swept along a 3D path; a runs along `ref`, b along the path normal."""
    bm = bmesh.new()
    rings = []
    n = len(path)
    for i, p in enumerate(path):
        t = (path[min(i + 1, n - 1)] - path[max(i - 1, 0)]).normalized()
        a = (ref - t * ref.dot(t)).normalized()
        b = t.cross(a)
        rings.append([bm.verts.new(p + a * u + b * v) for u, v in sections[i]])
    k = len(rings[0])
    for r0, r1 in zip(rings, rings[1:]):
        for j in range(k):
            bm.faces.new((r0[j], r0[(j + 1) % k], r1[(j + 1) % k], r1[j]))
    if caps:
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def circle(r, sides, squash=1.0):
    return [(r * math.cos(k / sides * math.tau), r * squash * math.sin(k / sides * math.tau)) for k in range(sides)]


def cylinder(p0, p1, r, sides=12, r1=None, bevel_w=0.0):
    p0, p1 = Vector(p0), Vector(p1)
    ref = X if abs((p1 - p0).normalized().dot(X)) < 0.9 else Y
    bm = sweep([p0, p1], [circle(r, sides), circle(r if r1 is None else r1, sides)], ref=ref)
    return bevel(bm, bevel_w) if bevel_w else bm


def lathe(profile, centre=(0.0, AX), sides=16, closed=False, y_axis=True):
    """A shape turned about a line parallel to Y through (x, z) = centre: (y, radius) pairs."""
    bm = bmesh.new()
    cx, cz = centre
    rings = [[bm.verts.new((cx + r * math.cos(k / sides * math.tau), y, cz + r * math.sin(k / sides * math.tau)))
              for k in range(sides)] for y, r in profile]
    pairs = list(zip(rings, rings[1:])) + ([(rings[-1], rings[0])] if closed else [])
    for r0, r1 in pairs:
        for k in range(sides):
            f = (k + 1) % sides
            if r0[k].co != r1[k].co or r0[f].co != r1[f].co:
                try:
                    bm.faces.new((r0[k], r0[f], r1[f], r1[k]))
                except ValueError:
                    pass
    if not closed:
        for ring in (rings[0], rings[-1]):
            if len({v.co.y for v in ring}) == 1 and profile[0][1] > 0 and profile[-1][1] > 0:
                bm.faces.new(ring)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def cut(ob, cutters):
    """Boolean-subtract the cutter bmeshes from ob."""
    objs = []
    for i, bm in enumerate(cutters):
        me = bpy.data.meshes.new('cut')
        bm.to_mesh(me)
        bm.free()
        c = bpy.data.objects.new('cut', me)
        scene.collection.objects.link(c)
        objs.append(c)
    for o in bpy.data.objects:
        o.select_set(False)
    bpy.context.view_layer.objects.active = objs[0]
    for o in objs:
        o.select_set(True)
    if len(objs) > 1:
        bpy.ops.object.join()
    cutter = bpy.context.view_layer.objects.active
    mod = ob.modifiers.new('cut', 'BOOLEAN')
    mod.operation, mod.operand_type, mod.object, mod.solver = 'DIFFERENCE', 'OBJECT', cutter, 'EXACT'
    mod.use_self = True
    for o in bpy.data.objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(cutter)
    return ob


def raw_box(centre, size, rot=None):
    return box(centre, size, width=0, rot=rot)


# ---------------------------------------------------------------- the rifle ------------------------------------------
PARTS = []  # (object, group) with group in body / bolt / magazine / trigger


def done(part, group='body', cutters=None):
    ob = part.to_object()
    if cutters:
        cut(ob, cutters)
    PARTS.append((ob, group, part.pid))
    return ob


# Receiver: a lower and an upper half with a groove between, a wider front block, a cover rib, a rear plate.
rec = Part('receiver', 'receiver')
rec.add(prism([(-0.172, 0.050), (-0.172, 0.0785), (0.206, 0.0785), (0.206, 0.044), (-0.166, 0.044)],
              -0.0205, 0.0205, 0.0030, 2))
rec.add(prism([(-0.172, 0.0745), (-0.172, 0.1000), (-0.152, 0.1110), (0.206, 0.1110), (0.206, 0.0745)],
              -0.0188, 0.0188, 0.0045, 3))
rec.add(prism([(0.150, 0.064), (0.150, 0.107), (0.206, 0.107), (0.206, 0.064)], -0.0226, 0.0226, 0.0022, 2))
rec.add(prism([(-0.138, 0.1098), (0.138, 0.1098), (0.138, 0.1136), (-0.138, 0.1136)], -0.0120, 0.0120, 0.0014, 1))
rec.add(prism([(-0.188, 0.062), (-0.188, 0.098), (-0.170, 0.101), (-0.170, 0.060)], -0.0180, 0.0180, 0.0020, 2))
# Magwell, flared a little at the bottom.
rec.add(prism([(0.067, 0.058), (0.067, 0.010), (0.075, -0.004), (0.127, -0.004), (0.135, 0.006), (0.135, 0.058)],
              -0.0168, 0.0168, 0.0026, 2))
port = [raw_box((0.0225, -0.034, 0.0905), (0.0300, 0.0740, 0.0250)),   # ejection port, right wall
        raw_box((-0.0225, -0.056, 0.0885), (0.0100, 0.1200, 0.0065)),  # charging-handle slot, left wall
        raw_box((0.0, 0.1005, 0.0), (0.0285, 0.0585, 0.0560))]         # the magazine's pocket, open at the bottom
for sx in (-1, 1):
    for y0_, y1_ in ((-0.152, -0.092), (-0.004, 0.058)):
        rec.add(prism([(y0_, 0.0500), (y1_, 0.0500), (y1_, 0.0735), (y0_, 0.0735)], sx * 0.0205, sx * 0.0214, 0.0007, 1))
        for yy in (y0_ + 0.004, y1_ - 0.004):
            for zz in (0.0545, 0.0690):
                rec.add(cylinder((sx * 0.0212, yy, zz), (sx * 0.0222, yy, zz), 0.0020, 8))
done(rec, cutters=port)

# Pistol grip, with a screw at its foot.
grip = Part('grip', 'olive')
grip.add(prism([(0.031, 0.054), (0.027, 0.030), (0.021, 0.005), (0.014, -0.022), (0.005, -0.050), (-0.004, -0.075),
                (-0.010, -0.088), (-0.050, -0.088), (-0.046, -0.060), (-0.038, -0.030), (-0.027, -0.003),
                (-0.018, 0.022), (-0.011, 0.040), (-0.009, 0.054)], -0.0166, 0.0166, 0.0050, 3))
grip.add(cylinder((0.0, -0.022, -0.0915), (0.0, -0.022, -0.0875), 0.0040, 8))
done(grip)

# Trigger guard (a strap) and the controls.
guard = Part('guard', 'receiver')
path = [Vector((0, y, z)) for y, z in [(0.0710, 0.002), (0.0705, -0.018), (0.0660, -0.030), (0.0550, -0.0375),
                                      (0.0400, -0.0390), (0.0270, -0.0340), (0.0180, -0.0240), (0.0135, -0.0120)]]
guard.add(bevel(sweep(path, [[(-0.0062, -0.0046), (0.0062, -0.0046), (0.0062, 0.0046), (-0.0062, 0.0046)]] * len(path)), 0.0008, 1))
guard.add(prism([(0.012, 0.0), (0.030, 0.0), (0.030, 0.050), (0.012, 0.050)], -0.0125, 0.0125, 0.0014, 1))
done(guard)

small = Part('controls', 'receiver')
small.add(prism([(-0.0300, 0.0590), (-0.0300, 0.0650), (-0.0280, 0.0675), (-0.0020, 0.0620), (-0.0020, 0.0585)],
                -0.0258, -0.0203, 0.0012, 1))  # selector lever
small.add(cylinder((-0.0198, -0.026, 0.0615), (-0.0262, -0.026, 0.0615), 0.0058, 14))
small.add(box((-0.0222, 0.062, 0.058), (0.0034, 0.020, 0.0075), 0.0008))    # bolt hold-open lever, left
small.add(box((0.0192, 0.064, 0.026), (0.0042, 0.0075, 0.0200), 0.0010))    # magazine catch, right
for yy, zz in ((-0.140, 0.064), (-0.012, 0.0545)):  # takedown and pivot pins
    small.add(cylinder((-0.0235, yy, zz), (0.0235, yy, zz), 0.0030, 10))
    small.add(cylinder((-0.0238, yy, zz), (-0.0207, yy, zz), 0.0046, 12))
    small.add(cylinder((0.0238, yy, zz), (0.0207, yy, zz), 0.0046, 12))
done(small)

# Handguard: a hollow tube with vents, collars, a short top rail, a gas tube inside.
hg = Part('handguard', 'black')
hg.add(lathe([(0.2000, 0.0215), (0.2000, 0.0285), (0.2085, 0.0285), (0.2085, 0.0252), (0.3450, 0.0252),
              (0.3450, 0.0275), (0.3580, 0.0275), (0.3580, 0.0108), (0.3450, 0.0108), (0.3450, 0.0215)],
             sides=16, closed=True))
vents = []
for k in range(6):
    yy = 0.226 + k * 0.0215
    for ang in (32, -32):
        vents.append(raw_box((0, yy, AX), (0.080, 0.0150, 0.0046), rot=Matrix.Rotation(math.radians(ang), 3, 'Y')))
done(hg, cutters=vents)

rail = Part('rail', 'receiver')
rail.add(prism([(0.205, 0.1160), (0.312, 0.1160), (0.312, 0.1200), (0.205, 0.1200)], -0.0115, 0.0115, 0.0008, 1))
for k in range(9):
    yy = 0.2105 + k * 0.0112
    rail.add(box((0, yy, 0.1222), (0.0106 * 2, 0.0066, 0.0044), 0.0004))
rail.add(cylinder((0, 0.205, 0.0925 + 0.0125), (0, 0.352, 0.0925 + 0.0125), 0.0062, 8))
done(rail)

# Barrel with gas block, flash hider with its slots.
barrel = Part('barrel', 'barrel')
barrel.add(lathe([(0.190, 0.0105), (0.351, 0.0105), (0.351, 0.0158), (0.380, 0.0158), (0.380, 0.0108), (0.405, 0.0108),
                  (0.405, 0.0095)], sides=16))
barrel.add(cylinder((0, 0.366, AX - 0.0150), (0, 0.366, AX - 0.0215), 0.0030, 8))  # sling stud
done(barrel)

hider = Part('hider', 'barrel')
hider.add(lathe([(0.4040, 0.0066), (0.4040, 0.0135), (0.4110, 0.0152), (0.4380, 0.0152), (0.4470, 0.0125),
                 (0.4540, 0.0122), (0.4540, 0.0066)], sides=16, closed=True))
slots = [raw_box((0, 0.4290, AX), (0.060, 0.0230, 0.0034), rot=Matrix.Rotation(math.radians(a), 3, 'Y'))
         for a in (0, 60, 120)]
done(hider, cutters=slots)

# Sights: front post on a tower, rear aperture between two ears.
sights = Part('sights', 'sight')
sights.add(prism([(0.352, 0.100), (0.379, 0.100), (0.373, 0.1235), (0.358, 0.1235)], -0.0050, 0.0050, 0.0010, 1))
sights.add(prism([(0.358, 0.1235), (0.373, 0.1235), (0.3715, 0.1310), (0.3600, 0.1310)], -0.0016, 0.0016, 0.0004, 1))
for sx in (-1, 1):
    sights.add(prism([(0.355, 0.1220), (0.376, 0.1220), (0.373, 0.1280), (0.357, 0.1280)],
                     sx * 0.0066 - 0.0011, sx * 0.0066 + 0.0011, 0.0004, 1))
    sights.add(prism([(0.108, 0.1130), (0.134, 0.1130), (0.128, 0.1335), (0.114, 0.1335)],
                     sx * 0.0086 - 0.0016, sx * 0.0086 + 0.0016, 0.0006, 1))
sights.add(prism([(0.100, 0.1096), (0.142, 0.1096), (0.142, 0.1160), (0.100, 0.1160)], -0.0105, 0.0105, 0.0010, 1))
sights.add(lathe([(0.1190, 0.0034), (0.1190, 0.0076), (0.1230, 0.0076), (0.1230, 0.0034)], centre=(0.0, 0.1262),
                 sides=14, closed=True))
done(sights)

# Stock: buffer tube, a hollow skeleton body with a window, a ribbed rubber butt pad.
stock = Part('stock', 'olive')
stock.add(cylinder((0, -0.184, 0.0800), (0, -0.305, 0.0800), 0.0160, 14))
stock.add(prism([(-0.178, 0.104), (-0.300, 0.1085), (-0.376, 0.1100), (-0.376, 0.022), (-0.330, 0.034), (-0.250, 0.050),
                 (-0.178, 0.062)], -0.0175, 0.0175, 0.0050, 3))
window = prism([(-0.236, 0.068), (-0.246, 0.088), (-0.338, 0.094), (-0.350, 0.080), (-0.338, 0.060), (-0.250, 0.062)],
               -0.030, 0.030, 0.0, 1)
done(stock, cutters=[window])
pad = Part('pad', 'black')
pad.add(prism([(-0.378, 0.1130), (-0.378, 0.0190), (-0.397, 0.0140), (-0.395, 0.1120)], -0.0180, 0.0180, 0.0022, 2))
for k in range(7):
    zz = 0.0290 + k * 0.0125
    pad.add(box((0, -0.3965 + 0.00004 * k, zz), (0.0330, 0.0022, 0.0045), 0.0004))
done(pad)

# Bolt: carrier (visible through the ejection port) and charging handle on the left.
bolt = Part('bolt', 'bolt')
bolt.add(prism([(-0.080, 0.0660), (0.012, 0.0660), (0.012, 0.0905), (-0.006, 0.0905), (-0.006, 0.0980), (-0.080, 0.0980)],
               -0.0100, 0.0128, 0.0010, 1))
bolt.add(box((0.0128 - 0.002, -0.030, 0.0790), (0.0024, 0.034, 0.0068), 0.0006))   # raised rib on the carrier face
bolt.add(box((-0.0170, -0.032, 0.0875), (0.0160, 0.0120, 0.0050), 0.0008))           # stem through the slot
bolt.add(prism([(-0.052, 0.0790), (-0.012, 0.0790), (-0.010, 0.0960), (-0.050, 0.0960)], -0.0390, -0.0245, 0.0020, 2))
bolt.add(cylinder((-0.0345, -0.056, 0.0875), (-0.0345, -0.010, 0.0875), 0.0050, 12, bevel_w=0.0))
done(bolt, 'bolt')

# Trigger: a curved blade on its pin.
trig = Part('trigger', 'bolt')
tpath = [Vector((0, y, z)) for y, z in [(0.0455, 0.0380), (0.0450, 0.0200), (0.0455, 0.0020), (0.0480, -0.0120),
                                       (0.0520, -0.0220)]]
trig.add(sweep(tpath, [[(-0.0030, -0.0026), (0.0030, -0.0026), (0.0030, 0.0026), (-0.0030, 0.0026)]] * len(tpath)))
trig.add(cylinder((-0.0120, 0.0455, 0.0375), (0.0120, 0.0455, 0.0375), 0.0030, 8))
done(trig, 'trigger')

# Magazine: a curved box on an arc, ribbed at five places, with a base plate.
R_MAG, L_MAG, Y0, Z0 = 0.26, 0.222, 0.1000, 0.0580
stations = []
s = 0.0
rib_at = [0.020, 0.036, 0.052, 0.068, 0.100, 0.134, 0.168, 0.202]
samples = []
steps = 70
for i in range(steps + 1):
    s = L_MAG * i / steps
    bump = 0.0
    for r in rib_at:
        d = abs(s - r)
        if d < 0.0034:
            bump = max(bump, 0.00075 * (1 if d < 0.0016 else (0.0034 - d) / 0.0018))
    samples.append((s, bump))
mag_path, mag_sections = [], []
for s, bump in samples:
    th = s / R_MAG
    mag_path.append(Vector((0, Y0 + R_MAG * (1 - math.cos(th)), Z0 - R_MAG * math.sin(th))))
    grow = s / L_MAG
    hw, hd = 0.0123 + 0.0003 * grow + bump, 0.0200 + 0.0035 * grow + bump
    c = 0.0042
    mag_sections.append([(-hw + c, -hd), (hw - c, -hd), (hw, -hd + c), (hw, hd - c), (hw - c, hd), (-hw + c, hd),
                         (-hw, hd - c), (-hw, -hd + c)])
# keep only some stations (every second one is enough away from the ribs)
keep = [i for i, (s, b) in enumerate(samples) if b > 0 or i % 7 == 0 or i in (0, steps)]
mag = Part('magazine', 'black')
mag.add(sweep([mag_path[i] for i in keep], [mag_sections[i] for i in keep]))
# Base plate: a short, fatter stretch at the bottom of the same arc.
th = L_MAG / R_MAG
end = mag_path[-1]
tangent = (end - mag_path[-3]).normalized()
plate_path = [end - tangent * 0.002, end + tangent * 0.011]
hw, hd, c = 0.0126 + 0.0012, 0.0235 + 0.0028, 0.0040
plate = [(-hw + c, -hd), (hw - c, -hd), (hw, -hd + c), (hw, hd - c), (hw - c, hd), (-hw + c, hd), (-hw, hd - c),
         (-hw, -hd + c)]
mag.add(bevel(sweep(plate_path, [plate, plate]), 0.0012, 1))
mag_ob = done(mag, 'magazine')

# ------------------------------------------------------------- finishing ------------------------------------------------
SHARP = math.radians(27)


def tidy(ob):
    """Weld, orient, and set shading. Faces are smooth; an edge is hard when it turns more than 27 degrees, or when it
    joins a broad flat face to a narrow bevel strip (otherwise the flat face shades like a pillow)."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-6)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-6, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    broad = {}
    for f in bm.faces:
        perimeter = sum(e.calc_length() for e in f.edges)
        broad[f.index] = perimeter > 0 and 2 * f.calc_area() / perimeter > 0.0016
        f.smooth = True
    for e in bm.edges:
        if len(e.link_faces) != 2:
            continue
        angle = e.calc_face_angle(0.0)
        f0, f1 = e.link_faces
        flat_to_strip = broad[f0.index] != broad[f1.index]
        e.smooth = not (angle > SHARP or (flat_to_strip and angle > math.radians(5)))
    bm.to_mesh(ob.data)
    bm.free()


for ob, group, pid in PARTS:
    tidy(ob)
    me = ob.data
    attr = me.attributes.new('part', 'INT', 'FACE')
    attr.data.foreach_set('value', [pid] * len(me.polygons))

groups = {}
for ob, group, pid in PARTS:
    groups.setdefault(group, []).append(ob)


def join(objs, name):
    for o in bpy.data.objects:
        o.select_set(o in objs)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    ob.data.name = name
    return ob


body = join(groups['body'], 'body')
bolt_ob = groups['bolt'][0]
bolt_ob.name = 'bolt'
mag_ob.name = 'magazine'
trig_ob = groups['trigger'][0]
trig_ob.name = 'trigger'
for o, n in ((bolt_ob, 'bolt'), (mag_ob, 'magazine'), (trig_ob, 'trigger')):
    o.data.name = n


def tri_count(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


for o in (body, bolt_ob, mag_ob, trig_ob):
    print('RIFLE part', o.name, tri_count(o))
print('RIFLE total triangles', sum(tri_count(o) for o in (body, bolt_ob, mag_ob, trig_ob)))

# Pivots: bolt at the carrier's middle, magazine at its top, trigger at its pin.
for ob, pivot in ((bolt_ob, Vector((0.0, -0.034, 0.082))), (mag_ob, Vector((0.0, Y0, Z0))),
                  (trig_ob, Vector((0.0, 0.0455, 0.0375)))):
    ob.data.transform(Matrix.Translation(-pivot))
    ob.location = pivot

gun = bpy.data.objects.new('Gun', None)
scene.collection.objects.link(gun)
for ob in (body, bolt_ob, mag_ob, trig_ob):
    ob.parent = gun
for name, at in (('Muzzle', (0.0, 0.4545, AX)), ('Eject', (0.0225, -0.030, 0.083)),
                 ('HandGuard', (0.0, 0.275, AX - 0.0252 - 0.002))):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.01
    scene.collection.objects.link(e)
    e.parent = gun
    e.location = at

# ------------------------------------------------------------- textures -----------------------------------------------
GROUP_OBJECTS = [body, bolt_ob, mag_ob, trig_ob]
bpy.context.view_layer.update()


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def value_noise(points, cell, seed):
    """Smooth 0..1 noise over 3D points, with features about `cell` metres across."""
    grid = points / cell
    base = np.floor(grid).astype(np.int64)
    f = grid - base
    f = f * f * (3 - 2 * f)
    total = np.zeros(len(points))
    for corner in range(8):
        offset = np.array([(corner >> k) & 1 for k in range(3)])
        c = base + offset
        h = (c[:, 0] * 73856093) ^ (c[:, 1] * 19349663) ^ (c[:, 2] * 83492791) ^ (seed * 2654435761)
        h = (h ^ (h >> 13)) * 1274126177
        value = ((h ^ (h >> 16)) & 0xFFFF) / 0xFFFF
        weight = np.prod(np.where(offset == 1, f, 1 - f), axis=1)
        total += value * weight
    return total


def fbm(points, cell, seed):
    return 0.6 * value_noise(points, cell, seed) + 0.28 * value_noise(points, cell / 2.3, seed + 1) \
        + 0.12 * value_noise(points, cell / 5.1, seed + 2)


def unwrap(objs):
    """Smart UV Project on all parts at once (so they share one atlas), then copy the UVs back per part."""
    temps = []
    for o in objs:
        t = bpy.data.objects.new('t_' + o.name, o.data.copy())
        scene.collection.objects.link(t)
        temps.append(t)
    for o in bpy.data.objects:
        o.select_set(False)
    for t in temps:
        t.select_set(True)
    bpy.context.view_layer.objects.active = temps[0]
    bpy.ops.object.join()
    t = bpy.context.view_layer.objects.active
    t.data.uv_layers.new(name='UVMap')
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(58), island_margin=0.0035, area_weight=0.0, correct_aspect=True,
                             scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    uv = np.empty(len(t.data.loops) * 2)
    t.data.uv_layers[0].uv.foreach_get('vector', uv)
    start = 0
    for o in objs:
        n = len(o.data.loops)
        layer = o.data.uv_layers.new(name='UVMap')
        layer.uv.foreach_set('vector', uv[start * 2:(start + n) * 2])
        start += n
    bpy.data.objects.remove(t)
    print('UV extent', uv.reshape(-1, 2).min(0), uv.reshape(-1, 2).max(0))


def mesh_arrays(ob):
    me = ob.data
    me.calc_loop_triangles()
    mw = np.array(ob.matrix_world)
    co = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('co', co)
    world = co.reshape(-1, 3) @ mw[:3, :3].T + mw[:3, 3]
    nt = len(me.loop_triangles)
    verts = np.empty(nt * 3, np.int32)
    loops = np.empty(nt * 3, np.int32)
    poly = np.empty(nt, np.int32)
    me.loop_triangles.foreach_get('vertices', verts)
    me.loop_triangles.foreach_get('loops', loops)
    me.loop_triangles.foreach_get('polygon_index', poly)
    pid = np.empty(len(me.polygons), np.int32)
    me.attributes['part'].data.foreach_get('value', pid)
    uv = np.empty(len(me.loops) * 2)
    me.uv_layers[0].uv.foreach_get('vector', uv)
    return world, verts.reshape(-1, 3), loops.reshape(-1, 3), pid[poly], uv.reshape(-1, 2)


def rasterise(objs):
    """For every texel: where it is on the gun (world), which way it faces, which part it belongs to."""
    pos = np.zeros((SIZE, SIZE, 3))
    nrm = np.zeros((SIZE, SIZE, 3))
    part = np.full((SIZE, SIZE), -1, np.int32)
    owner = np.zeros((SIZE, SIZE), np.int32)
    filled = np.zeros((SIZE, SIZE), bool)
    for oi, ob in enumerate(objs):
        world, verts, loops, pids, uv = mesh_arrays(ob)
        for tv, tl, pid in zip(verts, loops, pids):
            p = world[tv]
            q = uv[tl] * SIZE
            x0, x1 = int(max(np.floor(q[:, 0].min() - 0.5), 0)), int(min(np.ceil(q[:, 0].max() + 0.5), SIZE - 1))
            y0, y1 = int(max(np.floor(q[:, 1].min() - 0.5), 0)), int(min(np.ceil(q[:, 1].max() + 0.5), SIZE - 1))
            den = (q[1, 1] - q[2, 1]) * (q[0, 0] - q[2, 0]) + (q[2, 0] - q[1, 0]) * (q[0, 1] - q[2, 1])
            if abs(den) < 1e-9:
                continue
            gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
            a = ((q[1, 1] - q[2, 1]) * (gx - q[2, 0]) + (q[2, 0] - q[1, 0]) * (gy - q[2, 1])) / den
            b = ((q[2, 1] - q[0, 1]) * (gx - q[2, 0]) + (q[0, 0] - q[2, 0]) * (gy - q[2, 1])) / den
            c = 1 - a - b
            inside = (a >= -0.02) & (b >= -0.02) & (c >= -0.02)
            if not inside.any():
                continue
            n = np.cross(p[1] - p[0], p[2] - p[0])
            length = np.linalg.norm(n)
            n = n / length if length > 0 else n
            ys, xs = np.nonzero(inside)
            aa, bb, cc = a[ys, xs], b[ys, xs], c[ys, xs]
            pos[y0 + ys, x0 + xs] = aa[:, None] * p[0] + bb[:, None] * p[1] + cc[:, None] * p[2]
            nrm[y0 + ys, x0 + xs] = n
            part[y0 + ys, x0 + xs] = pid
            owner[y0 + ys, x0 + xs] = oi
            filled[y0 + ys, x0 + xs] = True
    # Bleed a few texels outward so that filtering and mip-maps never reach into empty atlas.
    grown = filled.copy()
    for _ in range(5):
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            src = np.roll(np.roll(filled, dy, 0), dx, 1)
            take = src & ~grown
            for arr in (pos, nrm, part, owner):
                shifted = np.roll(np.roll(arr, dy, 0), dx, 1)
                arr[take] = shifted[take]
            grown |= take
        filled = grown.copy()
    return pos, nrm, part, owner, grown


def edge_points(ob, spacing=0.0011):
    """Sample points along every convex edge sharper than 20 degrees: where paint wears through."""
    pts = []
    for _ in (0,):
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        mw = ob.matrix_world
        for e in bm.edges:
            if len(e.link_faces) == 2 and e.is_convex and e.calc_face_angle(0.0) > math.radians(20):
                a, b = mw @ e.verts[0].co, mw @ e.verts[1].co
                n = max(1, int((b - a).length / spacing))
                pts += [a.lerp(b, i / n) for i in range(n + 1)]
        bm.free()
    return pts


def ambient_occlusion(objs, pos, nrm, mask):
    """Hemisphere ray casts, one representative texel per 2x2 block."""
    verts, tris = [], []
    for ob in objs:
        world, tv, _, _, _ = mesh_arrays(ob)
        tris += [tuple(int(i) + len(verts) for i in t) for t in tv]
        verts += [Vector(v) for v in world]
    tree = bvhtree.BVHTree.FromPolygons(verts, tris)
    ys, xs = np.nonzero(mask)
    block = (ys // 2) * (SIZE // 2) + xs // 2
    _, first, inverse = np.unique(block, return_index=True, return_inverse=True)
    rep_y, rep_x = ys[first], xs[first]
    p, n = pos[rep_y, rep_x], nrm[rep_y, rep_x]
    helper = np.where(np.abs(n[:, 2:3]) < 0.9, np.array([[0, 0, 1.0]]), np.array([[1.0, 0, 0]]))
    t = np.cross(n, helper)
    t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-12
    bt = np.cross(n, t)
    rot = (np.arange(len(p)) * 2.399963) % math.tau
    occ = np.zeros(len(p))
    shots = [(0.45, 0.0), (0.45, 2.094), (0.45, 4.189), (1.0, 1.05), (1.0, 3.14), (1.0, 5.24)]
    reach = 0.035
    for theta, phi in shots:
        ang = rot + phi
        d = n * math.cos(theta) + (t * np.cos(ang)[:, None] + bt * np.sin(ang)[:, None]) * math.sin(theta)
        o = p + n * 0.0007
        for i in range(len(p)):
            hit = tree.ray_cast(Vector(o[i]), Vector(d[i]), reach)
            if hit[0] is not None:
                occ[i] += 1.0 - hit[3] / reach
    ao_block = 1.0 - occ / len(shots)
    ao = np.ones((SIZE, SIZE))
    ao[ys, xs] = ao_block[inverse]
    return ao


FONT = {
    '0': '111101101101111', '1': '010110010010111', '2': '111001111100111', '3': '111001111001111',
    '4': '101101111001001', '5': '111100111001111', '6': '111100111101111', '7': '111001010010010',
    '8': '111101111101111', '9': '111101111001111', 'A': '010101111101101', 'S': '111100111001111',
    'W': '101101111111101', 'F': '111100110100100', 'E': '111100110100111', 'M': '101111111101101',
    '-': '000000111000000', '.': '000000000000010', ' ': '000000000000000', 'K': '101110100110101',
}


def glyphs(text):
    cols = 4 * len(text) - 1
    bits = np.zeros((5, cols), bool)
    for i, ch in enumerate(text):
        rows = FONT[ch]
        for r in range(5):
            for c in range(3):
                bits[r, i * 4 + c] = rows[r * 3 + c] == '1'
    return bits


def paint(pos, nrm, part, mask, ao, edge_distance):
    ys, xs = np.nonzero(mask)
    P, N, K = pos[ys, xs], nrm[ys, xs], part[ys, xs]
    ao = ao[ys, xs]
    n = len(P)
    base = np.array([(36, 39, 43), (26, 28, 31), (47, 49, 31), (31, 32, 32), (98, 97, 92), (20, 21, 22)]) / 255.0
    rough0 = np.array([0.64, 0.52, 0.82, 0.80, 0.46, 0.60])
    metal0 = np.array([0.40, 0.60, 0.0, 0.0, 0.85, 0.45])
    is_metal = metal0[K] > 0.1
    is_poly = ~is_metal
    colour = base[K].copy()
    patch = fbm(P, 0.05, 1)
    colour *= (0.78 + 0.44 * patch)[:, None]
    grain = value_noise(P, 0.0016, 3)
    colour *= (0.90 + 0.20 * grain)[:, None]
    # polymer stipple
    stipple = value_noise(P, 0.0011, 4)
    colour = np.where(is_poly[:, None], colour * (0.90 + 0.20 * stipple)[:, None], colour)
    # rain stains running down the flat sides
    drip = value_noise(P * np.array([1 / 0.009, 1 / 0.02, 1 / 0.10]), 1.0, 5)
    colour *= (1 - 0.30 * smoothstep(0.55, 0.9, drip) * np.clip(1 - np.abs(N[:, 2]), 0, 1))[:, None]

    # wear: bare steel at bevelled edges and in scratches
    mid = fbm(P, 0.012, 6)
    gate = smoothstep(0.40, 0.68, fbm(P, 0.045, 7))
    edge = smoothstep(0.0012 + 0.0013 * (mid - 0.5), 0.00015, edge_distance) * (0.10 + 0.90 * gate) * np.where(K == 2, 0.45, 1.0)
    # scratches: near-straight streaks along the barrel axis, in bundles
    lines = np.zeros(n)
    for seed, cross in ((8, 0.0042), (9, 0.0090), (16, 0.0021)):
        s_ = value_noise(P * np.array([1 / cross, 1 / 0.55, 1 / cross]), 1.0, seed)
        bundle = smoothstep(0.45, 0.72, value_noise(P * np.array([1 / 0.03, 1 / 0.06, 1 / 0.03]), 1.0, seed + 40))
        lines = np.maximum(lines, smoothstep(0.075, 0.015, np.abs(s_ - 0.5)) * bundle)
    scratch = lines * 0.45
    barrel_lines = (K == 1) * lines * 0.35
    wear = np.clip(edge + scratch + barrel_lines, 0, 1) * smoothstep(0.30, 0.65, ao)
    bare = np.array([(104, 106, 108)]) / 255.0
    polywear = np.array([(78, 80, 68)]) / 255.0
    colour = np.where(is_metal[:, None], colour * (1 - wear[:, None]) + bare * wear[:, None] * (0.8 + 0.4 * grain)[:, None],
                      colour * (1 - 0.8 * wear[:, None]) + polywear * 0.8 * wear[:, None])

    # rust, mud, moss
    rust = smoothstep(0.60, 0.80, fbm(P, 0.03, 11)) * smoothstep(0.40, 0.72, value_noise(P, 0.0045, 12))
    rust *= is_metal * (K != 4) * (0.35 + 1.0 * wear)
    rust = np.clip(rust, 0, 0.85)
    colour = colour * (1 - rust[:, None]) + (np.array([[112, 60, 34]]) / 255.0) * (0.7 + 0.5 * grain)[:, None] * rust[:, None]
    down = np.clip(-N[:, 2], 0, 1)
    mud = np.clip(down * 0.9 + (1 - ao) * 1.1 - 0.45, 0, 1) * smoothstep(0.30, 0.65, fbm(P, 0.02, 13))
    colour = colour * (1 - 0.65 * mud[:, None]) + (np.array([[66, 54, 40]]) / 255.0) * 0.65 * mud[:, None]
    moss = smoothstep(0.66, 0.84, fbm(P, 0.025, 14)) * np.clip(N[:, 2] * 0.6 + 0.4, 0, 1) * (1 - ao) * 1.6
    moss = np.clip(moss, 0, 0.5) * is_poly
    colour = colour * (1 - moss[:, None]) + (np.array([[48, 62, 34]]) / 255.0) * moss[:, None]
    colour *= np.where(K == 4, 0.78 + 0.22 * ao, 0.50 + 0.50 * ao)[:, None]

    # stencil marks (invented, not trademarks)
    stencils = [
        ('W3-5821', +1, -0.082, 0.0695, 0.0021, (0,)),
        ('S1A', -1, 0.040, 0.0740, 0.0020, (0,)),
        ('30', +1, 0.088, -0.052, 0.0029, (3,)),
        ('07', +1, 0.248, AX + 0.0047, 0.0018, (3,)),
        ('W-07', -1, -0.268, 0.0765, 0.0030, (2,)),
        ('F-K', -1, 0.292, AX + 0.0047, 0.0018, (3,)),
    ]
    ink = np.zeros(n)
    for text, side, y0, z0, cell, kinds in stencils:
        bits = glyphs(text)
        u = (P[:, 1] - y0) / cell if side > 0 else (y0 - P[:, 1]) / cell
        v = (z0 - P[:, 2]) / cell
        face = (N[:, 0] * side > 0.7) & np.isin(K, kinds)
        ok = face & (u >= 0) & (u < bits.shape[1]) & (v >= 0) & (v < 5)
        iu = np.clip(u.astype(int), 0, bits.shape[1] - 1)
        iv = np.clip(v.astype(int), 0, 4)
        on = ok & bits[iv, iu] & (np.abs(u % 1 - 0.5) < 0.42) & (np.abs(v % 1 - 0.5) < 0.42)
        ink = np.maximum(ink, on.astype(float))
    ink *= 0.80 * (1 - 0.55 * smoothstep(0.35, 0.8, fbm(P, 0.012, 15))) * (1 - 0.7 * wear)
    colour = colour * (1 - ink[:, None]) + (np.array([[188, 184, 166]]) / 255.0) * ink[:, None] * (0.6 + 0.4 * ao)[:, None]

    # roughness / metal / occlusion
    oil = smoothstep(0.58, 0.75, fbm(P, 0.04, 31))
    rough = rough0[K] + 0.22 * (patch - 0.5) - 0.16 * oil * is_metal
    rough = np.where(is_metal, rough * (1 - wear) + 0.30 * wear, rough * (1 - wear) + 0.62 * wear)
    rough = rough * (1 - rust) + 0.88 * rust
    rough = rough * (1 - mud) + 0.95 * mud
    metal = np.where(is_metal, metal0[K] * (1 - wear) + 0.9 * wear, 0.0)
    metal = metal * (1 - rust) + 0.1 * rust
    metal = metal * (1 - mud)
    occlusion = 0.35 + 0.65 * ao
    colour_img = np.full((SIZE, SIZE, 3), 0.15)
    orm_img = np.tile(np.array([1.0, 0.8, 0.0]), (SIZE, SIZE, 1))
    colour_img[ys, xs] = np.clip(colour, 0, 1)
    orm_img[ys, xs, 0] = occlusion
    orm_img[ys, xs, 1] = np.clip(rough, 0.18, 1)
    orm_img[ys, xs, 2] = np.clip(metal, 0, 1)
    return colour_img, orm_img


SCRATCH = tempfile.mkdtemp(prefix='rifle_tex_')


def save_image(name, rgb, quality, colourspace):
    """Write raw pixels (no view transform) as a JPEG and load it back for the material."""
    image = bpy.data.images.new(name, SIZE, SIZE, alpha=False)
    image.colorspace_settings.name = 'Non-Color'
    rgba = np.ones((SIZE, SIZE, 4), np.float32)
    rgba[..., :3] = rgb
    image.pixels.foreach_set(rgba.ravel())
    path = os.path.join(SCRATCH, name + '.jpg')
    scene.render.image_settings.quality = quality
    image.filepath_raw, image.file_format = path, 'JPEG'
    image.save()
    bpy.data.images.remove(image)
    loaded = bpy.data.images.load(path)
    loaded.colorspace_settings.name = colourspace
    loaded.pack()
    return loaded, path


if not QUICK:
    unwrap(GROUP_OBJECTS)
    pos, nrm, part, owner, mask = rasterise(GROUP_OBJECTS)
    print('RIFLE texels used', int(mask.sum()), 'of', SIZE * SIZE)
    ys, xs = np.nonzero(mask)
    dist = np.full(len(ys), 1.0)
    for oi, ob in enumerate(GROUP_OBJECTS):
        samples_on_edges = edge_points(ob)
        kd = kdtree.KDTree(len(samples_on_edges))
        for i, pt in enumerate(samples_on_edges):
            kd.insert(pt, i)
        kd.balance()
        sel = np.nonzero(owner[ys, xs] == oi)[0]
        dist[sel] = [kd.find(Vector(p))[2] for p in pos[ys[sel], xs[sel]]]
    ao = ambient_occlusion(GROUP_OBJECTS, pos, nrm, mask)
    colour_img, orm_img = paint(pos, nrm, part, mask, ao, dist)
    base_image, base_path = save_image('rifle_base', colour_img, 86, 'sRGB')
    orm_image, orm_path = save_image('rifle_orm', orm_img, 82, 'Non-Color')
    if REVIEW:
        os.makedirs(REVIEW, exist_ok=True)
        import shutil
        shutil.copy(base_path, os.path.join(REVIEW, 'rifle-atlas-base.jpg'))
        shutil.copy(orm_path, os.path.join(REVIEW, 'rifle-atlas-orm.jpg'))

    mat = bpy.data.materials.new('rifle')
    mat.use_nodes = True
    mat.use_backface_culling = True
    nt = mat.node_tree
    bsdf = nt.nodes['Principled BSDF']
    t_base = nt.nodes.new('ShaderNodeTexImage')
    t_base.image = base_image
    t_orm = nt.nodes.new('ShaderNodeTexImage')
    t_orm.image = orm_image
    split = nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(t_base.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(t_orm.outputs['Color'], split.inputs['Color'])
    nt.links.new(split.outputs['Green'], bsdf.inputs['Roughness'])
    nt.links.new(split.outputs['Blue'], bsdf.inputs['Metallic'])
    group = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
    group.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    group.nodes.new('NodeGroupInput')
    holder = nt.nodes.new('ShaderNodeGroup')
    holder.node_tree = group
    nt.links.new(split.outputs['Red'], holder.inputs['Occlusion'])
    for ob in GROUP_OBJECTS:
        ob.data.materials.clear()
        ob.data.materials.append(mat)

for ob in scene.objects:
    ob.select_set(False)
bpy.ops.export_scene.gltf(
    filepath=OUT, export_format='GLB', export_yup=True, export_apply=False, export_image_format='JPEG',
    export_cameras=False, export_lights=False, export_animations=False)
print('RIFLE exported', OUT)
