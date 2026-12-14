import { describe, expect, test } from 'vitest';
import { advance, say, SILENCE, type DialogueState } from '../../src/core/dialogue';
import script from '../../src/data/level01.dialogue.json';
import { parseSave, type Save } from '../../src/levels/level01/story/save';
import {
  COMPONENTS,
  completionSummary,
  componentStatus,
  interact,
  newStory,
  objective,
  prompt,
  toggleFlashlight,
  watcherStage,
  type StoryState,
  type Target,
} from '../../src/levels/level01/story/story';

const run = (targets: Target[], from = newStory()) =>
  targets.reduce((s, t) => interact(s, t).state, from);

const PARTS: Target[] = [...COMPONENTS];
const INSTALLED: Target[] = [...PARTS, 'generator', 'generator', 'generator'];
const POWERED: Target[] = [...INSTALLED, 'generator'];
const FULL: Target[] = ['flashlight', 'radio', ...POWERED, 'key', 'church-door', 'note', 'rear-gate'];

test('a new game starts empty, with a first objective', () => {
  const s = newStory();
  expect(s.items).toEqual([]);
  expect(objective(s)).toBe('Find a light');
  expect(watcherStage(s)).toBe('absent');
  expect(prompt(s, 'key')).toBeNull();
  expect(prompt(s, 'note')).toBeNull();
});

test('the flashlight is collected once, then can be switched', () => {
  expect(toggleFlashlight(newStory()).flashlightOn).toBe(false);
  const first = interact(newStory(), 'flashlight');
  expect(first.lines).toEqual(['flashlight.got', 'flashlight.note']);
  expect(first.events).toEqual(['pickup']);
  expect(first.state.flashlightOn).toBe(true);
  expect(toggleFlashlight(first.state).flashlightOn).toBe(false);
  const again = interact(first.state, 'flashlight');
  expect(again.state.items).toEqual(['flashlight']);
  expect(again.lines).toEqual([]);
});

test('the radio delivers the message, and Mehdi reacts only the first time', () => {
  const first = interact(run(['flashlight']), 'radio');
  expect(first.state.radioHeard).toBe(true);
  expect(first.events).toEqual(['radio-static']);
  expect(first.lines).toContain('radio.3');
  expect(first.lines).toContain('radio.note1');
  expect(objective(first.state)).toBe('Find the generator components (0/3)');
  expect(interact(first.state, 'radio').lines).not.toContain('radio.note1');
});

describe.each([
  ['fuse', 'handle', 'switch'],
  ['fuse', 'switch', 'handle'],
  ['handle', 'fuse', 'switch'],
  ['handle', 'switch', 'fuse'],
  ['switch', 'fuse', 'handle'],
  ['switch', 'handle', 'fuse'],
] as Target[][])('collecting %s, %s, %s', (a, b, c) => {
  test('counts up, works without the radio, and never duplicates', () => {
    let s = run(['flashlight']);
    [a, b, c].forEach((part, i) => {
      const out = interact(s, part);
      expect(out.lines).toEqual([`part.${i + 1}`]);
      expect(prompt(out.state, part)).toBeNull();
      expect(interact(out.state, part).state.items).toEqual(out.state.items);
      s = out.state;
    });
    expect(objective(s)).toBe('Install the components in the church generator');
    expect(componentStatus(s).map((p) => p.status)).toEqual(['carried', 'carried', 'carried']);
  });
});

test('the generator rejects an incomplete set and cannot start early', () => {
  const empty = interact(newStory(), 'generator');
  expect(empty.lines).toEqual(['gen.missing1', 'gen.missing2']);
  expect(empty.state.generatorOn).toBe(false);

  const oneFitted = interact(run(['fuse']), 'generator');
  expect(oneFitted.state.installed).toEqual(['fuse']);
  expect(oneFitted.lines).toEqual(['gen.missing1', 'gen.missing2']);

  const stuck = run(['generator', 'generator', 'generator'], oneFitted.state);
  expect(stuck.installed).toEqual(['fuse']);
  expect(stuck.generatorOn).toBe(false);
});

test('installing all three needs a separate press to start', () => {
  const ready = run(INSTALLED);
  expect(ready.generatorOn).toBe(false);
  expect(prompt(ready, 'generator')).toBe('Start the generator');
  const on = interact(ready, 'generator');
  expect(on.state.generatorOn).toBe(true);
  expect(on.events).toEqual(['power-on']);
  expect(prompt(on.state, 'generator')).toBeNull();
});

test('the key appears with the power, and the church stays locked without it', () => {
  expect(run(['key'], run(INSTALLED)).items).not.toContain('key');
  const locked = interact(run(POWERED), 'church-door');
  expect(locked.lines).toEqual(['church.locked']);
  expect(locked.state.churchOpen).toBe(false);
  const open = interact(run(['key'], locked.state), 'church-door');
  expect(open.state.churchOpen).toBe(true);
  expect(open.events).toEqual(['door-open']);
});

test('the note is found once, inside the church', () => {
  expect(run(['note'], run(POWERED)).noteRead).toBe(false);
  const read = interact(run([...POWERED, 'key', 'church-door']), 'note');
  expect(read.lines).toEqual(['note.1', 'note.2', 'note.3', 'note.4', 'basement']);
  expect(watcherStage(read.state)).toBe('farewell');
  expect(interact(read.state, 'note').lines).toEqual([]);
});

test('the rear gate needs the key and the note', () => {
  expect(interact(run(['flashlight']), 'rear-gate').state.escaped).toBe(false);
  const early = interact(run([...POWERED, 'key']), 'rear-gate');
  expect(early.state.escaped).toBe(false);
  expect(early.notice).toBeTruthy();
});

test('a full story runs from a fresh start to the ending', () => {
  let s = newStory();
  const stages = [watcherStage(s)];
  for (const target of FULL) {
    expect(prompt(s, target), target).not.toBeNull();
    s = interact(s, target).state;
    if (stages.at(-1) !== watcherStage(s)) stages.push(watcherStage(s));
  }
  expect(s.escaped).toBe(true);
  expect(objective(s)).toBeNull();
  expect(stages).toEqual(['absent', 'glimpse', 'hunting', 'repelled', 'farewell']);
  expect(completionSummary({ ...s, playSeconds: 367.9 })).toMatchObject({
    time: '6:07',
    components: '3 / 3',
    radioHeard: true,
  });
});

test('the story can be finished without the radio or the flashlight', () => {
  const s = run([...POWERED, 'key', 'church-door', 'note', 'rear-gate']);
  expect(s.escaped).toBe(true);
  expect(completionSummary(s).radioHeard).toBe(false);
});

describe('saving', () => {
  const save = (story: StoryState): Save => ({ version: 1, story, checkpoint: { x: 1, z: 2, yaw: 0 } });

  test('every step of the story survives a round trip', () => {
    let s = newStory();
    for (const target of FULL) {
      s = interact(s, target).state;
      expect(parseSave(JSON.stringify(save(s)))).toEqual(save(s));
    }
  });

  test('rejects impossible, damaged or foreign data', () => {
    const bad: Partial<StoryState>[] = [
      { generatorOn: true },
      { installed: ['fuse'] },
      { items: ['key'] },
      { items: ['fuse', 'fuse'] },
      { churchOpen: true },
      { noteRead: true },
      { escaped: true },
      { flashlightOn: true },
      { playSeconds: -1 },
    ];
    for (const patch of bad) {
      expect(parseSave(JSON.stringify(save({ ...newStory(), ...patch }))), JSON.stringify(patch)).toBeNull();
    }
    for (const raw of [null, '', '{', 'null', '{"version":2}', JSON.stringify({ version: 1, story: {} })]) {
      expect(parseSave(raw)).toBeNull();
    }
  });
});

describe('dialogue', () => {
  const seconds = () => 2;
  const step = (d: DialogueState, dt: number) => advance(d, dt, seconds);
  const play = (d: DialogueState, fps: number, duration: number) => {
    for (let i = 0; i < Math.round(duration * fps); i++) d = step(d, 1 / fps);
    return d;
  };

  test('plays in order without overlapping, at the same pace on any frame rate', () => {
    const queued = say(SILENCE, ['note.1', 'note.2', 'note.3']);
    for (const fps of [30, 60, 144]) {
      expect(play(queued, fps, 1).current).toBe('note.1');
      expect(play(queued, fps, 3).current).toBe('note.2');
      expect(play(queued, fps, 7).current).toBeNull();
    }
  });

  test('pressing again does not stack the same lines', () => {
    const playing = step(say(SILENCE, ['radio.1', 'radio.2']), 0.1);
    expect(say(playing, ['radio.1', 'radio.2'])).toEqual(playing);
  });

  test('an urgent line cuts in and the interrupted speech follows', () => {
    const playing = step(say(SILENCE, ['radio.1', 'radio.2']), 0.1);
    const cut = step(say(playing, ['watcher.chase'], true), 0.1);
    expect(cut.current).toBe('watcher.chase');
    expect(cut.queue).toEqual(['radio.1', 'radio.2']);
  });

  test('every line the story can speak exists in the script', () => {
    const spoken = new Set<string>();
    let s = newStory();
    for (const target of ['church-door', 'generator', ...FULL] as Target[]) {
      const out = interact(s, target);
      out.lines.forEach((id) => spoken.add(id));
      s = out.state;
    }
    for (const id of spoken) expect(script).toHaveProperty([id, 'text']);
  });
});
