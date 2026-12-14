import { useEffect, useMemo, useRef } from 'react';
import { placePlayer } from '../../player/body';
import { PlayerController } from '../../player/PlayerController';
import { findTarget, SPOTS } from './interactables';
import { collidersFor, wallsFor } from './level01.colliders';
import { BOUNDS, SPAWN } from './level01.config';
import { useScore } from './score';
import { FAR_LIGHT } from './StoryLights';
import { inIntro, useGame } from './story/store';

/** Connects the player to the story: what blocks them, what they point at, when they are held still. */
export function StoryPlayer() {
  const churchOpen = useGame((s) => s.story.churchOpen);
  const escaped = useGame((s) => s.story.escaped);
  const wasIntro = useRef(false);
  useEffect(() => {
    if (new URLSearchParams(location.search).has('debug')) window.__spots = SPOTS;
  }, []);
  const colliders = useMemo(() => collidersFor({ churchOpen, escaped }), [churchOpen, escaped]);
  const walls = useMemo(() => wallsFor({ churchOpen, escaped }), [churchOpen, escaped]);

  return (
    <PlayerController
      colliders={colliders}
      bounds={BOUNDS}
      onFrame={(body, dt) => {
        const game = useGame.getState();
        game.tick(dt);
        useScore.getState().tick(dt);
        const intro = inIntro(game.dialogue);
        const locked = intro || game.story.escaped;
        if (intro) {
          const ease = 1 - Math.exp(-0.18 * dt);
          body.yaw += (SPAWN.yaw - body.yaw) * ease;
          body.pitch += (0 - body.pitch) * ease;
        } else if (wasIntro.current) {
          placePlayer(SPAWN.x, SPAWN.z, SPAWN.yaw);
        }
        wasIntro.current = intro;
        if (game.story.escaped) {
          // Turn towards the forest path and the light on it.
          const turn = Math.atan2(body.x - FAR_LIGHT.x, body.z - FAR_LIGHT.z) - body.yaw;
          const ease = 1 - Math.exp(-1.6 * dt);
          body.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * ease;
          body.pitch += (0.02 - body.pitch) * ease;
        }
        game.setTarget(locked ? null : findTarget(body, body.yaw, game.story, walls));
        return locked;
      }}
    />
  );
}
