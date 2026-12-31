import * as THREE from 'three';

const POINTS = 9, FADE = 0.16;

interface Trail { owner: object | null; points: THREE.Vector3[]; count: number; width: number; strength: number; fading: number; fed: boolean }

const along = new THREE.Vector3(), across = new THREE.Vector3();

/** White motion arcs behind fast things, as in the target image. All ribbons share one mesh. */
export class Trails {
  private readonly trails: Trail[];
  private readonly position: THREE.BufferAttribute;
  private readonly color: THREE.BufferAttribute;
  private readonly mesh: THREE.Mesh;

  constructor(scene: THREE.Object3D, private readonly toCamera: THREE.Vector3, count = 14) {
    this.trails = Array.from({ length: count }, () => ({ owner: null, points: Array.from({ length: POINTS }, () => new THREE.Vector3()), count: 0, width: 0, strength: 0, fading: 0, fed: false }));
    const vertices = count * POINTS * 2, index: number[] = [];
    for (let t = 0; t < count; t++) for (let i = 0; i < POINTS - 1; i++) {
      const v = (t * POINTS + i) * 2;
      index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
    }
    const g = new THREE.BufferGeometry();
    this.position = new THREE.BufferAttribute(new Float32Array(vertices * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.color = new THREE.BufferAttribute(new Float32Array(vertices * 4).fill(1), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.position);
    g.setAttribute('color', this.color);
    g.setIndex(index);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  /** Call every frame for as long as `owner` should leave a trail; stop calling and it fades out. */
  feed(owner: object, at: THREE.Vector3, width: number, strength: number): void {
    let trail = this.trails.find((t) => t.owner === owner && t.fading === 0);
    if (!trail) {
      trail = this.trails.find((t) => t.owner === null);
      if (!trail) return;
      Object.assign(trail, { owner, count: 0, width, strength, fading: 0 });
    }
    trail.fed = true;
    for (let i = Math.min(trail.count, POINTS - 1); i > 0; i--) trail.points[i]!.copy(trail.points[i - 1]!);
    trail.points[0]!.copy(at);
    trail.count = Math.min(trail.count + 1, POINTS);
  }

  update(dt: number): void {
    let v = 0;
    for (const trail of this.trails) {
      if (trail.owner && !trail.fed && (trail.fading += dt) > FADE) trail.owner = null;
      trail.fed = false;
      const alive = trail.owner !== null && trail.count > 2, fade = 1 - trail.fading / FADE;
      for (let i = 0; i < POINTS; i++, v += 2) {
        const p = trail.points[Math.min(i, Math.max(0, trail.count - 1))]!, k = i / (POINTS - 1);
        across.set(0, 0, 0);
        if (alive) {
          along.subVectors(trail.points[Math.max(0, i - 1)]!, trail.points[Math.min(i + 1, trail.count - 1)]!);
          across.crossVectors(along, this.toCamera);
          if (across.lengthSq() > 1e-8) across.setLength(trail.width * Math.sin(Math.PI * Math.min(1, 0.12 + k * 0.88)) * 0.5);
        }
        this.position.setXYZ(v, p.x + across.x, p.y + across.y, p.z + across.z);
        this.position.setXYZ(v + 1, p.x - across.x, p.y - across.y, p.z - across.z);
        const alpha = alive ? trail.strength * fade * (1 - k * 0.7) : 0;
        this.color.setW(v, alpha);
        this.color.setW(v + 1, alpha);
      }
    }
    this.mesh.visible = this.trails.some((t) => t.owner !== null);
    if (this.mesh.visible) this.position.needsUpdate = this.color.needsUpdate = true;
  }

  warm(visible: boolean): void { this.mesh.visible = visible; }
}
