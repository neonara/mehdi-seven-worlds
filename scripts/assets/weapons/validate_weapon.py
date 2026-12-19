"""
Reads an exported weapon GLB with the standard library only and prints what the game will see:
triangle count, file size, node tree, textures, and the bounds in the game's axes (muzzle must be the most negative Z).

  python3 -I scripts/assets/weapons/validate_weapon.py public/assets/weapons/handgun.glb [...]
"""
import json
import struct
import sys


def read(path):
    data = open(path, 'rb').read()
    magic, version, length = struct.unpack('<4sII', data[:12])
    assert magic == b'glTF' and length == len(data), 'not a GLB or truncated'
    pos, doc, blob = 12, None, b''
    while pos < len(data):
        size, kind = struct.unpack('<I4s', data[pos:pos + 8])
        chunk = data[pos + 8:pos + 8 + size]
        if kind == b'JSON':
            doc = json.loads(chunk)
        elif kind == b'BIN\0':
            blob = chunk
        pos += 8 + size
    return data, doc, blob


def matmul(a, b):
    return [[sum(a[i][k] * b[k][j] for k in range(4)) for j in range(4)] for i in range(4)]


def local(node):
    if 'matrix' in node:
        m = node['matrix']
        return [[m[c * 4 + r] for c in range(4)] for r in range(4)]
    t = node.get('translation', [0, 0, 0])
    x, y, z, w = node.get('rotation', [0, 0, 0, 1])
    s = node.get('scale', [1, 1, 1])
    r = [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
         [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
         [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]
    return [[r[i][j] * s[j] for j in range(3)] + [t[i]] for i in range(3)] + [[0, 0, 0, 1]]


for path in sys.argv[1:]:
    data, doc, blob = read(path)
    acc, nodes = doc['accessors'], doc['nodes']
    tris = 0
    lo, hi = [1e9] * 3, [-1e9] * 3
    print(f'== {path}: {len(data) / 1024:.0f} KiB, generator {doc["asset"].get("generator")}')

    def walk(i, parent, depth, per_node):
        node = nodes[i]
        world = matmul(parent, local(node))
        own = 0
        if 'mesh' in node:
            for prim in doc['meshes'][node['mesh']]['primitives']:
                own += acc[prim['indices']]['count'] // 3
                a = acc[prim['attributes']['POSITION']]
                for corner in range(8):
                    p = [(a['max'] if corner >> k & 1 else a['min'])[k] for k in range(3)] + [1]
                    w = [sum(world[r][c] * p[c] for c in range(4)) for r in range(3)]
                    for k in range(3):
                        lo[k], hi[k] = min(lo[k], w[k]), max(hi[k], w[k])
        per_node.append(own)
        pos = [round(world[r][3], 4) for r in range(3)]
        print('  ' * depth + f'- {node.get("name")}  tris={own}  pos={pos}'
              + ('  rot' if 'rotation' in node else '') + ('  [empty]' if 'mesh' not in node else ''))
        for c in node.get('children', []):
            walk(c, world, depth + 1, per_node)

    counts = []
    ident = [[1 if i == j else 0 for j in range(4)] for i in range(4)]
    for root in doc['scenes'][0]['nodes']:
        walk(root, ident, 0, counts)
    print(f'triangles: {sum(counts)}')
    print('bounds min', [round(v, 4) for v in lo], 'max', [round(v, 4) for v in hi])
    print(f'size x={hi[0] - lo[0]:.3f} y={hi[1] - lo[1]:.3f} length(z)={hi[2] - lo[2]:.3f} m;'
          f' muzzle side z_min={lo[2]:.3f} z_max={hi[2]:.3f}')
    for m in doc.get('materials', []):
        print('material', m['name'], {k: v for k, v in m.items() if k != 'name'})
    for img in doc.get('images', []):
        view = doc['bufferViews'][img['bufferView']]
        print('image', img.get('name'), img['mimeType'], f'{view["byteLength"] / 1024:.0f} KiB')
    print('extensions', doc.get('extensionsUsed'))
