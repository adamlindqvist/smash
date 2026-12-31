import * as THREE from 'three';
import { palette as c } from '../config/palette';
import { block, type Sculpt, slab } from '../render/geometry';
import { CITY_LINE, crossroads, HEDGE_LINE, KERB_WIDTH, LAWN_HEIGHT, loop, roadDistance, STREET_HALF_WIDTH, streetDistance } from './layout';
import type { Corner } from './scenery';
import { STUD_SPACING, type Stud } from './studs';

const UP: [number, number, number] = [-Math.PI / 2, 0, 0], QUARTER = Math.PI / 2;
/** The ground goes on a little past the walls, as far as the camera sees. */
const NORTH = -HEDGE_LINE, SOUTH = HEDGE_LINE + 8, WEST = CITY_LINE - 11, EAST = -HEDGE_LINE;
/** Where the kerbs of the main street begin: at those of the road in town. */
const JOIN = loop.x - loop.halfX - loop.halfWidth - KERB_WIDTH;
const W = STREET_HALF_WIDTH, X = crossroads.x, Z = crossroads.z;

/** What a building stands on. It stays when the building is gone. */
export interface Base { x: number; z: number; yaw: number; width: number; depth: number }

/** Flat rectangle on the ground. */
const sheet = (s: Sculpt, color: number, x0: number, x1: number, z0: number, z1: number, y: number) =>
  s.put(new THREE.PlaneGeometry(x1 - x0, z1 - z0), color, { at: [(x0 + x1) / 2, y, (z0 + z1) / 2], rotate: UP });

/** Asphalt in the same large plates as in town, with dashes and four zebra crossings where the streets meet. */
function streets(corner: Corner): void {
  for (const [x0, x1] of [[WEST, X], [X, EAST]] as const) for (const [z0, z1] of [[NORTH, Z], [Z, SOUTH]] as const) sheet(corner((x0 + x1) / 2, (z0 + z1) / 2), c.roadSeam, x0, x1, z0, z1, -0.03);
  const tile = 2.4, plate = new THREE.PlaneGeometry(tile - 0.02, tile - 0.02);
  for (let x = -16.8; x > WEST; x -= tile) for (let z = -16.8; z < SOUTH; z += tile) {
    if (streetDistance(x, z) < tile) corner(Math.min(x, EAST - 0.01), z).put(plate, c.road, { at: [x, 0, z], rotate: UP });
  }
  const dash = new THREE.BoxGeometry(0.78, 0.03, 0.19), clear = W + 2.4;
  for (let x = JOIN - 0.4; x > WEST; x -= 1.24) if (Math.abs(x - X) > clear) corner(x, Z - 0.01).put(dash, c.roadLine, { at: [x, 0.008, Z] });
  for (let z = NORTH + 0.6; z < SOUTH; z += 1.24) if (Math.abs(z - Z) > clear) corner(X + 0.01, z).put(dash, c.roadLine, { at: [X, 0.008, z], rotate: [0, QUARTER, 0] });
  const stripe = new THREE.BoxGeometry(1.7, 0.03, 0.36);
  for (const side of [-1, 1]) for (let i = 0; i < 6; i++) {
    const away = side * (W + 1.25), across = (i - 2.5) * 0.82;
    corner(X + away, Z + across).put(stripe, c.roadLine, { at: [X + away, 0.012, Z + across] });
    corner(X + across, Z + away).put(stripe, c.roadLine, { at: [X + across, 0.012, Z + away], rotate: [0, QUARTER, 0] });
  }
}

function kerbs(corner: Corner): void {
  const length = 0.74, stone = block(length - 0.03, 0.19, KERB_WIDTH, 0.035), off = W + KERB_WIDTH / 2;
  for (const side of [-1, 1]) {
    for (let x = JOIN + 0.1; x > WEST; x -= length) if (Math.abs(x - X) > W) corner(x, Z + side * off).put(stone, c.kerb, { at: [x, 0.085, Z + side * off] });
    for (let z = NORTH + length / 2; z < SOUTH; z += length) if (Math.abs(z - Z) > W + KERB_WIDTH) corner(X + side * off, z).put(stone, c.kerb, { at: [X + side * off, 0.085, z], rotate: [0, QUARTER, 0] });
  }
}

/**
 * The four blocks: smooth slabs along the streets, and behind them grey building plates, some of them with studs.
 * As in the forest, studs everywhere would leave no triangles for the houses.
 */
function pavements(corner: Corner, studs: Stud[], isTaken: (x: number, z: number) => boolean): void {
  const plate = 4 * STUD_SPACING, shades = [c.pavement, c.pavementLight, c.pavement, c.pavementDark], edge = W + 0.1;
  for (const [x0, x1] of [[WEST, X - edge], [X + edge, EAST]] as const) for (const [z0, z1] of [[NORTH, Z - edge], [Z + edge, SOUTH]] as const) {
    const s = corner((x0 + x1) / 2, (z0 + z1) / 2);
    sheet(s, c.pavementSeam, x0, x1, z0, z1, LAWN_HEIGHT - 0.012);
    // Counted from the corner by the crossroads, so that the slabs follow the kerbs.
    const fromX = x1 < X ? -1 : 1, fromZ = z1 < Z ? -1 : 1, startX = fromX < 0 ? x1 : x0, startZ = fromZ < 0 ? z1 : z0, kerb = KERB_WIDTH - 0.1;
    const columns = Math.ceil((x1 - x0 - kerb) / plate), rows = Math.ceil((z1 - z0 - kerb) / plate);
    for (let i = 0; i < columns; i++) for (let j = 0; j < rows; j++) {
      const a = startX + fromX * (kerb + i * plate), b = startZ + fromZ * (kerb + j * plate), clampX = (v: number) => Math.min(x1, Math.max(x0, v)), clampZ = (v: number) => Math.min(z1, Math.max(z0, v));
      const left = clampX(Math.min(a, a + fromX * plate)), right = clampX(Math.max(a, a + fromX * plate)), top = clampZ(Math.min(b, b + fromZ * plate)), bottom = clampZ(Math.max(b, b + fromZ * plate));
      if (right - left < 0.1 || bottom - top < 0.1) continue;
      const color = shades[(i * 7 + j * 13 + i * j * 3) % shades.length]!, x = (left + right) / 2, z = (top + bottom) / 2;
      sheet(s, color, left + 0.0125, right - 0.0125, top + 0.0125, bottom - 0.0125, LAWN_HEIGHT);
      const patch = Math.sin(x * 0.8 + z * 0.35) + Math.sin(z * 0.6 - x * 0.4 + 2) + Math.sin(x * 1.9 + z * 2.6) * 0.7;
      if (i < 2 || j < 2 || patch < 1.1 || right - left < plate - 0.1 || bottom - top < plate - 0.1) continue;
      for (let k = 0; k < 16; k++) {
        const sx = x + ((k % 4) - 1.5) * STUD_SPACING, sz = z + ((k >> 2) - 1.5) * STUD_SPACING;
        if (!isTaken(sx, sz) && roadDistance(sx, sz) > 1 && sx > CITY_LINE - 4) studs.push({ x: sx, y: LAWN_HEIGHT - 0.005, z: sz, color });
      }
    }
  }
}

/** The floor of the city: streets, kerbs, pavements and what the buildings stand on. */
export function cityGround(corner: Corner, studs: Stud[], bases: readonly Base[]): void {
  streets(corner);
  kerbs(corner);
  pavements(corner, studs, (x, z) => bases.some((b) => {
    const dx = x - b.x, dz = z - b.z, cos = Math.cos(b.yaw), sin = Math.sin(b.yaw);
    return Math.abs(dx * cos - dz * sin) < b.width / 2 + 0.12 && Math.abs(dx * sin + dz * cos) < b.depth / 2 + 0.12;
  }));
  for (const { x, z, yaw, width, depth } of bases) corner(x, z).put(slab(width, depth, 0.1, 0.12, 0.025), c.rock, { at: [x, LAWN_HEIGHT, z], rotate: [0, yaw, 0] });
}
