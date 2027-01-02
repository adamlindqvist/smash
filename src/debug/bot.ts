import { tuning } from '../config/tuning';
import type { InputState } from '../input/inputState';
import { area, isInside } from '../world/bounds';

const { yaw } = tuning.camera;

/** He never sets out for anything farther away, so that he plays just as much in each place when the world grows. */
const REACH = 25;

/** Plays like an excited child: runs all over the place, jumps a lot and leans on the smash button. */
export class Bot {
  private goal = { x: 0, z: 0, left: 0 };
  private smashing = 0;
  private seed = 20261231;

  constructor(private readonly input: InputState) {}

  private random(): number { return (this.seed = (this.seed * 16807) % 2147483647) / 2147483647; }

  update(dt: number, at: { x: number; z: number }): void {
    const { goal, input } = this, distance = Math.hypot(goal.x - at.x, goal.z - at.z);
    if ((goal.left -= dt) < 0 || distance < 1) {
      do {
        goal.x = area.minX + this.random() * (area.maxX - area.minX);
        goal.z = area.minZ + this.random() * (area.maxZ - area.minZ);
      } while (!isInside(goal.x, goal.z) || Math.hypot(goal.x - at.x, goal.z - at.z) > REACH);
      goal.left = 1 + this.random() * 4;
    }
    const dx = (goal.x - at.x) / (distance || 1), dz = (goal.z - at.z) / (distance || 1);
    input.move.x = dx * Math.cos(yaw) - dz * Math.sin(yaw);
    input.move.y = -dx * Math.sin(yaw) - dz * Math.cos(yaw);
    if ((this.smashing -= dt) < -0.4) this.smashing = this.random() * 2.5;
    const held = this.smashing > 0;
    if (held && !input.smashHeld) input.smashPressed = true;
    input.smashHeld = held;
    if (this.random() < dt * 0.7) input.jumpPressed = true;
  }

  stop(): void { this.input.move.x = this.input.move.y = 0; this.input.smashHeld = false; }
}
