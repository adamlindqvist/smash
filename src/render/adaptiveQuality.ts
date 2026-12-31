import type { QualityName } from '../config/quality';

const WINDOW = 90, SLOW = 21, CAPPED = [31.5, 35.5] as const;
const DOWN: Partial<Record<QualityName, QualityName>> = { high: 'medium', medium: 'low', low: 'minimal' };

/**
 * Lowers the quality when the device cannot keep up. It never goes back up during a session: jumping
 * between levels is more disturbing than a slightly softer picture.
 */
export class AdaptiveQuality {
  private times: number[] = [];
  private slowWindows = 0;

  constructor(private readonly get: () => QualityName, private readonly set: (q: QualityName) => void) {}

  frame(ms: number): void {
    if (ms > 100) { this.times = []; return; } // came back from the background
    this.times.push(ms);
    if (this.times.length < WINDOW) return;
    const sorted = this.times.sort((a, b) => a - b), median = sorted[WINDOW >> 1]!, calm = sorted[Math.floor(WINDOW * 0.9)]! - sorted[Math.floor(WINDOW * 0.1)]!;
    this.times = [];
    // Low Power Mode holds every frame at exactly 33 ms. Drawing less would not make it any faster.
    const capped = median > CAPPED[0] && median < CAPPED[1] && calm < 2.5;
    this.slowWindows = median > SLOW && !capped ? this.slowWindows + 1 : 0;
    if (this.slowWindows < 2) return;
    this.slowWindows = 0;
    const lower = DOWN[this.get()];
    if (lower) this.set(lower);
  }
}
