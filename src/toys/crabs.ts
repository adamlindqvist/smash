import * as THREE from 'three';
import { palette as c } from '../config/palette';
import type { Emitter } from '../core/events';
import { clamp, damp, dampAngle } from '../core/math';
import type { Destructible } from '../destruction/destructible';
import { castSimpleShadow, cylinder, nub, roundedBox, Sculpt, sphere } from '../render/geometry';
import type { Materials } from '../render/materials';
import { groundHeight, HEDGE_LINE, seaDistance } from '../world/layout';

/** Closer than `SHY` they run, closer than `HIDE` they dig themselves down. */
const SHY = 3.4, HIDE = 1.5, SIZE = 0.85;

/** A crab looking along +z. It runs along x, sideways, as crabs do. */
function crab(): THREE.BufferGeometry {
  const s = new Sculpt();
  s.put(roundedBox(0.56, 0.22, 0.4, 0.08), c.crab, { at: [0, 0.24, 0] }).put(cylinder(0.09, 0.07, 0.02, 8), c.crab, { at: [0, 0.38, -0.04] });
  for (const side of [-1, 1]) {
    s.put(cylinder(0.025, 0.14, 0.005, 6), c.crab, { at: [side * 0.12, 0.4, 0.14] }).put(sphere(0.075, 9), c.white, { at: [side * 0.12, 0.49, 0.14] }).put(sphere(0.04, 7), c.ink, { at: [side * 0.12, 0.5, 0.2] });
    s.put(roundedBox(0.2, 0.17, 0.24, 0.06), c.crabClaw, { at: [side * 0.38, 0.3, 0.3], rotate: [0, side * -0.4, side * 0.3] });
    for (const z of [-0.14, 0, 0.13]) s.put(nub(0.24, 0.08, 0.07), c.crabClaw, { at: [side * 0.36, 0.1, z], rotate: [0, 0, side * -0.5] });
  }
  return s.build();
}

interface Crab { x: number; z: number; homeX: number; homeZ: number; goalX: number; goalZ: number; wait: number; heading: number; hidden: number; hideFor: number; hop: number; hopSpeed: number; pace: number }

/** Small, shy company on the beach. They only exist to be looked at and run after: nothing can harm them. */
export class Crabs {
  readonly mesh: THREE.InstancedMesh;
  private readonly crabs: Crab[];
  private readonly nearby: readonly Destructible[];
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly at = new THREE.Vector3();
  private readonly size = new THREE.Vector3();
  private time = 0;

  constructor(scene: THREE.Scene, materials: Materials, events: Emitter, objects: readonly Destructible[], homes: readonly { x: number; z: number }[]) {
    this.nearby = objects.filter((o) => o.spot.x > HEDGE_LINE);
    this.mesh = castSimpleShadow(new THREE.InstancedMesh(crab(), materials.plasticSwarm, homes.length));
    this.mesh.receiveShadow = true;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(HEDGE_LINE + 7.5, 0, 0), HEDGE_LINE + 1); // the whole beach
    for (let i = 0; i < homes.length; i++) this.mesh.setColorAt(i, new THREE.Color(0xffffff)); // like everything else drawn with this material
    this.mesh.customDepthMaterial = new THREE.MeshDepthMaterial(); // its own, for the same reason that it has its own plastic
    scene.add(this.mesh);
    this.crabs = homes.map(({ x, z }, i) => ({ x, z, homeX: x, homeZ: z, goalX: x, goalZ: z, wait: 1 + i, heading: -0.4, hidden: 0, hideFor: 0, hop: 0, hopSpeed: 0, pace: 0 }));
    // The ground shakes, and they all jump.
    events.on('slam', ({ x, z }) => { for (const k of this.crabs) { const d = Math.hypot(k.x - x, k.z - z); if (d < 10) k.hopSpeed = 5.5 - d * 0.3; } });
  }

  get places(): readonly { x: number; z: number; hidden: number }[] { return this.crabs; }

  update(dt: number, player: { x: number; z: number }, friends: readonly { x: number; z: number }[] = []): void {
    this.mesh.visible = player.x > HEDGE_LINE - 12;
    if (!this.mesh.visible) return;
    this.time += dt;
    this.crabs.forEach((k, i) => {
      let scary = player;
      for (const f of friends) if (Math.hypot(k.x - f.x, k.z - f.z) < Math.hypot(k.x - scary.x, k.z - scary.z)) scary = f;
      const dx = k.x - scary.x, dz = k.z - scary.z, d = Math.hypot(dx, dz) || 0.1;
      if (d < HIDE) k.hideFor = 1.6;
      else if (k.hideFor > 0 && d > SHY) k.hideFor -= dt;
      k.hidden = damp(k.hidden, k.hideFor > 0 ? 1 : 0, k.hideFor > 0 ? 16 : 5, dt);
      this.think(k, dx / d, dz / d, d, dt);
      this.walk(k, d < SHY ? 4.6 : 1.7, dt);

      k.hopSpeed -= 22 * dt;
      k.hop = Math.max(0, k.hop + k.hopSpeed * dt);
      if (k.hop === 0) k.hopSpeed = Math.max(0, k.hopSpeed);
      const scuttle = Math.min(1, k.pace / 2), wiggle = Math.sin(this.time * 34 + i) * scuttle, breath = Math.sin(this.time * 2.2 + i * 2) * 0.04;
      this.at.set(k.x, groundHeight(k.x, k.z) + k.hop + Math.abs(wiggle) * 0.05 - k.hidden * 0.4 * SIZE, k.z);
      // Buried, only the eyes stick out.
      this.size.set(SIZE * (1 - breath), SIZE * (1 + breath), SIZE * (1 - breath));
      this.mesh.setMatrixAt(i, this.m.compose(this.at, this.q.setFromEuler(this.e.set(0, k.heading, wiggle * 0.12)), this.size));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  private think(k: Crab, awayX: number, awayZ: number, d: number, dt: number): void {
    k.wait -= dt;
    if (d < SHY) {
      // Away from him, and a little to the side, so that a chase does not end in a corner.
      const bend = k.homeZ > k.z ? 0.7 : -0.7;
      k.goalX = k.x + (awayX - awayZ * bend) * 2;
      k.goalZ = k.z + (awayZ + awayX * bend) * 2;
      k.wait = 0.8;
    } else if (k.wait < 0) {
      k.goalX = k.homeX + (Math.random() - 0.5) * 4;
      k.goalZ = k.homeZ + (Math.random() - 0.5) * 4;
      k.wait = 1.5 + Math.random() * 3.5;
    }
  }

  private walk(k: Crab, speed: number, dt: number): void {
    const dx = k.goalX - k.x, dz = k.goalZ - k.z, d = Math.hypot(dx, dz), moving = d > 0.08 && k.hidden < 0.3;
    k.pace = damp(k.pace, moving ? speed : 0, 12, dt);
    if (moving) {
      const step = Math.min(d, k.pace * dt);
      k.x += (dx / d) * step;
      k.z += (dz / d) * step;
      // Faces across its path, on the side where the camera is.
      const along = Math.atan2(dx, dz), left = along + Math.PI / 2, right = along - Math.PI / 2;
      k.heading = dampAngle(k.heading, Math.cos(left + 0.46) > Math.cos(right + 0.46) ? left : right, 10, dt);
    }
    for (const object of this.nearby) {
      if (!object.canBeHit) continue;
      const { spot, radius } = object, ox = k.x - spot.x, oz = k.z - spot.z;
      if (ox * ox + oz * oz > (radius + 0.4) ** 2) continue;
      const p = object.nearestPoint(k.x, k.z);
      if (p.distance > 0.4) continue;
      // Out along the shortest way, or straight away from the middle when something was rebuilt on top of it.
      const l = p.distance > 0.01 ? p.distance : Math.hypot(ox, oz) || 1, ux = (p.distance > 0.01 ? k.x - p.x : ox) / l, uz = (p.distance > 0.01 ? k.z - p.z : oz) / l, out = Math.min(0.4 - p.distance, 6 * dt);
      k.x += ux * out;
      k.z += uz * out;
    }
    k.z = clamp(k.z, -HEDGE_LINE + 1.2, HEDGE_LINE - 1.2);
    k.x = clamp(k.x, HEDGE_LINE + 1, k.x - Math.max(0, seaDistance(k.x, k.z) - 0.6));
  }
}
