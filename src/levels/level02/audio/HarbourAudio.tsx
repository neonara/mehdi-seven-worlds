/**
 * World 2's sound, as far as it goes: Mehdi's footsteps, using the four approved step recordings and nothing else. Every
 * other sound stays out until the listening sheet has been judged. The mix numbers are World 1's.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { useApp } from '../../../core/appStore';
import { MAX_FRAME } from '../../../core/clock';
import { getAudioContext } from '../../../core/audio/context';
import { createEngine } from '../../../core/audio/engine';
import { useVolumes } from '../../../core/audio/settings';
import { body } from '../../../player/body';
import { APPROVED_SOUNDS } from '../../level01/audio/approved';
import { SOUNDS } from '../../level01/audio/sounds';
import { useQuest } from '../quest/store';
import { useHarbour } from '../store';
import { createHarbourSteps } from './footsteps';

const STEPS = ['step.cobble', 'step.stone', 'step.wood', 'step.mud'] as const;
const allowed = (id: string) => (STEPS as readonly string[]).includes(id) && APPROVED_SOUNDS.has(id);

export function createHarbourAudio(context: AudioContext) {
  const engine = createEngine({ context, sounds: SOUNDS, allows: allowed });
  const steps = createHarbourSteps();
  engine.setVolumes(useVolumes.getState());
  void engine.preload([...STEPS]);

  const onPhase = (phase: string) => {
    if (phase === 'playing') engine.resume();
    else if (phase === 'paused' || phase === 'journal') engine.pause();
    else {
      engine.stopAll(0.3);
      steps.reset();
    }
  };
  onPhase(useApp.getState().phase);
  const unsubscribe = [
    useVolumes.subscribe((v) => engine.setVolumes(v)),
    useApp.subscribe((now, then) => now.phase !== then.phase && onPhase(now.phase)),
  ];

  return {
    engine,
    tick(dt: number) {
      if (useApp.getState().phase !== 'playing') return;
      // A message card holds Mehdi still: no stride, so no step.
      if (useQuest.getState().card !== null) return void steps.reset();
      const step = steps.update(body.x, body.z, body.ground, dt, useHarbour.getState().wet, body.y === 0);
      if (step) engine.play(`step.${step.floor}`, { volume: step.running ? 1 : body.crouch > 0.5 ? 0.35 : 0.7, rate: step.running ? 1.07 : 1 });
    },
    dispose() {
      for (const stop of unsubscribe) stop();
      engine.dispose();
    },
  };
}

export function HarbourAudio() {
  const audio = useRef<ReturnType<typeof createHarbourAudio> | null>(null);
  useEffect(() => {
    const context = getAudioContext();
    // No Web Audio: the game plays on in silence.
    if (!context) return;
    audio.current = createHarbourAudio(context);
    if (new URLSearchParams(location.search).has('debug')) window.__audio = audio.current.engine;
    return () => {
      delete window.__audio;
      audio.current?.dispose();
      audio.current = null;
    };
  }, []);
  useFrame((_, delta) => audio.current?.tick(Math.min(delta, MAX_FRAME)));
  return null;
}
