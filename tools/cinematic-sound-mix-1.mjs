/**
 * First listening mix of the revised opening's sound, built from the owner's picks of 19 December.
 * Without a flag it is REVIEW ONLY: it writes game_media/review/cinematic-12-17/sound-mix-1/ (audio/*.mp3, checks.json,
 * index.html) and reads no file in src/ or public/ but for its audio.
 *   node tools/cinematic-sound-mix-1.mjs [--export]
 * With --export (after the owner approved the mix on 20 December 2026) it also writes the mix, without the rain, as the
 * three cinematic-only files in public/assets/cinematic-audio/. The rain is not in them: it is the game's own rain, played
 * by the game's engine. Needs ffmpeg.
 *
 * What it imitates of the game's audio engine: each sound's level (the MIX numbers from
 * src/levels/level01/audio/sounds.ts times the cue's own volume), playback rate (pitch), low-pass, and loop fades.
 * It does not use the player's volume sliders (all taken as full).
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const OUT = resolve('game_media/review/cinematic-12-17/sound-mix-1');
const AUDIO = join(OUT, 'audio');
mkdirSync(AUDIO, { recursive: true });
// Intermediate files are 32-bit float stereo, a few GB in all: kept beside the output (removed at the end), not in /tmp.
const WORK = mkdtempSync(join(OUT, '.work-'));
const G = (f) => resolve('public/assets/audio', f);
const D = (f) => resolve('game_media/downloads/audio', f);
const SR = 44100;

const MIX = { wind: 0.3, rain: 0.55, generator: 0.55, spark: 0.7, torch: 0.6, doorOpen: 0.85, doorClose: 0.7 };
const SCRIPT_END = 121.5; // the opening's own length
const TAIL = 6; // seconds of the "Click to enter" prompt, heard here so the rain's continuation can be judged
const TOTAL = SCRIPT_END + TAIL;

const F = {
  wind: G('amb-wind.mp3'),
  rain: G('amb-rain.mp3'),
  generator: G('generator-run.mp3'),
  spark: G('generator-spark.mp3'),
  torch: G('torch-off.mp3'),
  doorOpen: G('door-open.mp3'),
  doorClose: G('door-close.mp3'),
  glass: D('100-cc0-sfx-2/x/sfx100v2_glass_02.ogg'),
  ambient: D('100-cc0-sfx-2/x/sfx100v2_loop_ambient_03.ogg'),
};

function ff(args, what) {
  const r = spawnSync('ffmpeg', ['-y', '-v', 'error', ...args], { encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(`${what}: ${r.stderr}`);
}

const lerpExpr = (keys) => {
  let e = String(keys[keys.length - 1][1]);
  for (let i = keys.length - 2; i >= 0; i--) {
    const [t0, v0] = keys[i];
    const [t1, v1] = keys[i + 1];
    const seg = t1 === t0 ? String(v1) : `${v0}+(${v1}-${v0})*(t-${t0})/(${t1}-${t0})`;
    e = `if(lt(t,${t1}),${seg},${e})`;
  }
  return `if(lt(t,${keys[0][0]}),${keys[0][1]},${e})`;
};
const smooth = (t0, t1, v, n = 8) => Array.from({ length: n + 1 }, (_, i) => {
  const x = i / n;
  return [t0 + (t1 - t0) * x, v * x * x * (3 - 2 * x)];
});

// ---- A reverb tail, made here (no file): 4.2 s of decaying, darkening noise (60 dB down in 3.4 s) --------------------------------------
function makeIR() {
  const n = Math.round(4.2 * SR);
  let seed = 1234567;
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296 * 2 - 1;
  };
  const buf = Buffer.alloc(44 + n * 2 * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 8, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(3, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 8, 28); buf.writeUInt16LE(8, 32); buf.writeUInt16LE(32, 34); buf.write('data', 36); buf.writeUInt32LE(n * 8, 40);
  for (let ch = 0; ch < 2; ch++) {
    let y = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const a = 0.55 - 0.43 * Math.min(1, t / 2.4); // the one-pole low-pass closes as the tail goes on
      y += a * (rnd() - y);
      const v = t < 0.018 ? 0 : y * Math.exp((-6.9 * (t - 0.018)) / 3.4);
      buf.writeFloatLE(v, 44 + (i * 2 + ch) * 4);
    }
  }
  const p = join(WORK, 'ir.wav');
  writeFileSync(p, buf);
  return p;
}
const IR = makeIR();

// ---- Source files as 44.1 kHz stereo float; loops joined with a cross-fade, as the engine's loops fade ------------
const normCache = new Map();
function norm(src) {
  if (normCache.has(src)) return normCache.get(src);
  const out = join(WORK, `n${normCache.size}.wav`);
  ff(['-i', src, '-af', `aformat=channel_layouts=stereo,aresample=${SR}`, '-c:a', 'pcm_f32le', out], `norm ${src}`);
  normCache.set(src, out);
  return out;
}
const durationOf = (f) => Number(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], { encoding: 'utf8' }).stdout);
const loops = new Map();
function looped(src, secondsNeeded, xf, rate = 1) {
  const key = `${src}|${secondsNeeded}|${xf}|${rate}`;
  if (loops.has(key)) return loops.get(key);
  let base = norm(src);
  if (rate !== 1) {
    const r = join(WORK, `r${loops.size}.wav`);
    ff(['-i', base, '-af', `asetrate=${Math.round(SR * rate)},aresample=${SR}`, '-c:a', 'pcm_f32le', r], 'rate');
    base = r;
  }
  const d = durationOf(base);
  const n = Math.max(1, Math.ceil((secondsNeeded - d) / (d - xf)) + 1);
  const out = join(WORK, `l${loops.size}.wav`);
  if (n === 1) copyFileSync(base, out);
  else {
    const inputs = Array.from({ length: n }, () => ['-i', base]).flat();
    let g = '';
    let last = '[0:a]';
    for (let i = 1; i < n; i++) {
      g += `${last}[${i}:a]acrossfade=d=${xf}:c1=qsin:c2=qsin[x${i}];`;
      last = `[x${i}]`;
    }
    ff([...inputs, '-filter_complex', g.replace(/;$/, ''), '-map', last, '-c:a', 'pcm_f32le', out], 'loop');
  }
  loops.set(key, out);
  return out;
}

/** One sound placed on a timeline, as a stereo float file `total` seconds long. */
let stemCount = 0;
function stem(s, total = TOTAL) {
  const out = join(WORK, `s${stemCount++}.wav`);
  if (process.env.DEBUG) console.log(`stem s${stemCount - 1}`, s.src.split('/').pop(), 'at', s.at ?? '-', 'rate', s.rate ?? 1);
  const src = s.loop ? looped(s.src, total + 2, s.xf ?? 2, s.rate ?? 1) : norm(s.src);
  const pre = [];
  if (s.trim) pre.push(`atrim=start=${s.trim[0]}:end=${s.trim[1]}`, 'asetpts=PTS-STARTPTS', `afade=t=out:st=${s.trim[1] - s.trim[0] - 0.03}:d=0.03`);
  if (!s.loop && s.rate && s.rate !== 1) pre.push(`asetrate=${Math.round(SR * s.rate)}`, `aresample=${SR}`);
  if (s.hp) pre.push(`highpass=f=${s.hp}`);
  if (s.lp) pre.push(`lowpass=f=${s.lp}`);
  for (const e of s.eq ?? []) pre.push(`equalizer=f=${e.f}:t=q:w=${e.w}:g=${e.g}`);
  // a fast, hard compressor irons out the engine's chug (its loudness wobble) and leaves a steady hum
  if (s.comp) pre.push('acompressor=threshold=0.01:ratio=20:attack=5:release=60:makeup=6');
  if (s.attack) pre.push(`afade=t=in:d=${s.attack}`);
  if (s.tremolo) pre.push(`tremolo=f=${s.tremolo}:d=0.35`);
  const post = [];
  const delay = s.at ? `adelay=${Math.round(s.at * 1000)}|${Math.round(s.at * 1000)}` : null;
  // afir re-stamps its output, so with a reverb the delay has to come before it.
  if (delay && s.reverb) pre.push(delay);
  else if (delay) post.push(delay);
  post.push(s.keys ? `volume='${lerpExpr(s.keys)}':eval=frame` : `volume=${s.vol}`);
  post.push(`apad=whole_dur=${total}`, `atrim=0:${total}`);
  let graph;
  const inputs = ['-i', src];
  if (s.reverb) {
    inputs.push('-i', IR);
    graph = `[0:a]${[...pre, 'apad=pad_dur=4.5'].join(',')}[d];[d][1:a]afir=dry=1:wet=${s.reverb}[w];[w]${post.join(',')}[o]`;
  } else {
    graph = `[0:a]${[...pre, ...post].join(',')}[o]`;
  }
  if (process.env.DEBUG === 'graph') console.log(graph);
  ff([...inputs, '-filter_complex', graph, '-map', '[o]', '-t', String(total), '-c:a', 'pcm_f32le', out], `stem ${s.src}`);
  return out;
}

function mixdown(name, stems, total = TOTAL, mp3 = true) {
  const files = stems.map((s) => (typeof s === 'string' ? s : stem(s, total)));
  const wav = join(WORK, `${name}.wav`);
  ff([...files.flatMap((f) => ['-i', f]), '-filter_complex', `amix=inputs=${files.length}:normalize=0:duration=longest,alimiter=limit=0.89:level=false`, '-t', String(total), '-c:a', 'pcm_f32le', wav], `mix ${name}`);
  if (mp3) ff(['-i', wav, '-c:a', 'libmp3lame', '-q:a', '3', join(AUDIO, `${name}.mp3`)], `mp3 ${name}`);
  return wav;
}

// ---- Measuring --------------------------------------------------------------------------------------------------
function decode(file, a = 0, b = null) {
  const args = ['-v', 'error', ...(a ? ['-ss', String(a)] : []), ...(b ? ['-to', String(b)] : []), '-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'];
  const r = spawnSync('ffmpeg', args, { maxBuffer: 1 << 29 });
  if (r.status !== 0) throw new Error(String(r.stderr));
  const buf = r.stdout;
  return new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.byteLength / 4));
}
const db = (x) => (x > 0 ? 20 * Math.log10(x) : -Infinity);
const rms = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / Math.max(1, x.length));
const r1 = (v) => (Number.isFinite(v) ? Math.round(v * 10) / 10 : v);
function loudness(file) {
  const r = spawnSync('ffmpeg', ['-v', 'verbose', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 28 });
  const err = r.stderr;
  const frames = [];
  for (const m of err.matchAll(/t:\s+([\d.]+)\s+TARGET:\S+ LUFS\s+M:\s*(-?[\d.]+|-inf)\s+S:\s*(-?[\d.]+|-inf)/g)) frames.push({ t: Number(m[1]), M: m[2] === '-inf' || Number(m[2]) <= -100 ? -Infinity : Number(m[2]) });
  const sum = err.split('Summary:')[1] ?? '';
  return {
    frames,
    integrated: Number(/I:\s+(-?[\d.]+) LUFS/.exec(sum)?.[1]),
    truePeak: Number(/Peak:\s+(-?[\d.]+) dBFS/.exec(sum)?.[1]),
  };
}
/** Integrated loudness of a stretch, read 40 dB high so that quiet material is not lost under the meter's -70 LUFS gate. */
function lufsOf(file, from, length) {
  const l = spawnSync('ffmpeg', ['-v', 'info', '-ss', String(from), '-t', String(length), '-i', file, '-af', 'volume=40dB,ebur128', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  return Number(/I:\s+(-?[\d.]+) LUFS/.exec(l.split('Summary:')[1])?.[1]) - 40;
}
function fftMag(x) {
  let n = 1;
  while (n < x.length) n <<= 1;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < x.length; i++) re[i] = x[i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (x.length - 1)));
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = i + k + len / 2;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
  const mag = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i++) mag[i] = Math.hypot(re[i], im[i]);
  return { mag, binHz: SR / n };
}
/** The strongest partial near `target`, its cents error, and how much of the sound's energy it holds. */
function pitchCheck(x, target) {
  const { mag, binHz } = fftMag(x);
  const at = (f) => Math.round(f / binHz);
  let best = at(target * 0.8);
  for (let k = at(target * 0.8); k <= at(target * 1.25); k++) if (mag[k] > mag[best]) best = k;
  const f = best * binHz;
  const band = (lo, hi) => { let e = 0; for (let k = at(lo); k <= at(hi); k++) e += mag[k] ** 2; return e; };
  const near = band(target * 0.97, target * 1.03) + band(target * 1.685 * 0.97, target * 1.685 * 1.03);
  const all = band(target * 0.3, target * 4);
  return { peakHz: Math.round(f), centsOff: Math.round(1200 * Math.log2(f / target)), tonalSharePct: Math.round((100 * near) / all) };
}
/** Slow chug in a hum: relative spread of its 25 ms loudness. */
function steps(x, ms) {
  const w = Math.round((ms / 1000) * SR);
  const v = [];
  for (let i = 0; i + w <= x.length; i += w) v.push(rms(x.subarray(i, i + w)));
  return v;
}
/** Each step's loudness against its own 1 s average (so a planned fade does not count as chug): spread of that ratio. */
function chug(x) {
  const v = steps(x, 25);
  const n = 20;
  const out = [];
  for (let i = n; i < v.length - n; i++) {
    let m = 0;
    for (let k = i - n; k <= i + n; k++) m += v[k];
    out.push(v[i] / (m / (2 * n + 1)));
  }
  const mean = out.reduce((a, b) => a + b, 0) / out.length;
  return Math.round(Math.sqrt(out.reduce((a, b) => a + (b - mean) ** 2, 0) / out.length) * 1000) / 1000;
}
/** The strongest repeat of the loudness pattern at 50 ms - 2 s (0 = none, 1 = a perfect repeating chug). */
function pulse(x) {
  const v = steps(x, 10);
  const n = 50;
  const e = [];
  for (let i = n; i < v.length - n; i++) {
    let m = 0;
    for (let k = i - n; k <= i + n; k++) m += v[k];
    e.push(v[i] / (m / (2 * n + 1)) - 1);
  }
  const den = e.reduce((a, b) => a + b * b, 0);
  const acf = [];
  for (let L = 0; L <= 201; L++) {
    let sum = 0;
    for (let i = 0; i + L < e.length; i++) sum += e[i] * e[i + L];
    acf.push(sum / den);
  }
  let best = 0, lag = 0;
  for (let L = 5; L <= 200; L++) if (acf[L] > acf[L - 1] && acf[L] >= acf[L + 1] && acf[L] > best) { best = acf[L]; lag = L * 10; }
  return { strength: Math.round(best * 100) / 100, atMs: lag };
}

// ---- The plan, on the opening's clock ----------------------------------------------------------------------------
// The glass sample's strongest partial is 2216 Hz (measured with an FFT of its first 0.5 s): a note is made by playing
// the sample at the rate that puts that partial on the wanted pitch.
const GLASS_HZ = 2216;
const TONIC = 1108.7; // C#6, one octave below the sample's own partial
const JUST = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2, 9 / 4]; // a major pentatonic in just intonation: any of these sound together
const LIGHT_AT = [86, 87.5, 89, 90.5, 92, 93.5, 95];
const noteStem = (at, ratio, vol, warm = false) => {
  const f = TONIC * ratio;
  return {
    src: F.glass,
    rate: f / GLASS_HZ,
    hp: Math.round(0.6 * f),
    lp: Math.round((warm ? 1.45 : 1.9) * f),
    eq: [{ f: Math.round(f), w: 18, g: 8 }],
    trim: [0.17, 0.34], // the part of the sample where its 2.2 kHz partial sings (the whole clip has four strikes in half a second, which would tinkle)
    attack: 0.04,
    reverb: 4,
    at,
    vol,
    _f: f,
  };
};
// The level of the seven notes grows with the lights (72% to 100%); the shimmer is set to the same scale.
const makeLights = (v) => LIGHT_AT.map((at, i) => noteStem(at, JUST[i], v * (0.72 + (0.28 * i) / 6), i === 0));
const makeShimmer = (v) => [noteStem(2.4, 1, 0.88 * v, true), noteStem(2.9, 3 / 2, 0.65 * v, true)];

// The generator file's own chug is about 9 per second; sped up 2.4-5 times it becomes a 20-45 Hz flutter that merges into a
// buzz, a fast compressor irons the loudness flat, a low-pass and narrow lifts at 100/200/300 Hz (the pitch of mains hum)
// leave an electrical hum rather than an engine running.
// Several copies at different speeds, so the 1-2 s loops of the source never line up.
const humCommon = { src: F.generator, loop: true, xf: 0.6, hp: 70, comp: true, reverb: 0.12, eq: [{ f: 100, w: 14, g: 9 }, { f: 200, w: 14, g: 6 }, { f: 300, w: 14, g: 3 }] };
const humKeys = (w, g) => [[0, 0], [27, 0], [46, 0.3 * w * g], [51.6, 0.42 * w * g], [52.0, 0.42 * w * g], [52.1, 0]];
// a second, higher group comes in late: the pitch seems to climb as the light fails
const humKeysLate = (w, g) => [[0, 0], [38, 0], [51.6, 0.2 * w * g], [52.0, 0.2 * w * g], [52.1, 0]];
const makeHum = (g) => [
  { ...humCommon, rate: 2.4, lp: 650, keys: humKeys(0.4, g) },
  { ...humCommon, rate: 3.0, lp: 700, keys: humKeys(0.35, g) },
  { ...humCommon, rate: 3.7, lp: 750, keys: humKeys(0.25, g) },
  { ...humCommon, rate: 4.4, lp: 800, keys: humKeysLate(0.6, g) },
  { ...humCommon, rate: 5.0, lp: 850, keys: humKeysLate(0.4, g) },
];

const air = { src: F.wind, loop: true, xf: 2, lp: 420, keys: [[0, 0], [1.5, 0], [7, 0.32 * MIX.wind], [27, 0.32 * MIX.wind], [46, 0.12 * MIX.wind], [51.9, 0.12 * MIX.wind], [52.0, 0.12 * MIX.wind], [52.12, 0]] };
/** A one-shot set so that its loudest sample lands on `peakDb` dBFS: the sounds are soft cues, not events. */
function fitPeak(spec, peakDb) {
  const solo = stem({ ...spec, at: 0, vol: 1, reverb: undefined }, 4);
  const peak = decode(solo).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  return { ...spec, vol: 10 ** (peakDb / 20) / peak };
}
const sparks = [37, 48, 50].map((at) => fitPeak({ src: F.spark, lp: 4000, at }, -27));
const click = fitPeak({ src: F.torch, at: 52.0 }, -25);
const doors = [fitPeak({ src: F.doorOpen, lp: 650, at: 55.3 }, -27), fitPeak({ src: F.doorClose, lp: 500, at: 58.2 }, -29)];

// Bed B: three copies of the 3.5 s ambient loop at different speeds, each swelling slowly on its own, so no loop
// can be heard coming round. Its level is set below to the level the generator bed (A) had in the first proposal.
const bedEnv = (g) => [[0, 0], [56, 0], [66, g], [84, g], [100, g * 0.5], [106, 0]];
const bedStems = (g) => [
  { src: F.ambient, loop: true, xf: 0.8, rate: 1.0, lp: 400, tremolo: 0.11, keys: bedEnv(g * 0.5) },
  { src: F.ambient, loop: true, xf: 0.8, rate: 0.84, lp: 380, tremolo: 0.13, keys: bedEnv(g * 0.32) },
  { src: F.ambient, loop: true, xf: 0.8, rate: 0.71, lp: 340, tremolo: 0.17, keys: bedEnv(g * 0.22) },
];

const windStems = [
  { src: F.wind, loop: true, xf: 2, lp: 420, keys: [[0, 0], [109.5, 0], [113, 0.12 * MIX.wind], [114, 0.12 * MIX.wind], [118.5, 0]] },
  { src: F.wind, loop: true, xf: 2, lp: 1100, keys: [[0, 0], [113, 0], [117, 0.2 * MIX.wind], [121.5, 0.1 * MIX.wind], [TOTAL, 0.1 * MIX.wind]] },
  { src: F.wind, loop: true, xf: 2, lp: 2200, keys: [[0, 0], [115.5, 0], [119, 0.28 * MIX.wind], [121.5, 0.23 * MIX.wind], [TOTAL, 0.23 * MIX.wind]] },
];
const rain = { src: F.rain, loop: true, xf: 2, keys: [[0, 0], [113.5, 0], ...smooth(113.5, 119, MIX.rain).slice(1), [TOTAL, MIX.rain]] };

// Level of the bed: the first proposal's generator bed (A) read -43.3 LUFS on its own.
function calibrateBed() {
  const probe = mixdown('bed-probe', bedStems(0.2).map((s) => stem(s, 100)), 100, false);
  const sec = decode(probe, 70, 80);
  const got = lufsOf(probe, 70, 10);
  return { g: 0.2 * 10 ** ((-43.3 - got) / 20), measuredAtProbe: got, rmsDb: r1(db(rms(sec))) };
}
if (process.env.HUMLAB) {
  const base = { src: F.generator, loop: true, hp: 70, vol: 1 };
  const fast = { comp: false, extra: 'acompressor=threshold=0.01:ratio=20:attack=5:release=60:makeup=6' };
  const tests = {
    'source, rate 1': { ...base, xf: 1, rate: 1 },
    'first proposal (x2 lp1800, xf 1)': { ...base, xf: 1, rate: 2, lp: 1800 },
    'x2 lp700 slow comp': { ...base, xf: 1, rate: 2, lp: 700, comp: true },
    'x1.5 lp700 fast comp': { ...base, xf: 1, rate: 1.5, lp: 700, fast: true },
    'x2 lp700 fast comp': { ...base, xf: 1, rate: 2, lp: 700, fast: true },
    'x3 lp700 fast comp': { ...base, xf: 1, rate: 3, lp: 700, fast: true },
    'x4 lp700 fast comp': { ...base, xf: 0.4, rate: 4, lp: 700, fast: true },
  };
  for (const [name, spec] of Object.entries(tests)) {
    let file = stem(spec, 32);
    if (spec.fast) {
      const f = join(WORK, `fast${stemCount}.wav`);
      ff(['-i', file, '-af', fast.extra, '-c:a', 'pcm_f32le', f], 'fast');
      file = f;
    }
    const x = decode(file, 4, 30);
    console.log(String(chug(x)).padEnd(7), JSON.stringify(pulse(x)).padEnd(28), name);
  }
  rmSync(WORK, { recursive: true, force: true });
  process.exit(0);
}
let checks_bedProbe;
const bed = calibrateBed();
console.log('bed gain', bed);

// The seven notes, together, should read -38 LUFS (the first proposal's untuned notes read -32 with no reverb).
function calibrateNotes() {
  const probe = mixdown('notes-probe', makeLights(0.4), TOTAL, false);
  const got = lufsOf(probe, 84, 16);
  return { v: 0.4 * 10 ** ((-38 - got) / 20), measuredAtProbe: got };
}
// The hum, just before the cut, should read -42 LUFS (the first proposal's buzz clip read -41.5).
function calibrateHum() {
  const probe = mixdown('hum-probe', makeHum(1), TOTAL, false);
  const got = lufsOf(probe, 50, 1.5);
  return { g: 10 ** ((-42 - got) / 20), measuredAtProbe: got };
}
const humLevel = calibrateHum();
console.log('hum level', humLevel);
const humStems = makeHum(humLevel.g);
const noteLevel = calibrateNotes();
console.log('note level', noteLevel);
const lights = makeLights(noteLevel.v);
const shimmer = makeShimmer(noteLevel.v);

checks_bedProbe = join(WORK, 'bed-probe.wav');
const plan = [air, ...shimmer, ...humStems, ...sparks, click, ...doors, ...bedStems(bed.g), ...lights, ...windStems, rain];
const master = mixdown('mix-1', plan);
console.log('mix-1 done');

// ---- Checks -----------------------------------------------------------------------------------------------------
const checks = {};
checks.bedRepeat = { repeatingPulse: pulse(decode(checks_bedProbe, 70, 95)), note: 'the 3.5 s ambient loop, as three copies at different speeds' };
const L = loudness(master);
checks.loudness = { integratedLUFS: L.integrated, truePeakDbfs: L.truePeak };
const loud = L.frames.filter((f) => Number.isFinite(f.M));
const top = loud.reduce((a, b) => (b.M > a.M ? b : a));
checks.loudness.loudestMomentary = { LUFS: top.M, at: top.t };
// every stretch where the momentary loudness is within 6 LU of the loudest
checks.loudness.aboveMinus6LU = loud.filter((f) => f.M >= top.M - 6).map((f) => f.t).reduce((runs, t) => {
  const last = runs[runs.length - 1];
  if (last && t - last[1] < 0.35) last[1] = t; else runs.push([t, t]);
  return runs;
}, []).map(([a, b]) => `${a.toFixed(1)}-${b.toFixed(1)} s`);
// steepest rise of the momentary loudness over any 1 s, and where it happens, ignoring rises out of near-silence (< -70)
let rise = { LU: 0, from: 0 };
for (let i = 0; i < L.frames.length - 10; i++) {
  const a = L.frames[i].M, b = L.frames[i + 10].M;
  if (!Number.isFinite(a) || a < -70 || !Number.isFinite(b)) continue;
  if (b - a > rise.LU) rise = { LU: r1(b - a), from: L.frames[i].t };
}
checks.loudness.steepestRiseIn1s = rise;

// Silence after Nour goes (52.0 click) and the silence before the faint wind
const sil = (a, b) => {
  const x = decode(master, a, b);
  return { from: a, to: b, rmsDbfs: r1(db(rms(x))), peakDbfs: r1(db(x.reduce((m, v) => Math.max(m, Math.abs(v)), 0))) };
};
const wavTail = (a, b, step = 0.005) => {
  // first moment from which the master stays below -80 dBFS (peak per 5 ms) up to b
  const x = decode(master, a, b);
  const w = Math.round(step * SR);
  let from = a;
  for (let i = 0; i + w <= x.length; i += w) {
    let p = 0; for (let k = i; k < i + w; k++) p = Math.max(p, Math.abs(x[k]));
    if (db(p) > -80) from = a + (i + w) / SR;
  }
  return Math.round(from * 1000) / 1000;
};
checks.silenceAfterNour = { ...sil(52.4, 55.25), quietFrom: wavTail(51.9, 55.29), doorOpensAt: 55.3 };
checks.silenceBeforeFaintWind = { ...sil(106.1, 109.4), quietFrom: wavTail(100, 109.5) };

// Hum: how much it chugs, before and after
const humOnly = join(WORK, 'hum-only.wav');
{
  const w = mixdown('hum-new', humStems, TOTAL, false);
  copyFileSync(w, humOnly);
  const oldHum = mixdown('hum-old', [{ src: F.generator, loop: true, xf: 1, rate: 2.0, lp: 1800, keys: humKeys(1, MIX.generator) }], TOTAL, false);
  const raw = decode(F.generator, 0.2, 5.4);
  const a = decode(w, 40, 50), b = decode(oldHum, 40, 50);
  const spec = (x) => { const { mag, binHz } = fftMag(x.subarray(0, 1 << 17)); let num = 0, den = 0; for (let k = 1; k < mag.length; k++) { num += k * binHz * mag[k] ** 2; den += mag[k] ** 2; } return Math.round(num / den); };
  checks.hum = {
    chugSpread_theSourceFile: chug(raw),
    chugSpread_firstProposal: chug(b),
    chugSpread_thisMix: chug(a),
    repeatingPulse_theSourceFile: pulse(raw),
    repeatingPulse_firstProposal: pulse(b),
    repeatingPulse_thisMix: pulse(a),
    centroidHz_firstProposal: spec(b),
    centroidHz_thisMix: spec(a),
    note: 'chug spread = how far the loudness in 25 ms steps strays from its own 1 s average (smaller is steadier); repeating pulse = how strongly the loudness pattern repeats at 50 ms-2 s (0 none, 1 a perfect chug). A planned fade does not count.',
  };
}

// Notes: pitch and how tonal each is, against the first proposal's untuned ladder
const NAMES = ['C#6', 'D#6', 'F6', 'G#6', 'A#6', 'C#7', 'D#7'];
const OLD_LADDER = [0.5, 0.56, 0.63, 0.71, 0.79, 0.89, 1.0];
const oldNotes = OLD_LADDER.map((rate, i) => ({ src: F.glass, rate, lp: i === 0 ? 2000 : 3000, at: LIGHT_AT[i], vol: 0.15 }));
checks.notes = lights.map((s, i) => {
  const solo = stem({ ...s, at: 0 }, 4);
  const x = decode(solo, 0.06, 0.66);
  const old = decode(stem({ ...oldNotes[i], at: 0 }, 4), 0.0, 0.5);
  const target = s._f;
  const o = pitchCheck(old, GLASS_HZ * OLD_LADDER[i]);
  // attack: time from 10% to 90% of the peak of the 5 ms envelope
  const env = (y) => { const w = Math.round(0.005 * SR); const e = []; for (let k = 0; k + w <= y.length; k += w) e.push(rms(y.subarray(k, k + w))); return e; };
  const e = env(decode(solo, 0, 1.0)), pk = Math.max(...e);
  const t10 = e.findIndex((v) => v >= 0.1 * pk), t90 = e.findIndex((v) => v >= 0.9 * pk);
  const eo = env(decode(stem({ ...oldNotes[i], at: 0 }, 4), 0, 1.0)), po = Math.max(...eo);
  const eAll = env(decode(solo, 0, 4));
  const pkAll = Math.max(...eAll);
  const tPk = eAll.indexOf(pkAll);
  let tDecay = eAll.length - 1;
  for (let k = tPk; k < eAll.length; k++) if (eAll[k] < pkAll * 10 ** (-30 / 20)) { tDecay = k; break; }
  return {
    ringsOutIn_s_to_minus30dB: Math.round((tDecay - tPk) * 5) / 1000,
    light: i + 1, at: LIGHT_AT[i], pitch: NAMES[i], targetHz: Math.round(target), ratioToFirst: Number(JUST[i].toFixed(3)),
    tuned: pitchCheck(x, target), attackMs_tuned: (t90 - t10) * 5,
    untunedFirstProposal: { mainPartialHz: Math.round(GLASS_HZ * OLD_LADDER[i]), tonalSharePct: o.tonalSharePct, attackMs: (eo.findIndex((v) => v >= 0.9 * po) - eo.findIndex((v) => v >= 0.1 * po)) * 5 },
  };
});

// Rain handover: no step in loudness, and the level it settles at is the village's own
{
  const x = decode(master, 112, TOTAL);
  const w = Math.round(0.1 * SR);
  let worst = { dB: 0, at: 0 };
  let prev = null;
  for (let i = 0; i + w <= x.length; i += w) {
    const v = db(rms(x.subarray(i, i + w)));
    if (prev !== null && Number.isFinite(v) && Number.isFinite(prev) && Math.abs(v - prev) > Math.abs(worst.dB)) worst = { dB: r1(v - prev), at: r1(112 + i / SR) };
    prev = v;
  }
  checks.rainHandover = {
    rainFadesInFrom: 113.5, rainFullAt: 119, rainLevelAtEnd: MIX.rain, villageRainLevel: 0.55,
    largestStepIn100msWindows: worst,
    windOpeningLowpassHz: '420 -> 1100 -> 2200 (cross-faded from 109.5 s)',
    tailSeconds: TAIL,
  };
}
checks.bedGain = bed;
checks.noteLevel = noteLevel;
checks.humLevel = humLevel;

// Every cue: its peak, and how far the momentary loudness jumps when it arrives
const peakIn = (a, b) => r1(db(decode(master, a, b).reduce((m, v) => Math.max(m, Math.abs(v)), 0)));
const Mat = (t) => { const f = L.frames.find((q) => q.t >= t); return f ? f.M : -Infinity; };
const Mmax = (a, b) => L.frames.filter((q) => q.t > a && q.t <= b).reduce((m, q) => Math.max(m, q.M), -Infinity);
const cueList = [
  ['shimmer, first note', 2.4], ['shimmer, second note', 2.9], ['spark 1', 37], ['spark 2', 48], ['spark 3', 50],
  ['torch-off click', 52.0], ['door opens', 55.3], ['door closes', 58.2],
  ...LIGHT_AT.map((t, i) => [`light ${i + 1} note`, t]), ['rain begins', 113.5],
];
checks.cues = cueList.map(([name, t]) => {
  const before = Mat(t - 0.05), after = Mmax(t, t + 0.9);
  return { cue: name, at: t, peakDbfs: peakIn(t, t + 0.9), momentaryBefore: Number.isFinite(before) ? r1(before) : 'silence', momentaryAfter: r1(after), jumpLU: Number.isFinite(before) ? r1(after - before) : null };
});
checks.loudestBefore112 = (() => { const f = L.frames.filter((q) => q.t < 112 && Number.isFinite(q.M)); const m = f.reduce((a, b) => (b.M > a.M ? b : a)); return { LUFS: m.M, at: r1(m.t) }; })();
checks.silenceInTheMp3 = { afterNour: r1(db(rms(decode(join(AUDIO, 'mix-1.mp3'), 52.45, 55.25)))), beforeFaintWind: r1(db(rms(decode(join(AUDIO, 'mix-1.mp3'), 106.2, 109.3)))) };
checks.removedFromFirstProposal = 'the lamp spark at 112 s (you asked for silence, then faint wind)';
writeFileSync(join(OUT, 'checks.json'), JSON.stringify(checks, null, 1));

// ---- Excerpts for the page ---------------------------------------------------------------------------------------
const cut = (name, a, b, src = master) => ff(['-ss', String(a), '-to', String(b), '-i', src, '-c:a', 'libmp3lame', '-q:a', '3', join(AUDIO, `${name}.mp3`)], name);
cut('x-shimmer-0-9', 0, 9);
cut('x-hum-and-sparks-24-56', 24, 56);
cut('x-silence-48-62', 48, 62);
cut('x-lights-82-106', 82, 106);
cut('x-ending-104-127', 104, TOTAL);
// notes alone, tuned and as first proposed, on the same clock (84-100 s)
mixdown('x-lights-alone-tuned', lights, TOTAL, false);
ff(['-ss', '84', '-to', '100', '-i', join(WORK, 'x-lights-alone-tuned.wav'), '-c:a', 'libmp3lame', '-q:a', '3', join(AUDIO, 'x-lights-alone-tuned.mp3')], 'solo tuned');
mixdown('x-lights-alone-old', oldNotes, TOTAL, false);
ff(['-ss', '84', '-to', '100', '-i', join(WORK, 'x-lights-alone-old.wav'), '-c:a', 'libmp3lame', '-q:a', '3', join(AUDIO, 'x-lights-alone-first-proposal.mp3')], 'solo old');
cut('x-hum-alone-new-38-52', 38, 52, humOnly);
cut('x-hum-alone-first-proposal-38-52', 38, 52, join(WORK, 'hum-old.wav'));


// ---- The review page ---------------------------------------------------------------------------------------------
ff(['-i', master, '-lavfi', 'showspectrumpic=s=1700x430:legend=1:scale=log:fscale=log:start=40:stop=9000', join(OUT, 'mix-1-spectrogram.png')], 'spectrogram');
const mmss = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
const rows = [
  [2.4, 'Mehdi and Nour: warm shimmer', 'sfx100v2_glass_02.ogg (CC0, 100 CC0 SFX 2, rubberduck)', 'two soft notes, C#6 and G#6 (a fifth), swelling in over 40 ms into a long tail; with the air bed'],
  [0, 'Air under the first minute', 'amb-wind.mp3 (CC0, Luke.RUSTLTD; in the game, muted today)', 'low-passed at 420 Hz, in over 7 s, thinning from 27 s to 46 s, cut at 52.0'],
  [27, 'The light deteriorates: hum', 'generator-run.mp3 (CC0, YCbCr; in the game, muted today)', 'five copies at 2.4-5 times speed, hard-compressed flat, 100/200/300 Hz lifted, a faint noise reverb; rises to 52.0, then cut'],
  [37, 'Three sparks (37, 48, 50 s)', 'generator-spark.mp3 (CC0, BMacZero)', `low-passed at 4 kHz, peak ${checks.cues[2].peakDbfs} dBFS each`],
  [52, 'The light goes out', 'torch-off.mp3 (CC0, FunnyDude)', `one dry click, peak ${checks.cues[5].peakDbfs} dBFS; then ${(55.3 - checks.silenceAfterNour.quietFrom).toFixed(1)} s of digital silence`],
  [55.3, 'The door, far off', 'door-open.mp3 at 55.3 s and door-close.mp3 at 58.2 s (CC0, Kenney)', 'low-passed at 650 and 500 Hz; peaks -27 and -29 dBFS'],
  [56, 'Story tension (to 1:46)', 'sfx100v2_loop_ambient_03.ogg (CC0, 100 CC0 SFX 2, rubberduck)', 'three copies at 100%, 84% and 71% speed, low-passed at 400 Hz, each swelling slowly so the 3.5 s loop cannot be heard; in over 10 s, out from 1:40 to 1:46'],
  [86, 'Seven lights: seven glass notes (1:26 to 1:35)', 'sfx100v2_glass_02.ogg', 'C#6 D#6 F6 G#6 A#6 C#7 D#7, in just intonation (a major pentatonic), 1.5 s apart, getting a little louder; the lamp is the lowest and warmest'],
  [106, 'Silence, then faint wind (1:46 to 1:53)', 'amb-wind.mp3', 'true silence to 1:49.5, then wind in over 3.5 s at 420 Hz'],
  [113.5, 'Wind opens into the rain (1:53.5 to 2:01.5)', 'amb-wind.mp3 + amb-rain.mp3 (the approved rain; CC0, Kresiek The Furry)', 'wind opens 420 -> 1100 -> 2200 Hz; rain in from 113.5 to full at 119, at the village\'s own level (0.55)'],
  [121.5, 'The "Click to enter" prompt (only in this preview)', 'amb-rain.mp3', 'rain carries on at the village\'s level until the click'],
];
const jf = (v) => (v === null || v === undefined ? 'n/a' : v);
const noteRows = checks.notes.map((n) => `<tr><td>${n.light}</td><td>${n.pitch}</td><td>${n.targetHz} Hz</td><td>${n.tuned.centsOff > 0 ? '+' : ''}${n.tuned.centsOff} cents</td><td>${n.tuned.tonalSharePct}%</td><td>${n.untunedFirstProposal.tonalSharePct}%</td></tr>`).join('');
const cueRows = checks.cues.map((c) => `<tr><td>${mmss(c.at)}</td><td>${c.cue}</td><td>${c.peakDbfs} dBFS</td><td>${c.momentaryBefore === 'silence' ? 'from silence' : c.momentaryBefore + ' LUFS'}</td><td>${c.momentaryAfter} LUFS</td><td>${jf(c.jumpLU)}</td></tr>`).join('');
const h = checks.hum;
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Opening cinematic: first listening mix</title>
<meta name="viewport" content="width=device-width,initial-scale=1"><style>
body{background:#0e0f13;color:#e6e1d6;font:16px/1.5 Georgia,serif;max-width:60rem;margin:2rem auto;padding:0 1rem}
h1{font-weight:400}h2{font-weight:400;margin-top:2.4rem;border-bottom:1px solid #333;padding-bottom:.3rem}
table{border-collapse:collapse;width:100%;font:14px/1.4 system-ui,sans-serif;margin:.6rem 0}
td,th{border-bottom:1px solid #2a2c33;padding:.35rem .5rem;text-align:left;vertical-align:top}th{color:#b9b2a2;font-weight:600}
audio{width:100%;margin:.4rem 0}button{background:#2a2c33;color:#e6e1d6;border:1px solid #444;border-radius:4px;padding:.15rem .5rem;cursor:pointer}
.note{background:#1a1c22;border-left:3px solid #c9a35b;padding:.6rem .9rem;margin:1rem 0;font:15px/1.5 system-ui,sans-serif}
.x{display:grid;grid-template-columns:1fr;gap:.2rem}.x p{margin:.6rem 0 0;font:14px system-ui,sans-serif;color:#b9b2a2}
img{max-width:100%}
</style></head><body>
<h1>Opening cinematic: first listening mix</h1>
<p>Built from your picks of 19 December. <b>Nothing is wired.</b> The game, <code>approved.ts</code>, the village's audio and the opening's default (<code>never</code>) are unchanged. These files are for listening only.</p>
<div class="note">I could measure this mix, not hear it. Everything below that says "harmonious", "not a generator" or "restrained" is a measurement, not a judgement by ear. You are the listener.</div>
<h2>The whole opening</h2>
<audio id="a" controls preload="auto" src="audio/mix-1.mp3"></audio>
<p>127.5 s: the opening's 121.5 s on its own clock, then 6 s of the "Click to enter" prompt, so you can hear the rain carry on. Jump to: ${rows.map((r) => `<button onclick="a.currentTime=${Math.max(0, r[0] - 1)};a.play()">${mmss(r[0])}</button>`).join(' ')}</p>
<img src="mix-1-spectrogram.png" alt="Spectrogram of the whole mix, log frequency, 40 Hz to 9 kHz">
<h2>What plays when</h2>
<table><tr><th>Time</th><th>Moment</th><th>Sound</th><th>Treatment</th></tr>${rows.map((r) => `<tr><td>${mmss(r[0])}</td><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td></tr>`).join('')}</table>
<p>Not in the mix: music, voice, heartbeat, thunder, knocks, creaks, and the lamp spark at 1:52 that was in the first proposal (you asked for silence, then faint wind).</p>
<h2>Listen to the parts</h2>
<div class="x">
<p>0:00 to 0:09: the shimmer and the air</p><audio controls src="audio/x-shimmer-0-9.mp3"></audio>
<p>0:24 to 0:56: the hum, the three sparks, the click and the silence after it</p><audio controls src="audio/x-hum-and-sparks-24-56.mp3"></audio>
<p>0:48 to 1:02: the cut, the silence, the door</p><audio controls src="audio/x-silence-48-62.mp3"></audio>
<p>1:22 to 1:46: the seven lights, with the bed</p><audio controls src="audio/x-lights-82-106.mp3"></audio>
<p>The seven notes alone, as I tuned them (1:24 to 1:40)</p><audio controls src="audio/x-lights-alone-tuned.mp3"></audio>
<p>The seven notes alone, as in the first proposal (same clock, untuned, no tail)</p><audio controls src="audio/x-lights-alone-first-proposal.mp3"></audio>
<p>The hum alone, this mix (0:38 to 0:52)</p><audio controls src="audio/x-hum-alone-new-38-52.mp3"></audio>
<p>The hum alone, as in the first proposal</p><audio controls src="audio/x-hum-alone-first-proposal-38-52.mp3"></audio>
<p>1:44 to 2:07: silence, wind, rain, and the prompt</p><audio controls src="audio/x-ending-104-127.mp3"></audio>
</div>
<h2>Your six checks</h2>
<h3>1. The seven notes</h3>
<p>A glass clink is not a pitched note, so I measured the sample (its main partial sits at 2216 Hz) and played it at the speed that puts that partial on each pitch. The seven pitches are a major pentatonic in just intonation (1, 9/8, 5/4, 3/2, 5/3, 2, 9/4 over C#6), so any of them sounds with any other, and as the tails overlap they pile up into a chord. Each note is the sample's one sustained stretch, swelling in over about 40 ms (no hard click), with a 3.4 s reverb tail made for this and the sample's low thump filtered off. "Tonal share" is how much of the sound's energy sits on its note.</p>
<table><tr><th>Light</th><th>Note</th><th>Target</th><th>Measured</th><th>Tonal share, tuned</th><th>Tonal share, first proposal</th></tr>${noteRows}</table>
<h3>2. The hum</h3>
<p>The generator file chugs about nine times a second, which is what makes it sound like an engine. Played 2.4 to 5 times faster, that chug becomes a 20-45 Hz flutter that merges into a buzz; a hard, fast compressor flattens what is left, and narrow lifts at 100, 200 and 300 Hz give it the pitch of mains hum. Measured: loudness wobble ${h.chugSpread_thisMix} (source file ${h.chugSpread_theSourceFile}, first proposal ${h.chugSpread_firstProposal}); strongest repeat of its loudness pattern ${h.repeatingPulse_thisMix.strength} at ${h.repeatingPulse_thisMix.atMs} ms (the first proposal repeated itself at ${h.repeatingPulse_firstProposal.strength} every ${h.repeatingPulse_firstProposal.atMs} ms, its 2.8 s loop coming round). Its tone centre is ${h.centroidHz_thisMix} Hz. Note that the loudness wobble is higher than the first proposal's: the hum is now run through a faint noise reverb, so it is a smoothed noise with a slow random shimmer and no repeating pattern. Numbers cannot say whether that reads as hum, so it is the first thing to judge by ear.</p>
<h3>3. The silence after Nour</h3>
<p>The click is at 52.0 s. The mix is below -80 dBFS from ${checks.silenceAfterNour.quietFrom} s, and from ${checks.silenceAfterNour.from} s to ${checks.silenceAfterNour.to} s it is exactly zero, in the WAV and in the MP3 (measured: ${checks.silenceAfterNour.rmsDbfs === null ? 'minus infinity' : checks.silenceAfterNour.rmsDbfs} dBFS). The door opens at 55.3 s. Nothing rings across the gap: the hum, air, reverb tails and sparks all end by 52.2 s.</p>
<p>The same holds from ${checks.silenceBeforeFaintWind.quietFrom} s to 109.5 s, before the faint wind.</p>
<h3>4. The rain handover</h3>
<p>The rain is the game's own file at the village's level (0.55). It fades in from 113.5 s to full at 119 s on a smooth curve, under wind that opens from 420 Hz to 2.2 kHz, and holds at 0.55 to the end, so it sits where the village's rain starts. The largest loudness step between neighbouring 100 ms stretches from 112 s to the end is ${checks.rainHandover.largestStepIn100msWindows.dB} dB, at ${checks.rainHandover.largestStepIn100msWindows.at} s, on the rain's first seconds. <b>That is a swell of about 20 LU</b> over the last seconds, from -43 LUFS to the rain at -21: the rain is the loudest thing in the opening, because it is the village's real level. If it is too much, the choice is a longer or later swell, not a lower rain, or the rain would drop when the game takes over. What I did not test: the actual switch from the cinematic's rain to the village's, by ear. The opening's own automated tests check that the rain keeps sounding through the prompt, nothing more.</p>
<h3>5. Nothing sudden or loud</h3>
<p>Loudest moment before the rain: ${checks.loudestBefore112.LUFS} LUFS (momentary) at ${checks.loudestBefore112.at} s. The rain at full is -20.5 LUFS. "Jump" is how much the 400 ms loudness rises when a cue arrives. Cue peaks were set on purpose: sparks -27, click -25, door -27 and -29 dBFS.</p>
<table><tr><th>Time</th><th>Cue</th><th>Peak</th><th>Before</th><th>After</th><th>Jump (LU)</th></tr>${cueRows}</table>
<h3>6. Level, overall</h3>
<p>Integrated ${checks.loudness.integratedLUFS} LUFS (dominated by the rain at the end), true peak ${checks.loudness.truePeakDbfs} dBFS (the rain). Before the rain nothing is louder than ${checks.loudestBefore112.LUFS} LUFS momentary.</p>
<h2>What changes in the game when you approve</h2>
<ul>
<li>A separate cinematic-only list of sounds (the architecture you approved); <code>approved.ts</code> stays as it is.</li>
<li>The rain cue must start at 113.5 s (now 115) and fade in over 5.5 s (now a fixed 3 s): the engine's fade becomes a per-cue value.</li>
<li>The cinematic's cue list has to carry what this mix uses: a level, a low-pass and a speed (pitch) per sound, one-shot cues at given times, and loops made of several copies at different speeds. The game's engine already takes level, speed and low-pass per sound; I have not yet checked how much of that the cinematic's own cue layer passes through.</li>
<li>The reverb tail here is made offline. In the game it would be a pre-rendered file for each of the two note groups (shimmer, seven lights), or the notes would be rendered in advance: these are new audio files and need your approval as files.</li>
</ul>
<p><small>Made by <code>tools/cinematic-sound-mix-1.mjs</code>. It reads the game's sound files and two files in <code>game_media/downloads/audio/100-cc0-sfx-2</code> (CC0, recorded in the provenance). It writes only to this folder.</small></p>
</body></html>`;
writeFileSync(join(OUT, 'index.html'), html);
if (process.argv.includes('--export')) {
  // The approved mix without the rain, cut where it is silent: 0-52.3 s, 55.3-106 s, 109.5-121.5 s.
  const dest = resolve('public/assets/cinematic-audio');
  mkdirSync(dest, { recursive: true });
  const noRain = mixdown('mix-no-rain', plan.filter((x) => x !== rain), TOTAL, false);
  const parts = [['opening-a', 0, 52.3], ['opening-b', 55.3, 106.0], ['opening-c', 109.5, 121.5]];
  const out = {};
  for (const [name, a, b] of parts) {
    const file = join(dest, `${name}.mp3`);
    // 20 ms fade out so a part never ends on a click; each part starts and ends in silence, except B's first sample (the door).
    ff(['-ss', String(a), '-to', String(b), '-i', noRain, '-af', `afade=t=out:st=${b - a - 0.02}:d=0.02`, '-c:a', 'libmp3lame', '-q:a', '2', file], name);
    out[name] = Number(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' }).stdout);
  }
  console.log('EXPORTED', JSON.stringify(out));
}
if (process.env.KEEP) spawnSync('cp', ['-r', WORK, process.env.KEEP]);
rmSync(WORK, { recursive: true, force: true });
console.log(JSON.stringify(checks, null, 1));
