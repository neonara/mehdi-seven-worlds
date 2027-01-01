/**
 * Draws Mehdi's arms in front of the camera and plays what `player/arms/animator`
 * asks for. It reads the game and changes nothing in it.
 */
import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  AnimationClip,
  AnimationMixer,
  CanvasTexture,
  Color,
  ShaderChunk,
  Sprite,
  SpriteMaterial,
  Vector3,
  type AnimationAction,
  type Group,
  type Material,
  type Mesh,
  type MeshStandardMaterial,
  type PerspectiveCamera,
  type WebGLRenderer,
} from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { useApp } from '../../core/appStore';
import { MAX_FRAME } from '../../core/clock';
import { CLIP_SECONDS, createArmsAnimator, PIPE_CLIP_SECONDS, type ArmsFrame, type ClipName, type Side } from '../../player/arms/animator';
import { ARMS_URL, PIPE_ENABLED, SLOTS_ENABLED } from '../../player/arms/preview';
import { body } from '../../player/body';
import { useVitals } from '../../player/vitals';
import { createGait } from '../../player/gait';
import { createSway } from '../../player/arms/sway';
import { villageHost, type ArmsHost } from './armsHost';
import { WEAPON_ORDER, type Firearm } from '../../core/combat/arsenal';
import { holstered } from '../../core/combat/loadout';
import { useArsenal } from './arsenal';
import { combatEvents } from './combatEvents';
import { useGunHud } from './firearm';
import { handling, letGo, offered, setAside, takingWith } from './handling';
import { createHeldGuns, HOLD } from './heldGuns';
import { useLoadout } from './loadout';
import { pipe, useSwing } from './melee';
import { createPickupHands } from './pickupHands';
import { kick } from '../../player/kick';
import { scoped } from '../../player/scope';
import { closeReach, reachOf, torchBeam } from './torchBeam';

/** The field of view the arms were posed for; they keep this size as the world's view widens. */
const ARMS_FOV = 58;
/**
 * Scaling about the eye changes nothing on screen. It only carries the arms clear
 * of the camera's near plane, so elbows are not sliced off.
 */
const SCALE = 2;
/** The slice of the depth buffer the arms are drawn in, in front of everything, so walls never cut them. */
const IN_FRONT = 0.05;

/**
 * The only spot light in the game is the flashlight's beam. A torch does not light
 * the hand holding it, and this close it would burn the hands out to white.
 */
function withoutBeam(material: Material) {
  material.onBeforeCompile = (shader) => {
    const lights = ShaderChunk.lights_fragment_begin.replace(
      '( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )',
      '0',
    );
    if (lights === ShaderChunk.lights_fragment_begin) throw new Error('Arms: the lighting shader has changed');
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', lights);
  };
  material.customProgramCacheKey = () => 'arms';
}

/** The way the torch points in its holding pose (build_arms.py), in the view: right, up, back. */
const TORCH_REST = new Vector3(-0.24, 0.34, -0.91).normalize();
/** How much of the torch's swing the beam follows, and how far off centre it may go, in metres at BEAM_AT. */
const BEAM_SWING = 0.35;
const BEAM_AT = 7;
const BEAM_MOST = 0.8;

/** The bright ring round the lens, seen from behind the torch: it shows where the beam leaves. */
function lensGlow() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d')!;
  const fade = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, 'rgba(255,244,214,1)');
  fade.addColorStop(0.45, 'rgba(255,232,184,0.55)');
  fade.addColorStop(1, 'rgba(255,220,160,0)');
  context.fillStyle = fade;
  context.fillRect(0, 0, 64, 64);
  const glow = new Sprite(
    new SpriteMaterial({ map: new CanvasTexture(canvas), opacity: 0.75, blending: AdditiveBlending, depthWrite: false, fog: false }),
  );
  glow.scale.setScalar(0.064);
  glow.onBeforeRender = narrow;
  glow.onAfterRender = restore;
  return glow;
}

const CLOTH_TINT = new Color(7, 3, 0.85);
/** Every clip the model being loaded has to carry. */
const LENGTHS: Partial<Record<ClipName, number>> = PIPE_ENABLED ? { ...CLIP_SECONDS, ...PIPE_CLIP_SECONDS } : CLIP_SECONDS;

const SUFFIX: Record<Side, string> = { left: 'L', right: 'R' };
const narrow = (renderer: WebGLRenderer) => renderer.getContext().depthRange(0, IN_FRONT);
const restore = (renderer: WebGLRenderer) => renderer.getContext().depthRange(0, 1);

/** A gun's mesh: drawn in front of the world like the arms, and not lit by the torch's beam. */
function prepareGunMesh(mesh: Mesh) {
  mesh.onBeforeRender = narrow;
  mesh.onAfterRender = restore;
  for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) withoutBeam(material);
}

function prepare(gltf: GLTF) {
  const scene = gltf.scene;
  const torch = scene.getObjectByName('Torch');
  const hands = { left: scene.getObjectByName('handL'), right: scene.getObjectByName('handR') };
  const lens = scene.getObjectByName('TorchLens');
  const aim = scene.getObjectByName('TorchAim');
  const held = scene.getObjectByName('Pipe');
  if (!torch || !scene.getObjectByName('MehdiArms') || !hands.left || !hands.right || !lens || !aim || (PIPE_ENABLED && !held)) {
    throw new Error(`Arms model ${ARMS_URL} is missing a part`);
  }
  scene.traverse((o) => {
    o.frustumCulled = false;
    if ((o as Mesh).isMesh) {
      o.onBeforeRender = narrow;
      o.onAfterRender = restore;
      withoutBeam((o as Mesh).material as Material);
      // The game's tone mapping takes all the red and green out of dark cloth at
      // night and leaves it pure blue. Put enough back for it to stay navy.
      const cloth = (o as Mesh).material as MeshStandardMaterial;
      // Kept aside: the loaded model is shared, and a restart must not tint it twice.
      const base: Color = (cloth.userData.base ??= cloth.color.clone());
      if (/^arm_(cloth|hem)/.test(cloth.name)) cloth.color.copy(base).multiply(CLOTH_TINT);
    }
  });

  const mixer = new AnimationMixer(scene);
  const actions = { left: {}, right: {} } as Record<Side, Record<ClipName, AnimationAction>>;
  for (const name of Object.keys(LENGTHS) as ClipName[]) {
    const clip = gltf.animations.find((a) => a.name === name);
    if (!clip || Math.abs(clip.duration - LENGTHS[name]!) > 0.02) {
      throw new Error(`Arms model: animation ${name} is missing or has the wrong length`);
    }
    for (const side of ['left', 'right'] as const) {
      const tracks = clip.tracks.filter((t) => t.name.split('.')[0].endsWith(SUFFIX[side]));
      const action = mixer.clipAction(new AnimationClip(`${name}.${side}`, clip.duration, tracks));
      action.play().setEffectiveWeight(0);
      actions[side][name] = action;
    }
  }
  // The loaded model is shared and outlives this view: a restart must not stack a second glow.
  lens.clear();
  const glow = lensGlow();
  lens.add(glow);
  return { scene, torch, lens, aim, glow, pipe: held, tip: scene.getObjectByName('PipeTip'), hands: hands as Record<Side, NonNullable<typeof torch>>, mixer, actions };
}

export default function ArmsView({ host = villageHost }: { host?: ArmsHost }) {
  const gltf = useLoader(GLTFLoader, ARMS_URL);
  const model = useMemo(() => prepare(gltf), [gltf]);
  const animator = useMemo(createArmsAnimator, []);
  const pickup = useMemo(() => (host === villageHost && PIPE_ENABLED ? createPickupHands(model.scene, gltf.animations) : null), [host, model, gltf]);
  // Things are taken by hand only while there are hands to take them.
  useEffect(() => {
    if (!pickup) return;
    handling.ready = true;
    return () => {
      handling.ready = false;
      letGo();
      pickup.dispose();
    };
  }, [pickup]);
  const guns = useMemo(() => createHeldGuns(model.hands.left, prepareGunMesh), [model]);
  useEffect(() => {
    guns.start();
    return () => guns.dispose();
  }, [guns]);
  // A shot kicks the gun in the hand.
  useEffect(() => combatEvents.on((e) => e.kind === 'shot' && guns.fired(e.gun)), [guns]);
  const gait = useMemo(createGait, []);
  const still = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)'), []);
  const sway = useMemo(createSway, []);
  const below = useMemo(() => new Vector3(), []);
  const held = useRef<Group>(null);
  const give = useRef<Group>(null);
  const lens = useRef<Group>(null);
  /** For tests: what the beam is doing, and how far the arms strayed from the camera when drawn. */
  const seen = useRef({ reach: 1, drift: 0 });
  const shown = useRef<ArmsFrame | null>(null);
  const eye = useRef<PerspectiveCamera | null>(null);

  useEffect(() => host.watch((action) => void animator.play(action)), [animator, host]);

  useEffect(
    () =>
      useSwing.subscribe(({ count, kind, cut }, before) => {
        if (count !== before.count) animator.play(kind === 'light' ? 'pipe-light' : 'pipe-heavy');
        if (cut !== before.cut) animator.play('pipe-cut');
      }),
    [animator],
  );

  // A blow taken throws the arms up: the damage clip, over whatever they were doing.
  useEffect(
    () =>
      useVitals.subscribe(({ hits }, before) => {
        if (hits > before.hits) animator.play('damage');
      }),
    [animator],
  );

  // A new weapon coming up from the holster. In the village the arm goes down with the old one and comes up with it.
  useEffect(
    () =>
      useLoadout.subscribe(({ drew, l }, before) => {
        // The same raise for the pipe and for a gun; a gun whose model has not loaded yet shows empty hands.
        if (!pickup && drew !== before.drew && (l.active === 0 || guns.ready(WEAPON_ORDER[l.active] as Firearm))) animator.play('pipe-pickup');
      }),
    [animator, guns, pickup],
  );

  // For tests and for trying the actions nothing in the game causes yet.
  useEffect(() => {
    if (!new URLSearchParams(location.search).has('debug')) return;
    const mesh = model.scene.getObjectByProperty('isSkinnedMesh', true) as Mesh;
    mesh.onBeforeRender = (renderer, _scene, camera) => {
      narrow(renderer);
      seen.current.drift = Math.max(seen.current.drift, held.current!.position.distanceTo(camera.position));
    };
    window.__held = { hold: HOLD, place: guns.place, guns: () => guns.pieces, hand: model.hands.left, fired: guns.fired };
    window.__offer = offered;
    window.__pickup = () => ({
      id: handling.current?.id ?? null,
      phase: handling.current?.pickup.phase ?? null,
      taken: handling.taken,
      cancelled: handling.cancelled,
      hold: pickup?.report.last ?? null,
    });
    window.__arms = {
      // Nothing in the game attacks bare-handed yet: outside the dev server that does nothing.
      play: (action) => (import.meta.env.DEV || action !== 'attack' ? animator.play(action) : false),
      state: () => {
        const projected = (at: Vector3) => {
          const p = at.clone().project(eye.current!);
          return [(p.x + 1) / 2, (1 - p.y) / 2] as [number, number];
        };
        const onScreen = (side: Side) => projected(model.hands[side].getWorldPosition(new Vector3()));
        const top = (side: Side) => [...shown.current![side]].sort((a, b) => b.weight - a.weight)[0].clip;
        const drift = seen.current.drift;
        seen.current.drift = 0;
        return {
          visible: held.current!.visible,
          torch: model.torch.visible,
          left: top('left'),
          right: top('right'),
          hands: { left: onScreen('left'), right: onScreen('right') },
          lens: projected(model.lens.getWorldPosition(new Vector3())),
          pipe: model.pipe?.visible && model.tip ? projected(model.tip.getWorldPosition(new Vector3())) : null,
          beam: torchBeam.held
            ? { from: projected(torchBeam.origin), at: projected(torchBeam.target), reach: seen.current.reach, origin: torchBeam.origin.toArray() }
            : null,
          drift,
        };
      },
    };
    return () => {
      mesh.onBeforeRender = narrow;
      delete window.__arms;
      delete window.__pickup;
      delete window.__offer;
      delete window.__held;
    };
  }, [animator, model, guns, pickup]);

  useEffect(() => () => void (torchBeam.held = false), []);

  useFrame(({ camera, scene }, delta) => {
    const { phase } = useApp.getState();
    const playing = phase === 'playing';
    const dt = playing ? Math.min(delta, MAX_FRAME) : 0;
    eye.current = camera as PerspectiveCamera;

    // Not during the title cards and narration, the ending, or before play begins.
    held.current!.visible =
      !host.hidden() && (playing || phase === 'paused' || phase === 'journal');

    // A firearm in hand: held in the pipe's grip, with the pipe itself out of sight.
    const loadout = useLoadout.getState().l;
    const weapon = WEAPON_ORDER[loadout.active];
    // In the village what is put away is in the hand until the hand is out of sight.
    const away = pickup ? setAside() : holstered(loadout);
    const gun = SLOTS_ENABLED && !away && weapon !== 'pipe' && guns.ready(weapon) ? weapon : null;

    if (dt > 0 || !shown.current) {
      const grounded = body.y === 0;
      const stride = gait.update(body.x, body.z, dt, grounded);
      shown.current = animator.update(
        {
          moving: stride.moving && !still.matches,
          running: stride.running,
          phase: stride.phase,
          footfall: stride.footfall,
          grounded,
          crouched: body.crouch > 0.5,
          // Just picked up, it is in the hand as it was found until the hand comes back with it.
          torchOn: host.hasTorch() && host.torchOn() && !(pickup && takingWith('right')),
          pipe: PIPE_ENABLED && (gun !== null || (host.hasPipe() && !(SLOTS_ENABLED && (away || loadout.active !== 0)))),
        },
        // Where the pipe meets something the arms stop for an instant.
        (pipe.hitStop > 0 ? dt * 0.1 : dt) * kick.timeScale(),
      );
      for (const side of ['left', 'right'] as const) {
        for (const action of Object.values(model.actions[side])) action.weight = 0;
        for (const { clip, time, weight } of shown.current[side]) {
          const action = model.actions[side][clip];
          action.weight = weight;
          // The very end would wrap round to the start.
          action.time = Math.min(time, LENGTHS[clip]! - 1e-3);
        }
      }
      pickup?.before();
      model.mixer.update(0);
      model.torch.visible = shown.current.torch;
      if (model.pipe) model.pipe.visible = shown.current.pipe && gun === null;
    }

    guns.update(dt, { gun, reload: useGunHud.getState().reload, mag: gun ? useArsenal.getState().a[gun].mag : 0 });

    held.current!.position.copy(camera.position);
    held.current!.quaternion.copy(camera.quaternion);
    const given = sway.update({ yaw: body.yaw, pitch: body.pitch, vy: body.vy, grounded: body.y === 0 }, still.matches ? 0 : dt);
    give.current!.rotation.set(given.pitch, given.yaw, 0, 'YXZ');
    give.current!.position.y = given.lift * SCALE;
    const widen = Math.tan(((camera as PerspectiveCamera).fov * Math.PI) / 360) / Math.tan((ARMS_FOV * Math.PI) / 360);
    // With the eye at a scope there is only what is in the glass.
    lens.current!.visible = !scoped();
    lens.current!.scale.set(widen * SCALE, widen * SCALE, SCALE);
    if (dt > 0) pickup?.after(camera as PerspectiveCamera, scene, given, widen, held.current!.visible);

    torchBeam.held = held.current!.visible && model.torch.visible && host.torchOn();
    // The lens goes dark with the torch when the director makes it stutter.
    model.glow.visible = torchBeam.held && host.torchPower() > 0.05;
    if (!torchBeam.held) return;
    held.current!.updateMatrixWorld(true);
    // Where the lens and the torch's line are, seen from the eye at real size.
    const from = held.current!.worldToLocal(model.lens.getWorldPosition(torchBeam.origin)).divideScalar(SCALE);
    const along = held.current!.worldToLocal(model.aim.getWorldPosition(torchBeam.target)).divideScalar(SCALE);
    along.sub(from).normalize();
    const swing = still.matches ? 0 : BEAM_SWING * BEAM_AT;
    const off = (v: number) => Math.min(BEAM_MOST, Math.max(-BEAM_MOST, v * swing));
    torchBeam.target.set(off(along.x - TORCH_REST.x), off(along.y - TORCH_REST.y), -BEAM_AT);
    held.current!.localToWorld(torchBeam.target);
    held.current!.localToWorld(torchBeam.origin);

    const walls = host.walls();
    seen.current.reach = reachOf(camera.position, torchBeam.origin, walls);
    const close = host.close();
    if (close) seen.current.reach = Math.min(seen.current.reach, closeReach(camera.position, close));
    // Drawn back towards where the light is without the arms, just below the eye.
    below.copy(camera.position).y -= 0.15;
    torchBeam.origin.sub(below).multiplyScalar(seen.current.reach).add(below);
  }, -1);

  return (
    <group ref={held} visible={false}>
      <group ref={give}>
        <group ref={lens}>
          <primitive object={model.scene} />
        </group>
      </group>
    </group>
  );
}
