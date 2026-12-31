import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

let seed = 7;
export const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
export const rr = (a, b) => a + rnd() * (b - a);
export const setSeed = s => { seed = s; };

const mats = new Map();
export function plastic(color, o = {}) {
  const k = color + JSON.stringify(o);
  if (!mats.has(k)) mats.set(k, new THREE.MeshPhysicalMaterial({
    color, roughness: .32, metalness: 0, clearcoat: .55, clearcoatRoughness: .18, envMapIntensity: 1, ...o }));
  return mats.get(k);
}
export function mesh(geo, color, x = 0, y = 0, z = 0, o) {
  const m = new THREE.Mesh(geo, color?.isMaterial ? color : plastic(color, o));
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m;
}
const geos = new Map();
export function rbox(w, h, d, r = .06, s = 4) {
  r = Math.min(r, w / 2 - .001, h / 2 - .001, d / 2 - .001);
  const k = [w, h, d, r, s].join();
  if (!geos.has(k)) geos.set(k, new RoundedBoxGeometry(w, h, d, s, r));
  return geos.get(k);
}
// rounded box whose bottom is scaled relative to its top
export function taper(wTop, wBot, h, dTop, dBot, r = .15, s = 8) {
  let g = new RoundedBoxGeometry(wTop, h, dTop, s, Math.min(r, h / 2 - .001, wTop / 2 - .001, dTop / 2 - .001));
  g.deleteAttribute('normal'); g.deleteAttribute('uv'); g.clearGroups(); g = mergeVertices(g, 1e-4);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) / h + .5;
    p.setX(i, p.getX(i) * THREE.MathUtils.lerp(wBot / wTop, 1, t));
    p.setZ(i, p.getZ(i) * THREE.MathUtils.lerp(dBot / dTop, 1, t));
  }
  g.computeVertexNormals(); return g;
}
export const ball = (r, s = 32) => new THREE.SphereGeometry(r, s, s / 2);
export function ell(color, rx, ry, rz, x, y, z, o) { const m = mesh(ball(1, 36), color, x, y, z, o); m.scale.set(rx, ry, rz); return m; }
export function cyl(r, h, bev = .03, seg = 32, r2 = r) {
  const pts = [[0, -h / 2], [r2 - bev, -h / 2], [r2 - bev * .3, -h / 2 + bev * .3], [r2, -h / 2 + bev], [r, h / 2 - bev], [r - bev * .3, h / 2 - bev * .3], [r - bev, h / 2], [0, h / 2]];
  return new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(Math.max(p[0], 0), p[1])), seg);
}
export const STUD_R = .15, STUD_H = .1;
export const studGeo = cyl(STUD_R, STUD_H, .025, 20);
export function studs(parent, nx, nz, color, y, step = .5, scale = 1, x0 = 0, z0 = 0) {
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const m = mesh(studGeo, color, x0 + (i - (nx - 1) / 2) * step, y + STUD_H / 2 * scale - .004, z0 + (j - (nz - 1) / 2) * step);
    m.scale.setScalar(scale); parent.add(m);
  }
}
// free-standing brick, sized in studs
export function brick(nx, nz, color, h = .4, step = .5, sc = 1) {
  const g = new THREE.Group();
  g.add(mesh(rbox(nx * step - .02, h, nz * step - .02, .035), color));
  studs(g, nx, nz, color, h / 2, step, step / .5);
  return g;
}
// Instanced collector for static world geometry
export class Batch {
  constructor() { this.m = new Map(); }
  put(key, geo, color, matrix, jitter = 0, o) {
    const k = key + JSON.stringify(o || {});
    if (!this.m.has(k)) this.m.set(k, { geo, o, list: [] });
    const c = new THREE.Color(color);
    if (jitter) c.offsetHSL(0, 0, rr(-jitter, jitter));
    this.m.get(k).list.push([matrix, c]);
  }
  box(w, h, d, color, x, y, z, base, jitter = .012, r = .035, o) {
    const mt = new THREE.Matrix4().makeTranslation(x, y, z); if (base) mt.premultiply(base);
    this.put(`b${w},${h},${d},${r}`, rbox(w, h, d, r, 2), color, mt, jitter, o);
  }
  stud(color, x, y, z, base) {
    const mt = new THREE.Matrix4().makeTranslation(x, y + STUD_H / 2 - .004, z); if (base) mt.premultiply(base);
    this.put('stud', studGeo, color, mt, 0);
  }
  geo(key, g, color, x, y, z, base, ry = 0, o) {
    const mt = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z); if (base) mt.premultiply(base);
    this.put(key, g, color, mt, 0, o);
  }
  flush(scene) {
    for (const { geo, list, o } of this.m.values()) {
      const im = new THREE.InstancedMesh(geo, plastic(0xffffff, o || {}), list.length);
      list.forEach(([m, c], i) => { im.setMatrixAt(i, m); im.setColorAt(i, c); });
      im.castShadow = im.receiveShadow = true; im.frustumCulled = false; scene.add(im);
    }
  }
}

// ---- v2 helpers -------------------------------------------------------------
// horizontal rounded-corner slab with bevelled top/bottom, centred on y
export function slab(w, d, h, r = .1, bev = .03) {
  const x = w / 2 - bev, z = d / 2 - bev; r = Math.min(r, x - .001, z - .001); const s = new THREE.Shape();
  s.moveTo(-x + r, -z); s.lineTo(x - r, -z); s.absarc(x - r, -z + r, r, -Math.PI / 2, 0); s.lineTo(x, z - r); s.absarc(x - r, z - r, r, 0, Math.PI / 2);
  s.lineTo(-x + r, z); s.absarc(-x + r, z - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, -z + r); s.absarc(-x + r, -z + r, r, Math.PI, Math.PI * 1.5);
  return ext(s, h, bev).rotateX(-Math.PI / 2);
}
// centred extrusion with rounded bevel; smooth normals on curves
export function ext(shape, h, bev = .03, seg = 14) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(h - 2 * bev, .001), bevelEnabled: bev > 0, bevelSize: bev, bevelThickness: bev, bevelSegments: 4, curveSegments: seg });
  g.translate(0, 0, -Math.max(h - 2 * bev, .001) / 2); return g;
}
export function flat(pts, color, o = {}) { // crisp printed decal
  const s = Array.isArray(pts) ? new THREE.Shape(pts.map(p => new THREE.Vector2(...p))) : pts;
  const m = new THREE.Mesh(new THREE.ShapeGeometry(s, 32), plastic(color, { roughness: .35, clearcoat: .4, polygonOffset: true, polygonOffsetFactor: -2, ...o })); m.receiveShadow = true; return m;
}
export function oval(rx, ry) { const s = new THREE.Shape(); s.absellipse(0, 0, rx, ry, 0, Math.PI * 2); return s; }
// tapered swept lock: radius profile along a smooth curve, flattened in `flat`
export function lock(pts, r, prof = t => Math.sqrt(Math.min(1, t / .10)) * (1 - .80 * Math.pow(t, 2.2)) * Math.sqrt(Math.min(1, (1 - t) / .035)), sx = 1, n = 36, m = 16) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))); let g = new THREE.TubeGeometry(c, n, 1, m); const p = g.attributes.position, v = new THREE.Vector3();
  const fr = c.computeFrenetFrames(n);
  for (let i = 0; i <= n; i++) { const q = c.getPointAt(i / n), k = r * Math.max(.002, prof(i / n)); for (let j = 0; j <= m; j++) { const id = i * (m + 1) + j; v.fromBufferAttribute(p, id).sub(q); const lx = v.x * sx; v.set(lx, v.y, v.z).multiplyScalar(k).add(q); p.setXYZ(id, v.x, v.y, v.z); } }
  g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g, 1e-5); g.computeVertexNormals(); return g;
}
// orient a group so its -y axis points along dir and +z is as close to hint as possible
export function aim(obj, dir, hint) {
  const y = new THREE.Vector3(...dir).normalize().negate(), z = new THREE.Vector3(...hint); z.addScaledVector(y, -z.dot(y)).normalize();
  const x = new THREE.Vector3().crossVectors(y, z); obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); return obj;
}
