/**
 * Builds the Drowned Choir from their distance fields (figures.glsl): public/assets/characters/choir.glb and the two
 * textures of each figure. Run from the project root: node scripts/assets/choir/build.mjs
 */
import { readFileSync } from 'node:fs';
import { buildFigures } from '../field-figure.mjs';

const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

await buildFigures({
  generator: 'scripts/assets/choir/build.mjs',
  file: 'choir-fight',
  field: readFileSync(new URL('./figures.glsl', import.meta.url), 'utf8'),
  names: ['coat', 'dress', 'cap'],
  poses: ['stand', 'left', 'right', 'reach', 'kneel'],
  // Standing figures are seen close, in light. Strides are only ever seen in the dark, from 7 m or more.
  triangles: { reach: 4900, kneel: 4900 },
  box: { x: [-0.48, 0.48], y: [-0.012, 1.808], z: [-0.6, 0.8] },
  h: 0.0065,
  tex: 1024,
  from: 0.9,
  baked: (name) => [[3, `${name}-reach`], [4, `${name}-kneel`]],
  detailWebp: { nearLossless: true, quality: 60 },
  // The face and hands.
  swell: ([x, y, z], id, pose) => {
    const drop = pose === 4 ? 0.44 : 0;
    const top = (id === 2 ? 1.36 : 1.45) - drop;
    const head = smooth(top, top + 0.08, y) * (Math.abs(x) < 0.15 ? 1 : 0);
    const hand = pose === 3 ? smooth(0.4, 0.46, z) : id === 1 ? smooth(0.14, 0.2, z) * smooth(0.78, 0.82, y + drop) * smooth(1, 0.96, y + drop) : smooth(0.2, 0.225, Math.abs(x)) * smooth(0.83, 0.8, y + drop) * smooth(0.55, 0.57, y + drop);
    const c = head ? [0, top + 0.15, 0.15] : pose === 3 ? [Math.sign(x) * 0.14, 1.28, 0.5] : [id === 1 ? 0 : Math.sign(x) * 0.25, 0.75 - drop, id === 1 ? 0.2 : 0.05];
    const k = head * 1.5 + hand * 0.6;
    return [x, y, z].map((v, a) => v + (v - c[a]) * k);
  },
});
