/**
 * Sound playback on the browser's Web Audio. No three.js or React.
 *
 * One-shots are fired with `play`. Loops are declared: `setLoops` takes the whole
 * set that should be sounding now, keyed by name, so a loop can never be doubled.
 * A sound that fails to load is reported once and the game carries on without it.
 */

export type Bus = 'ambience' | 'music' | 'effects' | 'voice';

export interface SoundFile {
  url: string;
  duration: number;
  /** Present on loops: the seamless stretch inside a padded file. */
  loopStart?: number;
  loopEnd?: number;
}

export interface SoundDef {
  bus: Bus;
  /** Level in the mix before the player's sliders. */
  volume: number;
  files: readonly SoundFile[];
  /** Heard from a place in the world: full volume within `ref` metres. */
  spatial?: { ref: number; rolloff: number; max: number };
  /** How many of this one-shot may overlap. */
  voices?: number;
  /** Random change of pitch and level per play, as a fraction. */
  vary?: number;
}

export interface Position {
  x: number;
  y: number;
  z: number;
}

export interface Shape {
  volume?: number;
  rate?: number;
  position?: Position;
  /** Low-pass cutoff in Hz: walls, roofs, distance. */
  lowpass?: number;
  highpass?: number;
}

export interface PlayOptions extends Shape {
  delay?: number;
  /** Menu feedback: sounds even while the game is paused. */
  ui?: boolean;
}

export interface LoopSpec extends Shape {
  id: string;
  /** Seconds to fade in, and out once no longer wanted. */
  fade?: number;
}

export interface Volumes {
  master: number;
  music: number;
  effects: number;
  ambience: number;
  muted: boolean;
}

interface Voice {
  id: string;
  def: SoundDef;
  file: SoundFile;
  buffer: AudioBuffer;
  loop: boolean;
  source: AudioBufferSourceNode | null;
  gain: GainNode;
  filters: BiquadFilterNode[];
  panner: PannerNode | null;
  shape: Required<Pick<Shape, 'volume' | 'rate'>> & Shape;
  /** Context time at which `offset` is (or will be) heard. */
  startAt: number;
  offset: number;
  ui: boolean;
  fade: number;
  /** Stopped by the game pause, to carry on from `offset`. */
  held: boolean;
}

/** Game effects and speech stop where they are while paused; rain and music carry on. */
const FROZEN: ReadonlySet<Bus> = new Set<Bus>(['effects', 'voice']);
const PAUSED_LEVEL = 0.45;
const MAX_ONE_SHOTS = 20;
/** A one-shot that takes longer than this to load is skipped: it would be late. */
const LATE = 0.3;
const OPEN = 20_000;

export interface EngineOptions {
  context: AudioContext;
  sounds: Readonly<Record<string, SoundDef>>;
  destination?: AudioNode;
  fetchData?: (url: string) => Promise<ArrayBuffer>;
  random?: () => number;
  warn?: (message: string) => void;
  /** A sound it says no to is never fetched or played. */
  allows?: (id: string) => boolean;
}

async function fetchBytes(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status}`);
  return response.arrayBuffer();
}

export function createEngine({
  context,
  sounds,
  destination = context.destination,
  fetchData = fetchBytes,
  random = Math.random,
  warn = console.warn,
  allows = () => true,
}: EngineOptions) {
  // A safety limiter, so many sounds at once cannot clip.
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -4;
  limiter.knee.value = 0;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.2;
  limiter.connect(destination);
  const master = context.createGain();
  master.connect(limiter);

  const makeBus = () => {
    const user = context.createGain();
    const duck = context.createGain();
    const hold = context.createGain();
    user.connect(duck).connect(hold).connect(master);
    return { user, duck, hold };
  };
  const buses: Record<Bus, ReturnType<typeof makeBus>> = {
    ambience: makeBus(),
    music: makeBus(),
    effects: makeBus(),
    voice: makeBus(),
  };

  const buffers = new Map<string, AudioBuffer>();
  const loading = new Map<string, Promise<void>>();
  const failed = new Set<string>();
  const voices = new Set<Voice>();
  const loops = new Map<string, Voice>();
  const lastVariant = new Map<string, number>();
  /** Bumped by stopAll, so a sound that finishes loading afterwards stays silent. */
  let generation = 0;
  let paused = false;

  const ramp = (param: AudioParam, value: number, seconds: number) => {
    param.cancelScheduledValues(context.currentTime);
    param.setTargetAtTime(value, context.currentTime, Math.max(seconds, 0.02) / 4);
  };

  const loadFile = (file: SoundFile) => {
    if (buffers.has(file.url) || failed.has(file.url)) return Promise.resolve();
    let job = loading.get(file.url);
    if (!job) {
      job = fetchData(file.url)
        .then((data) => context.decodeAudioData(data))
        .then((buffer) => void buffers.set(file.url, buffer))
        .catch((error: unknown) => {
          failed.add(file.url);
          warn(`Sound not loaded: ${file.url} (${error instanceof Error ? error.message : String(error)})`);
        })
        .finally(() => loading.delete(file.url));
      loading.set(file.url, job);
    }
    return job;
  };

  const load = (id: string) => Promise.all(((allows(id) && sounds[id]?.files) || []).map(loadFile)).then(() => {});

  function release(voice: Voice) {
    voices.delete(voice);
    voice.gain.disconnect();
    voice.panner?.disconnect();
    for (const filter of voice.filters) filter.disconnect();
  }

  function detach(voice: Voice, stopAt?: number) {
    const source = voice.source;
    if (!source) return;
    voice.source = null;
    source.onended = () => source.disconnect();
    source.stop(stopAt);
  }

  function start(voice: Voice) {
    const source = context.createBufferSource();
    source.buffer = voice.buffer;
    source.loop = voice.loop;
    if (voice.loop) {
      source.loopStart = voice.file.loopStart!;
      source.loopEnd = voice.file.loopEnd!;
    }
    source.playbackRate.value = voice.shape.rate;
    source.connect(voice.filters[0] ?? voice.gain);
    source.onended = () => {
      source.disconnect();
      if (voice.source !== source) return;
      voice.source = null;
      release(voice);
    };
    voice.source = source;
    source.start(voice.startAt, (voice.loop ? voice.file.loopStart! : 0) + voice.offset);
  }

  function place(panner: PannerNode, p: Position) {
    if (panner.positionX) {
      panner.positionX.value = p.x;
      panner.positionY.value = p.y;
      panner.positionZ.value = p.z;
    } else panner.setPosition(p.x, p.y, p.z);
  }

  function makeVoice(id: string, file: SoundFile, shape: Voice['shape'], fade: number, delay: number, ui: boolean) {
    const def = sounds[id];
    const gain = context.createGain();
    let tail: AudioNode = gain;
    let panner: PannerNode | null = null;
    if (def.spatial && shape.position) {
      panner = context.createPanner();
      panner.panningModel = 'equalpower';
      panner.distanceModel = 'inverse';
      panner.refDistance = def.spatial.ref;
      panner.rolloffFactor = def.spatial.rolloff;
      panner.maxDistance = def.spatial.max;
      place(panner, shape.position);
      gain.connect(panner);
      tail = panner;
    }
    tail.connect(buses[def.bus].user);

    const filters: BiquadFilterNode[] = [];
    for (const [type, cutoff] of [['lowpass', shape.lowpass], ['highpass', shape.highpass]] as const) {
      if (cutoff === undefined) continue;
      const filter = context.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = cutoff;
      filters.push(filter);
    }
    filters.forEach((filter, i) => filter.connect(filters[i + 1] ?? gain));

    const voice: Voice = {
      id,
      def,
      file,
      buffer: buffers.get(file.url)!,
      loop: file.loopEnd !== undefined,
      source: null,
      gain,
      filters,
      panner,
      shape,
      startAt: context.currentTime + delay,
      offset: 0,
      ui,
      fade,
      held: false,
    };
    const level = def.volume * shape.volume;
    gain.gain.value = fade ? 0 : level;
    if (fade) ramp(gain.gain, level, fade);
    voices.add(voice);
    return voice;
  }

  function stopVoice(voice: Voice, fade: number) {
    if (!voice.source || !fade) {
      detach(voice);
      release(voice);
      return;
    }
    const source = voice.source;
    ramp(voice.gain.gain, 0, fade);
    source.stop(context.currentTime + fade);
    source.onended = () => {
      source.disconnect();
      release(voice);
    };
    voice.source = null;
  }

  function pick(id: string) {
    const { files } = sounds[id];
    const usable = files.map((_, i) => i).filter((i) => buffers.has(files[i].url));
    if (!usable.length) return null;
    const fresh = usable.length > 1 ? usable.filter((i) => i !== lastVariant.get(id)) : usable;
    const index = fresh[Math.floor(random() * fresh.length)];
    lastVariant.set(id, index);
    return files[index];
  }

  function fire(id: string, options: PlayOptions) {
    if (paused && !options.ui && FROZEN.has(sounds[id].bus)) return false;
    const file = pick(id);
    if (!file) return false;
    const def = sounds[id];
    const oneShots = [...voices].filter((v) => !v.loop && v.source);
    if (oneShots.length >= MAX_ONE_SHOTS) return false;
    const same = oneShots.filter((v) => v.id === id);
    if (same.length >= (def.voices ?? 3)) stopVoice(same[0], 0.05);

    const vary = () => 1 + (random() * 2 - 1) * (def.vary ?? 0);
    const shape = { ...options, volume: (options.volume ?? 1) * vary(), rate: (options.rate ?? 1) * vary() };
    start(makeVoice(id, file, shape, 0, options.delay ?? 0, !!options.ui));
    return true;
  }

  function play(id: string, options: PlayOptions = {}) {
    if (!sounds[id]) return warn(`Unknown sound: ${id}`);
    if (!allows(id)) return;
    if (sounds[id].files.some((f) => buffers.has(f.url))) return void fire(id, options);
    const asked = context.currentTime;
    const at = generation;
    void load(id).then(() => {
      if (at === generation && context.currentTime - asked <= LATE) fire(id, options);
    });
  }

  function update(voice: Voice, spec: LoopSpec) {
    const volume = spec.volume ?? 1;
    const rate = spec.rate ?? 1;
    if (Math.abs(volume - voice.shape.volume) > 0.01) {
      voice.shape.volume = volume;
      ramp(voice.gain.gain, voice.def.volume * volume, 0.4);
    }
    if (Math.abs(rate - voice.shape.rate) > 0.01) {
      voice.shape.rate = rate;
      if (voice.source) voice.source.playbackRate.value = rate;
    }
    if (voice.panner && spec.position) place(voice.panner, spec.position);
    const lowpass = voice.filters.find((f) => f.type === 'lowpass');
    if (lowpass && spec.lowpass !== undefined && Math.abs(spec.lowpass - (voice.shape.lowpass ?? OPEN)) > 20) {
      voice.shape.lowpass = spec.lowpass;
      ramp(lowpass.frequency, spec.lowpass, 0.5);
    }
  }

  function setLoops(wanted: Readonly<Record<string, LoopSpec>>) {
    for (const [key, voice] of loops) {
      if (wanted[key]?.id === voice.id) continue;
      loops.delete(key);
      stopVoice(voice, voice.fade);
    }
    for (const [key, spec] of Object.entries(wanted)) {
      const existing = loops.get(key);
      if (existing) {
        // A piece that has played to its end stays here, so it does not start over.
        if (voices.has(existing)) update(existing, spec);
        continue;
      }
      const def = sounds[spec.id];
      if (!def || !allows(spec.id)) continue;
      const file = def.files[0];
      if (!buffers.has(file.url)) {
        void load(spec.id);
        continue;
      }
      if (paused && FROZEN.has(def.bus)) continue;
      const shape = { ...spec, volume: spec.volume ?? 1, rate: spec.rate ?? 1 };
      const voice = makeVoice(spec.id, file, shape, spec.fade ?? 1, 0, false);
      loops.set(key, voice);
      start(voice);
    }
  }

  function pause() {
    if (paused) return;
    paused = true;
    const now = context.currentTime;
    for (const voice of voices) {
      if (!voice.source || voice.ui || !FROZEN.has(voice.def.bus)) continue;
      const elapsed = (now - voice.startAt) * voice.shape.rate;
      if (elapsed > 0) {
        let offset = voice.offset + elapsed;
        if (voice.loop) offset %= voice.file.loopEnd! - voice.file.loopStart!;
        voice.offset = offset;
        voice.startAt = now;
      }
      // Kept as the time still to wait, if it had not started yet.
      voice.startAt = Math.max(0, voice.startAt - now);
      voice.held = true;
      // A cut in mid-wave clicks, so it is faded out over a few milliseconds.
      ramp(voice.gain.gain, 0, 0.02);
      detach(voice, now + 0.03);
    }
    ramp(buses.ambience.hold.gain, PAUSED_LEVEL, 0.3);
    ramp(buses.music.hold.gain, PAUSED_LEVEL, 0.3);
  }

  function resume() {
    if (!paused) return;
    paused = false;
    for (const voice of voices) {
      if (!voice.held) continue;
      voice.held = false;
      if (!voice.loop && voice.offset >= voice.buffer.duration) {
        release(voice);
        continue;
      }
      voice.startAt += context.currentTime;
      ramp(voice.gain.gain, voice.def.volume * voice.shape.volume, 0.02);
      start(voice);
    }
    ramp(buses.ambience.hold.gain, 1, 0.3);
    ramp(buses.music.hold.gain, 1, 0.3);
  }

  function stopAll(fade = 0) {
    generation++;
    const wasPaused = paused;
    for (const voice of [...voices]) stopVoice(voice, wasPaused && FROZEN.has(voice.def.bus) ? 0 : fade);
    loops.clear();
    paused = false;
    for (const bus of Object.values(buses)) {
      ramp(bus.hold.gain, 1, 0.05);
      ramp(bus.duck.gain, 1, 0.05);
    }
  }

  return {
    context,
    output: limiter as AudioNode,
    load,
    preload: (ids: readonly string[]) => Promise.all(ids.map(load)).then(() => {}),
    play,
    setLoops,
    pause,
    resume,
    stopAll,
    /** Stops one-shots of a sound, such as a line of speech that was skipped. */
    stop(id: string, fade = 0.1) {
      for (const voice of [...voices]) if (voice.id === id && !voice.loop) stopVoice(voice, fade);
    },
    setVolumes({ master: overall, music, effects, ambience, muted }: Volumes) {
      ramp(master.gain, muted ? 0 : overall, 0.1);
      ramp(buses.music.user.gain, music, 0.1);
      ramp(buses.effects.user.gain, effects, 0.1);
      ramp(buses.ambience.user.gain, ambience, 0.1);
    },
    /** Lowers everything behind speech. */
    duck(speaking: boolean) {
      ramp(buses.ambience.duck.gain, speaking ? 0.5 : 1, speaking ? 0.3 : 1.2);
      ramp(buses.music.duck.gain, speaking ? 0.45 : 1, speaking ? 0.3 : 1.2);
      ramp(buses.effects.duck.gain, speaking ? 0.75 : 1, speaking ? 0.2 : 0.6);
    },
    stats() {
      return {
        state: context.state,
        paused,
        loaded: buffers.size,
        failed: [...failed],
        voices: voices.size,
        playing: [...voices].filter((v) => v.source).map((v) => v.id),
        loops: Object.fromEntries([...loops].map(([key, v]) => [key, v.id])),
      };
    },
    dispose() {
      stopAll();
      master.disconnect();
      limiter.disconnect();
      buffers.clear();
    },
  };
}

export type Engine = ReturnType<typeof createEngine>;
