import { beforeAll, describe, expect, it, vi } from 'vitest';
import { tuning } from '../src/config/tuning';
import { initPhysics } from '../src/physics/world';
import { isInside } from '../src/world/bounds';
import { HEDGE_LINE } from '../src/world/layout';
import { dice, Group, plan } from './group';

vi.setConfig({ testTimeout: 60_000 });
beforeAll(initPhysics);

type Town = ReturnType<Group['town']>;

/** Somewhere with nothing to smash for a long way around. */
function openSpot(t: Town, room = 5): { x: number; z: number } {
  const toys = [...plan.toys.balls, ...plan.toys.trampolines];
  for (let x = -20; x <= 20; x += 0.5) for (let z = -20; z <= 20; z += 0.5) {
    if (!isInside(x, z, room) || Math.abs(x) > HEDGE_LINE - room || toys.some((o) => Math.hypot(o.x - x, o.z - z) < room + 1)) continue;
    if (t.objects.every((o) => o.places.every((s) => o.nearestPoint(x, z, s).distance > room))) return { x, z };
  }
  throw new Error('no open spot');
}

/** The first of them stands in front of the second, `apart` from him. */
function meet(ids: string[], { apart = 1.5, seed = 3 } = {}) {
  const group = new Group(dice(seed)), towns = ids.map((id, i) => group.town(id, i * 1000));
  for (const id of ids) group.enter(id);
  const [a, b] = towns as [Town, Town], spot = openSpot(a);
  a.player.place(spot.x, spot.z);
  a.player.heading = Math.PI / 2;
  b.player.place(spot.x + apart, spot.z);
  towns.slice(2).forEach((t, i) => t.player.place(spot.x - 1 - i * 1.5, spot.z + 1.5));
  b.purse.mine = 5;
  group.run(0.6);
  return { group, towns, a, b, spot };
}
const tap = (t: Town) => { t.input.smashPressed = true; };
const between = (a: Town, b: Town) => Math.hypot(a.player.position.x - b.player.position.x, a.player.position.z - b.player.position.z);

/** The game is for small children: nobody can hurt anybody, or take anything from him. */
describe('friends are kind', () => {
  it('a ground slam right beside a friend does nothing to him', () => {
    const { group, a, b } = meet(['a', 'b']), before = { ...b.player.position };
    let slams = 0;
    a.events.on('slam', ({ remote }) => { if (!remote) slams++; });
    a.input.jumpPressed = true;
    group.run(0.2);
    tap(a);
    group.run(1.5);
    expect(slams).toBe(1);
    expect(b.player.position).toEqual(before);
    expect(b.purse.mine).toBe(5);
  });

  it('nor does somebody who smashes away with his back to him', () => {
    const { group, a, b } = meet(['a', 'b']), before = { ...b.player.position };
    a.player.heading = -Math.PI / 2;
    a.input.smashHeld = true;
    tap(a);
    group.run(2);
    expect(b.player.position).toEqual(before);
    expect([a.coop.lifting.full, b.coop.lifting.full]).toEqual([false, false]);
  });
});

describe('lifting a friend', () => {
  it('lifts him up instead of punching, carries him along, and puts him down by itself without any loss', () => {
    const { group, towns, a, b } = meet(['a', 'b', 'c']), c = towns[2]!, lifts = towns.map(() => 0);
    let swings = 0;
    a.events.on('swing', () => { swings++; });
    towns.forEach((t, i) => t.events.on('lift', () => { lifts[i]!++; }));
    a.input.smashHeld = true;
    tap(a);
    group.run(1 / 60);
    expect(a.coop.lifting.carries).toBe(true); // at once, without waiting for an answer
    group.run(1);
    expect(b.player.isCarried).toBe(true);
    expect(b.player.position.y).toBeCloseTo(tuning.lift.height, 1);
    expect(between(a, b)).toBeLessThan(0.05);
    const inC = (of: Town) => c.coop.friends.find((f) => Math.abs(f.position.y - of.player.position.y) < 0.1)!;
    expect([inC(b).riding, inC(a).carrying]).toEqual([true, true]);

    a.input.move.y = 1; // away from the hedge
    group.run(0.5);
    expect(between(a, b)).toBeLessThan(2); // as far as he runs while the message is on its way
    expect(b.player.position.y).toBeCloseTo(tuning.lift.height, 1);
    a.input.move.y = 0;
    group.run(tuning.lift.seconds);
    expect([a, b, c].map((t) => t.coop.lifting.full)).toEqual([false, false, false]);
    expect(b.player.grounded).toBe(true);
    expect(b.player.position.y).toBeLessThan(0.1);
    expect(b.purse.mine).toBe(5);
    expect(c.coop.friends.some((f) => f.riding || f.carrying)).toBe(false);
    expect(lifts).toEqual([1, 1, 1]);
    expect(swings).toBe(0); // although he never let go of the button
  });

  it('lets him hop off whenever he wants, and then leaves him alone for a while', () => {
    const { group, a, b } = meet(['a', 'b']);
    tap(a);
    group.run(1);
    b.input.jumpPressed = true;
    group.run(0.1);
    expect(b.player.isCarried).toBe(false);
    group.run(1);
    expect(b.player.grounded).toBe(true);
    expect(a.coop.lifting.carries).toBe(false);
    a.player.place(b.player.position.x - 1.5, b.player.position.z);
    a.player.heading = Math.PI / 2;
    tap(a);
    group.run(0.7);
    expect(b.player.isCarried).toBe(false);
    group.run(tuning.lift.rest);
    a.player.place(b.player.position.x - 1.5, b.player.position.z);
    a.player.heading = Math.PI / 2;
    tap(a);
    group.run(0.7);
    expect(b.player.isCarried).toBe(true);
  });

  it('puts him down when the button is pressed again', () => {
    const { group, a, b } = meet(['a', 'b']);
    tap(a);
    group.run(1);
    tap(a);
    group.run(1);
    expect([a.coop.lifting.full, b.player.isCarried, b.player.grounded]).toEqual([false, false, true]);
  });

  it('works for only one when both, or two others, do it at the same moment', () => {
    for (const seed of [3, 4, 5, 6]) {
      const { group, a, b } = meet(['a', 'b'], { seed });
      b.player.heading = -Math.PI / 2;
      tap(a);
      tap(b);
      group.run(1.5);
      expect([a, b].filter((t) => t.player.isCarried).length).toBe(1);
      expect([a, b].filter((t) => t.coop.lifting.carries).length).toBe(1);

      const three = meet(['a', 'b', 'c'], { seed }), c = three.towns[2]!;
      c.player.place(three.spot.x + 3, three.spot.z);
      c.player.heading = -Math.PI / 2;
      three.group.run(0.5);
      tap(three.a);
      tap(c);
      three.group.run(1.5);
      expect(three.b.player.isCarried).toBe(true);
      expect([three.a, c].filter((t) => t.coop.lifting.carries).length).toBe(1);
    }
  });

  it('puts him down when the one who carries him leaves', () => {
    const { group, a, b } = meet(['a', 'b']);
    tap(a);
    group.run(1);
    expect(b.player.isCarried).toBe(true);
    group.leave('a');
    group.run(1);
    expect([b.player.isCarried, b.player.grounded]).toEqual([false, true]);
  });

  it('smashes what stands between them instead, and never somebody too far away', () => {
    const far = meet(['a', 'b'], { apart: 3 });
    tap(far.a);
    far.group.run(1);
    expect(far.b.player.isCarried).toBe(false);

    const { group, a, b, spot } = meet(['a', 'b'], { apart: 1.9 }), ball = a.balls[0]!;
    vi.spyOn(ball, 'nearestPoint').mockImplementation((x, z) => ({ x: spot.x + 0.7, z: spot.z, distance: Math.hypot(spot.x + 0.7 - x, spot.z - z) }));
    vi.spyOn(ball, 'hit').mockReturnValue(true);
    tap(a);
    group.run(1);
    expect(ball.hit).toHaveBeenCalled();
    expect(b.player.isCarried).toBe(false);
  });

  it('never leaves him stuck, wherever he is carried', () => {
    const { group, a, b } = meet(['a', 'b'], { seed: 9 }), random = dice(21);
    let lifts = 0;
    for (const [x, z] of [[-4.2, -7.4], [0, 14], [-1.6, -24], [6, -27], [24, 4], [27, -8], [-27, 0.6], [-26, 12], [-42, 0.6], [-47.5, 11.2]] as const) {
      a.player.place(x, z);
      b.player.place(x + 0.8, z);
      group.run(tuning.lift.rest + 0.5);
      a.player.heading = Math.atan2(b.player.position.x - a.player.position.x, b.player.position.z - a.player.position.z);
      tap(a);
      const turn = random() * Math.PI * 2, off = 0.8 + random() * 2.5;
      group.run(off, (i) => {
        if (i < 20) return;
        a.input.move.x = Math.cos(turn + i / 50); a.input.move.y = Math.sin(turn + i / 50);
        if (i % 45 === 0) a.input.jumpPressed = true;
      });
      if (b.player.isCarried) lifts++;
      b.input.jumpPressed = true;
      a.input.move.x = a.input.move.y = 0;
      group.run(1.5);
      const at = b.player.position, where = `${x}, ${z}`;
      expect(b.player.isCarried, where).toBe(false);
      expect(b.player.grounded, where).toBe(true);
      expect(isInside(at.x, at.z), where).toBe(true);
      // He gets away from there in at least one direction.
      let farthest = 0;
      for (const [mx, my] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) {
        const from = { ...b.player.position };
        b.input.move.x = mx; b.input.move.y = my;
        group.run(0.3);
        farthest = Math.max(farthest, Math.hypot(at.x - from.x, at.z - from.z));
      }
      b.input.move.x = b.input.move.y = 0;
      expect(farthest, where).toBeGreaterThan(0.8);
    }
    expect(lifts).toBeGreaterThan(6);
  });
});
