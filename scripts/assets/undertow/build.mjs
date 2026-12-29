/**
 * Builds the Undertow from its distance field (figure.glsl): public/assets/characters/undertow.glb and the two textures of
 * each pose. Run from the project root: node scripts/assets/undertow/build.mjs
 */
import { readFileSync } from 'node:fs';
import { buildFigures } from '../field-figure.mjs';

const POSES = ['stand', 'sweep', 'grasp'];
/** The wrists in each pose, as in figure.glsl. */
const WRISTS = [[[0.92, 1, 0.72], [-0.92, 1, 0.52]], [[1.74, 1.78, 0.42], [-0.92, 1, 0.52]], [[0.62, 0.72, 1.42], [-0.62, 0.72, 1.42]]];

await buildFigures({
  generator: 'scripts/assets/undertow/build.mjs',
  file: 'undertow',
  field: readFileSync(new URL('./figure.glsl', import.meta.url), 'utf8'),
  names: ['body', 'arm'],
  poses: POSES,
  triangles: { stand: 5600, sweep: 5600, grasp: 5600 },
  only: (name, pose) => name === 'body' || pose === 'stand',
  count: (name, pose, usual) => (name === 'arm' ? 400 : usual),
  box: { x: [-1.45, 2.5], y: [-0.012, 3.42], z: [-1.08, 1.92] },
  h: 0.0135,
  tex: 1536,
  from: 1.95,
  baked: (name) => (name === 'body' ? POSES.map((p, i) => [i, p]) : []),
  detailWebp: { quality: 84 },
  // The hands.
  swell: (p, id, pose) => {
    if (id) return p;
    const w = WRISTS[pose].find((c) => Math.hypot(...p.map((v, a) => v - c[a])) < 0.5);
    return w ? p.map((v, a) => v + (v - w[a]) * 0.8) : p;
  },
});
