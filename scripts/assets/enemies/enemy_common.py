"""
Shared tooling for the enemy bug builders (crawler, Shellback).  Original work, CC0.

Runs inside Blender (bpy + numpy).  Concepts:

  * Chunk   a welded surface (verts, faces, per-loop UVs, per-face atlas tile, per-vertex paint attributes).
  * Part    one glTF node: a pivot in world space, a parent, and the chunks that hang from it.
            Every node keeps an identity rotation; bends of the rest pose are baked into the geometry,
            so the game can rotate a hinge about its own local axes and the part follows.
  * Atlas   one 1024x1024 texture.  Every texel is painted by rasterising the mesh into UV space and
            evaluating a procedural function of the 3D position, normal and per-vertex attributes,
            so the paint follows the geometry (rust seams on plate edges, moss on top, wet speculars).

Blender axes while building: X right, Y forward (the head), Z up.  The glTF exporter turns that into
Y-up with the head toward -Z.
"""
import math
import os

import bpy
import numpy as np
from mathutils import Vector

TAU = math.tau
SIZE = 1024


# ----------------------------------------------------------------- maths ----

def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


def _hash3(ix, iy, iz, seed):
    h = (ix * 374761393 + iy * 668265263 + iz * 1274126177 + seed * 1442695041) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    h = h ^ (h >> 16)
    return (h & 0xFFFF).astype(np.float32) / 65535.0


def vnoise(P, freq, seed=0):
    """3D value noise 0..1 for an (n,3) array of positions."""
    p = P * freq
    i = np.floor(p)
    f = (p - i).astype(np.float32)
    w = f * f * (3 - 2 * f)
    i = i.astype(np.int64)
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                c = _hash3(i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz, seed)
                wx = w[:, 0] if dx else 1 - w[:, 0]
                wy = w[:, 1] if dy else 1 - w[:, 1]
                wz = w[:, 2] if dz else 1 - w[:, 2]
                out = out + c * wx * wy * wz
    return out


def fbm(P, freq, octaves=4, seed=0, gain=0.55):
    total, amp, norm = 0, 1.0, 0.0
    for o in range(octaves):
        total = total + vnoise(P, freq * (2 ** o), seed + o * 17) * amp
        norm += amp
        amp *= gain
    return total / norm


def rgb(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float32) / 255.0


def srgb_to_lin(c):
    c = np.asarray(c, np.float32)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def mix(a, b, t):
    t = np.asarray(t, np.float32)
    return a + (b - a) * t[..., None]


# -------------------------------------------------------------- geometry ----

class Chunk:
    def __init__(self, tile, mat=0):
        self.verts = []        # world positions
        self.attrs = []        # 4 floats per vertex, free for the painter
        self.faces = []        # vertex index tuples
        self.uvs = []          # per face: local (u, v) per loop, 0..1 inside the face's tile
        self.tiles = []        # per face: tile name
        self.default_tile = tile
        self.mat = mat

    def add_vertex(self, p, a=(0, 0, 0, 0)):
        self.verts.append(tuple(p))
        self.attrs.append(tuple(a))
        return len(self.verts) - 1

    def add_face(self, ids, uv, tile=None):
        self.faces.append(tuple(ids))
        self.uvs.append(tuple(uv))
        self.tiles.append(tile or self.default_tile)

    def volume(self):
        v = np.array(self.verts, np.float64)
        vol = 0.0
        for f in self.faces:
            for k in range(1, len(f) - 1):
                a, b, c = v[f[0]], v[f[k]], v[f[k + 1]]
                vol += np.dot(a, np.cross(b, c)) / 6.0
        return vol

    def orient_outward(self):
        if self.volume() < 0:
            self.faces = [tuple(reversed(f)) for f in self.faces]
            self.uvs = [tuple(reversed(u)) for u in self.uvs]
        return self

    def normals(self):
        v = np.array(self.verts, np.float64)
        n = np.zeros_like(v)
        for f in self.faces:
            for k in range(1, len(f) - 1):
                nn = np.cross(v[f[k]] - v[f[0]], v[f[k + 1]] - v[f[0]])
                for i in (f[0], f[k], f[k + 1]):
                    n[i] += nn
        ln = np.linalg.norm(n, axis=1, keepdims=True)
        return (n / np.maximum(ln, 1e-12)).astype(np.float32)

    def tri_count(self):
        return sum(len(f) - 2 for f in self.faces)


def grid(fn, nu, nv, tile, closed_u=True, pole0=False, pole1=False, attr=None, uvfn=None, tilefn=None, mat=0,
         orient=True):
    """A welded parametric surface.

    fn(u, v) -> (x, y, z), u around (0..1, wraps when closed_u), v along (0..1).
    pole0 / pole1: the first / last ring collapses to a single vertex.
    attr(u, v) -> 4 floats of paint attributes.
    uvfn(i, j) -> local (u, v); tilefn(i, j) -> tile name for the face whose lower corner is (i, j).
    """
    ch = Chunk(tile, mat)
    cols = nu if closed_u else nu + 1
    index = {}

    def vid(i, j):
        ii = i % nu if closed_u else i
        if pole0 and j == 0:
            ii = 0
        if pole1 and j == nv:
            ii = 0
        key = (ii, j)
        if key not in index:
            u, v = ii / nu, j / nv
            index[key] = ch.add_vertex(fn(u, v), attr(u, v) if attr else (0, 0, 0, 0))
        return index[key]

    for j in range(nv):
        for i in range(nu):
            corners = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
            ids = [vid(*c) for c in corners]
            uv = [uvfn(*c) if uvfn else (c[0] / nu, c[1] / nv) for c in corners]
            keep = []
            for k in range(4):
                if ids[k] != ids[(k + 1) % 4] or False:
                    keep.append(k)
            # drop repeated neighbours (poles)
            f2, u2 = [], []
            for k in range(4):
                if ids[k] != ids[(k - 1) % 4]:
                    f2.append(ids[k])
                    u2.append(uv[k])
            if len(f2) < 3:
                continue
            ch.add_face(f2, u2, tilefn(i, j) if tilefn else None)
    if orient:
        ch.orient_outward()
    return ch


def catmull(points, n):
    """Centripetal-ish Catmull-Rom through `points`, returning n+1 samples (positions) and tangents."""
    pts = [np.array(p, np.float64) for p in points]
    if len(pts) == 2:
        pts = [pts[0], (pts[0] + pts[1]) / 2, pts[1]]
    ext = [2 * pts[0] - pts[1]] + pts + [2 * pts[-1] - pts[-2]]
    segs = len(pts) - 1
    out, tan = [], []
    for k in range(n + 1):
        t = k / n * segs
        s = min(int(t), segs - 1)
        f = t - s
        p0, p1, p2, p3 = ext[s], ext[s + 1], ext[s + 2], ext[s + 3]
        pos = 0.5 * ((2 * p1) + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (-p0 + 3 * p1 - 3 * p2 + p3) * f ** 3)
        d = 0.5 * ((-p0 + p2) + 2 * (2 * p0 - 5 * p1 + 4 * p2 - p3) * f + 3 * (-p0 + 3 * p1 - 3 * p2 + p3) * f * f)
        out.append(pos)
        tan.append(d / max(np.linalg.norm(d), 1e-9))
    return out, tan


def tube(points, radius, tile, sides=8, rings=8, cap0=True, cap1=True, up=(0, 0, 1), attr=None, mat=0,
         flat=1.0, uvfn=None, tilefn=None, wobble=None, round0=False, round1=False):
    """A lofted tube through a spline.  radius(t) is a scalar or (side, up) radii, t in 0..1.

    Both ends close with a rounded cap (two extra rings and a pole).  flat < 1 squashes the section in
    its local 'up' direction, which is how the flat blades of the scythes are made.
    """
    pos, tan = catmull(points, rings)
    # parallel-transport frames
    frames = []
    t0 = tan[0]
    ref = np.array(up, np.float64)
    if abs(np.dot(ref, t0)) > 0.95:
        ref = np.array((1, 0, 0), np.float64)
    nrm = np.cross(t0, ref)
    nrm /= np.linalg.norm(nrm)
    for k in range(rings + 1):
        if k > 0:
            axis = np.cross(tan[k - 1], tan[k])
            s = np.linalg.norm(axis)
            if s > 1e-8:
                axis /= s
                ang = math.atan2(s, np.dot(tan[k - 1], tan[k]))
                nrm = nrm * math.cos(ang) + np.cross(axis, nrm) * math.sin(ang) + axis * np.dot(axis, nrm) * (1 - math.cos(ang))
        nrm = nrm - tan[k] * np.dot(nrm, tan[k])
        nrm /= np.linalg.norm(nrm)
        frames.append((nrm.copy(), np.cross(tan[k], nrm)))

    def rad(t):
        r = radius(t)
        return (r, r * flat) if np.isscalar(r) else r

    ring_defs = []  # (centre, tangent, frame, rside, rup)
    caps_a = [(0.80, 0.55)]  # (advance in radii, radius scale): a blunt rounded end in one step
    caps_b = [(0.60, 0.80), (0.95, 0.38)]  # a fuller ball, for knees
    r0 = rad(0.0)
    if cap0:
        for adv, sc in reversed(caps_b if round0 else caps_a):
            ring_defs.append((pos[0] - tan[0] * adv * r0[0], 0, sc, r0))
        # pole handled below
    for k in range(rings + 1):
        ring_defs.append((pos[k], k, 1.0, rad(k / rings)))
    r1 = rad(1.0)
    if cap1:
        for adv, sc in (caps_b if round1 else caps_a):
            ring_defs.append((pos[-1] + tan[-1] * adv * r1[0], rings, sc, r1))
    # pole rows: the very first / last
    nrows = len(ring_defs)
    pole_start_point = pos[0] - tan[0] * r0[0] * 1.0 if cap0 else None
    pole_end_point = pos[-1] + tan[-1] * r1[0] * 1.0 if cap1 else None
    total_rows = nrows + (1 if cap0 else 0) + (1 if cap1 else 0)
    offset0 = 1 if cap0 else 0

    # lengthwise 'v' for uv: use arc length of the centre line plus caps
    def fn(u, v):
        j = int(round(v * (total_rows - 1)))
        if cap0 and j == 0:
            return tuple(pole_start_point)
        if cap1 and j == total_rows - 1:
            return tuple(pole_end_point)
        centre, k, sc, (rs, ru) = ring_defs[j - offset0]
        a = u * TAU
        n, b = frames[k]
        p = centre + (n * math.cos(a) * rs + b * math.sin(a) * ru) * sc
        if wobble:
            p = p + wobble(p, k / rings, a)
        return tuple(p)

    def at(u, v):
        j = int(round(v * (total_rows - 1)))
        if cap0 and j == 0:
            tt = 0.0
        elif cap1 and j == total_rows - 1:
            tt = 1.0
        else:
            tt = ring_defs[j - offset0][1] / rings
            if ring_defs[j - offset0][2] < 1.0:   # a cap ring keeps its end value
                tt = 0.0 if tt < 0.5 else 1.0
        return attr(u, tt) if attr else (0, 0, 0, 0)

    ch = grid(fn, sides, total_rows - 1, tile, closed_u=True, pole0=cap0, pole1=cap1, attr=at, mat=mat,
              uvfn=uvfn, tilefn=tilefn)
    return ch


def ellipsoid(centre, radii, tile, nu=12, nv=8, attr=None, mat=0, shape=None, exponent=2.0, uvfn=None):
    """An axis-aligned (super)ellipsoid; `shape(p)` may deform the result."""
    cx, cy, cz = centre
    rx, ry, rz = radii
    e = 2.0 / exponent

    def sp(x):
        return math.copysign(abs(x) ** e, x)

    def fn(u, v):
        th = u * TAU
        ph = (v - 0.5) * math.pi  # -pi/2 .. pi/2, v=0 is the +? pole: below (-Z)
        c = sp(math.cos(ph))
        p = np.array([cx + rx * c * sp(math.cos(th)), cy + ry * c * sp(math.sin(th)), cz + rz * sp(math.sin(ph))])
        if shape:
            p = np.array(shape(p))
        return tuple(p)

    return grid(fn, nu, nv, tile, pole0=True, pole1=True, attr=attr, mat=mat, uvfn=uvfn)


def merge(chunks):
    """Concatenate chunks sharing a material into one chunk (tiles stay per face)."""
    out = Chunk(chunks[0].default_tile, chunks[0].mat)
    for ch in chunks:
        base = len(out.verts)
        out.verts += ch.verts
        out.attrs += ch.attrs
        for f, uv, t in zip(ch.faces, ch.uvs, ch.tiles):
            out.add_face([i + base for i in f], uv, t)
    return out


# ------------------------------------------------------------------ parts ----

class Part:
    def __init__(self, name, pivot, parent=None, empty=False):
        self.name = name
        self.pivot = np.array(pivot, np.float64)
        self.parent = parent
        self.empty = empty
        self.chunks = []

    def add(self, *chunks):
        self.chunks += list(chunks)
        return self


class Atlas:
    def __init__(self, tiles):
        self.tiles = tiles                      # name -> (x, y, w, h) in px, y from the top
        self.names = list(tiles)
        self.pad = 3

    def uv_px(self, tile, uv):
        x, y, w, h = self.tiles[tile]
        p = self.pad
        u = min(max(uv[0], 0.0), 1.0)
        v = min(max(uv[1], 0.0), 1.0)
        return x + p + u * (w - 2 * p), y + p + (1 - v) * (h - 2 * p)

    def uv_blender(self, tile, uv):
        px, py = self.uv_px(tile, uv)
        return px / SIZE, 1.0 - py / SIZE


def rasterise(parts, atlas):
    """Fill per-texel position / normal / attributes / tile id buffers from the UV layout."""
    P = np.zeros((SIZE, SIZE, 3), np.float32)
    N = np.zeros((SIZE, SIZE, 3), np.float32)
    A = np.zeros((SIZE, SIZE, 4), np.float32)
    T = np.full((SIZE, SIZE), -1, np.int16)
    for part in parts:
        for ch in part.chunks:
            vn = ch.normals()
            va = np.array(ch.attrs, np.float32)
            vp = np.array(ch.verts, np.float64)
            for f, uv, tile in zip(ch.faces, ch.uvs, ch.tiles):
                tid = atlas.names.index(tile)
                for k in range(1, len(f) - 1):
                    ids = (f[0], f[k], f[k + 1])
                    pts = np.array([atlas.uv_px(tile, uv[i]) for i in (0, k, k + 1)])
                    x0 = int(max(math.floor(pts[:, 0].min() - 1), 0))
                    x1 = int(min(math.ceil(pts[:, 0].max() + 1), SIZE - 1))
                    y0 = int(max(math.floor(pts[:, 1].min() - 1), 0))
                    y1 = int(min(math.ceil(pts[:, 1].max() + 1), SIZE - 1))
                    gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
                    (ax, ay), (bx, by), (cx, cy) = pts
                    den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
                    if abs(den) < 1e-9:
                        continue
                    w0 = ((by - cy) * (gx - cx) + (cx - bx) * (gy - cy)) / den
                    w1 = ((cy - ay) * (gx - cx) + (ax - cx) * (gy - cy)) / den
                    w2 = 1 - w0 - w1
                    inside = (w0 >= -0.02) & (w1 >= -0.02) & (w2 >= -0.02)
                    if not inside.any():
                        continue
                    ys, xs = np.nonzero(inside)
                    a0, a1, a2 = w0[inside], w1[inside], w2[inside]
                    sl = (ys + y0, xs + x0)
                    P[sl] = (a0[:, None] * vp[ids[0]] + a1[:, None] * vp[ids[1]] + a2[:, None] * vp[ids[2]])
                    N[sl] = (a0[:, None] * vn[ids[0]] + a1[:, None] * vn[ids[1]] + a2[:, None] * vn[ids[2]])
                    A[sl] = (a0[:, None] * va[ids[0]] + a1[:, None] * va[ids[1]] + a2[:, None] * va[ids[2]])
                    T[sl] = tid
    # dilate into the padding so mip-maps and filtering do not bleed
    for _ in range(atlas.pad + 1):
        empty = T < 0
        if not empty.any():
            break
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            src_T = np.roll(T, (dy, dx), (0, 1))
            take = empty & (src_T >= 0)
            if take.any():
                for buf in (P, N, A):
                    buf[take] = np.roll(buf, (dy, dx), (0, 1))[take]
                T[take] = src_T[take]
                empty = T < 0
    nl = np.linalg.norm(N, axis=2, keepdims=True)
    N = N / np.maximum(nl, 1e-9)
    return P, N, A, T


def paint(parts, atlas, painters, background=(0.05, 0.04, 0.03)):
    """painters: tile name -> fn(P, N, A, uvish) returning (colour (n,3) sRGB 0..1, roughness (n,))."""
    P, N, A, T = rasterise(parts, atlas)
    color = np.ones((SIZE, SIZE, 3), np.float32) * np.array(background, np.float32)
    rough = np.ones((SIZE, SIZE), np.float32) * 0.8
    ys, xs = np.mgrid[0:SIZE, 0:SIZE]
    for name, fn in painters.items():
        tid = atlas.names.index(name)
        m = T == tid
        if not m.any():
            continue
        x, y, w, h = atlas.tiles[name]
        lu = ((xs[m] - x) / w).astype(np.float32)
        lv = (1 - (ys[m] - y) / h).astype(np.float32)
        c, r = fn(P[m], N[m], A[m], np.stack([lu, lv], 1))
        color[m] = np.clip(c, 0, 1)
        rough[m] = np.clip(r, 0.04, 1.0)
    return color, rough


# ------------------------------------------------------------- blender ----

def make_image(name, rgb_img, data=False):
    h, w = rgb_img.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=False)
    if data:
        img.colorspace_settings.name = 'Non-Color'
    rgba = np.ones((h, w, 4), np.float32)
    rgba[..., :3] = np.clip(rgb_img, 0, 1)
    rgba = rgba[::-1]  # Blender rows run bottom to top
    if not data:
        rgba[..., :3] = srgb_to_lin(rgba[..., :3])  # pixels are stored linear for sRGB images
    img.pixels.foreach_set(rgba.ravel())
    img.pack()
    return img


def save_preview(color, path):
    """Write the painted atlas as a PNG next to the previews (for review only)."""
    h, w = color.shape[:2]
    img = bpy.data.images.new('preview_tmp', w, h, alpha=False)
    rgba = np.ones((h, w, 4), np.float32)
    rgba[..., :3] = srgb_to_lin(np.clip(color, 0, 1))
    img.pixels.foreach_set(rgba[::-1].ravel())
    img.filepath_raw = path
    img.file_format = 'PNG'
    img.save()
    bpy.data.images.remove(img)


def textured_material(name, albedo, mr, specular=0.5):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = nodes['Principled BSDF']
    bsdf.inputs['Specular IOR Level'].default_value = specular
    tex = nodes.new('ShaderNodeTexImage')
    tex.image = albedo
    tex.interpolation = 'Linear'
    links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    t2 = nodes.new('ShaderNodeTexImage')
    t2.image = mr
    sep = nodes.new('ShaderNodeSeparateColor')
    links.new(t2.outputs['Color'], sep.inputs['Color'])
    links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
    links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])
    return mat


def eye_material(name, color_hex='#c88a2c', strength=0.8):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes['Principled BSDF']
    lin = srgb_to_lin(rgb(color_hex))
    bsdf.inputs['Base Color'].default_value = (*(lin * 0.25), 1)
    bsdf.inputs['Roughness'].default_value = 0.25
    bsdf.inputs['Emission Color'].default_value = (*lin, 1)
    bsdf.inputs['Emission Strength'].default_value = strength
    return mat


def build_scene(parts, materials, atlas):
    """Create objects, parents and meshes.  Returns {name: object}."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    return None


def create_objects(parts, materials, atlas):
    objs = {}
    order = list(parts)
    for part in order:
        if part.empty or not part.chunks:
            obj = bpy.data.objects.new(part.name, None)
            obj.empty_display_type = 'PLAIN_AXES'
            obj.empty_display_size = 0.04
        else:
            allv, allf, alluv, allmat = [], [], [], []
            for ch in part.chunks:
                base = len(allv)
                allv += [tuple(np.array(v) - part.pivot) for v in ch.verts]
                for f, uv, tile in zip(ch.faces, ch.uvs, ch.tiles):
                    allf.append(tuple(i + base for i in f))
                    alluv += [atlas.uv_blender(tile, u) for u in uv]
                    allmat.append(ch.mat)
            mesh = bpy.data.meshes.new(part.name + '_mesh')
            mesh.from_pydata(allv, [], allf)
            mesh.update()
            layer = mesh.uv_layers.new(name='UVMap')
            layer.data.foreach_set('uv', np.array(alluv, np.float32).ravel())
            mesh.polygons.foreach_set('material_index', allmat)
            mesh.polygons.foreach_set('use_smooth', [True] * len(allf))
            for m in materials:
                mesh.materials.append(m)
            obj = bpy.data.objects.new(part.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        objs[part.name] = obj
    for part in order:
        obj = objs[part.name]
        if part.parent:
            obj.parent = objs[part.parent]
            obj.location = tuple(part.pivot - next(p for p in order if p.name == part.parent).pivot)
        else:
            obj.location = tuple(part.pivot)
    return objs


def triangle_count(parts):
    return sum(ch.tri_count() for p in parts for ch in p.chunks)


def export_glb(path, quality=88):
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', export_yup=True, export_apply=False, export_animations=False,
        export_skins=False, export_image_format='JPEG', export_jpeg_quality=quality,
        export_materials='EXPORT', use_selection=False, export_cameras=False, export_lights=False)


def spike(base, direction, length, radius, tile, sides=4, attr=None):
    """A small cone (open at its base, which should sit inside a bigger surface)."""
    d = np.array(direction, np.float64)
    d /= np.linalg.norm(d)
    ref = np.array((0, 0, 1.0)) if abs(d[2]) < 0.9 else np.array((1.0, 0, 0))
    a = np.cross(d, ref)
    a /= np.linalg.norm(a)
    b = np.cross(d, a)
    base = np.array(base, np.float64)
    tip = base + d * length

    def fn(u, v):
        if v >= 1:
            return tuple(tip)
        return tuple(base + (a * math.cos(u * TAU) + b * math.sin(u * TAU)) * radius)

    ch = grid(fn, sides, 1, tile, pole1=True, attr=attr, orient=False)
    f = ch.faces[0]
    v = np.array(ch.verts)
    n = np.cross(v[f[1]] - v[f[0]], v[f[2]] - v[f[0]])
    cen = v[list(f)].mean(axis=0)
    radial = (cen - base) - d * np.dot(cen - base, d)
    if np.dot(n, radial) < 0:
        ch.faces = [tuple(reversed(x)) for x in ch.faces]
        ch.uvs = [tuple(reversed(x)) for x in ch.uvs]
    return ch
