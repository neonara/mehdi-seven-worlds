/**
 * The sea and the cannery's pool: clear at your feet, dark further down, rippled, with the moon on it. On High the sea is a
 * true mirror; on the other tiers it mirrors the sky alone. Round the wreck, and nowhere else, it glows.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { Color, DoubleSide, Matrix4, Mesh, Path, PlaneGeometry, ShaderMaterial, Shape, ShapeGeometry, type Texture, Vector2 } from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { BOUNDS, LIGHTING, POOL, WRECK } from '../harbour.config';
import { livePool } from '../pool';
import { harbourClock } from '../store';
import { levelAt } from '../water';
import { SEA, type Look } from './look.config';
import { seaUniforms } from './materials';
import { SKY_GLSL } from './Sky';
import { NOISE } from './surfaces';

const n = (x: number) => x.toFixed(4);

const vertexShader = /* glsl */ `
uniform mat4 textureMatrix; varying vec4 vUv4; varying vec3 vW;
void main(){ vUv4 = textureMatrix * vec4(position, 1.); vW = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`;

const fragment = (mirror: boolean, open: boolean) => /* glsl */ `
uniform sampler2D tDiffuse, tRipple; uniform vec3 color, uMoon, uDeep, uHaze, uMoonColor; uniform float uTime; uniform vec2 uRush;
varying vec4 vUv4; varying vec3 vW;
${NOISE}
${SKY_GLSL}
/* The wreck's own frame: x along it, y across. */
vec2 toWreck(vec2 p){ p -= vec2(${n(WRECK.x)}, ${n(WRECK.z)}); return vec2(p.x * ${n(Math.sin(WRECK.rotation))} + p.y * ${n(Math.cos(WRECK.rotation))}, p.x * ${n(Math.cos(WRECK.rotation))} - p.y * ${n(Math.sin(WRECK.rotation))}); }
vec3 glow(vec2 w){
  vec2 q = toWreck(w); if (abs(q.x) > 14. || abs(q.y) > 11.) return vec3(0.);
  vec2 r = vec2(${n(WRECK.depth / 2)}, ${n(WRECK.width / 2 - 0.2)}); float k = length(q / r); float d = k * (k - 1.) / max(length(q / (r * r)), .001);
  float where = exp(-max(d - .2, 0.) * .55); if (where < .02) return vec3(0.);
  /* Thin lines: where slow noise crosses a few set levels, drawn out along the hull. */
  vec2 flow = vec2(q.x * .55 + uTime * .1, mix(q.y, d, smoothstep(3., 1., d)) * 1.05 - uTime * .035);
  flow += .5 * (vec2(fbm(q * .8 + uTime * .07, vec2(4096.), 3), fbm(q * .8 + 40. - uTime * .06, vec2(4096.), 3)) - .5);
  float f = fbm(flow + 300., vec2(4096.), 4), lf = abs(fract(f * 5.) - .5), wf = fwidth(f * 5.) * 1.2 + .012;
  float line = smoothstep(wf, 0., lf) * min(1., .13 / wf) * smoothstep(.36, .62, fbm(q * .6 + 70. + uTime * .05, vec2(4096.), 3));
  vec2 sp = q * 3.4, c = floor(sp), o = h22(c + 9.); float id = h21(c + 3.);
  float spark = step(.62, id) * pow(max(0., sin(uTime * (.8 + id * 1.8) + id * 40.)), 5.) * smoothstep(.085 + fwidth(sp.x) * .5, 0., length(fract(sp) - .2 - .6 * o));
  return color * (line * where * where * 3. + spark * where * 7.);
}
/* The sea coming back into the cannery: a front that crosses the floor from the sea wall, streaks of foam behind it, a line of it where the water meets stone. */
float foam(vec2 p){
  float t = uRush.y, front = ${n(POOL.z0)} + t * 11.;
  vec2 q = vec2(p.x * 1.5, p.y * .5 - uTime * 1.1) + .6 * (fbm(p * .7 + uTime * .12, vec2(4096.), 3) - .5);
  float f = fbm(q * 1.5 + 200., vec2(4096.), 4), fine = fbm(vec2(p.x * 9., p.y * 6. - uTime * 8.) + 90., vec2(4096.), 4);
  float streak = smoothstep(.5, .7, f) * smoothstep(.3, .68, fine);
  float lead = exp(-abs(p.y - front) * 1.6) * (.5 + fine);
  float shore = min(min(p.x - ${n(POOL.x0)}, ${n(POOL.x1)} - p.x), min(p.y - ${n(POOL.z0)}, ${n(-4)} + (vW.y + 1.3) * 1.6 - p.y));
  float edge = smoothstep(.55, 0., shore + (fine - .5) * .5) * .8;
  return clamp(max(max(streak, lead), edge), 0., 1.) * smoothstep(front + .6, front - .2, p.y) * uRush.x;
}
void main(){
  vec3 view = cameraPosition - vW; float dist = length(view); view /= dist;
  vec2 a = texture2D(tRipple, vW.xz * .23 + uTime * vec2(.012, .017)).xy - .5, b = texture2D(tRipple, vW.xz * .071 - uTime * vec2(.007, .004)).xy - .5;
  vec2 rip = (a * .6 + b * 1.4) / (1. + dist * .012) * ${open ? '1.' : '.35'};
  vec3 nrm = normalize(vec3(rip.x * .55, 1., rip.y * .55));
  if (view.y < 0.) { gl_FragColor = vec4(uDeep, .85); }
  else {
    float fres = mix(.04, 1., pow(max(1. - max(dot(view, nrm), 0.), 0.), 3.6));
    vec3 back = reflect(-view, nrm); back.y = abs(back.y);
    vec3 seen = nightSky(back)${open ? '' : ' * .25'};
    ${
      mirror
        ? `vec2 uv = vUv4.xy / vUv4.w + vec2(rip.x * .022, rip.y * .045) * smoothstep(0., 9., dist);
    seen = min(texture2D(tDiffuse, uv).rgb * .4 + texture2D(tDiffuse, uv + vec2(0., .003)).rgb * .3 + texture2D(tDiffuse, uv - vec2(0., .003)).rgb * .3, vec3(3.));`
        : ''
    }
    float body = ${n(SEA.body)}, alpha = fres + (1. - fres) * body;
    vec3 col = (seen * fres + uDeep * (1. - fres) * body) / alpha;
    ${
      open
        ? `float glint = pow(max(dot(back, uMoon), 0.), 260.); col += uMoonColor * min(glint, 1.) * .5 / alpha;
    vec3 g = glow(vW.xz + rip * .12); alpha = max(alpha, clamp(g.b, 0., 1.)); col += g / alpha;
    float far = ${n(LIGHTING.fogDensity)} * dist; far = 1. - exp(-far * far); col = mix(col, uHaze, far); alpha = mix(alpha, 1., far);`
        : `if (uRush.x > 0.) { float w = foam(vW.xz + rip * .2) * (.25 + .75 * exp(-dist * .13)); col = mix(col, vec3(.17, .215, .23), w); alpha = max(alpha, w * .85); }`
    }
    gl_FragColor = vec4(col, alpha);
  }
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** The whole sea, with a hole where the cannery's pool is. Turned flat, the shape's y is -z. */
function seaGeometry() {
  const pad = 200;
  const shape = new Shape();
  shape.moveTo(BOUNDS.minX - pad, -(BOUNDS.minZ - pad));
  shape.lineTo(BOUNDS.maxX + pad, -(BOUNDS.minZ - pad));
  shape.lineTo(BOUNDS.maxX + pad, -(BOUNDS.maxZ + pad));
  shape.lineTo(BOUNDS.minX - pad, -(BOUNDS.maxZ + pad));
  shape.closePath();
  const hole = new Path();
  hole.moveTo(POOL.x0, -POOL.z0);
  hole.lineTo(POOL.x0, -POOL.z1);
  hole.lineTo(POOL.x1, -POOL.z1);
  hole.lineTo(POOL.x1, -POOL.z0);
  hole.closePath();
  shape.holes.push(hole);
  return new ShapeGeometry(shape);
}

const uniforms = (ripple: Texture) => ({
  ...seaUniforms,
  color: { value: new Color(SEA.glow) },
  tDiffuse: { value: null as Texture | null },
  textureMatrix: { value: null as unknown },
  tRipple: { value: ripple },
  uMoonColor: { value: new Color(LIGHTING.moon.color) },
  /** How much foam, 0 to 1, and seconds since the sea broke in. */
  uRush: { value: new Vector2() },
});

/** Stands in for the mirror's own matrix where there is no mirror. */
const seaMatrix = new Matrix4();

const surface = (ripple: Texture, open: boolean) =>
  new ShaderMaterial({ uniforms: { ...uniforms(ripple), textureMatrix: { value: seaMatrix } }, vertexShader, fragmentShader: fragment(false, open), transparent: true, depthWrite: false, side: DoubleSide });

export function Sea({ look, ripple }: { look: Look; ripple: Texture }) {
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);

  const sea = useMemo(() => {
    const geometry = seaGeometry();
    if (!look.mirror) return new Mesh(geometry, surface(ripple, true));
    const { color, ...rest } = uniforms(ripple);
    const r = new Reflector(geometry, {
      // Reflector copies these, and sets the first three itself.
      shader: { name: 'HarbourSea', uniforms: { color, tDiffuse: { value: null }, textureMatrix: { value: null } }, vertexShader, fragmentShader: fragment(true, true) },
      color: SEA.glow,
      clipBias: 0.002,
      multisample: 4,
    });
    const m = r.material as ShaderMaterial;
    for (const [k, u] of Object.entries(rest)) if (k !== 'tDiffuse' && k !== 'textureMatrix') m.uniforms[k] = u;
    Object.assign(m, { transparent: true, depthWrite: false, side: DoubleSide });
    return r;
  }, [look.mirror, ripple]);

  const pool = useMemo(() => {
    const m = new Mesh(new PlaneGeometry(POOL.x1 - POOL.x0, POOL.z1 - POOL.z0), surface(ripple, false));
    m.position.set((POOL.x0 + POOL.x1) / 2, 0, (POOL.z0 + POOL.z1) / 2);
    return m;
  }, [ripple]);

  useEffect(
    () => () => {
      sea.geometry.dispose();
      (sea.material as ShaderMaterial).dispose();
      if (sea instanceof Reflector) sea.dispose();
    },
    [sea],
  );
  useEffect(
    () => () => {
      pool.geometry.dispose();
      (pool.material as ShaderMaterial).dispose();
    },
    [pool],
  );
  useEffect(() => {
    if (sea instanceof Reflector) sea.getRenderTarget().setSize(Math.round(size.width * dpr * look.mirror), Math.round(size.height * dpr * look.mirror));
  }, [sea, size.width, size.height, dpr, look.mirror]);

  // The one place that moves the water: the surfaces and everything that is darkened by being under them.
  useFrame(({ clock }, dt) => {
    seaUniforms.uTime.value = clock.elapsedTime;
    sea.position.y = seaUniforms.uSea.value = levelAt(harbourClock.played);
    const rush = (pool.material as ShaderMaterial).uniforms.uRush.value as Vector2;
    // A new run or a new breach begins with none; it dies away once the water is level with the sea.
    if (!livePool.p.rush) rush.x = Math.max(0, rush.x - dt / 3);
    else if (rush.x === 0) rush.set(1, 0);
    rush.y += dt;
    pool.position.y = seaUniforms.uPool.value = livePool.p.level;
  });

  return (
    <>
      <primitive object={sea} rotation-x={-Math.PI / 2} name="water" />
      <primitive object={pool} rotation-x={-Math.PI / 2} name="pool" />
    </>
  );
}
