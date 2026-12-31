import { clamp } from '../core/math';

/** The town is 35 x 35 units. +x is east, +z is south, towards the camera. */
export const HALF_SIZE = 17.5;
/** Hedges stand on this line. */
export const HEDGE_LINE = 17;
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

/** Height of the ground. The kerb is a short, gentle rise. */
export function groundHeight(x: number, z: number): number {
  const t = clamp(roadDistance(x, z) / 0.35, 0, 1);
  return LAWN_HEIGHT * t * t * (3 - 2 * t);
}
/** Like `groundHeight`, but on top of the lawn's studs: where flat effects are drawn. */
export const surfaceHeight = (x: number, z: number) => groundHeight(x, z) + (roadDistance(x, z) > KERB_WIDTH ? 0.09 : 0);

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
