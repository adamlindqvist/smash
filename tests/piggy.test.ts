import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { createBuster } from '../src/character/busterModel';
import { hatShapes } from '../src/character/hats';
import { Headwear } from '../src/character/headwear';
import { HAT_NAMES, type HatName } from '../src/config/savings';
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

  it('goes to pieces, which are gone after a while', () => {
    const { pig, scene, wait } = town([0, 0]), pieces = scene.children.find((o) => o instanceof THREE.InstancedMesh && o.count === 12)!;
    wait(3);
    for (let i = 0; i < t.blows; i++) pig.hit(blow);
    const look = (seconds: number) => { for (let i = seconds * 60; i > 0; i--) pig.render(1 / 60, { x: 0, y: 0, z: 0 }); return [pig.mesh.visible, pieces.visible]; };
    expect(look(0.5)).toEqual([false, true]);
    expect(look(3)).toEqual([false, false]);
  });

  it('costs little to draw', () => { expect(triangleCount(town([0, 0]).pig.mesh.geometry)).toBeLessThan(2000); });
});

describe('hats', () => {
  const put = () => { const scene = new THREE.Scene(), { mesh, rig } = createBuster(new THREE.MeshBasicMaterial()), wear = new Headwear(scene, materials.plastic, rig); scene.add(mesh); scene.updateMatrixWorld(true); return { scene, mesh, rig, wear, hat: rig.hair.children[0] as THREE.Mesh }; };

  it('hang in the air to be seen, and then fly to his head, also when he moves meanwhile', () => {
    const { mesh, wear, hat } = put(), seen: string[] = [];
    wear.onShow = (what, at) => { seen.push(what); if (what === 'shine') expect([at.x, at.z, at.y > 2.5]).toEqual([4, 0, true]); };
    wear.receive('fire', { x: 4, y: 1, z: 0 });
    for (let i = 0; i < 90; i++) { mesh.position.x -= 0.05; wear.update(1 / 60, 0, false); }
    expect(wear.isWorn).toBe(false);
    expect(seen.slice(0, 3)).toEqual(['rise', 'shine', 'shine']);
    for (let i = 0; i < 90; i++) wear.update(1 / 60, 0, false);
    expect(seen.filter((what) => what === 'land')).toEqual(['land']);
    expect(wear.isWorn).toBe(true);
    const at = hat.getWorldPosition(new THREE.Vector3());
    expect(at.x).toBeCloseTo(mesh.position.x, 1);
    expect(at.y).toBeGreaterThan(1.8);
  });

  it.each(HAT_NAMES)('%s is pressed flat while he carries somebody, and straightens up again', (name) => {
    const { wear, hat } = put();
    wear.wear(name);
    for (let i = 0; i < 60; i++) wear.update(1 / 60, 0, true);
    // All of it stays below the feet of whoever stands up there, or nearly.
    expect(hat.geometry.boundingBox!.max.y * hat.scale.y).toBeLessThan(0.52);
    for (let i = 0; i < 60; i++) wear.update(1 / 60, 0, false);
    expect(hat.scale.y).toBeCloseTo(1, 1);
  });

  it('are changed at once, also while a new one is on its way', () => {
    const { wear, hat } = put(), seen: string[] = [], run = (frames: number) => { for (let i = 0; i < frames; i++) wear.update(1 / 60, 0, false, 6); };
    wear.receive('crown', { x: 1, y: 0.4, z: 0 });
    run(60);
    wear.onShow = (what) => seen.push(what);
    wear.change('chef');
    expect([wear.isWorn, hat.geometry]).toEqual([true, hatShapes().hats.chef]);
    run(200);
    expect(hat.geometry).toBe(hatShapes().hats.chef);
    wear.change(null);
    run(10);
    expect([seen, wear.isWorn]).toEqual([['swap', 'off'], false]);
  });

  it('cost little to draw', () => {
    for (const [name, shape] of Object.entries(hatShapes().hats)) { console.info(name, 'triangles:', triangleCount(shape)); expect(triangleCount(shape), name).toBeLessThan(3000); }
  });
});
