import * as THREE from 'three';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Destructible } from '../src/destruction/destructible';
import { initPhysics } from '../src/physics/world';
import { triangleCount } from '../src/render/geometry';
import { planBeach } from '../src/world/beach';
import { isInside, viewLimits } from '../src/world/bounds';
import { beachOpening, boardwalk, boardwalkDistance, BUOY_LINE, groundHeight, HEDGE_LINE, seaDistance, trails } from '../src/world/layout';
import { planWorld } from '../src/world/plan';
import { setUp } from './stage';

const beach = planBeach(), everything = planWorld().objects, defs = [...new Set(beach.objects.map((o) => o.def))];
const blow = (o: Destructible, power = 1, dirX = 1, dirZ = 0) => o.hit({ x: o.spot.x - dirX * 0.5, z: o.spot.z - dirZ * 0.5, dirX, dirZ, power, source: 'fist' });

beforeAll(initPhysics);

describe('the way to the beach', () => {
  it('can be walked from the road, along the planks to the lighthouse and back', () => {
    const { player, walk } = setUp({ at: [9.5, 8.8], things: everything }), way = [...trails[2]!, ...boardwalk];
    for (const [x, z] of [...way, ...way.reverse()]) {
      expect(walk(x, z), `to ${x.toFixed(1)}, ${z.toFixed(1)}`).toBe(true);
      expect(player.isRescued).toBe(false);
    }
  });

  it('is the only one without jumping', () => {
    for (const z of [-14, -6, 0, 6, 15]) expect(setUp({ at: [15.4, z] }).walk(20, z, 2), `at ${z}`).toBe(false);
    expect(setUp({ at: [15.4, beachOpening.z] }).walk(20, beachOpening.z, 2)).toBe(true);
  });
});

describe('the sea', () => {
  it('can be waded in, but only as far as the buoys', () => {
    for (const z of [-15, 0, 15]) {
      const { player, run, steer } = setUp({ at: [31, z] });
      steer(1, 0);
      run(3);
      expect(player.position.x).toBeGreaterThan(BUOY_LINE - 2);
      expect(player.position.x).toBeLessThan(BUOY_LINE - 0.5);
      expect(player.isRescued).toBe(false);
      expect(groundHeight(player.position.x, z)).toBeGreaterThan(-0.5); // never deeper than his knees
    }
  });

  it('has no way around the ends, and none into the woods', () => {
    for (const dz of [-1, 1]) for (const x of [19, 27, 34]) {
      const { player, run, steer, input } = setUp({ at: [x, 14 * dz] });
      steer(0, dz);
      input.jumpPressed = true;
      run(2);
      expect(isInside(player.position.x, player.position.z)).toBe(true);
    }
  });
});

describe('the view', () => {
  it('glides from one part of the world to the next', () => {
    let before = viewLimits(-16, -48);
    for (const [fromX, fromZ, toX, toZ] of [[-16, -48, -4, -18], [-4, -18, -4, 0], [-4, 0, 16, 10], [16, 10, 36, 10], [36, 10, 36, -16]] as const) for (let i = 0; i <= 300; i++) {
      const limits = viewLimits(fromX + ((toX - fromX) * i) / 300, fromZ + ((toZ - fromZ) * i) / 300);
      expect(Math.abs(limits.maxX - before.maxX)).toBeLessThan(0.8);
      expect(Math.abs(limits.minZ - before.minZ)).toBeLessThan(1);
      before = limits;
    }
    expect(viewLimits(30, 0).minZ).toBeCloseTo(-13);
    expect(viewLimits(14, -30).maxX).toBeCloseTo(13.2);
  });
});

describe('the things on the beach', () => {
  it('stand on the sand and off the planks, with room between them', () => {
    const { objects } = setUp({ at: [0, 0], things: beach.objects.filter((o) => o.spots[0]!.x > HEDGE_LINE) }), close: string[] = [];
    for (const { def, spot } of objects) {
      const name = `${def.kind} at ${spot.x},${spot.z}`;
      expect(isInside(spot.x, spot.z), name).toBe(true);
      expect(seaDistance(spot.x, spot.z), name).toBeLessThan(0);
      if (!def.fragile) expect(boardwalkDistance(spot.x, spot.z), name).toBeGreaterThan(Math.min(def.size.x, def.size.z) / 2 - 0.3);
    }
    for (const a of objects) for (const b of objects) {
      if (a !== b && b.nearestPoint(a.spot.x, a.spot.z).distance < Math.min(a.def.size.x, a.def.size.z) / 2) close.push(`${a.def.kind}(${a.spot.x},${a.spot.z}) in ${b.def.kind}(${b.spot.x},${b.spot.z})`);
    }
    expect(close).toEqual([]);
  });

  it('leave their pieces inside the world and above the ground, afloat where it is wet', () => {
    const { objects, fragments, run } = setUp({ at: [0, 0], things: beach.objects });
    let outside = 0, under = 0;
    objects.forEach((o, i) => {
      blow(o, 9, Math.cos(i), Math.sin(i));
      run(0.3);
      if (i % 5 === 0) fragments.forEachFlying(({ position: p }) => { if (!isInside(p.x, p.z, -0.4)) outside++; if (p.y < Math.max(0, groundHeight(p.x, p.z)) - 0.3) under++; });
    });
    expect({ outside, under }).toEqual({ outside: 0, under: 0 });
  });
});

describe.each(defs.map((def, i) => [`${def.kind} ${i}`, def] as const))('%s', (_, def) => {
  let stage: ReturnType<typeof setUp>, object: Destructible;
  beforeEach(() => { stage = setUp({ at: [18.5, 6], things: [{ def, spots: [{ x: 24, z: -4, yaw: 0.4 }] }] }); object = stage.objects[0]!; });

  it('has parts that add up to the whole, centred so that they spin naturally', () => {
    expect(def.parts.reduce((n, p) => n + triangleCount(p.geometry), 0)).toBe(triangleCount(def.whole));
    for (const { name, geometry } of def.parts) {
      geometry.computeBoundingBox();
      expect(geometry.boundingBox!.getCenter(new THREE.Vector3()).length(), name).toBeLessThan(0.35);
      expect((geometry.attributes.position!.array as Float32Array).every(Number.isFinite)).toBe(true);
    }
    def.whole.computeBoundingBox();
    expect(def.whole.boundingBox!.max.y).toBeLessThan(4.6); // taller than this and its shadow is cut off
    expect(triangleCount(def.whole)).toBeLessThan(6500);
  });

  it('drops something at every blow, falls apart at the last, and comes back', () => {
    let loose = 0;
    def.stages.forEach((_stage, i) => {
      expect(blow(object)).toBe(true);
      expect(object.state).toBe(i === def.stages.length - 1 ? 'gone' : 'damaged');
      expect(stage.fragments.activeCount).toBeGreaterThan(loose);
      loose = stage.fragments.activeCount;
    });
    stage.run(def.rebuildDelay * 1.25 + def.rebuildTime + 0.2);
    expect(object.state).toBe('whole');
    expect(stage.fragments.activeCount).toBe(0);
  });
});
