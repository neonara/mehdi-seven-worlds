/**
 * The glass of the lamp room's windows, and the beams the lit lamp throws out through them. The stone between the windows is in
 * greybox.ts and their iron in town.ts, all from LAMP_WINDOWS. Everything here is about the tower's axis, from the lamp room's floor.
 */
import {
  AdditiveBlending, BufferGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, ShaderMaterial,
} from 'three';
import { LAMP_WINDOWS, TOWER } from '../harbour.config';
import { LAMP_FLAME } from './greatLamp';
import { NOISE } from './stormLantern';

const STEP = (Math.PI * 2) / LAMP_WINDOWS.segments;
const GLASS_RADIUS = TOWER.radius - TOWER.wall / 2;
/** Panes that the storms have had: which segment of the ring. */
const BROKEN = [6, 19];
const BEAMS = 6;
const REACH = 46;

function panes() {
  const position: number[] = [];
  const pane: number[] = [];
  const { sill, head } = LAMP_WINDOWS;
  for (let i = 0; i < LAMP_WINDOWS.segments; i++) {
    if (i % LAMP_WINDOWS.every === 0) continue;
    const at = (a: number, y: number) => [Math.sin(a) * GLASS_RADIUS, y, Math.cos(a) * GLASS_RADIUS];
    const [a, b] = [i * STEP, (i + 1) * STEP];
    for (const [t, y] of [[a, sill], [b, sill], [b, head], [a, sill], [b, head], [a, head]]) {
      position.push(...at(t, y));
      pane.push((t === a ? -0.5 : 0.5) * STEP * GLASS_RADIUS, y, BROKEN.includes(i) ? 1 : 0);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('pane', new Float32BufferAttribute(pane, 3));
  g.computeVertexNormals();
  return g;
}

/** Old window glass: almost nothing in the middle, white with salt toward the bars. The salt takes the lamp's light. */
function glass(fire: { value: number }) {
  const m = new MeshStandardMaterial({ color: '#8fa3a6', roughness: 0.15, transparent: true, depthWrite: false, side: DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uFire = fire;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 pane; varying vec3 vPane, vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPane = pane; vL = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vPane, vL; uniform float uFire;\n${NOISE}`).replace(
      '#include <opaque_fragment>',
      `{ float side = ${((STEP * GLASS_RADIUS) / 2).toFixed(4)} - abs(vPane.x);
        float low = vPane.y - ${LAMP_WINDOWS.sill.toFixed(2)}, bar = min(side, min(min(low, ${LAMP_WINDOWS.head.toFixed(2)} - vPane.y), abs(vPane.y - ${LAMP_WINDOWS.transom.toFixed(2)})));
        float rim = 0.;
        if (vPane.z > .5) {
          /* What is left of a broken pane: teeth round the edge, below the transom. */
          vec2 q = vec2(vPane.x + .02, (vPane.y - 1.55) / 1.6); float a = atan(q.y, q.x) / 6.2831853;
          float hole = .13 + .26 * abs(fract(a * 7. + .2) - .5) + .16 * abs(fract(a * 13.) - .5) + .1 * abs(fract(a * 3. + .6) - .5);
          float past = length(q) - hole; if (past < 0.) discard; rim = 1. - smoothstep(0., .012, past);
        }
        float salt = smoothstep(.16, 0., bar) * .7 + smoothstep(.5, 0., low) * .35;
        float grime = clamp(salt * (.35 + .9 * lf(vL * 9.)) + smoothstep(.52, .8, lf(vec3(vL.xz * 16., vL.y * 2.2))) * .3, 0., 1.);
        float edge = pow(max(1. - abs(dot(normalize(vViewPosition), normal)), 0.), 3.);
        diffuseColor.a = clamp(.035 + grime * .34 + edge * .22 + rim * .5 + dot(totalSpecular, vec3(.4)), 0., .85);
        outgoingLight += vec3(1., .68, .34) * uFire * (grime * .55 + rim * .6 + .02); }
      #include <opaque_fragment>`,
    );
  };
  m.customProgramCacheKey = () => 'lamp-room-glass';
  return m;
}

/** One soft shaft of light through the mist, in a cone. The stone it meets between windows takes it. */
function shafts(fire: { value: number }, time: { value: number }) {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: { uFire: fire, uTime: time, uColour: { value: new Color('#ffe2a6') } },
    // `vP` is the place from the flame, not turning with the beam: the windows stand still.
    vertexShader: /* glsl */ `varying vec3 vP, vN, vV; void main(){
      vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz - vec3(${TOWER.x.toFixed(1)}, ${(TOWER.lampRoom + LAMP_FLAME).toFixed(2)}, ${TOWER.z.toFixed(1)});
      vN = mat3(modelMatrix) * normal; vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `varying vec3 vP, vN, vV; uniform float uFire, uTime; uniform vec3 uColour;
      ${NOISE}
      void main(){
        float r = length(vP.xz);
        /* Thick through the middle, nothing at the rim. */
        float body = pow(abs(dot(normalize(vN), normalize(vV))), 2.2);
        float along = smoothstep(.36, .8, r) * exp(-r * .045) * (1. - smoothstep(${(REACH * 0.55).toFixed(1)}, ${REACH.toFixed(1)}, r));
        float mist = .55 + .9 * lf(vP * vec3(.35, .5, .35) + vec3(uTime * .12, 0., uTime * .07));
        /* Which window it goes through, if any: the angle, and the height where it crosses the wall. */
        float seg = atan(vP.x, vP.z) / ${STEP.toFixed(6)}; float m = mod(seg, ${LAMP_WINDOWS.every.toFixed(1)});
        float open = smoothstep(.95, 1.15, m) * (1. - smoothstep(${(LAMP_WINDOWS.every - 0.15).toFixed(2)}, ${LAMP_WINDOWS.every.toFixed(2)}, m));
        float high = ${LAMP_FLAME.toFixed(2)} + vP.y * ${GLASS_RADIUS.toFixed(2)} / max(r, .01);
        open *= smoothstep(${(LAMP_WINDOWS.sill - 0.04).toFixed(2)}, ${(LAMP_WINDOWS.sill + 0.06).toFixed(2)}, high);
        float through = mix(1., open, step(${(TOWER.radius - TOWER.wall).toFixed(2)}, r));
        /* Faint in the room, where the eye is up against it, and never a veil across the view as it sweeps past. */
        float inside = mix(.13, 1., smoothstep(2.4, 4.2, r)) * smoothstep(.4, 3.2, length(vV));
        gl_FragColor = vec4(uColour * body * along * mist * through * inside * uFire * .5, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export function lampRoom() {
  const fire = { value: 0 };
  const time = { value: 0 };
  const group = new Group();
  const windows = new Mesh(panes(), glass(fire));
  windows.renderOrder = 1;
  const beams = new Group();
  beams.position.y = LAMP_FLAME;
  const cone = new CylinderGeometry(2.3, 0.17, REACH, 28, 12, true).translate(0, REACH / 2, 0).rotateX(-Math.PI / 2);
  const light = shafts(fire, time);
  for (let i = 0; i < BEAMS; i++) {
    const beam = new Mesh(cone, light);
    beam.rotation.y = (i / BEAMS) * Math.PI * 2;
    beam.renderOrder = 3;
    beams.add(beam);
  }
  beams.visible = false;
  group.add(windows, beams);
  return {
    group,
    /** `strength` 0 dead, 1 burning; `angle` turns the beams with the lens. */
    shine: (strength: number, angle: number, seconds: number) => {
      fire.value = strength;
      time.value = seconds;
      beams.visible = strength > 0.001;
      beams.rotation.y = angle;
    },
    dispose: () => {
      windows.geometry.dispose();
      windows.material.dispose();
      cone.dispose();
      light.dispose();
    },
  };
}
