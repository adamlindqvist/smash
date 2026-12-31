import * as THREE from 'three';
import { palette as c } from '../../config/palette';
import { repaint } from '../assemble';
import type { DestructibleDef } from '../types';
import { cylinder, extrude, insideOut, knob, openBottom, roundedBox, Sculpt, sphere, taperedBox } from '../../render/geometry';

export const CAR_PARTS = [
  'chassis', 'nose', 'hood', 'cabin', 'roof', 'trunk', 'doorL', 'doorR',
  'bumperFront', 'bumperRear', 'wheelFL', 'wheelFR', 'wheelRL', 'wheelRR',
] as const;
export type CarPartName = (typeof CAR_PARTS)[number];

export interface CarPart {
  name: CarPartName;
  geometry: THREE.BufferGeometry;
  /** Where the part sits on the intact car. The car faces +x and stands on y = 0. */
  at: THREE.Vector3;
}

export interface CarGeometry {
  /** The intact car as one mesh. */
  whole: THREE.BufferGeometry;
  /** Windows, positioned relative to the car. Moves with the cabin part. */
  glass: THREE.BufferGeometry;
  parts: CarPart[];
  /** Replaces the hood after the first hit. */
  crumpledHood: THREE.BufferGeometry;
}

const WIDTH = 1.46, REAR_AXLE = -0.8, FRONT_AXLE = 0.74, ARCH = 0.37, SILL = 0.3;
const SIDES = [1, -1] as const; // +z is the car's right-hand side when it faces +x

const partPositions: Record<CarPartName, [number, number, number]> = {
  chassis: [0, 0.6, 0], nose: [0.86, 0.56, 0], hood: [0.78, 0.84, 0], cabin: [-0.2, 1.17, 0], roof: [-0.27, 1.56, 0],
  trunk: [-0.88, 0.62, 0], doorL: [-0.04, 0.59, -0.61], doorR: [-0.04, 0.59, 0.61],
  bumperFront: [1.27, 0.27, 0], bumperRear: [-1.27, 0.28, 0],
  wheelFL: [FRONT_AXLE, 0.3, -0.67], wheelFR: [FRONT_AXLE, 0.3, 0.67], wheelRL: [REAR_AXLE, 0.3, -0.67], wheelRR: [REAR_AXLE, 0.3, 0.67],
};

function chassis(s: Sculpt): void {
  s.put(roundedBox(2.5, 0.16, 1.22, 0.05), c.chassis, { at: [0, 0.27, 0] });
  s.put(roundedBox(0.95, 0.12, 1.14, 0.03), c.carDark, { at: [-0.18, 0.46, 0] });
  for (const z of [-0.28, 0.28]) for (const x of [0, -0.52]) {
    s.put(roundedBox(0.32, 0.2, 0.42, 0.06), c.carRed, { at: [x, 0.72, z] });
    s.put(roundedBox(0.13, 0.42, 0.42, 0.06), c.carRed, { at: [x - 0.18, 0.86, z] });
  }
}

function fenders(s: Sculpt, side: THREE.Shape, axle: number): void {
  const flare = new THREE.Shape();
  flare.absarc(0, 0, 0.47, 0, Math.PI, false).lineTo(-0.36, 0).absarc(0, 0, 0.36, Math.PI, 0, true).closePath();
  const panel = extrude(side, 0.24, 0.035, 6), arch = extrude(flare, 0.3, 0.045, 7);
  for (const k of SIDES) {
    s.put(panel, c.carRed, { at: [0, 0, k * (WIDTH / 2 - 0.12)] });
    s.put(arch, c.carRed, { at: [axle, 0.31, k * (WIDTH / 2 - 0.045)] });
  }
}

function nose(s: Sculpt): void {
  const side = new THREE.Shape();
  side.moveTo(0.345, SILL).lineTo(FRONT_AXLE - ARCH, SILL).absarc(FRONT_AXLE, SILL, ARCH, Math.PI, 0, true);
  side.lineTo(1.2, SILL).lineTo(1.2, 0.66).quadraticCurveTo(1.18, 0.78, 1.04, 0.8).lineTo(0.345, 0.865).closePath();
  fenders(s, side, FRONT_AXLE);
  s.put(roundedBox(0.14, 0.46, 1.3, 0.05), c.carRed, { at: [1.14, 0.56, 0] });
  s.put(roundedBox(0.66, 0.1, 1.1, 0.03), c.carDark, { at: [0.78, 0.56, 0] });
  s.put(roundedBox(0.06, 0.25, 0.7, 0.025), c.metalDark, { at: [1.225, 0.545, 0] });
  for (let i = 0; i < 4; i++) s.put(roundedBox(0.05, 0.036, 0.66, 0.014), c.metalLight, { at: [1.262, 0.455 + i * 0.06, 0] });
  for (const k of SIDES) {
    s.put(cylinder(0.2, 0.22, 0.04, 16), c.carRed, { at: [1.17, 0.6, k * 0.53], rotate: [0, 0, -Math.PI / 2] });
    s.put(cylinder(0.182, 0.05, 0.02, 16), c.metalLight, { at: [1.27, 0.6, k * 0.53], rotate: [0, 0, -Math.PI / 2] });
    s.put(sphere(0.152, 12), c.headlight, { at: [1.28, 0.6, k * 0.53], scale: [0.38, 1, 1] });
  }
}

function trunk(s: Sculpt): void {
  const side = new THREE.Shape();
  side.moveTo(-1.22, SILL).lineTo(REAR_AXLE - ARCH, SILL).absarc(REAR_AXLE, SILL, ARCH, Math.PI, 0, true);
  side.lineTo(-0.425, SILL).lineTo(-0.425, 0.875).lineTo(-1.1, 0.88).quadraticCurveTo(-1.24, 0.86, -1.25, 0.72).closePath();
  fenders(s, side, REAR_AXLE);
  s.put(roundedBox(0.42, 0.5, 1.1, 0.06), c.carRed, { at: [-1.02, 0.62, 0] });
  s.put(roundedBox(0.3, 0.1, 1.3, 0.04), c.carRed, { at: [-1.05, 0.87, 0] });
  for (const k of SIDES) s.put(roundedBox(0.05, 0.14, 0.2, 0.025), c.tailLight, { at: [-1.24, 0.7, k * 0.55] });
}

function door(s: Sculpt, k: number): void {
  s.put(roundedBox(0.745, 0.58, 0.24, 0.035), c.carRed, { at: [-0.04, 0.585, k * (WIDTH / 2 - 0.12)] });
  s.put(roundedBox(0.18, 0.075, 0.08, 0.03), c.carRed, { at: [-0.2, 0.74, k * (WIDTH / 2 + 0.03)] });
  s.put(roundedBox(0.16, 0.14, 0.14, 0.045), c.carRed, { at: [0.29, 0.92, k * (WIDTH / 2 + 0.03)] });
}

/** Window corners: bottom front, bottom rear, top front, top rear. */
const win = { y0: 0.88, y1: 1.46, z0: 0.63, z1: 0.5, xf0: 0.46, xf1: 0.1, xr0: -0.74, xr1: -0.62 };

function rod(s: Sculpt, a: THREE.Vector3Tuple, b: THREE.Vector3Tuple, thickness: number, color: number): void {
  const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), along = to.clone().sub(from);
  s.put(roundedBox(thickness, along.length() + thickness * 0.6, thickness, thickness * 0.35), color, {
    at: from.lerp(to, 0.5).toArray(),
    quaternion: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize()),
  });
}

function cabin(s: Sculpt): void {
  const { y0, y1, z0, z1, xf0, xf1, xr0, xr1 } = win;
  for (const k of SIDES) {
    rod(s, [xf0, y0, k * z0], [xf1, y1, k * z1], 0.06, c.glassRim);
    rod(s, [xf1, y1, k * z1], [xr1, y1, k * z1], 0.045, c.glassRim);
    rod(s, [xf0, y0, k * z0], [xr0, y0, k * z0], 0.045, c.glassRim);
    rod(s, [-0.2, y0, k * z0], [-0.24, y1, k * z1], 0.05, c.glassRim);
    rod(s, [-1.02, 0.86, k * 0.62], [-0.66, 1.49, k * 0.5], 0.15, c.carRed);
  }
  rod(s, [xf0, y0, -z0], [xf0, y0, z0], 0.045, c.glassRim);
  rod(s, [xf1, y1, -z1], [xf1, y1, z1], 0.045, c.glassRim);
  s.put(roundedBox(0.18, 0.11, 1.12, 0.045), c.carRed, { at: [-0.66, 1.49, 0] });
}

function glass(): THREE.BufferGeometry {
  const { y0, y1, z0, z1, xf0, xf1, xr0, xr1 } = win;
  const quads: THREE.Vector3Tuple[][] = [
    [[xf0, y0, -z0], [xf1, y1, -z1], [xf1, y1, z1], [xf0, y0, z0]],
    [[-1.02, y0, z0], [-0.72, y1, z1], [-0.72, y1, -z1], [-1.02, y0, -z0]],
    [[xf0, y0, z0], [xf1, y1, z1], [xr1, y1, z1], [xr0, y0, z0]],
    [[xr0, y0, -z0], [xr1, y1, -z1], [xf1, y1, -z1], [xf0, y0, -z0]],
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(quads.flatMap(([p, q, r, t]) => [p, q, r, p, r, t].flat() as number[]), 3));
  g.computeVertexNormals();
  return g;
}

/** Hollow shell, so the inside shows when it flips through the air. */
function roof(s: Sculpt): void {
  const top = 0.98, bottom = 1.26, h = 0.26, wall = 0.09;
  s.group({ at: partPositions.roof }, () => {
    s.put(openBottom(taperedBox([top, top], [bottom, bottom], h, 0.06)), c.carRed);
    s.put(insideOut(openBottom(taperedBox([top - wall, top - wall], [bottom - 2 * wall, bottom - 2 * wall], h - wall, 0.03, 1))), c.carDark, { at: [0, -wall / 2, 0] });
    for (const k of SIDES) {
      s.put(roundedBox(bottom - 0.02, 0.05, wall, 0.02), c.carRed, { at: [0, -h / 2, k * (bottom - wall - 0.02) / 2] });
      s.put(roundedBox(wall, 0.05, bottom - 0.02, 0.02), c.carRed, { at: [k * (bottom - wall - 0.02) / 2, -h / 2, 0] });
    }
    for (const x of [-0.3, 0, 0.3]) for (const z of [-0.26, 0.26]) s.put(knob(0.11, 0.1, 0.03, 12), c.carRed, { at: [x, h / 2 + 0.03, z] });
  });
}

const HOOD_SHARDS = [
  // x, y, z, width, depth, rotation
  [0.62, 0.93, 0.4, 0.56, 0.42, 0.1, 0.35, -0.1], [0.88, 0.8, 0.1, 0.6, 0.32, -0.3, 0.7, 0.22],
  [0.58, 0.97, -0.08, 0.5, 0.38, 0.22, -0.25, 0.16], [0.9, 0.9, -0.3, 0.58, 0.42, -0.18, -0.45, 0.42],
  [0.56, 1.02, -0.46, 0.42, 0.34, 0.3, 0.3, 0.1], [1.02, 0.74, 0.34, 0.34, 0.26, 0.35, 0.9, -0.25],
  [1.02, 0.82, -0.52, 0.32, 0.28, 0.3, 0.2, 0.75],
] as const;

function crumpledHood(s: Sculpt): void {
  for (const [x, y, z, w, d, rx, ry, rz] of HOOD_SHARDS) s.put(roundedBox(w, 0.13, d, 0.032), c.carRed, { at: [x, y, z], rotate: [rx, ry, rz] });
}

function wheel(s: Sculpt, at: THREE.Vector3Tuple): void {
  const R = 0.3, W = 0.24, lie: THREE.Vector3Tuple = [Math.PI / 2, 0, 0];
  s.group({ at }, () => {
    s.put(cylinder(R, W, 0.05, 18), c.tyre, { rotate: lie });
    const tread = new THREE.BoxGeometry(0.1, 0.03, W * 0.42);
    for (let i = 0; i < 9; i++) for (const k of SIDES) {
      const a = ((i + (k > 0 ? 0.5 : 0)) / 9) * Math.PI * 2;
      s.put(tread, c.tyre, { at: [Math.cos(a) * R, Math.sin(a) * R, k * W * 0.24], rotate: [0, 0, a + Math.PI / 2] });
    }
    s.put(cylinder(R * 0.62, W + 0.03, 0.02, 14), c.metal, { rotate: lie });
    s.put(cylinder(R * 0.46, W + 0.034, 0.005, 14), c.metalDark, { rotate: lie });
    s.put(cylinder(R * 0.3, W + 0.09, 0.025, 8), c.metalLight, { rotate: lie });
  });
}

/** What makes a taxi of it: a sign on the roof, and a row of black and white squares on the doors. */
function taxiPart(s: Sculpt, name: CarPartName): void {
  if (name === 'roof') s.put(roundedBox(0.3, 0.24, 0.72, 0.06), c.white, { at: [-0.27, 1.8, 0] }).put(roundedBox(0.32, 0.1, 0.56, 0.02), c.orange, { at: [-0.27, 1.8, 0] });
  const k = name === 'doorL' ? -1 : 1;
  if (name === 'doorL' || name === 'doorR') for (let i = 0; i < 12; i++) s.put(new THREE.PlaneGeometry(0.11, 0.08), (i + (i >> 1)) % 2 ? c.white : c.ink, { at: [-0.32 + (i >> 1) * 0.112, 0.52 + (i % 2) * 0.08, k * (WIDTH / 2 + 0.003)], rotate: [0, k > 0 ? 0 : Math.PI, 0] });
}

function sculptPart(s: Sculpt, name: CarPartName): void {
  switch (name) {
    case 'chassis': return chassis(s);
    case 'nose': return nose(s);
    case 'hood': s.put(roundedBox(0.72, 0.13, 1.16, 0.05), c.carRed, { at: partPositions.hood }); return;
    case 'cabin': return cabin(s);
    case 'roof': return roof(s);
    case 'trunk': return trunk(s);
    case 'doorL': return door(s, -1);
    case 'doorR': return door(s, 1);
    case 'bumperFront': for (const k of SIDES) s.put(roundedBox(0.3, 0.25, 0.8, 0.07), c.carRed, { at: [1.27, 0.27, k * 0.402] }); return;
    case 'bumperRear': for (const k of SIDES) s.put(roundedBox(0.24, 0.22, 0.78, 0.06), c.carRed, { at: [-1.27, 0.28, k * 0.39] }); return;
    default: return wheel(s, partPositions[name]);
  }
}

export function createCarGeometry(taxi = false): CarGeometry {
  const whole = new Sculpt(), sculpt = (s: Sculpt, name: CarPartName) => { sculptPart(s, name); if (taxi) taxiPart(s, name); };
  for (const name of CAR_PARTS) sculpt(whole, name);
  const centred = (name: CarPartName, build: (s: Sculpt) => void) => {
    const s = new Sculpt(), [x, y, z] = partPositions[name];
    s.group({ at: [-x, -y, -z] }, () => build(s));
    return s.build();
  };
  return {
    whole: whole.build(),
    glass: glass(),
    parts: CAR_PARTS.map((name) => ({ name, geometry: centred(name, (s) => sculpt(s, name)), at: new THREE.Vector3(...partPositions[name]) })),
    crumpledHood: centred('hood', crumpledHood),
  };
}

const models: { car?: CarGeometry; taxi?: CarGeometry } = {};

/** Cars share one model; only the paint differs. */
export function createCarDef(paint: number = c.carRed, model: keyof typeof models = 'car'): DestructibleDef {
  const g = (models[model] ??= createCarGeometry(model === 'taxi')), dark = new THREE.Color(paint).multiplyScalar(0.35).getHex();
  const painted = (geometry: THREE.BufferGeometry) => (paint === c.carRed ? geometry : repaint(geometry, [[c.carRed, paint], [c.carDark, dark]]));
  return {
    kind: 'car',
    whole: painted(g.whole),
    parts: g.parts.map(({ name, geometry, at }) => ({ name, geometry: painted(geometry), at, shape: name.startsWith('wheel') ? 'wheel' : 'box' })),
    glass: { geometry: g.glass, part: 'cabin' },
    size: { x: 2.8, y: 1.7, z: 1.55 },
    hitHeight: 0.95,
    bits: [paint, paint, paint, c.yellow, c.metalLight],
    stages: [
      // First punch: the picture from reference/0-malbild.png.
      { release: ['roof'], releaseFarthest: 'wheel', replace: { hood: painted(g.crumpledHood) }, launch: { forward: 2.2, up: 8.4, spread: 1.8, spin: 6 }, bricks: 3 },
      // Second punch: everything goes.
      { release: 'all', launch: { forward: 1.9, up: 7.6, spread: 4.4, spin: 9 }, bricks: 4 },
    ],
    toughness: 6.5,
    fragmentLifetime: 3.5,
    rebuildDelay: 5,
    rebuildTime: 0.75,
  };
}

/** Loose 1x1 and 2x1 bricks. */
export function createBrickGeometry(size: 1 | 2, color: number): THREE.BufferGeometry {
  const s = new Sculpt(), u = 0.32;
  s.put(roundedBox(size * u, 0.28, u, 0.03), color);
  for (let i = 0; i < size; i++) s.put(knob(u * 0.31, 0.09, 0.025, 10), color, { at: [(i - (size - 1) / 2) * u, 0.175, 0] });
  return s.build();
}
