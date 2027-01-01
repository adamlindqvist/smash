import { create } from 'zustand';

/** Whether the menu with all his hats is open. The game goes on behind it, but nobody steers him. */
export const useWardrobe = create<{ open: boolean; show(open: boolean): void }>((set) => ({ open: false, show: (open) => set({ open }) }));
