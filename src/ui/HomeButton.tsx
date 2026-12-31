import { hasMenu, useSession } from '../config/session';
import { HoldButton } from './HoldButton';

/** Back to the start menu. Sits above the smash button's side, out of reach of busy thumbs. */
export function HomeButton() {
  const playing = useSession((s) => s.screen === 'playing'), goHome = useSession((s) => s.backToStart);
  if (!hasMenu || !playing) return null;
  return (
    <HoldButton label="Till menyn" className="home" onHeld={goHome}>
      <path d="M50 26 24 49h8v23h13V58h10v14h13V49h8Z" fill="#fff" stroke="#fff" strokeWidth="5" strokeLinejoin="round" />
    </HoldButton>
  );
}
