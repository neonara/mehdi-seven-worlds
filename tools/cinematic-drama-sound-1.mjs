/**
 * Listening sheet for the drama of the opening (21 December 2026): REVIEW ONLY. Nothing here is wired into the game; it
 * reads the approved mix (sound-mix-1/audio/mix-1.mp3) and the game's already-shipped, CC0-listed music, and writes
 *   game_media/review/cinematic-12-17/drama-sound-1/  (audio/*.mp3, checks.json, index.html)
 *   node tools/cinematic-drama-sound-1.mjs
 *
 * Accents are SYNTHESISED here from sine waves and noise (no download, no licence). Each clip is the approved mix for a
 * window of the opening with one candidate laid over it at the second it would happen, so it is heard in place.
 * The deliberate silence after her light goes out (52.3 to 55.3 s) is never touched by an accent. Needs ffmpeg.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const OUT = resolve('game_media/review/cinematic-12-17/drama-sound-1');
const AUDIO = join(OUT, 'audio');
mkdirSync(AUDIO, { recursive: true });
const WORK = mkdtempSync(join(OUT, '.work-'));
const MIX = resolve('game_media/review/cinematic-12-17/sound-mix-1/audio/mix-1.mp3');
const MUSIC = {
  ending: resolve('public/assets/audio/music-ending.mp3'),
  opening: resolve('public/assets/audio/music-opening.mp3'),
  suspense: resolve('public/assets/audio/music-suspense.mp3'),
};
const SR = 44100;

function ff(args, what) {
  const r = spawnSync('ffmpeg', ['-y', '-v', 'error', ...args], { encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(`${what}: ${r.stderr}`);
}
let n = 0;
/** A mono wav from an ffmpeg expression (aevalsrc), `dur` seconds. */
function synth(expr, dur, extra = '') {
  const file = join(WORK, `s${n++}.wav`);
  ff(['-f', 'lavfi', '-i', `aevalsrc='${expr}':d=${dur}:s=${SR}${extra ? ',' + extra : ''}`, '-ar', String(SR), '-ac', '1', file], expr);
  return file;
}
/** Noise through a filter chain. */
function noise(color, dur, filters) {
  const file = join(WORK, `n${n++}.wav`);
  ff(['-f', 'lavfi', '-i', `anoisesrc=c=${color}:d=${dur}:r=${SR}:a=0.9,${filters}`, '-ac', '1', file], filters);
  return file;
}
const bell = (f, dur, decay, gain = 1) =>
  synth(`${gain}*(sin(2*PI*${f}*t)+0.35*sin(2*PI*${f * 2.76}*t)*exp(-t*${decay * 2})+0.12*sin(2*PI*${f * 5.4}*t)*exp(-t*${decay * 3.5}))*exp(-t*${decay})*min(1,t*400)`, dur);

/** Lay clips over the mix excerpt [from, to]: each is { file, at (seconds in the opening), gain }. */
/** How far each candidate is pulled down so it sits in the approved mix as an accent: measured against the mix's own level. */
const TRIM_DB = {
  'a1-bloom-chimes': -14, 'a2-air-swell': -2,
  'b1-reach-pad': -8, 'b2-reach-breath': -2,
  'h1-heart-soft': -11, 'h2-heart-deep': -13,
  'c1-snap-pluck': -12, 'c2-snap-glass': -12,
  'd1-door-boom': -5, 'd2-door-bright': -2,
  'g1-finale-chime': -8, 'g2-finale-pad': -3,
};
function scene(name, from, to, layers, music = null) {
  const trim = 10 ** ((TRIM_DB[name] ?? 0) / 20);
  const out = join(AUDIO, `${name}.mp3`);
  const inputs = ['-i', MIX];
  const filters = [`[0:a]atrim=start=${from}:end=${to},asetpts=PTS-STARTPTS,aformat=sample_rates=${SR}:channel_layouts=stereo[base]`];
  const labels = ['[base]'];
  layers.forEach((l, i) => {
    inputs.push('-i', l.file);
    const delay = Math.max(0, Math.round((l.at - from) * 1000));
    filters.push(`[${i + 1}:a]aformat=sample_rates=${SR}:channel_layouts=stereo,volume=${(l.gain ?? 1) * trim},adelay=${delay}|${delay},apad=whole_dur=${to - from}[l${i}]`);
    labels.push(`[l${i}]`);
  });
  if (music) {
    const k = layers.length + 1;
    inputs.push('-i', music.file);
    // The track starts at `at`, comes in over `fadeIn`, and is gone by `until` (fading over `fadeOut`).
    const len = music.until - music.at;
    const delay = Math.max(0, Math.round((music.at - from) * 1000));
    filters.push(
      `[${k}:a]aformat=sample_rates=${SR}:channel_layouts=stereo,atrim=start=${music.skip ?? 0}:end=${(music.skip ?? 0) + len},asetpts=PTS-STARTPTS,` +
        `afade=t=in:d=${music.fadeIn},afade=t=out:st=${len - music.fadeOut}:d=${music.fadeOut},volume=${music.gain},adelay=${delay}|${delay},apad=whole_dur=${to - from}[m]`,
    );
    labels.push('[m]');
  }
  filters.push(`${labels.join('')}amix=inputs=${labels.length}:normalize=0:duration=first,alimiter=limit=0.89[o]`);
  ff([...inputs, '-filter_complex', filters.join(';'), '-map', '[o]', '-t', String(to - from), '-b:a', '128k', out], name);
  return out;
}

// ---- Accents -----------------------------------------------------------------------------------------------------
const A = {};

// Her name, 4.6 s.
{
  const notes = [659.3, 784, 987.8, 1174.7, 1318.5, 1568, 1975.5];
  A.bloomChimes = notes.map((f, i) => ({ file: bell(f, 3.2, 1.7, 0.5), at: 4.6 + [0, 0.09, 0.18, 0.27, 0.4, 0.55, 0.72][i], gain: 0.55 }));
  const air = noise('pink', 3.6, 'bandpass=f=3800:w=3000,afade=t=in:d=0.9,afade=t=out:st=1.2:d=2.4,volume=0.5');
  const pad = synth('0.25*(sin(2*PI*392*t)+0.7*sin(2*PI*587.3*t)+0.4*sin(2*PI*783.99*t))*min(1,t/0.9)*exp(-max(0,t-1.0)*1.1)', 3.6);
  A.airSwell = [{ file: air, at: 4.4, gain: 0.7 }, { file: pad, at: 4.4, gain: 0.5 }];
}

// The hand reaches in, 47 to 50.6 s.
{
  const pad = synth('0.22*(sin(2*PI*98*t)+0.8*sin(2*PI*147*t)+0.6*sin(2*PI*196*t)+0.3*sin(2*PI*246.9*t))*(0.85+0.15*sin(2*PI*0.7*t))*min(1,t/3.0)*(1-min(1,max(0,t-3.4)/0.8))', 4.4);
  A.reachPad = [{ file: pad, at: 47, gain: 0.8 }];
  const breath = noise('brown', 4.4, 'lowpass=f=1500,highpass=f=120,tremolo=f=0.9:d=0.35,afade=t=in:d=3.2,afade=t=out:st=3.6:d=0.8,volume=0.9');
  A.reachBreath = [{ file: breath, at: 47, gain: 0.55 }];
}

// The heartbeat, 48.5 to 52 s, in step with the edges' glow (two thumps a beat, a beat every 0.9 s).
{
  const make = (low, tail, gainLow) => {
    const out = [];
    for (let k = 0; k < 4; k++) {
      const base = 48.5 + k * 0.9;
      const env = Math.min(1, (base - 48.5) / 0.6 + 0.3) * Math.min(1, (52 - base) / 0.4);
      for (const [dt, g] of [[0.05, 1], [0.33, 0.6]]) {
        out.push({
          file: synth(`${g}*sin(2*PI*(${low}+${low * 0.7}*exp(-t*28))*t)*exp(-t*${tail})`, 0.5),
          at: base + dt,
          gain: gainLow * env,
        });
      }
    }
    return out;
  };
  A.heartSoft = make(44, 15, 0.8);
  A.heartDeep = make(36, 9, 1.0);
}

// The thread snaps, 50.6 s.
{
  const click = noise('white', 0.05, 'highpass=f=2500,afade=t=out:st=0.01:d=0.04,volume=0.8');
  const pluck = synth('0.7*sin(2*PI*196*t*(1+0.8*exp(-t*7)))*exp(-t*8)*min(1,t*600)', 0.9);
  const ping1 = bell(1480, 1.2, 4.5, 0.35);
  const ping2 = bell(2093, 1.0, 5.5, 0.28);
  A.snapPluck = [
    { file: click, at: 50.6, gain: 0.7 },
    { file: pluck, at: 50.6, gain: 0.8 },
    { file: ping1, at: 50.68, gain: 0.6 },
    { file: ping2, at: 50.74, gain: 0.5 },
  ];
  const tick = synth('0.8*sin(2*PI*4200*t)*exp(-t*160)', 0.1);
  const ting = bell(3136, 1.4, 3.2, 0.4);
  const drop = synth('0.9*sin(2*PI*(30+70*exp(-t*2.4))*t)*exp(-t*1.7)*min(1,t*80)', 1.8);
  A.snapGlass = [
    { file: tick, at: 50.6, gain: 0.8 },
    { file: ting, at: 50.61, gain: 0.5 },
    { file: drop, at: 50.6, gain: 0.8 },
  ];
}

// The door bursts out, 55.0 s (the door sound itself comes in at 55.3 and is already in the mix).
{
  const boom = synth('0.9*sin(2*PI*(38+22*exp(-t*3))*t)*exp(-t*1.7)*min(1,t*60)', 2.2);
  const whoosh = noise('pink', 2.2, 'bandpass=f=1400:w=2400,afade=t=in:d=0.22,afade=t=out:st=0.3:d=1.8,volume=0.8');
  A.doorBoom = [{ file: boom, at: 55.0, gain: 0.7 }, { file: whoosh, at: 55.0, gain: 0.5 }];
  const bright = noise('white', 1.8, 'highpass=f=1800,lowpass=f=9000,afade=t=in:d=0.18,afade=t=out:st=0.2:d=1.5,volume=0.6');
  const ring = bell(2349, 2.2, 2.8, 0.4);
  A.doorBright = [{ file: bright, at: 55.0, gain: 0.5 }, { file: ring, at: 55.05, gain: 0.45 }];
}

// The first light arrives and bursts, 118.5 s.
{
  const freqs = [1046.5, 1318.5, 1568, 2093, 2637];
  A.finaleChime = freqs.map((f, i) => ({ file: bell(f, 4.2, 1.1, 0.5), at: 118.5 + i * 0.04, gain: 0.5 }));
  const pad = synth('0.22*(sin(2*PI*261.6*t)+0.8*sin(2*PI*329.6*t)+0.7*sin(2*PI*392*t)+0.4*sin(2*PI*523.3*t))*min(1,t/1.4)*exp(-max(0,t-1.4)*0.7)', 5.0);
  A.finalePad = [{ file: pad, at: 117.1, gain: 0.8 }];
}

// ---- Scenes -----------------------------------------------------------------------------------------------------
const scenes = [];
const add = (id, title, when, from, to, layers, music, note) => {
  scene(id, from, to, layers, music);
  scenes.push({ id, title, when, from, to, note });
};
const SECTIONS = [];
const section = (heading, text) => SECTIONS.push({ heading, text, items: [] });
const put = (...a) => {
  add(...a);
  SECTIONS[SECTIONS.length - 1].items.push(scenes[scenes.length - 1]);
};

section('0 · Now', 'The approved mix, unchanged, for the same moments, so each candidate can be judged against it.');
put('now-her-name-2-12', 'As it is', '0:02 to 0:12', 2, 12, [], null, 'Reference.');
put('now-hand-and-snap-44-60', 'As it is', '0:44 to 1:00', 44, 60, [], null, 'Reference: note the deliberate silence from 0:52.3 to 0:55.3.');
put('now-finale-112-127', 'As it is', '1:52 to 2:07', 112, 127, [], null, 'Reference.');

section('A · Petal burst on her name (4.6 s)', 'Her name appears, the pool brightens, the petals burst out to both sides.');
put('a1-bloom-chimes', 'A1 · Bloom: seven soft bell notes rising', '4.6 s', 2, 12, A.bloomChimes, null, 'Pentatonic, rising over about 0.7 s, long soft tail.');
put('a2-air-swell', 'A2 · Air swell: a breath of light and a warm sustained chord', '4.4 s', 2, 12, A.airSwell, null, 'No melody: air and a fifth, like the shimmer already under her.');

section('B · The hand reaches (47 to 50.6 s)', 'He calls "Nour?", the speed lines close in and the hand rises toward her.');
put('b1-reach-pad', 'B1 · Low swelling chord', '47 s, swelling over 3 s', 44, 53, A.reachPad, null, 'Slow low strings-like swell that holds until the thread snaps.');
put('b2-reach-breath', 'B2 · A drawn breath', '47 s, swelling over 3 s', 44, 53, A.reachBreath, null, 'Soft filtered air, like an inhale before speaking.');

section('H · Heartbeat (48.5 to 52 s)', 'The screen edges pulse twice per beat, a beat every 0.9 s. These are timed to those pulses.');
put('h1-heart-soft', 'H1 · Soft heartbeat', '48.5 to 52 s', 44, 53, A.heartSoft, null, 'Light thumps; swells in, thins out before the light goes.');
put('h2-heart-deep', 'H2 · Deep heartbeat', '48.5 to 52 s', 44, 53, A.heartDeep, null, 'Lower and rounder; the chest rather than the ear.');

section('C · The thread snaps (50.6 s)', 'The glowing thread parts; sparks fly. Then her light goes out at 52.3 and there is silence.');
put('c1-snap-pluck', 'C1 · Pluck-snap: a taut string let go, two bright pings', '50.6 s', 47, 56, A.snapPluck, null, 'Strings, then glass sparks.');
put('c2-snap-glass', 'C2 · Glass tick and a low drop', '50.6 s', 47, 56, A.snapGlass, null, 'A crack of glass and the floor falling away.');

section('D · The door bursts open (55 s)', 'The speed lines burst outward and the picture trembles; the door itself is already in the mix from 55.3.');
put('d1-door-boom', 'D1 · Low boom and a rush of air', '55.0 s', 52, 62, A.doorBoom, null, 'Weight on the tremor.');
put('d2-door-bright', 'D2 · Bright rush and a ring', '55.0 s', 52, 62, A.doorBright, null, 'Light, cold, no weight.');

section('E · Music under her part (about 2 to 52 s)', 'Two tracks already in the project (listed CC0). Each fades in softly and is gone before her light goes out, so the silence at 52.3 stays.');
put('e1-music-what-is-left', 'E1 · "What is Left" (SeKa, CC0), sad and slow', 'in at 2 s, out by 51.8 s', 0, 56, [], { file: MUSIC.ending, at: 2, until: 51.8, fadeIn: 5, fadeOut: 3.5, gain: 0.14 }, 'Sad scene music. Heard here under the whole of her part.');
put('e2-music-unsolved', 'E2 · "Unsolved Investigation" (isaiah658, CC0), quiet and searching', 'in at 2 s, out by 51.8 s', 0, 56, [], { file: MUSIC.opening, at: 2, until: 51.8, fadeIn: 5, fadeOut: 3.5, gain: 0.14 }, 'More suspense than sorrow.');

section('F · Music under the Keeper\'s part (60 to 86 s)', 'While the letterbox bars are closed.');
put('f1-music-suspense', 'F1 · "Post Apocalyptic Wastelands" (Juhani Junkala, CC0), dark', 'in at 59.5 s, out by 86 s', 56, 90, [], { file: MUSIC.suspense, at: 59.5, until: 86, fadeIn: 3, fadeOut: 3, gain: 0.2 }, 'Cold and heavy under the loss.');
put('f0-no-music', 'F0 · No music, as it is', '', 56, 90, [], null, 'The mix\'s own tension bed only.');

section('G · The first light arrives (118.5 s)', 'The light reaches the lamp and bursts into rays; the village is already showing through.');
put('g1-finale-chime', 'G1 · Bright bell cluster', '118.5 s', 112, 127, A.finaleChime, null, 'Five bells struck almost together, ringing out over the rain.');
put('g2-finale-pad', 'G2 · Warm swelling chord', 'from 117.1 s, peak at 118.5 s', 112, 127, A.finalePad, null, 'Rises to the burst and settles: hope, not sparkle.');

// ---- Checks -----------------------------------------------------------------------------------------------------
function stats(file, start, end) {
  const r = spawnSync('ffmpeg', ['-v', 'info', '-nostats', ...(start !== undefined ? ['-ss', String(start), '-t', String(end - start)] : []), '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' });
  const out = r.stderr;
  const peak = /Peak:\s+(-?[\d.]+|-inf) dBFS/.exec(out.slice(out.lastIndexOf('Summary')));
  const lufs = /I:\s+(-?[\d.]+|-inf) LUFS/.exec(out.slice(out.lastIndexOf('Summary')));
  return { peakDbfs: peak ? Number(peak[1]) : null, lufs: lufs ? Number(lufs[1]) : null };
}
const checks = {};
for (const s of scenes) {
  const file = join(AUDIO, `${s.id}.mp3`);
  const c = { ...stats(file) };
  // The deliberate silence: 52.4 to 54.9 s of the opening, where the clip covers it.
  if (s.from < 52.4 && s.to > 54.9) c.silence52to55 = stats(file, 52.4 - s.from, 54.9 - s.from);
  checks[s.id] = c;
}
writeFileSync(join(OUT, 'checks.json'), JSON.stringify(checks, null, 2));

const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Drama sound for the opening: listening sheet 1</title>
<style>
body{margin:0;padding:2rem 1.2rem 5rem;background:#0b0d14;color:#e8ebf3;font:16px/1.5 Georgia,serif;max-width:52rem;margin-inline:auto}
h1{font-weight:normal;letter-spacing:.04em} h2{margin:2.4rem 0 .2rem;font-weight:normal;color:#f1c98f;border-top:1px solid #2a2f3f;padding-top:1.2rem}
.sec{color:#9aa4bd;margin:.1rem 0 1rem} .c{background:#121624;border:1px solid #232a3d;border-radius:8px;padding:.8rem 1rem;margin:.7rem 0}
.c b{display:block} .c small{color:#8f99b3} audio{width:100%;margin-top:.5rem}
.warn{background:#1b1710;border:1px solid #4a3d22;border-radius:8px;padding:.8rem 1rem;color:#e3cfa0}
code{color:#bcd}
</style></head><body>
<h1>Drama sound for the opening</h1>
<p class="warn"><b>Review only.</b> None of this is in the game. I have not heard any of it: the clips were built and checked by level and decode only, so your ears decide. Each clip is the approved mix of that moment with one candidate laid over it. The accents (A to D, G, H) are synthesised in code, with no download and no licence. The music (E, F) is the game's own shipped tracks, listed CC0 in <code>public/assets/PROVENANCE.md</code>; none of them is on any approved list yet. The silence from 0:52.3 to 0:55.3 is never touched.</p>
${SECTIONS.map(
  (sec) => `<h2>${esc(sec.heading)}</h2><p class="sec">${esc(sec.text)}</p>${sec.items
    .map(
      (s) => `<div class="c"><b>${esc(s.title)}</b><small>${esc(s.when)}${s.when ? ' · ' : ''}clip is ${Math.floor(s.from / 60)}:${String(s.from % 60).padStart(2, '0')} to ${Math.floor(s.to / 60)}:${String(s.to % 60).padStart(2, '0')} of the opening · ${esc(s.note)}</small><audio controls preload="none" src="audio/${s.id}.mp3"></audio></div>`,
    )
    .join('')}`,
).join('')}
<h2>How to answer</h2><p class="sec">Name a letter and number for each beat you want (for example: A1, B1, H1, C1, D1, E1, F0, G1), or "none" for any, and say if any should be louder or softer. Then I wire exactly those into the opening's own sound list.</p>
</body></html>`;
writeFileSync(join(OUT, 'index.html'), html);
rmSync(WORK, { recursive: true, force: true });
console.log(`wrote ${scenes.length} clips to ${OUT}`);
