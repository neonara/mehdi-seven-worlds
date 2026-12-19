/** What the pipe and the HUD can ask of the bugs, which live in BugsView. */
import type { SwingKind } from '../../core/combat/melee';
import { create } from 'zustand';

/** Returns whether the blow reached a bug. */
type Smash = (from: { x: number; z: number; yaw: number }, kind: SwingKind) => boolean;
const smashes = new Set<Smash>();

/** BugsView registers how a pipe blow reaches its bugs; returns the function that takes it away. */
export const onSmash = (fn: Smash) => (smashes.add(fn), () => void smashes.delete(fn));

/** A pipe blow that has reached its contact. */
export const smashBugs: Smash = (from, kind) => [...smashes].map((fn) => fn(from, kind)).some(Boolean);

/** For the HUD: how many bugs are awake and chasing, so it can show that something is coming. */
export const useBugs = create<{ hunting: number }>(() => ({ hunting: 0 }));
