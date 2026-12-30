/**
 * What the Choir does, as rules: where each one stands, whether light holds it, and when one reaches the player. Pure: no
 * React, three or stores; walls, ground and movement are handed in. Numbers are in choir.config.ts.
 */
import { HELIX } from '../harbour.config';
import { inPool } from '../pool';
import { BEACH_KEEPS, BEACH_ZONE, CHOIR, DRIVEN, ESCAPE, GROUND, PIER, POSTS, REACH_UP, STAIR, type Group, type Outfit, type Post } from './choir.config';

export interface At {
  x: number;
  z: number;
}

export interface Member extends At {
  id: string;
  group: Group;
  outfit: Outfit;
  /** 0 faces +z. */
  yaw: number;
  /** Height of its feet. */
  y: number;
  /** On the stair: radians round and up from its foot. */
  turn?: number;
  /** here: standing or walking. gone: under the water, for `left` more seconds. */
  state: 'here' | 'gone';
  left: number;
  /** It moved in this step. */
  walking: boolean;
  /** Light is on it. */
  lit: boolean;
  /** The player is where it may come for them. */
  awake: boolean;
  /** Seconds the lantern has been on it, close by. */
  held: number;
  /** Seconds until it has come all the way up out of the water. */
  rising: number;
}

export interface Choir {
  members: Member[];
  /** Seconds until another embrace is possible. */
  calm: number;
}

/** What the rules need to know about the player and the harbour. */
export interface Sense extends At {
  yaw: number;
  /** Height of the feet. */
  y: number;
  /** On the lighthouse stair: radians round and up from its foot. Null anywhere else. */
  turn: number | null;
  /** The lantern is in the player's hand. */
  lantern: boolean;
  /** The quay beacon burns. */
  beacon: (At & { reach?: number }) | null;
  /** Which of them belong to this part of the story. */
  active: Record<Group, boolean>;
  /** Reading, looking at the map, or carried by the current: nothing comes for the player. */
  busy: boolean;
  /** Under a roof. */
  roof: boolean;
  /** Seconds since the cannery's sluice gave way, or null. */
  escape: number | null;
}

export interface Walls {
  /** Whether something solid stands between two points on the ground, high enough to stop light. */
  between: (a: At, b: At) => boolean;
  /** Walks from a point by a step, stopping at what is solid. */
  walk: (from: At, step: At) => At;
  /** The height of the ground they walk on. */
  ground: (p: At) => number;
  /** A share of their speed: water slows them as it slows the player. */
  pace: (p: At) => number;
}

const RAD = Math.PI / 180;
const TURN = Math.PI * 2;
const dist = (a: At, b: At) => Math.hypot(a.x - b.x, a.z - b.z);
const within = (r: { x0: number; x1: number; z0: number; z1: number }, p: At) => p.x >= r.x0 && p.x <= r.x1 && p.z >= r.z0 && p.z <= r.z1;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** A place on the stair, `r` metres out from the middle of the tower. */
export const onStair = (turn: number, r: number) => ({
  x: HELIX.x + r * Math.sin(HELIX.start + turn),
  z: HELIX.z + r * Math.cos(HELIX.start + turn),
  y: HELIX.bottom + (HELIX.rise * turn) / TURN,
});

const stand = (p: Post, ground: Walls['ground']): Member => ({
  ...p,
  ...(p.turn === undefined ? { y: ground(p) } : onStair(p.turn, STAIR.wall)),
  // On the stair one faces down it, or up it: toward where the player will be.
  yaw: p.turn === undefined ? p.yaw : HELIX.start + p.turn - Math.PI / 2,
  state: 'here',
  left: 0,
  walking: false,
  lit: false,
  awake: false,
  held: 0,
  rising: 0,
});
export const newChoir = (ground: Walls['ground'] = () => 0): Choir => ({ members: POSTS.map((p) => stand(p, ground)), calm: 0 });

/** The angle at `s` between straight ahead and `p`, in radians. */
const off = (s: At & { yaw: number }, p: At) => {
  const d = dist(s, p);
  return d < 1e-6 ? 0 : Math.acos(clamp((-Math.sin(s.yaw) * (p.x - s.x) - Math.cos(s.yaw) * (p.z - s.z)) / d, -1, 1));
};

type Body = At & { turn?: number };

/** Whether the player's sight and light are kept from it: by walls, or on the stair by its column and by the turns between. */
export function hidden(p: Body, s: Sense, walls: Pick<Walls, 'between'>): boolean {
  if (p.turn === undefined) return s.turn !== null || walls.between(s, p);
  if (s.turn === null || Math.abs(p.turn - s.turn) > Math.PI) return true;
  // How near the line between them passes to the middle of the column.
  const dx = p.x - s.x;
  const dz = p.z - s.z;
  const l = dx * dx + dz * dz;
  const t = l < 1e-9 ? 0 : clamp(((HELIX.x - s.x) * dx + (HELIX.z - s.z) * dz) / l, 0, 1);
  return Math.hypot(s.x + dx * t - HELIX.x, s.z + dz * t - HELIX.z) < HELIX.inner;
}

/** Whether light holds a body at `p`: the lantern, ahead of the player only, or the burning beacon, all round it. */
export function isLit(p: Body, s: Sense, walls: Pick<Walls, 'between'>): boolean {
  if (p.turn === undefined && s.beacon && dist(p, s.beacon) <= (s.beacon.reach ?? CHOIR.beacon) + CHOIR.body && !walls.between(s.beacon, p)) return true;
  if (!s.lantern) return false;
  const d = dist(p, s);
  if (d > CHOIR.lantern.reach + CHOIR.body) return false;
  return off(s, p) <= CHOIR.lantern.half * RAD + Math.atan2(CHOIR.body, d) && !hidden(p, s, walls);
}

/** Whether the player is looking its way with nothing in between, however dark it is. */
export const isSeen = (p: Body, s: Sense, walls: Pick<Walls, 'between'>) => off(s, p) <= CHOIR.view * RAD && !hidden(p, s, walls);

const onPier = (p: At) => p.z < PIER.z && p.x > PIER.x0 && p.x < PIER.x1;

/**
 * Where one on the quay heads next: straight for the player, or by the pier's mouth when one of them is on the pier and the
 * other is not, unless it already stands in line with it.
 */
export const heading = (from: At, to: At): At => (onPier(from) === onPier(to) || Math.abs(from.x - PIER.mouth.x) < 1.2 ? to : PIER.mouth);

/** The way back toward the last light: along the causeway to the harbour, off the pier, then toward the harbourmaster's office. */
export const wayBack = (from: At): At => {
  // In the cannery, away from the door: there the hold costs ground.
  if (inPool(from.x, from.z)) return { x: 0, z: -1 };
  if (from.z < -15 && !onPier(from)) return { x: 0, z: 1 };
  const to = onPier(from) ? PIER.mouth : { x: 12, z: -9.5 };
  const d = dist(from, to);
  return d < 0.1 ? { x: 0, z: 1 } : { x: (to.x - from.x) / d, z: (to.z - from.z) / d };
};

/** Metres along the steps between two places on the stair. */
const along = (a: number, b: number) => Math.abs(a - b) * Math.hypot(STAIR.middle, HELIX.rise / TURN);

/** How far it has to come. */
const apart = (m: Member, s: Sense) => (m.turn === undefined ? dist(m, s) : s.turn === null ? Infinity : along(m.turn, s.turn));

export interface Stepped {
  choir: Choir;
  /** Who reached the player, if anyone did. Whether it holds them (a dodge may slip it) is settled by `embraced` or `slipped`. */
  reached: string | null;
}

export function stepChoir(was: Choir, s: Sense, dt: number, walls: Walls): Stepped {
  const calm = Math.max(0, was.calm - dt);
  let reached: string | null = null;
  const members = was.members.map((m) => ({ ...m, walking: false, awake: false }));
  for (const m of members) {
    const post = stand(POSTS.find((p) => p.id === m.id)!, walls.ground);
    if (!s.active[m.group]) {
      // Not its part of the story, or a light has been lit that sends it home.
      Object.assign(m, { state: 'gone', left: 0, lit: false });
      continue;
    }
    if (m.group === 'cannery' && m.state === 'gone') {
      m.left = Math.max(0, m.left - dt);
      // Up through the water, in plain sight: the rise is the warning.
      if (m.left === 0 && !s.busy && (s.escape ?? -1) >= POSTS.find((p) => p.id === m.id)!.comes! && dist(post, s) >= ESCAPE.room) Object.assign(m, post, { yaw: Math.atan2(s.x - post.x, s.z - post.z), rising: ESCAPE.rise });
      continue;
    }
    if (m.rising > 0) {
      m.rising = Math.max(0, m.rising - dt);
      m.lit = isLit(m, s, walls);
      m.awake = true;
      continue;
    }
    const lurks = m.id === 'below' && (s.turn === null || s.turn < STAIR.passed);
    // Those on the stair rise where it cannot be seen to happen; in there, nothing is ever `clear` metres away.
    const away = m.turn === undefined ? dist(post, s) >= CHOIR.clear && !isSeen(post, s, walls) : s.turn === null || (m.id === 'below' && m.left === 0 && along(post.turn!, s.turn) >= STAIR.near);
    if (m.state === 'gone') {
      m.left = Math.max(0, m.left - dt);
      if (m.left === 0 && away && !lurks) Object.assign(m, post);
      continue;
    }
    if (lurks) {
      if (!isSeen(m, s, walls)) Object.assign(m, { state: 'gone', left: 0, lit: false });
      continue;
    }
    m.lit = isLit(m, s, walls);
    // Close by, and by the lantern alone: it is wearing down, and goes under.
    if ((m.group === 'quay' || m.group === 'causeway' || m.group === 'cannery') && !s.busy && m.lit && dist(m, s) <= DRIVEN.near && isLit(m, { ...s, beacon: null }, walls)) {
      m.held += dt;
      if (m.held >= DRIVEN.after) {
        Object.assign(m, { state: 'gone', left: DRIVEN.gone, held: 0, lit: false });
        continue;
      }
    } else m.held = Math.max(0, m.held - dt);
    if (m.group === 'beach') {
      if (!m.lit && !s.busy) beach(m, s, dt, walls);
      continue;
    }
    const rules = m.group === 'stair' ? null : GROUND[m.group];
    m.awake = rules ? (!s.roof || m.group === 'cannery') && s.turn === null && within(rules.stir, s) && dist(m, s) <= rules.near : s.turn !== null && (m.id === 'below' || apart(m, s) <= STAIR.near);
    if (m.lit || s.busy) continue;
    if (m.awake) {
      if ((rules ? chase(m, members, s, dt, walls, calm) : climb(m, members, s, dt, calm)) && !reached) reached = m.id;
    } else if (rules && !within(rules.stir, s) && dist(m, post) > 0.5 && dist(m, s) >= CHOIR.clear && away && !isSeen(m, s, walls)) {
      // The player has gone: back to where it waits, when nobody sees.
      Object.assign(m, post);
    }
  }
  return { choir: { members, calm }, reached };
}

/** Closer whenever it is not watched, never nearer than BEACH_KEEPS, never off the flats. */
function beach(m: Member, s: Sense, dt: number, walls: Walls) {
  if (dist(m, s) <= BEACH_KEEPS || isSeen(m, s, walls)) return;
  const d = dist(m, s);
  const step = Math.min(CHOIR.speed * dt, d - BEACH_KEEPS);
  const x = clamp(m.x + ((s.x - m.x) / d) * step, BEACH_ZONE.x0, BEACH_ZONE.x1);
  const z = clamp(m.z + ((s.z - m.z) / d) * step, BEACH_ZONE.z0, BEACH_ZONE.z1);
  m.yaw = Math.atan2(s.x - x, s.z - z);
  m.walking = Math.hypot(x - m.x, z - m.z) > 1e-4;
  Object.assign(m, { x, z, y: walls.ground({ x, z }) });
}

/** Walks for the player in the dark. True when it has reached them and may take hold. */
function chase(m: Member, all: Member[], s: Sense, dt: number, walls: Walls, calm: number): boolean {
  const d = dist(m, s);
  // Up on a refuge post the player is out of reach.
  const open = Math.abs(m.y - s.y) <= REACH_UP && !hidden(m, s, walls);
  if (d <= CHOIR.embrace.contact && open && calm <= 0) return true;
  const near = calm > 0 || Math.abs(m.y - s.y) > REACH_UP ? CHOIR.wait : CHOIR.embrace.contact * 0.9;
  if (d <= near) return false;
  const to = m.group === 'quay' ? heading(m, s) : s;
  const a = dist(m, to);
  if (a < 1e-6) return false;
  const stride = CHOIR.speed * walls.pace(m) * dt;
  const step = to === s ? Math.min(stride, Math.max(0, d - near)) : stride;
  const next = walls.walk(m, { x: ((to.x - m.x) / a) * step, z: ((to.z - m.z) / a) * step });
  // Two never stand in one place: one waits for the other to clear.
  if (all.some((o) => o !== m && o.state === 'here' && o.turn === undefined && dist(o, next) < CHOIR.apart && dist(o, next) < dist(o, m))) return false;
  if (!within(GROUND[m.group as keyof typeof GROUND].zone, next)) return false;
  m.yaw = Math.atan2(s.x - next.x, s.z - next.z);
  m.walking = dist(m, next) > 1e-4;
  Object.assign(m, { x: next.x, z: next.z, y: walls.ground(next) });
  return calm <= 0 && dist(m, s) <= CHOIR.embrace.contact && Math.abs(m.y - s.y) <= REACH_UP && !hidden(m, s, walls);
}

/** The same on the stair, up or down its steps. */
function climb(m: Member, all: Member[], s: Sense, dt: number, calm: number): boolean {
  const to = s.turn!;
  const reach = (turn: number, r: number) => along(turn, to) <= CHOIR.embrace.contact && Math.abs(r - Math.hypot(s.x - HELIX.x, s.z - HELIX.z)) <= CHOIR.embrace.contact;
  const r = Math.hypot(m.x - HELIX.x, m.z - HELIX.z);
  if (calm <= 0 && reach(m.turn!, r)) return true;
  const gap = along(m.turn!, to);
  const near = calm > 0 ? CHOIR.wait : CHOIR.embrace.contact * 0.5;
  const step = Math.min(CHOIR.speed * dt, Math.max(0, gap - near));
  const turn = clamp(m.turn! + Math.sign(to - m.turn!) * (step / along(0, 1)), STAIR.from, STAIR.to);
  if (all.some((o) => o !== m && o.state === 'here' && o.turn !== undefined && along(o.turn, turn) < CHOIR.apart && along(o.turn, turn) < along(o.turn, m.turn!))) return false;
  // It leaves the wall for the player's side of the steps as it comes.
  const side = Math.hypot(s.x - HELIX.x, s.z - HELIX.z);
  const out = clamp(r + clamp(side - r, -1.5 * dt, 1.5 * dt), HELIX.inner + 0.4, STAIR.wall);
  m.walking = Math.abs(turn - m.turn!) > 1e-5;
  Object.assign(m, { turn, ...onStair(turn, out) });
  m.yaw = Math.atan2(s.x - m.x, s.z - m.z);
  return calm <= 0 && reach(turn, out);
}

/** It took hold: it is gone for a while, and none of them may do so again for a time. */
export const embraced = (c: Choir, id: string, every: number = CHOIR.every): Choir => ({
  calm: every,
  members: c.members.map((m) => (m.id === id ? { ...m, state: 'gone', left: CHOIR.gone, walking: false } : m)),
});

/** A dodge slipped it: they hang back for a moment. */
export const slipped = (c: Choir): Choir => ({ ...c, calm: CHOIR.slipped });

export interface Marks {
  left: boolean;
  right: boolean;
  behind: boolean;
}

/** Whether one waits higher on the lighthouse stair than the player, who has begun to climb. For the help line: it has to be read before they meet. */
export const oneAbove = (c: Choir, s: Sense) =>
  s.turn !== null && s.turn > STAIR.told && c.members.some((m) => m.group === 'stair' && m.state === 'here' && m.turn! > s.turn!);

/** Which edges of the screen warn of one that is near, in the dark and able to come for the player. */
export function marks(c: Choir, s: Sense): Marks {
  const out = { left: false, right: false, behind: false };
  for (const m of c.members) {
    if (m.state !== 'here' || m.lit || !m.awake || apart(m, s) > CHOIR.mark) continue;
    if (off(s, m) > 135 * RAD) out.behind = true;
    // Right of the player is (cos yaw, -sin yaw).
    else if (Math.cos(s.yaw) * (m.x - s.x) - Math.sin(s.yaw) * (m.z - s.z) > 0) out.right = true;
    else out.left = true;
  }
  return out;
}
