import * as THREE from 'three';
import type { Destructible } from '../destruction/destructible';
import type { Ball } from '../toys/ball';
import { PLACES } from '../net/roster';
import { groundHeight, isBeach, LAWN_HEIGHT, WATER_LEVEL } from '../world/layout';

/** Darkness that fades out over the outer part of a rounded square. */
function softSquare(): THREE.Texture {
  const N = 64, data = new Uint8Array(N * N * 4), edge = 0.42;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = Math.abs(((i + 0.5) / N) * 2 - 1), z = Math.abs(((j + 0.5) / N) * 2 - 1);
    const d = Math.hypot(Math.max(x - (1 - edge), 0), Math.max(z - (1 - edge), 0)) / edge, t = Math.max(0, 1 - d);
    data[(j * N + i) * 4 + 3] = 255 * t * t * (3 - 2 * t);
  }
  const texture = new THREE.DataTexture(data, N, N);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const SPREAD = 0.42;
/** So many coins at most get a shadow. */
const COINS = 60;

/**
 * The soft darkness right under things, where hardly any light gets in. It makes them stand on the ground
 * instead of floating over it, for the price of one draw call.
 */
export class ContactShadows {
  private readonly mesh: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4();
  private readonly last: { spot: unknown; grounded: number }[];
  private readonly turn = new THREE.Quaternion();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly at = new THREE.Vector3();
  private readonly size = new THREE.Vector3();

  constructor(scene: THREE.Scene, private readonly objects: readonly Destructible[], private readonly balls: readonly Ball[] = [], private readonly mats: readonly { x: number; z: number }[] = [], private readonly coins: { readonly places: readonly { x: number; z: number }[] } = { places: [] }) {
    const material = new THREE.MeshBasicMaterial({ map: softSquare(), color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), material, objects.length + balls.length + mats.length + PLACES + COINS);
    this.last = objects.map(() => ({ spot: null, grounded: 0 }));
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1; // before rings and trails
    scene.add(this.mesh);
  }

  update(player: { x: number; y: number; z: number }, friends: readonly { x: number; y: number; z: number }[] = []): void {
    this.objects.forEach((object, i) => {
      const { spot, def, grounded } = object, last = this.last[i]!;
      if (last.spot === spot && last.grounded === grounded) return; // nearly always
      last.spot = spot;
      last.grounded = grounded;
      this.put(i, spot.x, spot.z, spot.yaw, def.size.x / 2, def.size.z / 2, grounded);
    });
    // Buster's own fades as he leaves the ground.
    const under = (i: number, { x, y, z }: { x: number; y: number; z: number }, there: number) => this.put(i, x, z, 0, 0.62, 0.5, there * Math.max(0, 1 - (y - groundHeight(x, z)) / 1.3));
    under(this.objects.length, player, 1);
    for (let i = 0; i < PLACES - 1; i++) under(this.objects.length + 1 + this.balls.length + this.mats.length + i, friends[i] ?? player, friends[i] ? 1 : 0);
    this.balls.forEach(({ position, presence }, i) => this.put(this.objects.length + 1 + i, position.x, position.z, 0, 0.45, 0.45, presence));
    // Trampolines are so low that this is all the shadow they need.
    this.mats.forEach(({ x, z }, i) => this.put(this.objects.length + 1 + this.balls.length + i, x, z, 0, 1.15, 1.15, 1));
    const first = this.objects.length + this.balls.length + this.mats.length + PLACES, { places } = this.coins, count = Math.min(COINS, places.length);
    for (let i = 0; i < count; i++) this.put(first + i, places[i]!.x, places[i]!.z, 0, 0.02, 0.02, 0.85);
    this.mesh.count = first + count;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  private put(i: number, x: number, z: number, yaw: number, halfX: number, halfZ: number, presence: number): void {
    // Shrinks to nothing rather than fading, as all of them share one opacity.
    this.size.set((halfX + SPREAD) * presence, 1, (halfZ + SPREAD) * presence);
    const y = groundHeight(x, z);
    this.at.set(x, isBeach(x, z) ? Math.max(y, WATER_LEVEL + 0.024) + 0.006 : y > LAWN_HEIGHT / 2 ? LAWN_HEIGHT + 0.006 : 0.03, z);
    this.mesh.setMatrixAt(i, this.m.compose(this.at, this.turn.setFromAxisAngle(this.up, yaw), this.size));
  }
}
