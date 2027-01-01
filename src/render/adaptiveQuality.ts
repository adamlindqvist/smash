import type { Pace, QualityName } from '../config/quality';
import type { Found } from '../config/settings';

const WINDOW = 90, CAPPED = [31.5, 35.5] as const;
/** A frame that took longer than this was late, at 60 and at 30 frames per second. */
const SLOW = { full: 21, half: 38 };
/** One late frame in ten is enough to be seen, even though most of them are on time. */
const ON_TIME = 0.9;
/** This many slow windows are needed, and this many good ones in a row before they are forgotten. */
const ENOUGH = 2, FORGET = 3;
const DOWN: Partial<Record<QualityName, QualityName>> = { high: 'medium', medium: 'low', low: 'lower', lower: 'minimal' };
/** Slower than this in most frames, on the lowest level, and it is better to draw fewer of them. */
const HOPELESS = 28;

/**
 * Lowers the quality when the device cannot keep up. It never goes back up during a session: jumping
 * between levels is more disturbing than a slightly softer picture.
 *
 * If the lowest level is far from 60 frames per second it settles for 30 even ones. Not if it is close, though: on an
 * iPad Pro from 2017, 50 somewhat uneven frames looked better than 30.
 *
 * The exception is Low Power Mode, which holds every frame at exactly 33 ms however little there is to draw. A
 * device that just misses 60 Hz looks the same, so the only way to tell is to try: if not even the lowest level
 * helps, the picture gets its quality back. The frames are even already.
 */
export class AdaptiveQuality {
  private times: number[] = [];
  private slowWindows = 0;
  private goodWindows = 0;
  /** The level to return to if this turns out to be Low Power Mode. */
  private before: QualityName | null = null;
  private unsaved = false;

  /** `keep` is told what suits the device, but not about levels that are only being tried. */
  constructor(private readonly get: () => Pace, private readonly set: (pace: Pace) => void, private readonly keep: (found: Found) => void = () => {}, private capped = false) {}

  /** Takes the time since the last frame that was drawn. */
  frame(ms: number): void {
    if (ms > 100) { this.times = []; return; } // came back from the background
    this.times.push(ms);
    if (this.times.length < WINDOW) return;
    this.judge(this.times.sort((a, b) => a - b));
    this.times = [];
    if (!this.unsaved || this.before) return;
    this.unsaved = false;
    this.keep({ ...this.get(), capped: this.capped });
  }

  private judge(sorted: number[]): void {
    const at = (share: number) => sorted[Math.floor(WINDOW * share)]!, { quality, half } = this.get();
    if (at(ON_TIME) <= (half ? SLOW.half : SLOW.full)) {
      if (++this.goodWindows >= FORGET) this.slowWindows = 0;
      this.before = null;
      this.capped = false;
      return;
    }
    this.goodWindows = 0;
    const steady = !half && at(0.5) > CAPPED[0] && at(0.5) < CAPPED[1] && at(0.9) - at(0.1) < 2.5;
    if (!steady) { this.before = null; this.capped = false; }
    if (this.capped || ++this.slowWindows < ENOUGH) return;
    this.slowWindows = 0;
    const lower = DOWN[quality];
    if (lower) {
      if (steady) this.before ??= quality;
      this.change({ quality: lower, half });
    } else if (this.before) {
      this.change({ quality: this.before, half });
      this.before = null;
      this.capped = true;
    } else if (!half && at(0.5) > HOPELESS) this.change({ quality, half: true });
  }

  private change(pace: Pace): void {
    this.set(pace);
    this.unsaved = true;
  }
}
