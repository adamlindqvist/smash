import * as THREE from 'three';
import type { Emitter } from '../core/events';
import { volcanoTops } from '../destruction/defs/dino';
import type { Destructible } from '../destruction/destructible';
import { Sculpt, sphere } from '../render/geometry';
import type { Materials } from '../render/materials';
import { groundHeight } from '../world/layout';

const PUFFS = 8, RISES = 5.2, LASTS = 6.5;

/** What goes on in the top of the volcano: smoke all the time, and now and then a small eruption, or a larger one for every blow. */
export class Crater {
  readonly mesh: THREE.InstancedMesh;
  private readonly volcano: Destructible | undefined;
  private readonly m = new THREE.Matrix4();
  private time = 0;
  private next = 5;
  private stage = 0;
  /** How much it smokes: less and less when there is nothing left of it. */
  private smoking = 1;

  constructor(scene: THREE.Scene, materials: Materials, private readonly events: Emitter, objects: readonly Destructible[]) {
    this.volcano = objects.find((o) => o.def.kind === 'volcano');
    this.mesh = new THREE.InstancedMesh(new Sculpt().put(sphere(1, 11), 0xf1ecee).build(), materials.groundSwarm, PUFFS);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const { x, z } = this.volcano?.spot ?? { x: 0, z: 0 };
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(x + 1, 7.5, z), 5);
    for (let i = 0; i < PUFFS; i++) this.mesh.setColorAt(i, new THREE.Color().setScalar(0.86 + (i % 3) * 0.07));
    scene.add(this.mesh);
  }

  /** `people` are all those who might be standing up there. */
  update(dt: number, player: { x: number; z: number }, people: readonly { x: number; y: number; z: number }[]): void {
    const { volcano } = this;
    this.mesh.visible = false;
    if (!volcano) return;
    const { x, z } = volcano.spot, ground = groundHeight(x, z), far = Math.hypot(player.x - x, player.z - z), top = volcanoTops[volcano.stage] ?? 0;
    if (volcano.stage > this.stage && volcano.canBeHit && far < 22) this.erupt(1.1, ground + top, x, z);
    this.stage = volcano.stage;
    if (far > 24) return;
    this.time += dt;
    if (volcano.isWhole && far < 14 && (this.next -= dt) < 0) { this.next = 9 + Math.random() * 6; this.erupt(0.7, ground + top, x, z); }
    // Nobody could be seen in the middle of the smoke, so whoever stands on top keeps it in.
    const plugged = people.some((p) => p.y > ground + top - 0.5 && Math.hypot(p.x - x, p.z - z) < 2);
    this.smoking += ((volcano.canBeHit && !plugged ? 1 : 0) - this.smoking) * Math.min(1, dt * 2);
    if (this.smoking < 0.02) return;
    this.mesh.visible = true;
    for (let i = 0; i < PUFFS; i++) {
      // Each swells on its way up and shrinks to nothing at the end. The wind blows from the west.
      const t = (this.time / LASTS + i / PUFFS) % 1, size = this.smoking * (0.28 + 0.85 * t) * Math.min(1, t * 7) * Math.min(1, (1 - t) * 3.2);
      this.mesh.setMatrixAt(i, this.m.makeScale(size, size, size).setPosition(x + Math.sin(i * 2.4 + t * 2) * 0.35 + 2.2 * t * t, ground + top + 0.15 + RISES * t, z - 0.9 * t + Math.cos(i * 3.1) * 0.25));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  private erupt(seconds: number, y: number, x: number, z: number): void { this.events.emit('fountain', { x, y: y + 0.2, z, seconds, lava: true }); }
}
