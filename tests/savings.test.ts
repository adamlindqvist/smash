import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fullness, HAT_NAMES, PRICES, priceOf, readSavings, useSavings } from '../src/config/savings';

const stored = new Map<string, string>();
beforeEach(() => {
  stored.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => stored.set(k, v) });
  useSavings.setState({ coins: 0, hats: [], worn: null });
});
const fromStore = () => readSavings([...stored.values()][0] ?? null), { put, open } = useSavings.getState();

describe('savings', () => {
  it('cost what was agreed', () => { expect(PRICES).toEqual([25, 50, 100, 125, 150, 200]); });

  it('are stored for every coin, and survive a restart', () => {
    for (let i = 1; i <= 7; i++) { put(1); expect(fromStore().coins).toBe(i); }
  });

  it('give a hat for a full piggy bank only, put it on, and keep what was left over', () => {
    put(24);
    expect(open()).toBeNull();
    expect(useSavings.getState().coins).toBe(24);
    put(4);
    expect(fullness(useSavings.getState())).toBe(1);
    expect(open()).toBe('fire');
    expect(fromStore()).toEqual({ coins: 3, hats: ['fire'], worn: 'fire' });
    expect(priceOf(useSavings.getState())).toBe(50);
  });

  it('give all six hats, one after the other, for 650 coins', () => {
    put(650);
    expect(HAT_NAMES.map(() => open())).toEqual(['fire', 'propeller', 'pirate', 'crown', 'chef', 'viking']);
    expect(fromStore()).toEqual({ coins: 0, hats: [...HAT_NAMES], worn: 'viking' });
  });

  it('remember which hat he chose, but only one that he has', () => {
    const { wear } = useSavings.getState();
    put(75);
    open();
    open();
    wear('fire');
    expect(fromStore().worn).toBe('fire');
    wear('crown');
    expect(fromStore().worn).toBe('fire');
    wear(null);
    expect(fromStore()).toEqual({ coins: 0, hats: ['fire', 'propeller'], worn: null });
  });

  it('go on when there are no more hats', () => {
    useSavings.setState({ coins: 1000, hats: HAT_NAMES, worn: null });
    expect(open()).toBeNull();
    expect(useSavings.getState().coins).toBe(1000 - priceOf({ hats: HAT_NAMES }));
    expect(useSavings.getState().worn).toBeNull();
  });

  it('do not trust what was stored', () => {
    const nothing = { coins: 0, hats: [], worn: null };
    for (const bad of [null, '', 'hello', 'null', '7', '[]', '{"coins":-5}', '{"coins":"9"}', '{"coins":1e999}', '{"hats":"fire","worn":"fire"}', '{"hats":["toString"],"worn":"toString"}', '{"worn":"fire"}']) expect(readSavings(bad), String(bad)).toEqual(nothing);
    expect(readSavings('{"coins":3,"hats":["fire","fire","ufo"],"worn":"ufo"}')).toEqual({ coins: 3, hats: ['fire'], worn: null });
  });
});
