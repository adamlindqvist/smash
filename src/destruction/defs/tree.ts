import * as THREE from 'three';
import { palette as c } from '../../config/palette';
import { cylinder, extrude, layFlat, roundedBox, type Sculpt } from '../../render/geometry';
import { assemble, type PartSpec } from '../assemble';
import type { DestructibleDef } from '../types';

/** Radius, height of centre, thickness and turn of every layer of leaves. */
const LAYERS = [[1.0, 1.5, 0.42, 0.2], [0.78, 1.93, 0.45, 0.9], [0.56, 2.38, 0.46, 0.5]] as const;

function halfDisc(r: number, thickness: number): THREE.BufferGeometry {
  const inset = 0.045, s = new THREE.Shape();
  s.moveTo(-r + inset, inset).lineTo(r - inset, inset).absarc(0, 0, r - inset, 0.05, Math.PI - 0.05, false).closePath();
  return layFlat(extrude(s, thickness, inset, 16));
}

interface Foliage { light: number; dark: number }

function leaves(s: Sculpt, layer: number, half: number, color: number): void {
  const [r, y, thickness, turn] = LAYERS[layer]!, inner = LAYERS[layer + 1]?.[0] ?? 0.32, ring = (r + inner) / 2, count = [5, 4, 3][layer]!;
  s.group({ at: [0, y, 0], rotate: [0, turn + half * Math.PI, 0] }, () => {
    s.put(halfDisc(r, thickness), color);
    for (let i = 0; i < count; i++) {
      const a = ((i + 0.5) / count) * Math.PI;
      s.put(cylinder(0.11, 0.1, 0.03, 10), color, { at: [Math.cos(a) * ring, thickness / 2 + 0.04, -Math.sin(a) * ring] });
    }
  });
}

function parts({ light, dark }: Foliage): PartSpec[] {
  const trunk = (i: number): PartSpec => ({
    name: `trunk${i}`, at: [0, 0.2 + i * 0.4, 0],
    build: (s) => {
      s.put(roundedBox(0.5, 0.39, 0.5, 0.035), i % 2 ? c.trunkDark : c.trunk, { at: [0, 0.2 + i * 0.4, 0] });
    },
  });
  return [
    trunk(0), trunk(1), trunk(2),
    {
      name: 'under', at: [0, 1.22, 0],
      build: (s) => { for (const [x, z] of [[0.45, 0.28], [-0.42, 0.36], [0.28, -0.45], [-0.36, -0.36]] as const) s.put(roundedBox(0.46, 0.25, 0.4, 0.05), dark, { at: [x, 1.24, z] }); },
    },
    ...LAYERS.flatMap(([r, y, , turn], layer) => [0, 1].map((half): PartSpec => {
      const a = turn + half * Math.PI + Math.PI / 2; // the flat side runs through the trunk
      return { name: `leaves${layer}${half}`, at: [Math.cos(a) * r * 0.42, y, -Math.sin(a) * r * 0.42], build: (s) => leaves(s, layer, half, light) };
    })),
    {
      name: 'top', at: [0, 2.8, 0],
      build: (s) => { s.put(cylinder(0.33, 0.4, 0.05, 20), light, { at: [0, 2.8, 0] }).put(cylinder(0.11, 0.1, 0.03, 10), light, { at: [0, 3.04, 0] }); },
    },
  ];
}

export function createTreeDef(foliage: Foliage = { light: c.leaf, dark: c.leafDark }): DestructibleDef {
  return {
    kind: 'tree', ...assemble(parts(foliage)),
    size: { x: 0.9, y: 2.6, z: 0.9 },
    hitHeight: 1.0,
    bits: [foliage.light, foliage.light, foliage.dark, c.trunk],
    stages: [
      { release: ['top', 'leaves20', 'leaves21'], launch: { forward: 1.6, up: 5.5, spread: 1.6, spin: 5 }, lean: 0.16 },
      { release: 'all', launch: { forward: 2.4, up: 5.8, spread: 3, spin: 7 } },
    ],
    toughness: 7.5,
    fragmentLifetime: 3.4, rebuildDelay: 7, rebuildTime: 0.9,
  };
}
