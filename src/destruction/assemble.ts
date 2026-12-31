import * as THREE from 'three';
import { Sculpt } from '../render/geometry';
import type { PartDef } from './types';

export interface PartSpec {
  name: string;
  /** The part's own centre, in object space. */
  at: [number, number, number];
  shape?: PartDef['shape'];
  /** Adds the pieces, positioned in object space. */
  build: (s: Sculpt) => void;
}

/** Builds an object twice from one description: as loose parts, and merged into a single mesh. */
export function assemble(specs: readonly PartSpec[]): { whole: THREE.BufferGeometry; parts: PartDef[] } {
  const whole = new Sculpt();
  for (const spec of specs) spec.build(whole);
  return {
    whole: whole.build(),
    parts: specs.map(({ name, at: [x, y, z], shape = 'box', build }) => {
      const s = new Sculpt();
      s.group({ at: [-x, -y, -z] }, () => build(s));
      return { name, geometry: s.build(), at: new THREE.Vector3(x, y, z), shape };
    }),
  };
}

/** A copy of a geometry with some vertex colours exchanged: five cars from one model. */
export function repaint(geometry: THREE.BufferGeometry, changes: readonly (readonly [from: number, to: number])[]): THREE.BufferGeometry {
  const g = geometry.clone(), color = g.attributes.color as THREE.BufferAttribute;
  const pairs = changes.map(([from, to]) => [new THREE.Color(from), new THREE.Color(to)] as const);
  for (let i = 0; i < color.count; i++) {
    for (const [from, to] of pairs) {
      if (Math.abs(color.getX(i) - from.r) + Math.abs(color.getY(i) - from.g) + Math.abs(color.getZ(i) - from.b) > 0.002) continue;
      color.setXYZ(i, to.r, to.g, to.b);
      break;
    }
  }
  return g;
}
