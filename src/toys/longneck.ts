import type RAPIER_NS from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { palette as c } from '../config/palette';
import type { Emitter } from '../core/events';
import { clamp, damp } from '../core/math';
import { Spring } from '../core/spring';
import { addSolidBox } from '../physics/world';
import { castSimpleShadow, cylinder, lock, nub, roundedBox, Sculpt, sphere } from '../render/geometry';
import type { Materials } from '../render/materials';
import { groundHeight, HEDGE_LINE, longneck } from '../world/layout';

/** Where its neck begins, and how much smaller it is than it was drawn. */
const SHOULDER = [-1.0, 2.35, 0] as const, SIZE = 0.8;
/** As near as this a blow is felt, and as near as this it looks at somebody. */
const FELT = 3.4, LOOKS = 13;

/** Body, legs and tail. It looks along -x, towards the trail. */
function body(): THREE.BufferGeometry {
  const s = new Sculpt(), skin = c.longneck;
  s.put(sphere(1.5, 18), skin, { at: [0, 2.15, 0], scale: [1.32, 0.94, 0.94] }).put(sphere(1.35, 14), c.longneckBelly, { at: [0, 1.9, 0], scale: [1.25, 0.9, 0.9] });
  for (const x of [-0.95, 0.95]) for (const z of [-0.72, 0.72]) { s.put(cylinder(0.44, 1.6, 0.1, 12, 0.38), skin, { at: [x, 0.8, z] }); for (const k of [-0.2, 0, 0.2]) s.put(sphere(0.11, 6), c.white, { at: [x - 0.32, 0.1, z + k * 1.1] }); }
  s.put(lock([[1.2, 2.1, 0], [2.0, 1.6, 0.3], [2.5, 0.9, 1.0], [2.5, 0.5, 1.9]], 0.72, (t) => 1 - t * 0.88, 10, 10), skin);
  for (const [x, y, z, r] of [[-0.4, 3.35, 0.6, 0.3], [0.5, 3.25, 0.7, 0.36], [1.1, 2.9, 0.75, 0.26], [-0.9, 2.95, 0.9, 0.24], [0.1, 3.5, -0.1, 0.3], [0.3, 2.7, 1.25, 0.24], [-0.45, 2.55, 1.28, 0.2]] as const) s.put(sphere(r, 8), c.longneckDark, { at: [x, y - 0.06, z], scale: [1, 0.55, 0.75] });
  return s.build();
}

/** Neck and head, seen from the shoulder. */
function neck(): THREE.BufferGeometry {
  const s = new Sculpt(), skin = c.longneck;
  s.put(lock([[0.1, 0, 0], [-0.95, 0.6, 0.1], [-1.45, 1.6, 0.25], [-1.6, 2.7, 0.45], [-1.9, 3.35, 0.7]], 0.78, (t) => 1 - t * 0.56, 14, 11), skin);
  s.group({ at: [-2.1, 3.6, 0.9], rotate: [0.1, -0.75, 0] }, () => {
    s.put(sphere(0.56, 13), skin).put(roundedBox(0.78, 0.5, 0.78, 0.2, 2), skin, { at: [0, -0.1, 0.55] }).put(roundedBox(0.5, 0.05, 0.05, 0.02), c.mouth, { at: [0, -0.2, 0.93] });
    for (const side of [-1, 1]) s.put(sphere(0.25, 11), c.white, { at: [side * 0.3, 0.28, 0.34] }).put(sphere(0.15, 9), c.ink, { at: [side * 0.32, 0.29, 0.48] }).put(sphere(0.05, 6), c.ink, { at: [side * 0.16, 0.05, 0.93] });
    for (const k of [-0.7, 0, 0.7]) s.put(nub(0.16, 0.05, 0.62), c.leaf, { at: [0.42 + k * 0.1, -0.22 + k * 0.1, 0.9], rotate: [0, 0.9 + k, 0.3] }); // its dinner
  });
  return s.build();
}

/** The friendly giant. It cannot be smashed, but it feels it when somebody tries, and answers. */
export class Longneck {
  readonly meshes: readonly THREE.Mesh[];
  private readonly root = new THREE.Group();
  private readonly neck = new THREE.Group();
  private readonly bounce = new Spring(170, 9);
  private readonly nod = new Spring(60, 5);
  private time = 0;
  private lookingAt = 0;
  private sinceFelt = Infinity;

  constructor(scene: THREE.Scene, world: RAPIER_NS.World, materials: Materials, events: Emitter) {
    const mesh = (g: THREE.BufferGeometry) => { const m = castSimpleShadow(new THREE.Mesh(g, materials.plastic)); m.receiveShadow = true; return m; };
    this.meshes = [mesh(body()), mesh(neck())];
    this.neck.position.set(...SHOULDER);
    this.neck.add(this.meshes[1]!);
    this.root.add(this.meshes[0]!, this.neck);
    this.root.position.set(longneck.x, groundHeight(longneck.x, longneck.z), longneck.z);
    this.root.scale.setScalar(SIZE);
    scene.add(this.root);
    addSolidBox(world, [longneck.x, 2, longneck.z], [2 * longneck.halfX, 4, 2 * longneck.halfZ]);
    const feel = (x: number, z: number, reach: number) => {
      if (Math.hypot(x - longneck.x, z - longneck.z) > reach || this.sinceFelt < 0.7) return;
      this.sinceFelt = 0;
      this.bounce.velocity = 2.6;
      this.nod.velocity = 2.4;
      events.emit('call', { x: longneck.x - 1.9, y: 5, z: longneck.z + 0.7, big: true });
    };
    events.on('swing', ({ x, z, kind }) => { if (kind !== 'slam') feel(x, z, FELT); });
    events.on('slam', ({ x, z }) => feel(x, z, FELT + 2));
  }

  update(dt: number, player: { x: number; z: number }): void {
    const seen = player.z > HEDGE_LINE + 4;
    for (const mesh of this.meshes) mesh.visible = seen;
    if (!seen) return;
    this.time += dt;
    this.sinceFelt += dt;
    // Its face is turned towards the camera to begin with. From there it follows him a little way with its head.
    const dx = player.x - (longneck.x - 1.9), dz = player.z - longneck.z, near = Math.hypot(dx, dz) < LOOKS, wish = near ? clamp(Math.atan2(dx, dz) + 0.75, -0.55, 0.35) : 0;
    this.lookingAt = damp(this.lookingAt, wish, 2.5, dt);
    const squash = this.bounce.update(0, dt), nod = this.nod.update(0, dt);
    this.neck.rotation.set(Math.sin(this.time * 0.7) * 0.02, this.lookingAt, Math.sin(this.time * 0.9) * 0.035 + nod * 0.5);
    this.root.scale.set(SIZE * (1 - squash * 0.3), SIZE * (1 + squash), SIZE * (1 - squash * 0.3));
  }
}
