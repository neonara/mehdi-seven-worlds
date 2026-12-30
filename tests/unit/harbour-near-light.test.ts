/** A lamp right beside a wall in World 2 gets no stronger than it is a couple of metres off, and is itself again from about three. */
import { ShaderChunk } from 'three';
import { describe, expect, it } from 'vitest';
import { softNear } from '../../src/levels/level02/look/nearLight';

describe('the light close to a wall', () => {
  const line = softNear().match(/directLight\.color \*= pow\(1\. \+ pow\(([\d.]+) \/ max\(distance\(pointLight\.position, geometryPosition\), ([\d.]+)\), 6\.\), (-[\d.]+)\);/)!;
  /** What the shader does, worked out here from the numbers written into it, on top of the lantern's own falloff. */
  const strength = (d: number) => d ** -1.2 * (1 + (Number(line[1]) / Math.max(d, Number(line[2]))) ** 6) ** Number(line[3]);

  it('levels off within two metres', () => {
    expect(strength(0.4) / strength(2)).toBeLessThan(1.2);
    expect(strength(0.4) / strength(2)).toBeGreaterThan(0.99);
  });
  it('leaves what is farther off as it was', () => {
    for (const d of [3, 5, 10, 20]) expect(strength(d) / d ** -1.2).toBeGreaterThan(0.96);
  });
  it('says so if the shader it changes is not the one it knows', () => {
    expect(ShaderChunk.lights_fragment_begin).not.toBe(softNear());
    expect(() => softNear('void main() {}')).toThrow('lighting shader has changed');
  });
});
