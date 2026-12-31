import * as THREE from 'three';
import { palette as c } from '../config/palette';
import { castSimpleShadow, cylinder, lathe, roundedBox, Sculpt, slab, sphere } from '../render/geometry';
import type { Materials } from '../render/materials';
import { alongLoop, HALF_SIZE, HEDGE_LINE, KERB_WIDTH, LAWN_HEIGHT, loop, roadDistance } from './layout';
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
  const outer = new THREE.Shape([[-FAR, -FAR], [FAR, -FAR], [FAR, FAR], [-FAR, FAR]].map(([x, y]) => new THREE.Vector2(x, y)));
  outer.holes.push(new THREE.Path(outline(loop.halfWidth + 0.1)));
  for (const shape of [inner, outer]) s.put(new THREE.ShapeGeometry(shape), c.lawn, { at: [0, LAWN_HEIGHT, 0], rotate: UP });
}

/** Picks the mesh a piece belongs to. Four corners of the town, so that those out of view cost nothing. */
type Corner = (x: number, z: number) => Sculpt;

function kerbs(corner: Corner): void {
  const stone = roundedBox(0.71, 0.19, KERB_WIDTH, 0.035);
  for (const side of [-1, 1]) for (const p of alongLoop(side * (loop.halfWidth + KERB_WIDTH / 2), 0.74)) {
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

/** Low brick hedges mark the edge of the world on all four sides. One mesh per side, so hidden sides cost nothing. */
function hedges(studs: Stud[]): Sculpt[] {
  const heights = [0.55, 0.75, 0.55, 0.95, 0.65], shades = [c.hedge, c.hedgeLight, c.hedge], step = 0.735, count = Math.round((2 * HEDGE_LINE) / step);
  return [0, 1, 2, 3].map((side) => {
    const s = new Sculpt();
    for (let i = 0; i < count; i++) {
      const along = -HEDGE_LINE + (i + 0.5) * step, across = side < 2 ? -HEDGE_LINE : HEDGE_LINE;
      const [x, z] = side % 2 ? [across, along] : [along, across], n = i + side * 7;
      const h = heights[n % heights.length]!, color = shades[n % shades.length]!;
      s.put(roundedBox(0.7, h, 0.7, 0.07), color, { at: [x, LAWN_HEIGHT + h / 2, z] });
      for (const dx of [-0.17, 0.17]) for (const dz of [-0.17, 0.17]) studs.push({ x: x + dx, y: LAWN_HEIGHT + h - 0.004, z: z + dz, color });
    }
    return s;
  });
}

/** Brick flowers in groups of three. */
function flowers(corner: Corner, groups: readonly (readonly [number, number])[]): void {
  const cup = (r: number, h: number, sides: number) => lathe([[r, -h / 2], [r, h / 4], [r * 0.7, h / 2], [0, h / 2]], sides); // seen from above only
  const petal = cup(0.1, 0.13, 7), heart = cup(0.085, 0.1, 7), stem = new THREE.CylinderGeometry(0.045, 0.045, 0.44, 5, 1, true), leaf = sphere(1, 6);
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

/** Simple woods outside the hedges, so the town does not end in nothing. Seen from afar and never reached. */
function woods(materials: Materials): THREE.InstancedMesh {
  const s = new Sculpt();
  s.put(cylinder(0.3, 1.4, 0.04, 6), c.trunk, { at: [0, 0.7, 0] });
  for (const [r, y, h] of [[1.3, 1.7, 0.7], [1.0, 2.4, 0.7], [0.65, 3.05, 0.6]] as const) s.put(cylinder(r, h, 0.12, 9), c.leafDark, { at: [0, y, 0] });
  const spots: [number, number, number][] = [];
  for (let i = 0; i < 40; i++) {
    const along = -21 + (i % 14) * 3.2 + ((i * 7) % 5) * 0.4, back = 20.2 + ((i * 5) % 7) * 0.9;
    spots.push(i < 14 ? [along, -back, 1.05] : i < 27 ? [back, along, 1] : [-back, along, 1.05]);
  }
  const mesh = new THREE.InstancedMesh(s.build(), materials.ground, spots.length), m = new THREE.Matrix4(), tint = new THREE.Color();
  spots.forEach(([x, z, k], i) => {
    const size = k * (0.95 + ((i * 3) % 5) * 0.09);
    mesh.setMatrixAt(i, m.makeRotationY(i).scale(new THREE.Vector3(size, size, size)).setPosition(x, LAWN_HEIGHT, z));
    mesh.setColorAt(i, tint.setScalar(0.88 + ((i * 7) % 4) * 0.06));
  });
  return mesh;
}

export interface SceneryPlan { paving: readonly Paving[]; flowers: readonly (readonly [number, number])[]; covered: (x: number, z: number) => boolean }

/** Everything that cannot be smashed. */
export function createScenery(materials: Materials, plan: SceneryPlan): { group: THREE.Group; studs: StudField } {
  const group = new THREE.Group(), flat = new Sculpt(), corners = [0, 1, 2, 3].map(() => new Sculpt()), studs: Stud[] = [];
  road(flat);
  lawns(flat);
  const corner: Corner = (x, z) => corners[(x > 0 ? 1 : 0) + (z > loop.z ? 2 : 0)]!;
  kerbs(corner);
  paving(flat, plan.paving);
  flowers(corner, plan.flowers);
  const sides = hedges(studs), edge = HALF_SIZE + 3.4;
  for (let x = -edge; x < edge; x += STUD_SPACING) for (let z = -edge; z < edge; z += STUD_SPACING) {
    if (roadDistance(x, z) < KERB_WIDTH + 0.17 || plan.covered(x, z) || onPaving(plan.paving, x, z)) continue;
    studs.push({ x, y: LAWN_HEIGHT - 0.005, z, color: c.lawn });
  }
  const add = (s: Sculpt, castShadow: boolean) => {
    const mesh = new THREE.Mesh(s.build(), materials.ground);
    mesh.receiveShadow = true;
    if (castShadow) castSimpleShadow(mesh);
    group.add(mesh);
  };
  add(flat, false);
  for (const s of corners) add(s, false);
  for (const side of sides) add(side, true);
  const field = new StudField(studs, materials.ground);
  group.add(field.group, woods(materials));
  group.traverse((o) => { o.updateMatrix(); o.matrixAutoUpdate = false; });
  return { group, studs: field };
}

