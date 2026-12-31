import { clearInput, type InputState } from './inputState';

// Physical key positions, so WASD works on every keyboard layout.
const DIRECTIONS: Record<string, readonly [number, number]> = {
  KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};

/** WASD or arrows to run, space to jump, F or left mouse to smash, R to start over. Returns a cleanup function. */
export function attachKeyboard(input: InputState, target: Window = window): () => void {
  const held = new Set<string>();

  const updateMove = () => {
    let x = 0, y = 0;
    for (const code of held) { x += DIRECTIONS[code]![0]; y += DIRECTIONS[code]![1]; }
    x = Math.sign(x);
    y = Math.sign(y);
    const length = Math.hypot(x, y) || 1;
    input.move.x = x / length;
    input.move.y = y / length;
  };
  const smash = (pressed: boolean) => {
    input.smashHeld = pressed;
    input.smashPressed ||= pressed;
  };
  const mouse = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    if (e.type === 'pointerup') smash(false);
    else if (e.target instanceof HTMLCanvasElement) smash(true);
  };
  const down = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code in DIRECTIONS) held.add(e.code);
    else if (e.code === 'Space') input.jumpPressed ||= !e.repeat;
    else if (e.code === 'KeyF') { if (!e.repeat) smash(true); }
    else if (e.code === 'KeyR') input.resetPressed ||= !e.repeat;
    else return;
    e.preventDefault();
    updateMove();
  };
  const up = (e: KeyboardEvent) => {
    if (e.code === 'KeyF') smash(false);
    if (held.delete(e.code)) updateMove();
  };
  const release = () => { held.clear(); clearInput(input); };
  const visibility = () => { if (document.hidden) release(); };

  target.addEventListener('keydown', down);
  target.addEventListener('keyup', up);
  target.addEventListener('pointerdown', mouse);
  target.addEventListener('pointerup', mouse);
  target.addEventListener('blur', release);
  document.addEventListener('visibilitychange', visibility);
  return () => {
    target.removeEventListener('keydown', down);
    target.removeEventListener('keyup', up);
    target.removeEventListener('pointerdown', mouse);
    target.removeEventListener('pointerup', mouse);
    target.removeEventListener('blur', release);
    document.removeEventListener('visibilitychange', visibility);
  };
}
