"""PROTOTYPE, awaiting approval: a length of steel pipe in Mehdi's left hand, and its swings.

Run through build_arms.py, which executes this file before it solves the poses:

  cp <mehdi-test.glb> game_media/trials/pipe/
  blender -b --factory-startup --disable-autoexec --python scripts/assets/mehdi/build_arms.py -- \\
      game_media/trials/pipe/mehdi-test.glb game_media/trials/pipe/mehdi-arms-pipe.glb \\
      scripts/assets/pipe/pipe_arms.py

Also writes pipe.glb (the pipe lying on the ground) beside the arms. The torch
stays in the right hand, so the pipe is held in the left. The steel takes its
rust from the village's own CC0 texture (public/assets/textures/T_Rust_albedo).
Every name here is added to build_arms.py's namespace.
"""
PIPE_RADIUS = 0.0168
PIPE_SIDES = 14
# Distances along the pipe from the middle of the fist.
TIP = 0.52


def pipe_texture():
    size = 512
    path = os.path.join(os.getcwd(), 'public/assets/textures/T_Rust_albedo.webp')
    source = bpy.data.images.load(path)
    buffer = np.empty(size * size * 4, np.float32)
    source.pixels.foreach_get(buffer)
    rust = buffer.reshape(size, size, 4)[::-1, :, :3].astype(float)
    bpy.data.images.remove(source)
    yy, xx = np.mgrid[0:size, 0:size]
    flat = np.stack([xx.ravel(), yy.ravel(), np.zeros(size * size)], 1).astype(float)
    patches = value_noise(flat, 70.0, 51) * 0.65 + value_noise(flat, 17.0, 52) * 0.35
    amount = np.clip((patches.reshape(size, size) - 0.47) * 6, 0, 1)[..., None]
    # Scratches run along the pipe, which is the image's height.
    streak = value_noise(flat * np.array((9.0, 0.35, 1.0)), 9.0, 53).reshape(size, size)
    steel = colour((118, 120, 122)) * (0.84 + streak * 0.34)[..., None]
    return save_jpeg('pipe_steel', steel * (1 - amount) + rust * 0.9 * amount)


pipe_steel = material('pipe_steel', rough=0.52, metal=0.5, image=pipe_texture())
pipe_tape = material('pipe_tape', (44, 40, 36), rough=0.92)


def turned(bm, uv, origin, axis, profile, sides, ridged=0.0, mat=0):
    """A shape turned about `axis`: (distance along, radius) pairs, capped."""
    u = axis.orthogonal().normalized()
    w = axis.cross(u)
    rings = [[bm.verts.new(origin + axis * z + (u * math.cos(k / sides * math.tau) + w * math.sin(k / sides * math.tau))
                           * r * (1 - ridged * (k % 2)))
              for k in range(sides)] for z, r in profile]
    for i, (a, b) in enumerate(zip(rings, rings[1:])):
        for k in range(sides):
            face = bm.faces.new((a[k], a[(k + 1) % sides], b[(k + 1) % sides], b[k]))
            face.material_index = mat
            face.smooth = sides > 10
            for loop, (du, dv) in zip(face.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
                loop[uv].uv = ((k + du) / sides, profile[i + dv][0] * 2.4)
    for cap, order in ((rings[0], -1), (rings[-1], 1)):
        face = bm.faces.new(cap[::order])
        face.material_index = mat
        for loop in face.loops:
            rel = loop.vert.co - origin
            loop[uv].uv = (rel.dot(u) * 8, rel.dot(w) * 8)


def pipe_mesh(origin, axis):
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    r = PIPE_RADIUS
    # A screwed cap at the bottom, the bare pipe, a coupling and a tee at the head.
    turned(bm, uv, origin, axis, [(-0.108, r * 0.9), (-0.104, 0.0225), (-0.082, 0.0225), (-0.079, r)], 8)
    turned(bm, uv, origin, axis, [(-0.079, r), (0.20, r), (0.452, r)], PIPE_SIDES)
    turned(bm, uv, origin, axis, [(0.438, r), (0.442, 0.0232), (0.478, 0.0232), (0.482, r)], 8)
    turned(bm, uv, origin, axis, [(0.478, r), (0.482, 0.0242), (0.528, 0.0242), (0.534, 0.019), (0.548, 0.019),
                                  (0.552, 0.0225), (0.560, 0.0225)], PIPE_SIDES)
    side = axis.orthogonal().normalized()
    turned(bm, uv, origin + axis * 0.505, side,
           [(0.012, 0.0205), (0.042, 0.0205), (0.046, 0.0238), (0.060, 0.0238), (0.062, 0.017)], PIPE_SIDES)
    # Tape wound round the grip, its turns standing a little proud of each other.
    wraps = [(-0.078 + i * 0.0125, 0.0196 if i % 2 else 0.0183) for i in range(12)]
    turned(bm, uv, origin, axis, wraps, PIPE_SIDES, mat=1)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def pipe_object(name, origin, axis, bone=None):
    bm = pipe_mesh(origin, axis)
    if bone:
        obj = new_object(name, bm, pipe_steel, bone)
    else:
        data = bpy.data.meshes.new(name)
        bm.to_mesh(data)
        bm.free()
        obj = bpy.data.objects.new(name, data)
        scene.collection.objects.link(obj)
        data.materials.append(pipe_steel)
    obj.data.materials.append(pipe_tape)
    return obj


# The pipe by itself, lying on the ground, to be seen where it might be found.
lying = pipe_object('PipeLying', Vector((-0.226, 0, 0.0245)), Vector((1, 0, 0)))
for o in scene.objects:
    o.select_set(o == lying)
bpy.ops.export_scene.gltf(filepath=os.path.join(os.path.dirname(os.path.abspath(OUT)), 'pipe.glb'),
                          export_format='GLB', use_selection=True, export_yup=True, export_animations=False)
bpy.data.objects.remove(lying)

# --- In the left hand ---------------------------------------------------------
wrist = head_of['hand.L']
knuckles = [head_of[f'{f}1.L'] for f in ('index', 'middle', 'ring', 'pinky')]
lateral = (knuckles[0] - knuckles[3]).normalized()
forward = (sum(knuckles, Vector()) / 4 - wrist).normalized()
dorsal_left = dorsal_rest('L', 1)
pipe_axis = (lateral * math.cos(TILT) + forward * math.sin(TILT)).normalized()
pipe_grip = (sum(knuckles, Vector()) / 4).lerp(wrist, 0.20) - dorsal_left * 0.030


def wrap_pipe():
    """How far each finger joint of the left hand bends to lie round the tape."""
    closing = lateral if (Quaternion(lateral, 0.5) @ (head_of['middle1.L'] - wrist)).dot(-dorsal_left) > 0 else -lateral
    angles = []
    for finger in ('index', 'middle', 'ring', 'pinky'):
        radius = 0.027 if finger != 'pinky' else 0.0255
        chain = [head_of[f'{finger}{i}.L'] for i in (1, 2, 3)]
        chain.append(chain[2] + (chain[2] - chain[1]) * 0.95)
        for joint_at in range(3):
            pivot = chain[joint_at]
            best = None
            for degrees in range(0, 111, 2):
                turn = Quaternion(closing, math.radians(degrees))
                end = pivot + turn @ (chain[joint_at + 1] - pivot)
                off = ((end - pipe_grip) - pipe_axis * (end - pipe_grip).dot(pipe_axis)).length
                if best is None or off < best[0] or off <= radius:
                    best = (off, degrees, turn)
                if off <= radius:
                    break
            angles.append(best[1])
            chain[joint_at + 1:] = [pivot + best[2] @ (c - pivot) for c in chain[joint_at + 1:]]
    print('PIPE GRIP', angles)
    return angles


PIPE_GRIP = wrap_pipe()
pipe_held = pipe_object('Pipe', pipe_grip, pipe_axis, 'hand.L')
print('Pipe TRIANGLES', sum(len(p.vertices) - 2 for p in pipe_held.data.polygons))
tip = bpy.data.objects.new('PipeTip', None)
scene.collection.objects.link(tip)
tip.parent, tip.parent_type, tip.parent_bone = rig, 'BONE', 'hand.L'
bpy.context.view_layer.update()
tip.matrix_world = Matrix.Translation(pipe_grip + pipe_axis * TIP)
extras += [pipe_held, tip]


# --- Poses --------------------------------------------------------------------
def swung(px, py, depth, elbow, axis):
    """
    A left fist round the pipe: where the fist is on a 1280x720 screen, and where
    the pipe points, as (right, up, ahead).
    """
    a = V(*axis).normalized()
    outward = V(-0.9, 0.4, 0.0)
    back = (outward - a * outward.dot(a)).normalized()
    down = back.cross(a).normalized()
    fingers = a * math.sin(TILT) + down * math.cos(TILT)
    return [P3(px, py, depth), Vector((*elbow, 0)), fingers, back, list(PIPE_GRIP), 34]


#             px   py   depth  elbow       pipe points (right, up, ahead)
CARRY = (300, 590, 0.48, (20, 830), (0.04, 0.72, 0.69))
RUNNING_PIPE = (320, 585, 0.47, (0, 870), (0.10, 0.46, 0.88))


def bent(a, b, t):
    number = lambda x, y: x + (y - x) * t
    axis = Vector(a[4]).normalized().lerp(Vector(b[4]).normalized(), t).normalized()
    return (number(a[0], b[0]), number(a[1], b[1]), number(a[2], b[2]),
            (number(a[3][0], b[3][0]), number(a[3][1], b[3][1])), tuple(axis))


EASE = {
    'in': lambda t: t * t,  # gathering speed into the blow
    'out': lambda t: 1 - (1 - t) ** 2,
    'both': lambda t: t * t * (3 - 2 * t),
}


def swing(t, *frames):
    """frames: (time 0..1, pose, how to arrive) in order."""
    for (t0, a, _), (t1, b, ease) in zip(frames, frames[1:]):
        if t <= t1:
            return swung(*bent(a, b, EASE[ease]((t - t0) / (t1 - t0))))
    return swung(*frames[-1][1])


def left_only(pose):
    """The pipe arm is the left; the right goes on holding the torch."""
    return lambda t, s: pose(t) if s > 0 else holding(s)


def pipe_idle(t):
    return shift(swung(*CARRY), up=0.004 * math.sin(t * TAU), ahead=0.003 * math.cos(t * TAU))


def pipe_walk(t):
    return shift(swung(*CARRY), right=0.008 * math.sin(t * TAU), up=0.014 * abs(math.sin(t * TAU)) - 0.010,
                 ahead=0.024 * math.sin(t * TAU))


def pipe_run(t):
    return shift(swung(*RUNNING_PIPE), right=0.014 * math.sin(t * TAU), up=0.034 * math.sin(t * TAU) - 0.014,
                 ahead=0.055 * math.sin(t * TAU), elbow=0.2)


def pipe_light(t):
    """A quick blow from the left across the middle of the view."""
    wound = (200, 420, 0.46, (-80, 690), (-0.62, 0.74, -0.25))
    contact = (525, 505, 0.60, (130, 790), (0.38, 0.56, 0.74))
    past = (690, 490, 0.62, (260, 800), (0.86, 0.22, 0.46))
    return swing(t, (0, CARRY, 'both'), (0.24, wound, 'out'), (0.46, contact, 'in'), (0.64, past, 'out'),
                 (1, CARRY, 'both'))


def pipe_heavy(t):
    """Raised over the shoulder, held a moment, and brought straight down."""
    raised = (340, 290, 0.44, (-60, 580), (-0.12, 0.74, -0.66))
    drawn = (342, 272, 0.43, (-60, 560), (-0.12, 0.66, -0.74))
    contact = (545, 535, 0.58, (120, 800), (0.16, 0.42, 0.89))
    low = (600, 640, 0.56, (170, 880), (0.26, -0.16, 0.95))
    # The blow lands at half way through: MELEE.heavy.contact in core/combat/config.ts.
    return swing(t, (0, CARRY, 'both'), (0.26, raised, 'out'), (0.36, drawn, 'both'), (0.50, contact, 'in'),
                 (0.66, low, 'out'), (1, CARRY, 'both'))


CLIPS.update({
    'pipe_idle': (90, left_only(pipe_idle)), 'pipe_walk': (30, left_only(pipe_walk)),
    'pipe_run': (20, left_only(pipe_run)), 'pipe_light': (17, left_only(pipe_light)),
    'pipe_heavy': (27, left_only(pipe_heavy)),
})
