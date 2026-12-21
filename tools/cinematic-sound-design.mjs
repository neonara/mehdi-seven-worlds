/**
 * Renders the review audio for the cinematic sound-design proposal. REVIEW ONLY: nothing here is loaded by the game.
 *   node tools/cinematic-sound-design.mjs
 * Writes game_media/review/cinematic-12-17/sound-design/audio/*.mp3 (each candidate with the treatment proposed for it,
 * and one sound-only mix of the whole plan on the opening's clock). Needs ffmpeg.
 *
 * What it imitates of the game's audio engine: per-sound level (the MIX number times the cue's own volume), playback rate
 * (pitch), low-pass, and loop fades. It does not use the player's volume sliders (all taken as full).
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const OUT = resolve('game_media/review/cinematic-12-17/sound-design/audio');
mkdirSync(OUT, { recursive: true });
const WORK = mkdtempSync(join(tmpdir(), 'cin-sd-'));
const G = (f) => resolve('public/assets/audio', f);
const D = (f) => resolve('game_media/downloads/audio', f);
const SR = 44100;

/** Level before the player's sliders, from src/levels/level01/audio/sounds.ts. */
const MIX = { wind: 0.3, rain: 0.55, generator: 0.55, spark: 0.7, torch: 0.6, doorOpen: 0.85, doorClose: 0.7, gate: 0.85, newFx: 0.5 };

const lerpExpr = (keys) => {
  // Piecewise-linear value of time `t` (seconds on the opening's clock) as an ffmpeg expression.
  let e = String(keys[keys.length - 1][1]);
  for (let i = keys.length - 2; i >= 0; i--) {
    const [t0, v0] = keys[i];
    const [t1, v1] = keys[i + 1];
    const seg = t1 === t0 ? String(v1) : `${v0}+(${v1}-${v0})*(t-${t0})/(${t1}-${t0})`;
    e = `if(lt(t,${t1}),${seg},${e})`;
  }
  return `if(lt(t,${keys[0][0]}),${keys[0][1]},${e})`;
};

/** One sound placed on a timeline, as a stereo float file `total` seconds long. */
function render(name, total, s) {
  const out = join(WORK, `${name}.wav`);
  const chain = ['aformat=channel_layouts=stereo', `aresample=${SR}`];
  if (s.rate && s.rate !== 1) chain.push(`asetrate=${Math.round(SR * s.rate)}`, `aresample=${SR}`);
  if (s.hp) chain.push(`highpass=f=${s.hp}`);
  if (s.lp) chain.push(`lowpass=f=${s.lp}`);
  const at = s.at ?? 0;
  if (at > 0) chain.push(`adelay=${Math.round(at * 1000)}|${Math.round(at * 1000)}`);
  chain.push(s.keys ? `volume='${lerpExpr(s.keys)}':eval=frame` : `volume=${s.vol}`);
  chain.push(`apad=whole_dur=${total}`, `atrim=0:${total}`);
  const args = ['-y', '-v', 'error', ...(s.loop ? ['-stream_loop', '-1'] : []), '-i', s.src, '-af', chain.join(','), '-t', String(total), '-c:a', 'pcm_f32le', out];
  const r = spawnSync('ffmpeg', args, { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`${name}: ${r.stderr}`);
  return out;
}

function mix(name, total, stems, tail = []) {
  const files = stems.map((s, i) => render(`${name}-${i}`, total, s));
  const out = join(OUT, `${name}.mp3`);
  const args = ['-y', '-v', 'error', ...files.flatMap((f) => ['-i', f]), '-filter_complex', `amix=inputs=${files.length}:normalize=0:duration=longest,alimiter=limit=0.89:level=false`, ...tail, '-c:a', 'libmp3lame', '-q:a', '3', out];
  const r = spawnSync('ffmpeg', args, { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`${name}: ${r.stderr}`);
  const peak = spawnSync('ffmpeg', ['-v', 'info', '-i', out, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  const lufs = /I:\s+(-?[\d.]+) LUFS/.exec(peak.split('Summary:')[1] ?? '')?.[1];
  const tp = /Peak:\s+(-?[\d.]+) dBFS/.exec(peak.split('Summary:')[1] ?? '')?.[1];
  console.log(`${name}.mp3  ${total}s  loudness ${lufs} LUFS  true peak ${tp} dBFS`);
  return { name, lufs, tp };
}

// ---- Files -----------------------------------------------------------------------------------------------------
const F = {
  wind: G('amb-wind.mp3'),
  rain: G('amb-rain.mp3'),
  generator: G('generator-run.mp3'),
  spark: G('generator-spark.mp3'),
  torch: G('torch-off.mp3'),
  doorOpen: G('door-open.mp3'),
  doorClose: G('door-close.mp3'),
  gate: G('gate-open.mp3'),
  static: G('radio-static.mp3'),
  glass2: D('100-cc0-sfx-2/x/sfx100v2_glass_02.ogg'),
  glass3: D('100-cc0-sfx-2/x/sfx100v2_glass_03.ogg'),
  machine1: D('100-cc0-sfx-2/x/sfx100v2_loop_machine_01.ogg'),
  ambient3: D('100-cc0-sfx-2/x/sfx100v2_loop_ambient_03.ogg'),
  door3: D('100-cc0-sfx-2/x/sfx100v2_door_03.ogg'),
  kDoorOpen2: D('50-rpg-sound-effects/x/doorOpen_2.ogg'),
  kDoorClose2: D('50-rpg-sound-effects/x/doorClose_2.ogg'),
  pluck1: D('interface-sounds/x/pluck_001.ogg'),
  pluck2: D('interface-sounds/x/pluck_002.ogg'),
  bell3: D('100-cc0-sfx/x/bell_03.ogg'),
  dark1: D('dark-ambiences/x/ambience-1.wav'),
};

// ---- The plan on the opening's clock (121.5 s) ------------------------------------------------------------------
const TOTAL = 121.5;
const LADDER = [0.5, 0.56, 0.63, 0.71, 0.79, 0.89, 1.0]; // six whole tones; the first light is the lowest
const LIGHT_AT = [86, 87.5, 89, 90.5, 92, 93.5, 95];
const plan = [
  // 0-52: a quiet bed of air under Mehdi and Nour; it thins as the light fails, and is cut at 52.0
  { src: F.wind, loop: true, lp: 420, keys: [[0, 0], [1.5, 0], [7, 0.32 * MIX.wind], [27, 0.32 * MIX.wind], [46, 0.12 * MIX.wind], [51.9, 0.12 * MIX.wind], [52.0, 0.12 * MIX.wind], [52.12, 0], [104.5, 0], [109, 0.3 * MIX.wind], [113.5, 0.3 * MIX.wind], [118.5, 0.15 * MIX.wind], [121.5, 0.15 * MIX.wind]] },
  // 2.4: the warm shimmer as Nour comes up out of the dark: two soft glass notes, a fifth apart
  { src: F.glass2, rate: 0.55, lp: 3200, at: 2.4, vol: 0.35 * MIX.newFx },
  { src: F.glass2, rate: 0.69, lp: 3200, at: 2.75, vol: 0.25 * MIX.newFx },
  // 27-52: the lamp hum rising (a generator at twice its speed is the 100 Hz of mains hum), cut dead at 52.0
  { src: F.generator, loop: true, rate: 2.0, lp: 1800, keys: [[0, 0], [27, 0], [46, 0.3 * MIX.generator], [51.6, 0.42 * MIX.generator], [52.0, 0.42 * MIX.generator], [52.1, 0]] },
  // three small sparks, only on the deep flickers
  ...[37, 48, 50].map((at) => ({ src: F.spark, at, vol: 0.45 * MIX.spark })),
  // 52.0: the light cuts out: one dry click, then nothing until 55.3
  { src: F.torch, at: 52.0, vol: 0.5 * MIX.torch },
  // 55.3 and 58.2: the door of light, heard far off
  { src: F.doorOpen, lp: 650, at: 55.3, vol: 0.55 * MIX.doorOpen },
  { src: F.doorClose, lp: 500, at: 58.2, vol: 0.5 * MIX.doorClose },
  // 56-106: a low bed under the story cards
  { src: F.generator, loop: true, rate: 1.0, lp: 260, keys: [[0, 0], [56, 0], [66, 0.4 * MIX.generator], [84, 0.4 * MIX.generator], [100, 0.2 * MIX.generator], [106, 0]] },
  // 86-95: one soft glass note per light, rising; the first (the lamp) is the lowest and the warmest
  ...LIGHT_AT.map((at, i) => ({ src: F.glass2, rate: LADDER[i], lp: i === 0 ? 2000 : 3000, at, vol: 0.3 * MIX.newFx })),
  // 112: the lamp's own flicker, once
  { src: F.spark, at: 112.0, vol: 0.25 * MIX.spark },
  // 113.5-121.5: the transition: wind that opens as the light lands, and the rain the village already has
  { src: F.wind, loop: true, lp: 2200, keys: [[0, 0], [113.5, 0], [118.5, 0.4 * MIX.wind], [121.5, 0.3 * MIX.wind]] },
  { src: F.rain, loop: true, keys: [[0, 0], [114, 0], [118, MIX.rain], [121.5, MIX.rain]] },
];
const full = mix('plan-full', TOTAL, plan);

// ---- Each candidate as it would be treated ----------------------------------------------------------------------
const notes = (src, rates, gap, base) => rates.map((rate, i) => ({ ...base, src, rate, at: i * gap }));
const results = [full];
const clip = (name, total, stems) => results.push(mix(name, total, stems));

// Warm shimmer at Nour (4 s)
clip('shimmer-A-glass', 4, [{ src: F.glass2, rate: 0.55, lp: 3200, at: 0.2, vol: 0.35 * MIX.newFx }, { src: F.glass2, rate: 0.69, lp: 3200, at: 0.55, vol: 0.25 * MIX.newFx }]);
clip('shimmer-B-pluck', 4, notes(F.pluck1, [0.6, 0.75, 0.9], 0.3, { lp: 3200, vol: 0.4 * MIX.newFx }).map((s) => ({ ...s, at: s.at + 0.2 })));
clip('shimmer-C-bell', 4, [{ src: F.bell3, rate: 0.6, lp: 3500, at: 0.2, vol: 0.22 * MIX.newFx }]);
// Electrical buzz rising, then the cut at 4.0 s and 3 s of silence (8 s)
const cutKeys = (peak, base) => [[0, 0], [4, peak * base], [4.1, 0]];
clip('buzz-A-generator', 8, [{ src: F.generator, loop: true, rate: 2.0, lp: 1800, keys: cutKeys(0.42, MIX.generator) }, { src: F.torch, at: 4.0, vol: 0.5 * MIX.torch }, { src: F.spark, at: 2.2, vol: 0.45 * MIX.spark }]);
clip('buzz-B-machine', 8, [{ src: F.machine1, loop: true, lp: 1200, keys: cutKeys(0.5, 0.55) }, { src: F.torch, at: 4.0, vol: 0.5 * MIX.torch }, { src: F.spark, at: 2.2, vol: 0.45 * MIX.spark }]);
clip('buzz-C-static', 8, [{ src: F.static, loop: true, lp: 1500, keys: cutKeys(0.4, 0.28) }, { src: F.torch, at: 4.0, vol: 0.5 * MIX.torch }, { src: F.spark, at: 2.2, vol: 0.45 * MIX.spark }]);
// The distant door: open then close (4 s)
clip('door-A-church', 4, [{ src: F.doorOpen, lp: 650, at: 0.2, vol: 0.55 * MIX.doorOpen }, { src: F.doorClose, lp: 500, at: 2.6, vol: 0.5 * MIX.doorClose }]);
clip('door-B-kenney', 4, [{ src: F.kDoorOpen2, lp: 650, at: 0.2, vol: 0.55 * MIX.doorOpen }, { src: F.kDoorClose2, lp: 500, at: 2.6, vol: 0.5 * MIX.doorClose }]);
clip('door-C-heavy', 4, [{ src: F.door3, lp: 650, at: 0.2, vol: 0.55 * MIX.doorOpen }, { src: F.gate, lp: 800, at: 2.4, vol: 0.4 * MIX.gate }]);
// The low tension bed (12 s: fades in over 8)
const bedKeys = (v) => [[0, 0], [8, v], [12, v]];
clip('bed-A-generator', 12, [{ src: F.generator, loop: true, rate: 1.0, lp: 260, keys: bedKeys(0.4 * MIX.generator) }]);
clip('bed-B-ambient', 12, [{ src: F.ambient3, loop: true, lp: 400, keys: bedKeys(0.5 * MIX.wind * 2) }]);
clip('bed-C-machine-slow', 12, [{ src: F.machine1, loop: true, rate: 0.6, lp: 300, keys: bedKeys(0.45 * 0.55) }]);
clip('bed-D-dark-ambience', 12, [{ src: F.dark1, loop: true, lp: 600, keys: bedKeys(0.3) }]);
// Seven lights: seven notes, 1.5 s apart (11 s)
const seven = (src, base) => LADDER.map((rate, i) => ({ src, rate, lp: i === 0 ? 2000 : 3000, at: 0.3 + i * 1.5, vol: base }));
clip('lights-A-glass', 11, seven(F.glass2, 0.3 * MIX.newFx));
clip('lights-B-bell', 11, seven(F.bell3, 0.22 * MIX.newFx));
clip('lights-C-pluck', 11, seven(F.pluck2, 0.4 * MIX.newFx));
// Level-match each group to its first (primary) candidate, so listening to them one after another is a fair comparison.
// The gain applied is written to levels.json for the review page: it is how much louder or quieter than the proposed
// cue volume that candidate would be set, to sit at the same loudness.
const levels = {};
const groups = {};
for (const r of results.slice(1)) (groups[r.name.split('-')[0]] ??= []).push(r);
for (const list of Object.values(groups)) {
  const target = Number(list[0].lufs);
  for (const r of list) {
    const gain = Math.round((target - Number(r.lufs)) * 10) / 10;
    levels[r.name] = { lufs: Number(r.lufs), matchedByDb: gain };
    if (Math.abs(gain) < 0.05) continue;
    const file = join(OUT, `${r.name}.mp3`);
    const tmp = join(WORK, `${r.name}-matched.mp3`);
    const x = spawnSync('ffmpeg', ['-y', '-v', 'error', '-i', file, '-af', `volume=${gain}dB`, '-c:a', 'libmp3lame', '-q:a', '3', tmp], { encoding: 'utf8' });
    if (x.status !== 0) throw new Error(x.stderr);
    spawnSync('cp', [tmp, file]);
  }
}
levels['plan-full'] = { lufs: Number(full.lufs), truePeak: Number(full.tp) };
writeFileSync(join(OUT, 'levels.json'), JSON.stringify(levels, null, 1));
console.log(JSON.stringify(levels));

// Transition excerpt of the full plan (112 s to the end) and the promise
for (const [name, a, b] of [['excerpt-promise-104-114', 104, 114], ['excerpt-transition-112-121', 112, 121.5], ['excerpt-silence-48-60', 48, 60]]) {
  const r = spawnSync('ffmpeg', ['-y', '-v', 'error', '-ss', String(a), '-to', String(b), '-i', join(OUT, 'plan-full.mp3'), '-c:a', 'libmp3lame', '-q:a', '3', join(OUT, `${name}.mp3`)], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
}
rmSync(WORK, { recursive: true, force: true });
console.log('done');
