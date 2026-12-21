/**
 * The opening's own sound (approved by the owner on 20 December 2026 after listening to the preview mix): three parts played
 * from a cinematic-only list, kept to the opening's clock, with the game's own rain on top. The game's approved list, and
 * with it every sound in the village, must stay exactly as it was.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { describe, expect, it, vi } from 'vitest';
import { bedEnd, bedsAt } from '../../src/cinematic/beds';
import { createBedPlayer, DRIFT, STALE } from '../../src/cinematic/bedPlayer';
import { CINEMATIC_SOUND_IDS, CINEMATIC_SOUNDS } from '../../src/cinematic/cinematicSounds';
import { SCRIPT, SCRIPT_NOUR } from '../../src/cinematic/script';
import { wantedLoops } from '../../src/cinematic/sound';
import { APPROVED_SOUNDS } from '../../src/levels/level01/audio/approved';
import { MIX } from '../../src/levels/level01/audio/sounds';

// The game's approved list as it was before the opening got its own sound. Adding to the game's list is the owner's decision.
const GAME_APPROVED = [
  'step.cobble', 'step.stone', 'step.wood', 'step.mud', 'player.land', 'player.cloth', 'player.breath',
  'watcher.growl', 'watcher.step', 'watcher.breath', 'watcher.investigate', 'watcher.chase', 'watcher.attack',
  'watcher.stunned', 'watcher.hit', 'watcher.retreat', 'action.swing', 'action.impact', 'player.hurt', 'player.death',
  'gun.handgun.shot', 'gun.rifle.shot', 'gun.dry', 'gun.handgun.reload', 'gun.rifle.reload', 'bullet.impact',
  'prop.crate.break', 'prop.glass.break', 'prop.metal.hit',
  'bug.skitter', 'bug.attack', 'bug.hurt', 'bug.death', 'bug.large.step', 'bug.large.windup', 'bug.large.strike',
  'bug.large.hurt', 'bug.large.death',
  'amb.rain',
];

const ffprobe = spawnSync('ffprobe', ['-version']).status === 0;
const probeSeconds = (path: string) =>
  Number(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path], { encoding: 'utf8' }).stdout);

describe("the game's approved list", () => {
  it('is exactly what it was: nothing was added for the opening, so no new sound is on in World 1', () => {
    expect([...APPROVED_SOUNDS].sort()).toEqual([...GAME_APPROVED].sort());
    expect(APPROVED_SOUNDS.size).toBe(39);
    // The sounds the opening reuses as files stay muted in the village.
    for (const id of ['amb.wind', 'generator.run', 'generator.spark', 'torch.off', 'door.open', 'door.close']) {
      expect(APPROVED_SOUNDS.has(id), id).toBe(false);
    }
  });

  it("has no id in common with the opening's own list, and the village's sound table has none of the opening's ids", () => {
    for (const id of CINEMATIC_SOUND_IDS) {
      expect(APPROVED_SOUNDS.has(id), id).toBe(false);
      expect(id in MIX, id).toBe(false);
    }
  });
});

describe("the opening's own sound list", () => {
  it('is three files, each one that exists, is not empty and lives apart from the game\'s audio folder', () => {
    expect(Object.keys(CINEMATIC_SOUNDS)).toEqual(['opening.a', 'opening.b', 'opening.c']);
    for (const [id, f] of Object.entries(CINEMATIC_SOUNDS)) {
      expect(f.url, id).toMatch(/^assets\/cinematic-audio\/opening-[abc]\.mp3$/);
      expect(existsSync(`public/${f.url}`), f.url).toBe(true);
      expect(statSync(`public/${f.url}`).size, f.url).toBeGreaterThan(10_000);
    }
  });

  it.skipIf(!ffprobe)("states each file's real duration", () => {
    for (const [id, f] of Object.entries(CINEMATIC_SOUNDS)) expect(probeSeconds(`public/${f.url}`), id).toBeCloseTo(f.duration, 1);
  });

  it('is recorded in the asset provenance, with its sources and licence', () => {
    const text = readFileSync('public/assets/PROVENANCE.md', 'utf8');
    for (const f of Object.values(CINEMATIC_SOUNDS)) expect(text).toContain(`\`${f.url.replace('assets/', '')}\``);
    expect(text).toContain('tools/cinematic-sound-mix-1.mjs');
  });
});

describe('the beds in the revised opening', () => {
  const beds = SCRIPT_NOUR.beds!;

  it('are the three parts, in order, none overlapping and none past the end', () => {
    expect(beds.map((b) => [b.id, b.sound, b.at])).toEqual([
      ['bed.a', 'opening.a', 0],
      ['bed.b', 'opening.b', 55.3],
      ['bed.c', 'opening.c', 109.5],
    ]);
    for (let i = 0; i < beds.length; i++) {
      expect(bedEnd(beds[i])).toBeLessThanOrEqual(SCRIPT_NOUR.duration + 1e-9);
      if (i) expect(beds[i].at).toBeGreaterThanOrEqual(bedEnd(beds[i - 1]));
    }
  });

  it('leave true silence after Nour goes (to 55.3 s) and before the faint wind (to 109.5 s)', () => {
    const quiet = (a: number, b: number) => {
      for (let t = a; t < b; t += 0.05) expect(bedsAt(beds, t), `t=${t.toFixed(2)}`).toEqual([]);
    };
    quiet(52.31, 55.3);
    quiet(bedEnd(beds[1]) + 0.01, 109.5);
    // And the light goes at 52 s, the click is in part A, which has not ended yet.
    expect(bedsAt(beds, 52.0).map((d) => d.bed.id)).toEqual(['bed.a']);
    expect(SCRIPT_NOUR.pool.diesAt).toBe(52);
  });

  it('start at the right second when the opening is joined part-way', () => {
    expect(bedsAt(beds, 0)).toEqual([{ bed: beds[0], offset: 0 }]);
    expect(bedsAt(beds, 30)[0].offset).toBeCloseTo(30, 9);
    expect(bedsAt(beds, 60.3)).toEqual([{ bed: beds[1], offset: expect.closeTo(5, 9) }]);
    expect(bedsAt(beds, 110)[0]).toEqual({ bed: beds[2], offset: expect.closeTo(0.5, 9) });
    expect(bedsAt(beds, 121.49)).toEqual([]); // the last 50 ms are left to finish
    expect(bedsAt(beds, 130)).toEqual([]);
    expect(bedsAt(undefined, 10)).toEqual([]);
  });

  it('are in the revised opening only: the classic one has none', () => {
    expect(SCRIPT.beds).toBeUndefined();
    expect(bedsAt(SCRIPT.beds, 30)).toEqual([]);
  });
});

describe("the rain, which stays the game's own", () => {
  it('is the approved amb.rain in both openings, and the only cue with a sound', () => {
    for (const script of [SCRIPT, SCRIPT_NOUR]) {
      const heard = script.cues.filter((c) => c.sound !== null);
      expect(heard.map((c) => [c.id, c.sound])).toEqual([['cue.rain', 'amb.rain']]);
      expect(APPROVED_SOUNDS.has('amb.rain')).toBe(true);
    }
  });

  it('comes in from 1:53.5 over 5.5 s and carries on to the prompt in the revised opening; the classic one is as it was', () => {
    const rain = SCRIPT_NOUR.cues.find((c) => c.id === 'cue.rain')!;
    expect([rain.at, rain.until, rain.fade]).toEqual([113.5, Number.POSITIVE_INFINITY, 5.5]);
    const old = SCRIPT.cues.find((c) => c.id === 'cue.rain')!;
    expect([old.at, old.until, old.fade]).toEqual([115, 123, undefined]);
    expect(wantedLoops(SCRIPT_NOUR, 113, APPROVED_SOUNDS)).toEqual({});
    expect(wantedLoops(SCRIPT_NOUR, 113.5, APPROVED_SOUNDS)['cue.rain']).toEqual({ id: 'amb.rain', fade: 5.5 });
    expect(wantedLoops(SCRIPT_NOUR, 400, APPROVED_SOUNDS)['cue.rain']).toEqual({ id: 'amb.rain', fade: 5.5 });
    expect(wantedLoops(SCRIPT, 116, APPROVED_SOUNDS)['cue.rain']).toEqual({ id: 'amb.rain', fade: 3 });
  });
});

// ---- The player, against a fake Web Audio ------------------------------------------------------------------------------
function fake(state = 'running') {
  const sources: FakeSource[] = [];
  const param = (value = 0) => ({
    value,
    ramps: [] as number[],
    cancelScheduledValues() {},
    setValueAtTime(v: number) { this.value = v; },
    linearRampToValueAtTime(v: number) { this.ramps.push(v); },
    setTargetAtTime(v: number) { this.value = v; },
  });
  const node = () => ({ connect<T>(to: T) { return to; }, disconnect() {} });
  class FakeSource {
    buffer: { duration: number } | null = null;
    started: [number, number] | null = null;
    stopAt: number | null = null;
    onended: (() => void) | null = null;
    connect = node().connect;
    disconnect() {}
    start(when = 0, offset = 0) { this.started = [when, offset]; }
    stop(when = 0) { this.stopAt = when; }
  }
  const gains: { gain: ReturnType<typeof param> }[] = [];
  const context = {
    currentTime: 0,
    state,
    destination: node(),
    createGain: () => { const g = { ...node(), gain: param(1) }; gains.push(g); return g; },
    createAnalyser: () => ({ ...node(), fftSize: 2048, getFloatTimeDomainData() {} }),
    createBufferSource: () => { const s = new FakeSource(); sources.push(s); return s; },
    decodeAudioData: async () => ({ duration: 10 }),
  };
  const live = () => sources.filter((s) => s.started && s.stopAt === null);
  return { context, sources, live, gains };
}

async function player(opts: { state?: string; fail?: string } = {}) {
  const f = fake(opts.state);
  const warn = vi.fn();
  const fetched: string[] = [];
  const p = createBedPlayer({
    context: f.context as unknown as AudioContext,
    script: SCRIPT_NOUR,
    baseUrl: '/base/',
    warn,
    fetchData: async (url) => {
      fetched.push(url);
      if (opts.fail && url.endsWith(opts.fail)) throw new Error('404');
      return new ArrayBuffer(1);
    },
  });
  await p.preload();
  return { ...f, p, warn, fetched };
}

/** Plays the clock forward at real speed in 1/30 s frames, with the audio clock moving with it. */
function play(s: Awaited<ReturnType<typeof player>>, from: number, to: number) {
  for (let t = from; t < to; t += 1 / 30) {
    s.context.currentTime += 1 / 30;
    s.p.hold(false);
    s.p.step(t);
  }
}

describe('the bed player', () => {
  it('fetches every part from under the site base, once each', async () => {
    const { fetched } = await player();
    expect(fetched.sort()).toEqual(Object.values(CINEMATIC_SOUNDS).map((f) => `/base/${f.url}`).sort());
  });

  it('starts part A at its first second, B at the door, C at the faint wind; never two at once, nothing in the silences', async () => {
    const s = await player();
    s.context.currentTime = 10;
    s.p.step(0);
    expect(s.live()).toHaveLength(1);
    expect(s.sources[0].started![1]).toBe(0);
    for (const [t, id] of [[20, 'bed.a'], [52.1, 'bed.a'], [55.4, 'bed.b'], [80, 'bed.b'], [109.6, 'bed.c'], [118, 'bed.c']] as const) {
      const s2 = await player();
      s2.context.currentTime = 10;
      s2.p.step(t);
      expect(s2.p.active().map((a) => a.id), `t=${t}`).toEqual([id]);
    }
    for (const t of [52.31, 53.5, 55.29, 106.1, 108, 109.49]) {
      const s2 = await player();
      s2.context.currentTime = 10;
      s2.p.step(t);
      expect(s2.p.active(), `t=${t}`).toEqual([]);
      expect(s2.live(), `t=${t}`).toHaveLength(0);
    }
  });

  it('joined part-way, starts the file at the right second', async () => {
    const s = await player();
    s.context.currentTime = 5;
    s.p.step(60.3);
    expect(s.sources[0].started![1]).toBeCloseTo(5, 9);
    expect(s.p.active()[0].id).toBe('bed.b');
  });

  it('follows the clock through a whole run: A hands over to silence, then B, then silence, then C, with no restarts', async () => {
    const s = await player();
    const seen: string[] = [];
    for (let t = 0; t < 121.4; t += 1 / 30) {
      s.context.currentTime += 1 / 30;
      s.p.hold(false);
      s.p.step(t);
      const ids = s.p.active().map((a) => a.id).join('+');
      if (seen[seen.length - 1] !== ids) seen.push(ids);
    }
    expect(seen).toEqual(['bed.a', '', 'bed.b', '', 'bed.c']);
    // One source per part: a steady clock never makes it restart.
    expect(s.sources).toHaveLength(3);
  });

  it(`restarts a part at the right second if the audio drifts by more than ${DRIFT} s, and not for less`, async () => {
    const s = await player();
    play(s, 0, 10);
    s.context.currentTime += DRIFT * 0.6; // slightly late
    s.p.step(10);
    expect(s.sources).toHaveLength(1);
    s.context.currentTime += DRIFT * 1.2; // now far off
    s.p.step(10);
    expect(s.sources).toHaveLength(2);
    expect(s.sources[1].started![1]).toBeCloseTo(10, 5);
    expect(s.sources[0].stopAt).not.toBeNull();
  });

  it('goes quiet when the opening is paused and starts again at the right second when it carries on', async () => {
    const s = await player();
    play(s, 0, 20);
    s.p.hold(true);
    expect(s.p.active()).toEqual([]);
    s.p.step(20.1); // a step while held does nothing
    expect(s.p.active()).toEqual([]);
    s.context.currentTime += 30; // a long pause
    s.p.hold(false);
    s.p.step(20.2);
    expect(s.p.active()[0].offset).toBeCloseTo(20.2, 5);
  });

  it(`stops when the clock waits (no step for ${STALE} s, as at the end while the village loads) and resumes when it moves`, async () => {
    const s = await player();
    play(s, 100, 117.9);
    expect(s.p.active().map((a) => a.id)).toEqual(['bed.c']);
    for (let i = 0; i < 15; i++) {
      s.context.currentTime += 1 / 30; // frames go on, the clock does not
      s.p.hold(false);
    }
    expect(s.p.active()).toEqual([]);
    s.p.step(117.9);
    expect(s.p.active()[0].offset).toBeCloseTo(8.4, 5);
  });

  it('fades out when skipped, and does nothing after', async () => {
    const s = await player();
    play(s, 0, 30);
    s.p.release();
    expect(s.p.active()).toEqual([]);
    expect(s.sources[0].stopAt).toBeGreaterThan(s.context.currentTime);
    s.p.step(31);
    expect(s.sources).toHaveLength(1);
  });

  it('plays nothing while the audio context is not running, and starts when it is', async () => {
    const s = await player({ state: 'suspended' });
    s.p.step(10);
    expect(s.sources).toHaveLength(0);
    (s.context as { state: string }).state = 'running';
    s.p.step(10.1);
    expect(s.p.active().map((a) => a.id)).toEqual(['bed.a']);
  });

  it('reports a part that will not load once, plays the others, and does not break', async () => {
    const s = await player({ fail: 'opening-b.mp3' });
    expect(s.warn).toHaveBeenCalledTimes(1);
    expect(String(s.warn.mock.calls[0][0])).toContain('opening-b.mp3');
    expect(s.p.status().failed).toEqual(['assets/cinematic-audio/opening-b.mp3']);
    s.context.currentTime = 1;
    s.p.step(70);
    expect(s.p.active()).toEqual([]);
    s.p.step(20);
    expect(s.p.active().map((a) => a.id)).toEqual(['bed.a']);
  });

  it("follows the player's sliders and mute", async () => {
    const s = await player();
    s.p.setVolumes({ master: 0.8, ambience: 0.5, muted: false });
    const out = s.gains[0].gain;
    expect(out.value).toBeCloseTo(0.4, 9);
    s.p.setVolumes({ master: 0.8, ambience: 0.5, muted: true });
    expect(out.value).toBe(0);
  });
});
