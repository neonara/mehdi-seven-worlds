"""
handgun.glb, prepared from the CC0 Poly Haven "Service Pistol" by Mateusz Sadek.
Source:  https://polyhaven.com/a/service_pistol   (CC0 1.0, no attribution required; credited in PROVENANCE anyway)
Input:   game_media/downloads/models/service_pistol/ (read-only; nothing in it is modified)

  blender -b --factory-startup --disable-autoexec --python scripts/assets/weapons/build_handgun.py -- public/assets/weapons/handgun.glb

What was done, exactly (the author's design, UVs and textures are untouched):
 1. Imported service_pistol_1k.gltf. Kept variant "a" (wood grip): pistol_a -> body, slide_a -> slide, hammer_a -> hammer,
    trigger_a -> trigger, magazine_loaded -> magazine. Dropped pistol_b/slide_b/hammer_b/trigger_b (blue-tape variant),
    the loose bullet and the empty magazine.
 2. The loaded magazine sat 0.10 m to the side in the source (display offset); it is returned to x = 0, which is where it
    seats in the grip (verified against the source frame in the preview renders). The loaded magazine is 9.1K tris,
    mostly 27 cartridges seen through its side holes: its sheet-metal shell is identical to magazine_empty, so the
    magazine here is the empty shell (kept at 85 percent) plus only the cartridge islands of the loaded one (the islands
    that magazine_empty does not contain), collapsed separately to 14 percent so that they do not tear the shell.
 3. Re-oriented to the game's convention: muzzle toward glTF -Z, up +Y, the gun's right +X (a +90 degree turn about the
    vertical axis; no mirroring). Metres, unchanged scale (0.222 m long, as authored).
 4. Origin of the file = the middle of the firing hand's grip (palm), at source frame coordinates GRIP_SOURCE below.
    Node pivots are the author's own: slide (on the slide), hammer pin, trigger pin; magazine pivots at the top of the
    magazine (where it enters the grip); body pivots at the grip centre. Node rotations are baked to identity, so local
    +Z of `slide` is the rearward direction, `hammer` and `trigger` turn about X, `magazine` slides along -Y.
 5. Decimated with Blender's Collapse decimator (ratio per part below), weighted by a vertex group so that vertices on
    sharp creases (dihedral angle) are protected: sight notches, trigger guard, slide serrations and edges keep their
    shape while flat panels and the round, bullet-filled magazine (9.1K tris in the source) are simplified most.
    Triangulated on collapse; UVs are carried through the collapse by Blender (seams are penalised, not moved by hand).
 6. Material rebuilt as a glTF PBR (metallic/roughness) material from the three provider maps: base colour (diff),
    normal (nor_gl, OpenGL), and the packed ARM map (R = occlusion, G = roughness, B = metal) used for both
    metallicRoughness and occlusion. All stay 1024x1024 JPEG; re-encoded (diff 1024 q72, arm 1024 q62, normal
    q68) to fit the ~1.5 MB size budget.
 7. Added empties `Muzzle` (barrel tip) and `Eject` (right side of the slide, at the ejection port), under root `Gun`.
"""
import math
import os
import sys
import tempfile

import bpy
import bmesh
from mathutils import Matrix, Vector

OUT = sys.argv[sys.argv.index('--') + 1]
SRC = os.path.join(os.getcwd(), 'game_media/downloads/models/service_pistol/service_pistol_1k.gltf')
# Source frame (Blender axes of the imported source: forward +X, up +Z, the gun's right is -Y).
GRIP_SOURCE = Vector((-0.009, 0.0, -0.012))
RATIOS = {'pistol_a': 0.66, 'slide_a': 0.78, 'magazine_empty': 0.85, 'rounds': 0.14, 'hammer_a': 1.0, 'trigger_a': 1.0}
NAMES = {'pistol_a': 'body', 'magazine_empty': 'magazine', 'rounds': 'rounds', 'slide_a': 'slide', 'hammer_a': 'hammer',
         'trigger_a': 'trigger'}

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
scene = bpy.context.scene

parts = {}
for ob in list(bpy.data.objects):
    key = ob.name.replace('service_pistol_', '')
    if ob.type == 'MESH' and (key in NAMES or key == 'magazine_loaded'):
        parts[key] = ob
    else:
        bpy.data.objects.remove(ob)
for key in ('magazine_loaded', 'magazine_empty'):
    parts[key].location = (0, 0, 0)  # seated, not on the display shelf
bpy.context.view_layer.update()


def island_key(tris, verts):
    """(tris, centroid): the loaded magazine's shell is the empty one displaced by ~0.1 mm, so match with a tolerance."""
    return (tris, sum((v.co for v in verts), Vector()) / len(verts))


def loose_islands(bm):
    seen, out = set(), []
    for f in bm.faces:
        if f in seen:
            continue
        stack, tris, verts, faces = [f], 0, set(), []
        seen.add(f)
        while stack:
            x = stack.pop()
            faces.append(x)
            tris += len(x.verts) - 2
            verts.update(x.verts)
            for e in x.edges:
                for g in e.link_faces:
                    if g not in seen:
                        seen.add(g)
                        stack.append(g)
        out.append((island_key(tris, verts), faces))
    return out


# Cartridges only: loaded-magazine islands that the empty shell does not already have.
shell = bmesh.new()
shell.from_mesh(parts['magazine_empty'].data)
shell_keys = [key for key, _ in loose_islands(shell)]
shell.free()
rounds_bm = bmesh.new()
rounds_bm.from_mesh(parts['magazine_loaded'].data)
doomed = [f for key, faces in loose_islands(rounds_bm)
          if any(k[0] == key[0] and (k[1] - key[1]).length < 0.0004 for k in shell_keys) for f in faces]
bmesh.ops.delete(rounds_bm, geom=doomed, context='FACES')
rounds_mesh = bpy.data.meshes.new('rounds')
rounds_bm.to_mesh(rounds_mesh)
rounds_bm.free()
rounds = bpy.data.objects.new('rounds', rounds_mesh)
scene.collection.objects.link(rounds)
bpy.data.objects.remove(parts.pop('magazine_loaded'))
parts['rounds'] = rounds
print('ROUNDS source tris', sum(len(p.vertices) - 2 for p in rounds_mesh.polygons))


def crease_weights(ob):
    """Vertex group: 1 on sharp creases and silhouettes, low on flat panels."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    group = ob.vertex_groups.new(name='keep')
    for v in bm.verts:
        angle = 0.0
        for e in v.link_edges:
            if len(e.link_faces) == 2:
                angle = max(angle, e.calc_face_angle(0.0))
            else:
                angle = math.pi  # open border / uv-cut silhouette
        group.add([v.index], min(1.0, 0.12 + angle / math.radians(32)), 'REPLACE')
    bm.free()


def decimate(ob, ratio):
    if ratio >= 1.0:
        return
    crease_weights(ob)
    mod = ob.modifiers.new('decimate', 'DECIMATE')
    mod.decimate_type = 'COLLAPSE'
    mod.ratio = ratio
    mod.vertex_group = 'keep'
    mod.vertex_group_factor = 1.0
    mod.use_collapse_triangulate = True
    for o in bpy.data.objects:
        o.select_set(o == ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier=mod.name)
    ob.vertex_groups.clear()


for key, ob in parts.items():
    before = len(ob.data.polygons)
    decimate(ob, RATIOS[key])
    print(f'DECIMATE {key}: {before} -> {sum(len(p.vertices) - 2 for p in ob.data.polygons)} tris')

# magazine = shell + rounds, as one mesh
for o in bpy.data.objects:
    o.select_set(o in (parts['magazine_empty'], parts['rounds']))
bpy.context.view_layer.objects.active = parts['magazine_empty']
bpy.ops.object.join()
del parts['rounds']
NAMES.pop('rounds')

# --- Re-orient: source forward +X -> Blender +Y (muzzle -Z in glTF), right (-Y) -> +X. Origin at the grip centre.
fix = Matrix.Rotation(math.radians(90), 4, 'Z') @ Matrix.Translation(-GRIP_SOURCE)
gun = bpy.data.objects.new('Gun', None)
scene.collection.objects.link(gun)

top_of_magazine = None
pivots = {}
for key, ob in parts.items():
    world = fix @ ob.matrix_world
    ob.data.transform(world)
    ob.matrix_world = Matrix.Identity(4)
    name = NAMES[key]
    pivot = {'body': Vector((0, 0, 0))}.get(name)
    if pivot is None:
        pivot = fix @ ob.matrix_world.translation if False else None
    pivots[name] = (ob, world.translation.copy())

for name, (ob, node_pos) in pivots.items():
    if name == 'body':
        pivot = Vector((0, 0, 0))
    elif name == 'magazine':
        xs = [v.co for v in ob.data.vertices]
        pivot = Vector((sum(c.x for c in xs) / len(xs), sum(c.y for c in xs) / len(xs), max(c.z for c in xs)))
    else:
        pivot = node_pos  # the author's own node origin (slide origin, hammer pin, trigger pin)
    ob.data.transform(Matrix.Translation(-pivot))
    ob.location = pivot
    ob.name = name
    ob.data.name = name
    ob.parent = gun
    ob.rotation_mode = 'XYZ'

# --- Material ---------------------------------------------------------------------------------------------------
tex = os.path.join(os.getcwd(), 'game_media/downloads/models/service_pistol/textures')


SCRATCH = tempfile.mkdtemp(prefix='pistol_tex_')
# (size, JPEG quality) per map: the provider's 1k JPEGs are 2.2 MB together, too heavy for one weapon.
TEXTURE_BUDGET = {'service_pistol_diff_1k.jpg': (1024, 72), 'service_pistol_arm_1k.jpg': (1024, 62),
                  'service_pistol_nor_gl_1k.jpg': (1024, 68)}


def image(name, colourspace):
    """Load a provider map and re-encode a copy (the source folder is never written to)."""
    size, quality = TEXTURE_BUDGET[name]
    img = bpy.data.images.load(os.path.join(tex, name))
    if img.size[0] != size:
        img.scale(size, size)
    out = os.path.join(SCRATCH, name)
    scene.render.image_settings.quality = quality
    img.filepath_raw, img.file_format = out, 'JPEG'
    img.save()  # raw pixels, no view transform
    bpy.data.images.remove(img)
    img = bpy.data.images.load(out)
    img.colorspace_settings.name = colourspace
    img.pack()
    return img


mat = bpy.data.materials.new('service_pistol')
mat.use_nodes = True
mat.use_backface_culling = False
nt = mat.node_tree
bsdf = nt.nodes['Principled BSDF']


def tex_node(img, at):
    n = nt.nodes.new('ShaderNodeTexImage')
    n.image = img
    n.location = at
    return n


base = tex_node(image('service_pistol_diff_1k.jpg', 'sRGB'), (-700, 300))
nor = tex_node(image('service_pistol_nor_gl_1k.jpg', 'Non-Color'), (-900, -100))
arm = tex_node(image('service_pistol_arm_1k.jpg', 'Non-Color'), (-900, -400))
normal_map = nt.nodes.new('ShaderNodeNormalMap')
split = nt.nodes.new('ShaderNodeSeparateColor')
nt.links.new(base.outputs['Color'], bsdf.inputs['Base Color'])
nt.links.new(nor.outputs['Color'], normal_map.inputs['Color'])
nt.links.new(normal_map.outputs['Normal'], bsdf.inputs['Normal'])
nt.links.new(arm.outputs['Color'], split.inputs['Color'])
nt.links.new(split.outputs['Green'], bsdf.inputs['Roughness'])
nt.links.new(split.outputs['Blue'], bsdf.inputs['Metallic'])
# Occlusion (R) goes through the exporter's own material-output group.
group = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
group.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
group.nodes.new('NodeGroupInput')
holder = nt.nodes.new('ShaderNodeGroup')
holder.node_tree = group
nt.links.new(split.outputs['Red'], holder.inputs['Occlusion'])
for ob in pivots.values():
    ob[0].data.materials.clear()
    ob[0].data.materials.append(mat)

# --- Empties -----------------------------------------------------------------------------------------------------
body = pivots['body'][0]
slide = pivots['slide'][0]
tip = max(v.co.y for v in body.data.vertices)
front = [v.co for v in body.data.vertices if v.co.y > tip - 0.004]
muzzle = Vector((sum(c.x for c in front) / len(front), tip, sum(c.z for c in front) / len(front)))
sl = [slide.location + v.co for v in slide.data.vertices]
eject = Vector((max(c.x for c in sl), (min(c.y for c in sl) + max(c.y for c in sl)) / 2 - 0.02,
                max(c.z for c in sl) - 0.012))
for name, at in (('Muzzle', muzzle), ('Eject', eject)):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.01
    scene.collection.objects.link(e)
    e.parent = gun
    e.location = at
    print('EMPTY', name, tuple(round(c, 4) for c in at), '(blender, muzzle +Y)')

for ob in scene.objects:
    ob.select_set(False)
bpy.ops.export_scene.gltf(
    filepath=OUT, export_format='GLB', export_yup=True, export_apply=False, export_image_format='JPEG',
     export_cameras=False, export_lights=False, export_animations=False)
print('HANDGUN exported', OUT)
