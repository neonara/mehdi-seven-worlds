/**
 * The tide: water level as a pure function of seconds played. One cycle is low, rising, high, falling; the level eases
 * between low and high so the water never jumps. No React or three.
 */
export interface TideSpec {
  /** Seconds spent in each phase, in order. */
  low: number;
  rising: number;
  high: number;
  falling: number;
  /** Water height, metres, at low and at high tide. */
  lowLevel: number;
  highLevel: number;
}

export type TidePhase = 'low' | 'rising' | 'high' | 'falling';

export const cycleSeconds = (s: TideSpec) => s.low + s.rising + s.high + s.falling;

export interface TideState {
  phase: TidePhase;
  /** 0..1 through the current phase. */
  progress: number;
  /** Seconds until the phase changes. */
  left: number;
  /** Water height in metres. */
  level: number;
  /** 0 at low water, 1 at high water. */
  fill: number;
}

const ease = (t: number) => (1 - Math.cos(Math.PI * t)) / 2;

export function tideAt(spec: TideSpec, seconds: number): TideState {
  const cycle = cycleSeconds(spec);
  let t = (((Number.isFinite(seconds) ? seconds : 0) % cycle) + cycle) % cycle;
  const phases: [TidePhase, number][] = [
    ['low', spec.low],
    ['rising', spec.rising],
    ['high', spec.high],
    ['falling', spec.falling],
  ];
  for (const [phase, length] of phases) {
    if (t < length || phase === 'falling') {
      const progress = length > 0 ? Math.min(1, t / length) : 1;
      const fill = phase === 'low' ? 0 : phase === 'high' ? 1 : phase === 'rising' ? ease(progress) : 1 - ease(progress);
      return {
        phase,
        progress,
        left: Math.max(0, length - t),
        level: spec.lowLevel + (spec.highLevel - spec.lowLevel) * fill,
        fill,
      };
    }
    t -= length;
  }
  throw new Error('unreachable');
}

export const waterLevel = (spec: TideSpec, seconds: number) => tideAt(spec, seconds).level;

/** Seconds until the water next stands at or below `level`: 0 when it already does. Searched in half-second steps over a cycle. */
export function untilBelow(spec: TideSpec, seconds: number, level: number): number {
  const cycle = cycleSeconds(spec);
  for (let t = 0; t <= cycle; t += 0.5) if (waterLevel(spec, seconds + t) <= level) return t;
  return cycle;
}

/** Seconds until the water next rises above `level`: 0 when it is already above. Infinity if it never does. */
export function untilAbove(spec: TideSpec, seconds: number, level: number): number {
  if (spec.highLevel <= level) return Infinity;
  const cycle = cycleSeconds(spec);
  for (let t = 0; t <= cycle; t += 0.5) if (waterLevel(spec, seconds + t) > level) return t;
  return Infinity;
}
