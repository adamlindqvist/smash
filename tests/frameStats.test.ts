import { expect, it } from 'vitest';
import { looksCapped, SLOW_HALF_MS, summarize } from '../src/debug/frameStats';

it('summarizes frame times', () => {
  const s = summarize([16, 16, 16, 40]);
  expect(s.fps).toBeCloseTo(4000 / 88);
  expect(s.worstMs).toBe(40);
  expect(s.slowPercent).toBe(25);
});

it('does not call frames late that are meant to come 30 times per second', () => {
  expect(summarize([33, 34, 33, 50], SLOW_HALF_MS).slowPercent).toBe(25);
});

it('handles an empty measurement', () => {
  expect(summarize([])).toEqual({ fps: 0, worstMs: 0, slowPercent: 0, frames: 0 });
});

it('tells a system frame cap apart from a slow scene', () => {
  const level = (ms: number) => summarize([ms, ms, ms]);
  expect(looksCapped([level(33.3), level(33.3), level(33.4)])).toBe(true);
  expect(looksCapped([level(16.7), level(22), level(33.3)])).toBe(false);
});
