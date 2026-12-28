/** A suture: World 1's crawler rules, plus a home. It bites, then goes back under its bed before it comes again. Pure. */
import type { Vec2 } from '../../core/collision';
import { newBug, stepBug, yawTo, type Bug, type BugStep, type Mover } from '../../core/combat/bug';
import { BUGS } from '../../core/combat/config';
import { SUTURE } from './ward.config';
import { dist } from './walker';

export interface Suture { bug: Bug; home: Vec2; retreating: boolean; rest: number }
export const newSuture = (id: string, home: Vec2): Suture => ({ bug: newBug('crawler', id, home.x, home.z), home, retreating: false, rest: 0 });

export function stepSuture(s: Suture, player: Vec2, clear: boolean, dt: number, move: Mover): { suture: Suture; events: BugStep['events']; blow: BugStep['blow'] } {
  if (s.bug.state === 'dead') return { suture: { ...s, bug: { ...s.bug, t: s.bug.t + dt } }, events: [], blow: null };
  const spec = BUGS.crawler;
  const hurt = s.bug.state === 'hurt';
  if ((s.retreating || (dist(player, s.home) > SUTURE.leash && s.bug.state === 'chase')) && !hurt) {
    const left = dist(s.bug, s.home);
    if (left < 0.25) return { suture: { ...s, retreating: false, rest: SUTURE.rest, bug: { ...s.bug, state: 'idle', t: 0 } }, events: [], blow: null };
    const yaw = yawTo(s.bug, s.home);
    const d = Math.min(left, spec.speed * dt);
    const at = move(s.bug, { x: -Math.sin(yaw) * d, z: -Math.cos(yaw) * d }, spec.radius);
    // Pinned on something: fight from here rather than push at it for ever.
    const stuck = dist(at, s.bug) < d * 0.1;
    return { suture: { ...s, retreating: !stuck, bug: { ...s.bug, x: at.x, z: at.z, yaw, state: 'chase', t: s.bug.t + dt } }, events: [], blow: null };
  }
  const rest = Math.max(0, s.rest - dt);
  const near = dist(player, s.home) <= SUTURE.wake;
  const step = stepBug(s.bug, { player, sees: clear && rest === 0 && (near || s.bug.state !== 'idle') }, dt, move);
  const blow = step.blow && clear ? step.blow : null;
  const done = s.bug.state === 'recover' && step.bug.state !== 'recover';
  return { suture: { ...s, bug: step.bug, rest, retreating: done }, events: step.events, blow };
}
