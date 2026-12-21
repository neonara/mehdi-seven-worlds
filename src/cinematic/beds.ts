/**
 * Which of the opening's own sound parts ("beds") should be sounding at a moment on its clock, and how far into each.
 * Pure. A bed is a file of the cinematic-only list (cinematicSounds.ts) that starts at `at` on the opening's clock and plays
 * once, to its end.
 */
import { CINEMATIC_SOUNDS, type CinematicSoundId } from './cinematicSounds';

export interface Bed {
  id: string;
  sound: CinematicSoundId;
  /** Seconds on the opening's clock at which the file's first sample is heard. */
  at: number;
}

/** Where a bed ends on the opening's clock. */
export const bedEnd = (bed: Bed) => bed.at + CINEMATIC_SOUNDS[bed.sound].duration;

export interface BedDue {
  bed: Bed;
  /** Seconds into the file that `t` falls at. */
  offset: number;
}

/** Beds that should be sounding at `t`. A bed in its last 50 ms is left to finish rather than started. */
export function bedsAt(beds: readonly Bed[] | undefined, t: number): BedDue[] {
  const due: BedDue[] = [];
  for (const bed of beds ?? []) {
    const end = bedEnd(bed);
    if (t >= bed.at && t < end - 0.05) due.push({ bed, offset: t - bed.at });
  }
  return due;
}
