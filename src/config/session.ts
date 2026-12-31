import { create } from 'zustand';
import { isLookName, type LookName } from '../character/looks';

export type Screen = 'start' | 'looks' | 'playing';

interface Session {
  screen: Screen;
  /** Alone he is always green; with a friend everybody picks a colour. */
  mode: 'local' | 'multiplayer';
  look: LookName;
  playLocal(): void;
  /** Multiplayer begins with choosing a colour. */
  chooseLook(): void;
  playMultiplayer(look: LookName): void;
  /** Changes colour without remembering it. */
  wear(look: LookName): void;
  backToStart(): void;
}

const params = new URLSearchParams(globalThis.location?.search ?? '');
/** For tests and measurements the game starts at once. */
export const hasMenu = !['test', 'bot', 'debug'].some((p) => params.has(p));

const LOOK = 'smash.look';
// Storage can be switched off, and then nothing is remembered from one time to the next.
const load = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const save = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* it still works for this round */ } };

/** The colour picked last time on this iPad. */
export function rememberedLook(): LookName | null {
  const name = load(LOOK);
  return isLookName(name) ? name : null;
}

export const useSession = create<Session>((set) => ({
  screen: hasMenu ? 'start' : 'playing',
  mode: 'local',
  look: 'green',
  playLocal: () => set({ screen: 'playing', mode: 'local', look: 'green' }),
  chooseLook: () => set({ screen: 'looks' }),
  playMultiplayer: (look) => { save(LOOK, look); set({ screen: 'playing', mode: 'multiplayer', look }); },
  wear: (look) => set({ look }),
  backToStart: () => set({ screen: 'start' }),
}));
