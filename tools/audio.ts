/** Listening page (dev server only): every sound of World 1, and the recordings not in the game. */
import { createEngine, type Engine, type SoundDef } from '../src/core/audio/engine';
import manifest from '../src/data/audio.manifest.json';
import script from '../src/data/level01.dialogue.json';
import { APPROVED_SOUNDS as APPROVED } from '../src/levels/level01/audio/approved';
import { MIX, SOUNDS, type SoundId } from '../src/levels/level01/audio/sounds';

const GROUPS: [string, (id: SoundId) => boolean][] = [
  ['Environment', (id) => id.startsWith('amb.')],
  ['Player', (id) => id.startsWith('step.') || id.startsWith('player.')],
  ['Interaction', (id) => /^(torch|item|journal|door|gate|part|action)\./.test(id)],
  ['Watcher', (id) => id.startsWith('watcher.')],
  ['Story', (id) => /^(radio|generator|church)\./.test(id)],
  ['Music', (id) => id.startsWith('music.')],
];

/** One single-file sound per variant, so each can be heard on its own. */
const variants: Record<string, SoundDef> = {};
for (const id of Object.keys(MIX) as SoundId[]) {
  SOUNDS[id].files.forEach((file, i) => (variants[`${id}#${i}`] = { ...SOUNDS[id], files: [file], vary: 0 }));
}

let engine: Engine | null = null;
const loops: Record<string, { id: string; volume: number; position?: { x: number; y: number; z: number }; fade: number }> = {};

function ready() {
  if (!engine) {
    engine = createEngine({ context: new AudioContext(), sounds: variants });
    engine.setVolumes({ master: 1, music: 1, effects: 1, ambience: 1, muted: false });
  }
  void engine.context.resume();
  return engine;
}

const angle = document.querySelector<HTMLInputElement>('#angle')!;
const distance = document.querySelector<HTMLInputElement>('#distance')!;
const where = () => {
  const a = (Number(angle.value) * Math.PI) / 180;
  const d = Number(distance.value);
  return { x: Math.sin(a) * d, y: 0, z: -Math.cos(a) * d };
};
const NAMES: Record<number, string> = { 0: 'ahead', 90: 'right', [-90]: 'left', 180: 'behind', [-180]: 'behind' };
angle.oninput = () => (document.querySelector('#angle-out')!.textContent = NAMES[Number(angle.value)] ?? `${angle.value}°`);
distance.oninput = () => (document.querySelector('#distance-out')!.textContent = `${distance.value} m`);

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') => {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
};

/** Why a sound that is not in the game is not. */
function why(id: SoundId) {
  if (id.startsWith('watcher.') || id === 'music.chase' || id === 'player.heartbeat') return 'Watcher not connected';
  if (id === 'player.land') return 'waits for your audio review';
  if (id === 'door.close') return 'no door closes yet';
  return 'that action does not exist yet';
}

function badges(id: SoundId) {
  const used = MIX[id].inGame !== false;
  const approved = APPROVED.has(id);
  return [
    el('span', used ? (approved ? 'IN GAME' : 'WIRED IN, MUTED') : `NOT IN GAME: ${why(id)}`, used ? 'badge used' : 'badge'),
    el('span', approved ? 'APPROVED' : 'NOT APPROVED', approved ? 'badge used' : 'badge wait'),
  ];
}

function row(id: SoundId) {
  const sound = manifest.sounds[id];
  const node = el('div', '', 'row');
  const info = el('div');
  info.append(el('b', sound.title), ` · ${id} `, ...badges(id));
  const detail = el('small');
  const lengths = sound.files.map((f) => `${f.duration.toFixed(1)} s`).join(', ');
  const isLoop = 'loopEnd' in sound.files[0];
  detail.append(`Duration ${lengths}${isLoop ? ' (loop)' : ''} · `);
  sound.sources.forEach((key, i) => {
    const source = manifest.sources[key as keyof typeof manifest.sources];
    const link = el('a', `${source.title} by ${source.author}`);
    link.href = source.page;
    link.target = '_blank';
    link.rel = 'noreferrer';
    detail.append(i ? '; ' : 'Source: ', link, ` · Licence: ${source.licence}`);
  });
  info.append(detail);

  const slider = el('input');
  Object.assign(slider, { type: 'range', min: '0', max: '150', value: '100' });
  slider.setAttribute('aria-label', `${sound.title} volume`);

  const buttons = el('div');
  sound.files.forEach((_, i) => {
    const key = `${id}#${i}`;
    const button = el('button', isLoop ? '▶ loop' : `▶ ${i + 1}`);
    button.onclick = async () => {
      const audio = ready();
      await audio.load(key);
      const options = { volume: Number(slider.value) / 100, position: SOUNDS[id].spatial ? where() : undefined };
      if (!isLoop) return audio.play(key, options);
      if (loops[key]) delete loops[key];
      else loops[key] = { id: key, ...options, fade: 0.3 };
      button.setAttribute('aria-pressed', String(!!loops[key]));
      audio.setLoops(loops);
    };
    buttons.append(button);
  });
  slider.oninput = () => {
    sound.files.forEach((_, i) => {
      const loop = loops[`${id}#${i}`];
      if (loop) loop.volume = Number(slider.value) / 100;
    });
    engine?.setLoops(loops);
  };
  node.append(info, buttons, slider);
  return node;
}

document.querySelector<HTMLButtonElement>('#stop')!.onclick = () => {
  for (const key of Object.keys(loops)) delete loops[key];
  engine?.stopAll(0.2);
  for (const button of document.querySelectorAll('button[aria-pressed]')) button.setAttribute('aria-pressed', 'false');
  for (const audio of document.querySelectorAll('audio')) audio.pause();
};

const ids = Object.keys(MIX) as SoundId[];
const used = ids.filter((id) => MIX[id].inGame !== false).length;
document.querySelector('#summary')!.textContent =
  `${used} sounds are wired into the game, ${ids.length - used} are not. ${APPROVED.size} of ${ids.length} approved; the game plays only approved ones. There is no thunder and no recorded dialogue.`;

const sounds = document.querySelector('#sounds')!;
for (const [title, has] of GROUPS) {
  sounds.append(el('h2', title), ...(Object.keys(MIX) as SoundId[]).filter(has).map(row));
}

/** Raw files that are not in the game. */
interface Candidate {
  name: string;
  note: string;
  seconds: number;
  by: string;
  page: string;
  file: string;
  hold?: boolean;
}

const oga = (slug: string) => `https://opengameart.org/content/${slug}`;
const earlier = (file: string) => `/game_media/review/m3/audio/${file}`;
const fetched = (file: string) => `/game_media/downloads/audio/${file}`;

const CANDIDATES: Candidate[] = [
  { name: 'Rain loop 3', note: 'Kept out until you approve it', seconds: 45, by: 'Ylmir', page: oga('rain-loopable'), file: earlier('loop-3.ogg'), hold: true },
  { name: 'Thunder strike', note: 'Kept out until you approve it', seconds: 14, by: 'WuxiaScrub', page: oga('rain-long-thunder'), file: earlier('thunder-strike.ogg'), hold: true },
  { name: 'Rain loop 3 with the strike', note: 'Kept out until you approve it', seconds: 45, by: 'Ylmir, WuxiaScrub', page: oga('rain-loopable'), file: earlier('proposed-mix.ogg'), hold: true },
  { name: 'Rain loop 1', note: 'Other rain', seconds: 27, by: 'Ylmir', page: oga('rain-loopable'), file: earlier('loop-1.ogg') },
  { name: 'Rain loop 2', note: 'Other rain, heavier', seconds: 26, by: 'Ylmir', page: oga('rain-loopable'), file: earlier('loop-2.ogg') },
  { name: 'Rain loop 4', note: 'Other rain, lighter', seconds: 37, by: 'Ylmir', page: oga('rain-loopable'), file: earlier('loop-4.ogg') },
  { name: 'Insistent', note: 'Other suspense music', seconds: 129, by: 'yd', page: oga('insistent-background-loop'), file: fetched('insistent/Insistent.ogg') },
  { name: 'Vicegrip of Pursuit', note: 'Other chase music, piano', seconds: 74, by: 'Sudocolon', page: oga('pursuit'), file: fetched('pursuit/Vicegrip_of_Pursuit.mp3') },
  { name: 'The Hunt', note: 'Other chase music, heavy', seconds: 174, by: 'Sudocolon', page: oga('the-hunt'), file: fetched('the-hunt/The_Hunt.ogg') },
  { name: 'Haunting piano', note: 'Other ending or opening music', seconds: 58, by: 'Emma_MA', page: oga('haunting-piano'), file: fetched('haunting-piano/haunting_piano_0.mp3') },
  { name: 'Night of the Streets', note: 'Other suspense music', seconds: 164, by: 'nene', page: oga('night-of-the-streets-horrorsuspense'), file: fetched('night-of-the-streets/Night_of_the_Streets_0.mp3') },
];

const candidates = document.querySelector('#candidates')!;
candidates.append(el('h2', 'Not in the game: awaiting approval, or alternatives'));
for (const c of CANDIDATES) {
  const node = el('div', '', c.hold ? 'row hold' : 'row');
  const info = el('div');
  const link = el('a', `by ${c.by}`);
  Object.assign(link, { href: c.page, target: '_blank', rel: 'noreferrer' });
  const detail = el('small');
  detail.append(`${c.note} · Duration ${c.seconds} s · Licence: CC0 · Source: `, link);
  info.append(el('b', c.name), ' ', el('span', 'NOT IN GAME', 'badge'), el('span', 'NOT APPROVED', 'badge wait'), detail);
  const audio = el('audio');
  Object.assign(audio, { controls: true, preload: 'none', src: c.file });
  node.append(info, audio);
  candidates.append(node);
}

const voices = document.querySelector('#voices')!;
const table = el('table');
table.innerHTML = '<tr><th>File name</th><th>Who</th><th>Line</th></tr>';
for (const [id, line] of Object.entries(script)) {
  if (!line.speaker || line.speaker === 'title') continue;
  const tr = el('tr');
  const have = id in (manifest.voices as object);
  tr.append(el('td', `${id}.wav${have ? ' ✓' : ''}`), el('td', line.speaker), el('td', line.text));
  table.append(tr);
}
voices.append(
  el('h2', 'Voices to record (none are made up by machine)'),
  el('p', 'Record a line on a phone, name it as below, put it in game_media/voice/ and run node scripts/audio/build.mjs.'),
  table,
);
