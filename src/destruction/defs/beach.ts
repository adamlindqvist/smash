import * as THREE from 'three';
import { palette as c } from '../../config/palette';
import { cylinder, extrude, lathe, layFlat, roundedBox, sphere, type Sculpt } from '../../render/geometry';
import { assemble, measured, type PartSpec } from '../assemble';
import type { DestructibleDef } from '../types';

const TAU = Math.PI * 2, QUARTER = Math.PI / 2;
const LIE_X: [number, number, number] = [0, 0, QUARTER], FACE_Z: [number, number, number] = [QUARTER, 0, 0];

/** For details whose shadow would fall inside that of something bigger. */
const shadowless = (g: THREE.BufferGeometry) => { g.userData = { shadow: null }; return g; };

/** A slice of a round slab, lying flat, with its point in the middle. */
function slice(r: number, thickness: number, angle: number, curveSegments = 4): THREE.BufferGeometry {
  const inset = 0.03, s = new THREE.Shape();
  s.moveTo(inset, inset * 0.6).lineTo(r - inset, inset * 0.6).absarc(0, 0, r - inset, 0.04, angle - 0.04, false).closePath();
  return layFlat(extrude(s, thickness, inset, curveSegments));
}

/** Red and white stripes, a lantern and a pointed hat: seen from the whole beach. */
export function createLighthouseDef(): DestructibleDef {
  const tiers = 4, h = 0.68, base = 0.34, radius = (i: number) => 0.98 - i * 0.12;
  const parts: PartSpec[] = [measured('foot', (s) => {
    s.put(cylinder(1.22, base, 0.07, 20), c.rock, { at: [0, base / 2, 0] });
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.35; s.put(cylinder(0.11, 0.09, 0.03, 8), c.rock, { at: [Math.cos(a) * 1.1, base + 0.03, Math.sin(a) * 1.1] }); }
  })];
  // Every stripe is two halves, turned crosswise like bricks in a wall.
  for (let i = 0; i < tiers; i++) for (const half of [0, 1]) parts.push(measured(`ring${i}${half}`, (s) => {
    const y = base + h * (i + 0.5), k = radius(i + 0.5) / radius(0), turn = half * Math.PI + (i % 2) * QUARTER + 0.5;
    s.group({ at: [0, y, 0], rotate: [0, turn, 0] }, () => { s.put(slice(radius(0), h - 0.02, Math.PI, 10), i % 2 ? c.white : c.carRed, { scale: [k, 1, k] }); });
  }));
  // On the side that the camera sees.
  parts.push(measured('door', (s) => {
    s.group({ rotate: [0, -0.42, 0] }, () => {
      s.put(roundedBox(0.56, 0.86, 0.16, 0.05), c.trunkDark, { at: [0, base + 0.43, 0.9] }).put(roundedBox(0.42, 0.74, 0.16, 0.04), c.teal, { at: [0, base + 0.39, 0.94] });
      s.put(sphere(0.05, 7), c.yellow, { at: [0.13, base + 0.4, 1.04] });
      s.put(cylinder(0.17, 0.12, 0.03, 12), c.window, { at: [0, base + h * 2.5, 0.72], rotate: FACE_Z });
    });
  }));
  const deck = base + tiers * h;
  parts.push(measured('deck', (s) => {
    s.put(cylinder(0.82, 0.12, 0.04, 18), c.metalDark, { at: [0, deck + 0.06, 0] });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; s.put(roundedBox(0.07, 0.26, 0.07, 0.02), c.white, { at: [Math.cos(a) * 0.72, deck + 0.24, Math.sin(a) * 0.72] }); }
  }));
  parts.push(measured('lamp', (s) => { s.put(cylinder(0.4, 0.5, 0.05, 14), c.lampGlow, { at: [0, deck + 0.37, 0] }); }));
  parts.push(measured('hat', (s) => { s.put(cylinder(0.08, 0.48, 0.03, 16, 0.62), c.carRed, { at: [0, deck + 0.86, 0] }).put(sphere(0.12, 10), c.yellow, { at: [0, deck + 1.14, 0] }); }));
  return {
    kind: 'lighthouse', ...assemble(parts),
    size: { x: 2.2, y: 3.9, z: 2.2 },
    hitHeight: 1.1,
    bits: [c.carRed, c.white, c.carRed, c.rock],
    stages: [
      { release: ['hat', 'lamp', 'deck'], launch: { forward: 2, up: 6, spread: 1.6, spin: 5 }, bricks: 1, lean: 0.06 },
      { release: ['ring30', 'ring31', 'ring20', 'ring21'], launch: { forward: 2.4, up: 5.5, spread: 2.4, spin: 5 }, bricks: 2, lean: 0.12 },
      { release: 'all', launch: { forward: 2.4, up: 6.2, spread: 3.6, spin: 6 }, bricks: 3 },
    ],
    remains: ['foot'],
    toughness: 9,
    fragmentLifetime: 3.8, rebuildDelay: 9, rebuildTime: 1.2,
  };
}

/** The ice cream stand, with an ice cream on the roof as big as Buster himself. It flies off first. */
export function createKioskDef(): DestructibleDef {
  const parts: PartSpec[] = [], front = 0.8, wide = 2.5;
  parts.push(measured('counter', (s) => {
    s.put(roundedBox(wide, 0.95, 0.3, 0.05), c.white, { at: [0, 0.5, front - 0.15] });
    for (const x of [-0.94, -0.31, 0.31, 0.94]) s.put(roundedBox(0.32, 0.8, 0.06, 0.02), c.pink, { at: [x, 0.5, front + 0.02] });
    s.put(roundedBox(wide + 0.16, 0.12, 0.52, 0.04), c.cutWood, { at: [0, 1.03, front - 0.08] });
  }));
  for (const side of [-1, 1]) parts.push(measured(`side${side}`, (s) => {
    s.put(roundedBox(0.22, 2.2, 1.3, 0.05), c.teal, { at: [side * (wide / 2 - 0.11), 1.1, -0.12] });
  }));
  for (const side of [-1, 1]) parts.push(measured(`back${side}`, (s) => { s.put(roundedBox(1.02, 2.2, 0.22, 0.05), c.lagoon, { at: [side * 0.515, 1.1, -0.66] }); }));
  // Small ices on the counter.
  [c.pink, c.white, c.trunk].forEach((color, i) => parts.push(measured(`cone${i}`, (s) => {
    const x = (i - 1) * 0.55;
    s.put(cylinder(0.12, 0.26, 0.02, 8, 0.05), c.cutWood, { at: [x, 1.23, front - 0.08] }).put(sphere(0.15, 9), color, { at: [x, 1.45, front - 0.08] });
  })));
  // A striped awning in four pieces.
  for (let i = 0; i < 4; i++) parts.push(measured(`awning${i}`, (s) => {
    const w = (wide + 0.3) / 4;
    s.group({ at: [(i - 1.5) * w, 2.12, front + 0.12], rotate: [0.42, 0, 0] }, () => {
      s.put(roundedBox(w - 0.02, 0.1, 0.9, 0.03), i % 2 ? c.white : c.pink).put(cylinder(w / 2 - 0.02, 0.1, 0.03, 12), i % 2 ? c.white : c.pink, { at: [0, 0, 0.44] });
    });
  }));
  parts.push(measured('roof', (s) => {
    s.put(roundedBox(wide + 0.12, 0.2, 1.5, 0.05), c.white, { at: [0, 2.3, -0.12] });
    for (const x of [-1, 1]) for (const z of [-0.62, 0.4]) s.put(cylinder(0.12, 0.1, 0.03, 9), c.white, { at: [x, 2.43, z] });
  }));
  // The giant ice cream.
  const y = 2.4;
  parts.push(measured('wafer', (s) => {
    s.put(cylinder(0.52, 0.8, 0.05, 16, 0.26), c.wafer, { at: [0, y + 0.4, -0.12] }).put(cylinder(0.58, 0.16, 0.05, 16), c.sandDark, { at: [0, y + 0.76, -0.12] });
  }));
  parts.push(measured('scoop0', (s) => { s.put(sphere(0.56, 18), c.pink, { at: [0, y + 1.08, -0.12], scale: [1, 0.82, 1] }); }));
  parts.push(measured('scoop1', (s) => {
    s.put(sphere(0.42, 16), c.cream, { at: [0.02, y + 1.58, -0.12], scale: [1, 0.86, 1] }).put(sphere(0.13, 10), c.apple, { at: [0.04, y + 1.98, -0.12] });
    for (let i = 0; i < 8; i++) { const a = i * 2.4, up = 0.16 + (i % 3) * 0.09; s.put(roundedBox(0.1, 0.045, 0.045, 0.01), [c.blue, c.carRed, c.yellow, c.purple][i % 4]!, { at: [0.02 + Math.cos(a) * (0.4 - up * 0.35), y + 1.58 + up, -0.12 + Math.sin(a) * (0.4 - up * 0.35)], rotate: [0, a, 0.7] }); }
  }));
  return {
    kind: 'kiosk', ...assemble(parts),
    size: { x: 2.6, y: 2.5, z: 1.7 }, crown: 2.6,
    hitHeight: 1.1,
    bits: [c.pink, c.white, c.cream, c.teal],
    stages: [
      { release: ['scoop1', 'scoop0', 'cone0', 'cone2'], launch: { forward: 1.8, up: 6.5, spread: 1.8, spin: 5 }, bricks: 1 },
      { release: ['wafer', 'roof', 'cone1', 'awning0', 'awning1', 'awning2', 'awning3'], launch: { forward: 2.2, up: 5.8, spread: 2.6, spin: 5 }, bricks: 1 },
      { release: 'all', launch: { forward: 2.8, up: 5.6, spread: 3.4, spin: 6 }, bricks: 3 },
    ],
    toughness: 8.5,
    fragmentLifetime: 3.8, rebuildDelay: 9, rebuildTime: 1.2,
  };
}

/** A palm that bends towards the sea, with coconuts that drop at the first blow. */
export function createPalmDef(): DestructibleDef {
  const pieces = 5, h = 0.6, bend = (i: number) => i * i * 0.045, top = [bend(pieces) - 0.06, pieces * h, 0] as const;
  const parts: PartSpec[] = Array.from({ length: pieces }, (_, i) => measured(`trunk${i}`, (s) => {
    s.put(cylinder(0.24 - i * 0.012, h - 0.02, 0.05, 10, 0.18), i % 2 ? c.trunkDark : c.palmTrunk, { at: [(bend(i) + bend(i + 1)) / 2, h * (i + 0.5), 0], rotate: [0, 0, -Math.atan2(bend(i + 1) - bend(i), h)] });
  }));
  for (let i = 0; i < 6; i++) parts.push(measured(`leaf${i}`, (s) => {
    const a = (i / 6) * TAU + 0.3, color = i % 2 ? c.leafDark : c.palmLeaf;
    s.group({ at: [top[0], top[1] + 0.12, top[2]], rotate: [0, a, 0] }, () => {
      s.put(roundedBox(0.86, 0.1, 0.46, 0.04), color, { at: [0.44, 0.1, 0], rotate: [0, 0, 0.12] });
      s.put(roundedBox(0.66, 0.09, 0.4, 0.04), color, { at: [1.08, 0.02, 0], rotate: [0, 0, -0.42] });
      s.put(roundedBox(0.46, 0.08, 0.26, 0.04), color, { at: [1.5, -0.27, 0], rotate: [0, 0, -0.85] });
      for (const x of [0.28, 0.62]) s.put(cylinder(0.1, 0.09, 0.03, 8), color, { at: [x, 0.17 + x * 0.1, 0] });
    });
  }));
  for (let i = 0; i < 3; i++) parts.push(measured(`coconut${i}`, (s) => { const a = i * 2.1 + 1.2; s.put(sphere(0.2, 10), c.trunkDark, { at: [top[0] + Math.cos(a) * 0.3, top[1] - 0.12, Math.sin(a) * 0.3] }); }));
  return {
    kind: 'palm', ...assemble(parts),
    size: { x: 0.8, y: 3, z: 0.8 }, crown: 2.6,
    hitHeight: 1.0,
    bits: [c.palmLeaf, c.palmLeaf, c.leafDark, c.palmTrunk],
    stages: [
      { release: ['coconut0', 'coconut1', 'coconut2', 'leaf1', 'leaf4'], launch: { forward: 1.6, up: 4.5, spread: 1.8, spin: 6 }, lean: 0.18 },
      { release: 'all', launch: { forward: 2.6, up: 5.8, spread: 2.8, spin: 7 } },
    ],
    toughness: 7,
    fragmentLifetime: 3.2, rebuildDelay: 7.5, rebuildTime: 0.9,
  };
}

/** A sunshade in eight stripes that burst apart like a flower. */
export function createParasolDef(color: number): DestructibleDef {
  const stripes = 8, r = 1.45, drop = 0.42, y = 2.5, a = TAU / stripes;
  // One stripe: a wedge that slopes down from the middle, with a lip along its edge.
  const wedge = (() => {
    const g = slice(r, 0.09, a, 2);
    // A plain triangle is shadow enough.
    g.userData = { shadow: layFlat(new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(0.03, 0.02), new THREE.Vector2(r * 0.98, 0.02), new THREE.Vector2(Math.cos(a) * r * 0.98, Math.sin(a) * r * 0.98)]), { depth: 0.05, bevelEnabled: false })) };
    const lower = (shape: THREE.BufferGeometry) => { const p = shape.attributes.position!; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) - drop * (Math.hypot(p.getX(i), p.getZ(i)) / r) ** 1.5); };
    lower(g);
    lower(g.userData.shadow as THREE.BufferGeometry);
    g.computeVertexNormals();
    return g;
  })();
  return {
    kind: 'parasol',
    ...assemble([
      measured('poleLow', (s) => { s.put(cylinder(0.07, 1.2, 0.02, 9), c.white, { at: [0, 0.6, 0] }).put(cylinder(0.3, 0.12, 0.04, 12), c.sandDark, { at: [0, 0.06, 0] }); }),
      measured('poleHigh', (s) => { s.put(cylinder(0.07, 1.3, 0.02, 9), c.white, { at: [0, 1.86, 0] }).put(sphere(0.13, 9), c.yellow, { at: [0, y + 0.1, 0] }); }),
      ...Array.from({ length: stripes }, (_, i) => measured(`stripe${i}`, (s) => { s.put(wedge, i % 2 ? c.white : color, { at: [0, y, 0], rotate: [0, i * a, 0] }); })),
    ]),
    size: { x: 0.6, y: 2.3, z: 0.6 }, crown: 2.4,
    hitHeight: 1.0,
    bits: [color, c.white, color],
    stages: [{ release: 'all', launch: { forward: 2.4, up: 5.6, spread: 2.4, spin: 6 } }],
    toughness: 5,
    fragmentLifetime: 3, rebuildDelay: 6.5, rebuildTime: 0.8,
  };
}

/** A sun lounger with a striped mattress, its head towards -z. He runs right through it. */
export function createChairDef(color: number): DestructibleDef {
  return {
    kind: 'chair',
    ...assemble([
      ...[-1, 1].map((side) => measured(`rail${side}`, (s) => {
        s.put(roundedBox(0.1, 0.1, 1.9, 0.03), c.cutWood, { at: [side * 0.38, 0.32, 0] });
        for (const z of [-0.75, 0.75]) s.put(roundedBox(0.1, 0.32, 0.1, 0.03), c.cutWood, { at: [side * 0.38, 0.16, z] });
      })),
      ...[0, 1, 2].map((i) => measured(`seat${i}`, (s) => { s.put(roundedBox(0.84, 0.13, 0.41, 0.05), i % 2 ? c.white : color, { at: [0, 0.42, 0.72 - i * 0.42] }); })),
      measured('back', (s) => {
        s.group({ at: [0, 0.4, -0.38], rotate: [0.75, 0, 0] }, () => { s.put(roundedBox(0.84, 0.13, 0.8, 0.05), color, { at: [0, 0.02, -0.38] }).put(roundedBox(0.6, 0.14, 0.24, 0.06), c.white, { at: [0, 0.14, -0.58] }); });
      }),
    ]),
    size: { x: 0.9, y: 0.95, z: 1.9 },
    hitHeight: 0.5,
    bits: [color, c.white, c.cutWood],
    stages: [{ release: 'all', launch: { forward: 3.2, up: 4.8, spread: 1.8, spin: 8 } }],
    fragile: true,
    toughness: 3,
    fragmentLifetime: 2.8, rebuildDelay: 6, rebuildTime: 0.6,
  };
}

function battlements(s: Sculpt, r: number, y: number, color: number, count = 5): void {
  for (let i = 0; i < count; i++) { const a = (i / count) * TAU + 0.3; s.put(roundedBox(r * 0.5, 0.15, r * 0.42, 0.03), color, { at: [Math.cos(a) * r * 0.76, y + 0.06, Math.sin(a) * r * 0.76], rotate: [0, -a + QUARTER, 0] }); }
}

/** A sandcastle: the big one has towers with flags, the small one is made with a single bucket and he runs through it. */
export function createCastleDef(size: 'big' | 'small'): DestructibleDef {
  const tower = (name: string, x: number, z: number, r: number, h: number, flag: number | null, from = 0) => measured(name, (s) => {
    s.put(cylinder(r, h, 0.05, 12, r * 1.14), c.castle, { at: [x, from + h / 2, z] });
    s.group({ at: [x, from + h, z] }, () => battlements(s, r, 0, c.castleLight));
    if (flag === null) return;
    s.put(cylinder(0.025, 0.55, 0.005, 6), c.trunkDark, { at: [x, from + h + 0.27, z] });
    s.put(extrude(new THREE.Shape([new THREE.Vector2(0, -0.13), new THREE.Vector2(0.36, 0), new THREE.Vector2(0, 0.13)]), 0.05, 0.01, 1), flag, { at: [x + 0.02, from + h + 0.42, z] });
  });
  const shared = { kind: 'castle' as const, bits: [c.castle, c.castleLight, c.castle], toughness: 5 };
  if (size === 'small') return {
    ...shared,
    ...assemble([tower('tower0', -0.32, 0.06, 0.32, 0.55, c.carRed), tower('tower1', 0.36, 0.1, 0.27, 0.42, null), tower('tower2', 0.06, -0.36, 0.25, 0.7, null)]),
    size: { x: 1.3, y: 0.8, z: 1 },
    hitHeight: 0.4,
    stages: [{ release: 'all', launch: { forward: 2.6, up: 4.4, spread: 1.8, spin: 6 }, bricks: 1 }],
    fragile: true, toughness: 3,
    fragmentLifetime: 2.4, rebuildDelay: 6, rebuildTime: 0.6,
  };
  const corners = [[-0.95, 0.75], [0.95, 0.75], [0.95, -0.75], [-0.95, -0.75]] as const;
  return {
    ...shared,
    ...assemble([
      ...corners.map(([x, z], i) => tower(`tower${i}`, x, z, 0.38, i > 1 ? 1.15 : 0.95, i === 0 || i === 2 ? [c.carRed, c.blue][i / 2]! : null)),
      measured('wallFront', (s) => {
        s.put(roundedBox(1.3, 0.62, 0.36, 0.05), c.castleLight, { at: [0, 0.31, 0.75] }).put(roundedBox(0.4, 0.42, 0.08, 0.03), c.trunkDark, { at: [0, 0.22, 0.92] });
        for (const x of [-0.42, 0, 0.42]) s.put(roundedBox(0.22, 0.14, 0.3, 0.03), c.castle, { at: [x, 0.68, 0.75] });
      }),
      measured('wallBack', (s) => { s.put(roundedBox(1.3, 0.62, 0.36, 0.05), c.castleLight, { at: [0, 0.31, -0.75] }); }),
      ...[-1, 1].map((side) => measured(`wallSide${side}`, (s) => { s.put(roundedBox(0.36, 0.62, 0.9, 0.05), c.castleLight, { at: [side * 0.95, 0.31, 0] }); })),
      measured('keep', (s) => { s.put(roundedBox(0.95, 1.2, 0.85, 0.07), c.castle, { at: [0, 0.6, 0] }); for (const y of [0.85]) for (const x of [-0.2, 0.2]) s.put(roundedBox(0.14, 0.24, 0.06, 0.02), c.trunkDark, { at: [x, y, 0.42] }); }),
      tower('crown', 0, 0, 0.44, 0.7, c.yellow, 1.2),
    ]),
    size: { x: 2.6, y: 1.7, z: 2.2 },
    hitHeight: 0.8,
    stages: [
      { release: ['crown', 'tower0', 'tower2'], launch: { forward: 1.8, up: 5, spread: 2, spin: 5 }, bricks: 2 },
      { release: 'all', launch: { forward: 2.2, up: 5.4, spread: 3.2, spin: 6 }, bricks: 3 },
    ],
    fragmentLifetime: 3, rebuildDelay: 7, rebuildTime: 0.9,
  };
}

/** A bucket full of sand, with a spade. */
export function createBucketDef(color: number, other: number): DestructibleDef {
  return {
    kind: 'bucket',
    ...assemble([
      measured('bucket', (s) => {
        s.put(cylinder(0.36, 0.56, 0.04, 14, 0.27), color, { at: [0, 0.28, 0] }).put(shadowless(cylinder(0.4, 0.09, 0.03, 14)), other, { at: [0, 0.54, 0] });
        s.put(shadowless(cylinder(0.33, 0.1, 0.05, 12)), c.castleLight, { at: [0, 0.58, 0] });
      }),
      measured('spade', (s) => {
        s.group({ at: [0.56, 0, 0.12], rotate: [0.12, 0.5, -0.22] }, () => {
          s.put(roundedBox(0.28, 0.32, 0.07, 0.03), other, { at: [0, 0.18, 0] }).put(cylinder(0.04, 0.5, 0.01, 8), color, { at: [0, 0.56, 0] }).put(cylinder(0.05, 0.24, 0.015, 8), color, { at: [0, 0.82, 0], rotate: LIE_X });
        });
      }),
      measured('pile', (s) => { s.put(lathe([[0.34, 0], [0.22, 0.17], [0.08, 0.25], [0, 0.26]], 10), c.castleLight, { at: [-0.5, 0, 0.2] }); }),
    ]),
    size: { x: 1.3, y: 0.7, z: 0.8 },
    hitHeight: 0.4,
    bits: [color, other, c.castleLight],
    stages: [{ release: 'all', launch: { forward: 3, up: 5.4, spread: 1.6, spin: 9 } }],
    fragile: true,
    toughness: 2.5,
    fragmentLifetime: 2.6, rebuildDelay: 6, rebuildTime: 0.5,
  };
}

/** A sailing boat pulled up on the sand, its bow along +x. */
export function createBoatDef(): DestructibleDef {
  // The hull in four pieces along its length, each a slice of the same outline.
  const outline = (x: number) => 0.66 * Math.sqrt(Math.max(0, 1 - Math.max(0, (x + 0.2) / 1.75) ** 2.4)), xs = [-1.5, -0.75, 0, 0.75, 1.52];
  const hull = (i: number) => {
    const a = xs[i]!, b = xs[i + 1]!, s = new THREE.Shape(), n = 4, inset = 0.04;
    const at = (k: number) => a + inset + ((b - a - 2 * inset) * k) / n, side = (x: number) => Math.max(0.03, outline(x) - inset);
    s.moveTo(at(0), side(at(0)));
    for (let k = 1; k <= n; k++) s.lineTo(at(k), side(at(k)));
    for (let k = n; k >= 0; k--) s.lineTo(at(k), -side(at(k)));
    s.closePath();
    return s;
  };
  const triangle = (...points: [number, number][]) => new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  return {
    kind: 'boat',
    ...assemble([
      ...[0, 1, 2, 3].map((i) => measured(`hull${i}`, (s) => {
        s.put(layFlat(extrude(hull(i), 0.5, 0.04, 1)), i % 2 ? c.blue : c.lagoon, { at: [0, 0.32, 0] });
        s.put(shadowless(layFlat(extrude(hull(i), 0.12, 0.03, 1))), c.white, { at: [0, 0.62, 0], scale: [1, 1, 1.06] });
        if (i < 3) s.put(shadowless(roundedBox(0.5, 0.06, 0.8, 0.02)), c.cutWood, { at: [(xs[i]! + xs[i + 1]!) / 2, 0.69, 0] });
      })),
      measured('mast', (s) => { s.put(cylinder(0.07, 2.9, 0.02, 9), c.trunk, { at: [0.1, 2.1, 0] }).put(cylinder(0.05, 1.5, 0.02, 8), c.trunk, { at: [-0.6, 1.02, 0], rotate: LIE_X }); }),
      // The sail in three stripes.
      ...[0, 1, 2].map((i) => measured(`sail${i}`, (s) => {
        const w = (y: number) => 1.36 * (1 - y / 2.3), y0 = i * 0.7, y1 = i === 2 ? 2.2 : y0 + 0.68;
        s.put(extrude(triangle([0, y0], [0, y1], [-w(y1), y1], [-w(y0), y0]), 0.08, 0.015, 1), i % 2 ? c.carRed : c.white, { at: [-0.02, 1.14, 0] });
      })),
      measured('jib', (s) => { s.put(extrude(triangle([0, 0], [1.05, 0], [0, 1.9]), 0.07, 0.015, 1), c.yellow, { at: [0.22, 0.95, 0] }); }),
      measured('flag', (s) => { s.put(extrude(triangle([0, -0.14], [0, 0.14], [-0.42, 0]), 0.05, 0.01, 1), c.carRed, { at: [0.05, 3.42, 0] }); }),
    ]),
    size: { x: 2.9, y: 1.2, z: 1.2 },
    hitHeight: 0.8,
    bits: [c.lagoon, c.white, c.carRed, c.yellow],
    stages: [
      { release: ['sail1', 'sail2', 'jib', 'flag'], launch: { forward: 2, up: 5.4, spread: 1.8, spin: 5 }, lean: 0.16 },
      { release: 'all', launch: { forward: 2.8, up: 5.6, spread: 3, spin: 7 }, bricks: 2 },
    ],
    toughness: 7,
    fragmentLifetime: 3.4, rebuildDelay: 8, rebuildTime: 1,
  };
}
