/**
 * The village's dressing: the small, purely visual detail that makes it look old and left behind. Quoins and proud stones,
 * slipped slates, gutters, boarded openings, a wrecked fence, weeds, ivy, rubble, and the dark contact under things.
 *
 * Nothing here collides, is saved, can be broken or can be used, so it must never look as if it should: whatever is
 * tall enough to walk into stands where the player cannot (within a player's radius of a wall, or outside the bounds), and
 * whatever lies in the open is ankle-high or a plant. tests/unit/dressing.test.ts holds it to that.
 *
 * Seeded, so every visit and every screenshot is the same. Pure data; VillageDressing.tsx draws it.
 */
import type { Quality } from '../../core/quality';
import { breakable } from './breakables';
import { FINDS, spotOf } from './finds';
import { SPOTS } from './interactables';
import { BOUNDS, BUILDINGS, CAR, FOUNTAIN, GATE, LAMPS, SPAWN, type Building } from './level01.config';
import { photographSpot } from './photograph';
import { PIPE_SPOT } from './pipeSpot';
import { footprint, propKey, PROPS } from './props';
import { REAR_GATE, STRUCTURES, toWorld } from './structures';

export type DressingKind = 'stone' | 'slate' | 'plank' | 'log' | 'iron' | 'wheel' | 'grass' | 'ivy' | 'shadow';

export interface Dressing {
  kind: DressingKind;
  x: number;
  y: number;
  z: number;
  /** Radians, applied yaw, then pitch, then roll. */
  yaw: number;
  pitch: number;
  roll: number;
  /** Size in metres along its own axes. */
  size: readonly [number, number, number];
  /** Multiplies the material's colour. */
  tint: readonly [number, number, number];
  variant: number;
  /** For a shadow under something that can be broken: that prop's key, so it goes when the prop does. */
  under?: string;
}

/** Share of the scattered detail drawn on each tier. What shapes the buildings is always drawn. */
export const DENSITY: Record<Quality, number> = { high: 1, medium: 0.6, low: 0.25 };

/** How far from a wall something solid may stand and still be out of the player's reach (their radius is 0.35). */
export const HUG = 0.32;
/** The tallest a loose, hard thing may be where the player walks. */
export const ANKLE = 0.13;
export const VARIANTS = 4;

type Side = 'front' | 'back' | 'left' | 'right';
const SIDES: Side[] = ['front', 'back', 'left', 'right'];
const SIDE_YAW: Record<Side, number> = { front: 0, right: Math.PI / 2, back: Math.PI, left: -Math.PI / 2 };

function randoms(start: number) {
  let seed = start;
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

/** Smooth 0..1 noise over the ground, so growth comes in clumps and not in an even sprinkle. */
export function clump(x: number, z: number, scale = 3.2) {
  const hash = (i: number, j: number) => {
    const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const [u, v] = [x / scale, z / scale];
  const [i, j] = [Math.floor(u), Math.floor(v)];
  const [f, g] = [u - i, v - j].map((t) => t * t * (3 - 2 * t));
  return (hash(i, j) * (1 - f) + hash(i + 1, j) * f) * (1 - g) + (hash(i, j + 1) * (1 - f) + hash(i + 1, j + 1) * f) * g;
}

/** Half the length of a wall, and how far its face is from the building's middle. */
const wallOf = (b: Building, side: Side) =>
  side === 'front' || side === 'back' ? { half: b.width / 2, face: b.depth / 2 } : { half: b.depth / 2, face: b.width / 2 };

/** A point on an outside wall: `u` to the viewer's right, `out` metres away from its face. */
function onWall(b: Building, side: Side, u: number, out: number) {
  const { face } = wallOf(b, side);
  const p = toWorld({ x: 0, z: 0, rotation: SIDE_YAW[side] }, u, face + out);
  return { ...toWorld(b, p.x, p.z), yaw: b.rotation + SIDE_YAW[side] };
}

const storeyOf = (b: Building) => (b.kind === 'house' ? Math.min(3, b.height * 0.56) : b.kind === 'garage' ? 2.8 : b.height);

/** Doors and windows at ground level, as [middle, half width, from, to]; nothing may cover them by accident. */
export function openings(b: Building, side: Side): [number, number, number, number][] {
  const { half } = wallOf(b, side);
  const window = (u: number): [number, number, number, number] => [u, 0.62, 0.85, 2.35];
  if (b.kind === 'church') return side === 'back' ? [] : [[0, half, 0, b.height]];
  if (b.kind === 'garage') return side === 'front' ? [[0, 3.6, 0, 3.1]] : side === 'back' ? [] : [window(0)];
  if (side === 'front') return [[0, 1.15, 0, 2.7], window(-b.width / 3.2), window(b.width / 3.2)];
  if (side === 'back') return [window(-b.width / 4)];
  return side === 'left' ? [window(0)] : [];
}
const clearOf = (b: Building, side: Side, u: number, y: number, halfW: number, halfH: number) =>
  openings(b, side).every(([c, w, y0, y1]) => Math.abs(u - c) > w + halfW || y + halfH < y0 || y - halfH > y1);

/** Anything that must stay easy to see or to reach. */
const KEEP: { x: number; z: number; radius: number }[] = [
  ...[...SPOTS, PIPE_SPOT, ...FINDS.map(spotOf)].map(({ x, z }) => ({ x, z, radius: 1.1 })),
  { ...SPAWN, radius: 0.9 },
];
const PHOTO = photographSpot();

/** Distance from a point to the line of sight between where the player starts and the photograph (carried a little past it). */
export function fromSightline(x: number, z: number) {
  const [dx, dz] = [PHOTO.x - SPAWN.x, PHOTO.z - SPAWN.z];
  const t = Math.min(1.08, Math.max(0, ((x - SPAWN.x) * dx + (z - SPAWN.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - SPAWN.x - dx * t, z - SPAWN.z - dz * t);
}
const kept = (x: number, z: number) => KEEP.some((k) => Math.hypot(x - k.x, z - k.z) < k.radius) || fromSightline(x, z) < 0.75;

/** Inside a building (or within `margin` of its walls), the fountain or the car. */
function occupied(x: number, z: number, margin = 0) {
  const inside = (b: { x: number; z: number; rotation: number }, hw: number, hd: number) => {
    const [cos, sin] = [Math.cos(b.rotation), Math.sin(b.rotation)];
    const [dx, dz] = [x - b.x, z - b.z];
    return Math.abs(dx * cos - dz * sin) < hw + margin && Math.abs(dx * sin + dz * cos) < hd + margin;
  };
  return (
    BUILDINGS.some((b) => inside(b, b.width / 2, b.depth / 2)) ||
    inside(CAR, CAR.width / 2, CAR.depth / 2) ||
    Math.hypot(x - FOUNTAIN.x, z - FOUNTAIN.z) < FOUNTAIN.radius + margin
  );
}

/** Where the cobbles have gone and mud shows. Off the photograph's sightline; seen on the way in. */
export const MUD: { x: number; z: number; radius: number }[] = [
  { x: -21.6, z: -1.6, radius: 1.5 },
  { x: -24.2, z: -7.4, radius: 1.9 },
  { x: -17.2, z: -5.4, radius: 1.3 },
  { x: -19.8, z: 3.9, radius: 1.1 },
  { x: -13.4, z: 0.2, radius: 1.6 },
  { x: -6.8, z: -3.2, radius: 1.2 },
  { x: -27.6, z: 12.4, radius: 1.7 },
  { x: 6.4, z: 6.2, radius: 1.6 },
  { x: 14.6, z: 3.1, radius: 1.8 },
  { x: 4.6, z: -13.6, radius: 1.5 },
];

function build(): { fixed: Dressing[]; scatter: Dressing[] } {
  const fixed: Dressing[] = [];
  const scatter: Dressing[] = [];
  const r = randoms(1217);
  const span = (a: number, b: number) => a + (b - a) * r();
  const grey = (a = 0.62, b = 1.05): [number, number, number] => {
    const s = span(a, b);
    return [s * span(0.95, 1.03), s, s * span(0.95, 1.05)];
  };
  /** Stone low on a wall is damp: darker, and a little green. */
  const damp = (): [number, number, number] => {
    const s = span(0.42, 0.8);
    return [s * 0.86, s, s * 0.8];
  };
  const put = (list: Dressing[], kind: DressingKind, at: { x: number; y: number; z: number; yaw: number }, size: Dressing['size'], extra: Partial<Dressing> = {}) =>
    void list.push({ kind, pitch: 0, roll: 0, tint: grey(), variant: Math.floor(r() * VARIANTS), ...at, size, ...extra });

  for (const b of BUILDINGS) {
    const storey = storeyOf(b);
    const house = b.kind === 'house';

    if (b.kind !== 'church') {
      // Quoins: long and short stones up each corner of the base, a few of them lost.
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          let y = 0;
          for (let i = 0; y < storey - 0.2; i++) {
            const h = Math.min(span(0.24, 0.38), storey - 0.12 - y);
            const [w, d] = i % 2 ? [span(0.42, 0.56), span(0.24, 0.32)] : [span(0.24, 0.32), span(0.42, 0.56)];
            const proud = span(0.02, 0.045);
            if (h > 0.12 && r() > 0.1) {
              const at = toWorld(b, sx * (b.width / 2 + proud - w / 2), sz * (b.depth / 2 + proud - d / 2));
              put(fixed, 'stone', { ...at, y: y + h / 2, yaw: b.rotation + span(-0.02, 0.02) }, [w, h - 0.02, d], { tint: y < 0.5 ? damp() : grey() });
            }
            y += h;
          }
        }
      }

      for (const side of SIDES) {
        const { half } = wallOf(b, side);
        // Stones standing proud of the rubble wall.
        for (let i = 0; i < half * 4; i++) {
          const [u, y, w, h] = [span(-half + 0.7, half - 0.7), span(0.2, storey - 0.35), span(0.24, 0.55), span(0.14, 0.26)];
          if (!clearOf(b, side, u, y, w / 2, h / 2)) continue;
          put(fixed, 'stone', { ...onWall(b, side, u, span(-0.05, -0.02)), y }, [w, h, 0.15], { roll: span(-0.04, 0.04), tint: y < 0.7 ? damp() : grey(0.6, 1) });
        }
      }

      // Slates: a broken edge along the eaves, a ridge with gaps, and slipped ones on the slope.
      const jetty = house ? 0.24 : 0;
      const [w, d] = [b.width + jetty, b.depth + jetty];
      const rise = house ? Math.min(b.width, b.depth) * 0.42 : 2;
      const slope = Math.atan2(rise, w / 2);
      const [eaveX, endZ] = [w / 2 + 0.45, d / 2 + 0.35];
      const onRoof = (sign: number, x: number, z: number, lift: number) => ({
        ...toWorld(b, sign * (x + Math.sin(slope) * lift), z),
        y: b.height + rise - (x * rise) / (w / 2) + Math.cos(slope) * lift,
        yaw: b.rotation,
      });
      for (const sign of [-1, 1]) {
        for (let z = -endZ + 0.15; z < endZ; z += 0.29) {
          if (r() < 0.13) continue;
          put(fixed, 'slate', onRoof(sign, eaveX - 0.12 + span(-0.03, 0.1), z, 0.02), [span(0.34, 0.44), 0.025, 0.27], {
            roll: -sign * (slope + span(-0.05, 0.1)),
            tint: grey(0.55, 1.05),
          });
        }
        for (let i = 0; i < 18; i++) {
          put(fixed, 'slate', onRoof(sign, span(0.4, eaveX - 0.5), span(-endZ + 0.3, endZ - 0.3), 0.035), [0.36, 0.022, 0.27], {
            roll: -sign * (slope + span(0.01, 0.07)),
            yaw: b.rotation + (r() < 0.25 ? span(-0.5, 0.5) : span(-0.06, 0.06)),
            tint: grey(0.75, 1.2),
          });
        }
        // Boards nailed over a hole.
        const [hx, hz] = [span(1, eaveX - 1.4), span(-endZ + 1.3, endZ - 1.3)];
        for (let i = 0; i < 4; i++) {
          put(fixed, 'plank', onRoof(sign, hx + i * 0.2, hz + span(-0.12, 0.12), 0.05 + (i % 2) * 0.02), [0.17, 0.03, span(1, 1.5)], {
            roll: -sign * slope,
            tint: grey(0.45, 0.8),
          });
        }
      }
      for (let z = -endZ + 0.2; z < endZ; z += 0.4) {
        if (r() < 0.16) continue;
        put(fixed, 'stone', { ...toWorld(b, 0, z), y: b.height + rise + 0.02, yaw: b.rotation + span(-0.06, 0.06) }, [0.24, 0.13, 0.37], {
          roll: span(-0.08, 0.08),
          pitch: span(-0.05, 0.05),
          tint: grey(0.6, 0.95),
        });
      }

      // Rafter ends under the eaves, a gutter that has dropped at one end, and its downpipe.
      const low = b.height - (0.45 * rise) / (w / 2);
      for (const sign of [-1, 1]) {
        for (let z = -d / 2 + 0.3; z < d / 2; z += 0.62) {
          put(fixed, 'plank', { ...toWorld(b, sign * (w / 2 + 0.17), z), y: low + 0.09, yaw: b.rotation }, [0.46, 0.1, 0.08], { roll: -sign * slope, tint: grey(0.45, 0.7) });
        }
        const drop = span(0.02, 0.045);
        put(fixed, 'iron', { ...toWorld(b, sign * (eaveX + 0.05), 0), y: low - 0.05, yaw: b.rotation }, [0.1, endZ * 2 - 0.2, 0.1], { pitch: Math.PI / 2 + sign * drop });
        const end = b.id === 'garage' ? -1 : sign;
        const pipe = toWorld(b, sign * (b.width / 2 + 0.2), end * (b.depth / 2 - 0.35));
        put(fixed, 'iron', { ...pipe, y: (low - 0.25) / 2 + 0.2, yaw: b.rotation }, [0.09, low - 0.25, 0.09], { roll: span(-0.008, 0.008) });
        for (const y of [0.9, 2.3]) put(fixed, 'iron', { ...pipe, y, yaw: b.rotation }, [0.13, 0.05, 0.13]);
      }
    }

    // Fallen stone and slate at the foot of the walls, in heaps rather than a line.
    for (const side of SIDES) {
      const { half } = wallOf(b, side);
      if (b.kind === 'church' && side === 'front') continue;
      for (let i = 0; i < half * 13; i++) {
        const u = span(-half, half);
        const out = span(0.02, 0.3);
        const at = onWall(b, side, u, out);
        const heap = clump(at.x, at.z, 1.7);
        if (heap < 0.42 || kept(at.x, at.z)) continue;
        const door = openings(b, side).some(([c, w, y0]) => y0 === 0 && b.kind !== 'church' && Math.abs(u - c) < w + 0.2);
        if (door) continue;
        const s = span(0.05, 0.09) + (heap - 0.42) * span(0.05, 0.28);
        if (r() < 0.25) put(scatter, 'slate', { ...at, y: 0.03, yaw: span(0, 6.28) }, [0.3, 0.02, span(0.16, 0.26)], { pitch: span(-0.12, 0.12), roll: span(-0.1, 0.1) });
        else put(scatter, 'stone', { ...at, y: s * 0.25, yaw: span(0, 6.28) }, [s * span(1, 1.7), s * 0.8, s * span(0.9, 1.2)], { roll: span(-0.2, 0.2), tint: damp() });
      }
      // Weeds along the foot.
      for (let i = 0; i < half * 11; i++) {
        const u = span(-half, half);
        const at = onWall(b, side, u, 0.04 + r() * r() * 0.55);
        const lush = clump(at.x, at.z, 2.3);
        if (lush < 0.36 || kept(at.x, at.z)) continue;
        if (openings(b, side).some(([c, w, y0]) => y0 === 0 && b.kind !== 'church' && Math.abs(u - c) < w)) continue;
        const h = span(0.16, 0.3) + (lush - 0.36) * 0.45;
        put(scatter, 'grass', { ...at, y: 0, yaw: span(0, 6.28) }, [h * span(1.1, 1.6), h, h * 1.3], { tint: grey(0.55, 1) });
      }
      // The ground darkens where it meets the wall.
      const foot = onWall(b, side, 0, 0);
      put(fixed, 'shadow', { ...foot, y: 0.022 }, [half * 2 + 0.7, 1, 1.5], { tint: [1, 1, 1], variant: 0 });
    }
  }

  // Ivy: a few stems feeling their way up from the foot of a wall, thick below and thin at the tips.
  const ivy = (id: string, side: Side, u0: number, stems: number, reach: number) => {
    const b = BUILDINGS.find((x) => x.id === id)!;
    const { half } = wallOf(b, side);
    const storey = storeyOf(b);
    for (let s = 0; s < stems; s++) {
      let u = u0 + span(-0.7, 0.7);
      let lean = span(-0.35, 0.35);
      const top = reach * span(0.5, 1);
      for (let y = 0.12; y < top; y += 0.2) {
        lean = Math.max(-0.4, Math.min(0.4, lean + span(-0.35, 0.35)));
        u = Math.max(-half + 0.15, Math.min(half - 0.15, u + lean * 0.2));
        const size = (0.62 - 0.32 * (y / top)) * span(0.8, 1.25);
        if (!clearOf(b, side, u, y, size * 0.35, size * 0.35)) continue;
        // The upper floor oversails the base, and the timbers stand off it.
        const out = (y > storey - 0.3 && b.kind === 'house' ? 0.25 : 0.07) + span(0, 0.05);
        put(fixed, 'ivy', { ...onWall(b, side, u, out), y }, [size, size, 1], { roll: span(0, 6.28), pitch: span(-0.2, 0.2), tint: grey(0.55, 1.05) });
      }
    }
  };
  ivy('house-c', 'right', -2.6, 9, 4.4);
  ivy('house-a', 'left', 2.9, 9, 5);
  ivy('house-a', 'front', -3.9, 5, 3.4);
  ivy('house-south', 'right', 2.4, 7, 4.6);
  ivy('house-b', 'front', 3.4, 5, 3.6);
  ivy('garage', 'right', -3, 6, 3.2);

  // Boarded openings. Never House C's front windows (a light appears there) nor any lit one.
  const board = (id: string, side: Side, u: number, y: number, width: number, count: number, gap: number) => {
    const b = BUILDINGS.find((x) => x.id === id)!;
    for (let i = 0; i < count; i++) {
      const lost = r() < 0.12;
      put(fixed, 'plank', { ...onWall(b, side, u + span(-0.04, 0.04), 0.13 + (i % 2) * 0.012), y: y + i * gap + span(-0.03, 0.03) }, [width * span(0.92, 1.1), span(0.13, 0.18), 0.03], {
        roll: lost ? span(0.35, 0.6) : span(-0.09, 0.09),
        tint: grey(0.5, 0.95),
      });
    }
  };
  board('house-c', 'front', 0, 0.55, 1.75, 4, 0.48);
  board('house-c', 'left', 0, 1.2, 1.25, 4, 0.27);
  board('house-c', 'back', -7 / 4, 1.2, 1.25, 4, 0.27);
  board('house-south', 'front', 0, 0.5, 1.8, 4, 0.5);
  board('house-south', 'front', -11 / 3.2, 1.2, 1.25, 4, 0.27);
  board('house-south', 'left', 0, 1.2, 1.25, 3, 0.36);
  board('house-a', 'left', 0, 1.2, 1.25, 4, 0.27);
  board('house-b', 'left', 0, 1.2, 1.25, 3, 0.36);
  board('garage', 'left', 0, 1.2, 1.25, 4, 0.27);

  // Shutters beside the ground-floor front windows: some hang from one hinge, some have gone.
  for (const b of BUILDINGS.filter((x) => x.kind === 'house')) {
    for (const c of [-b.width / 3.2, b.width / 3.2]) {
      for (const s of [-1, 1]) {
        const fate = r();
        if (fate < 0.22) continue;
        const roll = fate < 0.45 ? s * span(0.1, 0.2) : span(-0.015, 0.015);
        for (const k of [-1, 0, 1]) {
          const u = c + s * 0.76 + k * 0.135;
          if (Math.abs(u) < 0.95 || Math.abs(u) > b.width / 2 - 0.02) continue;
          put(fixed, 'plank', { ...onWall(b, 'front', u, 0.045), y: 1.6 - Math.abs(roll) * 0.5 + k * 0.135 * Math.sin(roll) }, [1.16, 0.128, 0.03], { roll: Math.PI / 2 + roll, tint: grey(0.38, 0.55) });
        }
      }
    }
  }

  // Things left leaning on walls: a ladder, cart wheels, loose boards. All within a player's radius of the wall.
  const lean = (id: string, side: Side, u: number, length: number, kind: 'plank' | 'wheel', size: Dressing['size']) => {
    const b = BUILDINGS.find((x) => x.id === id)!;
    const out = 0.27;
    const tilt = Math.asin(Math.min(1, (out - 0.05) / length));
    put(fixed, kind, { ...onWall(b, side, u, out / 2 + 0.03), y: (Math.cos(tilt) * length) / 2 }, size, { pitch: -tilt, roll: kind === 'plank' ? Math.PI / 2 + span(-0.07, 0.07) : span(0, 1), tint: grey(0.5, 0.85) });
  };
  for (const [id, side, u] of [['house-c', 'right', 0.3], ['house-south', 'front', 1.6], ['garage', 'right', 2.9], ['house-a', 'right', -2.6]] as const) {
    for (let i = 0; i < 3; i++) {
      const length = span(1.5, 2.3);
      lean(id, side, u + i * 0.25 + span(-0.03, 0.03), length, 'plank', [length, 0.17, 0.03]);
    }
  }
  lean('house-c', 'right', 1.9, 1.1, 'wheel', [1.1, 1.1, 1]);
  lean('house-a', 'front', 3.95, 0.95, 'wheel', [0.95, 0.95, 1]);
  lean('house-south', 'right', -1.6, 1.1, 'wheel', [1.1, 1.1, 1]);

  {
    // The ladder: two rails, rungs with one missing, against House A's side.
    const b = BUILDINGS.find((x) => x.id === 'house-a')!;
    const [length, out] = [2.75, 0.3];
    const tilt = Math.asin((out - 0.06) / length);
    const rail = (u: number, along: number, size: Dressing['size'], roll: number) =>
      put(fixed, 'plank', { ...onWall(b, 'left', -2.1 + u, out - Math.sin(tilt) * along), y: Math.cos(tilt) * along }, size, { pitch: -tilt, roll, tint: grey(0.55, 0.7) });
    for (const u of [-0.2, 0.2]) rail(u, length / 2, [length, 0.07, 0.045], Math.PI / 2);
    for (let i = 1; i < 9; i++) if (i !== 5) rail(0, i * 0.3, [0.42, 0.04, 0.035], i === 6 ? 0.22 : 0);
  }

  {
    // Firewood stacked along House C's side, never fetched in.
    const b = BUILDINGS.find((x) => x.id === 'house-c')!;
    for (let row = 0; row < 5; row++) {
      for (let i = 0; i < 13 - row * 2; i++) {
        if (row === 4 && r() < 0.4) continue;
        const radius = span(0.055, 0.075);
        put(fixed, 'log', { ...onWall(b, 'right', -1.5 + row * 0.07 + i * 0.145 - 0.55, 0.16 + span(-0.015, 0.01)), y: 0.07 + row * 0.125 }, [radius * 2, 0.28, radius * 2], {
          pitch: Math.PI / 2,
          tint: grey(0.55, 1.25),
        });
      }
    }
  }

  // The fence round the village, just outside the bounds, and long past keeping anything in or out.
  const fence = (x0: number, z0: number, x1: number, z1: number) => {
    const length = Math.hypot(x1 - x0, z1 - z0);
    const yaw = Math.atan2(-(z1 - z0), x1 - x0);
    const count = Math.round(length / 1.9);
    for (let i = 0; i <= count; i++) {
      const [x, z] = [x0 + ((x1 - x0) * i) / count, z0 + ((z1 - z0) * i) / count];
      const snapped = r() < 0.14;
      const h = snapped ? span(0.3, 0.6) : span(1.15, 1.4);
      put(fixed, 'plank', { x, y: h / 2 - 0.04, z, yaw: yaw + span(-0.15, 0.15) }, [h, 0.12, 0.11], { roll: Math.PI / 2 + span(-0.1, 0.1), pitch: span(-0.09, 0.09), tint: grey(0.4, 0.7) });
      if (i === count) continue;
      const step = length / count;
      for (const y of [0.45, 0.92]) {
        const fate = r();
        if (fate < 0.2) continue;
        // A fallen rail rests one end on the ground.
        const fallen = fate < 0.36;
        const drop = fallen ? Math.asin((y - 0.06) / step) : span(-0.03, 0.03);
        put(fixed, 'plank', { x: x + (Math.cos(yaw) * step) / 2, y: fallen ? y / 2 + 0.03 : y, z: z - (Math.sin(yaw) * step) / 2, yaw }, [step * 1.04, 0.11, 0.04], { roll: fallen && r() < 0.5 ? -drop : drop, tint: grey(0.4, 0.75) });
      }
    }
  };
  const [w, e, n, s] = [BOUNDS.minX - 0.75, BOUNDS.maxX + 0.75, BOUNDS.minZ - 0.75, BOUNDS.maxZ + 0.75];
  fence(w, -10.6, w, n);
  fence(w, n, REAR_GATE.x - 7.6, n);
  fence(w, 18.6, w, s);
  fence(w, s, e, s);
  fence(e, s, e, REAR_GATE.z + 0.8);

  // The open ground: mud where the cobbles have gone, ringed with the stones that came out, and weeds.
  for (const m of MUD) {
    for (let i = 0; i < 26; i++) {
      const [a, d] = [span(0, 6.283), m.radius * span(0.75, 1.35)];
      const at = { x: m.x + Math.cos(a) * d, z: m.z + Math.sin(a) * d };
      if (occupied(at.x, at.z, 0.2) || kept(at.x, at.z)) continue;
      const size = span(0.09, 0.2);
      if (i % 2) put(scatter, 'stone', { ...at, y: size * 0.1, yaw: span(0, 6.28) }, [size * 1.35, size * 0.5, size], { roll: span(-0.18, 0.18), pitch: span(-0.18, 0.18), tint: grey(0.45, 0.85) });
      else put(scatter, 'grass', { ...at, y: 0, yaw: span(0, 6.28) }, [size * 2, size * 1.5, size * 2], { tint: grey(0.5, 0.95) });
    }
  }
  for (let i = 0; i < 1500; i++) {
    const [cx, cz] = [span(BOUNDS.minX - 3, BOUNDS.maxX + 3), span(BOUNDS.minZ - 3, BOUNDS.maxZ + 3)];
    // Thick at the edge of the village; further in, only where the noise is high, so it reads as patches of growth.
    const edge = Math.min(cx - BOUNDS.minX, BOUNDS.maxX - cx, cz - BOUNDS.minZ, BOUNDS.maxZ - cz);
    const lush = clump(cx, cz, 4.5);
    const wild = Math.max(0, 1 - Math.max(0, edge) / 6);
    if (r() > wild * 0.85 + Math.max(0, lush - 0.66) * 1.6) continue;
    // A clump: tall in the middle, dying down to its edge.
    const count = 4 + Math.floor(r() * 5);
    for (let k = 0; k < count; k++) {
      const [a, d] = [span(0, 6.283), Math.sqrt(r()) * 0.55];
      const [x, z] = [cx + Math.cos(a) * d, cz + Math.sin(a) * d];
      if (occupied(x, z, 0.1) || kept(x, z)) continue;
      const h = (span(0.1, 0.17) + wild * span(0.08, 0.3)) * (1.15 - d);
      put(scatter, 'grass', { x, y: 0, z, yaw: span(0, 6.28) }, [h * span(1.3, 2.1), h, h * 1.7], { tint: grey(0.6, 1.05) });
    }
  }
  // Round the feet of the street lamps, the gate walls and the fountain.
  const tuft = (x: number, z: number, h: number) => {
    if (!kept(x, z)) put(scatter, 'grass', { x, y: 0, z, yaw: span(0, 6.28) }, [h * 1.4, h, h * 1.4], { tint: grey(0.55, 1) });
  };
  for (const [x, z] of LAMPS) for (let i = 0; i < 7; i++) tuft(x + span(-0.28, 0.28), z + span(-0.28, 0.28), span(0.1, 0.24));
  for (let i = 0; i < 40; i++) {
    const a = span(0, 6.283);
    tuft(FOUNTAIN.x + Math.cos(a) * (FOUNTAIN.radius + span(0.14, 0.3)), FOUNTAIN.z + Math.sin(a) * (FOUNTAIN.radius + span(0.14, 0.3)), span(0.1, 0.3));
  }
  const inner = GATE.x + GATE.thickness / 2;
  for (const wall of GATE.walls) {
    for (let i = 0; i < 70; i++) tuft(inner + r() * r() * 0.8, wall.z + span(-wall.depth / 2, wall.depth / 2), span(0.15, 0.45));
    for (let i = 0; i < 34; i++) {
      const [z, size] = [wall.z + span(-wall.depth / 2, wall.depth / 2), span(0.08, 0.24)];
      const x = inner + span(0.04, 0.26);
      if (clump(x, z, 1.7) > 0.4) put(scatter, 'stone', { x, y: size * 0.25, z, yaw: span(0, 6.28) }, [size * 1.4, size * 0.8, size], { roll: span(-0.2, 0.2), tint: damp() });
    }
  }

  // Splintered boards on the ground by the barricades.
  for (const p of PROPS.filter((q) => q.model === 'PROP_Barricade')) {
    for (let i = 0; i < 5; i++) {
      const at = { x: p.x + span(-1.5, 1.5), z: p.z + span(-1, 1) };
      if (!occupied(at.x, at.z, 0.3) && !kept(at.x, at.z)) put(scatter, 'plank', { ...at, y: 0.025, yaw: span(0, 6.28) }, [span(0.35, 1), span(0.025, 0.035), span(0.07, 0.13)], { tint: grey(0.45, 0.8) });
    }
  }

  // Contact shadows. Nothing in the village casts a real one, and without them things seem to hover.
  for (const p of PROPS) {
    if (p.y !== 0 || p.tag || !p.solid || p.model === 'PROP_GateRear') continue;
    const f = footprint(p);
    put(fixed, 'shadow', { x: f.x, y: 0.024, z: f.z, yaw: f.rotation }, [f.width * 1.6 + 0.15, 1, f.depth * 1.6 + 0.15], {
      tint: [1, 1, 1],
      variant: 0,
      ...(breakable(p) && { under: propKey(p) }),
    });
  }
  for (const [x, z] of LAMPS) put(fixed, 'shadow', { x, y: 0.024, z, yaw: 0 }, [0.75, 1, 0.75], { tint: [1, 1, 1], variant: 0 });
  put(fixed, 'shadow', { x: CAR.x, y: 0.024, z: CAR.z, yaw: CAR.rotation }, [CAR.width * 1.5, 1, CAR.depth * 1.3], { tint: [1, 1, 1], variant: 0 });
  put(fixed, 'shadow', { x: FOUNTAIN.x, y: 0.024, z: FOUNTAIN.z, yaw: 0 }, [FOUNTAIN.radius * 2.8, 1, FOUNTAIN.radius * 2.8], { tint: [1, 1, 1], variant: 0 });
  const gate = STRUCTURES.find((x) => x.id === 'gate-west')!;
  for (const box of gate.boxes.filter((x) => x.solid)) put(fixed, 'shadow', { ...toWorld(gate, box.x, box.z), y: 0.024, yaw: 0 }, [box.w * 1.9, 1, box.d * 1.12], { tint: [1, 1, 1], variant: 0 });

  return { fixed, scatter };
}

let built: ReturnType<typeof build> | null = null;

/** Everything to draw on a tier. The scattered part is thinned evenly, so a lower tier is a subset of a higher one. */
export function dressing(quality: Quality): Dressing[] {
  built ??= build();
  const keep = randoms(77);
  return [...built.fixed, ...built.scatter.filter(() => keep() < DENSITY[quality])];
}
