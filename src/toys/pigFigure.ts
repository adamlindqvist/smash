import type RAPIER_NS from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { palette as c } from '../config/palette';
import { tuning } from '../config/tuning';
import type { Emitter, GameEvents, Vec3Like } from '../core/events';
import { angleDelta, clamp, dampAngle } from '../core/math';
import { Spring } from '../core/spring';
import { collision, RAPIER } from '../physics/world';
import { castSimpleShadow, cylinder, decal, ellipse, roundedBox, Sculpt, sphere, taperedBox } from '../render/geometry';
import type { Materials } from '../render/materials';
import { groundHeight } from '../world/layout';
import { Shards } from './shards';

const t = tuning.piggy, STEP = tuning.physics.step, R = t.radius, TAU = Math.PI * 2;

/** A piggy bank looking along +z, with a coin stuck in its slot. */
function piggy(): THREE.BufferGeometry {
  const s = new Sculpt();
  s.put(sphere(0.8, 20), c.pig, { at: [0, 0.94, 0], scale: [1, 0.9, 1.14] });
  s.put(cylinder(0.33, 0.3, 0.06, 14), c.pigDark, { at: [0, 0.9, 0.98], rotate: [Math.PI / 2, 0, 0] });
  for (const k of [-1, 1]) {
    s.put(decal(ellipse(0.06, 0.1), 5), c.pigCrack, { at: [k * 0.12, 0.9, 1.135] });
    s.put(sphere(0.13, 9), c.white, { at: [k * 0.31, 1.25, 0.72] }).put(sphere(0.085, 8), c.ink, { at: [k * 0.3, 1.26, 0.79] });
    s.put(taperedBox([0.08, 0.07], [0.36, 0.14], 0.38, 0.03), c.pigDark, { at: [k * 0.47, 1.66, 0.34], rotate: [0.25, 0, k * -0.42] });
    for (const z of [-0.46, 0.46]) s.put(cylinder(0.2, 0.42, 0.05, 10, 0.23), c.pigDark, { at: [k * 0.42, 0.21, z] });
  }
  s.put(new THREE.TorusGeometry(0.13, 0.045, 5, 11, TAU * 0.85), c.pigDark, { at: [0, 1.1, -0.96], rotate: [0, Math.PI / 2, 0] });
  s.put(roundedBox(0.17, 0.07, 0.66, 0.03), c.pigCrack, { at: [0, 1.655, -0.1] });
  s.put(cylinder(0.3, 0.09, 0.025, 14), c.coin, { at: [0, 1.76, -0.1], rotate: [0, 0, Math.PI / 2] });
  return s.build();
}

let shape: THREE.BufferGeometry | null = null;

/**
 * The big piggy bank as it is seen and bumped into: it falls from the sky, hops, takes blows and goes to pieces. What makes it do so
 * is somebody else's business: `PiggyBank` for this player's own, and the friend's iPad for his.
 */
export class PigFigure {
  readonly mesh: THREE.Mesh;
  readonly position = { x: 0, y: 0, z: 0 };
  state: 'away' | 'falling' | 'waiting' = 'away';
  hits = 0;

  private readonly shards: Shards;
  private readonly collider: RAPIER_NS.Collider;
  private falling = 0;
  /** Seconds until somebody's fist gets there. */
  private poked = Infinity;
  private hopTime = 0;
  private hops = 0;
  private yaw = 0;
  private readonly squash = new Spring(420, 15);
  private readonly tilt = new Spring(260, 9);
  private readonly tiltDir = { x: 0, z: 1 };
  private readonly axis = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private readonly up = new THREE.Vector3(0, 1, 0);

  /** `remote` for one that belongs to a friend. */
  constructor(scene: THREE.Scene, world: RAPIER_NS.World, materials: Materials, private readonly events: Emitter, private readonly remote = false) {
    this.mesh = castSimpleShadow(new THREE.Mesh(shape ??= piggy(), materials.plastic));
    this.mesh.name = 'piggy';
    this.mesh.receiveShadow = true;
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.shards = new Shards(scene, materials);
    this.collider = world.createCollider(RAPIER.ColliderDesc.cylinder(t.height / 2, R).setCollisionGroups(collision.solid));
    this.collider.setEnabled(false);
  }

  /** Comes down from the sky, whole unless `hits` says something else. */
  drop(x: number, z: number, owner: Vec3Like, hits = 0): void {
    Object.assign(this.position, { x, z });
    this.state = 'falling';
    this.falling = t.fallTime;
    this.hits = hits;
    this.hopTime = this.hops = 0;
    this.poked = Infinity;
    this.yaw = this.facing(owner);
    this.collider.setEnabled(false);
    this.collider.setTranslation({ x, y: t.height / 2, z });
  }

  /** A blow that it withstands. Worse every time. */
  knock(dirX: number, dirZ: number): void {
    this.hits++;
    this.sway(dirX, dirZ, 5 + 2 * this.hits);
    this.squash.velocity -= 4 + 2 * this.hits;
    this.hopTime = 0;
    this.tell('hit', 1);
  }

  /** Somebody whose it is not hits it. It only sways and grunts. */
  poke(dirX: number, dirZ: number, after: number): void { Object.assign(this.tiltDir, { x: dirX, z: dirZ }); this.poked = after; }

  /** Goes to pieces. */
  smash(x: number, z: number, empty: boolean): void {
    Object.assign(this.position, { x, z });
    this.hide();
    this.shards.burst(x, z, groundHeight(x, z));
    this.tell('open', 1, empty);
  }

  /** It is gone at once. */
  hide(): void {
    this.state = 'away';
    this.collider.setEnabled(false);
  }

  /** Also what is left of the one before. */
  clear(): void { this.hide(); this.mesh.visible = false; this.shards.clear(); }

  /** One fixed step. `player` is the one on this iPad, whom it must not hold fast. */
  step({ x, y, z }: Vec3Like): void {
    const { position: p } = this;
    if (this.state === 'falling' && (this.falling -= STEP) <= 0) {
      this.state = 'waiting';
      this.squash.velocity = -7;
      this.tell('land', 0);
    }
    if (this.state !== 'waiting') return;
    if ((this.poked -= STEP) <= 0) {
      this.poked = Infinity;
      this.sway(this.tiltDir.x, this.tiltDir.z, 5);
      this.squash.velocity -= 3;
      this.hopTime = 0;
      this.tell('hop', 0);
    }
    // He may have run in under it. Then it is not solid until he is out again.
    if (!this.collider.isEnabled() && (Math.hypot(x - p.x, z - p.z) > R + tuning.player.radius + 0.05 || y > t.height)) this.collider.setEnabled(true);
  }

  /** `owner` is where the player it belongs to is drawn, and `others` may stand on its back as well. */
  render(dt: number, owner: Vec3Like, ...others: readonly { x: number; z: number }[]): void {
    const { mesh, position: p, tiltDir } = this;
    this.shards.update(dt);
    mesh.visible = this.state !== 'away';
    if (!mesh.visible) return;
    let height = 0;
    if (this.state === 'falling') height = t.fallHeight * (1 - (1 - clamp(this.falling / t.fallTime, 0, 1)) ** 2);
    else {
      const before = this.hopTime, loaded = [owner, ...others].some(({ x, z }) => Math.hypot(x - p.x, z - p.z) < R + 0.4);
      this.hopTime = loaded ? 0 : this.hopTime + dt;
      const now = this.hopTime % t.hopEvery, last = before % t.hopEvery, from = t.hopEvery - t.hopTime;
      if (now >= from) height = 4 * t.hopHeight * ((now - from) / t.hopTime) * (1 - (now - from) / t.hopTime);
      else if (last > from) {
        this.squash.velocity -= 3.5;
        if (++this.hops % 3 === 1) this.tell('hop', 0);
      }
      this.yaw = dampAngle(this.yaw, this.facing(owner), 5, dt);
    }
    const tall = clamp(1 + this.squash.update(0, dt), 0.6, 1.3), wide = 1 / Math.sqrt(tall), lean = clamp(this.tilt.update(0, dt), -0.5, 0.5);
    mesh.position.set(p.x, groundHeight(p.x, p.z) + height, p.z);
    mesh.scale.set(wide, tall, wide);
    mesh.quaternion.setFromAxisAngle(this.axis.set(tiltDir.z, 0, -tiltDir.x), lean).multiply(this.turn.setFromAxisAngle(this.up, this.yaw));
  }

  warm(visible: boolean): void { this.shards.warm(visible); this.mesh.visible = visible; this.mesh.frustumCulled = !visible; }

  private sway(x: number, z: number, strength: number): void { Object.assign(this.tiltDir, { x, z }); this.tilt.velocity += strength; }
  private tell(what: GameEvents['pig']['what'], y: number, empty = false): void { this.events.emit('pig', { x: this.position.x, y, z: this.position.z, what, empty, remote: this.remote }); }

  /** Towards him, but never so far round that its face cannot be seen. */
  private facing({ x, z }: { x: number; z: number }): number {
    const { yaw } = tuning.camera;
    return yaw + clamp(angleDelta(yaw, Math.atan2(x - this.position.x, z - this.position.z)), -1.1, 1.1);
  }
}
