import * as THREE from 'three';
import { NO_SEEK } from '../src/config/seek';
import { tuning } from '../src/config/tuning';
import { Emitter } from '../src/core/events';
import { ChainReactions } from '../src/destruction/chain';
import { Destructible, type DestructionContext } from '../src/destruction/destructible';
import { FragmentPool } from '../src/destruction/fragments';
import { LooseBricks } from '../src/destruction/looseBricks';
import { createInputState } from '../src/input/inputState';
import { Coop, type CoopParts, type Wire } from '../src/net/coop';
import type { Member } from '../src/net/roster';
import { PlayerController } from '../src/player/controller';
import { Friend } from '../src/player/friend';
import { Smash } from '../src/player/smash';
import { Ball } from '../src/toys/ball';
import { LooseCoins } from '../src/toys/coins';
import { Trampolines } from '../src/toys/trampoline';
import { addGroundColliders } from '../src/world/bounds';
import { planTown } from '../src/world/town';
import { materials } from './stage';
import { createPhysicsWorld } from '../src/physics/world';

const STEP = tuning.physics.step;
export const plan = planTown();
/** The same numbers every time, so that a failure can be looked into. */
export const dice = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };

/**
 * Whole towns with a slow, uneven line between them and a clock of their own each. As with the real relay, everybody
 * hears everything in the same order, also who is there: the last thing somebody did comes before the news that he left.
 */
export class Group {
  now = 0;
  /** Who is there according to the relay; the towns hear of it a moment later. */
  private members: Member[] = [];
  private post: { to: string; at: number; arrive(): void }[] = [];
  private readonly ready = new Map<string, number>();
  private readonly towns: { id: string; wire: Wire; members: Member[]; step(): void }[] = [];
  /** Pieces fly by chance in the game itself, so that has to be the same every time as well. */
  constructor(private readonly random: () => number) { Math.random = dice(Math.floor(random() * 2 ** 32)); }

  enter(id: string) {
    this.members = [...this.members, { id, since: Math.max(0, ...this.members.map((m) => m.since)) + 1, look: 'blue', world: 'same' }];
    this.announce();
  }

  leave(id: string) {
    this.members = this.members.filter((m) => m.id !== id);
    this.post = this.post.filter((m) => m.to !== id);
    this.towns.find((t) => t.id === id)!.members = []; // he has hung up, and knows it at once
    this.announce();
  }

  private announce() {
    const { members } = this;
    for (const { id } of members) { const town = this.towns.find((t) => t.id === id)!; this.deliver(id, () => { town.members = members; }); }
  }

  /** Late by 20 to 80 ms, but never out of order. */
  private deliver(to: string, arrive: () => void) {
    const at = Math.max(this.ready.get(to) ?? 0, this.now + 20 + this.random() * 60);
    this.ready.set(to, at);
    this.post.push({ to, at, arrive });
  }

  town(id: string, ahead = 0) {
    const pair = this;
    const wire: Wire = {
      id,
      get members() { return town.members; },
      onMessage: null,
      send(text) { for (const { id: to } of pair.members) if (to !== id) pair.deliver(to, () => pair.towns.find((t) => t.id === to)!.wire.onMessage?.(id, text)); },
    };
    const scene = new THREE.Scene(), world = createPhysicsWorld(), events = new Emitter();
    addGroundColliders(world);
    const fragments = new FragmentPool(world, events);
    const context: DestructionContext = { scene, world, fragments, events, materials, bricks: new LooseBricks(scene, materials, fragments, plan.objects.flatMap((o) => [...o.def.bits])) };
    const objects = plan.objects.map(({ def, spots }) => new Destructible(context, def, spots)), chain = new ChainReactions(objects, fragments);
    const balls = plan.toys.balls.map((b) => new Ball(scene, world, materials, events, b, b.colors)), trampolines = new Trampolines(scene, world, materials, events, plan.toys.trampolines);
    const player = new PlayerController(world), smash = new Smash([...objects, ...balls], events), input = createInputState();
    const clock = () => pair.now + ahead;
    const purse = { mine: 0, theirs: {} as Record<string, number> };
    events.on('coin', ({ remote }) => { if (!remote) purse.mine++; });
    const coins = new LooseCoins(scene, materials, events, objects, plan.toys.trampolines);
    context.onSmashed = (object, hit) => coins.drop(object, hit);
    const coop = new Coop(wire, 'same', { context, objects, balls, trampolines, player, smash, events, spare: [], newFriend: () => new Friend(scene, world, materials, events), footfall() {}, onJoined() {}, onMoved() {}, onSeek: (view) => { town.view = view; }, belongings: () => town.belongings, coins: () => purse.mine, onCoins: (from, n) => { purse.theirs[from] = n; }, takeCoin: (...coin) => coins.take(...coin) }, clock);
    coins.onTaken = (...coin) => coop.tookCoin(...coin);
    world.step();
    const town = {
      id, wire, view: NO_SEEK, belongings: { hat: null, pig: undefined } as ReturnType<CoopParts['belongings']>, members: [] as Member[], objects, balls, player, input, coop, events, purse, coins,
      condition: () => objects.map((o) => `${o.round}.${o.state === 'rebuilding' ? 0 : o.stage}.${o.spotIndex}`).join(' '),
      step() {
        coop.update(clock());
        const company = coop.friends, places = company.map((f) => f.position), { leads } = coop;
        coop.seek.step(input);
        smash.step(input, player); player.step(input, smash.drive); world.step();
        fragments.step(player, ...company);
        chain.step();
        coins.step(player);
        for (const friend of coop.everybody) { friend.step(player.position); friend.render(STEP, () => 0, player.position); }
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
      const arrived = this.post.filter((m) => m.at <= this.now);
      this.post = this.post.filter((m) => m.at > this.now);
      for (const m of arrived) m.arrive();
      for (const town of this.towns) town.step();
    }
  }
}

export const strike = (o: Destructible, power = 1) => o.hit({ x: o.spot.x, z: o.spot.z - 0.5, dirX: 0, dirZ: 1, power, source: 'fist' });
