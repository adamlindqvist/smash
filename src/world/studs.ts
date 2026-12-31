import * as THREE from 'three';
import { lathe } from '../render/geometry';

export const STUD_SPACING = 0.34;
/** Chunks farther from the camera than this use the simple stud; the difference cannot be seen there. */
const DETAIL_DISTANCE = 11.5;
/** Beyond this they are smaller than a pixel or two. */
const HIDE_DISTANCE = 25;

/** Open-bottomed stud whose base is darker: a baked contact shadow, so studs need no real one. */
function studGeometry(detailed: boolean): THREE.BufferGeometry {
  const g = detailed ? lathe([[0.112, 0], [0.108, 0.078], [0.084, 0.1], [0, 0.1]], 10) : lathe([[0.112, 0], [0.1, 0.1], [0, 0.1]], 6);
  const p = g.attributes.position!, color = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) color.fill(p.getY(i) < 0.01 ? 0.5 : 1, i * 3, i * 3 + 3);
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  return g;
}

export interface Stud { x: number; y: number; z: number; color: number }

/** Thousands of studs in instanced chunks: those out of view are skipped, those far away are simplified. */
export class StudField {
  readonly group = new THREE.Group();
  private readonly chunks: { centre: THREE.Vector3; near: THREE.InstancedMesh; far: THREE.InstancedMesh }[] = [];

  constructor(studs: readonly Stud[], material: THREE.Material, chunkSize = 5) {
    const cells = new Map<string, Stud[]>();
    for (const stud of studs) {
      const key = `${Math.floor(stud.x / chunkSize)},${Math.floor(stud.z / chunkSize)}`, list = cells.get(key);
      if (list) list.push(stud); else cells.set(key, [stud]);
    }
    const detailed = studGeometry(true), simple = studGeometry(false), m = new THREE.Matrix4(), color = new THREE.Color();
    for (const list of cells.values()) {
      const make = (geometry: THREE.BufferGeometry) => {
        const mesh = new THREE.InstancedMesh(geometry, material, list.length);
        list.forEach((s, i) => {
          mesh.setMatrixAt(i, m.makeTranslation(s.x, s.y, s.z));
          mesh.setColorAt(i, color.set(s.color));
        });
        mesh.receiveShadow = true;
        mesh.computeBoundingSphere();
        this.group.add(mesh);
        return mesh;
      };
      const near = make(detailed), far = make(simple);
      this.chunks.push({ centre: near.boundingSphere!.center, near, far });
    }
  }

  update(camera: THREE.Vector3): void {
    for (const { centre, near, far } of this.chunks) {
      const d = centre.distanceToSquared(camera);
      near.visible = d < DETAIL_DISTANCE ** 2;
      far.visible = !near.visible && d < HIDE_DISTANCE ** 2;
    }
  }
}
