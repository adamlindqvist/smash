import { useEffect, useRef } from 'react';
import { fullness, useSavings } from '../config/savings';
import { useScore } from '../config/score';
import { useSession } from '../config/session';
import { HatButton } from './Wardrobe';
import './menu.css';
import './ui.css';

/** Where the gold begins in an empty piggy bank, how far up it goes in one that is nearly full, and in a full one: a clear difference. */
const BOTTOM = 84, NEARLY = 36, TOP = 20;
const BODY = 'M14 52c0-19 17-29 38-29 9 0 16 2 22 5l12-6-2 15c4 4 6 7 7 11h6v17h-8c-3 5-7 8-12 11v9H63v-6H42v6H28V75c-9-5-14-13-14-23Z';

/** Fills up with gold, a little for every coin. It makes more of a fuss at every quarter, and cannot stand still when it is full. */
function Piggy() {
  const saved = useSavings((s) => s.coins), full = useSavings(fullness), hopper = useRef<HTMLDivElement>(null), before = useRef(saved), quarter = Math.floor(full * 4), level = full === 1 ? TOP : BOTTOM - (BOTTOM - NEARLY) * full;
  useEffect(() => {
    if (saved > before.current) hopper.current?.animate([{}, { transform: 'translateY(-9px) scale(1.18)', offset: 0.35 }, {}], { duration: 260, easing: 'ease-out' });
    before.current = saved;
  }, [saved]);
  return (
    <div ref={hopper}><svg key={quarter} className={full === 1 ? 'piggy full' : quarter ? 'piggy quarter' : 'piggy'} viewBox="0 0 104 100" role="img" aria-label={`Spargris, ${Math.floor(full * 100)} %`}>
      <clipPath id="piggy-body"><path d={BODY} /></clipPath>
      <path d={BODY} fill="#ffd3e4" />
      <g clipPath="url(#piggy-body)"><rect className="gold" x="0" y="0" width="104" height="100" fill="#ffc814" style={{ transform: `translateY(${level}px)` }} /></g>
      <path d={BODY} fill="none" stroke="#e8609a" strokeWidth="6" strokeLinejoin="round" />
      <path d="M40 31q10-3 20 0" fill="none" stroke="#8f2f5c" strokeWidth="5" strokeLinecap="round" />
      <path d="M13 50q-9-2-6-10" fill="none" stroke="#e8609a" strokeWidth="5" strokeLinecap="round" />
      <circle cx="75" cy="45" r="4.500" fill="#15181c" />
    </svg></div>
  );
}

/** How many coins this player has smashed together, and the piggy bank that they also go into. */
export function Purse() {
  const playing = useSession((s) => s.screen === 'playing'), coins = useScore((s) => s.mine);
  if (!playing) return null;
  return (
    <div className="purse">
      {/* A new key starts the little hop over again. */}
      <div className={coins ? 'coins earned' : 'coins'} key={coins} role="img" aria-label={`${coins} mynt`}>
        <svg viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="44" fill="#ffc814" stroke="#f09a00" strokeWidth="9" />
          <path d="m50 21 8.200 17.700 19.400 2.300-14.300 13.300 3.700 19.200L50 64l-17 9.500 3.700-19.200L22.400 41l19.400-2.300Z" fill="#ffe766" stroke="#f09a00" strokeWidth="3" strokeLinejoin="round" />
        </svg>
        <span className="count">{coins}</span>
      </div>
      <Piggy />
      <HatButton />
    </div>
  );
}
