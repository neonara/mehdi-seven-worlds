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

/** The pipe's clips (scripts/assets/pipe/pipe_arms.py): in the model only with `?pipe`. */
export const PIPE_CLIP_SECONDS = {
  pipe_idle: 3,
  pipe_walk: 1,
  pipe_run: 20 / 30,
  pipe_light: 17 / 30,
  pipe_heavy: 27 / 30,
} as const;

/** World 2's: the storm lantern in the right hand, the paraffin can or the key fragment in the left (scripts/assets/lantern/carry.py). */
export const CARRY_CLIP_SECONDS = {
  carry_idle: 3,
  carry_walk: 1,
  carry_run: 20 / 30,
  carry_damage: 16 / 30,
  free_idle: 3,
  free_walk: 1,
  free_run: 20 / 30,
  piece_idle: 3,
  piece_walk: 1,
  piece_run: 20 / 30,
} as const;

export type ClipName = keyof typeof CLIP_SECONDS | keyof typeof PIPE_CLIP_SECONDS | keyof typeof CARRY_CLIP_SECONDS;
const SECONDS: Record<ClipName, number> = { ...CLIP_SECONDS, ...PIPE_CLIP_SECONDS, ...CARRY_CLIP_SECONDS };
export type Side = 'left' | 'right';

/** Things that happen once. */
export type ArmsAction = 'interact' | 'pickup' | 'torch-click' | 'attack' | 'damage' | 'pipe-light' | 'pipe-heavy' | 'pipe-cut' | 'pipe-pickup';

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
  /** The pipe is carried in the left hand. */
  pipe?: boolean;
  /** Which hands are full: a lantern in the right, a can in the left. */
  carry?: Record<Side, boolean>;
  /** What the left hand carries is the key fragment, held up by its stem. */
  piece?: boolean;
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
  /** Whether the pipe is in the left hand. */
  pipe: boolean;
  /** Whether what a hand carries is in it now: not while it reaches for something. */
  carry: Record<Side, boolean>;
}

/** How quickly one stance gives way to another, per second. */
const BLEND = 12;
/** A one-off action eases in and out over these. */
const EASE_IN = 0.08;
const EASE_OUT = 0.14;
/** These share a stride, so their place in it comes from the feet. */
const IN_STEP: readonly ClipName[] = ['walk', 'run', 'crouch_walk', 'torch_walk', 'torch_run', 'pipe_walk', 'pipe_run', 'carry_walk', 'carry_run', 'free_walk', 'free_run', 'piece_walk', 'piece_run'];
/** How far through picking something up the fingers have closed on it (build_arms.py). */
const CLOSED = 0.46;
/** While the left hand does one of these, the pipe is put out of the way. */
const NEEDS_THE_HAND: readonly ClipName[] = ['interact', 'pickup'];

export function createArmsAnimator() {
  const stance: Record<Side, Map<ClipName, number>> = { left: new Map(), right: new Map() };
  const oneShot: Record<Side, { clip: ClipName; time: number; cut?: number } | null> = { left: null, right: null };
  let clock = 0;
  let steps = 0;
  let stride = 0;
  let airTime = 0;
  let sinceLanding: number = CLIP_SECONDS.land;
  let wasGrounded = true;
  let torchOn = false;
  let carry: Record<Side, boolean> = { left: false, right: false };

  const baseClip = (side: Side, input: ArmsInput): ClipName => {
    const torch = input.torchOn && side === 'right';
    if (torch) return !input.moving ? 'torch' : input.running ? 'torch_run' : 'torch_walk';
    if (input.pipe && side === 'left') {
      return !input.moving || !input.grounded ? 'pipe_idle' : input.running ? 'pipe_run' : 'pipe_walk';
    }
    if (side === 'left' && input.carry?.left && input.piece) return !input.moving || !input.grounded ? 'piece_idle' : input.running ? 'piece_run' : 'piece_walk';
    if (input.carry?.[side]) return !input.moving || !input.grounded ? 'carry_idle' : input.running ? 'carry_run' : 'carry_walk';
    // Beside a lantern the empty hand stays low, out of its light.
    if (side === 'left' && input.carry?.right) return !input.moving || !input.grounded ? 'free_idle' : input.running ? 'free_run' : 'free_walk';
    if (!input.grounded) return 'jump';
    if (sinceLanding < CLIP_SECONDS.land) return 'land';
    if (input.crouched) return input.moving ? 'crouch_walk' : 'crouch';
    if (input.moving) return input.running ? 'run' : 'walk';
    return 'idle';
  };

  const timeIn = (clip: ClipName) => {
    const length = SECONDS[clip];
    if (clip === 'jump') return Math.min(airTime, length);
    if (clip === 'land') return Math.min(sinceLanding, length);
    // Two footfalls to one swing of the arms.
    if (IN_STEP.includes(clip)) return (((steps % 2) + stride) / 2) * length;
    return clock % length;
  };

  return {
    /** Starts a one-off action. Returns false when it cannot start now. */
    play(action: ArmsAction): boolean {
      const start = (side: Side, clip: ClipName): void => void (oneShot[side] = { clip, time: 0 });
      // The free hand does the reaching.
      const free: Side = torchOn || carry.right ? 'left' : 'right';
      switch (action) {
        case 'interact':
        case 'pickup':
          start(free, action);
          return true;
        case 'torch-click':
          start('right', 'torch_click');
          return true;
        // The rules say when a swing may start (core/combat/melee.ts).
        case 'pipe-light':
          start('left', 'pipe_light');
          return true;
        case 'pipe-heavy':
          start('left', 'pipe_heavy');
          return true;
        case 'pipe-cut': {
          const shot = oneShot.left;
          if (!shot?.clip.startsWith('pipe_')) return false;
          shot.cut ??= 0;
          return true;
        }
        // The left hand reaches for it, and it is in the hand when the hand comes back.
        case 'pipe-pickup':
          start('left', 'pickup');
          return true;
        case 'attack':
          // One swing at a time.
          if (oneShot.right?.clip === 'attack' || oneShot.right?.clip === 'torch_attack') return false;
          start('right', torchOn ? 'torch_attack' : 'attack');
          return true;
        case 'damage':
          start('left', carry.left ? 'carry_damage' : 'damage');
          start('right', torchOn ? 'torch_damage' : carry.right ? 'carry_damage' : 'damage');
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
      carry = input.carry ?? carry;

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
          // Knocked away, it stops where it is and fades out.
          if (shot.cut === undefined) shot.time += dt;
          else shot.cut += dt;
          const length = SECONDS[shot.clip];
          const left = 1 - (shot.cut ?? 0) / EASE_OUT;
          if (shot.time >= length || left <= 0) oneShot[side] = null;
          else over = Math.min(1, shot.time / EASE_IN, (length - shot.time) / EASE_OUT) * left;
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
      const busy = oneShot.left && NEEDS_THE_HAND.includes(oneShot.left.clip);
      const holds = (side: Side) => {
        const shot = oneShot[side];
        // Taking it: it is in the hand once the fingers have closed on it.
        return carry[side] && !(shot && (shot.clip === 'interact' || (shot.clip === 'pickup' && shot.time < CLOSED * SECONDS.pickup)));
      };
      return { left, right, carry: { left: holds('left'), right: holds('right') }, torch: input.torchOn || oneShot.right?.clip === 'torch_click', pipe: !!input.pipe && !busy };
    },
  };
}

export type ArmsAnimator = ReturnType<typeof createArmsAnimator>;
