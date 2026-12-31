import { palette as c } from '../../config/palette';
import { cylinder, extrude, knob, roundedBox, type Sculpt, sphere } from '../../render/geometry';
import * as THREE from 'three';
import { assemble, type PartSpec } from '../assemble';
import type { DestructibleDef } from '../types';

const LIE_X: [number, number, number] = [Math.PI / 2, 0, 0], LIE_Z: [number, number, number] = [0, 0, Math.PI / 2];

/** Streetlight. The arm reaches out along +z. */
export function createLampDef(): DestructibleDef {
  const pole = (name: string, y0: number, y1: number): PartSpec => ({
    name, at: [0, (y0 + y1) / 2, 0], build: (s) => { s.put(cylinder(0.085, y1 - y0, 0.02, 10), c.lampPost, { at: [0, (y0 + y1) / 2, 0] }); },
  });
  return {
    kind: 'lamp',
    ...assemble([
      { name: 'foot', at: [0, 0.2, 0], build: (s) => { s.put(cylinder(0.27, 0.2, 0.05, 14), c.lampPost, { at: [0, 0.1, 0] }).put(cylinder(0.15, 0.3, 0.04, 12), c.lampPost, { at: [0, 0.3, 0] }); } },
      pole('poleLow', 0.42, 1.5), pole('poleMiddle', 1.5, 2.6),
      { name: 'ring', at: [0, 2.6, 0], build: (s) => { s.put(cylinder(0.14, 0.15, 0.03, 12), c.yellow, { at: [0, 2.6, 0] }); } },
      pole('poleHigh', 2.68, 3.5),
      {
        name: 'head', at: [0, 3.5, 0.55],
        build: (s) => {
          s.put(cylinder(0.07, 0.95, 0.02, 9), c.lampPost, { at: [0, 3.52, 0.42], rotate: LIE_X });
          s.put(cylinder(0.14, 0.24, 0.04, 14, 0.34), c.lampPost, { at: [0, 3.46, 0.88] });
          s.put(sphere(0.2, 14), c.lampGlow, { at: [0, 3.33, 0.88] });
        },
      },
    ]),
    size: { x: 0.6, y: 3.4, z: 0.6 },
    hitHeight: 1.0,
    bits: [c.lampPost, c.yellow, c.lampGlow],
    stages: [
      { release: ['head'], launch: { forward: 2.4, up: 3.5, spread: 1, spin: 6 }, lean: 0.42 },
      { release: 'all', launch: { forward: 3.6, up: 4.6, spread: 1.6, spin: 6 } },
    ],
    toughness: 5.5,
    fragmentLifetime: 3.4, rebuildDelay: 6.5, rebuildTime: 0.8,
  };
}

/** Fire hydrant: shoots straight up and leaves a fountain behind. */
export function createHydrantDef(): DestructibleDef {
  const red = 0xdf1d18;
  const side = (s: Sculpt, k: number) => s.put(cylinder(0.1, 0.16, 0.03, 12), red, { at: [k * 0.22, 0.5, 0], rotate: LIE_Z }).put(cylinder(0.065, 0.1, 0.02, 10), c.yellow, { at: [k * 0.33, 0.5, 0], rotate: LIE_Z });
  return {
    kind: 'hydrant',
    ...assemble([
      { name: 'stub', at: [0, 0.06, 0], build: (s) => { s.put(cylinder(0.27, 0.12, 0.03, 16), red, { at: [0, 0.06, 0] }).put(cylinder(0.12, 0.1, 0.02, 10), c.metalDark, { at: [0, 0.12, 0] }); } },
      {
        name: 'body', at: [0, 0.52, 0],
        build: (s) => {
          s.put(cylinder(0.195, 0.56, 0.03, 16), red, { at: [0, 0.42, 0] }).put(cylinder(0.235, 0.06, 0.02, 16), red, { at: [0, 0.22, 0] });
          s.put(cylinder(0.125, 0.16, 0.03, 14), red, { at: [0, 0.48, 0.2], rotate: LIE_X }).put(cylinder(0.07, 0.08, 0.02, 10), c.yellow, { at: [0, 0.48, 0.31], rotate: LIE_X });
          side(s, 1);
          side(s, -1);
        },
      },
      { name: 'cap', at: [0, 0.82, 0], build: (s) => { s.put(cylinder(0.245, 0.08, 0.03, 16), c.yellow, { at: [0, 0.7, 0] }).put(sphere(0.2, 14), red, { at: [0, 0.75, 0] }).put(cylinder(0.07, 0.1, 0.025, 10), c.yellow, { at: [0, 0.97, 0] }); } },
    ]),
    size: { x: 0.6, y: 1, z: 0.6 },
    hitHeight: 0.6,
    bits: [red, red, c.yellow, c.water],
    stages: [{ release: 'all', launch: { forward: 1.2, up: 14, spread: 0.8, spin: 9 } }],
    remains: ['stub'],
    toughness: 6,
    fountain: 5,
    fragmentLifetime: 3.6, rebuildDelay: 6.5, rebuildTime: 0.6,
  };
}

/** A stretch of white picket fence along x. He runs straight through it. */
export const FENCE_LENGTH = 1.75;
export function createFenceDef(): DestructibleDef {
  const w = 0.095, shape = new THREE.Shape(), pickets = 5, step = FENCE_LENGTH / pickets;
  shape.moveTo(-w, 0).lineTo(w, 0).lineTo(w, 0.7).absarc(0, 0.7, w, 0, Math.PI, false).closePath();
  const picket = extrude(shape, 0.13, 0.02, 5);
  return {
    kind: 'fence',
    ...assemble(Array.from({ length: pickets }, (_, i): PartSpec => {
      const x = (i - (pickets - 1) / 2) * step;
      return {
        name: `picket${i}`, at: [x, 0.42, 0],
        build: (s) => { s.put(picket, c.white, { at: [x, 0.02, 0] }); for (const y of [0.26, 0.56]) s.put(roundedBox(step, 0.1, 0.07, 0.02), c.white, { at: [x, y, -0.06] }); },
      };
    })),
    size: { x: FENCE_LENGTH, y: 0.85, z: 0.24 },
    hitHeight: 0.5,
    bits: [c.white],
    stages: [{ release: 'all', launch: { forward: 3.4, up: 4.4, spread: 1.4, spin: 9 } }],
    fragile: true,
    toughness: 2.5,
    fragmentLifetime: 2.8, rebuildDelay: 6, rebuildTime: 0.6,
  };
}

/** A pile of big loose building bricks, begging to be run into. */
export function createStackDef(variant: number): DestructibleDef {
  const u = 0.42, h = 0.4, colors = [c.carRed, c.blue, c.yellow, c.purple, c.orange, c.teal, c.white];
  // Columns, rows, x, layer, z.
  const plans = [
    [[2, 2, -0.42, 0, 0], [2, 2, 0.42, 0, 0], [4, 2, 0, 1, 0], [2, 2, -0.3, 2, 0], [2, 2, 0.54, 2, 0], [2, 2, 0.1, 3, 0], [2, 2, 0.1, 4, 0]],
    [[4, 2, 0, 0, 0.42], [4, 2, 0, 0, -0.42], [2, 4, 0, 1, 0], [2, 2, 0, 2, 0.2], [4, 2, 0.2, 3, 0.1]],
    [[2, 2, 0, 0, 0], [2, 2, 0, 1, 0], [2, 2, 0, 2, 0], [2, 2, 0, 3, 0], [2, 2, 0, 4, 0], [2, 2, 0, 5, 0]],
  ] as const;
  const plan = plans[variant % plans.length]!, height = (Math.max(...plan.map((p) => p[3])) + 1) * h;
  return {
    kind: 'bricks',
    ...assemble(plan.map(([nx, nz, x, layer, z], i): PartSpec => ({
      name: `brick${i}`, at: [x, (layer + 0.5) * h, z],
      build: (s) => {
        const color = colors[(i + variant * 2) % colors.length]!;
        s.put(roundedBox(nx * u - 0.015, h - 0.01, nz * u - 0.015, 0.035), color, { at: [x, (layer + 0.5) * h, z] });
        for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) s.put(knob(0.125, 0.1, 0.03, 9), color, { at: [x + (a - (nx - 1) / 2) * u, (layer + 1) * h + 0.035, z + (b - (nz - 1) / 2) * u] });
      },
    }))),
    size: { x: variant === 2 ? 0.86 : 1.7, y: height, z: variant === 1 ? 1.7 : 0.86 },
    hitHeight: 0.8,
    bits: [c.carRed, c.blue, c.yellow, c.purple],
    stages: [{ release: 'all', launch: { forward: 4, up: 4.6, spread: 2.4, spin: 8 } }],
    fragile: true,
    toughness: 3.5,
    fragmentLifetime: 3.6, rebuildDelay: 6, rebuildTime: 0.8,
  };
}
