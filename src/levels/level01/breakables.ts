/**
 * What in the village can be broken. An allow-list: only these models, and never anything the story or a find
 * stands on or near. Broken things are remembered here for the run; nothing in the story reads any of it.
 */
import { create } from 'zustand';
import type { BreakableKind } from '../../core/combat/breakable';
import type { Shape } from '../../core/combat/hitscan';
import type { ModelId } from '../../core/assets';
import { FINDS, spotOf } from './finds';
import { SPOTS } from './interactables';
import { PIPE_SPOT } from './pipeSpot';
import { footprint, propKey, PROPS, type Placed } from './props';

/** The only models that can break, and what each is. */
export const BREAKABLE_MODELS: Partial<Record<ModelId, BreakableKind>> = {
  PROP_CrateA: 'crate',
  PROP_CrateB: 'crate',
  PROP_Barrel: 'barrel',
  PROP_Frame: 'glass',
  PROP_Barricade: 'barricade',
  PROP_Bottle: 'glass',
  PROP_Jar: 'glass',
};

/** Smallest side of a target, so a bottle can be hit at all. */
const MIN_TARGET = 0.16;

/** How tall each is, for where a bullet can hit it. */
const HEIGHT: Partial<Record<ModelId, number>> = { PROP_Barrel: 1.0, PROP_Frame: 0.5, PROP_Barricade: 1.4, PROP_Bottle: 0.3, PROP_Jar: 0.18 };

/** How near (metres) a breakable may be to anything the story or a find needs. */
export const KEEP_CLEAR = 1.6;

/** Everything that must never be broken, or broken near: the story's objects, the pipe, the finds. */
export const PROTECTED: readonly { x: number; z: number }[] = [...SPOTS, PIPE_SPOT, ...FINDS.map(spotOf)];

export interface Breakable {
  key: string;
  kind: BreakableKind;
  model: ModelId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
  /** Where a bullet can hit it. */
  target: Extract<Shape, { shape: 'box' }>;
}

/** Whether a placed prop may be broken. */
export function breakable(p: Placed): boolean {
  if (!BREAKABLE_MODELS[p.model]) return false;
  // The director moves tagged props; a prop standing on something else is part of that arrangement.
  if (p.tag) return false;
  if (p.model !== 'PROP_Frame' && p.y !== 0) return false;
  return !PROTECTED.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < KEEP_CLEAR);
}

export const BREAKABLES: readonly Breakable[] = PROPS.filter(breakable).map((p) => {
  const f = footprint(p);
  return {
    key: propKey(p),
    kind: BREAKABLE_MODELS[p.model]!,
    model: p.model,
    x: p.x,
    y: p.y,
    z: p.z,
    yaw: p.yaw,
    scale: p.scale,
    target: { shape: 'box', x: f.x, z: f.z, width: Math.max(f.width, MIN_TARGET), depth: Math.max(f.depth, MIN_TARGET), rotation: f.rotation, y0: p.y, y1: p.y + (HEIGHT[p.model] ?? 0.9) },
  };
});

/** Keys of what has been broken this run. */
export const useBroken = create<{ keys: ReadonlySet<string>; add: (key: string) => void; clear: () => void }>((set, get) => ({
  keys: new Set<string>(),
  add: (key) => !get().keys.has(key) && set({ keys: new Set([...get().keys, key]) }),
  clear: () => get().keys.size > 0 && set({ keys: new Set() }),
}));
