/**
 * What burns in the quay beacon, built in code: logs on a grate, flames, sparks, and smoke lit from below. Everything is about the
 * beacon's axis, from the pier it stands on; the iron basket and its stone foot are the harbour's own (town.ts).
 */
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, CustomBlending, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, OneFactor,
  OneMinusSrcAlphaFactor, Quaternion, ShaderMaterial, Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NOISE } from './stormLantern';

const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
/** Heights above the pier: the grate, and where the flames stand. */
const GRATE = 1.2;
const HEARTH = 1.42;

/** The same numbers every time. */
function dice(seed: number) {
  let a = seed;
  return () => (a = (a * 16807) % 2147483647) / 2147483647;
}

function logs() {
  const rnd = dice(23);
  const parts: BufferGeometry[] = [];
  const add = (a: Vector3, b: Vector3, r0: number, r1: number, sides: number, kind: number) => {
    const g = new CylinderGeometry(r1, r0, a.distanceTo(b), sides, 1).toNonIndexed();
    const p = g.getAttribute('position');
    // Where each point is on its own log, so that the bark and the cracks run along it.
    const own = new Float32Array(p.count * 4);
    const seed = rnd() * 20;
    for (let i = 0; i < p.count; i++) own.set([p.getX(i) + seed, p.getY(i), p.getZ(i), kind], i * 4);
    g.setAttribute('own', new BufferAttribute(own, 4));
    g.deleteAttribute('uv');
    g.applyQuaternion(new Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()));
    const m = a.clone().add(b).multiplyScalar(0.5);
    parts.push(g.translate(m.x, m.y, m.z));
  };
  // The grate, wired to the basket's lowest ring.
  for (let i = -2; i <= 2; i++) {
    const half = Math.sqrt(0.41 ** 2 - (i * 0.15) ** 2);
    add(V(i * 0.15, GRATE, -half), V(i * 0.15, GRATE, half), 0.014, 0.014, 4, 1);
  }
  // Two courses laid across each other, then the rest stood up against one another.
  for (let i = -1; i <= 1; i++) {
    add(V(-0.33 + 0.05 * Math.abs(i), GRATE + 0.075, i * 0.17), V(0.33 - 0.05 * Math.abs(i), GRATE + 0.08, i * 0.17 + 0.02), 0.07, 0.06, 8, 0);
    add(V(i * 0.17, GRATE + 0.2, -0.33 + 0.05 * Math.abs(i)), V(i * 0.17 + 0.02, GRATE + 0.2, 0.33 - 0.05 * Math.abs(i)), 0.064, 0.056, 8, 0);
  }
  for (let i = 0; i < 7; i++) {
    const t = (i / 7) * Math.PI * 2 + rnd() * 0.4;
    const lean = 0.05 + rnd() * 0.07;
    add(V(Math.sin(t) * 0.34, GRATE + 0.24 + rnd() * 0.06, Math.cos(t) * 0.34), V(-Math.sin(t + 0.5) * lean, GRATE + 0.7 + rnd() * 0.14, -Math.cos(t + 0.5) * lean), 0.058, 0.046, 8, 0);
  }
  const g = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return g;
}

/** Dry wood that chars from the heart of the pile outward, with fire in its cracks. */
function burning(fire: { value: number }, time: { value: number }) {
  const m = new MeshStandardMaterial({ roughness: 0.9 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uFire: fire, uTime: time });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 own; varying vec4 vOwn; varying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOwn = own; vL = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vOwn; varying vec3 vL; uniform float uFire, uTime;\n${NOISE}`).replace(
      '#include <metalnessmap_fragment>',
      `#include <metalnessmap_fragment>
      { float bark = lf(vec3(vOwn.x * 60., vOwn.y * 7., vOwn.z * 60.)), broad = lf(vL * 9.);
        vec3 wood = mix(vec3(.055, .032, .018), vec3(.2, .125, .07), bark) * mix(.7, 1.2, broad);
        float heart = 1. - smoothstep(.1, .5, length(vL.xz)) * .5;
        float burnt = clamp(uFire * 1.6 * heart, 0., 1.);
        diffuseColor.rgb = vOwn.w > .5 ? vec3(.05, .035, .028) * (.6 + bark) : mix(wood, vec3(.012, .01, .009) + .05 * smoothstep(.6, .8, bark) * broad, burnt);
        if (vOwn.w > .5) metalnessFactor = .4;
        /* Checked like burnt wood: narrow cracks round and along, breathing slowly. */
        vec3 c = vec3(vOwn.x * 22., vOwn.y * 26., vOwn.z * 22.); float crack = 1. - smoothstep(.0, .085, abs(ln(c) - .5)) ; crack *= smoothstep(.3, .62, ln(vL * 17. + 3.));
        float breath = .55 + .75 * ln(vec3(vL.xz * 5., uTime * .6)), deep = 1. - smoothstep(${(GRATE + 0.1).toFixed(2)}, ${(GRATE + 0.8).toFixed(2)}, vL.y);
        totalEmissiveRadiance += vec3(1., .2, .025) * burnt * uFire * breath * (crack * (1.1 + 2.2 * deep) + .22 * deep * broad) * (vOwn.w > .5 ? .5 : 1.); }`,
    );
  };
  m.customProgramCacheKey = () => 'beacon-logs';
  return m;
}

interface Card {
  at: Vector3;
  width: number;
  height: number;
  seed: number;
}

/** Quads that turn about the upright to face the camera. `centred` ones turn to it fully, about their middles. */
function cards(list: Card[]) {
  const position: number[] = [];
  const card: number[] = [];
  const size: number[] = [];
  for (const c of list)
    for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) {
      position.push(c.at.x, c.at.y, c.at.z);
      card.push(x, y, c.seed);
      size.push(c.width / 2, c.height);
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('card', new Float32BufferAttribute(card, 3));
  g.setAttribute('size', new Float32BufferAttribute(size, 2));
  return g;
}

const FINISH = '#include <tonemapping_fragment>\n#include <colorspace_fragment>';
const UPRIGHT = /* glsl */ `attribute vec3 card; attribute vec2 size; varying vec3 vC; varying float vFar; uniform float uFire, uTime;
  void main(){
    vC = card; vec4 w = modelMatrix * vec4(position, 1.); vec2 to = cameraPosition.xz - w.xz; to /= max(length(to), .001);
    w.xyz += vec3(to.y, 0., -to.x) * card.x * size.x * mix(.5, 1., uFire); w.y += card.y * size.y * mix(.25, 1., uFire);
    vec4 v = viewMatrix * w; vFar = exp(-pow(length(v.xyz) * .012, 2.)); gl_Position = projectionMatrix * v; }`;

function flames(uniforms: ShaderMaterial['uniforms']) {
  return new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    // Part covering, part adding: one tongue in front of another stays a flame, and does not burn out to white.
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    vertexShader: UPRIGHT,
    fragmentShader: /* glsl */ `varying vec3 vC; varying float vFar; uniform float uFire, uTime;
      ${NOISE}
      void main(){
        float y = clamp(vC.y, 0., 1.), t = uTime * (1. + .2 * fract(vC.z * 3.7)) + vC.z * 13.;
        float slow = lf(vec3(vC.x * 1.1 + vC.z * 7., y * 1.7 - t * 1.25, t * .3)), quick = ln(vec3(vC.x * 4.5, y * 5.5 - t * 3.4, vC.z * 9.));
        float x = vC.x + (slow - .5) * 1.7 * y + (quick - .5) * .5 * y;
        float wide = .66 * pow(max(1. - y, 0.), .8) * (.45 + .55 * smoothstep(0., .22, y));
        float heat = (1. - abs(x) / max(wide, .001)) * (1.1 - .55 * y) - smoothstep(.12, 1., y) * (slow * .75 + quick * .35);
        heat *= smoothstep(0., .1, y); if (heat <= 0.) discard;
        vec3 c = mix(vec3(.75, .07, .005), vec3(1.7, .5, .06), smoothstep(.02, .3, heat)); c = mix(c, vec3(2.1, 1.1, .3), smoothstep(.28, .9, heat));
        gl_FragColor = vec4(c, 1.);
        ${FINISH}
        float a = smoothstep(0., .26, heat) * uFire * vFar;
        gl_FragColor = vec4(gl_FragColor.rgb * a, a * .72);
      }`,
  });
}

function smoke(uniforms: ShaderMaterial['uniforms']) {
  return new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    // One tall sheet, blown over to one side as it climbs.
    vertexShader: UPRIGHT.replace('gl_Position =', 'v = viewMatrix * (w + vec4(1.6, 0., .7, 0.) * card.y * card.y * 1.6); gl_Position ='),
    fragmentShader: /* glsl */ `varying vec3 vC; varying float vFar; uniform float uFire, uTime;
      ${NOISE}
      void main(){
        float y = clamp(vC.y, 0., 1.), t = uTime;
        float n = lf(vec3(vC.x * 1.4 + (lf(vec3(vC.x, y * 3. - t * .22, 4.)) - .5) * 1.6, y * 5. - t * .42, t * .06));
        float x = vC.x + (lf(vec3(2., y * 2.4 - t * .3, t * .05)) - .5) * .9 * y;
        float wide = mix(.2, .8, pow(y, .7));
        float a = smoothstep(1., .1, abs(x) / wide) * smoothstep(.3, .68, n) * smoothstep(0., .1, y) * pow(1. - y, 1.3);
        /* Lit by the fire near it, and by the sky higher up. */
        vec3 c = mix(vec3(.5, .17, .045), vec3(.045, .052, .066), smoothstep(.02, .42, y)) * (.7 + .6 * n);
        gl_FragColor = vec4(c, a * .62 * uFire * vFar);
        ${FINISH}
      }`,
  });
}

/** The air lit round the fire: what is seen of it from across the harbour. */
function halo(uniforms: ShaderMaterial['uniforms']) {
  return new ShaderMaterial({
    uniforms: { ...uniforms, uColour: { value: new Color('#ff8a36') } },
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `attribute vec3 card; attribute vec2 size; varying vec2 vC; varying float vNear; void main(){
      vC = vec2(card.x, card.y * 2. - 1.); vec4 v = modelViewMatrix * vec4(position, 1.); vNear = smoothstep(2., 12., length(v.xyz)); v.xy += vC * size.x; gl_Position = projectionMatrix * v; }`,
    fragmentShader: /* glsl */ `varying vec2 vC; varying float vNear; uniform float uFire, uTime; uniform vec3 uColour; void main(){
      float r = length(vC); float g = pow(max(1. - r, 0.), 2.6) * (.94 + .06 * sin(uTime * 9.));
      gl_FragColor = vec4(uColour * g * uFire * mix(.1, .34, vNear), 1.);
      ${FINISH}
    }`,
  });
}

function sparks(uniforms: ShaderMaterial['uniforms']) {
  return new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `attribute vec3 card; attribute vec2 size; varying vec2 vC; varying float vLife; uniform float uFire, uTime; void main(){
      float s = card.z, life = fract(uTime * (.22 + .2 * fract(s * 7.3)) + s * 17.); vLife = life;
      vec3 p = position; float up = life * (1.6 + 2.2 * fract(s * 3.1));
      p.y += up; p.x += sin(s * 40. + life * (5. + 6. * fract(s * 9.))) * .22 * life + life * life * .9; p.z += cos(s * 71. + life * 6.) * .22 * life + life * life * .4;
      vec4 v = modelViewMatrix * vec4(p, 1.); vC = vec2(card.x, card.y * 2. - 1.);
      /* Never smaller than a pixel or so, or it flickers out in the distance. */
      v.xy += vC * max(size.x * (1. - life * .6), -v.z * .0011); gl_Position = projectionMatrix * v; }`,
    fragmentShader: /* glsl */ `varying vec2 vC; varying float vLife; uniform float uFire; void main(){
      float a = smoothstep(1., .2, length(vC)) * smoothstep(0., .06, vLife) * (1. - smoothstep(.55, 1., vLife));
      gl_FragColor = vec4(mix(vec3(3., 1.5, .4), vec3(1.4, .25, .03), vLife) * a * uFire, 1.);
      ${FINISH}
    }`,
  });
}

export function beaconFire() {
  const rnd = dice(91);
  const uniforms = { uFire: { value: 0 }, uTime: { value: 0 } };
  const pile = new Mesh(logs(), burning(uniforms.uFire, uniforms.uTime));
  const tongues: Card[] = [{ at: V(0, HEARTH, 0), width: 1.05, height: 1.95, seed: 0.13 }];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    tongues.push({ at: V(Math.sin(a) * 0.24, HEARTH - 0.06 + rnd() * 0.12, Math.cos(a) * 0.24), width: 0.62 + rnd() * 0.2, height: 1.05 + rnd() * 0.5, seed: rnd() });
  }
  const fire = new Mesh(cards(tongues), flames(uniforms));
  const cloud = new Mesh(cards([{ at: V(0, HEARTH + 1, 0), width: 3.6, height: 9, seed: 0.5 }]), smoke(uniforms));
  const air = new Mesh(cards([{ at: V(0, HEARTH + 0.8, 0), width: 9, height: 9, seed: 0 }]), halo(uniforms));
  const motes = new Mesh(cards(Array.from({ length: 34 }, () => ({ at: V((rnd() - 0.5) * 0.5, HEARTH + 0.3 + rnd() * 0.5, (rnd() - 0.5) * 0.5), width: 0.022 + rnd() * 0.016, height: 1, seed: rnd() }))), sparks(uniforms));
  const lit = [cloud, air, fire, motes];
  lit.forEach((m, i) => {
    m.renderOrder = 3 + i;
    // Their corners are placed on the graphics card, so their own bounds say nothing.
    m.frustumCulled = false;
    m.visible = false;
  });
  const group = new Group();
  group.add(pile, ...lit);
  const all = [pile, ...lit];
  return {
    group,
    /** `strength` 0 cold, 1 burning. */
    burn: (strength: number, seconds: number) => {
      uniforms.uFire.value = strength;
      uniforms.uTime.value = seconds;
      for (const m of lit) m.visible = strength > 0.001;
    },
    triangles: all.reduce((n, m) => n + m.geometry.getAttribute('position').count / 3, 0),
    dispose: () => all.forEach((m) => { m.geometry.dispose(); m.material.dispose(); }),
  };
}
