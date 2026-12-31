import * as THREE from 'three';
import { palette as c } from '../../config/palette';
import { cylinder, extrude, knob, roundedBox, Sculpt, sphere } from '../../render/geometry';
import { assemble, type PartSpec } from '../assemble';
import type { DestructibleDef } from '../types';

export interface HouseColors { wall: number; roof: number; door: number; flowers: readonly [number, number] }

/** Faces +z. */
const W = 5.2, D = 3.6, H = 1.9, T = 0.3, BASE = 0.12, COURSE = 0.2375;
const PITCH = 0.72, OVERHANG = 0.32;
const front = D / 2, SIDES = [-1, 1] as const;
type Vec3 = [number, number, number];

const darker = (color: number, k: number) => new THREE.Color(color).multiplyScalar(k).getHex();

/** A piece of wall with brick courses drawn as fine lines on the outside. `normal` is the way it faces. */
function wall(s: Sculpt, color: number, x0: number, x1: number, y0: number, y1: number, at: Vec3, yaw: number): void {
  const w = x1 - x0, h = y1 - y0, seam = darker(color, 0.78);
  s.group({ at, rotate: [0, yaw, 0] }, () => {
    s.put(roundedBox(w - 0.012, h - 0.008, T, 0.025), color, { at: [(x0 + x1) / 2, (y0 + y1) / 2, 0] });
    const line = (px: number, py: number, lw: number, lh: number) => s.put(new THREE.PlaneGeometry(lw, lh), seam, { at: [px, py, T / 2 + 0.003] });
    const first = Math.ceil((y0 - BASE + 0.02) / COURSE), last = Math.floor((y1 - BASE - 0.02) / COURSE);
    for (let i = first; i <= last; i++) line((x0 + x1) / 2, BASE + i * COURSE, w - 0.05, 0.014);
    for (let i = first - 1; i <= last; i++) {
      const low = Math.max(y0, BASE + i * COURSE), high = Math.min(y1, BASE + (i + 1) * COURSE);
      if (high - low < 0.05) continue;
      for (let x = -W / 2 + (((i % 2) + 2) % 2 ? 0.43 : 0.86); x < W / 2; x += 0.86) if (x > x0 + 0.08 && x < x1 - 0.08) line(x, (low + high) / 2, 0.014, high - low);
    }
  });
}

function windowPart(s: Sculpt, x: number, flower: number): void {
  const y = BASE + 1.12, z = front;
  s.put(roundedBox(0.9, 0.98, 0.18, 0.035), c.white, { at: [x, y, z] });
  for (const a of SIDES) for (const b of SIDES) s.put(roundedBox(0.32, 0.355, 0.05, 0.015), c.window, { at: [x + a * 0.195, y + b * 0.208, z + 0.075] });
  s.put(roundedBox(0.94, 0.23, 0.34, 0.045), c.stem, { at: [x, y - 0.58, z + 0.2] });
  const petal = cylinder(0.09, 0.12, 0.03, 7), heart = cylinder(0.075, 0.08, 0.02, 7);
  for (const k of SIDES) s.group({ at: [x + k * 0.22, y - 0.39, z + 0.24], rotate: [0.42, 0, 0] }, () => {
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; s.put(petal, flower, { at: [Math.cos(a) * 0.125, 0, Math.sin(a) * 0.125] }); }
    s.put(heart, flower === c.yellow ? 0xffa800 : c.yellow, { at: [0, 0.07, 0] });
  });
}

function arch(halfWidth: number, height: number, depth: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-halfWidth, 0).lineTo(halfWidth, 0).lineTo(halfWidth, height - halfWidth).absarc(0, height - halfWidth, halfWidth, 0, Math.PI, false).closePath();
  return extrude(s, depth, 0.025, 8);
}

function door(s: Sculpt, color: number): void {
  s.put(arch(0.5, 1.5, 0.2), c.white, { at: [0, BASE + 0.2, front] });
  s.put(arch(0.36, 1.35, 0.1), color, { at: [0, BASE + 0.2, front + 0.1] });
  for (const k of SIDES) s.put(roundedBox(0.016, 1.1, 0.01, 0.003), darker(color, 0.7), { at: [k * 0.12, BASE + 0.78, front + 0.152] });
  s.put(sphere(0.085, 10), c.yellow, { at: [0.23, BASE + 0.82, front + 0.2] });
}

function lantern(s: Sculpt): void {
  const x = 0.8, y = BASE + 1.36, z = front + 0.2;
  s.put(roundedBox(0.1, 0.5, 0.08, 0.02), 0x23252b, { at: [x, y, front + 0.02] });
  s.put(cylinder(0.1, 0.1, 0.025, 10, 0.19), 0x23252b, { at: [x, y + 0.23, z] });
  s.put(cylinder(0.12, 0.36, 0.02, 10), c.yellow, { at: [x, y, z] });
  s.put(cylinder(0.15, 0.07, 0.02, 10), 0x23252b, { at: [x, y - 0.22, z] });
}

function roofPanel(s: Sculpt, color: number, side: number, column: number): void {
  const run = D / 2 + OVERHANG, length = run / Math.cos(PITCH), width = (W + 0.56) / 3, x = (column - 1) * width;
  s.group({ at: [x, BASE + H + (run * Math.tan(PITCH)) / 2 - 0.12, (side * run) / 2], rotate: [side * PITCH, 0, 0] }, () => {
    s.put(roundedBox(width - 0.012, 0.2, length + 0.08, 0.04), color);
    const stud = knob(0.13, 0.1, 0.03, 7), rows = 5, columns = 4;
    for (let i = 0; i < columns; i++) for (let j = 0; j < rows; j++) {
      const down = -length / 2 + 0.24 + j * ((length - 0.42) / (rows - 1));
      if (side > 0 && column === 1 && j > 1) continue; // the gable over the door sits here
      if (side < 0 && j > 1) continue; // the back is only ever seen in flight
      s.put(stud, color, { at: [(i - (columns - 1) / 2) * (width / columns), 0.14, side * down] });
    }
  });
}

function gableOverDoor(s: Sculpt, colors: HouseColors): void {
  const shape = new THREE.Shape([[-0.86, -0.45], [0.86, -0.45], [0.86, 0], [0, 0.74], [-0.86, 0]].map(([x, y]) => new THREE.Vector2(x, y)));
  s.put(extrude(shape, 0.7, 0.01, 1), colors.wall, { at: [0, BASE + H, front - 0.3] });
  for (const k of SIDES) s.put(roundedBox(1.22, 0.2, 1.36, 0.045), colors.roof, { at: [k * 0.5, BASE + H + 0.5, front - 0.4], rotate: [0, 0, -k * PITCH] });
}

function sideGable(s: Sculpt, color: number, side: number): void {
  const h = (D / 2) * Math.tan(PITCH) - 0.06, shape = new THREE.Shape([[-D / 2, 0], [D / 2, 0], [0, h]].map(([x, y]) => new THREE.Vector2(x, y)));
  s.put(extrude(shape, 0.24, 0.012, 1), color, { at: [side * (W / 2 - 0.14), BASE + H, 0], rotate: [0, Math.PI / 2, 0] });
}

function parts(colors: HouseColors): PartSpec[] {
  const { wall: paint } = colors, z = front - T / 2, x = W / 2 - T / 2, mid = BASE + H / 2, top = BASE + H;
  const frontWall = (x0: number, x1: number, y0: number, y1: number) => (s: Sculpt) => wall(s, paint, x0, x1, y0, y1, [0, 0, z], 0);
  const backWall = (x0: number, x1: number) => (s: Sculpt) => wall(s, paint, x0, x1, BASE, top, [0, 0, -z], Math.PI);
  const sideWall = (side: number, a: number, b: number) => (s: Sculpt) => wall(s, paint, a, b, BASE, top, [side * x, 0, 0], (side * Math.PI) / 2);
  const inner = D / 2 - T;
  return [
    {
      name: 'floor', at: [0, 0.06, 0.2],
      build: (s) => {
        s.put(roundedBox(W + 0.24, BASE, D + 0.24, 0.03), c.stone, { at: [0, BASE / 2, 0] });
        s.put(roundedBox(W - 0.62, 0.04, D - 0.62, 0.01), c.floor, { at: [0, BASE + 0.01, 0] });
        s.put(roundedBox(1.42, 0.17, 0.5, 0.03), c.stone, { at: [0, 0.085, front + 0.62] });
        s.put(roundedBox(1.12, 0.32, 0.55, 0.03), c.stone, { at: [0, 0.16, front + 0.3] });
      },
    },
    { name: 'wallFrontLeft', at: [-1.58, mid, z], build: frontWall(-W / 2, -0.55, BASE, top) },
    { name: 'wallFrontRight', at: [1.58, mid, z], build: frontWall(0.55, W / 2, BASE, top) },
    { name: 'wallOverDoor', at: [0, BASE + 1.75, z], build: frontWall(-0.55, 0.55, BASE + 1.6, top) },
    { name: 'wallBackLeft', at: [1.3, mid, -z], build: backWall(-W / 2, 0) },
    { name: 'wallBackRight', at: [-1.3, mid, -z], build: backWall(0, W / 2) },
    ...SIDES.flatMap((k): PartSpec[] => [
      { name: `wallSide${k}A`, at: [k * x, mid, inner / 2], build: sideWall(k, k > 0 ? -inner : 0, k > 0 ? 0 : inner) },
      { name: `wallSide${k}B`, at: [k * x, mid, -inner / 2], build: sideWall(k, k > 0 ? 0 : -inner, k > 0 ? inner : 0) },
      { name: `gable${k}`, at: [k * x, top + 0.5, 0], build: (s) => sideGable(s, paint, k) },
      { name: `window${k}`, at: [k * 1.55, BASE + 1.0, front], build: (s) => windowPart(s, k * 1.55, colors.flowers[k > 0 ? 1 : 0]) },
    ]),
    { name: 'door', at: [0, BASE + 0.95, front + 0.05], build: (s) => door(s, colors.door) },
    { name: 'lantern', at: [0.8, BASE + 1.36, front + 0.12], build: lantern },
    ...SIDES.flatMap((side) => [0, 1, 2].map((column): PartSpec => ({
      name: `roof${side}${column}`, at: [(column - 1) * ((W + 0.56) / 3), top + ((D / 2 + OVERHANG) * Math.tan(PITCH)) / 2 - 0.1, (side * (D / 2 + OVERHANG)) / 2],
      build: (s) => roofPanel(s, colors.roof, side, column),
    }))),
    { name: 'roofGable', at: [0, top + 0.45, front - 0.35], build: (s) => gableOverDoor(s, colors) },
    {
      name: 'chimney', at: [1.7, top + 1.55, -0.5],
      build: (s) => {
        for (let i = 0; i < 4; i++) s.put(roundedBox(0.6, 0.29, 0.6, 0.03), i === 3 ? c.white : 0xb5533a, { at: [1.7, top + 1.1 + i * 0.3, -0.5] });
      },
    },
  ];
}

export function createHouseDef(colors: HouseColors): DestructibleDef {
  return {
    kind: 'house', ...assemble(parts(colors)),
    size: { x: W + 0.1, y: 3.6, z: D + 0.1 },
    hitHeight: 1.05,
    bits: [colors.wall, colors.wall, colors.roof, c.white],
    stages: [
      // The wall where he hits it, with whatever hangs on it ...
      { release: { nearest: 5 }, launch: { forward: 2.4, up: 5.2, spread: 2.4, spin: 5 }, bricks: 5 },
      // ... then the roof comes down on that side ...
      { release: { nearest: 9 }, launch: { forward: 1.6, up: 5.6, spread: 2.8, spin: 5 }, bricks: 5 },
      // ... and then the rest.
      { release: 'all', launch: { forward: 1.4, up: 6.8, spread: 4, spin: 6 }, bricks: 4 },
    ],
    remains: ['floor'],
    toughness: 11,
    fragmentLifetime: 4.2, rebuildDelay: 8, rebuildTime: 1.5,
  };
}
