import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { createBuster } from '../src/character/busterModel';
import { Headwear } from '../src/character/headwear';
import type { HatName } from '../src/config/savings';
import { tuning } from '../src/config/tuning';
import { initPhysics } from '../src/physics/world';
import { triangleCount } from '../src/render/geometry';
import { LooseCoins } from '../src/toys/coins';
import { PiggyBank } from '../src/toys/piggyBank';
import { isInside } from '../src/world/bounds';
import { isSea } from '../src/world/layout';
import { planWorld } from '../src/world/plan';
import { materials, setUp, STEP } from './stage';

beforeAll(initPhysics);
const t = tuning.piggy, blow = { x: 0, z: 0, dirX: 0, dirZ: 1, power: 2, source: 'fist' as const };

function town(at: [number, number], things: Parameters<typeof setUp>[0]['things'] = []) {
  const stage = setUp({ at, things }), coins = new LooseCoins(stage.scene, materials, stage.events, stage.objects, planWorld().toys.trampolines);
  const bank = { full: true, opened: 0, isFull: () => bank.full, open: (): HatName | null => { bank.opened++; bank.full = false; return 'fire'; } };
  const pig = new PiggyBank(stage.scene, stage.world, materials, stage.events, bank, stage.objects, (...place) => coins.hasRoom(...place));
  const seen: string[] = [];
  stage.events.on('pig', ({ what }) => seen.push(what));
  /** Everything goes on, and the pig as well. */
  const wait = (seconds: number, welcome = true) => stage.run(seconds, () => pig.step(stage.player, welcome));
  return { ...stage, coins, pig, bank, seen, wait };
}

describe('the big piggy bank', () => {
  it('comes only when the one in the corner is full', () => {
    const { pig, bank, wait } = town([0, 0]);
    bank.full = false;
    wait(5);
    expect(pig.state).toBe('away');
    bank.full = true;
    wait(t.comesAfter + t.fallTime + 0.2);
    expect(pig.state).toBe('waiting');
  });

  it('takes three blows, however hard they are, and is opened once', () => {
    const { pig, bank, seen, wait } = town([0, 0]), got: (HatName | null)[] = [];
    pig.onOpened = (hat) => got.push(hat);
    expect(pig.hit(blow)).toBe(false);
    wait(3);
    for (let i = 1; i < t.blows; i++) { pig.hit(blow); expect([pig.hits, bank.opened]).toEqual([i, 0]); }
    pig.hit(blow);
    pig.hit(blow);
    expect([bank.opened, got, pig.state]).toEqual([1, ['fire'], 'away']);
    expect(seen).toEqual(['land', 'hit', 'hit', 'open']);
  });

  it('comes again, whole, if there was enough for another one', () => {
    const { pig, bank, wait } = town([0, 0]);
    wait(3);
    for (let i = 0; i < t.blows; i++) pig.hit(blow);
    bank.full = true;
    wait(t.nextAfter - 0.5);
    expect(pig.state).toBe('away');
    wait(0.5 + t.fallTime + 0.2);
    expect([pig.state, pig.hits]).toEqual(['waiting', 0]);
  });

  it('keeps away during hide and seek, and comes back afterwards', () => {
    const { pig, bank, wait } = town([0, 0]);
    wait(3);
    wait(0.1, false);
    expect(pig.canBeHit).toBe(false);
    wait(10, false);
    expect([pig.state, bank.opened]).toEqual(['away', 0]);
    wait(3);
    expect(pig.state).toBe('waiting');
  });

  it('is solid, but never holds him fast, and comes after him when he leaves', () => {
    const { pig, player, steer, input, wait } = town([0, 0]);
    wait(3);
    const { x, z } = pig.position;
    for (let i = 0; i < 90; i++) { steer(x - player.position.x, z - player.position.z); wait(STEP); }
    expect(Math.hypot(player.position.x - x, player.position.z - z)).toBeGreaterThan(t.radius + tuning.player.radius - 0.1);
    input.move.x = input.move.y = 0;
    player.place(x + 0.1, z); // right inside it, as if it had come down on him
    for (let i = 0; i < 60; i++) { steer(1, 0); wait(STEP); }
    expect(Math.hypot(player.position.x - x, player.position.z - z)).toBeGreaterThan(t.radius);
    input.move.x = input.move.y = 0;
    player.place(13, 12);
    wait(t.followsAfter + t.fallTime + 1.5);
    expect(pig.state).toBe('waiting');
    expect(Math.hypot(pig.position.x - player.position.x, pig.position.z - player.position.z)).toBeLessThan(6.1);
  });

  it('finds somewhere to stand almost wherever he is', () => {
    const plan = planWorld(), { pig, coins, player, objects } = town([0, 0], plan.objects), lost: string[] = [];
    let tried = 0;
    for (let x = -50; x <= 36; x += 3.1) for (let z = -47; z <= 15; z += 3.1) {
      if (!isInside(x, z, 0.2) || !coins.hasRoom(x, z, { x, z })) continue;
      tried++;
      pig.leave();
      Object.assign(player.position, { x, y: 0, z });
      const him = { position: player.position, heading: tried, grounded: true };
      for (let i = 0; i < 120; i++) pig.step(him, true);
      if (pig.state !== 'waiting') { lost.push(`${x.toFixed(1)},${z.toFixed(1)}`); continue; }
      const p = pig.position;
      expect(Math.hypot(p.x - x, p.z - z)).toBeLessThan(6.1);
      expect(isSea(p.x, p.z)).toBe(false);
      for (const o of objects) expect(o.nearestPoint(p.x, p.z).distance).toBeGreaterThan(t.radius + (o.isFragile ? -0.01 : tuning.player.radius));
    }
    console.info(`no room near ${lost.length} of ${tried} places: ${lost.join(' ')}`);
    expect(tried).toBeGreaterThan(200);
    expect(lost.length / tried).toBeLessThan(0.12);
  });

  it('shows more cracks for every blow, without costing much to draw', () => {
    const { pig } = town([0, 0]), sizes = pig.shapes.map(triangleCount);
    console.info('piggy bank triangles:', sizes);
    expect(sizes[1]).toBeGreaterThan(sizes[0]!);
    expect(sizes[2]).toBeGreaterThan(sizes[1]!);
    expect(sizes[2]).toBeLessThan(6000);
  });
});

describe('hats', () => {
  const put = () => { const scene = new THREE.Scene(), { mesh, rig } = createBuster(new THREE.MeshBasicMaterial()), wear = new Headwear(scene, materials.plastic, rig); scene.add(mesh); scene.updateMatrixWorld(true); return { scene, mesh, rig, wear, hat: rig.hair.children[0] as THREE.Mesh }; };

  it('fly to his head and sit there, also when he moves meanwhile', () => {
    const { mesh, wear, hat } = put();
    let landed = 0;
    wear.onLanded = () => landed++;
    wear.receive('fire', { x: 4, y: 1, z: 0 });
    for (let i = 0; i < 30; i++) { mesh.position.x -= 0.05; wear.update(1 / 60, 0, false); }
    expect([landed, wear.isWorn]).toEqual([0, false]);
    for (let i = 0; i < 60; i++) wear.update(1 / 60, 0, false);
    expect([landed, wear.isWorn]).toEqual([1, true]);
    const at = hat.getWorldPosition(new THREE.Vector3());
    expect(at.x).toBeCloseTo(mesh.position.x, 1);
    expect(at.y).toBeGreaterThan(1.8);
  });

  it('are pressed flat while he carries somebody, and straighten up again', () => {
    const { wear, hat } = put();
    wear.wear('fire');
    for (let i = 0; i < 60; i++) wear.update(1 / 60, 0, true);
    expect(hat.scale.y).toBeLessThan(0.65);
    for (let i = 0; i < 60; i++) wear.update(1 / 60, 0, false);
    expect(hat.scale.y).toBeCloseTo(1, 1);
  });

  it('cost little to draw', () => {
    const { wear } = put();
    for (const [name, shape] of Object.entries(wear.shapes)) { console.info(name, 'triangles:', triangleCount(shape)); expect(triangleCount(shape), name).toBeLessThan(3000); }
  });
});
