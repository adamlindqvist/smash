/** Shown by CSS when a tablet or phone is held upright: a picture, since the player cannot read. */
export function RotateHint() {
  return (
    <div className="rotate-hint" role="img" aria-label="Vrid skärmen">
      <svg viewBox="0 0 200 200">
        <g className="tablet">
          <rect x="58" y="42" width="84" height="116" rx="12" fill="#fff" />
          <rect x="66" y="52" width="68" height="96" rx="5" fill="#7cc80f" />
          <circle cx="100" cy="100" r="17" fill="#fff" />
        </g>
        <path d="M120 20a82 82 0 0 1 52 46M172 66l-23-5M172 66l9-22" fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
