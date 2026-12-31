import { useSession } from '../config/session';
import { Link, useLink } from './link';

const RELAY = 'wss://smash-relay.adamlindqvist.workers.dev';

/** Only a page from this computer may use another relay (?relay=…), so that no link can lead the published game astray. */
function relayAddress(): string {
  const wanted = new URLSearchParams(location.search).get('relay');
  return wanted && ['localhost', '127.0.0.1'].includes(location.hostname) ? wanted : RELAY;
}

/** The one line to the others. */
export const link = new Link(relayAddress());

/** Lets the line follow what is chosen in the menu. `world` says which town this iPad has. */
export function connectSession(world: string): () => void {
  const follow = ({ screen, mode, look }: ReturnType<typeof useSession.getState>) => {
    if (screen === 'looks') link.enter();
    else if (screen === 'playing' && mode === 'multiplayer') link.begin(look, world);
    else link.leave();
  };
  const stopSession = useSession.subscribe((now, before) => { if (now.screen !== before.screen) follow(now); });
  const stopLink = useLink.subscribe(({ members }) => {
    const me = members.find((m) => m.id === link.id), { screen, mode, look, wear } = useSession.getState();
    // Somebody was quicker to take this colour, so the relay handed out another.
    if (screen === 'playing' && mode === 'multiplayer' && me?.look && me.look !== look) wear(me.look);
    const other = members.find((m) => m.id !== link.id && m.look && m.world !== world);
    if (screen === 'playing' && mode === 'multiplayer' && other) refreshOnce(other.world);
  });
  return () => { stopSession(); stopLink(); link.leave(); };
}

/** One of the iPads still shows an older version of the game. Loading the page again fetches the new one; trying more than once would not help. */
function refreshOnce(theirs: string): void {
  const KEY = 'smash.refreshed';
  try {
    if (sessionStorage.getItem(KEY) === theirs) return;
    sessionStorage.setItem(KEY, theirs);
  } catch { return; }
  location.reload();
}
