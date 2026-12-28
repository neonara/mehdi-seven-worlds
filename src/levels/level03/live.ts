/**
 * Everything in the building that moves or makes a sound, stepped once a frame after the player. Plain data and plain
 * functions: the views draw what is here, and tests play the whole world through it without a browser.
 */
import { useApp } from '../../core/appStore';
import { moveWithCollision, segmentHitsBox, type Collider, type Vec2 } from '../../core/collision';
import { BREAKABLES } from '../../core/combat/config';
import { createNavigator, type Navigator } from '../../core/navigator';
import { body } from '../../player/body';
import { kick } from '../../player/kick';
import { useVitals } from '../../player/vitals';
import { combatEvents } from '../level01/combatEvents';
import { useArsenal } from '../level01/arsenal';
import { useScore } from '../level01/score';
import { hurtMatron, lightMatron, newMatron, stepMatron, type Matron, type MatronEvent } from './matron';
import { heard, stepNoise, type Noise } from './noise';
import { hurtOrderly, newOrderly, stepOrderly, type Blow, type Orderly, type StaffEvent } from './orderly';
import { nearestSpot, type Quest, isOpen } from './quest/quest';
import { LINES } from './quest/text';
import { newSuture, stepSuture, type Suture } from './suture';
import { damageBug } from '../../core/combat/bug';
import type { Ground } from './walker';
import { dist } from './walker';
import {
  BOUNDS, DOORS, doorBox, FURNITURE_BOXES, isSafe, LAMP, LAMPS, MATRON, MATRON_ROUTE, MATRON_START, NOISE, ORDERLIES, ORDERLY, roomAt, SAFE_DOORS, SUTURES, TALL_BOXES,
  THEATRE_ROUTE, TRAY, TRAYS, WALL_BOXES, WAYPOINTS, type Box, type DoorId,
} from './ward.config';
import { useWard } from './store';

/** What the staff do, said once for the sound and the view. */
export type WardEvent =
  | { who: 'orderly' | 'matron' | 'suture'; what: StaffEvent | MatronEvent; x: number; z: number }
  | { who: 'ward'; what: 'tray' | 'traySet' | 'lamp' | 'power' | 'glimpse' | 'door'; x: number; z: number };
const listeners = new Set<(e: WardEvent) => void>();
export const wardEvents = {
  on(f: (e: WardEvent) => void) { listeners.add(f); return () => void listeners.delete(f); },
  emit(e: WardEvent) { for (const f of listeners) f(e); },
};

export const live = {
  time: 0,
  noises: [] as Noise[],
  orderlies: [] as Orderly[],
  sutures: [] as Suture[],
  matron: null as Matron | null,
  lamps: {} as Record<string, { burn: number; cool: number }>,
  trays: {} as Record<string, { fuse: number; reset: number }>,
  barricade: BREAKABLES.barricade.health as number,
  /** The theatre's doors have shut behind him. */
  fighting: false,
  /** Seconds left of the figure at the end of the corridor, and whether it has been seen. */
  glimpse: 0,
  glimpsed: false,
  /** 0 to 1: how badly the lights are failing. */
  flicker: 0,
};
let stride = 0;
let airborne = false;
let lastSafe: { q: Quest; room: string } | null = null;

let shut: DoorId[] = [];
/** One array for good, changed in place: the controller holds on to it, so a door that shuts is solid on that very frame. */
const player: Collider[] = [];
let walls: Box[] = [];
let sight: Box[] = [];
let staff: Collider[] = [];
let nav: { orderly: Navigator; matron: Navigator } | null = null;
let shutKey = '?';

/** The doors as the story has them; the theatre's also shut for the fight. */
function doors(q: Quest) {
  shut = (Object.keys(DOORS) as DoorId[]).filter((d) => !isOpen(q, d) || (d === 'theatre' && live.fighting));
  const key = shut.join();
  if (key === shutKey) return;
  shutKey = key;
  const boxes = shut.map(doorBox);
  walls = [...WALL_BOXES, ...boxes];
  sight = [...walls, ...TALL_BOXES];
  player.splice(0, player.length, ...walls, ...FURNITURE_BOXES);
  staff = [...player, ...SAFE_DOORS];
  if (nav) {
    nav.orderly.setColliders(staff);
    nav.matron.setColliders(staff);
  } else {
    const make = (radius: number) => createNavigator({ bounds: BOUNDS, radius, waypoints: WAYPOINTS, colliders: staff });
    nav = { orderly: make(ORDERLY.radius), matron: make(MATRON.radius) };
  }
}
export const playerColliders = () => player;
/** What stops a bullet or a blow. */
export const solidWalls = () => sight;
export const shutDoors = () => shut;
const clear = (a: Vec2, b: Vec2) => !sight.some((w) => segmentHitsBox(a, b, w));
const reachable = (a: Vec2, b: Vec2) => !walls.some((w) => segmentHitsBox(a, b, w));
const mover = (colliders: readonly Collider[]) => (p: Vec2, d: Vec2, r: number) => moveWithCollision(p, d, r, colliders, BOUNDS);

export function noise(n: Noise) {
  // A safe room keeps its sounds in.
  if (!isSafe(n)) live.noises.push(n);
}
const wants = (after: string, q: Quest) => after === 'start' || (after === 'keys' && q.keys) || (after === 'power' && q.power);
const buried = new Set<string>();
export const deadStaff = () => [...buried];

export function resetLive(q: Quest, dead: readonly string[]) {
  buried.clear();
  for (const id of dead) buried.add(id);
  Object.assign(live, {
    time: 0, noises: [], orderlies: [], matron: null, fighting: false, glimpse: 0, glimpsed: q.charts.length > 0, flicker: 0,
    sutures: SUTURES.filter((s) => !buried.has(s.id)).map((s) => newSuture(s.id, { x: s.x, z: s.z })),
    lamps: Object.fromEntries(LAMPS.map((l) => [l.id, { burn: 0, cool: 0 }])),
    trays: Object.fromEntries(TRAYS.map((t) => [t.id, { fuse: 0, reset: 0 }])),
    barricade: q.linen ? 0 : BREAKABLES.barricade.health,
  });
  stride = 0;
  airborne = false;
  lastSafe = null;
  doors(q);
}

export function setTray(id: string): boolean {
  const t = live.trays[id];
  if (!t || t.fuse > 0 || t.reset > 0) return false;
  t.fuse = TRAY.fuse;
  wardEvents.emit({ who: 'ward', what: 'traySet', ...TRAYS.find((x) => x.id === id)! });
  return true;
}
export function throwLamp(id: string): 'lit' | 'cold' | 'dead' {
  if (live.matron?.boss && live.matron.phase === 3) return 'dead';
  const lamp = live.lamps[id];
  if (!lamp || lamp.cool > 0) return 'cold';
  lamp.burn = LAMP.burn;
  lamp.cool = LAMP.recharge;
  wardEvents.emit({ who: 'ward', what: 'lamp', ...LAMPS.find((l) => l.id === id)! });
  return 'lit';
}

function strike(blow: Blow) {
  const out = useVitals.getState().strike(blow.damage);
  if (out === 'dodged') useScore.getState().add('dodge', blow.attack);
  if (out === 'killed') useWard.getState().die();
}
const told = (who: 'orderly' | 'matron' | 'suture', events: readonly (StaffEvent | MatronEvent)[], at: Vec2) => {
  for (const what of events) wardEvents.emit({ who, what, x: at.x, z: at.z });
};

/** A blow or bullet from the player reaches a member of staff. Returns whether it did anything at all. */
export function hitOrderly(o: Orderly, damage: number, heavy: boolean) {
  const out = hurtOrderly(o, damage, body);
  if (!out.events.length) return false;
  live.orderlies = live.orderlies.map((x) => (x.id === o.id ? out.orderly : x));
  const died = out.events.includes('died');
  combatEvents.emit({ kind: 'staff', who: 'orderly', what: died ? 'died' : 'hurt', heavy, x: o.x, y: 1.2, z: o.z });
  told('orderly', out.events, o);
  if (died) {
    // The two she calls are hers: they come back with her if the fight is lost.
    if (!o.id.startsWith('o-boss')) buried.add(o.id);
    useScore.getState().add('orderly', o.id);
  }
  return true;
}
export function hitSuture(s: Suture, damage: number) {
  const out = damageBug(s.bug, damage, body);
  if (!out.events.length) return false;
  live.sutures = live.sutures.map((x) => (x.bug.id === s.bug.id ? { ...x, bug: out.bug } : x));
  for (const what of out.events) combatEvents.emit({ kind: 'bug', bug: 'crawler', what, x: s.bug.x, z: s.bug.z });
  if (out.events.includes('died')) {
    buried.add(s.bug.id);
    useScore.getState().add('crawler', s.bug.id);
  }
  return true;
}
export function hitMatron(damage: number, heavy: boolean) {
  const m = live.matron;
  if (!m) return false;
  const out = hurtMatron(m, damage, heavy, body);
  if (!out.events.length) return false;
  live.matron = out.matron;
  const what = out.events.includes('died') ? 'died' : out.events.includes('glance') ? 'glance' : 'hurt';
  combatEvents.emit({ kind: 'staff', who: 'matron', what, heavy, x: m.x, y: 1.5, z: m.z });
  told('matron', out.events, m);
  const ward = useWard.getState();
  if (out.events.includes('phase')) {
    kick.landed('break');
    ward.say(out.matron.phase === 2 ? LINES.phase2 : LINES.phase3, 6);
    if (out.matron.phase === 2) live.orderlies = [...live.orderlies, ...ORDERLIES.filter((o) => o.after === 'boss2').map((o) => ({ ...newOrderly(o.id, o.route), last: { x: body.x, z: body.z }, state: 'investigate' as const }))];
  }
  if (what === 'died') {
    kick.landed('finish');
    live.fighting = false;
    live.orderlies = live.orderlies.map((o) => (o.state === 'dead' ? o : { ...o, state: 'dead', t: 0 }));
    useScore.getState().add('matron', 'matron');
    useWard.setState({ q: { ...ward.q, boss: true }, boss: null });
    ward.say(LINES.bossDead, 6);
  }
  return true;
}
export function hitBarricade(damage: number) {
  if (live.barricade <= 0) return false;
  live.barricade = Math.max(0, live.barricade - damage);
  const { x, z } = DOORS.linen;
  noise({ x, z, loud: NOISE.sprint });
  if (live.barricade > 0) combatEvents.emit({ kind: 'bullet', gun: 'handgun', on: 'prop', x, y: 1.1, z });
  else {
    combatEvents.emit({ kind: 'broke', what: 'barricade', x, y: 1.1, z });
    useWard.setState((s) => ({ q: { ...s.q, linen: true } }));
  }
  return true;
}

export function stepWard(dt: number) {
  const ward = useWard.getState();
  if (useApp.getState().phase !== 'playing' || dt <= 0) return;
  ward.tick(dt);
  // Reading holds the whole building still: nothing hunts him while a card is open.
  if (ward.card || ward.keypad !== null) return;
  live.time += dt;
  let { q } = ward;
  const room = roomAt(body);

  // Where he has got to.
  if (!q.entered && room === 'lobby') q = { ...q, entered: true };
  if (!q.scrub && q.room7 && (room === 'scrub' || room === 'theatre')) q = { ...q, scrub: true };
  if (q !== ward.q) useWard.setState({ q });
  if ((room === 'lodge' || room === 'scrub') && (lastSafe?.room !== room || lastSafe.q !== q)) {
    lastSafe = { q, room };
    ward.save(room === 'lodge' ? 'C2' : 'C5');
    ward.say(LINES.saved);
  } else if (room !== 'lodge' && room !== 'scrub' && lastSafe) lastSafe = null;
  if (room === 'theatre' && q.scrub && !q.boss && !live.fighting && body.z < -27.6) {
    // Straight in without the scrub room: that is still a checkpoint.
    if (ward.checkpoint?.id !== 'C5') ward.save('C5');
    live.fighting = true;
    live.matron = newMatron(MATRON_START.theatre, THEATRE_ROUTE, true);
    live.orderlies = live.orderlies.filter((o) => o.state === 'dead');
    wardEvents.emit({ who: 'ward', what: 'door', x: 0, z: -26 });
  }
  doors(q);
  if (!nav) return;

  // Who is on duty. The Matron walks the wards from the third chart until he is behind the scrub room's door.
  for (const p of ORDERLIES) if (!live.fighting && wants(p.after, q) && !buried.has(p.id) && !live.orderlies.some((o) => o.id === p.id)) live.orderlies.push(newOrderly(p.id, p.route));
  if (!live.matron && q.charts.length === 3 && !q.scrub) {
    live.matron = newMatron(MATRON_START.ward, MATRON_ROUTE, false);
    live.flicker = 1;
  }
  if (live.matron && !live.matron.boss && q.scrub) live.matron = null;

  // The figure at the end of the corridor, once, before anything there can hurt him.
  if (!live.glimpsed && q.keys && room === 'corridor' && body.z < 16) {
    live.glimpsed = true;
    live.glimpse = 4;
    live.flicker = 1;
    wardEvents.emit({ who: 'ward', what: 'glimpse', x: 0, z: -6 });
  }
  live.glimpse = Math.max(0, live.glimpse - dt);
  live.flicker = Math.max(0, live.flicker - dt / 4);

  // His own noise: steps by the metre, and coming down.
  const speed = Math.hypot(body.vx, body.vz);
  if (body.y === 0) {
    stride += speed * dt;
    if (stride > 0.8) {
      stride = 0;
      noise({ x: body.x, z: body.z, loud: stepNoise(speed, body.crouch > 0.5) });
    }
    if (airborne) noise({ x: body.x, z: body.z, loud: NOISE.landing });
  }
  airborne = body.y > 0;

  for (const t of TRAYS) {
    const s = live.trays[t.id];
    s.reset = Math.max(0, s.reset - dt);
    if (s.fuse > 0 && (s.fuse -= dt) <= 0) {
      Object.assign(s, { fuse: 0, reset: TRAY.reset });
      noise({ x: t.x, z: t.z, loud: TRAY.loud });
      wardEvents.emit({ who: 'ward', what: 'tray', x: t.x, z: t.z });
    }
  }

  const noises = live.noises;
  live.noises = [];
  const hidden = isSafe(body);
  const staffGround = (n: Navigator): Ground => ({ move: mover(staff), path: (a, b) => n.path(a, b) });
  let alarm: 'calm' | 'listening' | 'hunted' = 'calm';

  const ground = staffGround(nav.orderly);
  live.orderlies = live.orderlies.map((o) => {
    const out = stepOrderly(o, { player: body, clear: !hidden && clear(o, body), torch: ward.torch, crouched: body.crouch > 0.5, noise: heard(noises, o, walls) }, dt, ground);
    told('orderly', out.events, o);
    if (out.blow) strike(out.blow);
    const { state } = out.orderly;
    if (state === 'chase' || state === 'windup' || state === 'strike') alarm = 'hunted';
    else if (state === 'investigate' && alarm === 'calm') alarm = 'listening';
    return out.orderly;
  });

  const under = mover(walls);
  live.sutures = live.sutures.map((s) => {
    const out = stepSuture(s, body, !hidden && reachable(s.bug, body), dt, under);
    for (const what of out.events) combatEvents.emit({ kind: 'bug', bug: 'crawler', what, x: s.bug.x, z: s.bug.z });
    if (out.blow) strike(out.blow);
    return out.suture;
  });

  for (const l of LAMPS) {
    const s = live.lamps[l.id];
    s.cool = Math.max(0, s.cool - dt);
    if (s.burn <= 0) continue;
    s.burn = Math.max(0, s.burn - dt);
    if (live.matron && dist(live.matron, l) <= LAMP.radius) {
      const lit = lightMatron(live.matron);
      live.matron = lit.matron;
      told('matron', lit.events, l);
    }
  }
  if (live.matron) {
    const m = live.matron;
    const out = stepMatron(m, { player: body, clear: !hidden && clear(m, body), noise: heard(noises, m, walls) }, dt, staffGround(nav.matron));
    live.matron = out.matron;
    told('matron', out.events, m);
    if (out.events.includes('crash')) kick.landed('break');
    if (out.blow) strike(out.blow);
    const { state } = out.matron;
    if (state === 'windup' || state === 'strike' || state === 'charge' || state === 'aim') alarm = 'hunted';
    else if (state === 'hunt' && alarm === 'calm') alarm = 'listening';
  }

  // What is on screen, told only when it changes.
  const target = nearestSpot(q, body, body.yaw, useArsenal.getState().a.taken, (to) => reachable(body, to))?.id ?? null;
  const m = live.matron;
  const boss = m?.boss && m.state !== 'dead' ? { health: m.health, phase: m.phase, open: m.state === 'open' } : null;
  const shown = useWard.getState();
  if (shown.target !== target) useWard.setState({ target });
  if (shown.alarm !== alarm) useWard.setState({ alarm });
  if (boss?.health !== shown.boss?.health || boss?.phase !== shown.boss?.phase || boss?.open !== shown.boss?.open) useWard.setState({ boss });
}
