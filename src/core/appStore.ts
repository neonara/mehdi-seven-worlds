import { create } from 'zustand';

export type Phase =
  | 'title'
  | 'worlds'
  | 'loading'
  | 'ready'
  | 'playing'
  | 'paused'
  | 'journal'
  | 'over'
  | 'complete'
  | 'error';

interface AppState {
  phase: Phase;
  /** 0..1, real completed steps only. */
  progress: number;
  error: string | null;
  /** How long the last load took, for testing on real devices. */
  loadMs: number;
  setPhase: (phase: Phase) => void;
  setProgress: (progress: number) => void;
  fail: (error: string) => void;
}

export const useApp = create<AppState>((set) => ({
  phase: 'title',
  progress: 0,
  error: null,
  loadMs: 0,
  setPhase: (phase) => set({ phase }),
  setProgress: (progress) => set({ progress }),
  fail: (error) => set({ phase: 'error', error }),
}));
