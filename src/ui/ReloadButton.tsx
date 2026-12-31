import { useSession } from '../config/session';
import { fetchNewer, useNewer } from '../net/freshness';
import { HoldButton } from './HoldButton';
import { TapButton } from './TapButton';

const LABEL = 'Hämta nya versionen';

/** Shown when there is a newer version of the game. During play it must be held, since the town starts over. */
export function ReloadButton() {
  const newer = useNewer((s) => s.build !== null), screen = useSession((s) => s.screen);
  if (!newer || screen === 'looks') return null; // the way back is in the same corner
  const arrow = (
    <g fill="none" stroke="#fff" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round">
      <path d="M72 62a25 25 0 1 1-3-28" />
      <path d="M72 19v17H55" />
    </g>
  );
  if (screen === 'playing') return <HoldButton label={LABEL} className="reload" onHeld={fetchNewer}>{arrow}</HoldButton>;
  return <TapButton label={LABEL} className="round reload" onTap={fetchNewer}><svg viewBox="0 0 100 100">{arrow}</svg></TapButton>;
}
