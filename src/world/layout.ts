import { clamp } from '../core/math';

/** The town is 35 x 35 units, with a forest as wide and almost as deep to the north, a beach to the east, a city as large to the west and the land of the dinosaurs to the south. +x is east, +z is south, towards the camera. */
export const HALF_SIZE = 17.5;
/** Hedges stand on this line. */
export const HEDGE_LINE = 17;
/** The northern end of the forest. It begins at the town's northern hedge. */
export const FOREST_LINE = -49;
/** The gap in that hedge where the trail goes through, straight up from the zebra crossing. */
export const opening = { x: -4.1, halfWidth: 1.9 };
/** The gap in the eastern hedge, by the corner of the road, where the path to the beach goes through. */
export const beachOpening = { z: 10.5, halfWidth: 1.9 };
/** The western end of the city. It begins at the town's western hedge. */
export const CITY_LINE = -52;
/** The southern end of the land of the dinosaurs. It begins at the town's southern hedge. */
export const DINO_LINE = 49;
/** The gap in that hedge, where the trail from the road goes through. */
export const dinoOpening = { x: -5, halfWidth: 1.9 };
export const LAWN_HEIGHT = 0.14;
export const KERB_WIDTH = 0.4;

/** The road is a loop with rounded corners, described by its centre line. */
export const loop = { x: 0, z: 0.6, halfX: 9, halfZ: 7.6, corner: 5, halfWidth: 2.7 };

/** Signed distance to the centre line's rounded rectangle: negative inside the loop. */
function toCentreLine(x: number, z: number): number {
  const qx = Math.abs(x - loop.x) - loop.halfX + loop.corner, qz = Math.abs(z - loop.z) - loop.halfZ + loop.corner;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - loop.corner;
}

/** Half the width of a street in the city: the same as the road in town, which the main street runs straight into. */
export const STREET_HALF_WIDTH = loop.halfWidth;
/** The two streets of the city cross here. */
export const crossroads = { x: -34.5, z: loop.z };
/** The gap in the western hedge where the main street goes through, pavements and all. */
export const cityOpening = { z: loop.z, halfWidth: STREET_HALF_WIDTH + KERB_WIDTH };

/** Distance to the edge of the city's streets: the main one from the road in town and westwards, and the one across it. */
export function streetDistance(x: number, z: number): number {
  const w = STREET_HALF_WIDTH, dx = x - (loop.x - loop.halfX), dz = Math.abs(z - crossroads.z) - w;
  const main = Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0);
  return Math.min(main, Math.abs(x - crossroads.x) - w);
}

/** Distance to the edge of the road: negative on the asphalt, positive on kerbs, pavements and lawns. */
export const roadDistance = (x: number, z: number) => Math.min(Math.abs(toCentreLine(x, z)) - loop.halfWidth, streetDistance(x, z));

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
  // From the corner of the road out to the beach.
  curve([[9.75, 9.0], [12.2, 10.2], [15, 10.5], [17.4, 10.5]], false),
  // From the southern side of the road to the land of the dinosaurs, around the volcano, and a way from the nest to the cave.
  curve([[-5, 10.95], [-5, 14], [-5, 17], [-5, 21], [-4.2, 25], [-1.4, 29.4], [0.2, 33.6]], false),
  curve([[0.2, 33.6], [5, 35.2], [10.6, 34], [13.4, 29.6], [13.2, 24], [9.6, 20.2], [3.6, 20], [-0.6, 23.4], [-1.4, 29.4]], false),
  curve([[0.2, 33.6], [-2.4, 37.6], [-5.6, 40.6], [-10, 42.2]], false),
];
/** From this one on they are of trodden earth instead of sand. */
export const FIRST_EARTH_TRAIL = 3;

/** How far out he can wade before the row of buoys. */
export const BUOY_LINE = 37;
/** The surface of the sea. Buster's floor is at 0, so loose pieces float at the surface by themselves. */
export const WATER_LEVEL = 0.03;
/** Where the sea begins, for every z: a gently winding line. */
export const shoreline = (z: number) => 32 + 0.8 * Math.sin(z * 0.34) + 0.5 * Math.sin(z * 0.15 + 1);
/** Distance from the water's edge, positive out at sea. */
export const seaDistance = (x: number, z: number) => x - shoreline(z);
export const isBeach = (x: number, z: number) => x > HEDGE_LINE && z >= -HEDGE_LINE;
export const isCity = (x: number, z: number) => x < -HEDGE_LINE && z >= -HEDGE_LINE;
export const isDino = (x: number, z: number) => z > HEDGE_LINE && Math.abs(x) <= HEDGE_LINE;
/** Where the big dinosaur with the long neck stands, and how much room it takes. */
export const longneck = { x: 13.1, z: 44.4, halfX: 1.75, halfZ: 1.1 };
export const isSea = (x: number, z: number) => isBeach(x, z) && seaDistance(x, z) > 0;

/** A walk of planks across the sand, past the ice cream and up to the lighthouse. */
export const boardwalk: readonly Point[] = curve([[17.2, 10.5], [20.4, 10.3], [23.6, 9.0], [25.4, 6.0], [25.2, 2.2], [24.3, -1.8], [24.7, -5.8], [26.4, -9.2]], false);
export const BOARDWALK_HALF_WIDTH = 0.85;

/** Distance to the edge of the nearest trail: negative on it. */
export const trailDistance = (x: number, z: number) => Math.min(...trails.map((points) => distanceTo(points, x, z))) - TRAIL_HALF_WIDTH;
export const boardwalkDistance = (x: number, z: number) => distanceTo(boardwalk, x, z) - BOARDWALK_HALF_WIDTH;

function distanceTo(points: readonly Point[], x: number, z: number): number {
  let nearest = Infinity;
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1]!, [bx, bz] = points[i]!, dx = bx - ax, dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    nearest = Math.min(nearest, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return nearest;
}

/** The sand slopes into the water, down to knee depth. */
export function beachHeight(x: number, z: number): number {
  const t = clamp((seaDistance(x, z) + 2) / 6.5, 0, 1);
  return LAWN_HEIGHT - 0.52 * t * t * (3 - 2 * t);
}

/** Height of the ground. The kerb is a short, gentle rise. */
export function groundHeight(x: number, z: number): number {
  if (isBeach(x, z)) return beachHeight(x, z);
  const t = clamp(roadDistance(x, z) / 0.35, 0, 1);
  return LAWN_HEIGHT * t * t * (3 - 2 * t);
}
/** Like `groundHeight`, but on top of the lawn's studs and of the water: where flat effects are drawn. */
export const surfaceHeight = (x: number, z: number) => isBeach(x, z) ? Math.max(groundHeight(x, z) + 0.02, WATER_LEVEL + 0.02) : isCity(x, z) ? groundHeight(x, z) + 0.02 : groundHeight(x, z) + (roadDistance(x, z) > KERB_WIDTH && trailDistance(x, z) > 0 ? 0.09 : 0);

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
