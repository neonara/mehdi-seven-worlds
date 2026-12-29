/**
 * The Undertow on screen. The model and its textures are built by scripts/assets/undertow/build.mjs from the approved figure. It hauls
 * itself along in heaves, is quite still while the light holds it, and goes and comes through black water.
 */
import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { Group, Mesh, TextureLoader, Vector3, type BufferGeometry, type Texture } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Quality } from '../../../core/quality';
import { body as player } from '../../../player/body';
import { LEVEL, PYLONS, TOWER } from '../harbour.config';
import { useSkyReflection } from '../look/Sky';
import { faced } from '../quest/quest';
import { useQuest } from '../quest/store';
import { POSES, setLamps, undertowBody, type Pose } from './body';
import { partOf } from './brain';
import { drawnUnder } from './closing';
import { lampBeam, lampGlow, pool, postLight, wave } from './light';
import { liveUndertow } from './state';
import { CLOSING, UNDERTOW } from './undertow.config';

const FILES = `${import.meta.env.BASE_URL}assets/characters/`;
/** Lower than it is tall. */
const UNDER = 3.7;
/** One heave: how long, and the share of it spent moving. */
const HEAVE = { every: 0.85, pull: 0.5 };
/** The arm comes round this far, starting a moment before the blow lands, and the pose is held a moment after. */
const SWING = { back: 0.3, round: -2.1, before: 0.14, seconds: 0.34, after: 0.7 };
/** The hands stand out of the water this long after they close. */
const HANDS = 0.75;

/** It rears up before the wave: this much taller, and radians back. Then it comes down, for this long. */
const REAR = { taller: 0.13, back: -0.12, down: 0.16, seconds: 0.8 };
/** The hook of a lamp set on a post: how high, and how far from its middle. */
const HOOK = { y: 1.75, out: 0.62 };

const smooth = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const toward = (v: number, to: number, step: number) => v + Math.sign(to - v) * Math.min(Math.abs(to - v), step);

function Figure({ textures, shine }: { textures: Texture[] | null; shine: boolean }) {
  const models = useLoader(GLTFLoader, `${FILES}undertow.glb`);
  const sky = useSkyReflection(shine);
  const made = useMemo(() => {
    const lit = { value: 0 };
    const from = new Vector3(0, TOWER.lampRoom - LEVEL.island, 0);
    const body = undertowBody(models.scene, textures, { on: lit, from });
    const [hole, grab] = [pool(1.75), pool(UNDERTOW.grasp.reach)];
    const glow = lampGlow();
    const beam = lampBeam(!shine);
    const water = wave(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const set = setLamps(PYLONS.length);
    const rounds = PYLONS.map((p, i) => {
      const round = postLight(!shine);
      round.mesh.position.set(p.x, LEVEL.island + 0.022, p.z);
      set.lamps[i].visible = false;
      return round;
    });
    const reach = models.scene.getObjectByName('arm-stand') as Mesh | undefined;
    if (!reach) throw new Error('undertow.glb has no arm-stand');
    const arm = (reach.geometry as BufferGeometry).clone();
    arm.setAttribute('view', arm.getAttribute('uv'));
    const plain = body.skins[0];
    const arms = [0, 1].map(() => new Mesh(arm, plain));
    const place = new Group();
    place.add(body.group);
    return { lit, from, body, hole, grab, glow, beam, water, set, rounds, arm, arms, place };
  }, [models, textures]);
  /** What is drawn follows the rules a little behind. */
  const s = useMemo(() => ({ x: 0, z: 0, yaw: 0, fromX: 0, fromZ: 0, heave: 0, open: 0, lit: 0, beam: 0, posts: PYLONS.map(() => 0), was: 'waiting' as string }), []);
  useEffect(() => {
    for (const m of made.body.skins) Object.assign(m, { envMap: sky, envMapIntensity: 0.22, needsUpdate: true });
  }, [made, sky]);
  useEffect(
    () => () => {
      for (const d of [made.body, made.hole, made.grab, made.glow, made.beam, made.water, made.set, ...made.rounds, made.arm]) d.dispose();
    },
    [made],
  );

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.1);
    const t = clock.elapsedTime;
    const { f } = liveUndertow;
    const { q } = useQuest.getState();
    // The great lamp's strip: comes up with the lamp, turns for the second part, and goes out for the third.
    // It lights itself again in the closing scene (`since` it began).
    const since = f.state === 'drawn' ? CLOSING.total - f.left : null;
    s.beam = toward(s.beam, since !== null ? (since >= CLOSING.lamp ? 1 : 0) : q.lamp && !faced(q) && partOf(f.taken) < 2 ? 1 : 0, dt / 2.5);
    made.beam.set(smooth(s.beam), t, f.beam);
    // The lamps on the posts, each hung on the side it was set from.
    PYLONS.forEach((p, i) => {
      const lamp = made.set.lamps[i];
      if (f.posts[i] && !lamp.visible) {
        const a = Math.atan2(player.x - p.x, player.z - p.z);
        lamp.position.set(p.x + Math.sin(a) * HOOK.out, LEVEL.island + HOOK.y, p.z + Math.cos(a) * HOOK.out);
        lamp.rotation.y = a;
      }
      lamp.visible = f.posts[i];
      s.posts[i] = toward(s.posts[i], f.posts[i] ? 1 : 0, dt / 0.5);
      made.rounds[i].on.value = smooth(s.posts[i]);
      made.rounds[i].mesh.visible = s.posts[i] > 0.001;
    });
    made.water.set(f.wave?.r ?? 0, f.wave ? smooth((f.wave.r - 0.3) / 1.2) * smooth((UNDERTOW.wave.far - f.wave.r) / 3) : 0, t);
    if (f.wave) made.water.mesh.position.set(f.wave.x, LEVEL.island, f.wave.z);

    const here = f.state !== 'waiting' && f.state !== 'below' && f.state !== 'over' && (since === null || since < CLOSING.lamp);
    made.place.visible = here;
    if (f.state === 'rising' && s.was !== 'rising') Object.assign(s, { x: f.x, z: f.z, fromX: f.x, fromZ: f.z, yaw: f.yaw, heave: 0, open: 0, lit: 0 });
    s.was = f.state;

    // Along in heaves: still, then pulled to where it has got to.
    if (f.walking) {
      s.heave += dt / HEAVE.every;
      if (s.heave >= 1) Object.assign(s, { heave: s.heave % 1, fromX: s.x, fromZ: s.z });
      const k = smooth((s.heave - (1 - HEAVE.pull)) / HEAVE.pull);
      s.x = s.fromX + (f.x - s.fromX) * k;
      s.z = s.fromZ + (f.z - s.fromZ) * k;
    } else {
      const k = 1 - Math.exp(-dt * 12);
      s.x += (f.x - s.x) * k;
      s.z += (f.z - s.z) * k;
      Object.assign(s, { heave: 0, fromX: s.x, fromZ: s.z });
    }
    s.yaw += Math.atan2(Math.sin(f.yaw - s.yaw), Math.cos(f.yaw - s.yaw)) * (1 - Math.exp(-dt * 7));

    // Which pose, how far the arm has come round, and the lean.
    let pose: Pose = 'stand';
    let round = 0;
    let taut = 0;
    const a = f.attack;
    const last = f.state === 'up' ? f.last : null;
    if (a?.kind === 'sweep') {
      pose = 'sweep';
      const told = UNDERTOW.sweep.tell - a.left;
      taut = smooth(told / 0.35);
      const swing = smooth((SWING.before - a.left) / SWING.seconds);
      round = SWING.back * smooth(told / 0.5) * (1 - swing) + SWING.round * swing;
    } else if (a?.kind === 'grasp') pose = 'grasp';
    else if (last && last.since < SWING.after) {
      pose = last.kind === 'sweep' ? 'sweep' : 'grasp';
      if (last.kind === 'sweep') {
        taut = 1;
        round = SWING.back + (SWING.round - SWING.back) * smooth((last.since + SWING.before) / SWING.seconds);
      }
    }
    // Before the wave it rears up out of the water, and comes down with it.
    const rear = a?.kind === 'wave' ? smooth((UNDERTOW.wave.tell - a.left) / 0.8) : last?.kind === 'wave' ? 1 - smooth(last.since / 0.18) : 0;
    const slam = last?.kind === 'wave' ? smooth(last.since / 0.18) * (1 - smooth(last.since / REAR.seconds)) : 0;
    const lean = f.walking ? Math.sin(s.heave * Math.PI * 2) * 0.05 : f.state === 'held' ? 0 : since !== null ? Math.sin(t * 3.1) * 0.035 * smooth((since - 4) / 3) : Math.sin(t * 1.1) * 0.012;
    const up = f.state === 'rising' ? smooth(1 - f.left / UNDERTOW.rise) : f.state === 'sinking' ? smooth(f.left / UNDERTOW.sink) : since !== null ? 1 - drawnUnder(since) : 1;
    made.place.position.set(s.x, LEVEL.island, s.z);
    made.place.rotation.y = s.yaw + round;
    made.body.group.position.y = (up - 1) * UNDER;
    made.body.group.scale.y = 1 + rear * REAR.taller;
    made.body.group.rotation.x = lean + rear * REAR.back + slam * REAR.down;
    made.body.pose(pose);
    made.body.chain(pose, taut, t);
    made.body.lamps(UNDERTOW.lamps - f.taken, t);

    // Held: the cage opens at once, and starts to close a second before the light lets it go.
    // With nothing left in it, it stays open.
    const wide = since !== null || (f.state === 'held' && f.left > 0.7);
    s.open = toward(s.open, wide ? 1 : 0, dt / (wide ? 0.35 : 0.7));
    made.body.open(smooth(s.open));
    s.lit = toward(s.lit, f.state === 'held' ? 1 : 0, dt / 0.2);
    made.lit.value = s.lit;
    // The strong light on it comes from the great lamp, or from the post that holds it.
    const post = f.by === null ? null : PYLONS[f.by];
    if (post) made.from.set(post.x - s.x, HOOK.y - 1, post.z - s.z);
    else if (partOf(f.taken) < 2) made.from.set(TOWER.x - s.x, TOWER.lampRoom - LEVEL.island, TOWER.z - s.z);

    // The water it goes through, and the glow of what it carries.
    const wet = f.state === 'rising' ? smooth((UNDERTOW.rise - f.left) / 0.4) : f.state === 'sinking' ? 1 : f.state === 'up' || f.state === 'held' ? 0.72 : since !== null ? 0.72 + 0.28 * smooth((since - 2) / 3) - smooth((since - CLOSING.lamp) / 2) : 0;
    made.hole.mesh.position.set(s.x, LEVEL.island + 0.012, s.z);
    made.hole.set(here || since !== null ? wet : 0, t, since !== null ? smooth((since - 4) / 2) * (1 - smooth((since - CLOSING.lamp) / 1.5)) : f.state === 'rising' || f.state === 'sinking' ? 1 : a?.kind === 'wave' ? rear : 0);
    made.glow.mesh.position.set(s.x, LEVEL.island + 0.025, s.z);
    made.glow.mesh.rotation.y = s.yaw;
    made.glow.mesh.visible = here;
    made.glow.on.value = up * (UNDERTOW.lamps - f.taken) / UNDERTOW.lamps;

    // The hands: bubbles where the player stood, then two arms, then nothing.
    const hands = a?.kind === 'grasp' ? { x: a.x, z: a.z, wet: smooth((UNDERTOW.grasp.tell - a.left) / 0.25), out: smooth((0.12 - a.left) / 0.2) * 0.6 }
      : last?.kind === 'grasp' && last.since < HANDS ? { x: last.x, z: last.z, wet: smooth((HANDS - last.since) / 0.3), out: Math.min(0.6 + last.since * 5, 1) * smooth((HANDS - last.since) / 0.3) } : null;
    made.grab.set(hands?.wet ?? 0, t, 1);
    if (hands) made.grab.mesh.position.set(hands.x, LEVEL.island + 0.014, hands.z);
    made.arms.forEach((m, i) => {
      m.visible = !!hands && hands.out > 0.01;
      if (!hands) return;
      const side = i ? -1 : 1;
      m.position.set(hands.x + side * 0.34, LEVEL.island - (1 - hands.out) * 1.2, hands.z + side * 0.12);
      m.rotation.set(0, i ? 2.6 : -0.5, side * 0.12);
    });
  });
  return (
    <>
      <primitive object={made.place} />
      <primitive object={made.hole.mesh} />
      <primitive object={made.grab.mesh} />
      <primitive object={made.glow.mesh} />
      {made.arms.map((m, i) => <primitive key={i} object={m} />)}
      <group position={[TOWER.x, LEVEL.island, TOWER.z]}>
        <primitive object={made.beam.group} />
      </group>
      <primitive object={made.water.mesh} />
      {made.rounds.map((r, i) => <primitive key={i} object={r.mesh} />)}
      {made.set.lamps.map((m, i) => <primitive key={i} object={m} />)}
    </>
  );
}

function Detailed() {
  const textures = useLoader(TextureLoader, POSES.flatMap((p) => [`${FILES}undertow-${p}-colour.webp`, `${FILES}undertow-${p}-detail.webp`]));
  return <Figure textures={textures} shine />;
}

export const Undertow = ({ quality }: { quality: Quality }) => (quality === 'low' ? <Figure textures={null} shine={false} /> : <Detailed />);
