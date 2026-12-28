/**
 * World 2's sound: Mehdi's movement, the World 1 recordings reused here and the Choir's hum (approved.ts). The water, the lights and the
 * machinery have no approved recordings yet, so they are silent. The mix numbers are World 1's.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { AudioContext as ThreeAudioContext, AudioListener } from 'three';
import { useApp } from '../../../core/appStore';
import { MAX_FRAME } from '../../../core/clock';
import { getAudioContext } from '../../../core/audio/context';
import { createEngine } from '../../../core/audio/engine';
import { useVolumes } from '../../../core/audio/settings';
import { body } from '../../../player/body';
import { RUNNING } from '../../../player/gait';
import { PLAYER } from '../../../player/player.config';
import { useVitals } from '../../../player/vitals';
import { breathVolume, createExertion, createMoves, createOccasional } from '../../level01/audio/scene';
import { SOUNDS } from '../../level01/audio/sounds';
import { HUMS, humLoops } from '../choir/hum';
import { liveChoir } from '../choir/live';
import { underRoof } from '../harbour.config';
import { useQuest } from '../quest/store';
import { useHarbour } from '../store';
import { HARBOUR_SOUNDS } from './approved';
import { createHarbourSteps, heardMoves } from './footsteps';
import { creakNear, createHurt, harbourLoops, pickedUp } from './scene';

const allowed = (id: string) => (HARBOUR_SOUNDS as readonly string[]).includes(id);
/** The rustle of clothes, as in World 1. */
const RUSTLE = { jump: { volume: 1 }, crouch: { volume: 0.6 }, stand: { volume: 0.6 }, dodge: { volume: 1, rate: 1.15 } };

export function createHarbourAudio(context: AudioContext) {
  const engine = createEngine({ context, sounds: { ...SOUNDS, ...HUMS }, allows: allowed });
  const steps = createHarbourSteps();
  const moves = createMoves();
  const exertion = createExertion();
  const creak = createOccasional(8, 11, 28);
  const hurt = createHurt();
  let time = 0;
  engine.setVolumes(useVolumes.getState());
  void engine.preload(HARBOUR_SOUNDS);

  const playing = () => useApp.getState().phase === 'playing';

  const onPhase = (phase: string, before: string | null) => {
    if (phase === 'playing') engine.resume();
    else if (phase === 'paused' || phase === 'journal') engine.pause();
    else {
      engine.stopAll(0.3);
      if (phase === 'over' && before === 'playing') engine.play('player.death');
      steps.reset();
      moves.reset();
      exertion.reset();
      creak.reset();
      hurt.reset();
    }
  };
  onPhase(useApp.getState().phase, null);

  const unsubscribe = [
    useVolumes.subscribe((v) => engine.setVolumes(v)),
    useApp.subscribe((now, then) => now.phase !== then.phase && onPhase(now.phase, then.phase)),
    // Only what is done in play: a retry or a continued run also changes these, and is not heard.
    useQuest.subscribe((now, then) => {
      if (!playing()) return;
      if (now.q !== then.q && pickedUp(now.q, then.q)) engine.play('item.pickup');
      if (now.card !== then.card) engine.play(now.card ? 'journal.open' : 'journal.close');
    }),
  ];

  return {
    engine,
    tick(dt: number) {
      if (!playing()) return;
      time += dt;
      const { wet } = useHarbour.getState();
      // A message card holds Mehdi still: he makes no sound but his breath, which settles.
      const free = useQuest.getState().card === null;
      if (free) {
        const step = steps.update(body.x, body.z, body.ground, dt, wet, body.y === 0);
        if (step) engine.play(`step.${step.floor}`, { volume: step.running ? 1 : body.crouch > 0.5 ? 0.35 : 0.7, rate: step.running ? 1.07 : 1 });
        for (const move of heardMoves(moves.update(body.y, body.crouch, body.dash.left), wet)) {
          if (move === 'land') engine.play('player.land');
          else engine.play('player.cloth', RUSTLE[move]);
        }
      } else {
        steps.reset();
        moves.reset();
      }
      if (hurt.update(useVitals.getState().v.health, dt)) engine.play('player.hurt');
      if (creak.update(dt, !free)) {
        const position = creakNear(body.x, body.z);
        if (position) engine.play('amb.creak', { position });
      }
      const breath = breathVolume(exertion.update(free && Math.hypot(body.vx, body.vz) > RUNNING, dt));
      engine.setLoops({
        ...harbourLoops({ x: body.x, z: body.z, y: body.ground + body.y + PLAYER.eyeHeight, time, breath }),
        ...humLoops(liveChoir.c.members, { x: body.x, z: body.z, yaw: body.yaw, roof: underRoof(body.x, body.z) }),
      });
    },
    dispose() {
      for (const stop of unsubscribe) stop();
      engine.dispose();
    },
  };
}

/** The one listener, carried by the player's camera, and the sound of the harbour. */
export function HarbourAudio() {
  const camera = useThree((s) => s.camera);
  const audio = useRef<ReturnType<typeof createHarbourAudio> | null>(null);
  useEffect(() => {
    const context = getAudioContext();
    // No Web Audio: the game plays on in silence.
    if (!context) return;
    ThreeAudioContext.setContext(context);
    const listener = new AudioListener();
    camera.add(listener);
    audio.current = createHarbourAudio(context);
    const query = new URLSearchParams(location.search);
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
