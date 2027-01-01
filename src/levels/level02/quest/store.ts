/**
 * World 2's live story: the quest facts, what can be used here, the message on screen, checkpoints and drowning. The
 * rules are in quest.ts; this holds them, runs them each frame and writes the save.
 */
import { create } from 'zustand';
import { useApp } from '../../../core/appStore';
import { input } from '../../../core/input';
import { cycleSeconds, tideAt } from '../../../core/tide';
import { completeWorld } from '../../../core/worlds';
import { body, placePlayer } from '../../../player/body';
import { useVitals } from '../../../player/vitals';
import { boards, liveBoat } from '../boat/state';
import { BOAT } from '../boat/boat.config';
import { bandages, CHECKPOINTS, COTTAGE, DOOR, guide, inside, newQuest, nearestSpot, objectiveIndex, OFFICE, pointsOf, readBottle, spotOf, useSpot, type CheckpointId, type Quest, type SpotId } from './quest';
import { clearSave, readSave, writeSave, type Checkpoint, type Save } from './save';
import { BOAT_LINES, LINES, type CardId } from './text';
import { COMBAT } from '../../../core/combat/config';
import { TIDE } from '../harbour.config';
import { levelAt } from '../water';
import { breach, livePool, newPool, poolDepth, resetPool, stepPool, trapped, turnSluice, wheelHint, type WheelHint } from '../pool';
import { canTake, lampSet, lampTaken, postFor } from '../undertow/brain';
import { liveUndertow } from '../undertow/state';
import { KINDLE } from '../choir/choir.config';
import { liveEscape } from '../choir/escape';
import { UNDERTOW } from '../undertow/undertow.config';
import { harbourClock, startHarbour, useHarbour } from '../store';

/** Seconds a message stays on screen. */
const NOTICE = 5;
/** How long the lamp flares for a wrong order. */
const FLARE = 2;
/** A retry never starts with less health than this. */
const MIN_HEALTH = 50;

interface QuestStore {
  q: Quest;
  /** What the use key would do here, if anything. */
  target: SpotId | null;
  /** 0..1 through a held use (the sluice wheel). */
  hold: number;
  /** 0..1: how far the beacon's fire has caught. Kept when the key is let go, but it dies down. */
  kindled: number;
  notice: string | null;
  /** The message open as a card, which holds the game still while it is read. */
  card: CardId | null;
  /** The objective line is on screen: when it changes, and again after a long time without progress. */
  showObjective: boolean;
  /** A long time without progress: the map pins what is wanted next. */
  stuck: boolean;
  /** The lamp is flaring after a wrong order (for two seconds). */
  flare: boolean;
  checkpoint: Checkpoint | null;
  deaths: number;
  over: { cause: 'drowned' } | null;
  /** Whether the sluice is shut, for the map and HUD. */
  sluiceShut: boolean;
  /** What the help line at the wheel says, if anything. */
  wheel: WheelHint | null;
  act: () => void;
  /** Closes the card that is open. False when none was. */
  dismiss: () => boolean;
  /** Uses a bandage, if there is one and something to heal. */
  heal: () => void;
  /** One of those on the street is free, for good: a checkpoint, back in the office. */
  free: (id: string) => void;
  /** The Undertow comes up: a checkpoint, once. */
  faceIt: () => void;
  /** A blow landed: whatever was being held has to be started again. */
  jolt: () => void;
  tick: (dt: number, x: number, z: number, ground: number, yaw?: number, held?: boolean) => void;
  drown: () => void;
  retry: () => void;
}

const initial = () => ({
  q: newQuest(),
  target: null as SpotId | null,
  hold: 0,
  kindled: 0,
  notice: null as string | null,
  card: null as CardId | null,
  showObjective: true,
  stuck: false,
  flare: false,
  checkpoint: null as Checkpoint | null,
  deaths: 0,
  over: null as { cause: 'drowned' } | null,
  sluiceShut: false,
  wheel: null as WheelHint | null,
});

/** Seconds left on the message on screen and on the lamp's flare: counted here so the store changes only when they end. */
let noticeLeft = 0;
let flareLeft = 0;

/** How far through a held use, kept here: the store is told only when it has moved enough to draw. */
let holdNow = 0;

/** Seconds since the objective last changed, and which one it was: for the objective line and the stuck hint. */
let sinceProgress = 0;
let lastObjective: number | null | undefined;

/** Whether the wheel's key has been let go since it last turned: one hold turns it once. */
let needRelease = false;
/** Where the player stood last frame: a lamp is set on a post standing still. */
let stood = { x: 0, z: 0 };
/** Seconds since the door's reminder, so standing at it does not repeat the line. */
let doorQuiet = 0;

const startOfCycle = (played: number) => Math.floor(played / cycleSeconds(TIDE)) * cycleSeconds(TIDE);

export const useQuest = create<QuestStore>((set, get) => {
  const say = (text: string) => {
    noticeLeft = NOTICE;
    set({ notice: text });
  };

  /** Writes a checkpoint: where to come back to, what was done, the state of the cannery. */
  function checkpoint(id: CheckpointId) {
    const c: Checkpoint = {
      id,
      played: startOfCycle(harbourClock.played),
      health: useVitals.getState().v.health,
      q: get().q,
      // A retry never begins with the sea still coming in.
      pool: livePool.p.rush ? newPool(levelAt(startOfCycle(harbourClock.played))) : livePool.p,
    };
    set({ checkpoint: c });
    // The start of the level is kept in memory for a retry; the save begins at the first safe room.
    if (id !== 'C1') writeSave({ version: 1, checkpoint: c, deaths: get().deaths });
  }

  const finish = () => {
    clearSave();
    // The World 3 brief (28 Dec 2026): finishing World 2 unlocks World 3. What World 1 handed on passes through untouched.
    completeWorld(2);
    useApp.getState().setPhase('complete');
    if (document.pointerLockElement) document.exitPointerLock();
  };

  function restore(c: Checkpoint, deaths: number) {
    const at = CHECKPOINTS[c.id];
    placePlayer(at.x, at.z, at.yaw, 0, at.ground);
    harbourClock.played = c.played;
    harbourClock.running = c.id !== 'C1';
    livePool.p = { ...c.pool };
    useVitals.getState().reset(Math.max(MIN_HEALTH, Math.min(COMBAT.maxHealth, c.health)));
    useHarbour.setState((h) => ({ wet: 'dry', tide: tideAt(TIDE, c.played).phase, run: h.run + 1 }));
    needRelease = false;
    holdNow = 0;
    sinceProgress = 0;
    lastObjective = undefined;
    doorQuiet = 0;
    noticeLeft = flareLeft = 0;
    set({ ...initial(), q: c.q, checkpoint: c, deaths, sluiceShut: c.pool.shut });
  }
  return {
    ...initial(),

    act: () => {
      const s = get();
      if (useApp.getState().phase !== 'playing') return;
      if (s.card) return void s.dismiss();
      if (!s.target) return;
      const spot = spotOf(s.target);
      if (spot.hold > 0) return;
      const used = useSpot(s.q, spot.id);
      let q = used.q;
      if (used.card && used.card !== 'page' && used.card !== 'plate') q = readBottle(q, used.card);
      set({ q, ...(used.card && { card: used.card }) });
      if (used.notice) say(used.notice);
      if (used.flare) {
        flareLeft = FLARE;
        set({ flare: true });
      }
      if (spot.id === 'paraffin') {
        // The sluice gives way behind it.
        livePool.p = breach(livePool.p);
        liveEscape.since = 0;
        set({ sluiceShut: false });
        if (q.boat) say(BOAT_LINES.waits);
      }
      if (used.sails) {
        boards(body);
        set({ target: null });
      }
      if (used.checkpoint) checkpoint(used.checkpoint);
    },

    dismiss: () => {
      const { card, q } = get();
      if (!card) return false;
      set({ card: null });
      if (q.ended) finish();
      return true;
    },

    heal: () => {
      const { q, card } = get();
      if (useApp.getState().phase !== 'playing' || card || bandages(q) < 1 || !useVitals.getState().heal()) return;
      set({ q: { ...q, healsUsed: q.healsUsed + 1 } });
      say(LINES.bandaged);
    },

    free: (id) => {
      const { q } = get();
      if (q.freed.includes(id)) return;
      const now = { ...q, freed: [...q.freed, id] };
      set({ q: now });
      if (!q.boat && pointsOf(q) < BOAT.price && pointsOf(now) >= BOAT.price) say(BOAT_LINES.enough);
      checkpoint('C2');
    },

    faceIt: () => {
      if (get().checkpoint?.id !== 'C5') checkpoint('C5');
    },

    jolt: () => {
      holdNow = 0;
    },

    tick: (dt, x, z, ground, yaw, held = false) => {
      const s = get();
      const played = harbourClock.played;
      // The cannery's water follows the sluice.
      const pool = stepPool(livePool.p, levelAt(played), dt);
      if (pool !== livePool.p) livePool.p = pool;

      let q = s.q;
      if (!q.office && inside(OFFICE, x, z) && Math.abs(ground - 1.2) < 1) {
        q = { ...q, office: true };
        set({ q });
        checkpoint('C2');
      }
      if (!q.cottage && inside(COTTAGE, x, z) && Math.abs(ground - 1.5) < 1) {
        q = { ...q, cottage: true };
        set({ q });
        checkpoint('C4');
      }

      // The tower door stays shut without fuel, and says so.
      doorQuiet = Math.max(0, doorQuiet - dt);
      if (!q.paraffin && doorQuiet === 0 && Math.abs(ground - 1.5) < 1 && Math.hypot(x - DOOR.x, z - DOOR.z) < 3) {
        say(LINES.towerDoor);
        doorQuiet = NOTICE + 3;
      }

      const me = { x, z, yaw: yaw ?? 0 };
      const post = postFor(liveUndertow.f, me);
      const still = Math.hypot(x - stood.x, z - stood.z) < 0.5 * dt;
      stood = { x, z };
      const target = liveBoat.v ? null : canTake(liveUndertow.f, me) ? 'take' : post !== null ? 'set' : nearestSpot(q, { drained: poolDepth(livePool.p) <= 0.3 }, x, z, ground, yaw)?.id ?? null;
      let kindled = q.beacon ? 0 : s.kindled;
      let hold = holdNow;
      if (target && target !== s.target) hold = 0;
      if (target === 'set' && !still) hold = 0;
      else if (target === 'beacon' && input.use && !held) hold = kindled + dt / KINDLE.seconds;
      else if ((target === 'wheel' || target === 'take' || target === 'set') && input.use && !needRelease) {
        hold += dt / spotOf(target).hold;
        if (hold >= 1 && target === 'take') {
          hold = 0;
          needRelease = true;
          liveUndertow.f = lampTaken(liveUndertow.f);
          q = { ...q, taken: liveUndertow.f.taken };
          set({ q });
          // Each part is a checkpoint, begun with a little health whatever the last one cost.
          if (q.taken % UNDERTOW.perPart === 0) {
            useVitals.setState(({ v }) => ({ v: { ...v, health: Math.max(v.health, UNDERTOW.mercy) } }));
            checkpoint('C5');
          }
        } else if (hold >= 1 && target === 'set') {
          hold = 0;
          needRelease = true;
          liveUndertow.f = lampSet(liveUndertow.f, post!);
        } else if (hold >= 1) {
          hold = 0;
          needRelease = true;
          const shut = !livePool.p.shut;
          livePool.p = turnSluice(livePool.p, shut, tideAt(TIDE, played).phase, levelAt(played));
          set({ sluiceShut: livePool.p.shut });
          if (trapped(livePool.p)) say(LINES.sluiceTrapped);
        }
      } else {
        hold = 0;
        if (!input.use) needRelease = false;
      }

      if (target === 'beacon' && hold > 0) {
        kindled = Math.min(1, hold);
        if (kindled === 1) {
          q = useSpot(q, 'beacon').q;
          set({ q });
          hold = kindled = 0;
        }
      }
      // Let go of, it dies down.
      else kindled = Math.max(0, kindled - KINDLE.dies * dt);
      if (kindled !== s.kindled) set({ kindled });

      holdNow = hold;
      const objective = objectiveIndex(q);
      if (objective !== lastObjective) {
        lastObjective = objective;
        sinceProgress = 0;
      } else if (liveUndertow.f.state !== 'drawn') sinceProgress += dt;
      const told = guide(sinceProgress);
      const patch: Partial<QuestStore> = {};
      if (target !== s.target) patch.target = target;
      const wheel = target === 'wheel' && !q.paraffin ? wheelHint(livePool.p, tideAt(TIDE, played).phase) : null;
      if (wheel !== s.wheel) patch.wheel = wheel;
      if (told.objective !== s.showObjective) patch.showObjective = told.objective;
      if (told.pins !== s.stuck) patch.stuck = told.pins;
      if (Math.abs(hold - s.hold) > 0.02 || (hold === 0 && s.hold !== 0)) patch.hold = hold;
      noticeLeft -= dt;
      if (noticeLeft <= 0 && s.notice) patch.notice = null;
      if (s.flare) {
        flareLeft -= dt;
        if (flareLeft <= 0) patch.flare = false;
      }
      if (Object.keys(patch).length) set(patch);
    },

    drown: () => {
      if (get().over) return;
      holdNow = 0;
      set({ over: { cause: 'drowned' }, deaths: get().deaths + 1, hold: 0 });
      useApp.getState().setPhase('over');
      if (document.pointerLockElement) document.exitPointerLock();
    },

    retry: () => {
      const c = get().checkpoint;
      if (!c) return;
      restore(c, get().deaths);
      useApp.getState().setPhase('ready');
    },
  };

});

/** A new run of World 2 from the gate: nothing done, the old save erased. */
export function startQuest() {
  clearSave();
  startHarbour();
  resetPool(levelAt(0));
  needRelease = false;
  holdNow = 0;
  sinceProgress = 0;
  lastObjective = undefined;
  doorQuiet = 0;
  useQuest.setState(initial());
  // The gate is the first checkpoint, kept in memory for a retry.
  useQuest.setState({
    checkpoint: { id: 'C1', played: 0, health: COMBAT.maxHealth, q: newQuest(), pool: livePool.p },
  });
}

/** Continues from the saved checkpoint. False when there is nothing valid to continue from. */
export function resumeQuest(save: Save | null = readSave()): boolean {
  if (!save) return false;
  startHarbour();
  needRelease = false;
  holdNow = 0;
  sinceProgress = 0;
  lastObjective = undefined;
  doorQuiet = 0;
  const c = save.checkpoint;
  const at = CHECKPOINTS[c.id];
  placePlayer(at.x, at.z, at.yaw, 0, at.ground);
  harbourClock.played = c.played;
  harbourClock.running = c.id !== 'C1';
  livePool.p = { ...c.pool };
  useVitals.getState().reset(Math.max(MIN_HEALTH, Math.min(COMBAT.maxHealth, c.health)));
  useQuest.setState({ ...initial(), q: c.q, checkpoint: c, deaths: save.deaths, sluiceShut: c.pool.shut });
  return true;
}

export { newPool };
