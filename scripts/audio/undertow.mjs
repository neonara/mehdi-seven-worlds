/**
 * The Undertow's sounds, two candidates for each moment, made from nothing (no recording). For the owner to choose from; A of each was
 * picked on 29 December 2026. Run from the project root (needs ffmpeg): node scripts/audio/undertow.mjs <folder>
 * The game's own files: node scripts/audio/undertow.mjs public/assets/harbour-audio --ship
 *
 * Nothing starts at full strength: the design promises no sudden loud sound. Lengths follow undertow.config.ts.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { between, BRONZE, bubbles, creak, deep, GLASS, IRON, line, link, loop, looped, make, noise, peakOf, put, random, RATE, reseed, room, smooth, strength, struck, tone, water, whoosh, write } from './synth.mjs';

const DIR = process.argv[2];
if (!DIR) throw new Error('which folder?');

/** id: [seconds, how loud against the others, what each candidate does, loops?] */
const SOUNDS = {
  rise: [2.4, 0.8, {
    a(o) { water(o, 0, 2.2, 0.5, line([[0, 180], [1.1, 700], [2.2, 320]]), (t) => smooth(t / 0.9) * (1 - smooth((t - 1.2) / 1))); bubbles(o, 0, 1.4, { count: 38, f: [140, 700], amp: 0.13, grow: 1 }); deep(o, 0, 1.6, 42, 58, 0.35); for (let i = 0; i < 7; i++) link(o, 1.1 + i * 0.12 + between(0, 0.06), 0.05); },
    b(o) { deep(o, 0, 2.2, 34, 70, 0.6); deep(o, 0.1, 1.9, 68, 104, 0.2); bubbles(o, 0.1, 1.6, { count: 14, f: [90, 260], amp: 0.3, grow: 1 }); water(o, 0.9, 1.4, 0.3, line([[0, 900], [1.4, 260]]), (t) => smooth(t / 0.25) * Math.exp(-t / 0.5)); },
  }],
  drag: [0.85, 0.55, {
    a(o) { noise(o, 0.25, 0.55, { f: line([[0, 420], [0.25, 780], [0.55, 350]]), q: 0.9, gain: (t) => 0.3 * Math.sin(Math.PI * Math.min(1, t / 0.55)) }); for (let i = 0; i < 9; i++) link(o, 0.28 + i * 0.05 + between(0, 0.025), between(0.05, 0.13)); },
    b(o) { water(o, 0.2, 0.62, 0.32, line([[0, 240], [0.3, 560], [0.6, 260]]), (t) => Math.sin(Math.PI * Math.min(1, t / 0.6))); deep(o, 0.22, 0.5, 60, 46, 0.3); for (let i = 0; i < 3; i++) link(o, 0.4 + i * 0.13, 0.05, between(420, 700)); },
  }],
  sweep: [1.7, 0.85, {
    a(o) { let t = 0.02; while (t < 0.98) { link(o, t, 0.05 + 0.17 * t); t += 0.085 - 0.05 * t; } tone(o, 0.3, 0.75, { f: (s) => 150 + 130 * s, gain: (s) => 0.07 * smooth(s / 0.6) * (1 - smooth((s - 0.6) / 0.15)) }); whoosh(o, 0.84, 0.5, 0.75, [260, 1250, 300]); for (let i = 0; i < 9; i++) link(o, 1.08 + i * 0.045, 0.16 * Math.exp(-i / 4)); },
    b(o) { creak(o, 0.05, 0.95, { f: [16, 60], amp: 0.22, body: 310 }); for (let i = 0; i < 5; i++) link(o, 0.1 + i * 0.19, 0.11, between(380, 640)); whoosh(o, 0.84, 0.55, 0.85, [140, 620, 160]); deep(o, 0.9, 0.4, 84, 50, 0.4); },
  }],
  grasp: [1.5, 0.85, {
    a(o) { bubbles(o, 0, 0.68, { count: 46, f: [240, 1100], amp: 0.2, grow: 1.6 }); water(o, 0.6, 0.7, 0.55, line([[0, 420], [0.12, 1700], [0.7, 380]]), (t) => smooth(t / 0.07) * Math.exp(-t / 0.17)); bubbles(o, 0.85, 0.5, { count: 9, f: [300, 900], amp: 0.09 }); },
    b(o) { bubbles(o, 0, 0.68, { count: 15, f: [100, 330], amp: 0.4, grow: 1.4 }); deep(o, 0.45, 0.5, 58, 96, 0.45); water(o, 0.62, 0.8, 0.42, line([[0, 260], [0.15, 900], [0.8, 200]]), (t) => smooth(t / 0.1) * Math.exp(-t / 0.24)); },
  }],
  wave: [3.4, 0.95, {
    a(o) { water(o, 0, 1.25, 0.24, line([[0, 900], [1.2, 260]]), (t) => smooth(t / 1.1)); deep(o, 0.1, 1.5, 40, 62, 0.4); water(o, 1.14, 2.1, 0.75, line([[0, 380], [0.25, 1150], [1.5, 620], [2.1, 300]]), (t) => smooth(t / 0.16) * (1 - smooth((t - 0.5) / 1.6)) * (0.85 + 0.15 * Math.sin(t * 23))); deep(o, 1.12, 0.6, 72, 40, 0.5); },
    b(o) { deep(o, 0, 1.4, 30, 74, 0.6); noise(o, 0.2, 1, { f: () => 210, q: 1.6, gain: (t) => 0.32 * smooth(t / 0.9) }); water(o, 1.12, 2.2, 0.5, line([[0, 200], [0.3, 520], [2.2, 180]]), (t) => smooth(t / 0.2) * (1 - smooth((t - 0.6) / 1.6))); deep(o, 1.1, 1.2, 60, 32, 0.7); },
  }],
  held: [1.9, 0.7, {
    a(o) { noise(o, 0, 0.7, { f: line([[0, 900], [0.4, 3400], [0.7, 5000]]), q: 0.7, gain: (t) => 0.09 * Math.sin(Math.PI * Math.min(1, t / 0.7)) }); struck(o, 0.05, { f: 392, ratios: [1, 2, 3], ring: 0.5, amp: 0.09, attack: 0.12 }); creak(o, 0.2, 0.9, { f: [22, 44], amp: 0.24, body: 540 }); link(o, 1.12, 0.22, 620); },
    b(o) { deep(o, 0, 0.8, 110, 70, 0.35); creak(o, 0.12, 1.1, { f: [12, 26], amp: 0.34, body: 250 }); struck(o, 1.24, { f: 210, ratios: IRON, ring: 0.16, amp: 0.26, attack: 0.004 }); },
  }],
  take: [1.8, 0.7, {
    a(o) { link(o, 0.02, 0.2, 980); struck(o, 0.05, { f: 1320, ratios: GLASS, ring: 0.2, amp: 0.16 }); struck(o, 0.16, { f: 1760, ratios: GLASS, ring: 0.16, amp: 0.08 }); struck(o, 0.12, { f: 523.25, ratios: [1, 1.5, 2], ring: 0.42, amp: 0.13, attack: 0.09 }); },
    b(o) { link(o, 0.02, 0.24, 520); link(o, 0.13, 0.13, 640); struck(o, 0.1, { f: 261.6, ratios: [1, 2, 3], ring: 0.5, amp: 0.2, attack: 0.12 }); noise(o, 0.1, 0.8, { f: line([[0, 500], [0.3, 1100], [0.8, 700]]), q: 0.8, gain: (t) => 0.1 * Math.sin(Math.PI * Math.min(1, t / 0.8)) }); },
  }],
  set: [1.8, 0.65, {
    a(o) { link(o, 0.03, 0.18, 760); struck(o, 0.06, { f: 220, ratios: BRONZE, ring: 0.45, amp: 0.13 }); noise(o, 0.25, 1, { f: line([[0, 700], [0.25, 1700], [1, 800]]), q: 0.7, gain: (t) => 0.14 * smooth(t / 0.15) * Math.exp(-t / 0.4) }); },
    b(o) { struck(o, 0.03, { f: 330, ratios: BRONZE, ring: 0.6, amp: 0.17 }); struck(o, 0.22, { f: 495, ratios: BRONZE, ring: 0.4, amp: 0.07, attack: 0.03 }); },
  }],
  drown: [3.6, 0.8, {
    a(o) { noise(o, 0, 1.6, { f: line([[0, 3800], [1.5, 500]]), q: 0.6, gain: (t) => 0.3 * smooth(t / 0.08) * Math.exp(-t / 0.55) }); tone(o, 0, 3, { f: (t) => 196 * 2 ** (-t / 2.4), gain: (t) => 0.2 * smooth(t / 0.2) * (1 - smooth((t - 0.8) / 2.1)) }); tone(o, 0, 3, { f: (t) => 294 * 2 ** (-t / 2.2), gain: (t) => 0.09 * smooth(t / 0.2) * (1 - smooth((t - 0.6) / 1.9)) }); bubbles(o, 0.5, 2, { count: 16, f: [110, 420], amp: 0.14 }); },
    b(o) { deep(o, 0, 3.4, 66, 28, 0.75); water(o, 0, 2.6, 0.4, line([[0, 1200], [2.4, 140]]), (t) => smooth(t / 0.2) * (1 - smooth((t - 0.4) / 2.1))); },
  }],
  lens: [6, 0.3, {
    a(o) { loop(o, (p, t) => { p.hum(54, 0.3); p.hum(108, 0.12); p.hum(163, 0.05); p.ticks(12, 0.09, 900); }); },
    b(o) { loop(o, (p) => { p.hum(41, 0.34); p.hum(82, 0.16); p.rub(330, 0.06); p.ticks(4, 0.12, 380); }); },
  }, true],
  under: [5.2, 0.95, {
    a(o) { water(o, 0, 5, 0.42, line([[0, 260], [2.4, 640], [5, 150]]), (t) => smooth(t / 1.6) * (1 - smooth((t - 3.2) / 1.7))); deep(o, 0, 5, 64, 30, 0.6); for (let i = 0; i < 26; i++) link(o, 0.4 + 3.4 * random(), between(0.03, 0.12), between(420, 1100)); bubbles(o, 2.2, 2.8, { count: 46, f: [120, 620], amp: 0.17 }); },
    b(o) { deep(o, 0, 5, 52, 27, 0.8); deep(o, 0.4, 4, 104, 56, 0.24); creak(o, 0.4, 3, { f: [7, 15], amp: 0.22, body: 170 }); bubbles(o, 3, 2, { count: 12, f: [80, 240], amp: 0.34 }); },
  }],
  relight: [4.2, 0.75, {
    a(o) { noise(o, 0, 2.4, { f: line([[0, 300], [0.9, 1500], [2.4, 700]]), q: 0.6, gain: (t) => 0.26 * smooth(t / 0.7) * (1 - smooth((t - 0.8) / 1.5)) }); [130.8, 196, 261.6, 392].forEach((f, i) => tone(o, 0.2 + i * 0.28, 3.6 - i * 0.28, { f: () => f, gain: (t) => (0.15 / (1 + i * 0.35)) * smooth(t / 1.1) * (1 - smooth((t - 1.5) / (2 - i * 0.28))) })); },
    b(o) { deep(o, 0, 3.4, 65.4, 65.4, 0.45); [130.8, 164.8, 196].forEach((f) => tone(o, 0.4, 3.6, { f: (t) => f + 0.3 * Math.sin(t * 5), gain: (t) => 0.11 * smooth(t / 1.4) * (1 - smooth((t - 1.8) / 1.7)) })); struck(o, 0.3, { f: 261.6, ratios: BRONZE, ring: 0.9, amp: 0.08, attack: 0.05 }); },
  }],
  gone: [2.6, 0.5, {
    a(o) { struck(o, 0, { f: 784, ratios: [1, 2.01, 3.02], ring: 0.55, amp: 0.2, attack: 0.05 }); struck(o, 0.12, { f: 1175, ratios: [1, 2.01], ring: 0.4, amp: 0.08, attack: 0.05 }); noise(o, 0, 1.4, { f: line([[0, 2200], [1.4, 6000]]), q: 0.6, gain: (t) => 0.045 * Math.sin(Math.PI * Math.min(1, t / 1.4)) }); },
    b(o) { noise(o, 0, 1.8, { f: line([[0, 500], [0.8, 1250], [1.8, 2100]]), q: 2.2, gain: (t) => 0.24 * Math.sin(Math.PI * Math.min(1, t / 1.8)) ** 1.4 }); tone(o, 0, 1.9, { f: (t) => 392 + 26 * smooth(t / 1.8), gain: (t) => 0.11 * Math.sin(Math.PI * Math.min(1, t / 1.9)) ** 2 }); },
  }],
};

/**
 * A higher layer for two that lie mostly below what a phone can play, laid over version A, which is itself unchanged. Asked for on
 * 29 December 2026, and put in the game the same day once heard: `--ship` uses it.
 */
const LAYERS = {
  lens: (o) => loop(o, (p) => { p.hum(326, 0.06); p.hum(434, 0.044); p.hum(652, 0.02); p.rub(620, 0.06); }),
  under(o) {
    water(o, 0.2, 4.7, 0.6, line([[0, 520], [2.2, 1150], [4.7, 380]]), (t) => smooth(t / 1.6) * (1 - smooth((t - 2.9) / 1.7)));
    for (const [f, amp] of [[256, 0.2], [384, 0.17], [512, 0.1]]) tone(o, 0, 5, { f: (t) => f * (1 - 0.53 * (t / 5)), gain: (t) => amp * Math.sin(Math.PI * Math.min(1, t / 5)) ** 1.3 });
    bubbles(o, 2.4, 2.4, { count: 26, f: [420, 1100], amp: 0.2 });
  },
};
const made = {};
const report = [];
Object.entries(SOUNDS).forEach(([id, [seconds, level, kinds, loops]], n) => {
  for (const kind of ['a', 'b']) {
    reseed(1000 * (n + 1) + kind.charCodeAt(0));
    const dry = make(seconds);
    kinds[kind](dry);
    let s = loops ? dry : room(dry, { size: 1.15, wet: 0.2, tail: 0.9 });
    // The same strength for both candidates, so that neither is chosen for being louder.
    const k = Math.min((0.2 * level) / strength(s), (0.89) / peakOf(s));
    s = s.map((v) => v * k);
    if (kind === 'a' && LAYERS[id]) {
      const layer = make(seconds);
      LAYERS[id](layer);
      const wet = loops ? layer : room(layer, { size: 1.15, wet: 0.2, tail: 0.9 });
      made[`${id}-c`] = s.map((v, i) => v + wet[i] * k);
    }
    if (!loops) for (let i = 0; i < 0.3 * RATE; i++) s[s.length - 1 - i] *= i / (0.3 * RATE);
    made[`${id}-${kind}`] = s;
    if (process.argv[3] !== '--ship') write(DIR, `${id}-${kind}`, s);
    const half = 0.5 * peakOf(s);
    const first = s.findIndex((v) => Math.abs(v) > half) / RATE;
    report.push([`${id}-${kind}`, (s.length / RATE).toFixed(2), `peak ${peakOf(s).toFixed(2)}`, `strength ${strength(s).toFixed(3)}`, `half peak at ${first.toFixed(2)} s`]);
  }
});
for (const id of Object.keys(LAYERS)) {
  const s = made[`${id}-c`];
  if (!SOUNDS[id][3]) for (let i = 0; i < 0.3 * RATE; i++) s[s.length - 1 - i] *= i / (0.3 * RATE);
  report.push([`${id}-c`, (s.length / RATE).toFixed(2), `peak ${peakOf(s).toFixed(2)}`, `strength ${strength(s).toFixed(3)}`]);
  if (process.argv[3] !== '--ship') write(DIR, `${id}-c`, s);
}

// The game's own: A of each, with its higher layer where it has one, by name. The loop is padded at both ends, so that what the mp3 adds there is never played.
if (process.argv[3] === '--ship') {
  for (const [id, [, , , loops]] of Object.entries(SOUNDS)) {
    const s = made[`${id}-c`] ?? made[`${id}-a`];
    const pad = RATE / 2;
    write(DIR, `undertow-${id}`, loops ? new Float32Array(s.length + 2 * pad).map((_, i) => s[(i - pad + s.length) % s.length]) : s);
  }
  process.exit();
}

/** The approved hum, as shipped. */
const hum = (name) => {
  const got = spawnSync('ffmpeg', ['-v', 'error', '-i', `public/assets/harbour-audio/choir-hum-${name}.mp3`, '-f', 'f32le', '-ar', `${RATE}`, '-ac', '1', '-'], { maxBuffer: 1 << 28 });
  if (got.status !== 0) throw new Error(got.stderr.toString());
  return new Float32Array(got.stdout.buffer.slice(got.stdout.byteOffset, got.stdout.byteOffset + got.stdout.length));
};

// The lens for long enough to judge that it does not pulse or click where it joins.
for (const kind of ['a', 'b', 'c']) {
  const out = make(18);
  looped(out, made[`lens-${kind}`], 0, 18, (t) => smooth(t / 1.5) * (1 - smooth((t - 16) / 2)));
  write(DIR, `lens-${kind}-18s`, out);
}

// The times of the closing scene are the game's own.
const config = readFileSync('src/levels/level02/undertow/undertow.config.ts', 'utf8');
const closing = config.slice(config.indexOf('export const CLOSING'));
const C = Object.fromEntries(['come', 'round', 'under', 'lamp', 'leave', 'each', 'walk', 'fade', 'total'].map((k) => [k, Number(new RegExp(`\\b${k}: ([\\d.]+)`).exec(closing)[1])]));
const HUMS = ['coat', 'dress', 'cap'].map(hum);
for (const kind of ['a', 'b', 'c']) {
  const S = (id) => made[`${id}-${kind}`] ?? made[`${id}-a`];
  for (const sung of [false, true]) {
    const out = make(C.total + 1.5);
    put(out, S('take'), 0);
    put(out, S('under'), C.under);
    put(out, S('relight'), C.lamp);
    looped(out, S('lens'), C.lamp, C.total + 1.5, (t) => smooth((t - C.lamp) / 2.5) * (1 - smooth((t - C.total) / 1.4)));
    for (let i = 0; i < 7; i++) put(out, S('gone'), C.leave + i * C.each + C.walk - C.fade, 0.85);
    // One voice fewer as each of them goes.
    if (sung) HUMS.forEach((h, i) => looped(out, h, C.come, C.total, (t) => 0.55 * smooth((t - C.come) / 3) * (1 - smooth((t - C.leave - (2 + i * 2) * C.each) / 2))));
    const k = Math.min(1, 0.89 / peakOf(out));
    write(DIR, `scene-${kind}${sung ? '-hum' : ''}`, out.map((v) => v * k));
  }
  if (kind === 'c') continue;
  // A moment of the fight: it comes up, drags itself nearer, sweeps, is caught, and loses a lamp; then a grasp and the wave.
  const out = make(23);
  put(out, S('rise'), 0.3);
  for (let i = 0; i < 4; i++) put(out, S('drag'), 2.4 + i * 0.85);
  put(out, S('sweep'), 5.9);
  for (let i = 0; i < 2; i++) put(out, S('drag'), 8 + i * 0.85);
  put(out, S('held'), 9.8);
  put(out, S('take'), 12);
  put(out, S('rise'), 13, 0.7);
  put(out, S('grasp'), 16);
  put(out, S('wave'), 18.3);
  const k = Math.min(1, 0.89 / peakOf(out));
  write(DIR, `fight-${kind}`, out.map((v) => v * k));
}
console.log(report.map((r) => r.join('  ')).join('\n'));
