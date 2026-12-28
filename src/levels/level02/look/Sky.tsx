/** The night over the harbour: sky, moon, fog, the moon's still shadows, and a small copy of the sky for wet things to reflect. */
import { useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo } from 'react';
import { BackSide, Color, DirectionalLight, FogExp2, Mesh, PCFShadowMap, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { LIGHTING } from '../harbour.config';
import { NIGHT_SKY, type Look } from './look.config';
import { NOISE } from './surfaces';

const rgb = (hex: string) => {
  const c = new Color(hex);
  return `vec3(${c.r.toFixed(5)}, ${c.g.toFixed(5)}, ${c.b.toFixed(5)})`;
};

/** The sky's colour in a direction, without stars. The water uses it too, where it has no true mirror. */
export const SKY_GLSL = /* glsl */ `
vec3 nightSky(vec3 d){
  float h = max(d.y, 0.);
  vec3 c = mix(${rgb(NIGHT_SKY.horizon)}, ${rgb(NIGHT_SKY.low)}, smoothstep(0., .1, h));
  c = mix(c, ${rgb(NIGHT_SKY.mid)}, smoothstep(.08, .32, h)); return mix(c, ${rgb(NIGHT_SKY.zenith)}, smoothstep(.3, .85, h));
}`;

const sun = new Vector3(...LIGHTING.moon.position).normalize();

/** `moon` off leaves it and its haze out: the moon's own light already shines on wet things, and stops at a roof. */
function skyMaterial(moon = true) {
  return new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { uMoon: { value: sun } },
    // Turned with the view but never moved by it, and held at the far plane, so it is behind everything in every pass.
    vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = vec4(p.xy, p.w * .99999, p.w); }`,
    fragmentShader: `varying vec3 vD; uniform vec3 uMoon;
      ${NOISE}
      ${SKY_GLSL}
      void main(){
        vec3 d = normalize(vD); vec3 c = nightSky(d);
        float toMoon = max(dot(d, uMoon), 0.);
        /* Cloud drawn on a flat sheet overhead, thin enough to see stars through. */
        vec2 q = d.xz / (max(d.y, 0.) + .16);
        float cl = fbm(q * 1.3 + 20., vec2(4096.), 5); cl = smoothstep(.46, .78, cl) * smoothstep(.02, .22, d.y) * ${NIGHT_SKY.cloud.toFixed(2)};
        vec3 s = d * 170.; vec3 i = floor(s); float r = h21(i.xy + i.z * 57.3);
        float star = step(.9965, r) * smoothstep(.45, .0, length(fract(s) - .5)) * (.3 + .7 * h21(i.yz + 4.));
        c += star * ${NIGHT_SKY.stars.toFixed(2)} * smoothstep(.04, .3, d.y) * (1. - cl * 1.6);
        c = mix(c, vec3(.05, .075, .12) * (1. + ${moon ? '5.' : '0.'} * pow(toMoon, 24.)), cl);
        ${
          moon
            ? `c += vec3(.35, .45, .6) * (.12 * pow(toMoon, 60.) + .3 * pow(toMoon, 700.));
        c = mix(c, vec3(.8, .84, .88) * mix(.75, 1., vn(d.xy * 90., vec2(4096.))), smoothstep(.99968, .99978, dot(d, uMoon)));`
            : ''
        }
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** What wet stone and iron reflect: the sky, shrunk and blurred. */
export function useSkyReflection(on: boolean) {
  const gl = useThree((s) => s.gl);
  const target = useMemo(() => {
    if (!on) return null;
    const scene = new Scene();
    const dome = new Mesh(new SphereGeometry(1, 32, 16), skyMaterial(false));
    dome.frustumCulled = false;
    scene.add(dome);
    const maker = new PMREMGenerator(gl);
    const made = maker.fromScene(scene, 0.02);
    maker.dispose();
    dome.geometry.dispose();
    (dome.material as ShaderMaterial).dispose();
    return made;
  }, [gl, on]);
  useEffect(() => () => target?.dispose(), [target]);
  return target?.texture ?? null;
}

export function Sky({ look }: { look: Look }) {
  const scene = useThree((s) => s.scene);
  const gl = useThree((s) => s.gl);
  const dome = useMemo(() => {
    const m = new Mesh(new SphereGeometry(1, 48, 24), skyMaterial());
    m.frustumCulled = false;
    m.renderOrder = -10;
    m.name = 'sky';
    return m;
  }, []);
  useEffect(
    () => () => {
      dome.geometry.dispose();
      (dome.material as ShaderMaterial).dispose();
    },
    [dome],
  );

  useLayoutEffect(() => {
    const before = { background: scene.background, fog: scene.fog };
    scene.background = new Color(NIGHT_SKY.horizon);
    scene.fog = new FogExp2(NIGHT_SKY.horizon, LIGHTING.fogDensity);
    return () => {
      scene.background = before.background;
      scene.fog = before.fog;
    };
  }, [scene]);

  const moon = useMemo(() => {
    const l = new DirectionalLight(LIGHTING.moon.color, LIGHTING.moon.intensity);
    // Far enough out for its shadows to cover from the island to the gate.
    l.target.position.set(0, 0, -36);
    l.position.copy(sun).multiplyScalar(150).add(l.target.position);
    if (look.shadow) {
      l.castShadow = true;
      l.shadow.mapSize.setScalar(look.shadow);
      l.shadow.intensity = 0.92;
      l.shadow.bias = -0.0004;
      l.shadow.normalBias = 0.06;
      l.shadow.radius = 2.5;
      Object.assign(l.shadow.camera, { left: -78, right: 78, top: 78, bottom: -78, near: 20, far: 280 });
    }
    return l;
  }, [look.shadow]);
  useLayoutEffect(() => {
    const s = gl.shadowMap;
    const before = { enabled: s.enabled, autoUpdate: s.autoUpdate, type: s.type };
    if (look.shadow) {
      // Neither the moon nor the harbour moves, so the shadows are drawn once and kept.
      Object.assign(s, { enabled: true, autoUpdate: false, type: PCFShadowMap, needsUpdate: true });
    }
    return () => {
      Object.assign(s, before);
      moon.dispose();
    };
  }, [gl, moon, look.shadow]);

  return (
    <>
      <primitive object={dome} />
      <primitive object={moon} />
      <primitive object={moon.target} />
      <hemisphereLight args={[LIGHTING.hemisphere.sky, LIGHTING.hemisphere.ground, LIGHTING.hemisphere.intensity]} />
      <ambientLight intensity={LIGHTING.ambient} />
    </>
  );
}
