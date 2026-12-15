/**
 * A kick to the view when a blow lands or is taken: the camera dips and tilts, trembles and
 * narrows its field of view, and settles within about half a second. A break and a drive-off
 * also start a slow beat: what is drawn (the Watcher and the arms) runs slower for a moment.
 * That is only presentation: the rules keep real time. The camera reads the kick; the Watcher
 * and the arms read `timeScale()`; nothing else does.
 */
import { KICK } from '../core/combat/config';

export type LandedKind = 'light' | 'heavy' | 'flinch' | 'break' | 'finish';

type Jolt = { pitch: number; shake: number; zoom: number };

const REST = { pitch: 0, roll: 0, yaw: 0, fov: 0 };
const state = { age: Infinity, dipP: 0, dipR: 0, shake: 0, zoom: 0, side: 1 };
const beat = { left: 0, scale: 1 };
/** For people who ask for less motion: nothing is kicked or slowed while this is set. */
let muted = false;

function jolt(j: Jolt, roll: number) {
  state.age = 0;
  state.dipP = j.pitch;
  state.dipR = roll;
  state.shake = j.shake;
  state.zoom = j.zoom;
  state.side = -state.side;
}

function settle() {
  state.age = Infinity;
}

export const kick = {
  mute(on: boolean) {
    muted = on;
    if (on) kick.clear();
  },
  landed(kind: LandedKind) {
    if (muted) return;
    jolt(KICK.landed[kind], KICK.landed.roll);
    if (kind === 'break' || kind === 'finish') {
      beat.left = KICK.slow[kind].seconds;
      beat.scale = KICK.slow[kind].scale;
    }
  },
  taken() {
    if (muted) return;
    jolt(KICK.taken, KICK.taken.roll);
  },
  /** Stops the kick and the slow beat at once. */
  clear() {
    settle();
    beat.left = 0;
    beat.scale = 1;
  },
  /** How fast what is drawn should run right now: 1, or less during a slow beat. */
  timeScale() {
    return beat.left > 0 ? beat.scale : 1;
  },
  /** Advances by `dt` real seconds and returns the offsets to add to the view (`fov` in degrees). */
  step(dt: number) {
    if (beat.left > 0) beat.left = Math.max(0, beat.left - dt);
    if (!Number.isFinite(state.age)) return { ...REST };
    state.age += dt;
    const fade = Math.exp(-KICK.decay * state.age);
    const wave = Math.sin(KICK.rate * state.age) * fade;
    const t = state.age * KICK.shakeRate;
    const pitch = -state.dipP * wave + state.shake * Math.sin(t) * fade;
    const yaw = state.shake * Math.cos(t * 1.31) * fade;
    const roll = state.dipR * state.side * wave;
    const fov = -state.zoom * fade;
    if (state.age > 0.45) settle();
    return { pitch, roll, yaw, fov };
  },
};
