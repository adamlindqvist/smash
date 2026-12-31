import * as THREE from 'three';
import { palette as c } from '../../config/palette';
import { block, cylinder, knob, type Sculpt, sphere } from '../../render/geometry';
import { assemble, measured, type PartSpec } from '../assemble';
import type { DestructibleDef } from '../types';

interface Colors { wall: number; trim: number; door: number; awning: number }
type RoofKind = 'tank' | 'pad' | 'garden' | 'fans';
interface Style extends Colors { /** Brick walls with windows in them, or nothing but glass. */ glazed?: boolean; roof: RoofKind }

const STYLES = {
  orange: { wall: 0xe8703a, trim: 0xfff0d8, door: c.blue, awning: c.teal, roof: 'tank' },
  sky: { wall: 0x2f6fb5, trim: 0xeaf4fb, door: 0x2b4a78, awning: c.yellow, roof: 'pad', glazed: true },
  cream: { wall: 0xf2d9a4, trim: 0xb5533a, door: 0x8d3b2a, awning: c.carRed, roof: 'garden' },
  red: { wall: 0xb8423a, trim: 0xf6e3c4, door: 0x2e7d5b, awning: 0x2e9a63, roof: 'fans' },
  mint: { wall: 0x2a8f86, trim: 0xf4fbf6, door: 0x1f5f62, awning: c.orange, roof: 'fans', glazed: true },
} as const satisfies Record<string, Style>;
export type TowerStyle = keyof typeof STYLES;

/** Faces +z. Doors and windows are as large as those of the houses in town, so that one can tell how big it is. */
const W = 3.9, D = 3.3, T = 0.3, STREET = 1.75, UPPER = 1.2, COURSE = 0.2375;
/** How high every storey is, from the street up. */
const STOREYS = [STREET, UPPER, UPPER] as const, floorOf = (n: number) => STOREYS.slice(0, n).reduce((a, b) => a + b, 0), TOP = floorOf(STOREYS.length);
export const TOWER_SIZE = { x: W + 0.1, y: TOP + 0.8, z: D + 0.1 };
/** For flat details whose shadow would not be missed. */
const shadowless = <T extends THREE.BufferGeometry>(g: T): T => { g.userData = { shadow: null }; return g; };
const LIT = 0xffe08a, SIDES = [-1, 1] as const, UP: [number, number, number] = [-Math.PI / 2, 0, 0];

/** A piece of wall facing +z, with its foot at 0 and brick courses drawn as fine lines, like those of the houses. */
function masonry(s: Sculpt, color: number, width: number, height: number): void {
  s.put(block(width - 0.012, height - 0.008, T, 0.03), color, { at: [0, height / 2, 0] });
  const seam = new THREE.Color(color).multiplyScalar(0.78).getHex(), z = T / 2 + 0.003;
  const course = new THREE.PlaneGeometry(width - 0.06, 0.014), joint = new THREE.PlaneGeometry(0.014, COURSE);
  for (let i = 1; i * COURSE < height - 0.05; i++) {
    s.put(course, seam, { at: [0, i * COURSE, z] });
    for (let x = -width / 2 + (i % 2 ? 0.43 : 0.86); x < width / 2 - 0.1; x += 0.86) s.put(joint, seam, { at: [x, (i - 0.5) * COURSE, z] });
  }
}

/** The same window as in the houses: a white frame around four panes. */
function pane(s: Sculpt, x: number, y: number, color: number, width = 0.9, height = 0.92): void {
  const w = width / 2 - 0.13, h = height / 2 - 0.13, glass = new THREE.PlaneGeometry(w, h);
  s.put(block(width, height, 0.16, 0.035), c.white, { at: [x, y, T / 2] });
  for (const a of SIDES) for (const b of SIDES) s.put(glass, color, { at: [x + a * (w / 2 + 0.035), y + b * (h / 2 + 0.035), T / 2 + 0.084] });
}

/** Windows side by side, with a ledge along the top. `seed` decides where somebody is at home; below zero they are only painted on. */
function facade(s: Sculpt, { wall, trim, glazed }: Style, width: number, height: number, columns: number, seed: number): void {
  const pitch = width / columns, face = T / 2 + 0.006;
  if (glazed) s.put(block(width - 0.012, height - 0.008, T, 0.03), wall, { at: [0, height / 2, 0] });
  else masonry(s, wall, width, height);
  for (let i = 0; i < columns; i++) {
    const x = (i - (columns - 1) / 2) * pitch, y = height / 2 - 0.06, home = (i * 5 + seed * 7) % 4 === 0;
    if (glazed) {
      // The sky is reflected a little differently in every pane.
      const w = pitch / 2 - 0.07, h = height - 0.28, glass = new THREE.PlaneGeometry(w, h);
      for (const k of SIDES) s.put(glass, home ? LIT : [c.window, 0x7fcbe8, 0x6bbfe0][(i * 2 + seed + k + 7) % 3]!, { at: [x + k * (w / 2 + 0.03), y, face] });
    } else if (seed >= 0) pane(s, x, y, home ? LIT : c.window);
    else s.put(new THREE.PlaneGeometry(0.9, 0.92), c.white, { at: [x, y, face] }).put(new THREE.PlaneGeometry(0.72, 0.74), c.window, { at: [x, y, face + 0.006] });
  }
  s.put(block(width + 0.04, 0.12, 0.14, 0.03), trim, { at: [0, height - 0.07, T / 2 + 0.03] });
}

/** The way in from the street: a wide door, shop windows and a striped awning. */
function entrance(s: Sculpt, { wall, trim, door, awning }: Colors, width = W): void {
  masonry(s, wall, width, STREET);
  for (const x of SIDES) pane(s, x * (width / 2 - 0.65), 0.78, LIT, 0.98, 1.0);
  s.put(block(1.24, 1.42, 0.2, 0.04), trim, { at: [0, 0.71, T / 2] });
  for (const side of SIDES) {
    s.put(block(0.5, 1.3, 0.1, 0.025), door, { at: [side * 0.265, 0.66, T / 2 + 0.09] }).put(new THREE.PlaneGeometry(0.3, 0.6), c.window, { at: [side * 0.265, 0.86, T / 2 + 0.145] });
    s.put(sphere(0.07, 6), c.yellow, { at: [side * 0.09, 0.6, T / 2 + 0.17] });
  }
  const stripes = 9, w = (width - 0.1) / stripes, flap = block(w - 0.008, 0.09, 0.72, 0.03);
  for (let i = 0; i < stripes; i++) s.put(flap, i % 2 ? c.white : awning, { at: [(i - (stripes - 1) / 2) * w, 1.5, T / 2 + 0.28], rotate: [0.42, 0, 0] });
}

/** Four walls that stand on `y`, each described as if it faced +z. */
function walls(name: string, y: number, build: Record<'front' | 'back' | 'left' | 'right', (s: Sculpt) => void>): PartSpec[] {
  const front = D / 2 - T / 2, side = W / 2 - T / 2;
  const wall = (which: keyof typeof build, at: [number, number, number], yaw: number) => measured(name + which, (s) => { s.group({ at, rotate: [0, yaw, 0] }, () => build[which](s)); });
  return [wall('front', [0, y, front], 0), wall('back', [0, y, -front], Math.PI), wall('left', [-side, y, 0], -Math.PI / 2), wall('right', [side, y, 0], Math.PI / 2)];
}

/** One storey. The camera never sees them from below, so there is no floor. */
function storey(style: Style, n: number): PartSpec[] {
  const height = STOREYS[n]!, wing = (seed: number) => (s: Sculpt) => facade(s, style, D - 2 * T, height, 2, seed);
  return walls(`storey${n}`, floorOf(n), {
    front: (s) => { if (n === 0) entrance(s, style); else facade(s, style, W, height, 3, n); },
    back: (s) => facade(s, style, W, height, 3, -1), // only ever seen in flight
    left: wing(n * 2), right: wing(n * 2 + 2),
  });
}

/** A flat roof with a low edge. */
function deck(s: Sculpt, wall: number, trim: number, top: number): void {
  s.put(block(W + 0.24, 0.16, D + 0.24, 0.05), trim, { at: [0, top + 0.08, 0] });
  for (const k of SIDES) s.put(block(W + 0.14, 0.2, 0.22, 0.04), wall, { at: [0, top + 0.24, k * (D / 2 - 0.05)] }).put(block(0.22, 0.2, D - 0.32, 0.04), wall, { at: [k * (W / 2 - 0.05), top + 0.24, 0] });
}

const ROOFS: Record<RoofKind, (y: number, style: Style) => PartSpec[]> = {
  // The stairs, and a water tank, as on every roof in a really big city.
  tank: (y, { wall, trim }) => [
    measured('roofHouse', (s) => { s.put(block(1.5, 0.62, 1.1, 0.05), wall, { at: [-0.8, y + 0.31, -0.6] }).put(block(1.66, 0.12, 1.26, 0.03), trim, { at: [-0.8, y + 0.66, -0.6] }); }),
    measured('roofTank', (s) => {
      s.put(cylinder(0.5, 0.5, 0.04, 14), c.plankDark, { at: [0.95, y + 0.27, -0.6] }).put(cylinder(0.515, 0.07, 0.01, 14), c.metalDark, { at: [0.95, y + 0.3, -0.6] });
      s.put(cylinder(0.06, 0.26, 0.01, 14, 0.58), c.metalDark, { at: [0.95, y + 0.64, -0.6] });
    }),
  ],
  // For helicopters.
  pad: (y) => [measured('roofPad', (s) => {
    s.put(cylinder(1.3, 0.3, 0.04, 20), c.metalDark, { at: [0, y + 0.15, 0] });
    s.put(shadowless(new THREE.RingGeometry(0.95, 1.12, 24)), c.yellow, { at: [0, y + 0.305, 0], rotate: UP });
    for (const [x, w, h] of [[-0.3, 0.18, 0.95], [0.3, 0.18, 0.95], [0, 0.5, 0.18]] as const) s.put(new THREE.PlaneGeometry(w, h), c.white, { at: [x, y + 0.306, 0], rotate: UP });
  })],
  garden: (y) => [
    measured('roofLawn', (s) => {
      s.put(block(W - 0.5, 0.14, D - 0.5, 0.03), c.lawn, { at: [0, y + 0.07, 0] });
      const stud = knob(0.13, 0.1, 0.03, 7);
      for (let i = 0; i < 6; i++) s.put(stud, c.lawn, { at: [-1.4 + i * 0.56, y + 0.18, 1.0] });
    }),
    ...[[-1.05, -0.5, 0.42, c.leafDark], [0.1, -0.75, 0.36, c.leaf], [1.15, -0.35, 0.44, c.leafDark]].map(([x, z, r, color], i) =>
      measured(`roofBush${i}`, (s) => { s.put(cylinder(r!, 0.34, 0.06, 9), color!, { at: [x!, y + 0.3, z!] }).put(cylinder(r! * 0.65, 0.26, 0.06, 8), color!, { at: [x!, y + 0.58, z!] }); })),
  ],
  fans: (y, { trim }) => [[-0.95, -0.55, 1.2], [0.85, -0.35, 1.35]].map(([x, z, w], i) => measured(`roofFan${i}`, (s) => {
    s.put(block(w!, 0.55, 1.1, 0.05), i ? c.metal : trim, { at: [x!, y + 0.28, z!] }).put(cylinder(0.4, 0.1, 0.02, 14), c.metalDark, { at: [x!, y + 0.6, z!] });
    for (const a of [0.3, 0.3 + Math.PI / 2]) s.put(new THREE.PlaneGeometry(0.66, 0.13), c.metalLight, { at: [x!, y + 0.655, z!], rotate: [-Math.PI / 2, 0, a] });
  })),
};

/**
 * A skyscraper as Buster would build one. Every blow knocks out the storey at the bottom and all the rest comes down
 * on the street, until there is only a roof lying there.
 */
export function createTowerDef(which: TowerStyle = 'orange'): DestructibleDef {
  const style: Style = STYLES[which], { wall, trim } = style, storeys = STOREYS.map((_, n) => storey(style, n));
  return {
    kind: 'tower', ...assemble([...storeys.flat(), measured('roofDeck', (s) => deck(s, wall, trim, TOP)), ...ROOFS[style.roof](TOP + 0.16, style)]),
    size: TOWER_SIZE,
    hitHeight: 1.05,
    bits: [wall, trim, c.window, wall],
    stages: [
      ...storeys.map((parts, n) => ({ release: parts.map((p) => p.name), launch: { forward: 0.6, up: 5, spread: 4.2, spin: 5 }, bricks: 4, sink: STOREYS[n]! })),
      { release: 'all', launch: { forward: 1.8, up: 7, spread: 3.2, spin: 6 }, bricks: 4 },
    ],
    toughness: 11,
    fragmentLifetime: 3.6, rebuildDelay: 9, rebuildTime: 1.6,
  };
}

/** What a shop sells, on a sign that can be understood by somebody who cannot read. */
export type Ware = 'donut' | 'pizza' | 'burger';
const WARES: Record<Ware, Colors & { sign: (s: Sculpt) => void }> = {
  donut: {
    wall: 0xf59ac4, trim: c.white, door: c.purple, awning: 0xe0559a,
    sign(s) {
      const ring = (r: number, tube: number) => shadowless(new THREE.TorusGeometry(r, tube, 7, 16));
      s.put(ring(0.27, 0.15), c.sandDark).put(ring(0.27, 0.13), 0xff6fb0, { at: [0, 0, 0.05] });
      for (let i = 0; i < 9; i++) { const a = i * 0.7; s.put(new THREE.PlaneGeometry(0.1, 0.035), [c.yellow, c.white, c.blue][i % 3]!, { at: [Math.cos(a) * 0.27, Math.sin(a) * 0.27, 0.186], rotate: [0, 0, a * 2.3] }); }
    },
  },
  pizza: {
    wall: 0x3f9b57, trim: 0xfff0d8, door: c.carRed, awning: c.carRed,
    sign(s) {
      const slice = (k: number) => new THREE.Shape([[-0.42 * k, 0.24 * k], [0.42 * k, 0.24 * k], [0, -0.42 * k]].map(([x, y]) => new THREE.Vector2(x, y)));
      s.put(new THREE.ShapeGeometry(slice(1)), 0xffc23c, { at: [0, 0, 0.07] }).put(block(0.95, 0.16, 0.16, 0.05), c.sandDark, { at: [0, 0.3, 0.05] });
      for (const [x, y] of [[-0.17, 0.12], [0.16, 0.1], [0, -0.12]] as const) s.put(shadowless(new THREE.CircleGeometry(0.085, 9)), c.carRed, { at: [x, y, 0.075] });
    },
  },
  burger: {
    wall: 0xffc21a, trim: 0xfff4d6, door: 0x7a3b20, awning: c.orange,
    sign(s) {
      s.put(cylinder(0.3, 0.24, 0.09, 12, 0.42), 0xe09a3e, { at: [0, 0.2, 0.02], scale: [1, 1, 0.45] });
      for (const [y, w, color] of [[0.04, 0.96, 0x58b030], [-0.05, 0.88, c.trunkDark], [-0.21, 0.82, 0xe09a3e]] as const) s.put(block(w, y < -0.1 ? 0.17 : 0.09, 0.3, 0.035), color, { at: [0, y, 0.02] });
    },
  },
};
/** So low that a trampoline throws him up on the roof, and flat enough to stand on. */
const SIGN = 0.72, SHOP = STREET + SIGN + 0.16;

/** A low shop. Its roof is for bouncing up on, for taking the coins there, and for smashing down through. */
export function createShopDef(ware: Ware): DestructibleDef {
  const { sign, ...colors } = WARES[ware], { wall, trim, awning } = colors, band = (width: number) => (s: Sculpt) => { s.put(block(width - 0.012, SIGN - 0.008, T, 0.03), wall, { at: [0, SIGN / 2, 0] }); };
  const wing = (s: Sculpt) => { masonry(s, wall, D - 2 * T, STREET); for (const k of SIDES) pane(s, k * 0.66, 0.92, c.window); };
  const street = walls('street', 0, { front: (s) => entrance(s, colors), back: (s) => masonry(s, wall, W, STREET), left: wing, right: wing });
  const upper = walls('upper', STREET, {
    front: (s) => {
      band(W)(s);
      s.put(block(W - 0.3, SIGN - 0.12, 0.1, 0.03), trim, { at: [0, SIGN / 2, T / 2 + 0.02] });
      for (const k of SIDES) s.group({ at: [k * 1.15, SIGN / 2, T / 2 + 0.1], scale: 0.55 }, () => sign(s));
      s.group({ at: [0, SIGN / 2 + 0.06, T / 2 + 0.14], scale: 1.05 }, () => sign(s));
    },
    back: band(W), left: band(D - 2 * T), right: band(D - 2 * T),
  });
  const roof = measured('roof', (s) => {
    s.put(block(W + 0.24, 0.16, D + 0.24, 0.05), trim, { at: [0, SHOP - 0.08, 0] });
    const stud = knob(0.13, 0.08, 0.03, 7);
    for (let i = 0; i < 6; i++) for (const k of SIDES) s.put(stud, awning, { at: [-1.6 + i * 0.64, SHOP + 0.03, k * (D / 2 - 0.12)] });
  });
  return {
    kind: 'shop', ...assemble([...street, ...upper, roof]),
    size: { x: W + 0.1, y: SHOP, z: D + 0.1 },
    hitHeight: 1.05,
    bits: [wall, trim, awning, wall],
    stages: [
      { release: street.map((p) => p.name), launch: { forward: 0.6, up: 5, spread: 4.2, spin: 5 }, bricks: 4, sink: STREET },
      { release: 'all', launch: { forward: 1.4, up: 6.4, spread: 3.6, spin: 6 }, bricks: 4 },
    ],
    treasure: [[-1.2, -0.5], [-0.4, 0.5], [0.4, -0.5], [1.2, 0.5]].map(([x, z]) => ({ x: x!, z: z! })),
    toughness: 11,
    fragmentLifetime: 3.6, rebuildDelay: 8, rebuildTime: 1.3,
  };
}
