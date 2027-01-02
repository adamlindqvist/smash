import * as THREE from 'three';
import { palette as c } from '../../src/config/palette';
import { punchLeft } from '../../src/character/poses';
import { createHouseDef } from '../../src/destruction/defs/house';
import { createLampDef } from '../../src/destruction/defs/street';
import { createTreeDef } from '../../src/destruction/defs/tree';
import { cylinder, extrude, knob, lathe, layFlat, roundedBox, sphere } from '../../src/render/geometry';
import { beam, dice, disc, flag, FRONT, path, poly, QUARTER, type Sculpt, TAU, toPath, trampoline, type Zone } from './kit';

const MIX = [c.carRed, c.yellow, c.blue, c.pink, c.teal, c.orange, c.purple, c.leafDark] as const, GOLD = 0xffc21a;

/** A round roof in stripes, flat or hanging. */
function striped(s: Sculpt, r: number, h: number, y: number, n: number, a: number, b: number, top = 0.08): void {
  for (let i = 0; i < n; i++) {
    const g = new THREE.CylinderGeometry(top, r, h, 2, 3, false, (i / n) * TAU, TAU / n), p = g.attributes.position!;
    for (let k = 0; k < p.count; k++) { const t = p.getY(k) / h + 0.5, sag = 1 - 0.22 * Math.sin(Math.PI * t); if (t > 0.01 && t < 0.99) p.setXYZ(k, p.getX(k) * sag, p.getY(k), p.getZ(k) * sag); }
    g.computeVertexNormals();
    s.put(g, i % 2 ? a : b, { at: [0, y + h / 2, 0] });
    const m = ((i + 0.5) / n) * TAU, w = (TAU * r) / n;
    s.put(roundedBox(w * 0.97, 0.4, 0.09, 0.04), i % 2 ? a : b, { at: [Math.sin(m) * r * 0.985, y - 0.14, Math.cos(m) * r * 0.985], rotate: [0, m, 0] });
    s.put(cylinder(w * 0.48, 0.09, 0.03, 12), i % 2 ? a : b, { at: [Math.sin(m) * r * 0.985, y - 0.32, Math.cos(m) * r * 0.985], rotate: [QUARTER, 0, -m], });
  }
}

/** Seen from +z. */
function wheel(s: Sculpt): void {
  const R = 3.9, y = 4.9, n = 10;
  s.put(roundedBox(6.2, 0.34, 3.0, 0.08), c.purple, { at: [0, 0.17, 0] });
  for (let i = 0; i < 9; i++) s.put(knob(0.14, 0.1, 0.03, 9), c.purple, { at: [-2.8 + i * 0.7, 0.39, 1.3] });
  for (const z of [-0.95, 0.95]) for (const k of [-1, 1]) beam(s, [k * 2.3, 0.3, z * 1.15], [0, y, z], 0.17, c.white, 10);
  s.put(cylinder(0.24, 2.4, 0.05, 14), GOLD, { at: [0, y, 0], rotate: [QUARTER, 0, 0] }).put(cylinder(0.62, 0.3, 0.06, 20), c.carRed, { at: [0, y, 1.1], rotate: [QUARTER, 0, 0] }).put(cylinder(0.34, 0.2, 0.05, 16), GOLD, { at: [0, y, 1.3], rotate: [QUARTER, 0, 0] });
  for (const z of [-0.55, 0.55]) {
    for (const [r, t, color] of [[R, 0.13, c.carRed], [R * 0.62, 0.08, c.yellow]] as const) s.put(new THREE.TorusGeometry(r, t, 8, 56), color, { at: [0, y, z] });
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU + 0.2; beam(s, [0, y, z], [Math.cos(a) * R, y + Math.sin(a) * R, z], 0.06, c.white, 6); }
  }
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + 0.2, x = Math.cos(a) * R, h = y + Math.sin(a) * R, color = MIX[i % 7]!;
    beam(s, [x, h, -0.66], [x, h, 0.66], 0.08, c.metalDark);
    s.group({ at: [x, h - 0.16, 0] }, () => {
      s.put(cylinder(0.62, 0.16, 0.05, 14), color, { at: [0, 0, 0] }).put(knob(0.14, 0.12, 0.03, 9), color, { at: [0, 0.13, 0] });
      for (const k of [-1, 1]) s.put(cylinder(0.04, 0.62, 0.01, 6), c.white, { at: [k * 0.5, -0.36, 0] });
      s.put(cylinder(0.58, 0.44, 0.08, 14, 0.44), color, { at: [0, -0.82, 0] }).put(cylinder(0.62, 0.1, 0.04, 14), c.white, { at: [0, -0.62, 0] });
    });
  }
}
function wheelLights(s: Sculpt): void { for (let i = 0; i < 30; i++) { const a = (i / 30) * TAU; s.put(sphere(0.09, 7), i % 2 ? 0xfff3b0 : 0xffffff, { at: [Math.cos(a) * 3.9, 4.9 + Math.sin(a) * 3.9, 0.7] }); } }

function horse(s: Sculpt, coat: number, mane: number): void { // along +x
  s.put(roundedBox(0.84, 0.42, 0.36, 0.14, 2), coat).put(roundedBox(0.26, 0.56, 0.24, 0.08, 2), coat, { at: [0.42, 0.32, 0], rotate: [0, 0, -0.45] }).put(roundedBox(0.42, 0.22, 0.22, 0.08, 2), coat, { at: [0.66, 0.56, 0], rotate: [0, 0, -0.3] });
  s.put(roundedBox(0.14, 0.56, 0.12, 0.04), mane, { at: [0.28, 0.42, 0], rotate: [0, 0, -0.45] }).put(roundedBox(0.34, 0.12, 0.12, 0.05), mane, { at: [-0.52, 0.04, 0], rotate: [0, 0, 0.9] });
  s.put(roundedBox(0.34, 0.14, 0.42, 0.05), c.carRed, { at: [-0.02, 0.2, 0] });
  for (const k of [-1, 1]) { s.put(roundedBox(0.12, 0.44, 0.11, 0.04), coat, { at: [0.3, -0.32, k * 0.12], rotate: [0, 0, k * 0.5] }); s.put(roundedBox(0.12, 0.44, 0.11, 0.04), coat, { at: [-0.3, -0.32, k * 0.12], rotate: [0, 0, -k * 0.4] }); s.put(sphere(0.035, 6), c.ink, { at: [0.7, 0.62, k * 0.11] }); }
}
function carousel(s: Sculpt): void {
  const R = 2.9;
  s.put(cylinder(R + 0.25, 0.28, 0.06, 32), c.pink, { at: [0, 0.14, 0] }).put(cylinder(R, 0.16, 0.04, 32), c.cream, { at: [0, 0.34, 0] });
  for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU; s.put(sphere(0.1, 8), GOLD, { at: [Math.cos(a) * (R + 0.25), 0.2, Math.sin(a) * (R + 0.25)] }); }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; s.put(roundedBox(0.72, 2.7, 0.1, 0.03), i % 2 ? c.jumpBlue : c.white, { at: [Math.sin(a) * 0.86, 1.75, Math.cos(a) * 0.86], rotate: [0, a, 0] }); }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.25, x = Math.cos(a) * 2.15, z = Math.sin(a) * 2.15;
    s.put(cylinder(0.05, 2.8, 0.01, 8), GOLD, { at: [x, 1.8, z] });
    s.group({ at: [x, 1.25 + (i % 2) * 0.36, z], rotate: [0, -a - QUARTER, 0], scale: 1.12 }, () => horse(s, [c.white, 0xf7c98b, c.pink, 0xbfe3ff][i % 4]!, [c.purple, c.trunk, c.carRed, c.blue][i % 4]!));
  }
  striped(s, R + 0.25, 1.5, 3.3, 16, c.carRed, c.white, 0.16);
  s.put(sphere(0.24, 12), GOLD, { at: [0, 4.95, 0] });
  flag(s, [0.02, 5.5, 0], c.yellow, 0.6); s.put(cylinder(0.04, 0.8, 0.01, 7), c.white, { at: [0, 5.35, 0] });
}

function tent(s: Sculpt): void {
  const R = 2.7, n = 16;
  for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * TAU; s.put(roundedBox((TAU * R) / n + 0.03, 2.2, 0.12, 0.04), i % 2 ? c.yellow : c.jumpBlue, { at: [Math.sin(a) * R, 1.1, Math.cos(a) * R], rotate: [0, a, 0] }); }
  s.put(extrude(poly([-0.85, 0], [0.85, 0], [0, 1.9]), 0.2, 0.02, 1), 0x2b2440, { at: [0, 0.02, R + 0.02] });
  for (const k of [-1, 1]) s.put(extrude(poly([0, 0], [0.62, 0], [-0.84, 2.0], [-0.98, 1.9]), 0.14, 0.03, 1), c.carRed, { at: [k * 0.96, 0.02, R + 0.14], scale: [k, 1, 1] });
  striped(s, R + 0.3, 2.1, 2.3, n, c.yellow, c.jumpBlue, 0.14);
  s.put(cylinder(0.05, 1.1, 0.01, 7), c.white, { at: [0, 4.8, 0] }); flag(s, [0.03, 5.15, 0], c.carRed, 0.85);
}

function popcorn(s: Sculpt): void {
  for (const k of [-1, 1]) s.put(cylinder(0.42, 0.12, 0.03, 16), c.carRed, { at: [-0.5, 0.42, k * 0.62], rotate: [QUARTER, 0, 0] }).put(cylinder(0.14, 0.2, 0.03, 10), GOLD, { at: [-0.5, 0.42, k * 0.62], rotate: [QUARTER, 0, 0] });
  s.put(roundedBox(0.14, 0.5, 0.14, 0.03), c.trunkDark, { at: [0.66, 0.26, 0] });
  for (let i = 0; i < 7; i++) s.put(roundedBox(0.27, 0.9, 1.1, 0.03), i % 2 ? c.white : c.carRed, { at: [(i - 3) * 0.27, 0.95, 0] });
  s.put(roundedBox(2.1, 0.12, 1.24, 0.04), GOLD, { at: [0, 1.45, 0] });
  s.put(roundedBox(1.7, 0.72, 0.94, 0.05), 0xbfeaf5, { at: [0, 1.86, 0] });
  for (const x of [-0.9, 0.9]) for (const z of [-0.5, 0.5]) s.put(roundedBox(0.09, 1.0, 0.09, 0.02), GOLD, { at: [x, 1.95, z] });
  const r = dice(3);
  for (let i = 0; i < 46; i++) s.put(sphere(r(0.1, 0.16), 7), i % 3 ? 0xfff6d8 : 0xffe58c, { at: [r(-0.78, 0.78), 1.62 + r(0, 0.5), 0.46 + r(-0.04, 0.05)] });
  for (let i = 0; i < 6; i++) s.put(roundedBox(0.38, 0.14, 1.36, 0.04), i % 2 ? c.white : c.carRed, { at: [(i - 2.5) * 0.38, 2.5, 0] });
  // A box of popcorn as large as he is.
  for (let i = 0; i < 4; i++) s.put(cylinder(0.56, 0.24, 0.02, 4, 0.5), i % 2 ? c.white : c.carRed, { at: [0, 2.68 + i * 0.24, 0], rotate: [0, QUARTER / 2, 0] });
  for (let i = 0; i < 24; i++) { const a = i * 2.4, k = Math.sqrt(i / 24) * 0.46; s.put(sphere(0.18, 8), i % 3 ? 0xfff6d8 : 0xffe58c, { at: [Math.cos(a) * k, 3.78 - k * 0.5, Math.sin(a) * k] }); }
}

/** A helter-skelter. */
function slide(s: Sculpt): void {
  const H = 5;
  for (let i = 0; i < 8; i++) s.put(cylinder(1.16 - (i + 1) * 0.055, 0.63, 0.04, 20, 1.16 - i * 0.055), i % 2 ? c.white : c.pink, { at: [0, 0.32 + i * 0.64, 0] });
  const n = 64, turns = 2.25;
  for (let i = 0; i < n; i++) {
    const t = i / n, a = t * turns * TAU + 0.5, r = 1.62 - (1 - t) * 0.0 - t * 0.34, y = 0.25 + t * (H - 0.8);
    s.group({ at: [Math.cos(a) * r, y, Math.sin(a) * r], rotate: [0, -a, 0] }, () => { s.put(roundedBox(0.84, 0.1, 0.34, 0.02), c.yellow, { rotate: [-0.3, 0, 0] }).put(roundedBox(0.1, 0.36, 0.34, 0.03), c.orange, { at: [0.43, 0.14, 0], rotate: [-0.3, 0, 0] }); });
  }
  s.put(cylinder(1.0, 0.16, 0.05, 20), GOLD, { at: [0, H + 0.2, 0] });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; s.put(cylinder(0.06, 0.9, 0.02, 7), c.white, { at: [Math.cos(a) * 0.8, H + 0.7, Math.sin(a) * 0.8] }); }
  striped(s, 1.15, 1.1, H + 1.2, 10, c.carRed, c.white); s.put(sphere(0.16, 9), GOLD, { at: [0, H + 2.35, 0] });
}

const bumper = (color: number) => (s: Sculpt) => { // along +x
  s.put(layFlat(extrude(new THREE.Shape().absellipse(0, 0, 1.0, 0.7, 0, TAU, false, 0), 0.34, 0.1, 9)), c.chassis, { at: [0, 0.27, 0] });
  s.put(layFlat(extrude(new THREE.Shape().absellipse(0, 0, 0.82, 0.54, 0, TAU, false, 0), 0.42, 0.08, 9)), color, { at: [0, 0.6, 0] });
  s.put(roundedBox(0.66, 0.24, 0.7, 0.08), c.chassis, { at: [-0.16, 0.78, 0] }).put(roundedBox(0.2, 0.62, 0.84, 0.08), color, { at: [-0.6, 0.98, 0] });
  s.put(new THREE.TorusGeometry(0.19, 0.045, 6, 14), c.ink, { at: [0.3, 1.02, 0], rotate: [0, QUARTER - 0.4, 0] });
  for (const k of [-1, 1]) s.put(sphere(0.13, 9), c.headlight, { at: [0.8, 0.64, k * 0.24] });
  s.put(cylinder(0.03, 1.6, 0.01, 6), c.metal, { at: [-0.78, 1.5, 0] }); flag(s, [-0.76, 2.1, 0], c.yellow, 0.4);
};

const booth = (s: Sculpt) => {
  for (let i = 0; i < 6; i++) s.put(roundedBox(0.3, 1.0, 1.3, 0.03), i % 2 ? c.white : c.teal, { at: [(i - 2.5) * 0.3, 0.5, 0] });
  for (const x of [-0.8, 0.8]) s.put(roundedBox(0.16, 2.2, 1.3, 0.04), c.teal, { at: [x, 1.1, 0] });
  s.put(roundedBox(1.6, 1.2, 0.1, 0.03), 0x1f7d78, { at: [0, 1.6, -0.55] }).put(roundedBox(1.9, 0.12, 0.5, 0.04), GOLD, { at: [0, 1.06, 0.6] });
  s.group({ at: [0, 2.2, 0], rotate: [0, QUARTER / 2, 0] }, () => { s.put(cylinder(0.1, 0.9, 0.04, 4, 1.45), c.carRed, { at: [0, 0.45, 0] }); });
  // A ticket on the roof.
  s.group({ at: [0, 3.25, 0], rotate: [0, 0, 0.16] }, () => { s.put(roundedBox(1.3, 0.66, 0.14, 0.05), GOLD).put(extrude(star(0.22, 0.1), 0.06, 0.01, 1), c.carRed, { at: [0, 0, 0.09] }); });
};
function star(a: number, b: number): THREE.Shape { return poly(...Array.from({ length: 10 }, (_, i): [number, number] => { const r = i % 2 ? b : a, t = (i / 10) * TAU + QUARTER; return [Math.cos(t) * r, Math.sin(t) * r]; })); }

const cans = (s: Sculpt) => {
  s.put(roundedBox(3.1, 0.9, 0.8, 0.05), c.purple, { at: [0, 0.45, 0] }).put(roundedBox(3.3, 0.12, 1.0, 0.04), c.cutWood, { at: [0, 0.94, 0] });
  for (const x of [-1.55, 1.55]) s.put(roundedBox(0.16, 2.9, 0.16, 0.04), c.white, { at: [x, 1.45, 0.5] }).put(roundedBox(0.16, 2.9, 0.16, 0.04), c.white, { at: [x, 1.45, -0.6] });
  s.put(roundedBox(3.1, 1.9, 0.1, 0.03), c.lagoon, { at: [0, 1.9, -0.62] });
  for (let i = 0; i < 8; i++) s.put(roundedBox(0.44, 0.12, 1.7, 0.04), i % 2 ? c.white : c.orange, { at: [(i - 3.5) * 0.44, 2.95, 0.05], rotate: [0.16, 0, 0] }).put(cylinder(0.21, 0.1, 0.03, 12), i % 2 ? c.white : c.orange, { at: [(i - 3.5) * 0.44, 2.74, 0.9], rotate: [QUARTER, 0, 0] });
  [4, 3, 2, 1].forEach((n, row) => { for (let i = 0; i < n; i++) s.put(cylinder(0.17, 0.38, 0.03, 12), MIX[(i + row * 2) % 5]!, { at: [(i - (n - 1) / 2) * 0.38, 1.2 + row * 0.39, 0.05] }).put(cylinder(0.175, 0.13, 0.02, 12), c.white, { at: [(i - (n - 1) / 2) * 0.38, 1.2 + row * 0.39, 0.05] }); });
};
const balloons = (s: Sculpt) => {
  s.put(cylinder(0.3, 0.5, 0.05, 12), c.metalLight, { at: [0, 0.25, 0] });
  for (let i = 0; i < 9; i++) { const a = i * 2.4, r = i ? 0.3 + 0.13 * Math.sqrt(i) * 1.4 : 0, x = Math.cos(a) * r, z = Math.sin(a) * r, y = 3 + (i ? -r * 0.7 : 0.35) + (i % 2) * 0.1; beam(s, [0, 0.5, 0], [x, y - 0.4, z], 0.014, c.white, 4); s.put(sphere(0.38, 14), MIX[i % 8]!, { at: [x, y, z], scale: [1, 1.16, 1] }).put(cylinder(0.02, 0.1, 0.01, 6, 0.07), MIX[i % 8]!, { at: [x, y - 0.46, z] }); }
};
const candyfloss = (s: Sculpt) => { s.put(cylinder(0.14, 1.5, 0.02, 9, 0.05), c.white, { at: [0, 0.8, 0] }).put(cylinder(0.4, 0.14, 0.04, 12), c.teal, { at: [0, 0.07, 0] }); for (const [x, y, z, r] of [[0, 2, 0, 0.56], [0.3, 1.8, 0.2, 0.4], [-0.32, 1.85, 0.1, 0.42], [0.05, 2.42, 0.05, 0.4], [0, 1.9, 0.36, 0.38]] as const) s.put(sphere(r, 13), c.pink, { at: [x, y, z] }); };

/** A gate for the way in, and lights on a string between poles. */
function gate(s: Sculpt): void {
  for (const k of [-1, 1]) { for (let i = 0; i < 6; i++) s.put(cylinder(0.36, 0.6, 0.05, 14), i % 2 ? c.white : c.carRed, { at: [k * 2.5, 0.3 + i * 0.6, 0] }); s.put(sphere(0.44, 13), GOLD, { at: [k * 2.5, 3.9, 0] }); }
  for (let i = 0; i < 13; i++) { const a = (i / 12) * Math.PI; s.put(roundedBox(0.62, 0.9, 0.24, 0.05), MIX[i % 7]!, { at: [Math.cos(a) * 2.45, 3.3 + Math.sin(a) * 1.35, 0], rotate: [0, 0, a - QUARTER] }); }
  for (let i = 0; i < 5; i++) s.put(extrude(star(0.34, 0.15), 0.1, 0.02, 1), GOLD, { at: [Math.cos(Math.PI * (0.18 + i * 0.16)) * 2.45, 3.3 + Math.sin(Math.PI * (0.18 + i * 0.16)) * 1.35, 0.17] });
}
const garland = (kit: Parameters<Zone['build']>[0], points: [number, number][]) => {
  kit.put((s) => { for (const [x, z] of points) s.put(cylinder(0.08, 3.7, 0.02, 8), c.white, { at: [x, 1.85, z] }).put(sphere(0.15, 9), c.carRed, { at: [x, 3.75, z] }).put(cylinder(0.26, 0.2, 0.04, 10), c.purple, { at: [x, 0.1, z] }); for (let i = 1; i < points.length; i++) { const [ax, az] = points[i - 1]!, [bx, bz] = points[i]!; for (let k = 0; k < 10; k++) { const at = (t: number): [number, number, number] => [ax + (bx - ax) * t, 3.6 - 2.6 * t * (1 - t), az + (bz - az) * t]; beam(s, at(k / 10), at((k + 1) / 10), 0.02, c.ink, 4); const [x, y, z] = at((k + 0.5) / 10); s.put(extrude(poly([-0.2, 0], [0.2, 0], [0, -0.42]), 0.04, 0.008, 1), MIX[(k + i) % 7]!, { at: [x, y, z], rotate: [0, -Math.atan2(bz - az, bx - ax), 0] }); } } });
};

const main: [number, number][] = [[-5, -2], [-5, 4], [-3, 9], [-1, 14], [-1, 20], [-4, 25.5], [-8.6, 28]], side: [number, number][] = [[-1, 14], [5, 15.5], [11, 17], [13, 23]];

export const funfair: Zone = {
  name: 'nojespark',
  overview: { at: [-0.6, 15.2], distance: 41 },
  play: { at: [-2.6, 12.5], yaw: -0.24, pose: punchLeft, look: [-0.9, 12.6] },
  build(kit) {
    const a = toPath(main), b = toPath(side), clear = (x: number, z: number) => a(x, z) < 1.9 || b(x, z) < 1.7;
    kit.floor([0x62c236, 0x6fcc3f, 0x62c236, 0x59b830], 0x459a25, { studs: 0.5, bare: clear });
    kit.border([c.pink, c.yellow, c.jumpBlue, c.white, c.carRed, c.teal], [0.6, 0.6, 0.85]);
    kit.flat((s) => { path(s, main, 1.8, 0xffe2b8, 0xf3a8c4); path(s, side, 1.6, 0xffe2b8, 0xf3a8c4, 0.09); disc(s, -1, 14.3, 3.2, 3.2, 0xf3a8c4, 0.095); disc(s, -1, 14.3, 3.05, 3.05, 0xffe2b8, 0.108); disc(s, -1, 14.3, 2.0, 2.0, 0xffc9d8, 0.112); disc(s, -1, 14.3, 1.1, 1.1, 0xffe2b8, 0.116); });
    kit.put(wheel, [8.2, 7.2, -0.3]);
    kit.shine((s) => wheelLights(s), 8.2, 7.2, -0.3);
    kit.put(carousel, [6.2, 20.9, 0]);
    kit.put(tent, [-11.8, 7.6, FRONT]);
    kit.put(slide, [-11.8, 16.2, 0]);
    kit.put(popcorn, [0.35, 13.9, FRONT]);
    kit.impact(-0.7, 1.15, 13.2);
    kit.put(booth, [-1.2, 4.4, FRONT]);
    kit.put(cans, [9.9, 13.0, -0.3]);
    kit.put(balloons, [-5.9, 12.1, 0], [14.3, 15.4, 1], [-5.5, 28.6, 2]);
    kit.put(candyfloss, [3.9, 17.9, 0.4], [-7.5, 4.8, 1]);
    kit.put(gate, [-5, 1.5, 0]);
    kit.put(trampoline, [-1.0, 24.7], [1.6, 26.6], [4.3, 28.1]);
    // Bumper cars on a floor of their own.
    kit.put((s) => { s.put(roundedBox(6.6, 0.16, 5.4, 0.05), 0x4b5578, { at: [0, 0.03, 0] }); for (let i = 0; i < 9; i++) for (const z of [-2.75, 2.75]) s.put(roundedBox(0.72, 0.36, 0.3, 0.06), i % 2 ? c.white : c.carRed, { at: [(i - 4) * 0.735, 0.18, z] }); for (let i = 0; i < 7; i++) s.put(roundedBox(0.3, 0.36, 0.72, 0.06), i % 2 ? c.white : c.carRed, { at: [3.3, 0.18, (i - 3) * 0.76] }); }, [12.4, 27.2]);
    kit.put(bumper(c.carRed), [10.9, 26.0, 0.4, 1, 0.1]); kit.put(bumper(c.jumpBlue), [13.5, 26.3, 2.5, 1, 0.1]); kit.put(bumper(c.leafDark), [11.0, 28.5, -0.5, 1, 0.1]); kit.put(bumper(c.purple), [14.1, 28.6, 1.2, 1, 0.1]);
    // The haunted house.
    kit.def(createHouseDef({ wall: 0x7a55c8, roof: 0x3a2f5c, door: 0x2a2140, flowers: [c.orange, c.leaf] }), [-11.0, 23.6, -0.25]);
    kit.put((s) => { s.put(lathe([[0.62, 0], [0.56, 0.5], [0.52, 1.1], [0.34, 1.5], [0, 1.62]], 16), c.white); for (let i = 0; i < 7; i++) { const t = (i / 7) * TAU; s.put(sphere(0.19, 8), c.white, { at: [Math.cos(t) * 0.47, 0.02, Math.sin(t) * 0.47] }); } for (const k of [-1, 1]) s.put(sphere(0.1, 8), c.ink, { at: [k * 0.17, 1.12, 0.45], scale: [1, 1.4, 0.5] }).put(sphere(0.18, 9), c.white, { at: [k * 0.58, 0.85, 0.15] }); s.put(sphere(0.1, 8), c.mouth, { at: [0, 0.82, 0.5], scale: [1, 1.3, 0.5] }); }, [-9.6, 23.0, FRONT, 1, 3.1], [-7.2, 25.9, FRONT, 0.85, 0.3], [-14.6, 27.0, -0.2, 0.8, 0.3]);
    kit.def(createTreeDef(), [2.2, 3.2, 0.4], [-14.9, 2.7, 1.2], [14.9, 9.4, 0.8], [14.8, 19.9, 2], [-14.9, 19.6, 0.7]);
    kit.def(createLampDef(), [-7.2, 9.6, FRONT], [1.3, 18.4, FRONT]);
    garland(kit, [[-7.6, 7.2], [-2.0, 6.4], [3.1, 7.8]]);
    garland(kit, [[-6.4, 18.4], [-3.4, 21.9], [0.6, 22.3]]);
    kit.outside(createTreeDef().whole, createTreeDef({ light: c.leafDark, dark: c.hedge }).whole);
  },
};
