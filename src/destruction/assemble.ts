import * as THREE from 'three';
import { Sculpt } from '../render/geometry';
import type { PartDef } from './types';

/** Things are a little darker near the ground, where the lawn and road keep the sky's light out. */
function shade(geometry: THREE.BufferGeometry, offsetY: number): THREE.BufferGeometry {
  const p = geometry.attributes.position!, color = geometry.attributes.color as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const t = Math.min(1, Math.max(0, (p.getY(i) + offsetY) / 1.1)), k = 0.74 + 0.26 * Math.sqrt(t);
    color.setXYZ(i, color.getX(i) * k, color.getY(i) * k, color.getZ(i) * k);
  }
  return geometry;
}

export interface PartSpec {
  name: string;
  /** The part's own centre, in object space. */
  at: [number, number, number];
  shape?: PartDef['shape'];
  /** Adds the pieces, positioned in object space. */
  build: (s: Sculpt) => void;
}

/** A part whose centre is found by measuring it. */
export function measured(name: string, build: (s: Sculpt) => void, shape: PartDef['shape'] = 'box'): PartSpec {
  const s = new Sculpt();
  build(s);
  const g = s.build();
  g.computeBoundingBox();
  const { x, y, z } = g.boundingBox!.getCenter(new THREE.Vector3());
  g.dispose();
  return { name, at: [x, y, z], shape, build };
}

/** Builds an object twice from one description: as loose parts, and merged into a single mesh. */
export function assemble(specs: readonly PartSpec[]): { whole: THREE.BufferGeometry; parts: PartDef[] } {
  const whole = new Sculpt();
  for (const spec of specs) spec.build(whole);
  return {
    whole: shade(whole.build(), 0),
    parts: specs.map(({ name, at: [x, y, z], shape = 'box', build }) => {
      const s = new Sculpt();
      s.group({ at: [-x, -y, -z] }, () => build(s));
      return { name, geometry: shade(s.build(), y), at: new THREE.Vector3(x, y, z), shape };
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
