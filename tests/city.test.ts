import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Destructible } from '../src/destruction/destructible';
import { createShopDef, createTowerDef } from '../src/destruction/defs/tower';
import { initPhysics } from '../src/physics/world';
import { triangleCount } from '../src/render/geometry';
import { isInside, viewLimits } from '../src/world/bounds';
import { planCity } from '../src/world/city';
import { CITY_LINE, cityOpening, crossroads, groundHeight, HEDGE_LINE, LAWN_HEIGHT, streetDistance } from '../src/world/layout';
import { planWorld } from '../src/world/plan';
import { LooseCoins } from '../src/toys/coins';
import { coins as worth } from '../src/config/coins';
import { materials, setUp } from './stage';

const city = planCity(), world = planWorld(), everything = world.objects;
const blow = (o: Destructible, power = 1) => o.hit({ x: o.spot.x, z: o.spot.z + 1.4, dirX: 0, dirZ: -1, power, source: 'fist' });

beforeAll(initPhysics);

describe('the way to the city', () => {
  it('can be walked from the road, along both streets and back', () => {
    const { player, walk } = setUp({ at: [-9, 0.6], things: everything }), { x, z } = crossroads;
    for (const [toX, toZ] of [[-20, z], [x, z], [x, -15], [x, 15], [x, z], [-50, z], [x, z], [-9, z]] as const) {
      expect(walk(toX, toZ, 8), `to ${toX}, ${toZ}`).toBe(true);
      expect(player.isRescued).toBe(false);
    }
  });

  it('is the only one without jumping', () => {
    for (const z of [-14, -8, 6, 14]) expect(setUp({ at: [-15.4, z] }).walk(-20, z, 2), `at ${z}`).toBe(false);
    for (const dz of [-2, 0, 2]) expect(setUp({ at: [-15.4, cityOpening.z + dz] }).walk(-20, cityOpening.z + dz, 2), `${dz} from the middle`).toBe(true);
  });

  it('ends at the far wall, and there is none into the woods', () => {
    for (const [x, z, dx, dz] of [[-49, 0.6, -1, 0], [-49, 12, -1, 0], [-20, -14, 0, -1], [crossroads.x, -14, 0, -1], [crossroads.x, 14, 0, 1]] as const) {
      const { player, run, steer, input } = setUp({ at: [x, z] });
      steer(dx, dz);
      input.jumpPressed = true;
      run(2);
      expect(isInside(player.position.x, player.position.z)).toBe(true);
      expect(player.isRescued).toBe(false);
    }
  });
});

describe('the lie of the city', () => {
  it('has level streets and raised pavements', () => {
    for (let x = -10; x > CITY_LINE; x -= 0.5) expect(groundHeight(x, crossroads.z)).toBe(0);
    for (let z = -HEDGE_LINE; z < HEDGE_LINE; z += 0.5) expect(groundHeight(crossroads.x, z)).toBe(0);
    for (const [x, z] of [[-25, -8], [-25, 9], [-45, -8], [-45, 9]] as const) expect(groundHeight(x, z)).toBeCloseTo(LAWN_HEIGHT);
  });

  it('comes into view little by little, and the forest stays as it was', () => {
    let before = viewLimits(-4, 0.6);
    for (let x = -4; x > -50; x -= 0.15) {
      const limits = viewLimits(x, 0.6);
      expect(Math.abs(limits.minZ - before.minZ)).toBeLessThan(1.6);
      before = limits;
    }
    expect(before.minX).toBeLessThan(-45);
    expect(before.minZ).toBeCloseTo(-13);
    expect(viewLimits(-16, -40)).toMatchObject({ minX: expect.closeTo(-13.2), minZ: expect.closeTo(-45) });
  });

  it('keeps its buildings off the streets', () => {
    for (const { x, z, width, depth } of city.scenery.bases!) for (const i of [-1, 1]) for (const j of [-1, 1]) {
      const at = [x + (i * width) / 2, z + (j * depth) / 2] as const;
      expect(isInside(...at)).toBe(true);
      expect(streetDistance(...at)).toBeGreaterThan(0.5);
    }
  });
});

describe('a tower', () => {
  const def = createTowerDef(), last = def.stages.length - 1;
  const one = () => { const stage = setUp({ at: [-24, 0.6], things: [{ def, spots: [{ x: -24, z: -6, yaw: 0 }] }] }); return { ...stage, tower: stage.objects[0]! }; };
  /** How high the top of what still stands is drawn. */
  const top = (o: Destructible) => { o.render(1); o.root.updateMatrixWorld(true); return new THREE.Box3().setFromObject(o.root).max.y; };

  it('is within what the camera, the shadows and the iPad can take', () => {
    console.info('Tower triangles:', triangleCount(def.whole));
    expect(def.parts.reduce((n, p) => n + triangleCount(p.geometry), 0)).toBe(triangleCount(def.whole));
    expect(triangleCount(def.whole)).toBeLessThan(9000);
    def.whole.computeBoundingBox();
    expect(def.whole.boundingBox!.max.y).toBeLessThan(5.2); // taller than this and its shadow is cut off
  });

  it('has a door and windows as large as those of the houses in town', () => {
    // Told by the colours: the white frames of a side wall upstairs, and the first of the house's windows.
    const house = everything.find((o) => o.def.kind === 'house')!.def, size = (g: THREE.BufferGeometry, color: number) => {
      const p = g.attributes.position!, k = g.attributes.color!, box = new THREE.Box3(), white = new THREE.Color(color);
      for (let i = 0; i < g.drawRange.count; i++) { const v = g.index!.getX(i); if (Math.abs(k.getX(v) - k.getZ(v) * (white.r / white.b)) < 0.02 && k.getX(v) > 0.7) box.expandByPoint(new THREE.Vector3().fromBufferAttribute(p, v)); }
      return box.getSize(new THREE.Vector3());
    };
    const ours = size(def.parts.find((p) => p.name === 'storey1right')!.geometry, 0xffffff), theirs = size(house.parts.find((p) => p.name === 'window1')!.geometry, 0xffffff);
    expect(ours.y / theirs.y).toBeGreaterThan(0.85);
    expect(ours.y / theirs.y).toBeLessThan(1.15);
  });

  it('comes down one storey for every blow, until the roof lies on the street', () => {
    const { tower, run, events } = one(), heights = [top(tower)];
    let thumps = 0;
    events.on('settle', () => { thumps++; });
    for (let i = 0; i < last; i++) {
      expect(blow(tower)).toBe(true);
      expect(tower.state).toBe('damaged');
      run(0.6);
      expect(thumps).toBe(i + 1);
      heights.push(top(tower));
      expect(heights[i]! - heights[i + 1]!).toBeCloseTo(def.stages[i]!.sink!, 1);
    }
    expect(tower.height).toBeGreaterThan(0.5);
    blow(tower);
    expect(tower.state).toBe('gone');
  });

  it('loses two storeys to both fists, with a single thump', () => {
    const { tower, run, events } = one();
    let thumps = 0;
    events.on('settle', () => { thumps++; });
    blow(tower, 2);
    run(0.8);
    expect(tower.stage).toBe(2);
    expect(thumps).toBe(1);
    expect(tower.height).toBeCloseTo(def.size.y - def.stages[0]!.sink! - def.stages[1]!.sink!);
  });

  it('is as low for him as it looks: he can jump up on the roof when that lies on the street', () => {
    const { tower, run, player, steer, input } = one();
    for (let i = 0; i < last; i++) { blow(tower); run(0.5); }
    player.place(-24, -2.6);
    run(0.1);
    steer(0, -1);
    input.jumpPressed = true;
    run(0.55);
    steer(0, 0);
    input.move.x = input.move.y = 0;
    run(0.4);
    expect(player.position.y).toBeGreaterThan(0.6);
  });

  it('lets somebody on top down gently when a storey goes', () => {
    const { tower, run, player } = one();
    player.place(-24, -6);
    player.position.y = def.size.y + 0.1;
    run(0.3);
    expect(player.position.y).toBeCloseTo(def.size.y, 1);
    blow(tower);
    run(0.6);
    expect(player.isRescued).toBe(false);
    expect(player.position.y).toBeCloseTo(tower.height, 1);
  });

  it('comes back in full height, also when it was only damaged', () => {
    for (const power of [1, 9]) {
      const { tower, run } = one(), before = top(tower);
      blow(tower, power);
      run(25);
      expect(tower.state).toBe('whole');
      expect(top(tower)).toBeCloseTo(before, 1);
      expect(tower.height).toBe(def.size.y);
    }
  });

  it('looks the same to somebody who comes later', () => {
    const { tower } = one(), { tower: late, events } = one();
    let thumps = 0;
    events.on('settle', () => { thumps++; });
    blow(tower, 2);
    for (let i = 0; i < 60; i++) tower.step({ x: -24, z: -3 });
    late.adopt(tower.round, tower.stage, tower.spotIndex);
    expect(late.height).toBe(tower.height);
    expect(top(late)).toBeCloseTo(top(tower), 1);
    expect(thumps).toBe(0);
  });
});

describe('the things in the city', () => {
  const things = city.objects.filter((o) => o.spots[0]!.x < -HEDGE_LINE), defs = [...new Map(city.objects.map((o) => [o.def, o.def])).values()];

  it('stand inside it with room between them, wherever they come back', () => {
    const { objects } = setUp({ at: [0, 0], things }), close: string[] = [];
    for (const { def, places } of objects) for (const spot of places) expect(isInside(spot.x, spot.z), `${def.kind} at ${spot.x},${spot.z}`).toBe(true);
    for (const a of objects) for (const b of objects) if (a !== b) for (const p of a.places) for (const q of b.places) {
      if (b.nearestPoint(p.x, p.z, q).distance < Math.min(a.def.size.x, a.def.size.z) / 2) close.push(`${a.def.kind}(${p.x},${p.z}) in ${b.def.kind}(${q.x},${q.z})`);
    }
    for (const { x, z } of city.toys.trampolines) for (const o of objects) if (o.nearestPoint(x, z).distance < 1.35) close.push(`${o.def.kind}(${o.spot.x},${o.spot.z}) on a trampoline`);
    expect(close).toEqual([]);
  });

  it('leave a way through between the buildings', () => {
    // Either no gap at all or one that he fits in.
    const solid = setUp({ at: [0, 0], things }).objects.filter((o) => !o.isFragile && o.radius > 1.3), narrow: string[] = [];
    for (const a of solid) for (const b of solid) if (a !== b && a.spot.x < b.spot.x) {
      const p = b.nearestPoint(a.spot.x, a.spot.z), q = a.nearestPoint(p.x, p.z), gap = Math.hypot(p.x - q.x, p.z - q.z);
      if (gap > 0.02 && gap < 1.25) narrow.push(`${a.def.kind}(${a.spot.x},${a.spot.z}) and ${b.def.kind}(${b.spot.x},${b.spot.z}): ${gap.toFixed(2)}`);
    }
    expect(narrow).toEqual([]);
  });

  it.each(defs.map((def, i) => [`${def.kind} ${i}`, def] as const))('%s has parts that add up, drops something at every blow and comes back', (_, def) => {
    expect(def.parts.reduce((n, p) => n + triangleCount(p.geometry), 0)).toBe(triangleCount(def.whole));
    for (const { name, geometry } of def.parts) {
      expect((geometry.attributes.position!.array as Float32Array).every(Number.isFinite)).toBe(true);
      geometry.computeBoundingBox();
      expect(geometry.boundingBox!.getCenter(new THREE.Vector3()).length(), name).toBeLessThan(0.35);
    }
    def.whole.computeBoundingBox();
    expect(def.whole.boundingBox!.max.y).toBeLessThan(5.2);
    expect(triangleCount(def.whole)).toBeLessThan(def.kind === 'car' ? 12_500 : 9000);
    const stage = setUp({ at: [-20, 0.6], things: [{ def, spots: [{ x: -34.5, z: -6, yaw: 0.4 }] }] }), object = stage.objects[0]!;
    for (let i = 0, loose = 0; i < def.stages.length; i++) {
      expect(blow(object)).toBe(true);
      expect(object.state).toBe(i === def.stages.length - 1 ? 'gone' : 'damaged');
      expect(stage.fragments.activeCount).toBeGreaterThan(loose);
      loose = stage.fragments.activeCount;
    }
    stage.run(def.rebuildDelay * 1.25 + def.rebuildTime + 0.2);
    expect(object.state).toBe('whole');
  });
});

describe('the roofs of the shops', () => {
  const shops = city.objects.filter((o) => o.def.kind === 'shop').map((o, i) => ({ ...o, pad: city.toys.trampolines[i]! }));
  /** Buster in front of a shop, and on its roof after one bounce. */
  const inFront = ({ def, spots, pad }: (typeof shops)[number]) => {
    const stage = setUp({ at: [pad.x, pad.z + 1.6], pad: [pad.x, pad.z], things: [{ def, spots }] }), shop = stage.objects[0]!;
    const coins = new LooseCoins(stage.scene, materials, stage.events, stage.objects, [pad]), taken: number[] = [];
    stage.context.onSmashed = (object, hit) => coins.drop(object, hit);
    coins.onTaken = (_object, _round, n) => taken.push(n);
    const run = (seconds: number) => stage.run(seconds, () => coins.step(stage.player));
    const up = () => { stage.steer(0, -1); run(1.25); stage.steer(0, 0); stage.input.move.x = stage.input.move.y = 0; run(0.5); };
    return { ...stage, shop, coins, taken, run, up };
  };

  it.each(shops.map((s) => [s.spots[0]!.x, s] as const))('can be reached with one bounce, wherever on the mat he comes, at x = %d', (_, place) => {
    for (const [dx, dz] of [[0, 1.6], [0.6, 2.4], [-0.6, 1.4], [0, 0], [0.3, -0.5], [2.2, 1]] as const) {
      const { player, shop, steer, run, input } = inFront(place), { pad } = place;
      player.place(pad.x + dx, pad.z + dz);
      let highest = 0;
      // Towards the shop like a child would: a little askew, and without letting go.
      if (dx > 2) { steer(-1, -0.4); run(0.25); }
      steer(-dx * 0.3, -1);
      for (let i = 0; i < 30; i++) { run(0.1); if (player.grounded) highest = Math.max(highest, player.position.y); if (highest > 2) break; }
      input.move.x = input.move.y = 0;
      run(0.4);
      expect(player.isRescued).toBe(false);
      expect(player.position.y, `from ${dx}, ${dz}`).toBeCloseTo(shop.def.size.y, 1);
    }
  });

  it('have their trampolines in the world itself, not only in the plan of the city', () => {
    expect(world.toys.trampolines).toEqual(expect.arrayContaining(city.toys.trampolines));
    expect(world.toys.trampolines.filter((t) => !t.geyser).length).toBe(5);
    expect(world.toys.balls.length).toBe(2);
  });

  it('have coins for whoever gets up there, but not for those below, and new ones when the shop has been rebuilt', () => {
    const { player, shop, coins, taken, run } = inFront(shops[0]!), all = shop.def.treasure!.length;
    expect(coins.treasure.length).toBe(all);
    const [first] = coins.treasure as [{ x: number; z: number; up: number }];
    coins.step({ position: { x: first.x, y: 0, z: first.z } });
    expect(taken).toEqual([]);
    for (const { x, z, up } of coins.treasure) for (let i = 0; i < 3; i++) coins.step({ position: { x, y: up, z } });
    expect(taken.sort()).toEqual(shop.def.treasure!.map((_, i) => worth.shop + i));
    expect(coins.treasure).toEqual([]);
    player.place(-20, 0.6);
    shop.hit({ x: shop.spot.x, z: shop.spot.z, dirX: 0, dirZ: 1, power: 9, source: 'fist' });
    expect(coins.places.length).toBe(worth.shop);
    run(14);
    expect(shop.state).toBe('whole');
    expect(coins.treasure.length).toBe(all);
  });

  it('let their coins fall when the shop goes, except those that somebody has taken', () => {
    const { shop, coins } = inFront(shops[0]!), all = shop.def.treasure!.length, friend = { x: 1, y: 2, z: 1 };
    coins.take(0, 0, worth.shop + 1, friend);
    expect(coins.treasure.length).toBe(all - 1);
    blow(shop, 9);
    expect(coins.treasure).toEqual([]);
    expect(coins.places.length).toBe(worth.shop + all - 1);
  });

  it('are smashed through from above, all the way down to the street', () => {
    const { player, shop, input, up, run } = inFront(shops[0]!), slams: number[] = [];
    const stage = inFront(shops[0]!);
    stage.events.on('slam', ({ y }) => slams.push(y));
    stage.up();
    stage.input.jumpPressed = true;
    stage.run(0.25);
    stage.input.smashPressed = true;
    stage.run(1.2);
    expect(slams.length).toBe(1);
    expect(slams[0]).toBeGreaterThan(2);
    expect(stage.shop.state).toBe('gone');
    expect(stage.player.position.y).toBeLessThan(0.1);
    // With his fists he stays where he is and knocks out the storey under him.
    up();
    const before = { ...player.position };
    input.smashPressed = true;
    run(0.8);
    expect(shop.stage).toBe(1);
    expect(Math.hypot(player.position.x - before.x, player.position.z - before.z)).toBeLessThan(0.2);
    expect(player.position.y).toBeCloseTo(shop.height, 1);
  });

  it('are no taller than a trampoline throws him, and all of them flat', () => {
    for (const ware of ['donut', 'pizza', 'burger'] as const) {
      const def = createShopDef(ware);
      def.whole.computeBoundingBox();
      expect(def.whole.boundingBox!.max.y - def.size.y).toBeLessThan(0.12);
      expect(def.size.y).toBeLessThan(2.8);
    }
  });
});
