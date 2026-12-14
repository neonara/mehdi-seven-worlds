import { create } from 'zustand';

/** Whether the map is up. It is drawn over the game, which carries on underneath. */
export const useMap = create<{ open: boolean; toggle: () => void; show: () => void; close: () => void }>((set) => ({
  open: false,
  toggle: () => set((s) => ({ open: !s.open })),
  show: () => set({ open: true }),
  close: () => set({ open: false }),
}));
