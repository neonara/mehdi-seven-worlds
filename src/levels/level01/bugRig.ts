/**
 * Poses a bug's named parts from what it is doing. The models (public/assets/enemies) are rigid parts on hinge nodes;
 * this turns the hinges. All of it is drawing: it reads a bug and changes only its own model.
 */
import type { Object3D } from 'three';
import type { Bug, BugKind } from '../../core/combat/bug';
import { BUGS } from '../../core/combat/config';

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => v * v * (3 - 2 * v);

export interface Rig {
  kind: BugKind;
  root: Object3D;
  legs: { node: Object3D; lower: Object3D | null; side: -1 | 1; index: number }[];
  scythes: { node: Object3D; lower: Object3D | null; side: -1 | 1 }[];
  plates: Object3D[];
  jaws: { node: Object3D; side: -1 | 1 }[];
  head: Object3D | null;
  body: Object3D | null;
  /** The walk cycle, in radians. */
  gait: number;
}

export function makeRig(kind: BugKind, root: Object3D): Rig {
  const get = (name: string) => root.getObjectByName(name) ?? null;
  const legs: Rig['legs'] = [];
  for (const side of [-1, 1] as const) {
    for (let i = 1; i <= 4; i++) {
      const node = get(`leg_${side < 0 ? 'L' : 'R'}${i}`);
      if (node) legs.push({ node, lower: get(`leg_${side < 0 ? 'L' : 'R'}${i}_lower`), side, index: i });
    }
  }
  const scythes: Rig['scythes'] = [];
  for (const side of [-1, 1] as const) {
    const node = get(`scythe_${side < 0 ? 'L' : 'R'}`);
    if (node) scythes.push({ node, lower: get(`scythe_${side < 0 ? 'L' : 'R'}_lower`), side });
  }
  const plates = [1, 2, 3, 4, 5].map((n) => get(`plate_${n}`)).filter((n): n is Object3D => !!n);
  const jaws = ([-1, 1] as const).flatMap((side) => {
    const node = get(`jaw_${side < 0 ? 'L' : 'R'}`);
    return node ? [{ node, side }] : [];
  });
  return { kind, root, legs, scythes, plates, jaws, head: get('head'), body: get('body'), gait: 0 };
}

/**
 * `moving` is its speed now in metres a second. Time in the state and the spec decide how far through a windup it is.
 * `still` (reduced motion) leaves out the idle twitching.
 */
export function pose(rig: Rig, bug: Bug, moving: number, time: number, dt: number, still: boolean) {
  const spec = BUGS[bug.kind];
  const big = bug.kind === 'shellback';
  const dead = bug.state === 'dead';
  // How far into the rear-up, from 0 (low) to 1 (reared): the windup climbs, the strike drops, recovery eases.
  const windup = bug.state === 'windup' ? ease(clamp01(bug.t / spec.windup)) : bug.state === 'strike' ? 1 - clamp01(bug.t / (spec.strike * 0.8)) * 0.7 : bug.state === 'recover' ? 0.3 * (1 - clamp01(bug.t / spec.recover)) : 0;
  const strike = bug.state === 'strike' ? Math.sin(clamp01(bug.t / spec.strike) * Math.PI) : 0;
  const open = dead ? ease(clamp01(bug.t / 0.6)) : bug.state === 'windup' ? windup : bug.state === 'strike' ? 1 : bug.state === 'recover' ? 1 - clamp01(bug.t / spec.recover) * 0.9 : 0;

  rig.gait += moving * dt * (big ? 3.2 : 9);
  const walking = Math.min(1, moving / (big ? 1.2 : 2)) * (dead ? 0 : 1);
  const idle = still || dead ? 0 : Math.sin(time * 2 + bug.x) * 0.5 + 0.5;

  // The whole body: rears up for the windup, drops on the strike, lies over when dead.
  const sink = dead ? ease(clamp01(bug.t / 0.5)) : 0;
  rig.root.rotation.x = windup * (big ? 0.42 : 0.7) - strike * (big ? 0.18 : 0.3) + idle * 0.015;
  rig.root.position.y = -sink * (big ? 0.12 : 0.05) + (walking ? Math.abs(Math.sin(rig.gait)) * 0.012 * walking : 0);
  rig.root.rotation.z = !big && dead ? Math.PI * ease(clamp01(bug.t / 0.35)) : 0;
  if (bug.state === 'hurt') rig.root.rotation.x -= 0.25 * (1 - clamp01(bug.t / Math.max(0.01, spec.stagger)));

  for (const leg of rig.legs) {
    // Alternate tripods: the first leg on one side moves with the second on the other.
    const phase = rig.gait + ((leg.index + (leg.side > 0 ? 1 : 0)) % 2) * Math.PI;
    const swing = Math.sin(phase) * (big ? 0.28 : 0.45) * walking;
    const lift = Math.max(0, Math.cos(phase)) * (big ? 0.22 : 0.4) * walking;
    // The front pair reach up in the windup; a dead bug's legs curl in over it.
    const front = !big && leg.index === 1 ? windup * 0.9 : 0;
    const curl = dead ? ease(clamp01(bug.t / 0.5)) * (big ? 0.5 : 1.1) : 0;
    leg.node.rotation.set(0, swing, leg.side * (lift + front + curl));
    if (leg.lower) leg.lower.rotation.set(0, 0, leg.side * (lift * 0.6 + curl * 0.6));
  }

  for (const [i, s] of rig.scythes.entries()) {
    // Raised high in the windup, thrown down and inward on the strike, hanging when dead.
    const up = windup * 1.15 - strike * 1.9;
    const droop = dead ? -0.7 * ease(clamp01(bug.t / 0.5)) : 0;
    s.node.rotation.set(up + droop + idle * 0.03 * (i ? 1 : -1), -s.side * strike * 0.7, 0);
    if (s.lower) s.lower.rotation.set(windup * 0.4 - strike * 0.5, 0, 0);
  }

  // The plates open from the front hinge, the rear ones further, to show the belly.
  rig.plates.forEach((plate, i) => {
    const t = rig.plates.length > 1 ? i / (rig.plates.length - 1) : 0;
    plate.rotation.x = -open * (0.3 + t * 0.55) + (dead ? -0.12 * t : 0);
  });

  for (const jaw of rig.jaws) {
    jaw.node.rotation.set(0, jaw.side * (windup * 0.55 + (dead ? 0.5 : 0) + idle * 0.08), 0);
  }
  if (rig.head) rig.head.rotation.x = windup * (big ? 0.2 : 0.3) - strike * 0.3;
}
