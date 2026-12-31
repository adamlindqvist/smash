import * as THREE from 'three';
import { palette as c } from '../config/palette';
import { cylinder, extrude, roundedBox, Sculpt, sphere } from '../render/geometry';
import type { Materials } from '../render/materials';
import { BUOY_LINE, HEDGE_LINE, shoreline, WATER_LEVEL } from './layout';

/** How far the water rises and sinks at the shore, and how fast. */
const SWELL = 0.022, SWELL_RATE = 0.9;

/** A net that follows the shoreline: closely spaced near the sand, wide open towards the horizon. */
function surface(): THREE.BufferGeometry {
  const out = [-1.6, 0, 1.5, 4, 9, 20, 48], rows = 56, north = -80, south = 40, position: number[] = [], normal: number[] = [], shore: number[] = [], index: number[] = [];
  for (let r = 0; r <= rows; r++) for (const d of out) {
    const z = north + ((south - north) * r) / rows;
    position.push(shoreline(z) + d, 0, z);
    normal.push(0, 1, 0);
    shore.push(d);
  }
  const w = out.length;
  for (let r = 0; r < rows; r++) for (let i = 0; i < w - 1; i++) { const a = r * w + i, b = a + w; index.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('shore', new THREE.Float32BufferAttribute(shore, 1));
  g.setIndex(index);
  return g;
}

/**
 * Solid, shiny toy water. Being opaque it costs no more than a lawn; the change from turquoise to blue makes
 * it look deep, and cartoon foam drifts towards the sand.
 */
function waterMaterial(time: { value: number }): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.24 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.time = time;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float shore;\nvarying vec2 vSea;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSea = vec2(shore, position.z);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float time;
        varying vec2 vSea;
        vec3 seaColor() {
          float d = vSea.x, z = vSea.y, soft = max(fwidth(d), 0.004);
          vec3 c = mix(vec3(.17, .74, .74), vec3(.03, .42, .80), smoothstep(-.2, 5., d));
          c = mix(c, vec3(.015, .24, .66), smoothstep(5., 20., d));
          // Lines of foam: broken up, bent, and thinner the farther out they are.
          float bend = .32 * sin(z * .55 + time * .3) + .2 * sin(z * 1.3 - time * .2), p = (d + bend) * .42 + time * .16, row = floor(p);
          float line = abs(fract(p) - .5) / .42, width = .075 + .05 * sin(z * 1.1 + row * 2.4);
          float gaps = smoothstep(-.1, .25, sin(z * .8 + row * 4.1) + .35 * sin(z * 2.1 + row));
          float foam = (1. - smoothstep(width - soft, width + soft, line)) * gaps * smoothstep(.7, 1.6, d) * (1. - smoothstep(12., 17., d)) * .85;
          // And a frothy edge where the water meets the sand.
          float edge = .2 + .09 * sin(z * 2.6 + time * .7) + .06 * sin(z * 5.3 - time) - .22 * sin(time * ${SWELL_RATE.toFixed(2)});
          foam = max(foam, 1. - smoothstep(edge - soft, edge + soft, d));
          return mix(c, vec3(.95, .99, 1.), foam);
        }`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = seaColor();');
  };
  return material;
}

function buoy(): THREE.BufferGeometry {
  return new Sculpt()
    .put(cylinder(0.34, 0.3, 0.08, 12), c.carRed, { at: [0, 0.08, 0] }).put(cylinder(0.12, 0.42, 0.05, 10, 0.25), c.white, { at: [0, 0.42, 0] })
    .put(cylinder(0.13, 0.14, 0.04, 10), c.carRed, { at: [0, 0.68, 0] }).build();
}

/** A tiny island with a palm tree, far out where nobody can go. */
function island(): THREE.BufferGeometry {
  const s = new Sculpt();
  s.put(cylinder(2.3, 0.5, 0.12, 16, 2.9), c.sand, { at: [0, 0.1, 0] }).put(cylinder(1.3, 0.35, 0.1, 14, 1.7), c.sandLight, { at: [0.2, 0.45, 0] });
  s.put(sphere(0.5, 8), c.rock, { at: [-1.4, 0.4, 0.8], scale: [1, 0.7, 0.8] });
  for (let i = 0; i < 5; i++) s.put(cylinder(0.17, 0.6, 0.04, 8, 0.22), i % 2 ? c.trunkDark : c.trunk, { at: [0.2 + i * i * 0.045, 0.85 + i * 0.55, 0], rotate: [0, 0, -i * 0.09] });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    s.group({ at: [1, 3.4, 0], rotate: [0, a, 0] }, () => { s.put(roundedBox(1.1, 0.1, 0.42, 0.04), c.leafDark, { at: [0.5, 0.1, 0], rotate: [0, 0, -0.1] }).put(roundedBox(0.9, 0.09, 0.32, 0.04), c.leaf, { at: [1.32, -0.18, 0], rotate: [0, 0, -0.65] }); });
  }
  return s.build();
}

/** A sailing boat that passes by in the distance. */
function sailboat(): THREE.BufferGeometry {
  const s = new Sculpt(), sail = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(1.5, 0), new THREE.Vector2(0, 2.6)]), jib = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(-1, 0), new THREE.Vector2(0, 2.1)]);
  s.put(cylinder(0.95, 0.6, 0.08, 16, 0.65), c.carRed, { at: [0, 0.2, 0], scale: [1.9, 1, 0.8] }).put(cylinder(0.8, 0.1, 0.03, 16), c.cutWood, { at: [0, 0.5, 0], scale: [1.9, 1, 0.8] });
  s.put(cylinder(0.07, 3.1, 0.02, 8), c.trunk, { at: [0, 2, 0] });
  s.put(extrude(sail, 0.08, 0.02, 1), c.white, { at: [0.1, 0.8, 0] }).put(extrude(jib, 0.08, 0.02, 1), c.yellow, { at: [-0.1, 0.9, 0] });
  return s.build();
}

export interface Sea { group: THREE.Group; update(dt: number): void }

/** The sea with everything that floats on it. None of it can be smashed or reached. */
export function createSea(materials: Materials): Sea {
  const group = new THREE.Group(), time = { value: 0 }, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), at = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const water = new THREE.Mesh(surface(), waterMaterial(time)), far = new THREE.Mesh(island(), materials.ground), boat = new THREE.Mesh(sailboat(), materials.ground);
  water.receiveShadow = true;
  far.position.set(47, WATER_LEVEL, -9);
  const count = Math.floor((2 * HEDGE_LINE) / 2.2), buoys = new THREE.InstancedMesh(buoy(), materials.groundSwarm, count);
  buoys.receiveShadow = true;
  for (let i = 0; i < count; i++) buoys.setColorAt(i, new THREE.Color(0xffffff)); // like everything else drawn with this material
  buoys.boundingSphere = new THREE.Sphere(new THREE.Vector3(BUOY_LINE, 0, 0), HEDGE_LINE + 1);
  group.add(water, far, boat, buoys);
  const update = (dt: number) => {
    // Starts over after a round number of waves, long before the numbers get too large for the graphics card.
    const t = time.value = (time.value + dt) % (2000 * Math.PI);
    const level = water.position.y = WATER_LEVEL + SWELL * Math.sin(t * SWELL_RATE);
    for (let i = 0; i < count; i++) {
      at.set(BUOY_LINE + 0.1 * Math.sin(i * 2.1), level + 0.05 * Math.sin(t * 1.7 + i * 1.3), -HEDGE_LINE + 1.4 + i * 2.2);
      buoys.setMatrixAt(i, m.compose(at, q.setFromEuler(e.set(0.13 * Math.sin(t * 1.3 + i * 1.7), 0, 0.13 * Math.sin(t * 1.5 + i))), one));
    }
    buoys.instanceMatrix.needsUpdate = true;
    // Back and forth, turning around out of sight.
    const lap = t * 0.035, away = Math.cos(lap) > 0;
    boat.position.set(45 + 2.5 * Math.sin(lap * 2), level, 2 - 34 * Math.sin(lap));
    boat.rotation.set(0.05 * Math.sin(t * 1.1), away ? -Math.PI / 2 : Math.PI / 2, 0.04 * Math.sin(t * 0.8));
  };
  update(0);
  return { group, update };
}
