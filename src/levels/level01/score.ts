/** This level's score: what the story's progress is worth, and the best so far. */
import { create } from 'zustand';
import { award, newScore, tickScore, type Award, type Score } from '../../core/combat/score';
import { COMPONENTS, type StoryState } from './story/story';

export const BEST_KEY = 'mehdi.level01.best';

/** What has just become true between two states of the story. */
export function storyAwards(before: StoryState, after: StoryState): [Award, string][] {
  const awards: [Award, string][] = [];
  for (const item of after.items) if (!before.items.includes(item)) awards.push(['item', item]);
  for (const id of after.supplies) if (!before.supplies.includes(id)) awards.push(['supply', id]);
  // The steel pipe is picked up outside the story's own items.
  if (after.weapon && !before.weapon) awards.push(['item', 'pipe']);
  const newly = (fact: (s: StoryState) => boolean) => fact(after) && !fact(before);
  // The radio and the note are the two things the level does not make you find.
  if (newly((s) => s.radioHeard)) awards.push(['secret', 'radio']);
  if (newly((s) => s.noteRead)) awards.push(['secret', 'note']);
  if (newly((s) => s.installed.length === COMPONENTS.length)) awards.push(['objective', 'installed']);
  if (newly((s) => s.generatorOn)) awards.push(['objective', 'power']);
  if (newly((s) => s.churchOpen)) awards.push(['objective', 'church']);
  if (newly((s) => s.bellRung)) awards.push(['objective', 'bell']);
  if (newly((s) => s.complete)) awards.push(['level', '1']);
  return awards;
}

export function bestScore(): number {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

interface Store {
  score: Score;
  /** Points of the latest award, for the HUD. */
  last: number;
  load: (score?: Score) => void;
  add: (kind: Award, id: string) => void;
  /** Takes points away, for something bought. What they were given for stays counted. */
  spend: (points: number) => void;
  tick: (dt: number) => void;
  /** Keeps the total if it is the best yet. */
  finish: () => void;
}

export const useScore = create<Store>((set, get) => ({
  score: newScore(),
  last: 0,
  load: (score) => set({ score: score ?? newScore(), last: 0 }),
  add: (kind, id) => {
    const out = award(get().score, kind, id);
    if (out.points) set({ score: out.score, last: out.points });
  },
  spend: (points) => set((s) => ({ score: { ...s.score, total: Math.max(0, s.score.total - points) }, last: 0 })),
  tick: (dt) => {
    const score = tickScore(get().score, dt);
    if (score !== get().score) set({ score });
  },
  finish: () => {
    try {
      if (get().score.total > bestScore()) localStorage.setItem(BEST_KEY, String(get().score.total));
    } catch {
      // Storage refused: the score is still shown.
    }
  },
}));
