import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { tuning } from '../src/config/tuning';
import { createInputState, type InputState } from '../src/input/inputState';
import { addSolidBox, createPhysicsWorld, initPhysics } from '../src/physics/world';
import { PlayerController } from '../src/player/controller';
import { addGroundColliders, area, isInside } from '../src/world/bounds';
import { alongLoop, groundHeight, LAWN_HEIGHT, loop, streetDistance, roadDistance } from '../src/world/layout';

const t = tuning.player, STEP = tuning.physics.step;
let world: ReturnType<typeof createPhysicsWorld>, player: PlayerController, input: InputState;

const run = (seconds: number, each?: () => void) => {
  for (let i = 0; i < Math.round(seconds / STEP); i++) { player.step(input); world.step(); each?.(); }
};
const steer = (x: number, y: number) => { const l = Math.hypot(x, y) || 1; input.move.x = x / l; input.move.y = y / l; };
const jumpPeak = () => { let peak = 0; run(1.2, () => { peak = Math.max(peak, player.position.y); }); return peak; };

beforeAll(initPhysics);
beforeEach(() => {
  world = createPhysicsWorld();
  addGroundColliders(world);
  player = new PlayerController(world);
  input = createInputState();
  world.step();
  run(0.1);
});

describe('running', () => {
  it('stands still on the ground without input', () => {
    const x = player.position.x;
    run(1);
    expect(player.grounded).toBe(true);
    expect(player.position.x).toBeCloseTo(x);
    expect(Math.abs(player.position.y)).toBeLessThan(0.03);
  });

  it('reaches full speed and stops within the tuned times', () => {
    steer(1, 0);
    run(t.accelerateTime + STEP);
    expect(player.speed).toBeCloseTo(t.maxSpeed, 1);
    steer(0, 0);
    run(t.stopTime + STEP);
    expect(player.speed).toBeCloseTo(0, 1);
  });

  it('never stutters: every step on open ground covers the full distance', () => {
    for (const [x, y] of [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1]] as const) {
      player.reset();
      steer(x, y);
      run(0.3);
      let shortest = Infinity, last = { ...player.position };
      run(0.35, () => {
        shortest = Math.min(shortest, Math.hypot(player.position.x - last.x, player.position.z - last.z) / STEP);
        last = { ...player.position };
      });
      expect(shortest, `direction ${x},${y}`).toBeGreaterThan(t.maxSpeed * 0.9);
    }
  });

  it('runs relative to the screen: up moves away from the camera, right moves right', () => {
    const { yaw } = tuning.camera, from = { ...player.position };
    steer(0, 1);
    run(0.5);
    const dx = player.position.x - from.x, dz = player.position.z - from.z;
    expect(dx * Math.sin(yaw) + dz * Math.cos(yaw)).toBeLessThan(-2);
    expect(Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw))).toBeLessThan(0.05);
  });

  it('turns to face where he is going', () => {
    steer(0, -1);
    run(0.5);
    expect(Math.sin(player.heading - Math.atan2(player.velocity.x, player.velocity.z))).toBeCloseTo(0, 1);
  });

  it('runs across the kerb without losing speed', () => {
    let slowest = Infinity;
    steer(0, 1);
    run(0.2);
    run(0.6, () => { slowest = Math.min(slowest, player.speed); });
    expect(roadDistance(player.position.x, player.position.z)).toBeGreaterThan(0.5);
    expect(slowest).toBeGreaterThan(t.maxSpeed * 0.98);
  });
});

describe('jumping', () => {
  it('reaches the tuned height and lands again', () => {
    input.jumpPressed = true;
    expect(jumpPeak()).toBeGreaterThan(t.jumpHeight * 0.9);
    expect(player.grounded).toBe(true);
    expect(player.landingSpeed).toBeGreaterThan(5);
  });

  it('remembers a press just before landing', () => {
    input.jumpPressed = true;
    run(0.1);
    while (player.velocity.y > 0 || player.position.y > 0.8) run(STEP);
    input.jumpPressed = true; // still falling
    expect(player.grounded).toBe(false);
    run(0.14);
    expect(player.velocity.y).toBeGreaterThan(0);
  });

  it('forgets a press made far too early, and never double jumps', () => {
    input.jumpPressed = true;
    run(0.2);
    input.jumpPressed = true;
    expect(jumpPeak()).toBeLessThan(t.jumpHeight * 1.1);
    expect(player.grounded).toBe(true);
  });

  it('runs and jumps at the same time', () => {
    steer(1, 0);
    run(0.3);
    input.jumpPressed = true;
    run(0.2);
    expect(player.position.y).toBeGreaterThan(0.8);
    expect(player.speed).toBeCloseTo(t.maxSpeed, 1);
  });
});

describe('obstacles and rescue', () => {
  it('slides along an obstacle instead of sticking to it', () => {
    addSolidBox(world, [player.position.x + 2, 1, player.position.z], [1, 2, 8]);
    world.step();
    const { yaw } = tuning.camera;
    // Straight at the wall with a sideways component along it.
    const wx = 0.8, wz = -0.6;
    steer(wx * Math.cos(yaw) - wz * Math.sin(yaw), -(wx * Math.sin(yaw) + wz * Math.cos(yaw)));
    const z = player.position.z;
    run(0.9);
    expect(player.position.z).toBeLessThan(z - 1.5);
  });

  it('may lean on a wall forever without being moved', () => {
    steer(0, 1);
    run(3);
    let rescued = false, longest = 0, last = { ...player.position };
    run(5, () => {
      rescued ||= player.isRescued;
      longest = Math.max(longest, Math.hypot(player.position.x - last.x, player.position.z - last.z) / STEP);
      last = { ...player.position };
    });
    expect(rescued).toBe(false);
    expect(longest).toBeLessThan(t.maxSpeed * 1.05); // he may slide along it, but never jump
  });

  it('is carried to the nearest free spot when he ends up outside', () => {
    player.position.x = area.maxX + 3;
    run(1.5);
    expect(isInside(player.position.x, player.position.z, 0.5)).toBe(true);
    expect(player.position.x).toBeGreaterThan(area.maxX - 2);
    expect(player.grounded).toBe(true);
  });

  it('gets out when boxed in on all sides', () => {
    const { x, z } = player.position;
    for (const [dx, dz, w, d] of [[1.1, 0, 0.6, 3], [-1.1, 0, 0.6, 3], [0, 1.1, 3, 0.6], [0, -1.1, 3, 0.6]] as const) addSolidBox(world, [x + dx, 2, z + dz], [w, 4, d]);
    world.step();
    steer(1, 0);
    run(t.stuckTime + 1.5);
    expect(Math.hypot(player.position.x - x, player.position.z - z)).toBeGreaterThan(1.2);
  });

  it('survives five minutes of wild running and jumping without ever leaving the playground', () => {
    addSolidBox(world, [3.2, 0.85, 0.6], [2.8, 1.7, 1.6], -2.6);
    addSolidBox(world, [-6, 1.8, -8], [5, 3.6, 3.6]);
    let seed = 42, rescues = 0, lowest = 0, escaped = 0;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 1000; i++) {
      steer(random() * 2 - 1, random() * 2 - 1);
      if (random() < 0.5) input.jumpPressed = true;
      run(0.3, () => {
        if (player.isRescued) rescues++;
        lowest = Math.min(lowest, player.position.y);
        if (!isInside(player.position.x, player.position.z)) escaped++;
      });
    }
    expect({ rescues, escaped }).toEqual({ rescues: 0, escaped: 0 });
    expect(lowest).toBeGreaterThan(-0.2); // the physics engine lets him sink in a little now and then, for a moment
  });
});

describe('the lie of the land', () => {
  it('is flat on the road and raised on the lawns, with a gentle edge', () => {
    for (const p of alongLoop(0, 1)) expect(groundHeight(p.x, p.z)).toBe(0);
    for (const p of alongLoop(loop.halfWidth + 0.8, 1)) if (streetDistance(p.x, p.z) > 0.4) expect(groundHeight(p.x, p.z)).toBeCloseTo(LAWN_HEIGHT);
    let steepest = 0;
    for (let x = 0; x < 17; x += 0.02) steepest = Math.max(steepest, Math.abs(groundHeight(x + 0.02, 0) - groundHeight(x, 0)) / 0.02);
    expect(steepest).toBeLessThan(0.7);
  });

  it('walks the loop in even steps, turned the right way', () => {
    const points = alongLoop(2, 0.5);
    points.forEach((p, i) => {
      const q = points[(i + 1) % points.length]!, dx = q.x - p.x, dz = q.z - p.z;
      expect(Math.hypot(dx, dz)).toBeGreaterThan(0.4);
      expect(Math.hypot(dx, dz)).toBeLessThan(0.55);
      expect(Math.cos(p.yaw) * dx - Math.sin(p.yaw) * dz).toBeGreaterThan(0.35);
    });
  });
});
