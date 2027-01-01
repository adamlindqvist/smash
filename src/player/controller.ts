import type RAPIER_NS from '@dimforge/rapier3d-compat';
import { angleDelta, clamp, dampAngle, damp } from '../core/math';
import { tuning } from '../config/tuning';
import type { InputState } from '../input/inputState';
import { collision, RAPIER } from '../physics/world';
import { isInside } from '../world/bounds';

const t = tuning.player, STEP = tuning.physics.step;
const FEET = t.halfHeight + t.radius, SKIN = 0.02;
/** How high he is carried when he is helped out of somewhere. */
const HOP_OVER = 0.8;
const { lift } = tuning, JUMP_SPEED = Math.sqrt(2 * t.riseGravity * t.jumpHeight);

// "Up" on the stick is always up the screen.
const { yaw } = tuning.camera;
const SCREEN_UP = { x: -Math.sin(yaw), z: -Math.cos(yaw) };
const SCREEN_RIGHT = { x: Math.cos(yaw), z: -Math.sin(yaw) };

/** Lets an attack take over: turn towards something, glide there, slow down, or plunge at a set vertical speed. */
export interface Drive { heading: number | null; velocity: { x: number; z: number } | null; speedScale: number; fall: number | null }
const FREE: Drive = { heading: null, velocity: null, speedScale: 1, fall: null };

export interface PlayerView { x: number; y: number; z: number; heading: number }

/**
 * Runs, jumps and slides along obstacles. Buster is moved by code and only asks the physics engine
 * what is in the way, so nothing can knock him over. A friend can carry him for a while.
 */
export class PlayerController {
  /** Feet position. */
  readonly position = { x: t.start[0] as number, y: 0, z: t.start[1] as number };
  readonly velocity = { x: 0, y: 0, z: 0 };
  heading = 0.4;
  grounded = true;
  /** Downward speed at the latest touchdown; read and cleared by the animation. */
  landingSpeed = 0;
  onJump: (() => void) | null = null;
  onLand: ((speed: number) => void) | null = null;
  /** He presses jump while somebody carries him. */
  onHopOff: (() => void) | null = null;

  /** Hide and seek: he cannot get out of here. */
  fence: { minX: number; maxX: number; minZ: number; maxZ: number } | null = null;

  private readonly previous: PlayerView = { x: 0, y: 0, z: 0, heading: 0 };
  private readonly body: RAPIER_NS.RigidBody;
  private readonly collider: RAPIER_NS.Collider;
  private readonly character: RAPIER_NS.KinematicCharacterController;
  private sinceGrounded = 0;
  private sinceJumpPressed = Infinity;
  private heldFor = 0;
  /** Where he is while somebody carries him. */
  private seat: PlayerView | null = null;
  /** Seconds left of hopping down from there. */
  private hopping = 0;
  /** Sits inside something, and does not move at all. */
  private tucked = false;
  private rescue: { from: PlayerView; to: { x: number; z: number }; time: number; height: number; duration: number } | null = null;
  private twirling: { from: number; by: number; time: number; seconds: number } | null = null;

  constructor(private readonly world: RAPIER_NS.World) {
    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    this.collider = world.createCollider(
      RAPIER.ColliderDesc.capsule(t.halfHeight, t.radius).setCollisionGroups(collision.player), this.body,
    );
    this.character = world.createCharacterController(SKIN);
    // No autostep: it brakes hard at every edge. Low edges are ramps in the collision world instead.
    this.character.enableSnapToGround(t.snapDistance);
    this.character.setMaxSlopeClimbAngle(Math.PI / 4);
    this.reset();
  }

  reset(): void {
    [this.position.x, this.position.z] = t.start;
    this.position.y = 0;
    this.velocity.x = this.velocity.y = this.velocity.z = 0;
    this.heading = 0.4;
    this.heldFor = this.hopping = 0;
    this.seat = null;
    this.rescue = null;
    this.fence = this.twirling = null;
    this.tucked = false;
    this.syncBody(true);
    this.remember();
  }

  /** Moves him to an open spot without passing what is in between. */
  place(x: number, z: number): void {
    this.position.x = x; this.position.y = 0; this.position.z = z;
    this.hopping = 0;
    this.rescue = this.twirling = null;
    this.tucked = false;
    this.velocity.x = this.velocity.y = this.velocity.z = 0;
    this.syncBody(true);
    this.remember();
  }

  /** The same, but not into something that happens to stand there. */
  placeNear(x: number, z: number): void {
    this.place(x, z);
    if (this.isFree(x, z)) return;
    const free = this.findFreeSpot(0);
    this.place(free.x, free.z);
  }

  /** Puts him inside something that stands there. */
  tuckIn(x: number, z: number): void {
    this.place(x, z);
    this.tucked = this.grounded = true;
  }

  /** Lets him leap, out of what he sits in if he does, and to that place if there is room. */
  leapOut(to: { x: number; z: number }, height = HOP_OVER, time: number = t.rescueTime): void {
    this.tucked = false;
    this.startRescue(0, to);
    Object.assign(this.rescue!, { height, duration: time });
  }

  /** Spins around in the air and ends up facing the camera. The others see it as well, since it is his heading that turns. */
  twirl(turns: number, seconds: number): void {
    this.twirling = { from: this.heading, by: turns * 2 * Math.PI + angleDelta(this.heading, yaw), time: 0, seconds };
  }

  /** Throws him straight up; he keeps his running speed. */
  launch(speed: number): void {
    this.velocity.y = speed;
    this.grounded = false;
    this.sinceGrounded = this.sinceJumpPressed = Infinity;
  }

  /** Somebody carries him, and holds him there. */
  carry(seat: PlayerView, { x, z }: { x: number; z: number }): void {
    this.seat = seat;
    this.velocity.x = x; this.velocity.y = 0; this.velocity.z = z;
    this.grounded = false;
  }

  /** Nobody carries him any longer: he hops down that way. */
  setDown(dirX: number, dirZ: number): void {
    this.seat = null;
    this.syncBody(true);
    this.remember();
    const { x, y, z } = this.position;
    // Up in a tree or under a roof there is no room for him.
    if (this.isBlocked(x, y + SKIN, z)) return this.startRescue(0);
    this.launch(lift.hopUp);
    this.velocity.x = dirX * lift.hopAhead;
    this.velocity.z = dirZ * lift.hopAhead;
    this.hopping = lift.hopTime;
  }

  get isCarried(): boolean { return this.seat !== null; }
  get speed(): number { return Math.hypot(this.velocity.x, this.velocity.z); }
  get isTucked(): boolean { return this.tucked; }
  get isRescued(): boolean { return this.rescue !== null; }

  /** Advances one fixed step. */
  step(input: InputState, drive: Drive = FREE): void {
    this.remember();
    if (this.seat) return this.stepCarried(input, this.seat);
    if (this.tucked) { input.jumpPressed = false; return; }
    if (this.rescue) { this.stepRescue(input); this.spin(); return; }

    const wantX = SCREEN_RIGHT.x * input.move.x + SCREEN_UP.x * input.move.y;
    const wantZ = SCREEN_RIGHT.z * input.move.x + SCREEN_UP.z * input.move.y;
    const steering = Math.hypot(wantX, wantZ) > 0.01;
    const top = t.maxSpeed * drive.speedScale;
    if (this.hopping > 0) this.hopping -= STEP;
    else if (drive.velocity) {
      this.velocity.x = drive.velocity.x;
      this.velocity.z = drive.velocity.z;
    } else this.accelerate(wantX * top, wantZ * top, steering);
    if (drive.heading !== null) this.heading = dampAngle(this.heading, drive.heading, t.turnRate * 2, STEP);
    else if (steering) this.heading = dampAngle(this.heading, Math.atan2(wantX, wantZ), t.turnRate, STEP);
    this.spin();
    this.jumpAndFall(input);
    if (drive.fall !== null && !this.grounded) this.velocity.y = drive.fall;

    const before = { x: this.position.x, z: this.position.z }, falling = -this.velocity.y;
    this.moveBy(this.velocity.x * STEP, this.velocity.y * STEP, this.velocity.z * STEP);

    const landed = this.character.computedGrounded() && this.velocity.y <= 0;
    if (landed) {
      if (!this.grounded) {
        this.landingSpeed = falling;
        this.onLand?.(falling);
      }
      this.velocity.y = this.hopping = 0;
      this.sinceGrounded = 0;
    } else this.sinceGrounded += STEP;
    this.grounded = landed;

    // Keep only the speed that was actually achieved, so he does not shoot off when an obstacle ends.
    const movedX = (this.position.x - before.x) / STEP, movedZ = (this.position.z - before.z) / STEP;
    const achieved = Math.hypot(movedX, movedZ), wanted = this.speed;
    if (wanted > 0.5 && achieved < wanted * 0.98) {
      this.velocity.x = damp(this.velocity.x, movedX, 30, STEP);
      this.velocity.z = damp(this.velocity.z, movedZ, 30, STEP);
    }
    this.watchForTrouble(steering && achieved < 0.3);
  }

  /** Smooth position for rendering, `alpha` of the way from the previous step to the latest. */
  view(alpha: number, out: PlayerView): PlayerView {
    const p = this.previous, q = this.position;
    out.x = p.x + (q.x - p.x) * alpha;
    out.y = p.y + (q.y - p.y) * alpha;
    out.z = p.z + (q.z - p.z) * alpha;
    out.heading = dampAngle(p.heading, this.heading, 1, alpha >= 1 ? Infinity : -Math.log(1 - alpha));
    return out;
  }

  private accelerate(targetX: number, targetZ: number, steering: boolean): void {
    const dx = targetX - this.velocity.x, dz = targetZ - this.velocity.z, gap = Math.hypot(dx, dz);
    const change = (t.maxSpeed / (steering ? t.accelerateTime : t.stopTime)) * STEP;
    const k = gap <= change ? 1 : change / gap;
    this.velocity.x += dx * k;
    this.velocity.z += dz * k;
  }

  private jumpAndFall(input: InputState): void {
    this.sinceJumpPressed += STEP;
    if (input.jumpPressed) {
      this.sinceJumpPressed = 0;
      input.jumpPressed = false;
    }
    if (this.sinceJumpPressed <= t.jumpBuffer && this.sinceGrounded <= t.coyoteTime) {
      this.velocity.y = JUMP_SPEED;
      this.sinceJumpPressed = Infinity;
      this.sinceGrounded = Infinity;
      this.grounded = false;
      this.onJump?.();
      return;
    }
    // Standing on something: snapping keeps him down. Pushing him into the ground as well makes the
    // engine lose whole steps of sideways movement now and then, which shows as stutter.
    if (this.grounded) return;
    const gravity = this.velocity.y > 0 ? t.riseGravity : t.fallGravity;
    this.velocity.y = Math.max(this.velocity.y - gravity * STEP, -t.maxFallSpeed);
  }

  private moveBy(x: number, y: number, z: number): void {
    // Snapping to the ground would cancel a jump on its first step.
    if (this.velocity.y > 0) this.character.disableSnapToGround(); else this.character.enableSnapToGround(t.snapDistance);
    this.character.computeColliderMovement(this.collider, { x, y, z }, undefined, collision.player);
    const m = this.character.computedMovement();
    this.position.x += m.x;
    this.position.y += m.y;
    this.position.z += m.z;
    if (this.fence) {
      this.position.x = clamp(this.position.x, this.fence.minX, this.fence.maxX);
      this.position.z = clamp(this.position.z, this.fence.minZ, this.fence.maxZ);
    }
    this.syncBody(false);
  }

  private watchForTrouble(held: boolean): void {
    this.heldFor = held ? this.heldFor + STEP : 0;
    const outside = !isInside(this.position.x, this.position.z) || this.position.y < -1;
    if (outside) this.startRescue(0);
    else if (this.heldFor > t.stuckTime && this.isBoxedIn()) this.startRescue(1.5); // the pocket he is in counts as free, so look beyond it
    else if (this.heldFor > t.stuckTime) this.heldFor = 0; // just leaning on a wall, which is fine
  }

  /** True when there is no way out within an arm's length, as opposed to pushing against something. */
  private isBoxedIn(): boolean {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      this.character.computeColliderMovement(this.collider, { x: Math.cos(a), y: 0.05, z: Math.sin(a) }, undefined, collision.player);
      const m = this.character.computedMovement();
      if (Math.hypot(m.x, m.z) > 0.6) return false;
    }
    return true;
  }

  private startRescue(minDistance: number, wish?: { x: number; z: number }): void {
    const to = wish && this.isFree(wish.x, wish.z) ? { ...wish } : this.findFreeSpot(minDistance);
    this.rescue = { from: { ...this.position, heading: this.heading }, to, time: 0, height: HOP_OVER, duration: t.rescueTime };
    this.velocity.x = this.velocity.y = this.velocity.z = 0;
    this.heldFor = 0;
  }

  /** Nearest open spot at least `minDistance` away, searched in growing rings. */
  private findFreeSpot(minDistance: number): { x: number; z: number } {
    for (let r = minDistance; r < 24; r += 0.5) for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, x = this.position.x + Math.cos(a) * r, z = this.position.z + Math.sin(a) * r;
      if (isInside(x, z, t.radius + 0.1) && this.isFree(x, z)) return { x, z };
    }
    return { x: t.start[0], z: t.start[1] };
  }

  /** Is there room for him, and may he be there? */
  private isFree(x: number, z: number): boolean {
    const { fence } = this;
    if (fence && (x < fence.minX || x > fence.maxX || z < fence.minZ || z > fence.maxZ)) return false;
    return !this.isBlocked(x, 0.3, z);
  }

  /** Is anything solid where he would stand with his feet there? */
  private isBlocked(x: number, y: number, z: number): boolean {
    return this.world.intersectionWithShape({ x, y: y + FEET, z }, { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Capsule(t.halfHeight, t.radius), undefined, collision.player, this.collider) !== null;
  }

  /** Carries him over in a short hop rather than teleporting. */
  private stepRescue(input: InputState): void {
    const r = this.rescue!;
    input.jumpPressed = false;
    r.time += STEP;
    const k = Math.min(1, r.time / r.duration), ease = k * k * (3 - 2 * k), floor = 0.3;
    this.position.x = r.from.x + (r.to.x - r.from.x) * ease;
    this.position.z = r.from.z + (r.to.z - r.from.z) * ease;
    this.position.y = Math.max(r.from.y, 0) * (1 - ease) + Math.sin(ease * Math.PI) * r.height + floor * ease;
    this.syncBody(true);
    if (k === 1) { this.rescue = null; this.grounded = false; }
  }

  private spin(): void {
    const w = this.twirling;
    if (!w) return;
    w.time += STEP;
    const k = Math.min(1, w.time / w.seconds);
    this.heading = angleDelta(0, w.from + w.by * k * k * (3 - 2 * k));
    if (k === 1) this.twirling = null;
  }

  private stepCarried(input: InputState, { x, y, z, heading }: PlayerView): void {
    this.position.x = x; this.position.y = y; this.position.z = z;
    this.heading = heading;
    this.syncBody(true);
    const off = input.jumpPressed;
    input.jumpPressed = false;
    if (off) this.onHopOff?.();
  }

  private remember(): void {
    Object.assign(this.previous, this.position);
    this.previous.heading = this.heading;
  }

  private syncBody(teleport: boolean): void {
    const at = { x: this.position.x, y: this.position.y + FEET + SKIN, z: this.position.z };
    if (teleport) this.body.setTranslation(at, true);
    this.body.setNextKinematicTranslation(at);
  }
}
