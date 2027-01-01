/**
 * How each thing in the village is taken hold of: where the hand goes on it, what the fingers close round, and how
 * heavy it is. All in the thing's own space, in metres, measured from its model. No React; three only for vectors.
 */
import { Matrix4, Quaternion, Vector3 } from 'three';
import { blendCurl, closeOn, curlOf, FINGERS, type Curl, type Finger, type Hand } from '../../player/arms/hand';
import type { PickupTimes } from '../../core/pickup';

type V = readonly [number, number, number];

/** What the fingers meet. */
export type Solid =
  | { kind: 'capsule'; a: V; b: V; r: number }
  /** A box, its edges rounded by `r`. */
  | { kind: 'box'; at: V; half: V; r?: number }
  /** A ring lying in its x-y plane. */
  | { kind: 'ring'; at: V; radius: number; r: number }
  /** A disc whose axis is z. */
  | { kind: 'disc'; at: V; radius: number; half: number };

export type Hold =
  /** The hand wraps round a bar. */
  | { kind: 'bar'; at: V; axis: V; radius: number }
  /** The rim of a disc whose axis is z: fingers flat behind it, thumb in front. Anywhere round it. */
  | { kind: 'rim'; at: V; radius: number; half: number }
  /** Thumb and first finger press on it along `across`, where it is `thick`. */
  | { kind: 'pinch'; at: V; across: V; thick: number };

export interface Grip {
  /** Tried in turn; the one the hand comes to most easily is used. */
  holds: readonly Hold[];
  solids: readonly Solid[];
  /** It lies on something: the hand comes from above, and the fingers stop at what it lies on. */
  lies: boolean;
  /** For the other hand, when that is free: under a long gun. */
  second?: Hold;
  weight: 'small' | 'medium' | 'large';
  /** What it sounds like in the hand. */
  sound: 'soft' | 'metal' | 'heavy' | 'weapon';
}

const X: V = [1, 0, 0];
const Y: V = [0, 1, 0];
const Z: V = [0, 0, 1];

const rod = (axis: 'x' | 'y', y: number, half: number, r: number): Solid[] => [
  { kind: 'capsule', a: axis === 'x' ? [-half + r, y, 0] : [0, y - half + r, 0], b: axis === 'x' ? [half - r, y, 0] : [0, y + half - r, 0], r },
];

/** The bandage is drawn in its shelf's space: the roll's middle there, and the way it lies (ShelfBandages). */
const ROLL = 0.95;
const rollAxis: V = [Math.sin(ROLL), 0, Math.cos(ROLL)];
export const bandageGrip = (y: number): Grip => {
  const end = (s: number): V => [rollAxis[0] * 0.02 * s, y, 0.1 + rollAxis[2] * 0.02 * s];
  return {
    holds: [{ kind: 'bar', at: [0, y, 0.1], axis: rollAxis, radius: 0.046 }],
    solids: [{ kind: 'capsule', a: end(-1), b: end(1), r: 0.046 }],
    lies: true,
    weight: 'small',
    sound: 'soft',
  };
};

export const GRIPS = {
  flashlight: { holds: [{ kind: 'bar', at: [0.01, 0.04, 0], axis: X, radius: 0.033 }], solids: rod('x', 0.04, 0.12, 0.033), lies: true, weight: 'medium', sound: 'soft' },
  fuse: { holds: [{ kind: 'bar', at: [0, 0.04, 0], axis: X, radius: 0.041 }], solids: rod('x', 0.04, 0.11, 0.041), lies: true, weight: 'medium', sound: 'metal' },
  canister: {
    holds: [{ kind: 'bar', at: [0.02, 0.479, 0], axis: X, radius: 0.017 }],
    solids: [
      { kind: 'capsule', a: [-0.1, 0.479, 0], b: [0.15, 0.479, 0], r: 0.017 },
      { kind: 'box', at: [0, 0.21, 0], half: [0.17, 0.21, 0.09] },
    ],
    lies: true,
    weight: 'medium',
    sound: 'heavy',
  },
  gear: {
    holds: [{ kind: 'rim', at: [0, 0.19, 0], radius: 0.19, half: 0.025 }],
    solids: [{ kind: 'disc', at: [0, 0.19, 0], radius: 0.19, half: 0.025 }],
    lies: false,
    weight: 'medium',
    sound: 'metal',
  },
  // Its model is drawn 1.4 times its built size.
  key: {
    holds: [
      { kind: 'pinch', at: [0, 0.02, 0], across: X, thick: 0.0252 },
      { kind: 'pinch', at: [0, 0.02, 0], across: Z, thick: 0.0252 },
    ],
    solids: [
      { kind: 'ring', at: [0, 0.126, 0], radius: 0.056, r: 0.0154 },
      { kind: 'box', at: [0, -0.028, 0], half: [0.0126, 0.105, 0.0126] },
    ],
    lies: false,
    weight: 'small',
    sound: 'soft',
  },
  fragment: {
    holds: [
      { kind: 'pinch', at: [0, -0.05, 0], across: X, thick: 0.018 },
      { kind: 'pinch', at: [0, -0.05, 0], across: Z, thick: 0.018 },
    ],
    solids: [{ kind: 'capsule', a: [0, -0.12, 0], b: [0, -0.036, 0], r: 0.009 }],
    lies: false,
    weight: 'small',
    sound: 'soft',
  },
  pipe: { holds: [{ kind: 'bar', at: [-0.06, 0.02, 0], axis: X, radius: 0.019 }], solids: [{ kind: 'capsule', a: [-0.33, 0.02, 0], b: [0.33, 0.02, 0], r: 0.019 }], lies: true, weight: 'large', sound: 'weapon' },
  handgun: {
    holds: [{ kind: 'bar', at: [0, -0.002, 0.004], axis: Y, radius: 0.02 }, { kind: 'bar', at: [0, 0.07, -0.05], axis: Z, radius: 0.016 }],
    solids: [
      { kind: 'box', at: [0, 0.0, 0.0], half: [0.016, 0.045, 0.026], r: 0.006 },
      { kind: 'box', at: [0, 0.073, -0.06], half: [0.016, 0.018, 0.1], r: 0.004 },
    ],
    lies: true,
    weight: 'medium',
    sound: 'weapon',
  },
  'handgun-ammo': {
    holds: [{ kind: 'bar', at: [0, -0.054, 0.003], axis: Y, radius: 0.014 }],
    solids: [{ kind: 'box', at: [0, -0.054, 0.003], half: [0.009, 0.054, 0.026] }],
    lies: true,
    weight: 'small',
    sound: 'metal',
  },
  rifle: {
    holds: [{ kind: 'bar', at: [0, -0.035, 0.02], axis: Y, radius: 0.022 }, { kind: 'bar', at: [0, 0.09, -0.06], axis: Z, radius: 0.03 }],
    solids: [
      { kind: 'box', at: [0, -0.03, 0.02], half: [0.017, 0.06, 0.028], r: 0.006 },
      { kind: 'box', at: [0, 0.084, -0.06], half: [0.027, 0.04, 0.16], r: 0.008 },
      { kind: 'box', at: [0, 0.1, -0.31], half: [0.022, 0.024, 0.12], r: 0.008 },
    ],
    lies: true,
    second: { kind: 'bar', at: [0, 0.1, -0.28], axis: Z, radius: 0.022 },
    weight: 'large',
    sound: 'weapon',
  },
  'rifle-ammo': {
    holds: [{ kind: 'bar', at: [0, -0.1, -0.04], axis: Y, radius: 0.02 }],
    solids: [{ kind: 'box', at: [0, -0.11, -0.047], half: [0.014, 0.11, 0.045] }],
    lies: true,
    weight: 'small',
    sound: 'metal',
  },
} satisfies Record<string, Grip>;

/** How long each step lasts, by weight. */
export const TIMES: Record<Grip['weight'], PickupTimes> = {
  small: { clear: 0.22, approach: 0.6, reach: 0.42, grip: 0.18, lift: 0.42, stow: 0.28, return: 0.3 },
  medium: { clear: 0.22, approach: 0.6, reach: 0.46, grip: 0.2, lift: 0.5, stow: 0.32, return: 0.32 },
  large: { clear: 0.22, approach: 0.6, reach: 0.52, grip: 0.24, lift: 0.6, stow: 0.36, return: 0.36 },
};

const v = new Vector3();
const w = new Vector3();
const u = new Vector3();

/** How far a point in the thing's space is from it: negative inside. */
export function gapTo(solids: readonly Solid[], p: Vector3): number {
  let best = Infinity;
  for (const s of solids) {
    let d: number;
    if (s.kind === 'capsule') {
      v.fromArray(s.a);
      w.fromArray(s.b).sub(v);
      const t = Math.max(0, Math.min(1, u.copy(p).sub(v).dot(w) / (w.lengthSq() || 1)));
      d = u.copy(p).sub(v).addScaledVector(w, -t).length() - s.r;
    } else {
      v.copy(p).sub(w.fromArray(s.at));
      if (s.kind === 'ring') d = Math.hypot(Math.hypot(v.x, v.y) - s.radius, v.z) - s.r;
      else if (s.kind === 'disc') {
        const x = Math.hypot(v.x, v.y) - s.radius;
        const z = Math.abs(v.z) - s.half;
        d = Math.min(0, Math.max(x, z)) + Math.hypot(Math.max(0, x), Math.max(0, z));
      } else {
        const r = s.r ?? 0;
        const x = Math.abs(v.x) - s.half[0] + r;
        const y = Math.abs(v.y) - s.half[1] + r;
        const z = Math.abs(v.z) - s.half[2] + r;
        d = Math.min(0, Math.max(x, y, z)) + Math.hypot(Math.max(0, x), Math.max(0, y), Math.max(0, z)) - r;
      }
    }
    best = Math.min(best, d);
  }
  return best;
}

/** Half the thickness of a finger, and of the hand at the palm. */
const FLESH = 0.0085;

const PINCH: Curl = { thumb: [0, 1.15, 1.2], index: [1, 1, 1.25], middle: [0.95, 0.95, 0.95], ring: [1, 1, 1], pinky: [1, 1, 1] };
const PINCH_OPEN: Curl = { thumb: [0, 0.2, 0.2], index: [0.2, 0.25, 0.3], middle: [0.7, 0.75, 0.75], ring: [0.85, 0.85, 0.85], pinky: [0.9, 0.9, 0.9] };
const WRAP: Curl = curlOf(1.15);
const WRAP_OPEN: Curl = { thumb: [0, 0.1, 0.15], index: [0.12, 0.2, 0.2], middle: [0.14, 0.22, 0.22], ring: [0.16, 0.24, 0.24], pinky: [0.18, 0.26, 0.26] };

/** What the eye is, for a grip: the camera's place and turn, and how much wider than life the arms are drawn. */
export interface Eye {
  matrix: Matrix4;
  widen: number;
}
/** A point of the world in the arms' space, and back. */
export const toArms = (p: Vector3, eye: Eye, inverse: Matrix4) => {
  p.applyMatrix4(inverse);
  p.x /= eye.widen;
  p.y /= eye.widen;
  return p;
};
export const toWorld = (p: Vector3, eye: Eye) => {
  p.x *= eye.widen;
  p.y *= eye.widen;
  return p.applyMatrix4(eye.matrix);
};

export interface Plan {
  hold: Hold;
  /** Which way the hand is turned, in the world. */
  turn: Quaternion;
  /** The point of the hand that goes to `at`, in the hand's space. */
  anchor: Vector3;
  /** Where on the thing it goes, in the thing's space. */
  at: Vector3;
  open: Curl;
  most: Curl;
  /** Radians from the way a hand falls when it reaches out. */
  awkward: number;
}

/** The way a hand comes to something by itself, for someone facing it: along the fingers, and out of its back. */
const EASY = {
  rim: { along: new Vector3(0.9, -0.1, -0.4), out: new Vector3(-0.35, -0.1, -0.9) },
  bar: { along: new Vector3(0.3, -0.3, -0.9), out: new Vector3(-0.4, 0.87, -0.25) },
  pinch: { along: new Vector3(0.35, -0.35, -0.87), out: new Vector3(-0.75, 0.6, 0.1) },
};
const TURNS = 24;
/** How far an arm goes with ease, in metres. */
const ARM = 0.64;
/** How far the open thumb is folded in, and how far off the palm a bar may be taken, in metres: what is tried. */
const THUMBS = [0.15, 0.5, 0.85, 1.15];
const HIGHER = [0, 0.012, 0.026];
const BEHIND = [0.012, 0.026, 0.04];
/** The ends of the thumb and the first finger among a hand's points: seven to a finger. */
const TIPS = [5, 6, 12, 13];

/** Chooses how `hand` takes hold of a thing standing at `thing`, seen by `eye`. */
export function planGrip(hand: Hand, grip: Grip, holds: readonly Hold[], thing: Matrix4, eye: Eye): Plan {
  const inward = hand.side === 'left' ? 1 : -1;
  // Level: a hand does not tip with the head.
  const ahead = new Vector3(0, 0, -1).transformDirection(eye.matrix);
  const look = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.atan2(-ahead.x, -ahead.z));
  const lies = new Quaternion();
  thing.decompose(new Vector3(), lies, new Vector3());
  const origin = hand.position(new Vector3());
  const undo = hand.turn(new Quaternion()).invert();
  const inHand = (q: Vector3) => q.sub(origin).applyQuaternion(undo);
  /** The fingers and the palm posed so, as points in the hand's space. */
  const shape = (curl: Curl) => {
    hand.close(curl, 1);
    const points: Vector3[] = [];
    for (const f of FINGERS) points.push(...hand.probe(f, 0, []).map(inHand));
    for (const along of [0.45, 0.75]) points.push(hand.palm(0, new Vector3()).multiplyScalar(along / 0.82));
    return points;
  };
  /** Between the thumb's tip and the finger's, closed on something this thick. */
  const pinched = (thick: number) => {
    const apart = (thick + 2 * FLESH * eye.widen) / Math.sqrt(eye.widen);
    let [lo, hi] = [0, 1];
    const tips = (t: number) => {
      hand.close(blendCurl(PINCH_OPEN, PINCH, t), 1);
      const tip = (f: Finger) => {
        const points = hand.probe(f, 2, []);
        return inHand(points[1].lerp(points[2], 0.5));
      };
      return { thumb: tip('thumb'), index: tip('index') };
    };
    for (let i = 0; i < 12; i++) {
      const mid = (lo + hi) / 2;
      const { thumb, index } = tips(mid);
      if (thumb.distanceTo(index) > apart) lo = mid;
      else hi = mid;
    }
    const { thumb, index } = tips(lo);
    return { t: lo, middle: thumb.clone().lerp(index, 0.5), across: index.clone().sub(thumb).normalize() };
  };

  const shoulder = new Vector3(-0.169 * inward, -0.235, 0.082);
  const back = thing.clone().invert();
  const scale = thing.getMaxScaleOnAxis();
  const floor = grip.lies ? restsAt(grip, thing) : -Infinity;
  const spotted = new Vector3();
  const seen = eye.matrix.clone().multiply(new Matrix4().makeScale(eye.widen, eye.widen, 1));
  const unseen = seen.clone().invert();
  const lens = new Quaternion().setFromRotationMatrix(eye.matrix).invert();
  /** How deep the hand, put there, is in the thing or in what it lies on: all its points together, in metres. */
  const inside = (points: readonly Vector3[], turn: Quaternion, anchor: Vector3, at: Vector3, middle: Vector3) => {
    const rig = lens.clone().multiply(turn);
    const root = spotted.fromArray([at.x, at.y, at.z]).applyMatrix4(thing).applyMatrix4(unseen).sub(anchor.clone().applyQuaternion(rig)).clone();
    let sum = 0;
    // Further than the arm goes counts as well; the eye goes along to whichever part of the thing is taken.
    const along = at.clone().sub(middle).transformDirection(thing).multiplyScalar(at.distanceTo(middle) * scale).applyQuaternion(lens);
    const short = Math.max(0, root.clone().sub(along).distanceTo(shoulder) - ARM);
    let most = 0;
    for (const point of points) {
      spotted.copy(point).applyQuaternion(rig).add(root).applyMatrix4(seen);
      const low = spotted.y - floor;
      const deep = Math.max(0, FLESH * eye.widen - Math.min(low, gapTo(grip.solids, spotted.applyMatrix4(back)) * scale));
      sum += deep;
      most = Math.max(most, deep);
    }
    return most + sum * 0.1 + short * 1.5;
  };

  let best: Plan | null = null;
  let least = Infinity;
  for (const [i, hold] of holds.entries()) {
    const easy = EASY[hold.kind === 'pinch' ? 'pinch' : hold.kind === 'rim' ? 'rim' : 'bar'];
    const side = (d: Vector3) => new Vector3(d.x * inward, d.y, d.z).applyQuaternion(look);
    const natural = hand.facing(side(easy.along), side(easy.out), new Quaternion());
    const pinch = hold.kind === 'pinch' ? pinched(hold.thick) : null;
    // Open enough to go over it, the thumb no lower than what it lies on allows.
    const shapes = (hold.kind === 'pinch' ? [PINCH_OPEN] : hold.kind === 'rim' ? [curlOf(0)] : THUMBS.map((t): Curl => ({ ...WRAP_OPEN, thumb: [t * 0.6, t, t] }))).map((open) => ({ open, points: shape(open) }));
    // Closed on it, nothing but the two tips may meet it.
    if (pinch) shapes[0].points.push(...shape(blendCurl(PINCH_OPEN, PINCH, pinch.t)).filter((_, n) => !TIPS.includes(n)));
    const offer = (turn: Quaternion, anchor: Vector3, extra = 0, at = new Vector3(...hold.at)) => {
      const middle = new Vector3(...hold.at);
      const awkward = turn.angleTo(natural);
      const out = hand.back.clone().applyQuaternion(turn);
      // Past a right angle or so a wrist does not go by itself.
      let base = awkward + Math.max(0, awkward - 1.6) * 3 + extra + i * 0.3;
      // What lies on something is taken from above, and nothing is taken through itself.
      if (grip.lies && out.y < 0.35) base += (0.35 - out.y) * 6;
      for (const [k, { open, points }] of shapes.entries())
        for (const off of hold.kind === 'pinch' ? [0] : hold.kind === 'rim' ? BEHIND : HIGHER) {
          let cost = base + k * 0.06 + off * 14;
          if (cost >= least) continue;
          const held = off ? anchor.clone().addScaledVector(hand.back, -off) : anchor;
          cost += inside(points, turn, held, at, middle) * (pinch ? 45 : 22);
          if (cost >= least) continue;
          least = cost;
          best = { hold, turn: turn.clone(), anchor: held, at, open, most: hold.kind === 'pinch' ? PINCH : WRAP, awkward };
        }
    };
    if (hold.kind === 'bar') {
      const axis = new Vector3(...hold.axis).applyQuaternion(lies).normalize();
      const start = Math.abs(axis.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(0, 0, 1);
      start.addScaledVector(axis, -start.dot(axis)).normalize();
      const anchor = hand.palm((hold.radius * scale) / Math.sqrt(eye.widen), new Vector3());
      for (let k = 0; k < TURNS; k++) {
        const out = start.clone().applyAxisAngle(axis, (k / TURNS) * Math.PI * 2);
        for (const s of [1, -1]) offer(hand.facing(new Vector3().crossVectors(axis, out).multiplyScalar(s), out, new Quaternion()), anchor);
      }
      continue;
    }
    if (hold.kind === 'rim') {
      // Fingers on the side away from the eye, pointing to the middle.
      const axis = new Vector3(0, 0, 1).applyQuaternion(lies);
      const far = axis.dot(new Vector3(0, 0, -1).applyQuaternion(look)) > 0 ? 1 : -1;
      const anchor = hand.palm(0, new Vector3());
      for (let k = 0; k < TURNS; k++) {
        const angle = (k / TURNS) * Math.PI * 2;
        const radial = new Vector3(Math.cos(angle), Math.sin(angle), 0);
        const at = new Vector3(...hold.at).addScaledVector(radial, hold.radius - 0.02).setZ(hold.half * far);
        offer(hand.facing(radial.applyQuaternion(lies).negate(), axis.clone().multiplyScalar(far), new Quaternion()), anchor, 0, at);
      }
      continue;
    }
    if (!pinch || hold.kind !== 'pinch') continue;
    const across = new Vector3(...hold.across).applyQuaternion(lies).normalize();
    for (const s of [1, -1]) {
      const level = new Quaternion().setFromUnitVectors(pinch.across, across.clone().multiplyScalar(s));
      for (let k = 0; k < TURNS; k++) {
        const roll = new Quaternion().setFromAxisAngle(across, (k / TURNS) * Math.PI * 2);
        offer(roll.multiply(level), pinch.middle.clone());
      }
    }
  }
  return best!;
}

/** Where the wrist goes, in the arms' space, for the plan's point of the hand to be at `at` (in the world). */
export function wristFor(plan: Plan, at: Vector3, eye: Eye, inverse: Matrix4, turn: Quaternion, into: Vector3) {
  turn.setFromRotationMatrix(eye.matrix).invert().multiply(plan.turn);
  return toArms(into.copy(at), eye, inverse).sub(v.copy(plan.anchor).applyQuaternion(turn));
}

export interface Closed {
  /** Closed on it where it lies, and once it is off what it lay on. */
  grip: Curl;
  hold: Curl;
  touching: string[];
  /** The nearest any finger's skin comes to being inside it, in metres: negative is inside. */
  deepest: number;
}

/**
 * Closes the hand on the thing, the arm being where the plan puts it: how far each joint goes.
 */
export function closeHand(hand: Hand, grip: Grip, plan: Plan, thing: Matrix4, eye: Eye): Closed {
  const undo = thing.clone().invert();
  const scale = thing.getMaxScaleOnAxis();
  const rests = grip.lies ? restsAt(grip, thing) : -Infinity;
  const p = new Vector3();
  const gap = (floor: number) => (q: Vector3) => {
    toWorld(p.copy(q), eye);
    const above = p.y - floor;
    return Math.min(gapTo(grip.solids, p.applyMatrix4(undo)) * scale, above);
  };
  const pinch = plan.hold.kind === 'pinch';
  const flesh = FLESH * eye.widen;
  const on = closeOn(hand, plan.open, plan.most, gap(rests), flesh, pinch);
  const off = grip.lies ? closeOn(hand, on.curl, plan.most, gap(-Infinity), flesh, pinch) : on;
  // A finger with nothing under it lies as the one beside it does, not shut on air.
  if (!pinch)
    for (const [f, beside] of [['ring', 'middle'], ['pinky', 'ring'], ['index', 'middle']] as const)
      for (const c of [on, off]) if (!c.touching.includes(f)) c.curl[f] = c.curl[beside].map((x, i) => Math.min(x + 0.08, c.curl[f][i])) as Curl[Finger];
  return { grip: on.curl, hold: blendCurl(off.curl, off.curl, 0), touching: off.touching, deepest: Math.min(on.deepest, off.deepest) };
}

/** The height of what it lies on: its own lowest point. */
function restsAt(grip: Grip, thing: Matrix4) {
  let low = Infinity;
  const q = new Vector3();
  const scale = thing.getMaxScaleOnAxis();
  for (const s of grip.solids) {
    if (s.kind === 'capsule') for (const e of [s.a, s.b]) low = Math.min(low, q.fromArray(e).applyMatrix4(thing).y - s.r * scale);
    else if (s.kind === 'box')
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) low = Math.min(low, q.set(s.at[0] + x * s.half[0], s.at[1] + y * s.half[1], s.at[2] + z * s.half[2]).applyMatrix4(thing).y);
  }
  return low;
}
