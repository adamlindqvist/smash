import type RAPIER_NS from '@dimforge/rapier3d-compat';
import type * as THREE from 'three';
import type { HatName } from '../config/savings';
import { tuning } from '../config/tuning';
import type { Emitter, Vec3Like } from '../core/events';
import type { Destructible, Hit } from '../destruction/destructible';
import type { Target } from '../player/targeting';
import type { Materials } from '../render/materials';
import { isSea } from '../world/layout';
import { PigFigure } from './pigFigure';

const t = tuning.piggy, STEP = tuning.physics.step, R = t.radius;
/** Steepness of the line of sight: what is higher than this far along the ground towards the camera hides what is behind it. */
const SLOPE = Math.tan(tuning.camera.pitch), TO_CAMERA = { x: Math.sin(tuning.camera.yaw), z: Math.cos(tuning.camera.yaw) };

/** The savings on this iPad. */
export interface Bank { isFull(): boolean; open(): HatName | null }
interface Player { readonly position: Vec3Like; readonly heading: number; readonly grounded: boolean }

/**
 * When the piggy bank in the corner of the screen is full, a big one comes down beside Buster, wherever he is, and hops until he smashes it.
 * If he runs off it comes after him. It belongs to this player alone and is no part of the town: his friends see it, but cannot break it.
 */
export class PiggyBank implements Target {
  /** It was smashed here, and this was in it. */
  onOpened: ((hat: HatName | null, at: Vec3Like) => void) | null = null;

  private readonly figure: PigFigure;
  /** Seconds until it comes. */
  private timer: number = t.comesAfter;
  /** How long he has been far away from it. */
  private left = 0;

  constructor(
    scene: THREE.Scene, world: RAPIER_NS.World, materials: Materials, events: Emitter, private readonly bank: Bank, private readonly objects: readonly Destructible[],
    /** Can he stand there, with this much extra room around him? */
    private readonly hasRoom: (x: number, z: number, near: Vec3Like, extra: number) => boolean,
  ) { this.figure = new PigFigure(scene, world, materials, events); }

  get mesh(): THREE.Mesh { return this.figure.mesh; }
  get state(): PigFigure['state'] { return this.figure.state; }
  get hits(): number { return this.figure.hits; }
  get position(): Readonly<Vec3Like> { return this.figure.position; }

  get canBeHit(): boolean { return this.state === 'waiting'; }
  nearestPoint(x: number, z: number): { x: number; z: number; distance: number } {
    const { position: p } = this, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), k = d > R ? R / d : 1;
    return { x: p.x + dx * k, z: p.z + dz * k, distance: Math.max(0, d - R) };
  }

  /** Every blow counts the same, so it always takes as many. */
  hit({ dirX, dirZ }: Hit): boolean {
    if (!this.canBeHit) return false;
    if (this.hits + 1 < t.blows) { this.figure.knock(dirX, dirZ); return true; }
    const hat = this.bank.open(), { x, z } = this.position;
    this.figure.smash(x, z, hat === null);
    this.timer = t.nextAfter;
    this.onOpened?.(hat, { x, y: 0.4, z });
    return true;
  }

  /** It is gone at once, and comes back later if it is still full. */
  leave(): void { this.figure.hide(); this.timer = t.comesAfter; }

  /** One fixed step. `welcome` is false while there is something more important going on. */
  step(player: Player, welcome: boolean): void {
    if (!welcome || !this.bank.isFull()) {
      if (this.state !== 'away') this.leave();
      else this.timer = Math.max(this.timer - STEP, t.comesAfter);
      return;
    }
    const { figure, position: p } = this, { x, y, z } = player.position;
    if (this.state !== 'away') {
      figure.step(player.position);
      this.left = Math.hypot(x - p.x, z - p.z) > t.tooFar ? this.left + STEP : 0;
      if (this.left > t.followsAfter) { this.leave(); this.timer = 0; }
      return;
    }
    if ((this.timer -= STEP) > 0 || !player.grounded || y > 0.3) return;
    const place = this.findPlace(player);
    if (!place) { this.timer = 0.4; return; }
    this.left = 0;
    figure.drop(place.x, place.z, player.position);
  }

  /** `view` is where the player is drawn. */
  render(dt: number, view: Vec3Like, ...others: readonly { x: number; z: number }[]): void { this.figure.render(dt, view, ...others); }
  warm(visible: boolean): void { this.figure.warm(visible); }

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
