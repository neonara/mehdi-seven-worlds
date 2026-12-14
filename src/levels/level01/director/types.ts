import type { Seeded } from './rng';
import type { Zone } from './zones';

/** The families from the design: A atmosphere, B uneasy, E environment. */
export type Category = 'A' | 'B' | 'E';

export type EventId =
  | 'lamp-stutter'
  | 'church-knock'
  | 'room-remembers'
  | 'footsteps-behind'
  | 'lit-window'
  | 'torch-stutter'
  | 'mist-comes-in';

/** What an event touches. Two events never share a channel at once. */
export type Channel = 'light' | 'door' | 'sound' | 'prop' | 'window' | 'fog' | 'torch';

/** Where the story has got to. Events are allowed by phase, with a ceiling on how strong. */
export type Phase = 0 | 1 | 2 | 3 | 4 | 5;

/** What the director is told about the game, once a frame. Nothing here is live state it could change. */
export interface Snapshot {
  /** Seconds actually played: the mission clock's own count. */
  played: number;
  /** Whole seconds left on the mission clock. */
  left: number;
  x: number;
  z: number;
  yaw: number;
  /** Metres a second on the ground. */
  speed: number;
  zone: Zone;
  indoors: boolean;
  /** Metres to the nearest lamp that is burning. */
  lampDistance: number;
  /** The intro, the ending, a closed game: nothing starts, nothing is tracked. */
  blocked: boolean;
  story: {
    hasFlashlight: boolean;
    flashlightOn: boolean;
    /** Generator parts the player is carrying or has fitted. */
    components: number;
    generatorOn: boolean;
    churchOpen: boolean;
    hasKey: boolean;
    bellRung: boolean;
    complete: boolean;
  };
  /** Metres to the nearest hostile creature. Infinity while none exists, which is always for now. */
  hostileDistance: number;
}

export type Params = Record<string, number | string>;

export interface FollowState {
  /** Metres walked since the last step behind. */
  walked: number;
  moving: boolean;
  stoppedAt: number;
  /** Set once the one late step after he stopped has been played. */
  lateStep: boolean;
}

export interface Active {
  id: EventId;
  start: number;
  duration: number;
  params: Params;
  follow?: FollowState;
}

/** One footfall to play behind the player. */
export interface FollowStep {
  x: number;
  z: number;
  /** Seconds from now. */
  delay: number;
  running: boolean;
}

/** A change to the world that stays, which the player may find on coming back. */
export interface Change {
  house: 'house-a' | 'house-b';
  kind: 'chair' | 'radio';
}

export interface RoomWatch {
  /** Seconds spent inside. */
  inside: number;
  /** When the player last walked out, or null while inside or never in. */
  leftAt: number | null;
}

export interface DirectorState extends Seeded {
  seed: number;
  now: number;
  decideAt: number;
  tension: number;
  /** Events the player has lived through: the village feels stranger the more there are. */
  uneasy: number;
  counts: Partial<Record<EventId, number>>;
  last: Partial<Record<EventId, number>>;
  /** The categories of the last three events, newest last. */
  recent: Category[];
  lastEnd: { at: number; intensity: number } | null;
  active: Active[];
  lampsUsed: number[];
  changes: Change[];
  lastChangeHouse: Change['house'] | null;
  // Not saved: what the director has been watching.
  rooms: Record<Change['house'], RoomWatch>;
  walked: number;
  stillFor: number;
  darkTorch: number;
  trail: { x: number; z: number }[];
  trailFrom: { x: number; z: number } | null;
  steps: FollowStep[];
}

export interface Ctx {
  s: DirectorState;
  snap: Snapshot;
  now: number;
}

export interface EventDef {
  id: EventId;
  name: string;
  category: Category;
  /** 1 is a whisper; 4 would be something that can hurt. */
  intensity: 1 | 2 | 3 | 4;
  channels: readonly Channel[];
  phases: readonly Phase[];
  /** Most times in one run. */
  max: number;
  /** Least seconds between two starts of this event. */
  cooldown: number;
  /** Chance per second of starting while eligible, before the repeat penalty. */
  rate: number;
  duration: number;
  eligible: (c: Ctx) => boolean;
  /** The parameters of this showing, or null to decline. `force` skips the picking rules. */
  begin: (c: Ctx, force: boolean) => Params | null;
  update?: (c: Ctx, a: Active, dt: number) => void;
}
