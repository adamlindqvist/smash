import * as THREE from 'three';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { tuning } from '../src/config/tuning';
import { Emitter } from '../src/core/events';
import { ChainReactions } from '../src/destruction/chain';
import { Destructible } from '../src/destruction/destructible';
import { FragmentPool } from '../src/destruction/fragments';
import { LooseBricks } from '../src/destruction/looseBricks';
import type { DestructibleDef, Spot } from '../src/destruction/types';
import { createInputState } from '../src/input/inputState';
import { createPhysicsWorld, initPhysics } from '../src/physics/world';
import { PlayerController } from '../src/player/controller';
import { triangleCount } from '../src/render/geometry';
import type { Materials } from '../src/render/materials';
import { addGroundColliders, area, isInside } from '../src/world/bounds';
import { planForest } from '../src/world/forest';
import { FOREST_LINE, groundHeight, HEDGE_LINE, opening, trailDistance, trails } from '../src/world/layout';
import { planWorld } from '../src/world/plan';

const STEP = tuning.physics.step, { yaw } = tuning.camera, plain = new THREE.MeshBasicMaterial();
const materials = { plastic: plain, ground: plain, glass: plain } as unknown as Materials;
const forest = planForest(), everything = planWorld().objects, defs = [...new Set(forest.objects.map((o) => o.def))];

/** A world with the given objects in it, and Buster at (x, z). */
function setUp(things: readonly { def: DestructibleDef; spots: readonly Spot[] }[], x: number, z: number) {
  const scene = new THREE.Scene(), world = createPhysicsWorld(), events = new Emitter();
  addGroundColliders(world);
  const fragments = new FragmentPool(world, events), bricks = new LooseBricks(scene, materials, fragments, things.flatMap((o) => [...o.def.bits]));
  const objects = things.map(({ def, spots }) => new Destructible({ scene, world, fragments, bricks, events, materials }, def, spots));
  const chain = new ChainReactions(objects, fragments), player = new PlayerController(world), input = createInputState();
  player.position.x = x; player.position.z = z;
  world.step();
  const step = () => {
    player.step(input); world.step(); fragments.step(player); chain.step();
    for (const o of objects) o.step(player.position);
  };
  const run = (seconds: number) => { for (let i = Math.round(seconds / STEP); i > 0; i--) step(); };
  /** Holds the stick towards a point. Returns whether he got there. */
  const walk = (toX: number, toZ: number, seconds = 4) => {
    for (let i = seconds / STEP; i > 0; i--) {
      const dx = toX - player.position.x, dz = toZ - player.position.z, d = Math.hypot(dx, dz);
      if (d < 0.3) return true;
      input.move.x = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / d;
      input.move.y = (-dx * Math.sin(yaw) - dz * Math.cos(yaw)) / d;
      step();
    }
    return false;
  };
  return { objects, fragments, player, input, run, walk };
}
const blow = (o: Destructible, power = 1, dirX = 1, dirZ = 0) => o.hit({ x: o.spot.x - dirX * 0.5, z: o.spot.z - dirZ * 0.5, dirX, dirZ, power, source: 'fist' });

beforeAll(initPhysics);

describe('the trail', () => {
  it('can be walked from the start, through the hedge, up to the giant tree and all the way around', () => {
    const { player, walk } = setUp(everything, ...tuning.player.start), [entry, round] = trails;
    for (const [x, z] of [...entry!, ...[...entry!].reverse(), ...entry!.slice(0, 33), ...round!]) {
      expect(walk(x, z), `to ${x.toFixed(1)}, ${z.toFixed(1)}`).toBe(true);
      expect(player.isRescued).toBe(false);
    }
  });

  it('is the only way through the hedge without jumping', () => {
    for (const x of [-15, -9, 0, 8, 15]) {
      const { player, walk } = setUp([], x, -14);
      expect(walk(x, -21, 2), `at ${x}`).toBe(false);
      expect(player.position.z).toBeGreaterThan(-HEDGE_LINE);
    }
    expect(setUp([], opening.x, -14).walk(opening.x, -21)).toBe(true);
  });

  it('can be left by jumping over the low part of the hedge', () => {
    const { player, input, run, walk } = setUp([], 9, -14.5);
    walk(9, -15.4);
    input.jumpPressed = true;
    walk(9, -21);
    run(0.5);
    expect(player.position.z).toBeLessThan(-HEDGE_LINE - 1);
    expect(player.position.y).toBeLessThan(0.1);
  });
});

describe('the forest', () => {
  const count = (...kinds: string[]) => forest.objects.filter((o) => kinds.includes(o.def.kind)).length;

  it('is full of things to smash', () => {
    expect(count('tree', 'pine')).toBeGreaterThanOrEqual(45);
    expect(count('rock')).toBeGreaterThanOrEqual(12);
    for (const kind of ['bush', 'stump', 'logs', 'mushroom']) expect(count(kind), kind).toBeGreaterThanOrEqual(5);
  });

  it('grows inside the hedges and off the trail, with room to pass between things', () => {
    const { objects } = setUp(everything, 0, 0), close: string[] = [];
    for (const { def, spots: [spot] } of forest.objects) {
      expect(isInside(spot!.x, spot!.z), `${def.kind} at ${spot!.x},${spot!.z}`).toBe(true);
      expect(trailDistance(spot!.x, spot!.z), `${def.kind} at ${spot!.x},${spot!.z}`).toBeGreaterThan(Math.min(def.size.x, def.size.z) / 2 - 0.05);
    }
    for (const a of objects) for (const b of objects) {
      if (a === b || Math.min(a.spot.z, b.spot.z) > -HEDGE_LINE) continue;
      if (b.nearestPoint(a.spot.x, a.spot.z).distance < Math.min(a.def.size.x, a.def.size.z) / 2) close.push(`${a.def.kind}(${a.spot.x},${a.spot.z}) in ${b.def.kind}(${b.spot.x},${b.spot.z})`);
    }
    expect(close).toEqual([]);
  });

  it('is the same every time', () => {
    expect(planForest().objects.map((o) => o.spots)).toEqual(forest.objects.map((o) => o.spots));
  });

  it('keeps every loose piece inside and above ground', () => {
    const { objects, fragments, run } = setUp(forest.objects, 0, 0);
    let outside = 0, under = 0;
    objects.forEach((o, i) => {
      blow(o, 9, Math.cos(i), Math.sin(i));
      run(0.15);
      if (i % 8 === 0) fragments.forEachFlying(({ position: p }) => {
        if (p.x < area.minX - 0.4 || p.x > area.maxX + 0.4 || p.z < FOREST_LINE + 0.35) outside++;
        if (p.y < groundHeight(p.x, p.z) - 0.3) under++;
      });
    });
    expect({ outside, under }).toEqual({ outside: 0, under: 0 });
  });
});

describe.each(defs.map((def, i) => [`${def.kind} ${i}`, def] as const))('%s', (_, def) => {
  let stage: ReturnType<typeof setUp>, object: Destructible;
  beforeEach(() => { stage = setUp([{ def, spots: [{ x: 2.5, z: -24.5, yaw: 0.4 }] }], -6, -24.5); object = stage.objects[0]!; });

  it('has parts that add up to the whole, centred so that they spin naturally', () => {
    expect(def.parts.reduce((n, p) => n + triangleCount(p.geometry), 0)).toBe(triangleCount(def.whole));
    for (const { name, geometry } of def.parts) {
      geometry.computeBoundingBox();
      expect(geometry.boundingBox!.getCenter(new THREE.Vector3()).length(), name).toBeLessThan(0.35);
      expect((geometry.attributes.position!.array as Float32Array).every(Number.isFinite)).toBe(true);
    }
    def.whole.computeBoundingBox();
    expect(def.whole.boundingBox!.max.y).toBeLessThan(4.6); // taller than this and its shadow is cut off
  });

  it('drops something at every blow, falls apart at the last, and comes back', () => {
    let loose = 0;
    def.stages.forEach((_stage, i) => {
      expect(blow(object)).toBe(true);
      expect(object.state).toBe(i === def.stages.length - 1 ? 'gone' : 'damaged');
      expect(stage.fragments.activeCount).toBeGreaterThan(loose);
      loose = stage.fragments.activeCount;
    });
    expect(object.root.children.filter((c) => c instanceof THREE.Mesh && c.visible)).toEqual([]);
    stage.run(def.rebuildDelay * 1.25 + def.rebuildTime + 0.2);
    expect(object.state).toBe('whole');
    expect(stage.fragments.activeCount).toBe(0);
  });
});
