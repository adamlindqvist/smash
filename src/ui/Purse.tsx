import { useScore } from '../config/score';
import { useSession } from '../config/session';
import './menu.css';
import './ui.css';

/** How many coins this player has smashed together. */
export function Purse() {
  const playing = useSession((s) => s.screen === 'playing'), { mine: coins, dropped } = useScore();
  if (!playing) return null;
  return (
    // A new key starts the little hop over again.
    <div className={dropped ? 'purse dropped' : coins ? 'purse earned' : 'purse'} key={coins} role="img" aria-label={`${coins} mynt`}>
      <svg viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="44" fill="#ffc814" stroke="#f09a00" strokeWidth="9" />
        <path d="m50 21 8.200 17.700 19.400 2.300-14.300 13.300 3.700 19.200L50 64l-17 9.500 3.700-19.200L22.400 41l19.400-2.300Z" fill="#ffe766" stroke="#f09a00" strokeWidth="3" strokeLinejoin="round" />
      </svg>
      <span className="count">{coins}</span>
    </div>
  );
}
