import { create } from 'zustand';

export type Phase = 'title' | 'loading' | 'ready' | 'playing' | 'paused' | 'error';

interface AppState {
  phase: Phase;
  /** 0..1, real completed steps only. */
  progress: number;
  error: string | null;
  setPhase: (phase: Phase) => void;
  setProgress: (progress: number) => void;
  fail: (error: string) => void;
}

export const useApp = create<AppState>((set) => ({
  phase: 'title',
  progress: 0,
  error: null,
  setPhase: (phase) => set({ phase }),
  setProgress: (progress) => set({ progress }),
  fail: (error) => set({ phase: 'error', error }),
}));
