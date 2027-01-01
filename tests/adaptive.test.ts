import { expect, it } from 'vitest';
import { startQuality, type Pace, type QualityName } from '../src/config/quality';
import type { Found } from '../src/config/settings';
import { AdaptiveQuality } from '../src/render/adaptiveQuality';

const at = (quality: QualityName, half = false): Pace => ({ quality, half });

/** Plays for a while and tells where it ended up, all the levels on the way there, and what was remembered. */
const run = (frame: (i: number, pace: Pace) => number, { frames = 2500, start = at('medium'), capped = false } = {}) => {
  let pace = start;
  const tried: Pace[] = [], kept: Found[] = [];
  const adaptive = new AdaptiveQuality(() => pace, (p) => { tried.push(pace = p); }, (found) => { kept.push(found); }, capped);
  for (let i = 0; i < frames; i++) adaptive.frame(frame(i, pace));
  return { pace, tried, kept };
};

/** Frames wait for the screen, so a device that needs 20 ms gets exactly 33 ms, just like in Low Power Mode. */
const onScreen = (cost: Record<QualityName, number>, uneven = 0) => (i: number, { quality, half }: Pace) =>
  Math.max(half ? 2 : 1, Math.ceil((cost[quality] + (i % 3 === 0 ? uneven : 0)) / 16.7)) * 16.7 + (i % 2) * 0.3;

it('leaves a smooth game alone, even with the odd hiccup', () => {
  expect(run((i) => (i % 40 === 0 ? 45 : 16.7))).toEqual({ pace: at('medium'), tried: [], kept: [] });
});

it('steps down when every eighth frame is late', () => {
  expect(run((i) => (i % 8 === 0 ? 33.4 : 16.7), { frames: 200 }).pace).toEqual(at('low'));
});

it('steps down when it is slow every now and then, but not for a single bad moment', () => {
  const slowIn = (windows: number[]) => run((i) => (windows.includes(Math.floor(i / 90)) && i % 3 === 0 ? 33.4 : 16.7), { frames: 900 }).pace;
  expect(slowIn([1, 3])).toEqual(at('low'));
  expect(slowIn([1, 5])).toEqual(at('medium'));
});

it('helps a device that just misses every other refresh', () => {
  expect(run(onScreen({ high: 30, medium: 22, low: 14, lower: 12, minimal: 9 })).pace).toEqual(at('low'));
  expect(run(onScreen({ high: 32, medium: 28, low: 19, lower: 15, minimal: 12 })).pace).toEqual(at('lower')); // no blurrier than it has to be
  expect(run(onScreen({ high: 32, medium: 28, low: 22, lower: 18, minimal: 12 })).pace).toEqual(at('minimal'));
});

it('settles for 30 even frames when no level comes near 60', () => {
  const { pace, tried, kept } = run(onScreen({ high: 90, medium: 70, low: 45, lower: 36, minimal: 24 }, 12));
  expect(tried).toEqual([at('low'), at('lower'), at('minimal'), at('minimal', true)]);
  expect(kept.at(-1)).toEqual({ ...pace, capped: false });
});

/** Measured on an iPad Pro 10.5", where frames come after 17 or 25 ms. It was played on both, and this was the better one. */
it('stays on the lowest level at 50 uneven frames per second', () => {
  expect(run((i) => (i % 5 < 2 ? 25 : 16.7), { start: at('minimal') })).toEqual({ pace: at('minimal'), tried: [], kept: [] });
});

it('steps down at 30 as well if it has to', () => {
  expect(run(() => 45, { start: at('low', true), frames: 5000 }).pace).toEqual(at('minimal', true)); // and there it stays
});

it('does not mistake Low Power Mode for a slow device', () => {
  const lowPower = (i: number) => 33.3 + (i % 2) * 0.3, { pace, tried, kept } = run(lowPower);
  expect(pace).toEqual(at('medium'));
  expect(tried).toHaveLength(4);
  expect(kept).toEqual([{ ...at('medium'), capped: true }]); // nothing about the levels it only tried
  expect(run(lowPower, { capped: true }).tried).toEqual([]); // next time it knows
});

it('starts low on older iPads and high on computers', () => {
  expect(startQuality({ width: 834, height: 1112 }, true)).toBe('minimal'); // iPad Pro 10.5"
  expect(startQuality({ width: 768, height: 1024 }, true)).toBe('minimal');
  expect(startQuality({ width: 810, height: 1080 }, true)).toBe('low'); // iPad 10.2"
  expect(startQuality({ width: 820, height: 1180 }, true)).toBe('medium'); // iPad Air
  expect(startQuality({ width: 393, height: 852 }, true)).toBe('medium'); // iPhone
  expect(startQuality({ width: 1512, height: 982 }, false)).toBe('high');
  expect(startQuality({ width: 1024, height: 768 }, false)).toBe('high');
});
