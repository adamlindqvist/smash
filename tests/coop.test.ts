import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { tuning } from '../src/config/tuning';
import { Emitter } from '../src/core/events';
import { ChainReactions } from '../src/destruction/chain';
import { Destructible, type DestructionContext } from '../src/destruction/destructible';
import { FragmentPool } from '../src/destruction/fragments';
import { LooseBricks } from '../src/destruction/looseBricks';
import { createInputState } from '../src/input/inputState';
import { Coop, type Wire } from '../src/net/coop';
import { Playout } from '../src/net/playout';
import { describeWorld, read } from '../src/net/protocol';
import type { Member } from '../src/net/roster';
import { createPhysicsWorld, initPhysics } from '../src/physics/world';
import { PlayerController } from '../src/player/controller';
import { Friend } from '../src/player/friend';
import { Smash } from '../src/player/smash';
import { Ball } from '../src/toys/ball';
import { Trampolines } from '../src/toys/trampoline';
import { addGroundColliders } from '../src/world/bounds';
import { planTown } from '../src/world/town';
import { materials } from './stage';

beforeAll(initPhysics);
/** Several whole towns at once take their time on the small computers that check every change. */
vi.setConfig({ testTimeout: 60_000 });

const STEP = tuning.physics.step, plan = planTown();
/** The same numbers every time, so that a failure can be looked into. */
const dice = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };

/** Whole towns with a slow, uneven line between them and a clock of their own each. */
class Group {
  now = 0;
  members: Member[] = [];
  private post: { to: string; from: string; at: number; text: string }[] = [];
  readonly towns: { id: string; wire: Wire; step(): void }[] = [];
  constructor(readonly random: () => number) {}

  enter(id: string) { this.members = [...this.members, { id, since: Math.max(0, ...this.members.map((m) => m.since)) + 1, look: 'blue', world: 'same' }]; }
  leave(id: string) { this.members = this.members.filter((m) => m.id !== id); this.post = this.post.filter((m) => m.to !== id); }

  town(id: string, ahead = 0) {
    const pair = this, nobody: Member[] = [], ready = new Map<string, number>();
    const wire: Wire = {
      id,
      get members() { return pair.members.some((m) => m.id === id) ? pair.members : nobody; },
      onMessage: null,
      send(text) {
        // Late by 20 to 80 ms, but never out of order.
        for (const { id: to } of this.members) if (to !== id) {
          const at = Math.max(ready.get(to) ?? 0, pair.now + 20 + pair.random() * 60);
          ready.set(to, at);
          pair.post.push({ to, from: id, text, at });
        }
      },
    };
    const scene = new THREE.Scene(), world = createPhysicsWorld(), events = new Emitter();
    addGroundColliders(world);
    const fragments = new FragmentPool(world, events);
    const context: DestructionContext = { scene, world, fragments, events, materials, bricks: new LooseBricks(scene, materials, fragments, plan.objects.flatMap((o) => [...o.def.bits])) };
    const objects = plan.objects.map(({ def, spots }) => new Destructible(context, def, spots)), chain = new ChainReactions(objects, fragments);
    const balls = plan.toys.balls.map((b) => new Ball(scene, world, materials, events, b, b.colors)), trampolines = new Trampolines(scene, world, materials, events, plan.toys.trampolines);
    const player = new PlayerController(world), smash = new Smash([...objects, ...balls], events), input = createInputState();
    const clock = () => pair.now + ahead;
    const coop = new Coop(wire, 'same', { context, objects, balls, trampolines, player, smash, events, spare: [], newFriend: () => new Friend(scene, materials.plastic), footfall() {}, onJoined() {} }, clock);
    world.step();
    const town = {
      id, wire, objects, balls, player, input, coop, events,
      condition: () => objects.map((o) => `${o.round}.${o.state === 'rebuilding' ? 0 : o.stage}.${o.spotIndex}`).join(' '),
      step() {
        coop.update(clock());
        const company = coop.friends, places = company.map((f) => f.position), { leads } = coop;
        smash.step(input, player); player.step(input, smash.drive); world.step();
        fragments.step(player, ...company);
        chain.step();
        for (const ball of balls) ball.step(player, objects, company);
        let rebuilding = objects.filter((o) => o.state === 'rebuilding').length;
        for (const o of objects) { const before = o.state; o.step(player.position, rebuilding >= 2, places, leads); if (before === 'gone' && o.state === 'rebuilding') rebuilding++; }
        coop.report(clock());
      },
    };
    this.towns.push(town);
    return town;
  }

  run(seconds: number, each?: (i: number) => void) {
    for (let i = 0; i < Math.round(seconds / STEP); i++) {
      this.now += STEP * 1000;
      each?.(i);
      for (const m of this.post.filter((m) => m.at <= this.now)) this.towns.find((t) => t.id === m.to)?.wire.onMessage?.(m.from, m.text);
      this.post = this.post.filter((m) => m.at > this.now);
      for (const town of this.towns) town.step();
    }
  }
}

const strike = (o: Destructible, power = 1) => o.hit({ x: o.spot.x, z: o.spot.z - 0.5, dirX: 0, dirZ: 1, power, source: 'fist' });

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

  it.each([5, 88])('stay alike with five players, some of whom come and go (%i)', (seed) => {
    const random = dice(seed), group = new Group(random), towns = ['a', 'b', 'c', 'd', 'e'].map((id, i) => group.town(id, i * 1000));
    group.enter('a'); group.enter('b');
    const busy = (i: number) => {
      if (i % 45 === 0) for (const { input } of towns) { const w = random() * 7; input.move.x = Math.cos(w); input.move.y = Math.sin(w); input.smashHeld = random() < 0.8; }
      if (i % 200 === 0) { const n = Math.floor(random() * towns[0]!.objects.length); for (const t of towns) strike(t.objects[n]!); }
      if (i % 170 === 0) towns[Math.floor(random() * 5)]!.balls[0]!.hit({ x: 0, z: 0, dirX: 1, dirZ: 0, power: 1, source: 'fist' });
    };
    group.run(4, busy);
    group.enter('c'); group.enter('d');
    group.run(4, busy);
    group.enter('e');
    group.run(4, busy);
    group.leave('a'); // the one who led
    group.run(4, busy);
    group.enter('a');
    group.run(5, busy);
    for (const { input } of towns) { input.move.x = input.move.y = 0; input.smashHeld = false; }
    group.run(2);
    const same = () => new Set(towns.map((t) => t.condition())).size === 1;
    for (let i = 0; i < 30 && !same(); i++) group.run(0.1);
    expect(same()).toBe(true);
    for (const t of towns) expect(t.coop.friends.length).toBe(4);
    expect(towns.filter((t) => t.coop.leads).map((t) => t.id)).toEqual(['b']);
    towns[0]!.balls.forEach((_, i) => {
      expect(towns.filter((t) => t.balls[i]!.mine).length).toBe(1);
      for (const t of towns) expect(t.balls[i]!.position.distanceTo(towns[0]!.balls[i]!.position)).toBeLessThan(0.3);
    });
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
    pair.run(0.3);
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
    for (const bad of ['', '{', 'null', '7', '{"t":"s"}', '{"t":"s","c":1,"p":[1,2]}', '{"t":"s","c":1,"p":[0,0,0,0,0,0,0,null]}', '{"t":"w","o":[[1]],"b":[]}', '{"t":"x"}']) expect(read(bad), bad).toBeNull();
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
