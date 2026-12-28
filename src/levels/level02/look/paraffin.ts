/**
 * The paraffin, built in code: the cannery's drum, lying in an iron cradle with a tap at its +x end, and the can that is filled from it
 * and carried. Both stand on y = 0. The can is the ochre of the lamp's paraffin valve.
 */
import { BoxGeometry, Group, Mesh, Quaternion, ShaderChunk, TorusGeometry, Vector3, type BufferGeometry, type Material } from 'three';
import { agedMetal, Cast } from './lampValves';

const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
const X = V(1, 0, 0);
const IRON = '#2c2b2a';
const BRASS = '#8d642f';
const OCHRE = '#b67c1a';
const DRUM_PAINT = '#33505a';
/** The drum's axis above the floor, and half its length. */
const AXIS = 0.66;
const HALF = 0.44;
/** Where the can stands from the middle of the drum: under the tap. */
export const CAN_AT = HALF + 0.115;

const count = (g: BufferGeometry) => (g.index?.count ?? g.getAttribute('position').count) / 3;
function made(k: Cast, metal: Material) {
  const mesh = new Mesh(k.done(), metal);
  const group = new Group();
  group.add(mesh);
  return {
    group,
    triangles: count(mesh.geometry),
    dispose: () => {
      mesh.geometry.dispose();
      metal.dispose();
    },
  };
}

export function paraffinDrum() {
  const k = new Cast();
  k.turned('paint', DRUM_PAINT, -HALF, AXIS, 0, [[0, 14], [268, 14], [272, 0], [289, 0], [289, 22], [279, 30], [279, 282], [295, 292], [295, 304], [279, 314], [279, 566], [295, 576], [295, 588], [279, 598], [279, 850], [289, 858], [289, 880], [272, 880], [268, 866], [0, 866]], 24, X);
  // The filler on top, and the tap low in the end.
  k.turned('brass', BRASS, -0.1, AXIS + 0.274, 0, [[44, 0], [44, 14], [34, 18], [34, 34], [0, 36]], 10);
  const tap = V(HALF + 0.115, AXIS - 0.19, 0);
  k.turned('brass', BRASS, HALF - 0.016, tap.y, 0, [[40, 0], [40, 14], [17, 18], [15, 90], [23, 94], [23, 152], [14, 160], [0, 161]], 10, X);
  k.rod('brass', BRASS, tap, V(tap.x, tap.y - 0.075, 0), 0.013, 8, 0.015);
  k.rod('brass', BRASS, tap, V(tap.x, tap.y + 0.052, 0), 0.009, 6);
  k.add(new BoxGeometry(0.014, 0.012, 0.105), 'brass', BRASS, V(tap.x, tap.y + 0.055, 0.02));
  // The cradle: two saddles on splayed legs, tied along the floor.
  for (const x of [-0.29, 0.29]) {
    k.add(new TorusGeometry(0.292, 0.016, 4, 12, Math.PI * 0.76), 'iron', IRON, V(x, AXIS, 0), new Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI / 2).multiply(new Quaternion().setFromAxisAngle(V(0, 0, 1), Math.PI * 1.12)));
    for (const s of [-1, 1]) {
      k.rod('iron', IRON, V(x, 0, s * 0.27), V(x, AXIS - 0.19, s * 0.225), 0.021, 4);
      k.add(new BoxGeometry(0.1, 0.014, 0.08), 'iron', IRON, V(x, 0.007, s * 0.26));
    }
    k.rod('iron', IRON, V(x, 0.2, -0.25), V(x, 0.2, 0.25), 0.014, 4);
  }
  for (const s of [-1, 1]) k.rod('iron', IRON, V(-0.29, 0.2, s * 0.25), V(0.29, 0.2, s * 0.25), 0.014, 4);
  return made(k, agedMetal());
}

/** `held` is the one in the player's hand, right beside the lantern's light, which would bleach it at full strength. */
export function paraffinCan(held = false) {
  const k = new Cast();
  k.turned('paint', OCHRE, 0, 0, 0, [[0, 4], [84, 4], [88, 0], [92, 3], [92, 11], [87, 16], [87, 74], [90, 79], [87, 84], [87, 186], [92, 191], [92, 199], [84, 204], [34, 244], [34, 250]], 22);
  k.turned('brass', BRASS, 0, 0.246, 0, [[30, 0], [37, 3], [37, 24], [31, 28], [10, 29], [10, 36], [0, 37]], 12);
  // The spout, braced to the shoulder, and the handles: one to carry by, one behind to pour by.
  k.tube('paint', OCHRE, [V(0.078, 0.05, 0), V(0.118, 0.085, 0), V(0.138, 0.17, 0), V(0.168, 0.262, 0)], 0.0125, 8, 8);
  k.rod('brass', BRASS, V(0.164, 0.252, 0), V(0.178, 0.29, 0), 0.0145, 8, 0.01, true);
  k.rod('paint', OCHRE, V(0.08, 0.196, 0), V(0.146, 0.196, 0), 0.004, 4);
  k.tube('iron', IRON, [V(0, 0.196, 0.088), V(0, 0.262, 0.086), V(0, 0.322, 0.05), V(0, 0.334, 0), V(0, 0.322, -0.05), V(0, 0.262, -0.086), V(0, 0.196, -0.088)], 0.0045, 16, 5);
  k.rod('paint', '#4a2d1a', V(0, 0.333, -0.042), V(0, 0.333, 0.042), 0.0115, 8);
  k.tube('paint', OCHRE, [V(-0.085, 0.176, 0), V(-0.128, 0.17, 0), V(-0.134, 0.11, 0), V(-0.087, 0.06, 0)], 0.0075, 8, 5);
  const metal = agedMetal();
  if (held) {
    const aged = metal.onBeforeCompile;
    metal.onBeforeCompile = (s, gl) => {
      aged.call(metal, s, gl);
      s.fragmentShader = s.fragmentShader.replace(
        '#include <lights_fragment_begin>',
        ShaderChunk.lights_fragment_begin.replace('getPointLightInfo( pointLight, geometryPosition, directLight );', 'getPointLightInfo( pointLight, geometryPosition, directLight );\n\t\tdirectLight.color *= .16;'),
      );
    };
    metal.customProgramCacheKey = () => 'paraffin-can-held';
  }
  return made(k, metal);
}
