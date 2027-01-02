import * as THREE from 'three';
import { palette as c } from '../config/palette';
import { APART, block, castSimpleShadow, cylinder, lathe, nub, roundedBox, Sculpt, slab } from '../render/geometry';
import type { Quality } from '../config/quality';
import type { Materials } from '../render/materials';
import { dropUnseen } from '../render/unseen';
import { alongLoop, beachHeight, beachOpening, boardwalk, BOARDWALK_HALF_WIDTH, boardwalkDistance, BUOY_LINE, CITY_LINE, cityOpening, crossroads, DINO_LINE, dinoOpening, FIRST_EARTH_TRAIL, FOREST_LINE, groundHeight, HALF_SIZE, HEDGE_LINE, isCity, KERB_WIDTH, LAWN_HEIGHT, loop, opening, roadDistance, seaDistance, streetDistance, TRAIL_HALF_WIDTH, trailDistance, trails } from './layout';
import { createSea } from './sea';
import { createSkyline } from './skyline';
import { cityGround, type Base } from './streets';
import { STUD_SPACING, StudField, type Stud } from './studs';

const FAR = 70, UP: [number, number, number] = [-Math.PI / 2, 0, 0];

function outline(offset: number): THREE.Vector2[] {
  return alongLoop(offset, 0.35).map(({ x, z }) => new THREE.Vector2(x, -z));
}

function road(s: Sculpt): void {
  s.put(new THREE.PlaneGeometry(2 * HALF_SIZE, 2 * HALF_SIZE), c.roadSeam, { at: [0, -0.03, 0], rotate: UP });
  const tile = 2.4, plate = new THREE.PlaneGeometry(tile - 0.02, tile - 0.02);
  for (let x = -14.4; x <= 14.4; x += tile) for (let z = -12; z <= 13.2; z += tile) {
    if (roadDistance(x, z) < tile) s.put(plate, c.road, { at: [x, 0, z], rotate: UP });
  }
  const dash = new THREE.BoxGeometry(0.78, 0.03, 0.19);
  const crossing = -4.1;
  for (const p of alongLoop(0, 1.24)) if (p.z > loop.z || Math.abs(p.x - crossing) > 1.5) s.put(dash, c.roadLine, { at: [p.x, 0.008, p.z], rotate: [0, p.yaw, 0] });
  // A zebra crossing between the two northern houses.
  const stripe = new THREE.BoxGeometry(1.7, 0.03, 0.36);
  for (let i = 0; i < 6; i++) s.put(stripe, c.roadLine, { at: [crossing, 0.012, loop.z - loop.halfZ - 2.05 + i * 0.82] });
}

function lawns(s: Sculpt): void {
  const inner = new THREE.Shape(outline(-loop.halfWidth - 0.1));
  // Around the road from the city street's southern side, clockwise as seen on the map, back to its northern side.
  const offset = loop.halfWidth + 0.1, street = [loop.z - offset, loop.z + offset] as const, west = loop.x - loop.halfX - offset;
  const round = alongLoop(offset, 0.35), inStreet = ({ x, z }: { x: number; z: number }) => x < loop.x && z > street[0] && z < street[1];
  const first = round.findIndex((p, i) => !inStreet(p) && inStreet(round[(i + round.length - 1) % round.length]!));
  const edge = [...round.slice(first), ...round.slice(0, first)].filter((p) => !inStreet(p)).reverse();
  const outer = new THREE.Shape([
    [-HEDGE_LINE, -HEDGE_LINE], [HEDGE_LINE, -HEDGE_LINE], [HEDGE_LINE, HEDGE_LINE], [-HEDGE_LINE, HEDGE_LINE], [-HEDGE_LINE, street[1]], [west, street[1]],
    ...edge.map(({ x, z }) => [x, z] as const), [west, street[0]], [-HEDGE_LINE, street[0]],
  ].map(([x, z]) => new THREE.Vector2(x, -z!)));
  for (const shape of [inner, outer]) s.put(new THREE.ShapeGeometry(shape), c.lawn, { at: [0, LAWN_HEIGHT, 0], rotate: UP });
}

/** The side of a square plate that carries four by four studs. */
const PLATE = 4 * STUD_SPACING;

/**
 * The forest floor: square plates in shades of moss. Only some of them have studs. It looks like a real
 * floor of toy bricks, and studs everywhere would leave no room for the trees in the triangle budget.
 */
function forestFloor(s: Sculpt, studs: Stud[]): void {
  const north = FOREST_LINE - 45;
  const east = 29; // from there on it is sand and sea
  s.put(new THREE.PlaneGeometry(FAR + east, -HEDGE_LINE - north), c.mossSeam, { at: [(east - FAR) / 2, LAWN_HEIGHT - 0.012, (north - HEDGE_LINE) / 2], rotate: UP });
  const plate = new THREE.PlaneGeometry(PLATE - 0.025, PLATE - 0.025), shades = [c.moss, c.mossLight, c.moss, c.mossDark];
  const columns = Math.ceil(24 / PLATE), rows = Math.ceil((-HEDGE_LINE - FOREST_LINE + 7) / PLATE);
  for (let i = -columns; i < columns; i++) for (let j = 0; j < rows; j++) {
    const x = (i + 0.5) * PLATE, z = -HEDGE_LINE - (j + 0.5) * PLATE, patch = Math.sin(i * 0.9 + j * 0.35) + Math.sin(j * 0.8 - i * 0.45 + 2) + Math.sin(i * 2.3 + j * 3.1) * 0.7;
    const color = shades[Math.abs(i * 7 + j * 13 + i * j * 3) % shades.length]!;
    s.put(plate, color, { at: [x, LAWN_HEIGHT, z], rotate: UP });
    if (patch < 0.5 || Math.abs(x) > HEDGE_LINE + 1) continue;
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
      const sx = x + (a - 1.5) * STUD_SPACING, sz = z + (b - 1.5) * STUD_SPACING;
      if (trailDistance(sx, sz) > 0.2) studs.push({ x: sx, y: LAWN_HEIGHT - 0.005, z: sz, color });
    }
  }
}

/** The ground of the dinosaurs, laid like the forest floor but in brighter shades. Beside its first part lie the city and the beach. */
function jungleFloor(s: Sculpt, studs: Stud[], bare: readonly Bare[], covered: SceneryPlan['covered']): void {
  // The sand goes on a little farther south than the city.
  const L = HEDGE_LINE, beside = L + 8, sandy = L + 7 * PLATE, east = 29, south = DINO_LINE + 22, seam = (x0: number, x1: number, z0: number, z1: number) => s.put(new THREE.PlaneGeometry(x1 - x0, z1 - z0), c.jungleSeam, { at: [(x0 + x1) / 2, LAWN_HEIGHT - 0.012, (z0 + z1) / 2], rotate: UP });
  seam(-L, L, L, beside);
  seam(-FAR, L, beside, south);
  seam(L, east, sandy, south);
  const plate = new THREE.PlaneGeometry(PLATE - 0.025, PLATE - 0.025), shades = [c.jungleFloor, c.jungleFloorLight, c.jungleFloor, c.jungleFloorDark];
  const columns = Math.ceil(26 / PLATE), rows = Math.ceil((DINO_LINE - L + 9) / PLATE);
  for (let i = -columns; i < columns; i++) for (let j = 0; j < rows; j++) {
    const x = (i + 0.5) * PLATE, z = L + (j + 0.5) * PLATE, patch = Math.sin(i * 0.8 + j * 0.5 + 1) + Math.sin(j * 0.7 - i * 0.55) + Math.sin(i * 2.1 + j * 2.9) * 0.7;
    if (Math.abs(x) + PLATE / 2 > L && z - PLATE / 2 < (x > 0 ? sandy - 0.01 : beside) || x + PLATE / 2 > east) continue;
    const color = shades[Math.abs(i * 7 + j * 13 + i * j * 3) % shades.length]!;
    s.put(plate, color, { at: [x, LAWN_HEIGHT, z], rotate: UP });
    if (patch < 0.5 || Math.abs(x) > L) continue;
    for (let k = 0; k < 16; k++) {
      const sx = x + ((k % 4) - 1.5) * STUD_SPACING, sz = z + ((k >> 2) - 1.5) * STUD_SPACING;
      if (trailDistance(sx, sz) > 0.2 && !covered(sx, sz)) studs.push({ x: sx, y: LAWN_HEIGHT - 0.005, z: sz, color });
    }
  }
  for (const { x, z, width, depth, color } of bare) s.put(new THREE.CircleGeometry(0.5, 40), color, { at: [x, LAWN_HEIGHT + 0.004, z], rotate: UP, scale: [width, depth, 1] });
}

/** A level sheet with the given corners, each at the height of the ground. */
function sheet(xs: readonly number[], zs: readonly number[], lift: number, height = groundHeight): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(1, 1, xs.length - 1, zs.length - 1), p = g.attributes.position!, normal = g.attributes.normal!;
  zs.forEach((z, j) => xs.forEach((x, i) => { p.setXYZ(j * xs.length + i, x, height(x, z) + lift, z); normal.setXYZ(j * xs.length + i, 0, 1, 0); }));
  return g;
}
const steps = (from: number, to: number, count: number) => Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);

/** The beach: square plates like the forest floor, but of sand, sloping into the water. */
function sand(s: Sculpt, studs: Stud[]): void {
  const L = HEDGE_LINE, south = L + 9, columns = Math.ceil((BUOY_LINE + 2 - L) / PLATE), rows = Math.ceil((south + L) / PLATE), shades = [c.sandLight, c.sandPale, c.sandLight, c.sand];
  s.put(sheet(steps(L, L + columns * PLATE, columns), steps(-L, -L + rows * PLATE, rows), -0.012), c.sandDark);
  // The shore goes on past the end of the beach, behind the woods.
  for (const [from, to] of [[-80, -L], [-L + rows * PLATE, 72]] as const) s.put(sheet([28.5, 30, 32, 34, 38], steps(from, to, 24), 0, beachHeight), c.sandLight);
  const inset = 0.0125;
  for (let i = 0; i < columns; i++) for (let j = 0; j < rows; j++) {
    const x = L + i * PLATE, z = -L + j * PLATE, middle = [x + PLATE / 2, z + PLATE / 2] as const;
    if (seaDistance(...middle) > 2.5) continue; // under water
    const color = shades[(i * 7 + j * 13 + i * j * 3) % shades.length]!, patch = Math.sin(i * 1.1 + j * 0.45) + Math.sin(j * 0.7 - i * 0.5 + 1) + Math.sin(i * 2.7 + j * 3.4) * 0.6;
    s.put(sheet([x + inset, x + PLATE - inset], [z + inset, z + PLATE - inset], 0), color);
    if (patch < 0.75 || seaDistance(...middle) > -2.8 || z > L) continue;
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
      const sx = middle[0] + (a - 1.5) * STUD_SPACING, sz = middle[1] + (b - 1.5) * STUD_SPACING;
      if (boardwalkDistance(sx, sz) > 0.2) studs.push({ x: sx, y: groundHeight(sx, sz) - 0.005, z: sz, color });
    }
  }
}

/** Planks from the path to the lighthouse, no two quite alike. */
function planks(s: Sculpt): void {
  const width = 0.4, plank = [0, 0.1, -0.08].map((extra) => roundedBox(width - 0.05, 0.08, 2 * BOARDWALK_HALF_WIDTH + extra, 0.02)), shades = [c.plank, c.plankLight, c.plank, c.plankDark];
  let travelled = 0, n = 0;
  for (let i = 1; i < boardwalk.length; i++) {
    const [ax, az] = boardwalk[i - 1]!, [bx, bz] = boardwalk[i]!, length = Math.hypot(bx - ax, bz - az);
    for (; travelled < length; travelled += width, n++) {
      const t = travelled / length;
      s.put(plank[n % 3]!, shades[(n * 5 + (n >> 2)) % 4]!, { at: [ax + (bx - ax) * t, LAWN_HEIGHT + 0.035 + (n % 2) * APART, az + (bz - az) * t], rotate: [0, -Math.atan2(bz - az, bx - ax) + Math.sin(n * 2.3) * 0.02, 0] });
    }
    travelled -= length;
  }
}

/** A flat band along a line of points. */
function ribbon(points: readonly (readonly [number, number])[], halfWidth: number): THREE.PlaneGeometry {
  const n = points.length, closed = points[0]![0] === points[n - 1]![0] && points[0]![1] === points[n - 1]![1];
  const g = new THREE.PlaneGeometry(1, 1, n - 1, 1), p = g.attributes.position!, normal = g.attributes.normal!;
  points.forEach(([x, z], i) => {
    const [ax, az] = points[i > 0 ? i - 1 : closed ? n - 2 : 0]!, [bx, bz] = points[i < n - 1 ? i + 1 : closed ? 1 : n - 1]!, l = Math.hypot(bx - ax, bz - az);
    const left = [(bz - az) / l, -(bx - ax) / l] as const;
    p.setXYZ(i, x + left[0] * halfWidth, 0, z + left[1] * halfWidth);
    p.setXYZ(i + n, x - left[0] * halfWidth, 0, z - left[1] * halfWidth);
  });
  for (let i = 0; i < normal.count; i++) normal.setXYZ(i, 0, 1, 0);
  return g;
}

/** The sandy trail, with flat stones to walk on and pebbles along its edges. */
function trail(flat: Sculpt, corner: Corner): void {
  const pebble = nub(0.32, 0.18, 0.27), stones = [0.36, 0.28, 0.42].map((r) => lathe([[r, -0.03], [r, 0.015], [r - 0.025, 0.035], [0, 0.035]], 8).scale(1, 1, 0.72)); // no underside
  trails.forEach((points, t) => {
    const earth = t >= FIRST_EARTH_TRAIL;
    flat.put(ribbon(points, TRAIL_HALF_WIDTH), earth ? c.earthDark : c.sandDark, { at: [0, LAWN_HEIGHT + 0.006, 0] });
    flat.put(ribbon(points, TRAIL_HALF_WIDTH - 0.14), earth ? c.earth : c.sand, { at: [0, LAWN_HEIGHT + 0.012, 0] });
    for (let i = 1; i < points.length; i++) {
      const [ax, az] = points[i - 1]!, [x, z] = points[i]!, a = Math.atan2(z - az, x - ax), n = i + t * 5, across = [-Math.sin(a), Math.cos(a)] as const;
      const s = corner(x, z), off = Math.sin(n * 2.4) * 0.55;
      // Some lie partly on top of others. Each colour has a height of its own, or both would flicker there.
      s.put(stones[n % 3]!, n % 2 ? c.sandLight : earth ? c.sandDark : c.stone, { at: [x + across[0] * off, LAWN_HEIGHT + 0.03 + (n % 2) * APART, z + across[1] * off], rotate: [0, n * 1.3, 0] });
      for (const side of [-1, 1]) {
        if ((n * 3 + side) % 5 > 2) continue;
        const d = TRAIL_HALF_WIDTH + 0.02 + (n % 3) * 0.05, px = x + across[0] * d * side, pz = z + across[1] * d * side;
        if (trailDistance(px, pz) < -0.08) continue; // where two trails meet
        s.put(pebble, n % 2 ? c.rock : c.rockLight, { at: [px, LAWN_HEIGHT + 0.05, pz], rotate: [0, n * 0.9, 0], scale: 0.8 + (n % 4) * 0.15 });
      }
    }
  });
}

/** Picks the mesh a piece belongs to. The world is cut into parts, so that what is out of view costs nothing. */
export type Corner = (x: number, z: number) => Sculpt;

function kerbs(corner: Corner): void {
  const stone = block(0.71, 0.19, KERB_WIDTH, 0.035);
  for (const side of [-1, 1]) for (const p of alongLoop(side * (loop.halfWidth + KERB_WIDTH / 2), 0.74)) {
    if (streetDistance(p.x, p.z) < KERB_WIDTH / 2) continue; // the way to the city
    corner(p.x, p.z).put(stone, c.kerb, { at: [p.x, 0.085, p.z], rotate: [0, p.yaw, 0] });
  }
}

/** Garden paths from the road to the doors. */
export interface Paving { x: number; z: number; yaw: number; length: number }
function paving(s: Sculpt, paths: readonly Paving[]): void {
  const slabGeometry = slab(1.25, 0.56, 0.08, 0.08, 0.025);
  for (const { x, z, yaw, length } of paths) for (let d = 0.35; d < length; d += 0.64) {
    s.put(slabGeometry, c.stone, { at: [x + Math.sin(yaw) * d, LAWN_HEIGHT + 0.05, z + Math.cos(yaw) * d], rotate: [0, yaw, 0] });
  }
}

const onPaving = (paths: readonly Paving[], x: number, z: number) => paths.some((p) => {
  const dx = x - p.x, dz = z - p.z, along = dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw), across = dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw);
  return Math.abs(across) < 0.78 && along > -0.2 && along < p.length + 0.35;
});

interface Hedge { from: readonly [number, number]; to: readonly [number, number]; kind?: 'wild' | 'rocky' | 'concrete' | 'jungle'; gap?: { at: number; halfWidth: number } }
const L = HEDGE_LINE, F = FOREST_LINE, D = DINO_LINE;
const HEDGES: readonly Hedge[] = [
  { from: [-L, -L], to: [L, -L], gap: { at: opening.x + L, halfWidth: opening.halfWidth } },
  { from: [-L, -L], to: [-L, L], gap: { at: cityOpening.z + L, halfWidth: cityOpening.halfWidth } }, { from: [-L, L], to: [L, L], gap: { at: dinoOpening.x + L, halfWidth: dinoOpening.halfWidth } }, { from: [L, -L], to: [L, L], gap: { at: beachOpening.z + L, halfWidth: beachOpening.halfWidth } },
  { from: [-L, F], to: [L, F], kind: 'wild' }, { from: [-L, F], to: [-L, -L - 0.7], kind: 'wild' }, { from: [L, F], to: [L, -L - 0.7], kind: 'wild' },
  { from: [L + 0.7, -L], to: [BUOY_LINE, -L], kind: 'rocky' }, { from: [L + 0.7, L], to: [BUOY_LINE, L], kind: 'rocky' },
  { from: [CITY_LINE, -L], to: [-L - 0.7, -L], kind: 'concrete' }, { from: [CITY_LINE, L], to: [-L - 0.7, L], kind: 'concrete' }, { from: [CITY_LINE, -L + 0.7], to: [CITY_LINE, L - 0.7], kind: 'concrete' },
  { from: [-L, D], to: [L, D], kind: 'jungle' }, { from: [-L, L + 0.7], to: [-L, D], kind: 'jungle' }, { from: [L, L + 0.7], to: [L, D], kind: 'jungle' },
];

/** Low brick hedges mark the edge of the world and divide town from forest, beach and dinosaurs. One mesh for each, so hidden ones cost nothing. */
function hedges(studs: Stud[]): Sculpt[] {
  const heights = [0.55, 0.75, 0.55, 0.95, 0.65], step = 0.735;
  return HEDGES.map(({ from, to, kind, gap }, side) => {
    const s = new Sculpt(), dx = to[0] - from[0], dz = to[1] - from[1], length = Math.hypot(dx, dz), count = Math.round(length / step);
    // In the forest there are mossy stones among the leaves, and by the sea nothing but stones.
    const shades = kind === 'rocky' ? [c.rock, c.rockLight, c.sandDark, c.rockDark, c.rockLight] : kind === 'concrete' ? [c.rockLight, c.pavementDark, c.rock] : kind === 'jungle' ? [c.basalt, c.hedge, c.basaltLight, c.pine, c.hedgeLight, c.basaltDark, c.hedge] : kind === 'wild' ? [c.pine, c.rock, c.hedge, c.pineLight, c.rockDark, c.hedge, c.pine] : [c.hedge, c.hedgeLight, c.hedge];
    for (let i = 0; i < count; i++) {
      const d = ((i + 0.5) / count) * length, x = from[0] + (dx * d) / length, z = from[1] + (dz * d) / length, n = i + side * 7;
      const fromGap = gap ? Math.abs(d - gap.at) - gap.halfWidth : Infinity;
      if (fromGap < 0.3) continue;
      // The gap has a taller block on either side, like a gate.
      const barrier = kind === 'concrete' && roadDistance(x, z) < 0; // where a street goes on out of the city
      const h = fromGap < 1.04 ? 1.35 : barrier ? 0.75 : heights[n % heights.length]!, color = barrier ? (i % 2 ? c.white : c.barrierOrange) : shades[n % shades.length]!;
      const base = kind === 'rocky' || kind === 'concrete' ? groundHeight(x, z) : LAWN_HEIGHT;
      s.put(block(0.7, h, 0.7, 0.07), color, { at: [x, base + h / 2, z] });
      for (const ox of [-0.17, 0.17]) for (const oz of [-0.17, 0.17]) studs.push({ x: x + ox, y: base + h - 0.004, z: z + oz, color });
    }
    return s;
  });
}

/** Brick flowers in groups of three. */
function flowers(corner: Corner, groups: readonly (readonly [number, number])[]): void {
  const cup = (r: number, h: number, sides: number) => lathe([[r, -h / 2], [r, h / 4], [r * 0.7, h / 2], [0, h / 2]], sides); // seen from above only
  const petal = cup(0.1, 0.13, 7), heart = cup(0.085, 0.1, 7), stem = new THREE.CylinderGeometry(0.045, 0.045, 0.44, 5, 1, true), leaf = lathe([[0, -1], [0.9, 0], [0, 1]], 6);
  const colors = [c.pink, c.white, c.yellow];
  groups.forEach(([gx, gz], g) => {
    const s = corner(gx, gz);
    for (let i = 0; i < 3; i++) {
      const a = g * 1.7 + i * 2.1, color = colors[(g + i) % 3]!, size = 1 + ((g * 7 + i * 3) % 5) * 0.07;
      s.group({ at: [gx + Math.cos(a) * 0.42, LAWN_HEIGHT, gz + Math.sin(a) * 0.3], scale: size }, () => {
        s.put(stem, c.stem, { at: [0, 0.22, 0] });
        for (let k = 0; k < 4; k++) {
          const b = a + (k * Math.PI) / 2;
          s.put(leaf, c.stem, { at: [Math.cos(b) * 0.17, 0.12 + (k % 2) * 0.07, Math.sin(b) * 0.17], rotate: [0, -b, 0.35], scale: [0.17, 0.05, 0.1] });
        }
        // Tilted a little, so the faces are seen from the camera.
        s.group({ at: [0, 0.44, 0], rotate: [0.4, 0, 0.1] }, () => {
          for (let k = 0; k < 5; k++) { const b = a + (k / 5) * Math.PI * 2; s.put(petal, color, { at: [Math.cos(b) * 0.137, 0.03, Math.sin(b) * 0.137] }); }
          s.put(heart, color === c.yellow ? 0xffa800 : c.yellow, { at: [0, 0.1, 0] });
        });
      });
    }
  });
}

/** Simple woods outside the hedges, so the world does not end in nothing. Seen from afar and never reached. */
function woods(materials: Materials): THREE.InstancedMesh[] {
  const tree = (color: number, layers: readonly (readonly [r: number, y: number, h: number, top: number])[]) => {
    const s = new Sculpt();
    s.put(cylinder(0.3, 1.4, 0.04, 6), c.trunk, { at: [0, 0.7, 0] });
    for (const [r, y, h, top] of layers) s.put(cylinder(top, h, 0.04, 9, r), color, { at: [0, y, 0] });
    return dropUnseen(s.build(), true);
  };
  const round = tree(c.leafDark, [[1.3, 1.7, 0.7, 1.3], [1.0, 2.4, 0.7, 1.0], [0.65, 3.05, 0.6, 0.65]]);
  const pointed = tree(c.pine, [[1.35, 1.5, 1.0, 0.7], [1.05, 2.4, 0.95, 0.45], [0.7, 3.3, 1.0, 0.06]]);
  const leafy = tree(c.hedge, [[1.45, 3.1, 0.6, 1.45], [1.05, 3.7, 0.6, 1.05]]);
  const m = new THREE.Matrix4(), tint = new THREE.Color();
  const row = (geometry: THREE.BufferGeometry, count: number, place: (along: number, back: number) => readonly [number, number], gap: number) => {
    const mesh = new THREE.InstancedMesh(geometry, materials.groundSwarm, count);
    for (let i = 0; i < count; i++) {
      const [x, z] = place(i * gap + ((i * 7) % 5) * 0.4, 3.2 + ((i * 5) % 7) * 0.9), size = 1 + ((i * 3) % 5) * 0.09;
      mesh.setMatrixAt(i, m.makeRotationY(i).scale(new THREE.Vector3(size, size, size)).setPosition(x, LAWN_HEIGHT, z));
      mesh.setColorAt(i, tint.setScalar(0.88 + ((i * 7) % 4) * 0.06));
    }
    mesh.computeBoundingSphere();
    return mesh;
  };
  return [
    row(round, 5, (along, back) => [25.5 + along, -HEDGE_LINE - back], 1.5),
    row(pointed, 17, (along, back) => [HEDGE_LINE + back, FOREST_LINE + along], 1.9), row(pointed, 15, (along, back) => [-HEDGE_LINE - back, FOREST_LINE + along], 1.9),
    row(pointed, 24, (along, back) => [-23 + along, FOREST_LINE - back], 1.9),
    row(leafy, 11, (along, back) => [Math.min(HEDGE_LINE + back, 26), HEDGE_LINE + 11 + along], 2.1), row(leafy, 11, (along, back) => [-HEDGE_LINE - back, HEDGE_LINE + 11 + along], 2.1),
  ];
}

/** An oval where nothing grows. */
export interface Bare { x: number; z: number; width: number; depth: number; color: number }
export interface SceneryPlan { paving: readonly Paving[]; flowers: readonly (readonly [number, number])[]; covered: (x: number, z: number) => boolean; /** What buildings in the city stand on. */ bases?: readonly Base[]; bare?: readonly Bare[] }

export interface Scenery {
  group: THREE.Group;
  update(dt: number, camera: THREE.Vector3): void;
  setQuality(quality: Quality): void;
  /** Draws all of it, in view or not, so that nothing has to be prepared the first time it is seen. */
  warm(visible: boolean): void;
}

/** Everything that cannot be smashed. */
export function createScenery(materials: Materials, plan: SceneryPlan): Scenery {
  const group = new THREE.Group(), flat = new Sculpt(), beach = new Sculpt(), corners = Array.from({ length: 27 }, () => new Sculpt()), quarters = Array.from({ length: 4 }, () => new Sculpt()), studs: Stud[] = [];
  road(flat);
  lawns(flat);
  forestFloor(flat, studs);
  jungleFloor(flat, studs, plan.bare ?? [], plan.covered);
  sand(beach, studs);
  planks(beach);
  // Nine each for the town, the forest and the dinosaurs. The city has four.
  const third = (v: number, from: number, to: number) => Math.min(2, Math.max(0, Math.floor(((v - from) / (to - from)) * 3)));
  const row = (z: number) => z > HEDGE_LINE ? 6 + third(z, HEDGE_LINE, DINO_LINE) : z > -HEDGE_LINE ? third(z, -HEDGE_LINE, HEDGE_LINE) : 3 + third(z, FOREST_LINE, -HEDGE_LINE);
  const corner: Corner = (x, z) => x > HEDGE_LINE ? beach : isCity(x, z) ? quarters[(x < crossroads.x ? 0 : 1) + (z < crossroads.z ? 0 : 2)]! : corners[third(x, -HEDGE_LINE, HEDGE_LINE) + 3 * row(z)]!;
  kerbs(corner);
  cityGround(corner, studs, plan.bases ?? []);
  trail(flat, corner);
  paving(flat, plan.paving);
  flowers(corner, plan.flowers);
  const sides = hedges(studs), edge = HALF_SIZE + 3.4;
  for (let x = -edge; x < HEDGE_LINE; x += STUD_SPACING) for (let z = -HEDGE_LINE + STUD_SPACING / 2; z < HEDGE_LINE; z += STUD_SPACING) {
    if (x < -HEDGE_LINE || trailDistance(x, z) < 0.2 || roadDistance(x, z) < KERB_WIDTH + 0.17 || plan.covered(x, z) || onPaving(plan.paving, x, z)) continue;
    studs.push({ x, y: LAWN_HEIGHT - 0.005, z, color: c.lawn });
  }
  const add = (s: Sculpt, castShadow: boolean) => {
    const mesh = new THREE.Mesh(dropUnseen(s.build()), materials.ground);
    mesh.receiveShadow = true;
    if (castShadow) castSimpleShadow(mesh);
    group.add(mesh);
  };
  add(flat, false);
  add(beach, false);
  for (const s of [...corners, ...quarters]) add(s, false);
  for (const side of sides) add(side, true);
  // Small chunks leave out more of what is out of view. Large ones are for devices where every draw call costs more than the studs in it.
  const field = new StudField(studs, materials.groundSwarm, 5 * PLATE, ['detailed', 'simple', 'plain']), plainField = new StudField(studs, materials.groundSwarm, 10 * PLATE, ['simple', 'plain']), fields = [field, plainField];
  plainField.group.visible = false;
  group.add(field.group, plainField.group, ...woods(materials), ...createSkyline(materials));
  group.traverse((o) => { o.updateMatrix(); o.matrixAutoUpdate = false; });
  const sea = createSea(materials);
  group.add(sea.group);
  return {
    group,
    update(dt, camera) { for (const f of fields) if (f.group.visible) f.update(camera); sea.update(dt); },
    setQuality({ plainStuds }) { field.group.visible = !plainStuds; plainField.group.visible = plainStuds; },
    warm(visible) { group.traverse((o) => { o.frustumCulled = !visible; }); for (const f of fields) f.warm(visible); },
  };
}

