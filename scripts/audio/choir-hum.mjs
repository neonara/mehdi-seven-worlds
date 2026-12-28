/**
 * The Drowned Choir's hum: one closed-mouth note for each figure, made from nothing (no recording). Together they are the
 * chord of the approved design sheet. Run from the project root: node scripts/audio/choir-hum.mjs (needs ffmpeg)
 *
 * Every part of the sound turns a whole number of times in LOOP seconds, so it has no seam wherever it is cut. The file
 * carries MARGIN more at both ends, which keeps the encoder's padding out of the loop.
 */
import { spawnSync } from 'node:child_process';

const RATE = 44100;
const LOOP = 12;
const MARGIN = 0.5;
const TAU = Math.PI * 2;
/** note: Hz. mouth: the resonances of a closed mouth and nose, [Hz, width, strength]. */
const VOICES = {
  coat: { note: 110, seed: 3, mouth: [[230, 90, 1], [560, 160, 0.3], [1050, 240, 0.13], [2150, 400, 0.03]] },
  cap: { note: 165, seed: 11, mouth: [[270, 100, 1], [640, 180, 0.28], [1180, 260, 0.12], [2350, 420, 0.03]] },
  dress: { note: 261.75, seed: 23, mouth: [[300, 120, 1], [760, 200, 0.24], [1320, 300, 0.1], [2600, 450, 0.025]] },
};

const seeded = (a) => () => {
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
/** A slow wander that comes back to where it began: turns `from`..`to` times in the loop. */
const wander = (random, from, to) => {
  const parts = [];
  for (let n = from; n <= to; n++) parts.push([n, random() * TAU, 1 / Math.sqrt(to - from + 1)]);
  return (t) => parts.reduce((s, [n, p, a]) => s + a * Math.sin((TAU * n * t) / LOOP + p), 0);
};

for (const [name, { note, seed, mouth }] of Object.entries(VOICES)) {
  const random = seeded(seed);
  const n = LOOP * RATE;
  const out = new Float64Array(n);
  // Two throats a hair apart, so the note moves in itself like water.
  for (const [shift, level] of [[-1, 0.62], [1, 0.38]]) {
    const f0 = Math.round(note * LOOP + shift) / LOOP;
    const drift = wander(random, 2, 7);
    const swell = wander(random, 1, 4);
    const vibrato = Math.round(4.6 * LOOP + shift * 2);
    const vp = random() * TAU;
    const partials = [];
    for (let k = 1; k * f0 < 3800; k++) {
      const f = k * f0;
      const through = mouth.reduce((s, [c, w, a]) => s + a / (1 + ((f - c) / w) ** 2), 0);
      partials.push([k, (through * level) / k ** 0.55, random() * TAU]);
    }
    for (let i = 0; i < n; i++) {
      const t = i / RATE;
      // The phase itself is bent, not the pitch, so that it closes exactly.
      const phase = TAU * f0 * t + f0 * (0.0011 * Math.sin((TAU * vibrato * t) / LOOP + vp) + 0.009 * drift(t));
      const loud = 0.78 + 0.2 * swell(t);
      let v = 0;
      for (const [k, a, p] of partials) v += a * Math.sin(k * phase + p);
      out[i] += v * loud;
    }
  }
  // Breath through the nose, faint: a band of close tones with chance phases, which also closes.
  const breath = wander(random, 1, 3);
  for (let j = 0; j < 260; j++) {
    const c = Math.round((500 + 1900 * random()) * LOOP);
    const p = random() * TAU;
    for (let i = 0; i < n; i++) out[i] += 0.0016 * (1 + 0.6 * breath(i / RATE)) * Math.sin((TAU * c * i) / n + p);
  }
  const rms = Math.sqrt(out.reduce((s, v) => s + v * v, 0) / n);
  const total = Math.round((LOOP + 2 * MARGIN) * RATE);
  const pcm = Buffer.alloc(total * 2);
  let peak = 0;
  for (let i = 0; i < total; i++) {
    const v = out[(((i - MARGIN * RATE) % n) + n) % n] * (0.11 / rms);
    peak = Math.max(peak, Math.abs(v));
    pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), i * 2);
  }
  const file = `public/assets/harbour-audio/choir-hum-${name}.mp3`;
  const made = spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 's16le', '-ar', `${RATE}`, '-ac', '1', '-i', '-', '-b:a', '80k', file], { input: pcm });
  if (made.status !== 0) throw new Error(made.stderr.toString());
  console.log(file, `peak ${peak.toFixed(2)}`);
}
