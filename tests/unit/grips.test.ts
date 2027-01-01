/** Mehdi's hand on each thing in the village, worked out on the shipped arms model: does it reach, touch, and stay out of it. */
import { beforeAll, describe, expect, it } from 'vitest';
import { AnimationMixer, Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { createHand, FINGERS, type Hand } from '../../src/player/arms/hand';
import { bandageGrip, closeHand, gapTo, GRIPS, planGrip, toWorld, wristFor, type Eye, type Grip } from '../../src/levels/level01/grips';
import { eyeFor } from '../../src/levels/level01/handling';
import { FINDS, spotOf } from '../../src/levels/level01/finds';
import { spot } from '../../src/levels/level01/interactables';
import { PIPE_SPOT } from '../../src/levels/level01/pipeSpot';
import { SUPPLIES } from '../../src/levels/level01/story/story';
import { readModel } from './support/model';

type Side = 'left' | 'right';
let hands: Record<Side, Hand>;

beforeAll(async () => {
  const { scene, clips } = await readModel('public/assets/characters/mehdi-arms-pipe.glb');
  const clip = (name: string) => clips.find((c) => c.name === name)!;
  hands = { left: createHand(scene, 'left', clip('pipe_idle')), right: createHand(scene, 'right', clip('torch')) };
  const mixer = new AnimationMixer(scene);
  mixer.clipAction(clip('idle')).play();
  mixer.update(0.01);
  hands.left.keep();
  hands.right.keep();
}, 30_000);

const lying = (x: number, y: number, z: number, yaw: number) => new Matrix4().makeRotationY(yaw).setPosition(x, y, z);
const THINGS: [string, Grip, Matrix4, Side[]][] = [
  ...(['flashlight', 'fuse', 'canister', 'gear', 'key', 'fragment'] as const).map((id): [string, Grip, Matrix4, Side[]] => {
    const s = spot(id);
    return [id, GRIPS[id], lying(s.x, s.y, s.z, s.yaw), id === 'flashlight' ? ['right'] : ['left', 'right']];
  }),
  ...SUPPLIES.map((id): [string, Grip, Matrix4, Side[]] => {
    const s = spot(id);
    return [id, bandageGrip(1.05), lying(s.x, 0, s.z, s.yaw), ['left', 'right']];
  }),
  ['pipe', GRIPS.pipe, lying(PIPE_SPOT.x, PIPE_SPOT.y, PIPE_SPOT.z, PIPE_SPOT.yaw), ['left']],
  ...FINDS.map((f): [string, Grip, Matrix4, Side[]] => {
    const s = spotOf(f);
    const onSide = new Matrix4().compose(new Vector3(), new Quaternion().setFromEuler(new Euler(0, 0, -Math.PI / 2)), new Vector3(1.3, 1.3, 1.3));
    return [f.id, GRIPS[f.id as 'rifle'], lying(s.x, s.y + 0.02, s.z, s.yaw).multiply(onSide), ['left']];
  }),
];

/** The hand put on a thing by a player standing `turn` round from its front. */
function take(hand: Hand, grip: Grip, thing: Matrix4, turn: number) {
  hand.restore();
  hand.keep();
  const middle = new Vector3().setFromMatrixPosition(thing);
  const front = Math.atan2(thing.elements[8], thing.elements[10]) + turn;
  const player = { x: middle.x + Math.sin(front) * 0.82, z: middle.z + Math.cos(front) * 0.82, y: 0, ground: 0, yaw: 0, pitch: 0, vx: 0, vy: 0, vz: 0, crouch: 0, dash: { left: 0, x: 0, z: 0 } };
  const eyeAt = (at: Vector3): Eye => {
    const go = eyeFor(at, player);
    const from = new Vector3(player.x + go.x, 1.65 + go.y, player.z + go.z);
    const q = new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(from, at, new Vector3(0, 1, 0)));
    return { matrix: new Matrix4().compose(from, q, new Vector3(1, 1, 1)), widen: 1.263 };
  };
  const plan = planGrip(hand, grip, grip.holds, thing, eyeAt(middle));
  hand.restore();
  hand.keep();
  const at = plan.at.clone().applyMatrix4(thing);
  const eye = eyeAt(at);
  const facing = new Quaternion();
  const wrist = wristFor(plan, at, eye, eye.matrix.clone().invert(), facing, new Vector3());
  hand.reach(wrist, facing, 1);
  const closed = closeHand(hand, grip, plan, thing, eye);
  const apart = toWorld(hand.toArms(plan.anchor.clone()), eye).distanceTo(at);
  return { plan, closed, apart, eye };
}

describe.each(THINGS)('%s', (_, grip, thing, sides) => {
  it.each(sides.flatMap((side) => [-45, 0, 45].map((deg): [Side, number] => [side, deg])))('is held by the %s hand, taken from %d degrees', (side, deg) => {
    const { plan, closed, apart } = take(hands[side], grip, thing, (deg * Math.PI) / 180);
    // It gets there: no gap between the hand and the place it takes hold of.
    expect(apart).toBeLessThan(0.012);
    // At least two fingers, or a finger and the thumb, are on it.
    expect(closed.touching.length).toBeGreaterThanOrEqual(2);
    if (plan.hold.kind === 'pinch') expect(closed.touching).toEqual(expect.arrayContaining(['thumb', 'index']));
    // No finger's skin is further in than flesh gives (and these shapes are a little fuller than the models).
    expect(closed.deepest).toBeGreaterThan(-0.024);
    // And no wrist is wrung round to do it.
    expect(plan.awkward).toBeLessThan((115 * Math.PI) / 180);
    // Every joint bends the way a finger bends, and no further than a fist.
    for (const f of FINGERS) for (const joint of closed.hold[f]) expect(joint).toBeGreaterThanOrEqual(0);
    for (const f of FINGERS) for (const joint of closed.hold[f]) expect(joint).toBeLessThanOrEqual(1.25);
  });
});

it('knows how far a point is from each kind of shape', () => {
  const p = (x: number, y: number, z: number) => new Vector3(x, y, z);
  expect(gapTo([{ kind: 'capsule', a: [-1, 0, 0], b: [1, 0, 0], r: 0.5 }], p(0, 2, 0))).toBeCloseTo(1.5);
  expect(gapTo([{ kind: 'box', at: [0, 0, 0], half: [1, 1, 1] }], p(0, 0, 0))).toBeCloseTo(-1);
  expect(gapTo([{ kind: 'ring', at: [0, 0, 0], radius: 1, r: 0.1 }], p(1, 0, 0))).toBeCloseTo(-0.1);
  expect(gapTo([{ kind: 'disc', at: [0, 0, 0], radius: 1, half: 0.1 }], p(0, 0, 0.3))).toBeCloseTo(0.2);
});
