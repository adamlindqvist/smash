import * as THREE from 'three';
import { palette as c } from '../config/palette';
import { block, Sculpt } from '../render/geometry';
import type { Materials } from '../render/materials';
import { dropUnseen } from '../render/unseen';
import { CITY_LINE, crossroads, HEDGE_LINE, KERB_WIDTH, LAWN_HEIGHT, STREET_HALF_WIDTH } from './layout';

const HEADLIGHT = 0xffe08a, UP: [number, number, number] = [-Math.PI / 2, 0, 0];
/** x and z of the middle, width, depth and height, wall and trim. Higher than the picture: nobody ever sees where they end. */
const BUILDINGS: readonly (readonly [x: number, z: number, w: number, d: number, h: number, wall: number, trim: number])[] = [
  [-54.6, -22.0, 5.4, 5, 9, 0x4f7fae, 0xdfeaf2], [-48.2, -21.4, 5.6, 4.6, 8, 0xd98a5a, 0xf6e3c4], [-41.6, -22.0, 5.4, 5.4, 10, 0x5d9c94, 0xe8f4f0],
  [-27.6, -21.8, 5.2, 5, 9, 0xb9605a, 0xf6e3c4],
  [-51.6, -29.2, 6, 5, 11, 0xcbb489, 0x9b6a50], [-44.2, -30.0, 6.4, 5, 12, 0x7a7fb0, 0xe4e6f4], [-26.8, -29.4, 6.4, 5, 12, 0x5c88b4, 0xdfeaf2],
  [-57.6, -13.6, 5, 5.6, 9, 0xb9605a, 0xf6e3c4], [-57.8, -6.4, 5.2, 5.4, 10, 0x5c88b4, 0xdfeaf2], [-57.6, 8.4, 5, 5.6, 9, 0xd98a5a, 0xf6e3c4], [-57.8, 15.4, 5.2, 5.6, 10, 0x7a7fb0, 0xe4e6f4],
];

/** Rows of windows on a wall that is `width` wide and faces +z. */
function windows(s: Sculpt, width: number, height: number, trim: number, seed: number): void {
  const pitch = 1.3, columns = Math.floor((width - 0.4) / pitch), row = 1.2, rows = Math.floor((height - 2) / row);
  const frame = new THREE.PlaneGeometry(0.92, 0.88), glass = new THREE.PlaneGeometry(0.74, 0.7), shop = new THREE.PlaneGeometry(width - 0.8, 1.1), ledge = new THREE.PlaneGeometry(width, 0.13);
  s.put(shop, HEADLIGHT, { at: [0, 0.85, 0.01] });
  for (let j = 0; j < rows; j++) {
    s.put(ledge, trim, { at: [0, 1.75 + j * row, 0.01] });
    for (let i = 0; i < columns; i++) {
      const x = (i - (columns - 1) / 2) * pitch, y = 1.75 + (j + 0.5) * row;
      s.put(frame, c.white, { at: [x, y, 0.01] }).put(glass, (i * 5 + j * 3 + seed * 7) % 4 === 0 ? HEADLIGHT : c.window, { at: [x, y, 0.02] });
    }
  }
}

/** The city goes on beyond its walls: high buildings that nobody can get to, on both sides of a street that runs on between them. */
export function createSkyline(materials: Materials): THREE.Mesh[] {
  const north = -HEDGE_LINE - 0.4, end = -46, west = CITY_LINE - 11, east = -HEDGE_LINE - 5.6, side = STREET_HALF_WIDTH + KERB_WIDTH;
  const ground = new Sculpt(), flat = (color: number, x0: number, x1: number, y: number) =>
    ground.put(new THREE.PlaneGeometry(x1 - x0, north - end), color, { at: [(x0 + x1) / 2, y, (north + end) / 2], rotate: UP });
  flat(c.pavement, west, east, LAWN_HEIGHT + 0.004);
  flat(c.kerb, crossroads.x - side, crossroads.x + side, LAWN_HEIGHT + 0.012);
  flat(c.road, crossroads.x - STREET_HALF_WIDTH, crossroads.x + STREET_HALF_WIDTH, LAWN_HEIGHT + 0.02);
  for (let z = north - 0.8; z > -36; z -= 1.24) ground.put(new THREE.PlaneGeometry(0.19, 0.78), c.roadLine, { at: [crossroads.x, LAWN_HEIGHT + 0.028, z], rotate: UP });

  /** Those behind the northern wall in two halves, and those at the western end, so that what is out of view costs nothing. */
  const groups = [ground, new Sculpt(), new Sculpt()];
  BUILDINGS.forEach(([x, z, w, d, h, wall, trim], n) => {
    const s = x < CITY_LINE - 3.5 ? groups[2]! : x < crossroads.x ? groups[0]! : groups[1]!;
    s.put(block(w, h, d, 0.06), wall, { at: [x, h / 2, z] });
    s.group({ at: [x, 0, z + d / 2] }, () => windows(s, w, h, trim, n));
    s.group({ at: [x - w / 2, 0, z], rotate: [0, -Math.PI / 2, 0] }, () => windows(s, d, h, trim, n + 3));
    s.group({ at: [x + w / 2, 0, z], rotate: [0, Math.PI / 2, 0] }, () => windows(s, d, h, trim, n + 5));
  });
  return groups.map((s) => {
    const mesh = new THREE.Mesh(dropUnseen(s.build()), materials.ground);
    mesh.receiveShadow = true;
    return mesh;
  });
}
