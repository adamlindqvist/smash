import * as THREE from 'three';
import { palette as c } from '../../src/config/palette';
import { assemble } from '../../src/destruction/assemble';
import type { DestructibleDef } from '../../src/destruction/types';
import type { Pose } from '../../src/character/poses';
import { block, castSimpleShadow, cylinder, extrude, knob, roundedBox, Sculpt, sphere } from '../../src/render/geometry';
import type { Materials } from '../../src/render/materials';
import { STUD_SPACING, StudField, type Stud } from '../../src/world/studs';

/*
 * Mock-ups of zones that could lie south of the town, to choose from. Nothing in here is part of the game.
 * A zone is measured from the middle of the town's southern hedge: x to the east, z to the south.
 */

export const TAU = Math.PI * 2, QUARTER = Math.PI / 2, HALF_WIDTH = 17, DEPTH = 32;
/** The camera looks in this direction; what should be seen from the front is turned towards it. */
export const FRONT = -0.46;
export const PLATE = 4 * STUD_SPACING;
/** Where the way in from the town comes through the hedge. */
export const GATE = { x: -5, halfWidth: 1.9 };

type Build = (s: Sculpt) => void;
type V3 = [number, number, number];

export interface View { at: [x: number, z: number]; yaw: number; pose: Pose; lift?: number; look?: [x: number, z: number] }
export interface Zone { name: string; build: (kit: Kit) => void; play: View; overview?: { at: [x: number, z: number]; distance: number } }

export class Kit {
  readonly group = new THREE.Group();
  private readonly studs: Stud[] = [];
  private readonly glow = new THREE.MeshBasicMaterial({ vertexColors: true });
  private readonly ice = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03 });

  constructor(private readonly materials: Materials) {}

  /** One model, in as many places as wanted. */
  put(model: THREE.BufferGeometry | Build, ...places: readonly (readonly [x: number, z: number, yaw?: number, scale?: number, y?: number])[]): void {
    const geometry = typeof model === 'function' ? solid(model) : model;
    for (const [x, z, yaw = 0, scale = 1, y = 0] of places.length ? places : [[0, 0] as const]) this.mesh(geometry, this.materials.plastic, x, y, z, yaw, scale);
  }
  def(def: DestructibleDef, ...places: readonly (readonly [x: number, z: number, yaw?: number, scale?: number, y?: number])[]): void {
    this.put(def.whole, ...places);
    const { glass } = def;
    if (!glass) return;
    for (const [x, z, yaw = 0, scale = 1, y = 0] of places) {
      const holder = new THREE.Group(), pane = new THREE.Mesh(glass.geometry, this.materials.glass);
      holder.position.set(x, y, z); holder.rotation.y = yaw; holder.scale.setScalar(scale);
      holder.add(pane);
      this.group.add(holder);
    }
  }
  /** Things that shine by themselves. */
  shine(build: Build, x: number, z: number, yaw = 0): void { const m = this.mesh(bare(build), this.glow, x, 0, z, yaw, 1); m.castShadow = false; m.receiveShadow = false; }
  frozen(build: Build, x: number, z: number, yaw = 0): void { this.mesh(solid(build), this.ice, x, 0, z, yaw, 1); }
  /** Flat things on the ground. */
  flat(build: Build): void { const m = this.mesh(bare(build), this.materials.ground, 0, 0, 0, 0, 1); m.castShadow = false; }

  /** Square plates, far beyond the zone as well. Some of them carry studs. */
  floor(shades: readonly number[], seam: number, options: { studs?: number; bare?: (x: number, z: number) => boolean; paint?: (x: number, z: number) => number | null } = {}): void {
    const { studs = 0.4, bare: clear = () => false, paint = () => null } = options;
    this.flat((s) => {
      s.put(new THREE.PlaneGeometry(190, 120), seam, { at: [0, -0.012, 60.2], rotate: [-QUARTER, 0, 0] });
      const plate = new THREE.PlaneGeometry(PLATE - 0.025, PLATE - 0.025);
      for (let i = -42; i < 42; i++) for (let j = 0; j < 46; j++) {
        const x = (i + 0.5) * PLATE, z = 0.2 + (j + 0.5) * PLATE, patch = Math.sin(i * 0.9 + j * 0.35) + Math.sin(j * 0.8 - i * 0.45 + 2) + Math.sin(i * 2.3 + j * 3.1) * 0.7;
        const painted = paint(x, z), color = painted ?? shades[Math.abs(i * 7 + j * 13 + i * j * 3) % shades.length]!;
        s.put(plate, color, { at: [x, 0, z], rotate: [-QUARTER, 0, 0] });
        if (painted !== null || patch < 2.4 - studs * 4.8 || Math.abs(x) > HALF_WIDTH + 8 || z > DEPTH + 8) continue;
        for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
          const sx = x + (a - 1.5) * STUD_SPACING, sz = z + (b - 1.5) * STUD_SPACING;
          if (!clear(sx, sz)) this.studs.push({ x: sx, y: -0.005, z: sz, color });
        }
      }
    });
  }
  /** Blocks along the three outer sides. */
  border(shades: readonly number[], heights: readonly number[] = [0.55, 0.75, 0.55, 0.95, 0.65], cap?: number): void {
    const sides = [[-HALF_WIDTH, 1.2, -HALF_WIDTH, DEPTH], [HALF_WIDTH, 1.2, HALF_WIDTH, DEPTH], [-HALF_WIDTH, DEPTH, HALF_WIDTH, DEPTH]] as const;
    this.put((s) => sides.forEach(([x0, z0, x1, z1], side) => {
      const length = Math.hypot(x1 - x0, z1 - z0), count = Math.round(length / 0.735);
      for (let i = 0; i < count; i++) {
        const t = (i + 0.5) / count, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, n = i + side * 7, h = heights[n % heights.length]!, color = shades[n % shades.length]!;
        s.put(block(0.7, h, 0.7, 0.07), color, { at: [x, h / 2, z] });
        if (cap !== undefined) s.put(roundedBox(0.74, 0.16, 0.74, 0.07), cap, { at: [x, h + 0.04, z] });
        for (const ox of [-0.17, 0.17]) for (const oz of [-0.17, 0.17]) this.studs.push({ x: x + ox, y: h + (cap === undefined ? 0 : 0.11), z: z + oz, color: cap ?? color });
      }
    }));
  }
  /** Trees beyond the blocks, so that the world does not end in nothing. None where they would hide the zone from the camera. */
  outside(...models: readonly (THREE.BufferGeometry | Build)[]): void {
    const r = dice(77), made = models.map((m) => (typeof m === 'function' ? solid(m) : m));
    for (let i = 0; i < 64; i++) { const east = i % 4 > 0, z = east ? r(1.5, 33) : r(1.5, 15), x = east ? r(19.3, 36) : -r(19.3, 30); this.put(made[i % made.length]!, [x, z, r(0, TAU), r(0.95, 1.35)]); }
  }
  /** What is seen when his fist hits something: `x`, `y`, `z` is where. */
  impact(x: number, y: number, z: number): void {
    const spikes = (out: number, inside: number) => poly(...Array.from({ length: 22 }, (_, i): [number, number] => { const r = i % 2 ? inside : out * (0.82 + 0.25 * Math.sin(i * 2.6)), a = (i / 22) * TAU; return [Math.cos(a) * r, Math.sin(a) * r]; }));
    this.shine((s) => s.group({ at: [0, y, 0], rotate: [-0.55, 0, 0] }, () => { s.put(new THREE.ShapeGeometry(spikes(1.35, 0.72)), 0xffd60a).put(new THREE.ShapeGeometry(spikes(0.95, 0.5)), 0xffffff, { at: [0, 0, 0.02] }); }), x, z, FRONT);
    this.put((s) => { for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.4; s.put(sphere(0.13 + (i % 3) * 0.05, 9), c.white, { at: [Math.cos(a) * (1.1 + (i % 2) * 0.4), 0.2, Math.sin(a) * (0.9 + (i % 2) * 0.3)] }); } }, [x - 0.2, z + 0.3]);
  }
  finish(): void { const field = new StudField(this.studs, this.materials.groundSwarm, 8 * PLATE, 'detailed', 'simple'); field.group.traverse((o) => { o.castShadow = false; }); field.update(new THREE.Vector3(0, 9, 30)); this.group.add(field.group); }

  private mesh(g: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, yaw: number, scale: number): THREE.Mesh {
    const mesh = castSimpleShadow(new THREE.Mesh(g, material));
    mesh.receiveShadow = true;
    mesh.position.set(x, y, z);
    mesh.rotation.y = yaw;
    mesh.scale.setScalar(scale);
    this.group.add(mesh);
    return mesh;
  }
}

const bare = (build: Build) => { const s = new Sculpt(); build(s); return s.build(); };
/** Darker near the ground, like everything in the game. */
export const solid = (build: Build) => assemble([{ name: 'all', at: [0, 0, 0], build }]).whole;

/** The same row of random numbers every time. */
export function dice(seed: number) { return (min = 0, max = 1) => min + ((seed = (seed * 16807) % 2147483647) / 2147483647) * (max - min); }

export const poly = (...points: [number, number][]) => new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
export function disc(s: Sculpt, x: number, z: number, rx: number, rz: number, color: number, y = 0.02, wobble = 0): void {
  const n = 40, shape = poly(...Array.from({ length: n }, (_, i): [number, number] => { const a = (i / n) * TAU, k = 1 + wobble * (Math.sin(a * 3 + x) + 0.6 * Math.sin(a * 5 + z)); return [Math.cos(a) * rx * k, Math.sin(a) * rz * k]; }));
  s.put(new THREE.ShapeGeometry(shape), color, { at: [x, y, z], rotate: [-QUARTER, 0, 0] });
}
/** A winding path along the given points, with a darker edge. */
export function path(s: Sculpt, points: readonly (readonly [number, number])[], half: number, color: number, edge: number, y = 0.1): void {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z))), n = points.length * 9;
  for (const [w, tint, up] of [[half, edge, y], [half - 0.14, color, y + 0.006]] as const) {
    const g = new THREE.PlaneGeometry(1, 1, n, 1), p = g.attributes.position!, normal = g.attributes.normal!;
    for (let i = 0; i <= n; i++) {
      const at = curve.getPoint(i / n), t = curve.getTangent(i / n);
      p.setXYZ(i, at.x + t.z * w, up, at.z - t.x * w);
      p.setXYZ(i + n + 1, at.x - t.z * w, up, at.z + t.x * w);
    }
    for (let i = 0; i < normal.count; i++) normal.setXYZ(i, 0, 1, 0);
    s.put(g, tint);
    const [x, z] = points[points.length - 1]!;
    disc(s, x, z, w, w, tint, up);
  }
}
export function toPath(points: readonly (readonly [number, number])[]) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z))).getPoints(points.length * 9);
  return (x: number, z: number) => Math.min(...curve.map((p) => Math.hypot(p.x - x, p.z - z)));
}
/** A beam from one point to another. */
export function beam(s: Sculpt, from: V3, to: V3, r: number, color: number, segments = 8): void {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), d = b.clone().sub(a);
  s.put(cylinder(r, d.length(), Math.min(0.02, r * 0.4), segments), color, { at: a.add(b).multiplyScalar(0.5).toArray(), quaternion: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()) });
}
/** Two eyes looking along +z. */
export function eyes(s: Sculpt, y: number, z: number, apart: number, r: number): void {
  for (const k of [-1, 1]) s.put(sphere(r, 10), c.white, { at: [k * apart, y, z] }).put(sphere(r * 0.62, 9), c.ink, { at: [k * apart * 0.96, y + r * 0.05, z + r * 0.55] });
}
export function studsOn(s: Sculpt, y: number, color: number, places: readonly (readonly [number, number])[], r = 0.13): void { for (const [x, z] of places) s.put(knob(r, 0.1, 0.03, 9), color, { at: [x, y + 0.05, z] }); }
/** A pennant along +x. */
export const flag = (s: Sculpt, at: V3, color: number, size = 0.5) => s.put(extrude(poly([0, -size * 0.36], [size, 0], [0, size * 0.36]), 0.05, 0.01, 1), color, { at });

/** The game's own trampoline. */
export function trampoline(s: Sculpt): void {
  const colors = [c.carRed, c.yellow, c.blue], r = 1.21;
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, at: V3 = [Math.cos(a) * r, 0.15, Math.sin(a) * r]; s.put(roundedBox(0.4, 0.3, 0.66, 0.06), colors[i % 3]!, { at, rotate: [0, -a, 0] }).put(knob(0.11, 0.09, 0.03, 9), colors[i % 3]!, { at: [at[0], 0.34, at[2]] }); }
  const arrow = poly([0, 0.62], [0.55, 0], [0.24, 0], [0.24, -0.55], [-0.24, -0.55], [-0.24, 0], [-0.55, 0]);
  s.put(cylinder(1.05, 0.08, 0.02, 28), c.jumpBlue, { at: [0, 0.26, 0] }).put(new THREE.ShapeGeometry(arrow), c.white, { at: [0, 0.312, 0], quaternion: new THREE.Quaternion().setFromEuler(new THREE.Euler(-QUARTER, 0, FRONT)) });
}
export type { Sculpt };
