import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import manifest from '../../src/data/audio.manifest.json';
import {
  breathVolume,
  createExertion,
  createFootsteps,
  createMoves,
  createOccasional,
  indoors,
  sceneLoops,
  surfaceAt,
  type Scene,
} from '../../src/levels/level01/audio/scene';
import { APPROVED_SOUNDS } from '../../src/levels/level01/audio/approved';
import { loadedAt, MIX } from '../../src/levels/level01/audio/sounds';
import { chasing, createWatcherSound, danger, type Threat } from '../../src/levels/level01/audio/watcherSound';
import { BUILDINGS, SPAWN } from '../../src/levels/level01/level01.config';
import { toWorld } from '../../src/levels/level01/structures';

const room = (id: string) => toWorld(BUILDINGS.find((b) => b.id === id)!, 0, 0);
const scene = (patch: Partial<Scene> = {}): Scene => ({
  x: SPAWN.x,
  z: SPAWN.z,
  time: 0,
  intro: false,
  line: null,
  stage: 'absent',
  generatorOn: false,
  generatorFor: 0,
  complete: false,
  exertion: 0,
  chase: false,
  danger: 0,
  ...patch,
});

describe('footsteps', () => {
  const walk = (fps: number, speed: number, seconds = 10) => {
    const steps = createFootsteps();
    let count = 0;
    let running = false;
    for (let i = 0; i <= seconds * fps; i++) {
      const step = steps.update(SPAWN.x + (i * speed) / fps, SPAWN.z, 1 / fps);
      if (step) {
        count++;
        running = step.running;
      }
    }
    return { count, running };
  };

  it('fall at the same rate at any frame rate', () => {
    const counts = [30, 60, 144].map((fps) => walk(fps, 3.2).count);
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
    // 32 m at 1.7 m a step.
    expect(counts[1]).toBeGreaterThanOrEqual(18);
    expect(counts[1]).toBeLessThanOrEqual(20);
  });

  it('come quicker and are marked as running', () => {
    expect(walk(60, 5.4)).toEqual({ count: expect.any(Number), running: true });
    expect(walk(60, 5.4).count).toBeGreaterThan(walk(60, 3.2).count);
  });

  it('are silent when standing, or moved rather than walking', () => {
    expect(walk(60, 0).count).toBe(0);
    const steps = createFootsteps();
    const jumps = [0, 10, 20, 30, 40].map((x) => steps.update(x, 0, 1 / 60));
    expect(jumps.every((step) => step === null)).toBe(true);
  });

  it('match the floor that is underfoot', () => {
    expect(surfaceAt(SPAWN.x, SPAWN.z)).toBe('cobble');
    expect(surfaceAt(room('house-a').x, room('house-a').z)).toBe('wood');
    expect(surfaceAt(room('church').x, room('church').z)).toBe('stone');
    expect(surfaceAt(room('garage').x, room('garage').z)).toBe('stone');
    expect(surfaceAt(0, -45)).toBe('mud');
  });
});

describe('the other moves', () => {
  it('are each heard once, when they happen', () => {
    const moves = createMoves();
    const frames: [number, number, number][] = [
      [0, 0, 0], [0.2, 0, 0], [0.4, 0, 0], [0, 0, 0], [0, 0.3, 0], [0, 0.9, 0], [0, 1, 0], [0, 0, 0], [0, 0, 0.2], [0, 0, 0.1],
    ];
    expect(frames.flatMap(([y, crouch, dash]) => moves.update(y, crouch, dash))).toEqual(['jump', 'land', 'crouch', 'stand', 'dodge']);
  });

  it('say nothing about where it finds the player after a reset', () => {
    const moves = createMoves();
    moves.update(0, 0, 0);
    moves.reset();
    expect(moves.update(0.3, 1, 0.1)).toEqual([]);
  });
});

describe('the soundscape', () => {
  it('always rains, muffled under a roof', () => {
    const outside = sceneLoops(scene());
    const inside = sceneLoops(scene(room('house-a')));
    expect(indoors(room('house-a').x, room('house-a').z)).toBe(true);
    expect(outside.rain.lowpass).toBeGreaterThan(10_000);
    expect(inside.rain.lowpass).toBeLessThan(2000);
    expect(inside.rain.volume!).toBeLessThan(outside.rain.volume!);
  });

  it('gives the radio static exactly as long as the radio lines are up', () => {
    expect(sceneLoops(scene({ line: 'radio.1' })).radio).toBeDefined();
    expect(sceneLoops(scene({ line: 'radio.5' })).radio).toBeDefined();
    for (const line of [null, 'radio.note1', 'part.1']) expect(sceneLoops(scene({ line })).radio).toBeUndefined();
  });

  it('brings the generator up to speed', () => {
    const at = (generatorFor: number) => sceneLoops(scene({ generatorOn: true, generatorFor })).generator;
    expect(at(0.2)).toBeUndefined();
    expect(at(1.5)!.rate!).toBeLessThan(at(3)!.rate!);
    expect(at(Infinity)!.rate).toBe(1);
  });

  it('plays one piece of music at a time, and often none', () => {
    const music = (patch: Partial<Scene>) => sceneLoops(scene(patch)).music?.id;
    expect(music({})).toBeUndefined();
    expect(music({ intro: true })).toBe('music.opening');
    expect(music({ stage: 'hunting' })).toBe('music.suspense');
    expect(music({ stage: 'hunting', chase: true })).toBe('music.chase');
    expect(music({ stage: 'repelled' })).toBeUndefined();
    expect(music({ complete: true, chase: true })).toBe('music.ending');
  });

  it('beats the heart only near danger, and breathes hard only when winded', () => {
    expect(sceneLoops(scene()).heartbeat).toBeUndefined();
    expect(sceneLoops(scene({ danger: 0.8 })).heartbeat).toBeDefined();
    const exertion = createExertion();
    let value = 0;
    for (let i = 0; i < 60 * 3; i++) value = exertion.update(true, 1 / 60);
    expect(breathVolume(value)).toBe(0);
    for (let i = 0; i < 60 * 4; i++) value = exertion.update(true, 1 / 60);
    expect(breathVolume(value)).toBe(1);
    for (let i = 0; i < 60 * 9; i++) value = exertion.update(false, 1 / 60);
    expect(value).toBe(0);
  });

  it('holds occasional sounds back while someone is speaking', () => {
    const thunder = createOccasional(5, 20, 30, () => 0.5);
    let claps = 0;
    for (let t = 0; t < 30; t += 0.1) if (thunder.update(0.1, true)) claps++;
    expect(claps).toBe(0);
    for (let t = 0; t < 5; t += 0.1) if (thunder.update(0.1)) claps++;
    expect(claps).toBe(1);
    // Then not again for about 25 s.
    for (let t = 0; t < 20; t += 0.1) if (thunder.update(0.1)) claps++;
    expect(claps).toBe(1);
  });
});

describe('the Watcher', () => {
  const threat = (patch: Partial<Threat> = {}): Threat => ({
    present: true,
    state: 'patrol',
    x: 1,
    z: 2,
    distance: 10,
    speed: 0,
    ...patch,
  });

  it('gets more alarming as it comes closer and knows more', () => {
    expect(danger(null)).toBe(0);
    expect(danger(threat({ state: 'chase', distance: 25 }))).toBe(0);
    expect(danger(threat({ state: 'chase', distance: 5 }))).toBeGreaterThan(danger(threat({ state: 'chase', distance: 14 })));
    expect(danger(threat({ state: 'chase', distance: 5 }))).toBeGreaterThan(danger(threat({ distance: 5 })));
    expect(chasing(threat({ state: 'attack' }))).toBe(true);
    expect(chasing(threat({ state: 'search' }))).toBe(false);
  });

  it('answers what happens with one sound, from where it stands', () => {
    const sound = createWatcherSound(() => 0.5);
    expect(sound.update(['spotted', 'noticed'], threat(), 0.1)).toEqual([{ id: 'watcher.chase', position: { x: 1, y: 1.9, z: 2 } }]);
    expect(sound.update(['spotted'], threat(), 0.1)).toEqual([]);
    expect(sound.update([], threat(), 0.1, true).map((c) => c.id)).toEqual(['watcher.hit']);
    expect(sound.update(['windup'], threat({ present: false }), 0.1)).toEqual([]);
  });

  it('steps as it walks and does not growl over a chase', () => {
    const run = (state: Threat['state'], speed: number) => {
      const sound = createWatcherSound(() => 0.5);
      const ids: string[] = [];
      for (let i = 0; i < 600; i++) ids.push(...sound.update([], threat({ state, speed }), 0.1).map((c) => c.id));
      return ids;
    };
    const patrol = run('patrol', 1.3);
    // 78 m at 1.3 m a step.
    const steps = patrol.filter((id) => id === 'watcher.step').length;
    expect(steps).toBeGreaterThanOrEqual(59);
    expect(steps).toBeLessThanOrEqual(60);
    expect(patrol.filter((id) => id === 'watcher.growl').length).toBeGreaterThanOrEqual(2);
    expect(patrol.filter((id) => id === 'watcher.growl').length).toBeLessThanOrEqual(5);
    expect(run('chase', 4.2)).not.toContain('watcher.growl');
  });

  it('breathes when it is close and not on you, and not from far away or in a chase', () => {
    const run = (state: Threat['state'], distance: number) => {
      const sound = createWatcherSound(() => 0.5);
      const ids: string[] = [];
      for (let i = 0; i < 600; i++) ids.push(...sound.update([], threat({ state, distance }), 0.1).map((c) => c.id));
      return ids.filter((id) => id === 'watcher.breath').length;
    };
    expect(run('patrol', 6)).toBeGreaterThanOrEqual(4);
    expect(run('patrol', 20)).toBe(0);
    expect(run('chase', 6)).toBe(0);
  });
});

describe('the audio files', () => {
  const files = Object.values(manifest.sounds).flatMap((s) => s.files);

  it('are all there, and nothing else is', () => {
    for (const file of files) expect(existsSync(`public/${file.url}`), file.url).toBe(true);
    const listed = new Set([...files, ...Object.values(manifest.voices as Record<string, { url: string }>)].map((f) => f.url));
    for (const name of readdirSync('public/assets/audio').filter((n) => n.endsWith('.mp3'))) {
      expect(listed.has(`assets/audio/${name}`), name).toBe(true);
    }
    expect(Object.keys(MIX).sort()).toEqual(Object.keys(manifest.sounds).sort());
  });

  it('are labelled in game only if the game plays them', () => {
    const code = ['runtime', 'scene', 'watcherSound'].map((name) => readFileSync(`src/levels/level01/audio/${name}.ts`, 'utf8')).join();
    // These two are written but the game always reports no Watcher, so they cannot sound.
    expect(code).toMatch(/chase: false,\s+danger: 0,/);
    const silenced = ['music.chase', 'player.heartbeat'];
    for (const [id, mix] of Object.entries(MIX)) {
      const named = id.startsWith('step.') ? code.includes('`step.${') : code.includes(`'${id}'`);
      const used = named && !silenced.includes(id);
      expect(used, id).toBe(mix.inGame !== false);
    }
  });

  it('are all CC0, and none is from a recording awaiting approval', () => {
    const sources = manifest.sources as Record<string, { licence: string; page: string }>;
    for (const sound of Object.values(manifest.sounds)) {
      for (const key of sound.sources) {
        expect(sources[key].licence, key).toBe('CC0');
        expect(sources[key].page).not.toMatch(/rain-loopable|rain-long-thunder/);
      }
    }
  });

  it('stay small, above all what loads first', () => {
    const size = (ids: string[]) =>
      ids.flatMap((id) => manifest.sounds[id as keyof typeof manifest.sounds].files).reduce((n, f) => n + statSync(`public/${f.url}`).size, 0);
    expect(size(Object.keys(manifest.sounds))).toBeLessThan(5_000_000);
    expect(size(loadedAt('essential'))).toBeLessThan(1_600_000);
  });
});

describe('the fight sounds', () => {
  const FIGHT = [
    'action.swing', 'action.impact', 'player.hurt', 'player.death',
    'watcher.attack', 'watcher.stunned', 'watcher.hit', 'watcher.retreat',
  ];

  const PRESENCE = ['watcher.growl', 'watcher.step', 'watcher.breath', 'watcher.investigate', 'watcher.chase'];

  it('are called by the game and approved by the owner (16 December)', () => {
    const code = readFileSync('src/levels/level01/audio/runtime.ts', 'utf8');
    for (const id of FIGHT) {
      expect(code, id).toContain(`'${id}'`);
      expect(MIX[id as keyof typeof MIX].inGame, id).not.toBe(false);
      expect(APPROVED_SOUNDS.has(id), id).toBe(true);
    }
  });

  it('the Watcher is heard before it is seen: steps, growl, breath and the cues are called and approved', () => {
    const code = readFileSync('src/levels/level01/audio/watcherSound.ts', 'utf8');
    for (const id of PRESENCE) {
      expect(code, id).toContain(`'${id}'`);
      expect(MIX[id as keyof typeof MIX].inGame, id).not.toBe(false);
      expect(APPROVED_SOUNDS.has(id), id).toBe(true);
    }
  });

  it('is not played twice: the fight cues come from the combat events, not from the brain', () => {
    const code = readFileSync('src/levels/level01/audio/runtime.ts', 'utf8');
    expect(code).toMatch(/e !== 'windup' && e !== 'stunned' && e !== 'retreating'/);
  });
});
