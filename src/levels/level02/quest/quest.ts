/**
 * World 2's story as data and rules (Step A): what has been done, which objective is current, what can be used where,
 * and what using it does. Pure: no React, no three, tested in Node. Words are in text.ts, numbers and places here and in
 * ../harbour.config.ts.
 *
 * Objective 8 (the Undertow) is done when all six stolen lamps have been taken back from it.
 */
import { groundAt } from '../../../core/terrain';
import { GUIDE, LAMP_OPENING, LEVEL, SHELVES, SURFACES, TOWER, type ShelfId } from '../harbour.config';
import { KINDLE } from '../choir/choir.config';
import { STREET } from '../choir/street.config';
import { BOAT, MOORING } from '../boat/boat.config';
import { UNDERTOW } from '../undertow/undertow.config';
import { BOAT_LINES, LINES, OBJECTIVES, PROMPTS, type BottleId, type CardId } from './text';

export type ValveId = 'air' | 'feed' | 'vaporiser';
/** The order the lamp is lit in (blueprint P3): air, then the paraffin feed, then the vaporiser, then the match. */
export const SEQUENCE: readonly ValveId[] = ['air', 'feed', 'vaporiser'];

export interface Quest {
  bottles: BottleId[];
  lantern: boolean;
  office: boolean;
  beacon: boolean;
  paraffin: boolean;
  cottage: boolean;
  /** Valves opened so far in the lamp room, in order. */
  valves: ValveId[];
  lamp: boolean;
  /** Lamps taken back from the Undertow. */
  taken: number;
  fragment: boolean;
  /** Shelves searched (a bandage each), and how many bandages have been used. */
  shelves: ShelfId[];
  healsUsed: number;
  /** Who has been freed in the harbour (choir/street.config.ts). */
  freed: string[];
  /** The lifeboat is his, and it has taken him to the island. */
  boat: boolean;
  sailed: boolean;
  /** The last message is read: the ending plays. */
  ended: boolean;
}

export const newQuest = (): Quest => ({
  bottles: [],
  lantern: false,
  office: false,
  beacon: false,
  paraffin: false,
  cottage: false,
  valves: [],
  lamp: false,
  taken: 0,
  fragment: false,
  shelves: [],
  healsUsed: 0,
  freed: [],
  boat: false,
  sailed: false,
  ended: false,
});

/** Bandages in the bag. */
export const bandages = (q: Quest) => q.shelves.length - q.healsUsed;

/** Points in hand: for everyone freed, less what has been spent. */
export const pointsOf = (q: Quest) => q.freed.length * STREET.points - (q.boat ? BOAT.price : 0);

/** The Undertow has nothing left. */
export const faced = (q: Quest) => q.taken >= UNDERTOW.lamps;

/** Index into OBJECTIVES of what is asked of the player now, or null when nothing is. */
export function objectiveIndex(q: Quest): number | null {
  if (!q.bottles.includes('b1')) return 0;
  if (!q.lantern) return 1;
  if (!q.office) return 2;
  if (!q.beacon) return 3;
  if (!q.paraffin) return 4;
  if (!q.cottage) return 5;
  if (!q.lamp) return 6;
  if (!faced(q)) return 7;
  if (!q.fragment) return 8;
  return null;
}

/** For the list of all nine: done, current or to do. */
export function objectiveStates(q: Quest): ('done' | 'now' | 'todo')[] {
  const now = objectiveIndex(q);
  const done = [q.bottles.includes('b1'), q.lantern, q.office, q.beacon, q.paraffin, q.cottage, q.lamp, faced(q), q.fragment];
  return OBJECTIVES.map((_, i) => (done[i] ? 'done' : i === now ? 'now' : 'todo'));
}

export const objectiveLine = (q: Quest): string | null => {
  const i = objectiveIndex(q);
  return i === null ? null : OBJECTIVES[i];
};

export type SpotId =
  | 'b1' | 'b2' | 'b3' | 'b4'
  | 'lantern' | 'page' | 'beacon' | 'wheel' | 'paraffin'
  | 'air' | 'feed' | 'vaporiser' | 'plate' | 'match' | 'fragment' | 'take' | 'set'
  | 'boat'
  | ShelfId;

export interface Spot {
  id: SpotId;
  x: number;
  z: number;
  /** The height of the floor there: a spot is out of reach from another floor. */
  level: number;
  /** Metres. */
  reach: number;
  prompt: string;
  /** Seconds the use key is held; 0 for a press. */
  hold: number;
}

/** Looked for from the cliff top down: from any lower, what lies on the cliff road is found on the sea floor under it. */
const floorAt = (x: number, z: number, top: number = LEVEL.cliff) => groundAt(SURFACES, x, z, top) ?? 0;
const at = (id: SpotId, x: number, z: number, prompt: string, extra: Partial<Pick<Spot, 'reach' | 'hold' | 'level'>> = {}): Spot => ({
  id,
  x,
  z,
  level: extra.level ?? floorAt(x, z),
  reach: extra.reach ?? 2,
  prompt,
  hold: extra.hold ?? 0,
});

/** Round the lamp room, from where the floor begins (the stair arrives at its other end). */
const AROUND = LAMP_OPENING.from + LAMP_OPENING.width;
const onFloor = (angle: number, r = 2.1) => ({ x: TOWER.x + r * Math.sin(AROUND + angle), z: TOWER.z + r * Math.cos(AROUND + angle) });
const lampRoom = { level: TOWER.lampRoom };

export const SPOTS: readonly Spot[] = [
  at('b1', 1.2, 28, PROMPTS.bottle, { reach: 2.6 }),
  at('lantern', 27.2, -9, PROMPTS.lantern),
  at('b2', 27.4, -11.6, PROMPTS.bottle),
  at('page', 9.2, -6.5, PROMPTS.page),
  at('beacon', 6, -32, PROMPTS.beacon, { reach: 2.6, hold: KINDLE.seconds }),
  at('wheel', -25, -12.7, PROMPTS.wheel, { reach: 1.8, hold: 4 }),
  at('paraffin', -16, -11, PROMPTS.paraffin, { reach: 1.9, level: LEVEL.pool }),
  at('boat', MOORING.x, MOORING.z + 0.9, PROMPTS.boat, { reach: 2.4 }),
  at('b3', 2.6, -91.8, PROMPTS.bottle, { reach: 2.4 }),
  at('air', onFloor(0.5).x, onFloor(0.5).z, PROMPTS.air, { reach: 0.9, ...lampRoom }),
  at('feed', onFloor(1.15).x, onFloor(1.15).z, PROMPTS.feed, { reach: 0.9, ...lampRoom }),
  at('vaporiser', onFloor(1.8).x, onFloor(1.8).z, PROMPTS.vaporiser, { reach: 0.9, ...lampRoom }),
  at('plate', onFloor(2.45).x, onFloor(2.45).z, PROMPTS.plate, { reach: 0.9, ...lampRoom }),
  at('b4', onFloor(3.2).x, onFloor(3.2).z, PROMPTS.bottle, { reach: 1.2, ...lampRoom }),
  at('match', TOWER.x, TOWER.z, PROMPTS.match, { reach: 1.55, ...lampRoom }),
  at('fragment', TOWER.x, TOWER.z, PROMPTS.fragment, { reach: 1.55, ...lampRoom }),
  // Used from just in front of the shelf, not from inside it.
  ...SHELVES.map((s) => at(s.id, s.x + 0.6 * Math.sin(s.yaw), s.z + 0.6 * Math.cos(s.yaw), PROMPTS.shelf, { reach: 1.5, level: s.level })),
];

/** A lamp in the Undertow's cage. It is wherever that is held (undertow/brain.ts says when), so it is not among the places above. */
const TAKE = at('take', TOWER.x, TOWER.z, PROMPTS.take, { reach: 0, hold: UNDERTOW.take });

/** And one set on a post in the yard, which is likewise the fight's own to say. */
const SET = at('set', TOWER.x, TOWER.z, PROMPTS.set, { reach: 0, hold: UNDERTOW.post.set });

export const spotOf = (id: SpotId) => (id === 'take' ? TAKE : id === 'set' ? SET : SPOTS.find((s) => s.id === id)!);

const BOTTLE_OF: Partial<Record<SpotId, BottleId>> = { b1: 'b1', b2: 'b2', b3: 'b3', b4: 'b4' };
export const isShelf = (id: SpotId): id is ShelfId => SHELVES.some((s) => s.id === id);
export const bottleAt = (id: SpotId) => BOTTLE_OF[id] ?? null;

/** What the world lets the rules know: whether the cannery floor is dry enough to take what lies on it. */
export interface Ground {
  drained: boolean;
}

/** Whether `id` can be used now. Nothing is offered that cannot be done, and the required bottles come first. */
export function available(q: Quest, id: SpotId, g: Ground): boolean {
  if (isShelf(id)) return !q.shelves.includes(id);
  switch (id) {
    case 'b1':
    case 'b2':
    case 'b3':
      return !q.bottles.includes(id);
    case 'b4':
      return q.fragment && !q.bottles.includes('b4');
    // The first message is required: the lantern is not offered until it has been read.
    case 'lantern':
      return q.bottles.includes('b1') && !q.lantern;
    case 'page':
      return true;
    case 'beacon':
      return q.lantern && !q.beacon;
    case 'wheel':
      return true;
    case 'paraffin':
      return g.drained && !q.paraffin;
    case 'air':
    case 'feed':
    case 'vaporiser':
      return q.paraffin && !q.lamp && !q.valves.includes(id);
    case 'plate':
      return q.paraffin && !q.lamp;
    case 'match':
      return q.paraffin && !q.lamp;
    case 'fragment':
      return q.lamp && faced(q) && !q.fragment;
    // From the beacon's lighting, when there is a way to pay for it.
    case 'boat':
      return q.beacon && !q.sailed;
    case 'take':
    case 'set':
      return false;
  }
}

/** The words on the prompt: the boat's change once it is his. */
export const promptOf = (q: Quest, id: SpotId) => (id === 'boat' && q.boat ? PROMPTS.sail : spotOf(id).prompt);

export interface Used {
  q: Quest;
  /** A line to show, if any. */
  notice?: string;
  /** The message, log or plate to open as a card. */
  card?: CardId;
  /** The lamp flared: a wrong order. Lights and valves start again. */
  flare?: boolean;
  /** A checkpoint to write once this is done. */
  checkpoint?: 'C2' | 'C3';
  /** He steps into the boat. */
  sails?: boolean;
}

/** What using `id` does. The wheel is not here: its effect is on the cannery's water (see questStore). */
export function useSpot(q: Quest, id: SpotId): Used {
  const bottle = bottleAt(id);
  if (bottle) return { q, card: bottle };
  if (isShelf(id)) return { q: { ...q, shelves: [...q.shelves, id] }, notice: LINES.bandageFound };
  switch (id) {
    case 'lantern':
      return { q: { ...q, lantern: true } };
    case 'page':
      return { q, card: 'page' };
    case 'beacon':
      return { q: { ...q, beacon: true } };
    case 'paraffin':
      return { q: { ...q, paraffin: true }, checkpoint: 'C3' };
    case 'plate':
      return { q, card: 'plate' };
    case 'air':
    case 'feed':
    case 'vaporiser': {
      // Each valve in its turn; any other order flares the burner and starts again.
      if (SEQUENCE[q.valves.length] !== id) return { q: { ...q, valves: [] }, flare: true };
      return { q: { ...q, valves: [...q.valves, id] } };
    }
    case 'match':
      return q.valves.length === SEQUENCE.length ? { q: { ...q, lamp: true } } : { q: { ...q, valves: [] }, flare: true };
    case 'fragment':
      return { q: { ...q, fragment: true } };
    case 'boat': {
      // Bought where it lies. It sails only with the paraffin aboard: without it there is nothing to do on the island.
      if (q.boat) return q.paraffin ? { q: { ...q, sailed: true }, sails: true } : { q, notice: BOAT_LINES.fuel };
      const have = pointsOf(q);
      if (have < BOAT.price) return { q, notice: q.paraffin ? BOAT_LINES.never(have) : BOAT_LINES.short(have) };
      return { q: { ...q, boat: true }, notice: q.paraffin ? BOAT_LINES.ready : BOAT_LINES.bought, checkpoint: q.paraffin ? 'C3' : 'C2' };
    }
    default:
      return { q };
  }
}

/** Reading a message: marks it read, and the last one ends the level. */
export function readBottle(q: Quest, id: BottleId): Quest {
  if (q.bottles.includes(id)) return q;
  const next = { ...q, bottles: [...q.bottles, id] };
  return id === 'b4' ? { ...next, ended: true } : next;
}

/** The nearest spot in reach that can be used now, or null. `ground` is the height the player's feet stand on. */
export function nearestSpot(q: Quest, g: Ground, x: number, z: number, ground: number, yaw?: number): Spot | null {
  let best: Spot | null = null;
  let bestD = Infinity;
  const cone = Math.cos((GUIDE.facing * Math.PI) / 180);
  for (const s of SPOTS) {
    if (!available(q, s.id, g) || Math.abs(ground - s.level) > 1.2) continue;
    const d = Math.hypot(s.x - x, s.z - z);
    // Something is offered only when it is in front of the player (or the player is on top of it). Without a yaw, reach alone decides.
    if (yaw !== undefined && d > GUIDE.closeEnough && (-Math.sin(yaw) * (s.x - x) - Math.cos(yaw) * (s.z - z)) / d < cone) continue;
    if (d <= s.reach && d < bestD) {
      best = s;
      bestD = d;
    }
  }
  return best;
}

/** What the HUD tells the player, `sinceProgress` seconds after the objective last changed. */
export const guide = (sinceProgress: number) => ({
  objective: sinceProgress < GUIDE.objectiveShown || sinceProgress >= GUIDE.remindAfter,
  /** Stuck for a while: the map pins what is wanted next. */
  pins: sinceProgress >= GUIDE.remindAfter,
});

/** Whether (x, z) is inside the harbourmaster's office or the keeper's cottage, for the checkpoints. */
export const OFFICE = { x0: 8, x1: 16, z0: -8, z1: 0 } as const;
export const COTTAGE = { x0: 12, x1: 20, z0: -88, z1: -80 } as const;
export const inside = (b: { x0: number; x1: number; z0: number; z1: number }, x: number, z: number) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1;

/** The tower door, shut until there is fuel to carry up. */
export const DOOR = { x: TOWER.x, z: TOWER.z + TOWER.radius - 0.15, width: 1.7, depth: 0.9 } as const;

/** The keeper's cottage's doorway, on its west side. */
export const COTTAGE_DOOR = { x: COTTAGE.x0, z: -84, width: 1.6 } as const;

/** Where a retry puts the player, one for each checkpoint: a safe place, facing into the room. */
export type CheckpointId = 'C1' | 'C2' | 'C3' | 'C4' | 'C5';
export const CHECKPOINTS: Record<CheckpointId, { x: number; z: number; yaw: number; ground: number }> = {
  C1: { x: 0, z: 40, yaw: 0, ground: LEVEL.cliff },
  C2: { x: 12, z: -3.5, yaw: 0, ground: LEVEL.harbour },
  C3: { x: -16, z: 1, yaw: 0, ground: LEVEL.harbour },
  C4: { x: 16, z: -84, yaw: Math.PI / 2, ground: LEVEL.island },
  // Inside the tower's door, with the Undertow outside it.
  C5: { x: TOWER.x, z: TOWER.z + 1.75, yaw: Math.PI, ground: LEVEL.island },
};

