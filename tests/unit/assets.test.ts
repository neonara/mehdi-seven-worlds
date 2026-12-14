import { existsSync, statSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS module shared with the asset scripts
import { MODELS } from '../../scripts/assets/manifest.mjs';
import { ASSETS, TEXTURE_MAPS, TEXTURE_SETS, texturePath } from '../../src/core/assets';

const file = (path: string) => `public/${path}`;

describe('shipped assets', () => {
  it('has every file the registry names', () => {
    const paths = [
      ...Object.values(ASSETS),
      ...TEXTURE_SETS.flatMap((set) => TEXTURE_MAPS.map((map) => texturePath(set, map))),
    ];
    expect(paths.filter((p) => !existsSync(file(p)))).toEqual([]);
  });

  it('keeps every approved model present and within its triangle budget', async () => {
    await MeshoptDecoder.ready;
    const io = new NodeIO()
      .registerExtensions(ALL_EXTENSIONS)
      .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
    for (const { out, maxTris } of MODELS as { out: string; maxTris: number }[]) {
      const path = file(`assets/${out}`);
      expect(statSync(path).size, out).toBeGreaterThan(0);
      let triangles = 0;
      for (const mesh of (await io.read(path)).getRoot().listMeshes()) {
        for (const p of mesh.listPrimitives()) {
          triangles += (p.getIndices() ?? p.getAttribute('POSITION')!).getCount() / 3;
        }
      }
      expect(triangles, out).toBeLessThanOrEqual(maxTris);
    }
  });
});
