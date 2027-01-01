import type { CSSProperties } from 'react';
import { LOOK_NAMES, looks, type LookName } from '../character/looks';
import { rememberedLook, useSession } from '../config/session';
import { useLink } from '../net/link';
import { link } from '../net/multiplayer';
import { TapButton } from './TapButton';
import './menu.css';

const files = import.meta.glob<string>('./portraits/*.webp', { eager: true, import: 'default', query: '?url' });
export const Portrait = ({ look }: { look: LookName }) => <img className="portrait" src={files[`./portraits/${look}.webp`]} alt="" draggable={false} />;

const NAMES: Record<LookName, string> = { green: 'Grön', blue: 'Blå', red: 'Röd', purple: 'Lila', yellow: 'Gul', pink: 'Rosa' };

/** Lies on top of the town until somebody has chosen how to play. Pictures only: the player cannot read. */
export function Menu() {
  const { screen, playLocal, chooseLook, playMultiplayer, backToStart } = useSession(), members = useLink((s) => s.members);
  if (screen === 'playing') return null;
  if (screen === 'start') return (
    <div className="menu start" key="start">
      <TapButton label="Spela lokalt" className="card local" onTap={playLocal}><Portrait look="green" /></TapButton>
      <TapButton label="Spela multiplayer" className="card together" onTap={chooseLook}><Portrait look="blue" /><Portrait look="green" /></TapButton>
    </div>
  );
  const back = (
    <TapButton label="Tillbaka" className="round back" onTap={backToStart}>
      <svg viewBox="0 0 100 100"><path d="M60 24 32 50l28 26" fill="none" stroke="#fff" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </TapButton>
  );
  const last = rememberedLook(), taken = new Set(members.filter((m) => m.id !== link.id).map((m) => m.look));
  return (
    <div className="menu looks" key="looks">
      {back}
      {LOOK_NAMES.map((look) => (
        <TapButton
          key={look} label={NAMES[look]} className="card look" current={look === last && !taken.has(look)} disabled={taken.has(look)} onTap={() => playMultiplayer(look)}
        >
          <span className="disc" style={{ '--skin': `#${looks[look].skin.toString(16).padStart(6, '0')}` } as CSSProperties} />
          <Portrait look={look} />
        </TapButton>
      ))}
    </div>
  );
}
