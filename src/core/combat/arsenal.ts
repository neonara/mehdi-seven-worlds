/**
 * What the player owns besides the pipe, and the slots it makes. Pure.
 *
 * The pipe is owned when the story says so (`story.weapon`), never copied here. The firearms are owned only here:
 * nothing in the story reads this. Finding one gives its starting load once, so nothing can be duplicated.
 */
import { FIREARMS } from './config';
import type { Weapon } from './loadout';

export type Firearm = keyof typeof FIREARMS;
export type WeaponId = 'pipe' | Firearm;

/** Slot order: 1, 2, 3. */
export const WEAPON_ORDER: readonly WeaponId[] = ['pipe', 'handgun', 'rifle'];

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
  /** The weapon in hand when last saved. */
  equipped: WeaponId;
}

export const newArsenal = (): Arsenal => ({
  handgun: { owned: false, mag: 0, reserve: 0 },
  rifle: { owned: false, mag: 0, reserve: 0 },
  equipped: 'pipe',
});

/** Finds a firearm: its starting load, once. Finding it again changes nothing. */
export function collect(a: Arsenal, id: Firearm): Arsenal {
  if (a[id].owned) return a;
  const spec = FIREARMS[id];
  return { ...a, [id]: { owned: true, mag: spec.magazine, reserve: Math.min(spec.spare, spec.carry) } };
}

export const owns = (a: Arsenal, id: WeaponId, hasPipe: boolean) => (id === 'pipe' ? hasPipe : a[id].owned);

/** The three slots: only what has been collected can be chosen. */
export function slotsFor(a: Arsenal, hasPipe: boolean): Weapon[] {
  return WEAPON_ORDER.map((id) => ({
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
  if (!a || !validKit(a.handgun, 'handgun') || !validKit(a.rifle, 'rifle')) return false;
  return a.equipped === 'pipe' || ((a.equipped === 'handgun' || a.equipped === 'rifle') && a[a.equipped].owned);
}
