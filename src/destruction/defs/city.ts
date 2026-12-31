import * as THREE from 'three';
import { palette as c } from '../../config/palette';
import { block, cylinder, knob, type Sculpt, sphere } from '../../render/geometry';
import { assemble, measured, type PartSpec } from '../assemble';
import type { DestructibleDef } from '../types';

const SIDES = [-1, 1] as const, FACE_Z: [number, number, number] = [Math.PI / 2, 0, 0], FACE_X: [number, number, number] = [0, 0, Math.PI / 2];
/** For details whose shadow would not be missed. */
const shadowless = <T extends THREE.BufferGeometry>(g: T): T => { g.userData = { shadow: null }; return g; };
const CRANE = 0xffb400, CONCRETE = 0xb9b4bd, CONCRETE_DARK = 0x9d97a3, BLACK = 0x2a2d34;

/** The city bus. Faces +x, like the cars. */
export function createBusDef(): DestructibleDef {
  const paint = 0xe23b2e, half = 0.84, section = 1.56, parts: PartSpec[] = [];
  parts.push(measured('chassis', (s) => {
    s.put(block(4.7, 0.2, 1.5, 0.04), c.chassis, { at: [0, 0.42, 0] });
    for (let i = 0; i < 4; i++) for (const k of SIDES) s.put(block(0.42, 0.5, 0.5, 0.06), c.blue, { at: [-1.6 + i * 1.0, 0.8, k * 0.42] }).put(block(0.12, 0.5, 0.5, 0.05), c.blue, { at: [-1.78 + i * 1.0, 1.15, k * 0.42] });
  }));
  for (let i = 0; i < 3; i++) for (const k of SIDES) parts.push(measured(`side${i}${k}`, (s) => {
    const x = (i - 1) * section, w = section - 0.012;
    if (i === 1 && k > 0) {
      // The door, on the side of the pavement.
      s.put(block(w, 1.72, 0.16, 0.04), paint, { at: [x, 1.24, k * half] });
      for (const d of SIDES) s.put(block(0.56, 1.42, 0.06, 0.02), c.white, { at: [x + d * 0.3, 1.18, k * half + 0.08] }).put(new THREE.PlaneGeometry(0.42, 1.2), c.window, { at: [x + d * 0.3, 1.2, k * half + 0.113] });
      return;
    }
    s.put(block(w, 0.86, 0.16, 0.04), paint, { at: [x, 0.81, k * half] }).put(block(w, 0.1, 0.18, 0.02), c.white, { at: [x, 0.98, k * half] });
    s.put(block(w, 0.86, 0.12, 0.03), BLACK, { at: [x, 1.67, k * half] });
    for (const d of SIDES) s.put(new THREE.PlaneGeometry(0.66, 0.66), c.window, { at: [x + d * 0.37, 1.67, k * (half + 0.066)], rotate: [0, k > 0 ? 0 : Math.PI, 0] });
  }));
  for (const k of SIDES) parts.push(measured(k > 0 ? 'nose' : 'tail', (s) => {
    s.put(block(0.2, 1.72, 1.8, 0.07), paint, { at: [k * 2.4, 1.24, 0] });
    s.group({ at: [k * 2.505, 0, 0], rotate: [0, (k * Math.PI) / 2, 0] }, () => {
      s.put(new THREE.PlaneGeometry(1.5, 0.72), c.window, { at: [0, 1.5, 0.003] }).put(block(1.1, 0.2, 0.08, 0.02), k > 0 ? c.yellow : BLACK, { at: [0, 1.98, 0] });
      for (const d of SIDES) s.put(cylinder(0.15, 0.08, 0.02, 12), k > 0 ? c.headlight : c.tailLight, { at: [d * 0.6, 0.78, 0], rotate: FACE_Z });
      s.put(block(1.84, 0.24, 0.16, 0.05), c.metal, { at: [0, 0.46, 0.02] });
    });
  }));
  for (let i = 0; i < 3; i++) parts.push(measured(`roof${i}`, (s) => {
    const x = (i - 1) * 1.62;
    s.put(block(1.61, 0.2, 1.86, 0.06), c.white, { at: [x, 2.2, 0] });
    for (const a of SIDES) for (const b of SIDES) s.put(knob(0.13, 0.1, 0.03, 8), c.white, { at: [x + a * 0.4, 2.34, b * 0.45] });
  }));
  for (const x of [-1.5, 1.5]) for (const k of SIDES) parts.push(measured(`wheel${x}${k}`, (s) => {
    s.put(cylinder(0.38, 0.26, 0.05, 16), c.tyre, { at: [x, 0.38, k * 0.82], rotate: FACE_Z }).put(cylinder(0.22, 0.3, 0.02, 12), c.metalLight, { at: [x, 0.38, k * 0.82], rotate: FACE_Z });
  }, 'wheel'));
  return {
    kind: 'bus', ...assemble(parts),
    size: { x: 5.1, y: 2.3, z: 1.95 },
    hitHeight: 1.05,
    bits: [paint, paint, c.white, c.window],
    stages: [
      { release: ['roof0', 'roof1', 'roof2'], releaseFarthest: 'wheel', launch: { forward: 1.6, up: 8, spread: 2, spin: 5 }, bricks: 3 },
      { release: { nearest: 5 }, launch: { forward: 2.2, up: 6, spread: 2.6, spin: 7 }, bricks: 3 },
      { release: 'all', launch: { forward: 1.9, up: 7, spread: 4, spin: 8 }, bricks: 4 },
    ],
    toughness: 8,
    fragmentLifetime: 3.6, rebuildDelay: 7, rebuildTime: 1.1,
  };
}

/** Traffic lights. They face +z. */
export function createSignalDef(): DestructibleDef {
  const pole = (name: string, y0: number, y1: number) => measured(name, (s) => { s.put(cylinder(0.08, y1 - y0, 0.02, 9), BLACK, { at: [0, (y0 + y1) / 2, 0] }); });
  return {
    kind: 'signal',
    ...assemble([
      measured('foot', (s) => { s.put(cylinder(0.24, 0.22, 0.05, 12), c.metalDark, { at: [0, 0.11, 0] }); }),
      pole('poleLow', 0.2, 1.1), pole('poleHigh', 1.1, 2),
      measured('head', (s) => {
        s.put(block(0.52, 1.3, 0.36, 0.06), c.yellow, { at: [0, 2.6, 0] }).put(block(0.42, 1.18, 0.06, 0.02), BLACK, { at: [0, 2.6, 0.18] });
        [0xff3b2e, 0xffb81c, 0x3ddc53].forEach((color, i) => {
          s.put(cylinder(0.14, 0.08, 0.03, 12), color, { at: [0, 2.97 - i * 0.37, 0.23], rotate: FACE_Z });
          s.put(block(0.32, 0.05, 0.2, 0.015), BLACK, { at: [0, 3.13 - i * 0.37, 0.29] });
        });
      }),
    ]),
    size: { x: 0.55, y: 3.2, z: 0.5 },
    hitHeight: 1.0,
    bits: [c.yellow, BLACK, 0xff3b2e, 0x3ddc53],
    stages: [{ release: 'all', launch: { forward: 3.4, up: 5.4, spread: 1.6, spin: 7 } }],
    toughness: 5.5,
    fragmentLifetime: 3.2, rebuildDelay: 6.5, rebuildTime: 0.7,
  };
}

/** A litter bin, a little too full. He runs straight through it. */
export function createBinDef(): DestructibleDef {
  const green = 0x2e8b57;
  return {
    kind: 'bin',
    ...assemble([
      measured('can', (s) => { s.put(cylinder(0.3, 0.72, 0.03, 12, 0.25), green, { at: [0, 0.36, 0] }).put(cylinder(0.33, 0.09, 0.03, 12), c.metalDark, { at: [0, 0.7, 0] }); }),
      measured('paper0', (s) => { s.put(block(0.26, 0.22, 0.24, 0.05), c.white, { at: [-0.08, 0.82, 0.03], rotate: [0.4, 0.5, 0.2] }); }),
      measured('paper1', (s) => { s.put(block(0.2, 0.26, 0.18, 0.04), c.carRed, { at: [0.13, 0.84, -0.05], rotate: [0.1, 0.2, -0.4] }); }),
    ]),
    size: { x: 0.62, y: 0.9, z: 0.62 },
    hitHeight: 0.5,
    bits: [green, c.white, c.carRed, c.yellow],
    stages: [{ release: 'all', launch: { forward: 3.6, up: 6, spread: 1.4, spin: 9 } }],
    fragile: true,
    toughness: 3,
    fragmentLifetime: 2.8, rebuildDelay: 6, rebuildTime: 0.5,
  };
}

/** The tower crane. Its long arm reaches out along +x, with a load of bricks on the hook. */
export function createCraneDef(): DestructibleDef {
  const foot = 0.45, piece = 0.95, top = foot + 3 * piece, r = 0.34;
  /** An open mast or arm along x: four rods and struts between them. */
  const lattice = (s: Sculpt, length: number, thick: number, struts: number) => {
    const rod = block(length, 0.1, 0.1, 0.02), n = length / struts, slope = Math.atan2(2 * thick, n), strut = block(Math.hypot(n, 2 * thick), 0.06, 0.05, 0.01);
    for (const a of SIDES) for (const b of SIDES) s.put(rod, CRANE, { at: [0, a * thick, b * thick] });
    for (const b of SIDES) for (let i = 0; i < struts; i++) s.put(strut, CRANE, { at: [(i - (struts - 1) / 2) * n, 0, b * thick], rotate: [0, 0, i % 2 ? slope : -slope] });
    for (const a of SIDES) for (let i = 0; i < struts; i++) s.put(strut, CRANE, { at: [(i - (struts - 1) / 2) * n, a * thick, 0], rotate: [Math.PI / 2, i % 2 ? slope : -slope, 0] });
  };
  const arm = top + 0.32;
  const parts: PartSpec[] = [
    measured('foot', (s) => { s.put(block(1.5, foot, 1.5, 0.06), CONCRETE, { at: [0, foot / 2, 0] }); for (const a of SIDES) for (const b of SIDES) s.put(knob(0.13, 0.1, 0.03, 8), CONCRETE, { at: [a * 0.58, foot + 0.04, b * 0.58] }); }),
    ...[0, 1, 2].map((i) => measured(`mast${i}`, (s) => { s.group({ at: [0, foot + (i + 0.5) * piece, 0], rotate: [0, 0, Math.PI / 2] }, () => lattice(s, piece, r, 2)); })),
    measured('cab', (s) => {
      s.put(block(0.8, 0.72, 0.62, 0.06), c.white, { at: [0.1, top - 0.32, 0.62] }).put(new THREE.PlaneGeometry(0.56, 0.4), c.window, { at: [0.1, top - 0.26, 0.934] });
      s.put(new THREE.PlaneGeometry(0.44, 0.4), c.window, { at: [0.504, top - 0.26, 0.62], rotate: [0, Math.PI / 2, 0] });
    }),
    measured('armNear', (s) => { s.group({ at: [0.75, arm, 0] }, () => lattice(s, 1.9, 0.2, 3)); }),
    measured('armFar', (s) => { s.group({ at: [2.6, arm, 0] }, () => lattice(s, 1.8, 0.2, 3)); s.put(sphere(0.11, 8), c.carRed, { at: [3.5, arm + 0.2, 0] }); }),
    measured('counter', (s) => { s.put(block(1.3, 0.16, 0.5, 0.03), CRANE, { at: [-0.85, arm - 0.1, 0] }).put(block(0.6, 0.62, 0.72, 0.05), CONCRETE_DARK, { at: [-1.2, arm - 0.2, 0] }); }),
    measured('peak', (s) => { s.put(cylinder(0.06, 0.62, 0.02, 4, 0.3), CRANE, { at: [0, arm + 0.45, 0] }).put(sphere(0.1, 8), c.carRed, { at: [0, arm + 0.82, 0] }); }),
    measured('load', (s) => {
      s.put(block(0.05, 0.42, 0.05, 0.01), BLACK, { at: [2.9, arm - 0.42, 0] });
      for (const [x, y, color] of [[-0.2, 0, c.carRed], [0.22, 0, c.blue], [0, 0.24, c.yellow]] as const) s.put(block(0.4, 0.23, 0.42, 0.03), color, { at: [2.9 + x, arm - 0.98 + y, 0] });
    }),
  ];
  return {
    kind: 'crane', ...assemble(parts),
    size: { x: 1.6, y: top + 0.6, z: 1.6 },
    hitHeight: 1.1,
    bits: [CRANE, CRANE, CONCRETE, c.metalDark],
    stages: [
      { release: ['load', 'cab'], launch: { forward: 1.6, up: 4.5, spread: 2, spin: 6 }, bricks: 3, lean: 0.08 },
      { release: ['armFar', 'counter', 'peak'], launch: { forward: 1.6, up: 5, spread: 2.4, spin: 4 }, bricks: 2, lean: 0.17 },
      { release: 'all', launch: { forward: 2.8, up: 5.4, spread: 2.8, spin: 5 }, bricks: 3 },
    ],
    remains: ['foot'],
    toughness: 8,
    fragmentLifetime: 3.8, rebuildDelay: 9, rebuildTime: 1.4,
  };
}

/** A house that is not finished yet: pillars, floors and iron rods sticking out. It comes down one floor at a time, like the finished ones. */
export function createFrameDef(): DestructibleDef {
  const w = 4.2, d = 3.2, storey = 1.6, slab = 0.2, floors = [0, 1];
  const level = (n: number): PartSpec[] => {
    const y = n * storey;
    return [
      ...SIDES.flatMap((a) => SIDES.map((b) => measured(`pillar${n}${a}${b}`, (s) => { s.put(block(0.34, storey - slab, 0.34, 0.03), CONCRETE_DARK, { at: [a * (w / 2 - 0.25), y + (storey - slab) / 2, b * (d / 2 - 0.25)] }); }))),
      ...SIDES.map((a) => measured(`floor${n}${a}`, (s) => {
        s.put(block(w / 2 - 0.01, slab, d, 0.04), CONCRETE, { at: [(a * w) / 4, y + storey - slab / 2, 0] });
        // The first few bricks of a wall, and what is needed for the next.
        if (n === 0) for (let i = 0; i < 3; i++) s.put(block(0.58, 0.28, 0.26, 0.03), 0xe8703a, { at: [a * (0.5 + i * 0.6), y + 0.14, -d / 2 + 0.25] });
      })),
    ];
  };
  const top = 2 * storey, levels = floors.map(level);
  const crown = [
    ...SIDES.flatMap((a) => SIDES.map((b) => measured(`rods${a}${b}`, (s) => { for (const e of SIDES) for (const f of SIDES) s.put(shadowless(cylinder(0.03, 0.5, 0.005, 5)), 0xa85a32, { at: [a * (w / 2 - 0.25) + e * 0.1, top + 0.25, b * (d / 2 - 0.25) + f * 0.1] }); }))),
    measured('pallet', (s) => { for (let i = 0; i < 4; i++) s.put(block(0.5, 0.26, 0.5, 0.03), i === 3 ? c.white : 0xe8703a, { at: [-0.3 + (i % 3) * 0.52 - (i === 3 ? -0.26 : 0), top + 0.13 + (i === 3 ? 0.27 : 0), -0.2] }); }),
    measured('mixer', (s) => { s.put(cylinder(0.3, 0.5, 0.06, 12, 0.22), c.orange, { at: [1.1, top + 0.42, 0.5], rotate: [0.5, 0, 0.4] }).put(block(0.5, 0.2, 0.5, 0.03), c.metalDark, { at: [1.1, top + 0.1, 0.5] }); }),
  ];
  return {
    kind: 'frame', ...assemble([...levels.flat(), ...crown]),
    size: { x: w, y: top + 0.5, z: d },
    hitHeight: 1.0,
    bits: [CONCRETE, 0xe8703a, CONCRETE_DARK, c.orange],
    stages: [
      ...levels.map((parts) => ({ release: parts.map((p) => p.name), launch: { forward: 0.8, up: 4.8, spread: 4, spin: 5 }, bricks: 4, sink: storey })),
      { release: 'all', launch: { forward: 2, up: 7, spread: 3, spin: 8 }, bricks: 4 },
    ],
    toughness: 10,
    fragmentLifetime: 3.4, rebuildDelay: 9, rebuildTime: 1.5,
  };
}

/** Three concrete pipes along z, one on top of two. They roll. */
export function createPipesDef(): DestructibleDef {
  const r = 0.46, length = 2.1;
  return {
    kind: 'pipes',
    ...assemble([[-0.48, r], [0.48, r], [0, r + 0.82]].map(([x, y], i) => measured(`pipe${i}`, (s) => {
      s.put(cylinder(r, length, 0.03, 20), i === 2 ? CONCRETE : CONCRETE_DARK, { at: [x!, y!, 0], rotate: FACE_Z });
      for (const k of SIDES) s.put(shadowless(new THREE.CircleGeometry(r * 0.76, 20)), BLACK, { at: [x!, y!, k * (length / 2 + 0.004)], rotate: [0, k > 0 ? 0 : Math.PI, 0] });
    }, 'wheel'))),
    size: { x: 1.9, y: 1.7, z: length },
    hitHeight: 0.8,
    bits: [CONCRETE, CONCRETE_DARK, CONCRETE],
    stages: [{ release: 'all', launch: { forward: 4.4, up: 4, spread: 2.6, spin: 5 }, bricks: 2 }],
    toughness: 6,
    fragmentLifetime: 4, rebuildDelay: 6.5, rebuildTime: 0.8,
  };
}

/** Knocked over by just running into it. */
export function createConeDef(): DestructibleDef {
  return {
    kind: 'cone',
    ...assemble([
      measured('cone', (s) => {
        s.put(block(0.56, 0.08, 0.56, 0.03), c.barrierOrange, { at: [0, 0.04, 0] }).put(cylinder(0.05, 0.66, 0.015, 12, 0.22), c.barrierOrange, { at: [0, 0.41, 0] });
        s.put(cylinder(0.125, 0.15, 0.005, 12, 0.165), c.white, { at: [0, 0.44, 0] });
      }),
    ]),
    size: { x: 0.5, y: 0.75, z: 0.5 },
    hitHeight: 0.4,
    bits: [c.barrierOrange, c.white],
    stages: [{ release: 'all', launch: { forward: 4.4, up: 6, spread: 1, spin: 10 } }],
    fragile: true,
    toughness: 2.5,
    fragmentLifetime: 2.6, rebuildDelay: 5.5, rebuildTime: 0.4,
  };
}

/** A striped barrier along x around the building site. */
export const BARRIER_LENGTH = 1.9;
export function createBarrierDef(): DestructibleDef {
  const stripes = 5, w = (BARRIER_LENGTH - 0.1) / stripes;
  return {
    kind: 'barrier',
    ...assemble([
      ...[0.42, 0.82].map((y, i) => measured(`plank${i}`, (s) => { for (let k = 0; k < stripes; k++) s.put(block(w, 0.24, 0.1, 0.02), (k + i) % 2 ? c.white : c.barrierOrange, { at: [(k - (stripes - 1) / 2) * w, y, 0.06] }); })),
      ...SIDES.map((k) => measured(`leg${k}`, (s) => {
        s.put(block(0.12, 1.0, 0.1, 0.02), c.metalDark, { at: [k * 0.7, 0.5, -0.04] }).put(block(0.16, 0.08, 0.56, 0.02), c.metalDark, { at: [k * 0.7, 0.04, 0] });
        s.put(cylinder(0.08, 0.13, 0.03, 8), c.yellow, { at: [k * 0.7, 0.98, -0.02], rotate: FACE_X });
      })),
    ]),
    size: { x: BARRIER_LENGTH, y: 1.05, z: 0.3 },
    hitHeight: 0.6,
    bits: [c.barrierOrange, c.white],
    stages: [{ release: 'all', launch: { forward: 3.6, up: 4.8, spread: 1.6, spin: 9 } }],
    fragile: true,
    toughness: 2.8,
    fragmentLifetime: 2.8, rebuildDelay: 6, rebuildTime: 0.6,
  };
}
