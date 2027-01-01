import { useEffect, useMemo, useRef } from 'react';
import { placePlayer } from '../../player/body';
import { PlayerController } from '../../player/PlayerController';
import { findTarget, spot, SPOTS } from './interactables';
import { inBox } from '../../core/collision';
import { useBroken } from './breakables';
import { collidersFor, wallsFor } from './level01.colliders';
import { COLLIDER_OF } from './props';
import { BOUNDS, BUILDINGS, SPAWN } from './level01.config';
import { useScore } from './score';
import { watcherBody } from './watcher/encounter';
import { WATCHER } from './watcher/watcher.config';
import { inIntro, playedSeconds, useGame } from './story/store';
import { handling, letGo, stepHandling } from './handling';
import { busy } from '../../core/pickup';
import { useApp } from '../../core/appStore';
import { useMap } from '../../ui/mapStore';
import { tickLive } from './director/live';
import { snapshotOf } from './director/snapshot';
import { input } from '../../core/input';
import { useVitals } from '../../player/vitals';
import { newPull, stepPull, useBell, type Pull } from './bell';

/** How much more progress, at least, is worth writing to the story store. */
const BELL_COMMIT = 0.05;

/** Connects the player to the story: what blocks them, what they point at, when they are held still. */
export function StoryPlayer() {
  const churchOpen = useGame((s) => s.story.churchOpen);
  const wasIntro = useRef(false);
  const pull = useRef<{ run: number; pull: Pull; committed: number }>({ run: -1, pull: newPull(), committed: 0 });
  useEffect(() => letGo, []);
  useEffect(() => {
    if (new URLSearchParams(location.search).has('debug')) window.__spots = SPOTS;
  }, []);
  // The Watcher's body goes first, so that walls have the last word on where you end up.
  // What has been broken no longer stands in the way (the Watcher's own map is not changed).
  const broken = useBroken((s) => s.keys);
  const colliders = useMemo(() => {
    const gone = new Set([...broken].map((key) => COLLIDER_OF.get(key)));
    return [watcherBody, ...collidersFor({ churchOpen }).filter((c) => !gone.has(c))];
  }, [churchOpen, broken]);
  const walls = useMemo(() => wallsFor({ churchOpen }), [churchOpen]);

  const stepBell = (game: ReturnType<typeof useGame.getState>, locked: boolean, dt: number) => {
    const p = pull.current;
    const hits = useVitals.getState().hits;
    if (p.run !== game.run) {
      // A new run, or a resumed one: pick up where the save left the rope.
      p.run = game.run;
      p.pull = newPull(game.story.bellProgress, hits);
      p.committed = game.story.bellProgress;
      useBell.setState({ progress: p.pull.progress, pulling: false, staggered: false });
    }
    if (game.story.bellRung) {
      if (useBell.getState().pulling) useBell.setState({ pulling: false });
      return;
    }
    const aimed = !locked && game.target === 'bell';
    p.pull = stepPull(p.pull, dt, { held: input.use, aimed, hits });
    const { progress, pulling, stagger } = p.pull;
    const shown = useBell.getState();
    if (shown.progress !== progress || shown.pulling !== pulling || shown.staggered !== stagger > 0) {
      useBell.setState({ progress, pulling, staggered: stagger > 0 });
    }
    // The story keeps the rope in steps, and at once when it stops or rings.
    if (progress >= 1 || progress - p.committed >= BELL_COMMIT || (!pulling && progress > p.committed)) {
      p.committed = progress;
      game.setBell(progress);
    }
  };

  return (
    <PlayerController
      colliders={colliders}
      bounds={BOUNDS}
      // Absent, it is far off and without size: nothing to keep clear of.
      dodgeThreat={() => (watcherBody.radius > 0 ? { x: watcherBody.x, z: watcherBody.z, reach: WATCHER.attack.reach } : null)}
      onFrame={(body, dt) => {
        const game = useGame.getState();
        game.tick(dt);
        useScore.getState().tick(dt);
        const intro = inIntro(game.dialogue);
        const locked = intro || game.story.complete;
        if (intro) {
          const ease = 1 - Math.exp(-0.18 * dt);
          body.yaw += (SPAWN.yaw - body.yaw) * ease;
          body.pitch += (0 - body.pitch) * ease;
        } else if (wasIntro.current) {
          placePlayer(SPAWN.x, SPAWN.z, SPAWN.yaw);
        }
        wasIntro.current = intro;
        if (game.story.complete) {
          // The ending cards play over the altar, where the fragment lay.
          const altar = spot('fragment');
          const turn = Math.atan2(body.x - altar.x, body.z - altar.z) - body.yaw;
          const ease = 1 - Math.exp(-1.6 * dt);
          body.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * ease;
          body.pitch += (-0.25 - body.pitch) * ease;
        }
        if (!locked) {
          // Being inside a building is what shows what is in it on the map.
          for (const b of BUILDINGS) if (b.enterable && !game.story.explored.includes(b.id) && inBox(body, { kind: 'box', x: b.x, z: b.z, width: b.width, depth: b.depth, rotation: b.rotation })) game.explore(b.id);
        }
        if (locked) letGo();
        else stepHandling(body, dt, walls);
        // Nothing else is offered while the hands are at something.
        game.setTarget(locked || busy(handling.current?.pickup ?? null) ? null : findTarget(body, body.yaw, useGame.getState().story, walls));
        stepBell(game, locked, dt);
        // The village decides what, if anything, happens next. Nothing while the game is not being played.
        const blocked = locked || !!game.over || useApp.getState().phase !== 'playing' || useMap.getState().open;
        tickLive(snapshotOf(game.story, playedSeconds(), game.left, blocked), dt);
        return locked;
      }}
    />
  );
}
