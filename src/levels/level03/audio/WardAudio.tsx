/**
 * World 3's sound. It plays only what ./approved.ts allows.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { AudioContext as ThreeAudioContext, AudioListener } from 'three';
import { useApp } from '../../../core/appStore';
import { MAX_FRAME } from '../../../core/clock';
import { getAudioContext } from '../../../core/audio/context';
import { createEngine, type LoopSpec } from '../../../core/audio/engine';
import { useVolumes } from '../../../core/audio/settings';
import { body } from '../../../player/body';
import { RUNNING, STRIDE } from '../../../player/gait';
import { useVitals } from '../../../player/vitals';
import { breathVolume, createExertion, createMoves } from '../../level01/audio/scene';
import { behindOf, SOUNDS } from '../../level01/audio/sounds';
import { combatEvents, type CombatEvent } from '../../level01/combatEvents';
import { live, wardEvents, type WardEvent } from '../live';
import type { CardId } from '../quest/text';
import { useWard } from '../store';
import { ROOMS, roomAt } from '../ward.config';
import { WARD_SOUNDS } from './approved';
import { CHASE_HOLD, musicFor } from './score';

const allowed = (id: string) => WARD_SOUNDS.has(behindOf(id) ?? id);
const floorAt = (at: { x: number; z: number }) => {
  const room = roomAt(at);
  return room === 'yard' ? 'cobble' : ROOMS.find((r) => r.id === room)?.floor === 'wood' ? 'wood' : 'stone';
};
type Voice = readonly [id: string, rate: number, volume?: number];
/** The Watcher's recordings, slowed, are the Matron's; an orderly is cloth and boots. */
const VOICES: Record<string, Voice> = {
  'matron:heard': ['watcher.investigate', 0.82], 'matron:windup': ['watcher.attack', 0.85], 'matron:scream': ['watcher.chase', 1.25], 'matron:aim': ['watcher.growl', 0.75],
  'matron:charge': ['watcher.chase', 0.8], 'matron:crash': ['prop.crate.break', 0.7], 'matron:open': ['watcher.stunned', 0.85], 'matron:hurt': ['watcher.hit', 0.85], 'matron:glance': ['prop.metal.hit', 0.8], 'matron:died': ['watcher.retreat', 0.7],
  'orderly:noticed': ['watcher.growl', 1.35, 0.7], 'orderly:windup': ['bug.large.windup', 1.2, 0.8], 'orderly:hurt': ['action.impact', 0.9], 'orderly:died': ['bug.large.death', 1.15, 0.8],
  'ward:tray': ['prop.metal.hit', 1.15], 'ward:lamp': ['gun.dry', 0.6], 'ward:glimpse': ['watcher.step', 0.8], 'ward:door': ['door.close', 0.6], 'ward:opened': ['door.open', 0.8], 'ward:locked': ['door.locked', 1], 'ward:key': ['item.key', 1], 'ward:item': ['item.pickup', 1], 'ward:power': ['part.install', 1], 'matron:flinch': ['watcher.stunned', 0.85], 'ward:traySet': ['gun.dry', 1.3, 0.5],
};

/** The cards that are paper. The others are a wall, seven chairs and the place itself. */
const PAPER: ReadonlySet<CardId> = new Set<CardId>(['register', 'porter', 'chart1', 'chart2', 'chart3', 'ending']);
const ENDING = musicFor({ ended: true, fighting: false, hunted: false, prowling: false })!;

function createWardAudio(context: AudioContext) {
  const engine = createEngine({ context, sounds: SOUNDS, allows: allowed });
  const moves = createMoves();
  const exertion = createExertion();
  let walked = 0;
  let hits = useVitals.getState().hits;
  const steps = new Map<string, { x: number; z: number; far: number }>();
  engine.setVolumes(useVolumes.getState());
  // The music is long: it is fetched when it is first wanted.
  void engine.preload([...WARD_SOUNDS].filter((id) => !id.startsWith('music.')));
  let chase = 0;
  let creak = 12;
  const playing = () => useApp.getState().phase === 'playing';

  const onPhase = (phase: string, before: string | null) => {
    if (phase === 'playing') engine.resume();
    else if (phase === 'paused') engine.pause();
    else if (phase === 'complete') engine.setLoops({ music: ENDING });
    else {
      engine.stopAll(0.4);
      if (phase === 'over' && before === 'playing') engine.play('player.death');
      moves.reset();
      exertion.reset();
      steps.clear();
    }
  };
  onPhase(useApp.getState().phase, null);

  const onWard = (e: WardEvent) => {
    const voice = VOICES[`${e.who}:${e.what}`];
    if (voice) engine.play(voice[0], { position: { x: e.x, y: 1.5, z: e.z }, rate: voice[1], volume: voice[2] ?? 1 });
    if (e.what === 'power') for (const delay of [0.5, 0.8, 1.3]) engine.play('generator.spark', { position: { x: e.x, y: 1, z: e.z }, delay });
    // Instruments scatter after the tray.
    if (e.what === 'tray') for (const delay of [0.12, 0.3]) engine.play('prop.glass.break', { position: { x: e.x, y: 0.1, z: e.z }, delay, volume: 0.5 });
  };
  const onFight = (e: CombatEvent) => {
    if (e.kind === 'swing') engine.play('action.swing', { volume: e.heavy ? 1 : 0.8, rate: e.heavy ? 0.85 : 1 });
    else if (e.kind === 'staff') engine.play('action.impact', { volume: e.heavy ? 1 : 0.7, rate: e.heavy ? 0.9 : 1.05 });
    else if (e.kind === 'shot') engine.play(`gun.${e.gun}.shot`);
    else if (e.kind === 'dry') engine.play('gun.dry');
    else if (e.kind === 'reload') {
      if (e.phase === 'start') engine.play(`gun.${e.gun}.reload`);
      else if (e.phase === 'cancel') engine.stop(`gun.${e.gun}.reload`);
    } else if (e.kind === 'bullet' && e.on !== 'bug') engine.play('bullet.impact', { position: { x: e.x, y: e.y, z: e.z } });
    else if (e.kind === 'broke') engine.play('prop.crate.break', { position: { x: e.x, y: e.y, z: e.z } });
    else if (e.kind === 'bug') {
      const id = { noticed: 'bug.skitter', step: 'bug.skitter', windup: 'bug.attack', strike: null, hurt: 'bug.hurt', died: 'bug.death' }[e.what];
      if (id) engine.play(id, { position: { x: e.x, y: 0.3, z: e.z } });
    }
  };
  /** Boots, by how far each has gone: they are heard before they are seen. */
  const march = (id: string, at: { x: number; z: number }, length: number, sound: string, rate: number) => {
    const s = steps.get(id) ?? { ...at, far: 0 };
    s.far += Math.hypot(at.x - s.x, at.z - s.z);
    s.x = at.x;
    s.z = at.z;
    if (s.far > length) {
      s.far = 0;
      if (Math.hypot(at.x - body.x, at.z - body.z) < 24) engine.play(sound, { position: { x: at.x, y: 0.1, z: at.z }, rate });
    }
    steps.set(id, s);
  };
  const stops = [
    useVolumes.subscribe((v) => engine.setVolumes(v)),
    useApp.subscribe((now, then) => now.phase !== then.phase && onPhase(now.phase, then.phase)),
    wardEvents.on(onWard),
    useWard.subscribe((now, then) => {
      // A new run, or a continued one, sets everything at once: nobody's hands did that.
      if (now.run !== then.run) return;
      if (now.torch !== then.torch) engine.play(now.torch ? 'torch.on' : 'torch.off');
      if (now.card === then.card) return;
      if (now.card && PAPER.has(now.card)) engine.play('journal.open');
      else if (then.card && PAPER.has(then.card)) engine.play('journal.close');
    }),
    combatEvents.on(onFight),
  ];
  return {
    engine,
    tick(dt: number) {
      if (!playing()) return;
      const { card, keypad } = useWard.getState();
      const free = card === null && keypad === null;
      const speed = Math.hypot(body.vx, body.vz);
      const running = speed > RUNNING;
      if (free && body.y === 0) {
        walked += speed * dt;
        const length = running ? STRIDE.run : STRIDE.walk;
        if (walked > length / 2) {
          walked = 0;
          engine.play(`step.${floorAt(body)}`, { volume: running ? 1 : body.crouch > 0.5 ? 0.25 : 0.7, rate: running ? 1.07 : 1 });
        }
      }
      if (free) for (const m of moves.update(body.y, body.crouch, body.dash.left)) engine.play(m === 'land' ? 'player.land' : 'player.cloth', { volume: m === 'crouch' || m === 'stand' ? 0.6 : 1 });
      const now = useVitals.getState();
      if (now.hits > hits && now.v.health > 0) engine.play('player.hurt');
      hits = now.hits;
      if (free) for (const o of live.orderlies) if (o.state !== 'dead') march(o.id, o, 0.8, `behind.${floorAt(o)}`, 0.85);
      const m = live.matron;
      if (free && m && m.state !== 'dead') march('matron', m, 1.2, 'watcher.step', 0.85);

      const room = roomAt(body);
      const outside = room === 'yard';
      const loops: Record<string, LoopSpec & { id: string }> = {
        rain: { id: 'amb.rain', volume: outside ? 1 : room === 'lobby' || room === 'theatre' ? 0.35 : 0.16, lowpass: outside ? 20_000 : 520, fade: 2 },
      };
      if (m && m.state !== 'dead') loops.matron = { id: 'watcher.breath', position: { x: m.x, y: 2.1, z: m.z }, volume: 1, rate: 0.8, fade: 0.6 };
      if (useWard.getState().q.power) {
        // Heard through the whole building, as the screen says: a hum through walls, the engine itself beside it.
        const near = room === 'plant';
        loops.generator = { id: 'generator.run', position: { x: 14, y: 1, z: 0 }, volume: near ? 1 : 0.7, lowpass: near ? 20_000 : 700, fade: 1.5 };
      }
      if (!outside) loops.drip = { id: 'amb.drip', position: room === 'theatre' ? { x: 6, y: 1, z: -46 } : { x: -1.5, y: 1, z: -3 }, fade: 1.5 };
      const { alarm, q, boss } = useWard.getState();
      chase = alarm === 'hunted' ? CHASE_HOLD : Math.max(0, chase - dt);
      const tune = musicFor({ ended: q.ended, fighting: boss !== null, hunted: chase > 0, prowling: !!m && m.state !== 'dead' });
      if (tune) loops.music = tune;
      if (free && !outside && (creak -= dt) <= 0) {
        // Somewhere in the building, never beside him.
        creak = 14 + Math.random() * 20;
        const turn = Math.random() * Math.PI * 2;
        engine.play('amb.creak', { position: { x: body.x + Math.cos(turn) * 9, y: 2.5, z: body.z + Math.sin(turn) * 9 }, rate: 0.9 });
      }
      const breath = breathVolume(exertion.update(free && running, dt));
      if (breath > 0) loops.breath = { id: 'player.breath', volume: breath, fade: 0.8 };
      engine.setLoops(loops);
    },
    dispose() {
      for (const stop of stops) stop();
      engine.dispose();
    },
  };
}

export function WardAudio() {
  const camera = useThree((s) => s.camera);
  const audio = useRef<ReturnType<typeof createWardAudio> | null>(null);
  useEffect(() => {
    const context = getAudioContext();
    if (!context) return;
    ThreeAudioContext.setContext(context);
    const listener = new AudioListener();
    camera.add(listener);
    audio.current = createWardAudio(context);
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
