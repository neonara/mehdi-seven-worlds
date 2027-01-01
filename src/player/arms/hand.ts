/**
 * One of Mehdi's arms as something that can be sent to a place: two-bone reach, a wrist that turns the way it is told,
 * and fingers whose joints each close until they touch. It works on the bones the clips have just posed, in the arms'
 * own space (the eye at the origin looking along -Z), and never on world matrices, which carry the view's stretch.
 */
import { Matrix4, Quaternion, Vector3, type AnimationClip, type Object3D } from 'three';
import type { Side } from './animator';

export const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'] as const;
export type Finger = (typeof FINGERS)[number];
/** Three joints to a finger: how far each is closed, 0 flat to 1 round a pipe. */
export type Curl = Record<Finger, [number, number, number]>;

/** The furthest a joint closes past a pipe's grip: a thin handle, a fist. */
const MOST = 1.15;
/** How much of the wrist's turn the forearm shares, so the skin does not wring at the wrist. */
const FOREARM_SHARE = 0.35;
/** An arm is never pulled quite straight. */
const STRAIGHT = 0.985;
/** How far the shoulder may come forward for a long reach, in metres. */
const SHOULDER = 0.16;

const UP = new Vector3(0, 1, 0);

export type Hand = ReturnType<typeof createHand>;

export function createHand(scene: Object3D, side: Side, fist: AnimationClip) {
  const S = side === 'left' ? 'L' : 'R';
  const bone = (name: string) => {
    const b = scene.getObjectByName(`${name}${S}`);
    if (!b) throw new Error(`Arms model has no ${name}${S}`);
    return b;
  };
  const upper = bone('upperarm');
  const fore = bone('forearm');
  const hand = bone('hand');
  const joints = Object.fromEntries(FINGERS.map((f) => [f, [1, 2, 3].map((i) => bone(`${f}${i}`))])) as Record<Finger, Object3D[]>;

  // The model as built, before any clip: the hand flat, the fingers straight.
  const flat = new Map<Object3D, Quaternion>();
  const closed = new Map<Object3D, Quaternion>();
  for (const f of FINGERS)
    for (const j of joints[f]) {
      const rest = (j.userData.flat ??= j.quaternion.clone()) as Quaternion;
      flat.set(j, rest);
      const track = fist.tracks.find((t) => t.name === `${j.name}.quaternion`);
      if (!track) throw new Error(`Arms model: ${fist.name} does not pose ${j.name}`);
      closed.set(j, new Quaternion().fromArray(track.values as unknown as number[], 0).normalize());
    }
  // The clips leave the little finger almost straight, and hold the first finger off as on a trigger: round a thing they
  // bend as the ones beside them do.
  const like = (f: Finger, beside: Finger, which: readonly number[]) => {
    for (const i of which) {
      const other = joints[beside][i];
      const bend = flat.get(other)!.clone().invert().multiply(closed.get(other)!);
      closed.set(joints[f][i], flat.get(joints[f][i])!.clone().multiply(bend));
    }
  };
  like('pinky', 'ring', [0, 1, 2]);
  like('index', 'middle', [0]);
  /** The end of each finger, in its last joint's space: bones run along +Y. */
  const tips = Object.fromEntries(FINGERS.map((f) => [f, new Vector3(0, joints[f][2].position.length() * 0.92, 0)])) as Record<Finger, Vector3>;

  // The hand's own directions, from the flat hand: along the fingers, out of its back, towards the index finger.
  const index = joints.index[0].position;
  const pinky = joints.pinky[0].position;
  const back = new Vector3().crossVectors(index, pinky).multiplyScalar(side === 'left' ? 1 : -1).normalize();
  const knuckles = ['index', 'middle', 'ring', 'pinky'].reduce((sum, f) => sum.add(joints[f as Finger][0].position), new Vector3()).divideScalar(4);
  const forward = knuckles.clone().addScaledVector(back, -knuckles.dot(back)).normalize();
  const frame = new Matrix4().makeBasis(new Vector3().crossVectors(forward, back), forward, back);
  const frameInverse = new Quaternion().setFromRotationMatrix(frame).invert();

  const chain: Object3D[] = [];
  for (let o: Object3D | null = hand; o && o !== scene; o = o.parent) chain.unshift(o);
  const m = new Matrix4();
  /** Where a bone is in the arms' space. */
  const matrixOf = (target: Object3D, out: Matrix4) => {
    out.identity();
    for (const o of chain) {
      out.multiply(m.compose(o.position, o.quaternion, o.scale));
      if (o === target) break;
    }
    return out;
  };
  const M = new Matrix4();
  const at = (target: Object3D, out: Vector3) => out.setFromMatrixPosition(matrixOf(target, M));
  const turnOf = (target: Object3D, out: Quaternion) => out.setFromRotationMatrix(matrixOf(target, M));
  const parentTurn = (target: Object3D, out: Quaternion) => (target.parent === scene ? out.identity() : turnOf(target.parent!, out));

  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3(),
    d = new Vector3(),
    pole = new Vector3(),
    side3 = new Vector3();
  const q = new Quaternion(), r = new Quaternion(), s = new Quaternion(), p = new Quaternion();

  /** Turns a bone by `turn`, given in the arms' space. */
  const rotate = (target: Object3D, turn: Quaternion) => {
    parentTurn(target, p);
    s.copy(p).invert();
    target.quaternion.premultiply(p).premultiply(turn).premultiply(s);
  };
  /** Turns a bone so that the line to its child points at `to`. */
  const point = (target: Object3D, child: Object3D, to: Vector3) => {
    at(target, c);
    at(child, d).sub(c).normalize();
    rotate(target, q.setFromUnitVectors(d, side3.copy(to).sub(c).normalize()));
  };

  const posed = [upper, fore, hand, ...FINGERS.flatMap((f) => joints[f])].map((o) => ({ o, q: o.quaternion.clone(), p: o.position.clone() }));
  let kept = false;

  return {
    side,
    back,
    /** Keeps the pose the clips have just given. The mixer writes a bone only when its value changes, so what is done
     * to the bones here has to be undone before it runs again. */
    keep() {
      for (const b of posed) (b.q.copy(b.o.quaternion), b.p.copy(b.o.position));
      kept = true;
    },
    restore() {
      if (kept) for (const b of posed) (b.o.quaternion.copy(b.q), b.o.position.copy(b.p));
      kept = false;
    },
    /** The turn that points the fingers along `along` with the back of the hand towards `out` (both in the arms' space). */
    facing(along: Vector3, out: Vector3, into: Quaternion) {
      const f = a.copy(along).normalize();
      const n = b.copy(out).addScaledVector(f, -out.dot(f)).normalize();
      return into.setFromRotationMatrix(M.makeBasis(c.crossVectors(f, n), f, n)).multiply(frameInverse);
    },
    /** The middle of what a closed hand holds, in the hand's own space, for a bar of this radius. */
    palm: (radius: number, into: Vector3) => into.copy(knuckles).multiplyScalar(0.82).addScaledVector(back, -(0.0125 + radius)),
    position: (into: Vector3) => at(hand, into),
    turn: (into: Quaternion) => turnOf(hand, into),
    /** A point in the hand's own space, in the arms' space. */
    toArms: (v: Vector3) => v.applyMatrix4(matrixOf(hand, M)),

    /** Swings the whole arm down out of sight: 0 not at all, 1 gone. What is in the hand goes with it. */
    lower(amount: number) {
      upper.position.copy(posed[0].p);
      if (amount <= 0) return;
      rotate(upper, r.setFromAxisAngle(a.set(1, 0, 0), -amount * 0.72));
      parentTurn(upper, p).invert();
      upper.position.add(b.set(side === 'left' ? -0.05 : 0.05, -0.16, 0.04).multiplyScalar(amount).applyQuaternion(p));
    },

    /**
     * Brings the wrist to `target` and turns the hand to `turn`, `weight` of the way from where the clip has it.
     * Returns how far short of the target it fell, in metres.
     */
    reach(target: Vector3, turn: Quaternion, weight: number): number {
      upper.position.copy(posed[0].p);
      if (weight <= 0) return 0;
      const L1 = fore.position.length();
      const L2 = hand.position.length();
      const goal = new Vector3();
      const facing = new Quaternion();
      at(hand, goal).lerp(target, weight);
      turnOf(hand, facing).slerp(turn, weight);
      const shoulder = at(upper, new Vector3());
      const far = goal.distanceTo(shoulder);
      const most = (L1 + L2) * STRAIGHT;
      // A long reach brings the shoulder with it.
      const come = Math.min(SHOULDER, Math.max(0, far - most));
      if (come > 0) {
        a.copy(goal).sub(shoulder).setLength(come);
        shoulder.add(a);
        upper.position.add(a.applyQuaternion(parentTurn(upper, p).invert()));
      }
      const dist = Math.max(0.12, Math.min(most, goal.distanceTo(shoulder)));
      const dir = a.copy(goal).sub(shoulder).normalize().clone();
      // The elbow stays on the side the clip has it, drawn outwards and down as an arm's own weight does.
      at(fore, pole).sub(shoulder).normalize();
      pole.lerp(b.set(side === 'left' ? -0.55 : 0.55, -0.8, 0.2), 0.6 * weight);
      pole.addScaledVector(dir, -pole.dot(dir)).normalize();
      const along = (L1 * L1 - L2 * L2 + dist * dist) / (2 * dist);
      const out = Math.sqrt(Math.max(0, L1 * L1 - along * along));
      const elbow = shoulder.clone().addScaledVector(dir, along).addScaledVector(pole, out);
      const wrist = shoulder.clone().addScaledVector(dir, dist);
      point(upper, fore, elbow);
      point(fore, hand, wrist);
      // Part of the wrist's roll is the forearm's.
      turnOf(fore, r).invert().multiply(facing);
      const twist = 2 * Math.atan2(r.y, r.w);
      const folded = Math.atan2(Math.sin(twist), Math.cos(twist));
      const built = 2 * Math.atan2((hand.userData.flat ??= hand.quaternion.clone()).y, hand.userData.flat.w);
      const roll = Math.atan2(Math.sin(folded - built), Math.cos(folded - built));
      fore.quaternion.multiply(q.setFromAxisAngle(UP, roll * FOREARM_SHARE));
      parentTurn(hand, p).invert();
      hand.quaternion.copy(p.multiply(facing));
      return at(hand, b).distanceTo(target) * weight;
    },

    /** Closes the fingers: `curl` for each joint, `weight` of the way from where the clip has them. */
    close(curl: Curl, weight: number) {
      for (const f of FINGERS)
        joints[f].forEach((j, i) => {
          q.copy(flat.get(j)!).slerp(closed.get(j)!, Math.min(MOST, curl[f][i]));
          if (weight >= 1) j.quaternion.copy(q);
          else j.quaternion.slerp(q, weight);
        });
    },

    /** Points along one finger from a joint to its end, in the arms' space, as posed now. */
    probe(f: Finger, from: number, into: Vector3[]) {
      matrixOf(hand, M);
      const [j1, j2, j3] = joints[f];
      const stops: Vector3[] = [];
      M.multiply(m.compose(j1.position, j1.quaternion, j1.scale));
      stops.push(new Vector3().setFromMatrixPosition(M));
      M.multiply(m.compose(j2.position, j2.quaternion, j2.scale));
      stops.push(new Vector3().setFromMatrixPosition(M));
      M.multiply(m.compose(j3.position, j3.quaternion, j3.scale));
      stops.push(new Vector3().setFromMatrixPosition(M), tips[f].clone().applyMatrix4(M));
      into.length = 0;
      for (let i = from; i < 3; i++) for (const t of i === 2 ? [0.35, 0.7, 1] : [0.5, 1]) into.push(stops[i].clone().lerp(stops[i + 1], t));
      return into;
    },
    joints,
  };
}

/** The same closing for every joint of every finger. */
export const curlOf = (fingers: number, thumb = fingers): Curl => ({
  thumb: [thumb, thumb, thumb],
  index: [fingers, fingers, fingers],
  middle: [fingers, fingers, fingers],
  ring: [fingers, fingers, fingers],
  pinky: [fingers, fingers, fingers],
});

export const blendCurl = (from: Curl, to: Curl, t: number): Curl =>
  Object.fromEntries(FINGERS.map((f) => [f, from[f].map((v, i) => v + (to[f][i] - v) * t)])) as Curl;

const STEPS = 16;

/**
 * How far each joint closes round something: from `open` towards `most`, knuckle first, each stopping as the finger
 * beyond it touches; or, `together`, all joints of a finger at once, as a pinch closes. `gap` says how far a point (in the arms' space) is from its surface; `flesh` is half a finger.
 */
export function closeOn(hand: Hand, open: Curl, most: Curl, gap: (p: Vector3) => number, flesh: number, together = false): { curl: Curl; touching: Finger[]; deepest: number } {
  const curl = blendCurl(open, open, 0);
  const touching: Finger[] = [];
  const points: Vector3[] = [];
  let deepest = Infinity;
  const nearest = (f: Finger, from: number) => {
    hand.close(curl, 1);
    return Math.min(...hand.probe(f, from, points).map(gap)) - flesh;
  };
  for (const f of FINGERS) {
    let touched = false;
    if (together) {
      for (let k = 1; k <= STEPS * 2 && !touched; k++) {
        const before = curl[f];
        curl[f] = open[f].map((v, i) => v + ((most[f][i] - v) * k) / (STEPS * 2)) as Curl[Finger];
        // A pinch only has to graze it.
        if (nearest(f, 1) < 0.003) {
          curl[f] = before;
          touched = true;
        }
      }
    }
    for (let j = together ? 3 : 0; j < 3; j++) {
      const from = open[f][j];
      const to = most[f][j];
      let last = from;
      for (let k = 1; k <= STEPS; k++) {
        curl[f][j] = from + ((to - from) * k) / STEPS;
        if (nearest(f, j) < 0) {
          curl[f][j] = last;
          touched = true;
          break;
        }
        last = curl[f][j];
      }
    }
    deepest = Math.min(deepest, nearest(f, 0));
    if (touched) touching.push(f);
  }
  hand.close(curl, 1);
  return { curl, touching, deepest };
}
