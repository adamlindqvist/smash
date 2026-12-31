import * as THREE from 'three';
import { DRAW_ORDER } from './drawOrder';

/** Outline of the comic flash, traced from reference/0-malbild.png and centred on the fist. */
const STAR = [
  [735, 352], [760, 410], [805, 378], [806, 430], [855, 437], [824, 474], [845, 503], [812, 522], [806, 592], [774, 572],
  [672, 640], [716, 580], [676, 566], [712, 520], [667, 441], [716, 455], [689, 391], [738, 428],
].map(([x, y]) => new THREE.Vector2((x! - 768) / 130, (492 - y!) / 130));

const GROW = 0.05, HOLD = 0.13, FADE = 0.1;


function starGeometry(): THREE.BufferGeometry {
  const position: number[] = [], color: number[] = [], c = new THREE.Color();
  for (const [scale, hex, z] of [[1.08, 0xf0a800, 0], [1, 0xffe81a, 0.01], [0.66, 0xffffff, 0.02]] as const) {
    c.set(hex);
    for (const face of THREE.ShapeUtils.triangulateShape(STAR, [])) for (const i of face) {
      position.push(STAR[i]!.x * scale, STAR[i]!.y * scale, z);
      color.push(c.r, c.g, c.b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return g;
}

/** The yellow and white comic star. Drawn over the car but behind Buster, so the fist stays readable. */
export class Bursts {
  private readonly items: { mesh: THREE.Mesh; age: number; size: number }[] = [];
  private next = 0;

  constructor(scene: THREE.Object3D, private readonly facing: THREE.Quaternion, count = 3) {
    const geometry = starGeometry();
    const material = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.renderOrder = DRAW_ORDER.burst;
      mesh.visible = false;
      scene.add(mesh);
      this.items.push({ mesh, age: Infinity, size: 1 });
    }
  }

  show(x: number, y: number, z: number, size: number, mirrored: boolean): void {
    const item = this.items[this.next++ % this.items.length]!;
    item.age = 0;
    item.size = size;
    item.mesh.position.set(x, y, z);
    item.mesh.quaternion.copy(this.facing);
    item.mesh.rotateZ((Math.random() - 0.5) * 0.7);
    if (mirrored) item.mesh.rotateY(Math.PI);
  }

  update(dt: number): void {
    for (const item of this.items) {
      item.age += dt;
      const { age, mesh, size } = item, total = GROW + HOLD + FADE;
      mesh.visible = age < total;
      if (!mesh.visible) continue;
      const k = age < GROW ? 0.45 + 0.7 * (age / GROW) : age < GROW + HOLD ? 1.15 - 0.15 * ((age - GROW) / HOLD) : 1 - ((age - GROW - HOLD) / FADE) ** 2;
      mesh.scale.setScalar(Math.max(0.01, k * size));
    }
  }

  warm(visible: boolean): void { for (const { mesh } of this.items) { mesh.visible = visible; mesh.frustumCulled = !visible; } }
}
