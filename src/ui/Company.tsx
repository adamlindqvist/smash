import type { CSSProperties } from 'react';
import { looks } from '../character/looks';
import { useScore } from '../config/score';
import { PHASE, ROLE, useSeek } from '../config/seek';
import { useSession } from '../config/session';
import { useLink } from '../net/link';
import { link } from '../net/multiplayer';
import { Magnifier } from './Seek';
import './menu.css';

const hex = (color: number) => `#${color.toString(16).padStart(6, '0')}`;

/** Somebody's coins; nothing until they are known. */
const Count = ({ of: coins }: { of: number | undefined }) => (coins === undefined ? null : <span className="count">{coins}</span>);

/** Who is in town: a dot in each player's colour with his coins beside it, or a crossed-out antenna while there is no contact. */
export function Company() {
  const together = useSession((s) => s.screen === 'looks' || (s.screen === 'playing' && s.mode === 'multiplayer')), playing = useSession((s) => s.screen === 'playing');
  const { status, members } = useLink(), { mine, theirs } = useScore();
  const seek = useSeek(), live = playing && (seek.phase === PHASE.hide || seek.phase === PHASE.seek), hides = (since: number) => seek.players.some((p) => p.since === since && p.role === ROLE.hiding);
  if (!together) return null;
  const me = members.find((m) => m.id === link.id), players = members.filter((m) => m.look), place = playing ? 'company beside-home' : 'company';
  if (status !== 'open' || !me) return (
    <div className={`${place} lost`} role="status" aria-label={status === 'full' ? 'Fullt, försöker igen' : 'Ingen kontakt, försöker igen'}>
      <svg viewBox="0 0 100 100" fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round">
        <path d="M18 44a46 46 0 0 1 64 0M32 59a26 26 0 0 1 36 0" />
        <circle cx="50" cy="75" r="4" fill="#fff" />
        <path d="M22 18 78 86" stroke="#ff4b3a" strokeWidth="11" />
      </svg>
    </div>
  );
  return (
    <div className={place} role="status" aria-label={`${players.length} i stan`}>
      {players.map((m) => (
        // Hollow: he has another version of the game and cannot be seen.
        <span key={m.id} className="player">
          <span
            className={`${me.look && m.world !== me.world ? 'dot apart' : m === me ? 'dot me' : 'dot'}${live ? (hides(m.since) ? ' hides' : ' seeks') : ''}`} style={{ '--skin': hex(looks[m.look!].skin) } as CSSProperties}
          >
            {live && !hides(m.since) && <svg viewBox="0 0 100 100"><Magnifier /></svg>}
          </span>
          {playing && <Count of={m === me ? mine : theirs[m.id]} />}
        </span>
      ))}
    </div>
  );
}
