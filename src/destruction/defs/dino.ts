import * as THREE from 'three';
import { palette as c } from '../../config/palette';
import { APART, block, cylinder, knob, lathe, lock, nub, roundedBox, sphere, type Sculpt, withShadow } from '../../render/geometry';
import { assemble, measured, type PartSpec } from '../assemble';
import type { DestructibleDef, StageDef, TerraceDef } from '../types';

const TAU = Math.PI * 2, QUARTER = Math.PI / 2;
const bead = (r: number) => withShadow(sphere(r, 6), null);
/** Makes what is made of lava brighter than any sunlit brick. */
function glow(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const color = g.attributes.color as THREE.BufferAttribute;
  for (let i = 0; i < color.count; i++) if (color.getX(i) > 0.45 && color.getZ(i) < color.getX(i) * 0.12) color.setXYZ(i, color.getX(i) * 1.5, color.getY(i) * 1.4, color.getZ(i));
  return g;
}
const BASALT = [c.basalt, c.basaltDark, c.basaltLight] as const, SANDSTONE = [c.sandDark, c.earthDark, c.sandstone] as const;

/** Terraces of the volcano: how many, how high each is, and how far out they reach at the bottom and at the top. */
const TERRACES = 7, STEP = 0.66, FOOT = 3.55, MOUTH = 1.3;
const reach = (i: number) => FOOT - (FOOT - MOUTH) * Math.pow(i / (TERRACES - 1), 0.78);
/** Between a circle and a square, so that it is round to look at and yet fills the box that stops Buster. */
const swell = (a: number) => (Math.cos(a) ** 4 + Math.sin(a) ** 4) ** -0.25;
/** Which way the side of it faces there. */
const facing = (a: number) => Math.atan2(Math.sin(a) ** 3, Math.cos(a) ** 3);
/** The terraces that come loose together, from below, and into how many pieces they fall. */
const TIERS = [[0, 2, 8], [2, 4, 6], [4, 6, 4], [6, 7, 2]] as const;
/** Streams of lava, mostly on the side that the camera sees: which way, down to which terrace, and how wide. */
const STREAMS = [[2.05, 0, 0.95], [0.95, 3, 0.66], [3.25, 4, 0.58]] as const;
/** How high its top is after every blow. */
export const volcanoTops: readonly number[] = [7, 6, 4, 2].map((n) => n * STEP);

/** What he climbs on: every terrace, seen from above, for as many blows as it takes to get down to it. */
const climb = TIERS.flatMap(([from, to], tier) => Array.from({ length: to - from }, (_, k): TerraceDef => ({
  top: (from + k + 1) * STEP, blows: TIERS.length - tier,
  outline: Array.from({ length: 24 }, (_, n) => { const a = (n / 24) * TAU, r = reach(from + k) * swell(a) + 0.04; return { x: Math.cos(a) * r, z: Math.sin(a) * r }; }),
})));

/** Evenly spaced stones around one terrace. */
function stones(i: number): { a: number; length: number }[] {
  const fine = 240, r = reach(i), point = (k: number) => { const a = (k / fine) * TAU; return [Math.cos(a) * swell(a) * r, Math.sin(a) * swell(a) * r] as const; };
  const along = [0];
  for (let k = 1; k <= fine; k++) { const [x, z] = point(k), [px, pz] = point(k - 1); along.push(along[k - 1]! + Math.hypot(x - px, z - pz)); }
  const total = along[fine]!, count = Math.round(total / 1.06);
  return Array.from({ length: count }, (_, k) => ({ a: (along.findIndex((d) => d >= ((k + (i % 2) * 0.5) / count) * total) / fine) * TAU, length: total / count }));
}

/** A volcano in terraces. Every blow takes its top off, and there is always more lava inside. */
export function createVolcanoDef(): DestructibleDef {
  const parts: PartSpec[] = [], within = (a: number, piece: number, pieces: number) => Math.floor((((a % TAU) + TAU) % TAU) / TAU * pieces) === piece;
  TIERS.forEach(([from, to, pieces], tier) => {
    for (let piece = 0; piece < pieces; piece++) parts.push(measured(`tier${tier}${piece}`, (s) => {
      for (let i = from; i < to; i++) {
        const r = reach(i), y = STEP * (i + 0.5);
        stones(i).forEach(({ a, length }, k) => {
          if (!within(a, piece, pieces)) return;
          const out = r * swell(a) - 0.36, turn = facing(a), shade = (k * 7 + i * 5) % 3, color = BASALT[shade]!; // their inner ends overlap
          s.put(block(length + 0.04, STEP - 0.02, 0.8, 0.07), color, { at: [Math.cos(a) * out, y - shade * APART, Math.sin(a) * out], rotate: [0, QUARTER - turn, 0] });
          if ((k + i) % 3 === 0) s.put(knob(0.14, 0.1, 0.03, 7), color, { at: [Math.cos(a) * (out + 0.16), y + STEP / 2 + 0.04, Math.sin(a) * (out + 0.16)] });
        });
        for (const [dir, last, width] of STREAMS) {
          const a = dir + Math.sin(i * 1.3) * 0.1;
          if (i < last || !within(a, piece, pieces)) continue;
          const out = r * swell(a) + 0.1, inner = i < TERRACES - 1 ? reach(i + 1) * swell(a) : 0.8;
          s.group({ rotate: [0, QUARTER - a, 0] }, () => {
            s.put(withShadow(roundedBox(width, STEP + 0.1, 0.26, 0.11), null), c.lava, { at: [0, y, out + 0.02] });
            s.put(withShadow(roundedBox(width + 0.06, 0.18, out - inner + 0.4, 0.08), null), i % 2 ? c.lavaHot : c.lavaMid, { at: [0, STEP * (i + 1) + 0.03, (out + inner) / 2] });
          });
        }
      }
    }));
    // What is seen in there once the tier above is gone.
    const top = Math.max(0.9, reach(to - 1) - 0.62);
    parts.push(measured(`core${tier}`, (s) => { s.put(cylinder(top, (to - from) * STEP + (tier === 3 ? 0.16 : -0.06), 0.06, 16), tier === 3 ? c.lavaHot : c.lavaMid, { at: [0, ((from + to) / 2) * STEP + (tier === 3 ? 0.06 : -0.03), 0] }); }));
  });
  const model = assemble(parts);
  const tier = (n: number, up: number): StageDef => ({ release: parts.map((p) => p.name).filter((name) => name.startsWith(`tier${n}`) || name === `core${n}`), launch: { forward: 1, up, spread: 3.4, spin: 5 }, bricks: 4 });
  return {
    kind: 'volcano', whole: glow(model.whole), parts: model.parts.map((p) => ({ ...p, geometry: glow(p.geometry) })),
    size: { x: 2 * FOOT - 0.2, y: TERRACES * STEP, z: 2 * FOOT - 0.2 }, terraces: climb,
    hitHeight: 1,
    bits: [c.lava, c.basalt, c.lavaHot, c.basaltLight],
    stages: [tier(3, 9), tier(2, 8), tier(1, 7), { release: 'all', launch: { forward: 1.6, up: 7, spread: 3.6, spin: 5 }, bricks: 4 }],
    toughness: 11,
    fragmentLifetime: 3.6, rebuildDelay: 9, rebuildTime: 1.7,
  };
}

/** The ribs and the back of something enormous, lying along its x-axis. The skull is a thing by itself. */
export function createSkeletonDef(): DestructibleDef {
  const vertebra = withShadow(sphere(0.24, 8), new THREE.BoxGeometry(0.36, 0.36, 0.36)), parts: PartSpec[] = [], height = (x: number) => 1.9 - ((x - 0.1) / 2.9) ** 2 * 0.75;
  for (let i = 0; i < 5; i++) parts.push(measured(`spine${i}`, (s) => {
    for (const k of [0, 1]) { const x = -2.5 + (i * 2 + k) * 0.55; s.put(vertebra, k ? c.bone : c.boneDark, { at: [x, height(x), 0] }).put(block(0.17, 0.44, 0.13, 0.04), c.bone, { at: [x, height(x) + 0.26, 0] }); }
  }));
  for (let i = 0; i < 5; i++) for (const side of [-1, 1]) parts.push(measured(`rib${i}${side}`, (s) => {
    const x = -1.35 + i * 0.66, w = 1.12 - Math.abs(i - 2) * 0.13;
    const bow = (rings: number, sides: number) => lock([[x, height(x) - 0.05, side * 0.12], [x + 0.05, 1.72, side * w * 0.75], [x + 0.08, 0.98, side * w], [x + 0.05, 0.05, side * w * 0.72]], 0.15, (t) => 1 - t * 0.45, rings, sides);
    s.put(withShadow(bow(8, 6), bow(4, 3)), i % 2 ? c.boneDark : c.bone);
  }));
  parts.push(measured('tail', (s) => { for (let i = 0; i < 4; i++) s.put(withShadow(sphere(0.2 - i * 0.025, 7), new THREE.BoxGeometry(0.24, 0.24, 0.24)), i % 2 ? c.bone : c.boneDark, { at: [-2.85 - i * 0.34, 0.92 - i * 0.22, Math.sin(i * 0.7) * 0.25] }); }));
  const ribs = [0, 1, 2, 3, 4].flatMap((i) => [-1, 1].map((side) => `rib${i}${side}`));
  return {
    kind: 'skeleton', ...assemble(parts),
    size: { x: 5.4, y: 1.9, z: 2.0 },
    hitHeight: 0.9,
    bits: [c.bone, c.boneDark, c.bone],
    stages: [
      { release: { nearest: 5 }, launch: { forward: 2.6, up: 5, spread: 2.2, spin: 7 } },
      { release: ribs, launch: { forward: 2.4, up: 5, spread: 2.6, spin: 7 } },
      { release: 'all', launch: { forward: 2.4, up: 6, spread: 2.8, spin: 8 } },
    ],
    toughness: 7,
    fragmentLifetime: 3.2, rebuildDelay: 8, rebuildTime: 1.2,
  };
}

/** Large enough to sit in, and it looks along +x. */
export function createSkullDef(): DestructibleDef {
  return {
    kind: 'skull',
    ...assemble([
      measured('head', (s) => {
        s.put(roundedBox(1.5, 1.1, 1.36, 0.3, 2), c.bone, { at: [-0.6, 1.12, 0] });
        for (const side of [-1, 1]) s.put(withShadow(sphere(0.25, 9), null), c.ink, { at: [-0.3, 1.34, side * 0.6], scale: [1, 1, 0.5] }).put(nub(0.5, 0.18, 0.2), c.boneDark, { at: [-0.3, 1.68, side * 0.56] });
      }),
      measured('snout', (s) => {
        s.put(roundedBox(1.5, 0.66, 1.0, 0.18, 2), c.bone, { at: [0.62, 1.0, 0] });
        for (const side of [-1, 1]) {
          s.put(bead(0.1), c.ink, { at: [1.24, 1.24, side * 0.24] });
          for (let i = 0; i < 5; i++) s.put(withShadow(cylinder(0.1, 0.28, 0.01, 6, 0.02), null), c.white, { at: [0.08 + i * 0.26, 0.58, side * 0.42] });
        }
      }),
      measured('jaw', (s) => { s.group({ at: [0.1, 0.2, 0], rotate: [0, 0, -0.06] }, () => { s.put(roundedBox(2.3, 0.3, 1.04, 0.1), c.boneDark, { at: [0.1, 0, 0] }); for (const side of [-1, 1]) for (let i = 0; i < 4; i++) s.put(withShadow(cylinder(0.02, 0.2, 0.01, 6, 0.09), null), c.white, { at: [0.3 + i * 0.26, 0.24, side * 0.38] }); }); }),
    ]),
    size: { x: 2.7, y: 1.7, z: 1.3 },
    hitHeight: 0.8,
    bits: [c.bone, c.boneDark, c.white],
    stages: [
      { release: ['jaw'], launch: { forward: 3, up: 5, spread: 1.4, spin: 6 }, lean: 0.1 },
      { release: 'all', launch: { forward: 3, up: 6, spread: 2, spin: 6 }, bricks: 2 },
    ],
    toughness: 7,
    fragmentLifetime: 3.2, rebuildDelay: 7, rebuildTime: 0.9,
  };
}

/** The outline of an egg from `low` to `high`, and back again on the inside of its shell. */
function shell(low: number, high: number): [number, number][] {
  const r = (y: number) => Math.sqrt(Math.max(0, 1 - ((y - 0.86) / (y < 0.86 ? 0.86 : 1.16)) ** 2)) * 0.82, n = Math.max(3, Math.round((high - low) / 0.2));
  const ys = Array.from({ length: n + 1 }, (_, i) => low + ((high - low) * i) / n);
  return [...ys.map((y): [number, number] => [r(y), y]), ...ys.reverse().map((y): [number, number] => [Math.max(0, r(y) - 0.09), y + (y < 0.1 ? 0.09 : y > 1.95 ? -0.09 : 0)])];
}

/** As tall as he is. The first blow cracks it, the second lets out whoever is in there, see `Herd`, who has the colour of its spots. */
export function createEggDef(ground: number, spot: number): DestructibleDef {
  const LOW = 0.72, HIGH = 1.42, sides = 14, r = (y: number) => Math.sqrt(1 - ((y - 0.86) / (y < 0.86 ? 0.86 : 1.16)) ** 2) * 0.82;
  const spots = [[1.2, 0.95, 0.2], [2.0, 1.25, 0.14], [0.45, 1.2, 0.15], [1.75, 0.42, 0.16], [2.75, 0.92, 0.18], [0.15, 0.5, 0.17], [3.5, 1.2, 0.15], [1.4, 1.7, 0.12], [2.5, 1.66, 0.11], [2.6, 0.35, 0.13], [4.4, 1.0, 0.19], [5.3, 0.9, 0.18], [5.0, 0.4, 0.15]] as const;
  const dot = (s: Sculpt, [a, y, size]: readonly [number, number, number]) => {
    const slope = Math.atan2(r(y + 0.05) - r(y - 0.05), 0.1);
    s.put(withShadow(sphere(size, 8), null), spot, { at: [Math.cos(a) * r(y) * 0.985, y, Math.sin(a) * r(y) * 0.985], quaternion: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -a, 0)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -slope))), scale: [0.28, 1, 1] });
  };
  const quarter = (q: number): PartSpec => measured(`side${q}`, (s) => {
    // Lathes begin at +z and turn towards +x.
    const turned = (profile: readonly (readonly [number, number])[], segments: number) => new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), segments, q * QUARTER, QUARTER);
    s.put(withShadow(turned(shell(LOW, HIGH), 4), turned([[r(LOW) * 0.97, LOW], [r(HIGH) * 0.97, HIGH]], 2)), ground);
    for (const d of spots) if (d[1] > LOW && d[1] < HIGH && Math.floor((((QUARTER - d[0]) % TAU + TAU) % TAU) / QUARTER) === q) dot(s, d);
  });
  return {
    kind: 'egg',
    ...assemble([
      measured('bottom', (s) => { s.put(withShadow(lathe(shell(0, LOW), sides), lathe([[0, 0.02], [0.5, 0.2], [r(LOW) * 0.97, LOW], [0, LOW]], 8)), ground); for (const d of spots) if (d[1] <= LOW) dot(s, d); }),
      ...[0, 1, 2, 3].map(quarter),
      measured('top', (s) => { s.put(withShadow(lathe(shell(HIGH, 2.02), sides), lathe([[0, HIGH], [r(HIGH) * 0.97, HIGH], [0.38, 1.82], [0, 1.98]], 8)), ground); for (const d of spots) if (d[1] >= HIGH) dot(s, d); }),
    ]),
    size: { x: 1.4, y: 1.9, z: 1.4 },
    hitHeight: 0.95,
    bits: [ground, spot, ground],
    stages: [
      { release: ['top'], launch: { forward: 1.4, up: 6.5, spread: 1, spin: 6 }, lean: 0.1 },
      { release: 'all', launch: { forward: 2, up: 4.6, spread: 2.8, spin: 7 } },
    ],
    toughness: 6,
    // Long enough for who came out of it to have a run around first.
    fragmentLifetime: 3, rebuildDelay: 22, rebuildTime: 0.9,
  };
}

/** Twigs in a ring around some eggs. He runs straight through it. */
export function createNestDef(): DestructibleDef {
  const colors = [c.trunk, c.palmTrunk, c.trunkDark, c.cutWood], twig = withShadow(cylinder(0.14, 1.1, 0.03, 6), new THREE.BoxGeometry(0.25, 1.06, 0.25)), pieces = 8;
  return {
    kind: 'nest',
    ...assemble(Array.from({ length: pieces }, (_, i) => measured(`twigs${i}`, (s) => {
      for (let k = 0; k < 5; k++) {
        const n = i * 5 + k, a = ((i + (k % 3) / 3) / pieces) * TAU, r = 2.08 + Math.sin(n * 2.7) * 0.1;
        s.group({ at: [Math.cos(a) * r, 0.14 + (k > 2 ? 0.22 : 0) - (n % 4) * APART, Math.sin(a) * r], rotate: [0, QUARTER - a + Math.sin(n * 1.9) * 0.3, 0] }, () => s.put(twig, colors[n % 4]!, { rotate: [0, 0, QUARTER] }));
      }
    }))),
    size: { x: 4.3, y: 0.4, z: 4.3 },
    hitHeight: 0.3,
    bits: [c.trunk, c.cutWood, c.palmTrunk],
    stages: [{ release: 'all', launch: { forward: 2.2, up: 4, spread: 2.4, spin: 9 } }],
    fragile: true, toughness: 3,
    fragmentLifetime: 2.4, rebuildDelay: 7, rebuildTime: 0.7,
  };
}

const stone = (i: number, w = 1) => block((0.98 - (i % 2) * 0.13) * w, 0.64, (0.98 - (i % 2) * 0.13) * w, 0.12);

/** Flat stones on top of each other. */
export function createPillarDef(stones: 2 | 3 | 4): DestructibleDef {
  const parts = Array.from({ length: stones }, (_, i) => measured(`stone${i}`, (s) => {
    s.put(stone(i), SANDSTONE[(i + stones) % 3]!, { at: [Math.sin(i * 2) * 0.05, 0.32 + i * 0.64, 0], rotate: [0, i * 0.4, 0] });
    if (i === stones - 1) for (const k of [-1, 1]) s.put(knob(0.14, 0.1, 0.03, 8), SANDSTONE[(i + stones) % 3]!, { at: [Math.sin(i * 2) * 0.05 + k * 0.2, 0.68 + i * 0.64, k * 0.08] });
  }));
  const half = parts.slice(stones >> 1).map((p) => p.name), launch = { forward: 2.6, up: 5, spread: 1.8, spin: 6 };
  return {
    kind: 'pillar', ...assemble(parts),
    size: { x: 1, y: stones * 0.64, z: 1 },
    hitHeight: 0.8,
    bits: [...SANDSTONE],
    stages: stones > 2 ? [{ release: half, launch }, { release: 'all', launch }] : [{ release: 'all', launch }],
    toughness: 7,
    fragmentLifetime: 3, rebuildDelay: 7, rebuildTime: 0.8,
  };
}

/**
 * Half of the gate, with its pillar in the middle of it and the other half beyond +x. A turn by half a circle makes the other
 * one. Each stands by itself, as things made of toy bricks do.
 */
export const HALF_GATE = 2.35;
export function createGateDef(): DestructibleDef {
  const vine = (s: Sculpt, x: number, y: number, z: number, length: number) => { for (let k = 0; k < length; k++) s.put(bead(0.17), k % 2 ? c.leaf : c.leafDark, { at: [x, y - k * 0.28, z] }); };
  const stones = Array.from({ length: 5 }, (_, i) => measured(`stone${i}`, (s) => { s.put(stone(i, 1.08), SANDSTONE[i % 3]!, { at: [Math.sin(i * 2) * 0.05, 0.32 + i * 0.64, 0], rotate: [0, i * 0.4, 0] }); }));
  const beam = [0, 1].map((i) => measured(`beam${i}`, (s) => {
    const x = -0.1 + i * 1.28;
    s.put(block(1.26, 0.8, 1.14, 0.13), SANDSTONE[(i + 1) % 3]!, { at: [x, 3.58 + i * 0.08, 0], rotate: [0, 0, 0.04 * (i ? 1 : -1)] });
    s.put(block(1.1, 0.2, 0.9, 0.07), c.leafDark, { at: [x, 4.06 + i * 0.08, 0] }).put(knob(0.14, 0.1, 0.03, 8), c.leafDark, { at: [x + 0.2, 4.2 + i * 0.08, 0.15] });
    for (const side of [-1, 1]) { vine(s, x + 0.25, 3.3, side * 0.58, 2 + i); vine(s, x - 0.35, 3.3, side * 0.58, 4 - i * 2); }
  }));
  return {
    kind: 'gate', ...assemble([...stones, ...beam]),
    size: { x: 1, y: 4.2, z: 1 }, crown: 2,
    hitHeight: 1,
    bits: [...SANDSTONE, c.leafDark],
    stages: [
      { release: ['beam0', 'beam1'], launch: { forward: 2, up: 4.5, spread: 2, spin: 5 }, lean: 0.08 },
      { release: 'all', launch: { forward: 2.6, up: 5.5, spread: 2.2, spin: 6 }, bricks: 2 },
    ],
    toughness: 7,
    fragmentLifetime: 3.2, rebuildDelay: 8, rebuildTime: 1,
  };
}

/** Somewhere to hide. It opens towards +z, and something in there is looking out. */
export function createCaveDef(): DestructibleDef {
  const colors = [c.rock, c.rockDark, c.rockLight], count = 11, rock = block(1.36, 1.02, 2.8, 0.24);
  return {
    kind: 'cave',
    ...assemble([
      ...Array.from({ length: count }, (_, i) => measured(`rock${i}`, (s) => {
        const a = (i / (count - 1)) * Math.PI, out = 1.86, x = Math.cos(a) * out, y = 0.42 + Math.sin(a) * out;
        s.put(rock, colors[i % 3]!, { at: [x, y, Math.sin(i * 2.3) * 0.12], rotate: [Math.sin(i * 1.7) * 0.06, 0, a] });
        if (i > 2 && i < 8) s.put(block(1.0, 0.2, 1.3, 0.08), c.leafDark, { at: [x * 1.2, 0.34 + Math.sin(a) * (out + 0.72), 0.4], rotate: [0, 0, (a - QUARTER) * 0.5] }).put(knob(0.14, 0.1, 0.03, 8), c.leafDark, { at: [x * 1.2, 0.48 + Math.sin(a) * (out + 0.72), 0.5] });
      })),
      measured('dark', (s) => {
        s.put(cylinder(1.5, 2.1, 0.04, 16), c.ink, { at: [0, 0.42, -0.1], rotate: [QUARTER, 0, 0] });
        for (const side of [-1, 1]) s.put(sphere(0.15, 8), c.headlight, { at: [side * 0.3, 1.05, 0.95] }).put(sphere(0.075, 6), c.ink, { at: [side * 0.28, 1.05, 1.07] });
      }),
    ]),
    size: { x: 4.5, y: 2.7, z: 2.6 },
    hitHeight: 1,
    bits: [c.rock, c.rockDark, c.rockLight],
    stages: [
      { release: { nearest: 3 }, launch: { forward: 2.4, up: 5, spread: 2, spin: 5 } },
      { release: ['rock3', 'rock4', 'rock5', 'rock6', 'rock7'], launch: { forward: 1.6, up: 5.5, spread: 2.6, spin: 5 }, bricks: 2 },
      { release: 'all', launch: { forward: 2, up: 6, spread: 3, spin: 6 }, bricks: 3 },
    ],
    toughness: 9,
    fragmentLifetime: 3.4, rebuildDelay: 8, rebuildTime: 1.2,
  };
}

/** A fallen giant of a tree, hollow all the way through. */
export function createHollowDef(): DestructibleDef {
  const length = 1.02;
  return {
    kind: 'hollow',
    ...assemble([-1, 0, 1].flatMap((i) => [
      measured(`bark${i}`, (s) => {
        const x = i * length;
        s.put(cylinder(0.85, length - 0.02, 0.07, 14), i ? c.trunk : c.trunkDark, { at: [x, 0.82, 0], rotate: [0, 0, QUARTER] });
        if (i) s.put(withShadow(cylinder(0.73, 0.06, 0.02, 14), null), c.cutWood, { at: [x + i * 0.5, 0.82, 0], rotate: [0, 0, QUARTER] }).put(withShadow(cylinder(0.57, 0.06, 0.02, 14), null), c.ink, { at: [x + i * 0.52, 0.82, 0], rotate: [0, 0, QUARTER] });
        for (const k of [-1, 1]) s.put(nub(0.5, 0.16, 0.14), c.palmTrunk, { at: [x + k * 0.14, 0.86 + k * 0.34, 0.76] });
      }),
      measured(`moss${i}`, (s) => { const x = i * length; s.put(block(0.84, 0.2, 0.86, 0.07), c.leafDark, { at: [x, 1.68, 0] }).put(knob(0.14, 0.1, 0.03, 8), c.leafDark, { at: [x + 0.18, 1.82, 0.14] }); }),
    ])),
    size: { x: 3.1, y: 1.7, z: 1.5 },
    hitHeight: 0.9,
    bits: [c.trunk, c.cutWood, c.leafDark],
    stages: [
      { release: ['moss-1', 'moss0', 'moss1'], releaseFarthest: 'bark', launch: { forward: 2.4, up: 5, spread: 2, spin: 6 } },
      { release: 'all', launch: { forward: 2.8, up: 5.5, spread: 2.2, spin: 7 }, bricks: 2 },
    ],
    toughness: 7,
    fragmentLifetime: 3.2, rebuildDelay: 7.5, rebuildTime: 0.9,
  };
}

/** Across, height of the middle, towards the camera, and radius. */
const CANOPY = [[0, 3.95, 0, 1.5], [0.85, 3.45, 0.5, 1.0], [-0.9, 3.5, 0.35, 1.05], [0.1, 3.42, -0.85, 1.05], [0, 4.52, 0, 0.98]] as const;

/** A tall tree with vines hanging from it. */
export function createJungleDef(): DestructibleDef {
  const trunk = Array.from({ length: 4 }, (_, i) => measured(`trunk${i}`, (s) => {
    s.put(cylinder(0.42 - i * 0.03, 0.82, 0.05, 9, 0.5 - i * 0.03), i % 2 ? c.trunk : c.trunkDark, { at: [0, 0.42 + i * 0.82, 0] });
    if (i === 0) for (let k = 0; k < 4; k++) { const a = k * QUARTER + 0.5; s.put(nub(0.5, 0.3, 0.24), c.trunkDark, { at: [Math.cos(a) * 0.5, 0.15, Math.sin(a) * 0.5], rotate: [0, -a, 0] }); }
  }));
  const crown = CANOPY.map(([x, y, z, r], i) => measured(`crown${i}`, (s) => {
    const color = i === 0 || i === 4 ? c.palmLeaf : c.hedge;
    s.put(cylinder(r, 0.56, 0.1, 13), color, { at: [x, y, z] });
    for (let k = 0; k < 4; k++) { const a = k * QUARTER + i; s.put(knob(0.14, 0.1, 0.03, 7), color, { at: [x + Math.cos(a) * r * 0.64, y + 0.33, z + Math.sin(a) * r * 0.64] }); }
  }));
  const vines = [0, 1, 2].map((i) => measured(`vine${i}`, (s) => {
    for (const j of [0, 1]) { const a = (i * 2 + j) * 1.05 + 0.3; for (let k = 0; k < 3 + ((i + j) % 3); k++) s.put(bead(0.14), k % 2 ? c.leaf : c.leafDark, { at: [Math.cos(a) * 1.4, 3.3 - k * 0.24, Math.sin(a) * 1.4] }); }
  }));
  return {
    kind: 'jungle', ...assemble([...trunk, ...crown, ...vines]),
    size: { x: 1, y: 3.9, z: 1 }, crown: 2.7,
    hitHeight: 1,
    bits: [c.palmLeaf, c.hedge, c.leaf, c.trunk],
    stages: [
      { release: ['vine0', 'vine1', 'vine2', 'crown4'], launch: { forward: 1.8, up: 5, spread: 2, spin: 5 }, lean: 0.12 },
      { release: 'all', launch: { forward: 2.6, up: 5.6, spread: 2.8, spin: 6 }, bricks: 2 },
    ],
    toughness: 7,
    fragmentLifetime: 3.2, rebuildDelay: 8, rebuildTime: 1,
  };
}

/** He runs straight through it. */
export function createFernDef(flower: number): DestructibleDef {
  const leaf = [nub(0.56, 0.1, 0.32), nub(0.5, 0.09, 0.22)] as const;
  return {
    kind: 'fern',
    ...assemble([
      ...Array.from({ length: 7 }, (_, i) => measured(`leaf${i}`, (s) => {
        const color = i % 2 ? c.leafDark : c.palmLeaf;
        s.group({ rotate: [0, (i / 7) * TAU + 0.2, 0] }, () => { s.put(leaf[0], color, { at: [0.34, 0.34, 0], rotate: [0, 0, 0.62] }).put(leaf[1], color, { at: [0.76, 0.5, 0], rotate: [0, 0, -0.2] }); });
      })),
      measured('flower', (s) => { s.put(withShadow(sphere(0.21, 8), new THREE.BoxGeometry(0.3, 0.52, 0.3).translate(0, -0.05, 0)), flower, { at: [0, 0.46, 0] }); }),
    ]),
    size: { x: 1.3, y: 0.6, z: 1.3 },
    hitHeight: 0.4,
    bits: [c.palmLeaf, c.leafDark, flower],
    stages: [{ release: 'all', launch: { forward: 2.4, up: 4.2, spread: 1.8, spin: 9 } }],
    fragile: true, toughness: 3,
    fragmentLifetime: 2.2, rebuildDelay: 6, rebuildTime: 0.5,
  };
}
