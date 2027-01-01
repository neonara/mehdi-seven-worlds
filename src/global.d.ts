interface Window {
  /** Present only with ?debug in World 2: its clock (seconds played, settable) and live state. */
  __harbour?: {
    street: typeof import('./levels/level02/choir/streetLive').liveStreet;
    body: typeof import('./player/body').body;
    clock: { played: number };
    state: typeof import('./levels/level02/store').useHarbour;
    choir: typeof import('./levels/level02/choir/live').liveChoir;
    undertow: typeof import('./levels/level02/undertow/state').liveUndertow;
    quest: typeof import('./levels/level02/quest/store').useQuest;
    /** Puts the player at (x, z) standing on whatever is under them up to `feet` (the top of a stair, the lamp room). */
    place: (x: number, z: number, yaw: number, feet?: number) => void;
  };
  /** Present only with ?debug in World 3: its live state, its staff, which doors are shut, and a way to stand somewhere. */
  __ward?: {
    store: typeof import('./levels/level03/store').useWard;
    live: typeof import('./levels/level03/live').live;
    doors: () => string[];
    place: (x: number, z: number, yaw: number) => void;
  };
  /** Present only with ?debug: where the story objects are. */
  __spots?: import('./levels/level01/interactables').Spot[];
  /** Present only with ?debug: the live story, for tests. */
  __story?: typeof import('./levels/level01/story/store').useGame;
  /** Present only with ?debug: health and stamina, and a way to strike the player. */
  __vitals?: typeof import('./player/vitals').useVitals;
  /** Present only with ?debug: the firearms found, so that tests can find one (nothing in play grants them yet). */
  __arsenal?: typeof import('./levels/level01/arsenal').useArsenal;
  /** Present only with ?debug: the weapon slots in hand. */
  __held?: { hold: Record<string, { pos: number[]; rot: number[]; scale: number }>; place: (id: 'handgun' | 'rifle') => void; guns: () => Record<string, unknown>; hand: import('three').Object3D; fired: (id: 'handgun' | 'rifle') => void };
  __finds?: { id: string; x: number; y: number; z: number; yaw: number }[];
  __breakables?: { list: () => { key: string; kind: string; x: number; y: number; z: number; top: number; broken: boolean }[] };
  __loadout?: typeof import('./levels/level01/loadout').useLoadout;
  /** Present only with ?debug: the bugs, and a way to place or wake one. */
  __bugs?: {
    list: () => { id: string; kind: 'crawler' | 'shellback'; state: string; x: number; z: number; yaw: number; health: number }[];
    place: (id: string, x: number, z: number, yaw?: number) => void;
    wake: (id: string) => void;
  };
  __score?: typeof import('./levels/level01/score').useScore;
  /** Present only with ?debug: how far the bell has been pulled. */
  __bell?: typeof import('./levels/level01/bell').useBell;
  /** Present only with ?debug: the event director's state, and a way to start one of its events. */
  __director?: ReturnType<typeof import('./levels/level01/director/debug').directorDebug>;
  __strike?: typeof import('./levels/level01/danger').strikePlayer;
  /** Present only with ?debug: how many sparks bursts there were, and how many sparks are alive. */
  __sparks?: { bursts: number; live: () => number };
  /** Present only with ?debug and ?watcher. */
  __watcher?: {
    get: () => {
      present: boolean;
      state: import('./levels/level01/watcher/brain').WatcherState;
      stage: import('./levels/level01/story/story').WatcherStage;
      x: number;
      z: number;
      yaw: number;
      clip: import('./levels/level01/watcher/animator').ClipName | null;
      grace: number;
      resolve: number;
      open: number;
      returning: boolean;
      /** The last blow that reached it: how many, and what the last did. */
      frozen: number;
      dying: number;
      dead: boolean;
      blow: import('./levels/level01/watcher/brain').BlowRecord;
      /** How it is shown reacting: bend in radians, flash 0 to 1, seconds of hit-stop left, and how fast it is drawn (1, or less in a slow beat). */
      react: { lean: number; flash: number; freeze: number; scale: number };
    };
    /** Sets its Resolve (and the segment it is in), for tests. */
    setResolve: (resolve: number) => void;
    place: (x: number, z: number, yaw: number) => void;
    reach: () => Record<string, { halfWidth: number; height: number }>;
    /** Where its face is drawn while a warning is up. */
    face: () => import('./ui/placeWarning').Face | null;
    /** Where its head is to be shot at. */
    head: () => { x: number; y: number; z: number; radius: number };
  };
  /** Present only with ?debug in the URL. */
  __game?: {
    getState: () => {
      x: number;
      y: number;
      z: number;
      /** Height of what the feet stand on: 0 in World 1, floors and stairs in World 2. */
      ground: number;
      yaw: number;
      pitch: number;
      vx: number;
      vy: number;
      vz: number;
      phase: string;
      /** Camera height and field of view, including the movement animation. */
      eye: number;
      fov: number;
      /** Metres the player is pressed into a collider. */
      crouch: number;
      overlap: number;
    };
    setPose: (x: number, z: number, yaw: number, pitch?: number) => void;
  };
  /** Present only with ?debug when the arms are on. */
  /** World 2's arms (level02/HarbourArms.tsx). */
  __carry?: () => {
    left: import('./player/arms/animator').ClipName;
    right: import('./player/arms/animator').ClipName;
    holds: { left: boolean; right: boolean };
    hands: { left: [number, number]; right: [number, number] };
  };
  /** Present only with ?debug: the weapon or ammunition on offer, by id. */
  __offer?: () => string | null;
  /** Present only with ?debug: what is being picked up, and how well the hand met it. */
  __pickup?: () => {
    id: string | null;
    phase: import('./core/pickup').PickupPhase | null;
    taken: number;
    cancelled: number;
    hold: import('./levels/level01/handling').Hold | null;
  };
  __arms?: {
    play: (action: import('./player/arms/animator').ArmsAction) => boolean;
    state: () => {
      visible: boolean;
      torch: boolean;
      lens: [number, number];
      beam: { from: [number, number]; at: [number, number]; reach: number; origin: number[] } | null;
      drift: number;
      /** Where the pipe's head is drawn, when the pipe is in the hand. */
      pipe: [number, number] | null;
      /** The strongest clip on each arm. */
      left: import('./player/arms/animator').ClipName;
      right: import('./player/arms/animator').ClipName;
      /** Where each wrist is drawn, 0 to 1 across and down the screen. */
      hands: { left: [number, number]; right: [number, number] };
    };
  };
  __renderStats?: () => {
    calls: number;
    triangles: number;
    geometries: number;
    textures: number;
    renderer: string;
  };
  /** Present only with ?debug or ?audiodebug. */
  __audio?: import('./core/audio/engine').Engine;
  /** Present only with ?debug or ?audiodebug, while the opening cinematic's own audio is open. */
  __cinematicAudio?: import('./core/audio/engine').Engine;
  /** Present only with ?debug or ?audiodebug: the opening's own sound parts (cinematic-only list). */
  __cinematicBeds?: import('./cinematic/bedPlayer').BedPlayer;
  /** Present only with ?debug: live renderer state for profiling scripts. */
  __three?: () => import('@react-three/fiber').RootState;
}
