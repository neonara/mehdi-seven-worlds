/**
 * The rules of Level 1. State holds only facts; prompts, the objective and the
 * Watcher's stage are all derived from them, so they cannot drift apart.
 * No three.js or React: every change is a pure function, tested in Node.
 */
import type script from '../../../data/level01.dialogue.json';
import { BOSS } from '../boss.config';

export type LineId = keyof typeof script;

export const COMPONENTS = ['fuse', 'canister', 'gear'] as const;
export type Component = (typeof COMPONENTS)[number];
export type Item = 'flashlight' | Component | 'key' | 'fragment';

/** Bandages, found by searching shelves. */
export const SUPPLIES = ['supplies-house-a', 'supplies-house-b', 'supplies-garage'] as const;
export type Supply = (typeof SUPPLIES)[number];

export const COMPONENT_NAMES: Record<Component, string> = {
  fuse: 'fuse',
  canister: 'fuel canister',
  gear: 'mechanical gear',
};

export type Target =
  | 'flashlight'
  | 'radio'
  | Component
  | Supply
  | 'generator'
  | 'key'
  | 'church-door'
  | 'note'
  | 'bell'
  | 'fragment';

/** What the presentation layer should play or animate. */
export type StoryEvent = 'pickup' | 'radio-static' | 'install' | 'power-on' | 'locked' | 'door-open' | 'bell-rung';

export interface StoryState {
  items: readonly Item[];
  installed: readonly Component[];
  radioHeard: boolean;
  generatorOn: boolean;
  churchOpen: boolean;
  noteRead: boolean;
  /** How much of the bell has been rung, 0 to 1. Rung once it reaches 1, and not before. */
  bellProgress: number;
  bellRung: boolean;
  /** The monster that rises once the bell has rung. Nothing sets it before Stage E. */
  bossDefeated: boolean;
  /** The fragment is taken and the ending is showing: World 1 is done. */
  complete: boolean;
  flashlightOn: boolean;
  /** Whether the steel pipe has been taken from the garage floor. */
  weapon: boolean;
  /** Shelves already searched, and how many bandages have been used. */
  supplies: readonly Supply[];
  healsUsed: number;
  /** Time spent playing; paused time is not added. */
  playSeconds: number;
  timesSpotted: number;
  /** Enterable buildings the player has been inside, by id: what the map may show. */
  explored: readonly string[];
  /** Monsters brought down, by id. Nothing in the game adds to it yet. */
  foesDown: readonly string[];
  /** The third weapon brought the Watcher back for a fight: it hunts wherever the story has got to, until it is killed or the bell rings. */
  watcherBack: boolean;
}

export const newStory = (): StoryState => ({
  items: [],
  installed: [],
  radioHeard: false,
  generatorOn: false,
  churchOpen: false,
  noteRead: false,
  bellProgress: 0,
  bellRung: false,
  bossDefeated: false,
  complete: false,
  flashlightOn: false,
  weapon: false,
  supplies: [],
  healsUsed: 0,
  playSeconds: 0,
  timesSpotted: 0,
  explored: [],
  foesDown: [],
  watcherBack: false,
});

export interface Outcome {
  state: StoryState;
  lines: readonly LineId[];
  events: readonly StoryEvent[];
  /** A system message that is not part of the script. */
  notice?: string;
}

const has = (s: StoryState, item: Item) => s.items.includes(item);
const isComponent = (t: Target): t is Component => (COMPONENTS as readonly string[]).includes(t);
const isSupply = (t: Target): t is Supply => (SUPPLIES as readonly string[]).includes(t);
export const bandages = (s: StoryState) => s.supplies.length - s.healsUsed;
export const componentsFound = (s: StoryState) => COMPONENTS.filter((c) => has(s, c)).length;
const allInstalled = (s: StoryState) => COMPONENTS.every((c) => s.installed.includes(c));
const installable = (s: StoryState) => COMPONENTS.find((c) => has(s, c) && !s.installed.includes(c));

export function componentStatus(s: StoryState) {
  return COMPONENTS.map((id) => ({
    id,
    name: COMPONENT_NAMES[id],
    status: s.installed.includes(id) ? ('installed' as const) : has(s, id) ? ('carried' as const) : ('missing' as const),
  }));
}

/** Whether the fragment may be taken: the bell has rung and, once it exists, the monster is down. */
const fragmentReady = (s: StoryState) => s.bellRung && (!BOSS.enabled || s.bossDefeated) && !has(s, 'fragment');

/** The interaction prompt for a target, or null when there is nothing to do there. */
export function prompt(s: StoryState, target: Target): string | null {
  if (s.complete) return null;
  if (isSupply(target)) return s.supplies.includes(target) ? null : 'Search the shelf';
  if (isComponent(target)) return has(s, target) ? null : `Take the ${COMPONENT_NAMES[target]}`;
  switch (target) {
    case 'flashlight':
      return has(s, 'flashlight') ? null : 'Take the flashlight';
    case 'radio':
      return 'Use the radio';
    case 'generator': {
      if (s.generatorOn) return null;
      const next = installable(s);
      if (next) return `Install the ${COMPONENT_NAMES[next]}`;
      return allInstalled(s) ? 'Start the generator' : 'Examine the generator';
    }
    case 'key':
      return s.generatorOn && !has(s, 'key') ? 'Take the church key' : null;
    case 'church-door':
      if (s.churchOpen) return null;
      return has(s, 'key') ? 'Unlock the church' : 'Open the door';
    case 'note':
      return s.churchOpen && !s.noteRead ? 'Read the note' : null;
    case 'bell':
      return s.churchOpen && s.generatorOn && !s.bellRung ? 'Ring the bell' : null;
    case 'fragment':
      return fragmentReady(s) ? 'Take the key fragment' : null;
  }
}

/** Applies one press of the interact button. A target with no prompt does nothing. */
export function interact(s: StoryState, target: Target): Outcome {
  const out = (patch: Partial<StoryState>, lines: LineId[] = [], events: StoryEvent[] = [], notice?: string): Outcome => ({
    state: { ...s, ...patch },
    lines,
    events,
    notice,
  });
  if (prompt(s, target) === null) return out({});
  const take = (item: Item) => ({ items: [...s.items, item] });

  if (isSupply(target)) {
    return out({ supplies: [...s.supplies, target] }, [], ['pickup'], 'Found a bandage');
  }

  if (isComponent(target)) {
    const count = componentsFound(s) + 1;
    return out(take(target), [`part.${count}` as LineId], ['pickup']);
  }

  switch (target) {
    case 'flashlight':
      return out({ ...take('flashlight'), flashlightOn: true }, ['flashlight.got', 'flashlight.note'], ['pickup']);
    case 'radio': {
      const lines: LineId[] = ['radio.1', 'radio.2', 'radio.3', 'radio.4', 'radio.5'];
      if (!s.radioHeard) lines.push('radio.note1', 'radio.note2');
      return out({ radioHeard: true }, lines, ['radio-static']);
    }
    case 'generator': {
      const next = installable(s);
      if (next) {
        const installed = [...s.installed, next];
        const after = { ...s, installed };
        const lines: LineId[] = allInstalled(after)
          ? ['gen.ready1', 'gen.ready2']
          : installable(after)
            ? []
            : ['gen.missing1', 'gen.missing2'];
        return out({ installed }, lines, ['install']);
      }
      if (!allInstalled(s)) return out({}, ['gen.missing1', 'gen.missing2'], ['locked']);
      return out({ generatorOn: true }, ['gen.on1', 'gen.on2'], ['power-on']);
    }
    case 'key':
      return out(take('key'), ['key.got'], ['pickup']);
    case 'church-door':
      return has(s, 'key') ? out({ churchOpen: true }, [], ['door-open']) : out({}, ['church.locked'], ['locked']);
    case 'note':
      return out({ noteRead: true }, ['note.1', 'note.2', 'note.3', 'note.4', 'basement']);
    // The bell is worked by holding, a little at a time: see `ringBell`. Pressing does nothing.
    case 'bell':
      return out({});
    case 'fragment':
      return out({ ...take('fragment'), complete: true }, ENDING, ['pickup']);
  }
}

/** The ending message, word for word, one title card to a sentence. */
export const ENDING: LineId[] = ['end.1', 'end.2', 'end.3', 'end.4'];

/**
 * Pulls the bell rope up to `progress` (0 to 1). It never goes back, so being
 * driven off the rope loses nothing; at 1 the bell has rung.
 */
export function ringBell(s: StoryState, progress: number): Outcome {
  if (prompt(s, 'bell') === null) return { state: s, lines: [], events: [] };
  const bellProgress = Math.min(1, Math.max(s.bellProgress, progress));
  if (bellProgress >= 1) return { state: { ...s, bellProgress, bellRung: true, watcherBack: false }, lines: [], events: ['bell-rung'] };
  return { state: { ...s, bellProgress }, lines: [], events: [] };
}

/**
 * The objectives in order, each with whether it is done. Derived from the same
 * facts as `objective`, so the two cannot disagree. Only the done ones and the
 * current one are shown to the player: the rest would give the story away.
 */
export function objectiveLog(s: StoryState): { id: string; label: string; done: boolean }[] {
  const found = componentsFound(s);
  return [
    { id: 'light', label: 'Find a light', done: has(s, 'flashlight') },
    { id: 'houses', label: 'Search the houses', done: s.radioHeard || found > 0 },
    { id: 'parts', label: 'Find the generator components', done: found === COMPONENTS.length },
    { id: 'install', label: 'Install the components in the church generator', done: allInstalled(s) },
    { id: 'power', label: 'Start the generator', done: s.generatorOn },
    { id: 'key', label: 'Take the church key', done: has(s, 'key') },
    { id: 'door', label: 'Unlock the church', done: s.churchOpen },
    { id: 'bell', label: 'Ring the bell', done: s.bellRung },
    ...(BOSS.enabled ? [{ id: 'boss', label: 'Defeat the monster', done: s.bossDefeated }] : []),
    { id: 'fragment', label: 'Take the key fragment', done: has(s, 'fragment') },
  ];
}

export function toggleFlashlight(s: StoryState): StoryState {
  return has(s, 'flashlight') ? { ...s, flashlightOn: !s.flashlightOn } : s;
}

export function objective(s: StoryState): string | null {
  if (s.complete) return null;
  if (!s.generatorOn) {
    const found = componentsFound(s);
    if (!has(s, 'flashlight')) return 'Find a light';
    if (!s.radioHeard && found < 3) return 'Search the houses';
    if (found < 3) return `Find the generator components (${found}/3)`;
    if (!allInstalled(s)) return 'Install the components in the church generator';
    return 'Start the generator';
  }
  if (!has(s, 'key')) return 'Take the church key';
  if (!s.churchOpen) return 'Unlock the church';
  if (!s.bellRung) return 'Ring the bell';
  if (BOSS.enabled && !s.bossDefeated) return 'Defeat the monster';
  return 'Take the key fragment';
}

/**
 * How present the Watcher is: a distant glimpse after the first component, a
 * hunter after the second, driven off by the bell. (`farewell`, a last far
 * sighting, is still in its brain but no story step asks for it any more.)
 */
export type WatcherStage = 'absent' | 'glimpse' | 'hunting' | 'repelled' | 'farewell';

/** How many weapons bring the Watcher back. */
export const COMEBACK_WEAPONS = 3;

/** The third weapon is in hand: the Watcher returns for a fight, even from the dead. */
export const bringBack = (s: StoryState): StoryState => ({ ...s, foesDown: s.foesDown.filter((f) => f !== 'watcher'), watcherBack: true });

export function watcherStage(s: StoryState): WatcherStage {
  if (s.foesDown.includes('watcher')) return 'absent';
  if (s.watcherBack) return 'hunting';
  // The bell drives it away, and nothing else does.
  if (s.bellRung) return 'repelled';
  const found = componentsFound(s);
  return found === 0 ? 'absent' : found === 1 ? 'glimpse' : 'hunting';
}

export function completionSummary(s: StoryState) {
  const total = Math.floor(s.playSeconds);
  return {
    time: `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`,
    components: `${componentsFound(s)} / 3`,
    radioHeard: s.radioHeard,
    timesSpotted: s.timesSpotted,
  };
}
