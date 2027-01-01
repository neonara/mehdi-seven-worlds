/**
 * World 2's sound: Mehdi's movement, the World 1 recordings reused here, the Choir's hum, the Undertow, and the
 * sea, puzzles and lights (approved.ts). The mix numbers are World 1's.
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
import { liveChoir, useChoir } from '../choir/live';
import { stands } from '../choir/street';
import { liveStreet } from '../choir/streetLive';
import { combatEvents } from '../../level01/combatEvents';
import { underRoof } from '../harbour.config';
import { liveBoat } from '../boat/state';
import { useQuest } from '../quest/store';
import { useHarbour } from '../store';
import { createUndertowSound, undertowLoops, UNDERTOW_SOUNDS } from '../undertow/sound';
import { liveUndertow } from '../undertow/state';
import { HARBOUR_SOUNDS } from './approved';
import { livePool } from '../pool';
import { createHarbourSteps, heardMoves, stepSound } from './footsteps';
import { createPlaceSound, placeLoops, PLACE_SOUNDS } from './place';
import { creakNear, createHurt, harbourLoops, pickedUp } from './scene';

const allowed = (id: string) => (HARBOUR_SOUNDS as readonly string[]).includes(id);
/** The rustle of clothes, as in World 1. */
const RUSTLE = { jump: { volume: 1 }, crouch: { volume: 0.6 }, stand: { volume: 0.6 }, dodge: { volume: 1, rate: 1.15 } };

/** The people of the street hum too. As one reaches, its note swells and climbs: that is the warning. */
function streetHum() {
  const ear = { x: body.x, z: body.z, yaw: body.yaw, roof: underRoof(body.x, body.z) };
  const loops = humLoops(liveStreet.st.people.map((f) => ({ id: f.id, outfit: f.outfit, x: f.x, z: f.z, y: f.y, state: stands(f) ? 'here' : 'gone' })), ear);
  for (const f of liveStreet.st.people) {
    const loop = Object.entries(loops).find(([k]) => k.includes(f.id))?.[1];
    if (loop && f.doing === 'reaching') Object.assign(loop, { rate: (loop.rate ?? 1) * 1.19, volume: Math.min(1.6, (loop.volume ?? 1) * 1.6), fade: 0.12 });
    else if (loop && f.doing === 'down') Object.assign(loop, { volume: (loop.volume ?? 1) * 0.5 });
  }
  return loops;
}

export function createHarbourAudio(context: AudioContext) {
  const engine = createEngine({ context, sounds: { ...SOUNDS, ...HUMS, ...UNDERTOW_SOUNDS, ...PLACE_SOUNDS }, allows: allowed });
  const steps = createHarbourSteps();
  const moves = createMoves();
  const exertion = createExertion();
  const creak = createOccasional(8, 11, 28);
  const hurt = createHurt();
  const undertow = createUndertowSound();
  const place = createPlaceSound();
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
      undertow.reset();
      place.reset();
    }
  };
  onPhase(useApp.getState().phase, null);

  const onStreet = (e: Parameters<Parameters<typeof liveStreet.listeners.add>[0]>[0]) => {
    if (e.kind === 'blow') engine.play('action.impact', { volume: e.heavy ? 1 : 0.75, rate: e.heavy ? 0.85 : 1 });
    else if (e.kind === 'freed') engine.play('harbour.lantern', { volume: 0.8 });
  };
  liveStreet.listeners.add(onStreet);
  const unsubscribe = [
    () => void liveStreet.listeners.delete(onStreet),
    combatEvents.on((e) => e.kind === 'swing' && engine.play('action.swing', { volume: e.heavy ? 1 : 0.8, rate: e.heavy ? 0.85 : 1 })),
    useVolumes.subscribe((v) => engine.setVolumes(v)),
    useApp.subscribe((now, then) => now.phase !== then.phase && onPhase(now.phase, then.phase)),
    // Only what is done in play: a retry or a continued run also changes these, and is not heard.
    // The flame catches again: the sound it made when it was first taken.
    useChoir.subscribe((now, then) => void (playing() && then.dark && !now.dark && useQuest.getState().q.lantern && engine.play('harbour.lantern', { volume: 0.7 }))),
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
      const { wet, tide } = useHarbour.getState();
      // A message card holds Mehdi still: he makes no sound but his breath, which settles.
      const free = useQuest.getState().card === null && !liveBoat.v;
      if (free) {
        const step = steps.update(body.x, body.z, body.ground, dt, wet, body.y === 0);
        if (step) engine.play(stepSound(step.floor), { volume: step.running ? 1 : body.crouch > 0.5 ? 0.35 : 0.7, rate: step.running ? 1.07 : 1 });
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
      const { f, plan } = liveUndertow;
      const heard = undertow.update(f, plan, dt);
      const { q, target, hold, sluiceShut } = useQuest.getState();
      const now = { q, target, hold, sluiceShut, pool: livePool.p, tide, wet };
      const around = place.update(now, dt, underRoof(body.x, body.z));
      for (const id of [...heard.stop, ...around.stop]) engine.stop(id, 0.25);
      for (const { id, ...how } of [...heard.play, ...around.play]) engine.play(id, how);
      const breath = breathVolume(exertion.update(free && Math.hypot(body.vx, body.vz) > RUNNING, dt));
      engine.setLoops({
        ...harbourLoops({ x: body.x, z: body.z, y: body.ground + body.y + PLAYER.eyeHeight, time, breath }),
        ...humLoops(liveChoir.c.members, { x: body.x, z: body.z, yaw: body.yaw, roof: underRoof(body.x, body.z) }),
        ...streetHum(),
        ...undertowLoops(f, q.lamp),
        ...placeLoops(now, body.x, body.z),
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
