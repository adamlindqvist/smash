import { beforeEach, describe, expect, it } from 'vitest';
import { tuning } from '../src/config/tuning';
import { createInputState, type InputState } from '../src/input/inputState';
import { TouchControls } from '../src/input/touch';
import { touchLayout, type TouchLayout } from '../src/input/touchLayout';

const none = { top: 0, right: 0, bottom: 0, left: 0 };
const THUMB = 1, SMASH = 2, JUMP = 3;
let input: InputState, touch: TouchControls, layout: TouchLayout;

beforeEach(() => {
  input = createInputState();
  layout = touchLayout(1180, 820, none);
  touch = new TouchControls(input, layout);
});

describe('joystick', () => {
  it('appears centred where the thumb lands, without moving Buster', () => {
    touch.down(THUMB, 300, 400);
    expect(touch.view().joystick).toMatchObject({ base: { x: 300, y: 400 }, x: 300, y: 400 });
    expect(Math.hypot(input.move.x, input.move.y)).toBe(0);
  });

  it('points where the thumb points, with up as positive', () => {
    touch.down(THUMB, 300, 400);
    touch.move(THUMB, 300, 400 - layout.joystick.r);
    expect(input.move.x).toBeCloseTo(0);
    expect(input.move.y).toBeCloseTo(1);
    touch.move(THUMB, 300 + layout.joystick.r, 400);
    expect(input.move.x).toBeGreaterThan(0.6);
  });

  it('ignores a trembling thumb but gives full speed well before the rim', () => {
    const { r } = layout.joystick;
    touch.down(THUMB, 300, 400);
    touch.move(THUMB, 300 + r * tuning.touch.deadZone * 0.9, 400);
    expect(input.move.x).toBe(0);
    touch.move(THUMB, 300 + r * tuning.touch.fullSpeedAt, 400);
    expect(input.move.x).toBeCloseTo(1);
  });

  it('follows a thumb that slides away, so turning around is quick', () => {
    touch.down(THUMB, 200, 400);
    touch.move(THUMB, 500, 400);
    expect(input.move.x).toBeCloseTo(1);
    touch.move(THUMB, 500 - layout.joystick.r * 1.9, 400);
    expect(input.move.x).toBeCloseTo(-1);
  });

  it('is not disturbed by a palm on the same side', () => {
    touch.down(THUMB, 300, 400);
    touch.move(THUMB, 400, 400);
    const before = { ...input.move };
    touch.down(9, 100, 700);
    touch.move(9, 50, 600);
    touch.up(9);
    expect(input.move).toEqual(before);
  });
});

describe('buttons', () => {
  it('runs, jumps and smashes with three fingers at once', () => {
    touch.down(THUMB, 300, 400);
    touch.move(THUMB, 400, 400);
    touch.down(SMASH, layout.smash.x, layout.smash.y);
    touch.down(JUMP, layout.jump.x, layout.jump.y);
    expect(input).toMatchObject({ jumpPressed: true, smashPressed: true, smashHeld: true });
    expect(input.move.x).toBeCloseTo(1);
    touch.up(JUMP);
    expect(input.smashHeld).toBe(true);
    expect(input.move.x).toBeCloseTo(1);
  });

  it('holds smash until the last finger leaves it', () => {
    touch.down(SMASH, layout.smash.x, layout.smash.y);
    touch.down(8, layout.smash.x + 10, layout.smash.y);
    touch.up(SMASH);
    expect(input.smashHeld).toBe(true);
    touch.up(8);
    expect(input.smashHeld).toBe(false);
    expect(input.smashPressed).toBe(true); // a quick tap is remembered until it is used
  });

  it('gives a near miss to the closest button, but leaves the top of the screen alone', () => {
    const { smash, jump } = layout;
    touch.down(1, smash.x - smash.r * 1.6, smash.y + smash.r * 0.8);
    expect(input).toMatchObject({ smashHeld: true, jumpPressed: false });
    touch.reset();
    touch.down(2, jump.x + jump.r * 0.9, jump.y - jump.r * 1.4);
    expect(input).toMatchObject({ smashHeld: false, jumpPressed: true });
    touch.reset();
    touch.down(3, 1000, 60);
    expect(input).toEqual(createInputState());
  });

  it('keeps a finger on its button even when it slides off', () => {
    touch.down(SMASH, layout.smash.x, layout.smash.y);
    touch.move(SMASH, 200, 200);
    expect(input.smashHeld).toBe(true);
    expect(input.move).toEqual({ x: 0, y: 0 });
  });
});

describe('losing touches', () => {
  it('lets go of everything on reset and when the screen turns', () => {
    for (const interrupt of [() => touch.reset(), () => touch.setLayout(touchLayout(820, 1180, none))]) {
      touch.down(THUMB, 300, 400);
      touch.move(THUMB, 400, 400);
      touch.down(SMASH, layout.smash.x, layout.smash.y);
      interrupt();
      expect(input).toEqual(createInputState());
      touch.move(THUMB, 500, 400); // the old finger is still there but no longer counts
      expect(input.move).toEqual({ x: 0, y: 0 });
      touch.setLayout(layout);
    }
  });
});

describe('layout', () => {
  const screens = { 'iPad mini': [1133, 744], 'iPad Air': [1180, 820], 'iPad Pro 13': [1376, 1032], 'iPad 9': [1080, 810], iPhone: [852, 393] } as const;

  it.each(Object.entries(screens))('fits %s', (_, [w, h]) => {
    const l = touchLayout(w, h, { top: 0, right: 20, bottom: 20, left: 20 });
    for (const c of [l.joystick, l.smash, l.jump]) {
      expect(c.x - c.r).toBeGreaterThanOrEqual(0);
      expect(c.x + c.r).toBeLessThanOrEqual(w - 20);
      expect(c.y - c.r).toBeGreaterThanOrEqual(0);
      expect(c.y + c.r).toBeLessThanOrEqual(h);
    }
    expect(Math.hypot(l.smash.x - l.jump.x, l.smash.y - l.jump.y)).toBeGreaterThan(l.smash.r + l.jump.r); // no overlap
    expect(l.jump.r * 2).toBeGreaterThanOrEqual(60);
    expect(l.joystick.x + l.joystick.r).toBeLessThan(l.smash.x - l.smash.r);
  });
});
