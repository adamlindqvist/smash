import { clamp } from '../core/math';

export interface Circle { x: number; y: number; r: number }
export interface Insets { top: number; right: number; bottom: number; left: number }
export interface TouchLayout { width: number; height: number; joystick: Circle; thumb: number; smash: Circle; jump: Circle }

/** Size of reference/0-malbild.png, which the positions below are measured in. */
const REF = { width: 1448, height: 1086 };

/** Places the controls as in the target image, scaled to the screen and kept clear of rounded corners. */
export function touchLayout(width: number, height: number, inset: Insets): TouchLayout {
  // Never smaller than a small child can hit, even on a phone.
  const u = clamp(Math.min(width / REF.width, height / REF.height), 0.46, 1.1);
  const right = width - inset.right, bottom = height - inset.bottom;
  return {
    width, height,
    joystick: { x: inset.left + 157 * u, y: bottom - 160 * u, r: 127 * u },
    thumb: 69 * u,
    smash: { x: right - 226 * u, y: bottom - 156 * u, r: 116 * u },
    jump: { x: right - 98 * u, y: bottom - 322 * u, r: 69 * u },
  };
}
