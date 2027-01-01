/** World 2, Step A: the approved wording, the order of the story, what can be used where, saves, and the live store. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LEVEL } from '../../src/levels/level02/harbour.config';
import { SHELVES } from '../../src/levels/level02/harbour.config';
import {
  available,
  bandages,
  bottleAt,
  CHECKPOINTS,
  guide,
  inside,
  newQuest,
  nearestSpot,
  objectiveIndex,
  objectiveLine,
  objectiveStates,
  OFFICE,
  readBottle,
  SPOTS,
  spotOf,
  useSpot,
  type Quest,
  type SpotId,
} from '../../src/levels/level02/quest/quest';
import { isSave, type Save } from '../../src/levels/level02/quest/save';
import { BOTTLES, cardOf, DONE, ENDING_CARDS, LINES, OBJECTIVES, PLATE } from '../../src/levels/level02/quest/text';
import { GUIDE } from '../../src/levels/level02/harbour.config';
import { supportAt } from '../../src/levels/level02/water';
import { newPool } from '../../src/levels/level02/pool';

const dry = { drained: true };
const flooded = { drained: false };

/** Plays one spot as the store does: use it, and read its message if it has one. */
function play(q: Quest, id: SpotId): Quest {
  const used = useSpot(q, id);
  return used.card && used.card !== 'page' && used.card !== 'plate' ? readBottle(used.q, used.card) : used.q;
}

describe('the approved wording', () => {
  // The user's own text, 21 Dec 2026, copied here so that a change to text.ts cannot pass unnoticed.
  it('the nine objectives are word for word', () => {
    expect([...OBJECTIVES]).toEqual([
      'Follow the cliff road to the harbour.',
      'Find the storm lantern in the boathouse.',
      "Reach the harbourmaster's office and secure a safe place.",
      'Restore the quay beacon.',
      'Drain the cannery and recover the paraffin.',
      'Cross the causeway before the tide returns.',
      'Climb the lighthouse and restore its light.',
      'Face the Undertow and protect the light.',
      'Recover the second key fragment.',
    ]);
  });

  it('the four messages are word for word', () => {
    expect(BOTTLES.b1.text).toBe(
      "Mehdi,\n\nIf you've found this, you followed the road. Take the lantern. The sea hides things in the dark, and some of them know you're coming.\n\nDon't follow the voices. Follow the light.\n\n— Nour",
    );
    expect(BOTTLES.b2.text).toBe(
      "This place wasn't always empty. People waited here for someone to return. Some are still waiting.\n\nIf you hear them singing, remember: they're not calling you to hurt you.\n\n— Nour",
    );
    expect(BOTTLES.b3.text).toBe(
      "The light was their way home. Someone made sure it would never shine again.\n\nWhatever is waiting inside that tower, don't let it keep the light.\n\n— Nour",
    );
    expect(BOTTLES.b4.text).toBe(
      "Mehdi,\n\nIf you've reached the lighthouse, you've come further than I hoped. But this is not the end of the road.\n\nThe next fragment is waiting beyond another sealed world.\n\nPlease don't stop looking.\n\n— Nour",
    );
    expect(BOTTLES.b1.required && BOTTLES.b4.required).toBe(true);
    expect(BOTTLES.b2.required || BOTTLES.b3.required).toBe(false);
  });

  it("the Keeper's line is the approved one, and the cards that would claim more than Step A did are withheld", () => {
    expect(ENDING_CARDS[0]).toBe('The Keeper takes what people cannot bear to lose.');
    expect(ENDING_CARDS).toHaveLength(2);
    expect(ENDING_CARDS.join(' ')).not.toMatch(/fragment|free|Choir|Undertow/i);
    expect(DONE).toEqual({ heading: 'THE DROWNED LIGHTHOUSE', title: 'WORLD 2 COMPLETE', note: 'World 3 is unlocked.' });
  });
});

describe('the order of the story', () => {
  it('follows all nine objectives, and all nine are done at the end', () => {
    let q = newQuest();
    const seen: (number | null)[] = [objectiveIndex(q)];
    for (const step of ['b1', 'lantern', 'beacon', 'paraffin'] as const) {
      if (step === 'beacon') q = { ...q, office: true };
      q = play(q, step);
      seen.push(objectiveIndex(q));
    }
    q = { ...q, cottage: true };
    seen.push(objectiveIndex(q));
    q = { ...q, lamp: true };
    seen.push(objectiveIndex(q));
    q = { ...q, taken: 6 };
    seen.push(objectiveIndex(q));
    q = play(q, 'fragment');
    seen.push(objectiveIndex(q));
    expect(seen).toEqual([0, 1, 2, 4, 5, 6, 7, 8, null]);
    const states = objectiveStates(q);
    expect(states).toEqual(Array(9).fill('done'));
  });

  it('the current objective is the first not done, even when facts arrive out of order', () => {
    const q = { ...newQuest(), bottles: ['b1' as const], lantern: true, office: true, beacon: true, cottage: true };
    expect(objectiveLine(q)).toBe(OBJECTIVES[4]);
  });
});

describe('what can be used', () => {
  it('each spot can be reached from where it stands and is the nearest there', () => {
    // A fully fresh quest, with everything it needs for each spot.
    const rich: Quest = { ...newQuest(), bottles: ['b1'], lantern: true, paraffin: true };
    const needs = (id: SpotId): Quest => {
      if (id === 'b1' || id === 'b2' || id === 'b3' || id === 'paraffin' || id === 'page' || id === 'wheel') return newQuest();
      if (id === 'lantern') return { ...newQuest(), bottles: ['b1'] };
      if (id === 'fragment') return { ...rich, lamp: true, taken: 6 };
      if (id === 'boat') return { ...rich, beacon: true };
      if (id === 'b4') return { ...rich, lamp: true, fragment: true };
      return rich;
    };
    for (const s of SPOTS) {
      const q = needs(s.id);
      expect(nearestSpot(q, dry, s.x, s.z, s.level)?.id, s.id).toBe(s.id);
    }
  });

  it('everything lies on the floor a player walking there stands on, not under it', () => {
    for (const s of SPOTS) expect(s.level, s.id).toBeCloseTo(supportAt(s.x, s.z, 20, 0), 5);
  });

  it('is out of reach from another floor', () => {
    const lamp = spotOf('plate');
    const q = { ...newQuest(), paraffin: true };
    expect(nearestSpot(q, dry, lamp.x, lamp.z, LEVEL.island)).toBeNull();
  });

  it('the lantern waits for the first message, the beacon for the lantern', () => {
    expect(available(newQuest(), 'lantern', dry)).toBe(false);
    expect(available(readBottle(newQuest(), 'b1'), 'lantern', dry)).toBe(true);
    expect(available(readBottle(newQuest(), 'b1'), 'beacon', dry)).toBe(false);
    expect(available({ ...newQuest(), lantern: true }, 'beacon', dry)).toBe(true);
  });

  it('the paraffin is only there once the cannery is drained, and only once', () => {
    expect(available(newQuest(), 'paraffin', flooded)).toBe(false);
    expect(available(newQuest(), 'paraffin', dry)).toBe(true);
    const got = useSpot(newQuest(), 'paraffin');
    expect(got.q.paraffin).toBe(true);
    expect(got.checkpoint).toBe('C3');
    expect(available(got.q, 'paraffin', dry)).toBe(false);
  });

  it('the lamp room does nothing without the paraffin; the last message waits for the fragment', () => {
    for (const id of ['air', 'feed', 'vaporiser', 'plate', 'match'] as const) expect(available(newQuest(), id, dry), id).toBe(false);
    expect(available({ ...newQuest(), paraffin: true }, 'air', dry)).toBe(true);
    expect(available({ ...newQuest(), lamp: true }, 'b4', dry)).toBe(false);
    expect(available({ ...newQuest(), lamp: true, fragment: true }, 'b4', dry)).toBe(true);
  });

  it('every message is a spot of its own', () => {
    expect((['b1', 'b2', 'b3', 'b4'] as const).map(bottleAt)).toEqual(['b1', 'b2', 'b3', 'b4']);
  });
});

describe('the lamp', () => {
  const fuelled = { ...newQuest(), paraffin: true };
  it('lights in order: air, feed, vaporiser, match', () => {
    let q = fuelled;
    for (const id of ['air', 'feed', 'vaporiser'] as const) q = useSpot(q, id).q;
    expect(q.valves).toEqual(['air', 'feed', 'vaporiser']);
    expect(useSpot(q, 'match').q.lamp).toBe(true);
  });

  it('a wrong order flares the lamp and starts over, without harm to the rest', () => {
    const q = { ...fuelled, lantern: true };
    const bad = useSpot(q, 'vaporiser');
    expect(bad.flare).toBe(true);
    expect(bad.q.valves).toEqual([]);
    expect(bad.q.lantern).toBe(true);
    const early = useSpot(useSpot(fuelled, 'air').q, 'match');
    expect(early.flare).toBe(true);
    expect(early.q.lamp).toBe(false);
    expect(early.q.valves).toEqual([]);
  });

  it('a valve already open is not offered again', () => {
    expect(available(useSpot(fuelled, 'air').q, 'air', dry)).toBe(false);
  });
});

describe('the messages', () => {
  it('reading marks it read; only the last one ends the level', () => {
    let q = newQuest();
    for (const id of ['b1', 'b2', 'b3'] as const) {
      q = readBottle(q, id);
      expect(q.ended).toBe(false);
    }
    expect(readBottle(q, 'b4').ended).toBe(true);
    expect(readBottle(q, 'b1')).toBe(q);
  });

  it('a message already read is not offered again', () => {
    expect(available(readBottle(newQuest(), 'b2'), 'b2', dry)).toBe(false);
  });
});

describe('what the game tells the player', () => {
  it('the objective shows when it changes, goes quiet, and returns (with map pins) after a long time without progress', () => {
    expect(guide(0)).toEqual({ objective: true, pins: false });
    expect(guide(GUIDE.objectiveShown - 0.1).objective).toBe(true);
    expect(guide(GUIDE.objectiveShown + 0.1)).toEqual({ objective: false, pins: false });
    expect(guide(GUIDE.remindAfter - 1).objective).toBe(false);
    expect(guide(GUIDE.remindAfter)).toEqual({ objective: true, pins: true });
  });

  it('the log and the plate are read as cards with their approved text, and are not counted as messages', () => {
    const log = useSpot(newQuest(), 'page');
    expect(log.card).toBe('page');
    expect(cardOf('page').text).toBe(LINES.sluiceClue);
    expect(log.q.bottles).toEqual([]);
    const plate = useSpot({ ...newQuest(), paraffin: true }, 'plate');
    expect(plate.card).toBe('plate');
    expect(cardOf('plate').text).toBe(PLATE);
  });

  it('a prompt appears only when the player faces the thing, or is on top of it', () => {
    const b1 = spotOf('b1');
    const q = newQuest();
    // Two metres south of the message (z larger), then looking at it (north is -z, yaw 0) and looking away.
    const x = b1.x;
    const z = b1.z + 2;
    expect(nearestSpot(q, dry, x, z, b1.level, 0)?.id).toBe('b1');
    expect(nearestSpot(q, dry, x, z, b1.level, Math.PI)).toBeNull();
    // Roughly sideways: outside the cone.
    expect(nearestSpot(q, dry, x, z, b1.level, Math.PI / 2)).toBeNull();
    // Slightly off to one side is still facing.
    expect(nearestSpot(q, dry, x, z, b1.level, 0.5)?.id).toBe('b1');
    // Right on top of it: no need to look.
    expect(nearestSpot(q, dry, b1.x + 0.3, b1.z, b1.level, Math.PI)?.id).toBe('b1');
    // No yaw given: reach alone, as before.
    expect(nearestSpot(q, dry, x, z, b1.level)?.id).toBe('b1');
  });
});

describe('places', () => {
  it('checkpoints stand on the floor they name, and the office is inside its walls', () => {
    expect(CHECKPOINTS.C2.ground).toBe(LEVEL.harbour);
    expect(inside(OFFICE, CHECKPOINTS.C2.x, CHECKPOINTS.C2.z)).toBe(true);
    expect(inside(OFFICE, 0, 0)).toBe(false);
  });
});

describe('the save', () => {
  const good: Save = { version: 1, deaths: 1, checkpoint: { id: 'C2', played: 0, health: 80, q: { ...newQuest(), office: true }, pool: newPool(-0.4) } };
  it('accepts what the build writes', () => {
    expect(isSave(JSON.parse(JSON.stringify(good)))).toBe(true);
  });
  it('refuses anything else, never half using it', () => {
    expect(isSave(null)).toBe(false);
    expect(isSave({})).toBe(false);
    expect(isSave({ ...good, version: 2 })).toBe(false);
    expect(isSave({ ...good, checkpoint: { ...good.checkpoint, id: 'C9' } })).toBe(false);
    expect(isSave({ ...good, checkpoint: { ...good.checkpoint, health: 'x' } })).toBe(false);
    expect(isSave({ ...good, checkpoint: { ...good.checkpoint, q: { ...good.checkpoint.q, lamp: 1 } } })).toBe(false);
    expect(isSave({ ...good, checkpoint: { ...good.checkpoint, pool: null } })).toBe(false);
    expect(isSave({ ...good, checkpoint: { ...good.checkpoint, q: { bottles: [], valves: [] } } })).toBe(false);
  });
});

describe('bandages', () => {
  it('six shelves, one bandage each, searched once', () => {
    expect(SHELVES).toHaveLength(6);
    let q = newQuest();
    for (const s of SHELVES) {
      expect(available(q, s.id, dry)).toBe(true);
      const used = useSpot(q, s.id);
      expect(used.notice).toBe('Found a bandage');
      q = used.q;
      expect(available(q, s.id, dry)).toBe(false);
    }
    expect(bandages(q)).toBe(6);
    expect(objectiveIndex(q)).toBe(0);
  });
  it('a save from before bandages still loads; an impossible count does not', () => {
    const q = { ...newQuest(), office: true };
    const save = (over: object) => ({ version: 1, deaths: 0, checkpoint: { id: 'C2', played: 0, health: 80, q: { ...q, ...over }, pool: newPool(-0.4) } });
    expect(isSave(JSON.parse(JSON.stringify(save({ shelves: undefined, healsUsed: undefined }))))).toBe(true);
    expect(isSave(save({ shelves: ['k-chapel'], healsUsed: 1 }))).toBe(true);
    expect(isSave(save({ shelves: ['k-chapel'], healsUsed: 2 }))).toBe(false);
    expect(isSave(save({ shelves: ['k-chapel', 'k-chapel'] }))).toBe(false);
    expect(isSave(save({ shelves: ['nowhere'] }))).toBe(false);
  });
});

describe('the live store', () => {
  const storage = new Map<string, string>();
  beforeEach(() => {
    storage.clear();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => void storage.set(k, v),
      removeItem: (k: string) => void storage.delete(k),
    });
    vi.stubGlobal('document', { pointerLockElement: null, exitPointerLock: () => {} });
  });

  it('a new run has no save; the office writes one; a retry comes back there; the ending clears it and unlocks World 3', async () => {
    const { startQuest, useQuest, resumeQuest } = await import('../../src/levels/level02/quest/store');
    const { useApp } = await import('../../src/core/appStore');
    const { readSave } = await import('../../src/levels/level02/quest/save');
    const { body } = await import('../../src/player/body');
    storage.set('mehdi.worlds', '[1]');
    storage.set('mehdi.level01.clock', '123');

    startQuest();
    expect(readSave()).toBeNull();
    expect(useQuest.getState().checkpoint?.id).toBe('C1');
    useApp.getState().setPhase('playing');

    // Walking into the office is the first safe room.
    useQuest.getState().tick(0.016, 12, -3.5, LEVEL.harbour);
    expect(useQuest.getState().q.office).toBe(true);
    expect(readSave()?.checkpoint.id).toBe('C2');

    // Drowning ends the run, and Retry puts the player back in the office with half health at least.
    body.x = 0;
    useQuest.getState().drown();
    expect(useApp.getState().phase).toBe('over');
    expect(useQuest.getState().deaths).toBe(1);
    useQuest.getState().retry();
    expect(useApp.getState().phase).toBe('ready');
    expect(useQuest.getState().q.office).toBe(true);
    expect(body.x).toBeCloseTo(CHECKPOINTS.C2.x, 1);
    expect(useQuest.getState().over).toBeNull();

    // Continue reads the same checkpoint back.
    startQuest();
    expect(readSave()).toBeNull();
    useQuest.getState().tick(0.016, 12, -3.5, LEVEL.harbour);
    expect(resumeQuest()).toBe(true);
    expect(useQuest.getState().q.office).toBe(true);

    // The last message ends the level: the save goes, and World 1's record is untouched, with no World 3.
    useApp.getState().setPhase('playing');
    useQuest.setState({ q: { ...useQuest.getState().q, lamp: true, fragment: true, bottles: ['b1', 'b4'], ended: true } });
    useQuest.setState({ card: 'b4' });
    useQuest.getState().act();
    expect(useQuest.getState().card).toBeNull();
    expect(useApp.getState().phase).toBe('complete');
    expect(readSave()).toBeNull();
    expect(storage.get('mehdi.worlds')).toBe('[1,2]');
    expect(storage.get('mehdi.level01.clock')).toBe('123');
    expect([...storage.keys()].filter((k) => /fragment|campaign|world3/i.test(k))).toEqual([]);
  });

  it('the wheel turns only after a four-second hold at sixty frames a second, once per hold', async () => {
    const { startQuest, useQuest } = await import('../../src/levels/level02/quest/store');
    const { useApp } = await import('../../src/core/appStore');
    const { input } = await import('../../src/core/input');
    startQuest();
    useApp.getState().setPhase('playing');
    const w = spotOf('wheel');
    const frames = (seconds: number) => {
      for (let i = 0; i < Math.round(seconds * 60); i++) useQuest.getState().tick(1 / 60, w.x, w.z, w.level);
    };
    input.use = true;
    frames(3.5);
    expect(useQuest.getState().sluiceShut).toBe(false);
    expect(useQuest.getState().hold).toBeGreaterThan(0.5);
    // Let go early: the progress is lost.
    input.use = false;
    frames(0.1);
    expect(useQuest.getState().hold).toBe(0);
    input.use = true;
    frames(4.2);
    expect(useQuest.getState().sluiceShut).toBe(true);
    // Still holding does not turn it back.
    frames(5);
    expect(useQuest.getState().sluiceShut).toBe(true);
    input.use = false;
    frames(0.1);
    input.use = true;
    frames(4.2);
    expect(useQuest.getState().sluiceShut).toBe(false);
    input.use = false;
  });
});
