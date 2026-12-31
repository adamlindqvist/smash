import * as THREE from 'three';
import { palette as c } from '../config/palette';
import { castSimpleShadow, coarsely, cylinder, decal, ellipse, lathe, lock, roundedBox, Sculpt, slab, sphere, taperedBox } from '../render/geometry';
import { looks, type Look } from './looks';
import { applyPose, rest } from './poses';
import { boneIndex, createRig, restPosition, type BoneName, type Rig } from './rig';

/** The model is authored 2.9 units tall and scaled to its in-game size. */
export const BUSTER_SCALE = 0.82;

const SIDES = [1, -1] as const; // +x is Buster's left

function torso(s: Sculpt, look: Look): void {
  s.put(taperedBox([1.5, 0.9], [1.0, 0.76], 0.8, 0.2, 3), look.skin, { at: [0, 0.35, 0] });
  for (const k of SIDES) {
    s.put(taperedBox([0.7, 0.22], [0.67, 0.15], 0.44, 0.075, 2), look.skin, { at: [k * 0.352, 0.47, 0.352], rotate: [-0.03, k * 0.07, 0] });
    for (const row of [0, 1]) {
      s.put(roundedBox(0.205 - row * 0.02, 0.115, 0.1, 0.04), look.skin, { at: [k * (0.106 - row * 0.008), 0.185 - row * 0.122, 0.362 - row * 0.018] });
    }
    // Shoulder ball and its toy joint disc belong to the chest: the arm rotates inside them.
    const facing = new THREE.Vector3(k * 0.12, 0.28, 0.95).normalize();
    s.group({ at: [k * 0.86, 0.5, 0.04] }, () => {
      s.put(sphere(0.345, 22), look.skin);
      s.put(cylinder(0.175, 0.1, 0.035, 20), look.skin, {
        at: facing.clone().multiplyScalar(0.312).toArray(),
        quaternion: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), facing),
      });
    });
  }
}

function hips(s: Sculpt, look: Look): void {
  s.put(taperedBox([1.02, 0.78], [1.02, 0.76], 0.34, 0.1), look.shorts, { at: [0, -0.02, 0] });
  s.put(slab(1.09, 0.85, 0.15, 0.14), look.shortsLight, { at: [0, 0.13, 0] });
  s.put(roundedBox(0.27, 0.2, 0.1, 0.035), look.shortsLight, { at: [0, 0.125, 0.43] });
}

function leg(s: Sculpt, k: number, look: Look): void {
  s.put(taperedBox([0.56, 0.66], [0.66, 0.78], 0.5, 0.1), look.shorts, { at: [0, -0.2, 0] });
  s.put(roundedBox(0.68, 0.07, 0.8, 0.03), look.shortsLight, { at: [0, -0.42, 0] });
  s.group({ at: [k * 0.2, -0.2, 0.37], rotate: [-0.14, k * 0.3, 0] }, () => {
    s.put(roundedBox(0.36, 0.32, 0.13, 0.04), look.shortsLight, { at: [0, -0.02, 0] });
    s.put(roundedBox(0.39, 0.14, 0.16, 0.04), look.shortsLight, { at: [0, 0.09, 0.01] });
    s.put(cylinder(0.055, 0.06, 0.02, 12), look.shorts, { at: [0, 0.06, 0.1], rotate: [Math.PI / 2, 0, 0] });
  });
  s.put(cylinder(0.27, 0.5, 0.05, 20, 0.31), look.skin, { at: [0, -0.5, 0] });
}

function foot(s: Sculpt, look: Look): void {
  s.put(lathe([
    [0, 0], [0.42, 0], [0.435, 0.03], [0.435, 0.2], [0.425, 0.242], [0.395, 0.27],
    [0.355, 0.312], [0.325, 0.38], [0.285, 0.46], [0.23, 0.5], [0, 0.52],
  ], 24), look.skin, { at: [0, 0, 0.05], scale: [0.9, 0.94, 1.06] });
}

function upperArm(s: Sculpt, look: Look): void {
  s.put(taperedBox([0.56, 0.56], [0.68, 0.68], 0.46, 0.14, 3), look.skin, { at: [0, -0.45, 0] });
}

function forearm(s: Sculpt, look: Look): void {
  s.put(sphere(0.27, 14), look.skin);
  s.put(taperedBox([0.6, 0.6], [0.7, 0.66], 0.34, 0.14, 2), look.skin, { at: [0, -0.18, 0] });
}

/** One big moulded block; the fingers are only shallow splits at the knuckle end. Palm is -z. */
function fist(s: Sculpt, look: Look): void {
  s.put(taperedBox([0.84, 0.76], [0.88, 0.8], 0.54, 0.15, 3), look.skin, { at: [0, -0.2, 0] });
  for (const i of [-1, 0, 1]) {
    s.put(roundedBox(0.276, 0.26, 0.72, 0.04), look.skin, { at: [i * 0.272, -0.52, 0.01] });
    s.put(roundedBox(0.27, 0.34, 0.16, 0.04), look.skin, { at: [i * 0.272, -0.45, -0.335] });
  }
}

function face(s: Sculpt): void {
  const layer = (n: number) => 0.004 + n * 0.003;
  for (const k of SIDES) {
    s.put(decal(ellipse(0.062, 0.092), 14), c.ink, { at: [k * 0.165, 0.435, layer(0)] });
    s.put(decal(ellipse(0.022, 0.028), 8), c.white, { at: [k * 0.165 + 0.018, 0.472, layer(1)] });
    const brow = new THREE.Shape();
    const p = (x: number, y: number): [number, number] => [-k * x, y];
    brow.moveTo(...p(-0.1, 0.04)).quadraticCurveTo(...p(0.02, 0.052), ...p(0.105, 0)).quadraticCurveTo(...p(0.118, -0.035), ...p(0.088, -0.042));
    brow.quadraticCurveTo(...p(-0.01, 0), ...p(-0.1, 0)).quadraticCurveTo(...p(-0.125, 0.02), ...p(-0.1, 0.04));
    s.put(decal(brow, 6), c.brow, { at: [k * 0.185, 0.575, layer(0)], rotate: [0, 0, k * 0.24] });
  }
  const mouth = new THREE.Shape();
  mouth.moveTo(-0.225, 0.05).quadraticCurveTo(0, -0.05, 0.225, 0.07).bezierCurveTo(0.23, -0.124, 0.079, -0.155, -0.01, -0.155);
  mouth.bezierCurveTo(-0.112, -0.155, -0.22, -0.078, -0.225, 0.05);
  const teeth = new THREE.Shape();
  teeth.moveTo(-0.195, 0.035).quadraticCurveTo(0, -0.045, 0.2, 0.05).quadraticCurveTo(0.195, 0, 0.17, -0.045);
  teeth.quadraticCurveTo(0, -0.1, -0.165, -0.045).quadraticCurveTo(-0.19, -0.01, -0.195, 0.035);
  s.put(decal(mouth, 10), c.mouth, { at: [0, 0.245, layer(0)] });
  s.put(decal(teeth, 8), c.white, { at: [0, 0.245, layer(1)] });
  s.put(decal(ellipse(0.095, 0.032, 0, -0.12), 10), c.tongue, { at: [0.005, 0.245, layer(1)] });
}

function head(s: Sculpt, look: Look): void {
  s.put(cylinder(0.36, 0.2, 0.05, 18), look.skin, { at: [0, -0.02, 0] });
  s.put(roundedBox(1.08, 0.72, 0.92, 0.16, 4), look.skin, { at: [0, 0.39, 0] });
  s.group({ at: [0, 0.045, 0.46] }, () => face(s));
  s.put(taperedBox([1.0, 0.84], [1.1, 0.96], 0.3, 0.14, 2), look.hairDark, { at: [0, 0.74, -0.05] });
  s.put(roundedBox(1.12, 0.56, 0.42, 0.16, 2), look.hairDark, { at: [0, 0.52, -0.32] });
}

/** Few, thick, wavy locks swept back from the forehead with flicked-up tips. */
function hair(s: Sculpt, look: Look): void {
  const wave = (t: number) => Math.sqrt(Math.min(1, 0.12 + t / 0.17)) * (1 - 0.93 * t ** 2.6) * Math.sqrt(Math.min(1, (1 - t) / 0.02));
  const put = (points: [number, number, number][], r: number, color: number = look.hair) => s.put(lock(points, r, wave), color);
  for (const [x, r, lift, back] of [[-0.385, 0.16, -0.03, 0.03], [-0.135, 0.178, 0.02, 0.08], [0.125, 0.178, 0.02, 0.02], [0.375, 0.16, -0.02, -0.05]] as const) {
    put([
      [x * 1.02, 0.705, 0.435], [x * 1.02, 0.8, 0.39], [x, 0.865 + lift, 0.18], [x, 0.875 + lift, -0.1],
      [x * 1.05, 0.81 + lift, -0.36], [x * 1.1, 0.8 + lift, -0.55 - back], [x * 1.14, 0.9 + lift, -0.72 - back],
    ], r);
  }
  for (const k of SIDES) {
    put([[k * 0.49, 0.68, 0.27], [k * 0.53, 0.73, 0.1], [k * 0.55, 0.7, -0.14], [k * 0.56, 0.61, -0.36], [k * 0.57, 0.6, -0.54], [k * 0.59, 0.69, -0.71]], 0.145);
    put([[k * 0.51, 0.5, -0.02], [k * 0.54, 0.54, -0.14], [k * 0.55, 0.47, -0.32], [k * 0.54, 0.39, -0.46], [k * 0.56, 0.44, -0.63]], 0.135, look.hairDark);
    put([[k * 0.27, 0.76, -0.32], [k * 0.3, 0.64, -0.48], [k * 0.33, 0.46, -0.54], [k * 0.37, 0.3, -0.63]], 0.19, look.hairDark);
  }
  put([[0, 0.78, -0.34], [0, 0.64, -0.52], [0.02, 0.44, -0.57], [0.05, 0.24, -0.66]], 0.21);
}

export function createBusterGeometry(look: Look = looks.green): THREE.BufferGeometry {
  const s = new Sculpt();
  const on = (bone: BoneName, build: () => void) => s.onBone(boneIndex(bone), restPosition(bone), build);
  on('chest', () => torso(s, look));
  on('hips', () => hips(s, look));
  on('head', () => head(s, look));
  // Hair is modelled in head space but swings around its own joint.
  s.onBone(boneIndex('hair'), restPosition('head'), () => hair(s, look));
  for (const [side, k] of [['L', 1], ['R', -1]] as const) {
    on(`shoulder${side}`, () => upperArm(s, look));
    on(`elbow${side}`, () => forearm(s, look));
    on(`fist${side}`, () => fist(s, look));
    on(`leg${side}`, () => leg(s, k, look));
    on(`foot${side}`, () => foot(s, look));
  }
  return s.build({ skinned: true });
}

export interface Buster {
  mesh: THREE.SkinnedMesh;
  rig: Rig;
  /** Changes his colours and nothing else. */
  setLook(look: Look): void;
}

/** `simple` gives a figure with fewer facets, for the friends: there can be four of them. */
export function createBuster(material: THREE.Material, look: Look = looks.green, simple = false): Buster {
  const model = (l: Look) => (simple ? coarsely(() => createBusterGeometry(l)) : createBusterGeometry(l));
  const { rig, skeleton } = createRig();
  const mesh = new THREE.SkinnedMesh(model(look), material);
  mesh.name = 'buster';
  mesh.add(rig.root);
  mesh.bind(skeleton);
  mesh.scale.setScalar(BUSTER_SCALE);
  castSimpleShadow(mesh).receiveShadow = true;
  mesh.customDepthMaterial = new THREE.MeshDepthMaterial(); // so that three does not have to switch between kinds, see `Materials`
  mesh.frustumCulled = false; // always on screen, and the rest-pose bounds do not fit every pose
  applyPose(rig, rest);
  let worn = look;
  return {
    mesh, rig,
    setLook(next) {
      if (next === worn) return;
      worn = next;
      const painted = model(next), color = mesh.geometry.getAttribute('color') as THREE.BufferAttribute;
      color.copyArray((painted.getAttribute('color') as THREE.BufferAttribute).array);
      color.needsUpdate = true;
      painted.dispose();
    },
  };
}
