import { create } from 'zustand';
import { load, save } from './storage';

/** In the order they come out of the piggy bank. */
export const HAT_NAMES = ['fire', 'propeller', 'pirate', 'crown', 'chef', 'viking'] as const;
export type HatName = (typeof HAT_NAMES)[number];

/** What the first hat costs, the second and so on. When there are no more hats to be had, there is only confetti in the piggy bank. */
export const PRICES = [25, 50, 100, 125, 150, 200] as const;

/** What stays on this iPad from one time to the next, unlike the coins of a round, see `useScore`. */
interface Saved {
  /** In the piggy bank. Goes on growing while the full one waits to be smashed, so that nothing is lost. */
  coins: number;
  hats: readonly HatName[];
  worn: HatName | null;
}
interface Savings extends Saved {
  put(coins: number): void;
  /** The full piggy bank was smashed. Says which hat was in it, if any, and he wears it from now on. */
  open(): HatName | null;
  /** Puts on one of his hats, or none. */
  wear(hat: HatName | null): void;
}

const KEY = 'smash.savings', NOTHING: Saved = { coins: 0, hats: [], worn: null };
const isHat = (name: unknown): name is HatName => HAT_NAMES.includes(name as HatName);

/** Nothing that was stored is trusted: it may come from another version, or from somebody who was curious. */
export function readSavings(text: string | null): Saved {
  try {
    const { coins, hats, worn } = JSON.parse(text ?? '{}') as Record<string, unknown>;
    const owned = Array.isArray(hats) ? HAT_NAMES.filter((name) => hats.includes(name)) : [];
    return { coins: Number.isSafeInteger(coins) && (coins as number) > 0 ? (coins as number) : 0, hats: owned, worn: isHat(worn) && owned.includes(worn) ? worn : null };
  } catch { return NOTHING; }
}

export const priceOf = ({ hats }: Pick<Saved, 'hats'>): number => PRICES[Math.min(hats.length, PRICES.length - 1)]!;
/** How full the piggy bank is, 0-1. */
export const fullness = (s: Pick<Saved, 'coins' | 'hats'>): number => Math.min(1, s.coins / priceOf(s));

export const useSavings = create<Savings>((set, get) => {
  const keep = (next: Saved) => { set(next); save(KEY, JSON.stringify(next)); };
  return {
    ...readSavings(load(KEY)),
    put(more) { const { coins, hats, worn } = get(); keep({ coins: coins + more, hats, worn }); },
    open() {
      const { coins, hats, worn } = get(), hat = HAT_NAMES.find((name) => !hats.includes(name)) ?? null;
      if (fullness(get()) < 1) return null;
      keep({ coins: coins - priceOf({ hats }), hats: hat ? [...hats, hat] : hats, worn: hat ?? worn });
      return hat;
    },
    wear(hat) { const { coins, hats } = get(); if (hat === null || hats.includes(hat)) keep({ coins, hats, worn: hat }); },
  };
});
