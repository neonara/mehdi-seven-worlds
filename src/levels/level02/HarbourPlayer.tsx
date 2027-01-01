/** Connects the player to the harbour: tide, depth, the current, floors and stairs, drowning, and the story. */
import { useEffect, useMemo, useRef } from 'react';
import { useApp } from '../../core/appStore';
import { moveWithCollision, type Collider } from '../../core/collision';
import { blocksAt, type Banded } from '../../core/terrain';
import { tideAt } from '../../core/tide';
import { worldActions } from '../../core/worldActions';
import { body, placePlayer } from '../../player/body';
import { PlayerController } from '../../player/PlayerController';
import { PLAYER } from '../../player/player.config';
import { useVitals } from '../../player/vitals';
import { CHOIR_COLLIDERS, liveChoir, resetChoir, tickChoir } from './choir/live';
import { liveStreet, pipeHeld, resetStreet, STREET_COLLIDERS, tickStreet } from './choir/streetLive';
import { settleWaiting, WAITING_COLLIDERS } from './choir/waiting';
import { LANDING } from './boat/boat.config';
import { BOAT_COLLIDER, resetBoat, tickBoat } from './boat/live';
import { liveBoat } from './boat/state';
import { prepareCurrent } from './current';
import { BOUNDS, CLOCK_STARTS_AT_Z, COLLIDERS, DROWN, TIDE } from './harbour.config';
import { COTTAGE_DOOR, DOOR } from './quest/quest';
import { useQuest } from './quest/store';
import { harbourClock, useHarbour } from './store';
import { resetUndertow, skipClosing, tickUndertow, UNDERTOW_COLLIDER } from './undertow/live';
import { liveUndertow, useUndertow } from './undertow/state';
import { aimFor, depthAt, drift, paceIn, shelterFor, supportAt, wetness } from './water';

/** The tower door, solid until there is fuel, and again while the Undertow is out there. */
const DOOR_COLLIDER: Banded = { kind: 'box', x: DOOR.x, z: DOOR.z, width: DOOR.width, depth: DOOR.depth, rotation: 0 };
/** The cottage's, shut only then: there is nowhere to wait it out. */
const COTTAGE_COLLIDER: Banded = { kind: 'box', x: COTTAGE_DOOR.x, z: COTTAGE_DOOR.z, width: 0.4, depth: COTTAGE_DOOR.width, rotation: 0 };

export function HarbourPlayer() {
  const run = useHarbour((s) => s.run);
  const barred = useUndertow((s) => s.on);
  const doorOpen = useQuest((s) => s.q.paraffin) && !barred;
  const safe = useRef({ x: body.x, z: body.z });
  /** Seconds out of their depth, for drowning. */
  const under = useRef(0);
  // The current's map of the way round walls takes a moment to build: do it now, not in the first deep water.
  useMemo(prepareCurrent, []);
  useEffect(() => {
    safe.current = { x: body.x, z: body.z };
    under.current = 0;
    resetChoir();
    resetStreet();
    resetUndertow();
    resetBoat();
  }, [run]);
  useEffect(() => {
    worldActions.use = () => useQuest.getState().act();
    worldActions.dismiss = () => void (skipClosing() || useQuest.getState().dismiss());
    worldActions.strikes = () => pipeHeld(useQuest.getState().q);
    worldActions.heal = () => useQuest.getState().heal();
    return () => {
      worldActions.use = null;
      worldActions.dismiss = null;
      worldActions.heal = null;
      worldActions.strikes = null;
    };
  }, []);
  useEffect(() => {
    if (!new URLSearchParams(location.search).has('debug')) return;
    window.__harbour = {
      clock: harbourClock,
      state: useHarbour,
      quest: useQuest,
      choir: liveChoir,
      street: liveStreet,
      body,
      undertow: liveUndertow,
      place: (x, z, yaw, feet = 20) => {
        placePlayer(x, z, yaw, 0, supportAt(x, z, feet, harbourClock.played));
        safe.current = { x, z };
      },
    };
    return () => {
      delete window.__harbour;
    };
  }, []);

  const colliders = useMemo<readonly Collider[]>(() => [...COLLIDERS, ...CHOIR_COLLIDERS, ...STREET_COLLIDERS, ...WAITING_COLLIDERS, UNDERTOW_COLLIDER, BOAT_COLLIDER, ...(doorOpen ? [] : [DOOR_COLLIDER]), ...(barred ? [COTTAGE_COLLIDER] : [])], [doorOpen, barred]);
  const terrain = useMemo(() => (x: number, z: number, feet: number) => liveBoat.v ? body.ground : supportAt(x, z, feet, harbourClock.played), []);
  const pace = useMemo(() => () => paceIn(useHarbour.getState().wet), []);

  return (
    <PlayerController
      colliders={colliders}
      bounds={BOUNDS}
      terrain={terrain}
      pace={pace}
      onFrame={(player, dt) => {
        if (!harbourClock.running && player.z < CLOCK_STARTS_AT_Z) harbourClock.running = true;
        if (harbourClock.running) harbourClock.played += dt;
        if (tickBoat(dt)) {
          // In the boat nothing reaches him, and he touches nothing.
          safe.current = { x: LANDING.x, z: LANDING.z };
          under.current = 0;
          useQuest.getState().tick(dt, player.x, player.z, player.ground, player.yaw, true);
          const tide = tideAt(TIDE, harbourClock.played).phase;
          const shown = useHarbour.getState();
          if (shown.wet !== 'dry' || shown.tide !== tide) shown.set({ wet: 'dry', tide });
          return true;
        }
        const feet = player.ground + player.y;
        const wet = wetness(depthAt(player.x, player.z, feet, harbourClock.played));
        if (wet !== 'deep' && player.y === 0) safe.current = { x: player.x, z: player.z };
        if (wet === 'deep') {
          // The current carries a swimmer back to where they last stood, or to the nearest refuge or shore.
          const solid = colliders.filter((c) => blocksAt(c as Banded, feet));
          const to = shelterFor(player, safe.current, harbourClock.played);
          const p = moveWithCollision(player, drift(player, to, dt, aimFor(player, to)), PLAYER.radius, solid, BOUNDS);
          player.x = p.x;
          player.z = p.z;
        }
        // Out of their depth for long enough, a swimmer drowns: a little at first, then steadily. It is never instant.
        under.current = wet === 'deep' ? under.current + dt : Math.max(0, under.current - dt * 2);
        if (under.current > DROWN.after) {
          const v = useVitals.getState().v;
          const health = Math.max(0, v.health - DROWN.perSecond * dt);
          useVitals.setState({ v: { ...v, health } });
          if (health <= 0) useQuest.getState().drown();
        }
        const embraced = tickChoir(dt, colliders);
        settleWaiting(useQuest.getState().q);
        tickStreet(dt, useQuest.getState().q, colliders);
        const held = tickUndertow(dt) || embraced;
        useQuest.getState().tick(dt, player.x, player.z, player.ground, player.yaw, held);
        const tide = tideAt(TIDE, harbourClock.played).phase;
        const shown = useHarbour.getState();
        if (shown.wet !== wet || shown.tide !== tide) shown.set({ wet, tide });
        // A message open on the screen holds the player still, and so do the embrace and the closing scene.
        return held || useQuest.getState().card !== null || useApp.getState().phase !== 'playing';
      }}
    />
  );
}
