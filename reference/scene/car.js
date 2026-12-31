import * as THREE from 'three';
import { mesh, rbox, taper, cyl, ball, slab, ext, plastic } from './lib.js';
const DARK = 0x7c0d10, SIL = 0xb4bac4;
const glassMat = () => new THREE.MeshPhysicalMaterial({ color: 0x35c9c4, transparent: true, opacity: .42, roughness: .05, clearcoat: 1, clearcoatRoughness: .03, depthWrite: false, side: THREE.DoubleSide });
const quad = (a, b, c, d) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3)); g.computeVertexNormals(); return g; };
const rod = (a, b, r, mat) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), m = mesh(rbox(r, A.distanceTo(B) + r * .6, r, r * .35), mat); m.position.copy(A).lerp(B, .5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize()); return m; };
export function wheel(r = .31, w = .24, tread = 1) {
  const g = new THREE.Group(), T = { roughness: .62, clearcoat: .08 }, a = mesh(cyl(r, w, .05, 40), 0x24262b, 0, 0, 0, T); a.rotation.x = Math.PI / 2; g.add(a);
  if (tread) for (let i = 0; i < 18; i++) for (const s of [-1, 1]) { const t = (i + (s > 0 ? .5 : 0)) / 18 * 6.283, b = mesh(rbox(.085, .05, w * .46, .014, 2), 0x202227, Math.cos(t) * (r + .008), Math.sin(t) * (r + .008), s * w * .25, T); b.rotation.z = t + Math.PI / 2; g.add(b); }
  const h = mesh(cyl(r * .60, w + .02, .02, 36), 0x8f959f); h.rotation.x = Math.PI / 2; g.add(h);
  for (const s of [-1, 1]) { const rim = mesh(new THREE.TorusGeometry(r * .56, .028, 12, 40), SIL, 0, 0, s * (w / 2 + .012)); g.add(rim); const c = mesh(cyl(r * .30, .07, .025, 30), SIL, 0, 0, s * (w / 2 + .02)); c.rotation.x = Math.PI / 2; g.add(c); }
  return g;
}
export function roofShell(color) { // hollow roof: visible cavity when it flips
  const g = new THREE.Group(), L = 1.26, W = 1.02;
  g.add(mesh(slab(L, W, .12, .12, .04), color, 0, .15, 0));
  for (const s of [-1, 1]) {
    const a = mesh(rbox(L + .20, .30, .10, .04), color, 0, .02, s * (W / 2 + .02)); a.rotation.x = -s * .42; g.add(a);
    const b = mesh(rbox(.10, .30, W + .14, .04), color, s * (L / 2 + .03), .02, 0); b.rotation.z = s * .42; g.add(b);
  }
  g.add(mesh(rbox(L - .06, .03, W - .06, .01), DARK, 0, .08, 0));
  for (let i = 0; i < 3; i++) for (const z of [-.26, .26]) g.add(mesh(cyl(.115, .11, .03, 28), color, (i - 1) * .40, .255, z));
  return g;
}
export function brickB(nx, nz, color, u = .36, h = .34) { const g = new THREE.Group(); g.add(mesh(rbox(nx * u, h, nz * u, .035), color)); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) g.add(mesh(cyl(u * .31, .11, .03, 28), color, (i - (nx - 1) / 2) * u, h / 2 + .045, (j - (nz - 1) / 2) * u)); return g; }

// forward = +x, sits on y = 0. smashed: crumpled bonnet, roof and one rear wheel gone
export function car(C, { smashed = false } = {}) {
  const g = new THREE.Group(), add = (m, x, y, z, r) => { if (x !== undefined) m.position.set(x, y, z); if (r) m.rotation.set(...r); g.add(m); return m; }, W = 1.46;
  add(mesh(rbox(2.5, .16, 1.22, .05), 0x2c2f36), 0, .27, 0);
  // side body profile with wheel arches
  const s = new THREE.Shape(), R = .37; s.moveTo(-1.22, .30); s.lineTo(-.80 - R, .30); s.absarc(-.80, .30, R, Math.PI, 0, true); s.lineTo(.74 - R, .30); s.absarc(.74, .30, R, Math.PI, 0, true); s.lineTo(1.20, .30);
  s.lineTo(1.20, .66); s.quadraticCurveTo(1.18, .78, 1.04, .80); s.lineTo(.42, .86); s.lineTo(-1.10, .88); s.quadraticCurveTo(-1.24, .86, -1.25, .72); s.closePath();
  for (const z of [-1, 1]) {
    add(mesh(ext(s, .24, .035, 24), C), 0, 0, z * (W / 2 - .12));
    for (const x of [-.80, .74]) { const f = new THREE.Shape(); f.absarc(0, 0, .47, 0, Math.PI); f.lineTo(-.36, 0); f.absarc(0, 0, .36, Math.PI, 0, true); f.closePath(); add(mesh(ext(f, .30, .045, 28), C), x, .31, z * (W / 2 - .045)); }
    add(mesh(rbox(.018, .46, .02, .006, 2), DARK), -.36, .60, z * (W / 2 + .002)); add(mesh(rbox(.018, .46, .02, .006, 2), DARK), .28, .62, z * (W / 2 + .002));
    for (const x of [-.20, -.62]) if (x > -.5) add(mesh(rbox(.18, .075, .08, .03), C), x, .74, z * (W / 2 + .03));
    add(mesh(rbox(.16, .14, .14, .045), C), .36, .92, z * (W / 2 + .06));
  }
  add(mesh(rbox(.42, .50, 1.10, .06), C), -1.02, .62, 0); // boot
  add(mesh(rbox(.30, .10, 1.30, .04), C), -1.05, .87, 0);
  add(mesh(rbox(.14, .46, 1.30, .05), C), 1.14, .56, 0);  // nose
  // two-piece bumper
  for (const z of [-1, 1]) add(mesh(rbox(.30, .25, .80, .07), C), 1.27, .27, z * .402);
  for (const z of [-1, 1]) add(mesh(rbox(.24, .22, .78, .06), C), -1.27, .28, z * .39);
  add(mesh(rbox(.06, .25, .70, .025), 0x7d8490), 1.225, .545, 0); for (let i = 0; i < 4; i++) add(mesh(rbox(.05, .036, .66, .014), 0xccd2da), 1.262, .455 + i * .06, 0);
  for (const z of [-1, 1]) {
    const o = mesh(cyl(.20, .22, .04, 40), C); o.rotation.z = -Math.PI / 2; add(o, 1.17, .60, z * .53);
    const t = mesh(new THREE.TorusGeometry(.158, .026, 12, 40), 0xd8dce2); t.rotation.y = Math.PI / 2; add(t, 1.285, .60, z * .53);
    const l = mesh(ball(.152, 32), 0xfff0c4, 0, 0, 0, { emissive: 0xffd98a, emissiveIntensity: .35, roughness: .12 }); l.scale.x = .38; add(l, 1.27, .60, z * .53);
    add(mesh(rbox(.05, .14, .20, .025), 0xff5a2a), -1.24, .70, z * .55);
  }
  add(mesh(rbox(.95, .12, 1.14, .03), DARK), -.18, .46, 0); // cabin floor + seats
  for (const z of [-.28, .28]) for (const x of [.0, -.52]) { add(mesh(rbox(.32, .20, .42, .06), C), x, .72, z); add(mesh(rbox(.13, .42, .42, .06), C), x - .18, .86, z); }
  add(mesh(rbox(.16, .16, 1.1, .05), C), .38, .84, 0);
  // greenhouse
  const y0 = .88, y1 = 1.46, zb = .63, zt = .50, xf = .46, xft = .10, xr = -.74, xrt = -.62, gm = glassMat(), rim = new THREE.MeshPhysicalMaterial({ color: 0x4fd6d0, transparent: true, opacity: .8, roughness: .12, clearcoat: 1 });
  const q = (...a) => { const m = new THREE.Mesh(quad(...a), gm); m.renderOrder = 2; g.add(m); }, e = (a, b, r = .045) => g.add(rod(a, b, r, rim));
  q([xf, y0, -zb], [xf, y0, zb], [xft, y1, zt], [xft, y1, -zt]);
  for (const z of [-1, 1]) { q([xf, y0, z * zb], [xr, y0, z * zb], [xrt, y1, z * zt], [xft, y1, z * zt]); e([xf, y0, z * zb], [xft, y1, z * zt], .06); e([xft, y1, z * zt], [xrt, y1, z * zt]); e([xf, y0, z * zb], [xr, y0, z * zb]); e([-.20, y0, z * zb], [-.24, y1, z * zt], .05); }
  e([xf, y0, -zb], [xf, y0, zb]); e([xft, y1, -zt], [xft, y1, zt]);
  for (const z of [-1, 1]) g.add(rod([-1.02, .86, z * .62], [-.66, 1.49, z * .50], .15, plastic(C))); // red C-pillars + header
  add(mesh(rbox(.18, .11, 1.12, .045), C), -.66, 1.49, 0); q([-.72, y1, -zt], [-.72, y1, zt], [-1.02, y0, zb], [-1.02, y0, -zb]);
  if (smashed) {
    add(mesh(rbox(.66, .10, 1.10, .03), DARK), .78, .56, 0);
    // crumpled bonnet slabs [x,y,z, w,d, rx,ry,rz]
    for (const [x, y, z, w, d, a, b, c] of [[.62, .93, .40, .56, .42, .10, .35, -.10], [.88, .80, .10, .60, .32, -.30, .70, .22], [.58, .97, -.08, .50, .38, .22, -.25, .16], [.90, .90, -.30, .58, .42, -.18, -.45, .42], [.56, 1.02, -.46, .42, .34, .30, .30, .10], [1.02, .74, .34, .34, .26, .35, .9, -.25], [1.02, .82, -.52, .32, .28, .3, .2, .75]]) add(mesh(rbox(w, .13, d, .032), C), x, y, z, [a, b, c]);
  } else { add(mesh(rbox(.72, .13, 1.16, .05), C), .78, .84, 0); const r = roofShell(C); r.position.set(-.26, 1.46, 0); r.scale.set(.80, .8, 1.02); g.add(r); }
  [[.74, 1], [.74, -1], [-.80, 1], [-.80, -1]].forEach(([x, z], i) => { const w = wheel(.30, .24, 0); w.position.set(x, .30, z * (W / 2 - .06)); g.add(w); });
  return g;
}
