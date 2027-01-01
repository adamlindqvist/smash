import type RAPIER_NS from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { palette as c } from '../config/palette';
import type { HatName } from '../config/savings';
import { tuning } from '../config/tuning';
import type { Emitter, Vec3Like } from '../core/events';
import { angleDelta, clamp, dampAngle } from '../core/math';
import { Spring } from '../core/spring';
import type { Destructible, Hit } from '../destruction/destructible';
import { collision, RAPIER } from '../physics/world';
import type { Target } from '../player/targeting';
import { castSimpleShadow, cylinder, decal, ellipse, roundedBox, Sculpt, sphere, taperedBox } from '../render/geometry';
import type { Materials } from '../render/materials';
import { groundHeight, isSea } from '../world/layout';

const t = tuning.piggy, STEP = tuning.physics.step, R = t.radius, TAU = Math.PI * 2;
/** Steepness of the line of sight: what is higher than this far along the ground towards the camera hides what is behind it. */
const SLOPE = Math.tan(tuning.camera.pitch), TO_CAMERA = { x: Math.sin(tuning.camera.yaw), z: Math.cos(tuning.camera.yaw) };

/** A piggy bank looking along +z, with a coin stuck in its slot, and more cracks for every blow it has taken. */
function piggy(cracks: number): THREE.BufferGeometry {
  const s = new Sculpt();
  s.put(sphere(0.8, 24), c.pig, { at: [0, 0.94, 0], scale: [1, 0.9, 1.14] });
  s.put(cylinder(0.33, 0.3, 0.06, 18), c.pigDark, { at: [0, 0.9, 0.98], rotate: [Math.PI / 2, 0, 0] });
  for (const k of [-1, 1]) {
    s.put(decal(ellipse(0.06, 0.1), 10), c.pigCrack, { at: [k * 0.12, 0.9, 1.135] });
    s.put(sphere(0.13, 12), c.white, { at: [k * 0.31, 1.25, 0.72] }).put(sphere(0.085, 10), c.ink, { at: [k * 0.3, 1.26, 0.79] });
    s.put(taperedBox([0.08, 0.07], [0.36, 0.14], 0.38, 0.03), c.pigDark, { at: [k * 0.47, 1.66, 0.34], rotate: [0.25, 0, k * -0.42] });
    for (const z of [-0.46, 0.46]) s.put(cylinder(0.2, 0.42, 0.05, 14, 0.23), c.pigDark, { at: [k * 0.42, 0.21, z] });
  }
  s.put(new THREE.TorusGeometry(0.13, 0.045, 7, 16, TAU * 0.85), c.pigDark, { at: [0, 1.1, -0.96], rotate: [0, Math.PI / 2, 0] });
  s.put(roundedBox(0.17, 0.07, 0.66, 0.03), c.pigCrack, { at: [0, 1.655, -0.1] });
  s.put(cylinder(0.3, 0.09, 0.025, 18), c.coin, { at: [0, 1.76, -0.1], rotate: [0, 0, Math.PI / 2] });
  // Zigzag over the back and down the sides, each piece lying flat against the round body.
  const crack = (points: readonly (readonly [around: number, up: number])[]) => points.slice(1).forEach(([a1, u1], i) => {
    const [a0, u0] = points[i]!, on = (a: number, u: number) => new THREE.Vector3(Math.cos(u) * Math.sin(a) * 0.8, 0.94 + Math.sin(u) * 0.72, Math.cos(u) * Math.cos(a) * 0.912);
    const from = on(a0, u0), to = on(a1, u1), middle = on((a0 + a1) / 2, (u0 + u1) / 2), along = to.clone().sub(from), out = middle.clone().setY(middle.y - 0.94).normalize();
    const side = new THREE.Vector3().crossVectors(out, along).normalize(), up = new THREE.Vector3().crossVectors(along, side).normalize();
    s.put(roundedBox(0.09, 0.06, along.length() + 0.06, 0.02), c.pigCrack, { at: [middle.x, middle.y, middle.z], quaternion: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, up, along.normalize())) });
  });
  if (cracks > 0) for (const k of [-1, 1]) { crack([[k * 0.75, 0.95], [k * 1.05, 0.62], [k * 0.85, 0.36], [k * 1.2, 0.08]]); crack([[k * 1.05, 0.62], [k * 1.4, 0.55]]); }
  if (cracks > 1) for (const k of [-1, 1]) { crack([[k * 1.2, 0.08], [k * 0.95, -0.2], [k * 1.3, -0.45]]); crack([[k * 2.2, 0.95], [k * 1.85, 0.6], [k * 2.15, 0.3], [k * 1.8, 0]]); crack([[k * 1.4, 0.55], [k * 1.85, 0.6]]); crack([[k * 0.35, 0.95], [k * 0.2, 0.7], [k * 0.42, 0.52]]); }
  return s.build();
}

/** The savings on this iPad. */
export interface Bank { isFull(): boolean; open(): HatName | null }
interface Player { readonly position: Vec3Like; readonly heading: number; readonly grounded: boolean }

/**
 * When the piggy bank in the corner of the screen is full, a big one comes down beside Buster, wherever he is, and hops until he smashes it.
 * If he runs off it comes after him. It belongs to this player alone and is no part of the town, so the other iPads need not agree on it.
 */
export class PiggyBank implements Target {
  readonly mesh: THREE.Mesh;
  /** How it looks after none, one and two blows. */
  readonly shapes: readonly THREE.BufferGeometry[];
  state: 'away' | 'falling' | 'waiting' = 'away';
  hits = 0;
  readonly position = { x: 0, y: 0, z: 0 };
  /** It was smashed here, and this was in it. */
  onOpened: ((hat: HatName | null, at: Vec3Like) => void) | null = null;

  private readonly collider: RAPIER_NS.Collider;
  /** Seconds until it comes, or since it began to fall. */
  private timer: number = t.comesAfter;
  private left = 0;
  private hopTime = 0;
  private hops = 0;
  private size = 0;
  private yaw = 0;
  private readonly squash = new Spring(420, 15);
  private readonly tilt = new Spring(260, 9);
  private readonly tiltDir = { x: 0, z: 1 };
  private readonly axis = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private readonly up = new THREE.Vector3(0, 1, 0);

  constructor(
    scene: THREE.Scene, world: RAPIER_NS.World, materials: Materials, private readonly events: Emitter, private readonly bank: Bank, private readonly objects: readonly Destructible[],
    /** Can he stand there, with this much extra room around him? */
    private readonly hasRoom: (x: number, z: number, near: Vec3Like, extra: number) => boolean,
  ) {
    this.shapes = Array.from({ length: t.blows }, (_, i) => piggy(i));
    this.mesh = castSimpleShadow(new THREE.Mesh(this.shapes[0], materials.plastic));
    this.mesh.name = 'piggy';
    this.mesh.receiveShadow = true;
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.collider = world.createCollider(RAPIER.ColliderDesc.cylinder(t.height / 2, R).setCollisionGroups(collision.solid));
    this.collider.setEnabled(false);
  }

  get canBeHit(): boolean { return this.state === 'waiting'; }
  nearestPoint(x: number, z: number): { x: number; z: number; distance: number } {
    const { position: p } = this, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), k = d > R ? R / d : 1;
    return { x: p.x + dx * k, z: p.z + dz * k, distance: Math.max(0, d - R) };
  }

  /** Every blow counts the same, so it always takes as many. */
  hit({ dirX, dirZ }: Hit): boolean {
    if (!this.canBeHit) return false;
    const { x, z } = this.position, at = { x, y: 1, z };
    if (++this.hits < t.blows) {
      this.mesh.geometry = this.shapes[this.hits]!;
      Object.assign(this.tiltDir, { x: dirX, z: dirZ });
      this.tilt.velocity += 7;
      this.squash.velocity -= 5;
      this.hopTime = 0;
      this.events.emit('pig', { ...at, what: 'hit' });
      return true;
    }
    const hat = this.bank.open();
    this.leave();
    this.timer = t.nextAfter;
    this.events.emit('pig', { ...at, what: 'open' });
    this.onOpened?.(hat, at);
    return true;
  }

  /** It is gone at once, and comes back later if it is still full. */
  leave(): void {
    this.state = 'away';
    this.timer = t.comesAfter;
    this.size = 0;
    this.collider.setEnabled(false);
  }

  /** One fixed step. `welcome` is false while there is something more important going on. */
  step(player: Player, welcome: boolean): void {
    if (!welcome || !this.bank.isFull()) {
      if (this.state !== 'away') this.leave();
      else this.timer = Math.max(this.timer - STEP, t.comesAfter);
      return;
    }
    const { position: p } = this, { x, y, z } = player.position, away = Math.hypot(x - p.x, z - p.z);
    this.timer -= STEP;
    if (this.state === 'away') {
      if (this.timer > 0 || !player.grounded || y > 0.3) return;
      const place = this.findPlace(player);
      if (!place) { this.timer = 0.4; return; }
      Object.assign(p, place);
      this.state = 'falling';
      this.hits = this.left = this.hopTime = this.hops = 0;
      this.timer = t.fallTime;
      this.size = 1;
      this.yaw = this.facing(x, z);
      this.mesh.geometry = this.shapes[0]!;
      this.collider.setTranslation({ x: p.x, y: t.height / 2, z: p.z });
      return;
    }
    if (this.state === 'falling') {
      if (this.timer > 0) return;
      this.state = 'waiting';
      this.squash.velocity = -7;
      this.events.emit('pig', { ...p, what: 'land' });
      return;
    }
    // He may have run in under it. Then it is not solid until he is out again.
    if (!this.collider.isEnabled() && away > R + tuning.player.radius + 0.05) this.collider.setEnabled(true);
    this.left = away > t.tooFar ? this.left + STEP : 0;
    if (this.left > t.followsAfter) { this.leave(); this.timer = 0; }
  }

  /** `view` is where the player is drawn. */
  render(dt: number, view: Vec3Like): void {
    const { mesh, position: p, tiltDir } = this;
    mesh.visible = this.size > 0;
    if (!mesh.visible) return;
    let height = 0;
    if (this.state === 'falling') height = t.fallHeight * (1 - (1 - clamp(this.timer / t.fallTime, 0, 1)) ** 2);
    else {
      const before = this.hopTime, near = Math.hypot(view.x - p.x, view.z - p.z), under = near < R + 0.4;
      this.hopTime = under ? 0 : this.hopTime + dt; // not with somebody on its back
      const now = this.hopTime % t.hopEvery, last = before % t.hopEvery, from = t.hopEvery - t.hopTime;
      if (now >= from) height = 4 * t.hopHeight * ((now - from) / t.hopTime) * (1 - (now - from) / t.hopTime);
      else if (last > from) {
        this.squash.velocity -= 3.5;
        if (++this.hops % 3 === 1) this.events.emit('pig', { ...p, what: 'hop' });
      }
      this.yaw = dampAngle(this.yaw, this.facing(view.x, view.z), 5, dt);
    }
    const tall = clamp(1 + this.squash.update(0, dt), 0.6, 1.3), wide = 1 / Math.sqrt(tall), lean = clamp(this.tilt.update(0, dt), -0.5, 0.5);
    mesh.position.set(p.x, groundHeight(p.x, p.z) + height, p.z);
    mesh.scale.set(wide, tall, wide);
    mesh.quaternion.setFromAxisAngle(this.axis.set(tiltDir.z, 0, -tiltDir.x), lean).multiply(this.turn.setFromAxisAngle(this.up, this.yaw));
  }

  warm(visible: boolean): void { this.mesh.visible = visible; this.mesh.frustumCulled = !visible; }

  /** Towards him, but never so far round that its face cannot be seen. */
  private facing(x: number, z: number): number {
    const { yaw } = tuning.camera;
    return yaw + clamp(angleDelta(yaw, Math.atan2(x - this.position.x, z - this.position.z)), -1.1, 1.1);
  }

  /** Straight ahead of him if possible, where nothing stands in front of it, and with room to walk all around it. */
  private findPlace({ position: at, heading }: Player): { x: number; z: number } | null {
    for (const visible of [true, false]) for (const far of [3.2, 4, 2.7, 5, 6]) for (const turn of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, Math.PI]) {
      const x = at.x + Math.sin(heading + turn) * far, z = at.z + Math.cos(heading + turn) * far;
      if (isSea(x, z) || !this.hasRoom(x, z, at, R) || this.isLittered(x, z) || (visible && this.isHidden(x, z))) continue;
      return { x, z };
    }
    return null;
  }

  /** By a fence or a pile of bricks, which he could run through, but which it would come down in the middle of. */
  private isLittered(x: number, z: number): boolean {
    return this.objects.some((o) => o.isFragile && Math.hypot(o.spot.x - x, o.spot.z - z) < o.radius + R && o.nearestPoint(x, z).distance < R);
  }

  private isHidden(x: number, z: number): boolean {
    for (let d = 1; d < 7; d += 1) {
      const px = x + TO_CAMERA.x * d, pz = z + TO_CAMERA.z * d;
      if (this.objects.some((o) => o.def.size.y > 0.5 + d * SLOPE && Math.hypot(o.spot.x - px, o.spot.z - pz) < o.reach + 0.5)) return true;
    }
    return false;
  }
}
