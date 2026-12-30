/**
 * What the player owns besides the pipe, and the slots it makes. Pure.
 *
 * The pipe is owned when the story says so (`story.weapon`), never copied here. The firearms are owned only here:
 * nothing in the story reads this. Finding one gives its starting load once, so nothing can be duplicated.
 */
import { FIREARMS } from './config';
import { addRounds } from './firearm';
import type { Weapon } from './loadout';

export type Firearm = keyof typeof FIREARMS;
export type WeaponId = 'pipe' | Firearm;

/** Slot order: 1, 2, 3, and 4 once the bazooka is bought. */
export const WEAPON_ORDER: readonly WeaponId[] = ['pipe', 'handgun', 'rifle', 'bazooka'];

export interface Kit {
  owned: boolean;
  /** Rounds in the magazine. */
  mag: number;
  /** Rounds carried loose. */
  reserve: number;
}

export interface Arsenal {
  handgun: Kit;
  rifle: Kit;
  bazooka: Kit;
  /** The weapon in hand when last saved. */
  equipped: WeaponId;
  /** Ids of finds already picked up (a gun or ammunition lying in the village), so each is taken once. */
  taken: string[];
}

export const newArsenal = (): Arsenal => ({
  handgun: { owned: false, mag: 0, reserve: 0 },
  rifle: { owned: false, mag: 0, reserve: 0 },
  bazooka: { owned: false, mag: 0, reserve: 0 },
  equipped: 'pipe',
  taken: [],
});

/** Finds a firearm: its starting load, once. Finding it again changes nothing. */
export function collect(a: Arsenal, id: Firearm): Arsenal {
  if (a[id].owned) return a;
  const spec = FIREARMS[id];
  return { ...a, [id]: { owned: true, mag: spec.magazine, reserve: Math.min(spec.spare, spec.carry) } };
}

/** A gun or ammunition lying in the village. */
export type Find = { id: string; gun: Firearm; kind: 'gun' | 'ammo' };

export interface Taking {
  arsenal: Arsenal;
  /** Whether it was picked up. */
  took: boolean;
  /** Why not, when it was not. */
  why?: 'again' | 'no-gun' | 'full';
}

/**
 * Picks a find up. A gun is taken once with its starting load. Ammunition is taken only for a gun already found and
 * only if there is room, and is then gone: if there is no room it stays where it lies.
 */
export function take(a: Arsenal, find: Find): Taking {
  if (a.taken.includes(find.id)) return { arsenal: a, took: false, why: 'again' };
  if (find.kind === 'gun') return { arsenal: { ...collect(a, find.gun), taken: [...a.taken, find.id] }, took: true };
  if (!a[find.gun].owned) return { arsenal: a, took: false, why: 'no-gun' };
  const { arsenal, taken } = addAmmo(a, find.gun, FIREARMS[find.gun].ammoFind);
  if (!taken) return { arsenal: a, took: false, why: 'full' };
  return { arsenal: { ...arsenal, taken: [...a.taken, find.id] }, took: true };
}

/** Ammunition found for a gun that has been found: up to what can be carried. */
export function addAmmo(a: Arsenal, id: Firearm, n: number): { arsenal: Arsenal; taken: number } {
  const { kit, taken } = addRounds(a[id], FIREARMS[id], n);
  return taken ? { arsenal: { ...a, [id]: kit }, taken } : { arsenal: a, taken: 0 };
}

/** The gun's magazine and reserve after shooting or reloading. */
export const withKit = (a: Arsenal, id: Firearm, kit: Kit): Arsenal => (a[id] === kit ? a : { ...a, [id]: kit });

export const owns = (a: Arsenal, id: WeaponId, hasPipe: boolean) => (id === 'pipe' ? hasPipe : a[id].owned);

/** The three slots, and a fourth for the bazooka once it is owned: only what has been collected can be chosen. */
export function slotsFor(a: Arsenal, hasPipe: boolean): Weapon[] {
  return WEAPON_ORDER.filter((id) => id !== 'bazooka' || a.bazooka.owned).map((id) => ({
    id,
    name: id === 'pipe' ? 'Steel pipe' : FIREARMS[id].name,
    enabled: owns(a, id, hasPipe),
  }));
}

const whole = (n: unknown, max: number): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= max;

function validKit(kit: Kit | undefined, id: Firearm) {
  if (!kit || typeof kit.owned !== 'boolean') return false;
  if (!whole(kit.mag, FIREARMS[id].magazine) || !whole(kit.reserve, FIREARMS[id].carry)) return false;
  // Ammunition belongs to a gun that has been found.
  return kit.owned || (kit.mag === 0 && kit.reserve === 0);
}

/** Whether a saved arsenal is possible. */
export function validArsenal(a: Arsenal | undefined): a is Arsenal {
  if (!a || !validKit(a.handgun, 'handgun') || !validKit(a.rifle, 'rifle') || !validKit(a.bazooka, 'bazooka')) return false;
  if (!Array.isArray(a.taken) || a.taken.length > 64 || a.taken.some((id) => typeof id !== 'string')) return false;
  return a.equipped === 'pipe' || ((a.equipped === 'handgun' || a.equipped === 'rifle' || a.equipped === 'bazooka') && a[a.equipped].owned);
}
