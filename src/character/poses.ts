import * as THREE from 'three';
import { aim, restPosition, type Rig } from './rig';

type Vec3 = [number, number, number];

/** Arm directions are given in chest space, which is how a pose reads when you look at it. */
interface ArmPose { upper: Vec3; fore: Vec3; upperFront: Vec3; foreFront: Vec3 }

export interface Pose {
  hips: { at: Vec3; rotate: Vec3 };
  chest: { at: Vec3; rotate: Vec3 };
  head: Vec3;
  armL: ArmPose;
  armR: ArmPose;
  footL: { at: Vec3; yaw: number };
  footR: { at: Vec3; yaw: number };
}

export const rest: Pose = {
  hips: { at: [0, 0.9, 0], rotate: [0, 0, 0] },
  chest: { at: [0, 1.08, 0], rotate: [0.03, 0, 0] },
  head: [0, 0, 0],
  armL: { upper: [0.62, -0.78, 0.0], fore: [0.12, -0.5, 0.8], upperFront: [0, 0.2, 1], foreFront: [0.75, 0, 0.75] },
  armR: { upper: [-0.62, -0.78, 0.0], fore: [-0.12, -0.5, 0.8], upperFront: [0, 0.2, 1], foreFront: [-0.75, 0, 0.75] },
  footL: { at: [0.47, 0, 0.06], yaw: 0.25 },
  footR: { at: [-0.47, 0, 0.06], yaw: -0.25 },
};

/** The left hook from reference/0-malbild.png. */
export const punchLeft: Pose = {
  hips: { at: [0.13, 0.89, 0.08], rotate: [0, 0.18, -0.13] },
  chest: { at: [0.21, 1.07, 0.13], rotate: [0.04, 0.16, -0.52] },
  head: [-0.12, 0.34, 0.17],
  armL: { upper: [0.84, 0.48, 0.56], fore: [0.84, 0.48, 0.56], upperFront: [0.52, 0, -0.85], foreFront: [0.52, 0, -0.85] },
  armR: { upper: [-0.9, -0.12, -0.16], fore: [-0.02, 0.1, 0.95], upperFront: [0, 1, 0.2], foreFront: [0.1, 1, 0.2] },
  footL: { at: [0.76, 0, 0.3], yaw: 0.5 },
  footR: { at: [-0.76, 0, -0.1], yaw: -0.4 },
};

/** Heavy leap: fists up and out, feet tucked. */
export const airborne: Pose = {
  hips: { at: [0, 0.98, 0], rotate: [0.12, 0, 0] },
  chest: { at: [0, 1.17, 0.04], rotate: [0.18, 0, 0] },
  head: [-0.2, 0, 0],
  armL: { upper: [0.9, 0.1, -0.1], fore: [0.25, 0.75, 0.5], upperFront: [0, 0.2, 1], foreFront: [0.5, -0.4, 0.8] },
  armR: { upper: [-0.9, 0.1, -0.1], fore: [-0.25, 0.75, 0.5], upperFront: [0, 0.2, 1], foreFront: [-0.5, -0.4, 0.8] },
  footL: { at: [0.42, 0.34, 0.12], yaw: 0.3 },
  footR: { at: [-0.42, 0.24, -0.22], yaw: -0.3 },
};

/** Fist cocked behind the ear, the other arm out in front: the anticipation before `punchLeft`. */
const windupLeft: Pose = {
  hips: { at: [-0.06, 0.8, -0.06], rotate: [0.05, -0.1, 0.04] },
  chest: { at: [-0.1, 0.97, -0.08], rotate: [0.02, -0.3, 0.14] },
  head: [0.02, 0.35, -0.06],
  armL: { upper: [0.86, 0.18, -0.6], fore: [0.2, 0.62, 0.55], upperFront: [0, 0.4, 1], foreFront: [0.7, -0.3, 0.5] },
  armR: { upper: [-0.55, -0.35, 0.75], fore: [0.25, 0.25, 0.95], upperFront: [0, 1, 0.3], foreFront: [-0.4, 0.9, 0.1] },
  footL: { at: [0.5, 0, -0.34], yaw: 0.5 },
  footR: { at: [-0.44, 0, 0.36], yaw: -0.1 },
};

/** The same pose seen in a mirror. */
export function mirrorPose(pose: Pose): Pose {
  const flip = ([x, y, z]: Vec3): Vec3 => [-x, y, z], turn = ([x, y, z]: Vec3): Vec3 => [x, -y, -z];
  const arm = (p: ArmPose): ArmPose => ({ upper: flip(p.upper), fore: flip(p.fore), upperFront: flip(p.upperFront), foreFront: flip(p.foreFront) });
  return {
    hips: { at: flip(pose.hips.at), rotate: turn(pose.hips.rotate) },
    chest: { at: flip(pose.chest.at), rotate: turn(pose.chest.rotate) },
    head: turn(pose.head),
    armL: arm(pose.armR), armR: arm(pose.armL),
    footL: { at: flip(pose.footR.at), yaw: -pose.footR.yaw }, footR: { at: flip(pose.footL.at), yaw: -pose.footL.yaw },
  };
}

/** `punchLeft` hits this far to his left; turning the body back by it makes the fist go straight ahead. */
export const PUNCH_ANGLE = 1.35;
export const attacks = {
  left: { windup: windupLeft, strike: punchLeft },
  right: { windup: mirrorPose(windupLeft), strike: mirrorPose(punchLeft) },
};

type Both = { upper: Vec3; fore: Vec3; upperFront: Vec3; foreFront: Vec3 };
const bothArms = (p: Both): Pick<Pose, 'armL' | 'armR'> => {
  const flip = ([x, y, z]: Vec3): Vec3 => [-x, y, z];
  return { armL: p, armR: { upper: flip(p.upper), fore: flip(p.fore), upperFront: flip(p.upperFront), foreFront: flip(p.foreFront) } };
};

/** Both fists high above his head, leaning back: the anticipation before `overheadStrike`. */
export const overheadWindup: Pose = {
  hips: { at: [0, 0.92, 0.04], rotate: [-0.14, 0, 0] },
  chest: { at: [0, 1.12, -0.08], rotate: [-0.32, 0, 0] },
  head: [0.12, 0, 0],
  ...bothArms({ upper: [0.55, 0.84, -0.12], fore: [-0.42, 0.88, -0.2], upperFront: [0, 0.1, -1], foreFront: [0.2, 0.2, -1] }),
  footL: { at: [0.52, 0, -0.1], yaw: 0.35 },
  footR: { at: [-0.52, 0, 0.12], yaw: -0.35 },
};
/** Both fists driven down in front of him. */
export const overheadStrike: Pose = {
  hips: { at: [0, 0.68, 0.1], rotate: [0.36, 0, 0] },
  chest: { at: [0, 0.85, 0.3], rotate: [0.72, 0, 0] },
  head: [-0.5, 0, 0],
  ...bothArms({ upper: [-0.08, -0.12, 1], fore: [-0.3, -0.3, 0.92], upperFront: [0, 1, 0.2], foreFront: [0.25, 1, 0.3] }),
  footL: { at: [0.58, 0, -0.06], yaw: 0.4 },
  footR: { at: [-0.58, 0, 0.1], yaw: -0.4 },
};
/** The dive: like the wind-up, with his legs pulled up under him. */
export const slamDive: Pose = {
  ...overheadWindup,
  hips: { at: [0, 1.0, 0], rotate: [0.1, 0, 0] },
  chest: { at: [0, 1.18, 0.02], rotate: [0.02, 0, 0] },
  footL: { at: [0.42, 0.42, 0.18], yaw: 0.4 },
  footR: { at: [-0.42, 0.42, 0.18], yaw: -0.4 },
};
/** Deep crouch with both fists in the ground. */
export const slamLand: Pose = {
  hips: { at: [0, 0.58, -0.12], rotate: [0.4, 0, 0] },
  chest: { at: [0, 0.76, 0.14], rotate: [0.8, 0, 0] },
  head: [-0.62, 0, 0],
  ...bothArms({ upper: [0.42, -0.35, 0.84], fore: [-0.05, -0.18, 0.98], upperFront: [0, 1, 0.2], foreFront: [0.2, 1, 0.2] }),
  footL: { at: [0.68, 0, -0.08], yaw: 0.55 },
  footR: { at: [-0.68, 0, -0.08], yaw: -0.55 },
};

/** Arms straight up with the palms under a friend. Only the upper body counts. */
export const holdUp: Pose = {
  hips: { at: [0, 0.9, 0], rotate: [0, 0, 0] },
  chest: { at: [0, 1.08, 0], rotate: [-0.06, 0, 0] },
  head: [-0.16, 0, 0],
  ...bothArms({ upper: [0.42, 0.9, 0.04], fore: [-0.12, 1, 0.02], upperFront: [0, 0.1, 1], foreFront: [0, 0, 1] }),
  footL: { at: [0.5, 0, 0.06], yaw: 0.3 },
  footR: { at: [-0.5, 0, 0.06], yaw: -0.3 },
};
/** Sitting on somebody's hands with his legs out in front and his fists in the air. */
export const riding: Pose = {
  hips: { at: [0, 0.9, 0], rotate: [-0.2, 0, 0] },
  chest: { at: [0, 1.08, -0.04], rotate: [-0.08, 0, 0] },
  head: [0.02, 0, 0],
  ...bothArms({ upper: [0.8, 0.5, 0.05], fore: [0.28, 0.95, 0.1], upperFront: [0, 0.1, 1], foreFront: [0, 0, 1] }),
  footL: { at: [0.4, 0.5, 0.72], yaw: 0.15 },
  footR: { at: [-0.4, 0.5, 0.72], yaw: -0.15 },
};

/** Knees bent and arms out: soaks up a heavy landing. */
export const crouch: Pose = {
  hips: { at: [0, 0.66, -0.06], rotate: [0.25, 0, 0] },
  chest: { at: [0, 0.84, 0.06], rotate: [0.42, 0, 0] },
  head: [-0.3, 0, 0],
  armL: { upper: [0.85, -0.5, 0.05], fore: [0.35, -0.2, 0.9], upperFront: [0, 0.2, 1], foreFront: [0.75, 0.3, 0.5] },
  armR: { upper: [-0.85, -0.5, 0.05], fore: [-0.35, -0.2, 0.9], upperFront: [0, 0.2, 1], foreFront: [-0.75, 0.3, 0.5] },
  footL: { at: [0.6, 0, 0.08], yaw: 0.45 },
  footR: { at: [-0.6, 0, 0.08], yaw: -0.45 },
};

/** Idle show-off: both fists lifted and squeezed. */
export const flex: Pose = {
  hips: { at: [0, 0.9, 0], rotate: [-0.03, 0, 0] },
  chest: { at: [0, 1.1, -0.02], rotate: [-0.06, 0, 0] },
  head: [-0.04, 0, 0],
  armL: { upper: [0.9, -0.42, 0.1], fore: [0.05, 0.62, 0.72], upperFront: [0, 0.4, 1], foreFront: [0.5, -0.3, 0.8] },
  armR: { upper: [-0.9, -0.42, 0.1], fore: [-0.05, 0.62, 0.72], upperFront: [0, 0.4, 1], foreFront: [-0.5, -0.3, 0.8] },
  footL: { at: [0.5, 0, 0.06], yaw: 0.3 },
  footR: { at: [-0.5, 0, 0.06], yaw: -0.3 },
};

const a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();
const mix = (out: THREE.Vector3, from: Vec3, to: Vec3, t: number) =>
  out.set(from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t);
const mixEuler = (bone: THREE.Bone, from: Vec3, to: Vec3, t: number) => {
  mix(a, from, to, t);
  bone.quaternion.setFromEuler(e.set(a.x, a.y, a.z));
};

function applyArm(shoulder: THREE.Bone, elbow: THREE.Bone, from: ArmPose, to: ArmPose, t: number): void {
  aim(shoulder.quaternion, mix(a, from.upper, to.upper, t), mix(b, from.upperFront, to.upperFront, t));
  aim(q, mix(a, from.fore, to.fore, t), mix(b, from.foreFront, to.foreFront, t));
  elbow.quaternion.copy(shoulder.quaternion).invert().multiply(q);
}

const front = new THREE.Vector3(0, 0, 1), ankle = new THREE.Vector3(), hip = new THREE.Vector3();
const restLegLength = restPosition('legL').distanceTo(restPosition('footL').setY(0.12));

/** Points a leg at its foot and stretches it to reach, so feet never float or slide. */
function applyLeg(body: THREE.Bone, hips: THREE.Bone, leg: THREE.Bone, foot: THREE.Bone): void {
  // The feet stand on the ground while the body above them turns and squashes.
  ankle.copy(foot.position).setY(foot.position.y + 0.12);
  ankle.applyQuaternion(q.copy(body.quaternion).invert()).divide(body.scale).sub(hips.position);
  ankle.applyQuaternion(q.copy(hips.quaternion).invert());
  hip.copy(ankle).sub(leg.position);
  leg.scale.set(1, hip.length() / restLegLength, 1);
  aim(leg.quaternion, hip, front);
}

const mixInto = (out: Vec3, from: Vec3, to: Vec3, t: number) => { for (let i = 0; i < 3; i++) out[i] = from[i]! + (to[i]! - from[i]!) * t; };
const mixArm = (out: ArmPose, from: ArmPose, to: ArmPose, t: number) => {
  mixInto(out.upper, from.upper, to.upper, t);
  mixInto(out.fore, from.fore, to.fore, t);
  mixInto(out.upperFront, from.upperFront, to.upperFront, t);
  mixInto(out.foreFront, from.foreFront, to.foreFront, t);
};
const mixFoot = (out: Pose['footL'], from: Pose['footL'], to: Pose['footL'], t: number) => {
  mixInto(out.at, from.at, to.at, t);
  out.yaw = from.yaw + (to.yaw - from.yaw) * t;
};

/** Blends two poses into a third. `out` may be one of the inputs. */
export function mixPose(out: Pose, from: Pose, to: Pose, t: number): Pose {
  mixInto(out.hips.at, from.hips.at, to.hips.at, t);
  mixInto(out.hips.rotate, from.hips.rotate, to.hips.rotate, t);
  mixInto(out.chest.at, from.chest.at, to.chest.at, t);
  mixInto(out.chest.rotate, from.chest.rotate, to.chest.rotate, t);
  mixInto(out.head, from.head, to.head, t);
  mixArm(out.armL, from.armL, to.armL, t);
  mixArm(out.armR, from.armR, to.armR, t);
  mixFoot(out.footL, from.footL, to.footL, t);
  mixFoot(out.footR, from.footR, to.footR, t);
  return out;
}

/** Blends arms, chest and head of `to` into `pose`; the legs go on as before. */
export function mixUpperBody(pose: Pose, to: Pose, t: number): void {
  mixInto(pose.chest.rotate, pose.chest.rotate, to.chest.rotate, t);
  mixInto(pose.head, pose.head, to.head, t);
  mixArm(pose.armL, pose.armL, to.armL, t);
  mixArm(pose.armR, pose.armR, to.armR, t);
}

export const clonePose = (pose: Pose): Pose => structuredClone(pose);

/** Writes the blend between two poses to the rig, after the body joint has been set. Allocation-free. */
export function applyPose(rig: Rig, from: Pose, to: Pose = from, t = 0): void {
  mix(rig.hips.position, from.hips.at, to.hips.at, t);
  mixEuler(rig.hips, from.hips.rotate, to.hips.rotate, t);
  mix(rig.chest.position, from.chest.at, to.chest.at, t);
  mixEuler(rig.chest, from.chest.rotate, to.chest.rotate, t);
  mixEuler(rig.head, from.head, to.head, t);
  applyArm(rig.shoulderL, rig.elbowL, from.armL, to.armL, t);
  applyArm(rig.shoulderR, rig.elbowR, from.armR, to.armR, t);
  mix(rig.footL.position, from.footL.at, to.footL.at, t);
  mix(rig.footR.position, from.footR.at, to.footR.at, t);
  rig.footL.rotation.y = from.footL.yaw + (to.footL.yaw - from.footL.yaw) * t;
  rig.footR.rotation.y = from.footR.yaw + (to.footR.yaw - from.footR.yaw) * t;
  applyLeg(rig.body, rig.hips, rig.legL, rig.footL);
  applyLeg(rig.body, rig.hips, rig.legR, rig.footR);
}
