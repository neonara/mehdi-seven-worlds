/** Live game state: the pure story rules, plus dialogue, checkpoints and the play clock. */
import { create } from 'zustand';
import { useApp } from '../../../core/appStore';
import { shownSeconds, timeUp, warningsPassed } from '../../../core/missionClock';
import { resetInput } from '../../../core/input';
import { advance, lineSeconds, say, SILENCE, type DialogueState } from '../../../core/dialogue';
import { completeWorld } from '../../../core/worlds';
import { activeWorld } from '../../../core/activeWorld';
import { carryFrom, recordCarry } from '../../../core/campaign';
import script from '../../../data/level01.dialogue.json';
import { body, placePlayer } from '../../../player/body';
import { useVitals } from '../../../player/vitals';
import { COMBAT } from '../../../core/combat/config';
import { useScore, storyAwards } from '../score';
import { owns, WEAPON_ORDER } from '../../../core/combat/arsenal';
import { useArsenal } from '../arsenal';
import { VOICE_LINES } from '../audio/sounds';
import { hands, wanted } from '../hands';
import { SPAWN } from '../level01.config';
import { liveSave, resumeLive, startLive } from '../director/live';
import { parseSave, SAVE_KEY, type Save } from './save';
import {
  bandages,
  bringBack,
  COMEBACK_WEAPONS,
  COMPONENT_NAMES,
  interact,
  newStory,
  ringBell,
  toggleFlashlight,
  type LineId,
  type Item,
  type Outcome,
  type StoryEvent,
  type StoryState,
  type Target,
} from './story';

const OPENING: LineId[] = [
  'card.game', 'card.world', 'intro.1', 'intro.2', 'intro.3', 'arrive.1', 'arrive.2', 'arrive.3',
];
const NOTICE_SECONDS = 4;

const isOpening = (id: string | null | undefined) => !!id && /^(card|intro)\./.test(id);
/** The ending message, shown as title cards over the final view. */
const isEnding = (id: string | null | undefined) => !!id && id.startsWith('end.');
export const inEnding = (d: DialogueState) => isEnding(d.current ?? d.queue[0]);
const ENDING_CARD_SECONDS = 4.5;
/** True while the title cards and narration have the screen. */
export const inIntro = (d: DialogueState) => isOpening(d.current ?? d.queue[0]);

/** A recorded line stays up as long as it takes to say. */
const seconds = (id: string) => {
  const read = id.startsWith('card.') ? 3 : isEnding(id) ? ENDING_CARD_SECONDS : lineSeconds(script[id as LineId].text);
  return Math.max(read, (VOICE_LINES[id]?.duration ?? 0) + 0.4);
};

/** Time actually played. Kept outside the store so it does not redraw the interface each frame. */
let played = 0;
/** Seconds played so far this run, to the frame. */
export const playedSeconds = () => played;
export const CLOCK_KEY = 'mehdi.level01.clock';

/**
 * The play time on its own record, written every second and when the page is
 * hidden. The save is written only on progress, so without this, closing the tab
 * and pressing Continue would give back the time since the last save.
 */
function writeClock() {
  try {
    localStorage.setItem(CLOCK_KEY, String(played));
  } catch {
    // Storage refused: the save still carries the time.
  }
}

function readClock(): number {
  try {
    const seconds = Number(localStorage.getItem(CLOCK_KEY));
    return Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  } catch {
    return 0;
  }
}

/** Forgets the run: after a Game Over or a win there is nothing to continue. */
function clearRun() {
  try {
    localStorage.removeItem(SAVE_KEY);
    localStorage.removeItem(CLOCK_KEY);
  } catch {
    // Nothing to clear.
  }
}

/** Seconds played by a saved run: the longer of its two records. */
const playedBy = (save: Save) => Math.max(save.story.playSeconds, readClock());

export function readSave(): Save | null {
  try {
    const save = parseSave(localStorage.getItem(SAVE_KEY));
    // A run whose time has run out has nothing left to continue.
    return save && !save.story.complete && !timeUp(playedBy(save)) ? save : null;
  } catch {
    return null;
  }
}

function writeSave(story: StoryState) {
  // Nothing behind the Game Over screen may bring the run back.
  if (useGame.getState().over) return;
  try {
    if (story.complete) return clearRun();
    const save: Save = {
      version: 1,
      story: { ...story, playSeconds: played },
      // A game saved during the opening resumes facing the village.
      checkpoint: { x: body.x, z: body.z, yaw: inIntro(useGame.getState().dialogue) ? SPAWN.yaw : body.yaw },
      // Dead is not a state to resume into.
      health: useVitals.getState().v.health || COMBAT.maxHealth,
      score: useScore.getState().score,
      arsenal: useArsenal.getState().a,
      director: liveSave(),
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    writeClock();
  } catch {
    // Private browsing may refuse storage. The game still plays; it just cannot resume.
  }
}

function noticeFor(out: Outcome, before: StoryState): string | undefined {
  if (out.notice) return out.notice;
  if (out.events.includes('radio-static')) return '[ Radio static ]';
  if (out.events.includes('power-on')) return 'The generator is running';
  if (out.events.includes('door-open')) return 'The church is unlocked';
  if (out.events.includes('bell-rung')) return 'The bell tolls';
  // Speech may still be queued, so a refusal shows at once.
  if (out.events.includes('locked')) return out.lines[0]?.startsWith('gen.') ? 'Nothing happens' : 'Locked';
  const fitted = out.state.installed.find((c) => !before.installed.includes(c));
  return fitted && `Installed: ${COMPONENT_NAMES[fitted]}`;
}

/** What the player just did, for whatever wants to react to it, such as sound. */
export interface StoryAction {
  events: readonly (StoryEvent | 'torch-on' | 'torch-off')[];
  /** What was picked up. */
  gained?: Item;
}

/** Why the run ended. */
export type OverCause = 'time' | 'health';

interface Game {
  story: StoryState;
  /** Whole seconds left on the mission clock, as shown. */
  left: number;
  /** The latest warning (seconds left when it passed). `n` changes with each, so the same one can show again. */
  warning: { left: number; n: number } | null;
  /** Set once the run has ended, until the next new game. */
  over: { cause: OverCause } | null;
  dialogue: DialogueState;
  /** What the interact button would act on right now. */
  target: Target | null;
  notice: { text: string; left: number } | null;
  action: StoryAction | null;
  /** Goes up at every new game and continue, so that whatever hunts starts over. */
  run: number;
  /** Lines from outside the story rules, such as what the Watcher makes Mehdi say. */
  speak: (lines: readonly LineId[], urgent?: boolean) => void;
  spotted: () => void;
  /** Something that is killed for good. */
  fell: (foe: string) => void;
  /** A weapon was just gained: the third brings the Watcher back. Called once for each. */
  armed: () => void;
  /** A short message on the screen. */
  tell: (text: string) => void;
  newGame: () => void;
  resume: (save: Save) => void;
  setTarget: (target: Target | null) => void;
  act: () => void;
  /** Takes one thing, wherever the player is pointing by now. Returns whether there was anything to take. */
  take: (target: Target) => boolean;
  torch: () => void;
  /** Picks the steel pipe up off the garage floor. */
  takeWeapon: () => void;
  /** Records how far the bell has been pulled (0 to 1); at 1 it rings. */
  setBell: (progress: number) => void;
  skipIntro: () => void;
  /** Leaves out the game's title card, before it has been read: the opening film has just shown the title. */
  dropTitle: () => void;
  tick: (dt: number) => void;
  checkpoint: () => void;
  /** Notes that the player has been inside a building, so the map may show what is in it. */
  explore: (building: string) => void;
  /** Uses a bandage, if there is one and something to heal. */
  heal: () => void;
  /** Ends the run: out of time, or out of health. The save is dropped; retrying starts World 1 again. */
  gameOver: (cause: OverCause) => void;
}

export const useGame = create<Game>((set, get) => ({
  story: newStory(),
  left: shownSeconds(0),
  warning: null,
  over: null,
  dialogue: SILENCE,
  target: null,
  notice: null,
  action: null,
  run: 0,

  speak: (lines, urgent) => set({ dialogue: say(get().dialogue, lines, urgent) }),

  spotted: () => {
    const story = { ...get().story, timesSpotted: get().story.timesSpotted + 1 };
    set({ story });
    writeSave(story);
  },

  fell: (foe) => {
    if (get().story.foesDown.includes(foe)) return;
    const story = { ...get().story, foesDown: [...get().story.foesDown, foe] };
    set({ story });
    writeSave(story);
  },

  armed: () => {
    const { story } = get();
    const a = useArsenal.getState().a;
    const owned = WEAPON_ORDER.filter((id) => owns(a, id, story.weapon)).length;
    if (owned !== COMEBACK_WEAPONS || story.complete) return;
    const next = bringBack(story);
    set({ story: next });
    writeSave(next);
  },

  tell: (text) => set({ notice: { text, left: NOTICE_SECONDS } }),

  newGame: () => {
    played = 0;
    startLive();
    useVitals.getState().reset();
    useScore.getState().load();
    useArsenal.getState().load();
    // The narration starts looking aside and slowly comes round to the village.
    placePlayer(SPAWN.x, SPAWN.z, SPAWN.yaw + 0.55, 0.16);
    set({
      story: newStory(),
      left: shownSeconds(0),
      warning: null,
      over: null,
      dialogue: say(SILENCE, OPENING),
      target: null,
      notice: null,
      run: get().run + 1,
    });
    writeSave(get().story);
  },

  dropTitle: () => {
    const { current, queue } = get().dialogue;
    // Until the first tick the card is still waiting in the queue.
    if ((current ?? queue[0]) === 'card.game') set({ dialogue: say(SILENCE, OPENING.filter((id) => id !== 'card.game')) });
  },

  resume: (save) => {
    const { story, checkpoint, health, score } = save;
    played = playedBy(save);
    resumeLive(save.director);
    useVitals.getState().reset(health);
    useScore.getState().load(score);
    useArsenal.getState().load(save.arsenal);
    placePlayer(checkpoint.x, checkpoint.z, checkpoint.yaw);
    set({
      story: { ...story, playSeconds: played },
      left: shownSeconds(played),
      warning: null,
      over: null,
      dialogue: SILENCE,
      target: null,
      notice: null,
      run: get().run + 1,
    });
  },

  setTarget: (target) => {
    if (target !== get().target) set({ target });
  },

  act: () => {
    const { target } = get();
    // The bell is held, not pressed (see setBell). Pressing must not clear the target, or the button
    // under a finger would vanish for a frame and let go of the rope.
    if (target && target !== 'bell') get().take(target);
  },

  take: (target) => {
    const { story, dialogue } = get();
    if (inIntro(dialogue) || get().over) return false;
    const out = interact(story, target);
    const next = { ...out.state, playSeconds: played };
    const text = noticeFor(out, story);
    const events: StoryAction['events'] =
      next.flashlightOn && !story.flashlightOn ? [...out.events, 'torch-on'] : out.events;
    set({
      story: next,
      // The ending speaks for itself: anything still waiting to be said is dropped.
      dialogue: say(next.complete ? SILENCE : dialogue, out.lines),
      target: null,
      action: { events, gained: next.items.find((item) => !story.items.includes(item)) },
      ...(text && { notice: { text, left: NOTICE_SECONDS } }),
    });
    const scoring = useScore.getState();
    for (const [kind, id] of storyAwards(story, next)) scoring.add(kind, id);
    if (next.complete) scoring.finish();
    writeSave(next);
    if (next.complete) {
      completeWorld(1);
      // What World 2 starts with: the pipe and any guns found, ammunition capped (core/campaign.ts).
      recordCarry(1, carryFrom(next.weapon, useArsenal.getState().a));
    }
    return true;
  },

  torch: () => {
    // The hand that holds it is taking something: it is done when that is.
    if (hands.right) {
      wanted.torch = !wanted.torch;
      return;
    }
    const story = toggleFlashlight(get().story);
    if (story === get().story) return;
    set({ story, action: { events: [story.flashlightOn ? 'torch-on' : 'torch-off'] } });
    writeSave(story);
  },

  takeWeapon: () => {
    const { story, dialogue } = get();
    if (story.weapon || inIntro(dialogue) || story.complete) return;
    const next = { ...story, weapon: true };
    set({ story: next });
    for (const [kind, id] of storyAwards(story, next)) useScore.getState().add(kind, id);
    writeSave(next);
    get().armed();
  },

  setBell: (progress) => {
    const { story, over } = get();
    if (over || story.bellRung || progress <= story.bellProgress) return;
    const out = ringBell(story, progress);
    const next = { ...out.state, playSeconds: played };
    const rung = next.bellRung && !story.bellRung;
    set({
      story: next,
      ...(rung && {
        action: { events: out.events },
        notice: { text: noticeFor(out, story) ?? '', left: NOTICE_SECONDS },
      }),
    });
    if (!rung) return;
    for (const [kind, id] of storyAwards(story, next)) useScore.getState().add(kind, id);
    writeSave(next);
  },

  skipIntro: () => {
    const { dialogue } = get();
    if (!inIntro(dialogue)) return;
    placePlayer(SPAWN.x, SPAWN.z, SPAWN.yaw);
    set({ dialogue: { current: null, remaining: 0, queue: dialogue.queue.filter((id) => !isOpening(id)) } });
  },

  tick: (dt) => {
    const { story, dialogue, notice } = get();
    if (!story.complete && !inIntro(dialogue)) {
      const before = shownSeconds(played);
      played += dt;
      const left = shownSeconds(played);
      if (left !== before) {
        const passed = warningsPassed(before, left);
        set({ left, ...(passed.length && { warning: { left: passed[passed.length - 1], n: (get().warning?.n ?? 0) + 1 } }) });
        writeClock();
      }
      if (timeUp(played)) return get().gameOver('time');
    }
    const next = advance(dialogue, dt, seconds);
    const left = notice ? notice.left - dt : 0;
    if (next !== dialogue || notice) {
      set({ dialogue: next, notice: notice && left > 0 ? { text: notice.text, left } : null });
    }
    if (story.complete && !next.current && !next.queue.length) useApp.getState().setPhase('complete');
  },

  checkpoint: () => writeSave(get().story),

  heal: () => {
    const { story, dialogue } = get();
    if (get().over || inIntro(dialogue) || story.complete || bandages(story) < 1 || !useVitals.getState().heal()) return;
    const next = { ...story, healsUsed: story.healsUsed + 1 };
    set({ story: next, notice: { text: `Bandaged: +${COMBAT.healAmount} health`, left: NOTICE_SECONDS } });
    writeSave(next);
  },

  explore: (building) => {
    const { story } = get();
    if (story.explored.includes(building)) return;
    const next = { ...story, explored: [...story.explored, building] };
    set({ story: next });
    writeSave(next);
  },

  gameOver: (cause) => {
    if (get().over || get().story.complete) return;
    resetInput();
    // The best score counts every run that ends, not only the ones that are won.
    useScore.getState().finish();
    set({
      story: { ...get().story, playSeconds: played },
      over: { cause },
      dialogue: SILENCE,
      target: null,
      notice: null,
    });
    clearRun();
    useApp.getState().setPhase('over');
  },
}));

/** Leaving the page, or hiding the tab, keeps the clock where it stands. */
if (typeof window !== 'undefined') {
  const keep = () => {
    const { phase } = useApp.getState();
    // Only while World 1 is the world being played: another world must not touch its clock.
    if (activeWorld() !== 1) return;
    if (phase === 'playing' || phase === 'paused' || phase === 'journal') writeClock();
  };
  window.addEventListener('pagehide', keep);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && keep());
}
