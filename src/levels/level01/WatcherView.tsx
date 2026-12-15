/** Draws the Watcher, and carries what it does into the game. Its behaviour is in watcher/. */
import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { AnimationMixer, Group, PerspectiveCamera, SkinnedMesh, Vector3, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { useApp } from '../../core/appStore';
import { MAX_FRAME } from '../../core/clock';
import { MELEE } from '../../core/combat/config';
import { createNavigator } from '../../core/navigator';
import type { Face } from '../../ui/placeWarning';
import { body } from '../../player/body';
import { strikePlayer } from './danger';
import { collidersFor, wallsFor } from './level01.colliders';
import { BOUNDS } from './level01.config';
import { pipe } from './melee';
import { useScore } from './score';
import { inIntro, useGame } from './story/store';
import { useThreat } from './threat';
import { clipFor, createAnimator } from './watcher/animator';
import { feelsBlow, type World } from './watcher/brain';
import { applyLook } from './watcher/look';
import { createEncounter, stepEncounter, threat, watcherBody, watcherGuard, type Happening } from './watcher/encounter';
import { COVER, WAYPOINTS } from './watcher/posts';
import { WATCHER_URL } from './watcher/preview';
import { WATCHER } from './watcher/watcher.config';

function apply(happening: Happening) {
  const game = useGame.getState();
  if (happening.kind === 'say') game.speak(happening.lines, happening.urgent);
  else if (happening.kind === 'spotted') game.spotted();
  else if (happening.kind === 'escaped') useScore.getState().add('escape', 'watcher');
  else if (happening.kind === 'strike') strikePlayer(happening.damage, happening.id);
  else if (happening.kind === 'stunned') useScore.getState().add('stun', happening.id);
  else useScore.getState().add('dodge', happening.id);
}

function calm() {
  Object.assign(watcherBody, { x: 1e6, z: 1e6, radius: 0 });
  Object.assign(watcherGuard, { light: false, heavy: false });
  if (useThreat.getState().level !== 'calm') useThreat.setState({ level: 'calm', bearing: 0, face: null });
}

/** The hood and what is in it: how far up the head bone its middle is, and its size. */
const FACE_UP = 0.12;
const FACE_RADIUS = 0.27;
const point = new Vector3();

/** Where the face is drawn, in pixels, or null when it is behind the camera. */
function faceOnScreen(head: Object3D, camera: PerspectiveCamera, width: number, height: number): Face | null {
  camera.updateMatrixWorld();
  head.updateWorldMatrix(true, false);
  head.localToWorld(point.set(0, FACE_UP, 0)).applyMatrix4(camera.matrixWorldInverse);
  if (point.z > -0.1) return null;
  const r = (FACE_RADIUS / -point.z / Math.tan((camera.fov * Math.PI) / 360)) * (height / 2);
  point.applyMatrix4(camera.projectionMatrix);
  return { x: ((point.x + 1) / 2) * width, y: ((1 - point.y) / 2) * height, r };
}

export default function WatcherView() {
  const gltf = useLoader(GLTFLoader, WATCHER_URL, (loader) => loader.setMeshoptDecoder(MeshoptDecoder));
  const animator = useMemo(() => createAnimator(gltf.scene, gltf.animations), [gltf]);
  const churchOpen = useGame((s) => s.story.churchOpen);
  const group = useRef<Group>(null);
  const encounter = useRef(createEncounter());
  const run = useRef(-1);
  const drawn = useRef({ x: 0, z: 0, speed: 0, present: false });

  const world = useMemo<World>(() => {
    const doors = { churchOpen: false };
    const colliders = collidersFor(doors);
    return {
      navigator: createNavigator({ bounds: BOUNDS, radius: WATCHER.radius, waypoints: WAYPOINTS, colliders }),
      colliders,
      bounds: BOUNDS,
      lines: { walls: wallsFor(doors), cover: COVER },
      hiding: [],
    };
  }, []);
  useEffect(() => {
    const doors = { churchOpen };
    world.colliders = collidersFor(doors);
    world.lines = { walls: wallsFor(doors), cover: COVER };
    world.navigator.setColliders(world.colliders);
  }, [world, churchOpen]);

  useEffect(() => {
    // The mesh moves far from where its bounds were measured.
    gltf.scene.traverse((o) => (o.frustumCulled = false));
    applyLook(gltf.scene);
    animator.play('idle');
    return calm;
  }, [gltf, animator]);

  useEffect(() => {
    if (!new URLSearchParams(location.search).has('debug')) return;
    window.__watcher = {
      get: () => {
        const { watcher: w, grace } = encounter.current;
        return { present: w.present, state: w.state, stage: w.stage, x: w.x, z: w.z, yaw: w.yaw, clip: animator.clip, grace };
      },
      place: (x, z, yaw) => {
        const e = encounter.current;
        e.grace = 0;
        Object.assign(e.watcher, { x, z, yaw, present: true, stage: 'hunting', state: 'idle', time: 0, awareness: 0, path: [], route: [] });
      },
      reach: () => measure(gltf.scene, gltf.animations),
      face: () => useThreat.getState().face,
    };
    return () => {
      delete window.__watcher;
    };
  }, [gltf, animator]);

  useFrame(({ camera, size }, delta) => {
    const game = useGame.getState();
    if (game.run !== run.current) {
      // A new start or a fall: it forgets everything and has to find you again.
      run.current = game.run;
      encounter.current = createEncounter(Date.now());
      drawn.current.present = false;
    }
    const playing = useApp.getState().phase === 'playing';
    const active = playing && !inIntro(game.dialogue) && !game.story.complete;
    const e = encounter.current;
    const dt = Math.min(delta, MAX_FRAME);
    if (active) {
      const blows = pipe.hits.splice(0).map((kind) => ({ kind: 'melee' as const, stun: MELEE[kind].stun, heavy: kind === 'heavy' }));
      for (const happening of stepEncounter(e, body, game.story, world, dt, blows)) apply(happening);
    }

    const w = e.watcher;
    const model = group.current!;
    const last = drawn.current;
    model.visible = w.present;
    model.position.set(w.x, 0, w.z);
    // The model faces +Z; a yaw of 0 means facing -Z.
    model.rotation.y = w.yaw + Math.PI;
    if (active && w.present) {
      // Smoothed: it thinks 60 times a second, which need not match the screen.
      const raw = last.present && dt > 0 ? Math.hypot(w.x - last.x, w.z - last.z) / dt : 0;
      last.speed += (raw - last.speed) * Math.min(1, dt * 12);
      animator.play(clipFor(w.state, last.speed, w.stage === 'repelled'));
      animator.update(dt, last.speed);
    }
    Object.assign(last, { x: w.x, z: w.z, present: w.present, speed: w.present ? last.speed : 0 });

    if (!w.present || game.story.complete) return calm();
    Object.assign(watcherBody, { x: w.x, z: w.z, radius: WATCHER.bodyRadius });
    Object.assign(watcherGuard, { light: active && feelsBlow(w, false), heavy: active && feelsBlow(w, true) });
    const warning = playing ? threat(e, body) : { level: 'calm' as const, bearing: 0 };
    const shown = useThreat.getState();
    const head = gltf.scene.getObjectByName('head');
    const face = warning.level !== 'calm' && head ? faceOnScreen(head, camera as PerspectiveCamera, size.width, size.height) : null;
    const moved =
      !face || !shown.face
        ? face !== shown.face
        : Math.hypot(face.x - shown.face.x, face.y - shown.face.y) > 4 || Math.abs(face.r - shown.face.r) > 4;
    if (moved || warning.level !== shown.level || Math.abs(warning.bearing - shown.bearing) > 0.1)
      useThreat.setState({ ...warning, face });
    // After the player, so it acts on where they are this frame.
  }, -1);

  return (
    <group ref={group} visible={false}>
      <primitive object={gltf.scene} />
    </group>
  );
}

/** For tests: how far each animation reaches from where it stands, sampled at 30 a second. */
function measure(scene: Group, clips: Parameters<AnimationMixer['clipAction']>[0][]) {
  const copy = clone(scene);
  const mixer = new AnimationMixer(copy);
  const v = new Vector3();
  const out: Record<string, { halfWidth: number; height: number }> = {};
  for (const clip of clips as import('three').AnimationClip[]) {
    mixer.stopAllAction();
    mixer.clipAction(clip).play();
    let halfWidth = 0;
    let height = 0;
    for (let t = 0; t < clip.duration; t += 1 / 30) {
      mixer.setTime(t);
      copy.updateMatrixWorld(true);
      copy.traverse((o) => {
        if (!(o instanceof SkinnedMesh)) return;
        o.skeleton.update();
        for (let i = 0; i < o.geometry.attributes.position.count; i++) {
          o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld);
          halfWidth = Math.max(halfWidth, Math.abs(v.x));
          height = Math.max(height, v.y);
        }
      });
    }
    out[clip.name] = { halfWidth, height };
  }
  return out;
}
