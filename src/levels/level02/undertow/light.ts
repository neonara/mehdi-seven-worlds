/**
 * Light and water on the yard's stones that are drawn, not lit: the strip under the great lamp with its shaft, the glow of the
 * stolen lamps and of those set on the posts, the dark pools the Undertow comes up from, and its wave. No light of the scene's own, so nothing else costs more.
 */
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CircleGeometry, Color, CylinderGeometry, CustomBlending, DoubleSide, DstColorFactor, Group, Mesh, OneFactor, Quaternion, ShaderMaterial, Vector3,
} from 'three';
import { LEVEL, TOWER } from '../harbour.config';
import { LAMP_FLAME } from '../look/greatLamp';
import { NOISE } from '../look/stormLantern';
import { BEAM, UNDERTOW, YARD } from './undertow.config';

const WARM = new Color('#ffdca0');
const OUT = '#include <tonemapping_fragment>\n#include <colorspace_fragment>';

/** 1 inside the yard's low wall, 0 beyond it, where there are no stones to light or wet. */
const IN_YARD = `float inYard(vec2 p){ vec2 a = smoothstep(vec2(${YARD.x0.toFixed(1)}, ${YARD.z0.toFixed(1)}) - .3, vec2(${YARD.x0.toFixed(1)}, ${YARD.z0.toFixed(1)}), p), b = 1. - smoothstep(vec2(${YARD.x1.toFixed(1)}, ${YARD.z1.toFixed(1)}), vec2(${YARD.x1.toFixed(1)}, ${YARD.z1.toFixed(1)}) + .3, p); return a.x * a.y * b.x * b.y; }`;

/** Brightens the stones under it by what they are, so that their joints and puddles still show. */
const onStone = (fragment: string, uniforms: Record<string, { value: unknown }>) =>
  new ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    blending: CustomBlending, blendSrc: DstColorFactor, blendDst: OneFactor, uniforms,
    vertexShader: 'varying vec3 vP; varying vec2 vW; void main(){ vP = position; vW = (modelMatrix * vec4(position, 1.)).xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: fragment,
  });

/** The strip, in the tower's frame: from the foot of the wall out to the reach of the light. */
function strip() {
  const [rings, steps] = [10, 16];
  const p: number[] = [];
  const index: number[] = [];
  const wide = BEAM.half * 1.12;
  for (let i = 0; i <= rings; i++) for (let j = 0; j <= steps; j++) {
    const r = TOWER.radius + 0.05 + ((BEAM.reach + 1 - TOWER.radius) * i) / rings;
    const a = BEAM.angle - wide + (2 * wide * j) / steps;
    p.push(r * Math.cos(a), 0, r * Math.sin(a));
    if (i < rings && j < steps) {
      const o = i * (steps + 1) + j;
      index.push(o, o + 1, o + steps + 1, o + 1, o + steps + 2, o + steps + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
  g.setIndex(index);
  return g;
}

/** `plain` is Low quality: with no bright buffer behind the picture the stones can only be doubled, so some light is laid on them too. */
export function lampBeam(plain = false) {
  const on = { value: 0 };
  const time = { value: 0 };
  const ground = (light: string) => `varying vec3 vP; varying vec2 vW; uniform float uOn, uTime; ${NOISE} ${IN_YARD}
    void main(){ float r = length(vP.xz), a = atan(vP.z, vP.x) - ${BEAM.angle.toFixed(5)}; a = abs(atan(sin(a), cos(a)));
      /* The edge is where the rules have it: soft, but plain to see. */
      float side = 1. - smoothstep(${(BEAM.half - 0.035).toFixed(4)}, ${(BEAM.half + 0.02).toFixed(4)}, a);
      float far = smoothstep(${TOWER.radius.toFixed(1)}, 5., r) * (1. - smoothstep(${(BEAM.reach - 3).toFixed(1)}, ${BEAM.reach.toFixed(1)}, r));
      float k = side * far * inYard(vW) * uOn * (.92 + .16 * lf(vec3(vP.xz * .5, uTime * .1)));
      gl_FragColor = vec4(${light} * k, 1.); }`;
  const floor = new Mesh(strip(), onStone(ground('vec3(1., .82, .54) * 9.'), { uOn: on, uTime: time }));
  const wash = plain ? new Mesh(floor.geometry, onStone(ground('vec3(.27, .22, .145)'), { uOn: on, uTime: time })) : null;
  if (wash) (wash.material as ShaderMaterial).blendSrc = OneFactor;
  const floors = wash ? [floor, wash] : [floor];
  for (const m of floors) {
    (m.material as ShaderMaterial).side = DoubleSide;
    m.position.y = 0.02;
  }
  // The shaft: from the flame to the middle of the strip.
  const top = new Vector3(0, TOWER.lampRoom - LEVEL.island + LAMP_FLAME, 0);
  const middle = 14;
  const to = new Vector3(Math.cos(BEAM.angle) * middle, 0, Math.sin(BEAM.angle) * middle).sub(top);
  const length = to.length();
  const cone = new CylinderGeometry(0.3, middle * Math.tan(BEAM.half), length, 28, 10, true).translate(0, -length / 2, 0);
  const shaft = new Mesh(cone, new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { uOn: on, uTime: time, uColour: { value: WARM } },
    vertexShader: `varying vec3 vP, vN, vV; varying float vD; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vD = -position.y / ${length.toFixed(3)};
      vN = mat3(modelMatrix) * normal; vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vP, vN, vV; varying float vD; uniform float uOn, uTime; uniform vec3 uColour; ${NOISE}
      void main(){ float body = pow(abs(dot(normalize(vN), normalize(vV))), 2.);
        float along = smoothstep(.17, .32, vD) * (1. - smoothstep(.45, .97, vD));
        float mist = .55 + .9 * lf(vP * .4 + vec3(uTime * .12, 0., uTime * .07));
        gl_FragColor = vec4(uColour * body * along * mist * smoothstep(2., 12., length(vV)) * uOn * .14, 1.);
        ${OUT} }`,
  }));
  shaft.position.copy(top);
  shaft.quaternion.copy(new Quaternion().setFromUnitVectors(new Vector3(0, -1, 0), to.normalize()));
  shaft.renderOrder = 3;
  const parts = [...floors, shaft];
  const group = new Group();
  group.add(...parts);
  return {
    group,
    /** `angle`: which way it points, x is cos and z is sin. */
    set: (k: number, t: number, angle: number) => {
      group.rotation.y = BEAM.angle - angle;
      on.value = k;
      time.value = t;
      for (const m of parts) m.visible = k > 0.001;
    },
    dispose: () => parts.forEach((m) => { m.geometry.dispose(); (m.material as ShaderMaterial).dispose(); }),
  };
}

/** The glow of the lamps it carries, on the ground round it. */
export function lampGlow() {
  const on = { value: 0 };
  const glow = new Mesh(new CircleGeometry(4, 32).rotateX(-Math.PI / 2), onStone(
    'varying vec3 vP; uniform float uOn; void main(){ float r = length(vP.xz - vec2(0., .7)); gl_FragColor = vec4(vec3(1., .58, .24) * 3.2 * uOn * exp(-r * r * .42) * (1. - smoothstep(2.6, 3.9, length(vP.xz))), 1.); }', { uOn: on }));
  glow.position.y = 0.025;
  return { mesh: glow, on, dispose: () => { glow.geometry.dispose(); (glow.material as ShaderMaterial).dispose(); } };
}

/** A round of black water on the stones, ringed with ripples: `set(0)` none, `set(1)` full. `boil` stirs it. */
export function pool(radius: number) {
  const u = { uOn: { value: 0 }, uTime: { value: 0 }, uBoil: { value: 0 } };
  const mesh = new Mesh(new CircleGeometry(radius * 1.25, 40).rotateX(-Math.PI / 2), new ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: u,
    vertexShader: 'varying vec2 vQ; varying vec3 vV; void main(){ vQ = position.xz; vec4 w = modelMatrix * vec4(position, 1.); vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec2 vQ; varying vec3 vV; uniform float uOn, uTime, uBoil; ${NOISE}
      void main(){ float r = length(vQ) / ${radius.toFixed(3)}; float n = lf(vec3(vQ * 2.6, uTime * .6));
        float edge = 1. - smoothstep(uOn - .16, uOn + .02, r + (n - .5) * .3);
        float ring = pow(max(.5 + .5 * sin(r * 21. - uTime * (3. + uBoil * 9.)), 0.), 7.) * (1. - r * .6);
        float bubble = smoothstep(.66, .8, lf(vec3(vQ * 11., uTime * 5.))) * uBoil;
        float look = pow(max(1. - abs(normalize(vV).y), 0.), 3.);
        vec3 c = vec3(.006, .014, .02) + vec3(.07, .11, .15) * look + vec3(.16, .23, .28) * (ring * (.35 + .5 * uBoil) + bubble) + vec3(.2, .28, .33) * smoothstep(.5, .95, edge) * (1. - smoothstep(.95, 1., edge)) * .45;
        gl_FragColor = vec4(c, edge * .93);
        ${OUT} }`,
  }));
  mesh.renderOrder = 1;
  return {
    mesh,
    set: (size: number, t: number, boil = 0) => {
      u.uOn.value = size;
      u.uTime.value = t;
      u.uBoil.value = boil;
      mesh.visible = size > 0.01;
    },
    dispose: () => { mesh.geometry.dispose(); (mesh.material as ShaderMaterial).dispose(); },
  };
}

/** The round of light about a lamp set on a post: as far as it holds the Undertow, with an edge that is plain to see. */
export function postLight(plain = false) {
  const on = { value: 0 };
  const round = new CircleGeometry(UNDERTOW.post.light + 0.1, 40).rotateX(-Math.PI / 2);
  const ground = (light: string) => `varying vec3 vP; varying vec2 vW; uniform float uOn; void main(){ float r = length(vP.xz);
    float k = (1. - smoothstep(${(UNDERTOW.post.light - 0.22).toFixed(2)}, ${UNDERTOW.post.light.toFixed(2)}, r)) * (.5 + .9 * exp(-r * r * .3)) * uOn; gl_FragColor = vec4(${light} * k, 1.); }`;
  const mesh = new Group();
  const passes = [onStone(ground('vec3(1., .72, .4) * 9.'), { uOn: on })];
  if (plain) passes.push(Object.assign(onStone(ground('vec3(.27, .19, .105)'), { uOn: on }), { blendSrc: OneFactor }));
  mesh.add(...passes.map((m) => new Mesh(round, m)));
  return { mesh, on, dispose: () => { round.dispose(); passes.forEach((m) => m.dispose()); } };
}

/** Its wave: a low ring of water that runs out over the stones and is gone. `still` draws it flat, for reduced motion. */
export function wave(still: boolean) {
  const u = { uR: { value: 0 }, uOn: { value: 0 }, uTime: { value: 0 } };
  // Across the ring: behind the crest to in front of it. Round it: `x` is the angle.
  const [steps, across] = [72, 7];
  const p: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= steps; i++) for (let j = 0; j <= across; j++) {
    p.push((i / steps) * Math.PI * 2, j / across, 0);
    if (i < steps && j < across) {
      const o = i * (across + 1) + j;
      index.push(o, o + 1, o + across + 1, o + 1, o + across + 2, o + across + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
  g.setIndex(index);
  const mesh = new Mesh(g, new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, uniforms: u,
    vertexShader: `varying vec3 vW; varying float vK, vA; uniform float uR, uOn, uTime; ${NOISE}
      void main(){ vK = position.y; vA = position.x;
        float n = ln(vec3(cos(vA) * 5., sin(vA) * 5., uTime * 1.6));
        float r = max(uR + (vK - .8) * 1.7, 0.);
        float h = ${still ? '.0' : '.62'} * smoothstep(0., .72, vK) * (1. - smoothstep(.78, 1., vK)) * (.7 + .6 * n) * uOn;
        vec4 w = modelMatrix * vec4(r * cos(vA), h + .03, r * sin(vA), 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vW; varying float vK, vA; uniform float uOn, uTime; ${NOISE} ${IN_YARD}
      void main(){ float n = lf(vec3(vW.xz * 2.2, uTime * 1.3));
        float crest = smoothstep(.6, .76, vK + (n - .5) * .34) * (1. - smoothstep(.8, .93, vK + (n - .5) * .3));
        float streak = smoothstep(.55, .75, lf(vec3(vA * 26., vK * 2.2 - uTime * 1.4, 3.)));
        float foam = clamp(crest * (.35 + .9 * smoothstep(.36, .6, n)) + streak * .22 * vK, 0., 1.);
        float body = smoothstep(.0, .5, vK) * (1. - smoothstep(.94, 1., vK));
        vec3 c = mix(mix(vec3(.008, .02, .032), vec3(.03, .07, .1), vK), vec3(.22, .3, .35), foam);
        gl_FragColor = vec4(c, body * (.8 + .2 * foam) * uOn * inYard(vW.xz));
        ${OUT} }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return {
    mesh,
    set: (r: number, on: number, t: number) => {
      u.uR.value = r;
      u.uOn.value = on;
      u.uTime.value = t;
      mesh.visible = on > 0.01;
    },
    dispose: () => { g.dispose(); (mesh.material as ShaderMaterial).dispose(); },
  };
}
