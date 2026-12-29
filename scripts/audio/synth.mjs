/** What World 2's sounds are made with: noise, tones, struck metal, bubbles and a short dark room. No recordings. Needs ffmpeg. */
import { spawnSync } from 'node:child_process';

export const RATE = 44100;
export const TAU = Math.PI * 2;
let seed = 1;
export const reseed = (n) => { seed = n; };
export const random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export const between = (a, b) => a + (b - a) * random();
export const make = (seconds) => new Float32Array(Math.round(seconds * RATE));
export const smooth = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
/** Straight lines between [second, value] points. */
export const line = (points) => (t) => {
  if (t <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [[a, x], [b, y]] = [points[i - 1], points[i]];
    if (t <= b) return x + ((y - x) * (t - a)) / (b - a);
  }
  return points.at(-1)[1];
};
/** Noise through a two-pole filter whose centre moves: `f` and `gain` are functions of time. */
export function noise(out, at, seconds, { f, q = 0.8, gain, kind = 'band' }) {
  const from = Math.round(at * RATE);
  let [low, band] = [0, 0];
  for (let i = 0; i < seconds * RATE && from + i < out.length; i++) {
    const t = i / RATE;
    const k = 2 * Math.sin((Math.PI * Math.min(f(t), RATE / 7)) / RATE);
    const high = random() * 2 - 1 - low - band / q;
    band += k * high;
    low += k * band;
    out[from + i] += gain(t) * (kind === 'low' ? low : kind === 'high' ? high : band);
  }
}
/** A tone whose pitch and strength move. */
export function tone(out, at, seconds, { f, gain, phase = random() * TAU }) {
  const from = Math.round(at * RATE);
  let p = phase;
  for (let i = 0; i < seconds * RATE && from + i < out.length; i++) {
    const t = i / RATE;
    p += (TAU * f(t)) / RATE;
    out[from + i] += gain(t) * Math.sin(p);
  }
}
/** Something struck: a few dying tones that do not agree with each other. */
export function struck(out, at, { f, ratios, ring, amp, attack = 0.002 }) {
  ratios.forEach((r, n) => {
    const life = ring / (1 + n * 0.55);
    const pitch = f * r * between(0.99, 1.01);
    tone(out, at, life * 6, { f: () => pitch, gain: (t) => (amp / (1 + n * 0.7)) * Math.min(1, t / attack) * Math.exp(-t / life) });
  });
}
export const IRON = [1, 2.32, 3.87, 5.4, 7.1];
export const BRONZE = [0.5, 1, 1.19, 1.5, 2, 2.74, 4.1];
export const GLASS = [1, 2.71, 5.15];
/** One link knocking on another. */
export const link = (out, at, amp, f = between(700, 1500)) => {
  struck(out, at, { f, ratios: IRON, ring: between(0.02, 0.06), amp });
  noise(out, at, 0.03, { f: () => 3200, q: 0.7, gain: (t) => amp * 0.7 * Math.exp(-t / 0.006) });
};
/** Air coming up: each bubble rings a little higher as it shrinks. */
export const bubble = (out, at, f, amp) => {
  const life = 0.012 + 9 / f;
  tone(out, at, life * 6, { f: (t) => f * (1 + (0.5 * t) / life / 6), gain: (t) => amp * Math.min(1, t / 0.003) * Math.exp(-t / life), phase: 0 });
};
export function bubbles(out, at, seconds, { count, f, amp, grow = 0 }) {
  for (let i = 0; i < count; i++) {
    const k = random() ** (1 / (1 + grow));
    bubble(out, at + k * seconds, f[0] * (f[1] / f[0]) ** random(), amp * between(0.3, 1) * (grow ? 0.4 + 0.6 * k : 1));
  }
}
/** Iron that turns under a weight: slipping and catching, quicker as it goes. */
export function creak(out, at, seconds, { f, amp, body }) {
  let t = 0;
  while (t < seconds) {
    const k = t / seconds;
    struck(out, at + t, { f: body * between(0.97, 1.03) * (1 + 0.12 * k), ratios: [1, 1.71, 2.9], ring: 0.018, amp: amp * Math.sin(Math.PI * Math.min(1, k * 0.92 + 0.06)) * between(0.6, 1) });
    t += (1 / (f[0] + (f[1] - f[0]) * k)) * between(0.75, 1.3);
  }
}
/** The night round it: a short, dark tail. */
export function room(dry, { size = 1, wet = 0.22, tail = 1 }) {
  const out = make(dry.length / RATE + tail);
  out.set(dry);
  for (const ms of [29.7, 37.1, 41.1, 43.7, 53.3, 61.9]) {
    const d = Math.round((ms * size * RATE) / 1000);
    const loop = new Float32Array(d);
    let dull = 0;
    for (let i = 0, j = 0; i < out.length; i++, j = (j + 1) % d) {
      dull += (loop[j] - dull) * 0.32;
      loop[j] = (dry[i] ?? 0) + dull * 0.8;
      if (i >= d) out[i] += (wet / 2.4) * dull;
    }
  }
  return out;
}
export const whoosh = (out, at, seconds, amp, [a, b, c]) =>
  noise(out, at, seconds, { f: line([[0, a], [seconds * 0.55, b], [seconds, c]]), q: 1.1, gain: (t) => amp * Math.sin(Math.PI * Math.min(1, t / seconds)) ** 1.6 });
export const water = (out, at, seconds, amp, f, shape) => {
  noise(out, at, seconds, { f, q: 0.6, gain: (t) => amp * shape(t) });
  noise(out, at, seconds, { f: (t) => f(t) * 3.4, q: 0.5, kind: 'band', gain: (t) => amp * 0.45 * shape(t) ** 1.5 });
};
export const deep = (out, at, seconds, f0, f1, amp) => tone(out, at, seconds, { f: (t) => f0 + (f1 - f0) * (t / seconds), gain: (t) => amp * Math.sin(Math.PI * Math.min(1, t / seconds)) ** 1.3 });

/** A loop without a seam: everything in it turns a whole number of times. */
export function loop(out, build) {
  const n = out.length;
  const seconds = n / RATE;
  build({
    hum(f, amp) { const turns = Math.round(f * seconds); const p = random() * TAU; const slow = 1 + Math.floor(random() * 3); for (let i = 0; i < n; i++) out[i] += amp * (0.85 + 0.15 * Math.sin((TAU * slow * i) / n + p)) * Math.sin((TAU * turns * i) / n + p); },
    rub(f, amp) { for (let j = 0; j < 120; j++) { const turns = Math.round(f * between(0.6, 1.5) * seconds); const p = random() * TAU; for (let i = 0; i < n; i++) out[i] += (amp / 6) * (1 + 0.6 * Math.sin((TAU * 4 * i) / n)) * Math.sin((TAU * turns * i) / n + p); } },
    ticks(count, amp, f) { for (let k = 0; k < count; k++) { const one = make(0.4); struck(one, 0, { f: f * (k % 2 ? 0.94 : 1), ratios: IRON.slice(0, 3), ring: 0.025, amp }); const from = Math.round(((k + 0.5) / count) * n); one.forEach((v, i) => (out[(from + i) % n] += v)); } },
  }, 0);
}

export function write(folder, name, sound) {
  const pcm = Buffer.alloc(sound.length * 2);
  sound.forEach((v, i) => pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), i * 2));
  const made = spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 's16le', '-ar', `${RATE}`, '-ac', '1', '-i', '-', '-b:a', '112k', `${folder}/${name}.mp3`], { input: pcm });
  if (made.status !== 0) throw new Error(made.stderr.toString());
}
export const peakOf = (s) => s.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
/** Loudest stretch of a fifth of a second. */
export const strength = (s) => {
  const w = RATE / 5;
  let [sum, best] = [0, 0];
  for (let i = 0; i < s.length; i++) {
    sum += s[i] ** 2 - (i >= w ? s[i - w] ** 2 : 0);
    best = Math.max(best, sum);
  }
  return Math.sqrt(best / w);
};

export const put = (out, s, at, gain = 1) => { const from = Math.round(at * RATE); for (let i = 0; i < s.length && from + i < out.length; i++) out[from + i] += s[i] * gain; };
export const looped = (out, s, from, to, gain) => { for (let i = Math.round(from * RATE); i < to * RATE && i < out.length; i++) out[i] += s[i % s.length] * gain(i / RATE); };
