import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { AudioContext as ThreeAudioContext, AudioListener } from 'three';
import { getAudioContext } from '../../../core/audio/context';
import { MAX_FRAME } from '../../../core/clock';
import { createGameAudio } from './runtime';

/** The one listener, carried by the player's camera, and the sound of the level. */
export function GameAudio() {
  const camera = useThree((s) => s.camera);
  const audio = useRef<ReturnType<typeof createGameAudio> | null>(null);

  useEffect(() => {
    const context = getAudioContext();
    // No Web Audio: the game plays on in silence.
    if (!context) return;
    ThreeAudioContext.setContext(context);
    const listener = new AudioListener();
    camera.add(listener);
    const query = new URLSearchParams(location.search);
    audio.current = createGameAudio(context, query.has('debug') && query.has('allsounds'));
    if (query.has('debug') || query.has('audiodebug')) window.__audio = audio.current.engine;
    return () => {
      delete window.__audio;
      audio.current?.dispose();
      audio.current = null;
      camera.remove(listener);
      listener.gain.disconnect();
    };
  }, [camera]);

  useFrame((_, delta) => audio.current?.tick(Math.min(delta, MAX_FRAME)));
  return null;
}
