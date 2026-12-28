/**
 * The harbourmaster's desk and the log lying open on it, built in code. Stands on y = 0 with its back to the wall and its front
 * along +z. Of what is written, only the approved line can be read; the rest has run in the damp.
 */
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, LatheGeometry, Mesh, MeshStandardMaterial,
  Quaternion, SRGBColorSpace, Vector2, Vector3, type Material,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NOISE } from './stormLantern';

const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
/** Metres: along the wall, out from it, and up. */
export const DESK = { width: 1.16, depth: 0.6, height: 0.78 } as const;
const OAK = '#6b4527';
const DARK = '#3c2616';
const LEATHER = '#4a1d18';
const BRASS = '#a9793a';
/** Where the middle of the open book is, on the desk top. */
const BOOK = V(0.06, DESK.height, 0.07);

type Stuff = 'wood' | 'leather' | 'metal';
const STUFF: Record<Stuff, number> = { wood: 0, leather: 1, metal: 2 };

function furniture() {
  const parts: BufferGeometry[] = [];
  let piece = 0;
  const add = (g: BufferGeometry, stuff: Stuff, colour: string, at: Vector3, q?: Quaternion, along = 0) => {
    const n = g.index ? g.toNonIndexed() : g;
    const p = n.getAttribute('position');
    piece += 1;
    // Where a point is in its own board, longest side first, so that every board has its own grain running the right way.
    const grain = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const v = [p.getX(i), p.getY(i), p.getZ(i)];
      grain.set([v[along] + piece * 1.37, v[(along + 1) % 3] + piece * 0.71, v[(along + 2) % 3]], i * 3);
    }
    if (q) n.applyQuaternion(q);
    n.translate(at.x, at.y, at.z);
    const c = new Color(colour);
    const colours = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) c.toArray(colours, i * 3);
    n.setAttribute('color', new BufferAttribute(colours, 3));
    n.setAttribute('grain', new BufferAttribute(grain, 3));
    n.setAttribute('stuff', new BufferAttribute(new Float32Array(p.count).fill(STUFF[stuff]), 1));
    n.deleteAttribute('uv');
    parts.push(n);
  };
  const board = (w: number, h: number, d: number, x: number, y: number, z: number, colour = OAK) => add(new BoxGeometry(w, h, d), 'wood', colour, V(x, y, z), undefined, [w, h, d].indexOf(Math.max(w, h, d)));
  const { width: W, depth: L, height: H } = DESK;

  // The top: four boards that have shrunk apart a little, in a frame.
  for (let i = 0; i < 4; i++) board(W - 0.006 * (i % 2), 0.028, L / 4 - 0.004, 0, H - 0.014, -L / 2 + (L / 4) * (i + 0.5));
  board(W - 0.07, 0.07, 0.022, 0, H - 0.063, L / 2 - 0.045, DARK);
  // A pedestal of three drawers on the right, two legs on the left, and a back.
  const [px, pw] = [W / 2 - 0.22, 0.36];
  for (const s of [-1, 1]) board(0.022, H - 0.07, L - 0.08, px + (s * (pw - 0.022)) / 2, (H - 0.028) / 2 + 0.02, 0, DARK);
  board(pw, 0.06, L - 0.09, px, 0.05, 0, DARK);
  board(pw - 0.04, H - 0.14, 0.012, px, H / 2, L / 2 - 0.075, '#160d07');
  for (let i = 0; i < 3; i++) {
    // The middle drawer has been left a hand's breadth open.
    const [y, out] = [0.185 + i * 0.196, i === 1 ? 0.045 : 0];
    board(pw - 0.056, 0.182, 0.02, px, y, L / 2 - 0.058 + out);
    if (out) board(pw - 0.08, 0.15, 0.06, px, y - 0.01, L / 2 - 0.09 + out, DARK);
    add(new LatheGeometry([[0, 0], [7, 0], [7, 8], [15, 15], [13, 24], [0, 27]].map(([r, h]) => new Vector2(r / 1000, h / 1000)), 9), 'metal', BRASS, V(px, y, L / 2 - 0.048 + out), new Quaternion().setFromUnitVectors(V(0, 1, 0), V(0, 0, 1)));
  }
  for (const z of [-1, 1]) board(0.055, H - 0.028, 0.055, -W / 2 + 0.06, (H - 0.028) / 2, z * (L / 2 - 0.065), DARK);
  board(0.03, 0.05, L - 0.18, -W / 2 + 0.06, 0.16, 0, DARK);
  board(W - 0.1, 0.4, 0.016, 0, H - 0.23, -L / 2 + 0.035, DARK);

  // The log's covers, two closed volumes, an inkwell and a pen.
  add(new BoxGeometry(0.47, 0.007, 0.315), 'leather', LEATHER, V(BOOK.x, H + 0.0035, BOOK.z));
  const turn = (a: number) => new Quaternion().setFromAxisAngle(V(0, 1, 0), a);
  for (const [h, y, a, c] of [[0.045, 0.0225, 0.22, '#23301f'], [0.036, 0.063, -0.1, LEATHER]] as const) {
    add(new BoxGeometry(0.2, h, 0.27), 'leather', c, V(-0.41, H + y, -0.1), turn(a));
    add(new BoxGeometry(0.202, h - 0.012, 0.262), 'leather', '#b9aa84', V(-0.41, H + y, -0.1).add(V(0.006, 0, 0.007).applyQuaternion(turn(a))), turn(a));
  }
  add(new LatheGeometry([[0, 0], [30, 0], [32, 6], [30, 32], [17, 38], [17, 46], [20, 48], [14, 49], [12, 38]].map(([r, h]) => new Vector2(r / 1000, h / 1000)), 14), 'metal', '#5e5a50', V(0.42, H, -0.14));
  const [a, b] = [V(0.33, H + 0.006, 0.2), V(0.49, H + 0.006, 0.05)];
  add(new CylinderGeometry(0.0022, 0.0042, a.distanceTo(b), 6), 'wood', '#21140c', a.clone().add(b).multiplyScalar(0.5), new Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()), 1);
  add(new CylinderGeometry(0.0042, 0.0008, 0.03, 5), 'metal', BRASS, a.clone().add(a.clone().sub(b).normalize().multiplyScalar(0.015)), new Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()));
  const g = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return g;
}

/** Old oak with a dry grain, rubbed pale at the edges it is leaned on; scuffed leather; dull metal. */
function worn() {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 grain; attribute float stuff; varying vec3 vG, vL; varying float vStuff;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = grain; vStuff = stuff; vL = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vG, vL; varying float vStuff;\n${NOISE}`).replace(
      '#include <metalnessmap_fragment>',
      `#include <metalnessmap_fragment>
      { float a = lf(vL * 22.), b = lf(vL * 120.);
        if (vStuff < .5) { float broad = lf(vec3(vG.x * 2.2, vG.yz * 26.)), fine = lf(vec3(vG.x * 9., vG.yz * 210.)); float rings = .5 + .5 * sin((vG.z * 60. + vG.y * 34. + broad * 7.) * 2.2);
          diffuseColor.rgb *= mix(.55, 1.4, broad * .55 + fine * .3 + rings * .15); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * .6, smoothstep(.5, .85, a) * .6);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.24, .16, .095), smoothstep(${(DESK.height - 0.03).toFixed(3)}, ${DESK.height.toFixed(3)}, vL.y) * smoothstep(${(DESK.depth / 2 - 0.05).toFixed(3)}, ${(DESK.depth / 2).toFixed(3)}, vL.z) * smoothstep(.2, .8, b) * .6);
          roughnessFactor = mix(.55, .9, fine); }
        else if (vStuff < 1.5) { diffuseColor.rgb *= mix(.6, 1.25, b) * mix(.8, 1.15, a); roughnessFactor = .7; }
        else { diffuseColor.rgb *= mix(.45, 1.1, a); metalnessFactor = .45; roughnessFactor = .4; } }`,
    );
  };
  m.customProgramCacheKey = () => 'harbour-desk';
  return m;
}

const [PAGE_W, PAGE_H] = [0.222, 0.3];

/** The two pages that show, rising from the spine and falling to the edge, with the block of leaves under them. */
function leaves() {
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const n = 8;
  const height = (t: number) => 0.0085 + 0.017 * Math.sin(Math.PI * Math.min(1, t * 1.25 + 0.06)) ** 0.9 * (1 - t * 0.45);
  for (const side of [-1, 1]) {
    const base = position.length / 3;
    // Across, from the spine out: the page itself, then straight down for the edge of the leaves.
    for (let i = 0; i <= n + 1; i++) {
      const t = Math.min(1, i / n);
      for (const z of [-1, 1]) {
        position.push(side * t * PAGE_W, i > n ? 0.007 : height(t), (z * PAGE_H) / 2);
        uv.push(0.5 + side * t * 0.5, 0.5 - z * 0.5);
      }
    }
    for (let i = 0; i <= n; i++) {
      const [a, b, c, d] = [0, 1, 2, 3].map((k) => base + i * 2 + k);
      if (side > 0) index.push(a, b, c, b, d, c);
      else index.push(a, c, b, b, c, d);
    }
    // Their front and back edges.
    for (const z of [0, 1]) {
      const low = position.length / 3;
      for (let i = 0; i <= n; i++) {
        position.push(position[(base + i * 2 + z) * 3], position[(base + i * 2 + z) * 3 + 1], position[(base + i * 2 + z) * 3 + 2], position[(base + i * 2 + z) * 3], 0.007, position[(base + i * 2 + z) * 3 + 2]);
        uv.push(0.5 + side * (i / n) * 0.5, 0.004, 0.5 + side * (i / n) * 0.5, 0.001);
      }
      for (let i = 0; i < n; i++) {
        const a = low + i * 2;
        index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Two pages of a ruled log. `heading` and `line` can be read, at the top of the right hand page; nothing else can. */
function writing(heading: string, line: string) {
  const [w, h] = [1536, 1024];
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width: w, height: h });
  const c = canvas.getContext('2d')!;
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  c.fillStyle = '#cdbf98';
  c.fillRect(0, 0, w, h);
  // Damp and foxing.
  for (let i = 0; i < 90; i++) {
    const [x, y, r] = [rnd() * w, rnd() * h, 20 + rnd() * 170];
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rnd() < 0.5 ? '120,86,40' : '236,226,196'},${0.05 + rnd() * 0.1})`);
    g.addColorStop(1, 'rgba(120,86,40,0)');
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  c.strokeStyle = 'rgba(70,92,120,.35)';
  c.lineWidth = 2;
  for (let y = 176; y < h - 60; y += 58) for (const x of [56, w / 2 + 56]) {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + w / 2 - 112, y);
    c.stroke();
  }
  // What the damp has taken: runs of strokes that were words once.
  const lost = (x0: number, x1: number, y: number, ink: number) => {
    c.lineWidth = 3;
    for (let x = x0; x < x1; ) {
      const word = 34 + rnd() * 90;
      c.strokeStyle = `rgba(38,34,48,${ink * (0.5 + rnd() * 0.5)})`;
      c.beginPath();
      c.moveTo(x, y - 8);
      for (let k = x; k < Math.min(x + word, x1); k += 7) c.quadraticCurveTo(k + 2, y - 8 - rnd() * 24, k + 7, y - 5 - rnd() * 8);
      c.stroke();
      x += word + 18;
    }
    if (rnd() < 0.6) {
      const x = x0 + rnd() * (x1 - x0);
      const g = c.createRadialGradient(x, y - 14, 0, x, y - 14, 90);
      g.addColorStop(0, 'rgba(48,44,62,.3)');
      g.addColorStop(1, 'rgba(48,44,62,0)');
      c.fillStyle = g;
      c.fillRect(x - 90, y - 104, 180, 180);
    }
  };
  for (let y = 176; y < h - 60; y += 58) if (rnd() < 0.86) lost(70, w / 2 - 70 - rnd() * 160, y, 0.42);
  c.fillStyle = '#1d1a26';
  c.textBaseline = 'alphabetic';
  c.font = '700 46px Georgia, serif';
  c.fillText(heading, w / 2 + 64, 108);
  c.font = 'italic 50px Georgia, serif';
  let y = 226;
  let row = '';
  for (const word of [...line.split(' '), '']) {
    if (word === '' || c.measureText(`${row} ${word}`).width > w / 2 - 136) {
      c.fillText(row, w / 2 + 66, y);
      y += 58;
      row = word;
    } else row = row ? `${row} ${word}` : word;
  }
  for (y += 58; y < h - 60; y += 58) lost(w / 2 + 66, w - 80 - rnd() * 200, y, 0.3);
  // Into the spine it is dark.
  const g = c.createLinearGradient(w / 2 - 80, 0, w / 2 + 80, 0);
  g.addColorStop(0, 'rgba(40,26,12,0)');
  g.addColorStop(0.5, 'rgba(40,26,12,.6)');
  g.addColorStop(1, 'rgba(40,26,12,0)');
  c.fillStyle = g;
  c.fillRect(w / 2 - 80, 0, 160, h);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

const count = (g: BufferGeometry) => (g.index?.count ?? g.getAttribute('position').count) / 3;

export function logDesk(heading: string, line: string) {
  const group = new Group();
  const desk = new Mesh(furniture(), worn());
  const map = writing(heading, line);
  // Paper is the palest thing in the room, and glows very faintly so that it is found.
  const book = new Mesh(leaves(), new MeshStandardMaterial({ map, roughness: 0.9, side: DoubleSide, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.1 }));
  book.position.copy(BOOK);
  group.add(desk, book);
  return {
    group,
    triangles: count(desk.geometry) + count(book.geometry),
    dispose: () => {
      map.dispose();
      for (const m of [desk, book]) {
        m.geometry.dispose();
        (m.material as Material).dispose();
      }
    },
  };
}
