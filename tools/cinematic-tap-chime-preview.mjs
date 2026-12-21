/**
 * REVIEW ONLY: a listening preview of a soft chime for tapping one of the seven lights in the revised opening.
 *   node tools/cinematic-tap-chime-preview.mjs
 * Writes game_media/review/cinematic-12-17/tap-chime-1/ (index.html, checks.json, audio/*.mp3) and nothing else:
 * no file in src/ or public/, and nothing is wired into the game. Needs ffmpeg, and the approved mix from
 * sound-mix-1 (audio/mix-1.mp3, checks.json) as the bed the chimes are heard over.
 *
 * Each chime is the same glass sample as the seven arrival notes (sfx100v2_glass_02, CC0, recorded in PROVENANCE.md),
 * tuned the same way: played at the speed that puts its 2216 Hz partial on the light's own pitch (C#6 D#6 F6 G#6 A#6
 * C#7 D#7, just intonation, a major pentatonic), so a tap sounds the note of the light that was tapped, and any taps in
 * any order are consonant. Two proposals: A "soft answer" (a short reverb tail), B "touch" (drier and shorter).
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const OUT = resolve('game_media/review/cinematic-12-17/tap-chime-1');
const AUDIO = join(OUT, 'audio');
mkdirSync(AUDIO, { recursive: true });
const WORK = mkdtempSync(join(OUT, '.work-'));
const SR = 44100;
const GLASS = resolve('game_media/downloads/audio/100-cc0-sfx-2/x/sfx100v2_glass_02.ogg');
const MIX1 = resolve('game_media/review/cinematic-12-17/sound-mix-1');

const GLASS_HZ = 2216;
const TONIC = 1108.7;
const JUST = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2, 9 / 4];
const NAMES = ['C#6', 'D#6', 'F6', 'G#6', 'A#6', 'C#7', 'D#7'];
// The arrival notes' own level (calibrated in sound-mix-1 so the seven together read -38 LUFS).
const V = JSON.parse(readFileSync(join(MIX1, 'checks.json'), 'utf8')).noteLevel.v;

// `belowArrival` is how much quieter each chime is than the arrival note of the same light, in LUFS over the chime's own file.
// Every chime of a variant is brought to the same loudness, so no light is louder to tap than another.
const VARIANTS = {
  A: { name: 'soft answer', belowArrival: 6, ir: { seconds: 2.4, t60: 1.8 }, reverb: 3, attack: 0.03 },
  B: { name: 'touch', belowArrival: 8, ir: { seconds: 1.3, t60: 0.8 }, reverb: 2, attack: 0.02 },
};

function ff(args, what) {
  const r = spawnSync('ffmpeg', ['-y', '-v', 'error', ...args], { encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(`${what}: ${r.stderr}`);
}

/** A reverb tail of decaying, darkening noise (the same kind as the mix's), `seconds` long, 60 dB down in `t60`. */
function makeIR(name, { seconds, t60 }) {
  const n = Math.round(seconds * SR);
  let seed = 1234567;
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
  };
  const buf = Buffer.alloc(44 + n * 8);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 8, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(3, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 8, 28); buf.writeUInt16LE(8, 32); buf.writeUInt16LE(32, 34); buf.write('data', 36); buf.writeUInt32LE(n * 8, 40);
  for (let ch = 0; ch < 2; ch++) {
    let y = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      y += (0.55 - 0.43 * Math.min(1, t / (t60 * 0.7))) * (rnd() - y);
      buf.writeFloatLE(t < 0.018 ? 0 : y * Math.exp((-6.9 * (t - 0.018)) / t60) * Math.min(1, (seconds - t) / 0.2), 44 + (i * 2 + ch) * 4);
    }
  }
  const p = join(WORK, `ir-${name}.wav`);
  writeFileSync(p, buf);
  return p;
}

/** One chime for light `i` (0 to 6): wav (float) and mp3. */
function chime(variant, i, gainDb = 0) {
  const v = VARIANTS[variant];
  const f = TONIC * JUST[i];
  const ir = IR[variant];
  const pre = [
    'aformat=channel_layouts=stereo', `aresample=${SR}`,
    'atrim=start=0.17:end=0.34', 'asetpts=PTS-STARTPTS', 'afade=t=out:st=0.14:d=0.03', // the stretch where the 2.2 kHz partial sings
    `asetrate=${Math.round((SR * f) / GLASS_HZ)}`, `aresample=${SR}`,
    `highpass=f=${Math.round(0.6 * f)}`, `lowpass=f=${Math.round(1.9 * f)}`,
    `equalizer=f=${Math.round(f)}:t=q:w=18:g=8`,
    `afade=t=in:d=${v.attack}`,
    `apad=pad_dur=${v.ir.seconds + 0.5}`,
  ];
  const wav = join(WORK, `chime-${variant}${i + 1}.wav`);
  ff(['-i', GLASS, '-i', ir, '-filter_complex', `[0:a]${pre.join(',')}[d];[d][1:a]afir=dry=1:wet=${v.reverb}[w];[w]volume=${V * 0.5 * 10 ** (gainDb / 20)}[o]`, '-map', '[o]', '-c:a', 'pcm_f32le', wav], `chime ${variant}${i}`);
  // a quiet fade at the very end so the file never ends on a click, and a cut at 4 s at the most
  const trimmed = join(WORK, `chime-${variant}${i + 1}-t.wav`);
  ff(['-i', wav, '-af', `atrim=0:${v.ir.seconds + 0.3},afade=t=out:st=${v.ir.seconds - 0.1}:d=0.4,alimiter=limit=0.89:level=false`, '-c:a', 'pcm_f32le', trimmed], 'trim');
  ff(['-i', trimmed, '-c:a', 'libmp3lame', '-q:a', '2', join(AUDIO, `chime-${variant}-light-${i + 1}.mp3`)], 'mp3');
  return trimmed;
}

// ---- Measuring ----------------------------------------------------------------------------------------------
function decode(file) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(String(r.stderr));
  return new Float32Array(r.stdout.buffer, r.stdout.byteOffset, Math.floor(r.stdout.byteLength / 4));
}
const db = (x) => (x > 0 ? Math.round(20 * Math.log10(x) * 10) / 10 : -Infinity);
function lufsOf(file) {
  const l = spawnSync('ffmpeg', ['-v', 'info', '-i', file, '-af', 'volume=40dB,ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  const sum = l.split('Summary:')[1];
  return { lufs: Math.round((Number(/I:\s+(-?[\d.]+) LUFS/.exec(sum)?.[1]) - 40) * 10) / 10, truePeakDbfs: Math.round((Number(/Peak:\s+(-?[\d.]+) dBFS/.exec(sum)?.[1]) - 40) * 10) / 10 };
}
/** Strength of the sound at `hz` over the whole of x (Goertzel). */
function power(x, hz) {
  const w = (2 * Math.PI * hz) / SR;
  const c = 2 * Math.cos(w);
  let s1 = 0, s2 = 0;
  for (let i = 0; i < x.length; i++) {
    const s = x[i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (x.length - 1))) + c * s1 - s2;
    s2 = s1; s1 = s;
  }
  return s1 * s1 + s2 * s2 - c * s1 * s2;
}
function peakNear(x, hz) {
  let best = { p: 0, cents: 0 };
  for (let c = -150; c <= 150; c += 2) {
    const p = power(x, hz * 2 ** (c / 1200));
    if (p > best.p) best = { p, cents: c };
  }
  return best.cents;
}
/** Seconds until the 50 ms RMS falls 35 dB below its loudest. */
function ringsOut(x) {
  const step = Math.round(SR * 0.05);
  const levels = [];
  for (let i = 0; i + step <= x.length; i += step) levels.push(Math.sqrt(x.slice(i, i + step).reduce((s, v) => s + v * v, 0) / step));
  const top = Math.max(...levels);
  const at = levels.findIndex((l, k) => k > levels.indexOf(top) && l < top * 10 ** (-35 / 20));
  return at < 0 ? null : Math.round(at * 0.05 * 100) / 100;
}

/** The loudness of one arrival note (light 4, as in the mix: 3.4 s tail, level V x 0.86), over its first 2.7 s, as a reference. */
const ARRIVAL_IR = makeIR('arrival', { seconds: 4.2, t60: 3.4 });
const ARRIVAL = (() => {
  const f = TONIC * JUST[3];
  const pre = ['aformat=channel_layouts=stereo', `aresample=${SR}`, 'atrim=start=0.17:end=0.34', 'asetpts=PTS-STARTPTS', 'afade=t=out:st=0.14:d=0.03',
    `asetrate=${Math.round((SR * f) / GLASS_HZ)}`, `aresample=${SR}`, `highpass=f=${Math.round(0.6 * f)}`, `lowpass=f=${Math.round(1.9 * f)}`,
    `equalizer=f=${Math.round(f)}:t=q:w=18:g=8`, 'afade=t=in:d=0.04', 'apad=pad_dur=5'];
  const wav = join(WORK, 'arrival4.wav');
  ff(['-i', GLASS, '-i', ARRIVAL_IR, '-filter_complex', `[0:a]${pre.join(',')}[d];[d][1:a]afir=dry=1:wet=4[w];[w]volume=${V * 0.86},atrim=0:2.7[o]`, '-map', '[o]', '-c:a', 'pcm_f32le', wav], 'arrival');
  return lufsOf(wav).lufs;
})();

const IR = Object.fromEntries(Object.entries(VARIANTS).map(([k, v]) => [k, makeIR(k, v.ir)]));

const checks = { arrivalNoteLevel: V, arrivalNoteLufsOverFirst2_7s: ARRIVAL, variants: {} };
const wavs = {};
for (const k of Object.keys(VARIANTS)) {
  wavs[k] = [];
  checks.variants[k] = { name: VARIANTS[k].name, notes: [] };
  for (let i = 0; i < 7; i++) {
    // First pass at a fixed level, measured; second pass with the gain that puts this note at the variant's loudness.
    const target = ARRIVAL - VARIANTS[k].belowArrival;
    const first = lufsOf(chime(k, i)).lufs;
    const w = chime(k, i, target - first);
    wavs[k].push(w);
    const x = decode(w);
    const f = TONIC * JUST[i];
    checks.variants[k].notes.push({
      light: i + 1, pitch: NAMES[i], targetHz: Math.round(f), centsOff: peakNear(x, f),
      peakDbfs: db(Math.max(...x.map(Math.abs))), ...lufsOf(w), ringsOut35dB_s: ringsOut(x), lengthS: Math.round((x.length / SR) * 100) / 100,
    });
  }
}

// ---- In context: the approved mix, 94 to 108 s, with taps over it ----------------------------------------------------
// Taps (seconds into the excerpt, light 1-7): single taps, an arpeggio up the seven lights at 4 per second, and one light tapped three times.
const TAPS = [[1.5, 4], [3.0, 1], [4.0, 7], ...[1, 2, 3, 4, 5, 6, 7].map((l, k) => [5.5 + k * 0.25, l]), [9.5, 3], [9.85, 3], [10.2, 3]];
const EXC = join(WORK, 'excerpt.wav');
ff(['-ss', '94', '-t', '14', '-i', join(MIX1, 'audio/mix-1.mp3'), '-ar', String(SR), '-ac', '2', '-c:a', 'pcm_f32le', EXC], 'excerpt');
ff(['-i', EXC, '-c:a', 'libmp3lame', '-q:a', '3', join(AUDIO, 'context-none.mp3')], 'none');
for (const k of Object.keys(VARIANTS)) {
  const inputs = ['-i', EXC, ...TAPS.flatMap(([, l]) => ['-i', wavs[k][l - 1]])];
  const g = TAPS.map(([t], j) => `[${j + 1}:a]adelay=${Math.round(t * 1000)}|${Math.round(t * 1000)}[t${j}]`).join(';');
  const mixIn = `[0:a]${TAPS.map((_, j) => `[t${j}]`).join('')}amix=inputs=${TAPS.length + 1}:normalize=0:duration=first,alimiter=limit=0.89:level=false[o]`;
  const wav = join(WORK, `context-${k}.wav`);
  ff([...inputs, '-filter_complex', `${g};${mixIn}`, '-map', '[o]', '-c:a', 'pcm_f32le', wav], `context ${k}`);
  ff(['-i', wav, '-c:a', 'libmp3lame', '-q:a', '3', join(AUDIO, `context-${k}.mp3`)], 'ctx mp3');
  const m = lufsOf(wav);
  checks.variants[k].context = { ...m, note: 'integrated over the 14 s excerpt, taps included' };
}
checks.variants.none = { context: lufsOf(EXC) };
checks.taps = TAPS.map(([t, l]) => ({ atS: t, light: l }));

writeFileSync(join(OUT, 'checks.json'), JSON.stringify(checks, null, 1));

const rows = (k) => checks.variants[k].notes.map((n) => `<tr><td>${n.light}</td><td>${n.pitch}</td><td>${n.targetHz} Hz</td><td>${n.centsOff > 0 ? '+' : ''}${n.centsOff} cents</td><td>${n.peakDbfs} dBFS</td><td>${n.lufs} LUFS</td><td>${n.ringsOut35dB_s ?? '-'} s</td></tr>`).join('');
const players = (k) => [0, 1, 2, 3, 4, 5, 6].map((i) => `<audio controls preload="none" src="audio/chime-${k}-light-${i + 1}.mp3"></audio> <small>light ${i + 1}, ${NAMES[i]}</small><br>`).join('');
writeFileSync(join(OUT, 'index.html'), `<!doctype html><meta charset="utf-8"><title>Tap chime: listening preview</title>
<style>body{background:#111;color:#e6e6e6;font:16px/1.55 system-ui,sans-serif;max-width:52rem;margin:2rem auto;padding:0 1rem}h1,h2{font-weight:600}audio{margin:.2rem 0;height:32px;width:22rem;max-width:100%}table{border-collapse:collapse;font-size:14px}td,th{border:1px solid #333;padding:.25rem .5rem;text-align:left}.note{background:#1a1c22;border-left:3px solid #c9a35b;padding:.6rem .9rem;margin:1rem 0}</style>
<h1>Tapping a light: a soft chime, for you to listen to</h1>
<div class="note">I can measure these files, not hear them. Nothing here is in the game: no file in <code>public/</code>, nothing wired, <code>approved.ts</code> untouched. Tapping a light is silent in the opening today.</div>
<p>When a viewer taps one of the seven lights (revised opening, 1:26 to 1:52), the light answers with a ring. These are two proposals for a sound to go with the ring. Each is the <b>note of the light that was tapped</b>, cut from the same glass sample as the seven arrival notes and tuned the same way (a major pentatonic in just intonation), so taps in any order, or all seven in a row, are consonant. It is quieter than the arrival notes.</p>
<h2>In context: the approved mix, 1:34 to 1:48, with taps over it</h2>
<p>Taps: light 4 at 1.5 s, light 1 at 3 s, light 7 at 4 s; then all seven in a run, four per second, from 5.5 s (the worst case for a thumb dragging along them); then light 3 three times at 9.5, 9.85 and 10.2 s (the chimes simply overlap here; in the game a repeat tap would cut the previous chime with a 60 ms fade).</p>
<p>Without any tap (the mix as you approved it)<br><audio controls src="audio/context-none.mp3"></audio></p>
<p><b>A, soft answer</b> (short reverb tail, ${checks.variants.A.notes[3].ringsOut35dB_s} s to fade)<br><audio controls src="audio/context-A.mp3"></audio></p>
<p><b>B, touch</b> (drier and shorter, ${checks.variants.B.notes[3].ringsOut35dB_s} s to fade)<br><audio controls src="audio/context-B.mp3"></audio></p>
<h2>Each chime alone</h2>
<h3>A, soft answer</h3>${players('A')}
<table><tr><th>Light</th><th>Note</th><th>Target</th><th>Measured</th><th>Peak</th><th>Loudness</th><th>Fades 35 dB in</th></tr>${rows('A')}</table>
<h3>B, touch</h3>${players('B')}
<table><tr><th>Light</th><th>Note</th><th>Target</th><th>Measured</th><th>Peak</th><th>Loudness</th><th>Fades 35 dB in</th></tr>${rows('B')}</table>
<h2>Rules I would follow if you approve one</h2>
<ul><li>Tapping a light plays that light's own chime, only while the light can be tapped (the same window as the ring).</li>
<li>Played by the opening's own sound player, from the cinematic-only list; never through the game's engine; <code>approved.ts</code> stays unchanged.</li>
<li>It follows the player's volume sliders and mute. Nothing plays while paused, after a skip or with reduced motion (no ring, no chime).</li>
<li>A repeat tap on the same light cuts its chime with a 60 ms fade; at most three chimes at once; none before the first tap.</li></ul>
<p><small>Made by <code>tools/cinematic-tap-chime-preview.mjs</code>. It reads one CC0 file in <code>game_media/downloads/audio/100-cc0-sfx-2</code> (recorded in the provenance) and the approved mix, and writes only to this folder.</small></p>`);

rmSync(WORK, { recursive: true, force: true });
console.log(JSON.stringify(checks, null, 1));
