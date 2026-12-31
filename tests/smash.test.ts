import * as THREE from 'three';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createBuster } from '../src/character/busterModel';
import { applyPose, attacks, mirrorPose, overheadStrike, PUNCH_ANGLE } from '../src/character/poses';
import { budget } from '../src/config/quality';
import { tuning } from '../src/config/tuning';
import { Emitter, type GameEvents } from '../src/core/events';
import { ChainReactions } from '../src/destruction/chain';
import { createCarDef } from '../src/destruction/defs/car';
import { Destructible, type DestructionContext } from '../src/destruction/destructible';
import { FragmentPool } from '../src/destruction/fragments';
import { LooseBricks } from '../src/destruction/looseBricks';
import type { DestructibleDef, ObjectKind } from '../src/destruction/types';
import { createInputState, type InputState } from '../src/input/inputState';
import { createPhysicsWorld, initPhysics } from '../src/physics/world';
import { PlayerController } from '../src/player/controller';
import { Smash } from '../src/player/smash';
import { chooseTarget, type Target } from '../src/player/targeting';
import { triangleCount } from '../src/render/geometry';
import type { Materials } from '../src/render/materials';
import { addGroundColliders, area, isInside } from '../src/world/bounds';
import { groundHeight } from '../src/world/layout';
import { planTown } from '../src/world/town';

const STEP = tuning.physics.step, s = tuning.smash;
const plain = new THREE.MeshBasicMaterial(), materials = { plastic: plain, ground: plain, glass: plain } as unknown as Materials;
const town = planTown(), carDef = createCarDef();
const defOf = (kind: ObjectKind): DestructibleDef => town.objects.find((o) => o.def.kind === kind)!.def;
const kinds = [...new Set(town.objects.map((o) => o.def.kind))];
const SPOTS = [{ x: 1.7, z: 1.2, yaw: -2.6 }, { x: -3.4, z: 1.6, yaw: -0.5 }];

let scene: THREE.Scene, world: ReturnType<typeof createPhysicsWorld>, events: Emitter, context: DestructionContext, objects: Destructible[], chain: ChainReactions;
let player: PlayerController, smash: Smash, input: InputState, log: (keyof GameEvents)[];

/** Builds a small world with just the given objects, Buster standing at (-2, 0). */
function setUp(...things: [DestructibleDef, ...{ x: number; z: number; yaw: number }[]][]): Destructible[] {
  scene = new THREE.Scene(); world = createPhysicsWorld(); events = new Emitter(); log = [];
  for (const name of ['swing', 'impact', 'rebuild', 'clack', 'slam', 'fountain'] as const) events.on(name, () => log.push(name));
  addGroundColliders(world);
  const fragments = new FragmentPool(world, events);
  context = { scene, world, fragments, events, materials, bricks: new LooseBricks(scene, materials, fragments, town.objects.flatMap((o) => [...o.def.bits])) };
  objects = things.map(([def, ...spots]) => new Destructible(context, def, spots));
  chain = new ChainReactions(objects, fragments);
  player = new PlayerController(world); smash = new Smash(objects, events); input = createInputState();
  player.position.x = -2; player.position.z = 0;
  world.step();
  return objects;
}
const run = (seconds: number, each?: () => void) => {
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    smash.step(input, player); player.step(input, smash.drive); world.step(); context.fragments.step(player); chain.step();
    for (const o of objects) { o.step(player.position); o.render(STEP); }
    context.fragments.render(1); each?.();
  }
};
const tap = () => { input.smashPressed = true; };
const count = (name: keyof GameEvents) => log.filter((n) => n === name).length;
const blow = (o: Destructible, power = 1, dirX = 1, dirZ = 0) => o.hit({ x: o.spot.x - dirX * 0.5, z: o.spot.z - dirZ * 0.5, dirX, dirZ, power, source: 'fist' });

beforeAll(initPhysics);

describe('choosing a target', () => {
  const at = (x: number, z: number, canBeHit = true): Target => ({ canBeHit, hit: () => true, nearestPoint: (px, pz) => ({ x, z, distance: Math.hypot(px - x, pz - z) }) });

  it('prefers what he is facing, but takes something behind him over nothing', () => {
    const front = at(0, 2), back = at(0, -2);
    expect(chooseTarget([back, front], 0, 0, 0)!.target).toBe(front);
    expect(chooseTarget([back], 0, 0, 0)!.target).toBe(back);
  });

  it('goes for the house rather than the fence in front of it', () => {
    const fence: Target = { ...at(0, 1), isFragile: true }, house = at(0, 2.2);
    expect(chooseTarget([fence, house], 0, 0, 0)!.target).toBe(house);
    expect(chooseTarget([fence], 0, 0, 0)!.target).toBe(fence);
  });

  it('skips what is out of reach or already broken', () => {
    expect(chooseTarget([at(0, s.range + 0.1), at(0, 1, false)], 0, 0, 0)).toBeNull();
  });
});

describe('attacks', () => {
  let car: Destructible;
  beforeEach(() => { car = setUp([carDef, ...SPOTS])[0]!; });

  it('poses put the fists straight ahead at the tuned reach', () => {
    const reach = (pose: typeof overheadStrike, side: 'L' | 'R') => {
      const { mesh, rig } = createBuster(plain);
      applyPose(rig, pose);
      mesh.updateMatrixWorld(true);
      return rig[`fist${side}`].localToWorld(new THREE.Vector3(0, -0.65, 0));
    };
    for (const [pose, side, angle] of [[attacks.left.strike, 'L', PUNCH_ANGLE], [attacks.right.strike, 'R', -PUNCH_ANGLE]] as const) {
      const fist = reach(pose, side);
      expect(Math.atan2(fist.x, fist.z)).toBeCloseTo(angle, 1);
      expect(Math.abs(Math.hypot(fist.x, fist.z) - s.punch.reach - 0.15)).toBeLessThan(0.15);
    }
    const both = reach(overheadStrike, 'L');
    expect(Math.abs(both.z - s.overhead.reach)).toBeLessThan(0.45);
    expect(both.y).toBeLessThan(0.8);
    expect(mirrorPose(mirrorPose(attacks.left.strike))).toEqual(attacks.left.strike);
  });

  it('starts at once and lands at the impact time', () => {
    tap();
    run(STEP);
    expect(count('swing')).toBe(1);
    run(s.punch.impact - 2 * STEP);
    expect(count('impact')).toBe(0);
    run(2 * STEP);
    expect(count('impact')).toBe(1);
    run(s.punch.end);
    expect(smash.attack).toBeNull();
  });

  it('goes left, right, both hands when he keeps going', () => {
    input.smashHeld = true;
    const seen: string[] = [];
    let serial = 0;
    run(2.6, () => { if (smash.attack && smash.attack.serial !== serial) { serial = smash.attack.serial; seen.push(smash.attack.kind === 'punch' ? (smash.attack.side > 0 ? 'left' : 'right') : smash.attack.kind); } });
    expect(seen.slice(0, 6)).toEqual(['left', 'right', 'overhead', 'left', 'right', 'overhead']);
  });

  it('always hits the car from anywhere near it, whichever way he faces', () => {
    for (let i = 0; i < 24; i++) {
      car.reset(); smash.cancel(); log = [];
      const a = (i / 24) * Math.PI * 2, r = 2 + (i % 4) * 0.5;
      player.position.x = SPOTS[0]!.x + Math.cos(a) * r;
      player.position.z = SPOTS[0]!.z + Math.sin(a) * r;
      player.heading = i * 1.7;
      if (car.nearestPoint(player.position.x, player.position.z).distance < tuning.player.radius + 0.05) continue; // inside the car
      run(STEP); tap(); run(0.3);
      expect(count('impact'), `from angle ${i}`).toBe(1);
    }
  });

  it('swings at thin air without a target, and lets him keep running', () => {
    player.position.x = -12; player.position.z = 12;
    input.move.x = 1;
    run(0.2); tap(); run(0.1);
    expect(count('swing')).toBe(1);
    expect(player.speed).toBeGreaterThan(tuning.player.maxSpeed * s.speedScale * 0.9);
    run(0.5);
    expect(count('impact')).toBe(0);
  });

  it('slams the ground when attacking in the air, breaking everything around him', () => {
    const stack = defOf('bricks'), [, near, far] = setUp([carDef, { x: 0.4, z: 0, yaw: 0 }], [stack, { x: -2, z: 2.2, yaw: 0 }], [stack, { x: -2, z: 9, yaw: 0 }]);
    input.jumpPressed = true;
    run(0.2);
    tap();
    let fastest = 0;
    run(0.45, () => { fastest = Math.min(fastest, player.velocity.y); });
    expect(count('slam')).toBe(1);
    expect(fastest).toBeLessThan(-20);
    expect(objects[0]!.state).toBe('gone');
    expect(near!.state).toBe('gone');
    expect(far!.state).toBe('whole');
    run(0.6);
    expect(smash.attack).toBeNull();
  });
});

describe.each(kinds)('%s', (kind) => {
  const def = defOf(kind);
  let object: Destructible;
  beforeEach(() => { object = setUp([def, { x: 2.5, z: 0.5, yaw: 0.4 }])[0]!; });

  it('has parts that add up to the whole, centred so that they spin naturally', () => {
    expect(def.parts.reduce((n, p) => n + triangleCount(p.geometry), 0)).toBe(triangleCount(def.whole));
    for (const { name, geometry } of def.parts) {
      geometry.computeBoundingBox();
      expect(geometry.boundingBox!.getCenter(new THREE.Vector3()).length(), name).toBeLessThan(0.35);
      expect((geometry.attributes.position!.array as Float32Array).every(Number.isFinite)).toBe(true);
    }
  });

  it('breaks stage by stage, always dropping something, and leaves only what should remain', () => {
    let loose = 0;
    def.stages.forEach((_, i) => {
      expect(object.canBeHit).toBe(true);
      blow(object);
      expect(object.state).toBe(i === def.stages.length - 1 ? 'gone' : 'damaged');
      expect(context.fragments.activeCount).toBeGreaterThan(loose);
      loose = context.fragments.activeCount;
    });
    expect(object.root.children.filter((c) => c instanceof THREE.Mesh && c.visible).length).toBe(def.remains?.length ?? 0);
  });

  it('is rebuilt whole and can be smashed again', () => {
    blow(object, 9);
    run(def.rebuildDelay * 1.25 + def.rebuildTime + 0.2);
    expect(object.state).toBe('whole');
    expect(context.fragments.activeCount).toBe(0);
    expect(count('rebuild')).toBe(1);
    expect(blow(object)).toBe(true);
  });

  it('never comes back on top of Buster', () => {
    blow(object, 9);
    run(0.5);
    player.position.x = object.spot.x; player.position.z = object.spot.z;
    run(def.rebuildDelay * 1.25 + def.rebuildTime + 2);
    expect(object.state).toBe('gone');
    player.position.x = -8;
    run(def.rebuildTime + 0.3);
    expect(object.state).toBe('whole');
  });
});

describe('the car', () => {
  it('is dented by the first punch: roof and one wheel gone, the rest still standing', () => {
    const car = setUp([carDef, ...SPOTS])[0]!;
    blow(car);
    expect(context.fragments.activeCount).toBe(2 + carDef.stages[0]!.bricks!);
  });

  it('mends itself when it is left damaged, but not while Buster is next to it', () => {
    const car = setUp([carDef, ...SPOTS])[0]!;
    blow(car);
    run(16);
    expect(car.state).toBe('damaged');
    player.position.x = -11;
    run(1.2);
    expect(car.state).toBe('whole');
    expect(context.fragments.activeCount).toBe(0);
  });

  it('comes back in its second place when Buster stands in the first', () => {
    const car = setUp([carDef, ...SPOTS])[0]!;
    blow(car, 2);
    run(0.5);
    player.position.x = SPOTS[0]!.x; player.position.z = SPOTS[0]!.z;
    run(carDef.rebuildDelay * 1.25 + carDef.rebuildTime);
    expect(car.spot).toBe(SPOTS[1]);
  });
});

it('the hydrant leaves a fountain', () => {
  blow(setUp([defOf('hydrant'), { x: 0, z: 0, yaw: 0 }])[0]!);
  expect(count('fountain')).toBe(1);
});

describe('chain reactions', () => {
  it('let a smashed car knock over what stands behind it', () => {
    let toppled = 0;
    for (let i = 0; i < 10; i++) {
      const [car, ...others] = setUp([carDef, { x: 0, z: 0, yaw: 0 }], [defOf('fence'), { x: 2.4, z: 0, yaw: 1.57 }], [defOf('bricks'), { x: 2.6, z: 1.8, yaw: 0 }], [defOf('bricks'), { x: 2.4, z: -1.9, yaw: 0 }]);
      player.position.x = -9;
      blow(car!, 2);
      run(1.5);
      toppled += others.filter((o) => o.state !== 'whole').length;
    }
    expect(toppled).toBeGreaterThan(8); // of 30
  });

  it('always die out', () => {
    const fence = defOf('fence');
    setUp(...Array.from({ length: 40 }, (_, i): [DestructibleDef, { x: number; z: number; yaw: number }] => [fence, { x: -12 + (i % 8) * 1.2, z: -6 + Math.floor(i / 8) * 1.2, yaw: 0 }]));
    player.position.x = 12;
    blow(objects[0]!);
    run(5);
    expect(objects.filter((o) => o.timesDestroyed > 0).length).toBeLessThan(25);
  });
});

describe('the town', () => {
  it('stays within the triangle budgets', () => {
    expect(triangleCount(carDef.whole)).toBeLessThanOrEqual(budget.carTriangles);
    expect(triangleCount(defOf('house').whole)).toBeLessThanOrEqual(budget.houseTriangles);
  });

  it('has everything on the plan, inside the hedges and clear of Buster', () => {
    const n = (kind: ObjectKind) => town.objects.filter((o) => o.def.kind === kind).length;
    expect([n('house'), n('car')]).toEqual([3, 5]);
    for (const kind of ['tree', 'lamp', 'hydrant', 'fence', 'bricks'] as const) expect(n(kind), kind).toBeGreaterThanOrEqual(3);
    setUp(...town.objects.map((o) => [o.def, ...o.spots] as [DestructibleDef, ...typeof o.spots]));
    for (const { def, spots } of town.objects) for (const spot of spots) {
      expect(isInside(spot.x, spot.z, -0.6), `${def.kind} at ${spot.x},${spot.z}`).toBe(true);
    }
    for (const o of objects) expect(o.nearestPoint(...tuning.player.start).distance, o.def.kind).toBeGreaterThan(1.2);
  });

  it('has no two objects inside each other', () => {
    setUp(...town.objects.map((o) => [o.def, ...o.spots] as [DestructibleDef, ...typeof o.spots]));
    const overlaps: string[] = [];
    for (const a of objects) for (const b of objects) {
      if (a === b || a.def.kind === 'fence' && b.def.kind === 'fence') continue;
      if (b.nearestPoint(a.spot.x, a.spot.z).distance < Math.min(a.def.size.x, a.def.size.z) / 2) overlaps.push(`${a.def.kind}(${a.spot.x},${a.spot.z}) in ${b.def.kind}(${b.spot.x},${b.spot.z})`);
    }
    expect(overlaps).toEqual([]);
  });

  it('keeps every loose piece inside and above ground', () => {
    setUp(...town.objects.map((o) => [o.def, ...o.spots] as [DestructibleDef, ...typeof o.spots]));
    let outside = 0, under = 0, most = 0;
    for (let round = 0; round < 3; round++) {
      objects.forEach((o, i) => {
        blow(o, 9, Math.cos(i + round), Math.sin(i + round));
        run(0.15);
        most = Math.max(most, context.fragments.activeCount);
      });
      context.fragments.forEachFlying((m) => {
        if (m.position.x < area.minX - 0.4 || m.position.x > area.maxX + 0.4 || m.position.z < area.minZ - 0.4 || m.position.z > area.maxZ + 0.4) outside++;
        if (m.position.y < groundHeight(m.position.x, m.position.z) - 0.15) under++;
      });
      run(12);
    }
    expect(most).toBeLessThanOrEqual(tuning.fragments.capacity);
    expect({ outside, under }).toEqual({ outside: 0, under: 0 });
  });
});

it('500 smashed cars leave nothing behind', () => {
  const car = setUp([carDef, ...SPOTS])[0]!;
  const objectsInScene = () => { let n = 0; scene.traverse(() => n++); return n; };
  player.position.x = -12;
  const before = { bodies: world.bodies.len(), colliders: world.colliders.len(), objects: objectsInScene() };
  for (let i = 0; i < 500; i++) {
    blow(car, 2, Math.cos(i), Math.sin(i));
    for (let k = 0; k < 480 && car.state !== 'whole'; k++) { world.step(); context.fragments.step(player); car.step(player.position); }
    expect(car.state).toBe('whole');
  }
  expect(car.timesDestroyed).toBe(500);
  expect({ bodies: world.bodies.len(), colliders: world.colliders.len(), objects: objectsInScene() }).toEqual(before);
}, 60_000);
