"""
Re-open exported GLBs (parses the glTF JSON and binary buffers itself; Blender only supplies numpy) and report triangles, size, node tree, bounding box.

  blender -b --factory-startup --python validate_glb.py -- a.glb [b.glb ...]   (uses Blender's bundled numpy)

Glb axes: Y up, head toward -Z, right is +X.  Bounding box is the exact world-space box of every vertex.
"""
import json
import os
import struct
import sys

import numpy as np


def load(path):
    data = open(path, 'rb').read()
    magic, ver, total = struct.unpack('<4sII', data[:12])
    assert magic == b'glTF', 'not a GLB'
    off, js, binchunk = 12, None, None
    while off < len(data):
        n, t = struct.unpack('<II', data[off:off + 8])
        body = data[off + 8:off + 8 + n]
        if t == 0x4E4F534A:
            js = json.loads(body)
        elif t == 0x004E4942:
            binchunk = body
        off += 8 + n
    return js, binchunk


def accessor(js, binchunk, idx):
    a = js['accessors'][idx]
    bv = js['bufferViews'][a['bufferView']]
    comps = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    dt = {5120: 'i1', 5121: 'u1', 5122: 'i2', 5123: 'u2', 5125: 'u4', 5126: 'f4'}[a['componentType']]
    start = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    stride = bv.get('byteStride')
    item = np.dtype(dt).itemsize * comps
    if stride and stride != item:
        raw = np.frombuffer(binchunk, np.uint8, count=stride * a['count'], offset=start).reshape(a['count'], stride)[:, :item]
        arr = np.frombuffer(raw.tobytes(), dt).reshape(a['count'], comps)
    else:
        arr = np.frombuffer(binchunk, dt, count=a['count'] * comps, offset=start).reshape(a['count'], comps)
    return arr


def local_matrix(node):
    if 'matrix' in node:
        return np.array(node['matrix'], np.float64).reshape(4, 4).T
    m = np.eye(4)
    q = node.get('rotation', [0, 0, 0, 1])
    x, y, z, w = q
    r = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                  [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                  [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    s = np.array(node.get('scale', [1, 1, 1]))
    m[:3, :3] = r * s
    m[:3, 3] = node.get('translation', [0, 0, 0])
    return m


def report(path):
    js, binchunk = load(path)
    nodes = js['nodes']
    parent = {}
    for i, n in enumerate(nodes):
        for c in n.get('children', []):
            parent[c] = i
    roots = [i for i in range(len(nodes)) if i not in parent]
    world = {}

    def wm(i):
        if i not in world:
            m = local_matrix(nodes[i])
            world[i] = (wm(parent[i]) @ m) if i in parent else m
        return world[i]

    tris, pts = 0, []
    for i, n in enumerate(nodes):
        if 'mesh' in n:
            for prim in js['meshes'][n['mesh']]['primitives']:
                pos = accessor(js, binchunk, prim['attributes']['POSITION']).astype(np.float64)
                idx = accessor(js, binchunk, prim['indices']) if 'indices' in prim else None
                tris += (len(idx) if idx is not None else len(pos)) // 3
                p4 = np.hstack([pos, np.ones((len(pos), 1))])
                pts.append((p4 @ wm(i).T)[:, :3])
    pts = np.vstack(pts)
    lo, hi = pts.min(0), pts.max(0)
    print(f'== {os.path.basename(path)}')
    print(f'size {os.path.getsize(path) / 1024:.1f} KB, triangles {tris}, nodes {len(nodes)}, '
          f'meshes {len(js["meshes"])}, materials {len(js["materials"])}, images {len(js.get("images", []))}')
    for im in js.get('images', []):
        print('  image', im.get('mimeType'), im.get('name'))
    print(f'bbox (glTF Y-up) x {lo[0]:+.3f}..{hi[0]:+.3f}  y {lo[1]:+.3f}..{hi[1]:+.3f}  z {lo[2]:+.3f}..{hi[2]:+.3f}')
    print(f'  width {hi[0] - lo[0]:.3f} m, height {hi[1] - lo[1]:.3f} m, length {hi[2] - lo[2]:.3f} m '
          f'(head toward -Z: min z {lo[2]:+.3f} is the {"head side" if abs(lo[2]) > abs(hi[2]) else "tail side"} extreme)')
    head = next((i for i, n in enumerate(nodes) if n.get('name') == 'head'), None)
    if head is not None:
        print('  head node world position', np.round(wm(head)[:3, 3], 3))

    def show(i, depth=0):
        n = nodes[i]
        t = np.round(n.get('translation', [0, 0, 0]), 3).tolist()
        r = n.get('rotation')
        extra = ' mesh' if 'mesh' in n else ' empty'
        rot = '' if not r or max(abs(np.array(r[:3]))) < 1e-5 else f' rot={np.round(r, 3).tolist()}'
        print('  ' * (depth + 1) + f'{n.get("name")}  t={t}{rot}{extra}')
        for c in n.get('children', []):
            show(c, depth + 1)

    for r in roots:
        show(r)
    print('extensions used', js.get('extensionsUsed'), 'skins', len(js.get('skins', [])), 'animations', len(js.get('animations', [])))


for p in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]):
    report(p)
