/** The Night Ward's shell and furniture, all made from ward.config.ts: walls, tile, ceilings, beds, doors, lamps. */
import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute as Float32Attribute, Group, Material, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshStandardMaterial, PointLight, RepeatWrapping, SRGBColorSpace, AdditiveBlending, type Sprite } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { modelPath } from '../../core/assets';
import { assignLights } from '../level01/lightPool';
import { buildVillageGeometry } from '../level01/villageGeometry';
import { useVillageMaterials } from '../level01/villageMaterials';
import type { Box as Block, Structure, Surface } from '../level01/structures';
import { Forms } from './forms';
import { WARD_LAMPS } from './lamps';
import { live } from './live';
import { useWard } from './store';
import { depthFirst, skipDarkLights } from './thrift';
import { DOORS, FURNITURE, HEIGHT, LAMP, LAMPS, LESSON, ROOMS, SCARES, TRAY, TRAYS, VIGIL, WALLS, YARD, type Furniture } from './ward.config';

const DADO = 1.35;
const DOOR_TOP = 2.4;
const block = (surface: Surface, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Block => ({
  surface, x: (x0 + x1) / 2, y: y0, z: (z0 + z1) / 2, w: x1 - x0, h: y1 - y0, d: z1 - z0, solid: false,
});
const one = (id: string, boxes: Block[]): Structure => ({ id, x: 0, z: 0, rotation: 0, boxes, faces: [] });

/** The openings in the walls, so each can have its lintel: [x, z, along x?, width]. */
const OPENINGS: readonly [number, number, boolean, number, number][] = [
  [0, 30, true, 2.4, HEIGHT.yard], [0, 18, true, 2, HEIGHT.room], [-18, 2, true, 1.6, HEIGHT.room], [0, -26, true, 2.4, HEIGHT.theatre],
  [-10, 27, false, 1.6, HEIGHT.room], [10, 24, false, 1.8, HEIGHT.room],
  [-2.5, 13, false, 1.8, HEIGHT.room], [-2.5, 5, false, 1.8, HEIGHT.room], [-2.5, -11, false, 1.4, HEIGHT.room], [-2.5, -17, false, 1.4, HEIGHT.room], [-2.5, -23, false, 1.4, HEIGHT.room],
  [2.5, 12, false, 1.8, HEIGHT.room], [2.5, 0, false, 1.8, HEIGHT.room], [2.5, -22, false, 1.6, HEIGHT.room],
];

/** Walls in two bands (glazed tile below, stained plaster above), lintels, floors, ceilings, the yard and the front. */
export function shell(): Structure[] {
  const inside: Block[] = [];
  for (const w of WALLS) {
    // The yard's own walls are stone; everything else is a hospital.
    if (w.z0 > 29) { inside.push(block('StoneBlock', w.x0, w.x1, 0, w.height, w.z0, w.z1)); continue; }
    inside.push(block('Flagstone', w.x0 - 0.02, w.x1 + 0.02, 0, DADO, w.z0 - 0.02, w.z1 + 0.02));
    inside.push(block('Plaster', w.x0, w.x1, DADO, w.height, w.z0, w.z1));
  }
  for (const [x, z, along, width, height] of OPENINGS) {
    const [hw, hd] = along ? [width / 2, 0.15] : [0.15, width / 2];
    inside.push(block(z === 30 ? 'StoneBlock' : 'Plaster', x - hw, x + hw, DOOR_TOP, height, z - hd, z + hd));
    // The frame, proud of the wall.
    for (const side of [-1, 1]) inside.push(along ? block('Planks', x + side * hw - 0.07, x + side * hw + 0.07, 0, DOOR_TOP, z - 0.2, z + 0.2) : block('Planks', x - 0.2, x + 0.2, 0, DOOR_TOP, z + side * hd - 0.07, z + side * hd + 0.07));
  }
  for (const r of ROOMS) {
    inside.push(block(r.floor === 'wood' ? 'Planks' : r.floor === 'stone' ? 'StoneBlock' : 'Mud', r.x0, r.x1, -0.1, 0, r.z0, r.z1));
    if (r.id !== 'theatre') inside.push(block('Plaster', r.x0, r.x1, r.height, r.height + 0.1, r.z0, r.z1));
  }
  // The strip over the theatre's skylight is left open: that is where the dawn comes in.
  for (const [x0, x1, z0, z1] of [[-14, -4, -54, -26], [4, 14, -54, -26], [-4, 4, -54, -45], [-4, 4, -35, -26]]) inside.push(block('Plaster', x0, x1, HEIGHT.theatre, HEIGHT.theatre + 0.2, z0, z1));
  const out: Block[] = [block('Cobble', YARD.x0, YARD.x1, -0.1, 0, YARD.z0, YARD.z1)];
  // The front of the building rises over the yard, with dead windows.
  out.push(block('StoneWall', -20, 22, HEIGHT.yard, 11, 29.4, 30));
  for (let i = -5; i <= 5; i++) for (const y of [5.4, 8.2]) out.push(block('WindowDark', i * 2.1 - 0.5, i * 2.1 + 0.5, y, y + 1.7, 30, 30.06), block('StoneBlock', i * 2.1 - 0.7, i * 2.1 + 0.7, y - 0.15, y, 29.95, 30.2));
  out.push(block('Slate', -20.4, 22.4, 11, 11.4, 28.6, 30.5), block('StoneBlock', -2.2, 2.2, 2.9, 3.3, 30, 32));
  for (const x of [-1.9, 1.9]) out.push(block('StoneBlock', x - 0.2, x + 0.2, 0, 2.9, 31.5, 31.9));
  return [one('inside', inside), one('yard', out)];
}

const IRON = '#3f474c', ENAMEL = '#747d77', SHEET = '#6d736a', WOOD = '#3f2d20', DARK = '#1c2022', CURTAIN = '#5d7068';
function bed(f: Forms) {
  for (const z of [-1, 1]) {
    for (const x of [-0.46, 0.46]) f.tube(ENAMEL, x, z < 0 ? 0.45 : 0.55, z, 0.025, z < 0 ? 0.9 : 1.1);
    for (const y of z < 0 ? [0.5, 0.88] : [0.5, 0.8, 1.08]) f.tube(ENAMEL, 0, y, z, 0.02, 0.92, [0, 0, Math.PI / 2]);
    for (let i = -3; i <= 3; i++) f.tube(ENAMEL, i * 0.12, z < 0 ? 0.69 : 0.94, z, 0.009, z < 0 ? 0.38 : 0.28, undefined, 0.009, 6);
  }
  f.box(IRON, 0, 0.45, 0, 0.92, 0.05, 2);
  f.box(SHEET, 0, 0.56, 0, 0.88, 0.17, 1.92).box('#4d564f', 0, 0.62, -0.25, 0.94, 0.1, 1.3).box('#85897c', 0, 0.7, 0.72, 0.62, 0.13, 0.36, [0.12, 0, 0]);
  // The blanket hangs lower on one side, and two straps lie across it.
  f.box('#4d564f', 0.465, 0.42, -0.3, 0.02, 0.4, 1.15);
  for (const z of [-0.55, 0.1]) f.box('#33261c', 0, 0.68, z, 0.96, 0.015, 0.07);
}
function piece(f: Forms, i: Furniture) {
  // Beds stand with their heads to the wall behind them.
  const flip = i.kind === 'bed' && (i.z < 10 && i.z > 0) ? Math.PI : 0;
  f.place(i.x, 0, i.z, flip);
  const { width: w, depth: d, height: h } = i;
  if (i.kind === 'bed') bed(f);
  else if (i.kind === 'desk') {
    f.box(WOOD, 0, h - 0.03, 0, w, 0.06, d).box('#33241a', 0, h / 2 - 0.05, 0, w * 0.94, h - 0.1, d * 0.82);
    for (let k = -1; k <= 1; k++) f.box('#4a3628', (k * w) / 3.4, h * 0.55, d * 0.42, w * 0.24, h * 0.55, 0.02);
  } else if (i.kind === 'shelf') {
    const long = w > d;
    for (let k = 0; k < 5; k++) f.box(IRON, 0, 0.1 + (k * (h - 0.15)) / 4, 0, w, 0.03, d);
    for (const x of [-1, 1]) for (const z of [-1, 1]) f.box(DARK, x * (w / 2 - 0.02), h / 2, z * (d / 2 - 0.02), 0.04, h, 0.04);
    for (let k = 0; k < 22; k++) {
      const along = (((k * 0.37) % 1) - 0.5) * ((long ? w : d) - 0.3);
      const y = 0.12 + (k % 4) * ((h - 0.15) / 4);
      const tall = 0.12 + ((k * 7) % 5) * 0.03;
      const [x, z] = long ? [along, 0] : [0, along];
      if (k % 3) f.tube(['#6d4a22', '#8b9a94', '#39504a'][k % 3], x, y + tall / 2, z, 0.05, tall, undefined, 0.045, 8);
      else f.box('#8d8a78', x, y + 0.09, z, 0.24, 0.18, 0.26);
    }
  } else if (i.kind === 'cabinet') {
    f.box(ENAMEL, 0, h / 2, 0, w, h, d).box('#7f8a84', -w / 2 - 0.01, h / 2, -d / 4 + 0.02, 0.02, h * 0.9, d * 0.45).box('#7f8a84', -w / 2 - 0.01, h / 2, d / 4 - 0.02, 0.02, h * 0.9, d * 0.45);
    f.box(DARK, -w / 2 - 0.04, 1.2, 0, 0.06, 0.16, 0.3);
    for (let k = -1; k <= 1; k++) f.tube('#b08d4a', -w / 2 - 0.08, 1.2, k * 0.08, 0.03, 0.03, [0, 0, Math.PI / 2]);
  } else if (i.kind === 'generator') {
    f.box('#2b3331', 0, 0.12, 0, w, 0.24, d).box('#46544c', 0.1, 0.85, 0.4, w * 0.7, 1.2, d * 0.6).tube('#39443f', 0.1, 0.8, -1.05, 0.55, 1, [Math.PI / 2, 0, 0], 0.55, 18);
    for (let k = 0; k < 6; k++) f.box('#2f3935', -0.76, 0.8, -0.4 + k * 0.32, 0.04, 0.9, 0.08);
    f.tube(IRON, 0.5, 2, 1, 0.12, 1.6).box('#7a2a20', -0.8, 1.35, 1.2, 0.12, 0.5, 0.4).tube('#d0b060', -0.88, 1.4, 1.2, 0.07, 0.04, [0, 0, Math.PI / 2]);
  } else if (i.kind === 'pillar') {
    f.box('#6e7672', 0, 0.75, 0, w, 1.5, d).box('#858a82', 0, h / 2, 0, w * 0.84, h, d * 0.84).box('#6e7672', 0, h - 0.2, 0, w, 0.4, d);
  } else if (i.kind === 'table') {
    if (d > 2) {
      // The operating table: a cast column, a padded top, and the straps hanging loose.
      f.tube(IRON, 0, 0.04, 0, 0.42, 0.08, undefined, 0.38, 20).tube(ENAMEL, 0, 0.45, 0, 0.11, 0.8, undefined, 0.09, 14).box(ENAMEL, 0, 0.86, 0, 0.62, 0.06, 2.1).box('#22282a', 0, 0.93, 0, 0.58, 0.09, 2);
      for (const z of [-0.6, 0.1, 0.7]) f.box('#4a3322', 0.33, 0.7, z, 0.02, 0.45, 0.07).box('#4a3322', -0.33, 0.7, z, 0.02, 0.45, 0.07);
    } else {
      f.box(WOOD, 0, h - 0.03, 0, w, 0.05, d);
      for (const x of [-1, 1]) for (const z of [-1, 1]) f.box('#33241a', x * (w / 2 - 0.08), h / 2, z * (d / 2 - 0.08), 0.07, h, 0.07);
    }
  } else if (i.kind === 'bench') {
    for (let k = -1; k <= 1; k++) f.box(WOOD, k * w * 0.32, h, 0, w * 0.26, 0.05, d);
    for (const z of [-1, 1]) f.box(DARK, 0, h / 2, z * (d / 2 - 0.15), w * 0.8, h, 0.06);
  } else {
    f.tube('#3f4544', 0, 0.35, 0, 1.55, 0.7, undefined, 1.45, 24).tube('#0c1216', 0, 0.71, 0, 1.25, 0.03, undefined, 1.25, 24).tube('#3f4544', 0, 0.9, 0, 0.3, 1.8, undefined, 0.18, 14);
    // A nurse in stone, her face worn away.
    f.turned('#434947', [[0.62, 1.75], [0.5, 2.2], [0.36, 2.8], [0.4, 3.2], [0.34, 3.42], [0.19, 3.55], [0.2, 3.72], [0.16, 3.9], [0.02, 3.98]], 0.16, 10, 56);
    // Hood and hands: the face inside it is only shadow.
    f.ball('#070909', 0, 3.7, 0.12, 0.115);
    for (const s of [-1, 1]) f.tube('#434947', s * 0.2, 2.98, 0.3, 0.075, 0.5, [1.15, 0, s * -0.5], 0.05, 12);
  }
}
/** What makes it a hospital: curtains, drips, wheelchairs, chairs in a ring, clocks. Nothing here blocks the way. */
function dressing() {
  const f = new Forms();
  for (const i of FURNITURE) piece(f, i);
  for (const x of [-18.2, -14.7, -11.2, -7.7]) {
    f.place(x, 0, 14.6).tube(IRON, 0, 2.3, 0, 0.012, 2.2, [Math.PI / 2, 0, 0]);
    for (let k = 0; k < 7; k++) f.box(k % 2 ? CURTAIN : '#54665f', (k % 2) * 0.05 - 0.025, 1.3, 0.95 - k * 0.13, 0.02, 1.95, 0.14, [0, k % 2 ? 0.35 : -0.35, 0]);
  }
  for (const [x, z] of [[-15.6, 15.4], [-5.2, 15.4], [-9.1, 2.6], [-8, -10.8], [-8, -22.8], [1.3, -39.2]]) {
    f.place(x, 0, z).tube(ENAMEL, 0, 0.95, 0, 0.014, 1.9).tube(ENAMEL, 0, 1.88, 0, 0.01, 0.3, [0, 0, Math.PI / 2]).tube('#8fa39b', 0.12, 1.68, 0, 0.05, 0.22, undefined, 0.05, 8).tube(IRON, 0, 0.03, 0, 0.2, 0.05, undefined, 0.05, 6);
  }
  for (const [x, z, yaw] of [[-6.5, 28, 2.4], [2, -7, 0.5], [-20.5, 7, 1.2]] as const) {
    f.place(x, 0, z, yaw).box('#2c2620', 0, 0.5, 0, 0.5, 0.05, 0.48).box('#2c2620', 0, 0.85, -0.24, 0.5, 0.6, 0.04);
    for (const s of [-0.3, 0.3]) f.ring(IRON, s, 0.31, -0.05, 0.3, 0.014, [0, Math.PI / 2, 0]).tube(IRON, s, 0.72, 0.05, 0.015, 0.4, [Math.PI / 2, 0, 0]);
  }
  // Seven chairs round the day room, four turned to the wall.
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2;
    f.place(16 + Math.sin(a) * 2.6, 0, 24 + Math.cos(a) * 2.6, a + (k < 3 ? Math.PI : 0)).box(WOOD, 0, 0.45, 0, 0.42, 0.04, 0.42).box(WOOD, 0, 0.8, -0.2, 0.42, 0.65, 0.03);
    for (const x of [-0.18, 0.18]) for (const z of [-0.18, 0.18]) f.box(WOOD, x, 0.22, z, 0.035, 0.45, 0.035);
  }
  // Rows of seats watch the table from the theatre's sides, behind a rail.
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) f.place(s * (11.2 + k), 0, -32).box('#3a2c20', 0, 3.2 + k * 0.7, 2.5, 0.8, 0.08, 6).box('#2c211a', s * 0.35, 3.6 + k * 0.7, 2.5, 0.05, 0.7, 6);
  return f.build();
}
function fixtures() {
  const f = new Forms();
  for (const l of WARD_LAMPS) {
    if (l.name.startsWith('th')) f.place(l.x, l.y, l.z).tube(DARK, 0, 1, 0, 0.02, 1.8).tube(ENAMEL, 0, 0.16, 0, 0.5, 0.18, undefined, 0.12, 20);
    else f.place(l.x, l.y, l.z).tube(DARK, 0, 0.2, 0, 0.015, 0.4).tube('#38473f', 0, 0.08, 0, 0.24, 0.12, undefined, 0.07, 16);
  }
  for (const l of LAMPS) {
    f.place(l.x, 0, l.z).tube(IRON, 0, 6, 0, 0.03, 2).tube(ENAMEL, 0, 4.9, 0, 0.75, 0.3, undefined, 0.3, 24);
    f.place(l.switch.x, 1.4, l.switch.z).box(DARK, 0, 0, 0, 0.34, 0.46, 0.34).box('#a03a28', 0, 0.12, 0, 0.08, 0.34, 0.42);
    // A worn circle on the floor says where the light falls.
    f.place(l.x, 0.012, l.z).ring('#b9a05a', 0, 0, 0, LAMP.radius, 0.03, [Math.PI / 2, 0, 0]);
  }
  // The plant room's own, of the same make, lower: its circle is the same circle.
  f.place(LESSON.x, 0, LESSON.z).tube(ENAMEL, 0, 3.05, 0, 0.75, 0.3, undefined, 0.3, 24);
  f.place(LESSON.x, 0.012, LESSON.z).ring('#b9a05a', 0, 0, 0, LAMP.radius, 0.03, [Math.PI / 2, 0, 0]);
  return f.build();
}
/** Every lamp of the kind she cannot bear: where its light hangs, and how tall its cone is. */
const BRIGHT = [...LAMPS.map((l) => ({ id: l.id as string, x: l.x, z: l.z, y: 4.4, tall: 4.8, power: 62 })), { id: LESSON.id as string, x: LESSON.x, z: LESSON.z, y: 2.7, tall: 2.9, power: 40 }];

function clockFace(minuteBefore: boolean) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  x.fillStyle = '#c9c7b4'; x.beginPath(); x.arc(64, 64, 62, 0, 7); x.fill();
  x.strokeStyle = '#1a1c1c'; x.lineWidth = 5; x.stroke();
  const hand = (turn: number, r: number, w: number) => { x.lineWidth = w; x.beginPath(); x.moveTo(64, 64); x.lineTo(64 + r * Math.sin(turn * 2 * Math.PI), 64 - r * Math.cos(turn * 2 * Math.PI)); x.stroke(); };
  for (let i = 0; i < 12; i++) { x.save(); x.translate(64, 64); x.rotate((i * Math.PI) / 6); x.fillStyle = '#1a1c1c'; x.fillRect(-2, -56, 4, i % 3 ? 7 : 13); x.restore(); }
  hand(minuteBefore ? 59 / 60 : 0, 46, 4);
  hand(minuteBefore ? 359 / 720 : 0.5, 30, 6);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}
/** Room 7's wall: one word, hundreds of times, smaller and smaller. */
function nameWall() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const x = c.getContext('2d')!;
  let y = 30;
  for (let size = 30; y < 500; size = Math.max(9, size - 1.4)) {
    x.font = `${size}px "Segoe Print", "Bradley Hand", cursive`;
    for (let at = 6; at < 1000; at += size * 3.6) {
      x.save(); x.translate(at + Math.sin(at + y) * 4, y + Math.cos(at * 3) * 3); x.rotate(Math.sin(at * 7 + y) * 0.05);
      x.fillStyle = `rgba(24,16,14,${0.55 + 0.4 * Math.abs(Math.sin(at * 13 + y))})`; x.fillText('Mehdi', 0, 0); x.restore();
    }
    y += size * 1.15;
  }
  return new CanvasTexture(c);
}

/** Glazed wall tile (`floor` false, 15 cm) or a worn chequered floor (40 cm), painted once: colour, and height for the joints. */
function tiles(floor: boolean): CanvasTexture {
  const size = 1024;
  const n = floor ? 10 : 20;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d')!;
  let seed = floor ? 7 : 3;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  x.fillStyle = floor ? '#23271f' : '#2f342b';
  x.fillRect(0, 0, size, size);
  const t = size / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const worn = random();
    const light = floor ? ((i + j) % 2 ? 34 + worn * 7 : 17 + worn * 5) : 50 + worn * 9;
    x.fillStyle = `hsl(${floor ? 95 : 120 + worn * 30}, ${floor ? 7 : 11}%, ${light}%)`;
    const joint = floor ? 1.5 : 2;
    x.fillRect(i * t + joint, j * t + joint, t - joint * 2, t - joint * 2);
    // Here and there one is cracked, or gone.
    if (worn > 0.965) { x.fillStyle = '#2a2a22'; x.beginPath(); x.moveTo(i * t + 2, j * t + 2); x.lineTo(i * t + t * (0.4 + random() * 0.6), j * t + 2); x.lineTo(i * t + 2, j * t + t * (0.4 + random() * 0.6)); x.fill(); }
  }
  for (let k = 0; k < 46; k++) {
    const [a, b, r] = [random() * size, random() * size, 30 + random() * 130];
    const g = x.createRadialGradient(a, b, 0, a, b, r);
    g.addColorStop(0, `rgba(${random() > 0.75 ? '58,30,16' : '14,17,11'},${0.1 + random() * 0.22})`);
    g.addColorStop(1, 'rgba(14,17,11,0)');
    x.fillStyle = g;
    x.fillRect(a - r, b - r, r * 2, r * 2);
  }
  const texture = new CanvasTexture(c);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

function ownMaterial(surface: Surface, base: Material): Material {
  if (surface === 'Flagstone' || surface === 'Mud') {
    const map = tiles(surface === 'Mud');
    map.colorSpace = SRGBColorSpace;
    if (!(base instanceof MeshStandardMaterial)) return new MeshLambertMaterial({ map });
    return new MeshStandardMaterial({ map, bumpMap: map, bumpScale: surface === 'Mud' ? 0.6 : 1.2, roughness: surface === 'Mud' ? 0.5 : 0.34, metalness: 0 });
  }
  const m = base.clone() as MeshStandardMaterial;
  if (!m.color) return m;
  // The village's plaster and boards, gone sour.
  if (surface === 'Plaster') m.color.set('#a5a992');
  else if (surface === 'Planks') m.color.set('#6b5644');
  // Night in dead windows, without the village's blue.
  else if (surface === 'WindowDark') m.color.set('#0b0f10');
  return m;
}

export function Building({ detailMaps }: { detailMaps: boolean }) {
  const village = useVillageMaterials(detailMaps);
  const structure = useMemo(() => [...buildVillageGeometry(shell())], []);
  const materials = useMemo(() => new Map(structure.map(([s]) => [s, skipDarkLights(ownMaterial(s, village[s]))])), [structure, village]);
  const furniture = useMemo(dressing, []);
  const lampGeometry = useMemo(fixtures, []);
  const painted = useMemo(() => skipDarkLights(detailMaps ? new MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.08, side: DoubleSide }) : new MeshLambertMaterial({ vertexColors: true, side: DoubleSide })), [detailMaps]);
  // The tiers with full materials: on Low a pixel costs too little for a second pass to pay.
  const solid = (m: Mesh | null) => { if (m && detailMaps && !m.children.length) depthFirst(m); };
  const names = useMemo(nameWall, []);
  const before = useMemo(() => clockFace(true), []);
  const six = useMemo(() => clockFace(false), []);
  const ended = useWard((s) => s.q.ended);
  useEffect(() => () => {
    structure.forEach(([, g]) => g.dispose());
    materials.forEach((m, k) => { if (k === 'Flagstone' || k === 'Mud') (m as MeshStandardMaterial).map?.dispose(); m.dispose(); });
    for (const d of [furniture, lampGeometry, painted, names, before, six] as (BufferGeometry | Material | CanvasTexture)[]) d.dispose();
  }, [structure, materials, furniture, lampGeometry, painted, names, before, six]);
  return (
    <>
      {structure.map(([s, g]) => <mesh key={`${s}${detailMaps}`} ref={solid} geometry={g} material={materials.get(s)!} />)}
      <mesh key={`f${detailMaps}`} ref={solid} geometry={furniture} material={painted} />
      <mesh geometry={lampGeometry} material={painted} />
      <mesh position={[-9.82, 1.75, -23]} rotation-y={Math.PI / 2}>
        <planeGeometry args={[5.4, 2.5]} />
        <meshStandardMaterial map={names} transparent roughness={1} />
      </mesh>
      {([[0, 2.9, 18.2, 0], [-19.8, 2.4, 25, Math.PI / 2], [21.8, 2.6, 23, -Math.PI / 2], [0, 2.95, -25.8, 0], [0, 4.4, -53.8, 0]] as const).map(([x, y, z, yaw]) => (
        <mesh key={`${x}${z}`} position={[x, y, z]} rotation-y={yaw}>
          <circleGeometry args={[z < -50 ? 0.7 : 0.28, 32]} />
          <meshStandardMaterial map={ended ? six : before} roughness={0.5} emissive="#8a8f80" emissiveIntensity={0.12} />
        </mesh>
      ))}
      <Doors painted={painted} />
      <Trays painted={painted} />
      <Barricade />
      <Skylight />
    </>
  );
}

function Doors({ painted }: { painted: Material }) {
  const leaf = useMemo(() => {
    const f = new Forms();
    f.box('#4d5a53', 0.5, 1.2, 0, 1, 2.38, 0.07).box('#2e3834', 0.5, 0.35, 0.04, 0.86, 0.3, 0.02).box('#2e3834', 0.5, 0.35, -0.04, 0.86, 0.3, 0.02).box('#b9a05a', 0.9, 1.1, 0, 0.05, 0.3, 0.14).box('#0e1414', 0.5, 1.75, 0, 0.34, 0.5, 0.08);
    return f.build();
  }, []);
  const grille = useMemo(() => {
    const f = new Forms();
    for (let k = 0; k < 16; k++) f.box(k % 2 ? '#48504e' : '#3c4442', 0, 0.1 + k * 0.21, 0, 4.7, 0.19, 0.06);
    return f.build();
  }, []);
  useEffect(() => () => { leaf.dispose(); grille.dispose(); }, [leaf, grille]);
  const wings = useRef<(Mesh | null)[]>([]);
  const shutter = useRef<Mesh>(null);
  useFrame((_, dt) => {
    const { q } = useWard.getState();
    const ease = 1 - Math.exp(-2.6 * Math.min(dt, 0.1));
    [q.keys, q.room7 && !live.fighting].forEach((open, i) => {
      for (const side of [0, 1]) {
        const w = wings.current[i * 2 + side];
        if (w) w.rotation.y += ((side ? Math.PI : 0) + (open ? (side ? -1.45 : 1.45) : 0) - w.rotation.y) * ease;
      }
    });
    const s = shutter.current!;
    s.position.y += ((q.power ? 3.1 : 0) - s.position.y) * ease * 0.5;
    s.visible = s.position.y < 3.05;
  });
  const frames = [DOORS.ward, DOORS.theatre];
  return (
    <>
      {frames.flatMap((d, i) => [0, 1].map((side) => (
        <mesh key={`${d.z}${side}`} ref={(m) => { wings.current[i * 2 + side] = m; }} geometry={leaf} material={painted} position={[side ? d.width / 2 : -d.width / 2, 0, d.z]} rotation-y={side ? Math.PI : 0} scale-x={d.width / 2} />
      )))}
      <mesh ref={shutter} geometry={grille} material={painted} position={[0, 0, DOORS.shutter.z]} />
    </>
  );
}

function Trays({ painted }: { painted: Material }) {
  const { stand, tray } = useMemo(() => {
    const s = new Forms();
    for (const x of [-0.2, 0.2]) for (const z of [-0.15, 0.15]) s.tube(IRON, x, 0.42, z, 0.012, 0.84, undefined, 0.012, 6);
    s.box(IRON, 0, 0.25, 0, 0.42, 0.02, 0.32);
    const t = new Forms();
    t.box('#b4bcba', 0, 0, 0, 0.5, 0.02, 0.36);
    for (let k = 0; k < 6; k++) t.box('#d5dad6', -0.18 + k * 0.07, 0.02, 0, 0.015, 0.012, 0.22, [0, k * 0.2, 0]);
    return { stand: s.build(), tray: t.build() };
  }, []);
  useEffect(() => () => { stand.dispose(); tray.dispose(); }, [stand, tray]);
  const tops = useRef<(Mesh | null)[]>([]);
  useFrame(() => TRAYS.forEach((t, i) => {
    const m = tops.current[i];
    const s = live.trays[t.id];
    if (!m || !s) return;
    // It creeps toward the edge, shaking; then lies on the floor until someone (something) sets it back.
    const creep = s.fuse > 0 ? 1 - s.fuse / TRAY.fuse : 0;
    const fallen = s.reset > 0.6;
    m.position.set(t.x + (fallen ? 0.45 : creep * 0.24), fallen ? 0.03 : 0.86, t.z + (s.fuse > 0 ? Math.sin(live.time * 60) * 0.006 : 0));
    m.rotation.set(0, fallen ? 0.7 : 0, -creep * 0.25);
  }));
  return <>{TRAYS.map((t, i) => (
    <group key={t.id}>
      <mesh geometry={stand} material={painted} position={[t.x, 0, t.z]} />
      <mesh ref={(m) => { tops.current[i] = m; }} geometry={tray} material={painted} />
    </group>
  ))}</>;
}

function Barricade() {
  const gltf = useLoader(GLTFLoader, import.meta.env.BASE_URL + modelPath('PROP_Barricade'), (l) => l.setMeshoptDecoder(MeshoptDecoder));
  const scene = useMemo(() => gltf.scene.clone(true), [gltf]);
  const open = useWard((s) => s.q.linen);
  return open ? null : <primitive object={scene} position={[DOORS.linen.x, 0, DOORS.linen.z]} />;
}

/** Night over the theatre, until six o'clock. */
function Skylight() {
  const glass = useRef<MeshBasicMaterial>(null);
  const day = useMemo(() => new Color('#ffd9a8'), []);
  useFrame((_, dt) => { if (useWard.getState().q.ended) glass.current!.color.lerp(day, Math.min(1, dt * 0.5)); });
  return (
    <mesh rotation-x={Math.PI / 2} position={[0, HEIGHT.theatre + 0.15, -40]}>
      <planeGeometry args={[8, 10]} />
      <meshBasicMaterial ref={glass} color="#101a26" fog={false} />
    </mesh>
  );
}

/** The five lights for the five names: candle-warm, hung where he sees them as he comes in. */
function Vigil() {
  const all = useRef<Group>(null);
  const mine = useWard((s) => s.q.bands.length === VIGIL.names);
  const glow = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d')!;
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (const [at, a] of [[0, 1], [0.2, 0.45], [0.5, 0.12], [1, 0]] as const) g.addColorStop(at, `rgba(255,190,110,${a})`);
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
    return new CanvasTexture(c);
  }, []);
  useEffect(() => () => glow.dispose(), [glow]);
  useFrame(({ clock }) => {
    const { lit, flare } = live.vigil;
    const burning = lit || useWard.getState().q.ended;
    const burst = flare / VIGIL.flare;
    all.current?.children.forEach((c, i) => {
      const [core, halo] = c.children as [Mesh, Sprite];
      const t = clock.elapsedTime;
      const waver = 0.9 + 0.1 * Math.sin(t * 5 + i * 2.1) * Math.sin(t * 3.1 + i);
      c.visible = burning || burst > 0;
      core.scale.setScalar(waver + burst * 2);
      halo.scale.setScalar(waver * (1.1 + burst * 3.4));
    });
  });
  if (!mine) return null;
  return (
    <group ref={all}>
      {VIGIL.lights.map((l) => (
        <group key={l.x} position={[l.x, l.y, l.z]}>
          <mesh><sphereGeometry args={[0.07, 12, 10]} /><meshBasicMaterial color="#ffe2b0" fog={false} /></mesh>
          <sprite><spriteMaterial map={glow} transparent depthWrite={false} blending={AdditiveBlending} fog={false} /></sprite>
        </group>
      ))}
    </group>
  );
}

/** A fixed pool of lights that goes where the player is, one more for the theatre's lamps, and the dawn. */
export function Lights({ count }: { count: number }) {
  const pool = useRef<(PointLight | null)[]>([]);
  const surgical = useRef<PointLight>(null);
  const bulbs = useRef<(Mesh | null)[]>([]);
  const cones = useRef<(Mesh | null)[]>([]);
  const power = useWard((s) => s.q.power);
  const sources = useMemo(() => WARD_LAMPS.filter((l) => power || l.emergency), [power]);
  const cold = useMemo(() => new Color('#cfe6dc'), []);
  const warm = useMemo(() => new Color('#ffb566'), []);
  useFrame(({ camera, clock }, dt) => {
    const t = clock.elapsedTime;
    const wave = (id: string) => 0.45 + 0.55 * Math.abs(Math.sin(t * 2.1 + id.length * 7) * Math.sin(t * 7.3 + id.charCodeAt(id.length - 1)));
    // The lamp the Matron passes under: like a tube that will not catch, mostly on, with gaps.
    const catching = live.scares.glow > 0 ? Math.min(1, live.scares.glow) * (Math.sin(t * 23) * Math.sin(t * 7.7) > 0.55 ? 0.15 : 1) : 0;
    const failing = live.flicker > 0 ? 1 - live.flicker * (0.5 + 0.5 * Math.sin(t * 38) * Math.sin(t * 11)) : 1;
    assignLights(camera.position.x, camera.position.z, sources, count).forEach((next, i) => {
      const light = pool.current[i];
      if (!light) return;
      const lamp = next.source as (typeof WARD_LAMPS)[number];
      light.intensity = next.intensity * (lamp.shaky ? wave(lamp.name) : 1) * failing;
      light.color.copy(lamp.warm ? warm : cold);
      light.position.set(lamp.x, lamp.y - 0.25, lamp.z);
    });
    WARD_LAMPS.forEach((l, i) => {
      const b = bulbs.current[i];
      if (b) (b.material as MeshBasicMaterial).color.copy(l.warm ? warm : cold).multiplyScalar(!power && !l.emergency ? (l.name === SCARES.pass.light.lamp ? Math.max(0.04, catching) : 0.04) : (l.shaky ? wave(l.name) : 1) * failing * 1.25);
    });
    const lit = BRIGHT.find((l) => live.lamps[l.id]?.burn > 0);
    const s = surgical.current!;
    const dawn = useWard.getState().q.ended;
    if (dawn) { s.position.set(0, 6.4, -44); s.color.set('#ffcf98'); s.intensity += (120 - s.intensity) * Math.min(1, dt * 0.9); }
    else if (live.vigil.flare > 0) { s.position.set(0, 4.6, -49); s.color.set('#ffc27a'); s.intensity = 110 * Math.min(1, live.vigil.flare); }
    else if (lit) { s.position.set(lit.x, lit.y, lit.z); s.color.set('#f4fff8'); s.intensity = lit.power; }
    else if (catching > 0) {
      const { x, y, z, power: most } = SCARES.pass.light;
      s.position.set(x, y, z);
      s.color.copy(cold);
      s.intensity = most * catching;
    } else s.intensity = s.intensity < 0.01 ? 0 : s.intensity * Math.exp(-dt * 6); // Right out, so that it costs nothing.
    BRIGHT.forEach((l, i) => {
      const m = cones.current[i]?.material as MeshBasicMaterial | undefined;
      if (m) m.opacity += ((live.lamps[l.id]?.burn > 0 ? 0.1 : 0) - m.opacity) * Math.min(1, dt * 12);
    });
  });
  return (
    <>
      <color attach="background" args={['#070b10']} />
      <fogExp2 attach="fog" args={['#0a1013', 0.042]} />
      <hemisphereLight args={['#8fa8a4', '#2a2822', 1.5]} />
      {Array.from({ length: count }, (_, i) => <pointLight key={i} ref={(l) => { pool.current[i] = l; }} distance={13} decay={1.7} />)}
      <Vigil />
      <pointLight ref={surgical} distance={24} decay={1.4} intensity={0} />
      {WARD_LAMPS.map((l, i) => (
        <mesh key={l.id} ref={(m) => { bulbs.current[i] = m; }} position={[l.x, l.y, l.z]}>
          <sphereGeometry args={[l.name.startsWith('th') ? 0.16 : 0.07, 10, 8]} />
          <meshBasicMaterial />
        </mesh>
      ))}
      {BRIGHT.map((l, i) => (
        <mesh key={l.id} ref={(m) => { cones.current[i] = m; }} position={[l.x, l.tall / 2, l.z]}>
          <cylinderGeometry args={[0.6, LAMP.radius, l.tall, 28, 1, true]} />
          <meshBasicMaterial color="#e8fff4" transparent opacity={0} depthWrite={false} side={DoubleSide} />
        </mesh>
      ))}
    </>
  );
}
/** Rain over the yard only. */
export function YardRain({ drops }: { drops: number }) {
  const group = useRef<Group>(null);
  const geometry = useMemo(() => {
    const f: number[] = [];
    for (let i = 0; i < drops; i++) {
      const [x, y, z] = [YARD.x0 + Math.random() * 24, Math.random() * 9, YARD.z0 + 2.2 + Math.random() * 15.6];
      for (const up of [0, 9]) f.push(x, y + up, z, x + 0.015, y + up + 0.32, z);
    }
    const g = new BufferGeometry();
    return g.setAttribute('position', new Float32Attribute(f, 3));
  }, [drops]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame(({ clock, camera }) => {
    group.current!.visible = camera.position.z > 16;
    group.current!.position.y = -((clock.elapsedTime * 11) % 9);
  });
  return <group ref={group}><lineSegments geometry={geometry} frustumCulled={false}><lineBasicMaterial color="#8fa6b4" transparent opacity={0.28} /></lineSegments></group>;
}
