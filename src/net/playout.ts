/** Milliseconds behind that the friend is shown. Messages that arrive unevenly within this time still give an even movement. */
const DELAY = 120;
/** Seconds of guessing where he is going when nothing arrives. */
const LONGEST_GUESS = 0.15;

interface Entry<S> { at: number; state: S; seen: boolean }

/**
 * Plays what the friend has sent at an even pace, a moment after it happened. The two clocks have nothing to do
 * with each other; the quickest message so far tells how far apart they are.
 */
export class Playout<S> {
  private entries: Entry<S>[] = [];
  private offset: number | null = null;

  push(at: number, state: S, now: number): void {
    const apart = now - at;
    // Creeps upwards, so that one lucky message does not decide for ever.
    this.offset = this.offset === null || apart < this.offset ? apart : this.offset + (apart - this.offset) * 0.01;
    this.entries.push({ at, state, seen: false });
  }

  /** Calls `reached` once for everything whose time has come. Returns what to show: from `a` to `b`, `k` of the way, plus `beyond` seconds of guessing. */
  play(now: number, reached: (state: S) => void): { a: S; b: S; k: number; beyond: number } | null {
    if (this.offset === null || !this.entries.length) return null;
    const time = now - this.offset - DELAY;
    for (const e of this.entries) if (!e.seen && e.at <= time) { e.seen = true; reached(e.state); }
    while (this.entries.length > 1 && this.entries[1]!.at <= time) this.entries.shift();
    const [a, b] = this.entries;
    if (!a!.seen) return null; // the first one is still to come
    if (!b) return { a: a!.state, b: a!.state, k: 0, beyond: Math.min(LONGEST_GUESS, Math.max(0, (time - a!.at) / 1000)) };
    return { a: a!.state, b: b.state, k: Math.max(0, (time - a!.at) / (b.at - a!.at)), beyond: 0 };
  }

  /** Lets everything that is still waiting happen at once, and starts over. */
  finish(reached: (state: S) => void): void {
    for (const e of this.entries) if (!e.seen) reached(e.state);
    this.entries = [];
    this.offset = null;
  }
}
