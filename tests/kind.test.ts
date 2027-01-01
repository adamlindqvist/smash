import { beforeAll, describe, expect, it, vi } from 'vitest';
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

/** The game is for small children: nobody can do anything to anybody else. */
describe('friends are kind', () => {
  it('a friend right in front notices nothing of punches, both fists or a ground slam, and keeps his coins', () => {
    const group = new Group(dice(3)), a = group.town('a'), b = group.town('b', 1000);
    for (const id of ['a', 'b']) group.enter(id);
    const spot = openSpot(a);
    a.player.place(spot.x, spot.z);
    a.player.heading = Math.PI / 2;
    b.player.place(spot.x + 1.2, spot.z);
    b.purse.mine = 5;
    group.run(0.6);
    expect(a.coop.friends.length).toBe(1);

    const before = { ...b.player.position }, swings: string[] = [];
    let farthest = 0;
    a.events.on('swing', ({ kind, remote }) => { if (!remote) swings.push(kind); });
    a.events.on('slam', ({ remote }) => { if (!remote) swings.push('landed'); });
    const watch = () => { const { x, y, z } = b.player.position; farthest = Math.max(farthest, Math.hypot(x - before.x, y - before.y, z - before.z)); };

    a.input.smashHeld = true;
    group.run(3, watch);
    a.input.smashHeld = false;
    group.run(0.8, watch);
    a.input.jumpPressed = true;
    group.run(0.2, watch);
    a.input.smashPressed = true;
    group.run(1.5, watch);

    expect(new Set(swings)).toEqual(new Set(['punch', 'overhead', 'slam', 'landed']));
    expect(farthest).toBeLessThan(0.01);
    expect(b.purse.mine).toBe(5);
    expect([a, b].map((t) => t.coins.places.length)).toEqual([0, 0]);
  });
});
