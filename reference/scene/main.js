import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mesh, rbox, ball, setSeed, rr, slab, cyl } from './lib.js';
import { buster } from './buster.js';
import { car, wheel, roofShell, brickB } from './car.js';
import { world, flower } from './world.js';
const q = new URLSearchParams(location.search), shot = q.get('shot') || 'game', W = innerWidth, H = innerHeight, D = devicePixelRatio;
const R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); R.info.autoReset = false;
R.setPixelRatio(D); R.setSize(W, H); document.getElementById('c').append(R.domElement);
R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.toneMapping = THREE.NeutralToneMapping; R.toneMappingExposure = 1.0;
const S = new THREE.Scene();
{ const e = new THREE.Scene(); // daylight studio: only used for plastic reflections
  e.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec3 p;void main(){float y=normalize(p).y;vec3 c=mix(vec3(.92,.95,1.),vec3(.55,.74,1.),smoothstep(0.,.8,y));c=mix(c,vec3(.52,.54,.52),smoothstep(0.02,-.25,y));gl_FragColor=vec4(c*.9,1.);}' })));
  const L = (x, y, z, w, h, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, .97, .91).multiplyScalar(i), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); e.add(m); };
  L(12, 20, 12, 13, 9, 9); L(-18, 16, 8, 5, 14, 3.5); L(0, 18, -16, 20, 6, 3);
  S.environment = new THREE.PMREMGenerator(R).fromScene(e, .012).texture; S.environmentIntensity = .60; }
const sun = new THREE.DirectionalLight(0xfff1da, 2.9); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -.0003; sun.shadow.normalBias = .02; sun.shadow.radius = 4.5; S.add(sun, sun.target); S.add(new THREE.HemisphereLight(0xdfeaff, 0xbfc7b0, .45));
const grad = (a, b) => { const c = document.createElement('canvas'); c.width = 4; c.height = 512; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.fillRect(0, 0, 4, 512); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
S.background = grad('#38a5f5', '#c5ecff');
const SUN = new THREE.Vector3(1.3, 1.95, 1.45);
function light(cx, cz, ext, d = SUN) { sun.position.set(cx, 0, cz).addScaledVector(d, 13); sun.target.position.set(cx, 0, cz); const c = sun.shadow.camera; c.left = c.bottom = -ext; c.right = c.top = ext; c.near = 1; c.far = 80; c.updateProjectionMatrix(); }
function cam(t, dist, pitch, yaw, fov) { const c = new THREE.PerspectiveCamera(fov, W / H, .3, 200), p = pitch * Math.PI / 180, y = yaw * Math.PI / 180; c.position.set(t[0] + dist * Math.cos(p) * Math.sin(y), t[1] + dist * Math.sin(p), t[2] + dist * Math.cos(p) * Math.cos(y)); c.lookAt(...t); c.updateMatrixWorld(); return c; }
let C, ray = new THREE.Vector3();
const dirPx = (x, y) => ray.set(x / 724 - 1, 1 - y / 543, .5).unproject(C).sub(C.position).normalize().clone();
const G = (x, y, h = 0) => { const v = dirPx(x, y); return C.position.clone().addScaledVector(v, (h - C.position.y) / v.y); };         // reference pixel -> world, at height h
const Z = (x, y, d) => { const v = dirPx(x, y), f = C.getWorldDirection(new THREE.Vector3()); return C.position.clone().addScaledVector(v, d / v.dot(f)); }; // reference pixel -> world, at view depth d
const depth = p => p.clone().sub(C.position).dot(C.getWorldDirection(new THREE.Vector3()));
const basic = (c, o = {}) => new THREE.MeshBasicMaterial({ color: c, side: 2, ...o });
function bill(px, d, mat) { // camera-facing comic shape traced in reference pixels
  const o = Z(724, 543, d), k = 2 * d * Math.tan(C.fov * Math.PI / 360) / 1086, m = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(px.map(([x, y]) => new THREE.Vector2((x - 724) * k, -(y - 543) * k)))), mat); m.position.copy(o); m.quaternion.copy(C.quaternion); m.userData.fx = 1; S.add(m); return m; }
function swoosh(a, b, c, w, d, op = .85) { const cv = new THREE.QuadraticBezierCurve(...[a, b, c].map(p => new THREE.Vector2(...p))), L = [], M = []; for (let i = 0; i <= 24; i++) { const t = i / 24, p = cv.getPoint(t), n = cv.getTangent(t), k = w * Math.sin(Math.PI * Math.min(1, t * .85 + .12)) / 2; L.push([p.x - n.y * k, p.y + n.x * k]); M.unshift([p.x + n.y * k, p.y - n.x * k]); } bill([...L, ...M], d, basic(0xffffff, { transparent: true, opacity: op, depthWrite: false })); }
function dust(p, r) { for (const [x, y, z, k] of [[0, .62, 0, .62], [-.62, .42, .12, .50], [.62, .42, .10, .50], [.05, .36, .55, .50], [-.35, .40, -.42, .46], [.38, .40, -.40, .46], [-.38, .92, .02, .40], [.36, .95, .0, .40]]) S.add(mesh(ball(r * k, 28), 0xffffff, p.x + x * r, p.y + y * r, p.z + z * r, { roughness: .75, clearcoat: .1, emissive: 0xffffff, emissiveIntensity: .10 })); }

const PUNCH = { hips: [0, .18, -.13], torso: [.04, .16, -.52], head: [-.12, .34, .17], shift: [.66, -.01, .42], fL: [.76, 0, .30], fR: [-.76, 0, -.10], yL: .50, yR: -.40,
  L: { up: [.84, .48, .56], fore: [.84, .48, .56], hint: [.52, 0, -.85], disc: [-.46, .44, .82] },
  R: { up: [-.90, -.12, -.16], fore: [-.02, .10, .95], hint: [0, 1, .2], hint2: [.10, 1, .2], disc: [-.05, .40, .92], bent: 1, round: 1 } };

if (shot === 'game') {
  C = cam([0, 0, 0], 10.8, 35, -26.5, 40); world(S); light(1, -3, 15);
  const b = buster(PUNCH), at = G(405, 690); b.position.copy(at); S.add(b); b.updateMatrixWorld(true);
  const N = G(950, 708), RR = G(1147, 612), fw = N.clone().sub(RR).normalize(), side = new THREE.Vector3(-fw.z, 0, fw.x);
  const k = car(0xe01b1b, { smashed: true }), FF = G(735, 690), s2 = N.clone().sub(FF).normalize(); fw.addScaledVector(new THREE.Vector3(-s2.z, 0, s2.x), .95).normalize(); const mid = N.clone().addScaledVector(new THREE.Vector3(-fw.z, 0, fw.x), .80).addScaledVector(fw, -1.46); k.scale.setScalar(1.06); k.position.copy(mid); k.rotation.y = -Math.atan2(fw.z, fw.x); S.add(k);
  console.log('car width', N.distanceTo(FF).toFixed(2), 'len', N.distanceTo(RR).toFixed(2));
  const tip = b.userData.fL.localToWorld(new THREE.Vector3(0, -.6, 0)), dT = depth(tip);
  const v = tip.clone().project(C); console.log('fist tip px', Math.round((v.x + 1) * 724), Math.round((1 - v.y) * 543), 'depth', dT.toFixed(2)); const hd = b.userData.head.localToWorld(new THREE.Vector3(0, .4, 0)).project(C); console.log('head px', Math.round((hd.x + 1) * 724), Math.round((1 - hd.y) * 543));
  const star = [[735, 352], [760, 410], [805, 378], [806, 430], [855, 437], [824, 474], [845, 503], [812, 522], [806, 592], [774, 572], [672, 640], [716, 580], [676, 566], [712, 520], [667, 441], [716, 455], [689, 391], [738, 428]], about = (f, cx = 772, cy = 490) => star.map(([x, y]) => [cx + (x - cx) * f, cy + (y - cy) * f]);
  const sd = dT - .16; bill(about(1.05), sd + .03, basic(new THREE.Color(0xe8c400))); bill(star, sd + .02, basic(new THREE.Color(0xffee10).multiplyScalar(1.15))); bill(about(.70), sd + .01, basic(new THREE.Color(2, 2, 1.9)));
  const cd = depth(k.position); // launched parts
  const rf = roofShell(0xe01b1b); rf.position.copy(Z(958, 338, cd - .5)); rf.quaternion.copy(C.quaternion).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-.12, -.42, .30))); rf.scale.setScalar(1.02); S.add(rf);
  const b1 = brickB(1, 1, 0xe01b1b); b1.position.copy(Z(1145, 282, cd + .3)); b1.quaternion.copy(C.quaternion).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(.55, .55, -.25))); S.add(b1);
  const b2 = brickB(2, 1, 0xe01b1b); b2.position.copy(Z(1226, 398, cd + .1)); b2.quaternion.copy(C.quaternion).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(.50, .32, .20))); S.add(b2);
  const wh = wheel(.36, .30, 1); wh.position.copy(Z(1246, 526, cd - .1)); wh.quaternion.copy(C.quaternion).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-.12, .62, .1))); S.add(wh);
  for (const a of [[[1073, 398], [1080, 345], [1108, 312], 5], [[1088, 398], [1098, 350], [1134, 322], 4], [[1118, 466], [1130, 432], [1166, 418], 5], [[1130, 470], [1146, 444], [1178, 432], 3.5], [[1152, 526], [1165, 490], [1212, 483], 5], [[1160, 512], [1180, 496], [1206, 496], 3.5], [[1156, 592], [1170, 570], [1204, 570], 5], [[1160, 606], [1180, 584], [1210, 580], 3.5], [[838, 385], [826, 410], [820, 440], 4], [[655, 640], [668, 612], [690, 598], 3.5]]) swoosh(a[0], a[1], a[2], a[3], cd - 1.2);
  // soft ground shockwave
  const N2 = 1024, cv = document.createElement('canvas'); cv.width = cv.height = N2; const x = cv.getContext('2d'), im = x.createImageData(N2, N2), gs = (v, w) => Math.exp(-v * v / (w * w));
  for (let j = 0; j < N2; j++) for (let i = 0; i < N2; i++) { const u = (i / N2 - .5) * 2, v = (j / N2 - .5) * 2, r = Math.hypot(u, v), a = Math.atan2(v, u), f = .5 + .5 * Math.cos(a - .75), k = Math.pow(f, 1.6);
    const al = k * (.80 * gs(r - .93 - .012 * Math.sin(a * 2), .008) + .42 * gs(r - .90, .035) + .45 * gs(r - .865 + .015 * Math.cos(a), .006) + .16 * gs(r - .82, .07)); im.data.set([255, 255, 255, Math.min(255, al * 255)], (j * N2 + i) * 4); }
  x.putImageData(im, 0, 0);
  const tx = new THREE.CanvasTexture(cv); tx.anisotropy = 8; const c0 = G(800, 655), rg = new THREE.Mesh(new THREE.PlaneGeometry(4.3, 4.3), new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false })); rg.rotation.set(-Math.PI / 2, 0, -26.5 * Math.PI / 180); rg.position.copy(c0).setY(.035); rg.scale.set(1.18, .80, 1); rg.userData.fx = 1; S.add(rg);
  for (const [x, y, c, k] of [[1085, 1082, 0xffcf14, 1.05], [1392, 1080, 0xf77fbe, 1.1], [1428, 965, 0xffcf14, 1.0], [1462, 1075, 0xf77fbe, 1.0]]) { const p = G(x, y, .14); flower(S, p.x, p.z, c, k); }
  dust(G(637, 712), .30); dust(G(712, 732), .185); dust(G(811, 756), .15);
} else if (shot === 'town') {
  C = cam([2.0, 0, -4.2], 30, 42, -26.5, 30); world(S, { wide: true }); light(2, -5, 24); const b = buster(); b.position.set(-2.4, 0, .6); b.rotation.y = -.2; S.add(b);
  for (const [c, x, z, r] of [[0xe01b1b, 1.2, 1.2, 2.9], [0x1f8fe6, 8.6, 1.3, 2.7], [0xffb515, -7.2, -1.7, .05], [0xff7a12, 9.9, -5.4, -1.3], [0x8a55d8, -.5, -15.8, .02]]) { const k = car(c); k.position.set(x, 0, z); k.rotation.y = r; S.add(k); }
} else {
  S.background = grad('#8fd6ff', '#e6f7ff'); const fl = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ opacity: .2 })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; S.add(fl);
  [[-2.5, .5, .40], [.8, 0, 1.45], [3.95, 0, Math.PI + .45]].forEach(([x, z, r]) => { S.add(mesh(slab(2.5, 2.2, .24, .2, .04), 0x65719c, x, .12, z)); const b = buster(); b.position.set(x, .24, z); b.rotation.y = r; S.add(b); });
  C = cam([.60, 1.08, 0], 16, 9, 0, 20.5); light(0, 0, 9, new THREE.Vector3(-.7, 1.9, 1.5));
}
const rt = new THREE.WebGLRenderTarget(W * D, H * D, { type: THREE.HalfFloatType, samples: 4 }), comp = new EffectComposer(R, rt); comp.setPixelRatio(1); comp.setSize(W * D, H * D); comp.addPass(new RenderPass(S, C));
const g = new GTAOPass(S, C, W * D, H * D); g.updateGtaoMaterial({ radius: .26, distanceExponent: 1.4, thickness: 1, scale: 1.1, samples: 16, screenSpaceRadius: false }); g.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 }); g.blendIntensity = .75;
{ const fx = []; S.traverse(o => o.userData.fx && fx.push(o)); const bg = S.background, r0 = g.render.bind(g); g.render = (...a) => { S.background = null; r0(...a); S.background = bg; }; // comic FX + backdrop never enter the AO pass
  const ov = g.overrideVisibility.bind(g), rs = g.restoreVisibility.bind(g); g.overrideVisibility = () => { ov(); fx.forEach(o => o.visible = false); }; g.restoreVisibility = () => { rs(); fx.forEach(o => o.visible = true); }; }
comp.addPass(g); comp.addPass(new OutputPass()); R.info.reset(); comp.render();
window.info = { calls: R.info.render.calls, tris: R.info.render.triangles }; document.body.classList.add(shot); window.done = true;
