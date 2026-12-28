/**
 * The sluice's winding gear on the quay, built in code: a spoked wheel on a cast iron stand, and the screw it drives, which goes
 * down through the quay to the gate. Stands on y = 0 and is worked from +z. The wheel is low enough to be looked over, because
 * whoever turns it has to see the buoy. The screw stands high while the gate is up and sinks as it is shut.
 */
import { BoxGeometry, CylinderGeometry, Group, Mesh, Quaternion, TorusGeometry, Vector3, type BufferGeometry } from 'three';
import { agedMetal, Cast, flange } from './lampValves';

const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
const IRON = '#2c2b2a';
const BRASS = '#a9793a';
const PAINT = '#6f7a45';
/** The wheel's middle, its radius, and how far the screw travels. */
const HUB = 0.98;
const RADIUS = 0.36;
const TRAVEL = 0.5;
const FRONT = V(0, 0, 1);
/** Where the screw stands, behind the gearbox. */
const SCREW = -0.09;

function stand() {
  const k = new Cast();
  k.add(new BoxGeometry(0.46, 0.05, 0.36), 'iron', IRON, V(0, 0.025, 0));
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.rod('brass', BRASS, V(x * 0.19, 0.04, z * 0.14), V(x * 0.19, 0.075, z * 0.14), 0.016, 6);
  // Two legs that lean together, so there is little to see past, tied half way.
  for (const s of [-1, 1]) {
    k.rod('iron', IRON, V(s * 0.17, 0.04, 0), V(s * 0.055, HUB - 0.06, 0), 0.032, 8, 0.024);
    k.rod('iron', IRON, V(s * 0.17, 0.05, -0.13), V(s * 0.05, HUB - 0.12, -0.03), 0.016, 5, 0.013, true);
  }
  k.rod('iron', IRON, V(-0.12, 0.45, 0), V(0.12, 0.45, 0), 0.015, 6);
  // The gearbox, with a brass cap round the shaft.
  k.turned('iron', IRON, 0, HUB, -0.13, [[0, 0], [82, 6], [98, 24], [98, 96], [82, 114], [44, 120], [44, 142]], 13, FRONT);
  k.turned('brass', BRASS, 0, HUB, 0.008, [[50, 0], [50, 14], [30, 26], [20, 26]], 14, FRONT);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.5;
    k.rod('brass', BRASS, V(Math.sin(a) * 0.078, HUB + Math.cos(a) * 0.078, -0.02), V(Math.sin(a) * 0.078, HUB + Math.cos(a) * 0.078, -0.002), 0.0085, 4);
  }
  // The collar the screw runs in, above and below, and its hole in the quay.
  for (const [y, h] of [[HUB + 0.085, 0.05], [HUB - 0.135, 0.05]]) k.rod('brass', BRASS, V(0, y, SCREW), V(0, y + h, SCREW), 0.04, 8);
  flange(k, V(0, 0.056, SCREW), V(0, 1, 0), 0.07);
  return k.done();
}

/** The screw, long enough to reach into the quay with the gate up. A thread is only ridges, near enough. Its top is at 0. */
function screw() {
  const k = new Cast();
  // Only what can rise out of the gearbox is threaded; below that it is a plain rod.
  const [length, ridges] = [0.78, 17];
  const profile: number[][] = [[15, -1780]];
  for (let i = 0; i < ridges; i++) {
    const y = (-length + ((i + 0.5) / ridges) * (length - 0.06)) * 1000;
    profile.push([13, y - 8], [18, y + 6]);
  }
  profile.push([13, -56], [13, -14], [0, -10]);
  k.turned('iron', '#4b4845', 0, 0, 0, profile, 6);
  // A brass nut on the end, to be seen from a distance.
  k.rod('brass', BRASS, V(0, -0.045, 0), V(0, 0, 0), 0.03, 6);
  return k.done();
}

/** The wheel about its own middle, turning round z. */
function wheel() {
  const k = new Cast();
  k.add(new TorusGeometry(RADIUS, 0.0155, 6, 30), 'paint', PAINT);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    k.rod('paint', PAINT, V(Math.sin(a) * 0.04, Math.cos(a) * 0.04, -0.012), V(Math.sin(a) * RADIUS, Math.cos(a) * RADIUS, 0), 0.0125, 6, 0.0095, true);
  }
  k.turned('paint', PAINT, 0, 0, -0.05, [[0, 0], [30, 2], [48, 24], [48, 58], [34, 70], [18, 72]], 10, FRONT);
  k.add(new CylinderGeometry(0.021, 0.021, 0.026, 6), 'brass', BRASS, V(0, 0, 0.03), new Quaternion().setFromUnitVectors(V(0, 1, 0), FRONT));
  // The peg it is cranked by.
  k.rod('brass', BRASS, V(0, RADIUS, 0), V(0, RADIUS, 0.03), 0.011, 6);
  k.turned('paint', '#4a2c18', 0, RADIUS, 0.03, [[8, 0], [15, 12], [17, 50], [13, 88], [0, 94]], 7, FRONT);
  return k.done();
}

const count = (g: BufferGeometry) => (g.index?.count ?? g.getAttribute('position').count) / 3;

export interface SluiceGear {
  group: Group;
  /** 0 with the gate up, 1 with it shut; anything between while it is being wound. */
  set: (shut: number) => void;
  triangles: number;
  dispose: () => void;
}

export function sluiceGear(): SluiceGear {
  const metal = agedMetal();
  const group = new Group();
  const [still, spindle, hand] = [stand(), screw(), wheel()].map((g) => new Mesh(g, metal));
  spindle.position.z = SCREW;
  hand.position.set(0, HUB, 0.085);
  group.add(still, spindle, hand);
  const set = (shut: number) => {
    hand.rotation.z = -shut * Math.PI * 4 + 0.35;
    spindle.position.y = HUB + 0.2 + TRAVEL * (1 - shut);
    spindle.rotation.y = shut * Math.PI * 4;
  };
  set(0);
  return {
    group,
    set,
    triangles: [still, spindle, hand].reduce((n, m) => n + count(m.geometry), 0),
    dispose: () => {
      for (const m of [still, spindle, hand]) m.geometry.dispose();
      metal.dispose();
    },
  };
}
