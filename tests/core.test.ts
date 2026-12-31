import { describe, expect, it } from 'vitest';
import { FollowCamera } from '../src/camera/followCamera';
import { footPath } from '../src/character/animator';
import { FixedClock, SteadyFrames } from '../src/core/clock';
import { angleDelta } from '../src/core/math';

describe('steady frames', () => {
  /** Frames on an even screen, reported in whole milliseconds and up to 1.5 ms late, as Safari does. */
  const reported = (hz: number, count: number) => {
    const at = Array.from({ length: count + 1 }, (_, i) => Math.round((i * 1000) / hz + ((i * 7) % 4) * 0.5) / 1000);
    return at.slice(1).map((t, i) => t - at[i]!);
  };

  it.each([30, 60, 75, 90, 120, 144])('gives back the even interval of a %i Hz screen, and keeps time', (hz) => {
    const steady = new SteadyFrames(), times = reported(hz, hz * 10), even = times.map((t) => steady.next(t)), later = even.slice(hz);
    expect(Math.max(...later) - Math.min(...later)).toBeLessThan(0.0012);
    expect(Math.abs(even.reduce((a, b) => a + b, 0) - 10)).toBeLessThan(0.1);
  });

  it('counts a missed frame as two, and believes the clock after a pause', () => {
    const steady = new SteadyFrames();
    for (let i = 0; i < 60; i++) steady.next(1 / 60);
    expect(steady.next(0.0345)).toBeCloseTo(2 / 60, 3);
    expect(steady.next(0.7)).toBe(0.7);
    steady.next(1 / 60);
    expect(steady.next(0.018)).toBeCloseTo(1 / 60, 3);
  });
});

describe('fixed clock', () => {
  const total = (hz: number, seconds: number) => {
    const clock = new FixedClock(1 / 60, 3);
    let steps = 0;
    for (let i = 0; i < hz * seconds; i++) steps += clock.advance(1 / hz);
    return steps;
  };

  it('simulates the same amount of time at any frame rate', () => {
    for (const hz of [30, 60, 120, 144]) expect(Math.abs(total(hz, 10) - 600), `${hz} Hz`).toBeLessThanOrEqual(1);
  });

  it('takes exactly one step per frame at 60 Hz', () => {
    const clock = new FixedClock(1 / 60, 3);
    for (let i = 0; i < 600; i++) expect(clock.advance(1 / 60)).toBe(1);
  });

  it('drops time after a long hitch instead of catching up', () => {
    const clock = new FixedClock(1 / 60, 3);
    expect(clock.advance(2)).toBe(3);
    expect(clock.advance(1 / 60)).toBe(1);
  });
});

it('takes the short way round between angles', () => {
  expect(angleDelta(3, -3)).toBeCloseTo(Math.PI * 2 - 6);
  expect(angleDelta(-3, 3)).toBeCloseTo(6 - Math.PI * 2);
});

describe('follow camera', () => {
  const chase = (hz: number) => {
    const camera = new FollowCamera(), target = { x: 0, y: 0, z: 0 };
    camera.snap(target);
    for (let i = 0; i < hz; i++) { target.x += 6 / hz; camera.update(target, { x: 6, z: 0 }, 1 / hz); }
    return camera.focus.x;
  };

  it('ends up in the same place at 30 and 120 Hz', () => {
    expect(Math.abs(chase(30) - chase(120))).toBeLessThan(0.15);
  });

  it('looks ahead of a running Buster, but not far', () => {
    expect(chase(60) - 6).toBeGreaterThan(0);
    expect(chase(60) - 6).toBeLessThan(1.2);
  });
});

it('keeps a planted foot still relative to the ground', () => {
  const cycle = 3.3, d = 0.01, a = footPath(0.1), b = footPath(0.1 + d);
  expect(a.y).toBe(0);
  expect(b.z - a.z).toBeCloseTo(-d * cycle, 5);
});
