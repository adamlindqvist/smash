import * as THREE from 'three';
import type { Materials } from '../render/materials';
import { DRAW_ORDER } from '../fx/drawOrder';
import { createBrickGeometry } from './defs/car';
import type { FragmentPool, Launch } from './fragments';

/** A shared handful of loose bricks that take on the colour of whatever they fly out of. */
export class LooseBricks {
  private readonly meshes: THREE.Mesh[] = [];
  private readonly geometries = new Map<string, THREE.BufferGeometry>();
  private next = 0;

  /** `colors` lists every colour that will be asked for, so that nothing has to be created during play. */
  constructor(scene: THREE.Scene, materials: Materials, private readonly fragments: FragmentPool, colors: Iterable<number>, count = 14) {
    for (const color of new Set(colors)) for (const size of [1, 2] as const) this.geometries.set(`${color},${size}`, createBrickGeometry(size, color));
    const any = this.geometries.values().next().value!;
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(any, materials.plastic);
      mesh.receiveShadow = true; // too small and quick for anyone to miss their shadows
      mesh.visible = false;
      mesh.renderOrder = DRAW_ORDER.bits;
      scene.add(mesh);
      this.meshes.push(mesh);
    }
  }

  /** One of every shape that may turn up later. */
  get shapes(): THREE.BufferGeometry[] { return [...this.geometries.values()]; }

  launch(at: THREE.Vector3, color: number, launch: Launch): void {
    const i = this.next++, mesh = this.meshes[i % this.meshes.length]!;
    this.fragments.reclaim(mesh);
    mesh.geometry = this.geometries.get(`${color},${1 + (i % 2)}`)!;
    mesh.scale.setScalar(1);
    mesh.position.copy(at);
    mesh.rotation.set(i * 1.3, i * 2.1, i * 0.7);
    this.fragments.launch(mesh, launch);
  }
}
