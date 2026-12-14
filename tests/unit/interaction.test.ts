/** Every step of the story can be walked to and performed, with only what is open at that moment. */
import { describe, expect, test } from 'vitest';
import { moveWithCollision, type Vec2 } from '../../src/core/collision';
import { findTarget, REACH, spot } from '../../src/levels/level01/interactables';
import { collidersFor, wallsFor } from '../../src/levels/level01/level01.colliders';
import { BOUNDS, BUILDINGS, SPAWN } from '../../src/levels/level01/level01.config';
import { COMPONENTS, interact, newStory, ringBell, SUPPLIES, type StoryState, type Target } from '../../src/levels/level01/story/story';
import { toWorld } from '../../src/levels/level01/structures';
import { PLAYER } from '../../src/player/player.config';

const CELL = 0.2;

const cache = new Map<string, Vec2[]>();

/** Every place the player can get to from the spawn, given which doors are open. */
function walkable(story: StoryState) {
  const key = `${story.churchOpen},${story.complete}`;
  const found = cache.get(key);
  if (found) return found;
  const colliders = collidersFor(story);
  const free = (p: Vec2) => {
    const q = moveWithCollision(p, { x: 0, z: 0 }, PLAYER.radius, colliders, BOUNDS);
    return Math.hypot(q.x - p.x, q.z - p.z) < 1e-6;
  };
  const first = [Math.round(SPAWN.x / CELL), Math.round(SPAWN.z / CELL)];
  const seen = new Map([[first.join(), { x: first[0] * CELL, z: first[1] * CELL }]]);
  const queue = [first];
  while (queue.length) {
    const [i, j] = queue.pop()!;
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
      const p = { x: a * CELL, z: b * CELL };
      if (seen.has(`${a},${b}`) || !free(p)) continue;
      seen.set(`${a},${b}`, p);
      queue.push([a, b]);
    }
  }
  cache.set(key, [...seen.values()]);
  return cache.get(key)!;
}

const facing = (from: Vec2, to: Vec2) => Math.atan2(from.x - to.x, from.z - to.z);

/** A reachable place from which the target can be picked, or undefined. */
function standingPlace(story: StoryState, target: Target) {
  const s = spot(target);
  const walls = wallsFor(story);
  return walkable(story)
    .filter((p) => Math.hypot(p.x - s.x, p.z - s.z) <= REACH)
    .sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))
    .find((p) => findTarget(p, facing(p, s), story, walls) === target);
}

const STORY: Target[] = [
  'flashlight', 'radio', ...COMPONENTS, 'generator', 'generator', 'generator', 'generator',
  'key', 'church-door', 'note', 'bell', 'fragment',
];

test('the whole story can be walked from the spawn, step after step', () => {
  let story = newStory();
  let at: Vec2 | undefined;
  for (const target of STORY) {
    // Wherever the last step happened must still connect to the spawn, or the player is trapped.
    if (at) expect(walkable(story).some((p) => Math.hypot(p.x - at!.x, p.z - at!.z) < 0.3), `stuck before ${target}`).toBe(true);
    at = standingPlace(story, target);
    expect(at, `no way to reach ${target}`).toBeDefined();
    story = target === 'bell' ? ringBell(story, 1).state : interact(story, target).state;
  }
  expect(story.complete).toBe(true);
}, 60_000);

describe('doors and walls', () => {
  const church = BUILDINGS.find((b) => b.id === 'church')!;
  const nave = toWorld(church, 0, 0);
  const inNave = (story: StoryState) =>
    walkable(story).some((p) => Math.hypot(p.x - nave.x, p.z - nave.z) < 1.5);

  test('the locked door really keeps the player out of the church', { timeout: 60_000 }, () => {
    expect(inNave(newStory())).toBe(false);
    expect(inNave({ ...newStory(), churchOpen: true })).toBe(true);
  });

  test('the rear gate stays shut: the way out is the fragment, not a gate', { timeout: 60_000 }, () => {
    const beyond = (s: StoryState) => walkable(s).some((p) => p.z < -32 && p.x > 20);
    expect(beyond(newStory())).toBe(false);
    expect(beyond({ ...newStory(), churchOpen: true, complete: true })).toBe(false);
  });

  test('nothing can be picked through a wall', () => {
    const radio = spot('radio');
    const walls = wallsFor(newStory());
    // Just outside House A's back wall, within reach of the table inside.
    const outside = toWorld(BUILDINGS.find((b) => b.id === 'house-a')!, -2.05, -4.6);
    const near = { x: (outside.x + radio.x) / 2, z: (outside.z + radio.z) / 2 };
    expect(Math.hypot(outside.x - radio.x, outside.z - radio.z)).toBeGreaterThan(REACH);
    expect(findTarget(near, facing(near, radio), newStory(), walls)).toBe('radio');
    const cabinet = spot('fuse');
    const behind = toWorld(BUILDINGS.find((b) => b.id === 'house-a')!, -0.05, -4.5);
    expect(Math.hypot(behind.x - cabinet.x, behind.z - cabinet.z)).toBeLessThan(REACH);
    expect(findTarget(behind, facing(behind, cabinet), newStory(), walls)).toBeNull();
  });

  test('looking away picks nothing', () => {
    const radio = spot('radio');
    const near = { x: radio.x + 0.9, z: radio.z + 0.9 };
    expect(findTarget(near, facing(near, radio) + Math.PI, newStory(), [])).toBeNull();
  });
});

test('every shelf with a bandage can be reached from the spawn', { timeout: 60_000 }, () => {
  for (const id of SUPPLIES) expect(standingPlace(newStory(), id), id).toBeDefined();
});
