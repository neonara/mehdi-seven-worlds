import { MeshLambertMaterial, MeshStandardMaterial, ShaderLib, Texture } from 'three';
import { describe, expect, it } from 'vitest';
import { TEXTURE_SETS } from '../../src/core/assets';
import { dirtyGlass, HOOKS, NOISE_SIZE, noiseBytes, WEATHER, weather } from '../../src/levels/level01/weathering';

type Shader = Parameters<MeshStandardMaterial['onBeforeCompile']>[0];
const compile = (m: MeshStandardMaterial | MeshLambertMaterial, lib: 'standard' | 'lambert') => {
  const shader = { uniforms: {}, vertexShader: ShaderLib[lib].vertexShader, fragmentShader: ShaderLib[lib].fragmentShader } as unknown as Shader;
  m.onBeforeCompile(shader, undefined as never);
  return shader;
};
const full = () => new MeshStandardMaterial({ map: new Texture(), normalMap: new Texture() });

describe("World 1's weathering", () => {
  it('finds every place in three\'s shaders that it adds to', () => {
    for (const hook of HOOKS.vertex) for (const lib of ['standard', 'lambert', 'basic'] as const) expect(ShaderLib[lib].vertexShader, `${lib} ${hook}`).toContain(hook);
    for (const hook of HOOKS.fragment) for (const lib of ['standard', 'lambert', 'basic'] as const) expect(ShaderLib[lib].fragmentShader, `${lib} ${hook}`).toContain(hook);
    for (const hook of HOOKS.detail) expect(ShaderLib.standard.fragmentShader, hook).toContain(hook);
  });

  it('covers every surface, with sensible strengths', () => {
    expect(Object.keys(WEATHER).sort()).toEqual([...TEXTURE_SETS].sort());
    for (const [set, w] of Object.entries(WEATHER)) {
      for (const key of ['mottle', 'streak', 'damp', 'moss', 'bare'] as const) {
        expect(w[key], `${set}.${key}`).toBeGreaterThanOrEqual(0);
        expect(w[key], `${set}.${key}`).toBeLessThanOrEqual(1);
      }
      if (set !== 'Plaster') expect(w.bare, set).toBe(0);
    }
  });

  it('uses noise that is the same every time, fills its range, and has no seam', () => {
    const a = noiseBytes();
    expect(noiseBytes()).toEqual(a);
    const at = (x: number, y: number, c: number) => a[(y * NOISE_SIZE + x) * 4 + c];
    for (const c of [0, 1, 2, 3]) {
      const channel = a.filter((_, i) => i % 4 === c);
      expect(Math.min(...channel)).toBe(0);
      expect(Math.max(...channel)).toBe(255);
    }
    // Across the seam the broad noise steps no further than it does anywhere else.
    const step = (x: number) => Math.max(...Array.from({ length: NOISE_SIZE }, (_, y) => Math.abs(at(x, y, 0) - at((x + 1) % NOISE_SIZE, y, 0))));
    const inside = Math.max(...Array.from({ length: NOISE_SIZE - 1 }, (_, x) => step(x)));
    expect(step(NOISE_SIZE - 1)).toBeLessThanOrEqual(inside);
  });

  it('shows stone only behind plaster, and only where the relief maps are loaded', () => {
    const stone = full();
    expect(weather(full(), 'Plaster', new Texture(), stone).defines).toHaveProperty('AGE_BARE');
    expect(weather(full(), 'Slate', new Texture(), stone).defines ?? {}).not.toHaveProperty('AGE_BARE');
    const low = new MeshLambertMaterial({ map: new Texture() });
    weather(low, 'Plaster', new Texture(), new MeshLambertMaterial({ map: new Texture() }));
    expect(low.defines ?? {}).not.toHaveProperty('AGE_BARE');
    expect(compile(low, 'lambert').uniforms).not.toHaveProperty('uAgeStone');
  });

  it('gives each surface its own settings though the program is shared', () => {
    const [a, b] = [full(), full()];
    weather(a, 'Slate', new Texture());
    weather(b, 'Planks', new Texture());
    expect(a.customProgramCacheKey()).toBe(b.customProgramCacheKey());
    expect(compile(a, 'standard').uniforms.uAge.value).not.toEqual(compile(b, 'standard').uniforms.uAge.value);
  });

  it('leaves the church windows\' colour to the power', () => {
    const m = new MeshLambertMaterial({ color: '#111a2a' });
    dirtyGlass(m, new Texture());
    expect(m.color.getHexString()).toBe('111a2a');
  });
});
