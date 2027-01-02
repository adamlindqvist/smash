import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

/*
 * Low-poly building blocks for moulded plastic. Bevels are only 1-3 segments:
 * smooth normals across the bevel give the same highlight as many segments.
 */

type Vec3 = readonly [number, number, number];

let coarse = false;
/** Everything made inside `build` gets fewer facets, for figures that there are several of. */
export function coarsely<T>(build: () => T): T {
  coarse = true;
  try { return build(); } finally { coarse = false; }
}
const facets = (n: number, least: number) => (coarse ? Math.max(least, Math.round(n * 0.62)) : n);

/** Level surfaces that overlap need at least this much between their heights. At the same height they flicker as soon as the camera moves. */
export const APART = 0.005;

/** Pieces smaller than this throw no shadow anybody would notice. */
const TINY = 0.17;

/**
 * Gives a shape a much simpler stand-in for drawing its shadow, or `null` for none. Shadows only show an
 * outline, so bevels and studs are wasted on them. Stand-ins are a touch smaller, to stay inside the real thing.
 */
export function withShadow(geometry: THREE.BufferGeometry, stand: THREE.BufferGeometry | null): THREE.BufferGeometry {
  geometry.userData = { shadow: stand };
  return geometry;
}

/** Welds vertices and rebuilds area-weighted normals, so flat faces stay flat and bevels stay soft. */
export function weld(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  geometry.deleteAttribute('normal');
  geometry.deleteAttribute('uv');
  geometry.clearGroups();
  const welded = mergeVertices(geometry, 1e-4);
  // Poles and pinched ends leave triangles without any area; drawing them is pure waste.
  const ids = welded.index!, kept: number[] = [];
  for (let i = 0; i < ids.count; i += 3) {
    const a = ids.getX(i), b = ids.getX(i + 1), c = ids.getX(i + 2);
    if (a !== b && b !== c && c !== a) kept.push(a, b, c);
  }
  welded.setIndex(kept);
  welded.computeVertexNormals();
  return welded;
}

export function roundedBox(w: number, h: number, d: number, radius = 0.05, segments = 1): THREE.BufferGeometry {
  const r = Math.min(radius, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3);
  const stand = Math.max(w, h, d) < TINY ? null : new THREE.BoxGeometry(w * 0.98, h * 0.98, d * 0.98);
  return withShadow(weld(new RoundedBoxGeometry(w, h, d, facets(segments, 1), r)), stand);
}

/**
 * A box with its edges cut off, for less than half the triangles of `roundedBox`. The normals still bend around the edges, so
 * from a few steps away they look just as round. For blocks in great numbers that nobody sees up close.
 */
export function block(w: number, h: number, d: number, radius = 0.05): THREE.BufferGeometry {
  const half = [w / 2, h / 2, d / 2] as const, cut = Math.min(radius * 0.8, ...half.map((v) => v - 1e-3)); // through the middle of the rounding
  // Three points at every corner, one for each side that meets there.
  const position: number[] = [], index: number[] = [], id = (corner: number, axis: number) => corner * 3 + axis;
  for (let corner = 0; corner < 8; corner++) for (let axis = 0; axis < 3; axis++) for (let i = 0; i < 3; i++) position.push((corner & (1 << i) ? 1 : -1) * (half[i]! - (i === axis ? 0 : cut)));
  const at = (i: number) => new THREE.Vector3().fromArray(position, i * 3);
  /** Every side faces away from the middle. */
  const face = (a: number, b: number, c: number) => { const n = at(b).sub(at(a)).cross(at(c).sub(at(a))); index.push(...(n.dot(at(a)) > 0 ? [a, b, c] : [a, c, b])); };
  for (let axis = 0; axis < 3; axis++) {
    const u = 1 << ((axis + 1) % 3), v = 1 << ((axis + 2) % 3);
    for (const side of [0, 1 << axis]) { const [a, b, c, e] = [side, side | u, side | u | v, side | v].map((k) => id(k, axis)) as [number, number, number, number]; face(a, b, c); face(a, c, e); }
    // The edges along this axis, between the two sides next to it.
    const p = (axis + 1) % 3, q = (axis + 2) % 3;
    for (const edge of [0, u, v, u | v]) { const far = edge | (1 << axis); face(id(edge, p), id(far, p), id(far, q)); face(id(edge, p), id(far, q), id(edge, q)); }
  }
  for (let corner = 0; corner < 8; corner++) face(id(corner, 0), id(corner, 1), id(corner, 2));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return withShadow(g, Math.max(w, h, d) < TINY ? null : new THREE.BoxGeometry(w * 0.98, h * 0.98, d * 0.98));
}

/** The cheapest possible block: slanting sides that catch the light instead of bevels, and no underside or shadow. For small things in great numbers. */
export function nub(w: number, h: number, d: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(), p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) * 0.7); p.setZ(i, p.getZ(i) * 0.7); }
  g.computeVertexNormals();
  g.setIndex([...Array(p.count).keys()]);
  return withShadow(openBottom(g), null);
}

/** Rounded box whose bottom has a different footprint than its top. */
export function taperedBox(
  top: readonly [number, number], bottom: readonly [number, number], h: number, radius: number, segments = 2,
): THREE.BufferGeometry {
  const g = roundedBox(top[0], h, top[1], radius, segments);
  for (const shape of [g, g.userData.shadow as THREE.BufferGeometry]) {
    const p = shape.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const t = p.getY(i) / h + 0.5;
      p.setX(i, p.getX(i) * THREE.MathUtils.lerp(bottom[0] / top[0], 1, t));
      p.setZ(i, p.getZ(i) * THREE.MathUtils.lerp(bottom[1] / top[1], 1, t));
    }
  }
  g.computeVertexNormals();
  return g;
}

export const sphere = (r: number, segments = 20) =>
  withShadow(weld(new THREE.SphereGeometry(r, facets(segments, 8), Math.round(facets(segments, 8) / 2))), 2 * r < TINY ? null : weld(new THREE.SphereGeometry(r * 0.98, 9, 5)));

/** Upright cylinder with a small bevel; `bottomRadius` tapers it. */
export function cylinder(r: number, h: number, bevel = 0.03, segments = 16, bottomRadius = r): THREE.BufferGeometry {
  const g = lathe([
    [0, -h / 2], [bottomRadius - bevel, -h / 2], [bottomRadius, -h / 2 + bevel],
    [r, h / 2 - bevel], [r - bevel, h / 2], [0, h / 2],
  ], segments);
  return withShadow(g, roundShadow(r, h, segments, bottomRadius));
}

function roundShadow(r: number, h: number, segments: number, bottomRadius = r): THREE.BufferGeometry | null {
  const stud = h < TINY && r < TINY, sides = Math.min(segments, r > 0.4 ? 14 : 8);
  return stud ? null : new THREE.CylinderGeometry(r * 0.98, bottomRadius * 0.98, h * 0.98, sides);
}

/**
 * A stud on top of something: looks like `cylinder`, but goes straight down into what it sits on instead of having an underside.
 * The light still falls on it as if its foot were rounded.
 */
export function knob(r: number, h: number, bevel = 0.03, segments = 10): THREE.BufferGeometry {
  const g = lathe([[0, -h / 2], [r - bevel, -h / 2], [r, bevel - h / 2], [r, h / 2 - bevel], [r - bevel, h / 2], [0, h / 2]], segments);
  const p = g.attributes.position!, ids = g.index!, foot = bevel - h / 2 + 1e-4, kept: number[] = [];
  for (let i = 0; i < ids.count; i += 3) {
    const corners = [ids.getX(i), ids.getX(i + 1), ids.getX(i + 2)];
    if (corners.some((k) => p.getY(k) > foot)) kept.push(...corners);
  }
  for (const k of new Set(kept)) if (p.getY(k) < foot) p.setY(k, -h / 2);
  g.setIndex(kept);
  return withShadow(g, roundShadow(r, h, segments));
}

export const lathe = (profile: readonly (readonly [number, number])[], segments = 20) =>
  weld(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(Math.max(x, 0), y)), facets(segments, 8)));

/** Extrusion centred on z = 0 with a one-step bevel. */
export function extrude(shape: THREE.Shape, depth: number, bevel = 0.03, curveSegments = 8): THREE.BufferGeometry {
  const inner = Math.max(depth - 2 * bevel, 1e-3);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: inner, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments,
  });
  g.translate(0, 0, -inner / 2);
  const stand = new THREE.ExtrudeGeometry(shape, { depth: depth * 0.96, bevelEnabled: false, curveSegments: 4 });
  stand.translate(0, 0, -depth * 0.48);
  return withShadow(weld(g), stand);
}

/** Flat slab with rounded corners seen from above. */
export function slab(w: number, d: number, h: number, radius: number, bevel = 0.03): THREE.BufferGeometry {
  const x = w / 2 - bevel, z = d / 2 - bevel, r = Math.min(radius, x - 1e-3, z - 1e-3);
  const s = new THREE.Shape();
  s.moveTo(-x + r, -z).lineTo(x - r, -z).absarc(x - r, -z + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x, z - r).absarc(x - r, z - r, r, 0, Math.PI / 2, false);
  s.lineTo(-x + r, z).absarc(-x + r, z - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-x, -z + r).absarc(-x + r, -z + r, r, Math.PI, Math.PI * 1.5, false);
  return layFlat(extrude(s, h, bevel, 5));
}

/** Turns an extrusion so that it lies on the ground, together with its shadow shape. */
export function layFlat(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  (geometry.userData.shadow as THREE.BufferGeometry | null)?.rotateX(-Math.PI / 2);
  return geometry.rotateX(-Math.PI / 2);
}

/** Flat printed decal facing +z. */
export const decal = (shape: THREE.Shape, curveSegments = 10) => new THREE.ShapeGeometry(shape, curveSegments);

export function ellipse(rx: number, ry: number, x = 0, y = 0): THREE.Shape {
  const s = new THREE.Shape();
  s.absellipse(x, y, rx, ry, 0, Math.PI * 2, false, 0);
  return s;
}

/** Swept tube with a radius profile: the wavy, moulded hair locks. */
export function lock(points: readonly Vec3[], radius: number, profile: (t: number) => number, rings = facets(16, 10), sides = facets(9, 6)): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const g = new THREE.TubeGeometry(curve, rings, 1, sides);
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3(), centre = new THREE.Vector3();
  for (let i = 0; i <= rings; i++) {
    curve.getPointAt(i / rings, centre);
    const k = radius * Math.max(0.002, profile(i / rings));
    for (let j = 0; j <= sides; j++) {
      const id = i * (sides + 1) + j;
      v.fromBufferAttribute(p, id).sub(centre).multiplyScalar(k).add(centre);
      p.setXYZ(id, v.x, v.y, v.z);
    }
  }
  return withShadow(weld(g), rings > 6 ? lock(points, radius * 0.95, profile, 6, 4) : null);
}

/** Drops the faces that point straight down, to open up a solid shape. */
export function openBottom(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = geometry.attributes.position!, index = geometry.index!, kept: number[] = [];
  const [a, b, c, n] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < index.count; i += 3) {
    const ids = [index.getX(i), index.getX(i + 1), index.getX(i + 2)] as const;
    a.fromBufferAttribute(p, ids[0]); b.fromBufferAttribute(p, ids[1]); c.fromBufferAttribute(p, ids[2]);
    THREE.Triangle.getNormal(a, b, c, n);
    if (n.y > -0.95) kept.push(...ids);
  }
  geometry.setIndex(kept);
  return geometry;
}

/** Turns a shape inside out, for the inner walls of hollow parts. */
export function insideOut(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const ids = [...geometry.index!.array].reverse(), n = geometry.attributes.normal!;
  geometry.setIndex(ids);
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return geometry;
}

interface Placement { at?: Vec3; rotate?: Vec3; scale?: Vec3 | number; quaternion?: THREE.Quaternion }

const toMatrix = ({ at = [0, 0, 0], rotate = [0, 0, 0], scale = 1, quaternion }: Placement) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(...at),
    quaternion ?? new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotate)),
    typeof scale === 'number' ? new THREE.Vector3(scale, scale, scale) : new THREE.Vector3(...scale),
  );

/**
 * Collects coloured pieces and merges them into one geometry. Colour lives in the vertices and
 * every vertex belongs to exactly one bone, so a whole toy is a single draw call.
 */
export class Sculpt {
  private pieces: { geometry: THREE.BufferGeometry; color: THREE.Color; bone: number }[] = [];
  private shadows: { geometry: THREE.BufferGeometry; bone: number }[] = [];
  private matrix = new THREE.Matrix4();
  private bone = 0;

  put(geometry: THREE.BufferGeometry, color: number, placement: Placement = {}): this {
    const matrix = toMatrix(placement).premultiply(this.matrix);
    const place = (shape: THREE.BufferGeometry) => {
      const g = shape.clone().applyMatrix4(matrix);
      if (!g.index) g.setIndex([...Array(g.attributes.position!.count).keys()]);
      return g;
    };
    this.pieces.push({ geometry: place(geometry), color: new THREE.Color(color), bone: this.bone });
    const flat = geometry instanceof THREE.PlaneGeometry || geometry instanceof THREE.ShapeGeometry;
    const stand = 'shadow' in geometry.userData ? (geometry.userData.shadow as THREE.BufferGeometry | null) : flat ? null : geometry;
    if (stand) this.shadows.push({ geometry: place(stand), bone: this.bone });
    return this;
  }

  /** Runs `build` in a nested coordinate system. */
  group(placement: Placement, build: () => void): this {
    const saved = this.matrix;
    this.matrix = saved.clone().multiply(toMatrix(placement));
    build();
    this.matrix = saved;
    return this;
  }

  /** Runs `build` with every piece bound to `bone`, positioned relative to that bone's rest position. */
  onBone(bone: number, rest: THREE.Vector3, build: () => void): this {
    this.bone = bone;
    this.group({ at: [rest.x, rest.y, rest.z] }, build);
    this.bone = 0;
    return this;
  }

  build({ skinned = false } = {}): THREE.BufferGeometry {
    // The shadow shapes go last in the same buffers. Normally only the part before them is drawn.
    const black = new THREE.Color(0), all = [...this.pieces, ...this.shadows.map((s) => ({ ...s, color: black }))];
    const vertices = all.reduce((n, p) => n + p.geometry.attributes.position!.count, 0);
    const indices = all.reduce((n, p) => n + p.geometry.index!.count, 0), visible = this.pieces.reduce((n, p) => n + p.geometry.index!.count, 0);
    const position = new Float32Array(vertices * 3), normal = new Float32Array(vertices * 3), color = new Float32Array(vertices * 3);
    const skinIndex = new Uint16Array(skinned ? vertices * 4 : 0), skinWeight = new Float32Array(skinned ? vertices * 4 : 0);
    const index = vertices > 65_535 ? new Uint32Array(indices) : new Uint16Array(indices);
    let v = 0, n = 0;
    for (const { geometry: g, color: c, bone } of all) {
      const count = g.attributes.position!.count;
      position.set(g.attributes.position!.array as Float32Array, v * 3);
      normal.set(g.attributes.normal!.array as Float32Array, v * 3);
      for (let i = 0; i < count; i++) {
        c.toArray(color, (v + i) * 3);
        if (skinned) { skinIndex[(v + i) * 4] = bone; skinWeight[(v + i) * 4] = 1; }
      }
      const idx = g.index!;
      for (let i = 0; i < idx.count; i++) index[n + i] = idx.getX(i) + v;
      v += count;
      n += idx.count;
      g.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setIndex(new THREE.BufferAttribute(index, 1));
    out.setAttribute('position', new THREE.BufferAttribute(position, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    out.setAttribute('color', new THREE.BufferAttribute(color, 3));
    if (skinned) {
      out.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
      out.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));
    }
    out.setDrawRange(0, visible);
    out.userData = { shadowRange: { start: visible, count: indices - visible } satisfies DrawRange };
    this.pieces = [];
    this.shadows = [];
    return out;
  }
}

interface DrawRange { start: number; count: number }

/** Makes a mesh throw its shadow with the simple shapes stored in its geometry. */
export function castSimpleShadow<T extends THREE.Mesh>(mesh: T): T {
  mesh.castShadow = true;
  let normal: DrawRange | null = null;
  mesh.onBeforeShadow = (_renderer, _object, _camera, _shadowCamera, geometry) => {
    const range = geometry.userData.shadowRange as DrawRange | undefined;
    if (!range) return;
    normal = { ...geometry.drawRange };
    geometry.setDrawRange(range.start, range.count);
  };
  mesh.onAfterShadow = (_renderer, _object, _camera, _shadowCamera, geometry) => {
    if (normal) geometry.setDrawRange(normal.start, normal.count);
    normal = null;
  };
  return mesh;
}

/** Triangles seen on screen, shadow shapes not included. */
export const triangleCount = (g: THREE.BufferGeometry) =>
  Math.min(g.index ? g.index.count : g.attributes.position!.count, g.drawRange.count) / 3;
