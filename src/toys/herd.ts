import * as THREE from 'three';
import { palette as c } from '../config/palette';
import type { Emitter } from '../core/events';
import { clamp, damp, dampAngle } from '../core/math';
import type { Destructible } from '../destruction/destructible';
import { block, castSimpleShadow, cylinder, lock, nub, Sculpt, sphere } from '../render/geometry';
import type { Materials } from '../render/materials';
import { DINO_LINE, groundHeight, HEDGE_LINE, longneck } from '../world/layout';

/** Skin, belly and spikes. The colour of the skin is also that of the spots on the egg it came out of. */
const COATS = [[c.orange, 0xffdf9e, c.carRed], [c.purple, 0xe3cbff, c.yellow], [c.teal, 0xbdf0e4, c.pink]] as const;
/** How near somebody must come before they get curious, and how far from home they then go. */
const CURIOUS = 7, LEASH = 9;
/** Around him, when they have caught up with him. */
const NEAR = 2.1, ROOM = 0.45;
/** Farther than this from the middle of the picture they cannot be seen. */
const IN_VIEW = 16;

/** A small dinosaur looking along +z. */
function small([skin, belly, spikes]: readonly [number, number, number]): THREE.BufferGeometry {
  const s = new Sculpt(), ball = (r: number, sides: number, shadow = 0) => { const g = sphere(r, sides); g.userData = { shadow: shadow ? sphere(r, shadow) : null }; return g; };
  const tail = (rings: number, sides: number) => lock([[0, 0.7, -0.3], [0, 0.45, -0.75], [0, 0.4, -1.15], [0, 0.58, -1.45]], 0.28, (t) => 1 - t * 0.9, rings, sides);
  const thin = tail(6, 7);
  thin.userData = { shadow: tail(4, 3) };
  s.put(ball(0.42, 11, 6), skin, { at: [0, 0.72, 0], scale: [0.95, 1.08, 1.15] }).put(ball(0.32, 8), belly, { at: [0, 0.66, 0.24] });
  s.put(ball(0.38, 11, 6), skin, { at: [0, 1.36, 0.3] }).put(block(0.46, 0.28, 0.42, 0.1), skin, { at: [0, 1.26, 0.64] });
  s.put(thin, skin);
  for (const side of [-1, 1]) {
    s.put(ball(0.17, 9), c.white, { at: [side * 0.19, 1.52, 0.5] }).put(ball(0.1, 7), c.ink, { at: [side * 0.2, 1.53, 0.6] });
    s.put(cylinder(0.14, 0.4, 0.04, 7), skin, { at: [side * 0.22, 0.2, 0] }).put(nub(0.26, 0.13, 0.4), skin, { at: [side * 0.22, 0.065, 0.09] }).put(nub(0.1, 0.26, 0.1), skin, { at: [side * 0.3, 0.84, 0.4], rotate: [-0.9, 0, 0] });
  }
  for (const [y, z, r] of [[1.72, 0.12, 0.15], [1.4, -0.08, 0.17], [1.02, -0.36, 0.18], [0.68, -0.72, 0.15]] as const) s.put(cylinder(0.02, r * 2, 0.01, 5, r), spikes, { at: [0, y, z], rotate: [-0.5 - (1.72 - y) * 0.4, 0, 0] });
  return s.build();
}

interface Dino {
  coat: number; x: number; z: number; homeX: number; homeZ: number; goalX: number; goalZ: number;
  /** Came out of this egg, and is gone again when it is whole. */
  egg: Destructible | null; out: boolean; size: number; grown: number;
  wait: number; fright: number; heading: number; pace: number;
  /** How far into its waddle it is. Added up bit by bit: worked out from the time and the pace, it would leap to and fro whenever the pace changes. */
  stride: number; hop: number; hopSpeed: number; silence: number;
}
interface Place { x: number; z: number }

/**
 * The small dinosaurs. They are curious and run after anybody who passes, and a new one hatches from every egg that is smashed
 * and takes whoever is near for its mother. Like the crabs they live on each iPad by themselves, and nothing can harm them.
 */
export class Herd {
  readonly meshes: THREE.InstancedMesh[];
  private readonly dinos: Dino[] = [];
  private readonly nearby: readonly Destructible[];
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly at = new THREE.Vector3();
  private readonly scale = new THREE.Vector3();
  private time = 0;

  constructor(scene: THREE.Scene, materials: Materials, private readonly events: Emitter, objects: readonly Destructible[], homes: readonly Place[], private readonly springs: readonly Place[]) {
    this.nearby = objects.filter((o) => o.spot.z > HEDGE_LINE && !o.isFragile);
    const count = (coat: number) => this.dinos.filter((k) => k.coat === coat).length;
    const add = ({ x, z }: Place, coat: number, egg: Destructible | null, grown: number) => this.dinos.push({
      coat, x, z, homeX: x, homeZ: z, goalX: x, goalZ: z, egg, out: !egg, size: egg ? 0 : 1, grown, wait: 1 + this.dinos.length * 0.7, fright: 0, heading: -0.4, pace: 0, stride: this.dinos.length, hop: 0, hopSpeed: 0, silence: 0,
    });
    homes.forEach((home, i) => add(home, i % COATS.length, null, 0.78 + (i % 3) * 0.06));
    for (const egg of this.nearby) if (egg.def.kind === 'egg') add(egg.spot, Math.max(0, COATS.findIndex(([skin]) => egg.def.bits.includes(skin))), egg, 0.62);
    this.meshes = COATS.map((coat, i) => {
      const mesh = castSimpleShadow(new THREE.InstancedMesh(small(coat), materials.plasticSwarm, Math.max(1, count(i))));
      mesh.receiveShadow = true;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, (HEDGE_LINE + DINO_LINE) / 2), HEDGE_LINE + 6); // all of their land
      for (let k = 0; k < mesh.count; k++) mesh.setColorAt(k, new THREE.Color(0xffffff)); // like everything else drawn with this material
      mesh.customDepthMaterial = new THREE.MeshDepthMaterial(); // its own, for the same reason that the crabs have one
      scene.add(mesh);
      return mesh;
    });
    events.on('slam', ({ x, z }) => { for (const k of this.dinos) { const d = Math.hypot(k.x - x, k.z - z); if (d < 10) { k.hopSpeed = 6 - d * 0.3; k.fright = 1.1; } } });
  }

  get places(): readonly { x: number; z: number; out: boolean }[] { return this.dinos; }

  /** `people` are those that they can see: not whoever sits hidden. */
  update(dt: number, focus: Place, people: readonly Place[]): void {
    for (const mesh of this.meshes) { mesh.count = 0; mesh.visible = false; }
    if (focus.z < HEDGE_LINE - 12) return;
    this.time += dt;
    this.dinos.forEach((k, i) => {
      if (k.egg) this.hatch(k, k.egg);
      k.size = damp(k.size, k.out ? 1 : 0, k.out ? 7 : 12, dt);
      if (!k.out && k.size < 0.01) return;
      const speed = this.think(k, i, people, dt);
      this.walk(k, speed, dt);
      k.stride += (11 + k.pace) * dt;
      k.hopSpeed -= 22 * dt;
      k.hop = Math.max(0, k.hop + k.hopSpeed * dt);
      if (k.hop === 0) k.hopSpeed = Math.max(0, k.hopSpeed);
      if (Math.hypot(k.x - focus.x, k.z - focus.z) > IN_VIEW) return;
      const mesh = this.meshes[k.coat]!, pace = Math.min(1, k.pace / 2.5), waddle = Math.sin(k.stride) * pace, breath = Math.sin(this.time * 2.4 + i * 2) * 0.03, size = k.size * k.grown;
      this.at.set(k.x, groundHeight(k.x, k.z) + 0.05 + k.hop + Math.abs(waddle) * 0.1, k.z);
      this.scale.set(size * (1 - breath), size * (1 + breath), size * (1 - breath));
      mesh.setMatrixAt(mesh.count++, this.m.compose(this.at, this.q.setFromEuler(this.e.set(0, k.heading, waddle * 0.16)), this.scale));
    });
    for (const mesh of this.meshes) if (mesh.count > 0) { mesh.visible = true; mesh.instanceMatrix.needsUpdate = true; }
  }

  /** Out as soon as its egg is smashed, whoever did it, and away when the egg comes back. */
  private hatch(k: Dino, egg: Destructible): void {
    const open = egg.state === 'gone';
    if (open === k.out) return;
    k.out = open;
    if (!open) return;
    k.x = k.goalX = egg.spot.x; k.z = k.goalZ = egg.spot.z;
    k.size = 0.25; k.hop = 0.5; k.hopSpeed = 7.5; k.wait = 0.9; k.fright = k.pace = k.silence = 0;
    this.say(k);
  }

  private say(k: Dino): void {
    if (k.silence > 0) return;
    k.silence = 2.5 + Math.random() * 3;
    this.events.emit('call', { x: k.x, y: 1, z: k.z, big: false });
  }

  /** Decides where it is going, and returns how fast. */
  private think(k: Dino, i: number, people: readonly Place[], dt: number): number {
    k.wait -= dt;
    k.silence -= dt;
    k.fright = Math.max(0, k.fright - dt);
    let who: Place | null = null, d = Infinity;
    for (const p of people) { const far = Math.hypot(p.x - k.x, p.z - k.z); if (p.z > HEDGE_LINE + 0.5 && far < d) { who = p; d = far; } }
    if (who && k.fright > 0) {
      const away = d || 1;
      k.goalX = k.x + ((k.x - who.x) / away) * 2;
      k.goalZ = k.z + ((k.z - who.z) / away) * 2;
      k.wait = 0.3;
      return 5;
    }
    const follows = who && (k.egg ? d < 16 && k.wait < 0 : d < CURIOUS && Math.hypot(who.x - k.homeX, who.z - k.homeZ) < LEASH);
    if (who && follows) {
      // Each has its own side of him, so that they do not all want to be in the same place.
      const a = i * 2.4, gap = d - NEAR;
      k.goalX = who.x + Math.cos(a) * NEAR;
      k.goalZ = who.z + Math.sin(a) * NEAR;
      if (gap < 0.6 && k.hop === 0 && Math.random() < dt * 0.5) { k.hopSpeed = 4.2; this.say(k); }
      return clamp(1.4 + Math.max(0, gap) * 1.7, 1.4, 6.3);
    }
    if (k.wait < 0) {
      k.goalX = k.homeX + (Math.random() - 0.5) * 5;
      k.goalZ = k.homeZ + (Math.random() - 0.5) * 5;
      k.wait = 1.8 + Math.random() * 3.5;
    }
    return 1.5;
  }

  private walk(k: Dino, speed: number, dt: number): void {
    const dx = k.goalX - k.x, dz = k.goalZ - k.z, d = Math.hypot(dx, dz), moving = d > 0.25;
    k.pace = damp(k.pace, moving ? speed : 0, 9, dt);
    if (moving) {
      const step = Math.min(d, k.pace * dt);
      k.x += (dx / d) * step;
      k.z += (dz / d) * step;
      k.heading = dampAngle(k.heading, Math.atan2(dx, dz), 9, dt);
    }
    for (const object of this.nearby) {
      if (!object.canBeHit) continue;
      const { spot, radius } = object, ox = k.x - spot.x, oz = k.z - spot.z;
      if (ox * ox + oz * oz > (radius + ROOM) ** 2) continue;
      const p = object.nearestPoint(k.x, k.z);
      if (p.distance > ROOM) continue;
      // Out along the shortest way, or straight away from the middle when something was rebuilt on top of it.
      const l = p.distance > 0.01 ? p.distance : Math.hypot(ox, oz) || 1, out = Math.min(ROOM - p.distance, 8 * dt);
      k.x += ((p.distance > 0.01 ? k.x - p.x : ox) / l) * out;
      k.z += ((p.distance > 0.01 ? k.z - p.z : oz) / l) * out;
    }
    const keepOff = (x: number, z: number, r: number) => { const ox = k.x - x, oz = k.z - z, l = Math.hypot(ox, oz) || 1; if (l < r) { const out = Math.min(r - l, 8 * dt); k.x += (ox / l) * out; k.z += (oz / l) * out; } };
    for (const { x, z } of this.springs) if (z > HEDGE_LINE) keepOff(x, z, 1.9);
    keepOff(longneck.x, longneck.z, longneck.halfX + ROOM);
    for (const other of this.dinos) if (other !== k && other.out) keepOff(other.x, other.z, 0.85);
    k.x = clamp(k.x, -HEDGE_LINE + 1.2, HEDGE_LINE - 1.2);
    k.z = clamp(k.z, HEDGE_LINE + 1.2, DINO_LINE - 1.2);
  }
}
