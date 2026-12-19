import { describe, expect, it } from 'vitest';
import { APPROVED_SOUNDS } from '../../src/levels/level01/audio/approved';
import { SCRIPT, type Cue, type Script } from '../../src/cinematic/script';
import { createCinematicSound, LOOP_FADE, oneShotsBetween, soundsNeeded, wantedLoops, type SoundEngine } from '../../src/cinematic/sound';

/** A script with a few cues of every kind, to prove the machinery without depending on which sounds are approved. */
const cue = (extra: Partial<Cue> & Pick<Cue, 'id' | 'kind'>): Cue => ({ sheet: 'C0', at: 0, candidates: [], sound: null, ...extra });
const trial: Script = {
  ...SCRIPT,
  cues: [
    cue({ id: 'loop', kind: 'ambience', at: 10, until: 20, sound: 'good.loop' }),
    cue({ id: 'shot', kind: 'effect', at: 12, sound: 'good.shot' }),
    cue({ id: 'bad-loop', kind: 'music', at: 10, until: 20, sound: 'bad.loop' }),
    cue({ id: 'bad-shot', kind: 'effect', at: 12, sound: 'bad.shot' }),
    cue({ id: 'unchosen', kind: 'effect', at: 12 }),
    cue({ id: 'quiet', kind: 'silence', at: 10, until: 20 }),
  ],
};
const approved = new Set(['good.loop', 'good.shot']);

function fake() {
  const log: string[] = [];
  let loops: Record<string, unknown> = {};
  const engine: SoundEngine = {
    setLoops: (w) => void (loops = { ...w }),
    play: (id) => void log.push(`play ${id}`),
    pause: () => void log.push('pause'),
    resume: () => void log.push('resume'),
  };
  return { engine, log, loops: () => Object.keys(loops) };
}

describe('the cinematic sound', () => {
  it('wants a loop only inside its cue and only when chosen and approved', () => {
    expect(Object.keys(wantedLoops(trial, 9.9, approved))).toEqual([]);
    expect(wantedLoops(trial, 10, approved)).toEqual({ loop: { id: 'good.loop', fade: LOOP_FADE } });
    expect(Object.keys(wantedLoops(trial, 19.99, approved))).toEqual(['loop']);
    expect(Object.keys(wantedLoops(trial, 20, approved))).toEqual([]);
  });

  it('plays an approved single sound exactly once, at any frame rate', () => {
    for (const fps of [5, 24, 60, 240]) {
      const { engine, log } = fake();
      const sound = createCinematicSound(engine, trial, approved);
      for (let t = 0; t <= 30; t += 1 / fps) sound.step(t);
      expect(log.filter((l) => l === 'play good.shot'), `${fps} fps`).toHaveLength(1);
      expect(log.filter((l) => l.startsWith('play bad')), `${fps} fps`).toEqual([]);
    }
  });

  it('never asks for what is not approved, chosen, or a silence', () => {
    expect(oneShotsBetween(trial, 0, 30, approved).map((c) => c.id)).toEqual(['shot']);
    expect(soundsNeeded(trial, approved).sort()).toEqual(['good.loop', 'good.shot']);
    expect(soundsNeeded(trial, new Set())).toEqual([]);
  });

  it('joining part-way through does not fire what came before', () => {
    const { engine, log, loops } = fake();
    const sound = createCinematicSound(engine, trial, approved);
    sound.step(15);
    sound.step(15.05);
    expect(log).toEqual([]);
    expect(loops()).toEqual(['loop']);
  });

  it('holds and resumes once each, and lets the loops go on release', () => {
    const { engine, log, loops } = fake();
    const sound = createCinematicSound(engine, trial, approved);
    sound.step(11);
    sound.hold(true);
    sound.hold(true);
    sound.hold(false);
    sound.hold(false);
    expect(log).toEqual(['pause', 'resume']);
    sound.hold(true);
    sound.release();
    expect(log).toEqual(['pause', 'resume', 'pause', 'resume']);
    expect(loops()).toEqual([]);
    sound.step(12.5);
    sound.hold(true);
    expect(loops()).toEqual([]);
    expect(log).toHaveLength(4);
  });
});

describe('the real script', () => {
  it('is silent except for the rain, from 115 s to the end', () => {
    expect(soundsNeeded(SCRIPT, APPROVED_SOUNDS)).toEqual(['amb.rain']);
    for (const t of [0, 30, 52, 100, 114.99]) expect(Object.keys(wantedLoops(SCRIPT, t, APPROVED_SOUNDS)), `${t}`).toEqual([]);
    for (const t of [115, 119, 122.99]) expect(Object.keys(wantedLoops(SCRIPT, t, APPROVED_SOUNDS)), `${t}`).toEqual(['cue.rain']);
    expect(oneShotsBetween(SCRIPT, 0, SCRIPT.duration, APPROVED_SOUNDS)).toEqual([]);
  });

  it('plays nothing at all if the rain were ever taken off the approved list', () => {
    expect(soundsNeeded(SCRIPT, new Set())).toEqual([]);
    expect(wantedLoops(SCRIPT, 120, new Set())).toEqual({});
  });
});
