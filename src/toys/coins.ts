import * as THREE from 'three';
import { coins as worth } from '../config/coins';
import { palette as c } from '../config/palette';
import { tuning } from '../config/tuning';
import type { Emitter, Vec3Like } from '../core/events';
import { clamp } from '../core/math';
import type { Destructible } from '../destruction/destructible';
import { castSimpleShadow, cylinder, Sculpt } from '../render/geometry';
import type { Materials } from '../render/materials';
import { isInside } from '../world/bounds';
import { groundHeight, HEDGE_LINE, isBeach, isCity, surfaceHeight } from '../world/layout';

const STEP = tuning.physics.step, TAU = Math.PI * 2;
/** There are never more than this many; the oldest make room. */
const CAPACITY = 60;
/** Seconds in the air, until they can be picked up, on the ground in all, and blinking at the end of that. */
const FLIGHT = 0.6, LIFETIME = 20, BLINKING = 3;
/** Seconds between coins from the same thing. */
const STAGGER = 0.05;
/** Whoever takes one gets to see it: it leaps up over his head, glitters there for a moment and dives into him. Seconds since he took it. Short and small: he will take hundreds. */
const GLITTERS = 0.1, RISEN = 0.18, DIVES = 0.24, GRAB = 0.38;
/** How high above his feet it hangs and where it goes in, and how much it grows on the way up. */
const OVERHEAD = 2.9, CHEST = 1.3, GROWTH = 0.12;
/** Beside each other over his head, when he takes several at once. */
const ABREAST = [0, 0.55, -0.55] as const;
/** How near he must be, from his middle to the coin's, and how high above it he can be. Generous: small thumbs do not steer that well. */
const REACH = 1.15, REACH_UP = 1.7;
/** Buster must be able to stand where a coin lies, or he might not get to it. */
const ROOM = tuning.player.radius + 0.1, HEDGE_ROOM = 0.38 + ROOM, PAD_ROOM = tuning.trampoline.radius + 0.8;
/** Farther than this from the middle of the picture they cannot be seen. */
const IN_VIEW = 17;
/** Never from higher up than this, or they would leave the picture. */
const HIGHEST = 2;
/** The height of his pockets, more or less. */
const POCKET = 1.2;

interface Coin {
  /** Which thing it came from, how often that had been rebuilt, and which of its coins this is: the same on every iPad. For those that a player dropped see `spill`. */
  object: number; round: number; n: number;
  fromX: number; fromY: number; fromZ: number;
  x: number; z: number;
  /** Lies on something this high. */
  up: number;
  /** Seconds since it popped out; negative while it waits for its turn. */
  age: number;
  /** Who took it, and for how long it has been flying there. */
  by: Vec3Like | null; taken: number;
}

/** Plain, because there can be many: a gold coin with a star on both sides, standing on its edge. */
function shape(): THREE.BufferGeometry {
  const star = new THREE.Shape(Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * TAU + Math.PI / 2, r = i % 2 ? 0.115 : 0.26; return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r); }));
  const s = new Sculpt().put(cylinder(0.42, 0.13, 0.03, 16), c.coinEdge, { rotate: [Math.PI / 2, 0, 0] });
  for (const yaw of [0, Math.PI]) s.group({ rotate: [0, yaw, 0] }, () => s.put(new THREE.CircleGeometry(0.335, 16), c.coin, { at: [0, 0, 0.068] }).put(new THREE.ShapeGeometry(star), c.coinLight, { at: [0, 0, 0.078] }));
  return s.build();
}

/** The same thousandth of a unit on every iPad, although only the others get rounded numbers. */
const even = (v: number) => Math.round(v * 1000) / 1000;

/** Where the coin with this number hangs over his head. */
const overhead = ({ x, y, z }: Vec3Like, n: number): Vec3Like => ({ x: x + ABREAST[n % 3]!, y: y + groundHeight(x, z) + OVERHEAD, z });

/**
 * Coins that jump out of what was smashed and lie on the ground until somebody runs over them. Where they land
 * follows from what was hit and how, so everybody in town sees the same coins without being told.
 */
export class LooseCoins {
  readonly mesh: THREE.InstancedMesh;
  /** Called when this player picks one up. */
  onTaken: ((object: number, round: number, n: number) => void) | null = null;

  private coins: Coin[] = [];
  /** Things with coins on top, and which of those have been taken since it was last rebuilt. Their numbers follow after those of the coins inside it. */
  private readonly roofs: { object: Destructible; id: number; round: number; taken: Set<number> }[];
  /** Taken by somebody else before they popped out here. */
  private early: string[] = [];
  private time = 0;
  private readonly solid: readonly Destructible[];
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly at = new THREE.Vector3();
  private readonly goal = new THREE.Vector3();
  private readonly size = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);

  constructor(scene: THREE.Scene, materials: Materials, private readonly events: Emitter, private readonly objects: readonly Destructible[], private readonly pads: readonly { x: number; z: number }[]) {
    this.solid = objects.filter((o) => !o.isFragile);
    this.roofs = objects.flatMap((object, id) => (object.def.treasure ? [{ object, id, round: 0, taken: new Set<number>() }] : []));
    const most = CAPACITY + this.roofs.reduce((n, { object }) => n + object.def.treasure!.length, 0);
    this.mesh = castSimpleShadow(new THREE.InstancedMesh(shape(), materials.plasticSwarm, most));
    for (let i = 0; i < most; i++) this.mesh.setColorAt(i, new THREE.Color(0xffffff)); // like everything else drawn with this material
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.customDepthMaterial = new THREE.MeshDepthMaterial(); // its own, for the same reason that the crabs have one
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /** Where they lie, or are about to land. */
  get places(): readonly { x: number; z: number }[] { return this.coins.filter((k) => !k.by); }

  /** Which coins still lie on top of that thing, where, and how high above the ground. */
  private onTop(roof: LooseCoins['roofs'][number]): { n: number; x: number; z: number; up: number }[] {
    const { object, taken } = roof, { spot, def, round, top } = object, cos = Math.cos(spot.yaw), sin = Math.sin(spot.yaw);
    if (roof.round !== round) { roof.round = round; taken.clear(); }
    if (!object.canBeHit) return [];
    return def.treasure!.map(({ x, z }, i) => ({ n: worth[def.kind] + i, x: spot.x + x * cos + z * sin, z: spot.z - x * sin + z * cos, up: top })).filter(({ n }) => !taken.has(n));
  }

  /** Those on roofs that can be taken now; for the tests. */
  get treasure(): readonly { x: number; z: number; up: number }[] { return this.roofs.flatMap((r) => this.onTop(r)); }

  /** `object` has just fallen apart from a blow at (x, z). What lay on top of it falls down as well. */
  drop(object: Destructible, blow: { x: number; z: number; dirX: number; dirZ: number }): void {
    const id = this.objects.indexOf(object), { round, spot, def } = object, count = worth[def.kind] + (def.treasure?.length ?? 0), roof = this.roofs.find((r) => r.id === id);
    // Scattered on the side that the blow came from, where whoever dealt it can see them.
    const spots = this.landings(count, { x: even(blow.x), z: even(blow.z) }, Math.atan2(-even(blow.dirZ), -even(blow.dirX)), 3.8, spot, id * 131 + round);
    this.pop(id, round, { x: spot.x, y: Math.min(def.size.y, HIGHEST), z: spot.z }, spots, roof?.round === round ? roof.taken : undefined);
  }

  /**
   * This player drops up to `count` coins, all around him. Only this iPad works out where they land, so the others have to be told.
   * `owner` is below zero, so that they are not taken for coins out of a thing, and `drop` is different every time.
   */
  spill(owner: number, drop: number, { x, y, z }: Vec3Like, count: number): { x: number; z: number }[] {
    const spots = this.landings(count, { x, z }, 0, TAU, { x, z }, drop).map((s) => ({ x: even(s.x), z: even(s.z) }));
    this.pop(owner, drop, { x, y: y + POCKET, z }, spots);
    return spots;
  }

  /** Somebody else dropped his, and they landed there. */
  spilled(owner: number, drop: number, { x, y, z }: Vec3Like, spots: readonly { x: number; z: number }[]): void { this.pop(owner, drop, { x, y: y + POCKET, z }, spots); }

  /** Somebody else picked one up. */
  take(object: number, round: number, n: number, by: Vec3Like): void {
    const coin = this.coins.find((k) => k.object === object && k.round === round && k.n === n), roof = this.roofs.find((r) => r.id === object);
    const above = !coin && roof ? this.onTop(roof).find((k) => k.n === n && roof.round === round) : undefined;
    if (above) { this.grab(this.lift(roof!, above), by, true); return; }
    if (!coin) { this.early.push(`${object}.${round}.${n}`); if (this.early.length > CAPACITY) this.early.shift(); return; }
    if (!coin.by) this.grab(coin, by, true); // otherwise both got there at the same moment, and both may keep it
  }

  /** One fixed step. */
  step(player: { position: Vec3Like }): void {
    const { x, y, z } = player.position;
    for (const roof of this.roofs) {
      const { spot, radius } = roof.object;
      if (y < 0.3 || (spot.x - x) ** 2 + (spot.z - z) ** 2 > (radius + REACH) ** 2) continue;
      for (const coin of this.onTop(roof)) {
        if (y < coin.up - 0.3 || y > coin.up + REACH_UP || (coin.x - x) ** 2 + (coin.z - z) ** 2 > REACH ** 2) continue;
        this.grab(this.lift(roof, coin), player.position, false);
        this.onTaken?.(roof.id, roof.round, coin.n);
      }
    }
    if (!this.coins.length) return;
    for (const coin of this.coins) {
      coin.age += STEP;
      if (coin.by) {
        const before = coin.taken;
        coin.taken += STEP;
        if (before < GLITTERS && coin.taken >= GLITTERS) this.events.emit('glitter', overhead(coin.by, coin.n));
      }
      else if (coin.age > FLIGHT && y < REACH_UP && !coin.up && (coin.x - x) ** 2 + (coin.z - z) ** 2 < REACH ** 2) {
        this.grab(coin, player.position, false);
        this.onTaken?.(coin.object, coin.round, coin.n);
      }
    }
    const done = (k: Coin) => (k.by ? k.taken > GRAB : k.age > LIFETIME);
    if (this.coins.some(done)) this.coins = this.coins.filter((k) => !done(k));
  }

  render(dt: number, focus: { x: number; z: number }): void {
    this.time += dt;
    let i = 0;
    for (const { x, z, up: above, fromX, fromY, fromZ, age, by, taken, n } of this.coins) {
      if (age < 0 || Math.hypot(x - focus.x, z - focus.z) > IN_VIEW || (!by && age > LIFETIME - BLINKING && age % 0.3 < 0.12)) continue;
      const t = Math.min(1, age / FLIGHT), rest = surfaceHeight(x, z) + above + 0.55;
      this.at.set(fromX + (x - fromX) * t, fromY + (rest - fromY) * t + 4 * 1.7 * t * (1 - t), fromZ + (z - fromZ) * t);
      if (t === 1) this.at.y += Math.abs(Math.sin((age - FLIGHT) * 9)) * 0.3 * Math.exp(-(age - FLIGHT) * 4) + Math.sin(this.time * 3 + n) * 0.05;
      let size = Math.min(1, 0.4 + age * 5);
      if (by) {
        const up = 1 - (1 - Math.min(1, taken / RISEN)) ** 3, down = clamp((taken - DIVES) / (GRAB - DIVES), 0, 1) ** 2;
        const top = overhead(by, n);
        this.goal.set(top.x + (by.x - top.x) * down, top.y + (CHEST - OVERHEAD) * down, top.z);
        this.at.lerp(this.goal, up);
        size *= (1 + GROWTH * up) * (1 - 0.8 * down);
      }
      this.mesh.setMatrixAt(i++, this.m.compose(this.at, this.q.setFromAxisAngle(this.up, age * (t < 1 ? 13 : 3.2) + taken * 14 + n), this.size.setScalar(size)));
    }
    for (const roof of this.roofs) {
      if (Math.hypot(roof.object.spot.x - focus.x, roof.object.spot.z - focus.z) > IN_VIEW) continue;
      for (const { x, z, up: above, n } of this.onTop(roof)) {
        this.at.set(x, surfaceHeight(x, z) + above + 0.6 + Math.sin(this.time * 3 + n) * 0.05, z);
        this.mesh.setMatrixAt(i++, this.m.compose(this.at, this.q.setFromAxisAngle(this.up, this.time * 3.2 + n), this.size.setScalar(1)));
      }
    }
    this.mesh.count = i;
    this.mesh.visible = i > 0;
    if (i) this.mesh.instanceMatrix.needsUpdate = true;
  }

  clear(): void { this.coins = []; this.early = []; for (const { taken } of this.roofs) taken.clear(); }
  warm(visible: boolean): void { this.mesh.count = visible ? 1 : 0; this.mesh.visible = visible; }

  /** They jump out at `from`, which is as high above the ground as its `y`. */
  private pop(object: number, round: number, from: Vec3Like, spots: readonly { x: number; z: number }[], without?: ReadonlySet<number>): void {
    spots.forEach(({ x, z }, n) => {
      if (without?.has(n)) return;
      const gone = this.early.indexOf(`${object}.${round}.${n}`);
      if (gone >= 0) { this.early.splice(gone, 1); return; }
      this.coins.push({ object, round, n, fromX: from.x, fromY: groundHeight(from.x, from.z) + from.y, fromZ: from.z, x, z, up: 0, age: -n * STAGGER, by: null, taken: 0 });
    });
    if (this.coins.length > CAPACITY) this.coins.splice(0, this.coins.length - CAPACITY);
  }

  /** Takes a coin down from the top of something: from then on it is like any other. */
  private lift({ id, round, taken }: LooseCoins['roofs'][number], { n, x, z, up }: { n: number; x: number; z: number; up: number }): Coin {
    taken.add(n);
    const coin: Coin = { object: id, round, n, fromX: x, fromY: 0, fromZ: z, x, z, up, age: FLIGHT, by: null, taken: 0 };
    this.coins.push(coin);
    return coin;
  }

  private grab(coin: Coin, by: Vec3Like, remote: boolean): void {
    coin.by = by;
    this.events.emit('coin', { x: coin.x, y: surfaceHeight(coin.x, coin.z) + coin.up + 0.55, z: coin.z, remote });
  }

  /** Around (x, z) but not right at it, within an angle of `width` whose middle is `towards`, and where one can get to from `near`. */
  private landings(count: number, { x, z }: { x: number; z: number }, towards: number, width: number, near: { x: number; z: number }, seed: number): { x: number; z: number }[] {
    const found: { x: number; z: number }[] = [];
    let dice = (seed * 7919 + 17) % 2147483647;
    const random = () => (dice = (dice * 16807) % 2147483647) / 2147483647;
    const apart = (px: number, pz: number, room: number) => found.every((f) => Math.hypot(f.x - px, f.z - pz) > room);
    for (let tries = 0; tries < 60 && found.length < count; tries++) {
      const a = towards + (random() - 0.5) * width, d = 1.4 + random() * 2.8, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      if (apart(px, pz, 0.8) && this.canLie(px, pz, near)) found.push({ x: px, z: pz });
    }
    // Hemmed in: the nearest places there are.
    for (let d = 0.5; d < 12 && found.length < count; d += 0.5) for (let i = 0; i < 16 && found.length < count; i++) {
      const a = towards + (i / 16) * TAU, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      if (apart(px, pz, 0.45) && this.canLie(px, pz, near)) found.push({ x: px, z: pz });
    }
    return found;
  }

  /** Can Buster stand there, also when everything has been rebuilt, and without having to cross a hedge from the thing at `near`? */
  private canLie(x: number, z: number, near: { x: number; z: number }): boolean {
    if (!isInside(x, z, ROOM) || isBeach(x, z) !== isBeach(near.x, near.z) || isCity(x, z) !== isCity(near.x, near.z) || z < -HEDGE_LINE !== near.z < -HEDGE_LINE) return false;
    if (Math.abs(z + HEDGE_LINE) < HEDGE_ROOM || Math.abs(Math.abs(x) - HEDGE_LINE) < HEDGE_ROOM) return false;
    if (this.pads.some((p) => Math.hypot(p.x - x, p.z - z) < PAD_ROOM)) return false;
    return this.solid.every((o) => o.places.every((s) => Math.hypot(s.x - x, s.z - z) > o.radius + ROOM || o.nearestPoint(x, z, s).distance > ROOM));
  }
}
