import { describe, expect, it, vi } from 'vitest';
import { createEngine, type SoundDef } from '../../src/core/audio/engine';
import { DEFAULT_VOLUMES, parseVolumes } from '../../src/core/audio/settings';

/** Just enough of Web Audio to see what the engine asks of it. */
function fakeContext() {
  const sources: FakeSource[] = [];
  const param = (value = 0) => ({
    value,
    cancelScheduledValues() {},
    setTargetAtTime(v: number) {
      this.value = v;
    },
  });
  const node = () => ({
    connect<T>(to: T) {
      return to;
    },
    disconnect() {},
  });
  class FakeSource {
    buffer: { duration: number } | null = null;
    loop = false;
    loopStart = 0;
    loopEnd = 0;
    playbackRate = param(1);
    onended: (() => void) | null = null;
    started: [number, number] | null = null;
    stopped = false;
    connect = node().connect;
    disconnect() {}
    start(when = 0, offset = 0) {
      this.started = [when, offset];
    }
    stop() {
      this.stopped = true;
    }
  }
  const context = {
    currentTime: 0,
    state: 'running',
    destination: node(),
    createGain: () => ({ ...node(), gain: param(1) }),
    createBiquadFilter: () => ({ ...node(), type: 'lowpass', frequency: param() }),
    createPanner: () => ({ ...node(), positionX: param(), positionY: param(), positionZ: param() }),
    createDynamicsCompressor: () => ({ ...node(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }),
    createBufferSource: () => {
      const source = new FakeSource();
      sources.push(source);
      return source;
    },
    decodeAudioData: async () => ({ duration: 10 }),
  };
  const live = () => sources.filter((s) => s.started && !s.stopped);
  return { context, sources, live };
}

const loop = (url: string) => ({ url, duration: 8, loopStart: 0.25, loopEnd: 8.25 });
const shot = (url: string) => ({ url, duration: 1 });
const SOUNDS: Record<string, SoundDef> = {
  rain: { bus: 'ambience', volume: 1, files: [loop('rain')] },
  wind: { bus: 'ambience', volume: 1, files: [loop('wind')] },
  hum: { bus: 'effects', volume: 1, files: [loop('hum')] },
  step: { bus: 'effects', volume: 1, voices: 2, files: [shot('a'), shot('b'), shot('c')] },
  once: { bus: 'music', volume: 1, files: [shot('once')] },
  broken: { bus: 'effects', volume: 1, files: [shot('missing')] },
};

async function setup() {
  const fake = fakeContext();
  const warn = vi.fn();
  const engine = createEngine({
    context: fake.context as unknown as AudioContext,
    sounds: SOUNDS,
    warn,
    fetchData: async (url) => {
      if (url === 'missing') throw new Error('404');
      return new ArrayBuffer(1);
    },
  });
  await engine.preload(['rain', 'wind', 'hum', 'step', 'once']);
  return { ...fake, engine, warn };
}

describe('loops', () => {
  it('never doubles a loop, however often it is asked for', async () => {
    const { engine, sources } = await setup();
    for (let i = 0; i < 600; i++) engine.setLoops({ rain: { id: 'rain', volume: 0.5 } });
    expect(sources).toHaveLength(1);
    expect(sources[0].loop).toBe(true);
    expect([sources[0].loopStart, sources[0].loopEnd]).toEqual([0.25, 8.25]);
  });

  it('stops what is no longer wanted and swaps a changed sound', async () => {
    const { engine, sources, live } = await setup();
    engine.setLoops({ a: { id: 'rain' } });
    engine.setLoops({ a: { id: 'wind' } });
    expect(sources[0].stopped).toBe(true);
    expect(live()).toHaveLength(1);
    engine.setLoops({});
    expect(live()).toHaveLength(0);
  });

  it('does not start a finished piece again while it is still wanted', async () => {
    const { engine, sources } = await setup();
    engine.setLoops({ music: { id: 'once' } });
    sources[0].onended!();
    engine.setLoops({ music: { id: 'once' } });
    expect(sources).toHaveLength(1);
  });
});

describe('one-shots', () => {
  it('avoids playing the same variant twice running', async () => {
    const { engine, sources } = await setup();
    const used: unknown[] = [];
    for (let i = 0; i < 30; i++) {
      engine.play('step');
      used.push(sources.at(-1)!.buffer);
    }
    expect(used.every((buffer, i) => i === 0 || buffer !== used[i - 1])).toBe(true);
  });

  it('limits how many of one sound overlap', async () => {
    const { engine, live } = await setup();
    for (let i = 0; i < 10; i++) engine.play('step');
    expect(live().length).toBeLessThanOrEqual(2);
  });

  it('reports a missing file once and carries on', async () => {
    const { engine, warn, sources } = await setup();
    for (let i = 0; i < 3; i++) {
      engine.play('broken');
      await engine.load('broken');
    }
    expect(warn).toHaveBeenCalledTimes(1);
    expect(sources).toHaveLength(0);
    expect(engine.stats().failed).toEqual(['missing']);
  });
});

describe('pause and clean-up', () => {
  it('holds effects where they are and lets the rain go on', async () => {
    const { engine, context, sources, live } = await setup();
    engine.setLoops({ rain: { id: 'rain' }, hum: { id: 'hum' } });
    context.currentTime = 11;
    engine.pause();
    expect(live().map((s) => s.buffer)).toHaveLength(1);
    context.currentTime = 40;
    engine.resume();
    expect(live()).toHaveLength(2);
    // Eleven seconds into an eight second loop is three seconds round, however long the pause.
    expect(sources.at(-1)!.started).toEqual([40, 0.25 + 3]);
  });

  it('keeps the wait of a delayed sound across a pause', async () => {
    const { engine, context, sources } = await setup();
    engine.play('step', { delay: 5 });
    context.currentTime = 2;
    engine.pause();
    context.currentTime = 100;
    engine.resume();
    expect(sources.at(-1)!.started).toEqual([103, 0]);
  });

  it('lets menu sounds through while paused, and no others', async () => {
    const { engine, sources } = await setup();
    engine.pause();
    engine.play('step');
    expect(sources).toHaveLength(0);
    engine.play('step', { ui: true });
    expect(sources).toHaveLength(1);
  });

  it('leaves nothing behind after many restarts', async () => {
    const { engine, live } = await setup();
    for (let i = 0; i < 20; i++) {
      engine.setLoops({ rain: { id: 'rain' }, hum: { id: 'hum' } });
      engine.play('step');
      if (i % 2) engine.pause();
      engine.stopAll();
    }
    expect(live()).toHaveLength(0);
    expect(engine.stats().voices).toBe(0);
  });

  it('does not play a sound that arrives after a restart', async () => {
    const { engine, sources } = await setup();
    engine.play('broken');
    engine.stopAll();
    await engine.load('broken');
    expect(sources).toHaveLength(0);
  });
});

describe('volume settings', () => {
  it('keeps good saved values and replaces bad ones', () => {
    expect(parseVolumes('{"master":0.3,"music":7,"effects":"x","muted":true}')).toEqual({
      ...DEFAULT_VOLUMES,
      master: 0.3,
      muted: true,
    });
    expect(parseVolumes('not json')).toEqual(DEFAULT_VOLUMES);
    expect(parseVolumes(null)).toEqual(DEFAULT_VOLUMES);
  });
});

describe('sounds that are not approved', () => {
  it('are never fetched or played, by any route', async () => {
    const fake = fakeContext();
    const fetched: string[] = [];
    const warn = vi.fn();
    const engine = createEngine({
      context: fake.context as unknown as AudioContext,
      sounds: SOUNDS,
      warn,
      allows: (id) => id === 'rain',
      fetchData: async (url) => {
        fetched.push(url);
        return new ArrayBuffer(1);
      },
    });
    await engine.preload(Object.keys(SOUNDS));
    engine.play('step');
    engine.play('once');
    engine.setLoops({ rain: { id: 'rain' }, wind: { id: 'wind' }, music: { id: 'once' } });
    await Promise.resolve();
    expect(fetched).toEqual(['rain']);
    expect(fake.sources).toHaveLength(1);
    expect(warn).not.toHaveBeenCalled();
  });
});
