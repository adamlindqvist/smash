import type * as THREE from 'three';
import { Animator, type Motion } from '../character/animator';
import { createBuster, type Buster } from '../character/busterModel';
import { looks, type LookName } from '../character/looks';
import { angleDelta, damp } from '../core/math';
import { DRAW_ORDER } from '../fx/drawOrder';
import type { Vec3Like } from '../core/events';
import type { Hit } from '../destruction/destructible';
import { tuning } from '../config/tuning';
import { ATTACKS, type Blow, type Body } from '../net/protocol';
import type { Attack } from './smash';
import type { Target } from './targeting';

/** Farther than this from the middle of the picture he cannot be seen, so there is no point in drawing him. */
const IN_VIEW = 17;

const { radius } = tuning.player, BLINK = 1 / 3;

/** Whoever has just been boxed blinks while nobody can box him again, but only once he has hopped. Slowly, so that it does not flicker. */
export const blinksOut = (shield: number): boolean => shield > 0 && shield < tuning.box.shield - 0.4 && shield % BLINK < 0.1;

const HOP_SPEED = Math.sqrt(2 * tuning.player.riseGravity * tuning.box.hopHeight);
/** Seconds until he is shown where he really is again, if his own iPad says nothing about a hop. */
const NO_ANSWER = 1.1;

/** How hard a blow shakes him. */
export const jolt = (strong: boolean, final: boolean): number => (final ? 1 : 0.6) * (strong ? 1.3 : 1);

/** A hop that is shown before his own iPad has told of it. */
interface Hop {
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  /** How much farther he can get before something is in the way. */
  room: number;
  /** Seconds left of the hit stop, and since the blow. */
  wait: number; age: number;
  landed: boolean;
  /** His own iPad has said that he was boxed, and that he has landed since. */
  confirmed: boolean; arrived: boolean;
  /** 1 while he is shown here, sinking to 0 on the way to where he really is. */
  share: number;
}

/**
 * The other child's Buster. He is never simulated here, only shown the way he was on the other iPad a moment ago.
 * The exception is when this player boxes him: he hops at once, as anything else reacts at once when it is hit. The
 * news of the real hop comes while he does that, and he glides over to where that ended.
 */
export class Friend implements Target {
  readonly isFriend = true;
  readonly position = { x: 0, y: 0, z: 0 };
  readonly velocity = { x: 0, y: 0, z: 0 };
  heading = 0;
  /** In town, and heard from. */
  here = false;
  /** Sits inside something, in hide and seek, where nobody can see him. */
  tucked = false;
  /** Seconds left during which he cannot be boxed. */
  shield = 0;
  onStep: (() => void) | null = null;
  /** Called when this iPad's player boxes him. */
  onBoxed: ((hit: Hit) => void) | null = null;
  /** He landed after a hop that was shown ahead of time. */
  onTouchdown: ((at: Vec3Like, speed: number) => void) | null = null;

  private readonly buster: Buster;
  private readonly animator: Animator;
  private hop: Hop | null = null;
  private readonly still = { x: 0, y: 0, z: 0 };
  private readonly motion: Motion = { velocity: this.velocity, heading: 0, grounded: true, landingSpeed: 0, attack: null };
  private readonly attack: Attack = { kind: 'punch', side: 1, serial: 0, time: 0, hitAt: null };

  constructor(private readonly scene: THREE.Scene, material: THREE.Material) {
    this.buster = createBuster(material, looks.green, true);
    this.buster.mesh.name = 'friend';
    this.buster.mesh.renderOrder = DRAW_ORDER.buster;
    this.buster.mesh.visible = false;
    this.animator = new Animator(this.buster.rig);
    this.animator.onStep = () => this.onStep?.();
    scene.add(this.buster.mesh);
  }

  setLook(look: LookName): void { this.buster.setLook(looks[look]); }

  leave(): void { this.here = this.tucked = false; this.hop = null; this.buster.mesh.visible = false; }

  get canBeHit(): boolean { return this.here && this.shield <= 0 && this.position.y < tuning.box.height; }
  nearestPoint(x: number, z: number): { x: number; z: number; distance: number } {
    const at = this.position, dx = x - at.x, dz = z - at.z, d = Math.hypot(dx, dz), k = d > radius ? radius / d : 1;
    return { x: at.x + dx * k, z: at.z + dz * k, distance: Math.max(0, d - radius) };
  }
  hit(hit: Hit): boolean { this.onBoxed?.(hit); return true; }

  /** Bends around the fist. */
  flinch(dirX: number, dirZ: number, power: number): void { this.animator.flinch(dirX, dirZ, power); }

  /** This iPad's player boxed him: shows the hop at once, `room` far at most. */
  knock(dirX: number, dirZ: number, room: number, wait: number): void {
    const { x, y, z } = this.position, speed = tuning.box.hopSpeed;
    this.hop = { x, y, z, vx: dirX * speed, vy: HOP_SPEED, vz: dirZ * speed, room, wait, age: 0, landed: false, confirmed: false, arrived: false, share: 1 };
  }

  /** His own iPad says that he was boxed. */
  confirm(): void { if (this.hop) this.hop.confirmed = true; }

  /** `k` of the way from one report to the next, and then `beyond` seconds further on. `apart` is the time between them in seconds. */
  show(a: { p: Body; a?: Blow }, b: { p: Body; a?: Blow }, k: number, apart: number, beyond: number): void {
    const { position: at, velocity: v } = this, from = a.p, to = b.p, mix = (i: number) => from[i]! + (to[i]! - from[i]!) * k;
    this.here = true;
    // Too far for running: he was put somewhere else.
    const jumped = Math.hypot(to[0] - from[0], to[2] - from[2]) > 3 + 20 * apart;
    v.x = mix(4); v.y = mix(5); v.z = mix(6);
    at.x = (jumped ? from[0] : mix(0)) + v.x * beyond;
    at.y = Math.max(0, jumped ? from[1] : mix(1));
    at.z = (jumped ? from[2] : mix(2)) + v.z * beyond;
    this.heading = from[3] + angleDelta(from[3], to[3]) * k;
    this.motion.grounded = from[7] === 1;
    // The blow of the earlier report, carried on until the next one takes over.
    if (!a.a) { this.motion.attack = null; return; }
    const [kind, side, serial, time, hitAt] = a.a, next = b.a && b.a[2] === serial ? b.a : null;
    Object.assign(this.attack, { kind: ATTACKS[kind] ?? 'punch', side, serial });
    this.attack.time = next ? time + (next[3] - time) * k : time + apart * k + beyond;
    this.attack.hitAt = hitAt >= 0 ? hitAt : next && next[4] >= 0 && next[4] <= this.attack.time ? next[4] : null;
    this.motion.attack = this.attack;
  }

  /** Returns false if that has been shown already. */
  land(speed: number): boolean {
    if (this.hop?.confirmed && !this.hop.arrived) { this.hop.arrived = true; return false; }
    this.motion.landingSpeed = speed;
    return true;
  }

  /** `ground` is how high it is at a place. */
  render(dt: number, ground: (x: number, z: number) => number, focus: { x: number; z: number }): void {
    const { mesh } = this.buster, { motion } = this, grounded = motion.grounded, { x, y, z } = this.hopOn(dt) ?? this.position;
    mesh.visible = this.here && !this.tucked && !blinksOut(this.shield) && Math.hypot(x - focus.x, z - focus.z) < IN_VIEW;
    if (!this.here) return;
    mesh.position.set(x, y + ground(x, z), z);
    mesh.renderOrder = this.animator.reeling ? DRAW_ORDER.boxed : DRAW_ORDER.buster;
    mesh.rotation.y = motion.heading = this.heading;
    this.animator.update(motion, dt);
    motion.landingSpeed = 0;
    motion.grounded = grounded;
    motion.velocity = this.velocity;
  }

  /** Where he is shown because of a hop, or null when there is none. */
  private hopOn(dt: number): Vec3Like | null {
    const { hop: h, position: at, motion, still } = this, t = tuning.player;
    if (!h) return null;
    h.age += dt;
    if (h.wait > 0) h.wait -= dt;
    else if (!h.landed) {
      const k = Math.min(1, h.room / (Math.hypot(h.vx, h.vz) * dt || 1));
      h.room -= Math.hypot(h.vx, h.vz) * dt * k;
      h.x += h.vx * dt * k; h.z += h.vz * dt * k;
      h.y += h.vy * dt;
      h.vy -= (h.vy > 0 ? t.riseGravity : t.fallGravity) * dt;
      if (h.y <= 0 && h.vy < 0) {
        h.landed = true;
        h.y = 0;
        motion.landingSpeed = -h.vy;
        this.onTouchdown?.({ x: h.x, y: 0, z: h.z }, -h.vy);
      }
    }
    const over = h.landed && (h.arrived || h.age > NO_ANSWER);
    if (over) h.share = damp(h.share, 0, 11, dt);
    // Put somewhere else in the meantime, or all but there.
    if (h.share < 0.02 || Math.hypot(h.x - at.x, h.z - at.z) > 6) { this.hop = null; return null; }
    if (!over) {
      motion.grounded = h.landed || h.wait > 0;
      motion.velocity = h.landed || h.wait > 0 ? still : { x: h.vx, y: h.vy, z: h.vz };
    }
    return { x: at.x + (h.x - at.x) * h.share, y: over ? at.y : h.y, z: at.z + (h.z - at.z) * h.share };
  }

  /** Shows him for a frame behind the menu, so that nothing stutters when he comes. */
  warm(visible: boolean): void { this.buster.mesh.visible = visible; }

  dispose(): void { this.scene.remove(this.buster.mesh); }
}
