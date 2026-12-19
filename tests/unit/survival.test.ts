/** Health, stamina, dodging, healing and score, and what the save keeps of them. */
import { describe, expect, it } from 'vitest';
import { COMBAT } from '../../src/core/combat/config';
import { award, bugsKilled, COMBO, LIMITS, newScore, POINTS, tickScore, type Score } from '../../src/core/combat/score';
import { heal, newVitals, strike, tickVitals, tryDodge, type Vitals } from '../../src/core/combat/vitals';
import { APPROVED_SOUNDS } from '../../src/levels/level01/audio/approved';
import { storyAwards } from '../../src/levels/level01/score';
import { parseSave, type Save } from '../../src/levels/level01/story/save';
import { bandages, interact, newStory, prompt, ringBell, SUPPLIES, type Target } from '../../src/levels/level01/story/story';

/** Advances in frame-sized steps. */
const run = (v: Vitals, seconds: number, running = false, dt = 1 / 60) => {
  for (let t = 0; t < seconds - 1e-9; t += dt) v = tickVitals(v, dt, running);
  return v;
};

describe('stamina', () => {
  it('drains while running, runs dry, and blocks until it has recovered', () => {
    const tired = run(newVitals(), 3, true);
    expect(tired.stamina).toBeCloseTo(COMBAT.maxStamina - 3 * COMBAT.sprintDrain, 0);
    const spent = run(tired, tired.stamina / COMBAT.sprintDrain + 0.01, true);
    expect(spent).toMatchObject({ stamina: 0, exhausted: true });
    expect(tryDodge(spent)).toBeNull();
    // Nothing comes back during the pause after exertion.
    expect(run(spent, COMBAT.regenDelay - 0.05).stamina).toBe(0);
    const some = run(spent, COMBAT.regenDelay + 0.5);
    expect(some.stamina).toBeGreaterThan(0);
    expect(some.exhausted).toBe(true);
    expect(run(spent, COMBAT.regenDelay + COMBAT.recover / COMBAT.regen + 0.1).exhausted).toBe(false);
    expect(run(spent, 20).stamina).toBe(COMBAT.maxStamina);
    // Holding Run while spent is only walking, so it recovers.
    expect(run(spent, COMBAT.regenDelay + 0.5, true).stamina).toBeGreaterThan(0);
  });

  it('is the same object when nothing changes, so the screen is not redrawn', () => {
    const rested = newVitals();
    expect(tickVitals(rested, 1 / 60, false)).toBe(rested);
  });

  it('comes out the same at any frame rate', () => {
    expect(run(newVitals(), 3, true, 1 / 20).stamina).toBeCloseTo(run(newVitals(), 3, true, 1 / 144).stamina, 0);
  });
});

describe('dodge and blows', () => {
  it('costs stamina, has a cooldown, and covers two metres', () => {
    const once = tryDodge(newVitals())!;
    expect(once.stamina).toBe(COMBAT.maxStamina - COMBAT.dodgeCost);
    expect(tryDodge(once)).toBeNull();
    expect(tryDodge(run(once, COMBAT.dodgeCooldown + 0.02))).not.toBeNull();
    expect(COMBAT.dodgeSpeed * COMBAT.dodgeTime).toBeCloseTo(2);
  });

  it('cannot be done without the stamina for it', () => {
    expect(tryDodge({ ...newVitals(), stamina: COMBAT.dodgeCost - 1 })).toBeNull();
  });

  it('misses during the dodge and lands after it', () => {
    const dodging = tryDodge(newVitals())!;
    expect(strike(run(dodging, COMBAT.dodgeEvade - 0.05), 25).blow).toBe('dodged');
    expect(strike(run(dodging, COMBAT.dodgeEvade + 0.05), 25).blow).toBe('hit');
  });

  it('gives a moment of safety after a hit, then kills at nothing left', () => {
    const first = strike(newVitals(), 60);
    expect(first).toMatchObject({ blow: 'hit', vitals: { health: 40 } });
    expect(strike(first.vitals, 60).blow).toBe('ignored');
    const second = strike(run(first.vitals, COMBAT.hitSafe + 0.05), 60);
    expect(second).toMatchObject({ blow: 'killed', vitals: { health: 0 } });
    expect(strike(second.vitals, 10).blow).toBe('ignored');
    expect(tryDodge(second.vitals)).toBeNull();
    expect(heal(second.vitals)).toBeNull();
  });

  it('heals only what is missing, and refuses at full health', () => {
    expect(heal(newVitals())).toBeNull();
    expect(heal(newVitals(30))!.health).toBe(30 + COMBAT.healAmount);
    expect(heal(newVitals(90))!.health).toBe(COMBAT.maxHealth);
  });
});

describe('score', () => {
  const give = (score: Score, ...ids: string[]) => ids.reduce((s, id) => award(s, 'dodge', id).score, score);

  it('counts each thing once', () => {
    const first = award(newScore(), 'item', 'flashlight');
    expect(first.points).toBe(POINTS.item);
    expect(award(first.score, 'item', 'flashlight')).toEqual({ score: first.score, points: 0 });
  });

  it('multiplies blows dodged in quick succession, and drops back after a pause', () => {
    let s = award(newScore(), 'dodge', 'a').score;
    const second = award(s, 'dodge', 'b');
    expect(second.points).toBe(Math.round(POINTS.dodge * (1 + COMBO.step)));
    s = second.score;
    for (let t = 0; t < COMBO.seconds + 0.1; t += 0.1) s = tickScore(s, 0.1);
    expect(award(s, 'dodge', 'c').points).toBe(POINTS.dodge);
  });

  it('stops paying for dodges at the ceiling', () => {
    const full = give(newScore(), ...Array.from({ length: LIMITS.dodge! }, (_, i) => `n${i}`));
    expect(award(full, 'dodge', 'one-more').points).toBe(0);
  });

  it('follows the story once, step by step', () => {
    let story = newStory();
    let score = newScore();
    const steps: Target[] = [
      'flashlight', 'radio', 'radio', 'supplies-garage', 'fuse', 'canister', 'gear',
      'generator', 'generator', 'generator', 'generator', 'key', 'church-door', 'note', 'bell', 'fragment',
    ];
    for (const target of steps) {
      const next = target === 'bell' ? ringBell(story, 1).state : interact(story, target).state;
      for (const [kind, id] of storyAwards(story, next)) score = award(score, kind, id).score;
      story = next;
    }
    // Important finds: flashlight, three parts, key, fragment. Then one bandage, the radio and
    // the note as secrets, four objectives (parts installed, power, church, bell) and the level.
    const items = 6;
    expect(score.total).toBe(items * POINTS.item + POINTS.supply + 2 * POINTS.secret + 4 * POINTS.objective + POINTS.level);
  });
});

describe('bug score', () => {
  it('counts each bug once, by kind, without the fighting combo', () => {
    let score = newScore();
    for (const [kind, id] of [['crawler', 'crawler-1'], ['crawler', 'crawler-1'], ['crawler', 'crawler-2'], ['shellback', 'shellback-1']] as const) {
      score = award(score, kind, id).score;
    }
    expect(score.total).toBe(2 * POINTS.crawler + POINTS.shellback);
    expect(bugsKilled(score)).toEqual({ crawler: 2, shellback: 1 });
    expect(score.chain).toBe(0);
  });

  it('stops at the limit', () => {
    let score = newScore();
    for (let i = 0; i < 12; i++) score = award(score, 'crawler', `c${i}`).score;
    expect(bugsKilled(score).crawler).toBe(LIMITS.crawler);
  });
});

describe('bandages', () => {
  it('are found once on each of three shelves', () => {
    let story = newStory();
    for (const id of SUPPLIES) {
      expect(prompt(story, id)).toBe('Search the shelf');
      story = interact(story, id).state;
      expect(prompt(story, id)).toBeNull();
    }
    expect(bandages(story)).toBe(3);
  });
});

describe('saving', () => {
  const save = (extra: Partial<Save> = {}): Save => ({ version: 1, story: newStory(), checkpoint: { x: 1, z: 2, yaw: 0 }, ...extra });
  const read = (s: unknown) => parseSave(JSON.stringify(s));

  it('keeps health, score and supplies', () => {
    const full = save({
      story: { ...newStory(), supplies: ['supplies-garage'], healsUsed: 1 },
      health: 35,
      score: award(newScore(), 'item', 'flashlight').score,
    });
    expect(read(full)).toEqual(full);
  });

  it('still opens a save made before bandages existed', () => {
    const { supplies: _, healsUsed: __, ...old } = newStory();
    expect(read({ ...save(), story: old })).toEqual(save());
  });

  it('refuses the impossible', () => {
    for (const bad of [
      save({ health: 0 }),
      save({ health: COMBAT.maxHealth + 1 }),
      save({ story: { ...newStory(), foesDown: ['a', 'a'] } }),
      save({ score: { ...newScore(), total: -1 } }),
      save({ score: { ...newScore(), given: ['item:key', 'item:key'] } }),
      save({ story: { ...newStory(), healsUsed: 1 } }),
      save({ story: { ...newStory(), supplies: ['supplies-garage', 'supplies-garage'] } }),
    ]) {
      expect(read(bad), JSON.stringify(bad)).toBeNull();
    }
  });
});

const MOVEMENT = ['player.breath', 'player.cloth', 'player.land', 'step.cobble', 'step.mud', 'step.stone', 'step.wood'];
// Turned on by the owner on 16 December: the Watcher and the fight.
const WATCHER_AND_FIGHT = [
  'action.impact', 'action.swing', 'player.death', 'player.hurt', 'watcher.attack', 'watcher.breath', 'watcher.chase',
  'watcher.growl', 'watcher.hit', 'watcher.investigate', 'watcher.retreat', 'watcher.step', 'watcher.stunned',
];
// Turned on by the owner on 16 December ("take the best decision"): the firearms, the bugs and what breaks.
// Chosen from metadata and a decode check; not yet heard in play.
const COMBAT_EXPANSION = [
  'bug.attack', 'bug.death', 'bug.hurt', 'bug.large.death', 'bug.large.hurt', 'bug.large.step', 'bug.large.strike',
  'bug.large.windup', 'bug.skitter', 'bullet.impact', 'gun.dry', 'gun.handgun.reload', 'gun.handgun.shot',
  'gun.rifle.reload', 'gun.rifle.shot', 'prop.crate.break', 'prop.glass.break', 'prop.metal.hit',
];

// Turned on by the owner on 17 December: the rain only. Wind, fountain, drips, generator, radio and music stay muted.
const AMBIENCE = ['amb.rain'];

it('only what the owner has asked for is heard: Mehdi moving, the Watcher and the fight, the combat expansion, the rain', () => {
  expect([...APPROVED_SOUNDS].sort()).toEqual([...MOVEMENT, ...WATCHER_AND_FIGHT, ...COMBAT_EXPANSION, ...AMBIENCE].sort());
});
