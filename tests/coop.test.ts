import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Playout } from '../src/net/playout';
import { describeWorld, read } from '../src/net/protocol';
import { initPhysics } from '../src/physics/world';
import { planTown } from '../src/world/town';
import { dice, Group, plan, strike } from './group';

/** Several whole towns at once take their time on the small computers that check every change. */
vi.setConfig({ testTimeout: 60_000 });
beforeAll(initPhysics);

describe('several iPads', () => {
  it.each([7, 21, 1234])('agree about the town after wild play by both, also about what they hit at the same time (%i)', (seed) => {
    const random = dice(seed), pair = new Group(random), a = pair.town('a'), b = pair.town('b', 123456);
    pair.enter('a'); pair.enter('b');
    const wander = (t: typeof a) => { const w = random() * 7; t.input.move.x = Math.cos(w); t.input.move.y = Math.sin(w); t.input.smashHeld = random() < 0.8; if (random() < 0.4) t.input.jumpPressed = true; };
    pair.run(40, (i) => {
      if (i % 40 === 0) { wander(a); wander(b); }
      if (i % 300 === 0) { const n = Math.floor(random() * a.objects.length); strike(a.objects[n]!); strike(b.objects[n]!); }
    });
    expect(a.objects.reduce((n, o) => n + o.timesDestroyed, 0)).toBeGreaterThan(15);
    for (const { input } of [a, b]) { input.move.x = input.move.y = 0; input.smashHeld = false; }
    pair.run(2); // the last pieces settle and the last message arrives
    const same = () => a.condition() === b.condition();
    for (let i = 0; i < 30 && !same(); i++) pair.run(0.1);
    expect(a.condition()).toBe(b.condition());
    a.balls.forEach((ball, i) => expect(ball.position.distanceTo(b.balls[i]!.position)).toBeLessThan(0.3));
    a.balls.forEach((ball, i) => expect(ball.mine).toBe(!b.balls[i]!.mine));
  });

  it('see each other where they are, a moment later', () => {
    const pair = new Group(dice(3)), a = pair.town('a'), b = pair.town('b', -5000);
    pair.enter('a'); pair.enter('b');
    b.player.place(-9, 2);
    a.input.move.x = 0.4;
    pair.run(1.5);
    expect(a.coop.friends.length).toBe(1);
    a.input.move.x = 0;
    pair.run(1);
    const seen = b.coop.friends[0]!.position, real = a.player.position;
    expect(Math.hypot(seen.x - real.x, seen.z - real.z)).toBeLessThan(0.02);
  });

  it('show the newcomer the town as it is, without noise', () => {
    const pair = new Group(dice(5)), a = pair.town('a'), b = pair.town('b');
    pair.enter('a');
    const car = a.objects.findIndex((o) => o.def.kind === 'car'), house = a.objects.findIndex((o) => o.def.kind === 'house'), tree = a.objects.findIndex((o) => o.def.kind === 'tree');
    strike(a.objects[car]!, 9); strike(a.objects[house]!, 1);
    strike(b.objects[tree]!, 9); // smashed before he came; in the host's town it stands
    pair.run(3); // pieces in the air may still knock something over, which everybody should hear
    let noise = 0;
    b.events.on('impact', () => noise++);
    pair.enter('b');
    pair.run(0.5);
    expect(b.objects[car]!.state).toBe('gone');
    expect(b.objects[house]!.state).toBe('damaged');
    expect(b.objects[tree]!.state).toBe('whole');
    expect(noise).toBe(0);
    pair.run(20);
    expect(b.objects[car]!.state).toBe('whole');
    expect(b.condition()).toBe(a.condition());
  });

  it('play on alone when the other one leaves, whoever was host', () => {
    const pair = new Group(dice(9)), a = pair.town('a'), b = pair.town('b');
    pair.enter('a'); pair.enter('b');
    pair.run(1);
    const car = b.objects.findIndex((o) => o.def.kind === 'car');
    strike(b.objects[car]!, 9);
    pair.run(0.5);
    expect(a.objects[car]!.state).toBe('gone');
    pair.leave('a');
    pair.run(20);
    expect(b.coop.friends.length).toBe(0);
    expect(b.objects[car]!.state).toBe('whole');
    pair.enter('a');
    pair.run(1);
    expect(b.coop.leads).toBe(true);
    expect(a.coop.leads).toBe(false);
    expect(a.condition()).toBe(b.condition());
  });

  it('all see the last thing somebody did before he left', () => {
    const group = new Group(dice(6)), [a, ...others] = ['a', 'b', 'c', 'd'].map((id) => group.town(id));
    for (const { id } of others) group.enter(id);
    a!.objects.slice(0, 8).forEach((object, i) => {
      group.enter('a');
      group.run(0.5);
      strike(object);
      group.run(0.07); // just long enough to say it; it is still on its way to some
      group.leave('a');
      group.run(0.5);
      for (const t of others) expect(t.objects[i]!.stage, `${t.id}, thing ${i}`).toBe(1);
    });
  });

  it('do not shake each other or break things with the pieces the other one knocked loose', () => {
    const pair = new Group(dice(2)), a = pair.town('a'), b = pair.town('b');
    pair.enter('a'); pair.enter('b');
    pair.run(0.5);
    const seen: boolean[] = [];
    b.events.on('impact', ({ remote }) => seen.push(!!remote));
    strike(a.objects[0]!, 9);
    pair.run(1.5);
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every(Boolean)).toBe(true);
  });

  it('see the same coins, which go to whoever gets there first', () => {
    const pair = new Group(dice(6)), a = pair.town('a'), b = pair.town('b'), late = pair.town('c');
    pair.enter('a'); pair.enter('b');
    a.player.place(-9, 14); b.player.place(9, 14);
    pair.run(0.5);
    const house = a.objects.findIndex((o) => o.def.kind === 'house');
    a.objects[house]!.hit({ x: a.objects[house]!.spot.x + 0.123456, z: a.objects[house]!.spot.z + 1.654321, dirX: 0, dirZ: -1, power: 9, source: 'fist' });
    pair.run(1.5);
    const lying = a.coins.places.map(({ x, z }) => [x, z]);
    expect(lying.length).toBeGreaterThanOrEqual(5);
    expect(b.coins.places.map(({ x, z }) => [x, z])).toEqual(lying);
    expect([a.purse.mine, b.purse.mine]).toEqual([0, 0]);

    // The one who did not smash it takes one of them.
    b.player.place(lying[0]![0]!, lying[0]![1]!);
    pair.run(0.5);
    expect(b.purse.mine).toBeGreaterThan(0);
    expect(a.coins.places.length).toBe(lying.length - b.purse.mine);
    expect(a.coins.places.map(({ x, z }) => [x, z])).toEqual(b.coins.places.map(({ x, z }) => [x, z]));
    const left = a.coins.places[0]!;
    a.player.place(left.x, left.z);
    pair.run(0.5);
    expect(a.purse.mine).toBeGreaterThan(0);
    expect(a.purse.mine + b.purse.mine + a.coins.places.length).toBe(lying.length);

    // Somebody who comes later is told how many everybody has.
    pair.enter('c');
    pair.run(2);
    expect(late.purse.theirs).toEqual({ a: a.purse.mine, b: b.purse.mine });
    expect([a.purse.theirs.b, b.purse.theirs.a]).toEqual([b.purse.mine, a.purse.mine]);
  });

  it('hand the ball over to whoever touches it', () => {
    const pair = new Group(dice(4)), a = pair.town('a'), b = pair.town('b');
    pair.enter('a'); pair.enter('b');
    pair.run(0.5);
    expect([a.balls[0]!.mine, b.balls[0]!.mine]).toEqual([true, false]);
    b.balls[0]!.hit({ x: 0, z: 0, dirX: 1, dirZ: 0, power: 1, source: 'fist' });
    pair.run(0.5);
    expect([a.balls[0]!.mine, b.balls[0]!.mine]).toEqual([false, true]);
    pair.run(4);
    expect(a.balls[0]!.position.distanceTo(b.balls[0]!.position)).toBeLessThan(0.3);
  });
});

describe('messages', () => {
  it('that make no sense are ignored', () => {
    for (const bad of ['', '{', 'null', '7', '{"t":"s"}', '{"t":"s","c":1,"p":[1,2]}', '{"t":"s","c":1,"p":[0,0,0,0,0,0,0,null]}', '{"t":"w","o":[[1]],"b":[]}', '{"t":"s","c":1,"p":[0,0,0,0,0,0,0,1],"n":"7"}', '{"t":"x"}']) expect(read(bad), bad).toBeNull();
    expect(read('{"t":"s","c":1,"p":[0,0,0,0,0,0,0,1]}')).not.toBeNull();
  });

  it('are played at an even pace although they arrive unevenly', () => {
    const playout = new Playout<number>(), seen: number[] = [];
    for (let i = 0; i < 10; i++) playout.push(1000 + i * 66, i, 5000 + i * 66 + (i % 3) * 25);
    for (let now = 5000; now < 6000; now += 10) playout.play(now, (s) => seen.push(s));
    expect(seen).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('tell towns that differ apart', () => {
    expect(describeWorld(plan.objects, plan.toys)).toBe(describeWorld(planTown().objects, planTown().toys));
    expect(describeWorld(plan.objects.slice(1), plan.toys)).not.toBe(describeWorld(plan.objects, plan.toys));
  });
});
