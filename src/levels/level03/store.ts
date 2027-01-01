/** World 3 as played: the quest, what is on screen, checkpoints, death and the ending. The staff live in live.ts. */
import { create } from 'zustand';
import { useApp } from '../../core/appStore';
import { arsenalFrom, bestKey, carryFrom, carryInto, recordCarry, worldBest } from '../../core/campaign';
import { FIREARMS } from '../../core/combat/config';
import { newScore } from '../../core/combat/score';
import { completeWorld } from '../../core/worlds';
import { placePlayer } from '../../player/body';
import { useVitals } from '../../player/vitals';
import { useArsenal } from '../level01/arsenal';
import { useCarriedPipe, useLoadout } from '../level01/loadout';
import { useScore } from '../level01/score';
import { resetPipe } from '../level01/melee';
import { resetGun } from '../level01/firearm';
import { bandages, CHECKPOINTS, newQuest, objectiveIndex, spotOf, tryCode, useSpot, type CheckpointId, type Quest } from './quest/quest';
import { clearSave, readSave, writeSave, type Checkpoint, type Save } from './quest/save';
import { BANDS, HINTS, LINES, type CardId } from './quest/text';
import { deadStaff, noise, resetLive, setTray, throwLamp, wardEvents } from './live';
import type { Loudness } from './noise';
import { NOISE } from './ward.config';

const NOTICE = 4.5;
const HINT_AFTER = 75;
/** In the theatre there is no time to be lost for so long. */
const BOSS_HINT_AFTER = 40;
const BOSS_OBJECTIVE = 8;
const MIN_HEALTH = 60;

export interface BossHud { health: number; phase: 1 | 2 | 3; open: boolean }
interface WardStore {
  q: Quest;
  run: number;
  target: string | null;
  notice: string | null;
  card: CardId | null;
  /** The digits typed so far, or null when the cabinet is not being opened. */
  keypad: string | null;
  torch: boolean;
  hint: string | null;
  /** Rises whenever the player does something with their hands. */
  acted: number;
  checkpoint: Checkpoint | null;
  deaths: number;
  boss: BossHud | null;
  /** How near the staff are to having him: for the edge of the screen and the word under the objective. */
  alarm: 'calm' | 'listening' | 'hunted';
  /** His own noise, and whether somebody has just turned to it. */
  loud: Loudness;
  overheard: boolean;
  act: () => void;
  /** Closes the card that is open. False when none was. */
  dismiss: () => boolean;
  digit: (d: string) => void;
  key: (code: string) => boolean;
  heal: () => void;
  toggleTorch: () => void;
  say: (text: string, seconds?: number) => void;
  save: (id: CheckpointId) => void;
  die: () => void;
  retry: () => void;
  tick: (dt: number) => void;
}

const fresh = (q: Quest) => ({
  q, target: null, notice: null as string | null, card: null as CardId | null, keypad: null as string | null, torch: true, hint: null as string | null,
  boss: null as BossHud | null, alarm: 'calm' as const, loud: 0 as Loudness, overheard: false,
});
let noticeLeft = 0;
let stuck = 0;
let objective: number | null = 0;
const LOCKED = () => { if (typeof document !== 'undefined' && document.pointerLockElement) document.exitPointerLock(); };

export const useWard = create<WardStore>((set, get) => {
  /** Every change of the quest goes through here: score, the carried pipe, and the objective clock. */
  const change = (q: Quest) => {
    const was = get().q;
    if (q === was) return;
    const { add } = useScore.getState();
    for (const k of ['keys', 'fuse', 'fragment'] as const) if (q[k] && !was[k]) add('item', `w3-${k}`);
    for (const k of ['register', 'power', 'room7', 'boss'] as const) if (q[k] && !was[k]) add('objective', `w3-${k}`);
    if (q.charts.length === 3 && was.charts.length < 3) add('objective', 'w3-charts');
    for (const id of q.supplies) if (!was.supplies.includes(id)) add('supply', id);
    for (const id of [...q.bands, ...q.notes]) if (!was.bands.includes(id) && !was.notes.includes(id)) add('secret', id);
    if (q.pipe && !was.pipe) useCarriedPipe.setState({ has: true });
    set({ q });
  };
  return {
    ...fresh(newQuest()), run: 0, acted: 0, checkpoint: null, deaths: 0,
    say: (text, seconds = NOTICE) => { noticeLeft = seconds; set({ notice: text }); },

    act: () => {
      const s = get();
      if (useApp.getState().phase !== 'playing') return;
      if (s.card) return void s.dismiss();
      if (s.keypad !== null || !s.target) return;
      const spot = spotOf(s.target);
      set({ acted: s.acted + 1 });
      const got = (what: 'key' | 'item' | 'power') => wardEvents.emit({ who: 'ward', what, x: spot.x, z: spot.z });
      if (spot.kind === 'tray') return void (setTray(spot.id) && s.say(LINES.tray));
      if (spot.kind === 'lamp') {
        const out = throwLamp(spot.id);
        return void (out !== 'lit' && s.say(out === 'dead' ? LINES.lampDead : LINES.lampCold));
      }
      if (spot.id === 'handgun') {
        useArsenal.getState().take({ id: spot.id, gun: 'handgun', kind: 'gun' });
        got('item');
        return s.say(LINES.handgun);
      }
      if (spot.id.startsWith('ammo-')) {
        const out = useArsenal.getState().take({ id: spot.id, gun: 'handgun', kind: 'ammo' });
        if (out.took) got('item');
        return s.say(out.took ? `${LINES.ammo} ${FIREARMS.handgun.ammoFind} rounds.` : out.why === 'no-gun' ? LINES.noGun : LINES.full);
      }
      const used = useSpot(s.q, spot.id);
      if (used.q !== s.q && spot.kind === 'take') got(spot.id === 'keys' ? 'key' : 'item');
      if (used.checkpoint === 'C3') got('power');
      change(used.q);
      if (used.card) set({ card: used.card });
      if (used.keypad) set({ keypad: '' });
      if (used.line === 'band' || used.line === 'allBands') s.say(`${BANDS[spot.id]}${used.line === 'allBands' ? `\n${LINES.allBands}` : ''}`, 7);
      else if (used.line) s.say(LINES[used.line]);
      if (used.loud === 'generator' && used.checkpoint) noise({ x: spot.x, z: spot.z, loud: NOISE.generator });
      if (used.checkpoint) get().save(used.checkpoint);
      if (used.q.ended) record(used.q);
    },

    dismiss: () => {
      const { card, q } = get();
      if (!card) return false;
      set({ card: null });
      if (card === 'arrival') get().say(LINES.start);
      if (q.ended) {
        useApp.getState().setPhase('complete');
        LOCKED();
      }
      return true;
    },

    digit: (d) => {
      const { keypad, q } = get();
      if (keypad === null || !/^\d$/.test(d)) return;
      const code = keypad + d;
      if (code.length < 3) return set({ keypad: code });
      const out = tryCode(q, code);
      set({ keypad: null });
      if (out.ok) {
        change(out.q);
        const at = spotOf('cabinet');
        wardEvents.emit({ who: 'ward', what: 'item', x: at.x, z: at.z });
        get().say(LINES.fuse);
      } else {
        const at = spotOf('cabinet');
        noise({ x: at.x, z: at.z, loud: 16 });
        get().say(LINES.cabinetWrong);
      }
    },

    key: (code) => {
      const { keypad } = get();
      if (keypad === null) return false;
      const digit = /^(?:Digit|Numpad)(\d)$/.exec(code)?.[1];
      if (digit) get().digit(digit);
      else if (code === 'Backspace') set({ keypad: keypad.slice(0, -1) });
      else if (code === 'KeyE' || code === 'Space' || code === 'Enter') set({ keypad: null });
      return true;
    },

    heal: () => {
      const { q, card, keypad } = get();
      if (useApp.getState().phase !== 'playing' || card || keypad !== null || bandages(q) < 1 || !useVitals.getState().heal()) return;
      set({ q: { ...q, healsUsed: q.healsUsed + 1 } });
      get().say(LINES.bandaged);
    },

    toggleTorch: () => {
      if (useApp.getState().phase === 'playing') set((s) => ({ torch: !s.torch }));
    },

    save: (id) => {
      const c: Checkpoint = { id, health: useVitals.getState().v.health, q: get().q, arsenal: useArsenal.getState().a, score: useScore.getState().score, dead: deadStaff() };
      set({ checkpoint: c });
      writeSave({ version: 1, checkpoint: c, deaths: get().deaths });
    },

    die: () => {
      if (useApp.getState().phase !== 'playing') return;
      const deaths = get().deaths + 1;
      set({ deaths });
      const c = get().checkpoint;
      if (c) writeSave({ version: 1, checkpoint: c, deaths });
      useApp.getState().setPhase('over');
      LOCKED();
    },

    retry: () => {
      const c = get().checkpoint;
      if (!c) return;
      restore({ version: 1, checkpoint: c, deaths: get().deaths });
      useApp.getState().setPhase('ready');
    },

    tick: (dt) => {
      const s = get();
      noticeLeft -= dt;
      if (s.notice && noticeLeft <= 0) set({ notice: null });
      const now = objectiveIndex(s.q);
      stuck = now === objective ? stuck + dt : 0;
      objective = now;
      const hint = now !== null && stuck > (now === BOSS_OBJECTIVE ? BOSS_HINT_AFTER : HINT_AFTER) ? (HINTS[now] ?? null) : null;
      if (hint !== s.hint) set({ hint });
    },
  };
});

/** The world is finished the moment the fragment is taken: closing the page on the last card loses nothing. */
function record(q: Quest) {
  useScore.getState().add('level', '3');
  completeWorld(3);
  recordCarry(3, carryFrom(q.pipe, useArsenal.getState().a));
  try {
    const { total } = useScore.getState().score;
    if (total > worldBest(3)) localStorage.setItem(bestKey(3), String(total));
  } catch { /* Without storage the score is still shown. */ }
  clearSave();
}

function restore({ checkpoint: c, deaths }: Save) {
  const at = CHECKPOINTS[c.id];
  placePlayer(at.x, at.z, at.yaw);
  useVitals.getState().reset(Math.max(MIN_HEALTH, c.health));
  useCarriedPipe.setState({ has: c.q.pipe });
  useArsenal.getState().load(c.arsenal);
  useScore.getState().load(c.score);
  resetPipe();
  resetGun();
  useLoadout.getState().reset();
  resetLive(c.q, c.dead);
  noticeLeft = stuck = 0;
  objective = objectiveIndex(c.q);
  useWard.setState((s) => ({ ...fresh(c.q), checkpoint: c, deaths, run: s.run + 1 }));
}

/** A new run from the courtyard, with what World 2 (or, failing that, World 1) handed on. Erases World 3's old save only. */
export function startWard() {
  clearSave();
  const carry = carryInto(3) ?? carryInto(2);
  restore({ version: 1, deaths: 0, checkpoint: { id: 'C1', health: 100, q: newQuest(carry?.pipe ?? false), arsenal: arsenalFrom(carry), score: newScore(), dead: [] } });
  useWard.setState({ card: 'arrival' });
}
/** Continues from the save. False when there is none worth trusting. */
export function resumeWard(save: Save | null = readSave()): boolean {
  if (!save) return false;
  restore(save);
  return true;
}
