import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import './menu.css';

/** How long it must be held, so that a stray hand does nothing. The ring in menu.css fills up in the same time. */
const HOLD_MS = 900;

/** For what only a grown-up should do. */
export function HoldButton({ label, className, onHeld, children }: { label: string; className: string; onHeld(): void; children: ReactNode }) {
  const [held, setHeld] = useState(false), timer = useRef(0);
  const release = () => { clearTimeout(timer.current); setHeld(false); };
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <button
      type="button" aria-label={`${label}, håll inne`} className={`round ${className}${held ? ' held' : ''}`} style={{ '--hold': `${HOLD_MS}ms` } as CSSProperties}
      onPointerDown={(e) => { if (e.button !== 0) return; setHeld(true); timer.current = window.setTimeout(() => { release(); onHeld(); }, HOLD_MS); }}
      onPointerUp={release} onPointerLeave={release} onPointerCancel={release}
      onClick={(e) => { if (e.detail === 0) onHeld(); }} // from the keyboard
    >
      <svg viewBox="0 0 100 100">
        <circle className="ring" cx="50" cy="50" r="46" pathLength="1" />
        {children}
      </svg>
    </button>
  );
}
