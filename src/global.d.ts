interface Window {
  /** Present only with ?debug in the URL. */
  __game?: {
    getState: () => { x: number; z: number; yaw: number; pitch: number; phase: string };
    setPose: (x: number, z: number, yaw: number) => void;
  };
}
