/**
 * Mehdi's hand taking hold of something: it goes to where the thing really is, its fingers close until they touch it,
 * and from then on the thing goes where the hand goes. It works on the arms the clips have just posed, and follows
 * `handling.current`; it decides nothing about the game.
 *
 * The thing stays its own model in its own place until the fingers have closed. What is carried is a copy of it, drawn
 * in the arms' slice of the depth buffer so hand and thing sort against each other; the copy lies exactly over the
 * thing, which is hidden meanwhile, and shown again if it is not taken after all.
 */
import { Euler, Matrix4, Quaternion, Vector3, type AnimationClip, type Mesh, type Object3D, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import { progress, type PickupPhase } from '../../core/pickup';
import { blendCurl, createHand, curlOf, type Curl, type Hand } from '../../player/arms/hand';
import type { Side } from '../../player/arms/animator';
import { body } from '../../player/body';
import { PLAYER } from '../../player/player.config';
import { eyeAt } from '../../player/movement';
import { bandageGrip, closeHand, planGrip, wristFor, type Closed, type Eye, type Plan } from './grips';
import { bringsUp, eyeFor, handling, lowered, type Handling, type Hold } from './handling';

/**
 * The arms are drawn at twice their distance in the first twentieth of the depth buffer. A point at its true distance
 * belongs in the far half of that slice: with the near plane this close, depth(2z) is half of one plus depth(z).
 */
const narrow = (renderer: WebGLRenderer) => renderer.getContext().depthRange(0.025, 0.05);
const restore = (renderer: WebGLRenderer) => renderer.getContext().depthRange(0, 1);

/** Where the wrist carries things to look at them, and where it goes to put them away: left arm, in the arms' space. */
const CARRY = { small: new Vector3(-0.13, -0.2, -0.4), medium: new Vector3(-0.16, -0.2, -0.44), large: new Vector3(-0.17, -0.24, -0.42) };
const AWAY = new Vector3(-0.24, -0.66, -0.2);
/** The other hand's, for a long gun, is wherever the gun is. Its reach starts a little later. */
const LATE = 0.18;
/** How far off the thing the open hand comes in from, in metres. */
const HOVER = 0.075;

const ease = (t: number) => t * t * t * (t * (6 * t - 15) + 10);
const between = (t: number, a: number, b: number) => Math.max(0, Math.min(1, (t - a) / (b - a)));

/** One hand's part in it. */
interface Part {
  hand: Hand;
  plan: Plan;
  closed: Closed | null;
  /** Where the hand was, in the arms' space, when this step began. */
  from: { at: Vector3; turn: Quaternion };
  /** Where it was drawn last. */
  drawn: { at: Vector3; turn: Quaternion } | null;
  curl: Curl;
}

interface Session {
  c: Handling;
  phase: PickupPhase | null;
  thing: Object3D | null;
  /** Where it lies, in the world. */
  lay: Matrix4;
  copy: Object3D | null;
  parts: Part[];
  /** The thing in the hand's space, once it is held. */
  held: Matrix4 | null;
  /** The way the hand is turned against the way the player faces, while it carries. */
  level: Quaternion | null;
}

export function createPickupHands(model: Object3D, clips: readonly AnimationClip[]) {
  const fist = (name: string) => clips.find((c) => c.name === name)!;
  const both: Record<Side, Hand> = { left: createHand(model, 'left', fist('pipe_idle')), right: createHand(model, 'right', fist('torch')) };
  let session: Session | null = null;
  const report: { last: Hold | null } = { last: null };

  const eye: Eye = { matrix: new Matrix4(), widen: 1 };
  const inverse = new Matrix4();
  const stretch = new Matrix4();
  const m = new Matrix4();
  const at = new Vector3();
  const goal = new Vector3();
  const facing = new Quaternion();
  const look = new Quaternion();
  const q = new Quaternion();
  const e = new Vector3();
  const p = new Vector3();

  const find = (scene: Scene, c: Handling) => scene.getObjectByName(c.name) ?? null;

  /** What the eye will see once the player has leaned to it: the hold is chosen for that view, not this one. */
  function eyeThere(c: Handling, widen: number): Eye {
    const go = eyeFor(c.at, body);
    const from = new Vector3(body.x + go.x, eyeAt(body.crouch, PLAYER.eyeHeight, PLAYER.crouchHeight) + go.y, body.z + go.z);
    const to = new Vector3(c.at.x, c.at.y, c.at.z);
    if (Math.hypot(to.x - from.x, to.z - from.z) < 0.05) to.add(new Vector3(-Math.sin(body.yaw), 0, -Math.cos(body.yaw)).multiplyScalar(0.3));
    const turn = new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(from, to, new Vector3(0, 1, 0)));
    return { matrix: new Matrix4().compose(from, turn, new Vector3(1, 1, 1)), widen };
  }

  function begin(c: Handling, scene: Scene, widen: number): Session {
    const thing = find(scene, c);
    const lay = new Matrix4();
    if (thing) {
      thing.updateWorldMatrix(true, true);
      lay.copy(thing.matrixWorld);
      // The roll lies wherever the shelf's board is.
      if (c.name.startsWith('bandage-')) c.grip = bandageGrip(thing.children[0].position.y);
    } else lay.makeTranslation(c.at.x, c.at.y, c.at.z);
    const part = (side: Side, holds: typeof c.grip.holds): Part => {
      const hand = both[side];
      hand.keep();
      const plan = planGrip(hand, c.grip, holds, lay, eyeThere(c, widen));
      hand.restore();
      return { hand, plan, closed: null, from: { at: new Vector3(), turn: new Quaternion() }, drawn: null, curl: curlOf(0) };
    };
    const parts = [part(c.hand, c.grip.holds)];
    if (c.both && c.grip.second) parts.push(part(c.hand === 'left' ? 'right' : 'left', [c.grip.second]));
    // From here on the player leans to where the hand goes, not to the middle of the thing.
    p.copy(parts[0].plan.at).applyMatrix4(lay);
    c.at = { x: p.x, y: p.y, z: p.z };
    return { c, phase: null, thing, lay, copy: null, parts, held: null, level: null };
  }

  /** Puts the copy where the thing is, in front, and hides the thing. */
  function lift(s: Session, scene: Scene) {
    if (!s.thing || s.copy) return;
    const copy = s.thing.clone(true);
    copy.name = 'in-hand';
    copy.matrixAutoUpdate = false;
    copy.matrix.copy(s.lay);
    copy.traverse((o) => {
      if (!(o as Mesh).isMesh) return;
      o.onBeforeRender = narrow;
      o.onAfterRender = restore;
      // A hand's breadth from the eye it is easily thought to be outside the view.
      o.frustumCulled = false;
      o.castShadow = false;
    });
    scene.add(copy);
    s.copy = copy;
    s.thing.visible = false;
  }

  function drop(s: Session) {
    s.copy?.removeFromParent();
    s.copy = null;
    // Taken, the village stops drawing it by itself.
    if (s.thing) s.thing.visible = true;
  }

  const place = (hand: Hand, out: Matrix4) => out.compose(hand.position(e), hand.turn(q), ONE);

  function step(s: Session, part: Part, second: boolean, t: number, phase: PickupPhase) {
    const { hand, plan, from } = part;
    const { c } = s;
    const mirror = hand.side === 'left' ? 1 : -1;
    // The point of the thing the hand goes to, wherever the thing is now.
    const target = second && s.held && s.copy ? s.copy.matrix : s.lay;
    const wrist = (into: Vector3) => wristFor(plan, at.copy(plan.at).applyMatrix4(target), eye, inverse, facing, into);

    if (phase === 'reach') {
      const late = second ? LATE : 0;
      const go = ease(between(t, late, 1));
      wrist(goal);
      // In from the open side, not through it.
      p.copy(hand.back).applyQuaternion(facing);
      goal.addScaledVector(p, HOVER * (1 - ease(between(t, 0.45, 1))));
      hand.reach(p.copy(from.at).lerp(goal, go), q.copy(from.turn).slerp(facing, ease(between(t, late, 0.85))), 1);
      hand.close(plan.open, ease(between(t, 0.05, 0.7)));
      part.curl = plan.open;
      return;
    }
    if (phase === 'grip' || (second && phase === 'lift')) {
      wrist(goal);
      if (!part.closed) {
        hand.reach(goal, facing, 1);
        part.closed = closeHand(hand, c.grip, plan, s.lay, eye);
        if (!second) {
          p.copy(plan.anchor);
          hand.toArms(p);
          p.x *= eye.widen;
          p.y *= eye.widen;
          report.last = {
            id: c.id,
            hand: hand.side,
            phase,
            apart: p.applyMatrix4(eye.matrix).distanceTo(at.copy(plan.at).applyMatrix4(s.lay)),
            touching: part.closed.touching,
            deepest: part.closed.deepest,
            awkward: plan.awkward,
            thing: s.copy?.matrix ?? null,
            moved: 0,
          };
        }
        hand.restore();
        hand.keep();
      }
      hand.reach(goal, facing, 1);
      part.curl = phase === 'grip' ? blendCurl(plan.open, part.closed.grip, ease(between(t, 0, 0.9))) : blendCurl(part.closed.grip, part.closed.hold, between(t, 0.1, 0.4));
      hand.close(part.curl, 1);
      return;
    }
    if (phase === 'lift' || phase === 'stow') {
      if (second) {
        // Lets go as the gun goes down.
        const go = ease(t);
        hand.reach(p.copy(AWAY).setX(AWAY.x * mirror).lerp(from.at, 1 - go), from.turn, 1);
        hand.close(part.curl, 1);
        return;
      }
      // As level as it lay, whichever way the player turns.
      look.setFromAxisAngle(UP, body.yaw);
      if (!s.level) s.level = look.clone().invert().multiply(plan.turn);
      facing.setFromRotationMatrix(eye.matrix).invert().multiply(look).multiply(s.level);
      const go = phase === 'lift' ? ease(t) : t * t * (3 - 2 * t);
      goal.copy(phase === 'lift' ? CARRY[c.grip.weight] : AWAY);
      goal.x *= mirror;
      p.copy(from.at).lerp(goal, go);
      // Up before it comes back: clear of what it lay on.
      if (phase === 'lift') p.y += 0.05 * Math.sin(Math.PI * Math.min(1, go * 1.1));
      hand.reach(p, q.copy(from.turn).slerp(facing, go), 1);
      if (phase === 'lift' && part.closed) part.curl = blendCurl(part.closed.grip, part.closed.hold, between(t, 0.05, 0.35));
      hand.close(part.curl, 1);
      return;
    }
    if (phase === 'return' && !(bringsUp(c) && !second)) {
      const back = 1 - ease(t);
      hand.reach(from.at, from.turn, back);
      hand.close(part.curl, back);
    }
  }

  return {
    report,
    /** Undoes last frame's work on the bones. Before the clips are posed. */
    before() {
      both.left.restore();
      both.right.restore();
    },
    /** After the clips: the weapon hand lowered or raised, and whatever is being taken, taken. */
    after(camera: PerspectiveCamera, scene: Scene, give: { pitch: number; yaw: number; lift: number }, widen: number, shown: boolean) {
      both.left.keep();
      both.right.keep();
      both.left.lower(lowered());
      const c = handling.current;
      if (session && (session.c !== c || !shown)) {
        drop(session);
        session = null;
      }
      if (!c || !shown) return;
      eye.widen = widen;
      eye.matrix.compose(camera.position, camera.quaternion, ONE).multiply(m.makeRotationFromQuaternion(q.setFromEuler(EULER.set(give.pitch, give.yaw, 0, 'YXZ'))));
      eye.matrix.multiply(m.makeTranslation(0, give.lift, 0));
      inverse.copy(eye.matrix).invert();
      stretch.makeScale(widen, widen, 1);
      const s = (session ??= begin(c, scene, widen));
      const { phase } = c.pickup;
      const t = progress(c.pickup);
      const fresh = phase !== s.phase;
      const first = s.parts[0];
      // The hand that has no part in it drops a little out of the way.
      if (s.parts.length === 1) both[c.hand === 'left' ? 'right' : 'left'].lower(0.5 * c.leaning);
      if (fresh) {
        if (phase === 'reach') lift(s, scene);
        // The fingers have closed: from now on it goes with the hand, from exactly where it lies.
        if (s.phase === 'grip' && (phase === 'lift' || phase === 'stow') && s.copy) {
          // The hand as it was drawn last, in this frame's view.
          step(s, first, false, 1, 'grip');
          s.held = m.multiplyMatrices(eye.matrix, stretch).multiply(place(first.hand, new Matrix4())).invert().multiply(s.lay).clone();
          first.hand.restore();
          first.hand.keep();
        }
        if (phase === 'return') drop(s);
      }
      for (const [i, part] of s.parts.entries()) {
        // Each step begins where the hand was drawn at the end of the last one.
        if (fresh) {
          if (part.drawn) (part.from.at.copy(part.drawn.at), part.from.turn.copy(part.drawn.turn));
          else (part.hand.position(part.from.at), part.hand.turn(part.from.turn));
        }
        if (phase !== 'clear' && phase !== 'approach') step(s, part, i > 0, t, phase);
        part.drawn ??= { at: new Vector3(), turn: new Quaternion() };
        part.hand.position(part.drawn.at);
        part.hand.turn(part.drawn.turn);
        if (i === 0 && s.held && s.copy) {
          s.copy.matrix.multiplyMatrices(eye.matrix, stretch).multiply(place(part.hand, m)).multiply(s.held);
          s.copy.matrixWorldNeedsUpdate = true;
        }
      }
      s.phase = phase;
      if (report.last && s.copy) {
        report.last.phase = phase;
        report.last.moved = p.setFromMatrixPosition(s.copy.matrix).distanceTo(e.setFromMatrixPosition(s.lay));
      }
    },
    dispose() {
      if (session) drop(session);
      session = null;
    },
  };
}

const ONE = new Vector3(1, 1, 1);
const UP = new Vector3(0, 1, 0);
const EULER = new Euler();
