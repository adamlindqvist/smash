import * as THREE from 'three';
import { lathe } from '../render/geometry';
import { dropUnseen } from '../render/unseen';

export const STUD_SPACING = 0.34;
/** Chunks farther from the camera than this use the simple stud; the difference cannot be seen there. */
const DETAIL_DISTANCE = 11.5;

type Shape = 'detailed' | 'simple' | 'plain';

/** Open-bottomed stud whose base is darker: a baked contact shadow, so studs need no real one. */
function studGeometry(shape: Shape): THREE.BufferGeometry {
  const g = shape === 'detailed' ? lathe([[0.112, 0], [0.108, 0.078], [0.084, 0.1], [0, 0.1]], 10) : shape === 'simple' ? lathe([[0.112, 0], [0.1, 0.092], [0, 0.1]], 8) : plainStud();
  const p = g.attributes.position!, color = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) color.fill(p.getY(i) < 0.01 ? 0.5 : 1, i * 3, i * 3 + 3);
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  return dropUnseen(g);
}

/** Six sides and a lid of four triangles. The sides that nobody sees are dropped later. */
function plainStud(): THREE.BufferGeometry {
  const sides = 6, position: number[] = [], index: number[] = [];
  for (const [r, y] of [[0.114, 0], [0.104, 0.097]] as const) for (let i = 0; i < sides; i++) position.push(Math.sin((i / sides) * Math.PI * 2) * r, y, Math.cos((i / sides) * Math.PI * 2) * r);
  for (let i = 0; i < sides; i++) { const j = (i + 1) % sides; index.push(i, j, sides + j, i, sides + j, sides + i); }
  for (let i = 1; i < sides - 1; i++) index.push(sides, sides + i, sides + i + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

export interface Stud { x: number; y: number; z: number; color: number }

/** Thousands of studs in instanced chunks: those out of view are skipped, those far away are simplified. */
export class StudField {
  readonly group = new THREE.Group();
  private warming = false;
  private readonly shapes = { detailed: studGeometry('detailed'), simple: studGeometry('simple'), plain: studGeometry('plain') };
  private readonly chunks: { centre: THREE.Vector3; near: THREE.InstancedMesh; far: THREE.InstancedMesh }[] = [];

  constructor(studs: readonly Stud[], material: THREE.Material, chunkSize: (stud: Stud) => number = () => 5) {
    const cells = new Map<string, Stud[]>();
    for (const stud of studs) {
      const size = chunkSize(stud), key = `${size},${Math.floor(stud.x / size)},${Math.floor(stud.z / size)}`, list = cells.get(key);
      if (list) list.push(stud); else cells.set(key, [stud]);
    }
    const { detailed, simple } = this.shapes, m = new THREE.Matrix4(), color = new THREE.Color();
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

  /** Every stud one step simpler than usual. */
  setPlain(plain: boolean): void {
    const { detailed, simple, plain: plainest } = this.shapes;
    for (const { near, far } of this.chunks) {
      near.geometry = plain ? simple : detailed;
      far.geometry = plain ? plainest : simple;
    }
  }

  /** Both versions of every chunk, until `update` chooses again. */
  warm(visible: boolean): void {
    this.warming = visible;
    if (visible) for (const { near, far } of this.chunks) near.visible = far.visible = true;
  }

  update(camera: THREE.Vector3): void {
    if (this.warming) return;
    for (const { centre, near, far } of this.chunks) {
      near.visible = centre.distanceToSquared(camera) < DETAIL_DISTANCE ** 2;
      far.visible = !near.visible;
    }
  }
}
