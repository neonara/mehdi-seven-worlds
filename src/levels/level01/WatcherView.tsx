/** Draws the Watcher, and carries what it does into the game. Its behaviour is in watcher/. */
import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { AnimationMixer, Group, PerspectiveCamera, Quaternion, SkinnedMesh, Vector3, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { useApp } from '../../core/appStore';
import { MAX_FRAME } from '../../core/clock';
import { createNavigator } from '../../core/navigator';
import type { Face } from '../../ui/placeWarning';
import { body } from '../../player/body';
import { kick } from '../../player/kick';
import { combatEvents } from './combatEvents';
import { strikePlayer } from './danger';
import { collidersFor, wallsFor } from './level01.colliders';
import { BOUNDS } from './level01.config';
import { freeze, powerOwned } from './freeze';
import { pipe } from './melee';
import { bullets } from './targets';
import { useScore } from './score';
import { inIntro, useGame } from './story/store';
import { useThreat } from './threat';
import { clipFor, createAnimator } from './watcher/animator';
import { feelsBlow, type BlowRecord, type Stimulus, type World } from './watcher/brain';
import { applyLook, flashLook } from './watcher/look';
import * as reaction from './watcher/reaction';
import { createEncounter, stepEncounter, threat, watcherBody, watcherGuard, watcherHead, watcherSignal, type Happening } from './watcher/encounter';
import { COVER, WAYPOINTS } from './watcher/posts';
import { WATCHER_FOE } from './watcher/power';
import { WATCHER_URL } from './watcher/preview';
import { WATCHER } from './watcher/watcher.config';

function apply(happening: Happening) {
  const game = useGame.getState();
  if (happening.kind === 'say') game.speak(happening.lines, happening.urgent);
  else if (happening.kind === 'spotted') game.spotted();
  else if (happening.kind === 'escaped') useScore.getState().add('escape', 'watcher');
  else if (happening.kind === 'strike') strikePlayer(happening.damage, happening.id);
  else if (happening.kind === 'stunned') useScore.getState().add('stun', happening.id);
  else if (happening.kind === 'driven') useScore.getState().add('driven', happening.id);
  else if (happening.kind === 'frozen') freeze.spend(WATCHER.freeze.cooldown);
  else if (happening.kind === 'killed') {
    useScore.getState().add('driven', happening.id);
    game.fell(WATCHER_FOE);
  } else if (happening.kind === 'back') game.tell('The Watcher is back');
  else if (happening.kind === 'blow') return;
  else useScore.getState().add('dodge', happening.id);
}

/** The bones a blow bends, and how much of the bend each takes. */
const BENDS = ['hips', 'spine', 'chest', 'head'] as const;
const turned = new Quaternion();
const parent = new Quaternion();
const axis = new Vector3();

/**
 * Bends the Watcher back, away from you, by `angle` radians shared along its spine. The angle is in world
 * space, so it leans the same way however it is facing; the animation rewrites the bones each frame.
 */
function bend(bones: readonly (Object3D | undefined)[], angle: number, dx: number, dz: number) {
  if (!angle) return;
  axis.set(dz, 0, -dx).normalize();
  bones.forEach((bone, i) => {
    if (!bone?.parent) return;
    turned.setFromAxisAngle(axis, angle * WATCHER.react.share[BENDS[i]]);
    bone.parent.getWorldQuaternion(parent);
    bone.quaternion.premultiply(parent).premultiply(turned).premultiply(parent.invert());
  });
}

function calm() {
  Object.assign(watcherBody, { x: 1e6, z: 1e6, radius: 0 });
  watcherHead.radius = 0;
  Object.assign(watcherGuard, { light: false, heavy: false });
  watcherSignal.present = false;
  watcherSignal.speed = 0;
  if (useThreat.getState().level !== 'calm') useThreat.setState({ level: 'calm', bearing: 0, resolve: 1, face: null });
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

/** How far down it goes as it dies, in metres: more than its height. */
const SINK = 2.6;
/** How brightly it is lit while the power holds it, against 1 for a blow landing. */
const HELD_GLOW = 0.45;

export default function WatcherView() {
  const gltf = useLoader(GLTFLoader, WATCHER_URL, (loader) => loader.setMeshoptDecoder(MeshoptDecoder));
  const animator = useMemo(() => createAnimator(gltf.scene, gltf.animations), [gltf]);
  const churchOpen = useGame((s) => s.story.churchOpen);
  const group = useRef<Group>(null);
  const encounter = useRef(createEncounter());
  const run = useRef(-1);
  const drawn = useRef({ x: 0, z: 0, speed: 0, present: false });
  const react = useRef(reaction.newReaction());
  /** A blow that staggers it plays the reel again from the start, even if it was already reeling. */
  const reel = useRef(false);
  const lit = useRef(0);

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
        const r = react.current;
        return {
          present: w.present,
          state: w.state,
          stage: w.stage,
          x: w.x,
          z: w.z,
          yaw: w.yaw,
          clip: animator.clip,
          grace,
          resolve: w.resolve,
          frozen: w.frozen,
          dying: w.dying,
          dead: w.dead,
          open: w.open,
          returning: w.returning,
          blow: { ...w.blow },
          react: { lean: reaction.lean(r), flash: reaction.flash(r), freeze: r.freeze, scale: kick.timeScale() },
        };
      },
      setResolve: (resolve) => void (encounter.current.watcher.resolve = resolve),
      place: (x, z, yaw) => {
        const e = encounter.current;
        e.grace = 0;
        Object.assign(e.watcher, { x, z, yaw, present: true, stage: 'hunting', state: 'idle', time: 0, awareness: 0, path: [], route: [] });
        Object.assign(e.watcher, { resolve: WATCHER.resolve.max, frozen: 0, dying: 0, dead: false, open: 0, staggerLock: 0, hard: false, brace: 0, returning: false, struck: false, knock: { x: 0, z: 0, left: 0 } });
      },
      reach: () => measure(gltf.scene, gltf.animations),
      face: () => useThreat.getState().face,
      head: () => ({ ...watcherHead }),
    };
    return () => {
      delete window.__watcher;
    };
  }, [gltf, animator]);

  const bones = useMemo(() => BENDS.map((name) => gltf.scene.getObjectByName(name)), [gltf]);

  /** A pipe blow has reached it: show it, and jolt the player's view as the pipe meets something. */
  const landed = (b: BlowRecord) => {
    reaction.blow(react.current, b);
    // A flinch leaves the clip alone; a stagger or a break plays the reel again from the start.
    reel.current = b.kind !== 'flinch';
    combatEvents.emit({ kind: 'blow', blow: b });
    kick.landed(b.kind === 'stagger' ? (b.heavy ? 'heavy' : 'light') : b.kind);
  };

  useFrame(({ camera, size }, delta) => {
    const game = useGame.getState();
    if (game.run !== run.current) {
      // A new start or a fall: it forgets everything and has to find you again.
      run.current = game.run;
      freeze.reset();
      encounter.current = createEncounter(Date.now());
      drawn.current.present = false;
      react.current = reaction.newReaction();
      flashLook(gltf.scene, 0);
      lit.current = 0;
    }
    const playing = useApp.getState().phase === 'playing';
    const active = playing && !inIntro(game.dialogue) && !game.story.complete;
    const e = encounter.current;
    const dt = Math.min(delta, MAX_FRAME);
    if (active) {
      const blows: Stimulus[] = pipe.hits.splice(0).map((kind) => ({ kind: 'melee' as const, heavy: kind === 'heavy' }));
      // Bullets only make it flinch; at most one is shown per tick, so a burst does not stack them.
      if (bullets.hits > 0) blows.push({ kind: 'bullet' });
      bullets.hits = 0;
      for (; bullets.blasts > 0; bullets.blasts--) blows.push({ kind: 'blast' });
      for (; bullets.headshots > 0; bullets.headshots--) blows.push({ kind: 'blast', head: true });
      const casting = freeze.tick(dt);
      if (casting) blows.push({ kind: 'freeze' });
      const swings = e.swing;
      let caught = false;
      for (const happening of stepEncounter(e, body, game.story, world, dt, blows, powerOwned())) {
        if (happening.kind === 'frozen') caught = true;
        if (happening.kind === 'blow') landed(happening.blow);
        else {
          apply(happening);
          if (happening.kind === 'driven' || happening.kind === 'killed') combatEvents.emit({ kind: 'driven' });
        }
      }
      if (casting && !caught) game.tell('The Watcher is out of reach');
      if (e.swing !== swings) combatEvents.emit({ kind: 'windup' });
    }

    const w = e.watcher;
    const model = group.current!;
    const last = drawn.current;
    model.visible = w.present;
    // Dying, it goes down into the ground once it has stopped reeling.
    const sunk = w.dying > 0 ? Math.max(0, 1 - w.dying / WATCHER.death.sink) : 0;
    model.position.set(w.x, -SINK * sunk, w.z);
    // The model faces +Z; a yaw of 0 means facing -Z.
    model.rotation.y = w.yaw + Math.PI;
    if (active && w.present) {
      // Smoothed: it thinks 60 times a second, which need not match the screen.
      const raw = last.present && dt > 0 ? Math.hypot(w.x - last.x, w.z - last.z) / dt : 0;
      last.speed += (raw - last.speed) * Math.min(1, dt * 12);
      // Held by the power it keeps the very pose it was caught in; a blow then only lights it up.
      const held = w.frozen > 0;
      if (!held) animator.play(clipFor(w.state, last.speed, w.stage === 'repelled'), reel.current);
      reel.current = false;
      // Held nearly still for a few frames as the pipe lands, then bent back, then lit up for a moment.
      const rate = reaction.step(react.current, dt) * kick.timeScale();
      if (!held) animator.update(dt * rate, last.speed);
      if (!held) bend(bones, reaction.lean(react.current), react.current.dx, react.current.dz);
      const glow = Math.max(held ? HELD_GLOW : 0, reaction.flash(react.current));
      if (glow > 0 || lit.current > 0) flashLook(gltf.scene, glow);
      lit.current = glow;
    }
    Object.assign(last, { x: w.x, z: w.z, present: w.present, speed: w.present ? last.speed : 0 });

    if (!w.present || game.story.complete) return calm();
    Object.assign(watcherBody, { x: w.x, z: w.z, radius: WATCHER.bodyRadius });
    Object.assign(watcherGuard, { light: active && feelsBlow(w, false), heavy: active && feelsBlow(w, true) });
    Object.assign(watcherSignal, { present: active, state: w.state, speed: last.speed });
    const warning = playing ? threat(e, body) : { level: 'calm' as const, bearing: 0, resolve: 1 };
    const shown = useThreat.getState();
    const head = bones[BENDS.indexOf('head')];
    if (head) {
      head.updateWorldMatrix(true, false);
      head.localToWorld(point.set(0, FACE_UP, 0));
      Object.assign(watcherHead, { x: point.x, y: point.y, z: point.z, radius: FACE_RADIUS });
    }
    const face = warning.level !== 'calm' && head ? faceOnScreen(head, camera as PerspectiveCamera, size.width, size.height) : null;
    const moved =
      !face || !shown.face
        ? face !== shown.face
        : Math.hypot(face.x - shown.face.x, face.y - shown.face.y) > 4 || Math.abs(face.r - shown.face.r) > 4;
    if (moved || warning.level !== shown.level || Math.abs(warning.bearing - shown.bearing) > 0.1 || Math.abs(warning.resolve - shown.resolve) > 0.001)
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
