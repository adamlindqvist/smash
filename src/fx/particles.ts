import * as THREE from 'three';
import { palette as c } from '../config/palette';
import { DRAW_ORDER } from './drawOrder';
import { cylinder, extrude, Sculpt, sphere } from '../render/geometry';

const matrix = new THREE.Matrix4(), position = new THREE.Vector3(), scale = new THREE.Vector3(), turn = new THREE.Quaternion(), euler = new THREE.Euler(), color = new THREE.Color();
const random = (min: number, max: number) => min + Math.random() * (max - min);

interface Particle { life: number; time: number; size: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; rx: number; ry: number; spin: number; floor: number }

/** Fixed-size swarm drawn in a single call. New particles replace the oldest. */
abstract class Swarm {
  readonly mesh: THREE.InstancedMesh;
  protected readonly items: Particle[];
  private next = 0;
  private stirred = false;

  constructor(scene: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, capacity: number) {
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = DRAW_ORDER.bits;
    for (let i = 0; i < capacity; i++) this.mesh.setColorAt(i, color.set(0xffffff));
    this.mesh.count = 0;
    scene.add(this.mesh);
    this.items = Array.from({ length: capacity }, () => ({ life: 0, time: 1, size: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, spin: 0, floor: 0 }));
  }

  /** With a `delay` it waits that many seconds, unseen, before it sets off. */
  protected add(p: Omit<Particle, 'time'>, tint?: number, delay = 0): void {
    const i = this.next++ % this.items.length;
    Object.assign(this.items[i]!, p, { time: p.life, life: p.life + delay });
    this.stirred = true;
    if (tint !== undefined) {
      this.mesh.setColorAt(i, color.set(tint));
      this.mesh.instanceColor!.needsUpdate = true;
    }
  }

  update(dt: number): void {
    if (this.mesh.count === 0 && !this.stirred) return; // nothing in the air
    this.stirred = false;
    let last = 0;
    this.items.forEach((p, i) => {
      p.life -= dt;
      if (p.life > p.time) { last = i + 1; scale.setScalar(0); }
      else if (p.life > 0) {
        this.move(p, dt);
        last = i + 1;
        scale.setScalar(p.size * this.sizeOver(1 - p.life / p.time));
      } else scale.setScalar(0);
      matrix.compose(position.set(p.x, p.y, p.z), turn.setFromEuler(euler.set(p.rx, p.ry, 0)), scale);
      this.mesh.setMatrixAt(i, matrix);
    });
    this.mesh.count = last;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  warm(visible: boolean): void { this.mesh.count = visible ? 1 : 0; }

  protected abstract move(p: Particle, dt: number): void;
  /** Size over the particle's life, 0 at birth and 1 at death. */
  protected abstract sizeOver(t: number): number;
}

/** Cartoon dust: solid white cotton balls that swell and shrink instead of fading. */
export class Dust extends Swarm {
  constructor(scene: THREE.Object3D) {
    super(scene, sphere(1, 10), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, emissive: 0xffffff, emissiveIntensity: 0.12 }), 72);
  }

  /** A puff made of a few overlapping balls. */
  puff(x: number, y: number, z: number, size: number, vx: number, vz: number, balls = 4): void {
    for (let i = 0; i < balls; i++) {
      const a = (i / balls) * Math.PI * 2 + random(-0.4, 0.4), r = i === 0 ? 0 : size * 0.75;
      this.add({
        life: random(0.42, 0.7), size: size * (i === 0 ? 0.8 : random(0.45, 0.65)), x: x + Math.cos(a) * r, y: y + size * 0.45 + (i === 0 ? size * 0.35 : 0), z: z + Math.sin(a) * r,
        vx: vx * random(0.8, 1.2) + Math.cos(a) * size, vy: random(0.3, 0.8), vz: vz * random(0.8, 1.2) + Math.sin(a) * size, rx: 0, ry: 0, spin: 0, floor: y,
      });
    }
  }

  protected move(p: Particle, dt: number): void {
    const drag = Math.exp(-5 * dt);
    p.vx *= drag; p.vz *= drag;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
  }
  protected sizeOver(t: number): number { return t < 0.22 ? 0.35 + 0.65 * Math.sin((t / 0.22) * Math.PI * 0.5) : 1 - ((t - 0.22) / 0.78) ** 2; }
}

/** Handfuls of tiny bricks. Pure decoration: they follow a simple throw and one bounce, without the physics engine. */
export class Debris extends Swarm {
  constructor(scene: THREE.Object3D, material: THREE.Material) {
    const s = new Sculpt();
    // As plain as can be: it is tiny, gone in a second, and there may be a hundred of them.
    s.put(new THREE.BoxGeometry(0.2, 0.14, 0.2), 0xffffff).put(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 6), 0xffffff, { at: [0, 0.09, 0] });
    super(scene, s.build(), material, 110);
  }

  throw(count: number, x: number, y: number, z: number, dirX: number, dirZ: number, power: number, floor: number, colors: readonly number[]): void {
    for (let i = 0; i < count; i++) {
      const a = random(0, Math.PI * 2), out = random(1, 4) * power;
      this.add({
        life: random(0.8, 1.5), size: random(0.6, 1.15), x, y: y + random(-0.2, 0.4), z,
        vx: Math.cos(a) * out + dirX * random(1, 5) * power, vy: random(3, 8) * power, vz: Math.sin(a) * out + dirZ * random(1, 5) * power,
        rx: random(0, 6), ry: random(0, 6), spin: random(-14, 14), floor: floor + 0.07,
      }, colors[Math.floor(Math.random() * colors.length)]!);
    }
  }

  protected move(p: Particle, dt: number): void {
    p.vy -= 24 * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    p.rx += p.spin * dt; p.ry += p.spin * 0.6 * dt;
    if (p.y < p.floor && p.vy < 0) {
      p.y = p.floor;
      p.vy *= -0.38; p.vx *= 0.55; p.vz *= 0.55; p.spin *= 0.4;
    }
  }
  protected sizeOver(t: number): number { return t < 0.75 ? 1 : 1 - (t - 0.75) / 0.25; }
}

/** Leaves that tumble slowly to the ground. */
export class Leaves extends Swarm {
  constructor(scene: THREE.Object3D, material: THREE.Material) {
    super(scene, new Sculpt().put(sphere(1, 7), 0xffffff, { scale: [0.12, 0.025, 0.07] }).build(), material, 90);
  }

  shed(count: number, x: number, y: number, z: number, spread: number, dirX: number, dirZ: number, floor: number, colors: readonly number[]): void {
    for (let i = 0; i < count; i++) {
      const a = random(0, Math.PI * 2), r = random(0, spread);
      this.add({
        life: random(1.3, 2.4), size: random(0.8, 1.5), x: x + Math.cos(a) * r, y: y + random(-0.6, 0.8), z: z + Math.sin(a) * r,
        vx: Math.cos(a) * random(0.5, 2.6) + dirX * 1.6, vy: random(0.5, 3.2), vz: Math.sin(a) * random(0.5, 2.6) + dirZ * 1.6,
        rx: random(0, 6), ry: random(0, 6), spin: random(3, 8), floor: floor + 0.03,
      }, colors[i % 3]);
    }
  }

  protected move(p: Particle, dt: number): void {
    const drag = Math.exp(-1.6 * dt);
    p.vx *= drag; p.vz *= drag;
    p.vy = Math.max(p.vy - 6 * dt, -1.5);
    p.y = Math.max(p.floor, p.y + p.vy * dt);
    if (p.y === p.floor) return;
    p.x += (p.vx + Math.sin(p.life * 7) * 0.7) * dt; p.z += p.vz * dt;
    p.rx += p.spin * dt; p.ry += p.spin * 0.7 * dt;
  }
  protected sizeOver(t: number): number { return t < 0.8 ? 1 : 1 - (t - 0.8) / 0.2; }
}

/** Fat cartoon water drops. */
export class Drops extends Swarm {
  constructor(scene: THREE.Object3D, material: THREE.Material) {
    super(scene, new Sculpt().put(sphere(1, 8), 0xffffff).build(), material, 260);
  }

  /** Straight up and out, like a fountain. */
  spout(x: number, y: number, z: number, strength: number): void {
    const a = random(0, Math.PI * 2), out = random(0.3, 1.7);
    this.add({
      life: random(0.85, 1.1), size: random(0.07, 0.15), x, y, z, vx: Math.cos(a) * out, vy: random(8.5, 10.5) * strength, vz: Math.sin(a) * out,
      rx: 0, ry: 0, spin: 0, floor: y - 0.1,
    }, Math.random() < 0.3 ? c.white : c.water);
  }

  splash(count: number, x: number, y: number, z: number, power = 1): void {
    for (let i = 0; i < count; i++) {
      const a = random(0, Math.PI * 2), out = random(1.5, 5) * power;
      this.add({ life: random(0.5, 0.9), size: random(0.07, 0.16), x, y, z, vx: Math.cos(a) * out, vy: random(3, 8) * power, vz: Math.sin(a) * out, rx: 0, ry: 0, spin: 0, floor: y - 0.1 }, i % 3 ? c.water : c.white);
    }
  }

  protected move(p: Particle, dt: number): void {
    p.vy -= 20 * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (p.y < p.floor && p.vy < 0) { p.y = p.floor; p.vy *= -0.25; p.vx *= 0.5; p.vz *= 0.5; }
  }
  protected sizeOver(t: number): number { return t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3; }
}

const COIN_TIME = 0.85;

/** A gold coin with a star on both sides, standing on its edge. */
function coinGeometry(): THREE.BufferGeometry {
  const star = new THREE.Shape(Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.105 : 0.23;
    return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);
  }));
  const face: [number, number, number] = [Math.PI / 2, 0, 0];
  return new Sculpt().put(cylinder(0.42, 0.11, 0.03, 22), c.coinEdge, { rotate: face }).put(cylinder(0.34, 0.14, 0.02, 22), c.coin, { rotate: face })
    .put(extrude(star, 0.2, 0.02), c.coinLight).build();
}

/** Coins that jump out of what was smashed, spin in the air and are gone. Nobody has to pick them up. */
export class Coins extends Swarm {
  constructor(scene: THREE.Object3D, material: THREE.Material) { super(scene, coinGeometry(), material, 40); }

  /** One goes straight up; several follow each other out in a circle. */
  pop(count: number, x: number, y: number, z: number): void {
    const from = random(0, Math.PI * 2);
    for (let i = 0; i < count; i++) {
      const a = from + (i / count) * Math.PI * 2, out = count > 1 ? 1 : 0;
      this.add({
        life: COIN_TIME, size: 1, x: x + Math.cos(a) * out * 0.35, y, z: z + Math.sin(a) * out * 0.35,
        vx: Math.cos(a) * out * 1.5, vy: 6.4, vz: Math.sin(a) * out * 1.5, rx: 0, ry: random(0, 3), spin: 13, floor: 0,
      }, undefined, i * 0.055);
    }
  }

  protected move(p: Particle, dt: number): void {
    p.vy -= 15 * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    p.ry += p.spin * dt;
  }
  protected sizeOver(t: number): number { return t < 0.12 ? 0.4 + 0.6 * (t / 0.12) : t < 0.8 ? 1 : 1 - ((t - 0.8) / 0.2) ** 2; }
}
