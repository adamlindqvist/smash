import * as THREE from 'three';
import { palette as c } from '../../config/palette';
import { cylinder, extrude, knob, layFlat, nub, roundedBox, sphere } from '../../render/geometry';
import { assemble, measured, type PartSpec } from '../assemble';
import type { DestructibleDef } from '../types';

const LIE_Z: [number, number, number] = [Math.PI / 2, 0, 0], QUARTER = Math.PI / 2;
const stud = knob(0.11, 0.1, 0.03, 8);

/** Bottom radius, top radius, height of centre, height, and number of branch tips around the edge. */
const PINES = {
  small: { tiers: [[0.98, 0.5, 1.02, 0.68, 8], [0.78, 0.36, 1.62, 0.66, 7], [0.56, 0.2, 2.2, 0.64, 6], [0.34, 0.05, 2.78, 0.66, 0]], trunk: 0.22, height: 3.0 },
  tall: { tiers: [[1.14, 0.62, 1.2, 0.76, 9], [0.95, 0.48, 1.88, 0.74, 8], [0.75, 0.34, 2.54, 0.72, 7], [0.54, 0.2, 3.18, 0.7, 6], [0.34, 0.05, 3.82, 0.72, 0]], trunk: 0.27, height: 4.0 },
} as const;

/** A fir tree made of cones. Loses its top to the first punch. */
export function createPineDef(size: keyof typeof PINES): DestructibleDef {
  const { tiers, trunk, height } = PINES[size], half = (tiers[0][2] - tiers[0][3] / 2 + 0.1) / 2;
  const tier = ([bottom, top, y, h, tips]: readonly [number, number, number, number, number], i: number) => measured(`tier${i}`, (s) => {
    const color = i % 2 ? c.pineLight : c.pine;
    s.put(cylinder(top, h, 0.03, 14, bottom), color, { at: [0, y, 0] });
    for (let k = 0; k < tips; k++) {
      const a = ((k + i * 0.5) / tips) * Math.PI * 2, r = bottom - 0.08;
      s.put(nub(0.4, 0.18, 0.38), color, { at: [Math.cos(a) * r, y - h / 2 + 0.09, Math.sin(a) * r], rotate: [0, -a, -0.25] });
    }
  });
  return {
    kind: 'pine',
    ...assemble([
      ...[0, 1].map((i) => trunkPiece(`trunk${i}`, i, half, trunk)),
      ...tiers.map(tier),
    ]),
    size: { x: 0.8, y: height - 0.3, z: 0.8 }, crown: tiers[0][0] * 1.6,
    hitHeight: 1.0,
    bits: [c.pine, c.pine, c.pineLight, c.trunk],
    stages: [
      { release: tiers.map((_, i) => `tier${i}`).slice(-2), launch: { forward: 2, up: 5.5, spread: 1.4, spin: 5 }, lean: 0.2 },
      { release: 'all', launch: { forward: 2.8, up: 5.8, spread: 2.8, spin: 7 }, bricks: 2 },
    ],
    toughness: 7,
    fragmentLifetime: 3.2, rebuildDelay: 8, rebuildTime: 0.9,
  };
}

/** One of the pieces of a round trunk, `half` units high. */
const trunkPiece = (name: string, i: number, half: number, r: number): PartSpec => ({
  name, at: [0, half * (i + 0.5), 0], build: (s) => { s.put(cylinder(r, half - 0.01, 0.03, 10), i % 2 ? c.trunkDark : c.trunk, { at: [0, half * (i + 0.5), 0] }); },
});

/** A quarter of a round slab, lying flat, with its point in the middle. */
function quarterDisc(r: number, thickness: number, curveSegments = 7): THREE.BufferGeometry {
  const inset = 0.045, s = new THREE.Shape();
  s.moveTo(inset, inset).lineTo(r - inset, inset).absarc(0, 0, r - inset, 0.05, QUARTER - 0.05, false).lineTo(inset, r - inset).closePath();
  return layFlat(extrude(s, thickness, inset, curveSegments));
}

/** Radius, height of centre, thickness and studs per quarter. */
const CROWN = [[2.15, 2.15, 0.7, 4], [1.6, 2.83, 0.68, 3], [1.02, 3.48, 0.64, 2]] as const;

/** The giant apple tree in the middle of the forest. It takes three blows, and the first one shakes the apples down. */
export function createGiantTreeDef(): DestructibleDef {
  const parts: PartSpec[] = [];
  for (let i = 0; i < 3; i++) for (const side of [-1, 1]) parts.push(measured(`trunk${i}${side}`, (s) => {
    const across = i % 2 ? [side * 0.33, 0] : [0, side * 0.33], y = 0.31 + i * 0.62;
    s.put(roundedBox(i % 2 ? 0.65 : 1.3, 0.61, i % 2 ? 1.3 : 0.65, 0.05), (i + (side > 0 ? 1 : 0)) % 2 ? c.trunkDark : c.trunk, { at: [across[0]!, y, across[1]!] });
    // Roots.
    if (i === 0) for (const x of [-0.5, 0.5]) s.put(roundedBox(0.4, 0.3, 0.5, 0.06), c.trunk, { at: [x, 0.15, side * 0.78], rotate: [0, x * side * 0.8, 0] });
  }));
  CROWN.forEach(([r, y, thickness, studs], layer) => {
    const inner = CROWN[layer + 1]?.[0] ?? 0.5, ring = (r + inner) / 2;
    for (let q = 0; q < 4; q++) parts.push(measured(`crown${layer}${q}`, (s) => {
      const color = (q + layer) % 2 ? c.leaf : 0x8bbb1f;
      s.group({ at: [0, y, 0], rotate: [0, q * QUARTER, 0] }, () => {
        s.put(quarterDisc(r, thickness), color);
        for (let i = 0; i < studs; i++) { const a = ((i + 0.5) / studs) * QUARTER; s.put(knob(0.15, 0.13, 0.03, 9), color, { at: [Math.cos(a) * ring, thickness / 2 + 0.05, -Math.sin(a) * ring] }); }
      });
    }));
  });
  parts.push(measured('top', (s) => { s.put(cylinder(0.5, 0.5, 0.06, 18), c.leaf, { at: [0, 4.02, 0] }).put(knob(0.15, 0.13, 0.03, 9), c.leaf, { at: [0, 4.32, 0] }); }));
  // Most of the apples hang on the side that the camera sees.
  [2.5, 1.7, 3.5, 0.6, 5.0].forEach((a, i) => parts.push(measured(`apple${i}`, (s) => {
    const r = i % 2 ? 1.62 : 2.17, y = i % 2 ? 2.8 : 2.1, at = [Math.cos(a) * r, y, Math.sin(a) * r] as const;
    s.put(sphere(0.24, 12), c.apple, { at }).put(cylinder(0.035, 0.14, 0.01, 6), c.trunkDark, { at: [at[0], y + 0.27, at[2]] });
  })));
  return {
    kind: 'tree', ...assemble(parts),
    size: { x: 1.5, y: 4.2, z: 1.5 }, crown: 3.4,
    hitHeight: 1.1,
    bits: [c.leaf, c.leaf, c.leafDark, c.trunk, c.apple],
    stages: [
      { release: ['top', ...[0, 1, 2, 3, 4].map((i) => `apple${i}`)], launch: { forward: 1.4, up: 5, spread: 2.4, spin: 6 }, lean: 0.06 },
      { release: [0, 1, 2, 3].map((q) => `crown2${q}`), launch: { forward: 2.2, up: 6.2, spread: 2.4, spin: 5 }, lean: 0.14 },
      { release: 'all', launch: { forward: 2.4, up: 6.5, spread: 3.8, spin: 6 }, bricks: 3 },
    ],
    toughness: 9,
    fragmentLifetime: 3.8, rebuildDelay: 9, rebuildTime: 1.2,
  };
}

/** A chunk of stone with flat faces. The same corner always moves the same way, so there are no cracks. */
function chunk(rx: number, ry: number, rz: number, seed: number): THREE.BufferGeometry {
  const rough = (detail: number, size: number) => {
    const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position!;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = Math.sin(Math.round(x * 50) * 12.99 + Math.round(y * 50) * 78.23 + Math.round(z * 50) * 37.72 + seed) * 43758.5453;
      const k = (0.86 + (n - Math.floor(n)) * 0.24) * size;
      p.setXYZ(i, x * k * rx, y * k * ry, z * k * rz);
    }
    g.computeVertexNormals();
    return g;
  };
  const g = rough(1, 1);
  g.userData = { shadow: rough(0, 0.97) };
  return g;
}

type Chunk = readonly [x: number, y: number, z: number, rx: number, ry: number, rz: number];
/** From the ground up. */
const BOULDERS: Record<'big' | 'small', readonly Chunk[]> = {
  big: [
    [-0.55, 0.5, 0.35, 0.74, 0.6, 0.66], [0.58, 0.46, 0.3, 0.7, 0.56, 0.64], [0.05, 0.5, -0.5, 0.9, 0.6, 0.62],
    [-0.34, 1.1, -0.04, 0.64, 0.54, 0.6], [0.42, 1.04, -0.12, 0.6, 0.5, 0.56], [0.02, 1.54, 0, 0.48, 0.38, 0.44],
  ],
  small: [[-0.32, 0.36, 0.12, 0.5, 0.42, 0.5], [0.34, 0.32, 0.04, 0.46, 0.38, 0.46], [0.02, 0.68, -0.02, 0.4, 0.32, 0.38]],
};

/** A boulder that cracks into chunks. The big ones are tough, and have crystals inside. */
export function createRockDef(size: 'big' | 'small'): DestructibleDef {
  const big = size === 'big', chunks = BOULDERS[size], colors = [c.rock, c.rockDark, c.rock, c.rockLight, c.rock, c.rockLight], gems = [c.purple, c.teal, c.pink];
  return {
    kind: 'rock',
    ...assemble([
      ...chunks.map(([x, y, z, rx, ry, rz], i) => measured(`chunk${i}`, (s) => {
        s.put(chunk(rx, ry, rz, i * 7 + (big ? 3 : 1)), colors[big ? i : i * 2 + 1]!, { at: [x, y, z] });
        if (i === chunks.length - 1) s.put(cylinder(rx * 0.56, 0.1, 0.03, 10), c.mossLight, { at: [x, y + ry * 0.9, z] }).put(knob(0.18, 0.1, 0.03, 8), c.mossLight, { at: [x, y + ry * 0.9 + 0.09, z] });
      })),
      ...(big ? gems : []).map((color, i) => measured(`gem${i}`, (s) => {
        const a = i * 2.1;
        s.put(new THREE.OctahedronGeometry(1), color, { at: [Math.cos(a) * 0.22, 0.75, Math.sin(a) * 0.22], scale: [0.19, 0.34, 0.19] });
      })),
    ]),
    size: big ? { x: 2.1, y: 1.8, z: 1.6 } : { x: 1.3, y: 0.95, z: 0.9 },
    hitHeight: big ? 0.9 : 0.55,
    bits: [c.rock, c.rockLight, c.rockDark],
    stages: big
      ? [
        { release: ['chunk5'], launch: { forward: 1.6, up: 5.5, spread: 1.6, spin: 5 }, bricks: 2 },
        { release: ['chunk3', 'chunk4'], launch: { forward: 1.8, up: 5, spread: 2.2, spin: 5 }, bricks: 1 },
        { release: 'all', launch: { forward: 2.2, up: 6.4, spread: 3.4, spin: 7 }, bricks: 2 },
      ]
      : [{ release: 'all', launch: { forward: 3, up: 5, spread: 2.4, spin: 7 }, bricks: 1 }],
    toughness: big ? 9 : 7.5,
    fragmentLifetime: 3.4, rebuildDelay: 8, rebuildTime: 0.8,
  };
}

/** What is left of a felled tree. */
export function createStumpDef(): DestructibleDef {
  return {
    kind: 'stump',
    ...assemble([0, 1, 2, 3].map((q) => measured(`wedge${q}`, (s) => {
      s.group({ rotate: [0, q * QUARTER, 0] }, () => {
        s.put(quarterDisc(0.52, 0.56, 4), q % 2 ? c.trunk : c.trunkDark, { at: [0, 0.29, 0] });
        s.put(quarterDisc(0.44, 0.1, 4), c.cutWood, { at: [0, 0.56, 0] });
        s.put(roundedBox(0.36, 0.2, 0.24, 0.05), c.trunk, { at: [0.42, 0.1, -0.42], rotate: [0, QUARTER / 2, 0] });
      });
    }))),
    size: { x: 1.05, y: 0.65, z: 1.05 },
    hitHeight: 0.5,
    bits: [c.trunk, c.cutWood, c.trunkDark],
    stages: [{ release: 'all', launch: { forward: 2.8, up: 5.4, spread: 2.4, spin: 8 }, bricks: 1 }],
    toughness: 7,
    fragmentLifetime: 3, rebuildDelay: 7, rebuildTime: 0.6,
  };
}

/** Logs stacked along z. He runs right into them and they roll away. */
export function createLogsDef(): DestructibleDef {
  const r = 0.27, length = 1.9, places = [[-0.56, 0], [0, 0], [0.56, 0], [-0.28, 1], [0.28, 1], [0, 2]] as const;
  return {
    kind: 'logs',
    ...assemble(places.map(([x, layer], i) => measured(`log${i}`, (s) => {
      const y = r + layer * 0.48;
      s.put(cylinder(r, length, 0.03, 12), i % 2 ? c.trunk : c.trunkDark, { at: [x, y, 0], rotate: LIE_Z });
      for (const end of [-1, 1]) s.put(cylinder(r * 0.78, 0.04, 0.01, 12), c.cutWood, { at: [x, y, (end * length) / 2], rotate: LIE_Z });
    }, 'wheel'))),
    size: { x: 1.66, y: 1.45, z: 1.9 },
    hitHeight: 0.6,
    bits: [c.trunk, c.trunkDark, c.cutWood],
    stages: [{ release: 'all', launch: { forward: 4.2, up: 5.4, spread: 2.6, spin: 8 } }],
    fragile: true,
    toughness: 4,
    fragmentLifetime: 3.8, rebuildDelay: 7, rebuildTime: 0.8,
  };
}

/** A round bush, with berries. */
export function createBushDef(): DestructibleDef {
  const balls = [[-0.34, 0.27, 0.1, 0.42, 0.5], [0.36, 0.25, 0.06, 0.38, 0.46], [0.02, 0.32, -0.26, 0.44, 0.6], [0.02, 0.7, 0, 0.36, 0.5]] as const;
  return {
    kind: 'bush',
    ...assemble(balls.map(([x, y, z, r, h], i) => measured(`ball${i}`, (s) => {
      const color = i % 2 ? c.hedgeLight : c.leafDark;
      s.put(cylinder(r * 0.86, h, 0.07, 12, r), color, { at: [x, y, z] });
      for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + i; s.put(k === 1 ? sphere(0.08, 7) : stud, k === 1 ? c.apple : color, { at: [x + Math.cos(a) * r * 0.5, y + h / 2 + (k === 1 ? 0 : 0.03), z + Math.sin(a) * r * 0.5] }); }
    }))),
    size: { x: 1.3, y: 1, z: 1 },
    hitHeight: 0.5,
    bits: [c.leafDark, c.hedgeLight, c.leafDark, c.apple],
    stages: [{ release: 'all', launch: { forward: 3, up: 4.8, spread: 2, spin: 8 } }],
    fragile: true,
    toughness: 3,
    fragmentLifetime: 2.6, rebuildDelay: 7, rebuildTime: 0.6,
  };
}

/** Three spotted toadstools. */
export function createMushroomDef(cap: number): DestructibleDef {
  const stools = [[-0.26, 0.06, 1.15], [0.3, 0.18, 0.85], [0.12, -0.3, 0.68]] as const;
  return {
    kind: 'mushroom',
    ...assemble(stools.flatMap(([x, z, k], i) => [
      measured(`stem${i}`, (s) => { s.put(cylinder(0.1 * k, 0.5 * k, 0.02, 9, 0.14 * k), c.white, { at: [x, 0.25 * k, z] }); }),
      measured(`cap${i}`, (s) => {
        s.group({ at: [x, 0.5 * k, z], scale: k }, () => {
          s.put(cylinder(0.2, 0.22, 0.06, 12, 0.36), cap, { at: [0, 0.1, 0] }).put(cylinder(0.08, 0.08, 0.02, 8), c.white, { at: [0, 0.23, 0] });
          for (let n = 0; n < 5; n++) { const a = (n / 5) * Math.PI * 2 + i; s.put(sphere(0.06, 6), c.white, { at: [Math.cos(a) * 0.29, 0.1, Math.sin(a) * 0.29] }); }
        });
      }),
    ])),
    size: { x: 1, y: 0.85, z: 0.8 },
    hitHeight: 0.4,
    bits: [cap, c.white, cap],
    stages: [{ release: 'all', launch: { forward: 3, up: 5.4, spread: 1.6, spin: 10 } }],
    fragile: true,
    toughness: 2.5,
    fragmentLifetime: 2.6, rebuildDelay: 6, rebuildTime: 0.5,
  };
}

/** Where the signs point, seen on the screen. */
const ARROWS = { right: { at: [0, 0.78], turn: 0, scale: 1 }, left: { at: [0, 0.78], turn: Math.PI, scale: 1 }, down: { at: [0, 0.62], turn: -Math.PI / 2, scale: 0.8 }, up: { at: [0, 0.62], turn: Math.PI / 2, scale: 0.8 } } as const;

/** Shows the way, with a picture for those who cannot read. */
export function createSignDef(to: 'forest' | 'town' | 'beach' | 'city' | 'dino', arrowTo: keyof typeof ARROWS): DestructibleDef {
  const arrow = new THREE.Shape([[-0.5, -0.16], [0.28, -0.16], [0.28, -0.3], [0.62, 0], [0.28, 0.3], [0.28, 0.16], [-0.5, 0.16]].map(([x, y]) => new THREE.Vector2(x, y)));
  const triangle = (w: number, h: number) => extrude(new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]), 0.06, 0.012, 1);
  const front = 0.15, { at: [arrowX, arrowY], turn, scale } = ARROWS[arrowTo];
  return {
    kind: 'sign',
    ...assemble([
      measured('post', (s) => { s.put(roundedBox(0.17, 1.9, 0.17, 0.03), c.trunkDark, { at: [0, 0.95, 0] }); }),
      measured('arrow', (s) => { s.put(extrude(arrow, 0.1, 0.02, 1), c.yellow, { at: [arrowX, arrowY, front], rotate: [0, 0, turn], scale }); }),
      measured('board', (s) => {
        s.put(roundedBox(0.98, 0.92, 0.1, 0.04), c.cutWood, { at: [0, 1.6, front] });
        if (to === 'forest') {
          s.put(roundedBox(0.12, 0.2, 0.06, 0.01), c.trunk, { at: [0, 1.3, front + 0.06] });
          for (const [w, y] of [[0.66, 1.37], [0.54, 1.55], [0.4, 1.72]] as const) s.put(triangle(w, 0.3), c.pine, { at: [0, y, front + 0.06] });
        } else if (to === 'beach') {
          // The sun over the sea.
          s.put(cylinder(0.2, 0.06, 0.012, 14), c.orange, { at: [0, 1.7, front + 0.06], rotate: LIE_Z });
          for (let i = 0; i < 7; i++) { const a = (i / 6) * Math.PI; s.put(roundedBox(0.12, 0.05, 0.05, 0.01), c.orange, { at: [Math.cos(a) * 0.3, 1.7 + Math.sin(a) * 0.3, front + 0.06], rotate: [0, 0, a] }); }
          s.put(roundedBox(0.8, 0.3, 0.07, 0.02), c.blue, { at: [0, 1.4, front + 0.07] });
          for (const x of [-0.24, 0.02, 0.28]) s.put(roundedBox(0.17, 0.05, 0.05, 0.015), c.white, { at: [x, 1.42 + (x === 0.02 ? 0.04 : 0), front + 0.1] });
        } else if (to === 'city') {
          for (const [x, w, h, color] of [[-0.27, 0.22, 0.42, c.orange], [0.02, 0.26, 0.7, c.blue], [0.3, 0.2, 0.54, c.carRed]] as const) {
            s.put(roundedBox(w, h, 0.06, 0.01), color, { at: [x, 1.23 + h / 2, front + 0.06] });
            for (let y = 0.1; y < h - 0.06; y += 0.14) for (const k of [-1, 1]) s.put(new THREE.PlaneGeometry(0.055, 0.07), c.headlight, { at: [x + k * w * 0.22, 1.23 + y, front + 0.093] });
          }
        } else if (to === 'dino') {
          // One with a long neck.
          const z = front + 0.07, part = (w: number, h: number, x: number, y: number, tilt = 0) => s.put(roundedBox(w, h, 0.06, 0.05), c.leafDark, { at: [x, y, z], rotate: [0, 0, tilt] });
          part(0.46, 0.27, -0.02, 1.47); part(0.13, 0.46, 0.22, 1.68, -0.25); part(0.25, 0.15, 0.33, 1.9); part(0.34, 0.1, -0.3, 1.43, 0.35);
          for (const x of [-0.17, 0.13]) part(0.12, 0.24, x, 1.31);
          s.put(sphere(0.035, 6), c.white, { at: [0.34, 1.92, z + 0.035] });
        } else {
          s.put(roundedBox(0.52, 0.36, 0.06, 0.01), c.yellow, { at: [0, 1.45, front + 0.06] }).put(roundedBox(0.15, 0.24, 0.06, 0.01), c.carRed, { at: [0, 1.39, front + 0.08] });
          s.put(triangle(0.74, 0.34), c.carRed, { at: [0, 1.62, front + 0.07] });
        }
      }),
    ]),
    size: { x: 0.5, y: 1.9, z: 0.4 },
    hitHeight: 0.9,
    bits: [c.cutWood, c.trunkDark, c.yellow],
    stages: [{ release: 'all', launch: { forward: 3, up: 5, spread: 1.6, spin: 9 } }],
    toughness: 5,
    fragmentLifetime: 3, rebuildDelay: 6, rebuildTime: 0.6,
  };
}
