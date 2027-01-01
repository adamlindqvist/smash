import { useEffect, useRef } from 'react';
import { useHint } from '../config/hint';
import type { InputState } from '../input/inputState';
import { TouchControls } from '../input/touch';
import { touchLayout, type Circle } from '../input/touchLayout';
import './ui.css';

function place(element: HTMLElement, { x, y }: { x: number; y: number }, r?: number): void {
  element.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
  if (r !== undefined) element.style.width = element.style.height = `${r * 2}px`;
}

/** What the big button does right now: a fist, or two hands that lift a friend. */
function SmashIcon() {
  const lift = useHint((s) => s.lift);
  if (lift) return (
    <svg className="lift" viewBox="0 0 216 216" aria-label="Lyft">
      <g fill="#fff" stroke="#c76a00" strokeWidth="9" strokeLinejoin="round" paintOrder="stroke">
        <circle cx="108" cy="58" r="22" />
        <path d="M84 84h48q10 0 10 10v22q0 10-10 10H84q-10 0-10-10V94q0-10 10-10z" />
        <path d="M36 92q0-12 11-12t11 12v34q0 10 10 10h80q10 0 10-10V92q0-12 11-12t11 12v44q0 36-36 36H72q-36 0-36-36z" />
      </g>
    </svg>
  );
  return (
    <svg viewBox="0 0 216 216" aria-label="Smash">
      <g transform="rotate(20 108 108) translate(4 2)" strokeLinejoin="round" strokeLinecap="round">
        <g fill="#fff" stroke="#4f9a07" strokeWidth="9" paintOrder="stroke">
          <rect x="58" y="43" width="25" height="58" rx="11" />
          <rect x="86" y="38" width="25" height="60" rx="11" />
          <rect x="114" y="41" width="25" height="62" rx="11" />
          <rect x="142" y="50" width="24" height="60" rx="11" />
          <path d="M52 98q0-14 14-14h32q13 0 13 12 0 10-9 12 18 4 32-2l32-4v18q0 26-20 36l-4 22H80l-2-20q-26-16-26-48z" />
        </g>
        <path d="M66 100h38q11 0 11 9t-11 9H88" fill="none" stroke="#4f9a07" strokeWidth="6" />
      </g>
    </svg>
  );
}

/** Joystick and buttons. Rendered by React once; every touch updates the elements directly. */
export function TouchOverlay({ input }: { input: InputState }) {
  const layer = useRef<HTMLDivElement>(null);
  const base = useRef<HTMLDivElement>(null), thumb = useRef<HTMLDivElement>(null);
  const smash = useRef<HTMLDivElement>(null), jump = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = layer.current!, stop = new AbortController(), { signal } = stop;
    let home: Circle;
    const measure = () => {
      const style = getComputedStyle(el), px = (v: string) => parseFloat(v) || 0;
      const layout = touchLayout(el.clientWidth, el.clientHeight, {
        top: px(style.paddingTop), right: px(style.paddingRight), bottom: px(style.paddingBottom), left: px(style.paddingLeft),
      });
      home = layout.joystick;
      place(base.current!, home, home.r);
      place(thumb.current!, home, layout.thumb);
      place(smash.current!, layout.smash, layout.smash.r);
      place(jump.current!, layout.jump, layout.jump.r);
      return layout;
    };
    const controls = new TouchControls(input, measure());

    const draw = () => {
      const view = controls.view();
      el.classList.toggle('steering', view.joystick !== null);
      place(base.current!, view.joystick?.base ?? home);
      place(thumb.current!, view.joystick ?? home);
      smash.current!.classList.toggle('pressed', view.smash);
      jump.current!.classList.toggle('pressed', view.jump);
    };
    const reset = () => { controls.reset(); draw(); };
    const lifted = (e: PointerEvent) => { controls.up(e.pointerId); draw(); };

    el.addEventListener('pointerdown', (e) => { controls.down(e.pointerId, e.clientX, e.clientY); draw(); }, { signal });
    el.addEventListener('pointermove', (e) => { controls.move(e.pointerId, e.clientX, e.clientY); draw(); }, { signal });
    // Listening on the window catches fingers that are lifted outside the layer.
    window.addEventListener('pointerup', lifted, { signal });
    window.addEventListener('pointercancel', lifted, { signal });
    window.addEventListener('blur', reset, { signal });
    window.addEventListener('pagehide', reset, { signal });
    document.addEventListener('visibilitychange', () => { if (document.hidden) reset(); }, { signal });
    // Not the window's `resize`: Safari can send that before a turned page has its new size, which left the controls
    // outside the screen. This also notices when only the padding, the safe area, changes.
    const resized = new ResizeObserver(() => { controls.setLayout(measure()); draw(); });
    resized.observe(el);
    return () => { stop.abort(); resized.disconnect(); controls.reset(); };
  }, [input]);

  return (
    <div className="touch-layer" ref={layer}>
      <div className="joystick" ref={base} />
      <div className="thumb" ref={thumb} />
      <div className="button jump" ref={jump}>
        <svg viewBox="0 0 122 122" aria-label="Hoppa">
          <path d="M61 27 89 60H73.500V94H48.500V60H33Z" fill="#fff" stroke="#fff" strokeWidth="7" strokeLinejoin="round" />
        </svg>
      </div>
      <div className="button smash" ref={smash}>
        <SmashIcon />
      </div>
    </div>
  );
}
