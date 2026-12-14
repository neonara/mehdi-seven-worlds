/**
 * Which first-person arm clips play, and how strongly, from what the player is
 * doing. No three.js or React: the view reads the result each frame.
 *
 * Each arm is chosen on its own, so the torch can stay up in the right hand while
 * the left walks or picks something up.
 */

/** Lengths in seconds, as keyed in scripts/assets/mehdi/build_arms.py (frames at 30 a second). */
export const CLIP_SECONDS = {
  idle: 3,
  walk: 1,
  run: 20 / 30,
  jump: 0.4,
  land: 14 / 30,
  crouch: 3,
  crouch_walk: 1.2,
  torch: 3,
  torch_walk: 1,
  torch_run: 20 / 30,
  torch_click: 10 / 30,
  interact: 16 / 30,
  pickup: 22 / 30,
  attack: 0.5,
  torch_attack: 16 / 30,
  damage: 0.6,
  torch_damage: 16 / 30,
} as const;

export type ClipName = keyof typeof CLIP_SECONDS;
export type Side = 'left' | 'right';

/** Things that happen once. */
export type ArmsAction = 'interact' | 'pickup' | 'torch-click' | 'attack' | 'damage';

export interface ArmsInput {
  moving: boolean;
  running: boolean;
  /** 0 to 1 between footfalls, and whether one happened on this frame. */
  phase: number;
  footfall: boolean;
  grounded: boolean;
  crouched: boolean;
  /** The flashlight is owned and switched on. */
  torchOn: boolean;
}

export interface Layer {
  clip: ClipName;
  /** Seconds into the clip. */
  time: number;
  weight: number;
}

export interface ArmsFrame {
  left: Layer[];
  right: Layer[];
  /** Whether the flashlight is in the right hand. */
  torch: boolean;
}

/** How quickly one stance gives way to another, per second. */
const BLEND = 12;
/** A one-off action eases in and out over these. */
const EASE_IN = 0.08;
const EASE_OUT = 0.14;
/** These share a stride, so their place in it comes from the feet. */
const IN_STEP: readonly ClipName[] = ['walk', 'run', 'crouch_walk', 'torch_walk', 'torch_run'];

export function createArmsAnimator() {
  const stance: Record<Side, Map<ClipName, number>> = { left: new Map(), right: new Map() };
  const oneShot: Record<Side, { clip: ClipName; time: number } | null> = { left: null, right: null };
  let clock = 0;
  let steps = 0;
  let stride = 0;
  let airTime = 0;
  let sinceLanding: number = CLIP_SECONDS.land;
  let wasGrounded = true;
  let torchOn = false;

  const baseClip = (side: Side, input: ArmsInput): ClipName => {
    const torch = input.torchOn && side === 'right';
    if (torch) return !input.moving ? 'torch' : input.running ? 'torch_run' : 'torch_walk';
    if (!input.grounded) return 'jump';
    if (sinceLanding < CLIP_SECONDS.land) return 'land';
    if (input.crouched) return input.moving ? 'crouch_walk' : 'crouch';
    if (input.moving) return input.running ? 'run' : 'walk';
    return 'idle';
  };

  const timeIn = (clip: ClipName) => {
    const length = CLIP_SECONDS[clip];
    if (clip === 'jump') return Math.min(airTime, length);
    if (clip === 'land') return Math.min(sinceLanding, length);
    // Two footfalls to one swing of the arms.
    if (IN_STEP.includes(clip)) return (((steps % 2) + stride) / 2) * length;
    return clock % length;
  };

  return {
    /** Starts a one-off action. Returns false when it cannot start now. */
    play(action: ArmsAction): boolean {
      const start = (side: Side, clip: ClipName) => (oneShot[side] = { clip, time: 0 });
      // The free hand does the reaching.
      const free: Side = torchOn ? 'left' : 'right';
      switch (action) {
        case 'interact':
        case 'pickup':
          start(free, action);
          return true;
        case 'torch-click':
          start('right', 'torch_click');
          return true;
        case 'attack':
          // One swing at a time.
          if (oneShot.right?.clip === 'attack' || oneShot.right?.clip === 'torch_attack') return false;
          start('right', torchOn ? 'torch_attack' : 'attack');
          return true;
        case 'damage':
          start('left', 'damage');
          start('right', torchOn ? 'torch_damage' : 'damage');
          return true;
      }
    },

    update(input: ArmsInput, dt: number): ArmsFrame {
      clock += dt;
      if (input.footfall) steps += 1;
      stride = input.phase;
      airTime = input.grounded ? 0 : airTime + dt;
      if (input.grounded && !wasGrounded) sinceLanding = 0;
      else sinceLanding = Math.min(CLIP_SECONDS.land, sinceLanding + dt);
      wasGrounded = input.grounded;
      torchOn = input.torchOn;

      const layers = (side: Side): Layer[] => {
        const target = baseClip(side, input);
        const weights = stance[side];
        if (!weights.size) weights.set(target, 1);
        const ease = 1 - Math.exp(-BLEND * dt);
        weights.set(target, weights.get(target) ?? 0);
        let total = 0;
        for (const [clip, weight] of weights) {
          const next = weight + ((clip === target ? 1 : 0) - weight) * ease;
          if (next < 0.005 && clip !== target) weights.delete(clip);
          else {
            weights.set(clip, next);
            total += next;
          }
        }

        const shot = oneShot[side];
        let over = 0;
        if (shot) {
          shot.time += dt;
          const length = CLIP_SECONDS[shot.clip];
          if (shot.time >= length) oneShot[side] = null;
          else over = Math.min(1, shot.time / EASE_IN, (length - shot.time) / EASE_OUT);
        }

        const out: Layer[] = [...weights].map(([clip, weight]) => ({
          clip,
          time: timeIn(clip),
          weight: total ? (weight / total) * (1 - over) : 0,
        }));
        if (shot && over > 0) out.push({ clip: shot.clip, time: shot.time, weight: over });
        return out;
      };

      const left = layers('left');
      const right = layers('right');
      // Stays in the hand while the thumb is still on the switch.
      return { left, right, torch: input.torchOn || oneShot.right?.clip === 'torch_click' };
    },
  };
}

export type ArmsAnimator = ReturnType<typeof createArmsAnimator>;
