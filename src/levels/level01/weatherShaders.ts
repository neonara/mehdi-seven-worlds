/** GLSL for the weather layers. Each layer is one instanced draw animated on the GPU. */

/** Mirrors `underRoof` in structures.ts, so nothing wet or misty appears indoors. */
const UNDER_ROOF = /* glsl */ `
uniform vec4 uRoof[ROOFS];      // x, z, half width, half depth
uniform vec4 uRoofShape[ROOFS]; // cos, sin, eave height, rise
bool underRoof(vec3 p) {
  for (int i = 0; i < ROOFS; i++) {
    vec2 d = p.xz - uRoof[i].xy;
    float lx = d.x * uRoofShape[i].x - d.y * uRoofShape[i].y;
    float lz = d.x * uRoofShape[i].y + d.y * uRoofShape[i].x;
    if (abs(lx) < uRoof[i].z && abs(lz) < uRoof[i].w
        && p.y < uRoofShape[i].z + uRoofShape[i].w * (1.0 - abs(lx) / uRoof[i].z)) return true;
  }
  return false;
}`;

const HIDDEN = 'gl_Position = vec4(2.0, 2.0, 2.0, 1.0);';
const OUTPUT = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;

export const rainVertex = /* glsl */ `
uniform float uTime;
uniform vec3 uLamps[LAMPS];
attribute vec4 seed;
varying float vAlpha;
varying vec3 vColor;
${UNDER_ROOF}
const float W = 24.0;
const float H = 13.0;
void main() {
  // The drops live in world space and wrap around a box that follows the camera.
  vec3 p;
  p.xz = mod(seed.xz * W - cameraPosition.xz + W * 0.5, W) + cameraPosition.xz - W * 0.5;
  p.y = mod(seed.y * H - uTime * (9.0 + seed.w * 4.0), H);
  p.x += p.y * 0.09;
  if (underRoof(p)) { ${HIDDEN} return; }

  vec3 toCamera = cameraPosition - p;
  float distance = length(toCamera);
  vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), toCamera));
  vec3 fall = normalize(vec3(0.09, 1.0, 0.0));
  vec3 world = p + side * position.x * 0.011 + fall * (position.y + 0.5) * (0.35 + seed.w * 0.35);

  // Drops glint warm as they pass a lamp.
  float glint = 0.0;
  for (int i = 0; i < LAMPS; i++) glint += smoothstep(5.0, 0.5, length(p - uLamps[i]));
  glint = min(glint, 1.0);
  vColor = mix(vec3(0.42, 0.5, 0.66), vec3(1.0, 0.62, 0.3), glint);
  vAlpha = (0.2 + glint * 0.45) * smoothstep(1.2, 3.5, distance) * smoothstep(W * 0.5, W * 0.3, distance);
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}`;

export const rainFragment = /* glsl */ `
varying float vAlpha;
varying vec3 vColor;
void main() {
  gl_FragColor = vec4(vColor, vAlpha);
  ${OUTPUT}
}`;

export const splashVertex = /* glsl */ `
uniform float uTime;
attribute vec4 seed;
varying vec2 vUv;
varying float vLife;
${UNDER_ROOF}
const float W = 18.0;
float hash(float n) { return fract(sin(n) * 43758.5453); }
void main() {
  float t = uTime / (0.35 + seed.w * 0.25) + seed.z;
  float cycle = floor(t);
  vLife = fract(t);
  // A new landing spot every cycle.
  vec2 spot = vec2(hash(cycle + seed.x * 91.0), hash(cycle + seed.y * 57.0));
  vec3 p = vec3(0.0, 0.025, 0.0);
  p.xz = mod(spot * W - cameraPosition.xz + W * 0.5, W) + cameraPosition.xz - W * 0.5;
  if (underRoof(p)) { ${HIDDEN} return; }
  vUv = position.xy * 2.0;
  float size = 0.04 + vLife * 0.11;
  gl_Position = projectionMatrix * viewMatrix * vec4(p + vec3(position.x, 0.0, -position.y) * size * 2.0, 1.0);
}`;

export const splashFragment = /* glsl */ `
varying vec2 vUv;
varying float vLife;
void main() {
  float ring = smoothstep(0.25, 0.0, abs(length(vUv) - 0.75));
  gl_FragColor = vec4(0.6, 0.68, 0.85, ring * (1.0 - vLife) * 0.35);
  ${OUTPUT}
}`;

export const mistVertex = /* glsl */ `
uniform float uTime;
attribute vec4 seed; // x, z, phase, size
varying vec2 vUv;
varying vec3 vWorld;
varying float vAlpha;
void main() {
  vec3 centre = vec3(seed.x + sin(uTime * 0.07 + seed.z) * 2.5, 0.9, seed.y + cos(uTime * 0.05 + seed.z) * 2.5);
  vec3 toCamera = cameraPosition - centre;
  vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), toCamera));
  vec3 world = centre + side * position.x * seed.w + vec3(0.0, position.y * 2.4, 0.0);
  vUv = uv + vec2(uTime * 0.012 + seed.z, 0.0);
  vWorld = world;
  // Thin out up close, so walking through a bank never shows its flat edge.
  vAlpha = smoothstep(2.5, 9.0, length(toCamera.xz)) * smoothstep(0.0, 0.5, uv.y) * smoothstep(1.0, 0.45, uv.y)
    * smoothstep(0.0, 0.3, uv.x) * smoothstep(1.0, 0.7, uv.x);
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}`;

export const mistFragment = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorld;
varying float vAlpha;
${UNDER_ROOF}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  if (underRoof(vWorld)) discard;
  float density = noise(vUv * vec2(4.0, 2.0)) * 0.65 + noise(vUv * vec2(9.0, 5.0)) * 0.35;
  gl_FragColor = vec4(0.22, 0.28, 0.42, vAlpha * density * 0.95);
  ${OUTPUT}
}`;

export const haloVertex = /* glsl */ `
attribute vec4 seed; // lamp position, size
varying vec2 vUv;
varying float vFade;
void main() {
  vec3 toCamera = cameraPosition - seed.xyz;
  float distance = length(toCamera);
  // Pulled towards the viewer so the lamp itself does not slice the glow.
  vec3 centre = seed.xyz + toCamera / distance * 0.45;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vUv = position.xy * 2.0;
  vFade = exp(-distance * 0.022) * smoothstep(0.8, 3.0, distance);
  gl_Position = projectionMatrix * viewMatrix * vec4(centre + (right * position.x + up * position.y) * seed.w, 1.0);
}`;

export const haloFragment = /* glsl */ `
varying vec2 vUv;
varying float vFade;
void main() {
  float glow = pow(max(0.0, 1.0 - length(vUv)), 2.2);
  gl_FragColor = vec4(1.0, 0.55, 0.2, glow * vFade * 0.55);
  ${OUTPUT}
}`;
