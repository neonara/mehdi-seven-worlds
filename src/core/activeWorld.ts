/**
 * Which world is loaded. World 1 is the default, so everything that existed before World 2 behaves as it did until
 * another world is entered. Code that belongs to one world checks this before it reads or writes that world's state.
 */
import { create } from 'zustand';

export const useWorld = create<{ number: number; enter: (number: number) => void }>((set) => ({
  number: 1,
  enter: (number) => set({ number }),
}));

export const activeWorld = () => useWorld.getState().number;

/** Worlds in which Mehdi can fight: World 2 has no enemies yet, so its buttons and clicks stay plain. */
export const hasCombat = (number: number) => number !== 2;
