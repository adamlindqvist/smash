import * as THREE from 'three';

/** Two thin rings and a soft glow, brighter on one side so it looks like it is racing outwards. */
function ringTexture(): THREE.Texture {
  const N = 512, canvas = document.createElement('canvas');
  canvas.width = canvas.height = N;
  const ctx = canvas.getContext('2d')!, image = ctx.createImageData(N, N);
  const bump = (d: number, w: number) => Math.exp(-(d * d) / (w * w));
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = (i / N - 0.5) * 2, v = (j / N - 0.5) * 2, r = Math.hypot(u, v), side = 0.62 + 0.38 * Math.cos(Math.atan2(v, u) - 0.75);
    const a = side * (0.95 * bump(r - 0.93, 0.013) + 0.42 * bump(r - 0.89, 0.04) + 0.5 * bump(r - 0.83, 0.009) + 0.16 * bump(r - 0.78, 0.09));
    image.data.set([255, 255, 255, Math.min(255, a * 255)], (j * N + i) * 4);
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Shockwaves that spread over the ground. */
export class Rings {
  private readonly items: { mesh: THREE.Mesh; material: THREE.MeshBasicMaterial; age: number; radius: number; time: number }[] = [];
  private next = 0;

  constructor(scene: THREE.Object3D, count = 4) {
    const geometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), map = ringTexture();
    for (let i = 0; i < count; i++) {
      const material = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, fog: false });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.visible = false;
      scene.add(mesh);
      this.items.push({ mesh, material, age: Infinity, radius: 1, time: 1 });
    }
  }

  show(x: number, y: number, z: number, radius: number, time: number): void {
    const item = this.items[this.next++ % this.items.length]!;
    Object.assign(item, { age: 0, radius, time });
    item.mesh.position.set(x, y, z);
  }

  update(dt: number): void {
    for (const item of this.items) {
      item.age += dt;
      const t = item.age / item.time;
      item.mesh.visible = t < 1;
      if (!item.mesh.visible) continue;
      item.mesh.scale.setScalar(item.radius * (0.25 + 0.75 * (1 - (1 - t) ** 3)));
      item.material.opacity = 1 - t ** 2.2;
    }
  }

  warm(visible: boolean): void { for (const { mesh } of this.items) { mesh.visible = visible; mesh.frustumCulled = !visible; } }
}
