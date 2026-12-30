/**
 * Looking through a scope. A weapon asks for it (`scope.wanted`); the player controller moves `amount` there, and
 * narrows the view, slows the aim and slows the walk with it. What the HUD shows is in `useScope`.
 */
import { create } from 'zustand';
import { BAZOOKA } from '../core/combat/config';

/** `amount` is 0 at the hip and 1 with the eye at the glass. */
export const scope = { wanted: false, amount: 0 };

/** Past this the eye is at the glass: the arms are hidden, the reticle shows, and a shot is a scoped one. */
const AT_GLASS = 0.6;
export const scoped = () => scope.amount > AT_GLASS;

/** How many times larger things look now. */
export const magnification = () => 1 + (BAZOOKA.scope.zoom - 1) * scope.amount;

/** `instant` for people who ask for less motion: no zooming in, it is simply there. */
export function stepScope(dt: number, instant: boolean) {
  const step = instant ? 1 : dt / BAZOOKA.scope.seconds;
  scope.amount = Math.max(0, Math.min(1, scope.amount + (scope.wanted ? step : -step)));
}

/** A field of view in degrees, as seen at a magnification. */
export const zoomedFov = (fov: number, times: number) => (Math.atan(Math.tan((fov * Math.PI) / 360) / times) * 360) / Math.PI;

/** For the HUD: whether the reticle shows, how far what it is on is (null: nothing in range), and whether that is the Watcher's head. */
export const useScope = create<{ on: boolean; metres: number | null; head: boolean }>(() => ({ on: false, metres: null, head: false }));

export function showScope(on: boolean, metres: number | null = null, head = false) {
  const now = useScope.getState();
  if (now.on !== on || now.metres !== metres || now.head !== head) useScope.setState({ on, metres, head });
}
