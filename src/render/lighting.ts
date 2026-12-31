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

export interface Lighting { sun: THREE.DirectionalLight; follow(target: THREE.Vector3): void; setQuality(q: Quality): void }

export function createLighting(scene: THREE.Scene, quality: Quality): Lighting {
  const sun = new THREE.DirectionalLight(0xfff1da, 2.9), radius = tuning.sun.shadowRadius;
  sun.castShadow = true;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.025;
  sun.shadow.radius = 3;
  sun.shadow.mapSize.setScalar(quality.shadowMapSize);
  Object.assign(sun.shadow.camera, { left: -radius, right: radius, top: radius, bottom: -radius, near: 1, far: 45 });
  scene.add(sun, sun.target, new THREE.HemisphereLight(0xdfeaff, 0xbfc7b0, 0.45));

  const direction = new THREE.Vector3(...tuning.sun.direction).normalize();
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), direction).normalize();
  const upward = new THREE.Vector3().crossVectors(direction, right);
  const snapped = new THREE.Vector3();
  return {
    sun,
    /** Moves the shadow area with the player in whole texels, so shadow edges do not shimmer. */
    follow(target) {
      const texel = (radius * 2) / sun.shadow.mapSize.x, snap = (v: number) => Math.round(v / texel) * texel;
      snapped.copy(direction).multiplyScalar(target.dot(direction));
      snapped.addScaledVector(right, snap(target.dot(right))).addScaledVector(upward, snap(target.dot(upward)));
      sun.target.position.copy(snapped);
      sun.position.copy(snapped).addScaledVector(direction, 24);
    },
    setQuality(q) {
      if (sun.shadow.mapSize.x === q.shadowMapSize) return;
      sun.shadow.mapSize.setScalar(q.shadowMapSize);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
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
