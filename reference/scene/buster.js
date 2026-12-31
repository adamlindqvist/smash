import * as THREE from 'three';
import { mesh, rbox, taper, ball, ell, cyl, slab, flat, oval, lock, aim } from './lib.js';
export const G = 0x88b81a, OR = 0xf87404, OR2 = 0xff820f, HAIR = 0x08716f, HAIR2 = 0x076462;
const grp = (p, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };

// Fist hangs along -y: one big moulded hand block, fingers are shallow splits at the end (palm = -z)
function fist(p, s, round) {
  const f = grp(p, 0, 0, 0);
  if (round) { // guard hand seen from the knuckles: soft mitt + folded finger block
    f.add(mesh(taper(.84, .90, .74, .84, .88, .27, 10), G, 0, -.20, 0));
    const k = grp(f, s * -.06, -.50, -.12); k.rotation.y = s * -.12;
    k.add(mesh(rbox(.52, .34, .62, .085, 8), G, s * .10, 0, 0)); k.add(mesh(rbox(.20, .31, .58, .075, 8), G, s * -.27, .01, 0));
    k.add(mesh(rbox(.50, .30, .20, .08, 8), G, s * .10, .10, -.32));
    return f;
  }
  f.add(mesh(taper(.84, .88, .54, .76, .80, .13, 10), G, 0, -.20, 0));
  for (let i = 0; i < 3; i++) { const x = (i - 1) * .272;
    f.add(mesh(rbox(.280, .26, .72, .055, 8), G, x, -.53, .01)); f.add(mesh(rbox(.274, .34, .16, .055, 8), G, x, -.46, -.335)); }
  return f;
}
function arm(root, s, at, P) {
  const a = grp(root, ...at); a.add(mesh(ball(.345, 40), G));
  // toy joint disc, always on the front of the shoulder
  const d = mesh(cyl(.175, .10, .035, 40), G, ...new THREE.Vector3(...P.disc).normalize().multiplyScalar(.312).toArray()); d.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...P.disc).normalize()); a.add(d);
  const u = aim(grp(a), P.up, P.hint); u.add(mesh(taper(.56, .68, P.bent ? .50 : .58, .56, .68, .14, 10), G, 0, P.bent ? -.48 : -.55, 0));
  const e = new THREE.Vector3(...P.up).normalize().multiplyScalar(P.bent ? .66 : .90), w = aim(grp(a, e.x, e.y, e.z), P.fore, P.hint2 || P.hint);
  if (P.bent) { w.add(mesh(ball(.25, 36), G)); w.add(mesh(taper(.60, .70, .36, .60, .66, .15, 10), G, 0, P.round ? -.12 : -.24, 0)); const f = fist(grp(w, 0, P.round ? -.36 : -.48, 0), s, P.round); f.scale.setScalar(P.round ? .82 : .88); return f; }
  return fist(w, s);
}
function leg(root, s, hip, foot, yaw) {
  const H = new THREE.Vector3(...hip), F = new THREE.Vector3(...foot), dir = F.clone().setY(.12).sub(H);
  const l = aim(grp(root, ...hip), dir.toArray(), [0, 0, 1]), L = dir.length();
  l.add(mesh(taper(.56, .66, .50, .66, .78, .10, 8), OR, 0, -.20, 0));                  // wide shorts leg
  l.add(mesh(taper(.675, .685, .07, .795, .805, .03, 6), OR2, 0, -.42, 0));
  const pk = grp(l, s * .20, -.20, .37); pk.rotation.set(-.14, s * .30, 0);              // cargo pocket
  pk.add(mesh(rbox(.36, .32, .13, .04), OR2, 0, -.02, 0)); pk.add(mesh(rbox(.39, .14, .16, .04), OR2, 0, .09, .01));
  const b = mesh(cyl(.055, .06, .02, 24), OR, 0, .06, .10); b.rotation.x = Math.PI / 2; pk.add(b);
  l.add(mesh(cyl(.27, L - .30, .06, 40, .31), G, 0, -.30 - (L - .30) / 2, 0));
  const f = grp(root, foot[0], 0, foot[2]); f.rotation.y = yaw;
  const pf = [[0, 0], [.40, 0], [.425, .012], [.435, .04], [.435, .20], [.428, .235], [.405, .262], [.365, .30], [.335, .36], [.30, .44], [.24, .50], [0, .52]].map(p => new THREE.Vector2(...p));
  const ft = mesh(new THREE.LatheGeometry(new THREE.SplineCurve(pf.slice(3, 11)).getPoints(40).reduce((a, p) => (a.push(p), a), pf.slice(0, 3)).concat([pf[11]]), 48), G, 0, 0, .05); ft.scale.set(.90, .94, 1.06); f.add(ft);
}
function face(h, z) {
  const f = grp(h, 0, .045, z), K = 0x15181c, put = (m, x, y, d, r = 0) => { m.position.set(x, y, d); m.rotation.z = r; f.add(m); return m; };
  for (const s of [-1, 1]) {
    put(flat(oval(.062, .092), K, { roughness: .12 }), s * .165, .435, .002);
    put(flat(oval(.022, .028), 0xffffff, { emissive: 0xffffff, emissiveIntensity: .6 }), s * .165 + .018, .472, .004);
    const b = new THREE.Shape(); b.moveTo(-.10, .040); b.quadraticCurveTo(.02, .052, .105, .0); b.quadraticCurveTo(.118, -.035, .088, -.042); b.quadraticCurveTo(-.01, .0, -.10, .0); b.quadraticCurveTo(-.125, .02, -.10, .040);
    const m = put(flat(b, 0x17352b), s * .185, .575, .002, 0); if (s > 0) { m.scale.x = -1; m.material = m.material.clone(); m.material.side = THREE.DoubleSide; } m.rotation.z = -s * -.24;
  }
  const M = (w, t, d) => { const s = new THREE.Shape(); s.moveTo(-w, t); s.quadraticCurveTo(0, t - .10, w, t + .02); s.bezierCurveTo(w * 1.02, -d * .8, w * .35, -d, -.01, -d); s.bezierCurveTo(-w * .5, -d, -w * .98, -d * .5, -w, t); return s; };
  put(flat(M(.225, .05, .155), 0x2a0f12), 0, .245, .002);
  const t = new THREE.Shape(); t.moveTo(-.195, .035); t.quadraticCurveTo(0, -.045, .20, .05); t.quadraticCurveTo(.195, .0, .17, -.045); t.quadraticCurveTo(0, -.10, -.165, -.045); t.quadraticCurveTo(-.19, -.01, -.195, .035); put(flat(t, 0xffffff), 0, .245, .004);
  const g = new THREE.Shape(); g.absellipse(.0, -.125, .095, .032, 0, Math.PI * 2); put(flat(g, 0xf0544a), .005, .245, .004);
}
function head(root, at, rot) {
  const h = grp(root, ...at); h.rotation.set(...rot);
  h.add(mesh(cyl(.36, .2, .05, 36), G, 0, -.02, 0));
  h.add(mesh(taper(1.08, 1.08, .72, .92, .92, .16, 12), G, 0, .39, 0)); face(h, .461);
  // moulded hair: few thick wavy locks over a solid cap, rounded over the forehead, tips flicked up at the back
  h.add(mesh(taper(1.00, 1.10, .30, .84, .96, .14, 8), HAIR2, 0, .74, -.05)); h.add(mesh(rbox(1.12, .56, .42, .16, 8), HAIR2, 0, .52, -.32));
  const wave = t => Math.sqrt(Math.min(1, .12 + t / .17)) * (1 - .93 * Math.pow(t, 2.6)) * Math.sqrt(Math.min(1, (1 - t) / .02)), L = (pts, r, c = HAIR) => h.add(mesh(lock(pts, r, wave, 1, 56, 24), c, 0, 0, 0, { roughness: .26 }));
  [[-.385, .160, -.03, .03], [-.135, .178, .02, .08], [.125, .178, .02, .02], [.375, .160, -.02, -.05]].forEach(([x, r, u, bk]) =>
    L([[x * 1.02, .705, .435], [x * 1.02, .80, .39], [x, .865 + u, .18], [x, .875 + u, -.10], [x * 1.05, .81 + u, -.36], [x * 1.10, .80 + u, -.55 - bk], [x * 1.14, .90 + u, -.72 - bk]], r));
  for (const s of [-1, 1]) {
    L([[s * .49, .68, .27], [s * .53, .73, .10], [s * .55, .70, -.14], [s * .56, .61, -.36], [s * .57, .60, -.54], [s * .59, .69, -.71]], .145);
    L([[s * .51, .50, -.02], [s * .54, .54, -.14], [s * .55, .47, -.32], [s * .54, .39, -.46], [s * .56, .44, -.63]], .135, HAIR2);
    L([[s * .27, .76, -.32], [s * .30, .64, -.48], [s * .33, .46, -.54], [s * .37, .30, -.63]], .19, HAIR2);
  }
  L([[0, .78, -.34], [0, .64, -.52], [.02, .44, -.57], [.05, .24, -.66]], .21);
  return h;
}
const v = (x, y, z) => [x, y, z];
export const REST = { torso: [.03, 0, 0], head: [0, 0, 0], shift: [0, 0, 0],
  L: { up: v(.62, -.80, .02), fore: v(.10, -.72, .60), hint: v(0, .2, 1), hint2: v(.75, 0, .75), disc: v(.35, .1, 1), bent: 1 },
  R: { up: v(-.62, -.80, .02), fore: v(-.10, -.72, .60), hint: v(0, .2, 1), hint2: v(-.75, 0, .75), disc: v(-.35, .1, 1), bent: 1 },
  fL: v(.47, 0, .06), fR: v(-.47, 0, .06), yL: .25, yR: -.25 };
export function buster(pose = {}) {
  const P = { ...REST, ...pose }, root = new THREE.Group(), [sx, sy, sz] = P.shift;
  const hp = grp(root, sx * .2, .90 + sy, sz * .2); hp.rotation.set(...(P.hips || [0, 0, 0]));
  hp.add(mesh(taper(1.02, 1.02, .34, .78, .76, .10, 8), OR, 0, -.02, 0));
  hp.add(mesh(slab(1.09, .85, .15, .14, .03), OR2, 0, .13, 0)); hp.add(mesh(rbox(.27, .20, .10, .035), OR2, 0, .125, .43));
  leg(root, 1, [sx * .2 + .29, .83 + sy, sz * .2], P.fL, P.yL); leg(root, -1, [sx * .2 - .29, .83 + sy, sz * .2], P.fR, P.yR);
  const t = grp(root, sx * .32, 1.08 + sy, sz * .32); t.rotation.set(...P.torso);
  t.add(mesh(taper(1.50, 1.00, .80, .90, .76, .20, 12), G, 0, .35, 0));
  for (const s of [-1, 1]) {
    const p = mesh(taper(.70, .67, .44, .22, .15, .075, 10), G, s * .352, .47, .352); p.rotation.set(-.03, s * .07, 0); t.add(p);
    for (let i = 0; i < 2; i++) t.add(mesh(rbox(.205 - i * .02, .115, .10, .04, 6), G, s * (.106 - i * .008), .185 - i * .122, .362 - i * .018));
  }
  root.userData.fL = arm(t, 1, [.86, .50, .04], P.L); root.userData.fR = arm(t, -1, [-.86, .50, .04], P.R);
  root.userData.head = head(t, [0, .70, .08], P.head);
  root.scale.setScalar(.82); return root;
}
