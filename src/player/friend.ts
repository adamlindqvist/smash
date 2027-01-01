import type RAPIER_NS from '@dimforge/rapier3d-compat';
import type * as THREE from 'three';
import { Animator, type Motion } from '../character/animator';
import { createBuster, type Buster } from '../character/busterModel';
import { hatShapes } from '../character/hats';
import { Headwear } from '../character/headwear';
import { looks, type LookName } from '../character/looks';
import { angleDelta, clamp } from '../core/math';
import type { HatName } from '../config/savings';
import { tuning } from '../config/tuning';
import type { Emitter, Vec3Like } from '../core/events';
import { DRAW_ORDER } from '../fx/drawOrder';
import { ATTACKS, type Blow, type Body, type PigState } from '../net/protocol';
import type { Materials } from '../render/materials';
import { PigFigure } from '../toys/pigFigure';
import type { Attack } from './smash';

/** Farther than this from the middle of the picture he cannot be seen, so there is no point in drawing him. */
const IN_VIEW = 17;

/** The other child's Buster. He is never simulated here, only shown the way he was on the other iPad a moment ago. */
export class Friend {
  readonly position = { x: 0, y: 0, z: 0 };
  readonly velocity = { x: 0, y: 0, z: 0 };
  heading = 0;
  /** In town, and heard from. */
  here = false;
  /** Sits inside something, in hide and seek, where nobody can see him. */
  tucked = false;
  onStep: (() => void) | null = null;
  /** He holds somebody up, or is held up himself. */
  carrying = false;
  riding = false;

  readonly headwear: Headwear;
  /** His big piggy bank. Everybody sees it, but only he can break it. */
  readonly pig: PigFigure;
  /** What he has on his head has been heard of. */
  private known = false;

  private readonly buster: Buster;
  private readonly animator: Animator;
  private readonly motion: Motion = { velocity: this.velocity, heading: 0, grounded: true, landingSpeed: 0, attack: null };
  private readonly attack: Attack = { kind: 'punch', side: 1, serial: 0, time: 0, hitAt: null };

  /** On top of whom he is shown, or was a moment ago, and how much: 0 is where he is according to his own iPad. */
  private readonly seat = { x: 0, y: 0, z: 0, heading: 0 };
  private share = 0;

  constructor(private readonly scene: THREE.Scene, world: RAPIER_NS.World, materials: Materials, events: Emitter) {
    this.buster = createBuster(materials.plasticFigure, looks.green, true);
    this.buster.mesh.name = 'friend';
    this.buster.mesh.renderOrder = DRAW_ORDER.buster;
    this.buster.mesh.visible = false;
    this.animator = new Animator(this.buster.rig);
    this.animator.onStep = () => this.onStep?.();
    scene.add(this.buster.mesh);
    this.headwear = new Headwear(scene, materials.plastic, this.buster.rig, hatShapes(true));
    this.headwear.onShow = (what, { x, y, z }) => events.emit('hat', { x, y, z, what, who: this.position, remote: true });
    this.pig = new PigFigure(scene, world, materials, events, true);
  }

  setLook(look: LookName): void { this.buster.setLook(looks[look]); }

  get grounded(): boolean { return this.motion.grounded; }

  /** Whoever carries him is shown at `at`. */
  sit({ x, y, z }: { x: number; y: number; z: number }, heading: number): void { Object.assign(this.seat, { x, y: y + tuning.lift.height, z, heading }); }

  leave(): void {
    this.here = this.tucked = this.riding = this.carrying = this.known = false;
    this.share = 0;
    this.buster.mesh.visible = false;
    this.headwear.cancel();
    this.headwear.wear(null);
    this.pig.clear();
  }

  /** What he wears, and where his piggy bank stands. */
  has(hat: HatName | null, pig: PigState | undefined): void {
    if (!this.known) this.headwear.wear(hat);
    else if (this.headwear.hat !== hat) this.headwear.change(hat);
    this.known = true;
    const { pig: figure, heading } = this;
    if (!pig) { if (figure.state !== 'away') figure.hide(); return; }
    const [x, z, hits] = pig;
    if (figure.state === 'away' || figure.position.x !== x || figure.position.z !== z || figure.hits > hits) figure.drop(x, z, this.position, hits);
    while (figure.hits < hits) figure.knock(Math.sin(heading), Math.cos(heading));
  }

  /** He smashed his piggy bank, and everybody gets to see what was in it. */
  opened(hat: HatName | null, x: number, z: number): void {
    this.pig.smash(x, z, hat === null);
    if (hat) this.headwear.receive(hat, { x, y: 0.4, z });
  }

  /** One fixed step. `player` is the one on this iPad. */
  step(player: Vec3Like): void { this.pig.step(player); }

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

  land(speed: number): void { this.motion.landingSpeed = speed; }

  /** `ground` is how high it is at a place. */
  render(dt: number, ground: (x: number, z: number) => number, focus: Vec3Like): void {
    const { mesh } = this.buster, { position: p, seat, motion } = this;
    this.share = clamp(this.share + (this.riding ? dt : -dt) / tuning.lift.rise, 0, 1);
    const k = this.share * this.share * (3 - 2 * this.share), x = p.x + (seat.x - p.x) * k, y = p.y + (seat.y - p.y) * k, z = p.z + (seat.z - p.z) * k;
    mesh.visible = this.here && !this.tucked && Math.hypot(x - focus.x, z - focus.z) < IN_VIEW;
    if (!this.here) return;
    mesh.position.set(x, y + ground(x, z), z);
    mesh.rotation.y = motion.heading = this.heading + angleDelta(this.heading, seat.heading) * k;
    motion.carrying = this.carrying;
    motion.riding = this.riding;
    motion.hatted = this.headwear.isWorn;
    this.animator.update(motion, dt);
    motion.landingSpeed = 0;
    this.headwear.update(dt, motion.heading, this.carrying, Math.hypot(this.velocity.x, this.velocity.z));
    this.pig.render(dt, mesh.position, focus);
  }

  /** Shows him for a frame behind the menu, so that nothing stutters when he comes. */
  warm(visible: boolean): void { this.buster.mesh.visible = visible; }

  dispose(): void { this.scene.remove(this.buster.mesh); }
}
