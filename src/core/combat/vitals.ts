/** Health, stamina and dodge timing. Pure: every change returns the next state. */
import { COMBAT } from './config';

export interface Vitals {
  health: number;
  stamina: number;
  /** Ran dry: no running or dodging until it has recovered. */
  exhausted: boolean;
  /** Seconds until stamina starts coming back. */
  rest: number;
  /** Seconds left in which a blow misses because of a dodge. */
  evade: number;
  /** Seconds until the next dodge is possible. */
  cooldown: number;
  /** Seconds left of safety after being hit. */
  safe: number;
}

export type Blow = 'hit' | 'killed' | 'dodged' | 'ignored';

export const newVitals = (health: number = COMBAT.maxHealth): Vitals => ({
  health,
  stamina: COMBAT.maxStamina,
  exhausted: false,
  rest: 0,
  evade: 0,
  cooldown: 0,
  safe: 0,
});

const down = (seconds: number, dt: number) => Math.max(0, seconds - dt);

export function tickVitals(v: Vitals, dt: number, running: boolean): Vitals {
  const next = { ...v, evade: down(v.evade, dt), cooldown: down(v.cooldown, dt), safe: down(v.safe, dt) };
  if (running && !v.exhausted) {
    next.stamina = Math.max(0, v.stamina - COMBAT.sprintDrain * dt);
    next.rest = COMBAT.regenDelay;
    next.exhausted = next.stamina === 0;
  } else if (v.rest > 0) {
    next.rest = down(v.rest, dt);
  } else {
    next.stamina = Math.min(COMBAT.maxStamina, v.stamina + COMBAT.regen * dt);
    next.exhausted = v.exhausted && next.stamina < COMBAT.recover;
  }
  const same = (Object.keys(next) as (keyof Vitals)[]).every((key) => next[key] === v[key]);
  return same ? v : next;
}

/**
 * Whether stamina is the reason an effort of `cost` is refused: the player is alive but
 * spent, or short of it. Not true for a dodge refused only by its cooldown.
 */
export const lacksStamina = (v: Vitals, cost: number): boolean => v.health > 0 && (v.exhausted || v.stamina < cost);

/** Effort other than running and dodging. Null when there is not enough in hand. */
export function spend(v: Vitals, cost: number): Vitals | null {
  if (v.health <= 0 || v.exhausted || v.stamina < cost) return null;
  const stamina = v.stamina - cost;
  return { ...v, stamina, exhausted: stamina === 0, rest: COMBAT.regenDelay };
}

/** Null when a dodge is not possible right now. */
export function tryDodge(v: Vitals): Vitals | null {
  if (v.health <= 0 || v.exhausted || v.cooldown > 0 || v.stamina < COMBAT.dodgeCost) return null;
  const stamina = v.stamina - COMBAT.dodgeCost;
  return {
    ...v,
    stamina,
    exhausted: stamina === 0,
    rest: COMBAT.regenDelay,
    evade: COMBAT.dodgeEvade,
    cooldown: COMBAT.dodgeCooldown,
  };
}

export function strike(v: Vitals, damage: number): { vitals: Vitals; blow: Blow } {
  if (v.health <= 0) return { vitals: v, blow: 'ignored' };
  if (v.evade > 0) return { vitals: v, blow: 'dodged' };
  if (v.safe > 0) return { vitals: v, blow: 'ignored' };
  const health = Math.max(0, v.health - damage);
  return { vitals: { ...v, health, safe: COMBAT.hitSafe }, blow: health > 0 ? 'hit' : 'killed' };
}

/** Null when there is nothing to heal, so the item is not wasted. */
export function heal(v: Vitals): Vitals | null {
  if (v.health <= 0 || v.health >= COMBAT.maxHealth) return null;
  return { ...v, health: Math.min(COMBAT.maxHealth, v.health + COMBAT.healAmount) };
}
