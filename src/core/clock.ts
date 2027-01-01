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

/** A frame this many seconds early or late is still taken for one that came on time. */
const TOLERANCE = 0.004;

/**
 * Screens are redrawn at even intervals, but browsers say when a frame was begun a few milliseconds early or late, and
 * Safari in whole milliseconds only. Movement worked out from that trembles, although every frame reaches the screen on
 * time. This finds the interval the screen really has and gives back whole numbers of it.
 */
export class SteadyFrames {
  private interval = 1 / 60;

  next(measured: number): number {
    if (measured < 0.002) return measured;
    const count = Math.round(measured / this.interval), off = measured - count * this.interval;
    if (count < 1 || count > 4 || Math.abs(off) > Math.min(TOLERANCE, this.interval * 0.35)) return (this.interval = measured); // another rhythm, or a long pause
    this.interval += (off / count) * 0.05;
    return count * this.interval;
  }
}

/**
 * Well between one and two refreshes at 60 Hz, however early they are said to be. Three at 120 Hz are enough: an iPad Pro often
 * begins a frame after 25 ms, and waiting for the next refresh would make that one 42 ms.
 */
const HALF_RATE = 0.0225;

/** Decides which refreshes of the screen get a new frame, for devices that are too slow for all of them. */
export class FramePacer {
  private waited = 0;

  /** Takes the time since the last refresh and gives back the time since the last frame, or null if this refresh should be skipped. */
  next(measured: number, half: boolean): number | null {
    this.waited += measured;
    if (half && this.waited < HALF_RATE) return null;
    const since = this.waited;
    this.waited = 0;
    return since;
  }
}
