import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { looks, type LookName } from '../character/looks';
import { PHASE, ROLE, useSeek } from '../config/seek';
import { useSession } from '../config/session';
import type { InputState } from '../input/inputState';
import { useLink } from '../net/link';
import { zones, type Zone } from '../world/zones';
import { Portrait } from './Menu';
import { TapButton } from './TapButton';
import './menu.css';
import './seek.css';

/** Seconds until the wheel begins to run through the zones, when everybody has seen who seeks, and until it stops. */
const WHO = 1, WHERE = 2.8;

const skin = (look: LookName) => ({ '--skin': `#${looks[look].skin.toString(16).padStart(6, '0')}` }) as CSSProperties;

/** Somebody peeks over the edge of a box. */
export const Peek = () => (
  <g strokeLinejoin="round">
    <path d="M27 58V46a23 23 0 0 1 46 0v12Z" fill="#ffcf14" />
    <circle cx="41" cy="46" r="6.500" fill="#fff" /><circle cx="59" cy="46" r="6.500" fill="#fff" />
    <circle cx="42.500" cy="46.500" r="3.200" fill="#15181c" /><circle cx="60.500" cy="46.500" r="3.200" fill="#15181c" />
    <path d="M16 57h68v25H16Z" fill="#fff" stroke="#fff" strokeWidth="6" />
    <path d="M24 57v-7h12v7M64 57v-7h12v7" fill="#fff" stroke="#fff" strokeWidth="4" />
  </g>
);
export const Magnifier = () => (
  <g fill="none" strokeLinecap="round">
    <path d="M62 62 82 82" stroke="#fff" strokeWidth="15" />
    <circle cx="43" cy="43" r="24" fill="#aee3ff" stroke="#fff" strokeWidth="10" />
    <path d="M32 40a13 13 0 0 1 10-9" stroke="#fff" strokeWidth="5" />
  </g>
);

/** What one hides in there. */
const PICTURES: Record<Zone['name'], ReactNode> = {
  town: <><path d="M22 48h56v34H22Z" fill="#ffcb14" /><path d="M14 50 50 18l36 32Z" fill="#d81f1f" stroke="#d81f1f" strokeWidth="5" /><path d="M43 60h14v22H43Z" fill="#8d4420" /></>,
  city: <><path d="M20 40h26v42H20Z" fill="#ff8a14" /><path d="M46 16h34v66H46Z" fill="#4aaee8" />{[25, 40, 55].flatMap((y) => [53, 66].map((x) => <path key={`${x}${y}`} d={`M${x} ${y}h7v8h-7Z`} fill="#fff" />))}{[48, 62].map((y) => <path key={y} d={`M27 ${y}h12v7H27Z`} fill="#fff" />)}</>,
  forest: <><path d="M44 58h12v26H44Z" fill="#8d4420" /><circle cx="50" cy="35" r="20" fill="#5fb526" /><circle cx="34" cy="48" r="15" fill="#5fb526" /><circle cx="66" cy="48" r="15" fill="#5fb526" /><circle cx="42" cy="38" r="4.500" fill="#e01b1b" /><circle cx="62" cy="46" r="4.500" fill="#e01b1b" /></>,
  dino: <><path d="M16 74q12-4 18-14-1-17 17-17 8 0 12-6-1-18 14-19 13 0 13 12 0 7-9 8-4 0-5 5 0 15-7 20v17H59V70H44v10H34V70q-8 6-18 4Z" fill="#3fae2a" stroke="#3fae2a" strokeWidth="5" /><circle cx="79" cy="29" r="3.500" fill="#fff" /><path d="m38 42 5-9 7 7 6-9 6 6" fill="none" stroke="#ff8a14" strokeWidth="6" /></>,
  beach: <><path d="M12 82q38-20 76 0Z" fill="#eac78e" stroke="#eac78e" strokeWidth="4" /><path d="M50 76q-4-22 5-42" fill="none" stroke="#8d4420" strokeWidth="8" /><g fill="none" stroke="#2f9a2c" strokeWidth="9"><path d="M55 34Q38 18 24 34" /><path d="M55 34Q74 16 84 34" /><path d="M55 34Q42 38 38 54" /><path d="M55 34Q70 38 72 54" /></g></>,
};
const ZonePicture = ({ zone }: { zone: Zone }) => <svg className="zone" viewBox="0 0 100 100" strokeLinejoin="round" strokeLinecap="round">{PICTURES[zone.name]}</svg>;

/** One dot for each of the rounds in a row, lit up to this one. */
const Turns = ({ turn, turns }: { turn: number; turns: number }) => <div className="turns">{Array.from({ length: turns }, (_, i) => <i key={i} className={i < turn ? 'lit' : undefined} />)}</div>;

/** Runs through all of them, slower and slower, and stops at the right one. */
function useWheel(count: number, winner: number, startsAt: number, seconds: number): { at: number; started: boolean; done: boolean } {
  const steps = Math.ceil(12 / count) * count + winner, [step, setStep] = useState(0);
  useEffect(() => {
    const timers = Array.from({ length: steps }, (_, i) => window.setTimeout(() => setStep(i + 1), startsAt + seconds * 1000 * (1 - Math.sqrt(1 - (i + 1) / steps)) - performance.now()));
    return () => timers.forEach(clearTimeout);
  }, [steps, startsAt, seconds]);
  return { at: step % count, started: step > 0, done: step >= steps };
}

function Draw({ look, zone, turn, turns, startsAt }: { look: LookName; zone: number; turn: number; turns: number; startsAt: number }) {
  const where = useWheel(zones.length, zone, startsAt + WHO * 1000, WHERE - WHO);
  return (
    <div className="seek-draw" role="status" aria-label="Vem som letar, och var">
      <div className="wheel done" style={skin(look)}>
        <span className="disc" /><Portrait look={look} />
        <svg className="badge" viewBox="0 0 100 100"><Magnifier /></svg>
      </div>
      <div className={where.done ? 'wheel done' : where.started ? 'wheel' : 'wheel waiting'}><ZonePicture zone={zones[where.at]!} /></div>
      <Turns turn={turn} turns={turns} />
    </div>
  );
}

/** Covers everything, so that whoever seeks cannot see where the others go. The dots go out one by one. */
function Blind({ look, endsAt, seconds }: { look: LookName; endsAt: number; seconds: number }) {
  const [left] = useState(() => (endsAt - performance.now()) / 1000);
  return (
    <div className="seek-blind" role="status" aria-label="Blunda">
      <div className="face" style={skin(look)}>
        <span className="disc" /><Portrait look={look} />
        <svg className="blindfold" viewBox="0 0 512 512"><path d="M184 144q70-9 148 0v35q-74 9-148 0Z" fill="#ffcf14" /><path d="m330 150 34-16-6 28 14 22-42-8Z" fill="#f2b400" /></svg>
        {Array.from({ length: seconds }, (_, i) => <i key={i} style={{ '--turn': `${(-i / seconds) * 360}deg`, animationDelay: `${left - i - 1}s` } as CSSProperties} />)}
      </div>
    </div>
  );
}

/** Everything about hide and seek but the buttons for thumbs. Pictures only, as everywhere. */
export function Seek({ input }: { input: InputState }) {
  const playing = useSession((s) => s.screen === 'playing' && s.mode === 'multiplayer'), members = useLink((s) => s.members), view = useSeek();
  const { phase, turn, turns, zone, seeker, role, players, endsAt, seconds, me } = view;
  if (!playing || players.length < 2) return null;
  const lookOf = (since: number): LookName => members.find((m) => m.look && m.since === since)?.look ?? 'green';

  if (phase === PHASE.over) {
    const eager = players.find((p) => p.since === me)?.eager ?? false, waiting = !eager && players.some((p) => p.eager);
    return (
      <TapButton label={eager ? 'Kurragömma, ångra' : 'Kurragömma'} className={`seek-button${eager ? ' eager' : ''}${waiting ? ' waiting' : ''}`} onTap={() => { input.seekPressed = true; }}>
        <svg viewBox="0 0 100 100"><Peek /></svg>
        {players.map((p) => <span key={p.since} className={p.eager ? 'dot' : 'dot absent'} style={skin(lookOf(p.since))} />)}
      </TapButton>
    );
  }
  if (phase === PHASE.draw) return <Draw key={turn} turn={turn} turns={turns} look={lookOf(seeker)} zone={zone} startsAt={endsAt - seconds * 1000} />;
  if (phase === PHASE.cheer) {
    const unfound = players.filter((p) => p.role === ROLE.hiding), winners = unfound.length ? unfound : players.filter((p) => p.since === seeker);
    return (
      <div className="seek-cheer" role="status" aria-label={unfound.length ? 'Hittades inte' : 'Alla är hittade'}>
        {winners.map((p) => (
          <div key={p.since} className="wheel done" style={skin(lookOf(p.since))}>
            <span className="disc" /><Portrait look={lookOf(p.since)} />
            <svg className="badge" viewBox="0 0 100 100">{unfound.length ? <Peek /> : <Magnifier />}</svg>
          </div>
        ))}
      </div>
    );
  }
  const left = (endsAt - performance.now()) / 1000;
  return (
    <>
      {phase === PHASE.hide && role === ROLE.seeking && <Blind key={seeker} look={lookOf(me)} endsAt={endsAt} seconds={seconds} />}
      <div className="seek-time" role="timer" aria-label={phase === PHASE.hide ? 'Göm dig' : 'Leta'}>
        <svg className={phase === PHASE.hide ? 'clock hide' : 'clock'} viewBox="0 0 100 100">
          <circle key={endsAt} className="left" cx="50" cy="50" r="44" pathLength="1" style={{ animationDuration: `${seconds}s`, animationDelay: `${left - seconds}s` }} />
        </svg>
        <ZonePicture zone={zones[zone]!} />
        <Turns turn={turn} turns={turns} />
      </div>
    </>
  );
}
