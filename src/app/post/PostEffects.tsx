/**
 * The cinematic pass, inside the one existing Canvas. While mounted the composer draws
 * each frame (priority 1, so the plain render stops) and the renderer's own tone mapping
 * is switched off; the same ACES Filmic curve is applied here instead, after bloom.
 * Unmounted, everything goes back to how it was.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, Noise, ToneMapping, Vignette } from '@react-three/postprocessing';
import { BlendFunction, ToneMappingMode } from 'postprocessing';
import { useEffect, useMemo } from 'react';
import { QUALITY, type Quality } from '../../core/quality';
import { ColdGradeEffect } from './ColdGradeEffect';
import { POST, postLevel } from './post.config';

/**
 * The composer calls the renderer several times a frame, so the counters would only show
 * the last full-screen pass. Count the whole frame instead (read by ?debug's __renderStats).
 */
function WholeFrameStats() {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    gl.info.autoReset = false;
    return () => {
      gl.info.autoReset = true;
    };
  }, [gl]);
  useFrame(() => gl.info.reset(), -1000);
  return null;
}

export function PostEffects({ quality }: { quality: Quality }) {
  const level = postLevel(quality);
  const grade = useMemo(() => (level === 'off' ? null : new ColdGradeEffect(POST.grade)), [level]);
  useEffect(() => () => grade?.dispose(), [grade]);
  if (level === 'off' || !grade) return null;

  const full = level === 'full';
  const { bloom, vignette, noise } = POST;
  return (
    <>
      <WholeFrameStats />
      <EffectComposer multisampling={QUALITY[quality].antialias ? 4 : 0}>
        <Bloom
          mipmapBlur
          luminanceThreshold={bloom.threshold}
          luminanceSmoothing={bloom.smoothing}
          intensity={bloom.intensity}
          radius={bloom.radius}
          resolutionScale={full ? 1 : bloom.reducedScale}
        />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <primitive object={grade} />
        <Vignette offset={vignette.offset} darkness={vignette.darkness} />
        {full ? <Noise premultiply blendFunction={BlendFunction.ADD} opacity={noise.opacity} /> : <></>}
      </EffectComposer>
    </>
  );
}
