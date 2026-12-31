import * as THREE from 'three';
import { Batch, mesh, rbox, cyl, ball, ell, taper, slab, ext, rr, rnd, setSeed } from './lib.js';
let WD = false; const LAWN = 0x3da823, LEAF = 0x1f9a34, CURB = 0xb4aeb9, ROAD = 0x606a8e, YEL = 0xffcb14, RED = 0xd81f1f, WHITE = 0xf6f1ea, LIME = 0x9cc41c, GY = .14;
const SG = cyl(.105, .10, .028, 20), SB = cyl(.135, .11, .035, 26);
const P2 = a => a.map(p => new THREE.Vector2(...p));
// kerb lines recovered from the approved picture
const inner = [[-16, -3.2], [-8, -3.2], [0, -3.2], [4.6, -3.2], [6.6, -3.45], [8.1, -4.4], [8.95, -6.1], [9.15, -8.2], [8.3, -10.6], [6, -12.6], [0, -13.6], [-16, -13.6]];
const outer = [[-16, -18], [0, -18], [6, -16.8], [9.4, -13.4], [11.3, -10.0], [13.2, -7.0], [14.4, -3], [13.8, 1], [11.5, 3.6], [8, 4.3], [2, 4.3], [-4, 4.3], [-16, 4.3]];
const curve = a => new THREE.CatmullRomCurve3(a.map(p => new THREE.Vector3(p[0], 0, p[1])), false, 'centripetal');
function kerb(B, c, side) { const L = c.getLength(), n = Math.round(L / .74); for (let i = 0; i < n; i++) { const t = (i + .5) / n, p = c.getPointAt(t), d = c.getTangentAt(t), m = new THREE.Matrix4().makeRotationY(-Math.atan2(d.z, d.x)).setPosition(p.x - d.z * side * .2, .085, p.z + d.x * side * .2); B.put('kerb', rbox(.725, .19, .40, .035, 3), CURB, m, .012); } }
function lawn(scene, B, pts, inside) {
  const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p.x, -p.z))), m = mesh(new THREE.ExtrudeGeometry(s, { depth: GY, bevelEnabled: false }).rotateX(-Math.PI / 2), LAWN); scene.add(m);
  for (let x = WD ? -16 : -12; x < (WD ? 26 : 17); x += .33) for (let z = WD ? -30 : -20; z < (WD ? 12 : 9); z += .33) if (inside(x, z)) B.geo('st', SG, LAWN, x, GY + .045, z);
}
const poly = pts => (x, z) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) c = !c; } return c; };
const near = (pts, x, z) => Math.min(...pts.map(p => Math.hypot(p.x - x, p.z - z)));

export function flower(scene, x, z, c, k = 1, y = GY, leaves = true) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(k); const h = leaves ? .44 : .10;
  if (leaves) { g.add(mesh(cyl(.05, h, .015, 16), 0x1c8f2f, 0, h / 2, 0)); for (let i = 0; i < 4; i++) { const a = i * 1.571 + .5, l = ell(LEAF, .17, .055, .10, Math.cos(a) * .17, .12 + (i % 2) * .07, Math.sin(a) * .17); l.rotation.set(0, -a, .35); g.add(l); } }
  const t = new THREE.Group(); t.position.y = h; t.rotation.set(.42, 0, .1); g.add(t);
  for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283 + .3; t.add(mesh(cyl(.098, .13, .042, 24), c, Math.cos(a) * .135, .03, Math.sin(a) * .135)); }
  t.add(mesh(cyl(.085, .10, .035, 24), c === 0xffcf14 ? 0xffb000 : c === 0xffffff ? 0xffcf14 : c, 0, .10, 0)); scene.add(g);
}
const wedge = new Map();
function disc(p, r, y, h, c, split = 4, off = 0) { const k = r + ',' + h; if (!wedge.has(k)) { const s = new THREE.Shape(), b = .045, q = Math.PI / 2; s.moveTo(b, b); s.lineTo(r - b, b); s.absarc(0, 0, r - b, .05, q - .05); s.lineTo(b, r - b); s.closePath(); wedge.set(k, ext(s, h, .045, 16).rotateX(-Math.PI / 2)); }
  for (let i = 0; i < 4; i++) { const m = mesh(wedge.get(k), c, 0, y, 0, { roughness: .42 }); m.rotation.y = off + i * Math.PI / 2; p.add(m); } }
export function tree(scene, x, z, k = 1, ry = 0) {
  const g = new THREE.Group(); g.position.set(x, GY, z); g.scale.setScalar(k); g.rotation.y = ry; const B1 = 0x8d4420, C2 = 0x5fb526;
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const a = i % 2; g.add(mesh(rbox(a ? .27 : .54, .325, a ? .54 : .27, .025), B1, a ? s * .136 : 0, .16 + i * .33, a ? 0 : s * .136)); }
  for (const [a, b] of [[.5, .3], [-.45, .4], [.3, -.5], [-.4, -.4]]) g.add(mesh(rbox(.5, .26, .42, .05), C2, a, 1.24, b, { roughness: .45 }));
  const D = [[1.06, 1.52, .42, 0], [.82, 1.95, .46, .5], [.60, 2.42, .50, .2], [.36, 2.86, .42, .7]];
  D.forEach(([r, y, h, o], i) => { disc(g, r, y, h, LIME, 4, o); const n = [11, 8, 5, 1][i], e = i < 3 ? (r + D[i + 1][0]) / 2 : 0; for (let q = 0; q < n; q++) g.add(mesh(cyl(.115, .11, .035, 24), LIME, Math.cos(q / n * 6.283 + o) * e, y + h / 2 + .045, Math.sin(q / n * 6.283 + o) * e, { roughness: .42 })); });
  scene.add(g);
}
function fence(scene, x0, z0, x1, z1) {
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.round(L / .285)), g = new THREE.Group(); g.position.set((x0 + x1) / 2, GY, (z0 + z1) / 2); g.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
  const s = new THREE.Shape(), w = .085; s.moveTo(-w, 0); s.lineTo(w, 0); s.lineTo(w, .66); s.absarc(0, .66, w, 0, Math.PI); s.closePath(); const P = ext(s, .13, .025, 12);
  for (let i = 0; i < n; i++) g.add(mesh(P, WHITE, -L / 2 + (i + .5) * L / n, .02, 0)); for (const y of [.24, .54]) g.add(mesh(rbox(L, .10, .07, .02), WHITE, 0, y, -.05)); scene.add(g);
}
export function hydrant(scene, x, z, k = 1) {
  const g = new THREE.Group(); g.position.set(x, GY, z); g.scale.setScalar(k); const C = 0xdf1d18, a = (geo, x, y, z, rx = 0, rz = 0) => { const m = mesh(geo, C, x, y, z); m.rotation.set(rx, 0, rz); g.add(m); };
  a(cyl(.27, .10, .03, 36), 0, .05, 0); a(cyl(.195, .56, .03, 36), 0, .36, 0); a(cyl(.245, .08, .03, 36), 0, .64, 0); a(ball(.20, 32), 0, .69, 0); a(cyl(.07, .10, .025, 24), 0, .91, 0); a(cyl(.235, .06, .02, 36), 0, .17, 0);
  for (const s of [-1, 1]) { a(cyl(.10, .16, .03, 28), s * .22, .44, 0, 0, Math.PI / 2); a(cyl(.065, .10, .02, 24), s * .32, .44, 0, 0, Math.PI / 2); } a(cyl(.125, .16, .03, 32), 0, .42, .20, Math.PI / 2); a(cyl(.07, .08, .02, 24), 0, .42, .31, Math.PI / 2); scene.add(g);
}
function house(scene, B, x0, x1, zf, depth, C) {
  const w = x1 - x0, cx = (x0 + x1) / 2, H = 1.80, rh = .225, add = (m, x, y, z, r) => { m.position.set(x, y, z); if (r) m.rotation.set(...r); scene.add(m); return m; };
  add(mesh(rbox(w - .06, H, depth - .06, .03), C.wall), cx, GY + H / 2, zf - depth / 2);
  for (let r = 0; r < 8; r++) { const y = GY + rh * (r + .5), o = r % 2 ? .45 : 0;
    for (let x = x0 - o; x < x1 - .02; x += .9) { const a = Math.max(x, x0), e = Math.min(x + .9, x1); if (e - a > .08) B.box(+(e - a - .008).toFixed(3), rh - .008, .3, C.wall, (a + e) / 2, y, zf - .15, null, .006, .014); }
    for (let z = -o; z < depth - .02; z += .9) { const a = Math.max(z, 0), e = Math.min(z + .9, depth); if (e - a > .08) for (const s of [x0 + .15, x1 - .15]) B.box(.302, rh - .008, +(e - a - .008).toFixed(3), C.wall, s, y, zf - (a + e) / 2, null, .006, .014); } }
  // studded plate roof
  const eave = GY + H, sl = .72, hd = depth / 2 + .32, len = hd / Math.cos(sl), rise = hd * Math.tan(sl);
  for (const s of [1, -1]) { const g = new THREE.Group(); g.position.set(cx, eave + rise / 2 - .06, zf - depth / 2 + s * hd / 2); g.rotation.x = s * sl;
    for (let i = 0; i < 3; i++) g.add(mesh(rbox((w + .56) / 3 - .008, .20, len + .1, .04), C.roof, (i - 1) * (w + .56) / 3, 0, 0));
    if (s > 0) for (let i = 0; i < Math.floor((w + .4) / .46); i++) for (let j = 0; j < Math.floor(len / .44); j++) { const px = -(w + .4) / 2 + .25 + i * .46, pz = len / 2 - .25 - j * .44; if (Math.abs(px + cx - C.door) < .86 - (len / 2 - pz) * .30 && j < 3) continue; g.add(mesh(SB, C.roof, px, .15, pz)); }
    scene.add(g); }
  const ga = new THREE.Shape(P2([[-depth / 2, 0], [depth / 2, 0], [0, depth / 2 * Math.tan(sl)]])); for (const x of [x0 + .1, x1 - .1]) add(mesh(ext(ga, .2, .01), C.wall), x, eave - .06, zf - depth / 2, [0, Math.PI / 2, 0]);
  // centre gable over the door
  const dx = C.door, gw = .86, gh = .76; const gs = new THREE.Shape(P2([[-gw, -.5], [gw, -.5], [gw, 0], [0, gh], [-gw, 0]])); add(mesh(ext(gs, .7, .01), C.wall), dx, eave, zf - .32);
  for (const s of [-1, 1]) add(mesh(rbox(1.22, .20, 1.36, .045), C.roof), dx + s * .50, eave + .52, zf - .42, [0, 0, -s * .72]);
  const arch = (hw, h, d, c, z, dy = 0) => { const s = new THREE.Shape(); s.moveTo(-hw, 0); s.lineTo(hw, 0); s.lineTo(hw, h - hw); s.absarc(0, h - hw, hw, 0, Math.PI); s.closePath(); add(mesh(ext(s, d, .03, 28), c), dx, GY + .30 + dy, z); };
  arch(.50, 1.50, .22, WHITE, zf + .03); arch(.36, 1.35, .10, C.doorC, zf + .13);
  for (const x of [-.13, .13]) add(mesh(rbox(.014, 1.16, .01, .003, 1), 0x8f1010), dx + x, GY + .90, zf + .182);
  add(mesh(ball(.095, 28), 0xffcf14), dx + .24, GY + .92, zf + .25);
  for (const [sw, sh, sd, y, z] of [[1.42, .17, .50, .085, .62], [1.12, .17, .55, .255, .30]]) for (const s of [-1, 1]) add(mesh(rbox(sw / 2 - .006, sh * 1.0, sd, .03), CURB), dx + s * sw / 4, GY + y, zf + z);
  add(mesh(rbox(1.16, .1, .6, .03), CURB), dx, GY + .12, zf + .3);
  for (const [x, fc] of C.wins) { const y = GY + 1.12, W = .90, h = .98; add(mesh(rbox(W, h, .16, .035), WHITE), x, y, zf + .03);
    for (const a of [-1, 1]) for (const b of [-1, 1]) add(mesh(rbox(.32, .355, .05, .015), 0x3fa3c4, 0, 0, 0, { roughness: .05, clearcoat: 1 }), x + a * .195, y + b * .208, zf + .10);
    add(mesh(rbox(.94, .23, .34, .045), 0x2fa336), x, y - .58, zf + .22); for (const a of [-1, 1]) flower(scene, x + a * .21, zf + .24, fc, 1.0, y - .48, false); for (const a of [-1, 0, 1]) add(mesh(SG, 0x2fa336), x + a * .3, y - .44, zf + .33); }
  const lx = dx + .82, ly = GY + 1.36, K = 0x23252b; add(mesh(rbox(.10, .5, .06, .02), K), lx, ly, zf + .03); add(mesh(cyl(.10, .10, .03, 28, .20), K), lx, ly + .24, zf + .20); add(mesh(cyl(.07, .10, .02, 24), K), lx, ly + .34, zf + .20); add(mesh(cyl(.15, .07, .02, 28), K), lx, ly - .24, zf + .20);
  add(mesh(cyl(.125, .36, .02, 28), 0xffd870, 0, 0, 0, { emissive: 0xffb52e, emissiveIntensity: .9 }), lx, ly + .0, zf + .20); for (let i = 0; i < 4; i++) { const a = i * 1.571 + .78; add(mesh(rbox(.026, .40, .026, .008, 2), K), lx + Math.cos(a) * .135, ly, zf + .20 + Math.sin(a) * .135); }
}
export function world(scene, { wide = false } = {}) {
  WD = wide; setSeed(5); const B = new Batch(), ci = curve(inner), co = curve(outer), pi = ci.getSpacedPoints(160), po = co.getSpacedPoints(200);
  for (let x = -16; x < 20; x += 3) for (let z = -20; z < 11; z += 3) B.box(2.996, .2, 2.996, ROAD, x, -.10, z, null, .004, .008, { roughness: .42, clearcoat: .22, clearcoatRoughness: .35 });
  scene.add(mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), 0x515c82, 0, -.012, -5));
  kerb(B, ci, -1 * -1 * -1); kerb(B, co, -1);
  const off = (pts, d) => pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], t = b.clone().sub(a).normalize(); return new THREE.Vector3(p.x + t.z * d, 0, p.z - t.x * d); });
  const A = off(pi, .36), O = [...off(po, .36), new THREE.Vector3(-16, 0, 12), new THREE.Vector3(26, 0, 12), new THREE.Vector3(26, 0, -30), new THREE.Vector3(-16, 0, -30)];
  const ia = poly(A), io = poly(O); const H = [-2.42, 2.62, -5.6, 3.6]; const inHouse = (x, z) => (wide && ((x > -10.9 && x < -6.1 && z < -5.5 && z > -9.1) || (x > 13.6 && x < 18.4 && z < -9.5 && z > -13.1))) || x > H[0] - .1 && x < H[1] + .1 && z < H[2] + .1 && z > H[2] - H[3] - .1;
  lawn(scene, B, A, (x, z) => ia(x, z) && near(A, x, z) > .16 && !inHouse(x, z) && !(Math.abs(x - .12) < .8 && z < -4.6 && z > -5.7)); lawn(scene, B, O, (x, z) => io(x, z) && near(O.slice(0, -4), x, z) > .16);
  house(scene, B, H[0], H[1], H[2], H[3], { wall: YEL, roof: RED, doorC: 0xd3201c, door: .12, wins: [[-1.42, 0xf77fbe], [1.62, 0xffcf14]] });
  if (wide) { house(scene, B, -10.8, -6.2, -5.6, 3.4, { wall: 0x4aaee8, roof: 0xff8a14, doorC: 0xffcf14, door: -8.5, wins: [[-9.95, 0xffffff], [-7.0, 0xf77fbe]] }); house(scene, B, 13.7, 18.3, -9.6, 3.4, { wall: 0xff8fb0, roof: 0x7a4fd0, doorC: 0x19a59a, door: 16, wins: [[14.55, 0xffcf14], [17.5, 0xffffff]] });
    fence(scene, -10.6, -4.45, -9.2, -4.45); fence(scene, -7.8, -4.45, -6.2, -4.45); hydrant(scene, -5.5, -4.0, 1.05); }
  tree(scene, -3.75, -5.25, 1.02, .3); tree(scene, 4.05, -5.55, 1.05, .1); tree(scene, 7.2, -7.2, 1.1, .6); tree(scene, 3.2, -11.6, 1.2, .2); tree(scene, -5.8, -9.5, 1.15, 1);
  fence(scene, -2.38, -4.45, -.62, -4.45); fence(scene, -2.40, -5.35, -2.40, -4.55); fence(scene, .92, -4.45, 3.35, -4.45); fence(scene, 2.9, -5.95, 4.1, -5.95);
  hydrant(scene, 4.15, -4.0, 1.05);
  const pk = 0xf77fbe, yl = 0xffcf14, wh = 0xffffff;
  for (const [x, z, c, k] of [[-3.12, -4.42, pk, 1.1], [-2.72, -4.12, wh, 1.0], [-4.55, -4.7, yl, 1.05], [5.55, -5.7, pk, 1.1], [6.0, -5.35, wh, 1.1], [7.7, -9.3, yl, 1.2], [8.2, -8.6, pk, 1.2], [5.6, -9.6, pk, 1.1], [6.3, -10.4, wh, 1.1],
    [12.8, -10.5, yl, 1.3], [13.0, -8.6, pk, 1.3], [11.8, -13.3, pk, 1.3], [10.6, -14.2, wh, 1.3], [15.5, -6.5, yl, 1.3], [12, 6, pk, 1.2], [-6, 5.6, pk, 1.1], [-5, 6, yl, 1.1]]) flower(scene, x, z, c, k);
  // low brick shrubs give the lawn depth
  for (let i = 0; i < 150; i++) { const x = rr(-10, 16), z = rr(-19, 8), ok = (ia(x, z) && near(A, x, z) > 1.0 && !inHouse(x, z) && !(z > -7 && x < 4.6)) || (io(x, z) && near(O, x, z) > 1.1 && z < 0); if (!ok) continue; const h = rr(.14, .42), c = [0x35a52c, 0x4bb82c, 0x2b9a2f][i % 3], q = Math.round(x / .33) * .33, e = Math.round(z / .33) * .33; B.box(.62, +(h).toFixed(1), .62, c, q, GY + h / 2, e, null, .01, .07); for (const a of [-.16, .16]) for (const b of [-.16, .16]) B.geo('st', SG, c, q + a, GY + (+(h).toFixed(1) + h) / 2 + .045, e + b); }
  if (wide) for (const [x, z, k] of [[-12.6, -6, 1.1], [19.8, -11, 1.2], [17.2, -3, 1.1], [12, -15, 1.1], [3, -21, 1.2], [-5, -21, 1.2], [9, -21, 1.1], [-3, -11.8, 1.1], [-11, -11.6, 1.1], [-8, 6.6, 1], [9, 6.6, 1.05]]) tree(scene, x, z, k, x);
  const dash = (x, z, a) => B.put('dash', rbox(.78, .03, .19, .012, 2), 0xf3eeee, new THREE.Matrix4().makeRotationY(a).setPosition(x, .012, z), 0);
  for (let x = -9.5; x < 9; x += 1.0) dash(x - .05, 2.48, 0);
  for (const x of [-7.0, -5.65, -4.3]) dash(x, -.08, 0); for (const [x, z] of [[4.75, .95], [6.1, .62], [7.5, .3]]) dash(x, z, .2);
  const c3 = curve([[6.0, -1.75], [7.3, -2.1], [8.7, -2.75], [9.8, -3.8], [10.5, -5.2], [10.65, -6.8], [10.2, -8.6], [9.6, -10.4], [8.4, -12.6]]), n = Math.round(c3.getLength() / 1.12); for (let i = 0; i < n; i++) { const p = c3.getPointAt((i + .5) / n), t = c3.getTangentAt((i + .5) / n); dash(p.x, p.z, -Math.atan2(t.z, t.x)); }
  B.flush(scene);
}
