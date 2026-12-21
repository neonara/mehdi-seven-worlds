/**
 * The campaign across the seven worlds: what Mehdi carries from one world into the next, how many key fragments he
 * holds, and the campaign score. Plain TypeScript (storage aside), tested in Node.
 *
 * Approved rules (docs/world-2-design-blueprint.md, D4): the pipe always carries over once found; a firearm owned
 * carries over with its ammunition capped at one magazine and the starting spare; health is never carried (every world
 * starts at full); score is kept per world, and the campaign score is the sum of each world's best.
 */
import { FIREARMS } from './combat/config';
import { newArsenal, type Arsenal, type Firearm, type Kit } from './combat/arsenal';
import { completedWorlds } from './worlds';

export interface CarriedGun {
  mag: number;
  reserve: number;
}

/** What one finished world hands to the next. */
export interface Carry {
  pipe: boolean;
  handgun: CarriedGun | null;
  rifle: CarriedGun | null;
}

interface CampaignRecord {
  version: 1;
  /** Keyed by the number of the world just finished: what the next world starts with. */
  carry: Record<string, Carry>;
}

export const CAMPAIGN_KEY = 'mehdi.campaign';

/** The most a firearm brings into a new world: a full magazine and the starting spare. */
export const carryCap = (gun: Firearm) => ({ mag: FIREARMS[gun].magazine, reserve: FIREARMS[gun].spare });

const whole = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0;

function capGun(gun: Firearm, kit: Kit): CarriedGun | null {
  if (!kit.owned) return null;
  const cap = carryCap(gun);
  return { mag: Math.min(Math.max(0, kit.mag), cap.mag), reserve: Math.min(Math.max(0, kit.reserve), cap.reserve) };
}

/** What a world finished with `pipe` and `arsenal` hands on. */
export const carryFrom = (pipe: boolean, arsenal: Arsenal): Carry => ({
  pipe,
  handgun: capGun('handgun', arsenal.handgun),
  rifle: capGun('rifle', arsenal.rifle),
});

/** The arsenal a world starts with, from what was carried in. The pipe stays in hand. */
export function arsenalFrom(carry: Carry | null): Arsenal {
  const a = newArsenal();
  if (!carry) return a;
  for (const gun of ['handgun', 'rifle'] as const) {
    const c = carry[gun];
    if (c) a[gun] = { owned: true, mag: c.mag, reserve: c.reserve };
  }
  return a;
}

function validGun(gun: Firearm, c: unknown): boolean {
  if (c === null) return true;
  const g = c as CarriedGun;
  const cap = carryCap(gun);
  return typeof g === 'object' && whole(g.mag) && whole(g.reserve) && g.mag <= cap.mag && g.reserve <= cap.reserve;
}

export function validCarry(c: unknown): c is Carry {
  const carry = c as Carry;
  return (
    typeof carry === 'object' && carry !== null && typeof carry.pipe === 'boolean' &&
    validGun('handgun', carry.handgun) && validGun('rifle', carry.rifle)
  );
}

/** Reads the record. Anything malformed is dropped entry by entry, never trusted. */
export function parseCampaign(raw: string | null): CampaignRecord {
  const empty: CampaignRecord = { version: 1, carry: {} };
  if (!raw) return empty;
  try {
    const record = JSON.parse(raw) as CampaignRecord;
    if (record?.version !== 1 || typeof record.carry !== 'object' || record.carry === null) return empty;
    const carry: Record<string, Carry> = {};
    for (const [world, c] of Object.entries(record.carry)) if (/^[1-7]$/.test(world) && validCarry(c)) carry[world] = c;
    return { version: 1, carry };
  } catch {
    return empty;
  }
}

function readCampaign(): CampaignRecord {
  try {
    return parseCampaign(localStorage.getItem(CAMPAIGN_KEY));
  } catch {
    return parseCampaign(null);
  }
}

/** Records what world `number` was finished with. The latest finish counts: replaying with more is rewarded. */
export function recordCarry(number: number, carry: Carry) {
  if (!validCarry(carry)) return;
  const record = readCampaign();
  record.carry[String(number)] = carry;
  try {
    localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(record));
  } catch {
    // Without storage the next world simply starts with the pipe it finds.
  }
}

/** What world `number` starts with: what the world before it was last finished with. Null for the first. */
export const carryInto = (number: number): Carry | null => readCampaign().carry[String(number - 1)] ?? null;

/** One key fragment for each world finished. */
export const fragments = (done: readonly number[] = completedWorlds()) =>
  new Set(done.filter((n) => Number.isInteger(n) && n >= 1 && n <= 7)).size;

/** Where each world keeps its best score. World 1's key is `BEST_KEY` in levels/level01/score.ts (a test holds them equal). */
export const bestKey = (number: number) => `mehdi.level${String(number).padStart(2, '0')}.best`;

export function worldBest(number: number): number {
  try {
    const best = Number(localStorage.getItem(bestKey(number)));
    return Number.isFinite(best) && best > 0 ? best : 0;
  } catch {
    return 0;
  }
}

/** The sum of every world's best score. */
export const campaignScore = () => [1, 2, 3, 4, 5, 6, 7].reduce((sum, n) => sum + worldBest(n), 0);
