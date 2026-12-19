/** Health of what is breakable this run, and what a blow does to it. The rules are in core/combat/breakable.ts. */
import { BREAKABLES as KINDS, PIPE_DAMAGE } from '../../core/combat/config';
import { hurt, newBreakable, type Breakable as State } from '../../core/combat/breakable';
import { inSwing } from '../../core/combat/melee';
import type { SwingKind } from '../../core/combat/melee';
import { BREAKABLES, useBroken, type Breakable } from './breakables';
import { combatEvents } from './combatEvents';

const state = new Map<string, State>();

export function resetBreakables() {
  state.clear();
  for (const b of BREAKABLES) state.set(b.key, newBreakable(b.kind));
  useBroken.getState().clear();
}

export const isBroken = (key: string) => state.get(key)?.broken ?? true;

/** Damages one. Returns whether it broke. */
export function damage(b: Breakable, amount: number, at: { x: number; y: number; z: number }) {
  const s = state.get(b.key);
  if (!s) return false;
  const out = hurt(s, amount);
  state.set(b.key, out.breakable);
  if (!out.broke) return false;
  useBroken.getState().add(b.key);
  combatEvents.emit({ kind: 'broke', what: b.kind, x: at.x, y: at.y, z: at.z });
  return true;
}

/** A pipe blow that has reached its contact: whatever breakable is in its sweep takes it. */
export function smash(from: { x: number; z: number; yaw: number }, kind: SwingKind) {
  let hit = false;
  for (const b of BREAKABLES) {
    if (isBroken(b.key)) continue;
    // A prop is a few tenths of a metre across: treat it as a round obstacle.
    const radius = Math.max(b.target.width, b.target.depth) / 2;
    if (!inSwing(from, b.target, kind, radius)) continue;
    // Glass breaks to a touch; the rest takes the pipe's weight.
    damage(b, PIPE_DAMAGE[kind], { x: b.target.x, y: b.y + 0.4, z: b.target.z });
    hit = true;
  }
  return hit;
}

export const nameOf = (b: Breakable) => KINDS[b.kind].name;
