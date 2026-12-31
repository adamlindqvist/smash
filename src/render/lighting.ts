import * as THREE from 'three';
import { palette } from '../config/palette';
import type { Quality } from '../config/quality';
import { tuning } from '../config/tuning';

/** A small daylight studio, rendered once into the reflections that make plastic look like plastic. */
export function createEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const studio = new THREE.Scene();
  studio.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 p; void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 p;
      void main() {
        float y = normalize(p).y;
        vec3 c = mix(vec3(.92, .95, 1.), vec3(.55, .74, 1.), smoothstep(0., .8, y));
        c = mix(c, vec3(.52, .54, .52), 1. - smoothstep(-.25, .02, y));
        gl_FragColor = vec4(c * .9, 1.);
      }`,
  })));
  const softbox = (at: THREE.Vector3Tuple, w: number, h: number, intensity: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({
      color: new THREE.Color(1, 0.97, 0.91).multiplyScalar(intensity), side: THREE.DoubleSide,
    }));
    m.position.set(...at);
    m.lookAt(0, 0, 0);
    studio.add(m);
  };
  softbox([12, 20, 12], 13, 9, 9);
  softbox([-18, 16, 8], 5, 14, 3.5);
  softbox([0, 18, -16], 20, 6, 3);
  const pmrem = new THREE.PMREMGenerator(renderer), texture = pmrem.fromScene(studio, 0.012).texture;
  pmrem.dispose();
  studio.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
  return texture;
}

/** Tallest thing that throws a shadow, and how far away shadows still matter. */
const TALLEST = 4.6, FARTHEST = 30;
/** Extra room around the picture for soft edges and rounding. */
const MARGIN = 0.4;

export interface ShadowArea { right: THREE.Vector3; up: THREE.Vector3; left: number; width: number; bottom: number; height: number; nearest: number; depth: number }

/**
 * The smallest rectangle, seen from the sun, that holds everything the camera can see. The camera never
 * turns, so relative to the camera it is always the same rectangle: it can be worked out once and carried along.
 */
export function fitShadowArea(camera: THREE.PerspectiveCamera, sun: THREE.Vector3, eyeHeights: readonly number[]): ShadowArea {
  const points: THREE.Vector3[] = [], ray = new THREE.Vector3();
  camera.updateMatrixWorld();
  // Not just the corners: because far rays are cut off, the middle of the top edge can reach farther north.
  for (const eye of eyeHeights) for (const x of [-1, -0.6, -0.3, 0, 0.3, 0.6, 1]) for (const y of [-1, 1]) {
    ray.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize();
    for (const level of [0, TALLEST]) points.push(ray.clone().multiplyScalar(Math.min((eye - level) / Math.max(-ray.y, 1e-3), FARTHEST)));
  }
  const side = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), sun).normalize(), over = new THREE.Vector3().crossVectors(sun, side);
  const range = (axis: THREE.Vector3) => { const d = points.map((p) => p.dot(axis)); return [Math.min(...d), Math.max(...d)] as const; };
  let best: ShadowArea | null = null;
  for (let a = 0; a < Math.PI / 2; a += Math.PI / 60) {
    const right = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(over, Math.sin(a)), up = new THREE.Vector3().crossVectors(sun, right);
    const [left, r] = range(right), [bottom, t] = range(up), [far, near] = range(sun);
    const area = { right, up, left: left - MARGIN, width: r - left + 2 * MARGIN, bottom: bottom - MARGIN, height: t - bottom + 2 * MARGIN, nearest: near, depth: near - far };
    if (!best || area.width * area.height < best.width * best.height) best = area;
  }
  return best!;
}

export interface Lighting {
  sun: THREE.DirectionalLight;
  /** Call when the shape of the picture changes. */
  fit(camera: THREE.PerspectiveCamera): void;
  follow(camera: THREE.Camera): void;
  setQuality(q: Quality): void;
}

export function createLighting(scene: THREE.Scene, quality: Quality): Lighting {
  const sun = new THREE.DirectionalLight(0xfff1da, 2.9), { shadow } = sun;
  sun.castShadow = true;
  shadow.radius = 2.2;
  shadow.mapSize.setScalar(quality.shadowMapSize);
  scene.add(sun, sun.target, new THREE.HemisphereLight(0xdfeaff, 0x9fb58a, 0.5));

  const direction = new THREE.Vector3(...tuning.sun.direction).normalize(), centre = new THREE.Vector3();
  /** Room towards the sun for things outside the picture whose shadows fall into it. */
  const before = TALLEST / direction.y + 2;
  let area: ShadowArea | null = null;

  const sharpen = () => {
    if (!area) return;
    const texel = Math.max(area.width, area.height) / shadow.mapSize.x;
    shadow.bias = -0.012 / shadow.camera.far;
    shadow.normalBias = texel * 1.3;
  };
  return {
    sun,
    fit(camera) {
      area = fitShadowArea(camera, direction, [6.4, 8.6]);
      const { width, height, depth, up } = area;
      Object.assign(shadow.camera, { left: -width / 2, right: width / 2, top: height / 2, bottom: -height / 2, near: 0.1, far: depth + before + 1 });
      shadow.camera.up.copy(up);
      shadow.camera.updateProjectionMatrix();
      sharpen();
    },
    /** Carries the shadow area along with the camera in whole texels, so that shadow edges stay perfectly still. */
    follow({ position: eye }) {
      if (!area) return;
      const { right, up, left, width, bottom, height, nearest } = area, size = shadow.mapSize.x;
      const snap = (v: number, texel: number) => Math.round(v / texel) * texel;
      centre.copy(direction).multiplyScalar(eye.dot(direction) + nearest);
      centre.addScaledVector(right, snap(eye.dot(right) + left + width / 2, width / size));
      centre.addScaledVector(up, snap(eye.dot(up) + bottom + height / 2, height / size));
      sun.position.copy(centre).addScaledVector(direction, before);
      sun.target.position.copy(centre);
    },
    setQuality(q) {
      if (shadow.mapSize.x === q.shadowMapSize) return;
      shadow.mapSize.setScalar(q.shadowMapSize);
      shadow.map?.dispose();
      shadow.map = null;
      sharpen();
    },
  };
}

export function createSky(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 2;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!, gradient = ctx.createLinearGradient(0, 0, 0, 256);
  gradient.addColorStop(0, `#${palette.skyTop.toString(16)}`);
  gradient.addColorStop(1, `#${palette.skyHorizon.toString(16)}`);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 2, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
