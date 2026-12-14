/** Live game state: the pure story rules, plus dialogue, checkpoints and the play clock. */
import { create } from 'zustand';
import { useApp } from '../../../core/appStore';
import { advance, lineSeconds, say, SILENCE, type DialogueState } from '../../../core/dialogue';
import { completeWorld } from '../../../core/worlds';
import script from '../../../data/level01.dialogue.json';
import { body, placePlayer } from '../../../player/body';
import { useVitals } from '../../../player/vitals';
import { COMBAT } from '../../../core/combat/config';
import { useScore, storyAwards } from '../score';
import { VOICE_LINES } from '../audio/sounds';
import { SPAWN } from '../level01.config';
import { parseSave, SAVE_KEY, type Save } from './save';
import {
  bandages,
  COMPONENT_NAMES,
  interact,
  newStory,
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
/** True while the title cards and narration have the screen. */
export const inIntro = (d: DialogueState) => isOpening(d.current ?? d.queue[0]);

/** A recorded line stays up as long as it takes to say. */
const seconds = (id: string) => {
  const read = id.startsWith('card.') ? 3 : lineSeconds(script[id as LineId].text);
  return Math.max(read, (VOICE_LINES[id]?.duration ?? 0) + 0.4);
};

/** Time actually played. Kept outside the store so it does not redraw the interface each frame. */
let played = 0;
/** Where to get up after being caught. */
let safe = { x: SPAWN.x, z: SPAWN.z, yaw: SPAWN.yaw as number };

export function readSave(): Save | null {
  try {
    const save = parseSave(localStorage.getItem(SAVE_KEY));
    return save && !save.story.escaped ? save : null;
  } catch {
    return null;
  }
}

function writeSave(story: StoryState) {
  try {
    if (story.escaped) return localStorage.removeItem(SAVE_KEY);
    const save: Save = {
      version: 1,
      story: { ...story, playSeconds: played },
      // A game saved during the opening resumes facing the village.
      checkpoint: { x: body.x, z: body.z, yaw: inIntro(useGame.getState().dialogue) ? SPAWN.yaw : body.yaw },
      safe,
      // Dead is not a state to resume into.
      health: useVitals.getState().v.health || COMBAT.maxHealth,
      score: useScore.getState().score,
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // Private browsing may refuse storage. The game still plays; it just cannot resume.
  }
}

function noticeFor(out: Outcome, before: StoryState): string | undefined {
  if (out.notice) return out.notice;
  if (out.events.includes('radio-static')) return '[ Radio static ]';
  if (out.events.includes('power-on')) return 'The generator is running';
  if (out.events.includes('door-open')) return 'The church is unlocked';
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

interface Game {
  story: StoryState;
  dialogue: DialogueState;
  /** What the interact button would act on right now. */
  target: Target | null;
  notice: { text: string; left: number } | null;
  action: StoryAction | null;
  newGame: () => void;
  resume: (save: Save) => void;
  setTarget: (target: Target | null) => void;
  act: () => void;
  torch: () => void;
  skipIntro: () => void;
  tick: (dt: number) => void;
  checkpoint: () => void;
  /** Uses a bandage, if there is one and something to heal. */
  heal: () => void;
  /** The player has been brought down: back to where progress was last made. */
  fall: () => void;
}

export const useGame = create<Game>((set, get) => ({
  story: newStory(),
  dialogue: SILENCE,
  target: null,
  notice: null,
  action: null,

  newGame: () => {
    played = 0;
    safe = { x: SPAWN.x, z: SPAWN.z, yaw: SPAWN.yaw };
    useVitals.getState().reset();
    useScore.getState().load();
    // The narration starts looking aside and slowly comes round to the village.
    placePlayer(SPAWN.x, SPAWN.z, SPAWN.yaw + 0.55, 0.16);
    set({ story: newStory(), dialogue: say(SILENCE, OPENING), target: null, notice: null });
    writeSave(get().story);
  },

  resume: ({ story, checkpoint, safe: at, health, score }) => {
    played = story.playSeconds;
    safe = at ?? { x: SPAWN.x, z: SPAWN.z, yaw: SPAWN.yaw };
    useVitals.getState().reset(health);
    useScore.getState().load(score);
    placePlayer(checkpoint.x, checkpoint.z, checkpoint.yaw);
    set({ story, dialogue: SILENCE, target: null, notice: null });
  },

  setTarget: (target) => {
    if (target !== get().target) set({ target });
  },

  act: () => {
    const { story, target, dialogue } = get();
    if (!target || inIntro(dialogue)) return;
    const out = interact(story, target);
    const next = { ...out.state, playSeconds: played };
    const text = noticeFor(out, story);
    const events: StoryAction['events'] =
      next.flashlightOn && !story.flashlightOn ? [...out.events, 'torch-on'] : out.events;
    set({
      story: next,
      // The ending speaks for itself: anything still waiting to be said is dropped.
      dialogue: say(next.escaped ? SILENCE : dialogue, out.lines),
      target: null,
      action: { events, gained: next.items.find((item) => !story.items.includes(item)) },
      ...(text && { notice: { text, left: NOTICE_SECONDS } }),
    });
    const scoring = useScore.getState();
    for (const [kind, id] of storyAwards(story, next)) scoring.add(kind, id);
    if (next.escaped) scoring.finish();
    safe = { x: body.x, z: body.z, yaw: body.yaw };
    writeSave(next);
    if (next.escaped) completeWorld(1);
  },

  torch: () => {
    const story = toggleFlashlight(get().story);
    if (story === get().story) return;
    set({ story, action: { events: [story.flashlightOn ? 'torch-on' : 'torch-off'] } });
    writeSave(story);
  },

  skipIntro: () => {
    const { dialogue } = get();
    if (!inIntro(dialogue)) return;
    placePlayer(SPAWN.x, SPAWN.z, SPAWN.yaw);
    set({ dialogue: { current: null, remaining: 0, queue: dialogue.queue.filter((id) => !isOpening(id)) } });
  },

  tick: (dt) => {
    const { story, dialogue, notice } = get();
    if (!story.escaped && !inIntro(dialogue)) played += dt;
    const next = advance(dialogue, dt, seconds);
    const left = notice ? notice.left - dt : 0;
    if (next !== dialogue || notice) {
      set({ dialogue: next, notice: notice && left > 0 ? { text: notice.text, left } : null });
    }
    if (story.escaped && !next.current && !next.queue.length) useApp.getState().setPhase('complete');
  },

  checkpoint: () => writeSave(get().story),

  heal: () => {
    const { story, dialogue } = get();
    if (inIntro(dialogue) || story.escaped || bandages(story) < 1 || !useVitals.getState().heal()) return;
    const next = { ...story, healsUsed: story.healsUsed + 1 };
    set({ story: next, notice: { text: `Bandaged: +${COMBAT.healAmount} health`, left: NOTICE_SECONDS } });
    writeSave(next);
  },

  fall: () => {
    const story = { ...get().story, timesCaught: get().story.timesCaught + 1, playSeconds: played };
    placePlayer(safe.x, safe.z, safe.yaw);
    set({ story, dialogue: SILENCE, target: null, notice: null });
    writeSave(story);
  },
}));
