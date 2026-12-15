import { BlendFunction, Effect } from 'postprocessing';
import { Uniform, Vector3 } from 'three';

/**
 * A light horror grade, applied after tone mapping: shadows lean cold, colour is taken
 * down a little, and warm light keeps all of its colour. Brightness is kept, so blacks
 * are neither crushed nor lifted.
 */
const fragment = /* glsl */ `
uniform vec3 shadowTint;
uniform float shadowAmount;
uniform float saturation;

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = inputColor.rgb;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  // Roughly how bright it looks, so "shadow" means what the eye calls shadow.
  float seen = sqrt(max(l, 0.0));
  float shadow = 1.0 - smoothstep(0.05, 0.5, seen);
  c = mix(c, c * shadowTint, shadow * shadowAmount);
  // Warmth: red well above blue. Lamps and skin keep their colour.
  float top = max(max(c.r, c.g), c.b);
  float warm = clamp((c.r - c.b) / max(top, 1e-4) * 2.0, 0.0, 1.0);
  float l2 = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l2), c, mix(saturation, 1.0, warm));
  outputColor = vec4(max(c, 0.0), inputColor.a);
}
`;

export interface ColdGradeOptions {
  shadowTint: readonly [number, number, number];
  shadowAmount: number;
  saturation: number;
}

export class ColdGradeEffect extends Effect {
  constructor({ shadowTint, shadowAmount, saturation }: ColdGradeOptions) {
    const tint = new Vector3(...shadowTint);
    // Scale the tint to luminance 1, so it shifts hue without darkening.
    tint.divideScalar(0.2126 * tint.x + 0.7152 * tint.y + 0.0722 * tint.z);
    super('ColdGradeEffect', fragment, {
      blendFunction: BlendFunction.SRC,
      uniforms: new Map<string, Uniform>([
        ['shadowTint', new Uniform(tint)],
        ['shadowAmount', new Uniform(shadowAmount)],
        ['saturation', new Uniform(saturation)],
      ]),
    });
  }
}
