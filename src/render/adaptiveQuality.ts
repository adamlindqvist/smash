import type { QualityName } from '../config/quality';

const WINDOW = 90, SLOW = 21, CAPPED = [31.5, 35.5] as const;
const DOWN: Partial<Record<QualityName, QualityName>> = { high: 'medium', medium: 'low', low: 'lower', lower: 'minimal' };

/**
 * Lowers the quality when the device cannot keep up. It never goes back up during a session: jumping
 * between levels is more disturbing than a slightly softer picture.
 *
 * The exception is Low Power Mode, which holds every frame at exactly 33 ms however little there is to draw. A
 * device that just misses 60 Hz looks the same, so the only way to tell is to try: if not even the lowest level
 * helps, the picture gets its quality back.
 */
export class AdaptiveQuality {
  private times: number[] = [];
  private slowWindows = 0;
  /** The level to return to if this turns out to be Low Power Mode. */
  private before: QualityName | null = null;
  private capped = false;

  constructor(private readonly get: () => QualityName, private readonly set: (q: QualityName) => void) {}

  frame(ms: number): void {
    if (ms > 100) { this.times = []; return; } // came back from the background
    this.times.push(ms);
    if (this.times.length < WINDOW) return;
    const sorted = this.times.sort((a, b) => a - b), at = (share: number) => sorted[Math.floor(WINDOW * share)]!;
    this.times = [];
    const steady = at(0.5) > CAPPED[0] && at(0.5) < CAPPED[1] && at(0.9) - at(0.1) < 2.5;
    // Every fourth frame late is enough to be seen, even though most of them are on time.
    if (at(0.75) <= SLOW) { this.slowWindows = 0; this.before = null; this.capped = false; return; }
    if (!steady) { this.before = null; this.capped = false; }
    if (this.capped || ++this.slowWindows < 2) return;
    this.slowWindows = 0;
    const now = this.get(), lower = DOWN[now];
    if (lower) {
      if (steady) this.before ??= now;
      this.set(lower);
    } else if (this.before) {
      this.set(this.before);
      this.before = null;
      this.capped = true;
    }
  }
}
