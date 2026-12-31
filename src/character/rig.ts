import * as THREE from 'three';

/**
 * Buster's 16 joints. Every joint rests unrotated, so geometry can be authored relative to it.
 * Feet hang on the root rather than the legs: they stay planted while the body moves.
 */
export const BONES = [
  'root', 'body', 'hips', 'chest', 'head', 'hair',
  'shoulderL', 'elbowL', 'fistL', 'shoulderR', 'elbowR', 'fistR',
  'legL', 'footL', 'legR', 'footR',
] as const;
export type BoneName = (typeof BONES)[number];
export const boneIndex = (name: BoneName) => BONES.indexOf(name);

type Vec3 = readonly [number, number, number];

const layout: Record<BoneName, { parent: BoneName | null; at: Vec3 }> = {
  root: { parent: null, at: [0, 0, 0] },
  body: { parent: 'root', at: [0, 0, 0] },
  hips: { parent: 'body', at: [0, 0.9, 0] },
  chest: { parent: 'body', at: [0, 1.08, 0] },
  head: { parent: 'chest', at: [0, 0.7, 0.08] },
  hair: { parent: 'head', at: [0, 0.74, -0.1] },
  shoulderL: { parent: 'chest', at: [0.86, 0.5, 0.04] },
  elbowL: { parent: 'shoulderL', at: [0, -0.68, 0] },
  fistL: { parent: 'elbowL', at: [0, -0.38, 0] },
  shoulderR: { parent: 'chest', at: [-0.86, 0.5, 0.04] },
  elbowR: { parent: 'shoulderR', at: [0, -0.68, 0] },
  fistR: { parent: 'elbowR', at: [0, -0.38, 0] },
  legL: { parent: 'hips', at: [0.29, -0.07, 0] },
  footL: { parent: 'root', at: [0.47, 0, 0.06] },
  legR: { parent: 'hips', at: [-0.29, -0.07, 0] },
  footR: { parent: 'root', at: [-0.47, 0, 0.06] },
};

export type Rig = Record<BoneName, THREE.Bone>;

export function createRig(): { rig: Rig; skeleton: THREE.Skeleton } {
  const rig = {} as Rig;
  for (const name of BONES) {
    const { parent, at } = layout[name];
    const bone = new THREE.Bone();
    bone.name = name;
    bone.position.set(...at);
    if (parent) rig[parent].add(bone);
    rig[name] = bone;
  }
  rig.root.updateMatrixWorld(true);
  return { rig, skeleton: new THREE.Skeleton(BONES.map((n) => rig[n])) };
}

/** Rest position of a joint in model space. */
export function restPosition(name: BoneName): THREE.Vector3 {
  const p = new THREE.Vector3();
  for (let n: BoneName | null = name; n; n = layout[n].parent) p.add(new THREE.Vector3(...layout[n].at));
  return p;
}

const x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3(), basis = new THREE.Matrix4();

/** Rotation that points a limb (which hangs along -y) at `direction`, with its front (+z) towards `front`. */
export function aim(out: THREE.Quaternion, direction: THREE.Vector3, front: THREE.Vector3): THREE.Quaternion {
  y.copy(direction).normalize().negate();
  z.copy(front).addScaledVector(y, -front.dot(y)).normalize();
  x.crossVectors(y, z);
  return out.setFromRotationMatrix(basis.makeBasis(x, y, z));
}
