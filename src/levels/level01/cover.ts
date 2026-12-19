/**
 * Solid props stop bullets, up to their own height. Broken ones do not. Whatever can be broken is not listed here: it is
 * a target of its own with the same footprint, and as cover it would stop every bullet meant to break it.
 */
import type { Target } from '../../core/combat/hitscan';
import { BREAKABLES, useBroken } from './breakables';
import { footprint, modelBounds, propKey, PROPS } from './props';

const BREAKABLE_KEYS = new Set(BREAKABLES.map((b) => b.key));

export const ALL: (Target & { key: string })[] = PROPS.filter((p) => p.solid && p.model !== 'PROP_GateRear' && !BREAKABLE_KEYS.has(propKey(p))).map((p) => {
  const f = footprint(p);
  return {
    id: `cover:${propKey(p)}`,
    key: propKey(p),
    shape: 'box' as const,
    x: f.x,
    z: f.z,
    width: f.width,
    depth: f.depth,
    rotation: f.rotation,
    y0: p.y,
    y1: p.y + modelBounds(p.model).max[1] * p.scale,
  };
});

export const COVER_PREFIX = 'cover:';

/** What stands in a bullet's way now. */
export const coverNow = (): Target[] => {
  const broken = useBroken.getState().keys;
  return ALL.filter((c) => !broken.has(c.key));
};
