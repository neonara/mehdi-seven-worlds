/** Connects the player to the harbour: tide, depth, the current, floors and stairs. */
import { useEffect, useMemo, useRef } from 'react';
import { moveWithCollision } from '../../core/collision';
import { blocksAt } from '../../core/terrain';
import { tideAt } from '../../core/tide';
import { body, placePlayer } from '../../player/body';
import { PlayerController } from '../../player/PlayerController';
import { PLAYER } from '../../player/player.config';
import { BOUNDS, COLLIDERS, TIDE } from './harbour.config';
import { harbourClock, useHarbour } from './store';
import { depthAt, drift, paceIn, shelterFor, supportAt, wetness } from './water';

export function HarbourPlayer() {
  const run = useHarbour((s) => s.run);
  const safe = useRef({ x: body.x, z: body.z });
  useEffect(() => {
    safe.current = { x: body.x, z: body.z };
  }, [run]);
  useEffect(() => {
    if (!new URLSearchParams(location.search).has('debug')) return;
    window.__harbour = {
      clock: harbourClock,
      state: useHarbour,
      place: (x, z, yaw, feet = 20) => {
        placePlayer(x, z, yaw, 0, supportAt(x, z, feet, harbourClock.played));
        safe.current = { x, z };
      },
    };
    return () => {
      delete window.__harbour;
    };
  }, []);

  const terrain = useMemo(() => (x: number, z: number, feet: number) => supportAt(x, z, feet, harbourClock.played), []);
  const pace = useMemo(() => () => paceIn(useHarbour.getState().wet), []);

  return (
    <PlayerController
      colliders={COLLIDERS}
      bounds={BOUNDS}
      terrain={terrain}
      pace={pace}
      onFrame={(player, dt) => {
        harbourClock.played += dt;
        const feet = player.ground + player.y;
        const wet = wetness(depthAt(player.x, player.z, feet, harbourClock.played));
        if (wet !== 'deep' && player.y === 0) safe.current = { x: player.x, z: player.z };
        if (wet === 'deep') {
          // The current carries a swimmer back to where they last stood, or to the nearest refuge or shore.
          const solid = COLLIDERS.filter((c) => blocksAt(c, feet));
          const to = shelterFor(player, safe.current, harbourClock.played);
          const p = moveWithCollision(player, drift(player, to, dt), PLAYER.radius, solid, BOUNDS);
          player.x = p.x;
          player.z = p.z;
        }
        const tide = tideAt(TIDE, harbourClock.played).phase;
        const shown = useHarbour.getState();
        if (shown.wet !== wet || shown.tide !== tide) shown.set({ wet, tide });
        return false;
      }}
    />
  );
}
