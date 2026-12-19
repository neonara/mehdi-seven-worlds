/**
 * Builds public/assets/audio from the pinned sources: cut, level, loop, encode.
 * Writes src/data/audio.manifest.json and the audio table in PROVENANCE.md.
 *
 *   node scripts/audio/build.mjs
 *
 * Needs ffmpeg and unzip. Recordings named after a dialogue line
 * (game_media/voice/radio.1.wav) are converted too and become that line's voice.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RECIPES } from './recipes.mjs';
import { SOURCES } from './sources.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const DOWNLOADS = resolve(ROOT, 'game_media/downloads/audio');
const VOICES = resolve(ROOT, 'game_media/voice');
const OUT = resolve(ROOT, 'public/assets/audio');
const RATE = 44100;
/** Seconds of the loop repeated before and after it, more than any decoder delay. */
const PAD = 0.25;
const HOSTS = new Set(['opengameart.org', 'commons.wikimedia.org', 'upload.wikimedia.org']);

const sh = (cmd, args, input) => execFileSync(cmd, args, { input, maxBuffer: 1 << 29 });

async function sourcePath(key) {
  const source = SOURCES[key];
  if (!source) throw new Error(`Unknown source ${key}`);
  const url = new URL(source.url);
  if (!HOSTS.has(url.hostname)) throw new Error(`Unexpected host: ${url}`);
  const name = decodeURIComponent(basename(url.pathname)).replaceAll(' ', '_');
  const path = resolve(DOWNLOADS, key, name);
  if (!existsSync(path)) {
    const res = await fetch(url, { headers: { 'User-Agent': 'asset-fetch/1.0' } });
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, Buffer.from(await res.arrayBuffer()));
  }
  const sha = createHash('sha256').update(await readFile(path)).digest('hex');
  if (sha !== source.sha256) throw new Error(`${key}: the file is not the one that was reviewed (${sha})`);
  return path;
}

/** The named file, read straight out of a zip without unpacking it to disk. */
function fromZip(zip, file) {
  const member = sh('unzip', ['-Z1', zip])
    .toString()
    .split('\n')
    .find((m) => !m.startsWith('__MACOSX') && basename(m) === file);
  if (!member) throw new Error(`${file} is not in ${basename(zip)}`);
  return sh('unzip', ['-p', zip, member.replace(/[[\]*?]/g, '[$&]')]);
}

async function decode({ from, file, start = 0, length, filter }, channels) {
  const path = await sourcePath(from);
  const zipped = path.endsWith('.zip');
  const args = ['-v', 'error', '-i', zipped ? 'pipe:0' : path, '-ss', String(start)];
  if (length) args.push('-t', String(length));
  args.push('-af', ['aresample=44100', filter].filter(Boolean).join(','), '-ac', String(channels), '-ar', String(RATE), '-f', 'f32le', 'pipe:1');
  const raw = sh('ffmpeg', args, zipped ? fromZip(path, file) : undefined);
  return new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
}

const db = (value) => 10 ** (value / 20);

function level(samples, { peak, rms }) {
  let max = 0;
  let sum = 0;
  for (const s of samples) {
    max = Math.max(max, Math.abs(s));
    sum += s * s;
  }
  if (!max) throw new Error('Silent cut');
  const gain = rms === undefined ? db(peak) / max : Math.min(db(rms) / Math.sqrt(sum / samples.length), db(-1.5) / max);
  return samples.map((s) => s * gain);
}

function fade(samples, channels, inSeconds, outSeconds) {
  const frames = samples.length / channels;
  const up = Math.min(frames, Math.round(inSeconds * RATE));
  const down = Math.min(frames, Math.round(outSeconds * RATE));
  for (let i = 0; i < frames; i++) {
    const gain = Math.min(1, up ? i / up : 1, down ? (frames - 1 - i) / down : 1);
    if (gain < 1) for (let c = 0; c < channels; c++) samples[i * channels + c] *= gain;
  }
  return samples;
}

/** Folds the tail over the head with equal power, so the end runs into the start. */
function seamless(samples, channels, seconds) {
  const overlap = Math.round(seconds * RATE);
  const frames = samples.length / channels - overlap;
  const out = samples.slice(0, frames * channels);
  for (let i = 0; i < overlap; i++) {
    const a = (i / overlap) * (Math.PI / 2);
    for (let c = 0; c < channels; c++) {
      const k = i * channels + c;
      out[k] = samples[k] * Math.sin(a) + samples[frames * channels + k] * Math.cos(a);
    }
  }
  return out;
}

function padded(loop, channels) {
  const frames = loop.length / channels;
  const pad = Math.round(PAD * RATE);
  const out = new Float32Array((frames + 2 * pad) * channels);
  for (let i = 0; i < frames + 2 * pad; i++) {
    const from = (((i - pad) % frames) + frames) % frames;
    for (let c = 0; c < channels; c++) out[i * channels + c] = loop[from * channels + c];
  }
  return out;
}

async function encode(samples, channels, path, bitrate) {
  await mkdir(dirname(path), { recursive: true });
  sh(
    'ffmpeg',
    ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(RATE), '-ac', String(channels), '-i', 'pipe:0', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', bitrate, path],
    Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength),
  );
  return (await stat(path)).size;
}

const round = (n) => Math.round(n * 1000) / 1000;

async function build(id, recipe) {
  const { channels, loop, parts, fadeIn = 0.004, fadeOut = 0, bitrate = channels === 2 ? '96k' : '72k' } = recipe;
  const files = [];
  for (const [i, part] of parts.entries()) {
    let samples = level(await decode(part, channels), recipe);
    const entry = {};
    if (loop !== undefined) {
      if (loop) samples = seamless(samples, channels, loop);
      const length = samples.length / channels / RATE;
      entry.loopStart = PAD;
      entry.loopEnd = round(PAD + length);
      entry.duration = round(length);
      samples = padded(samples, channels);
    } else {
      samples = fade(samples, channels, fadeIn, fadeOut);
      entry.duration = round(samples.length / channels / RATE);
    }
    const name = `${id.replaceAll('.', '-')}${parts.length > 1 ? `-${i + 1}` : ''}.mp3`;
    entry.url = `assets/audio/${name}`;
    entry.bytes = await encode(samples, channels, resolve(OUT, name), bitrate);
    files.push(entry);
  }
  const sources = [...new Set(parts.map((p) => p.from))];
  return { title: recipe.title, sources, files };
}

async function voices() {
  const script = JSON.parse(await readFile(resolve(ROOT, 'src/data/level01.dialogue.json'), 'utf8'));
  const found = {};
  for (const name of await readdir(VOICES).catch(() => [])) {
    const line = name.replace(/\.(wav|m4a|mp3|ogg|webm|flac)$/i, '');
    if (line === name) continue;
    if (!script[line]) throw new Error(`game_media/voice/${name}: there is no dialogue line "${line}"`);
    const raw = sh('ffmpeg', ['-v', 'error', '-i', resolve(VOICES, name), '-af', 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse', '-ac', '1', '-ar', String(RATE), '-f', 'f32le', 'pipe:1']);
    let samples = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
    samples = fade(level(samples, { rms: -20 }), 1, 0.01, 0.05);
    const out = `voice/${line}.mp3`;
    const bytes = await encode(samples, 1, resolve(OUT, out), '72k');
    found[line] = { url: `assets/audio/${out}`, duration: round(samples.length / RATE), bytes };
  }
  return found;
}

async function provenance(sounds, lines) {
  const path = resolve(ROOT, 'public/assets/PROVENANCE.md');
  const marker = '\n## Audio\n';
  const before = (await readFile(path, 'utf8')).split(marker)[0];
  const rows = Object.entries(SOURCES).flatMap(([key, s]) => {
    const used = Object.entries(sounds).filter(([, v]) => v.sources.includes(key));
    if (!used.length) return [];
    const names = used.flatMap(([, v]) => v.files.map((f) => basename(f.url)));
    return `| ${names.map((n) => `\`audio/${n}\``).join(', ')} | [${s.title}](${s.page}) | ${s.author} | ${s.licence} | ${s.downloaded ?? '2026-12-12'} |`;
  });
  const recorded = Object.keys(lines).length
    ? `\nVoice recordings supplied by the project owner: ${Object.keys(lines).join(', ')}.\n`
    : '';
  await writeFile(
    path,
    `${before.trimEnd()}\n${marker}\nCut, levelled and encoded by \`scripts/audio/build.mjs\`. Written by that script: edit \`sources.mjs\`, not this table.\n\n| File | Source | Author | Licence | Downloaded |\n|---|---|---|---|---|\n${rows.join('\n')}\n${recorded}`,
  );
}

await rm(OUT, { recursive: true, force: true });
const sounds = {};
for (const [id, recipe] of Object.entries(RECIPES)) sounds[id] = await build(id, recipe);
const lines = await voices();
const sources = Object.fromEntries(
  Object.entries(SOURCES).map(([key, { title, author, licence, page }]) => [key, { title, author, licence, page }]),
);
await writeFile(resolve(ROOT, 'src/data/audio.manifest.json'), `${JSON.stringify({ sounds, voices: lines, sources }, null, 1)}\n`);
await provenance(sounds, lines);

const bytes = Object.values(sounds).flatMap((s) => s.files).reduce((n, f) => n + f.bytes, 0);
console.log(`${Object.keys(sounds).length} sounds, ${Object.values(sounds).flatMap((s) => s.files).length} files, ${(bytes / 1e6).toFixed(2)} MB, ${Object.keys(lines).length} voice lines`);
