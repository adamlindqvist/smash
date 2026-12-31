import * as THREE from 'three';
import { castSimpleShadow } from '../render/geometry';
import type { Materials } from '../render/materials';
import type { DestructibleDef } from './types';

/** So many damaged things of the same kind are drawn in one go. Should there ever be more, the rest are drawn part by part. */
const SPARE = 3;

interface Piece { name: string; geometry: THREE.BufferGeometry; shades: boolean }
interface Corners { seen: Uint32Array; shadow: Uint32Array }

/** Every part of one kind of thing in its place, damaged versions too, in shared buffers. Each mesh picks out the ones it shows. */
class Model {
  readonly meshes: THREE.Mesh[];
  readonly free: THREE.Mesh[];
  private readonly corners = new Map<string, Map<THREE.BufferGeometry, Corners>>();

  constructor(def: DestructibleDef, count: number, material: THREE.Material) {
    const versions = def.parts.flatMap(({ name, geometry, at }) => [geometry, ...def.stages.flatMap((s) => s.replace?.[name] ?? [])].map((g) => ({ name, at, g })));
    const vertices = versions.reduce((n, { g }) => n + g.attributes.position!.count, 0);
    const position = new Float32Array(vertices * 3), normal = new Float32Array(vertices * 3), color = new Float32Array(vertices * 3), most = new Map<string, number>();
    let first = 0;
    for (const { name, at, g } of versions) {
      const p = g.attributes.position!, index = g.index!, { start, count: shaded } = g.userData.shadowRange as { start: number; count: number };
      for (let i = 0; i < p.count; i++) position.set([p.getX(i) + at.x, p.getY(i) + at.y, p.getZ(i) + at.z], (first + i) * 3);
      normal.set(g.attributes.normal!.array, first * 3);
      color.set(g.attributes.color!.array, first * 3);
      const base = first, range = (from: number, n: number) => Uint32Array.from({ length: n }, (_, i) => index.getX(from + i) + base);
      if (!this.corners.has(name)) this.corners.set(name, new Map());
      this.corners.get(name)!.set(g, { seen: range(0, start), shadow: range(start, shaded) });
      most.set(name, Math.max(most.get(name) ?? 0, index.count));
      first += p.count;
    }
    const attributes = { position, normal, color }, shared = Object.entries(attributes).map(([name, data]) => [name, new THREE.BufferAttribute(data, 3)] as const);
    const room = [...most.values()].reduce((a, b) => a + b, 0);
    this.meshes = Array.from({ length: count }, () => {
      const geometry = new THREE.BufferGeometry();
      for (const [name, attribute] of shared) geometry.setAttribute(name, attribute);
      geometry.setIndex(new THREE.BufferAttribute(vertices > 65_535 ? new Uint32Array(room) : new Uint16Array(room), 1).setUsage(THREE.DynamicDrawUsage));
      geometry.computeBoundingSphere();
      const mesh = castSimpleShadow(new THREE.Mesh(geometry, material));
      mesh.receiveShadow = true;
      return mesh;
    });
    this.free = [...this.meshes];
  }

  show(mesh: THREE.Mesh, pieces: readonly Piece[]): void {
    const index = mesh.geometry.index!, to = index.array as Uint16Array | Uint32Array, corners = pieces.map(({ name, geometry }) => this.corners.get(name)!.get(geometry)!);
    let n = 0;
    for (const { seen } of corners) { to.set(seen, n); n += seen.length; }
    const start = n;
    corners.forEach(({ shadow }, i) => { if (pieces[i]!.shades) { to.set(shadow, n); n += shadow.length; } });
    index.needsUpdate = true;
    mesh.geometry.setDrawRange(0, start);
    mesh.geometry.userData.shadowRange = { start, count: n - start };
  }
}

/**
 * What still stands of damaged things. Nothing in it moves by itself, so all of it is drawn at once: a house that has lost its
 * door would otherwise cost as much to draw as twenty whole houses. Everything is made at the start and reused.
 */
export class Standing {
  readonly meshes: THREE.Mesh[];
  private readonly models = new Map<DestructibleDef, Model>();

  constructor(defs: readonly DestructibleDef[], materials: Materials) {
    const counts = new Map<DestructibleDef, number>();
    for (const def of defs) counts.set(def, (counts.get(def) ?? 0) + 1);
    // What falls apart at the first blow is never damaged.
    for (const [def, count] of counts) if (def.stages.length > 1) this.models.set(def, new Model(def, Math.min(count, SPARE), materials.plastic));
    this.meshes = [...this.models.values()].flatMap((m) => m.meshes);
  }

  /** One mesh of all the given parts, to be put where the thing stands, or `null` when there is none to spare. */
  take(def: DestructibleDef, pieces: readonly Piece[]): THREE.Mesh | null {
    const model = this.models.get(def), mesh = model?.free.pop();
    if (!mesh) return null;
    model!.show(mesh, pieces);
    return mesh;
  }

  giveBack(def: DestructibleDef, mesh: THREE.Mesh): void {
    mesh.removeFromParent();
    this.models.get(def)!.free.push(mesh);
  }
}
