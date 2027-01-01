import { create } from 'zustand';
import { isQualityName, startQuality, type Pace } from './quality';
import { load, save } from './storage';

interface Settings extends Pace { setPace(pace: Pace): void }

/** What was found out about a device. `capped`: no level got it above 30 fps, so there is no point in trying them all again. */
export interface Found extends Pace { capped: boolean }

const PACE = 'smash.pace.2' /* what was found out before the levels were changed no longer holds */, DAY = 86_400_000;
/** After this long the device gets another chance. It may just have been hot, or busy with something else. */
const REMEMBERED = 7 * DAY;

export function rememberPace({ quality, half, capped }: Found, now = Date.now()): void {
  save(PACE, JSON.stringify({ quality, half, capped, at: now }));
}

export function rememberedPace(now = Date.now()): Found | null {
  try {
    const { quality, half, capped, at } = JSON.parse(load(PACE) ?? '{}');
    return isQualityName(quality) && now >= at && now - at < REMEMBERED ? { quality, half: half === true, capped: capped === true } : null;
  } catch { return null; }
}

const params = new URLSearchParams(globalThis.location?.search ?? ''), requested = params.get('quality');
/** Tests and measurements decide for themselves: ?quality=low, and ?fps=30 to draw every other frame. */
const isFixed = params.has('quality') || params.has('fps') || params.has('test');
/** Whether the game looks for a level that suits the device, and what it found last time. */
export const adapts = !isFixed, found = adapts ? rememberedPace() : null;

const fresh = 'matchMedia' in globalThis ? startQuality(screen, matchMedia('(any-pointer: coarse)').matches) : 'medium';

export const useSettings = create<Settings>((set) => ({
  quality: isQualityName(requested) ? requested : found?.quality ?? fresh,
  half: found?.half ?? params.get('fps') === '30',
  setPace: ({ quality, half }) => set({ quality, half }),
}));
