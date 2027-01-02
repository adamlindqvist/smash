import type * as THREE from 'three';
import { clamp, damp } from '../core/math';
import { tuning } from '../config/tuning';
import { viewLimits } from '../world/bounds';
import { cameraOffset } from './cameraOffset';

const f = tuning.follow, JUMP = tuning.player.jumpHeight + 0.2;
/** `floor` is how high up the thing is that he stands on, or jumped from. */
const heightFor = (y: number, floor = 0) => f.height + Math.min(y, JUMP) * f.verticalShare + Math.max(0, y - JUMP) * f.highShare + Math.max(0, Math.min(y, floor) - f.lofty) * f.loftyShare;

/** Glides after Buster and looks a little ahead of him. Never turns. */
export class FollowCamera {
  /** The point on the ground plan that the view is centred on. */
  readonly focus = { x: 0, y: 0, z: 0 };
  private readonly ahead = { x: 0, z: 0 };
  private readonly shake = { x: 0, z: 0, strength: 0, time: 1 };
  private readonly interest = { x: 0, z: 0, left: 0 };
  private zoom = 0;
  private zoomNow = 0;

  /** A jolt along the punch. Only ever sideways movement: turning the view would make a child dizzy. */
  kick(dirX: number, dirZ: number, strength: number): void {
    Object.assign(this.shake, { x: dirX, z: dirZ, strength: Math.min(strength, 1) * f.maxShake, time: 0 });
  }

  /** Keeps an eye on what was just hit, so the pieces stay in the picture. */
  watch(x: number, z: number): void { Object.assign(this.interest, { x, z, left: f.interestTime }); }

  /** Backs off for a moment to show the whole mess. */
  backOff(): void { this.zoom = 1; }

  /** Jumps straight to the target, for start and reset. */
  snap(target: { x: number; y: number; z: number }): void {
    this.ahead.x = this.ahead.z = 0;
    this.shake.time = 1;
    this.interest.left = 0;
    this.zoom = this.zoomNow = 0;
    this.focus.x = target.x;
    this.focus.y = heightFor(target.y);
    this.focus.z = target.z;
  }

  update(target: { x: number; y: number; z: number }, velocity: { x: number; z: number }, dt: number, floor = 0): void {
    const length = Math.hypot(velocity.x, velocity.z), reach = clamp(length * f.lookAheadTime, 0, f.maxLookAhead);
    const k = length > 0.01 ? reach / length : 0;
    let wantX = velocity.x * k, wantZ = velocity.z * k;
    const { interest } = this;
    interest.left -= dt;
    if (interest.left > 0) {
      const dx = interest.x - target.x, dz = interest.z - target.z, distance = Math.hypot(dx, dz) || 1;
      const pull = Math.min(f.maxInterest, distance * 0.45) / distance;
      wantX = wantX * 0.4 + dx * pull;
      wantZ = wantZ * 0.4 + dz * pull;
    }
    this.ahead.x = damp(this.ahead.x, wantX, f.lookAheadRate, dt);
    this.ahead.z = damp(this.ahead.z, wantZ, f.lookAheadRate, dt);
    const limits = viewLimits(target.x, target.z);
    this.focus.x = damp(this.focus.x, clamp(target.x + this.ahead.x, limits.minX, limits.maxX), f.positionRate, dt);
    this.focus.y = damp(this.focus.y, heightFor(target.y, floor), f.positionRate, dt);
    this.focus.z = damp(this.focus.z, clamp(target.z + this.ahead.z, limits.minZ, limits.maxZ), f.positionRate, dt);
  }

  /** Places the camera. Runs in real time, so the jolt is felt during hit stop too. */
  apply(camera: THREE.Camera, dt: number): void {
    const { shake } = this;
    shake.time += dt;
    this.zoom = damp(this.zoom, 0, 3.2, dt);
    this.zoomNow = damp(this.zoomNow, this.zoom, 14, dt);
    const left = Math.max(0, 1 - shake.time / f.shakeTime), push = shake.strength * left * left * Math.cos(shake.time * 62);
    const x = this.focus.x + shake.x * push, y = this.focus.y + push * 0.35, z = this.focus.z + shake.z * push, k = 1 + this.zoomNow * f.zoomOut * 1.6;
    camera.position.set(x + cameraOffset.x * k, y + cameraOffset.y * k, z + cameraOffset.z * k);
    camera.lookAt(x, y, z);
  }
}
