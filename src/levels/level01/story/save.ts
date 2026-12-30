/** Checkpoint save: the story facts plus where to put the player. Rejects anything impossible. */
import { COMBAT } from '../../../core/combat/config';
import { validArsenal, type Arsenal } from '../../../core/combat/arsenal';
import type { Score } from '../../../core/combat/score';
import { validDirector, type DirectorSave } from '../director/save';
import { COMPONENTS, newStory, SUPPLIES, type StoryState } from './story';

interface Place {
  x: number;
  z: number;
  yaw: number;
}

export interface Save {
  version: 1;
  story: StoryState;
  checkpoint: Place;
  health?: number;
  score?: Score;
  /** The firearms found, their ammunition and the weapon in hand. Absent in older saves: nothing found. */
  arsenal?: Arsenal;
  /** The event director: its seed, what has happened and the rooms it has changed. Absent in older saves. */
  director?: DirectorSave;
}

const placed = (at: Place | undefined) => [at?.x, at?.z, at?.yaw].every((v) => Number.isFinite(v));

const scored = (s: Score) =>
  [s?.total, s?.chain, s?.chainLeft].every((v) => Number.isFinite(v) && v >= 0) &&
  Array.isArray(s.given) && s.given.every((g) => typeof g === 'string') && new Set(s.given).size === s.given.length;

export const SAVE_KEY = 'mehdi.level01';

const ITEMS = ['flashlight', ...COMPONENTS, 'key', 'fragment'];

const unique = (list: unknown, allowed: readonly string[]) =>
  Array.isArray(list) && new Set(list).size === list.length && list.every((v) => allowed.includes(v));

function valid(s: StoryState) {
  const shape = Object.entries(newStory()).every(([key, value]) => {
    const found = s[key as keyof StoryState];
    if (Array.isArray(value)) return Array.isArray(found);
    if (typeof value === 'number') return typeof found === 'number' && Number.isFinite(found) && found >= 0;
    return typeof found === 'boolean';
  });
  if (!shape || !unique(s.items, ITEMS) || !unique(s.installed, COMPONENTS)) return false;
  if (!unique(s.supplies, SUPPLIES) || s.healsUsed > s.supplies.length) return false;
  if (!s.explored.every((id) => typeof id === 'string') || new Set(s.explored).size !== s.explored.length) return false;
  if (!s.foesDown.every((id) => typeof id === 'string') || new Set(s.foesDown).size !== s.foesDown.length) return false;

  // Each step needs the one before it.
  const has = (item: string) => (s.items as readonly string[]).includes(item);
  return (
    s.installed.every(has) &&
    (!s.generatorOn || s.installed.length === 3) &&
    (!has('key') || s.generatorOn) &&
    (!s.churchOpen || has('key')) &&
    (!s.noteRead || s.churchOpen) &&
    (s.bellProgress >= 0 && s.bellProgress <= 1) &&
    (s.bellProgress === 0 || (s.churchOpen && s.generatorOn)) &&
    (s.bellRung === (s.bellProgress === 1)) &&
    (!s.bossDefeated || s.bellRung) &&
    (!has('fragment') || s.bellRung) &&
    (!s.complete || has('fragment')) &&
    (!s.flashlightOn || has('flashlight'))
  );
}

export function parseSave(raw: string | null): Save | null {
  if (!raw) return null;
  try {
    const save = JSON.parse(raw) as Save;
    const { health, score } = save;
    if (save.version !== 1 || !placed(save.checkpoint) || !save.story) return null;
    // Saves from before a fact existed get its starting value.
    const story = { ...newStory(), ...save.story };
    if (health !== undefined && !(health > 0 && health <= COMBAT.maxHealth)) return null;
    if (score !== undefined && !scored(score)) return null;
    if (save.director !== undefined && !validDirector(save.director)) return null;
    // Saved before finds were recorded: none taken yet.
    if (save.arsenal && save.arsenal.taken === undefined) save.arsenal = { ...save.arsenal, taken: [] };
    // Saved before the bazooka could be bought.
    if (save.arsenal && save.arsenal.bazooka === undefined) save.arsenal = { ...save.arsenal, bazooka: { owned: false, mag: 0, reserve: 0 } };
    if (save.arsenal !== undefined && !validArsenal(save.arsenal)) return null;
    return valid(story) ? { ...save, story } : null;
  } catch {
    return null;
  }
}
