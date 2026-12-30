import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { armsActionFor } from '../../src/levels/level01/armsActions';
import { reachOf } from '../../src/levels/level01/torchBeam';
import { createSway, type SwayInput } from '../../src/player/arms/sway';
import { CARRY_CLIP_SECONDS, CLIP_SECONDS, createArmsAnimator, type ArmsInput, type ClipName, type Layer } from '../../src/player/arms/animator';
import { crouchAmount, eyeAt } from '../../src/player/movement';

const STILL: ArmsInput = {
  moving: false, running: false, phase: 0, footfall: false, grounded: true, crouched: false, torchOn: false,
};
const DT = 1 / 60;

/** Holds the input for a while and returns the last frame. */
function hold(animator: ReturnType<typeof createArmsAnimator>, input: Partial<ArmsInput>, seconds = 1) {
  let frame = animator.update({ ...STILL, ...input }, DT);
  for (let t = DT; t < seconds; t += DT) frame = animator.update({ ...STILL, ...input }, DT);
  return frame;
}
const top = (layers: Layer[]) => [...layers].sort((a, b) => b.weight - a.weight)[0].clip;
const total = (layers: Layer[]) => layers.reduce((sum, l) => sum + l.weight, 0);

/** World 2: a lantern in the right hand, and later a can in the left. */
describe('arms with full hands', () => {
  const lantern = { carry: { left: false, right: true } };
  const both = { carry: { left: true, right: true } };
  const moves: [string, Partial<ArmsInput>, string][] = [
    ['still', {}, 'idle'], ['walking', { moving: true }, 'walk'], ['running', { moving: true, running: true }, 'run'], ['in the air', { grounded: false }, 'idle'],
  ];
  it.each(moves)('%s: the lantern stays up, and the empty left hand stays low', (_, input, how) => {
    const one = hold(createArmsAnimator(), { ...input, ...lantern });
    expect([top(one.left), top(one.right), one.carry]).toEqual([`free_${how}`, `carry_${how}`, { left: false, right: true }]);
    const two = hold(createArmsAnimator(), { ...input, ...both });
    expect([top(two.left), top(two.right), two.carry]).toEqual([`carry_${how}`, `carry_${how}`, { left: true, right: true }]);
    const piece = hold(createArmsAnimator(), { ...input, ...both, piece: true });
    expect([top(piece.left), top(piece.right), piece.carry]).toEqual([`piece_${how}`, `carry_${how}`, { left: true, right: true }]);
  });

  it('takes the lantern with the right hand, and has it only once the fingers have closed', () => {
    const animator = createArmsAnimator();
    hold(animator, {});
    animator.play('pickup');
    const early = hold(animator, lantern, 0.2);
    expect([top(early.right), early.carry.right]).toEqual(['pickup', false]);
    expect(hold(animator, lantern, 0.25).carry.right).toBe(true);
    expect(top(hold(animator, lantern, 1).right)).toBe('carry_idle');
  });

  it('works with the left hand and never lets go of the lantern; the can comes back after', () => {
    const animator = createArmsAnimator();
    hold(animator, both);
    animator.play('interact');
    const busy = hold(animator, both, 0.25);
    expect([top(busy.left), top(busy.right), busy.carry]).toEqual(['interact', 'carry_idle', { left: false, right: true }]);
    expect(hold(animator, both, 1).carry).toEqual({ left: true, right: true });
  });

  it('flinches with the lantern still in the hand', () => {
    const animator = createArmsAnimator();
    hold(animator, both);
    animator.play('damage');
    const hurt = hold(animator, both, 0.2);
    expect([top(hurt.left), top(hurt.right), hurt.carry]).toEqual(['carry_damage', 'carry_damage', { left: true, right: true }]);
  });

  it('carries nothing in a world that says nothing of it', () => {
    expect(hold(createArmsAnimator(), {}).carry).toEqual({ left: false, right: false });
  });

  it('has every pose in the shipped file, at the length the animator expects', () => {
    const file = readFileSync('public/assets/characters/mehdi-arms-carry.glb');
    const json = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString());
    expect(json.meshes ?? []).toEqual([]);
    const lengths = Object.fromEntries(json.animations.map((a: { name: string; samplers: { input: number }[] }) => [a.name, Math.max(...a.samplers.map((s) => json.accessors[s.input].max[0]))]));
    expect(Object.keys(lengths).sort()).toEqual(Object.keys(CARRY_CLIP_SECONDS).sort());
    for (const [name, seconds] of Object.entries(CARRY_CLIP_SECONDS)) expect(lengths[name]).toBeCloseTo(seconds, 2);
  });
});

describe('arms animator', () => {
  const stances: [string, Partial<ArmsInput>, ClipName, ClipName][] = [
    ['idle', {}, 'idle', 'torch'],
    ['walking', { moving: true }, 'walk', 'torch_walk'],
    ['running', { moving: true, running: true }, 'run', 'torch_run'],
    ['crouched', { crouched: true }, 'crouch', 'torch'],
    ['crouch walking', { crouched: true, moving: true }, 'crouch_walk', 'torch_walk'],
    ['in the air', { grounded: false }, 'jump', 'torch'],
  ];
  it.each(stances)('%s picks a stance for bare hands and for the torch hand', (_, input, bare, torch) => {
    const without = hold(createArmsAnimator(), input);
    expect([top(without.left), top(without.right), without.torch]).toEqual([bare, bare, false]);
    const lit = hold(createArmsAnimator(), { ...input, torchOn: true });
    expect([top(lit.left), top(lit.right), lit.torch]).toEqual([bare, torch, true]);
  });

  it('eases between stances without the weights ever adding up to anything but one', () => {
    const animator = createArmsAnimator();
    hold(animator, {});
    for (let i = 0; i < 30; i++) {
      const frame = animator.update({ ...STILL, moving: true }, DT);
      expect(total(frame.left)).toBeCloseTo(1);
      if (i === 0) expect(frame.left.find((l) => l.clip === 'walk')!.weight).toBeLessThan(0.5);
    }
  });

  it('plays the landing once after a jump, then stands again', () => {
    const animator = createArmsAnimator();
    hold(animator, { grounded: false }, 0.5);
    expect(top(hold(animator, {}, 0.25).left)).toBe('land');
    expect(top(hold(animator, {}, 1).left)).toBe('idle');
  });

  it('swings once for two footfalls', () => {
    const animator = createArmsAnimator();
    const at = (phase: number, footfall: boolean) =>
      animator.update({ ...STILL, moving: true, phase, footfall }, DT).left[0].time;
    expect(at(0.5, false)).toBeCloseTo(CLIP_SECONDS.walk / 4);
    expect(at(0, true)).toBeCloseTo(CLIP_SECONDS.walk / 2);
    expect(at(0, true)).toBeCloseTo(0);
  });

  it('reaches with the free hand: right when empty, left when holding the torch', () => {
    for (const torchOn of [false, true]) {
      const animator = createArmsAnimator();
      hold(animator, { torchOn });
      animator.play('interact');
      const frame = hold(animator, { torchOn }, 0.25);
      expect(top(torchOn ? frame.left : frame.right)).toBe('interact');
      expect(top(torchOn ? frame.right : frame.left)).toBe(torchOn ? 'torch' : 'idle');
      const after = hold(animator, { torchOn }, 1);
      expect([...after.left, ...after.right].some((l) => l.clip === 'interact')).toBe(false);
    }
  });

  it('does not restart a swing that is under way', () => {
    const animator = createArmsAnimator();
    hold(animator, {});
    expect(animator.play('attack')).toBe(true);
    hold(animator, {}, 0.2);
    expect(animator.play('attack')).toBe(false);
    hold(animator, {}, 0.5);
    expect(animator.play('attack')).toBe(true);
  });

  it('flinches with both arms, keeping hold of the torch', () => {
    const animator = createArmsAnimator();
    hold(animator, { torchOn: true });
    animator.play('damage');
    const frame = hold(animator, { torchOn: true }, 0.2);
    expect([top(frame.left), top(frame.right), frame.torch]).toEqual(['damage', 'torch_damage', true]);
  });

  it('keeps the torch in the hand while the thumb switches it off', () => {
    const animator = createArmsAnimator();
    hold(animator, { torchOn: true });
    animator.play('torch-click');
    expect(hold(animator, {}, 0.1).torch).toBe(true);
    expect(hold(animator, {}, 1).torch).toBe(false);
  });
});

describe('armsActionFor', () => {
  it('reads taking, switching and everything else from what the story did', () => {
    expect(armsActionFor({ events: ['torch-on'], gained: 'flashlight' })).toBe('pickup');
    expect(armsActionFor({ events: ['torch-off'] })).toBe('torch-click');
    expect(armsActionFor({ events: [] })).toBe('interact');
  });
});

describe('crouching', () => {
  it('lowers the eye smoothly, the same at any frame rate, and comes back up', () => {
    const run = (fps: number) => {
      let c = 0;
      for (let i = 0; i < fps / 2; i++) c = crouchAmount(c, true, 12, 1 / fps);
      return c;
    };
    expect(run(30)).toBeCloseTo(run(120), 8);
    expect(run(60)).toBeGreaterThan(0.99);
    expect(crouchAmount(1, false, 12, 1)).toBeCloseTo(0);
    expect(eyeAt(0, 1.65, 1.1)).toBeCloseTo(1.65);
    expect(eyeAt(1, 1.65, 1.1)).toBeCloseTo(1.1);
  });
});

describe('sway', () => {
  const rest: SwayInput = { yaw: 0, pitch: 0, vy: 0, grounded: true };
  const run = (sway: ReturnType<typeof createSway>, input: (t: number) => Partial<SwayInput>, seconds: number, fps = 60) => {
    let out = sway.update(rest, 1 / fps);
    for (let i = 1; i <= seconds * fps; i++) out = sway.update({ ...rest, ...input(i / fps) }, 1 / fps);
    return out;
  };

  it('stays put when nothing moves', () => {
    expect(run(createSway(), () => ({}), 1)).toEqual({ pitch: 0, yaw: 0, lift: 0 });
  });

  it('trails a turn, within a limit, and comes back', () => {
    const sway = createSway();
    const turning = run(sway, (t) => ({ yaw: t * 2 }), 0.5);
    expect(turning.yaw).toBeLessThan(-0.015);
    expect(run(createSway(), (t) => ({ yaw: t * 50 }), 0.5).yaw).toBeGreaterThanOrEqual(-0.055);
    expect(run(sway, () => ({ yaw: 1 }), 1).yaw).toBeCloseTo(0, 3);
  });

  it('floats down as the body rises and dips on landing', () => {
    const sway = createSway();
    expect(run(sway, () => ({ grounded: false, vy: 3 }), 0.3).lift).toBeLessThan(-0.008);
    let lowest = 0;
    for (let i = 0; i < 60; i++) lowest = Math.min(lowest, sway.update(rest, 1 / 60).lift);
    expect(lowest).toBeLessThan(-0.002);
    expect(sway.update(rest, 1).lift).toBeCloseTo(0, 3);
  });

  it('does not lurch when the player is moved', () => {
    const sway = createSway();
    run(sway, () => ({}), 0.2);
    expect(sway.update({ ...rest, yaw: 3 }, 1 / 60).yaw).toBe(0);
  });
});

describe('flashlight against a wall', () => {
  const wall = { kind: 'box' as const, x: 0, z: -1, width: 4, depth: 0.2, rotation: 0 };

  it('starts at the lens in the open', () => {
    expect(reachOf({ x: 0, z: 0 }, { x: 0.1, z: -0.5 }, [wall])).toBe(1);
  });

  // The wall's near face is at z = -0.9.
  const startFrom = (z: number) => z + (-1.2 - z) * reachOf({ x: 0, z }, { x: 0, z: -1.2 }, [wall]);

  it('stays clear of a wall the torch reaches through', () => {
    expect(startFrom(-0.1)).toBeCloseTo(-0.55, 2);
  });

  it('goes all the way back when the player is closer to the wall than that', () => {
    expect(startFrom(-0.6)).toBe(-0.6);
  });
});

const MODEL = 'public/assets/characters/mehdi-arms.glb';

describe('arms model', () => {
  const json = () => {
    const bytes = readFileSync(MODEL);
    return JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString()) as {
      meshes: { primitives: { indices: number }[] }[];
      accessors: { count: number; max?: number[] }[];
      animations: { name: string; samplers: { input: number }[] }[];
      nodes: { name: string }[];
    };
  };

  it('stays under 8,000 triangles, torch included', () => {
    const gltf = json();
    const triangles = gltf.meshes.flatMap((m) => m.primitives).reduce((n, p) => n + gltf.accessors[p.indices].count / 3, 0);
    expect(triangles).toBeLessThan(8000);
  });

  it('has the parts the game looks for', () => {
    const names = json().nodes.map((n) => n.name);
    for (const part of ['MehdiArms', 'Torch', 'TorchLens', 'TorchAim', 'handL', 'handR']) {
      expect(names.map((n) => n.replace('.', '')), part).toContain(part);
    }
  });

  it('holds every clip the animator asks for, at the length it expects', () => {
    const gltf = json();
    for (const [name, seconds] of Object.entries(CLIP_SECONDS)) {
      const clip = gltf.animations.find((a) => a.name === name);
      expect(clip, name).toBeDefined();
      const length = Math.max(...clip!.samplers.map((s) => gltf.accessors[s.input].max![0]));
      expect(length, name).toBeCloseTo(seconds, 2);
    }
  });
});
