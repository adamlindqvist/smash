import { tuning } from '../config/tuning';
import { clearInput, type InputState } from './inputState';
import type { Circle, TouchLayout } from './touchLayout';

const t = tuning.touch;
type Role = 'joystick' | 'smash' | 'jump';

/** What the drawing needs. `joystick` is null while nobody touches it. */
export interface TouchView { joystick: { base: Circle; x: number; y: number } | null; smash: boolean; jump: boolean }

/**
 * Turns any number of fingers into game input. Every finger keeps the role it got when it landed,
 * so one hand never disturbs the other. Knows nothing about the DOM.
 */
export class TouchControls {
  private readonly fingers = new Map<number, Role>();
  private base: Circle | null = null;
  private readonly thumb = { x: 0, y: 0 };

  constructor(private readonly input: InputState, private layout: TouchLayout) {}

  setLayout(layout: TouchLayout): void {
    this.layout = layout;
    this.reset(); // the screen was turned or resized: old finger positions mean nothing now
  }

  down(id: number, x: number, y: number): void {
    const role = this.roleAt(x, y);
    if (!role) return;
    this.fingers.set(id, role);
    if (role === 'jump') this.input.jumpPressed = true;
    if (role === 'smash') this.input.smashPressed = this.input.smashHeld = true;
    if (role === 'joystick') {
      // The stick appears centred under the thumb, wherever that is.
      this.base = { x, y, r: this.layout.joystick.r };
      this.moveThumb(x, y);
    }
  }

  move(id: number, x: number, y: number): void {
    if (this.fingers.get(id) === 'joystick') this.moveThumb(x, y);
  }

  /** Finger lifted or taken over by the system. */
  up(id: number): void {
    const role = this.fingers.get(id);
    this.fingers.delete(id);
    if (role === 'smash') this.input.smashHeld = this.isDown('smash');
    if (role === 'joystick') {
      this.base = null;
      this.input.move.x = this.input.move.y = 0;
    }
  }

  /** Forgets every finger, for when the game may have missed them being lifted. */
  reset(): void {
    this.fingers.clear();
    this.base = null;
    clearInput(this.input);
  }

  view(): TouchView {
    return {
      joystick: this.base && { base: this.base, x: this.thumb.x, y: this.thumb.y },
      smash: this.isDown('smash'),
      jump: this.isDown('jump'),
    };
  }

  private isDown(role: Role): boolean {
    for (const r of this.fingers.values()) if (r === role) return true;
    return false;
  }

  private roleAt(x: number, y: number): Role | null {
    // Distance in button radii, so that where the two buttons' margins meet the closest one wins.
    const reach = (c: Circle) => Math.hypot(x - c.x, y - c.y) / c.r;
    const smash = reach(this.layout.smash), jump = reach(this.layout.jump);
    if (Math.min(smash, jump) <= t.hitScale) return smash <= jump ? 'smash' : 'jump';
    if (x < this.layout.width * t.joystickZone) return this.base ? null : 'joystick';
    // Small hands miss: anywhere in the lower right corner counts as the closest button.
    return y > this.layout.height * t.buttonZone ? (smash <= jump ? 'smash' : 'jump') : null;
  }

  private moveThumb(x: number, y: number): void {
    const base = this.base!;
    let dx = x - base.x, dy = y - base.y;
    const distance = Math.hypot(dx, dy);
    if (distance > base.r) {
      // Dragged past the rim: the base follows, so turning around never needs a long way back.
      base.x = x - (dx / distance) * base.r;
      base.y = y - (dy / distance) * base.r;
      dx = x - base.x;
      dy = y - base.y;
    }
    this.thumb.x = x;
    this.thumb.y = y;
    const pull = Math.min(distance, base.r) / base.r;
    const strength = Math.min(1, Math.max(0, (pull - t.deadZone) / (t.fullSpeedAt - t.deadZone)));
    const length = Math.hypot(dx, dy) || 1;
    this.input.move.x = (dx / length) * strength;
    this.input.move.y = (-dy / length) * strength;
  }
}
