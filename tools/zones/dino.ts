import { palette as c } from '../../src/config/palette';
import { punchLeft } from '../../src/character/poses';
import { createPalmDef } from '../../src/destruction/defs/beach';
import { createBushDef, createRockDef } from '../../src/destruction/defs/forest';
import { block, cylinder, knob, lathe, lock, roundedBox, sphere, taperedBox } from '../../src/render/geometry';
import { dice, disc, eyes, FRONT, path, QUARTER, type Sculpt, TAU, toPath, type Zone } from './kit';

const BONE = 0xf7ecd0, BONE_DARK = 0xe3d1a6, EARTH = 0xc98a50, BASALT = [0x6a4a44, 0x5b3f3c, 0x7a564c], LAVA = 0xff6a12, LAVA_HOT = 0xffc22e;

/** Terraces of blocks, like everything else here. The lava runs down the side that the camera sees. */
function volcano(s: Sculpt): void {
  const rings = 9, h = 0.62;
  for (let i = 0; i < rings; i++) {
    const r = 4.5 - 3.1 * Math.pow(i / (rings - 1), 0.72), n = Math.round((TAU * r) / 1.05);
    s.put(cylinder(r - 0.3, h, 0.03, 20), BASALT[1]!, { at: [0, h * (i + 0.5), 0] });
    for (let k = 0; k < n; k++) { const a = ((k + (i % 2) * 0.5) / n) * TAU; s.put(block((TAU * r) / n - 0.02, h - 0.02, 0.86, 0.08), BASALT[(k * 7 + i * 5) % 3]!, { at: [Math.cos(a) * (r - 0.3), h * (i + 0.5), Math.sin(a) * (r - 0.3)], rotate: [0, QUARTER - a, 0] }); if ((k + i) % 3 === 0) s.put(knob(0.15, 0.1, 0.03, 8), BASALT[(k * 7 + i * 5) % 3]!, { at: [Math.cos(a) * (r - 0.1), h * (i + 1) + 0.04, Math.sin(a) * (r - 0.1)] }); }
  }
}
function lava(s: Sculpt): void {
  const rings = 9, h = 0.62, r = (i: number) => 4.5 - 3.1 * Math.pow(i / (rings - 1), 0.72);
  s.put(cylinder(1.12, 0.3, 0.1, 18), LAVA_HOT, { at: [0, rings * h, 0] });
  for (const [dir, last, w] of [[2.05, 0, 1.0], [0.95, 4, 0.7], [3.2, 5, 0.6]] as const) for (let i = rings - 1; i >= last; i--) {
    const a = dir + Math.sin(i * 1.3) * 0.1, out = r(i) + 0.13, prev = i < rings - 1 ? r(i + 1) : 0.9;
    s.group({ rotate: [0, QUARTER - a, 0] }, () => { s.put(roundedBox(w, h + 0.06, 0.2, 0.08, 2), i % 2 ? LAVA : 0xff8418, { at: [0, h * (i + 0.5), out + 0.05] }).put(roundedBox(w, 0.14, out - prev + 0.3, 0.06, 2), i % 2 ? LAVA_HOT : 0xff9a1e, { at: [0, h * (i + 1) + 0.04, (out + prev) / 2] }); });
  }
  for (const [x, y, z, q] of [[0.5, 6.7, 0.4, 0.2], [-0.7, 7.3, 0.2, 0.17], [1.3, 7.5, -0.2, 0.14], [-1.5, 6.5, 0.9, 0.15], [0.1, 8.0, 0.2, 0.16]] as const) s.put(sphere(q, 9), LAVA, { at: [x, y, z] });
}
const smoke = (s: Sculpt) => { for (const [x, y, z, r] of [[0, 7.0, -0.5, 0.75], [0.8, 7.7, -0.6, 0.95], [-0.3, 8.1, -0.9, 0.85], [1.6, 8.8, -0.8, 1.15], [0.6, 9.3, -1.1, 1.0], [2.6, 9.9, -1, 1.25]] as const) s.put(sphere(r, 16), 0xe9e4e6, { at: [x, y, z] }); };

/** The bones of something enormous, along +x. */
function skeleton(s: Sculpt): void {
  for (let i = 0; i < 11; i++) { const x = -2.6 + i * 0.52, y = 1.95 - Math.pow((i - 5.5) / 5.5, 2) * 0.75; s.put(sphere(0.22, 9), i % 2 ? BONE : BONE_DARK, { at: [x, y, 0] }).put(roundedBox(0.16, 0.42, 0.12, 0.05), BONE, { at: [x, y + 0.24, 0] }); }
  for (let i = 0; i < 6; i++) for (const k of [-1, 1]) { const x = -1.35 + i * 0.56, w = 1.15 - Math.abs(i - 2.5) * 0.12; s.put(lock([[x, 1.85, k * 0.1], [x + 0.05, 1.75, k * w * 0.75], [x + 0.08, 1.0, k * w], [x + 0.05, 0.1, k * w * 0.72]], 0.13, (t) => 1 - t * 0.45, 12, 7), BONE); }
  s.group({ at: [3.5, 0.95, 0], rotate: [0, 0, -0.14] }, () => skull(s));
  for (let i = 0; i < 7; i++) s.put(sphere(0.19 - i * 0.02, 8), i % 2 ? BONE : BONE_DARK, { at: [-3.0 - i * 0.4, 0.95 - i * 0.14, Math.sin(i * 0.6) * 0.5] });
}
function skull(s: Sculpt): void {
  s.put(roundedBox(1.25, 0.86, 1.0, 0.24, 3), BONE, { at: [-0.1, 0.22, 0] }).put(roundedBox(1.2, 0.5, 0.72, 0.16, 3), BONE, { at: [0.85, 0.1, 0] });
  s.group({ at: [0.1, -0.35, 0], rotate: [0, 0, -0.2] }, () => s.put(roundedBox(1.9, 0.22, 0.74, 0.09, 2), BONE_DARK, { at: [0.5, 0, 0] }));
  for (const k of [-1, 1]) { s.put(sphere(0.2, 10), 0x3b2a26, { at: [0.12, 0.4, k * 0.44], scale: [1, 1, 0.5] }).put(sphere(0.08, 7), 0x3b2a26, { at: [1.35, 0.26, k * 0.2] }); for (let i = 0; i < 6; i++) s.put(cylinder(0.075, 0.24, 0.01, 6, 0.01), c.white, { at: [0.35 + i * 0.19, -0.22, k * 0.32] }); }
}

const egg = (shell: number, spot: number) => (s: Sculpt) => {
  s.put(lathe([[0, 0], [0.42, 0.06], [0.72, 0.38], [0.8, 0.78], [0.7, 1.25], [0.44, 1.68], [0.18, 1.86], [0, 1.9]], 22), shell);
  for (const [a, y, r] of [[1.2, 0.9, 0.2], [2.0, 1.35, 0.15], [0.5, 1.3, 0.16], [1.7, 0.5, 0.15], [2.7, 0.85, 0.19], [0.1, 0.7, 0.17], [3.5, 1.2, 0.16], [1.35, 1.62, 0.1], [2.4, 0.3, 0.11]] as const) { const q = y < 0.78 ? 0.8 - (0.78 - y) ** 2 * 0.9 : 0.8 - (y - 0.78) ** 2 * 0.46; s.put(sphere(r, 10), spot, { at: [Math.cos(a) * q * 0.97, y, Math.sin(a) * q * 0.97], rotate: [0, -a, (y - 0.78) * 0.9], scale: [0.35, 1, 1] }); }
};
/** A little one, just hatched, with the shell still on its head. */
function hatchling(s: Sculpt, skin: number, belly: number): void {
  for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; s.put(taperedBox([0.06, 0.07], [0.52, 0.1], 0.36, 0.02), BONE, { at: [Math.sin(a) * 0.73, 0.83, Math.cos(a) * 0.73], rotate: [0, a, 0] }); }
  s.put(lathe([[0, 0], [0.42, 0.06], [0.7, 0.36], [0.78, 0.7], [0.7, 0.7], [0, 0.5]], 20), BONE);
  s.put(sphere(0.52, 15), skin, { at: [0, 0.8, 0] }).put(sphere(0.48, 16), skin, { at: [0, 1.45, 0.08] }).put(roundedBox(0.56, 0.34, 0.42, 0.14, 3), skin, { at: [0, 1.32, 0.46] }).put(sphere(0.33, 12), belly, { at: [0, 0.86, 0.26] });
  eyes(s, 1.62, 0.42, 0.21, 0.14);
  for (const k of [-1, 1]) s.put(sphere(0.035, 6), c.ink, { at: [k * 0.1, 1.42, 0.67] }).put(roundedBox(0.13, 0.28, 0.13, 0.05), skin, { at: [k * 0.42, 1.0, 0.36], rotate: [-0.8, 0, 0] });
  s.put(roundedBox(0.34, 0.04, 0.04, 0.015), c.mouth, { at: [0, 1.24, 0.67] });
  s.put(lathe([[0.5, 0], [0.44, 0.22], [0.22, 0.4], [0, 0.44]], 16), BONE, { at: [0.04, 1.78, 0], rotate: [0.1, 0, -0.18] });
}
/** Looks along +z. */
function small(s: Sculpt, skin: number, belly: number, spikes: number): void {
  s.put(sphere(0.42, 15), skin, { at: [0, 0.72, 0], scale: [0.95, 1.08, 1.15] }).put(sphere(0.32, 12), belly, { at: [0, 0.66, 0.24] }).put(sphere(0.38, 15), skin, { at: [0, 1.36, 0.3] }).put(roundedBox(0.46, 0.28, 0.42, 0.12, 3), skin, { at: [0, 1.26, 0.64] });
  s.put(lock([[0, 0.7, -0.3], [0, 0.45, -0.75], [0, 0.4, -1.15], [0, 0.58, -1.45]], 0.28, (t) => 1 - t * 0.9, 10, 9), skin);
  eyes(s, 1.5, 0.56, 0.17, 0.11);
  for (const k of [-1, 1]) { s.put(cylinder(0.14, 0.4, 0.04, 9), skin, { at: [k * 0.22, 0.2, 0] }).put(roundedBox(0.26, 0.13, 0.4, 0.05), skin, { at: [k * 0.22, 0.065, 0.09] }).put(roundedBox(0.1, 0.26, 0.1, 0.04), skin, { at: [k * 0.3, 0.84, 0.4], rotate: [-0.9, 0, 0] }).put(sphere(0.03, 6), c.ink, { at: [k * 0.09, 1.34, 0.85] }); }
  for (const [y, z, r] of [[1.72, 0.12, 0.15], [1.4, -0.08, 0.17], [1.02, -0.36, 0.18], [0.68, -0.72, 0.15], [0.58, -1.05, 0.11]] as const) s.put(cylinder(0.02, r * 2, 0.01, 7, r), spikes, { at: [0, y, z], rotate: [-0.5 - (1.72 - y) * 0.4, 0, 0] });
}
/** The friendly giant with the long neck. Its head points along +x and a little towards +z. */
function longneck(s: Sculpt): void {
  const skin = 0x3f9fd8, dark = 0x2c7fb8, belly = 0xa9dcf2;
  s.put(sphere(1.5, 22), skin, { at: [0, 2.15, 0], scale: [1.32, 0.94, 0.94] }).put(sphere(1.35, 18), belly, { at: [0, 1.9, 0], scale: [1.25, 0.9, 0.9] });
  for (const x of [-0.95, 0.95]) for (const z of [-0.72, 0.72]) { s.put(cylinder(0.44, 1.6, 0.1, 14, 0.38), skin, { at: [x, 0.8, z] }); for (const k of [-0.2, 0, 0.2]) s.put(sphere(0.11, 7), c.white, { at: [x + 0.32, 0.1, z + k * 1.1] }); }
  s.put(lock([[1.1, 2.4, 0], [2.0, 3.0, 0.1], [2.5, 4.0, 0.25], [2.65, 5.1, 0.45], [2.95, 5.75, 0.7]], 0.78, (t) => 1 - t * 0.56, 20, 14), skin);
  s.put(lock([[-1.2, 2.1, 0], [-2.3, 1.6, -0.1], [-3.3, 0.9, 0.1], [-4.3, 0.55, 0.6]], 0.72, (t) => 1 - t * 0.9, 14, 12), skin);
  s.group({ at: [3.15, 6.0, 0.9], rotate: [0.1, 0.75, 0] }, () => {
    s.put(sphere(0.56, 16), skin).put(roundedBox(0.78, 0.5, 0.78, 0.2, 3), skin, { at: [0, -0.1, 0.55] }); eyes(s, 0.26, 0.34, 0.3, 0.17);
    for (const k of [-1, 1]) s.put(sphere(0.05, 6), c.ink, { at: [k * 0.16, 0.05, 0.93] }); s.put(roundedBox(0.5, 0.05, 0.05, 0.02), c.mouth, { at: [0, -0.2, 0.93] });
    for (const k of [-0.7, 0, 0.7]) s.put(roundedBox(0.16, 0.05, 0.62, 0.02), c.leaf, { at: [0.42 + k * 0.1, -0.22 + k * 0.1, 0.9], rotate: [0, 0.9 + k, 0.3] });
  });
  for (const [x, y, z, r] of [[0.4, 3.35, 0.6, 0.3], [-0.5, 3.25, 0.7, 0.36], [-1.1, 2.9, 0.75, 0.26], [0.9, 2.95, 0.9, 0.24], [-0.1, 3.5, -0.1, 0.3], [-0.3, 2.7, 1.25, 0.24], [0.45, 2.55, 1.28, 0.2]] as const) s.put(sphere(r, 10), dark, { at: [x, y - 0.06, z], scale: [1, 0.55, 0.75] });
}

const fern = (s: Sculpt) => { for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; s.group({ rotate: [0, a, 0] }, () => { s.put(roundedBox(0.62, 0.07, 0.3, 0.03), i % 2 ? c.leafDark : c.palmLeaf, { at: [0.36, 0.34, 0], rotate: [0, 0, 0.62] }).put(roundedBox(0.58, 0.07, 0.22, 0.03), i % 2 ? c.leafDark : c.palmLeaf, { at: [0.86, 0.52, 0], rotate: [0, 0, -0.18] }); }); } s.put(sphere(0.2, 9), c.pink, { at: [0, 0.42, 0] }); };
const nest = (s: Sculpt) => { const r = dice(12); for (let i = 0; i < 46; i++) { const a = (i / 23) * TAU, q = 1.95 + r(-0.12, 0.16); s.group({ at: [Math.cos(a) * q, 0.16 + (i > 22 ? 0.24 : 0), Math.sin(a) * q], rotate: [0, -a + QUARTER + r(-0.35, 0.35), r(-0.15, 0.15)] }, () => s.put(cylinder(0.13, 0.98, 0.03, 7), [c.trunk, c.palmTrunk, c.trunkDark, c.cutWood][i % 4]!, { rotate: [0, 0, QUARTER] })); } s.put(cylinder(1.85, 0.16, 0.04, 24), c.sandDark, { at: [0, 0.08, 0] }); };
const pillar = (h: number) => (s: Sculpt) => { for (let i = 0; i < h; i++) s.put(roundedBox(0.95 - (i % 2) * 0.14, 0.62, 0.95 - (i % 2) * 0.14, 0.12, 2), [c.sandDark, EARTH, 0xb87742][i % 3]!, { at: [Math.sin(i * 2) * 0.05, 0.31 + i * 0.62, 0], rotate: [0, i * 0.4, 0] }); };
function arch(s: Sculpt): void { for (const k of [-1, 1]) s.group({ at: [k * 2.35, 0, 0] }, () => pillar(5)(s)); for (let i = 0; i < 5; i++) s.put(roundedBox(1.12, 0.8, 1.15, 0.14, 2), [EARTH, c.sandDark, 0xb87742][i % 3]!, { at: [(i - 2) * 1.05, 3.4 + (i % 2) * 0.12, 0], rotate: [0, i * 0.3, 0.05 * (i - 2)] }); for (let i = 0; i < 6; i++) { const x = -2.3 + i * 0.92; for (let k = 0; k < 2 + (i % 3); k++) s.put(sphere(0.17, 7), k % 2 ? c.leaf : c.leafDark, { at: [x, 3.0 - k * 0.28, 0.5] }); s.put(roundedBox(0.9, 0.2, 0.6, 0.08), c.leafDark, { at: [x, 3.9, 0.3] }); } }
/** A hot spring that throws whoever steps in it into the air. */
function geyser(s: Sculpt): void {
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; s.put(roundedBox(0.62, 0.4 + (i % 3) * 0.1, 0.5, 0.13, 2), i % 2 ? c.rockLight : c.rock, { at: [Math.cos(a) * 1.15, 0.2, Math.sin(a) * 1.15], rotate: [0, -a + QUARTER, 0] }); }
  s.put(cylinder(1.1, 0.16, 0.04, 20), c.lagoon, { at: [0, 0.18, 0] });
  for (let i = 0; i < 9; i++) s.put(cylinder(0.27 + i * 0.028, 0.34, 0.08, 12), i % 2 ? c.water : 0xd6f3ff, { at: [0, 0.4 + i * 0.3, 0] });
  for (let i = 0; i < 9; i++) { const a = i * 2.4; s.put(sphere(0.24 + (i % 3) * 0.08, 10), c.white, { at: [Math.cos(a) * 0.46, 3.0 + (i % 4) * 0.17, Math.sin(a) * 0.46] }); }
  for (let i = 0; i < 10; i++) { const a = i * 0.63; s.put(sphere(0.09, 7), c.water, { at: [Math.cos(a) * (0.9 + (i % 3) * 0.16), 1.2 + (i % 4) * 0.5, Math.sin(a) * (0.9 + (i % 3) * 0.16)] }); }
}
function cave(s: Sculpt): void {
  const r = dice(8);
  for (let i = 0; i < 24; i++) { const a = (i / 23) * Math.PI, q = 2.25; s.put(roundedBox(1.25, 1.05, 2.9, 0.28, 2), [c.rock, c.rockDark, c.rockLight][i % 3]!, { at: [Math.cos(a) * q, 0.2 + Math.sin(a) * q * 0.94, r(-0.25, 0.1)], rotate: [r(-0.1, 0.1), 0, a] }); }
  s.put(cylinder(1.85, 2.3, 0.05, 22), 0x2b2733, { at: [0, 0.1, -0.1], rotate: [QUARTER, 0, 0] });
  for (const [x, y, z] of [[-1.5, 2.6, 0.7], [0, 2.95, 0.5], [1.4, 2.6, 0.6]] as const) s.put(roundedBox(1.3, 0.3, 1.2, 0.12), c.leafDark, { at: [x, y, z] }).put(knob(0.14, 0.1, 0.03, 8), c.leafDark, { at: [x, y + 0.2, z] });
  for (const k of [-1, 1]) s.put(sphere(0.13, 9), 0xffe14a, { at: [k * 0.28, 0.95, 1.1] }).put(sphere(0.06, 7), c.ink, { at: [k * 0.27, 0.95, 1.21] });
}
const hollow = (s: Sculpt) => { s.put(cylinder(0.85, 3, 0.08, 18), c.trunk, { at: [0, 0.82, 0], rotate: [0, 0, QUARTER] }); for (const k of [-1, 1]) s.put(cylinder(0.72, 0.1, 0.02, 18), c.cutWood, { at: [k * 1.48, 0.82, 0], rotate: [0, 0, QUARTER] }).put(cylinder(0.56, 0.1, 0.02, 18), 0x3b2318, { at: [k * 1.51, 0.82, 0], rotate: [0, 0, QUARTER] }); for (const x of [-0.8, 0.1, 0.9]) s.put(roundedBox(0.7, 0.2, 0.9, 0.09), c.leafDark, { at: [x, 1.66, 0] }); };
/** A tall jungle tree with hanging vines. */
const jungle = (s: Sculpt) => {
  for (let i = 0; i < 5; i++) s.put(cylinder(0.42 - i * 0.03, 0.78, 0.06, 11, 0.5 - i * 0.03), i % 2 ? c.trunk : c.trunkDark, { at: [0, 0.4 + i * 0.76, 0] });
  for (const [x, y, z, r] of [[0, 4.3, 0, 1.6], [0.9, 3.8, 0.5, 1.05], [-0.95, 3.9, 0.3, 1.1], [0.1, 3.8, -0.9, 1.1], [0, 4.95, 0, 1.05]] as const) { s.put(cylinder(r, 0.6, 0.1, 14), y > 4.1 ? c.palmLeaf : c.hedge, { at: [x, y, z] }); for (let k = 0; k < 5; k++) { const a = k * 1.26; s.put(knob(0.14, 0.1, 0.03, 8), y > 4.1 ? c.palmLeaf : c.hedge, { at: [x + Math.cos(a) * r * 0.66, y + 0.35, z + Math.sin(a) * r * 0.66] }); } }
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.2, n = 3 + (i % 3) * 2; for (let k = 0; k < n; k++) s.put(sphere(0.13, 7), k % 2 ? c.leaf : c.leafDark, { at: [Math.cos(a) * 1.42, 3.6 - k * 0.24, Math.sin(a) * 1.42] }); }
};

const trail: [number, number][] = [[-5, -2], [-5, 4], [-5.5, 9], [-3, 14], [1, 17.5], [1.5, 22.5], [-3, 27], [-9, 28.3]], other: [number, number][] = [[1, 17.5], [6, 18.6], [11, 21.5], [13, 27]];

export const dino: Zone = {
  name: 'dinosaurieland',
  overview: { at: [-0.6, 15.2], distance: 41 },
  play: { at: [-3.5, 15.9], yaw: -0.24, pose: punchLeft, look: [-2.0, 15.4] },
  build(kit) {
    const a = toPath(trail), b = toPath(other);
    kit.floor([0x3f9a35, 0x49a63b, 0x3f9a35, 0x378c30], 0x2a7226, { studs: 0.5, bare: (x, z) => a(x, z) < 1.5 || b(x, z) < 1.35 || Math.hypot(x - 6.4, z - 9) < 5.9 || Math.hypot((x - 7.4) / 4.9, (z - 24.9) / 2.2) < 1.1 });
    kit.border([c.rockDark, 0x7a564c, c.hedge, c.rock, c.pine, 0x6a4a44], [0.7, 1.0, 0.6, 1.25, 0.8]);
    kit.flat((s) => { disc(s, 6.4, 9, 5.7, 5.5, 0x8d5f48, 0.02, 0.03); path(s, trail, 1.4, 0xdca267, EARTH); path(s, other, 1.25, 0xdca267, EARTH, 0.09); disc(s, 7.2, 24.9, 4.9, 2.1, 0xe8bd83, 0.104, 0.03); });
    kit.put(volcano, [6.4, 8.6]);
    kit.shine(lava, 6.4, 8.6);
    kit.shine((s) => { disc(s, 3.6, 13.9, 1.15, 0.7, LAVA, 0.115, 0.07); disc(s, 3.6, 13.9, 0.7, 0.38, LAVA_HOT, 0.12, 0.07); }, 0, 0);
    kit.put(smoke, [6.4, 8.6]);
    kit.put(longneck, [-12.2, 9.0, -0.12]);
    kit.put(skeleton, [7.6, 24.9, -0.12]);
    kit.put(nest, [-9.9, 18.6]);
    kit.put(egg(0xfff2cf, c.teal), [-10.7, 17.9, 0.2, 1, 0.1]); kit.put(egg(0xffd9e6, c.purple), [-9.2, 17.8, 0.6, 0.85, 0.1]);
    kit.put((s) => hatchling(s, c.leaf, 0xe7f2a6), [-9.7, 19.1, FRONT, 0.95, 0.12]);
    kit.put(egg(0xd9f0ff, c.orange), [-0.55, 16.9, 0.4, 1.12]);
    kit.put((s) => small(s, c.orange, 0xffdf9e, c.carRed), [-5.9, 20.9, 0.2], [4.3, 19.7, -0.9, 0.9]);
    kit.put((s) => small(s, c.purple, 0xe3cbff, c.yellow), [-0.9, 20.6, -0.3], [-7.9, 26.0, -0.2, 0.9]);
    kit.put((s) => small(s, c.teal, 0xbdf0e4, c.pink), [0.4, 11.8, -0.6, 0.85], [12.6, 21.0, -0.8]);
    kit.put(geyser, [-4.9, 24.0], [12.9, 17.0, 1, 0.9]);
    kit.put(cave, [-11.9, 24.7, -0.3]);
    kit.put(hollow, [2.6, 27.6, 0.25]);
    kit.put(arch, [-5, 2.4, 0]);
    kit.put(pillar(4), [13.9, 14.0, 0.4]); kit.put(pillar(3), [-7.9, 13.6, 1]); kit.put(pillar(2), [-1.6, 24.2, 2]);
    kit.put(jungle, [-14.4, 3.0, 0], [14.0, 4.0, 1, 1.05], [14.9, 29.3, 2, 0.95], [-14.9, 15.8, 1.2, 0.9], [0.2, 4.2, 0.7, 0.9]);
    kit.def(createPalmDef(), [-9.3, 4.2, 0.4], [14.8, 10.0, 2.4], [4.9, 21.2, 0.6], [-14.9, 29.4, 1.4], [14.9, 20.3, 2.6]);
    kit.put(fern, [-7.9, 11.3, 0], [-3.0, 7.0, 1, 1.1], [1.7, 14.0, 2], [-12.3, 20.9, 0, 0.9], [9.1, 17.0, 1], [-7.0, 15.5, 2, 0.9], [4.4, 29.7, 1], [11.6, 29.6, 2, 1.1], [-14.9, 20.9, 1, 1.1], [3.3, 24.0, 0, 0.8]);
    kit.def(createRockDef('big'), [0.3, 8.0, 0.5], [9.9, 14.4, 1.4]);
    kit.def(createRockDef('small'), [3.9, 15.6, 0.5], [-7.0, 7.0, 1.4], [10.0, 28.4, 0.3]);
    kit.def(createBushDef(), [-1.9, 10.3, 0.5], [7.9, 20.9, 1]);
    kit.impact(-1.5, 1.15, 16.6);
    kit.outside(jungle, createPalmDef().whole);
  },
};
