/**
 * What the opening cinematic sounds like, decided from its script alone. Pure: it asks an engine to do things and
 * holds no audio itself, so it is tested with a fake one.
 *
 * Only a cue whose `sound` is chosen AND is in the game's approved list is ever heard (see `isAudible`); everything
 * else in the script stays silent. Music and ambience cues are loops that last from `at` to `until`; an effect cue is
 * a single sound at `at`.
 */
import type { LoopSpec, PlayOptions } from '../core/audio/engine';
import type { Cue, Script } from './script';
import { cuesBetween, isAudible } from './timeline';

/** Seconds a loop takes to come in, and to go out once its cue is over or the opening is left. */
export const LOOP_FADE = 3;

/** The part of the audio engine this needs. The game's real engine fits it. */
export interface SoundEngine {
  setLoops(wanted: Readonly<Record<string, LoopSpec>>): void;
  play(id: string, options?: PlayOptions): void;
  pause(): void;
  resume(): void;
}

const isLoop = (cue: Cue) => cue.kind === 'music' || cue.kind === 'ambience';

/** Every loop that should be sounding at `t`, by cue id. */
export function wantedLoops(script: Script, t: number, approved: ReadonlySet<string>): Record<string, LoopSpec> {
  const wanted: Record<string, LoopSpec> = {};
  for (const cue of script.cues) {
    if (!isLoop(cue) || !isAudible(cue, approved) || cue.until === undefined) continue;
    if (t >= cue.at && t < cue.until) wanted[cue.id] = { id: cue.sound!, fade: cue.fade ?? LOOP_FADE };
  }
  return wanted;
}

/** The single sounds that start in [from, to). */
export function oneShotsBetween(script: Script, from: number, to: number, approved: ReadonlySet<string>): Cue[] {
  return cuesBetween(script, from, to).filter((c) => c.kind === 'effect' && isAudible(c, approved));
}

/** Every sound the opening could play, so they can be fetched before they are needed. */
export function soundsNeeded(script: Script, approved: ReadonlySet<string>): string[] {
  return [...new Set(script.cues.filter((c) => c.kind !== 'silence' && isAudible(c, approved)).map((c) => c.sound!))];
}

export function createCinematicSound(engine: SoundEngine, script: Script, approved: ReadonlySet<string>) {
  /** Null until the first step, so a start part-way through (a review) does not fire what came before it. */
  let last: number | null = null;
  let held = false;
  let released = false;
  return {
    /** Call once per played frame with the cinematic's clock. Going back in time (a restart) starts over. */
    step(time: number) {
      if (released) return;
      const from = last === null ? time : time < last ? 0 : last;
      last = time;
      engine.setLoops(wantedLoops(script, time, approved));
      for (const cue of oneShotsBetween(script, from, time, approved)) engine.play(cue.sound!);
    },
    /** Silence while the opening is paused, or held still because the page is hidden or the phone upright. */
    hold(on: boolean) {
      if (on === held || released) return;
      held = on;
      if (on) engine.pause();
      else engine.resume();
    },
    /** The opening is over or skipped: let the loops fade out. After this it does nothing. */
    release() {
      if (released) return;
      released = true;
      if (held) engine.resume();
      engine.setLoops({});
    },
  };
}

export type CinematicSound = ReturnType<typeof createCinematicSound>;
