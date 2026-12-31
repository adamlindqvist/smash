import { useSession } from '../config/session';

declare const __BUILD__: string;

/**
 * Browsers may keep an old page for ten minutes, and an iPad's home screen for longer. Two iPads with different
 * versions cannot play together, so the game asks for the latest one, but only while the menu is up.
 */
export function keepFresh(): void {
  if (import.meta.env.DEV) return;
  const check = async () => {
    if (document.hidden || useSession.getState().screen === 'playing') return;
    try {
      const answer = await fetch(`version.json?${Date.now()}`, { cache: 'no-store' }), { build } = (await answer.json()) as { build?: unknown };
      const url = new URL(location.href);
      // An address that has not been used before cannot come from any cache. Having been there already, trying again would not help.
      if (typeof build !== 'string' || build === __BUILD__ || url.searchParams.get('v') === build) return;
      if (useSession.getState().screen === 'playing') return; // he was quicker
      url.searchParams.set('v', build);
      location.replace(url);
    } catch { /* no network: play on with what there is */ }
  };
  void check();
  document.addEventListener('visibilitychange', () => void check());
  useSession.subscribe((now, before) => { if (now.screen !== before.screen) void check(); });
}
