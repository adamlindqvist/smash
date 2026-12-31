import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createBuster, createBusterGeometry } from '../src/character/busterModel';
import { triangleCount } from '../src/render/geometry';
import { isLookName, LOOK_NAMES, looks } from '../src/character/looks';

const color = (g: THREE.BufferGeometry) => g.getAttribute('color') as THREE.BufferAttribute;
const colors = (g: THREE.BufferGeometry) => color(g).array;

describe('looks', () => {
  it('repaints Buster without building anything new', () => {
    const { mesh, setLook } = createBuster(new THREE.MeshBasicMaterial()), { geometry } = mesh, before = color(geometry).version;
    setLook(looks.pink);
    expect(mesh.geometry).toBe(geometry);
    expect(color(geometry).version).toBeGreaterThan(before);
    expect(colors(geometry)).toEqual(colors(createBusterGeometry(looks.pink)));
    setLook(looks.green);
    expect(colors(geometry)).toEqual(colors(createBusterGeometry()));
  });

  it('gives friends a simpler figure that can be repainted as well', () => {
    const full = createBuster(new THREE.MeshBasicMaterial()), friend = createBuster(new THREE.MeshBasicMaterial(), looks.green, true);
    console.info('friend triangles:', triangleCount(friend.mesh.geometry));
    expect(triangleCount(friend.mesh.geometry)).toBeLessThan(triangleCount(full.mesh.geometry) * 0.65);
    friend.setLook(looks.red);
    expect(colors(friend.mesh.geometry).every(Number.isFinite)).toBe(true);
  });

  it('keeps all skins far enough apart to tell two players from each other', () => {
    const rgb = (hex: number) => { const { r, g, b } = new THREE.Color(hex).convertLinearToSRGB(); return [r, g, b]; };
    for (const a of LOOK_NAMES) for (const b of LOOK_NAMES) if (a < b) {
      const p = rgb(looks[a].skin), q = rgb(looks[b].skin);
      expect(Math.hypot(...p.map((v, i) => v - q[i]!)), `${a} and ${b}`).toBeGreaterThan(0.25);
    }
  });

  it('does not trust what was stored', () => {
    expect(isLookName('blue')).toBe(true);
    for (const bad of ['brown', 'toString', null, 3]) expect(isLookName(bad)).toBe(false);
  });
});
