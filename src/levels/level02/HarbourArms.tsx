/**
 * Mehdi's arms in World 2: the arms World 1 uses, with the storm lantern in the right hand, and in the left the paraffin can and,
 * at the end, the key fragment. Between the beacon and the paraffin the left has World 1's pipe.
 * What they do is chosen by player/arms/animator; this draws it, hangs what is carried from the hands, and lights them by
 * the lantern's own flame.
 */
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  AnimationClip, AnimationMixer, Color, Group, MathUtils, Matrix4, Quaternion, ShaderChunk, Vector3,
  type AnimationAction, type Mesh, type MeshStandardMaterial, type Object3D, type PerspectiveCamera, type WebGLRenderer,
} from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { useApp } from '../../core/appStore';
import { MAX_FRAME } from '../../core/clock';
import { CARRY_CLIP_SECONDS, CLIP_SECONDS, PIPE_CLIP_SECONDS, createArmsAnimator, type ArmsFrame, type ClipName, type Side } from '../../player/arms/animator';
import { createSway } from '../../player/arms/sway';
import { body } from '../../player/body';
import { createGait } from '../../player/gait';
import { kick } from '../../player/kick';
import { useVitals } from '../../player/vitals';
import { pipe, useSwing } from '../level01/melee';
import { burning } from './choir/flame';
import { liveChoir } from './choir/live';
import { pipeHeld } from './choir/streetLive';
import { FRAGMENT_URL, keyFragment } from './look/keyFragment';
import { paraffinCan } from './look/paraffin';
import { LANTERN_HOLD, stormLantern } from './look/stormLantern';
import { useQuest } from './quest/store';

const FOLDER = `${import.meta.env.BASE_URL}assets/characters/`;
const ARMS_URL = `${FOLDER}mehdi-arms-pipe.glb`;
const CARRY_URL = `${FOLDER}mehdi-arms-carry.glb`;

/** As in World 1's ArmsView: the view the arms were posed for, clear of the near plane, in front of every wall. */
const ARMS_FOV = 58;
const SCALE = 2;
const IN_FRONT = 0.05;
/** Dark cloth goes pure blue at night under the game's tone mapping; this keeps it navy (ArmsView). */
const CLOTH_TINT = new Color(7, 3, 0.85);
/** Both as posed (scripts/assets/lantern/carry.py). */
const LANTERN_SCALE = 0.8;
const CAN_SCALE = 0.8;
/** The key fragment is held by its stem: its size, and how far its middle stands above the fist's. */
const PIECE_SCALE = 0.55;
const PIECE_UP = 0.068;
/** Turned about its stem until its ring faces the eye. */
const PIECE_FACE = 1.45;
/** The top of the can's handle, in its own metres. */
const CAN_HOLD = 0.333;
/** The flame, in the lantern's own metres. */
const FLAME = 0.13;
/** How much of the head's tilt what hangs from the hands follows: at 0 it always hangs true, and leaves the view. */
const TILT = 0.55;
/** How much of the room's lamps the arms take once the lantern is carried. Its light is placed by the head, for the room. */
const ROOM_LIGHT = 0.1;
/** The most any one lamp lights them: hands held up to the hanging lantern would otherwise burn out to white. */
const MOST = 1.6;
/** The flame's strength on the hands, a hand's length away and drawn at SCALE. */
const GLOW = 0.9;
const X = new Vector3(1, 0, 0);

const LENGTHS = { ...CLIP_SECONDS, ...CARRY_CLIP_SECONDS, ...PIPE_CLIP_SECONDS } as Partial<Record<ClipName, number>>;
const SUFFIX: Record<Side, string> = { left: 'L', right: 'R' };
const narrow = (renderer: WebGLRenderer) => renderer.getContext().depthRange(0, IN_FRONT);
const restore = (renderer: WebGLRenderer) => renderer.getContext().depthRange(0, 1);
const inFront = (o: Object3D) => {
  o.frustumCulled = false;
  if (!(o as Mesh).isMesh) return;
  o.onBeforeRender = narrow;
  o.onAfterRender = restore;
};

const POINT = 'getPointLightInfo( pointLight, geometryPosition, directLight );';

/** The room's lamps turned down, and the flame in the hand put in their place. */
function byLantern(material: MeshStandardMaterial, lit: { room: { value: number }; flame: { value: Vector3 }; glow: { value: Color } }) {
  if (!ShaderChunk.lights_fragment_begin.includes(POINT)) throw new Error('Arms: the lighting shader has changed');
  const lights = ShaderChunk.lights_fragment_begin.replace(POINT, `${POINT}\n\t\tdirectLight.color *= uRoom / (1. + max(directLight.color.r, max(directLight.color.g, directLight.color.b)) / ${MOST.toFixed(1)});`);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uRoom: lit.room, uFlame: lit.flame, uGlow: lit.glow });
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uRoom; uniform vec3 uFlame, uGlow;')
      .replace(
        '#include <lights_fragment_begin>',
        `${lights}
        { vec3 to = uFlame - geometryPosition; float d2 = dot(to, to);
          directLight.direction = to / sqrt(d2); directLight.color = uGlow / (d2 + .05); directLight.visible = true;
          RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight); }`,
      );
  };
  material.customProgramCacheKey = () => 'arms-by-lantern';
}

function prepare(gltf: GLTF, carry: GLTF) {
  // Its own copy: World 1 changes the materials of the one it loads.
  const model = cloneSkinned(gltf.scene);
  const lit = { room: { value: 1 }, flame: { value: new Vector3() }, glow: { value: new Color(0, 0, 0) } };
  const torch = model.getObjectByName('Torch');
  const hands = { left: model.getObjectByName('handL'), right: model.getObjectByName('handR') };
  const marks = { left: carry.scene.getObjectByName('CanHold'), right: carry.scene.getObjectByName('LanternHold') };
  if (!torch || !hands.left || !hands.right || !marks.left || !marks.right) throw new Error(`Arms model ${ARMS_URL} or ${CARRY_URL} is missing a part`);
  torch.visible = false;
  const steel = model.getObjectByName('Pipe');
  if (!steel) throw new Error(`Arms model ${ARMS_URL} has no pipe`);
  const holds = { left: marks.left.clone(), right: marks.right.clone() };
  hands.left.add(holds.left);
  hands.right.add(holds.right);
  const materials: MeshStandardMaterial[] = [];
  model.traverse((o) => {
    inFront(o);
    if (!(o as Mesh).isMesh) return;
    const own = ((o as Mesh).material as MeshStandardMaterial).clone();
    const base = ((o as Mesh).material as MeshStandardMaterial).userData.base as Color | undefined;
    if (base) own.color.copy(base);
    if (/^arm_(cloth|hem)/.test(own.name)) own.color.multiply(CLOTH_TINT);
    byLantern(own, lit);
    (o as Mesh).material = own;
    materials.push(own);
  });
  const mixer = new AnimationMixer(model);
  const actions = { left: {}, right: {} } as Record<Side, Partial<Record<ClipName, AnimationAction>>>;
  for (const name of Object.keys(LENGTHS) as ClipName[]) {
    const clip = [...gltf.animations, ...carry.animations].find((a) => a.name === name);
    if (!clip || Math.abs(clip.duration - LENGTHS[name]!) > 0.02) throw new Error(`Arms model: animation ${name} is missing or has the wrong length`);
    for (const side of ['left', 'right'] as const) {
      const tracks = clip.tracks.filter((t) => t.name.split('.')[0].endsWith(SUFFIX[side]));
      const action = mixer.clipAction(new AnimationClip(`${name}.${side}`, clip.duration, tracks));
      action.play().setEffectiveWeight(0);
      actions[side][name] = action;
    }
  }
  return { model, steel, holds, lit, mixer, actions, dispose: () => materials.forEach((m) => m.dispose()) };
}

/** What hangs from a hand: along the handle, and down. */
function createHung(hold: Object3D, length: number) {
  const group = new Group();
  group.visible = false;
  const [x, y, z, at] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  const m = new Matrix4();
  const q = new Quaternion();
  return {
    group,
    /** `up` is the way up in the space the group is in; `space` takes the world into it. */
    hang(space: Matrix4, up: Vector3, turn: number) {
      m.multiplyMatrices(space, hold.matrixWorld);
      at.setFromMatrixPosition(m);
      x.setFromMatrixColumn(m, 0);
      y.copy(up).normalize();
      x.addScaledVector(y, -x.dot(y)).normalize();
      z.crossVectors(x, y);
      group.quaternion.setFromRotationMatrix(m.makeBasis(x, y, z)).multiply(q.setFromAxisAngle(y.set(0, 1, 0), turn));
      group.position.copy(at).addScaledVector(up, -length);
    },
  };
}

export function HarbourArms() {
  const [gltf, carry, found] = useLoader(GLTFLoader, [ARMS_URL, CARRY_URL, FRAGMENT_URL]);
  const arms = useMemo(() => prepare(gltf, carry), [gltf, carry]);
  const things = useMemo(() => {
    const [lantern, can, piece] = [stormLantern(), paraffinCan(true), keyFragment(found.scene)];
    lantern.group.scale.setScalar(LANTERN_SCALE);
    can.group.scale.setScalar(CAN_SCALE);
    const hung = { right: createHung(arms.holds.right, LANTERN_HOLD * LANTERN_SCALE), left: createHung(arms.holds.left, CAN_HOLD * CAN_SCALE) };
    hung.right.group.add(lantern.group);
    hung.left.group.add(can.group);
    // Held, not hung: its stem lies along the grip and its face is turned to the eye.
    const held = new Group();
    held.position.x = PIECE_UP;
    held.rotation.set(0, PIECE_FACE, -Math.PI / 2, 'ZYX');
    held.scale.setScalar(PIECE_SCALE);
    held.add(piece.model);
    arms.holds.left.add(held);
    [lantern.group, can.group, held].forEach((g) => g.traverse(inFront));
    return { lantern, can, hung, held, piece };
  }, [arms, found]);
  useEffect(() => () => void (arms.dispose(), things.lantern.dispose(), things.can.dispose(), things.piece.dispose()), [arms, things]);
  const animator = useMemo(createArmsAnimator, []);
  const gait = useMemo(createGait, []);
  const sway = useMemo(createSway, []);
  const still = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)'), []);
  const held = useRef<Group>(null);
  const give = useRef<Group>(null);
  const lens = useRef<Group>(null);
  const shown = useRef<ArmsFrame | null>(null);
  const now = useMemo(() => ({ space: new Matrix4(), up: new Vector3(), swing: 0, speed: 0, burn: 1, yaw: body.yaw, flame: new Vector3() }), []);

  useEffect(
    () =>
      useQuest.subscribe((s, was) => {
        // A run begun or continued has not just picked anything up.
        if (s.checkpoint !== was.checkpoint && s.q === s.checkpoint?.q) return;
        if ((s.q.lantern && !was.q.lantern) || (s.q.paraffin && !was.q.paraffin) || (s.q.fragment && !was.q.fragment)) animator.play('pickup');
        else if ((s.q !== was.q && s.q.office === was.q.office && s.q.cottage === was.q.cottage && s.q.freed === was.q.freed) || (s.hold > 0 && was.hold === 0)) animator.play('interact');
      }),
    [animator],
  );
  useEffect(
    () =>
      useSwing.subscribe(({ count, kind, cut }, was) => {
        if (count !== was.count) animator.play(kind === 'light' ? 'pipe-light' : 'pipe-heavy');
        if (cut !== was.cut) animator.play('pipe-cut');
      }),
    [animator],
  );
  useEffect(() => useVitals.subscribe(({ hits }, was) => void (hits > was.hits && animator.play('damage'))), [animator]);

  // For tests: what each arm does, what is in the hands, and where they are drawn, 0 to 1 across and down the screen.
  const eye = useThree((s) => s.camera);
  useEffect(() => {
    if (!new URLSearchParams(location.search).has('debug')) return;
    const top = (side: Side) => [...shown.current![side]].sort((a, b) => b.weight - a.weight)[0].clip;
    const drawn = (side: Side) => {
      const v = arms.holds[side].getWorldPosition(new Vector3()).project(eye);
      return [(v.x + 1) / 2, (1 - v.y) / 2] as [number, number];
    };
    window.__carry = () => ({ left: top('left'), right: top('right'), holds: { ...shown.current!.carry }, hands: { left: drawn('left'), right: drawn('right') } });
    return () => {
      delete window.__carry;
    };
  }, [arms, eye]);

  /** Seconds the hand has been at a wheel or a cage that is held. */
  const working = useRef(0);
  useFrame(({ camera, clock }, delta) => {
    const playing = useApp.getState().phase === 'playing';
    const dt = playing ? Math.min(delta, MAX_FRAME) : 0;
    const { q, hold } = useQuest.getState();
    // A wheel is turned hand over hand for as long as it is held.
    working.current = hold > 0 ? working.current + dt : 0;
    if (working.current >= CLIP_SECONDS.interact) {
      working.current = 0;
      animator.play('interact');
    }
    held.current!.visible = !q.ended;
    if (dt > 0 || !shown.current) {
      const grounded = body.y === 0;
      const stride = gait.update(body.x, body.z, dt, grounded);
      shown.current = animator.update(
        {
          moving: stride.moving && !still.matches, running: stride.running, phase: stride.phase, footfall: stride.footfall, grounded,
          crouched: body.crouch > 0.5, torchOn: false,
          carry: { right: q.lantern, left: q.fragment || (q.paraffin && !q.valves.includes('feed') && !q.lamp) },
          piece: q.fragment,
          pipe: pipeHeld(q),
        },
        // Where the pipe meets something the arms stop for an instant.
        (pipe.hitStop > 0 ? dt * 0.1 : dt) * kick.timeScale(),
      );
      for (const side of ['left', 'right'] as const) {
        for (const action of Object.values(arms.actions[side])) action.weight = 0;
        for (const { clip, time, weight } of shown.current[side]) {
          const action = arms.actions[side][clip]!;
          action.weight = weight;
          action.time = Math.min(time, LENGTHS[clip]! - 1e-3);
        }
      }
      arms.steel.visible = shown.current.pipe;
      arms.mixer.update(0);
    }
    held.current!.position.copy(camera.position);
    held.current!.quaternion.copy(camera.quaternion);
    const given = sway.update({ yaw: body.yaw, pitch: body.pitch, vy: body.vy, grounded: body.y === 0 }, still.matches ? 0 : dt);
    give.current!.rotation.set(given.pitch, given.yaw, 0, 'YXZ');
    give.current!.position.y = given.lift * SCALE;
    const widen = Math.tan(MathUtils.degToRad((camera as PerspectiveCamera).fov / 2)) / Math.tan(MathUtils.degToRad(ARMS_FOV / 2));
    lens.current!.scale.set(widen * SCALE, widen * SCALE, SCALE);
    held.current!.updateMatrixWorld(true);

    // What is carried hangs from the fist and swings a little as he turns.
    const turned = MathUtils.clamp(body.yaw - now.yaw, -0.2, 0.2);
    now.yaw = body.yaw;
    if (dt > 0 && !still.matches) {
      now.speed += (-now.swing * 60 - now.speed * 5) * dt + turned * 1.6;
      now.swing = MathUtils.clamp(now.swing + now.speed * dt, -0.22, 0.22);
    }
    now.space.copy(lens.current!.matrixWorld).invert();
    const t = clock.elapsedTime;
    now.up.set(Math.sin(now.swing + (still.matches ? 0 : Math.sin(t * 1.7) * 0.02)), 1, 0).applyAxisAngle(X, -body.pitch * (1 - TILT)).normalize();
    things.hung.right.group.visible = shown.current.carry.right;
    things.hung.left.group.visible = shown.current.carry.left && !q.fragment;
    things.held.visible = shown.current.carry.left && q.fragment;
    things.hung.right.hang(now.space, now.up, 0.2);
    things.hung.left.hang(now.space, now.up, Math.PI / 2);
    now.burn += (burning(liveChoir.flame) - now.burn) * Math.min(1, dt * 5);
    things.lantern.burn(t, shown.current.carry.right ? now.burn : 0);

    // The flame, where the arms' shader looks for it: in the view.
    const { room, flame, glow } = arms.lit;
    room.value = q.lantern ? ROOM_LIGHT : 1;
    now.flame.set(0, FLAME * LANTERN_SCALE, 0).applyQuaternion(things.hung.right.group.quaternion).add(things.hung.right.group.position);
    flame.value.copy(now.flame).applyMatrix4(lens.current!.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
    glow.value.setRGB(1, 0.52, 0.2).multiplyScalar(shown.current.carry.right ? GLOW * now.burn * (1 + 0.06 * Math.sin(t * 9.1)) : 0);
  }, -1);

  return (
    <group ref={held}>
      <group ref={give}>
        <group ref={lens}>
          <primitive object={arms.model} />
          <primitive object={things.hung.right.group} />
          <primitive object={things.hung.left.group} />
        </group>
      </group>
    </group>
  );
}
