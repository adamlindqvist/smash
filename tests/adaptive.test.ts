import { expect, it } from 'vitest';
import type { QualityName } from '../src/config/quality';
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
