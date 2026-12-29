/**
 * What the Undertow's fight and its closing scene sound like: version A of each on the listening sheet, and the Choir's hum in the
 * scene, picked by the owner on 29 December 2026; `lens` and `under` have a higher layer over it, for phones. Pure: no Web Audio, three or React. The files are made by scripts/audio/undertow.mjs.
 */
import type { LoopSpec, Position, SoundDef } from '../../../core/audio/engine';
import { LEVEL, TOWER } from '../harbour.config';
import { HUM, type HumId } from '../choir/hum';
import { isOn, partOf, type Fight } from './brain';
import type { Plan } from './closing';
import { CLOSING as C, UNDERTOW } from './undertow.config';

export const UNDERTOW_IDS = ['rise', 'drag', 'sweep', 'grasp', 'wave', 'held', 'take', 'drown', 'set', 'lens', 'under', 'relight', 'gone'] as const;
type Name = (typeof UNDERTOW_IDS)[number];
export type UndertowSoundId = `undertow.${Name}`;

/** From the creature: full within `ref` metres, and its warnings still clear from as far off as it can strike (14 m). */
const NEAR = { ref: 6, rolloff: 0.7, max: 60 };
/** From the lamp room, over the whole yard. */
const HIGH = { ref: 22, rolloff: 1, max: 90 };
const def = (name: Name, more: Partial<SoundDef> = {}): SoundDef => ({
  // Effects, so that they stop with the game when it is paused. The files are already levelled against each other.
  bus: 'effects',
  volume: 1,
  files: [{ url: `${import.meta.env.BASE_URL}assets/harbour-audio/undertow-${name}.mp3`, duration: 6 }],
  ...more,
});
export const UNDERTOW_SOUNDS: Record<UndertowSoundId, SoundDef> = {
  'undertow.rise': def('rise', { spatial: NEAR, voices: 1 }),
  'undertow.drag': def('drag', { spatial: NEAR, voices: 2, vary: 0.05 }),
  'undertow.sweep': def('sweep', { spatial: NEAR, voices: 1 }),
  'undertow.grasp': def('grasp', { spatial: NEAR, voices: 1 }),
  'undertow.wave': def('wave', { spatial: NEAR, voices: 1 }),
  'undertow.held': def('held', { spatial: NEAR, voices: 1 }),
  'undertow.take': def('take', { voices: 1 }),
  'undertow.drown': def('drown', { spatial: HIGH, voices: 1 }),
  'undertow.set': def('set', { voices: 1 }),
  'undertow.lens': def('lens', { spatial: HIGH, files: [{ url: `${import.meta.env.BASE_URL}assets/harbour-audio/undertow-lens.mp3`, duration: 6, loopStart: 0.5, loopEnd: 6.5 }] }),
  'undertow.under': def('under', { spatial: NEAR, voices: 1 }),
  'undertow.relight': def('relight', { spatial: HIGH, voices: 1 }),
  'undertow.gone': def('gone', { spatial: NEAR, voices: 7 }),
};

/** It hauls itself along in heaves (Undertow.tsx): one every `every` seconds. The sound is asked for this far into each. */
export const DRAG = { every: 0.85, at: 0.17 };
/** The great lamp goes out just after a lamp is taken: a moment later, so that both are heard. */
const DROWN_AFTER = 0.5;
/** The Choir's hum in the closing scene: how loud, as on the sheet. */
const SCENE_HUM = 0.55;
const VOICES = ['coat', 'dress', 'cap'] as const;

const smooth = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const lampRoom: Position = { x: TOWER.x, y: TOWER.lampRoom, z: TOWER.z };
const at = (p: { x: number; z: number }): Position => ({ x: p.x, y: LEVEL.island + 1.2, z: p.z });

export interface Heard {
  play: { id: UndertowSoundId; position?: Position; volume?: number; delay?: number }[];
  /** Cut short: what it announced will not come. */
  stop: UndertowSoundId[];
}

/** The sounds that start this frame, from what has changed since the last. */
export function createUndertowSound() {
  // Copied, because the fight is also changed in place.
  let then: { state: Fight['state']; attack: 'sweep' | 'grasp' | 'wave' | null; taken: number; posts: readonly boolean[]; t: number } | null = null;
  let heave = 0;
  return {
    /** After a death, a restart or a reload nothing that was is heard again. */
    reset() {
      then = null;
      heave = 0;
    },
    update(f: Fight, plan: Plan | null, dt: number): Heard {
      const now = { state: f.state, attack: f.attack?.kind ?? null, taken: f.taken, posts: f.posts, t: f.state === 'drawn' ? C.total - f.left : -1 };
      const was = then;
      then = now;
      const out: Heard = { play: [], stop: [] };
      if (!was || now.taken < was.taken) return out;
      const enters = (state: Fight['state']) => now.state === state && was.state !== state;

      if (enters('rising')) out.play.push({ id: 'undertow.rise', position: at(f) });
      if (f.attack && now.attack !== was.attack) out.play.push({ id: `undertow.${f.attack.kind}`, position: at(f.attack.kind === 'grasp' ? f.attack : f) });
      // Caught by the light, or gone under, before the blow.
      if (was.attack && !now.attack && now.state !== 'up') out.stop.push(`undertow.${was.attack}`);
      if (enters('held')) out.play.push({ id: 'undertow.held', position: at(f) });
      if (now.taken > was.taken) {
        out.play.push({ id: 'undertow.take' });
        if (partOf(now.taken) === 2 && partOf(was.taken) < 2) out.play.push({ id: 'undertow.drown', position: lampRoom, delay: DROWN_AFTER });
      }
      if (now.posts.some((on, i) => on && !was.posts[i])) out.play.push({ id: 'undertow.set' });

      if (f.walking) {
        const before = heave;
        heave += dt;
        if (before < DRAG.at && heave >= DRAG.at) out.play.push({ id: 'undertow.drag', position: at(f) });
        if (heave >= DRAG.every) heave %= DRAG.every;
      } else heave = 0;

      if (now.state === 'drawn') {
        const passes = (t: number) => was.t < t && now.t >= t;
        if (passes(C.under)) out.play.push({ id: 'undertow.under', position: at(f) });
        if (passes(C.lamp)) out.play.push({ id: 'undertow.relight', position: lampRoom });
        plan?.goal.forEach((p, i) => {
          if (passes(C.leave + i * C.each + C.walk - C.fade)) out.play.push({ id: 'undertow.gone', position: at(p), volume: 0.85 });
        });
      } else if (was.state === 'drawn') out.stop.push('undertow.take', 'undertow.under', 'undertow.relight', 'undertow.gone');
      return out;
    },
  };
}

/** What goes on sounding: the lens while the great lamp turns, and in the closing scene the Choir, a voice fewer as they go. */
export function undertowLoops(f: Fight, lamp: boolean): Record<string, LoopSpec & { id: UndertowSoundId | HumId }> {
  const loops: Record<string, LoopSpec & { id: UndertowSoundId | HumId }> = {};
  if (f.state === 'drawn') {
    const t = C.total - f.left;
    if (t > C.lamp) loops['undertow-lens'] = { id: 'undertow.lens', position: lampRoom, volume: smooth((t - C.lamp) / 2.5), fade: 1.4 };
    VOICES.forEach((outfit, i) => {
      const volume = (SCENE_HUM / HUM.volume) * smooth((t - C.come) / 3) * (1 - smooth((t - C.leave - (2 + i * 2) * C.each) / 2));
      if (volume > 0) loops[`undertow-hum-${outfit}`] = { id: `choir.hum.${outfit}`, volume, fade: 1.2 };
    });
  } else if (isOn(f) && f.taken < UNDERTOW.lamps && partOf(f.taken) === 1 && lamp) loops['undertow-lens'] = { id: 'undertow.lens', position: lampRoom, fade: 2.5 };
  return loops;
}
