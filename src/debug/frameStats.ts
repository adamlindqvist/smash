export interface FrameSummary { fps: number; worstMs: number; slowPercent: number; frames: number }

/** A frame counts as slow when it misses its slot, at 60 and at 30 frames per second. */
export const SLOW_FRAME_MS = 20, SLOW_HALF_MS = 38;

/** Identical 30 fps at every level means the system is capping the frame rate (Low Power Mode), not that we are slow. */
export const looksCapped = (levels: readonly FrameSummary[]) => levels.length > 1 && levels.every((l) => Math.abs(l.fps - 30) < 1);

export function summarize(frameTimes: readonly number[], slowMs = SLOW_FRAME_MS): FrameSummary {
  if (frameTimes.length === 0) return { fps: 0, worstMs: 0, slowPercent: 0, frames: 0 };
  let total = 0, worst = 0, slow = 0;
  for (const ms of frameTimes) {
    total += ms;
    worst = Math.max(worst, ms);
    if (ms > slowMs) slow++;
  }
  return { fps: (1000 * frameTimes.length) / total, worstMs: worst, slowPercent: (100 * slow) / frameTimes.length, frames: frameTimes.length };
}
