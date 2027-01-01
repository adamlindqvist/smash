import * as THREE from 'three';
import { palette as c } from '../config/palette';
import type { HatName } from '../config/savings';
import { clamp, damp } from '../core/math';
import { Spring } from '../core/spring';
import { castSimpleShadow, cylinder, extrude, lathe, Sculpt } from '../render/geometry';
import { BUSTER_SCALE } from './busterModel';
import type { Rig } from './rig';

/** Seconds from when a hat leaps out of the piggy bank until it sits on his head, how high it goes, and how many turns it makes. */
const FLIGHT = 0.95, ARC = 1.5, TURNS = 2;
/** How flat a hat gets under the feet of somebody he carries. */
const FLAT = 0.6;

/** A fireman's helmet: a high dome with a comb over it, a brim that is longest at the back, and a golden badge. */
function fire(s: Sculpt): void {
  const dome = { at: [0, 0.8, -0.14], scale: [1, 1, 0.98] } as const;
  s.put(lathe([[0.77, 0], [0.78, 0.05], [0.76, 0.22], [0.67, 0.38], [0.5, 0.51], [0.26, 0.59], [0, 0.61]], 24), c.helmet, dome);
  // Short in front: he is seen from above, and his eyes must not disappear under it.
  s.put(lathe([[0, 0], [0.94, 0], [0.98, 0.035], [0.95, 0.075], [0.76, 0.11], [0, 0.11]], 28), c.helmetDark, { at: [0, 0.76, -0.3], scale: [0.95, 1, 1.04] });
  const comb = new THREE.Shape().moveTo(-0.66, 0).quadraticCurveTo(-0.58, 0.66, 0, 0.7).quadraticCurveTo(0.58, 0.66, 0.66, 0).closePath();
  s.put(extrude(comb, 0.15, 0.03, 8), c.helmetDark, { at: [0, 0.82, -0.14], rotate: [0, Math.PI / 2, 0] });
  const badge = new THREE.Shape().moveTo(-0.19, 0.18).quadraticCurveTo(0, 0.28, 0.19, 0.18).lineTo(0.18, -0.03).quadraticCurveTo(0.13, -0.16, 0, -0.22).quadraticCurveTo(-0.13, -0.16, -0.18, -0.03).closePath();
  s.group({ at: [0, 1.12, 0.57], rotate: [-0.35, 0, 0] }, () => {
    s.put(extrude(badge, 0.1, 0.03, 6), c.coin);
    const flame = new THREE.Shape().moveTo(0.01, 0.2).quadraticCurveTo(0.03, 0.1, 0.1, 0.03).quadraticCurveTo(0.15, -0.12, 0, -0.15).quadraticCurveTo(-0.15, -0.12, -0.1, 0.03).quadraticCurveTo(-0.07, 0.05, -0.05, 0.08).quadraticCurveTo(-0.03, 0.16, 0.01, 0.2);
    s.put(extrude(flame, 0.05, 0.015, 5), c.helmet, { at: [0, 0.01, 0.055] });
  });
  for (const k of [-1, 1]) s.put(cylinder(0.07, 0.05, 0.015, 10), c.coin, { at: [k * 0.78, 0.95, -0.05], rotate: [0, 0, Math.PI / 2] });
}

const builders: Record<HatName, (s: Sculpt) => void> = { fire };

/** Modelled around his head, but with its origin in the joint of his hair, which it swings with. */
export function createHat(name: HatName): THREE.BufferGeometry {
  const s = new Sculpt();
  s.group({ at: [0, -0.74, 0.1] }, () => builders[name](s));
  return s.build();
}

/** What he has on his head, and the hat that is on its way there. */
export class Headwear {
  /** All there are, so that none has to be prepared in the middle of the game. */
  readonly shapes = Object.fromEntries((Object.keys(builders) as HatName[]).map((name) => [name, createHat(name)])) as Record<HatName, THREE.BufferGeometry>;
  /** It has just landed on his head. */
  onLanded: (() => void) | null = null;

  private readonly worn: THREE.Mesh;
  private readonly flying: THREE.Mesh;
  private next: HatName | null = null;
  private time = 0;
  private flat = 1;
  private readonly spring = new Spring(320, 13);
  private readonly from = new THREE.Vector3();
  private readonly goal = new THREE.Vector3();

  constructor(scene: THREE.Scene, material: THREE.Material, private readonly rig: Rig) {
    const mesh = () => { const m = castSimpleShadow(new THREE.Mesh(this.shapes.fire, material)); m.receiveShadow = true; m.visible = false; return m; };
    this.worn = mesh();
    this.worn.name = 'hat';
    this.flying = mesh();
    rig.hair.add(this.worn);
    scene.add(this.flying);
  }

  get isWorn(): boolean { return this.worn.visible; }

  wear(name: HatName | null): void {
    this.worn.visible = name !== null;
    if (name) this.worn.geometry = this.shapes[name];
  }

  /** It leaps up from there, turns in the air and comes down on his head, wherever he runs meanwhile. */
  receive(name: HatName, { x, y, z }: { x: number; y: number; z: number }): void {
    if (this.next) this.wear(this.next); // the one before is not there yet
    this.next = name;
    this.time = 0;
    this.from.set(x, y, z);
    this.flying.geometry = this.shapes[name];
    this.flying.visible = true;
  }

  /** `heading` is where he looks, `loaded` whether somebody stands on his head. */
  update(dt: number, heading: number, loaded: boolean): void {
    this.flat = damp(this.flat, loaded ? FLAT : 1, 14, dt);
    const tall = clamp(this.flat * (1 + this.spring.update(0, dt)), 0.45, 1.35), wide = 1 + (1 - Math.min(1, tall)) * 0.25;
    this.worn.scale.set(wide, tall, wide);
    if (!this.next) return;
    this.time += dt;
    const k = Math.min(1, this.time / FLIGHT);
    this.rig.hair.getWorldPosition(this.goal);
    this.flying.position.lerpVectors(this.from, this.goal, k * k * (3 - 2 * k));
    this.flying.position.y += 4 * ARC * k * (1 - k);
    this.flying.rotation.set(0, heading + TURNS * Math.PI * 2 * (1 - k) ** 1.5, 0);
    this.flying.scale.setScalar(BUSTER_SCALE * Math.min(1, 0.3 + k * 3));
    if (k < 1) return;
    this.wear(this.next);
    this.next = null;
    this.flying.visible = false;
    this.spring.velocity -= 6;
    this.onLanded?.();
  }

  warm(visible: boolean): void { this.flying.visible = visible || this.next !== null; this.flying.frustumCulled = !visible; }
}
