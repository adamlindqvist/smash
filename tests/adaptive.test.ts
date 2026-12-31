import { expect, it } from 'vitest';
import { startQuality, type QualityName } from '../src/config/quality';
import { AdaptiveQuality } from '../src/render/adaptiveQuality';

const play = (frame: (i: number) => number, frames = 1500, start: QualityName = 'medium') => {
  let quality = start;
  const adaptive = new AdaptiveQuality(() => quality, (q) => { quality = q; });
  for (let i = 0; i < frames; i++) adaptive.frame(frame(i));
  return quality;
};

it('leaves a smooth game alone, even with the odd hiccup', () => {
  expect(play((i) => (i % 40 === 0 ? 45 : 16.7))).toBe('medium');
});

it('steps down while the device is struggling', () => {
  expect(play((i) => 26 + (i % 7), 200)).toBe('low');
  expect(play((i) => 26 + (i % 7))).toBe('minimal');
});

it('does not mistake Low Power Mode for a slow device', () => {
  expect(play((i) => 33.3 + (i % 2) * 0.3)).toBe('medium');
});

/** Frames wait for the screen, so a device that needs 20 ms gets exactly 33 ms, just like in Low Power Mode. */
const onScreen = (cost: Record<QualityName, number>, start: QualityName = 'medium') => {
  let quality = start;
  const adaptive = new AdaptiveQuality(() => quality, (q) => { quality = q; });
  for (let i = 0; i < 1500; i++) adaptive.frame(Math.ceil(cost[quality] / 16.7) * 16.7 + (i % 2) * 0.3);
  return quality;
};

it('helps a device that just misses every other refresh', () => {
  expect(onScreen({ high: 30, medium: 22, low: 14, lower: 12, minimal: 9 })).toBe('low');
  expect(onScreen({ high: 32, medium: 28, low: 19, lower: 15, minimal: 12 })).toBe('lower'); // no blurrier than it has to be
  expect(onScreen({ high: 32, medium: 28, low: 22, lower: 18, minimal: 12 })).toBe('minimal');
});

it('steps down when every third frame is late', () => {
  expect(play((i) => (i % 3 === 0 ? 33.4 : 16.7), 200)).toBe('low');
});

it('starts low on older iPads only', () => {
  expect(startQuality({ width: 834, height: 1112 }, true)).toBe('low'); // iPad Pro 10.5"
  expect(startQuality({ width: 768, height: 1024 }, true)).toBe('low');
  expect(startQuality({ width: 820, height: 1180 }, true)).toBe('medium'); // iPad Air
  expect(startQuality({ width: 393, height: 852 }, true)).toBe('medium'); // iPhone
  expect(startQuality({ width: 1024, height: 768 }, false)).toBe('medium');
});
