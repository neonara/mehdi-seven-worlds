import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { lazy, Suspense, useDeferredValue, useRef, useState } from 'react';
import { useWorld } from '../core/activeWorld';
import { useApp } from '../core/appStore';
import { QUALITY, type Quality } from '../core/quality';
import { useQuality } from '../core/qualityStore';
import { VillageScene } from '../levels/level01/VillageScene';
import { PLAYER } from '../player/player.config';
import { AutoQuality } from './AutoQuality';
import { DebugStats } from './DebugStats';
import { PostEffects } from './post/PostEffects';

/** World 2's scene: its own chunk, fetched only when World 2 is entered. */
const HarbourScene = lazy(() => import('../levels/level02/HarbourScene'));
/** World 3's, likewise. */
const WardScene = lazy(() => import('../levels/level03/WardScene'));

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

/**
 * The world, at the graphics level whose textures have arrived. A new level can need others, and waiting for them
 * here would empty the boundary below: deferred, the old level stays on screen until the new one is ready.
 */
function World({ number, quality: wanted }: { number: number; quality: Quality }) {
  const quality = useDeferredValue(wanted);
  if (number === 3) return <WardScene quality={quality} />;
  return number === 2 ? <HarbourScene quality={quality} /> : <VillageScene quality={quality} />;
}

export default function GameCanvas({ onReady }: { onReady: () => void }) {
  const quality = useQuality((s) => s.quality);
  // App remounts this canvas when the world changes, so the scene is chosen once.
  const [world] = useState(() => useWorld.getState().number);
  const profile = QUALITY[quality];
  // Behind a menu the village is a still picture, which saves a phone's battery.
  const live = useApp((s) => s.phase === 'loading' || s.phase === 'ready' || s.phase === 'playing');
  // Anti-aliasing is fixed once the WebGL context exists.
  const [antialias] = useState(profile.antialias);
  return (
    <Canvas
      className="game-canvas"
      frameloop={live ? 'always' : 'demand'}
      dpr={Math.min(window.devicePixelRatio, profile.pixelRatio)}
      gl={{ antialias, powerPreference: 'high-performance' }}
      camera={{ fov: PLAYER.fov, near: 0.1, far: 200 }}
    >
      {/* One boundary, so "ready" is only reported once textures and models are in. */}
      <Suspense fallback={null}>
        <World number={world} quality={quality} />
        <FirstFrame onReady={onReady} />
      </Suspense>
      {/* Inside the same Canvas and renderer: off on Low, or with ?post=off (post/post.config). */}
      <PostEffects quality={quality} />
      <AutoQuality />
      <DebugStats />
    </Canvas>
  );
}
