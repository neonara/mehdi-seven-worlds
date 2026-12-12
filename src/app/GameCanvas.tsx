import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useRef } from 'react';
import { VillageScene } from '../levels/level01/VillageScene';
import { PLAYER } from '../player/player.config';

/** Calls back once shaders are compiled and a frame has been drawn. */
function FirstFrame({ onReady }: { onReady: () => void }) {
  const frames = useRef(0);
  const gl = useThree((s) => s.gl);
  useFrame(() => {
    if (++frames.current === 2) {
      gl.domElement.dataset.ready = 'true';
      onReady();
    }
  });
  return null;
}

export default function GameCanvas({ onReady }: { onReady: () => void }) {
  const lowQuality = window.matchMedia('(pointer: coarse)').matches;
  return (
    <Canvas
      className="game-canvas"
      dpr={[1, lowQuality ? 1.5 : 2]}
      gl={{ antialias: !lowQuality, powerPreference: 'high-performance' }}
      camera={{ fov: PLAYER.fov, near: 0.1, far: 200 }}
    >
      <VillageScene lowQuality={lowQuality} />
      <FirstFrame onReady={onReady} />
    </Canvas>
  );
}
