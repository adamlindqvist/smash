import * as THREE from 'three';
import { tuning } from '../src/config/tuning';
import { Emitter } from '../src/core/events';
import { ChainReactions } from '../src/destruction/chain';
import { Destructible, type DestructionContext } from '../src/destruction/destructible';
import { FragmentPool } from '../src/destruction/fragments';
import { LooseBricks } from '../src/destruction/looseBricks';
import { createInputState } from '../src/input/inputState';
import { Coop, type Wire } from '../src/net/coop';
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

/** Whole towns with a slow, uneven line between them and a clock of their own each. */
export class Group {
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
    const purse = { mine: 0, theirs: {} as Record<string, number> };
    events.on('coin', ({ remote }) => { if (!remote) purse.mine++; });
    const coins = new LooseCoins(scene, materials, events, objects, plan.toys.trampolines);
    context.onSmashed = (object, hit) => coins.drop(object, hit);
    const coop = new Coop(wire, 'same', { context, objects, balls, trampolines, player, smash, events, spare: [], newFriend: () => new Friend(scene, materials.plastic), footfall() {}, onJoined() {}, coins: () => purse.mine, onCoins: (from, n) => { purse.theirs[from] = n; }, takeCoin: (...coin) => coins.take(...coin) }, clock);
    coins.onTaken = (...coin) => coop.tookCoin(...coin);
    world.step();
    const town = {
      id, wire, objects, balls, player, input, coop, events, purse, coins,
      condition: () => objects.map((o) => `${o.round}.${o.state === 'rebuilding' ? 0 : o.stage}.${o.spotIndex}`).join(' '),
      step() {
        coop.update(clock());
        const company = coop.friends, places = company.map((f) => f.position), { leads } = coop;
        smash.step(input, player); player.step(input, smash.drive); world.step();
        fragments.step(player, ...company);
        chain.step();
        coins.step(player);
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

export const strike = (o: Destructible, power = 1) => o.hit({ x: o.spot.x, z: o.spot.z - 0.5, dirX: 0, dirZ: 1, power, source: 'fist' });
