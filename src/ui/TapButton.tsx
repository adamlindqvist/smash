import { useRef, type ReactNode } from 'react';

interface Props { label: string; className: string; onTap(): void; children: ReactNode; current?: boolean; disabled?: boolean }

/**
 * A button for small hands: it counts wherever on it the finger is lifted, even if it slid a little on the way,
 * which a browser's own click does not. `blockBrowserGestures` also cancels those clicks on touch screens.
 */
export function TapButton({ label, className, onTap, children, current, disabled }: Props) {
  const finger = useRef<number | null>(null);
  return (
    <button
      type="button" className={className} aria-label={label} aria-current={current || undefined} disabled={disabled}
      onPointerDown={(e) => { if (e.button === 0) finger.current = e.pointerId; }}
      onPointerCancel={() => { finger.current = null; }}
      onPointerUp={(e) => {
        const started = finger.current === e.pointerId, { left, right, top, bottom } = e.currentTarget.getBoundingClientRect();
        finger.current = null;
        if (started && e.clientX >= left && e.clientX <= right && e.clientY >= top && e.clientY <= bottom) onTap();
      }}
      onClick={(e) => { if (e.detail === 0) onTap(); }} // from the keyboard
    >
      {children}
    </button>
  );
}
