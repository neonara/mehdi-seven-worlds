interface Window {
  /** Present only with ?debug: where the story objects are. */
  __spots?: import('./levels/level01/interactables').Spot[];
  /** Present only with ?debug: the live story, for tests. */
  __story?: typeof import('./levels/level01/story/store').useGame;
  /** Present only with ?debug: health and stamina, and a way to strike the player. */
  __vitals?: typeof import('./player/vitals').useVitals;
  __strike?: typeof import('./levels/level01/danger').strikePlayer;
  /** Present only with ?debug in the URL. */
  __game?: {
    getState: () => {
      x: number;
      y: number;
      z: number;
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
      overlap: number;
    };
    setPose: (x: number, z: number, yaw: number, pitch?: number) => void;
  };
  /** Present only with ?debug when the arms are on. */
  __arms?: {
    play: (action: import('./player/arms/animator').ArmsAction) => boolean;
    state: () => {
      visible: boolean;
      torch: boolean;
      lens: [number, number];
      beam: { from: [number, number]; at: [number, number]; reach: number; origin: number[] } | null;
      drift: number;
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
  /** Present only with ?debug: live renderer state for profiling scripts. */
  __three?: () => import('@react-three/fiber').RootState;
}
