import { create } from 'zustand';

interface Score {
  /** This player's coins in this round. */
  mine: number;
  /** The others', by who they are on the line. */
  theirs: Readonly<Record<string, number>>;
  earn(coins: number): void;
  hear(id: string, coins: number): void;
  /** A new round. */
  clear(): void;
}

/** Everybody counts their own coins and tells the others how many there are, so a lost message or a late arrival cannot make them disagree. */
export const useScore = create<Score>((set, get) => ({
  mine: 0,
  theirs: {},
  earn: (coins) => set({ mine: get().mine + coins }),
  hear: (id, coins) => { if (get().theirs[id] !== coins) set({ theirs: { ...get().theirs, [id]: coins } }); },
  clear: () => set({ mine: 0, theirs: {} }),
}));
