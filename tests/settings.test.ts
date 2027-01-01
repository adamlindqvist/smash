import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { rememberedPace, rememberPace } from '../src/config/settings';

const DAY = 86_400_000, found = { quality: 'low', half: true, capped: false } as const;
let stored: Map<string, string>;
beforeEach(() => {
  stored = new Map();
  vi.stubGlobal('localStorage', { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => stored.set(k, v) });
});
afterEach(() => { vi.unstubAllGlobals(); });

it('remembers what suited the device, but not for ever', () => {
  expect(rememberedPace(DAY)).toBeNull();
  rememberPace(found, DAY);
  expect(rememberedPace(3 * DAY)).toEqual(found);
  expect(rememberedPace(9 * DAY)).toBeNull();
  expect(rememberedPace(0)).toBeNull(); // the clock was set back
});

it('starts afresh when there is rubbish in the storage, or none at all', () => {
  for (const rubbish of ['{', 'null', '{"quality":"toString","at":1}', '{"quality":"low"}']) {
    stored.set('smash.pace.2', rubbish);
    expect(rememberedPace(2), rubbish).toBeNull();
  }
  vi.stubGlobal('localStorage', { getItem() { throw new Error('off'); }, setItem() { throw new Error('off'); } });
  rememberPace(found);
  expect(rememberedPace()).toBeNull();
});
