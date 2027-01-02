import * as THREE from 'three';
import { palette as c } from '../../src/config/palette';
import { punchLeft } from '../../src/character/poses';
import { createLampDef } from '../../src/destruction/defs/street';
import { cylinder, extrude, lathe, roundedBox, sphere } from '../../src/render/geometry';
import { beam, dice, disc, eyes, FRONT, path, poly, QUARTER, type Sculpt, TAU, toPath, type Zone } from './kit';

const SNOW = 0xf6fbff, SNOW_BLUE = 0xdcecfa, ICE = 0x9fdcf7, ICE_DEEP = 0x5fbdea, ICE_LIGHT = 0xd2f2ff;

const pine = (h: number) => (s: Sculpt) => {
  s.put(cylinder(0.26, 0.9, 0.04, 9), c.trunk, { at: [0, 0.45, 0] });
  const n = h > 3 ? 4 : 3;
  for (let i = 0; i < n; i++) {
    const r = (1.45 - i * 0.32) * (h > 3 ? 1 : 0.78), y = 0.75 + i * (h > 3 ? 0.85 : 0.66), t = h > 3 ? 0.95 : 0.75;
    s.put(cylinder(r * 0.5, t, 0.05, 12, r), i % 2 ? c.pineLight : c.pine, { at: [0, y + t / 2, 0] });
    // Snow lies thick on every layer and droops over its edge.
    s.put(cylinder(r * 0.48, t * 0.62, 0.05, 12, r * 0.84), SNOW, { at: [0, y + t * 0.73, 0] });
    for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + i; s.put(sphere(r * 0.24, 8), SNOW, { at: [Math.cos(a) * r * 0.74, y + t * 0.42, Math.sin(a) * r * 0.74], scale: [1, 0.7, 1] }); }
  }
  const top = 0.75 + n * (h > 3 ? 0.85 : 0.66);
  s.put(cylinder(0.05, 0.55, 0.03, 10, 0.34), SNOW, { at: [0, top + 0.28, 0] });
};

function igloo(s: Sculpt): void {
  const R = 2.15;
  for (let row = 0; row < 5; row++) {
    const lat = ((row + 0.5) / 5.6) * QUARTER, y = Math.sin(lat) * R, r = Math.cos(lat) * R, n = Math.max(5, Math.round((TAU * r) / 0.92));
    for (let i = 0; i < n; i++) {
      const a = ((i + (row % 2) * 0.5) / n) * TAU;
      if (row < 2 && Math.abs(Math.atan2(Math.sin(a - QUARTER), Math.cos(a - QUARTER))) < 0.36) continue;
      s.group({ at: [Math.cos(a) * r, y, Math.sin(a) * r], rotate: [0, QUARTER - a, 0] }, () => { s.put(roundedBox((TAU * r) / n - 0.03, 0.62, 0.46, 0.09, 2), (i + row) % 3 ? SNOW : SNOW_BLUE, { rotate: [-lat, 0, 0] }); });
    }
  }
  s.put(sphere(R * 0.96, 18), 0xbcd6ec, { at: [0, 0, 0] }).put(cylinder(0.5, 0.36, 0.1, 12), SNOW, { at: [0, R + 0.02, 0] });
  // The way in.
  for (const z of [R + 0.1, R + 0.66]) for (let i = 0; i < 7; i++) { const a = (i / 6) * Math.PI; s.put(roundedBox(0.5, 0.52, 0.52, 0.09, 2), i % 2 ? SNOW : SNOW_BLUE, { at: [Math.cos(a) * 0.98, 0.3 + Math.sin(a) * 1.02, z], rotate: [0, 0, a] }); }
  s.put(cylinder(0.84, 0.9, 0.05, 18), 0x35577d, { at: [0, 0.34, R + 0.2], rotate: [QUARTER, 0, 0] });
}

const snowman = (hat: number, scarf: number) => (s: Sculpt) => {
  s.put(sphere(0.74, 18), SNOW, { at: [0, 0.64, 0] }).put(sphere(0.54, 16), SNOW, { at: [0, 1.55, 0] }).put(sphere(0.4, 15), SNOW, { at: [0, 2.24, 0] });
  for (const y of [0.9, 1.45, 1.7]) s.put(sphere(0.07, 7), c.ink, { at: [0, y, y < 1 ? 0.71 : 0.53] });
  eyes(s, 2.34, 0.33, 0.14, 0.07);
  s.put(cylinder(0.02, 0.52, 0.01, 9, 0.1), c.orange, { at: [0, 2.2, 0.62], rotate: [QUARTER, 0, 0] });
  for (let i = 0; i < 5; i++) { const a = -0.5 + i * 0.25; s.put(sphere(0.035, 6), c.ink, { at: [Math.sin(a) * 0.36, 2.06 - Math.cos(a * 2) * 0.05, Math.cos(a) * 0.38] }); }
  s.put(new THREE.TorusGeometry(0.37, 0.11, 8, 20), scarf, { at: [0, 1.95, 0], rotate: [QUARTER, 0, 0] }).put(roundedBox(0.22, 0.66, 0.1, 0.04), scarf, { at: [0.2, 1.62, 0.5], rotate: [-0.1, 0, 0.12] });
  for (const k of [-1, 1]) { beam(s, [k * 0.45, 1.65, 0], [k * 1.05, 2.05, 0.12], 0.05, c.trunkDark); beam(s, [k * 0.88, 1.94, 0.08], [k * 1.14, 1.9, 0.2], 0.035, c.trunkDark); }
  s.put(cylinder(0.5, 0.08, 0.03, 16), hat, { at: [0, 2.56, 0] }).put(cylinder(0.33, 0.5, 0.05, 14), hat, { at: [0, 2.82, 0] }).put(cylinder(0.34, 0.12, 0.02, 14), scarf, { at: [0, 2.66, 0] });
};

/** A log cabin under a thick layer of snow. Faces +z. */
function cabin(s: Sculpt): void {
  const w = 5, d = 3.8, n = 6, r = 0.21;
  s.put(roundedBox(w + 0.5, 0.24, d + 0.5, 0.05), c.rock, { at: [0, 0.12, 0] });
  for (let i = 0; i < n; i++) { const y = 0.42 + i * 0.38, tint = i % 2 ? c.trunk : 0xa1552c; for (const z of [-d / 2, d / 2]) s.put(cylinder(r, w + 0.6, 0.04, 10), tint, { at: [0, y, z], rotate: [0, 0, QUARTER] }); for (const x of [-w / 2, w / 2]) s.put(cylinder(r, d + 0.6, 0.04, 10), tint, { at: [x, y + 0.1, 0], rotate: [QUARTER, 0, 0] }); }
  const top = 0.42 + n * 0.38;
  for (const k of [-1, 1]) s.put(extrude(poly([-d / 2, 0], [d / 2, 0], [0, 1.65]), 0.3, 0.02, 1), c.trunk, { at: [k * w / 2, top - 0.15, 0], rotate: [0, QUARTER, 0] });
  for (const k of [-1, 1]) s.group({ at: [0, top + 0.72, k * 1.15], rotate: [k * 0.72, 0, 0] }, () => {
    s.put(roundedBox(w + 1.1, 0.16, 3.1, 0.04), c.carRed).put(roundedBox(w + 1.14, 0.36, 3.0, 0.17, 3), SNOW, { at: [0, 0.22, k * -0.06] });
    for (let i = 0; i < 9; i++) s.put(cylinder(0.07, 0.26 + (i % 3) * 0.13, 0.03, 7, 0.01), ICE_LIGHT, { at: [-2.7 + i * 0.67, -0.1, k * 1.5], rotate: [-k * 0.72, 0, 0] });
  });
  s.put(roundedBox(1.16, 1.86, 0.3, 0.05), c.white, { at: [0, 1.15, d / 2 + 0.12] }).put(roundedBox(0.9, 1.68, 0.3, 0.05), c.teal, { at: [0, 1.06, d / 2 + 0.17] }).put(sphere(0.08, 8), c.yellow, { at: [0.28, 1.05, d / 2 + 0.36] });
  s.put(new THREE.TorusGeometry(0.24, 0.09, 7, 16), c.pineLight, { at: [0, 1.5, d / 2 + 0.36] }).put(sphere(0.08, 7), c.carRed, { at: [0, 1.28, d / 2 + 0.42] });
  for (const k of [-1, 1]) { s.put(roundedBox(1.05, 0.95, 0.26, 0.04), c.white, { at: [k * 1.6, 1.45, d / 2 + 0.12] }); for (const a of [-1, 1]) for (const b of [-1, 1]) s.put(roundedBox(0.38, 0.33, 0.1, 0.02), 0xffdf7a, { at: [k * 1.6 + a * 0.22, 1.45 + b * 0.2, d / 2 + 0.24] }); s.put(roundedBox(1.1, 0.16, 0.36, 0.07), SNOW, { at: [k * 1.6, 0.98, d / 2 + 0.24] }); }
  s.put(roundedBox(0.72, 1.7, 0.72, 0.05), c.rock, { at: [1.5, top + 1.5, -0.4] }).put(roundedBox(0.86, 0.24, 0.86, 0.1, 2), SNOW, { at: [1.5, top + 2.42, -0.4] });
  [[1.55, 3.0, 0.24], [1.8, 3.45, 0.33], [2.2, 3.95, 0.42]].forEach(([x, y, q]) => s.put(sphere(q!, 12), 0xeef3f8, { at: [x!, top + y!, -0.4] }));
  for (const k of [0, 1]) s.put(roundedBox(0.16, 2.3, 0.07, 0.03), [c.carRed, c.carRed][k]!, { at: [2.6 + k * 0.24, 1.25, d / 2 + 0.42], rotate: [-0.14, 0, 0] });
}

function sled(s: Sculpt, color: number): void { // along +x
  for (const k of [-1, 1]) { beam(s, [-0.8, 0.08, k * 0.34], [0.7, 0.08, k * 0.34], 0.06, c.metalDark); beam(s, [0.7, 0.08, k * 0.34], [1.02, 0.42, k * 0.34], 0.06, c.metalDark); for (const x of [-0.5, 0.4]) s.put(roundedBox(0.08, 0.28, 0.08, 0.02), c.cutWood, { at: [x, 0.2, k * 0.34] }); }
  for (const k of [-1, 0, 1]) s.put(roundedBox(1.6, 0.09, 0.25, 0.03), color, { at: [0, 0.37, k * 0.28] });
}
function penguin(s: Sculpt): void {
  s.put(sphere(0.4, 15), 0x232a3d, { at: [0, 0.58, 0], scale: [1, 1.3, 0.95] }).put(sphere(0.33, 13), c.white, { at: [0, 0.54, 0.13], scale: [0.95, 1.24, 0.9] }).put(sphere(0.3, 13), 0x232a3d, { at: [0, 1.15, 0] }).put(sphere(0.22, 11), c.white, { at: [0, 1.12, 0.11] });
  eyes(s, 1.19, 0.29, 0.1, 0.055);
  s.put(cylinder(0.02, 0.22, 0.01, 8, 0.08), c.orange, { at: [0, 1.09, 0.4], rotate: [QUARTER, 0, 0] });
  for (const k of [-1, 1]) s.put(roundedBox(0.1, 0.56, 0.24, 0.05), 0x232a3d, { at: [k * 0.43, 0.66, 0], rotate: [0, 0, k * 0.4] }).put(roundedBox(0.22, 0.09, 0.34, 0.04), c.orange, { at: [k * 0.17, 0.05, 0.12] });
}
const crystal = (s: Sculpt) => { for (const [x, z, h, r, t] of [[0, 0, 2.3, 0.42, 0], [0.5, 0.15, 1.5, 0.32, -0.3], [-0.48, 0.1, 1.7, 0.34, 0.26], [0.1, 0.5, 1.0, 0.27, 0.1], [-0.2, -0.45, 1.3, 0.3, 0.15]] as const) s.group({ at: [x, 0, z], rotate: [z * 0.5, 0, t] }, () => { s.put(cylinder(r, h * 0.72, 0.02, 6, r * 0.8), ICE, { at: [0, h * 0.36, 0] }).put(cylinder(0.03, h * 0.3, 0.01, 6, r), ICE_LIGHT, { at: [0, h * 0.86, 0] }); }); };
const ball = (r: number) => (s: Sculpt) => { s.put(sphere(r, 20), SNOW, { at: [0, r * 0.96, 0] }); for (let i = 0; i < 9; i++) { const a = i * 2.4, u = 0.2 + (i % 4) * 0.25; s.put(sphere(r * 0.2, 8), SNOW_BLUE, { at: [Math.cos(a) * r * 0.86 * Math.cos(u), r + Math.sin(u) * r * 0.84, Math.sin(a) * r * 0.86 * Math.cos(u)], scale: [1, 0.6, 1] }); } };
const drift = (s: Sculpt) => { s.put(lathe([[1.5, 0], [1.3, 0.26], [0.8, 0.55], [0.3, 0.68], [0, 0.7]], 20), SNOW).put(lathe([[0.9, 0], [0.75, 0.22], [0.35, 0.4], [0, 0.44]], 16), SNOW, { at: [1.2, 0, 0.5] }); };

/** A fort of ice with a slide. */
function fort(s: Sculpt): void {
  const wall = (x0: number, z0: number, x1: number, z1: number, rows: number) => { const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.84), yaw = -Math.atan2(z1 - z0, x1 - x0); for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) { if (r === rows - 1 && i % 2) continue; const t = (i + 0.5) / n; s.put(roundedBox(0.8, 0.56, 0.66, 0.07), (i * 3 + r * 5) % 4 ? ICE : ICE_LIGHT, { at: [x0 + (x1 - x0) * t, 0.28 + r * 0.58, z0 + (z1 - z0) * t], rotate: [0, yaw, 0] }); } };
  wall(-2.6, -1.9, 2.6, -1.9, 4); wall(-2.6, -1.9, -2.6, 1.9, 3); wall(2.6, -1.9, 2.6, 1.9, 4); wall(-2.6, 1.9, -0.95, 1.9, 3); wall(0.95, 1.9, 2.6, 1.9, 3);
  for (const [x, z, h] of [[-2.6, -1.9, 3.2], [2.6, -1.9, 3.8], [-2.6, 1.9, 2.5], [2.6, 1.9, 2.5]] as const) { s.put(cylinder(0.66, h, 0.08, 14, 0.74), ICE, { at: [x, h / 2, z] }).put(cylinder(0.8, 0.26, 0.08, 14), SNOW, { at: [x, h + 0.05, z] }); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; s.put(roundedBox(0.3, 0.3, 0.26, 0.05), ICE_LIGHT, { at: [x + Math.cos(a) * 0.58, h + 0.28, z + Math.sin(a) * 0.58], rotate: [0, -a + QUARTER, 0] }); } if (h > 3) { s.put(cylinder(0.04, 1.2, 0.01, 7), c.trunkDark, { at: [x, h + 0.7, z] }).put(extrude(poly([0, -0.24], [0.72, 0], [0, 0.24]), 0.05, 0.01, 1), x < 0 ? c.carRed : c.yellow, { at: [x + 0.03, h + 1.05, z] }); } }
}

const trail: [number, number][] = [[-5, -2], [-5, 4], [-3.4, 9], [-2.5, 14], [1, 18.5], [6, 20.5], [11, 24]], other: [number, number][] = [[-2.5, 14], [-7, 18.6], [-9.5, 24]];

export const winter: Zone = {
  name: 'vinterland',
  overview: { at: [-0.6, 15.2], distance: 41 },
  play: { at: [-3.0, 15.0], yaw: -0.24, pose: punchLeft, look: [-1.5, 14.6] },
  build(kit) {
    const a = toPath(trail), b = toPath(other), lake = (x: number, z: number) => Math.hypot((x - 1.2) / 5.3, (z - 26) / 4.1);
    kit.floor([SNOW, 0xecf5fd, SNOW, SNOW_BLUE], 0xbdd5ea, { studs: 0.55, bare: (x, z) => a(x, z) < 1.45 || b(x, z) < 1.3 || lake(x, z) < 1.14 });
    kit.border([ICE, SNOW_BLUE, ICE_DEEP, ICE], [0.55, 0.8, 0.6, 1.0, 0.7], SNOW);
    kit.flat((s) => { path(s, trail, 1.35, 0xc9def0, 0xaecbe3); path(s, other, 1.2, 0xc9def0, 0xaecbe3, 0.09); });
    kit.frozen((s) => { disc(s, 1.2, 26, 5.5, 4.3, ICE_DEEP, 0.1, 0.03); disc(s, 1.2, 26, 5.2, 4.0, 0x86d2f5, 0.106, 0.03); for (const [x, z, l, t] of [[-1, 24.8, 2.2, 0.5], [3, 27, 1.8, -0.4], [1.6, 24.4, 1.4, 0.2], [-0.6, 27.6, 1.9, -0.7], [3.9, 24.9, 1.2, 0.9]] as const) s.put(new THREE.PlaneGeometry(l, 0.07), c.white, { at: [x, 0.113, z], rotate: [-QUARTER, 0, t] }); }, 0, 0);
    kit.put((s) => { const r = dice(17); for (let i = 0; i < 34; i++) { const t = (i / 34) * TAU; s.put(sphere(r(0.34, 0.6), 10), SNOW, { at: [1.2 + Math.cos(t) * 5.55, 0.02, 26 + Math.sin(t) * 4.35], scale: [1, 0.6, 1] }); } });
    kit.put(cabin, [6.6, 9.0, -0.2]);
    kit.put(igloo, [-10.6, 13.6, -0.1]);
    kit.frozen(fort, 11.2, 18.0, -0.25);
    kit.put(snowman(0x232a3d, c.carRed), [-0.1, 15.9, FRONT + 0.1]);
    kit.put(snowman(c.purple, c.yellow), [-12.6, 20.4, -0.2, 1.1]);
    kit.put(snowman(c.carRed, c.teal), [11.9, 27.5, FRONT]);
    kit.put(pine(4), [-13.9, 3.6, 0.3, 1.25], [-9.8, 4.6, 1, 1.05], [0.2, 4.0, 2, 1.15], [12.4, 4.8, 0.6, 1.3], [-14.4, 8.6, 1.4, 1.1], [14.7, 11.6, 0.2, 1.1], [-14.6, 28.6, 0.5, 1.15], [15, 29.6, 1, 1.1]);
    kit.put(pine(2), [-11.6, 6.9, 0.3], [14.7, 7.9, 1.5], [1.9, 6.0, 0.2, 0.85], [-14.7, 24.2, 2], [14.7, 22.9, 1], [-6.6, 27.8, 2.1]);
    kit.frozen(crystal, 4.4, 14.2); kit.frozen(crystal, -6.2, 23.2, 1); kit.frozen(crystal, -14.3, 16.8, 2);
    kit.put(penguin, [0.2, 24.6, 0.3], [2.6, 25.9, -0.9], [-1.2, 26.8, 0.9, 0.85], [4.3, 27.5, -0.4, 0.75], [-7.6, 15.6, 0.1]);
    kit.put(ball(1.15), [-6.1, 20.1]); kit.put(ball(0.62), [-3.6, 20.9], [4.6, 17.4]); kit.put(ball(0.34), [-5.9, 11.8], [2.3, 15.3], [2.7, 15.9]);
    kit.put((s) => sled(s, c.carRed), [1.6, 11.9, 0.4, 1.15]); kit.put((s) => sled(s, c.jumpBlue), [-9.2, 26.6, -0.5, 1.15]);
    kit.put(drift, [-8.2, 8.8, 0.5], [3.2, 12.4, 2], [13.6, 13.6, 1], [-12.4, 24.8, 0], [7.9, 29.7, 1], [7.7, 24.2, 2, 0.8]);
    kit.def(createLampDef(), [-7.0, 6.2, FRONT], [0.6, 20.9, FRONT]);
    kit.put((s) => s.put(sphere(0.3, 10), SNOW, { scale: [1, 0.55, 1] }), [-7.0, 6.2, 0, 1, 2.75], [0.6, 20.9, 0, 1, 2.75]);
    // Snow on the hedge towards the town.
    kit.put((s) => { for (let x = -16.6; x < 17; x += 1.1) if (Math.abs(x + 5) > 2.5) s.put(roundedBox(1.12, 0.3, 0.86, 0.13, 2), SNOW, { at: [x, 0.78, 0] }); });
    // Snow in the air.
    kit.shine((s) => { const r = dice(4); for (let i = 0; i < 260; i++) s.put(new THREE.IcosahedronGeometry(r(0.025, 0.045), 1), 0xffffff, { at: [r(-17, 17), r(0.4, 4), r(0, 34)] }); }, 0, 0);
    kit.impact(-1.05, 1.15, 15.65);
    kit.outside(pine(4), pine(2));
  },
};
