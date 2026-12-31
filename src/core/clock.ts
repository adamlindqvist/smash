/**
 * Turns uneven frame times into fixed simulation steps, so the game plays the same at 30, 60 and 120 Hz.
 * After a long hitch it drops time instead of trying to catch up.
 */
export class FixedClock {
  /** How far the current frame lies between the previous step (0) and the latest step (1). */
  alpha = 0;
  private accumulated = 0;

  constructor(readonly step: number, private readonly maxSteps: number) {}

  /** Returns how many steps to simulate this frame. */
  advance(dt: number): number {
    this.accumulated += Math.max(0, dt);
    // The epsilon keeps a steady 60 Hz display from alternating between 0 and 2 steps.
    let steps = Math.floor(this.accumulated / this.step + 1e-6);
    if (steps > this.maxSteps) {
      steps = this.maxSteps;
      this.accumulated = 0;
    } else {
      this.accumulated = Math.max(0, this.accumulated - steps * this.step);
    }
    this.alpha = this.accumulated / this.step;
    return steps;
  }
}
