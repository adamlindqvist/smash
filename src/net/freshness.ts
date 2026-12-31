import { create } from 'zustand';
import { hasMenu, useSession } from '../config/session';

declare const __BUILD__: string;

/** How often a page that is left open asks. */
const CHECK_MS = 5 * 60_000;

/** The newer version that has to be fetched by hand, for the button. */
export const useNewer = create<{ build: string | null }>(() => ({ build: null }));

const visited = () => new URL(location.href).searchParams.get('v') ?? '';

/** Loads the page again from an address that has not been used before, since that cannot come from any cache. */
function load(v: string): void {
  const url = new URL(location.href);
  url.searchParams.set('v', v);
  location.replace(url);
}

/** For the button. The address with only the version may have been tried already, so the time is added. */
export function fetchNewer(): void {
  const { build } = useNewer.getState();
  if (build) load(`${build}.${Date.now().toString(36)}`);
}

/**
 * Browsers may keep an old page for ten minutes, and an iPad's home screen for longer. Two iPads with different
 * versions cannot play together, so the game asks for the latest one. In the menu it is fetched at once. During play,
 * or when that did not help, there is a button instead.
 */
export function keepFresh(): void {
  if (import.meta.env.DEV || !hasMenu) return;
  const check = async () => {
    if (document.hidden) return;
    try {
      const answer = await fetch(`version.json?${Date.now()}`, { cache: 'no-store' }), { build } = (await answer.json()) as { build?: unknown };
      if (typeof build !== 'string') return;
      if (build === __BUILD__) useNewer.setState({ build: null });
      // Having been there already, trying again by itself could go on for ever.
      else if (useSession.getState().screen === 'playing' || visited().split('.')[0] === build) useNewer.setState({ build });
      else load(build);
    } catch { /* no network: play on with what there is */ }
  };
  void check();
  setInterval(() => void check(), CHECK_MS);
  document.addEventListener('visibilitychange', () => void check());
  useSession.subscribe((now, before) => { if (now.screen !== before.screen && now.screen !== 'playing') void check(); });
}
