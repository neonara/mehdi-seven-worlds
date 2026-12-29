/**
 * The harbour's sea, puzzle and light sounds, two candidates for each, made from nothing (no recording). For the owner to choose from;
 * A of each was picked on 29 December 2026. Run from the project root (needs ffmpeg): node scripts/audio/harbour.mjs <folder>
 * The game's own files: node scripts/audio/harbour.mjs public/assets/harbour-audio --ship
 *
 * A is nearer and more detailed, B lower and simpler. Nothing starts at full strength.
 */
import { between, BRONZE, bubble, bubbles, creak, deep, GLASS, IRON, line, link, looped, make, noise, peakOf, put, random, RATE, reseed, room, smooth, strength, struck, tone, water, whoosh, write } from './synth.mjs';

const DIR = process.argv[2];
if (!DIR) throw new Error('which folder?');
const TAU = Math.PI * 2;
const hump = (seconds, power = 1) => (t) => Math.sin(Math.PI * Math.min(1, t / seconds)) ** power;

/** Something that never stops, joined to itself without a seam: a second more than is needed, its end faded into its start. */
function bed(o, amp, fill) {
  const extra = make(o.length / RATE + 1);
  fill(extra);
  for (let i = 0; i < o.length; i++) {
    const k = Math.min(1, i / RATE);
    o[i] += amp * (k < 1 ? extra[i] * Math.sqrt(k) + extra[o.length + i] * Math.sqrt(1 - k) : extra[i]);
  }
}
/** Single things in a loop: what runs past its end goes on at its start. */
function around(o, fill) {
  const extra = make(o.length / RATE + 4);
  fill(extra);
  extra.forEach((v, i) => (o[i % o.length] += v));
}
const crackle = (o, at, amp, f = between(1300, 3800)) => noise(o, at, 0.06, { f: () => f, q: 1.4, gain: (t) => amp * Math.min(1, t / 0.001) * Math.exp(-t / between(0.005, 0.009)) });
const crackles = (o, from, to, count, amp) => { for (let i = 0; i < count; i++) crackle(o, between(from, to), amp * between(0.25, 1)); };
const swell = (o, at, amp, [f0, f1, f2], hiss) => {
  noise(o, at, 7, { f: line([[0, f0], [2.6, f1], [7, f2]]), q: 0.6, gain: (t) => amp * smooth(t / 2.6) * (1 - smooth((t - 2.7) / 4)) });
  noise(o, at + 1.9, 5, { f: line([[0, 2600], [5, 1500]]), q: 0.6, gain: (t) => hiss * smooth(t / 0.7) * Math.exp(-t / 1.5) * (1 - smooth((t - 4) / 1)) });
};
const strike = (o, at, f, ring, amp) => struck(o, at, { f, ratios: BRONZE, ring, amp, attack: 0.012 });

/** id: [seconds, how loud against the others, candidates, 'loop' or how many takes] */
const SOUNDS = {
  surf: [16, 0.42, {
    a(o) { bed(o, 1, (e) => noise(e, 0, 17, { f: () => 420, q: 0.5, gain: () => 0.07 })); around(o, (e) => { swell(e, 0, 0.42, [240, 760, 330], 0.13); swell(e, 7.6, 0.34, [220, 640, 300], 0.1); }); },
    b(o) { bed(o, 1, (e) => noise(e, 0, 17, { f: () => 260, q: 0.6, gain: () => 0.12 })); around(o, (e) => { swell(e, 0.5, 0.5, [140, 380, 180], 0.035); swell(e, 8.7, 0.42, [130, 330, 170], 0.03); }); },
  }, 'loop'],
  wade: [0.95, 0.5, {
    a(o) { water(o, 0, 0.6, 0.5, line([[0, 480], [0.12, 1500], [0.6, 520]]), (t) => smooth(t / 0.05) * Math.exp(-t / 0.14)); bubbles(o, 0.1, 0.45, { count: 9, f: [350, 1300], amp: 0.13 }); noise(o, 0.42, 0.45, { f: () => 900, gain: (t) => 0.12 * hump(0.45)(t) }); },
    b(o) { water(o, 0, 0.8, 0.5, line([[0, 260], [0.18, 760], [0.8, 280]]), (t) => smooth(t / 0.09) * Math.exp(-t / 0.2)); deep(o, 0, 0.35, 95, 60, 0.25); bubbles(o, 0.18, 0.5, { count: 4, f: [220, 600], amp: 0.2 }); },
  }, 3],
  wet: [0.4, 0.34, {
    a(o) { noise(o, 0, 0.12, { f: () => 2300, q: 0.8, gain: (t) => 0.3 * smooth(t / 0.004) * Math.exp(-t / 0.014) }); noise(o, 0.02, 0.3, { f: line([[0, 800], [0.08, 1800], [0.3, 1000]]), q: 1.1, gain: (t) => 0.32 * smooth(t / 0.03) * Math.exp(-t / 0.05) }); bubble(o, 0.13, between(900, 1500), 0.07); },
    b(o) { deep(o, 0, 0.13, 150, 90, 0.4); noise(o, 0.01, 0.35, { f: line([[0, 520], [0.1, 1000], [0.35, 600]]), q: 0.8, gain: (t) => 0.34 * smooth(t / 0.03) * Math.exp(-t / 0.07) }); },
  }, 3],
  buoy: [6.5, 0.36, {
    a(o) { strike(o, 0, 523, 1, 0.2); strike(o, 1.7, 523, 0.9, 0.13); strike(o, 3, 523, 1, 0.16); },
    b(o) { strike(o, 0, 330, 1.3, 0.2); strike(o, 2.1, 330, 1.2, 0.14); noise(o, 0, 6, { f: () => 500, gain: (t) => 0.018 * hump(6)(t) }); },
  }],
  current: [8, 0.5, {
    a(o) { bed(o, 1, (e) => { noise(e, 0, 9, { f: (t) => 420 + 170 * Math.sin((TAU * t) / 4), q: 0.8, gain: (t) => 0.3 + 0.1 * Math.sin((TAU * t) / 2) }); noise(e, 0, 9, { f: () => 1500, q: 0.6, gain: (t) => 0.06 + 0.03 * Math.sin((TAU * t) / 4) }); }); around(o, (e) => bubbles(e, 0, 8, { count: 46, f: [220, 900], amp: 0.12 })); },
    b(o) { bed(o, 1, (e) => noise(e, 0, 9, { f: (t) => 230 + 80 * Math.sin((TAU * t) / 8), q: 0.7, gain: (t) => 0.42 + 0.12 * Math.sin((TAU * t) / 4) })); around(o, (e) => bubbles(e, 0, 8, { count: 14, f: [130, 420], amp: 0.22 })); },
  }, 'loop'],
  sink: [3.5, 0.65, {
    a(o) { water(o, 0, 3.4, 0.35, line([[0, 1300], [0.5, 420], [3.4, 200]]), (t) => smooth(t / 0.15) * (1 - smooth((t - 0.8) / 2.5))); for (let i = 0; i < 44; i++) { const k = random() ** 1.7; bubble(o, 0.15 + k * 2.9, between(280, 950) * (1 - 0.4 * k), 0.17 * (1 - 0.7 * k)); } deep(o, 0, 3, 95, 52, 0.25); },
    b(o) { deep(o, 0, 3.4, 88, 38, 0.6); for (let i = 0; i < 16; i++) { const k = random() ** 1.5; bubble(o, 0.2 + k * 2.7, between(170, 480), 0.32 * (1 - 0.6 * k)); } water(o, 0, 2.6, 0.25, line([[0, 700], [2.6, 160]]), (t) => smooth(t / 0.2) * (1 - smooth((t - 0.5) / 2))); },
  }],
  wheel: [4.7, 0.62, {
    a(o) { creak(o, 0.1, 3.8, { f: [14, 26], amp: 0.2, body: 460 }); for (let i = 0; i < 15; i++) link(o, 0.2 + i * 0.255, 0.13, between(820, 980)); tone(o, 0.3, 3.5, { f: (t) => 310 + 24 * Math.sin(t * 5) + 18 * t, gain: (t) => 0.035 * hump(3.5)(t) }); link(o, 4, 0.34, 420); struck(o, 4.01, { f: 190, ratios: IRON, ring: 0.2, amp: 0.3, attack: 0.004 }); },
    b(o) { creak(o, 0.1, 3.8, { f: [8, 15], amp: 0.34, body: 240 }); for (let i = 0; i < 8; i++) link(o, 0.3 + i * 0.47, 0.14, between(420, 520)); struck(o, 4, { f: 130, ratios: IRON, ring: 0.3, amp: 0.45, attack: 0.005 }); deep(o, 3.98, 0.4, 80, 50, 0.4); },
  }],
  drain: [8, 0.5, {
    a(o) { bed(o, 1, (e) => noise(e, 0, 9, { f: (t) => 760 + 200 * Math.sin((TAU * t) / 2), q: 0.8, gain: (t) => 0.2 + 0.05 * Math.sin((TAU * t) / 1) })); around(o, (e) => { for (let g = 0; g < 9; g++) bubbles(e, g * 0.88 + between(0, 0.3), 0.5, { count: 9, f: [240, 760], amp: 0.2, grow: 1 }); }); },
    b(o) { bed(o, 1, (e) => noise(e, 0, 9, { f: () => 340, q: 0.7, gain: (t) => 0.24 + 0.08 * Math.sin((TAU * t) / 2) })); around(o, (e) => { for (let g = 0; g < 5; g++) bubbles(e, g * 1.6 + between(0, 0.3), 0.9, { count: 7, f: [130, 380], amp: 0.34, grow: 1 }); }); },
  }, 'loop'],
  flood: [5, 0.8, {
    a(o) { water(o, 0, 5, 0.6, line([[0, 380], [0.7, 1250], [5, 420]]), (t) => smooth(t / 0.6) * (1 - smooth((t - 1.6) / 3.2))); deep(o, 0, 1.6, 70, 44, 0.45); bubbles(o, 0.6, 3.6, { count: 44, f: [220, 950], amp: 0.14 }); },
    b(o) { water(o, 0, 5, 0.5, line([[0, 190], [1, 620], [5, 210]]), (t) => smooth(t / 0.9) * (1 - smooth((t - 1.8) / 3))); deep(o, 0, 2.6, 62, 32, 0.75); struck(o, 0.05, { f: 95, ratios: IRON, ring: 0.3, amp: 0.25, attack: 0.03 }); },
  }],
  valve: [1.2, 0.6, {
    a(o) { creak(o, 0.02, 0.7, { f: [32, 64], amp: 0.22, body: 640 }); tone(o, 0.05, 0.62, { f: (t) => 690 + 230 * t + 14 * Math.sin(t * 90), gain: (t) => 0.06 * hump(0.62)(t) }); link(o, 0.8, 0.3, 700); },
    b(o) { creak(o, 0.02, 0.75, { f: [18, 34], amp: 0.34, body: 330 }); struck(o, 0.82, { f: 240, ratios: IRON, ring: 0.13, amp: 0.36, attack: 0.004 }); },
  }],
  pour: [2.6, 0.45, {
    a(o) { noise(o, 0.1, 2.3, { f: line([[0, 1500], [2.3, 2300]]), q: 0.8, gain: (t) => 0.1 * smooth(t / 0.2) * (1 - smooth((t - 1.8) / 0.5)) }); for (let i = 0; i < 15; i++) bubble(o, 0.12 + i * 0.14 + between(0, 0.04), 380 + i * 34 + between(-30, 30), 0.26); bubbles(o, 0.2, 2, { count: 24, f: [800, 1900], amp: 0.06 }); },
    b(o) { noise(o, 0.1, 2.3, { f: line([[0, 700], [2.3, 1150]]), q: 0.8, gain: (t) => 0.12 * smooth(t / 0.25) * (1 - smooth((t - 1.8) / 0.5)) }); for (let i = 0; i < 9; i++) bubble(o, 0.15 + i * 0.235, 215 + i * 20, 0.38); },
  }],
  lantern: [1.6, 0.48, {
    a(o) { noise(o, 0, 0.32, { f: line([[0, 2400], [0.3, 3600]]), q: 0.8, gain: (t) => 0.22 * smooth(t / 0.05) * Math.exp(-t / 0.12) }); noise(o, 0.22, 1, { f: line([[0, 420], [0.2, 1000], [1, 520]]), q: 0.7, gain: (t) => 0.3 * smooth(t / 0.1) * Math.exp(-t / 0.3) }); struck(o, 0.75, { f: 1500, ratios: GLASS, ring: 0.09, amp: 0.07 }); link(o, 0.76, 0.06, 1100); },
    b(o) { noise(o, 0.02, 1.2, { f: line([[0, 260], [0.22, 760], [1.2, 330]]), q: 0.6, gain: (t) => 0.42 * smooth(t / 0.14) * Math.exp(-t / 0.35) }); link(o, 0.7, 0.12, 620); },
  }],
  beacon: [3, 0.78, {
    a(o) { whoosh(o, 0, 1.5, 0.75, [240, 1050, 380]); noise(o, 0.6, 2.3, { f: () => 460, q: 0.6, gain: (t) => 0.24 * smooth(t / 0.4) * (1 - smooth((t - 1.2) / 1.1)) }); crackles(o, 0.35, 2.6, 34, 0.5); deep(o, 0, 1.3, 58, 90, 0.3); },
    b(o) { whoosh(o, 0, 1.9, 0.8, [130, 520, 200]); deep(o, 0, 2, 44, 78, 0.6); crackles(o, 0.7, 2.6, 9, 0.35); },
  }],
  burn: [9, 0.3, {
    a(o) { bed(o, 1, (e) => noise(e, 0, 10, { f: (t) => 430 + 90 * Math.sin((TAU * t) / 3), q: 0.6, gain: (t) => 0.13 + 0.03 * Math.sin((TAU * t) / 1.5) })); around(o, (e) => crackles(e, 0, 9, 78, 0.5)); },
    b(o) { bed(o, 1, (e) => noise(e, 0, 10, { f: () => 270, q: 0.6, gain: (t) => 0.22 + 0.07 * Math.sin((TAU * t) / 3) })); around(o, (e) => crackles(e, 0, 9, 20, 0.4)); },
  }, 'loop'],
  lamp: [4.2, 0.9, {
    a(o) { noise(o, 0, 0.3, { f: () => 3000, q: 0.8, gain: (t) => 0.12 * smooth(t / 0.06) * Math.exp(-t / 0.1) }); whoosh(o, 0.25, 2, 0.6, [260, 1300, 520]); deep(o, 0.2, 3.4, 55, 88, 0.4); [220, 330, 440].forEach((f, i) => tone(o, 0.7 + i * 0.35, 3.4 - i * 0.35, { f: () => f, gain: (t) => (0.1 / (1 + i * 0.3)) * smooth(t / 1.2) * (1 - smooth((t - 1.6) / (1.7 - i * 0.3))) })); struck(o, 1.6, { f: 1100, ratios: GLASS, ring: 0.3, amp: 0.05, attack: 0.03 }); },
    b(o) { whoosh(o, 0, 2.6, 0.7, [120, 560, 230]); deep(o, 0, 3.8, 41, 66, 0.7); tone(o, 0.6, 3.3, { f: () => 165, gain: (t) => 0.16 * hump(3.3)(t) }); creak(o, 1.6, 1.6, { f: [9, 16], amp: 0.14, body: 260 }); },
  }],
};

const made = {};
const long = new Set();
Object.entries(SOUNDS).forEach(([id, [seconds, level, kinds, how]], n) => {
  for (const kind of ['a', 'b']) {
    const takes = typeof how === 'number' ? how : 1;
    made[`${id}-${kind}`] = Array.from({ length: takes }, (_, take) => {
      reseed(5000 + 1000 * n + 10 * take + kind.charCodeAt(0));
      const dry = make(seconds);
      kinds[kind](dry);
      const s = how === 'loop' ? dry : room(dry, takes > 1 ? { size: 0.7, wet: 0.1, tail: 0.25 } : { size: 1.15, wet: 0.2, tail: 0.9 });
      // The same strength for both candidates, so that neither is chosen for being louder.
      const k = Math.min((0.2 * level) / strength(s), 0.89 / peakOf(s));
      const out = s.map((v) => v * k);
      if (how !== 'loop') for (let i = 0; i < 0.2 * RATE; i++) out[out.length - 1 - i] *= i / (0.2 * RATE);
      return out;
    });
    const takesMade = made[`${id}-${kind}`];
    let heard = takesMade[0];
    if (how === 'loop') {
      // Twice round, so that the join is heard too.
      const total = Math.max(16, 2 * seconds);
      heard = make(total);
      looped(heard, takesMade[0], 0, total, (t) => smooth(t / 1) * (1 - smooth((t - total + 1.5) / 1.5)));
      long.add(id);
    } else if (takes > 1) {
      heard = make(6 * (id === 'wade' ? 0.85 : 0.55) + 1);
      for (let i = 0; i < 6; i++) put(heard, takesMade[i % takes], 0.05 + i * (id === 'wade' ? 0.85 : 0.55));
    }
    if (process.argv[3] === '--ship') continue;
    write(DIR, `${id}-${kind}`, heard);
    console.log(`${id}-${kind}`, (heard.length / RATE).toFixed(1), 'peak', peakOf(heard).toFixed(2));
  }
});

// The game's own: A of each. A loop is padded at both ends, so that what the mp3 adds there is never played.
if (process.argv[3] === '--ship') {
  for (const [id, [, , , how]] of Object.entries(SOUNDS)) {
    const pad = RATE / 2;
    made[`${id}-a`].forEach((s, i, all) =>
      write(DIR, `harbour-${id}${all.length > 1 ? `-${i + 1}` : ''}`, how === 'loop' ? new Float32Array(s.length + 2 * pad).map((_, j) => s[(j - pad + s.length) % s.length]) : s),
    );
  }
  process.exit();
}

for (const kind of ['a', 'b']) {
  const S = (id, take = 0) => made[`${id}-${kind}`][take];
  const save = (name, out) => { const k = Math.min(1, 0.89 / peakOf(out)); write(DIR, `${name}-${kind}`, out.map((v) => v * k)); };
  const over = (seconds, level = 1) => { const out = make(seconds); looped(out, S('surf'), 0, seconds, (t) => level * smooth(t) * (1 - smooth((t - seconds + 1.5) / 1.5))); return out; };
  // Along the wet causeway, the bell as the tide turns, into the water, off his feet, and under.
  const sea = over(26);
  for (let i = 0; i < 9; i++) put(sea, S('wet', i % 3), 1 + i * 0.55);
  put(sea, S('buoy'), 5.5);
  for (let i = 0; i < 9; i++) put(sea, S('wade', i % 3), 8.5 + i * 0.85);
  looped(sea, S('current'), 16, 24, (t) => smooth((t - 16) / 1.2) * (1 - smooth((t - 22.5) / 1.5)));
  put(sea, S('sink'), 20);
  save('sea', sea);
  // The cannery: the wheel turned at the wrong time, then at the right one.
  const cannery = over(26, 0.35);
  put(cannery, S('wheel'), 0.8);
  put(cannery, S('flood'), 5);
  put(cannery, S('wheel'), 11.5);
  looped(cannery, S('drain'), 15.6, 25.5, (t) => smooth((t - 15.6) / 0.8) * (1 - smooth((t - 23) / 2.5)));
  save('cannery', cannery);
  // The lights in their order: the lantern, the beacon and its fire, then the great lamp.
  const lights = over(25, 0.5);
  put(lights, S('lantern'), 0.8);
  put(lights, S('beacon'), 4);
  looped(lights, S('burn'), 5, 12, (t) => smooth((t - 5) / 1.5) * (1 - smooth((t - 10) / 2)));
  put(lights, S('valve'), 12);
  put(lights, S('pour'), 13.8);
  put(lights, S('valve'), 16.8);
  put(lights, S('lamp'), 19);
  save('lights', lights);
}
