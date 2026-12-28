import { describe, expect, it } from 'vitest';
import { BOUNDS, LANDMARKS, mapBuildings, markers } from '../../src/levels/level01/mapData';
import { BUILDINGS } from '../../src/levels/level01/level01.config';
import { SPOTS } from '../../src/levels/level01/interactables';
import { parseSave } from '../../src/levels/level01/story/save';
import { SUPPLY_SHELVES } from '../../src/levels/level01/props';
import { PIPE_SPOT } from '../../src/levels/level01/pipeSpot';
import { interact, newStory, SUPPLIES, objective, objectiveLog, ringBell, type StoryState, type Target } from '../../src/levels/level01/story/story';

const ids = (s: StoryState, pipe = true) => markers(s, { pipe }).map((m) => m.id).sort();
const run = (targets: Target[], from = newStory()) =>
  targets.reduce((s, t) => (t === 'bell' ? ringBell(s, 1).state : interact(s, t).state), from);
const inside = (s: StoryState, ...buildings: string[]): StoryState => ({ ...s, explored: buildings });

describe('the map shows only what the player has a reason to know', () => {
  it('starts with the flashlight and nothing else', () => {
    expect(ids(newStory())).toEqual(['flashlight']);
  });

  it('offers the radio once there is a light, and the generator once the radio has spoken', () => {
    const light = run(['flashlight']);
    expect(ids(light)).toEqual(['flashlight', 'radio']);
    const radio = run(['flashlight', 'radio']);
    expect(ids(radio)).toEqual(['flashlight', 'generator', 'radio']);
  });

  it('shows what is in a building only after the player has been inside', () => {
    const s = run(['flashlight', 'radio']);
    expect(ids(s)).not.toContain('fuse');
    expect(ids(inside(s, 'house-a'))).toEqual(expect.arrayContaining(['fuse', 'supplies-house-a']));
    expect(ids(inside(s, 'house-a'))).not.toContain('canister');
    expect(ids(inside(s, 'garage'))).toEqual(expect.arrayContaining(['canister', 'supplies-garage', 'pipe']));
    expect(ids(inside(s, 'house-b'))).toEqual(expect.arrayContaining(['gear', 'supplies-house-b']));
  });

  it('does not offer the pipe where the build cannot take it', () => {
    expect(ids(inside(newStory(), 'garage'), false)).not.toContain('pipe');
  });

  it('keeps the church secrets until their time', () => {
    let s = run(['flashlight', 'radio', 'fuse', 'canister', 'gear', 'generator', 'generator', 'generator']);
    expect(ids(s)).not.toContain('key');
    s = run(['generator'], s);
    expect(ids(s)).toContain('key');
    expect(ids(s)).not.toContain('church-door');
    s = run(['key'], s);
    expect(ids(s)).toContain('church-door');
    expect(ids(s)).not.toContain('note');
    s = run(['church-door'], s);
    expect(ids(s)).toContain('note');
    // The rope is known as soon as the church is open; the fragment only once the bell has rung.
    expect(ids(s)).toContain('bell');
    expect(ids(s)).not.toContain('fragment');
    s = run(['bell'], s);
    expect(ids(s)).toContain('fragment');
  });

  it('marks finished things done and keeps them on the map', () => {
    const s = inside(run(['flashlight', 'radio', 'fuse']), 'house-a');
    const state = Object.fromEntries(markers(s, { pipe: true }).map((m) => [m.id, m.state]));
    expect(state).toMatchObject({ flashlight: 'done', radio: 'done', fuse: 'done', 'supplies-house-a': 'open' });
    const searched = run(['supplies-house-a'], s);
    expect(markers(searched, { pipe: true }).find((m) => m.id === 'supplies-house-a')?.state).toBe('done');
    const armed = { ...inside(newStory(), 'garage'), weapon: true };
    expect(markers(armed, { pipe: true }).find((m) => m.id === 'pipe')?.state).toBe('done');
  });

  it('puts every marker where the object really is, inside the village', () => {
    const everything = { ...run(['flashlight', 'radio', 'fuse', 'canister', 'gear']), explored: BUILDINGS.map((b) => b.id), weapon: true };
    const full = markers({ ...everything, generatorOn: true, items: [...everything.items, 'key'], churchOpen: true, noteRead: true }, { pipe: true });
    for (const m of full) {
      const real = m.id === 'pipe' ? PIPE_SPOT : SPOTS.find((s) => s.id === m.id)!;
      expect(real, m.id).toBeDefined();
      expect([m.x, m.z]).toEqual([real.x, real.z]);
      expect(m.x).toBeGreaterThanOrEqual(BOUNDS.minX);
      expect(m.x).toBeLessThanOrEqual(BOUNDS.maxX);
      expect(m.z).toBeGreaterThanOrEqual(BOUNDS.minZ);
      expect(m.z).toBeLessThanOrEqual(BOUNDS.maxZ);
    }
    // Each object lies inside the building the map says it is in.
    const garage = BUILDINGS.find((b) => b.id === 'garage')!;
    expect(Math.hypot(PIPE_SPOT.x - garage.x, PIPE_SPOT.z - garage.z)).toBeLessThan(garage.width);
  });
});

describe('the map draws the real layout', () => {
  it('has every building, and names the four that can be entered', () => {
    const drawn = mapBuildings();
    expect(drawn.map((b) => b.id)).toEqual(BUILDINGS.map((b) => b.id));
    expect(drawn.filter((b) => b.name).map((b) => b.name).sort()).toEqual(['Church', 'Garage', 'House A', 'House B']);
    for (const b of drawn) expect(b.enterable === !!b.name).toBe(true);
  });

  it('has its landmarks inside the village', () => {
    for (const l of Object.values(LANDMARKS)) {
      expect(l.x).toBeGreaterThanOrEqual(BOUNDS.minX - 3);
      expect(l.x).toBeLessThanOrEqual(BOUNDS.maxX);
    }
  });
});

describe('the objective log', () => {
  it('agrees with the objective on screen at every step', () => {
    const steps: Target[] = ['flashlight', 'radio', 'fuse', 'canister', 'gear', 'generator', 'generator', 'generator', 'generator', 'key', 'church-door', 'note', 'bell', 'fragment'];
    let s = newStory();
    for (const step of [null, ...steps]) {
      if (step) s = run([step], s);
      const log = objectiveLog(s);
      const next = log.find((o) => !o.done);
      const shown = objective(s);
      if (!next) expect(shown).toBeNull();
      else expect(shown?.startsWith(next.label) || (next.id === 'parts' && shown?.startsWith('Find the generator components'))).toBe(true);
    }
  });

  it('only ever finishes in order', () => {
    const s = run(['flashlight', 'radio', 'fuse']);
    const flags = objectiveLog(s).map((o) => o.done);
    expect(flags.slice(0, 2)).toEqual([true, true]);
    expect(flags.slice(2)).toEqual(flags.slice(2).map(() => false));
  });
});

describe('what the player has explored is saved', () => {
  const save = (story: StoryState) => parseSave(JSON.stringify({ version: 1, story, checkpoint: { x: 1, z: 2, yaw: 0 } }));
  it('keeps it', () => {
    expect(save({ ...newStory(), explored: ['garage'] })?.story.explored).toEqual(['garage']);
  });
  it('gives an older save nothing explored', () => {
    const { explored: _, ...old } = newStory();
    expect(save(old as StoryState)?.story.explored).toEqual([]);
  });
  it('refuses duplicates', () => {
    expect(save({ ...newStory(), explored: ['garage', 'garage'] })).toBeNull();
  });
});

describe('the bandages on the shelves', () => {
  it('has a shelf for every supply, right behind the spot it is taken from, facing it', () => {
    expect(SUPPLY_SHELVES.map((s) => s.id).sort()).toEqual([...SUPPLIES].sort());
    for (const shelf of SUPPLY_SHELVES) {
      const at = SPOTS.find((s) => s.id === shelf.id)!;
      const [dx, dz] = [at.x - shelf.x, at.z - shelf.z];
      const ahead = dx * Math.sin(shelf.yaw) + dz * Math.cos(shelf.yaw);
      expect(ahead, shelf.id).toBeGreaterThan(0.2);
      expect(Math.hypot(dx, dz), shelf.id).toBeLessThan(0.5);
    }
  });
});
