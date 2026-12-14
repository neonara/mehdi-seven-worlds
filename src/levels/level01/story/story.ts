/**
 * The rules of Level 1. State holds only facts; prompts, the objective and the
 * Watcher's stage are all derived from them, so they cannot drift apart.
 * No three.js or React: every change is a pure function, tested in Node.
 */
import type script from '../../../data/level01.dialogue.json';

export type LineId = keyof typeof script;

export const COMPONENTS = ['fuse', 'handle', 'switch'] as const;
export type Component = (typeof COMPONENTS)[number];
export type Item = 'flashlight' | Component | 'key';

/** Bandages, found by searching shelves. */
export const SUPPLIES = ['supplies-house-a', 'supplies-house-b', 'supplies-garage'] as const;
export type Supply = (typeof SUPPLIES)[number];

export const COMPONENT_NAMES: Record<Component, string> = {
  fuse: 'fuse',
  handle: 'generator handle',
  switch: 'power switch',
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
  | 'rear-gate';

/** What the presentation layer should play or animate. */
export type StoryEvent = 'pickup' | 'radio-static' | 'install' | 'power-on' | 'locked' | 'door-open' | 'gate-open';

export interface StoryState {
  items: readonly Item[];
  installed: readonly Component[];
  radioHeard: boolean;
  generatorOn: boolean;
  churchOpen: boolean;
  noteRead: boolean;
  escaped: boolean;
  flashlightOn: boolean;
  /** Shelves already searched, and how many bandages have been used. */
  supplies: readonly Supply[];
  healsUsed: number;
  /** Time spent playing; paused time is not added. */
  playSeconds: number;
  timesSpotted: number;
  timesCaught: number;
}

export const newStory = (): StoryState => ({
  items: [],
  installed: [],
  radioHeard: false,
  generatorOn: false,
  churchOpen: false,
  noteRead: false,
  escaped: false,
  flashlightOn: false,
  supplies: [],
  healsUsed: 0,
  playSeconds: 0,
  timesSpotted: 0,
  timesCaught: 0,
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

/** The interaction prompt for a target, or null when there is nothing to do there. */
export function prompt(s: StoryState, target: Target): string | null {
  if (s.escaped) return null;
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
    case 'rear-gate':
      return 'Open the gate';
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
    case 'rear-gate':
      if (!has(s, 'key')) return out({}, ['church.locked'], ['locked']);
      if (!s.noteRead) return out({}, [], ['locked'], 'Search the church before you leave.');
      return out({ escaped: true }, ['escape.1', 'escape.2'], ['gate-open']);
  }
}

export function toggleFlashlight(s: StoryState): StoryState {
  return has(s, 'flashlight') ? { ...s, flashlightOn: !s.flashlightOn } : s;
}

export function objective(s: StoryState): string | null {
  if (s.escaped) return null;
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
  if (!s.noteRead) return 'Search the church';
  return 'Leave through the rear gate';
}

/**
 * How present the Watcher is: a distant glimpse after the first component, a
 * hunter after the second, driven off by the bell, and a last far sighting once
 * the player is ready to leave.
 */
export type WatcherStage = 'absent' | 'glimpse' | 'hunting' | 'repelled' | 'farewell';

export function watcherStage(s: StoryState): WatcherStage {
  if (s.noteRead) return 'farewell';
  if (s.generatorOn) return 'repelled';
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
    timesCaught: s.timesCaught,
  };
}
