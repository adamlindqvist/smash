import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { tuning } from '../src/config/tuning';
import { volcanoTops } from '../src/destruction/defs/dino';
import type { Destructible } from '../src/destruction/destructible';
import { initPhysics } from '../src/physics/world';
import { triangleCount } from '../src/render/geometry';
import { Herd } from '../src/toys/herd';
import { Longneck } from '../src/toys/longneck';
import { Trampolines } from '../src/toys/trampoline';
import { isInside, viewLimits } from '../src/world/bounds';
import { planDino } from '../src/world/dino';
import { DINO_LINE, dinoOpening, groundHeight, HEDGE_LINE, LAWN_HEIGHT, longneck, trailDistance, trails } from '../src/world/layout';
import { planWorld } from '../src/world/plan';
import { materials, setUp, STEP } from './stage';

const dino = planDino(), world = planWorld(), everything = world.objects, land = dino.objects.filter((o) => o.spots[0]!.z > HEDGE_LINE);
const blow = (o: Destructible, power = 1, dirX = 1, dirZ = 0) => o.hit({ x: o.spot.x - dirX * 0.5, z: o.spot.z - dirZ * 0.5, dirX, dirZ, power, source: 'fist' });
/** The big dinosaur stands in the way as well. */
const withLongneck = (at: [number, number], things = everything) => { const stage = setUp({ at, things }), animal = new Longneck(stage.scene, stage.world, materials, stage.events); stage.world.step(); return { ...stage, animal }; };

beforeAll(initPhysics);

describe('the way to the dinosaurs', () => {
  it('can be walked from the road, under the gate, around the volcano and to the cave', () => {
    const { player, walk } = withLongneck([-5, 9.5]), [there, round, cave] = trails.slice(3);
    for (const [x, z] of [...there!, ...round!, ...[...there!].reverse().slice(0, 9), ...there!.slice(-9), ...cave!]) {
      expect(walk(x, z), `to ${x.toFixed(1)}, ${z.toFixed(1)}`).toBe(true);
      expect(player.isRescued).toBe(false);
    }
  });

  it('is the only one without jumping', () => {
    for (const x of [-15, -9, 0, 8, 15]) expect(setUp({ at: [x, 15.4] }).walk(x, 20, 2), `at ${x}`).toBe(false);
    expect(setUp({ at: [dinoOpening.x, 15.4] }).walk(dinoOpening.x, 20, 2)).toBe(true);
  });

  it('ends at the hedge around it, however he jumps', () => {
    for (const [x, z, dx, dz] of [[-15, 30, -1, 0], [15, 22, 1, 0], [2, 47, 0, 1], [-15, 18.5, -1, 0], [15, 18.5, 1, 0]] as const) {
      const { player, run, steer, input } = setUp({ at: [x, z] });
      steer(dx, dz);
      input.jumpPressed = true;
      run(2);
      expect(isInside(player.position.x, player.position.z)).toBe(true);
      expect(player.isRescued).toBe(false);
    }
  });

  it('comes into view little by little, and he never leaves the picture', () => {
    let before = viewLimits(-5, 9);
    for (let z = 9; z < 48; z += 0.1) {
      const limits = viewLimits(-5, z);
      expect(Math.abs(limits.minX - before.minX)).toBeLessThan(1.2);
      before = limits;
    }
    // In every corner, here and in the forest, the view goes along with him.
    for (const x of [-16, 16]) for (const z of [-48, 48]) { const l = viewLimits(x, z); expect(Math.hypot(x - Math.min(l.maxX, Math.max(l.minX, x)), z - Math.min(l.maxZ, Math.max(l.minZ, z))), `${x}, ${z}`).toBeLessThan(4.5); }
  });
});

describe('the things there', () => {
  const objectsOf = () => setUp({ at: [0, 0], things: land }).objects;

  it('stand inside, off the trails and with room between them', () => {
    const objects = objectsOf(), wrong: string[] = [], name = (o: Destructible) => `${o.def.kind}(${o.spot.x},${o.spot.z})`;
    for (const o of objects) {
      if (!isInside(o.spot.x, o.spot.z, Math.min(0.2, o.radius))) wrong.push(`${name(o)} outside`);
      if (trailDistance(o.spot.x, o.spot.z) < Math.min(o.def.size.x, o.def.size.z) / 2 - 0.05) wrong.push(`${name(o)} on a trail`);
      for (const b of objects) if (b !== o && o.def.kind !== 'nest' && b.def.kind !== 'nest' && b.nearestPoint(o.spot.x, o.spot.z).distance < Math.min(o.def.size.x, o.def.size.z) / 2) wrong.push(`${name(o)} in ${name(b)}`);
      for (const { x, z } of dino.toys.trampolines) if (o.nearestPoint(x, z).distance < 1.35) wrong.push(`${name(o)} in a hot spring`);
      if (Math.abs(o.spot.x - longneck.x) < longneck.halfX + 0.6 && Math.abs(o.spot.z - longneck.z) < longneck.halfZ + 0.6) wrong.push(`${name(o)} under the big one`);
    }
    for (const { x, z } of dino.toys.dinos!) if (objects.some((o) => !o.isFragile && o.nearestPoint(x, z).distance < 0.5)) wrong.push(`a small one in something at ${x},${z}`);
    expect(wrong).toEqual([]);
  });

  it('leave a way through between the large ones', () => {
    const solid = objectsOf().filter((o) => !o.isFragile && o.radius > 1.3), narrow: string[] = [];
    for (const a of solid) for (const b of solid) if (a.spot.x < b.spot.x) {
      const p = b.nearestPoint(a.spot.x, a.spot.z), q = a.nearestPoint(p.x, p.z), gap = Math.hypot(p.x - q.x, p.z - q.z);
      if (gap > 0.02 && gap < 1.25) narrow.push(`${a.def.kind}(${a.spot.x},${a.spot.z}) and ${b.def.kind}(${b.spot.x},${b.spot.z}): ${gap.toFixed(2)}`);
    }
    expect(narrow).toEqual([]);
  });

  it('do not tower up between the camera and whoever plays in town', () => {
    for (const { def, spots: [spot] } of land) if (spot!.z < 23.5) expect(def.kind === 'gate' || def.size.y < 3.2, `${def.kind} at ${spot!.x},${spot!.z}`).toBe(true);
  });

  const defs = [...new Map(dino.objects.map((o) => [o.def, o.def])).values()];
  it.each(defs.map((def, i) => [`${def.kind} ${i}`, def] as const))('%s has parts that add up, drops something at every blow and comes back', (_, def) => {
    expect(def.parts.reduce((n, p) => n + triangleCount(p.geometry), 0)).toBe(triangleCount(def.whole));
    for (const { name, geometry } of def.parts) {
      expect((geometry.attributes.position!.array as Float32Array).every(Number.isFinite)).toBe(true);
      geometry.computeBoundingBox();
      expect(geometry.boundingBox!.getCenter(new THREE.Vector3()).length(), name).toBeLessThan(0.35);
    }
    def.whole.computeBoundingBox();
    expect(def.whole.boundingBox!.max.y).toBeLessThan(5.2); // taller than this and its shadow is cut off
    expect(triangleCount(def.whole)).toBeLessThan(def.kind === 'volcano' ? 10_000 : 4000);
    const stage = setUp({ at: [-5, 30], things: [{ def, spots: [{ x: 5, z: 36, yaw: 0.4 }] }] }), object = stage.objects[0]!;
    for (let i = 0, loose = 0; i < def.stages.length; i++) {
      expect(blow(object)).toBe(true);
      expect(object.state).toBe(i === def.stages.length - 1 ? 'gone' : 'damaged');
      expect(stage.fragments.activeCount).toBeGreaterThan(loose);
      loose = stage.fragments.activeCount;
    }
    stage.run(def.rebuildDelay * 1.25 + def.rebuildTime + 0.2);
    expect(object.state).toBe('whole');
    expect(stage.fragments.activeCount).toBe(0);
  });

  it('keep every loose piece inside and above ground', () => {
    const { objects, fragments, run } = setUp({ at: [0, 0], things: land });
    let outside = 0, under = 0;
    objects.forEach((o, i) => {
      blow(o, 9, Math.cos(i), Math.sin(i));
      run(0.15);
      if (i % 5 === 0) fragments.forEachFlying(({ position: p }) => { if (Math.abs(p.x) > HEDGE_LINE - 0.35 || p.z > DINO_LINE - 0.35) outside++; if (p.y < groundHeight(p.x, p.z) - 0.3) under++; });
    });
    expect({ outside, under }).toEqual({ outside: 0, under: 0 });
  });

  it('the volcano loses its top with every blow, and is as tall as it says', () => {
    const { def } = land.find((o) => o.def.kind === 'volcano')!, { objects: [volcano] } = setUp({ at: [-5, 30], things: [{ def, spots: [{ x: 6, z: 28, yaw: 0 }] }] });
    for (const [i, height] of volcanoTops.entries()) {
      volcano!.render(1);
      volcano!.root.updateMatrixWorld(true);
      const box = new THREE.Box3();
      volcano!.root.traverseVisible((o) => { if (o instanceof THREE.Mesh) box.expandByObject(o); });
      expect(box.max.y - LAWN_HEIGHT, `after ${i}`).toBeGreaterThan(height - 0.1);
      expect(box.max.y - LAWN_HEIGHT, `after ${i}`).toBeLessThan(height + 0.35);
      blow(volcano!);
    }
    expect(volcano!.state).toBe('gone');
  });
});

describe('the hot springs', () => {
  it('throw him far higher than a trampoline, and he comes down again', () => {
    const { x, z } = dino.toys.trampolines[0]!, highest = (geyser: boolean) => {
      const stage = setUp({ at: [x, z] }), pads = new Trampolines(stage.scene, stage.world, materials, stage.events, [{ x, z, geyser }]);
      let top = 0;
      stage.run(0.05);
      for (let i = 0; i < 1.2 / STEP; i++) { pads.step(stage.input, stage.player, null); stage.player.step(stage.input); stage.world.step(); top = Math.max(top, stage.player.position.y); }
      for (let i = 0; i < 2 / STEP && !stage.player.grounded; i++) { stage.player.step(stage.input); stage.world.step(); }
      expect(stage.player.grounded).toBe(true);
      expect(stage.player.isRescued).toBe(false);
      return top;
    };
    const spring = highest(true);
    expect(spring).toBeCloseTo(tuning.trampoline.height * tuning.trampoline.geyser, 0);
    expect(spring).toBeGreaterThan(highest(false) + 1.4);
  });

  it('spout for whoever is thrown, also when it is a friend', () => {
    const stage = setUp({ at: [0, 0] }), pads = new Trampolines(stage.scene, stage.world, materials, stage.events, [{ x: 0, z: 30, geyser: true }, { x: 5, z: 30 }]);
    let spouts = 0;
    stage.events.on('fountain', () => spouts++);
    pads.spring(0, 30);
    expect(spouts).toBe(1);
    pads.spring(5, 30);
    expect(spouts).toBe(1);
  });
});

describe('the small dinosaurs', () => {
  const herd = (at: [number, number] = [0, 0]) => {
    const stage = setUp({ at, things: land }), small = new Herd(stage.scene, materials, stage.events, stage.objects, dino.toys.dinos!, dino.toys.trampolines), heard = { calls: 0 };
    stage.events.on('call', () => heard.calls++);
    const nearest = (x: number, z: number) => Math.min(...small.places.filter((k) => k.out).map((k) => Math.hypot(k.x - x, k.z - z)));
    const live = (seconds: number, x: number, z: number, people = [{ x, z }]) => { for (let i = 0; i < seconds * 60; i++) small.update(1 / 60, { x, z }, people); };
    return { ...stage, small, heard, nearest, live };
  };

  it('come running to whoever passes, but not to somebody they cannot see', () => {
    const home = dino.toys.dinos![1]!, { live, nearest } = herd();
    live(4, home.x + 5, home.z);
    expect(nearest(home.x + 5, home.z)).toBeLessThan(3);
    const hidden = herd(), at = { x: home.x, z: home.z + 4 };
    hidden.live(6, at.x, at.z, []);
    expect(hidden.small.places.filter((k) => Math.hypot(k.x - at.x, k.z - at.z) < 2.6).length).toBeLessThan(2);
  });

  it('hatch from every egg that is smashed, follow whoever did it, and are gone when the egg is back', () => {
    const { objects, small, live, nearest, heard, run } = herd([-16, 20]), eggs = objects.filter((o) => o.def.kind === 'egg'), egg = eggs[2]!, before = small.places.filter((k) => k.out).length;
    expect(small.places.length - before).toBe(eggs.length);
    blow(egg);
    live(0.1, egg.spot.x + 2, egg.spot.z);
    expect(small.places.filter((k) => k.out).length).toBe(before);
    blow(egg);
    live(0.1, egg.spot.x + 2, egg.spot.z);
    expect(small.places.filter((k) => k.out).length).toBe(before + 1);
    expect(heard.calls).toBeGreaterThan(0);
    live(5, egg.spot.x + 6, egg.spot.z + 3);
    expect(nearest(egg.spot.x + 6, egg.spot.z + 3)).toBeLessThan(3);
    run(egg.def.rebuildDelay * 1.25 + egg.def.rebuildTime + 0.2);
    expect(egg.isWhole).toBe(true);
    live(1, egg.spot.x + 2, egg.spot.z);
    expect(small.places.filter((k) => k.out).length).toBe(before);
  });

  it('stay in their land and out of everything, however they are chased', () => {
    const { small, objects, events } = herd(), at = { x: 0, z: 30 };
    for (const o of objects) if (o.def.kind === 'egg') blow(o, 9);
    for (let i = 0; i < 60 * 60; i++) {
      const prey = small.places[Math.floor(i / 300) % small.places.length]!, d = Math.hypot(prey.x - at.x, prey.z - at.z) || 1;
      at.x += ((prey.x - at.x) / d) * 0.1; at.z += ((prey.z - at.z) / d) * 0.1;
      if (i % 200 === 0) events.emit('slam', { x: at.x, y: 0, z: at.z });
      small.update(1 / 60, at, [at]);
      for (const k of small.places) expect(k.z > HEDGE_LINE + 1 && k.z < DINO_LINE - 1 && Math.abs(k.x) < HEDGE_LINE - 1).toBe(true);
    }
    small.update(1 / 60, { x: 0, z: 30 }, []);
    for (let i = 0; i < 300; i++) small.update(1 / 60, { x: 0, z: 30 }, []);
    for (const k of small.places) if (k.out) for (const o of objects) if (!o.isFragile && o.canBeHit) expect(o.nearestPoint(k.x, k.z).distance, `${o.def.kind} at ${o.spot.x},${o.spot.z}`).toBeGreaterThan(0.05);
  });
});

describe('the big dinosaur', () => {
  it('cannot be walked through, answers a blow nearby, and is no place for coins or a landing', () => {
    const { player, walk, events } = withLongneck([longneck.x - 5, longneck.z], []), calls: boolean[] = [];
    events.on('call', ({ big }) => calls.push(big));
    expect(walk(longneck.x + 2, longneck.z, 2)).toBe(false);
    expect(player.position.x).toBeLessThan(longneck.x - longneck.halfX - tuning.player.radius + 0.1);
    expect(player.isRescued).toBe(false);
    events.emit('swing', { ...player.position, kind: 'punch' });
    events.emit('swing', { x: 0, y: 0, z: 30, kind: 'punch' });
    expect(calls).toEqual([true]); // only the blow nearby
    expect(isInside(longneck.x, longneck.z)).toBe(false);
    expect(isInside(longneck.x - longneck.halfX - 0.3, longneck.z, 0.6)).toBe(false);
  });
});
