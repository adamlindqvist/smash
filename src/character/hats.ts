import * as THREE from 'three';
import { palette as c } from '../config/palette';
import { HAT_NAMES, type HatName } from '../config/savings';
import { coarsely, cylinder, decal, ellipse, extrude, lathe, lock, roundedBox, Sculpt, slab, sphere } from '../render/geometry';

/*
 * All hats are modelled around his head, and wide enough for his hair: that reaches 0.72 to either side, 0.85 backwards and up to 1.05.
 * He is seen from above, so nothing may stick out far in front, or his eyes disappear under it.
 */

const SIDES = [-1, 1] as const;
/** A dome over all of his hair. */
const DOME = [[0.77, 0], [0.78, 0.05], [0.76, 0.22], [0.67, 0.38], [0.5, 0.51], [0.26, 0.59], [0, 0.61]] as const;
const ON_HAIR = { at: [0, 0.8, -0.14], scale: [1, 1, 0.98] } as const;

/** A fireman's helmet: a high dome with a comb over it, a brim that is longest at the back, and a golden badge. */
function fire(s: Sculpt): void {
  s.put(lathe(DOME, 24), c.helmet, ON_HAIR);
  // Short in front: he is seen from above, and his eyes must not disappear under it.
  s.put(lathe([[0, 0], [0.94, 0], [0.98, 0.035], [0.95, 0.075], [0.76, 0.11], [0, 0.11]], 28), c.helmetDark, { at: [0, 0.76, -0.3], scale: [0.95, 1, 1.04] });
  const comb = new THREE.Shape().moveTo(-0.66, 0).quadraticCurveTo(-0.58, 0.66, 0, 0.7).quadraticCurveTo(0.58, 0.66, 0.66, 0).closePath();
  s.put(extrude(comb, 0.15, 0.03, 8), c.helmetDark, { at: [0, 0.82, -0.14], rotate: [0, Math.PI / 2, 0] });
  const badge = new THREE.Shape().moveTo(-0.19, 0.18).quadraticCurveTo(0, 0.28, 0.19, 0.18).lineTo(0.18, -0.03).quadraticCurveTo(0.13, -0.16, 0, -0.22).quadraticCurveTo(-0.13, -0.16, -0.18, -0.03).closePath();
  s.group({ at: [0, 1.12, 0.57], rotate: [-0.35, 0, 0] }, () => {
    s.put(extrude(badge, 0.1, 0.03, 6), c.coin);
    const flame = new THREE.Shape().moveTo(0.01, 0.2).quadraticCurveTo(0.03, 0.1, 0.1, 0.03).quadraticCurveTo(0.15, -0.12, 0, -0.15).quadraticCurveTo(-0.15, -0.12, -0.1, 0.03).quadraticCurveTo(-0.07, 0.05, -0.05, 0.08).quadraticCurveTo(-0.03, 0.16, 0.01, 0.2);
    s.put(extrude(flame, 0.05, 0.015, 5), c.helmet, { at: [0, 0.01, 0.055] });
  });
  for (const k of [-1, 1]) s.put(cylinder(0.07, 0.05, 0.015, 10), c.coin, { at: [k * 0.78, 0.95, -0.05], rotate: [0, 0, Math.PI / 2] });
}

/** Where the blades of the propeller turn. */
const HUB = [0, 1.62, -0.14] as const;
/** The same, seen from the joint of his hair. */
export const BLADES_AT = [0, HUB[1] - 0.74, HUB[2] + 0.1] as const;
function blades(s: Sculpt): void {
  for (const [turn, color] of [[0, c.carRed], [Math.PI, c.yellow]] as const) s.group({ rotate: [0, turn, 0] }, () => s.put(slab(0.72, 0.24, 0.05, 0.11, 0.02), color, { at: [0.42, 0, 0], rotate: [0.35, 0, 0] }));
  s.put(sphere(0.1, 10), c.white, { at: [0, 0.02, 0] });
}

/** A cap in six colours, with a small peak. */
function propeller(s: Sculpt): void {
  const colors = [c.carRed, c.yellow, c.blue, c.leafDark, c.orange, c.purple], wedge = (Math.PI * 2) / colors.length, points = DOME.map(([x, y]) => new THREE.Vector2(x, y));
  colors.forEach((color, i) => { const g = new THREE.LatheGeometry(points, 5, i * wedge, wedge); g.userData = { shadow: null }; s.put(g, color, ON_HAIR); });
  s.put(cylinder(0.8, 0.11, 0.04, 26), c.white, { at: [0, 0.8, -0.14], scale: [1, 1, 0.98] });
  s.put(slab(0.8, 0.34, 0.08, 0.16, 0.03), c.blue, { at: [0, 0.83, 0.58], rotate: [-0.1, 0, 0] });
  s.put(cylinder(0.05, 0.24, 0.01, 8), c.metal, { at: [0, 1.5, -0.14] });
}

/** Black, turned up in front and behind, with golden edges and a friendly skull. */
function pirate(s: Sculpt): void {
  s.put(lathe(DOME, 22), c.pirate, ON_HAIR);
  const side = (wide: number, high: number) => new THREE.Shape().moveTo(-wide, 0.1).quadraticCurveTo(-wide * 0.62, 0.22, -wide * 0.42, high * 0.82).quadraticCurveTo(0, high * 1.2, wide * 0.42, high * 0.82).quadraticCurveTo(wide * 0.62, 0.22, wide, 0.1).quadraticCurveTo(wide * 0.7, -0.12, 0, -0.12).quadraticCurveTo(-wide * 0.7, -0.12, -wide, 0.1);
  for (const [z, lean] of [[0.58, -0.2], [-0.84, 0.2]] as const) s.group({ at: [0, 0.86, z], rotate: [lean, 0, 0] }, () => {
    s.put(extrude(side(1.16, 0.74), 0.09, 0.03, 8), c.coin, { at: [0, 0, 0] });
    s.put(extrude(side(1.06, 0.66), 0.09, 0.03, 8), c.pirate, { at: [0, 0.012, z > 0 ? 0.035 : -0.035] });
  });
  s.group({ at: [0, 1.16, 0.6], rotate: [-0.2, 0, 0] }, () => {
    for (const k of SIDES) {
      s.put(roundedBox(0.66, 0.08, 0.05, 0.02), c.white, { at: [0, -0.06, 0.02], rotate: [0, 0, k * 0.42] });
      for (const end of SIDES) s.put(sphere(0.06, 6), c.white, { at: [end * 0.31, -0.06 + k * end * 0.13, 0.03] });
    }
    s.put(sphere(0.2, 14), c.white, { at: [0, 0.07, 0.02], scale: [1, 0.92, 0.5] }).put(roundedBox(0.2, 0.15, 0.13, 0.04), c.white, { at: [0, -0.1, 0.045] });
    for (const k of SIDES) s.put(decal(ellipse(0.052, 0.062), 8), c.ink, { at: [k * 0.082, 0.06, 0.128] });
  });
}

/** It rests on top of his hair, which shows inside and around it. */
function crown(s: Sculpt): void {
  const POINTS = 6, r = 0.64, rim: [number, number][] = [[r - 0.06, 0], [r, 0], [r + 0.02, 0.24], [r - 0.04, 0.24]];
  s.group({ at: [0, 0.9, -0.1] }, () => {
    s.put(lathe([...rim, rim[0]!], 28), c.coin);
    s.put(lathe([[r - 0.02, -0.03], [r + 0.06, -0.03], [r + 0.06, 0.07], [r - 0.02, 0.07], [r - 0.02, -0.03]], 28), c.coinEdge);
    const point = new THREE.Shape().moveTo(-0.3, 0).lineTo(0.3, 0).lineTo(0, 0.44).closePath(), gems = [c.carRed, c.blue, c.leafDark];
    for (let i = 0; i < POINTS; i++) {
      const a = (i / POINTS) * Math.PI * 2;
      s.group({ rotate: [0, a, 0] }, () => {
        s.put(extrude(point, 0.07, 0.025, 1), c.coin, { at: [0, 0.2, r - 0.03], rotate: [0.1, 0, 0] });
        s.put(sphere(0.085, 10), c.coinLight, { at: [0, 0.68, r + 0.02] });
        s.put(sphere(0.095, 10), gems[i % 3]!, { at: [0, 0.2, r + 0.02], scale: [1, 1.15, 0.6] });
      });
    }
  });
}

/** Tall, white and puffy. */
function chef(s: Sculpt): void {
  s.put(cylinder(0.82, 0.52, 0.05, 26, 0.82), c.white, { at: [0, 0.95, -0.12] });
  const puffs = 7;
  for (let i = 0; i < puffs; i++) { const a = (i / puffs) * Math.PI * 2; s.put(sphere(0.43, 12), c.chefShade, { at: [Math.sin(a) * 0.56, 1.42, -0.14 + Math.cos(a) * 0.56], scale: [1, 0.88, 1] }); }
  s.put(sphere(0.72, 18), c.white, { at: [0, 1.56, -0.14], scale: [1, 0.6, 1] });
}

/** Steel and leather, with two big horns. */
function viking(s: Sculpt): void {
  s.put(lathe(DOME, 24), c.metal, ON_HAIR);
  s.put(cylinder(0.83, 0.2, 0.05, 26), c.trunk, { at: [0, 0.84, -0.14], scale: [1, 1, 0.98] });
  for (const turn of [0, Math.PI / 2]) s.put(new THREE.TorusGeometry(0.62, 0.07, 6, 16, Math.PI), c.trunk, { at: [0, 0.8, -0.14], rotate: [0, turn, 0], scale: [1.2, 1.01, 1.2] });
  for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2; s.put(sphere(0.055, 7), c.coin, { at: [Math.sin(a) * 0.84, 0.85, -0.14 + Math.cos(a) * 0.82] }); }
  for (const k of SIDES) {
    s.put(cylinder(0.24, 0.13, 0.04, 14), c.trunkDark, { at: [k * 0.8, 1.02, -0.14], rotate: [0, 0, k * -1.2] });
    s.put(lock([[k * 0.78, 1.02, -0.14], [k * 1.02, 1.1, -0.13], [k * 1.2, 1.3, -0.1], [k * 1.22, 1.56, -0.06], [k * 1.12, 1.8, -0.02]], 0.2, (t) => 1 - 0.9 * t ** 1.4, 9, 10), c.cream);
  }
}

const builders: Record<HatName, (s: Sculpt) => void> = { fire, propeller, pirate, crown, chef, viking };

const build = (fill: (s: Sculpt) => void) => { const s = new Sculpt(); s.group({ at: [0, -0.74, 0.1] }, () => fill(s)); return s.build(); };
/** Modelled around his head, but with its origin in the joint of his hair, which it swings with. Without its propeller if that is to turn by itself. */
export function createHat(name: HatName, { bare = false } = {}): THREE.BufferGeometry {
  return build((s) => { builders[name](s); if (name === 'propeller' && !bare) s.group({ at: HUB }, () => blades(s)); });
}
/** Only the propeller, with its origin in the middle. */
export function createBlades(): THREE.BufferGeometry { const s = new Sculpt(); blades(s); return s.build(); }

/** Every shape that hats need on a head. */
export interface HatShapes {
  hats: Record<HatName, THREE.BufferGeometry>;
  /** The cap without its propeller, which turns by itself when it is on his head. */
  bare: THREE.BufferGeometry;
  blades: THREE.BufferGeometry;
  all: readonly THREE.BufferGeometry[];
}
function makeShapes(): HatShapes {
  const hats = Object.fromEntries(HAT_NAMES.map((name) => [name, createHat(name)])) as Record<HatName, THREE.BufferGeometry>, bare = createHat('propeller', { bare: true }), blades = createBlades();
  return { hats, bare, blades, all: [...Object.values(hats), bare, blades] };
}
const made: { full?: HatShapes; simple?: HatShapes } = {};
/** Made once and shared. The simple ones have fewer facets, like the friends who wear them. */
export const hatShapes = (simple = false): HatShapes => (simple ? (made.simple ??= coarsely(makeShapes)) : (made.full ??= makeShapes()));
