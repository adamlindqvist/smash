import type RAPIER_NS from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { tuning } from '../config/tuning';
import type { Emitter } from '../core/events';
import { collision, RAPIER } from '../physics/world';

const t = tuning.fragments, STEP = tuning.physics.step;
const LIE_DOWN = { x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }; // cylinders stand along y, wheels turn around z
const UPRIGHT = { x: 0, y: 0, z: 0, w: 1 };

interface Fragment {
  body: RAPIER_NS.RigidBody;
  collider: RAPIER_NS.Collider;
  mesh: THREE.Object3D | null;
  age: number;
  lifetime: number;
  scale: number;
  kickedAt: number;
  speed: number;
  owner: object | null;
  generation: number;
  readonly from: THREE.Vector3;
  readonly to: THREE.Vector3;
  readonly fromTurn: THREE.Quaternion;
  readonly toTurn: THREE.Quaternion;
}

export interface Launch {
  velocity: THREE.Vector3;
  spin: THREE.Vector3;
  lifetime: number;
  shape: 'box' | 'wheel';
  /** What it came off, which it cannot damage. */
  owner: object | null;
  /** 1 when set loose by Buster himself, 2 by a piece of that, and so on. */
  generation: number;
}

interface Kicker { readonly position: { x: number; y: number; z: number }; readonly velocity: { x: number; z: number } }

/** A flying piece as seen by whatever it might hit. */
export interface Projectile {
  x: number; y: number; z: number; vx: number; vz: number; speed: number;
  owner: object | null;
  generation: number;
  /** Call when it has done its damage; it will do no more. */
  spend(): void;
}

const size = new THREE.Vector3(), centre = new THREE.Vector3();

/**
 * Loose pieces. All rigid bodies are created once and reused for ever; when they run out the oldest
 * piece makes room, so no amount of smashing can grow the physics world.
 */
export class FragmentPool {
  private readonly items: Fragment[] = [];
  /** So many may lie around at once. Each of them is simulated, and drawn by itself. */
  limit = Infinity;

  constructor(world: RAPIER_NS.World, private readonly events: Emitter, capacity = t.capacity) {
    for (let i = 0; i < capacity; i++) {
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setEnabled(false).setLinearDamping(0.12).setAngularDamping(0.5));
      const collider = world.createCollider(
        RAPIER.ColliderDesc.cuboid(0.1, 0.1, 0.1).setDensity(1).setFriction(0.55).setRestitution(0.38).setCollisionGroups(collision.fragment), body,
      );
      this.items.push({
        body, collider, mesh: null, age: 0, lifetime: 0, scale: 1, kickedAt: -1, speed: 0, owner: null, generation: 1,
        from: new THREE.Vector3(), to: new THREE.Vector3(), fromTurn: new THREE.Quaternion(), toTurn: new THREE.Quaternion(),
      });
    }
  }

  get activeCount(): number { return this.items.reduce((n, f) => n + (f.mesh ? 1 : 0), 0); }

  /** Lets physics take over a mesh, from where it is in the world right now. The mesh must sit directly in the scene. */
  launch(mesh: THREE.Mesh, { velocity, spin, lifetime, shape, owner, generation }: Launch): void {
    const f = this.take();
    const box = (mesh.geometry.boundingBox ?? (mesh.geometry.computeBoundingBox(), mesh.geometry.boundingBox))!;
    box.getSize(size).multiplyScalar(0.46 * mesh.scale.x);
    box.getCenter(centre).multiplyScalar(mesh.scale.x);
    if (shape === 'wheel') {
      f.collider.setShape(new RAPIER.Cylinder(size.z, size.x));
      f.collider.setRotationWrtParent(LIE_DOWN);
    } else {
      f.collider.setShape(new RAPIER.Cuboid(Math.max(size.x, 0.05), Math.max(size.y, 0.05), Math.max(size.z, 0.05)));
      f.collider.setRotationWrtParent(UPRIGHT);
    }
    f.collider.setTranslationWrtParent(centre);
    f.body.setEnabled(true);
    f.body.setTranslation(mesh.position, true);
    f.body.setRotation(mesh.quaternion, true);
    f.body.setLinvel(velocity.clampLength(0, t.maxSpeed), true);
    f.body.setAngvel(spin, true);
    f.mesh = mesh;
    f.age = 0;
    f.kickedAt = -1;
    f.speed = velocity.length();
    f.lifetime = lifetime;
    f.owner = owner;
    f.generation = generation;
    f.scale = mesh.scale.x;
    f.from.copy(mesh.position); f.to.copy(mesh.position);
    f.fromTurn.copy(mesh.quaternion); f.toTurn.copy(mesh.quaternion);
    mesh.visible = true;
    this.makeRoom();
  }

  /** When there are more than `limit`, the oldest shrink away ahead of time. */
  private makeRoom(): void {
    const live = this.items.filter((f) => f.mesh && f.age < f.lifetime);
    if (live.length <= this.limit) return;
    live.sort((a, b) => b.age - a.age);
    for (const f of live.slice(0, live.length - this.limit)) f.lifetime = f.age;
  }

  /** Takes a mesh back early, for example because its owner is being rebuilt. */
  reclaim(mesh: THREE.Object3D): void {
    const f = this.items.find((i) => i.mesh === mesh);
    if (f) this.release(f);
  }

  clear(): void { for (const f of this.items) if (f.mesh) this.release(f); }

  /** After every physics step. Players kick away whatever they run into. */
  step(...players: Kicker[]): void {
    for (const f of this.items) {
      if (!f.mesh) continue;
      f.age += STEP;
      f.from.copy(f.to);
      f.fromTurn.copy(f.toTurn);
      if (f.age >= f.lifetime) {
        if (f.body.isEnabled()) f.body.setEnabled(false); // it only shrinks from here on
        if (f.age >= f.lifetime + t.shrinkTime) this.release(f);
        continue;
      }
      const p = f.body.translation(), r = f.body.rotation(), v = f.body.linvel();
      f.to.set(p.x, p.y, p.z);
      f.toTurn.set(r.x, r.y, r.z, r.w);

      const now = Math.hypot(v.x, v.y, v.z);
      if (f.speed - now > 2.2) this.events.emit('clack', { speed: f.speed - now });
      f.speed = now;

      if (f.age - f.kickedAt < 0.3 || f.age < 0.25) continue;
      for (const player of players) this.kick(f, p, player);
    }
  }

  private kick(f: Fragment, p: { x: number; y: number; z: number }, { position: at, velocity: v }: Kicker): void {
    const speed = Math.hypot(v.x, v.z), dx = p.x - at.x, dz = p.z - at.z, d = Math.hypot(dx, dz) || 1;
    if (speed < 1 || d > 0.95 || p.y > at.y + 1.9 || dx * v.x + dz * v.z < 0) return;
    f.kickedAt = f.age;
    const push = speed + t.kick;
    f.body.setLinvel({ x: (dx / d) * push * 0.6 + (v.x / speed) * push * 0.6, y: 2.6, z: (dz / d) * push * 0.6 + (v.z / speed) * push * 0.6 }, true);
    f.body.setAngvel({ x: dz * 9, y: 3, z: -dx * 9 }, true);
    f.speed = push;
    this.events.emit('clack', { speed: 4 });
  }

  /** Every piece still flying fast enough to break something, for chain reactions. */
  forEachDangerous(minSpeed: number, maxGeneration: number, visit: (piece: Projectile) => void): void {
    for (const f of this.items) {
      if (!f.mesh || !f.body.isEnabled() || f.speed < minSpeed || f.generation > maxGeneration || f.age < 0.08) continue;
      const v = f.body.linvel();
      visit({ x: f.to.x, y: f.to.y, z: f.to.z, vx: v.x, vz: v.z, speed: f.speed, owner: f.owner, generation: f.generation, spend: () => { f.generation = Infinity; } });
    }
  }

  /** Throws everything lying around outwards from a point. */
  blast(x: number, z: number, radius: number, strength: number): void {
    for (const f of this.items) {
      if (!f.mesh || !f.body.isEnabled()) continue;
      const dx = f.to.x - x, dz = f.to.z - z, d = Math.hypot(dx, dz) || 0.1;
      if (d > radius) continue;
      const k = strength * (1.15 - d / radius);
      f.body.setLinvel({ x: (dx / d) * k, y: 3 + k * 0.7, z: (dz / d) * k }, true);
      f.body.setAngvel({ x: dz * 4, y: 3, z: -dx * 4 }, true);
      f.speed = k;
    }
  }

  /** Places the meshes between the last two physics steps. */
  render(alpha: number): void {
    for (const { mesh, from, to, fromTurn, toTurn, age, lifetime, scale } of this.items) {
      if (!mesh) continue;
      mesh.position.lerpVectors(from, to, alpha);
      mesh.quaternion.slerpQuaternions(fromTurn, toTurn, alpha);
      const left = 1 - Math.max(0, age - lifetime) / t.shrinkTime;
      mesh.scale.setScalar(scale * Math.max(0.001, left * left * (3 - 2 * left)));
    }
  }

  /** The fastest pieces, for the motion trails. */
  forEachFlying(visit: (mesh: THREE.Object3D, age: number) => void): void {
    for (const f of this.items) if (f.mesh && f.body.isEnabled()) visit(f.mesh, f.age);
  }

  private take(): Fragment {
    let oldest = this.items[0]!;
    for (const f of this.items) {
      if (!f.mesh) return f;
      if (f.age > oldest.age) oldest = f;
    }
    this.release(oldest);
    return oldest;
  }

  private release(f: Fragment): void {
    f.body.setEnabled(false);
    f.mesh!.visible = false;
    f.mesh!.scale.setScalar(f.scale);
    f.mesh = null;
  }
}
