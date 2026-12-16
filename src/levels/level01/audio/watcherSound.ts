/**
 * What the Watcher sounds like, from what its brain reports: its steps, its growl and breath, and the
 * cues for noticing, spotting and losing you. The fight sounds (windup, stagger, retreat) come from
 * the combat events instead, see runtime.ts.
 */
import type { Position } from '../../../core/audio/engine';
import type { WatcherEvent, WatcherState } from '../watcher/brain';
import type { SoundId } from './sounds';

export interface Threat {
  present: boolean;
  state: WatcherState;
  x: number;
  z: number;
  /** Metres to the player. */
  distance: number;
  /** Metres per second. */
  speed: number;
}

export interface Cue {
  id: SoundId;
  position: Position;
}

const BASE: Record<WatcherState, number> = {
  idle: 0.3,
  patrol: 0.3,
  return: 0.2,
  alert: 0.55,
  investigate: 0.6,
  search: 0.7,
  stunned: 0.35,
  withdraw: 0.1,
  chase: 1,
  attack: 1,
};

/** 0..1, for the heartbeat: rises with how close it is and how much it knows. */
export function danger(threat: Threat | null) {
  if (!threat?.present) return 0;
  const near = Math.max(0, Math.min(1, (20 - threat.distance) / 15));
  return BASE[threat.state] * near;
}

export const chasing = (threat: Threat | null) => !!threat?.present && (threat.state === 'chase' || threat.state === 'attack');

const CUES: Partial<Record<WatcherEvent, SoundId>> = {
  noticed: 'watcher.investigate',
  spotted: 'watcher.chase',
  lost: 'watcher.investigate',
  windup: 'watcher.attack',
  stunned: 'watcher.stunned',
  'check-hiding': 'watcher.investigate',
  'found-hiding': 'watcher.chase',
  retreating: 'watcher.retreat',
};

const QUIET: ReadonlySet<WatcherState> = new Set<WatcherState>(['idle', 'patrol', 'search', 'return', 'withdraw']);

/** Metres within which it can be heard breathing. */
const BREATH_RANGE = 9;
const QUIET_OR_LISTENING: ReadonlySet<WatcherState> = new Set<WatcherState>([...QUIET, 'alert', 'investigate']);

export function createWatcherSound(random: () => number = Math.random) {
  let walked = 0;
  let growlIn = 6;
  let breathIn = 3;
  const spoke = new Map<SoundId, number>();
  let clock = 0;

  return {
    /** `struck` is true on the frame a melee blow lands. */
    update(events: readonly WatcherEvent[], threat: Threat, dt: number, struck = false): Cue[] {
      clock += dt;
      if (!threat.present) return [];
      const position = { x: threat.x, y: 1.9, z: threat.z };
      const cues: Cue[] = [];
      const say = (id: SoundId, apart = 3) => {
        if (clock - (spoke.get(id) ?? -Infinity) < apart) return;
        spoke.set(id, clock);
        cues.push({ id, position });
      };

      if (struck) say('watcher.hit', 0.5);
      // One voice per moment: the first event that has a sound wins.
      const voiced = events.map((e) => CUES[e]).find((id) => id !== undefined);
      if (voiced) say(voiced);

      walked += threat.speed * dt;
      const stride = threat.speed > 3 ? 2 : 1.3;
      if (walked >= stride) {
        walked %= stride;
        cues.push({ id: 'watcher.step', position: { ...position, y: 0.1 } });
      }

      growlIn -= dt;
      if (growlIn <= 0) {
        growlIn = 11 + random() * 14;
        if (!voiced && QUIET.has(threat.state)) say('watcher.growl', 8);
      }

      // Close and not hunting you: something breathing in the dark.
      breathIn -= dt;
      if (breathIn <= 0) {
        breathIn = 6 + random() * 6;
        if (!voiced && threat.distance < BREATH_RANGE && QUIET_OR_LISTENING.has(threat.state)) say('watcher.breath', 5);
      }
      return cues;
    },
  };
}
