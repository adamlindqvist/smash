import { clamp } from '../core/math';

/** The town is 35 x 35 units, with a forest as wide and almost as deep to the north. +x is east, +z is south, towards the camera. */
export const HALF_SIZE = 17.5;
/** Hedges stand on this line. */
export const HEDGE_LINE = 17;
/** The northern end of the forest. It begins at the town's northern hedge. */
export const FOREST_LINE = -49;
/** The gap in that hedge where the trail goes through, straight up from the zebra crossing. */
export const opening = { x: -4.1, halfWidth: 1.9 };
export const LAWN_HEIGHT = 0.14;
export const KERB_WIDTH = 0.4;

/** The road is a loop with rounded corners, described by its centre line. */
export const loop = { x: 0, z: 0.6, halfX: 9, halfZ: 7.6, corner: 5, halfWidth: 2.7 };

/** Signed distance to the centre line's rounded rectangle: negative inside the loop. */
function toCentreLine(x: number, z: number): number {
  const qx = Math.abs(x - loop.x) - loop.halfX + loop.corner, qz = Math.abs(z - loop.z) - loop.halfZ + loop.corner;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - loop.corner;
}

/** Distance to the edge of the road: negative on the asphalt, positive on kerbs and lawns. */
export const roadDistance = (x: number, z: number) => Math.abs(toCentreLine(x, z)) - loop.halfWidth;

type Point = readonly [x: number, z: number];

/** A smooth curve through the given points, as many short straight pieces. */
function curve(through: readonly Point[], closed: boolean): Point[] {
  const n = through.length, pieces = 8, points: Point[] = [];
  const get = (i: number) => (closed ? through[(i + n) % n]! : through[clamp(i, 0, n - 1)]!);
  for (let i = 0; i < (closed ? n : n - 1); i++) for (let k = 0; k < pieces; k++) {
    const t = k / pieces, [a, b, c, d] = [get(i - 1), get(i), get(i + 1), get(i + 2)];
    const mix = (j: 0 | 1) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3);
    points.push([mix(0), mix(1)]);
  }
  points.push(get(closed ? 0 : n - 1));
  return points;
}

export const TRAIL_HALF_WIDTH = 1.15;
/** From the zebra crossing into the forest and on to the giant tree, and a round trip through the woods. */
export const trails: readonly (readonly Point[])[] = [
  curve([[-4.1, -10.12], [-4.1, -13.5], [-4.1, -17], [-3.4, -20.5], [-1.6, -24], [-0.4, -27], [0.2, -30.4]], false),
  curve([[-1.6, -24], [4.5, -24.4], [10, -27], [11.6, -32.5], [9, -38], [3.4, -41.4], [-3.4, -42], [-9.4, -39.2], [-11.6, -33.4], [-8.4, -27]], true),
];

/** Distance to the edge of the nearest trail: negative on it. */
export function trailDistance(x: number, z: number): number {
  let nearest = Infinity;
  for (const points of trails) for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1]!, [bx, bz] = points[i]!, dx = bx - ax, dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    nearest = Math.min(nearest, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return nearest - TRAIL_HALF_WIDTH;
}

/** Height of the ground. The kerb is a short, gentle rise. */
export function groundHeight(x: number, z: number): number {
  const t = clamp(roadDistance(x, z) / 0.35, 0, 1);
  return LAWN_HEIGHT * t * t * (3 - 2 * t);
}
/** Like `groundHeight`, but on top of the lawn's studs: where flat effects are drawn. */
export const surfaceHeight = (x: number, z: number) => groundHeight(x, z) + (roadDistance(x, z) > KERB_WIDTH && trailDistance(x, z) > 0 ? 0.09 : 0);

export interface PathPoint { x: number; z: number; yaw: number }

/** Evenly spaced points along the loop, `offset` units outside its centre line. `yaw` turns +x along the path. */
export function alongLoop(offset: number, spacing: number): PathPoint[] {
  const hx = loop.halfX + offset, hz = loop.halfZ + offset, r = loop.corner + offset, sx = hx - r, sz = hz - r, arc = (Math.PI / 2) * r;
  // Clockwise seen from above, starting at the middle of the north side.
  const sides: { length: number; at: (d: number) => PathPoint }[] = [
    { length: sx, at: (d) => ({ x: d, z: -hz, yaw: 0 }) },
    { length: arc, at: (d) => corner(sx, -sz, -Math.PI / 2 + d / r) },
    { length: 2 * sz, at: (d) => ({ x: hx, z: -sz + d, yaw: -Math.PI / 2 }) },
    { length: arc, at: (d) => corner(sx, sz, d / r) },
    { length: 2 * sx, at: (d) => ({ x: sx - d, z: hz, yaw: Math.PI }) },
    { length: arc, at: (d) => corner(-sx, sz, Math.PI / 2 + d / r) },
    { length: 2 * sz, at: (d) => ({ x: -hx, z: sz - d, yaw: Math.PI / 2 }) },
    { length: arc, at: (d) => corner(-sx, -sz, Math.PI + d / r) },
    { length: sx, at: (d) => ({ x: -sx + d, z: -hz, yaw: 0 }) },
  ];
  const corner = (cx: number, cz: number, a: number): PathPoint => ({ x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r, yaw: -a - Math.PI / 2 });
  const total = sides.reduce((n, s) => n + s.length, 0), count = Math.round(total / spacing), points: PathPoint[] = [];
  for (let i = 0; i < count; i++) {
    let d = ((i + 0.5) / count) * total;
    const side = sides.find((s) => { if (d <= s.length) return true; d -= s.length; return false; }) ?? sides[8]!;
    const p = side.at(d);
    points.push({ x: p.x + loop.x, z: p.z + loop.z, yaw: p.yaw });
  }
  return points;
}
