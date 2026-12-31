import { beforeAll, describe, expect, it, vi } from 'vitest';
import { useScore } from '../src/config/score';
import { tuning } from '../src/config/tuning';
import { initPhysics } from '../src/physics/world';
import { blinksOut } from '../src/player/friend';
import { Smash } from '../src/player/smash';
import type { Target } from '../src/player/targeting';
import { isInside } from '../src/world/bounds';
import { HEDGE_LINE } from '../src/world/layout';
import { dice, Group, plan } from './group';

vi.setConfig({ testTimeout: 60_000 });
beforeAll(initPhysics);

const { box } = tuning, { yaw } = tuning.camera;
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

/** The first of them boxes the second, who stands `apart` from him towards +x and has some coins. */
function meet(ids: string[], { apart = 1.8, coins = 5, seed = 3 } = {}) {
  const group = new Group(dice(seed)), towns = ids.map((id, i) => group.town(id, i * 1000));
  for (const id of ids) group.enter(id);
  const [a, b] = towns as [Town, Town], spot = openSpot(a), hits = towns.map(() => 0), finals = towns.map(() => 0);
  a.player.place(spot.x, spot.z);
  a.player.heading = Math.PI / 2;
  b.player.place(spot.x + apart, spot.z);
  towns.slice(2).forEach((t, i) => t.player.place(-8 + 2 * i, -7.4));
  b.purse.mine = coins;
  towns.forEach((t, i) => t.events.on('box', ({ final }) => { hits[i]!++; if (final) finals[i]!++; }));
  group.run(0.6);
  const lying = (t: Town) => t.coins.places.map(({ x, z }) => [x, z]);
  return { group, towns, a, b, spot, hits, finals, lying };
}

/** Taps the button `times` times, slowly enough for them to be single punches. */
const tap = ({ group, a }: ReturnType<typeof meet>, times: number) => { for (let i = 0; i < times; i++) { a.input.smashPressed = true; group.run(0.9); } };

describe('boxing a friend', () => {
  it('only makes him sway at first, and the fourth punch makes him hop and drop one coin, in the same place for everybody', () => {
    const pair = meet(['a', 'b', 'c']), { group, towns, a, b, hits, finals, lying } = pair, before = b.player.position.x;
    tap(pair, 3);
    expect(hits).toEqual([3, 3, 3]);
    expect(finals).toEqual([0, 0, 0]);
    expect(b.purse.mine).toBe(5);
    expect(b.player.position.x).toBeCloseTo(before);
    expect(a.coop.friends[0]!.canBeHit).toBe(true);
    let highest = 0;
    a.input.smashPressed = true;
    group.run(1, () => { highest = Math.max(highest, b.player.position.y); });
    expect(highest).toBeGreaterThan(0.4);
    expect(highest).toBeLessThan(1);
    expect(finals).toEqual([1, 1, 1]);
    expect(b.player.grounded).toBe(true);
    expect(b.player.position.x - before).toBeGreaterThan(1);
    expect(b.player.position.x - before).toBeLessThan(3);
    group.run(0.8); // everybody has heard, also if he landed right on it and has it again
    expect(b.purse.mine + lying(b).length).toBe(5);
    expect(lying(b).length).toBeLessThanOrEqual(1);
    for (const t of towns) expect(lying(t)).toEqual(lying(b));
  });

  it('takes three in a row with the button held, as the third is with both fists, and that costs more', () => {
    const { group, a, b, hits, finals } = meet(['a', 'b']);
    let dropped = 0;
    a.input.smashHeld = true;
    group.run(1.3, () => { dropped = Math.max(dropped, 5 - b.purse.mine); });
    expect(hits).toEqual([3, 3]);
    expect(finals).toEqual([1, 1]);
    expect(dropped).toBe(box.strongCoins);
  });

  it('starts from the beginning when he has been left alone for a while', () => {
    const pair = meet(['a', 'b']);
    tap(pair, 3);
    pair.group.run(box.forget);
    tap(pair, 3);
    expect(pair.hits).toEqual([6, 6]);
    expect(pair.finals).toEqual([0, 0]);
  });

  it('adds up when several do it, and he still only hops and pays once', () => {
    const pair = meet(['a', 'b', 'c']), { group, towns, a, b, spot, finals, lying } = pair, c = towns[2]!;
    c.player.place(spot.x + 3.6, spot.z);
    c.player.heading = -Math.PI / 2;
    group.run(0.5);
    for (let i = 0; i < 2; i++) { a.input.smashPressed = c.input.smashPressed = true; group.run(0.9); }
    group.run(1);
    expect(finals[1]).toBe(1);
    expect(b.purse.mine + lying(b).length).toBe(5);
    expect(lying(b).length).toBeLessThanOrEqual(1);
    for (const t of towns) expect(lying(t)).toEqual(lying(b));
  });

  it('lets anybody have the coin, and it counts only once', () => {
    const pair = meet(['a', 'b']), { group, a, b, lying } = pair;
    tap(pair, 3);
    a.input.smashPressed = true;
    group.run(0.45);
    const [[x, z]] = lying(b) as [[number, number]];
    b.player.place(x + 5, z);
    a.player.place(x, z);
    group.run(1.5);
    expect([a.purse.mine, b.purse.mine]).toEqual([1, 4]);
    expect([a.purse.theirs.b, b.purse.theirs.a]).toEqual([4, 1]);
    expect([lying(a), lying(b)]).toEqual([[], []]);
  });

  it('is only a hop for somebody without coins', () => {
    const pair = meet(['a', 'b'], { coins: 0 });
    tap(pair, 4);
    pair.group.run(0.3);
    expect(pair.finals).toEqual([1, 1]);
    expect(pair.b.purse.mine).toBe(0);
    expect(pair.lying(pair.a)).toEqual([]);
  });

  it('is not possible for a while after the hop, however much one hammers, and then it is', () => {
    const { group, a, b, spot, hits, finals } = meet(['a', 'b']);
    const back = () => { b.player.position.x = spot.x + 1.8; b.player.position.z = spot.z; a.player.position.x = spot.x; a.player.position.z = spot.z; };
    a.input.smashHeld = true;
    group.run(1.6);
    expect(finals).toEqual([1, 1]);
    const [before] = hits;
    group.run(box.shield - 1.1, back);
    expect(hits[0]).toBe(before);
    group.run(2.4, back);
    expect(finals).toEqual([2, 2]);
  });

  it('takes facing him: nobody boxes somebody behind his back', () => {
    const { group, a, hits } = meet(['a', 'b']);
    a.player.heading = -Math.PI / 2;
    a.input.smashPressed = true;
    group.run(0.8);
    expect(hits).toEqual([0, 0]);
  });

  /** Right beside a car, with the friend `turned` away from the direction to it, `apart` from him. */
  function byTheCar(turned: number, apart: number) {
    const pair = meet(['a', 'b']), { group, a, b } = pair, car = a.objects.find((o) => o.def.kind === 'car')!, { spot, radius } = car;
    let at: { x: number; z: number } | undefined;
    for (let i = 0; i < 32 && !at; i++) {
      const w = (i / 32) * Math.PI * 2, x = spot.x + Math.cos(w) * (radius + 0.9), z = spot.z + Math.sin(w) * (radius + 0.9), { distance } = car.nearestPoint(x, z);
      if (distance > 0.7 && distance < 1.8 && a.objects.every((o) => o === car || o.nearestPoint(x, z).distance > 1)) at = { x, z };
    }
    const near = car.nearestPoint(at!.x, at!.z), towards = Math.atan2(near.x - at!.x, near.z - at!.z) + turned;
    a.player.place(at!.x, at!.z);
    a.player.heading = towards;
    // Straight into place: what matters is what he aims at, not whether the other one could stand there.
    b.player.place(at!.x + Math.sin(towards) * apart, at!.z + Math.cos(towards) * apart);
    group.run(0.5);
    const { stage, round } = car;
    a.input.smashPressed = true;
    group.run(0.6);
    return { hits: pair.hits, smashed: car.stage + car.round * 10 > stage + round * 10 };
  }

  it('goes before smashing something beside him', () => {
    expect(byTheCar(Math.PI, 1.8)).toEqual({ hits: [1, 1], smashed: false });
    expect(byTheCar(Math.PI / 2, 1.8)).toEqual({ hits: [1, 1], smashed: false });
  });

  it('does not reach through a car to whoever smashes it from the other side', () => {
    const { group, a, hits } = meet(['a', 'b'], { apart: 3.2 }), { x, z } = a.player.position, seen: string[] = [];
    // Something between them, nearer than the friend.
    const wall: Target = { canBeHit: true, nearestPoint: (px, pz) => ({ x: x + 1.4, z, distance: Math.hypot(x + 1.4 - px, z - pz) }), hit: () => { seen.push('wall'); return true; } };
    const smash = new Smash([wall], a.events, () => a.coop.friends);
    const input = { ...a.input, smashPressed: true };
    for (let i = 0; i < 20; i++) smash.step(input, a.player);
    group.run(0.5);
    expect(seen).toEqual(['wall']);
    expect(hits).toEqual([0, 0]);
  });

  it('with a ground slam only reaches whoever is really close, and counts as two', () => {
    for (const [apart, reached] of [[1.6, true], [3.4, false]] as const) {
      const pair = meet(['a', 'b'], { apart }), { group, a, b, spot, hits, finals } = pair;
      if (reached) { tap(pair, 2); a.player.place(spot.x, spot.z); }
      const before = hits[0]!;
      let dropped = 0;
      a.input.jumpPressed = true;
      group.run(0.2);
      a.input.smashPressed = true;
      group.run(0.75, () => { dropped = Math.max(dropped, 5 - b.purse.mine); });
      expect(hits[0]! - before, `${apart} apart`).toBe(reached ? 1 : 0);
      expect(finals, `${apart} apart`).toEqual(reached ? [1, 1] : [0, 0]);
      expect(dropped, `${apart} apart`).toBe(reached ? box.strongCoins : 0);
    }
  });

  it('leaves him the steering all the time but for the hop, so that he can run away', () => {
    const pair = meet(['a', 'b']), { group, b } = pair;
    const runs = () => {
      b.input.move.x = Math.cos(yaw); b.input.move.y = -Math.sin(yaw); // towards +x
      const { x } = b.player.position;
      group.run(0.5);
      b.input.move.x = b.input.move.y = 0;
      return b.player.position.x - x;
    };
    tap(pair, 1);
    expect(runs()).toBeGreaterThan(2);
    b.player.place(pair.spot.x + 1.8, pair.spot.z);
    group.run(0.3);
    tap(pair, 3);
    expect(pair.finals).toEqual([1, 1]);
    expect(runs()).toBeGreaterThan(2);
  });
});

describe('whoever boxes', () => {
  /** What the first one sees of the second: where he is drawn, step by step from the moment of the fourth press. */
  function watch(pair: ReturnType<typeof meet>, seconds: number) {
    const { group, a } = pair, path: { t: number; x: number; y: number; z: number }[] = [];
    tap(pair, 3);
    a.input.smashPressed = true;
    group.run(seconds, (i) => {
      const friend = a.coop.friends[0]!, { x, z } = a.player.position;
      friend.render(tuning.physics.step, () => 0, { x, z });
      const at = a.scene.getObjectByName('friend')!.position;
      path.push({ t: i * tuning.physics.step, x: at.x, y: at.y, z: at.z });
    });
    return path;
  }

  it('sees him hop at once, a single time, and glide to where he really is', () => {
    const pair = meet(['a', 'b']), { b } = pair, path = watch(pair, 2.5), from = path[0]!;
    const soon = path.find((p) => p.t >= tuning.smash.punch.impact + tuning.smash.hitStop + 0.1)!;
    expect(soon.y).toBeGreaterThan(0.25);
    expect(soon.x - from.x).toBeGreaterThan(0.25);
    let hops = 0, longest = 0, back = 0;
    path.forEach((p, i) => {
      const q = path[i - 1];
      if (!q) return;
      if (p.y > 0.1 && q.y <= 0.1) hops++;
      longest = Math.max(longest, Math.hypot(p.x - q.x, p.z - q.z));
      back = Math.max(back, q.x - p.x);
    });
    expect(hops).toBe(1);
    expect(longest).toBeLessThan(0.12);
    expect(back).toBeLessThan(0.05);
    const last = path.at(-1)!, real = b.player.position;
    expect(Math.hypot(last.x - real.x, last.z - real.z)).toBeLessThan(0.03);
  });

  it('sees him come back if it turns out that he did not hop after all', () => {
    const pair = meet(['a', 'b']);
    Object.defineProperty(pair.b.player, 'isRescued', { get: () => true }); // being helped out of a tight spot just now
    const path = watch(pair, 2.5), last = path.at(-1)!;
    expect(Math.hypot(last.x - pair.b.player.position.x, last.z - pair.b.player.position.z)).toBeLessThan(0.03);
  });

  it('never sees him fly into a house', () => {
    const pair = meet(['a', 'b']), { a, b, group } = pair, house = a.objects.find((o) => o.def.kind === 'house')!, { radius } = tuning.player;
    let nearest = Infinity, tried = 0;
    for (let i = 0; i < 16; i++) {
      const w = (i / 16) * Math.PI * 2, x = house.spot.x + Math.cos(w) * 9, z = house.spot.z + Math.sin(w) * 9, p = house.nearestPoint(x, z), d = Math.hypot(x - p.x, z - p.z);
      const ux = (x - p.x) / d, uz = (z - p.z) / d;
      b.player.place(p.x + ux * 1.1, p.z + uz * 1.1);
      group.run(0.4);
      const friend = a.coop.friends[0]!;
      friend.shield = 0;
      for (let k = 0; k < 2; k++) friend.hit({ x: 0, z: 0, dirX: -ux, dirZ: -uz, power: 2, source: 'fist' });
      group.run(0.8, () => {
        friend.render(tuning.physics.step, () => 0, a.player.position);
        const at = a.scene.getObjectByName('friend')!.position;
        nearest = Math.min(nearest, house.nearestPoint(at.x, at.z).distance);
      });
      tried++;
      group.run(box.shield);
    }
    expect(tried).toBe(16);
    expect(nearest).toBeGreaterThan(radius - 0.15);
  });
});

describe('afterwards', () => {
  it('he hops before he blinks, blinks slowly, and stops when he can be boxed again', () => {
    expect(blinksOut(box.shield)).toBe(false);
    expect(blinksOut(0)).toBe(false);
    let blinks = 0, out = false, dark = 0;
    for (let left: number = box.shield; left > 0; left -= 0.01) { const now = blinksOut(left); if (now && !out) blinks++; if (now) dark++; out = now; }
    expect(blinks / box.shield).toBeLessThanOrEqual(3);
    expect(blinks).toBeGreaterThan(2);
    expect(dark * 0.01).toBeLessThan(box.shield / 3);
  });

  it('nobody ever has fewer than no coins', () => {
    const { earn, drop, clear } = useScore.getState();
    clear(); earn(2); drop(1);
    expect(useScore.getState()).toMatchObject({ mine: 1, dropped: true });
    drop(3);
    expect(useScore.getState().mine).toBe(0);
    earn(1);
    expect(useScore.getState()).toMatchObject({ mine: 1, dropped: false });
    clear();
  });
});
