import { beforeAll, describe, expect, it } from 'vitest';
import { tuning } from '../src/config/tuning';
import { createHouseDef } from '../src/destruction/defs/house';
import { createFenceDef, createStackDef } from '../src/destruction/defs/street';
import { initPhysics } from '../src/physics/world';
import type { Ball } from '../src/toys/ball';
import { Crabs } from '../src/toys/crabs';
import { isInside } from '../src/world/bounds';
import { HEDGE_LINE, seaDistance, shoreline } from '../src/world/layout';
import { planWorld } from '../src/world/plan';
import { materials, setUp } from './stage';

const house = createHouseDef({ wall: 0xffcb14, roof: 0xd81f1f, door: 0xd3201c, flowers: [0xffffff, 0xffffff] });

const speedOf = (ball: Ball, run: (s: number) => void) => { const from = ball.position.clone(); run(0.1); return Math.hypot(ball.position.x - from.x, ball.position.z - from.z) / 0.1; };

beforeAll(initPhysics);

describe('trampolines', () => {
  it('throw him much higher than a jump when he just runs onto one', () => {
    const { player, run, steer, heard } = setUp({ at: [-3.5, 2], pad: [-0.5, 2] });
    let top = 0;
    steer(1, 0);
    run(1.4, () => { top = Math.max(top, player.position.y); });
    expect(heard.bounce).toBe(1);
    expect(top).toBeGreaterThan(tuning.player.jumpHeight * 1.9);
  });

  it('let him bounce lower and lower and come to rest when nobody touches the screen', () => {
    const { player, run } = setUp({ at: [-0.5, 2], pad: [-0.5, 2] }), tops: number[] = [];
    let rising = false, last = 0;
    run(12, () => { const y = player.position.y; if (rising && y < last) tops.push(last); rising = y > last; last = y; });
    expect(tops.length).toBeGreaterThan(2);
    for (let i = 1; i < tops.length; i++) expect(tops[i]!).toBeLessThan(tops[i - 1]!);
    expect(player.position.y).toBeLessThan(0.05);
    expect(player.isRescued).toBe(false);
  });

  it('throw him highest after a ground slam, which still counts', () => {
    const { player, input, run, heard } = setUp({ at: [-0.5, 2], pad: [-0.5, 2] });
    run(0.4);
    input.smashPressed = true;
    let top = 0;
    run(0.5);
    run(1, () => { top = Math.max(top, player.position.y); });
    expect(heard.slam).toBe(1);
    expect(top).toBeGreaterThan(tuning.trampoline.height + 0.6);
  });

  it('are not in the way of anything, and are easy to leave', () => {
    const { player, run, steer } = setUp({ at: [-3.5, 2], pad: [-0.5, 2] });
    steer(1, 0);
    run(2);
    expect(player.position.x).toBeGreaterThan(2);
  });
});

describe('the big ball', () => {
  it('rolls ahead of him when he runs into it, without slowing him down', () => {
    const { player, ball, run, steer } = setUp({ at: [-3, 2], ball: [-1, 2] });
    steer(1, 0);
    run(1);
    expect(player.position.x).toBeGreaterThan(1.5);
    expect(ball.position.x).toBeGreaterThan(player.position.x + 0.5);
  });

  it('is sent flying by a punch', () => {
    const { ball, input, run } = setUp({ at: [-3, 2], ball: [-1, 2] });
    input.smashPressed = true;
    run(tuning.smash.punch.impact + 0.03);
    expect(speedOf(ball, run)).toBeGreaterThan(9);
  });

  it('rolls right through fences and piles of bricks, and hurts a house one step at a time', () => {
    const { ball, input, run, objects } = setUp({
      at: [-7, 2], ball: [-5, 2], things: [{ def: createFenceDef(), spots: [{ x: -2.6, z: 2, yaw: Math.PI / 2 }] }, { def: createStackDef(0), spots: [{ x: -0.6, z: 2, yaw: Math.PI / 2 }] }, { def: house, spots: [{ x: 4.6, z: 2, yaw: 0 }] }],
    });
    input.smashPressed = true;
    run(1.6);
    expect(objects.map((o) => o.state)).toEqual(['gone', 'gone', 'damaged']);
    expect(ball.position.x).toBeLessThan(3);
  });

  it('is harmless when it only rolls gently', () => {
    const { ball, run, objects } = setUp({ at: [-9, 2], ball: [-1.4, 2], things: [{ def: createFenceDef(), spots: [{ x: 0, z: 2, yaw: Math.PI / 2 }] }] });
    ball.hit({ x: 0, z: 0, dirX: 0.2, dirZ: 0, power: 1, source: 'fist' });
    run(3);
    expect(objects[0]!.state).toBe('whole');
  });

  it('hops over him when he pushes it against a wall', () => {
    const { ball, player, run, steer } = setUp({ at: [13, 14.5], ball: [14.8, 14.5] });
    let top = 0;
    steer(1, 0.15);
    run(2.5, () => { top = Math.max(top, ball.position.y); });
    expect(top).toBeGreaterThan(2);
    expect(player.isRescued).toBe(false);
  });

  it('floats in the sea and drifts back to the beach', () => {
    const x = shoreline(0) + 2, { ball, run, heard } = setUp({ at: [20, -9], ball: [x, 0] });
    ball.hit({ x: 0, z: 0, dirX: 0.1, dirZ: 0, power: 1, source: 'fist' });
    run(8);
    expect(heard.splash).toBeGreaterThanOrEqual(1);
    expect(seaDistance(ball.position.x, ball.position.z)).toBeLessThan(0.3);
  });

  it('comes home when it has been left behind', () => {
    const { ball, player, run } = setUp({ at: [-3, 2], ball: [-1, 2] });
    for (let i = 0; i < 3; i++) { ball.hit({ x: 0, z: 0, dirX: 0.7, dirZ: 0.7, power: 1, source: 'fist' }); run(1); }
    expect(Math.hypot(ball.position.x + 1, ball.position.z - 2)).toBeGreaterThan(3);
    player.place(-14, -14);
    run(9);
    expect(Math.hypot(ball.position.x + 1, ball.position.z - 2)).toBeLessThan(0.2);
  });

  it('never leaves the world, however wildly it is punched', () => {
    const { ball, run } = setUp({ at: [0, 0], ball: [24, 0] });
    let outside = 0;
    for (let i = 0; i < 150; i++) {
      ball.hit({ x: 0, z: 0, dirX: Math.cos(i * 2.4), dirZ: Math.sin(i * 2.4), power: 2, source: 'fist' });
      run(0.7, () => { if (!isInside(ball.position.x, ball.position.z, -0.7) || ball.position.y < 0) outside++; });
    }
    expect(outside).toBe(0);
  });
});

describe('the crabs', () => {
  const { objects, toys } = planWorld();

  it('keep away from Buster and hide when he is close, and never leave the beach or get stuck inside things', () => {
    const stage = setUp({ at: [24, 0], things: objects }), crabs = new Crabs(stage.scene, materials, stage.events, stage.objects, toys.crabs), player = { x: 24, z: 0 };
    let seenClose = 0;
    for (let i = 0; i < 60 * 90; i++) {
      // Runs after one crab after the other.
      const prey = crabs.places[Math.floor(i / 600) % crabs.places.length]!, dx = prey.x - player.x, dz = prey.z - player.z, d = Math.hypot(dx, dz) || 1;
      player.x += (dx / d) * Math.min(d, 0.1); player.z += (dz / d) * Math.min(d, 0.1);
      crabs.update(1 / 60, player);
      for (const k of crabs.places) {
        expect(Number.isFinite(k.x + k.z)).toBe(true);
        expect(k.x > HEDGE_LINE && seaDistance(k.x, k.z) < 1 && Math.abs(k.z) < HEDGE_LINE - 1).toBe(true);
        if (Math.hypot(k.x - player.x, k.z - player.z) < 0.7 && k.hidden < 0.5) seenClose++;
      }
    }
    expect(seenClose).toBeLessThan(60 * 90 * 0.01);
    for (const k of crabs.places) for (const o of stage.objects) expect(o.nearestPoint(k.x, k.z).distance).toBeGreaterThan(0.05);
  });
});

describe('where the toys are', () => {
  const { objects, toys } = planWorld(), places = [...toys.trampolines.map((p) => ({ ...p, r: tuning.trampoline.radius + 0.5 })), ...toys.balls.map((p) => ({ ...p, r: tuning.ball.radius }))];

  it('is in the open, with room to run around them', () => {
    const { objects: standing } = setUp({ at: [0, 0], things: objects });
    for (const { x, z, r } of places) {
      expect(isInside(x, z, 1)).toBe(true);
      for (const o of standing) expect(o.nearestPoint(x, z).distance, `${o.def.kind} at ${o.spot.x},${o.spot.z} by ${x},${z}`).toBeGreaterThan(r + (o.isFragile ? 0.1 : 0.25));
    }
  });
});
