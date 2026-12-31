import { angleDelta, clamp, damp } from '../core/math';
import { Spring } from '../core/spring';
import { tuning } from '../config/tuning';
import { BUSTER_SCALE } from './busterModel';
import type { Attack } from '../player/smash';
import { airborne, applyPose, attacks, clonePose, crouch, flex, mixPose, overheadStrike, overheadWindup, PUNCH_ANGLE, rest, slamDive, slamLand, struck, type Pose } from './poses';
import type { Rig } from './rig';

/** What the animation needs to know about the player this frame. */
export interface Motion {
  velocity: { x: number; y: number; z: number };
  heading: number;
  grounded: boolean;
  /** Downward speed if he touched down since last frame, otherwise 0. */
  landingSpeed: number;
  attack: Attack | null;
}

/** Model units: how far each foot swings, and how far he travels in one left-right cycle. */
const SWING = 0.62, CYCLE = 3.3, LIFT = 0.42;
/** Share of the cycle a foot is planted. Chosen so that planted feet do not slide over the ground. */
const PLANTED = (2 * SWING) / CYCLE;
const TAU = Math.PI * 2;
/** Seconds that he stays bent around somebody's fist, and until that has worn off altogether. */
const REEL = 0.16, REELED = 0.45;
const s = tuning.smash, MAX_SPEED = tuning.player.maxSpeed, MAX_FALL = tuning.player.maxFallSpeed;

const smooth = (t: number) => t * t * (3 - 2 * t);
const fraction = (v: number) => v - Math.floor(v);
const between = (min: number, max: number) => min + Math.random() * (max - min);

/** Foot position within the cycle: planted and moving backwards, then swung forward through the air. */
export function footPath(phase: number): { z: number; y: number } {
  const p = fraction(phase);
  if (p < PLANTED) return { z: SWING - 2 * SWING * (p / PLANTED), y: 0 };
  const u = (p - PLANTED) / (1 - PLANTED);
  return { z: -SWING + 2 * SWING * smooth(u), y: Math.sin(u * Math.PI) * LIFT };
}

/**
 * Buster's body language, built up in layers every frame:
 * standing or running -> airborne -> landing -> punch -> being boxed -> springs that make hair, head and fists trail behind.
 */
export class Animator {
  /** Called each time a running foot hits the ground. */
  onStep: (() => void) | null = null;

  private time = 0;
  private phase = 0;
  private running = 0;
  private flying = 0;
  private landing = 0;
  private readonly idle = { look: 0, lookTarget: 0, nextLook: 2, flex: 0, flexTime: -1, nextFlex: 4 };

  private readonly run = clonePose(rest);
  private readonly pose = clonePose(rest);
  private readonly base = clonePose(rest);
  private readonly punchStart = clonePose(rest);
  private readonly punch = clonePose(rest);
  private punchSerial = -1;
  private punchStartYaw = 0;
  private yaw = 0;

  private readonly squash = new Spring(420, 24);
  private readonly hairBack = new Spring(170, 9);
  private readonly hairSide = new Spring(170, 9);
  private readonly headNod = new Spring(260, 18);
  private readonly fistLag = new Spring(240, 13);
  /** He leans away from a blow and wobbles back. */
  private readonly leanForward = new Spring(150, 10);
  private readonly leanSide = new Spring(150, 10);
  private sinceBoxed = Infinity;
  private bend = 1;
  private toCamera = 0;
  private readonly previous = { x: 0, y: 0, z: 0, heading: 0, grounded: true };

  constructor(private readonly rig: Rig) {
    rig.body.rotation.order = 'XZY'; // turned first and then leaning, so that a punch of his own does not change which way he leans
  }

  /** Bent around a fist this very moment. */
  get reeling(): boolean { return this.sinceBoxed < REEL; }

  /** Somebody boxed him in the direction (dirX, dirZ). `power` is 1 for one that makes him hop. */
  flinch(dirX: number, dirZ: number, power: number): void {
    const { heading } = this.previous, cos = Math.cos(heading), sin = Math.sin(heading);
    const forward = dirX * sin + dirZ * cos, side = dirX * cos - dirZ * sin;
    this.sinceBoxed = 0;
    this.bend = Math.min(1, power);
    this.leanForward.velocity += forward * 9 * power;
    this.leanSide.velocity -= side * 9 * power;
    this.squash.velocity -= 6 * power;
    this.headNod.velocity += forward * 7 * power;
    this.hairBack.velocity -= forward * 9 * power;
    this.hairSide.velocity += side * 7 * power;
  }

  update(motion: Motion, dt: number): void {
    if (dt <= 0) return; // frozen by hit stop: hold the pose
    const speed = Math.hypot(motion.velocity.x, motion.velocity.z);
    this.time += dt;
    this.running = damp(this.running, clamp(speed / MAX_SPEED, 0, 1), 14, dt);
    this.flying = damp(this.flying, motion.grounded ? 0 : 1, motion.grounded ? 24 : 18, dt);
    if (motion.landingSpeed > 0 && motion.attack?.kind !== 'slam') this.landing = clamp(motion.landingSpeed / MAX_FALL, 0.2, 1);
    this.landing = damp(this.landing, 0, 9, dt);
    this.advanceLegs(speed, motion.grounded, dt);
    this.updateIdle(dt);

    this.poseRun();
    mixPose(this.pose, rest, flex, this.idle.flex);
    mixPose(this.pose, this.pose, this.run, this.running);
    mixPose(this.pose, this.pose, airborne, this.flying);
    mixPose(this.pose, this.pose, crouch, smooth(this.landing) * (1 - this.running * 0.55));
    this.layerPunch(motion.attack);
    if ((this.sinceBoxed += dt) < REELED) mixPose(this.pose, this.pose, struck, this.bend * (1 - smooth(clamp((this.sinceBoxed - REEL) / (REELED - REEL), 0, 1))));

    this.cheatToCamera(motion.heading, dt);
    this.updateSquash(motion);
    applyPose(this.rig, this.pose);
    this.followThrough(motion, dt);
  }

  private advanceLegs(speed: number, grounded: boolean, dt: number): void {
    if (!grounded) return;
    // Driven by distance, not time: the legs always match the ground.
    const before = this.phase;
    this.phase += (speed * dt) / (CYCLE * BUSTER_SCALE);
    if (this.running > 0.35 && Math.floor(before * 2) !== Math.floor(this.phase * 2)) this.onStep?.();
  }

  /** Now and then he looks around or squeezes his fists. */
  private updateIdle(dt: number): void {
    const i = this.idle, still = this.running < 0.05 && this.flying < 0.05 && this.punchSerial < 0;
    if (!still) { i.nextLook = between(1.2, 2.5); i.nextFlex = between(3, 5); i.lookTarget = 0; i.flexTime = -1; }
    if ((i.nextLook -= dt) < 0) {
      i.lookTarget = i.lookTarget === 0 ? between(0.35, 0.7) * (Math.random() < 0.5 ? -1 : 1) : 0;
      i.nextLook = between(0.9, 2.6);
    }
    if ((i.nextFlex -= dt) < 0) { i.flexTime = 0; i.nextFlex = between(5, 9); }
    if (i.flexTime >= 0 && (i.flexTime += dt) > 1.3) i.flexTime = -1;
    i.flex = damp(i.flex, i.flexTime >= 0 ? 1 : 0, 9, dt);
    i.look = damp(i.look, i.lookTarget * (1 - i.flex), 7, dt);
  }

  private poseRun(): void {
    const { run, phase } = this, left = footPath(phase), right = footPath(phase + 0.5);
    const swing = Math.sin(phase * TAU + 0.9), bounce = Math.abs(Math.sin(phase * TAU + 0.35)) * 0.11;
    run.footL.at[0] = 0.36; run.footL.at[1] = left.y; run.footL.at[2] = left.z;
    run.footR.at[0] = -0.36; run.footR.at[1] = right.y; run.footR.at[2] = right.z;
    run.footL.yaw = 0.1; run.footR.yaw = -0.1;
    run.hips.at[1] = 0.84 + bounce; run.hips.rotate[0] = 0.14; run.hips.rotate[1] = swing * 0.18; run.hips.rotate[2] = swing * 0.07;
    run.chest.at[1] = 1.02 + bounce; run.chest.at[2] = 0.14;
    run.chest.rotate[0] = 0.32; run.chest.rotate[1] = -swing * 0.32; run.chest.rotate[2] = -swing * 0.09;
    run.head[0] = -0.26; run.head[1] = swing * 0.26;
    this.swingArm(run.armL, 1, swing);
    this.swingArm(run.armR, -1, -swing);
  }

  /** Arms pump against the legs. `forward` is 1 with the fist in front and -1 with it behind. */
  private swingArm(arm: Pose['armL'], side: number, forward: number): void {
    arm.upper[0] = side * 0.62; arm.upper[1] = -0.64; arm.upper[2] = forward * 0.66 - 0.05;
    arm.fore[0] = side * 0.1; arm.fore[1] = -0.2 + forward * 0.34; arm.fore[2] = 0.85;
    arm.foreFront[0] = side * 0.75; arm.foreFront[1] = 0.2; arm.foreFront[2] = 0.6;
  }

  /** Draw back, snap forward, hold for a moment, then ease back into whatever the legs are doing. */
  private layerPunch(attack: Attack | null): void {
    const { rig } = this;
    let fist = 1;
    if (!attack) {
      this.punchSerial = -1;
      this.yaw = 0;
      rig.fistL.scale.setScalar(1);
      rig.fistR.scale.setScalar(1);
      return;
    }
    if (attack.serial !== this.punchSerial) {
      // Start from exactly how he looks right now, which may be the tail of the previous attack.
      const continuing = this.punchSerial >= 0;
      mixPose(this.punchStart, continuing ? this.punch : this.pose, this.pose, 0);
      this.punchStartYaw = continuing ? this.yaw : 0;
      this.punchSerial = attack.serial;
    }
    const { kind, time: t, hitAt, side } = attack, one = kind === 'punch';
    const [windup, strike] = one ? (side > 0 ? [attacks.left.windup, attacks.left.strike] : [attacks.right.windup, attacks.right.strike])
      : kind === 'overhead' ? [overheadWindup, overheadStrike] : [slamDive, slamLand];
    const drawnYaw = one ? side * 0.4 : 0, hitYaw = one ? -side * PUNCH_ANGLE : 0, grow = one ? 0.28 : 0.34;
    const drawn = kind === 'slam' ? s.slam.hang : s[kind].windup;
    // A slam lands whenever the ground arrives; until then the fists stay raised.
    const planned = kind === 'slam' ? Infinity : s[kind].impact, landed = hitAt ?? planned;
    const length = kind === 'slam' ? s.slam.end : s[kind].end - s[kind].impact, hold = length * (one ? 0.32 : 0.4);
    if (t < drawn) {
      const k = 1 - (1 - t / drawn) ** 2;
      mixPose(this.punch, this.punchStart, windup, k);
      this.yaw = this.punchStartYaw + (drawnYaw - this.punchStartYaw) * k;
    } else if (t < landed) {
      const k = planned === Infinity ? 0 : ((t - drawn) / (planned - drawn)) ** 1.6;
      mixPose(this.punch, windup, strike, k);
      this.yaw = drawnYaw + (hitYaw - drawnYaw) * k;
      fist = 1 + grow * (planned === Infinity ? 0.6 : k);
    } else {
      const over = clamp((t - landed) / hold, 0, 1), k = smooth(clamp((t - landed - hold) / (length - hold), 0, 1));
      mixPose(this.punch, strike, this.pose, k);
      this.yaw = one ? (hitYaw - side * 0.16 * Math.sin(over * Math.PI * 0.5)) * (1 - k) : 0;
      fist = 1 + grow * (1 - over);
    }
    rig.fistL.scale.setScalar(!one || side > 0 ? fist : 1);
    rig.fistR.scale.setScalar(!one || side < 0 ? fist : 1);

    mixPose(this.base, this.pose, this.pose, 0);
    mixPose(this.pose, this.punch, this.punch, 0);
    // The legs keep running or stay tucked while the upper body punches. Standing still, they step into it.
    const legs = kind === 'slam' ? 0 : clamp(Math.max(this.running * 1.4, this.flying), 0, 1), cos = Math.cos(this.yaw), sin = Math.sin(this.yaw);
    for (const foot of ['footL', 'footR'] as const) {
      const to = this.base[foot], from = this.pose[foot], [x, , z] = from.at;
      const stepX = x * cos + z * sin, stepZ = z * cos - x * sin;
      from.at[0] = stepX + (to.at[0] - stepX) * legs;
      from.at[1] += (to.at[1] - from.at[1]) * legs;
      from.at[2] = stepZ + (to.at[2] - stepZ) * legs;
      from.yaw = from.yaw + this.yaw + (to.yaw - from.yaw - this.yaw) * legs;
    }
  }

  /** Like an actor on stage he turns his face, and a little of his chest, towards the audience, even mid-punch. */
  private cheatToCamera(heading: number, dt: number): void {
    const away = angleDelta(heading, tuning.camera.yaw);
    // With his back fully turned there is no natural way round, so he simply looks ahead.
    const willing = clamp((Math.PI - Math.abs(away)) / 0.7, 0, 1);
    this.toCamera = damp(this.toCamera, clamp(away * 0.6, -0.95, 0.95) * willing, 11, dt);
    this.pose.chest.rotate[1] += this.toCamera * 0.3 * (1 - this.running * 0.5);
    // A punch swings his whole body round. The head makes up for it: between the target and the audience.
    const wanted = tuning.camera.yaw - clamp(away, -0.6, 0.6), turned = clamp(angleDelta(heading + this.yaw, wanted), -1.2, 1.2);
    const swung = clamp(Math.abs(this.yaw) / PUNCH_ANGLE, 0, 1);
    const usual = this.pose.head[1] + this.toCamera * 0.75;
    this.pose.head[1] = usual + (turned - this.pose.chest.rotate[1] - usual) * swung;
  }

  /** Volume-preserving squash and stretch, kicked by take-off and landing. */
  private updateSquash(motion: Motion): void {
    const { squash, previous } = this;
    if (motion.landingSpeed > 0) squash.velocity -= clamp(motion.landingSpeed / MAX_FALL, 0, 1) * 6.5;
    if (previous.grounded && !motion.grounded && motion.velocity.y > 1) squash.velocity -= 3.2;
  }

  private followThrough(motion: Motion, dt: number): void {
    const { rig, previous: p } = this, { velocity: v } = motion;
    const stretch = motion.grounded ? 0 : clamp(Math.abs(v.y) / MAX_FALL, 0, 1) * 0.1;
    const breath = Math.sin(this.time * 2.4) * 0.013 * (1 - this.running) * (1 - this.flying);
    const height = clamp(1 + this.squash.update(stretch, dt) + breath, 0.72, 1.22), width = 1 / Math.sqrt(height);
    rig.body.scale.set(width, height, width);
    rig.body.rotation.set(clamp(this.leanForward.update(0, dt), -0.7, 0.7), this.yaw, clamp(this.leanSide.update(0, dt), -0.7, 0.7));

    // Speed changes seen from his own point of view push loose things the other way.
    const cos = Math.cos(motion.heading), sin = Math.sin(motion.heading);
    const ax = (v.x - p.x) / dt, ay = (v.y - p.y) / dt, az = (v.z - p.z) / dt;
    const forward = clamp((ax * sin + az * cos) / 60, -1, 1), up = clamp(ay / 90, -1, 1);
    let turn = motion.heading - p.heading;
    turn = clamp((turn - Math.round(turn / TAU) * TAU) / dt / 14, -1, 1);

    const speed = Math.hypot(v.x, v.z) / MAX_SPEED, flutter = Math.sin(this.time * 17) * 0.035 * speed;
    rig.hair.rotation.x = clamp(this.hairBack.update(-forward * 0.5 - clamp(v.y / MAX_FALL, -1, 1) * 0.55 + speed * 0.1, dt) + flutter, -0.6, 0.6);
    rig.hair.rotation.z = clamp(this.hairSide.update(turn * 0.4 - this.yaw * 0.12, dt), -0.4, 0.4);
    rig.head.rotation.x += clamp(this.headNod.update(forward * 0.22 - up * 0.2 + this.landing * 0.25, dt), -0.35, 0.35);
    rig.head.rotation.y += this.idle.look;
    const lag = clamp(this.fistLag.update(forward * 0.5 + up * 0.5, dt), -0.5, 0.5) * (motion.attack ? 0 : 1);
    rig.fistL.rotation.x = rig.fistR.rotation.x = lag;
    if (this.idle.flex > 0.01) {
      const squeeze = 1 + this.idle.flex * 0.07 * (1 + Math.sin(this.time * 16));
      rig.fistL.scale.setScalar(squeeze);
      rig.fistR.scale.setScalar(squeeze);
    }

    p.x = v.x; p.y = v.y; p.z = v.z;
    p.heading = motion.heading;
    p.grounded = motion.grounded;
  }
}
