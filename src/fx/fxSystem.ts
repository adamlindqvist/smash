import * as THREE from 'three';
import { cameraOffset } from '../camera/cameraOffset';
import { palette as c } from '../config/palette';
import type { Emitter, Vec3Like } from '../core/events';
import type { ObjectKind } from '../destruction/types';
import type { FragmentPool } from '../destruction/fragments';
import type { Materials } from '../render/materials';
import { HEDGE_LINE, isSea, surfaceHeight, WATER_LEVEL } from '../world/layout';
import { Bursts } from './burst';
import { Debris, Drops, Dust, Glints, Leaves } from './particles';
import { Rings } from './rings';
import { Trails } from './trails';

/** What sheds leaves, and what is tall enough for a big effect although it stands on a small foot. */
const LEAFY: ReadonlySet<ObjectKind> = new Set<ObjectKind>(['tree', 'pine', 'bush', 'palm', 'jungle', 'fern']), TALL: ReadonlySet<ObjectKind> = new Set<ObjectKind>(['tree', 'pine', 'lamp', 'palm', 'parasol', 'signal', 'jungle', 'gate', 'pillar']), BUILDINGS: ReadonlySet<ObjectKind> = new Set<ObjectKind>(['house', 'tower', 'shop', 'frame', 'volcano', 'cave']);

/** What flies off somebody who was found. Not his own colours: nothing of him breaks. */
const CONFETTI = [c.coin, c.white, c.coinLight, c.blue, c.carRed], SHARDS = [c.pig, c.pig, c.pigDark, c.coin];
const TAU = Math.PI * 2, TRAIL_TIME = 0.42, DROPS_PER_SECOND = 75;
/** How many handfuls of confetti for somebody who is found, and seconds between them. */
const POPS = 7, POP_EVERY = 0.11;

/** Turns game events into things to look at. Runs in real time, so it carries on through hit stop. */
export class FxSystem {
  private readonly bursts: Bursts;
  private readonly rings: Rings;
  private readonly dust: Dust;
  private readonly debris: Debris;
  private readonly leaves: Leaves;
  private readonly drops: Drops;
  private readonly glints: Glints;
  private readonly trails: Trails;
  private readonly fountains: { x: number; y: number; z: number; left: number; owed: number; lava: boolean }[] = [];
  /** Those who were just found: confetti and stars shoot out of them while they fly. */
  private readonly parties: { who: Vec3Like; floor: number; age: number; pops: number }[] = [];
  private mirrored = false;
  /** Pieces that already lie in the sea. */
  private readonly dipped = new WeakSet<THREE.Object3D>();

  constructor(scene: THREE.Scene, materials: Materials, private readonly events: Emitter) {
    const toCamera = cameraOffset.clone().normalize();
    const facing = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(toCamera, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)));
    this.bursts = new Bursts(scene, facing);
    this.rings = new Rings(scene, 6);
    this.dust = new Dust(scene);
    this.debris = new Debris(scene, materials.groundSwarm);
    this.leaves = new Leaves(scene, materials.groundSwarm);
    this.drops = new Drops(scene, materials.plasticSwarm);
    this.glints = new Glints(scene, facing);
    this.trails = new Trails(scene, toCamera);
    this.listen(events);
  }

  private listen(events: Emitter): void {
    events.on('impact', ({ point: p, dirX, dirZ, final, source, kind, bits, radius }) => {
      if (kind === 'volcano') this.quench(); // what it spouted from is no longer there
      const floor = surfaceHeight(p.x, p.z), own = source === 'fist' || source === 'slam' || source === 'ball', small = radius < 1.05 && !TALL.has(kind);
      if (source === 'fist') {
        this.mirrored = !this.mirrored;
        this.bursts.show(p.x, p.y + 0.1, p.z, final && !small ? 1.35 : 1.05, this.mirrored);
        this.rings.show(p.x + dirX * 0.6, floor + 0.05, p.z + dirZ * 0.6, final && !small ? 4.2 : 2.9, final ? 0.55 : 0.45);
      } else if ((source === 'chain' || source === 'ball') && !small) this.bursts.show(p.x, p.y + 0.1, p.z, 0.75, !this.mirrored);
      const amount = small ? 7 : final ? 22 : 12;
      if (LEAFY.has(kind)) {
        this.leaves.shed(small ? 14 : final ? 34 : 20, p.x + dirX * 0.45, p.y + (small ? 0.3 : 1.1), p.z + dirZ * 0.45, small ? 0.5 : 0.9, dirX, dirZ, floor, bits);
        this.debris.throw(6, p.x, p.y, p.z, dirX, dirZ, 0.8, floor, bits);
      } else this.debris.throw(own ? amount : amount * 0.6, p.x + dirX * 0.4, p.y, p.z + dirZ * 0.4, dirX, dirZ, final ? 1.1 : 0.9, floor, bits);
      if (source === 'run') return;
      const puffs = small ? 4 : final ? 8 : 5, building = BUILDINGS.has(kind), reach = building ? 1.5 : final ? 1.1 : 0.7;
      for (let i = 0; i < puffs; i++) {
        const a = (i / puffs) * TAU + Math.random() * 0.5, speed = final ? 6.5 : 4.5;
        this.dust.puff(p.x + dirX * 0.5 + Math.cos(a) * reach, floor, p.z + dirZ * 0.5 + Math.sin(a) * reach, building ? 0.38 : final && !small ? 0.3 : 0.22, Math.cos(a) * speed, Math.sin(a) * speed);
      }
    });
    events.on('glitter', ({ x, y, z }) => this.glints.sparkle(x, y, z));
    events.on('lift', ({ x, y, z }) => this.glints.sparkle(x, surfaceHeight(x, z) + y + 2.6, z));
    // Dust from under it, as when anything else is bumped into.
    events.on('rustle', ({ x, z, giggle }) => { for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; this.dust.puff(x + Math.cos(a), surfaceHeight(x, z), z + Math.sin(a), giggle ? 0.13 : 0.2, Math.cos(a) * 3, Math.sin(a) * 3, 3); } });
    events.on('found', ({ x, y, z, who }) => this.celebrate(x, y, z, who));
    events.on('pig', ({ x, z, what, empty }) => {
      const floor = surfaceHeight(x, z);
      if (what === 'hop') { this.glints.sparkle(x, floor + 2.1, z); return; }
      if (what === 'open') {
        if (empty) { this.celebrate(x, 0, z, { x, y: 0, z }); return; }
        // Short, and then out of the way: what comes out of it is what matters.
        this.debris.throw(14, x, 1, z, 0, 0, 1.2, floor, SHARDS);
        this.bursts.show(x, floor + 1.1, z, 2, false);
        this.rings.show(x, floor + 0.06, z, 5, 0.6);
        return;
      }
      this.rings.show(x, floor + 0.05, z, 3.4, 0.45);
      for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; this.dust.puff(x + Math.cos(a) * 0.8, floor, z + Math.sin(a) * 0.8, 0.24, Math.cos(a) * 5, Math.sin(a) * 5, 3); }
      if (what === 'land') return;
      this.mirrored = !this.mirrored;
      this.bursts.show(x, floor + 1.2, z, 1.2, this.mirrored);
      this.debris.throw(12, x, 1.1, z, 0, 0, 0.9, floor, SHARDS);
    });
    events.on('hat', ({ x, y, z, what, who }) => {
      if (what === 'shine') this.glints.sparkle(x, y + 0.3, z, 9);
      else if (what === 'land') this.celebrate(who.x, who.y, who.z, who);
      else if (what !== 'rise') this.glints.sparkle(who.x, surfaceHeight(who.x, who.z) + who.y + 2.5, who.z, what === 'swap' ? 9 : 5);
    });
    // On a roof all of this happens up there.
    events.on('slam', ({ x, y, z }) => {
      const floor = surfaceHeight(x, z) + y;
      this.bursts.show(x, floor + 0.35, z, 1.7, false);
      this.rings.show(x, floor + 0.05, z, 6, 0.6);
      this.rings.show(x, floor + 0.07, z, 3.8, 0.42);
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; this.dust.puff(x + Math.cos(a) * 1.1, floor, z + Math.sin(a) * 1.1, 0.3, Math.cos(a) * 9, Math.sin(a) * 9, 3); }
    });
    events.on('land', ({ x, y, z, speed }) => {
      if (speed < 5) return;
      const floor = surfaceHeight(x, z) + Math.max(0, y);
      this.rings.show(x, floor + 0.05, z, 1.6, 0.32);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; this.dust.puff(x + Math.cos(a) * 0.5, floor, z + Math.sin(a) * 0.5, 0.17, Math.cos(a) * 4, Math.sin(a) * 4, 3); }
    });
    events.on('bounce', ({ x, z, strength }) => {
      const y = surfaceHeight(x, z) + 0.36;
      this.rings.show(x, y, z, 2.2 + 1.6 * strength, 0.45);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; this.dust.puff(x + Math.cos(a) * 1.3, y - 0.3, z + Math.sin(a) * 1.3, 0.15, Math.cos(a) * 3.5, Math.sin(a) * 3.5, 2); }
    });
    events.on('ball', ({ x, y, z, strength }) => {
      if (strength < 0.9) return; // only a real punch
      this.mirrored = !this.mirrored;
      this.bursts.show(x, y + 0.1, z, 1, this.mirrored);
    });
    events.on('splash', ({ x, y, z, size }) => {
      this.drops.splash(Math.round(5 + 19 * size * size), x, y, z, 0.45 + 0.55 * size);
      this.rings.show(x, y + 0.04, z, 0.9 + 1.7 * size, 0.4 + 0.25 * size);
    });
    events.on('jump', ({ x, y, z }) => { for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; this.dust.puff(x + Math.cos(a) * 0.35, surfaceHeight(x, z) + Math.max(0, y), z + Math.sin(a) * 0.35, 0.13, Math.cos(a) * 2.6, Math.sin(a) * 2.6, 2); } });
    events.on('step', ({ x, y, z }) => this.dust.puff(x, surfaceHeight(x, z) + Math.max(0, y), z, 0.1, 0, 0, 2));
    events.on('rebuild', ({ x, z, size }) => { for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; this.dust.puff(x + Math.cos(a) * size * 0.8, surfaceHeight(x, z), z + Math.sin(a) * size * 0.8, 0.16, Math.cos(a) * 2, Math.sin(a) * 2, 3); } });
    events.on('settle', ({ x, z, size }) => {
      const floor = surfaceHeight(x, z);
      this.rings.show(x, floor + 0.05, z, size * 2.6, 0.45);
      for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; this.dust.puff(x + Math.cos(a) * size, floor, z + Math.sin(a) * size, 0.3, Math.cos(a) * 5, Math.sin(a) * 5, 3); }
    });
    events.on('call', ({ x, y, z, big }) => { if (big) this.glints.sparkle(x, y, z, 9); });
    events.on('fountain', ({ x, y, z, seconds, lava = false }) => {
      this.fountains.push({ x, y, z, left: seconds, owed: 0, lava });
      if (!lava) this.drops.splash(seconds > 0.5 ? 24 : 8, x, y, z);
    });
  }

  /** The biggest thing that can happen. Confetti keeps shooting out of `who` for a while. */
  private celebrate(x: number, y: number, z: number, who: Vec3Like): void {
    const floor = surfaceHeight(x, z);
    this.bursts.show(x, floor + y + 1.6, z, 2.3, false);
    for (const [radius, time] of [[6.5, 0.7], [4.4, 0.55], [2.6, 0.4]] as const) this.rings.show(x, floor + 0.06, z, radius, time);
    this.glints.sparkle(x, floor + y + 2.2, z, 16);
    this.parties.push({ who, floor, age: 0, pops: 0 });
  }

  /** `dt` is real time. `moving` is false during hit stop. */
  update(dt: number, moving: boolean, fragments: FragmentPool): void {
    if (moving) fragments.forEachFlying((mesh, age) => {
      if (age < TRAIL_TIME) this.trails.feed(mesh, mesh.position, 0.075, 0.85);
      if (mesh.position.x < HEDGE_LINE) return;
      const { x, y, z } = mesh.position, under = y < WATER_LEVEL + 0.3 && isSea(x, z);
      if (!under) this.dipped.delete(mesh);
      else if (!this.dipped.has(mesh)) { this.dipped.add(mesh); this.events.emit('splash', { x, y: WATER_LEVEL, z, size: 0.45 }); }
    });
    for (let i = this.fountains.length - 1; i >= 0; i--) {
      const f = this.fountains[i]!;
      f.left -= dt;
      f.owed += dt * DROPS_PER_SECOND;
      // Sputters out towards the end instead of stopping dead.
      const strength = Math.min(1, 0.35 + f.left * 0.8);
      for (; f.owed >= 1; f.owed--) this.drops.spout(f.x, f.y, f.z, strength, f.lava);
      if (f.left <= 0) this.fountains.splice(i, 1);
    }
    for (let i = this.parties.length - 1; i >= 0; i--) {
      const p = this.parties[i]!, { x, y, z } = p.who;
      p.age += dt;
      for (; p.pops < POPS && p.age >= p.pops * POP_EVERY; p.pops++) {
        this.debris.throw(11, x, p.floor + y + 1.4, z, 0, 0, 1.15, p.floor, CONFETTI);
        if (p.pops % 2 === 0) continue;
        this.glints.sparkle(x, p.floor + y + 1.6, z, 9);
        this.bursts.show(x + (p.pops % 4 === 1 ? -1.3 : 1.3), p.floor + y + 2, z, 1, p.pops % 4 === 1);
      }
      if (p.pops >= POPS) this.parties.splice(i, 1);
    }
    for (const swarm of [this.bursts, this.rings, this.dust, this.debris, this.leaves, this.drops, this.glints]) swarm.update(dt);
    if (moving) this.trails.update(dt);
  }

  private quench(): void { for (let i = this.fountains.length - 1; i >= 0; i--) if (this.fountains[i]!.lava) this.fountains.splice(i, 1); }

  stopFountains(): void { this.fountains.length = this.parties.length = 0; }

  /** Shows one of everything, so the graphics card has seen it all before the first punch. */
  warm(visible: boolean): void { for (const part of [this.bursts, this.rings, this.dust, this.debris, this.leaves, this.drops, this.glints, this.trails]) part.warm(visible); }
}
