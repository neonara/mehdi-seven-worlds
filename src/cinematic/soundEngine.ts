/**
 * Opens the audio for the cinematic: the page's one AudioContext, the game's own sound table and its approved list,
 * and the player's volume sliders. The sound itself is decided in sound.ts.
 */
import { createEngine } from '../core/audio/engine';
import { getAudioContext } from '../core/audio/context';
import { useVolumes } from '../core/audio/settings';
import { APPROVED_SOUNDS } from '../levels/level01/audio/approved';
import { SOUNDS } from '../levels/level01/audio/sounds';
import { createBedPlayer } from './bedPlayer';
import { SCRIPT, type Script } from './script';
import { createCinematicSound, LOOP_FADE, soundsNeeded, type CinematicSound } from './sound';

export interface CinematicAudio extends CinematicSound {
  /** Fades out, then frees the audio. */
  close(): void;
}

/** Null when the browser has no Web Audio: the opening then plays in silence, as the game does. */
export function openCinematicAudio(script: Script = SCRIPT): CinematicAudio | null {
  const context = getAudioContext();
  if (!context) return null;
  const engine = createEngine({
    context,
    sounds: SOUNDS,
    allows: (id) => APPROVED_SOUNDS.has(id),
  });
  engine.setVolumes(useVolumes.getState());
  const unsubscribe = useVolumes.subscribe((volumes) => engine.setVolumes(volumes));
  // The same test handle the game has: `?audiodebug` shows what is sounding.
  const query = new URLSearchParams(location.search);
  const debug = query.has('debug') || query.has('audiodebug');
  if (debug) {
    window.__audio = engine;
    // The village's own audio takes `__audio` over once it is built, under the opening; this one stays the opening's.
    window.__cinematicAudio = engine;
  }
  const needed = soundsNeeded(script, APPROVED_SOUNDS);
  if (needed.length) void engine.preload(needed);
  const sound = createCinematicSound(engine, script, APPROVED_SOUNDS);
  // The opening's own sound (the cinematic-only list), kept to its clock. The rain above is still the game's.
  const beds = script.beds?.length ? createBedPlayer({ context, script, baseUrl: import.meta.env.BASE_URL, meter: debug }) : null;
  if (beds) {
    beds.setVolumes(useVolumes.getState());
    void beds.preload();
    if (debug) window.__cinematicBeds = beds;
  }
  const unsubscribeBeds = beds ? useVolumes.subscribe((volumes) => beds.setVolumes(volumes)) : null;
  // Longest fade-out among the loops, so the engine is kept until the last one is quiet.
  const fadeOut = Math.max(LOOP_FADE, ...script.cues.map((c) => c.fade ?? 0));
  let closed = false;
  return {
    ...sound,
    step(time: number) {
      sound.step(time);
      beds?.step(time);
    },
    hold(on: boolean) {
      sound.hold(on);
      beds?.hold(on);
    },
    release() {
      sound.release();
      beds?.release();
    },
    close() {
      if (closed) return;
      closed = true;
      sound.release();
      beds?.release();
      unsubscribe();
      unsubscribeBeds?.();
      // The engine is kept just long enough for the fade-out to finish.
      window.setTimeout(
        () => {
          if (window.__audio === engine) delete window.__audio;
          if (window.__cinematicAudio === engine) delete window.__cinematicAudio;
          if (beds && window.__cinematicBeds === beds) delete window.__cinematicBeds;
          beds?.dispose();
          engine.dispose();
        },
        (fadeOut + 0.5) * 1000,
      );
    },
  };
}
