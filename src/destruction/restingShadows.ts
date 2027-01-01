import * as THREE from 'three';
import { castSimpleShadow } from '../render/geometry';

/** What is needed of a thing: the shape with its shadow in it, where it stands, and everywhere it may be rebuilt. */
interface Caster { readonly def: { whole: THREE.BufferGeometry }; readonly root: THREE.Object3D; readonly places: readonly { x: number; z: number }[] }
interface Slot { shape: THREE.BufferGeometry; firstVertex: number; vertices: number; firstIndex: number; indices: number; placed: THREE.Matrix4 | null }

const v = new THREE.Vector3();

/** Holds all of them, wherever they are rebuilt. */
function around(casters: readonly Caster[]): THREE.Sphere {
  const box = new THREE.Box3();
  for (const { def, places } of casters) {
    if (!def.whole.boundingSphere) def.whole.computeBoundingSphere();
    const { center, radius } = def.whole.boundingSphere!, reach = center.length() + radius;
    for (const { x, z } of places) box.expandByPoint(v.set(x - reach, 0, z - reach)).expandByPoint(v.set(x + reach, reach, z + reach));
  }
  return box.getBoundingSphere(new THREE.Sphere());
}

/** Has these numbers sent to the graphics chip, in one stretch together with what already waits. */
function send(attribute: THREE.BufferAttribute, start: number, count: number): void {
  const [waiting] = attribute.updateRanges;
  if (waiting) {
    const end = Math.max(waiting.start + waiting.count, start + count);
    waiting.start = Math.min(waiting.start, start);
    waiting.count = end - waiting.start;
  } else attribute.addUpdateRange(start, count);
  attribute.needsUpdate = true;
}

/** So large are the squares of the world whose shadows are drawn together. */
const SQUARE = 18;

/**
 * The shadows of everything that is whole and stands still, drawn a whole neighbourhood at a time. One by one they would be
 * a third of all draw calls.
 */
export class RestingShadows {
  private readonly squares = new Map<Caster, Square>();

  constructor(scene: THREE.Scene, material: THREE.Material, casters: readonly Caster[]) {
    const groups = new Map<string, Caster[]>();
    for (const caster of casters) {
      const { x, z } = caster.places[0]!, key = `${Math.floor(x / SQUARE)},${Math.floor(z / SQUARE)}`, group = groups.get(key);
      if (group) group.push(caster); else groups.set(key, [caster]);
    }
    for (const group of groups.values()) {
      const square = new Square(material, group);
      scene.add(square.mesh);
      for (const caster of group) this.squares.set(caster, square);
    }
  }

  get meshes(): THREE.Mesh[] { return [...new Set(this.squares.values())].map((s) => s.mesh); }

  /** Takes over the shadow of something that has come to rest, or gives it back. */
  show(caster: Caster, visible: boolean): void { this.squares.get(caster)?.show(caster, visible); }
}

class Square {
  readonly mesh: THREE.Mesh;
  private readonly slots = new Map<Caster, Slot>();
  private readonly position: THREE.BufferAttribute;
  private readonly index: THREE.BufferAttribute;

  constructor(material: THREE.Material, casters: readonly Caster[]) {
    let vertices = 0, indices = 0;
    for (const caster of casters) {
      const { whole } = caster.def, { start, count } = whole.userData.shadowRange as { start: number; count: number };
      if (count === 0) continue;
      // The stand-ins come last in the buffers, corners and all.
      let first = Infinity;
      for (let i = start; i < start + count; i++) first = Math.min(first, whole.index!.getX(i));
      const slot = { shape: whole, firstVertex: vertices, vertices: whole.attributes.position!.count - first, firstIndex: indices, indices: count, placed: null };
      this.slots.set(caster, slot);
      vertices += slot.vertices;
      indices += count;
    }
    this.position = new THREE.BufferAttribute(new Float32Array(vertices * 3), 3);
    this.index = new THREE.BufferAttribute(new Uint32Array(indices), 1); // as long as nothing is shown, all corners are the same one
    const geometry = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'color']) geometry.setAttribute(name, this.position); // only the first is ever looked at
    geometry.setIndex(this.index);
    geometry.setDrawRange(0, 0); // nothing to see, except in the shadow map
    geometry.boundingSphere = around(casters);
    geometry.userData = { shadowRange: { start: 0, count: indices } };
    this.mesh = castSimpleShadow(new THREE.Mesh(geometry, material));
    this.mesh.matrixAutoUpdate = false;
  }

  show(caster: Caster, visible: boolean): void {
    const slot = this.slots.get(caster);
    if (!slot) return;
    const { shape, firstVertex, vertices, firstIndex, indices } = slot, { root } = caster, corners = shape.attributes.position!, skipped = corners.count - vertices;
    if (visible) {
      root.updateMatrix();
      if (!slot.placed?.equals(root.matrix)) {
        slot.placed = (slot.placed ?? new THREE.Matrix4()).copy(root.matrix);
        for (let i = 0; i < vertices; i++) {
          v.fromBufferAttribute(corners, skipped + i).applyMatrix4(root.matrix);
          this.position.setXYZ(firstVertex + i, v.x, v.y, v.z);
        }
        send(this.position, firstVertex * 3, vertices * 3);
      }
    }
    const { start } = shape.userData.shadowRange as { start: number };
    for (let i = 0; i < indices; i++) this.index.setX(firstIndex + i, visible ? shape.index!.getX(start + i) - skipped + firstVertex : 0);
    send(this.index, firstIndex, indices);
  }
}
