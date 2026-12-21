/**
 * Plays the opening's own sound parts (beds.ts) on the page's AudioContext, kept to the opening's clock.
 *
 * It is separate from the game's audio engine on purpose: the engine only plays what the game's approved list allows, and
 * that list is shared with the village. The cinematic-only list (cinematicSounds.ts) is played here and nowhere else.
 * The rain is not here; it stays the game's own `amb.rain`, played by the engine (see soundEngine.ts).
 *
 * Rules it keeps:
 *   - Each part follows the clock: joined part-way (`?from=`), it starts at the right second; if the clock and the audio
 *     drift apart by more than DRIFT it restarts at the right second.
 *   - When the clock stops (paused, hidden, waiting for the village), the parts stop, and start again at the right second
 *     when it moves.
 *   - Skipping fades the parts out; the page's volume sliders (master and ambience, and mute) set the level.
 *   - A part that fails to load is reported once and the opening carries on without it.
 */
import { bedsAt, type Bed } from './beds';
import { CINEMATIC_SOUNDS } from './cinematicSounds';
import type { Script } from './script';

/** Seconds the audio may drift from the clock before a part is restarted. */
export const DRIFT = 0.25;
/** Seconds without a step, with the clock not held, after which the clock is taken to be waiting and the parts stop. */
export const STALE = 0.35;
const FADE_STOP = 0.06;
const FADE_SKIP = 0.6;
const FADE_IN = 0.01;

interface Volumes {
  master: number;
  ambience: number;
  muted: boolean;
}

export interface BedPlayerOptions {
  context: AudioContext;
  script: Script;
  /** Prefixed to each file's url. */
  baseUrl?: string;
  fetchData?: (url: string) => Promise<ArrayBuffer>;
  warn?: (message: string) => void;
  destination?: AudioNode;
  /** Adds a level meter, for the tests. */
  meter?: boolean;
}

interface Playing {
  bed: Bed;
  source: AudioBufferSourceNode;
  gain: GainNode;
  /** Context time at which `offset` was (or is) heard. */
  startedAt: number;
  offset: number;
}

async function fetchBytes(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status}`);
  return response.arrayBuffer();
}

export function createBedPlayer({ context, script, baseUrl = '', fetchData = fetchBytes, warn = console.warn, destination, meter }: BedPlayerOptions) {
  const beds = script.beds ?? [];
  const out = context.createGain();
  out.connect(destination ?? context.destination);
  const analyser = meter ? context.createAnalyser() : null;
  if (analyser) {
    analyser.fftSize = 2048;
    out.connect(analyser);
  }
  const buffers = new Map<string, AudioBuffer>();
  const failed = new Set<string>();
  const playing = new Map<string, Playing>();
  let paused = false;
  let released = false;
  let lastStep: number | null = null;

  const heardAt = (p: Playing, now: number) => p.offset + Math.max(0, now - p.startedAt);

  function stop(id: string, fade: number) {
    const p = playing.get(id);
    if (!p) return;
    playing.delete(id);
    const now = context.currentTime;
    p.gain.gain.cancelScheduledValues(now);
    p.gain.gain.setValueAtTime(p.gain.gain.value, now);
    p.gain.gain.linearRampToValueAtTime(0, now + fade);
    p.source.stop(now + fade + 0.02);
    p.source.onended = () => {
      p.source.disconnect();
      p.gain.disconnect();
    };
  }
  const stopAll = (fade: number) => {
    for (const id of [...playing.keys()]) stop(id, fade);
  };

  function start(bed: Bed, offset: number) {
    const buffer = buffers.get(CINEMATIC_SOUNDS[bed.sound].url);
    if (!buffer) return;
    const now = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = buffer;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(1, now + FADE_IN);
    source.connect(gain).connect(out);
    source.start(now, offset);
    playing.set(bed.id, { bed, source, gain, startedAt: now, offset });
  }

  return {
    /** Fetches and decodes every part, so none is late. */
    async preload() {
      await Promise.all(
        [...new Set(beds.map((b) => CINEMATIC_SOUNDS[b.sound].url))].map(async (url) => {
          try {
            buffers.set(url, await context.decodeAudioData(await fetchData(baseUrl + url)));
          } catch (error) {
            failed.add(url);
            warn(`The opening's sound ${url} could not be loaded; it plays without it. ${String(error)}`);
          }
        }),
      );
    },
    /** The player's volume sliders. */
    setVolumes({ master, ambience, muted }: Volumes) {
      const now = context.currentTime;
      out.gain.cancelScheduledValues(now);
      out.gain.setTargetAtTime(muted ? 0 : master * ambience, now, 0.04);
    },
    /** Once per played frame, with the opening's clock. */
    step(t: number) {
      if (released || paused) return;
      const now = context.currentTime;
      lastStep = now;
      const due = context.state === 'running' ? bedsAt(beds, t) : [];
      for (const [id, p] of [...playing]) {
        const d = due.find((x) => x.bed.id === id);
        if (!d || Math.abs(heardAt(p, now) - d.offset) > DRIFT) stop(id, FADE_STOP);
      }
      for (const d of due) if (!playing.has(d.bed.id)) start(d.bed, d.offset);
    },
    /**
     * Once per frame, whether or not the clock moved. Quiet while paused or held; and quiet while the clock is waiting
     * (no step for a moment), such as at the end, holding for the village.
     */
    hold(on: boolean) {
      if (released) return;
      if (on !== paused) {
        paused = on;
        if (on) stopAll(FADE_STOP);
      }
      if (!on && lastStep !== null && playing.size && context.currentTime - lastStep > STALE) stopAll(FADE_STOP);
    },
    /** Skipped or over: the parts fade out. */
    release() {
      if (released) return;
      released = true;
      stopAll(FADE_SKIP);
    },
    dispose() {
      released = true;
      stopAll(0.02);
      out.disconnect();
    },
    /** For the tests: what is sounding, and how far into each file. */
    active() {
      const now = context.currentTime;
      return [...playing.values()].map((p) => ({ id: p.bed.id, sound: p.bed.sound, offset: heardAt(p, now) }));
    },
    status() {
      return { loaded: buffers.size, failed: [...failed], state: context.state };
    },
    /** For the tests: the level now at the output, as an RMS in 0..1. Zero without `meter`. */
    level() {
      if (!analyser) return 0;
      const data = new Float32Array(analyser.fftSize);
      analyser.getFloatTimeDomainData(data);
      return Math.sqrt(data.reduce((s, v) => s + v * v, 0) / data.length);
    },
  };
}

export type BedPlayer = ReturnType<typeof createBedPlayer>;
