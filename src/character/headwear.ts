import * as THREE from 'three';
import { cameraOffset } from '../camera/cameraOffset';
import { palette as c } from '../config/palette';
import type { HatName } from '../config/savings';
import { tuning } from '../config/tuning';
import { angleDelta, clamp, damp } from '../core/math';
import { Spring } from '../core/spring';
import { DRAW_ORDER } from '../fx/drawOrder';
import { castSimpleShadow } from '../render/geometry';
import { BUSTER_SCALE } from './busterModel';
import { BLADES_AT, hatShapes, type HatShapes } from './hats';
import type { Rig } from './rig';

/**
 * Seconds that a new hat waits for the flash to go out, takes to rise out of the broken piggy bank, hangs there to be seen, and flies to his head. One thing at a time:
 * a child has to see that it came from in there and that it is for him.
 */
const WAIT = 0.25, RISE = 0.7, SHOW = 1.15, FLY = 0.6;
/** How high up it hangs, how much bigger it is meanwhile, and how high it leaps on its way to him. */
const HEIGHT = 2.7, LARGE = 1.45, ARC = 0.9;
/** Seconds between the times it glitters. */
const SHINES = 0.38;
/** What is left of the height of a hat under the feet of somebody he carries, and the least share of it. */
const ROOM = 0.47, FLATTEST = 0.34;

const FORWARD = new THREE.Vector3(0, 0, 1), AWAY = cameraOffset.clone().normalize().negate();

/** Pointed rays all around, every other one shorter and paler. */
function sunburst(): THREE.BufferGeometry {
  const RAYS = 14, position: number[] = [], color: number[] = [];
  for (let i = 0; i < RAYS; i++) {
    const a = (i / RAYS) * Math.PI * 2, half = (Math.PI / RAYS) * 0.62, far = i % 2 ? 1.5 : 2, near = 0.5, { r, g, b } = new THREE.Color(i % 2 ? c.white : c.coinLight);
    position.push(Math.cos(a - half * 0.2) * near, Math.sin(a - half * 0.2) * near, 0, Math.cos(a - half) * far, Math.sin(a - half) * far, 0, Math.cos(a + half) * far, Math.sin(a + half) * far, 0);
    for (let j = 0; j < 3; j++) color.push(r, g, b);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  shape.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return shape;
}

/** One for everybody. */
let shine: THREE.BufferGeometry | null = null, glow: THREE.Material | null = null;

/** What he has on his head, and the hat that is on its way there. */
export class Headwear {
  /** How far a new hat has come, and where it is. */
  onShow: ((what: 'rise' | 'shine' | 'land' | 'swap' | 'off', at: THREE.Vector3) => void) | null = null;

  private on: HatName | null = null;
  private readonly blades: THREE.Mesh;
  private readonly worn: THREE.Mesh;
  private readonly flying: THREE.Mesh;
  /** Shine behind a new hat. The view never turns, so it can always face the same way. */
  private readonly rays: THREE.Mesh;
  private readonly facing = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(cameraOffset, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)));
  private readonly turn = new THREE.Quaternion();
  private next: HatName | null = null;
  private time = 0;
  private shines = 0;
  private flat = 1;
  private flattest = 1;
  private readonly spring = new Spring(320, 13);
  private readonly from = new THREE.Vector3();
  private readonly goal = new THREE.Vector3();

  constructor(scene: THREE.Scene, material: THREE.Material, private readonly rig: Rig, private readonly shapes: HatShapes = hatShapes()) {
    const mesh = () => { const m = castSimpleShadow(new THREE.Mesh(shapes.hats.fire, material)); m.receiveShadow = true; m.visible = false; m.renderOrder = DRAW_ORDER.buster; return m; };
    this.worn = mesh();
    this.worn.name = 'hat';
    this.flying = mesh();
    rig.hair.add(this.worn);
    this.blades = mesh();
    this.blades.geometry = shapes.blades;
    this.blades.position.set(...BLADES_AT);
    this.worn.add(this.blades);
    this.rays = new THREE.Mesh(shine ??= sunburst(), glow ??= new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false, side: THREE.DoubleSide }));
    this.rays.visible = false;
    scene.add(this.flying, this.rays);
  }

  /** What he has on, or will have in a moment. */
  get hat(): HatName | null { return this.next ?? this.on; }
  get isWorn(): boolean { return this.worn.visible; }

  /** Without anybody noticing. */
  wear(name: HatName | null): void {
    this.on = name;
    this.worn.visible = name !== null;
    this.blades.visible = name === 'propeller';
    if (!name) return;
    const shape = this.worn.geometry = name === 'propeller' ? this.shapes.bare : this.shapes.hats[name];
    if (!shape.boundingBox) shape.computeBoundingBox();
    this.flattest = clamp(ROOM / shape.boundingBox!.max.y, FLATTEST, 1);
  }

  /** Another one of his, or none: at once, and instead of any that is on its way. */
  change(name: HatName | null): void {
    this.cancel();
    this.wear(name);
    this.spring.velocity = name ? -7 : 0;
    this.rig.hair.getWorldPosition(this.goal);
    this.onShow?.(name ? 'swap' : 'off', this.goal);
  }

  /** Forgets the one that is on its way. */
  cancel(): void { this.next = null; this.flying.visible = this.rays.visible = false; }

  /** It rises from there, shows itself off and comes down on his head, wherever he runs meanwhile. */
  receive(name: HatName, { x, y, z }: { x: number; y: number; z: number }): void {
    if (this.next) this.wear(this.next); // the one before is not there yet
    this.next = name;
    this.time = -WAIT;
    this.shines = 0;
    this.from.set(x, y, z);
    this.flying.geometry = this.shapes.hats[name];
    this.flying.visible = false;
  }

  /** `heading` is where he looks, `loaded` whether somebody stands on his head. */
  update(dt: number, heading: number, loaded: boolean, speed = 0): void {
    this.blades.rotation.y += (2.5 + speed * 3.2) * dt;
    this.flat = damp(this.flat, loaded ? this.flattest : 1, 14, dt);
    const tall = clamp(this.flat * (1 + this.spring.update(0, dt)), FLATTEST, 1.35), wide = 1 + (1 - Math.min(1, tall)) * 0.25;
    this.worn.scale.set(wide, tall, wide);
    if (this.next) this.present(this.next, dt, heading);
  }

  private present(name: HatName, dt: number, heading: number): void {
    const { flying, rays, from, goal } = this, { yaw } = tuning.camera;
    this.time += dt;
    if (this.time < 0) return;
    if (!flying.visible) { flying.visible = true; this.onShow?.('rise', from); }
    const up = clamp(this.time / RISE, 0, 1), shown = clamp((this.time - RISE) / SHOW, 0, 1), k = clamp((this.time - RISE - SHOW) / FLY, 0, 1), fly = k * k * (3 - 2 * k);
    const rise = up * up * (3 - 2 * up), hover = Math.sin(shown * Math.PI * 3) * 0.07;
    flying.position.set(from.x, from.y + (HEIGHT - from.y) * rise + hover, from.z);
    this.rig.hair.getWorldPosition(goal);
    flying.position.lerp(goal, fly);
    flying.position.y += 4 * ARC * k * (1 - k);
    // Once around for everybody to see, and then with its front towards the child.
    const turned = clamp(this.time / (RISE + SHOW * 0.75), 0, 1);
    flying.rotation.set(0.12 * (1 - fly), yaw - Math.PI * 2 * (1 - turned) ** 2 + angleDelta(yaw, heading) * fly, 0);
    flying.scale.setScalar(BUSTER_SCALE * (0.5 + 0.5 * up) * (1 + (LARGE - 1) * up * (1 - fly)));
    const light = clamp((this.time - RISE * 0.6) / 0.25, 0, 1) * (1 - clamp(k * 3, 0, 1));
    rays.visible = light > 0;
    rays.position.copy(flying.position).addScaledVector(AWAY, 1.1).setY(rays.position.y + 0.25);
    rays.quaternion.copy(this.facing).multiply(this.turn.setFromAxisAngle(FORWARD, this.time * 0.9));
    rays.scale.setScalar(Math.max(0.001, light * (1 + 0.06 * Math.sin(this.time * 9))));
    if (up === 1 && k === 0 && this.time - RISE >= this.shines * SHINES) { this.shines++; this.onShow?.('shine', flying.position); }
    if (k < 1) return;
    this.wear(name);
    this.next = null;
    flying.visible = false;
    this.spring.velocity -= 7;
    this.onShow?.('land', goal);
  }

  warm(visible: boolean): void { this.blades.visible = visible || this.on === 'propeller'; this.rays.visible = visible; this.rays.frustumCulled = !visible; this.flying.visible = visible || this.next !== null; this.flying.frustumCulled = !visible; }
}
