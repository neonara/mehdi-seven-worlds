/** Reads the game as the director needs it: one place that knows both sides. */
import { body } from '../../../player/body';
import { COMPONENTS, type StoryState } from '../story/story';
import { lightsOn } from '../props';
import { isIndoors, zoneOf } from './zones';
import type { Snapshot } from './types';

export function lampDistance(x: number, z: number, power: boolean): number {
  let nearest = Infinity;
  for (const l of lightsOn(power)) nearest = Math.min(nearest, Math.hypot(l.x - x, l.z - z));
  return nearest;
}

export function snapshotOf(story: StoryState, played: number, left: number, blocked: boolean): Snapshot {
  const zone = zoneOf(body.x, body.z);
  return {
    played,
    left,
    x: body.x,
    z: body.z,
    yaw: body.yaw,
    speed: Math.hypot(body.vx, body.vz),
    zone,
    indoors: isIndoors(zone),
    lampDistance: lampDistance(body.x, body.z, story.generatorOn),
    blocked,
    story: {
      hasFlashlight: story.items.includes('flashlight'),
      flashlightOn: story.flashlightOn,
      components: COMPONENTS.filter((c) => story.items.includes(c)).length,
      generatorOn: story.generatorOn,
      churchOpen: story.churchOpen,
      hasKey: story.items.includes('key'),
      bellRung: story.bellRung,
      complete: story.complete,
    },
    hostileDistance: Infinity,
  };
}
