import { palette as c } from '../../src/config/palette';
import { punchLeft } from '../../src/character/poses';
import { createFenceDef } from '../../src/destruction/defs/street';
import { createTreeDef } from '../../src/destruction/defs/tree';
import { createStackDef } from '../../src/destruction/defs/street';
import { block, cylinder, extrude, knob, lathe, roundedBox, sphere, taperedBox } from '../../src/render/geometry';
import * as THREE from 'three';
import { beam, dice, disc, eyes, FRONT, path, poly, QUARTER, type Sculpt, studsOn, TAU, toPath, type Zone } from './kit';

const RED = 0xd0261c, RED_DARK = 0xa51b14, STRAW = 0xf2c53d, STRAW_DARK = 0xd9a226, SOIL = 0x8a5a34, SOIL_DARK = 0x6f4627, PUMPKIN = 0xff8412, MUD = 0x7a5230;

/** Faces +z. */
function barn(s: Sculpt): void {
  const w = 6.4, d = 5.2, h = 2.9, profile: [number, number][] = [[-w / 2, 0], [-w / 2, h], [-2.15, h + 1.55], [0, h + 2.35], [2.15, h + 1.55], [w / 2, h], [w / 2, 0]];
  s.put(roundedBox(w + 0.3, 0.3, d + 0.3, 0.05), c.rock, { at: [0, 0.15, 0] });
  s.put(extrude(poly(...profile), d, 0.03, 1), RED, { at: [0, 0.25, 0] });
  // Planks.
  for (let x = -2.9; x <= 2.91; x += 0.58) s.put(roundedBox(0.03, h - 0.1, 0.02, 0.005), RED_DARK, { at: [x, 0.25 + h / 2, d / 2 + 0.005] });
  for (let z = -2.3; z <= 2.31; z += 0.58) for (const k of [-1, 1]) s.put(roundedBox(0.1, h - 0.04, 0.56, 0.02), RED, { at: [k * (w / 2 + 0.01), 0.25 + h / 2, z] });
  for (const x of [-w / 2, w / 2]) for (const z of [-d / 2, d / 2]) s.put(roundedBox(0.28, h + 0.2, 0.28, 0.04), c.white, { at: [x, 0.3 + h / 2, z] });
  // The roof in four slopes, white along its edge.
  for (let i = 1; i < 5; i++) {
    const [ax, ay] = profile[i]!, [bx, by] = profile[i + 1]!, length = Math.hypot(bx - ax, by - ay), tilt = Math.atan2(by - ay, bx - ax);
    s.group({ at: [(ax + bx) / 2, 0.25 + (ay + by) / 2, 0], rotate: [0, 0, tilt] }, () => {
      s.put(roundedBox(length + 0.24, 0.24, d + 0.7, 0.05), 0x5a6478, { at: [0, 0.1, 0] });
      for (const k of [-1, 1]) s.put(roundedBox(length + 0.26, 0.3, 0.14, 0.04), c.white, { at: [0, 0.08, k * (d / 2 + 0.38)] });
      for (let z = -2.4; z <= 2.41; z += 0.8) for (const x of length > 2.0 ? [-0.55, 0.3] : [-0.35, 0.35]) s.put(knob(0.15, 0.1, 0.03, 8), 0x5a6478, { at: [x, 0.26, z] });
    });
  }
  const z = d / 2;
  s.put(roundedBox(2.9, 2.6, 0.12, 0.03), c.white, { at: [0, 1.55, z + 0.03] });
  for (const k of [-1, 1]) s.group({ at: [k * 0.68, 1.5, z + 0.1] }, () => {
    s.put(roundedBox(1.28, 2.36, 0.12, 0.03), RED);
    for (const [bw, bh, x, y] of [[1.28, 0.16, 0, 1.1], [1.28, 0.16, 0, -1.1], [0.16, 2.3, 0.56, 0], [0.16, 2.3, -0.56, 0]] as const) s.put(roundedBox(bw, bh, 0.1, 0.02), c.white, { at: [x, y, 0.06] });
    for (const t of [-1, 1]) s.put(roundedBox(0.14, 2.35, 0.08, 0.02), c.white, { at: [0, 0, 0.06], rotate: [0, 0, t * 0.46] });
  });
  // The hayloft.
  s.put(roundedBox(1.36, 1.3, 0.12, 0.03), c.white, { at: [0, 3.95, z + 0.04] }).put(roundedBox(1.06, 1.0, 0.1, 0.02), 0x4a2a18, { at: [0, 3.95, z + 0.09] });
  s.put(roundedBox(0.94, 0.5, 0.4, 0.12), STRAW, { at: [0, 3.72, z + 0.14] });
  s.put(roundedBox(0.2, 0.2, 1.3, 0.04), c.trunk, { at: [0, 5.05, z + 0.5] });
  for (const k of [-1, 1]) for (const zz of [-1.2, 1.0]) { s.put(roundedBox(0.1, 0.95, 0.95, 0.03), c.white, { at: [k * (w / 2 + 0.06), 1.9, zz] }); for (const a of [-1, 1]) for (const b of [-1, 1]) s.put(roundedBox(0.1, 0.34, 0.34, 0.02), c.window, { at: [k * (w / 2 + 0.09), 1.9 + a * 0.2, zz + b * 0.2] }); }
  // A weathercock.
  s.put(cylinder(0.05, 0.9, 0.01, 8), c.metalDark, { at: [0, 5.95, -1.2] }).put(extrude(poly([-0.5, 0], [0.1, -0.16], [0.42, 0.1], [0.5, 0.42], [0.22, 0.24], [-0.12, 0.16], [-0.46, 0.5]), 0.08, 0.02, 1), c.yellow, { at: [0, 6.45, -1.2] });
}

const silo = (h: number) => (s: Sculpt) => {
  const rings = Math.round(h / 0.62);
  s.put(cylinder(1.3, 0.3, 0.05, 20), c.rock, { at: [0, 0.15, 0] });
  for (let i = 0; i < rings; i++) s.put(cylinder(1.14, 0.58, 0.07, 22), i % 2 ? c.metalLight : c.metal, { at: [0, 0.59 + i * 0.6, 0] });
  const top = 0.3 + rings * 0.6;
  s.put(lathe([[1.24, 0], [1.2, 0.14], [0.95, 0.62], [0.5, 0.95], [0, 1.05]], 22), RED, { at: [0, top, 0] }).put(knob(0.26, 0.22, 0.05, 12), c.white, { at: [0, top + 1.1, 0] });
  for (let y = 0.5; y < top; y += 0.34) s.put(roundedBox(0.46, 0.06, 0.08, 0.02), c.chassis, { at: [0, y, 1.2] });
  for (const k of [-1, 1]) s.put(roundedBox(0.06, top - 0.3, 0.08, 0.02), c.chassis, { at: [k * 0.24, 0.3 + (top - 0.3) / 2, 1.22] });
};

function windmill(s: Sculpt): void {
  for (let i = 0; i < 6; i++) s.put(cylinder(1.36 - (i + 1) * 0.13, 0.74, 0.05, 8, 1.36 - i * 0.13), i % 2 ? c.cream : c.white, { at: [0, 0.37 + i * 0.75, 0] });
  s.put(roundedBox(0.8, 1.3, 0.3, 0.05), c.trunkDark, { at: [0, 0.65, 1.14] }).put(roundedBox(0.6, 1.14, 0.3, 0.05), c.blue, { at: [0, 0.57, 1.18] });
  s.put(roundedBox(0.5, 0.5, 0.2, 0.04), c.window, { at: [0, 2.5, 0.9] });
  s.put(cylinder(0.12, 1.1, 0.05, 8, 0.86), c.orange, { at: [0, 5.05, 0] }).put(sphere(0.16, 9), c.yellow, { at: [0, 5.66, 0] });
  s.group({ at: [0, 4.35, 0.98], rotate: [0, 0, 0.42] }, () => {
    s.put(cylinder(0.3, 0.44, 0.06, 12), c.carRed, { rotate: [QUARTER, 0, 0] });
    for (let i = 0; i < 4; i++) s.group({ rotate: [0, 0, i * QUARTER] }, () => {
      s.put(roundedBox(0.14, 2.7, 0.12, 0.03), c.trunk, { at: [0, 1.4, 0.05] });
      for (let k = 0; k < 4; k++) s.put(roundedBox(0.66, 0.46, 0.07, 0.03), k % 2 ? c.white : c.carRed, { at: [0.36, 0.85 + k * 0.5, 0.03] });
    });
  });
}

/** Drives towards +x. */
function tractor(s: Sculpt): void {
  const wheel = (x: number, z: number, r: number, w: number) => s.group({ at: [x, r, z], rotate: [QUARTER, 0, 0] }, () => {
    s.put(cylinder(r, w, 0.08, 20), c.tyre).put(cylinder(r * 0.6, w + 0.06, 0.04, 16), c.yellow).put(cylinder(r * 0.22, w + 0.16, 0.03, 10), c.carRed);
    for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; s.put(roundedBox(0.14, w * 0.96, 0.17, 0.03), c.tyre, { at: [Math.cos(a) * r, 0, Math.sin(a) * r], rotate: [0, -a, 0] }); }
  });
  for (const k of [-1, 1]) { wheel(-0.75, k * 0.86, 0.86, 0.46); wheel(1.35, k * 0.72, 0.5, 0.34); }
  s.put(roundedBox(1.9, 0.82, 0.92, 0.12), c.blue, { at: [0.95, 1.2, 0] }).put(roundedBox(1.5, 0.4, 0.7, 0.06), c.chassis, { at: [0.6, 0.72, 0] });
  s.put(roundedBox(0.12, 0.6, 0.7, 0.03), c.metal, { at: [1.9, 1.16, 0] });
  for (const k of [-1, 1]) s.put(cylinder(0.14, 0.12, 0.03, 12), c.headlight, { at: [1.93, 1.44, k * 0.28], rotate: [0, 0, QUARTER] });
  s.put(cylinder(0.08, 0.9, 0.02, 9), c.chassis, { at: [1.35, 1.95, 0.22] });
  s.put(roundedBox(1.3, 0.5, 1.1, 0.1), c.blue, { at: [-0.75, 1.35, 0] });
  for (const k of [-1, 1]) s.put(roundedBox(1.3, 0.14, 0.46, 0.06), c.blue, { at: [-0.75, 1.78, k * 0.78] });
  for (const x of [-1.3, 0]) for (const z of [-0.48, 0.48]) s.put(roundedBox(0.1, 1.3, 0.1, 0.03), c.white, { at: [x, 2.2, z] });
  s.put(roundedBox(1.66, 0.18, 1.3, 0.06), c.white, { at: [-0.65, 2.9, 0] });
  studsOn(s, 2.98, c.white, [[-1.1, -0.35], [-1.1, 0.35], [-0.2, -0.35], [-0.2, 0.35]]);
  s.put(roundedBox(0.5, 0.16, 0.6, 0.05), c.chassis, { at: [-0.95, 1.68, 0] }).put(roundedBox(0.14, 0.6, 0.6, 0.05), c.chassis, { at: [-1.2, 1.95, 0] });
}

function cart(s: Sculpt): void {
  for (const k of [-1, 1]) s.put(cylinder(0.46, 0.18, 0.04, 16), c.trunkDark, { at: [0, 0.46, k * 0.84], rotate: [QUARTER, 0, 0] }).put(cylinder(0.16, 0.26, 0.03, 10), c.yellow, { at: [0, 0.46, k * 0.84], rotate: [QUARTER, 0, 0] });
  s.put(roundedBox(2.3, 0.16, 1.4, 0.04), c.cutWood, { at: [0, 0.74, 0] });
  for (const k of [-1, 1]) { s.put(roundedBox(2.3, 0.42, 0.12, 0.03), c.trunk, { at: [0, 1.0, k * 0.66] }); s.put(roundedBox(0.12, 0.42, 1.3, 0.03), c.trunk, { at: [k * 1.1, 1.0, 0] }); }
  const r = dice(7);
  for (let i = 0; i < 11; i++) pumpkin(s, r(-0.8, 0.8), 0.95 + (i > 7 ? 0.42 : 0), r(-0.4, 0.4), 0.3);
}

function pumpkin(s: Sculpt, x: number, y: number, z: number, r: number): void {
  s.group({ at: [x, y + r * 0.74, z] }, () => {
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; s.put(sphere(r * 0.62, 9), i % 2 ? PUMPKIN : 0xf57406, { at: [Math.cos(a) * r * 0.48, 0, Math.sin(a) * r * 0.48], scale: [1, 1.2, 1] }); }
    s.put(cylinder(0.05, r * 0.5, 0.02, 7, 0.08), c.stem, { at: [0, r * 0.9, 0], rotate: [0, 0, 0.2] });
  });
}

const roundBale = (s: Sculpt) => { s.put(cylinder(0.85, 1.3, 0.1, 22), STRAW, { at: [0, 0.85, 0], rotate: [QUARTER, 0, 0] }); for (const r of [0.62, 0.38, 0.16]) s.put(new THREE.TorusGeometry(r, 0.03, 5, 22), STRAW_DARK, { at: [0, 0.85, 0.65] }); for (const z of [-0.3, 0.3]) s.put(cylinder(0.87, 0.07, 0.02, 22), c.carRed, { at: [0, 0.85, z], rotate: [QUARTER, 0, 0] }); };
const bale = (s: Sculpt, x = 0, y = 0, z = 0, yaw = 0) => s.group({ at: [x, y, z], rotate: [0, yaw, 0] }, () => { s.put(roundedBox(1.3, 0.66, 0.74, 0.08), STRAW, { at: [0, 0.33, 0] }); for (const k of [-0.34, 0.34]) s.put(roundedBox(0.08, 0.69, 0.77, 0.02), STRAW_DARK, { at: [k, 0.33, 0] }); });
const haystack = (s: Sculpt) => { s.put(lathe([[1.5, 0], [1.6, 0.35], [1.35, 1.0], [0.8, 1.7], [0.24, 2.1], [0, 2.15]], 18), STRAW); const r = dice(31); for (let i = 0; i < 34; i++) { const a = r(0, TAU), y = r(0.15, 1.7), k = y < 1 ? 1.63 - y * 0.26 : 1.37 - (y - 1) * 0.8; s.put(roundedBox(0.07, 0.5, 0.05, 0.01), i % 2 ? STRAW_DARK : 0xffdc6b, { at: [Math.cos(a) * k, y, Math.sin(a) * k], rotate: [0.5 * Math.sin(a), 0, r(-0.6, 0.6)] }); } };

/** Looks along +z. */
function pig(s: Sculpt): void {
  s.put(sphere(0.55, 16), c.pig, { at: [0, 0.62, 0], scale: [1, 0.9, 1.28] }).put(sphere(0.4, 14), c.pig, { at: [0, 0.82, 0.68] }).put(cylinder(0.19, 0.2, 0.04, 12), c.pigDark, { at: [0, 0.76, 1.06], rotate: [QUARTER, 0, 0] });
  for (const k of [-1, 1]) { s.put(sphere(0.04, 7), c.pigCrack, { at: [k * 0.07, 0.77, 1.16] }); s.put(taperedBox([0.05, 0.05], [0.24, 0.1], 0.26, 0.02), c.pigDark, { at: [k * 0.24, 1.2, 0.62], rotate: [0.3, 0, k * -0.4] }); for (const z of [-0.36, 0.36]) s.put(cylinder(0.13, 0.3, 0.04, 9), c.pigDark, { at: [k * 0.28, 0.15, z] }); }
  eyes(s, 0.95, 1.0, 0.17, 0.075);
  s.put(new THREE.TorusGeometry(0.1, 0.035, 5, 10, TAU * 0.85), c.pigDark, { at: [0, 0.78, -0.74], rotate: [0, QUARTER, 0] });
}
function hen(s: Sculpt): void {
  s.put(sphere(0.3, 13), c.white, { at: [0, 0.42, 0], scale: [0.9, 0.9, 1.15] }).put(sphere(0.19, 11), c.white, { at: [0, 0.74, 0.24] });
  s.put(roundedBox(0.07, 0.16, 0.24, 0.03), c.carRed, { at: [0, 0.94, 0.22] }).put(cylinder(0.02, 0.17, 0.01, 7, 0.08), c.orange, { at: [0, 0.72, 0.46], rotate: [QUARTER, 0, 0] }).put(sphere(0.05, 7), c.carRed, { at: [0, 0.61, 0.41] });
  eyes(s, 0.79, 0.37, 0.09, 0.04);
  for (const k of [-1, 1]) { s.put(roundedBox(0.07, 0.22, 0.32, 0.03), c.cream, { at: [k * 0.27, 0.45, -0.02] }); s.put(cylinder(0.03, 0.2, 0.01, 6), c.orange, { at: [k * 0.1, 0.1, 0] }); }
  for (const k of [-1, 0, 1]) s.put(roundedBox(0.1, 0.34, 0.08, 0.03), c.cream, { at: [k * 0.09, 0.66, -0.34], rotate: [-0.5, 0, k * -0.3] });
}
function cow(s: Sculpt): void {
  s.put(roundedBox(0.95, 0.9, 1.7, 0.26, 3), c.white, { at: [0, 1.0, 0] }).put(roundedBox(0.62, 0.62, 0.66, 0.16, 3), c.white, { at: [0, 1.46, 1.05] }).put(roundedBox(0.66, 0.34, 0.34, 0.13, 3), c.pig, { at: [0, 1.28, 1.4] });
  for (const [x, y, z, r] of [[0.42, 1.2, 0.3, 0.3], [-0.42, 1.0, -0.4, 0.34], [0.2, 1.4, -0.5, 0.3], [-0.25, 1.42, 0.35, 0.22]] as const) s.put(sphere(r, 11), c.ink, { at: [x, y, z], scale: [0.4 + Math.abs(y - 1.2), 1 - Math.abs(y - 1.2) * 2.4, 1] });
  eyes(s, 1.58, 1.35, 0.2, 0.09);
  for (const k of [-1, 1]) { s.put(sphere(0.04, 6), c.pigCrack, { at: [k * 0.14, 1.32, 1.57] }); s.put(roundedBox(0.34, 0.16, 0.1, 0.05), c.ink, { at: [k * 0.46, 1.6, 0.95], rotate: [0, 0, k * -0.2] }); s.put(cylinder(0.03, 0.26, 0.01, 7, 0.07), c.cream, { at: [k * 0.2, 1.88, 0.95], rotate: [0, 0, k * -0.35] }); for (const z of [-0.58, 0.58]) s.put(cylinder(0.15, 0.6, 0.04, 9), c.white, { at: [k * 0.3, 0.32, z] }).put(cylinder(0.16, 0.16, 0.03, 9), c.ink, { at: [k * 0.3, 0.08, z] }); }
  s.put(cylinder(0.1, 0.16, 0.03, 9), c.yellow, { at: [0, 1.02, 1.2] });
}
function scarecrow(s: Sculpt): void {
  s.put(cylinder(0.09, 2.3, 0.02, 8), c.trunk, { at: [0, 1.15, 0] }).put(cylinder(0.08, 1.9, 0.02, 8), c.trunk, { at: [0, 1.65, 0], rotate: [0, 0, QUARTER] });
  s.put(roundedBox(0.76, 0.86, 0.44, 0.1), c.blue, { at: [0, 1.42, 0] });
  for (const k of [-1, 1]) s.put(roundedBox(0.6, 0.3, 0.32, 0.08), c.carRed, { at: [k * 0.62, 1.65, 0] }).put(sphere(0.15, 8), STRAW, { at: [k * 0.97, 1.65, 0] });
  s.put(sphere(0.36, 13), c.cutWood, { at: [0, 2.2, 0] }).put(cylinder(0.03, 0.26, 0.01, 7, 0.09), c.orange, { at: [0, 2.18, 0.44], rotate: [QUARTER, 0, 0] });
  eyes(s, 2.28, 0.3, 0.14, 0.06);
  s.put(cylinder(0.62, 0.08, 0.03, 16), STRAW_DARK, { at: [0, 2.46, 0] }).put(cylinder(0.24, 0.4, 0.06, 12, 0.36), STRAW_DARK, { at: [0, 2.66, 0] }).put(cylinder(0.37, 0.1, 0.02, 12), c.carRed, { at: [0, 2.53, 0] });
}
const corn = (s: Sculpt) => { s.put(cylinder(0.05, 1.4, 0.01, 6), c.stem, { at: [0, 0.7, 0] }); for (let i = 0; i < 5; i++) { const a = i * 2.3; s.put(roundedBox(0.58, 0.05, 0.15, 0.02), i % 2 ? c.hedgeLight : c.stem, { at: [Math.cos(a) * 0.25, 0.35 + i * 0.22, Math.sin(a) * 0.25], rotate: [0, -a, 0.55] }); } s.put(cylinder(0.08, 0.38, 0.05, 8, 0.11), c.yellow, { at: [0.12, 0.98, 0.08], rotate: [0, 0, -0.3] }).put(cylinder(0.08, 0.34, 0.05, 8, 0.11), c.yellow, { at: [-0.11, 1.28, 0.05], rotate: [0, 0, 0.25] }); };
const can = (s: Sculpt) => { s.put(cylinder(0.3, 0.66, 0.05, 14), c.metalLight, { at: [0, 0.34, 0] }).put(cylinder(0.17, 0.22, 0.03, 12, 0.28), c.metal, { at: [0, 0.76, 0] }).put(cylinder(0.22, 0.1, 0.03, 12), c.metalLight, { at: [0, 0.9, 0] }); };
const cabbage = (s: Sculpt) => { s.put(sphere(0.24, 10), c.leaf, { at: [0, 0.22, 0] }); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; s.put(sphere(0.2, 8), c.leafDark, { at: [Math.cos(a) * 0.2, 0.14, Math.sin(a) * 0.2], scale: [1, 0.6, 1] }); } };
const coop = (s: Sculpt) => {
  for (const x of [-0.7, 0.7]) for (const z of [-0.5, 0.5]) s.put(cylinder(0.07, 0.6, 0.02, 7), c.trunkDark, { at: [x, 0.3, z] });
  s.put(roundedBox(1.8, 1.1, 1.4, 0.05), c.yellow, { at: [0, 1.1, 0] }).put(roundedBox(0.5, 0.64, 0.06, 0.02), 0x4a2a18, { at: [0.35, 0.98, 0.7] }).put(roundedBox(0.42, 0.42, 0.08, 0.02), c.window, { at: [-0.45, 1.2, 0.7] });
  for (const k of [-1, 1]) s.put(roundedBox(1.3, 0.16, 1.8, 0.04), c.blue, { at: [k * 0.52, 1.95, 0], rotate: [0, 0, -k * 0.62] });
  s.put(roundedBox(0.44, 0.06, 1.3, 0.02), c.cutWood, { at: [0.35, 0.36, 1.2], rotate: [0.55, 0, 0] });
};

const road: [number, number][] = [[-5, -2], [-5, 3], [-4.2, 8], [-1.4, 12], [1, 16], [-1, 21], [-6, 24.5], [-11, 24]], lane: [number, number][] = [[1, 16], [5, 15.8], [9.5, 17.5], [12.5, 22]];

export const farm: Zone = {
  name: 'bondgard',
  overview: { at: [-0.6, 15.2], distance: 41 },
  play: { at: [-1.6, 15.0], yaw: -0.24, pose: punchLeft, look: [0.3, 14.7] },
  build(kit) {
    const onRoad = toPath(road), onLane = toPath(lane), clear = (x: number, z: number) => onRoad(x, z) < 1.55 || onLane(x, z) < 1.35 || Math.hypot((x + 11.4) / 3.3, (z - 14.6) / 2.5) < 1.08 || (x > 4.4 && x < 15.8 && z > 21.2 && z < 30.3) || (x > -8 && x < 6.5 && z > 26.2 && z < 30.6);
    kit.floor([0x52b52c, 0x5dbf33, 0x52b52c, 0x49aa28], 0x3b8f20, { studs: 0.56, bare: clear });
    kit.border([c.trunk, c.hedge, c.plank, c.hedgeLight, c.trunkDark, c.hedge]);
    kit.flat((s) => {
      path(s, road, 1.45, c.sand, c.sandDark);
      path(s, lane, 1.25, c.sand, c.sandDark, 0.09);
      disc(s, -11.4, 14.6, 3.3, 2.5, SOIL, 0.02, 0.05); disc(s, -11.8, 14.9, 2.1, 1.45, MUD, 0.03, 0.08);
    });
    // Ploughed fields.
    kit.put((s) => {
      for (let i = 0; i < 7; i++) s.put(roundedBox(11, 0.26, 0.8, 0.12), i % 2 ? SOIL : SOIL_DARK, { at: [10.1, 0.06, 22 + i * 1.26] });
      for (let i = 0; i < 4; i++) s.put(roundedBox(14, 0.26, 0.8, 0.12), i % 2 ? SOIL : SOIL_DARK, { at: [-0.8, 0.06, 26.8 + i * 1.1] });
    });
    const r = dice(99);
    for (const i of [0, 1, 2]) for (let x = 5.4; x < 15.2; x += 0.82) kit.put(corn, [x + r(-0.1, 0.1), 22 + i * 1.26, r(0, TAU), r(0.95, 1.2), 0.15]);
    kit.put((s) => { for (const i of [3, 4, 5, 6]) for (let x = 5.4 + (i % 2) * 0.6; x < 15.4; x += 1.35) pumpkin(s, x + r(-0.15, 0.15), 0.14, 22 + i * 1.26, r(0.32, 0.5)); });
    for (let i = 0; i < 4; i++) for (let x = -7.2; x < 6; x += 0.95) if (i % 2) kit.put(cabbage, [x, 26.8 + i * 1.1, r(0, 6), 1.1, 0.16]); else kit.put((s) => { s.put(cylinder(0.03, 0.2, 0.01, 7, 0.13), c.orange, { at: [0, 0.1, 0] }); for (const k of [-1, 0, 1]) s.put(roundedBox(0.06, 0.36, 0.06, 0.02), c.stem, { at: [k * 0.07, 0.32, 0], rotate: [0, 0, -k * 0.4] }); }, [x, 26.8 + i * 1.1, r(0, 6), 1.1, 0.16]);

    kit.put(barn, [5.6, 9.4, -0.18]);
    kit.put(silo(5), [10.9, 8.2, FRONT]);
    kit.put(silo(3.8), [13.5, 9.6, FRONT]);
    kit.put(windmill, [-11.2, 7.2, -0.35]);
    kit.put(tractor, [2.5, 15.9, Math.PI + 0.05]);
    kit.impact(0.35, 1.25, 15.75);
    kit.outside(createTreeDef().whole, createTreeDef({ light: c.leafDark, dark: c.hedge }).whole);
    kit.put(cart, [11.4, 17.3, -0.35]);
    kit.put(roundBale, [9.3, 13.9, 0.7], [-7.4, 20.3, -0.5], [-9.2, 21.2, 0.3], [14.4, 15, 1.0]);
    kit.put((s) => { bale(s); bale(s, 1.36, 0, 0); bale(s, 0.66, 0.67, 0, 0.1); }, [-1.3, 9.2, 0.25]);
    kit.put((s) => { bale(s); bale(s, 0.1, 0.67, 0, 1.2); }, [12.4, 13.3, -0.4]);
    kit.put(haystack, [5.1, 19.2, 0]);
    kit.put(scarecrow, [10.2, 27.6, FRONT, 1.15], [-2.6, 28.4, FRONT, 1.05]);
    kit.put(pig, [-12.6, 14.2, 0.3], [-10.2, 15.5, -1.2], [-11.2, 13.1, 1.4, 0.8], [-3.9, 18.6, 0.7, 0.9]);
    kit.put(hen, [-9.1, 27.1, 0.5], [-10.4, 27.9, -1.1], [-11.9, 27.6, 0.2], [-9.9, 29.2, 2.2], [-3.9, 16.2, 0.9], [-2.9, 13.2, 1.2]);
    kit.put(cow, [-7.8, 11.0, -0.9], [-13.9, 20.2, 0.5]);
    kit.put(coop, [-12.6, 25.6, FRONT]);
    kit.put(can, [2.0, 12.8, 0], [2.75, 12.55, 0], [2.35, 13.35, 0], [-9.3, 9.1, 0]);
    kit.def(createTreeDef({ light: c.leaf, dark: c.leafDark }), [-14.6, 3.0, 0.4], [-9.6, 2.6, 1.3], [0.6, 3.2, 2.2], [14.8, 4.2, 0.9], [14.6, 19.3, 0.5], [-14.8, 29.6, 1]);
    kit.put((s) => { const q = dice(5); for (let i = 0; i < 12; i++) { const a = i * 2.4, y = q(1.75, 2.9), k = 1.2 - (y - 1.75) * 0.42; s.put(sphere(0.17, 9), c.apple, { at: [Math.cos(a) * k, y, Math.sin(a) * k] }); } }, [-14.6, 3.0], [-9.6, 2.6, 2], [0.6, 3.2, 1], [14.6, 19.3, 1]);
    // The pigsty.
    kit.put((s) => {
      const rail = (x0: number, z0: number, x1: number, z1: number) => { const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.3); for (let i = 0; i <= n; i++) s.put(roundedBox(0.2, 1, 0.2, 0.04), c.trunk, { at: [x0 + ((x1 - x0) * i) / n, 0.5, z0 + ((z1 - z0) * i) / n] }); for (const y of [0.42, 0.78]) beam(s, [x0, y, z0], [x1, y, z1], 0.07, c.plankLight); };
      rail(-15.2, 11.6, -8.0, 11.6); rail(-15.2, 11.6, -15.2, 17.6); rail(-15.2, 17.6, -10.4, 17.6); rail(-8.0, 11.6, -8.0, 14.2);
    });
    kit.def(createFenceDef(), [-8.3, 1.9, 0], [-1.9, 1.9, 0]);
    kit.def(createStackDef(1), [7.6, 15.2, 0.4]);
    kit.put((s) => { s.put(block(0.9, 0.9, 0.9), c.cutWood, { at: [0, 0.45, 0] }); for (const x of [-0.25, 0.1, 0.3]) s.put(sphere(0.2, 9), c.apple, { at: [x, 0.95, x * 0.5] }); }, [0.5, 11.9, 0.3]);
  },
};
