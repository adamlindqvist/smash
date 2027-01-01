import { useEffect, useRef } from 'react';
import { HAT_NAMES, useSavings, type HatName } from '../config/savings';
import { PHASE, useSeek } from '../config/seek';
import { useSession } from '../config/session';
import { useWardrobe } from '../config/wardrobe';
import { Portrait } from './Menu';
import { TapButton } from './TapButton';
import './wardrobe.css';

const files = import.meta.glob<string>('./hats/*.webp', { eager: true, import: 'default', query: '?url' });
const NAMES: Record<HatName, string> = { fire: 'Brandhjälm', propeller: 'Propellerkeps', pirate: 'Piratmössa', crown: 'Krona', chef: 'Kockmössa', viking: 'Vikingahjälm' };

/** Always there while he plays, except in the middle of hide and seek, when nobody has time for hats. */
const useCanOpen = () => { const playing = useSession((s) => s.screen === 'playing'), calm = useSeek((s) => s.phase === PHASE.over); return playing && calm; };

/** Opens the menu with his hats. Jumps for joy when there is a new one in it. */
export function HatButton() {
  const canOpen = useCanOpen(), show = useWardrobe((s) => s.show), count = useSavings((s) => s.hats.length), first = useRef(count);
  if (!canOpen) return null;
  return (
    <TapButton label="Hattar" className="hat-button" onTap={() => show(true)}>
      <svg key={count} className={count > first.current ? 'new' : undefined} viewBox="0 0 100 100" strokeLinejoin="round">
        <path d="M27 60c-3-26 8-37 23-37s26 11 23 37Z" fill="#fff" stroke="#fff" strokeWidth="5" />
        <path d="M26.500 60q23.500 9 47 0l-.5-10q-23 8-46 0Z" fill="#ff4b3a" />
        <path d="M12 62q38 15 76 0 2 13-38 13T12 62Z" fill="#fff" stroke="#fff" strokeWidth="5" />
      </svg>
    </TapButton>
  );
}

/**
 * All the hats in a row along the bottom, so that he can be seen wearing them above it. Those he has not got are grey shadows. A tap
 * puts one on, and another tap on the same one, or on the picture of him without a hat, takes it off.
 */
export function Wardrobe() {
  const canOpen = useCanOpen(), { open, show } = useWardrobe(), { hats, worn, wear } = useSavings(), look = useSession((s) => s.look), outside = useRef<number | null>(null);
  useEffect(() => { if (!canOpen) show(false); }, [canOpen, show]);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.code === 'Escape') show(false); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open, show]);
  if (!open || !canOpen) return null;
  return (
    <div
      className="wardrobe" role="dialog" aria-label="Hattar"
      // Anywhere beside it is a way out as well.
      onPointerDown={(e) => { outside.current = e.target === e.currentTarget ? e.pointerId : null; }}
      onPointerUp={(e) => { if (outside.current === e.pointerId && e.target === e.currentTarget) show(false); outside.current = null; }}
    >
      <div className="shelf">
        <TapButton label="Ingen hatt" className="hat bare" current={worn === null} onTap={() => wear(null)}><Portrait look={look} /></TapButton>
        {HAT_NAMES.map((name) => {
          const has = hats.includes(name);
          return (
            <TapButton key={name} label={has ? NAMES[name] : `${NAMES[name]}, inte än`} className="hat" current={worn === name} disabled={!has} onTap={() => wear(worn === name ? null : name)}>
              <img src={files[`./hats/${name}.webp`]} alt="" draggable={false} />
            </TapButton>
          );
        })}
        <TapButton label="Stäng" className="close" onTap={() => show(false)}>
          <svg viewBox="0 0 100 100"><path d="m32 32 36 36M68 32 32 68" fill="none" stroke="#fff" strokeWidth="14" strokeLinecap="round" /></svg>
        </TapButton>
      </div>
    </div>
  );
}
