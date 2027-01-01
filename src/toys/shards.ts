import * as THREE from 'three';
import { palette as c } from '../config/palette';
import { castSimpleShadow, insideOut, Sculpt } from '../render/geometry';
import type { Materials } from '../render/materials';

const COUNT = 12, GRAVITY = 24;
/** Seconds until they shrink away, and how long that takes. They lie there until the hat has been seen. */
const LIFETIME = 2.6, SHRINK = 0.35;

/** A bent piece of the shell, pink on the outside and pale on the inside. */
function shard(): THREE.BufferGeometry {
  const s = new Sculpt(), patch = (r: number) => new THREE.SphereGeometry(r, 4, 4, -0.48, 0.96, Math.PI / 2 - 0.45, 0.9).translate(r, 0, 0);
  const plain = (g: THREE.BufferGeometry, shadow: THREE.BufferGeometry | null) => { g.userData = { shadow }; return g; };
  return s.put(plain(patch(0.8), patch(0.8)), 0xffffff).put(plain(insideOut(patch(0.74).translate(0.06, 0, 0)), null), 0xffd9e8).build();
}

let shape: THREE.BufferGeometry | null = null;

interface Shard { at: THREE.Vector3; v: THREE.Vector3; turn: THREE.Quaternion; axis: THREE.Vector3; spin: number; size: number }

/** What is left of the piggy bank: big pieces that fly apart and lie around for a moment. Only to look at. */
export class Shards {
  readonly mesh: THREE.InstancedMesh;
  private readonly pieces: Shard[];
  private age = Infinity;
  private floor = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();

  constructor(scene: THREE.Scene, materials: Materials) {
    this.mesh = castSimpleShadow(new THREE.InstancedMesh(shape ??= shard(), materials.plasticSwarm, COUNT));
    for (let i = 0; i < COUNT; i++) this.mesh.setColorAt(i, new THREE.Color(i % 3 ? c.pig : c.pigDark));
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.customDepthMaterial = new THREE.MeshDepthMaterial(); // its own, for the same reason that the crabs have one
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.pieces = Array.from({ length: COUNT }, () => ({ at: new THREE.Vector3(), v: new THREE.Vector3(), turn: new THREE.Quaternion(), axis: new THREE.Vector3(), spin: 0, size: 1 }));
  }

  /** Apart in all directions from where the piggy bank stood. */
  burst(x: number, z: number, floor: number): void {
    this.age = 0;
    this.floor = floor;
    this.pieces.forEach((p, i) => {
      const a = (i / COUNT) * Math.PI * 2 + Math.random() * 0.4, high = i % 2, out = 3.2 + Math.random() * 2.2;
      p.at.set(x + Math.cos(a) * 0.5, floor + 0.7 + high * 0.6, z + Math.sin(a) * 0.5);
      p.v.set(Math.cos(a) * out, 4 + high * 2.5 + Math.random() * 2, Math.sin(a) * out);
      p.turn.setFromEuler(new THREE.Euler(0, -a, high * 0.7));
      p.axis.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      p.spin = 7 + Math.random() * 6;
      p.size = 0.75 + Math.random() * 0.45;
    });
  }

  clear(): void { this.age = Infinity; this.mesh.visible = false; }

  update(dt: number): void {
    this.age += dt;
    this.mesh.visible = this.age < LIFETIME + SHRINK;
    if (!this.mesh.visible) return;
    const shrunk = Math.min(1, Math.max(0.001, 1 - (this.age - LIFETIME) / SHRINK));
    this.pieces.forEach((p, i) => {
      const low = this.floor + 0.14;
      p.v.y -= GRAVITY * dt;
      p.at.addScaledVector(p.v, dt);
      if (p.at.y < low && p.v.y < 0) { p.at.y = low; p.v.y *= p.v.y < -2 ? -0.35 : 0; p.v.x *= 0.5; p.v.z *= 0.5; p.spin *= 0.4; }
      p.turn.premultiply(this.q.setFromAxisAngle(p.axis, p.spin * dt));
      this.mesh.setMatrixAt(i, this.m.compose(p.at, p.turn, this.s.setScalar(p.size * shrunk)));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  warm(visible: boolean): void { this.mesh.visible = visible; }
}
