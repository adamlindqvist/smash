import type RAPIER_NS from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { tuning } from '../config/tuning';
import { clamp, damp } from '../core/math';
import type { Emitter, HitSource } from '../core/events';
import { addSolidBox, addSolidPrism, collision } from '../physics/world';
import { castSimpleShadow } from '../render/geometry';
import type { Materials } from '../render/materials';
import type { ShadowCulling } from '../render/shadowCulling';
import { groundHeight } from '../world/layout';
import type { FragmentPool } from './fragments';
import type { LooseBricks } from './looseBricks';
import type { RestingShadows } from './restingShadows';
import type { Standing } from './standing';
import type { DestructibleDef, LaunchDef, PartDef, Spot, StageDef, TerraceDef } from './types';

const STEP = tuning.physics.step, PLAYER_ROOM = tuning.player.radius + 0.25;
/** An object that was just hit cannot be hit again by flying pieces or the ball for this long. */
const CHAIN_PAUSE = 0.5;
/** What stands on a storey that is gone falls as fast as somebody who stands on top of it. */
const SINK_GRAVITY = tuning.player.fallGravity;
/** Something damaged and then left alone mends itself after this many seconds, once Buster is this far away. */
const MEND_AFTER = 14, MEND_DISTANCE = 3;

interface Part { def: PartDef; mesh: THREE.Mesh; attached: boolean; /** Large enough for its shadow to be missed. */ shades: boolean }
type State = 'whole' | 'damaged' | 'gone' | 'rebuilding';

export interface Hit {
  x: number;
  z: number;
  /** How high up whoever dealt it stands, if not on the ground. */
  y?: number;
  /** Direction the blow travels in. */
  dirX: number;
  dirZ: number;
  /** How many stages it goes through at once. */
  power: number;
  source: HitSource;
  /** 0 for Buster's own blows; pieces set loose by those are 1, and so on. */
  generation?: number;
  /** Dealt by the friend on the other iPad. */
  remote?: boolean;
}

const box = new THREE.Vector3();
const sizeOf = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!.getSize(box).length(); };
const random = (min: number, max: number) => min + Math.random() * (max - min);
const backOut = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
const outward = new THREE.Vector3(), velocity = new THREE.Vector3(), spin = new THREE.Vector3(), tilt = new THREE.Quaternion(), axis = new THREE.Vector3(), turn = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

interface Point { x: number; y: number; z: number }
/** Does the line from a to b pass through the terrace? Each of its sides cuts off what lies outside. */
function crosses({ top, outline }: TerraceDef, a: Point, b: Point): boolean {
  let from = 0, to = 1;
  /** How far outside one of the sides the two ends are. */
  const cut = (start: number, end: number) => {
    if (start > 0 && end > 0) from = 2;
    else if (start > 0) from = Math.max(from, start / (start - end));
    else if (end > 0) to = Math.min(to, start / (start - end));
  };
  cut(a.y - top, b.y - top);
  outline.forEach((p, i) => {
    const q = outline[(i + 1) % outline.length]!, nx = q.z - p.z, nz = p.x - q.x;
    cut((a.x - p.x) * nx + (a.z - p.z) * nz, (b.x - p.x) * nx + (b.z - p.z) * nz);
  });
  return from < to;
}

/** Things every object needs from the game around it. */
export interface DestructionContext {
  scene: THREE.Scene;
  world: RAPIER_NS.World;
  fragments: FragmentPool;
  bricks: LooseBricks;
  events: Emitter;
  materials: Materials;
  /** Draws what is left of damaged things. Without it they are drawn part by part. */
  standing?: Standing;
  /** The same for the shadows of what is whole and stands still. */
  resting?: RestingShadows;
  /** For keeping two iPads alike: called when something here is hit or begins to be rebuilt, but not when it follows the other iPad. */
  onHit?: (object: Destructible, hit: Hit) => void;
  onRebuild?: (object: Destructible) => void;
  /** Called when something falls apart, whoever did it. */
  onSmashed?: (object: Destructible, hit: Hit) => void;
}

/** Leaves the places of everything in it alone for as long as nothing in it moves, which for most things is nearly always. */
class Restful extends THREE.Group {
  private resting = false;
  /** Everything has been worked out since it was last moved. */
  private settled = false;

  get atRest(): boolean { return this.resting; }
  set atRest(resting: boolean) {
    this.resting = resting;
    if (!resting) this.settled = false;
  }

  override updateMatrixWorld(force?: boolean): void {
    if (!force && (!this.visible || this.settled)) return;
    super.updateMatrixWorld(force);
    this.settled = this.resting;
  }
}

/** One smashable object: whole -> damaged -> gone -> rebuilt, over and over, without creating anything new. */
export class Destructible {
  /** Where it stands now. */
  spot: Spot;
  state: State = 'whole';
  timesDestroyed = 0;
  /**
   * How often it has been rebuilt, and how many stages have come off since. Both only ever grow, the first before
   * the second, so two iPads that have seen different things can always tell which of them is further along.
   */
  round = 0;
  stage = 0;
  readonly root = new Restful();
  /** Farthest any point of its footprint is from its centre. */
  readonly radius: number;
  /** The same for how far it can block the view, crown and all. */
  readonly reach: number;

  /** Of everything that is drawn, crown and all. */
  private readonly outline: { height: number; radius: number };
  private timer = 0;
  /** How far down it should have come by the storeys that are gone, how far it has, and how fast it is falling. */
  private readonly sunk = { goal: 0, now: 0, speed: 0, remote: false };
  private sinceHit = Infinity;
  private readonly whole = new THREE.Group();
  private readonly solidMesh: THREE.Mesh;
  private readonly parts: Part[];
  /** All attached parts in one, while it is damaged. */
  private joined: THREE.Mesh | null = null;
  /** One for each terrace, or a single one for everything else. */
  private readonly colliders: readonly RAPIER_NS.Collider[];
  private readonly wobble = { tiltX: 0, tiltZ: 0, leanX: 0, leanZ: 0, leanToX: 0, leanToZ: 0, bounce: 0, time: 10 };

  constructor(private readonly context: DestructionContext, readonly def: DestructibleDef, private readonly spots: readonly Spot[]) {
    const { scene, world, materials } = context;
    const solid = (g: THREE.BufferGeometry) => { const m = castSimpleShadow(new THREE.Mesh(g, materials.plastic)); m.receiveShadow = true; return m; };
    this.solidMesh = solid(def.whole);
    this.whole.add(this.solidMesh);
    if (def.glass) this.whole.add(new THREE.Mesh(def.glass.geometry, materials.glass));
    this.root.add(this.whole);
    this.parts = def.parts.map((part) => {
      const mesh = solid(part.geometry);
      if (def.glass?.part === part.name) {
        const pane = new THREE.Mesh(def.glass.geometry, materials.glass);
        pane.position.copy(part.at).negate();
        mesh.add(pane);
      }
      // Small loose parts go without a shadow; it would cost as much as that of a whole car.
      const shades = mesh.castShadow = sizeOf(part.geometry) > 1.15;
      return { def: part, mesh, attached: true, shades };
    });
    this.radius = Math.hypot(def.size.x, def.size.z) / 2;
    this.reach = Math.hypot(Math.max(def.size.x, def.crown ?? 0) + 0.7, Math.max(def.size.z, def.crown ?? 0) + 0.7) / 2;
    def.whole.computeBoundingBox();
    const { min, max } = def.whole.boundingBox!;
    this.outline = { height: max.y, radius: Math.hypot(Math.max(max.x, -min.x), Math.max(max.z, -min.z)) };
    scene.add(this.root);
    this.spot = spots[0]!;
    const group = def.fragile ? collision.fragile : collision.solid;
    this.colliders = def.terraces?.map(({ outline, top }) => addSolidPrism(world, outline, top, group)) ?? [addSolidBox(world, [0, 0, 0], [def.size.x, def.size.y, def.size.z], 0, group)];
    this.restore(this.spot);
  }

  get canBeHit(): boolean { return this.state === 'whole' || this.state === 'damaged'; }
  get isFragile(): boolean { return this.def.fragile ?? false; }
  /** How tall it is now. */
  get height(): number { return this.def.terraces ? Math.max(0, ...this.def.terraces.filter(this.stands).map((t) => t.top)) : this.def.size.y - this.sunk.goal; }
  /** How high its top is just now, while it is coming down. */
  get top(): number { return this.def.size.y - this.sunk.now; }
  get isWhole(): boolean { return this.state === 'whole'; }

  /** Point on its outline nearest to (x, z), and how far away that is. */
  nearestPoint(x: number, z: number, spot: Spot = this.spot): { x: number; z: number; distance: number } {
    const cos = Math.cos(spot.yaw), sin = Math.sin(spot.yaw), dx = x - spot.x, dz = z - spot.z, { size } = this.def;
    const lx = clamp(dx * cos - dz * sin, -size.x / 2, size.x / 2), lz = clamp(dx * sin + dz * cos, -size.z / 2, size.z / 2);
    const px = spot.x + lx * cos + lz * sin, pz = spot.z - lx * sin + lz * cos;
    return { x: px, z: pz, distance: Math.hypot(x - px, z - pz) };
  }

  /** Does the straight line from `eye` to `target` pass through it? Used to see Buster behind houses. */
  blocksView(eye: THREE.Vector3, target: THREE.Vector3): boolean {
    const { x, z, yaw } = this.spot, cos = Math.cos(yaw), sin = Math.sin(yaw), { size, terraces, crown = 0 } = this.def;
    const halfX = Math.max(size.x, crown) / 2, halfZ = Math.max(size.z, crown) / 2;
    const local = (p: THREE.Vector3) => ({ x: (p.x - x) * cos - (p.z - z) * sin, y: p.y, z: (p.x - x) * sin + (p.z - z) * cos });
    const a = local(target), b = local(eye), grow = 0.35;
    if (terraces) return terraces.some((t) => this.stands(t) && crosses(t, a, b)); // he may be standing on it, in full view
    let from = 0, to = 1;
    for (const [start, end, low, high] of [
      [a.x, b.x, -halfX - grow, halfX + grow], [a.y, b.y, 0, size.y + grow], [a.z, b.z, -halfZ - grow, halfZ + grow],
    ] as const) {
      const d = end - start;
      if (Math.abs(d) < 1e-6) { if (start < low || start > high) return false; continue; }
      const t0 = (low - start) / d, t1 = (high - start) / d;
      from = Math.max(from, Math.min(t0, t1));
      to = Math.min(to, Math.max(t0, t1));
      if (from > to) return false;
    }
    return to > 0.02;
  }

  /** Swaps the look of the intact object, to make it see-through. */
  setMaterial(material: THREE.Material): void { this.solidMesh.material = material; }

  /** Takes a blow. Returns false if there was nothing left to hit. */
  hit(hit: Hit): boolean {
    if (!this.canBeHit || (!hit.remote && (hit.source === 'chain' || hit.source === 'ball') && this.sinceHit < CHAIN_PAUSE)) return false;
    const { stages } = this.def, y = groundHeight(this.spot.x, this.spot.z) + Math.max(this.def.hitHeight, Math.min(hit.y ?? 0, this.height) + 0.2);
    this.separate();
    this.showParts();
    this.sinceHit = 0;
    let last = false;
    for (let i = 0; i < hit.power && !last; i++) {
      this.applyStage(stages[this.stage++]!, hit, y);
      last = this.stage === stages.length;
    }
    this.sunk.remote = hit.remote ?? false;
    this.fitCollider();
    this.jolt(hit.dirX, hit.dirZ);
    if (last) {
      this.state = 'gone';
      this.timer = this.def.rebuildDelay * random(1, 1.25);
      this.timesDestroyed++;
      this.setSolid(false);
    } else {
      this.state = 'damaged';
      this.join();
    }
    this.context.events.emit('impact', {
      point: { x: hit.x, y, z: hit.z }, dirX: hit.dirX, dirZ: hit.dirZ, final: last, source: hit.source, remote: hit.remote, kind: this.def.kind, bits: this.def.bits, radius: this.radius,
    });
    if (last) this.context.onSmashed?.(this, hit);
    if (!hit.remote) this.context.onHit?.(this, hit);
    if (last && this.def.fountain) this.context.events.emit('fountain', { x: this.spot.x, y: groundHeight(this.spot.x, this.spot.z) + 0.15, z: this.spot.z, seconds: this.def.fountain });
    return true;
  }

  /** Shakes a little without coming to any harm: somebody is in there. */
  rustle(strength: number): void {
    const a = Math.random() * Math.PI * 2;
    this.jolt(Math.cos(a) * strength, Math.sin(a) * strength);
    this.wobble.bounce *= strength;
  }

  /** Begins to rebuild it at once, if it is not whole, on a place that is clear of all these. */
  mend(clearOf: readonly { x: number; z: number }[]): void {
    if (this.state === 'damaged' || this.state === 'gone') this.startRebuild(this.freeSpot(clearOf) ?? this.spots[0]!);
  }

  /** Everywhere it can stand. */
  get places(): readonly Spot[] { return this.spots; }

  /** Where it stands, as a number that means the same on both iPads. */
  get spotIndex(): number { return this.spots.indexOf(this.spot); }

  /** A blow that already fell on the other iPad and left it with `stage` stages gone. Does nothing if it is that far gone here too. */
  followHit(round: number, stage: number, hit: Pick<Hit, 'x' | 'z' | 'dirX' | 'dirZ' | 'source'>): void {
    if (round < this.round || (round === this.round && stage <= this.stage)) return;
    if (!this.canBeHit || round > this.round) this.restore(this.spot); // it was finished over there a moment sooner
    this.round = round;
    this.hit({ ...hit, power: stage - this.stage, remote: true, generation: Infinity }); // its pieces do no damage here
  }

  /** The other iPad has begun to rebuild it. */
  followRebuild(round: number, spotIndex: number): void {
    if (round <= this.round) return;
    this.startRebuild(this.spots[spotIndex] ?? this.spot, round);
  }

  /** Takes over a state without any fuss: no noise and no flying pieces. */
  adopt(round: number, stage: number, spotIndex: number): void {
    const spot = this.spots[spotIndex] ?? this.spots[0]!, { stages } = this.def;
    if (round === this.round && stage === this.stage && spot === this.spot) return;
    this.restore(spot);
    this.round = round;
    if (stage <= 0) return;
    this.separate();
    this.showParts();
    this.sinceHit = 0;
    while (this.stage < Math.min(stage, stages.length)) {
      const step = stages[this.stage++]!;
      for (const [name, geometry] of Object.entries(step.replace ?? {})) this.part(name).mesh.geometry = geometry;
      this.root.updateMatrixWorld(true);
      for (const part of this.choose(step, spot.x, this.def.hitHeight, spot.z)) { part.attached = false; part.mesh.removeFromParent(); }
      this.sunk.goal += step.sink ?? 0;
    }
    this.sunk.now = this.sunk.goal;
    this.fitCollider();
    this.place();
    this.state = this.stage === stages.length ? 'gone' : 'damaged';
    if (this.state === 'damaged') { this.join(); return; }
    this.timer = this.def.rebuildDelay;
    this.setSolid(false);
  }

  /**
   * One fixed step. The players' positions keep it from coming back on top of them; `wait` holds it back while others
   * are being rebuilt. With `leads` false the other iPad decides when that happens.
   */
  step(player: { x: number; z: number }, wait = false, friends: readonly { x: number; z: number }[] = [], leads = true): void {
    this.sinceHit += STEP;
    if (this.state === 'whole') return;
    this.sink();
    const far = (p: { x: number; z: number }) => this.nearestPoint(p.x, p.z).distance > MEND_DISTANCE;
    if (leads && this.state === 'damaged' && this.sinceHit > MEND_AFTER && far(player) && friends.every(far)) this.startRebuild(this.spot);
    if (this.state !== 'gone' && this.state !== 'rebuilding') return;
    this.timer -= STEP;
    if (this.timer > 0) return;
    if (this.state === 'gone') {
      if (wait || !leads) return;
      const spot = this.freeSpot([player, ...friends]);
      if (spot) this.startRebuild(spot);
    } else {
      this.restore(this.spot);
      this.wobble.bounce = 1;
      this.wobble.time = 0;
    }
  }

  /** Purely visual motion, in real time. */
  render(dt: number): void {
    const w = this.wobble, { root, spot } = this;
    if (this.state === 'rebuilding') this.renderRebuild();
    root.atRest = w.time > 3 && this.state !== 'rebuilding';
    if (root.atRest) return;
    w.time += dt;
    w.tiltX = damp(w.tiltX, 0, 7, dt);
    w.tiltZ = damp(w.tiltZ, 0, 7, dt);
    w.leanX = damp(w.leanX, w.leanToX, 12, dt);
    w.leanZ = damp(w.leanZ, w.leanToZ, 12, dt);
    // Tilting happens in world directions, whichever way the object is turned.
    const shake = Math.cos(w.time * 30), x = w.leanX + w.tiltX * shake, z = w.leanZ + w.tiltZ * shake, angle = Math.hypot(x, z);
    root.quaternion.setFromAxisAngle(UP, spot.yaw);
    if (angle > 1e-4) root.quaternion.premultiply(tilt.setFromAxisAngle(axis.set(z / angle, 0, -x / angle), angle));
    const squash = w.bounce * Math.exp(-w.time * 8) * Math.sin(w.time * 26 + 0.9) * 0.16;
    root.scale.set(1 + squash * 0.5, 1 - squash, 1 + squash * 0.5);
    this.place();
  }

  /** Puts it on the ground, or as deep in it as it has sunk. It leans and squashes around where it meets the ground. */
  private place(): void {
    const { root, spot } = this;
    root.position.set(0, -this.sunk.now, 0).multiply(root.scale).applyQuaternion(root.quaternion);
    root.position.x += spot.x;
    root.position.y += groundHeight(spot.x, spot.z);
    root.position.z += spot.z;
  }

  /** What is left falls until it stands on the ground again. */
  private sink(): void {
    const { sunk, spot, wobble } = this;
    if (sunk.now >= sunk.goal) return;
    sunk.speed += SINK_GRAVITY * STEP;
    sunk.now += sunk.speed * STEP;
    wobble.time = Math.min(wobble.time, 1); // it has to be drawn anew
    if (sunk.now < sunk.goal) return;
    sunk.now = sunk.goal;
    sunk.speed = 0;
    if (this.state !== 'damaged') return;
    wobble.bounce = 0.8;
    wobble.time = 0;
    this.context.events.emit('settle', { x: spot.x, y: groundHeight(spot.x, spot.z), z: spot.z, size: this.radius, remote: sunk.remote });
  }

  /** Leaves out all of it when neither it nor its shadow is in the picture. In pieces, the shadow of each is left out by itself. */
  cull(culling: ShadowCulling): void {
    const { spot, outline } = this, room = this.state === 'rebuilding' ? 2 : 0.4; // it sways, and pieces drop in from above
    this.root.visible = culling.matters(spot.x, spot.z, outline.height + room, outline.radius + room);
    const { resting } = this.context, rests = this.state === 'whole' && this.root.atRest;
    if (resting && rests === this.solidMesh.castShadow) {
      this.solidMesh.castShadow = !rests;
      resting.show(this, rests);
    }
    if (this.state === 'whole') return;
    if (this.joined && this.root.visible) this.joined.castShadow = culling.showsShadowOf(this.joined);
    for (const { mesh, attached, shades } of this.parts) if (shades && mesh.visible && !(attached && (this.joined || !this.root.visible))) mesh.castShadow = culling.showsShadowOf(mesh);
  }

  /** Whole and in pieces at the same time, for warming up the graphics; `false` puts it back. */
  showEverything(visible: boolean): void {
    if (visible) { this.showParts(); this.whole.visible = this.root.visible = true; }
    this.root.traverse((o) => { o.frustumCulled = !visible; }); // draw it even if it is out of view
    for (const { mesh } of this.parts) mesh.frustumCulled = !visible;
    if (!visible) this.reset();
  }

  reset(): void {
    this.restore(this.spots[0]!);
    this.round = 0;
    this.wobble.tiltX = this.wobble.tiltZ = this.wobble.bounce = 0;
  }

  private applyStage(stage: StageDef, hit: Hit, y: number): void {
    for (const [name, geometry] of Object.entries(stage.replace ?? {})) this.part(name).mesh.geometry = geometry;
    this.root.updateMatrixWorld(true);
    const loose = this.choose(stage, hit.x, y, hit.z), generation = (hit.generation ?? 0) + 1;
    // A whole storey bursts outwards to all sides, away from what comes down in the middle of it.
    const from = stage.sink ? { ...hit, x: this.spot.x, z: this.spot.z } : hit;
    const lost = stage.releaseFarthest ? loose.find((p) => p.def.name.startsWith(stage.releaseFarthest!)) : undefined;
    for (const part of loose) {
      part.attached = false;
      this.context.scene.attach(part.mesh); // keeps its place in the world
      part.mesh.scale.setScalar(1);
      this.aimAway(part.mesh.position, part.def.shape, from, stage.launch);
      this.context.fragments.launch(part.mesh, { velocity, spin, lifetime: this.def.fragmentLifetime * random(0.88, 1), shape: part.def.shape, owner: this, generation });
    }
    this.sunk.goal += stage.sink ?? 0;
    const { bits } = this.def;
    for (let i = 0; i < (stage.bricks ?? 0); i++) {
      outward.set(hit.x + hit.dirX * 0.5 + random(-0.3, 0.3), y + random(0.2, 0.7), hit.z + hit.dirZ * 0.5 + random(-0.3, 0.3));
      const at = outward.clone();
      this.aimAway(at, 'box', hit, stage.launch);
      this.context.bricks.launch(at, bits[i % bits.length]!, { velocity, spin, lifetime: this.def.fragmentLifetime * random(0.7, 0.95), shape: 'box', owner: this, generation });
    }
    if (stage.lean) { this.wobble.leanToX = hit.dirX * stage.lean; this.wobble.leanToZ = hit.dirZ * stage.lean; }
    if (lost) {
      // Sinks towards the corner where the wheel was.
      const { x, z } = lost.def.at, cos = Math.cos(this.spot.yaw), sin = Math.sin(this.spot.yaw), l = Math.hypot(x, z) || 1;
      this.wobble.leanToX = ((x * cos + z * sin) / l) * 0.075;
      this.wobble.leanToZ = ((-x * sin + z * cos) / l) * 0.075;
    }
  }

  private part(name: string): Part { return this.parts.find((p) => p.def.name === name)!; }

  private choose(stage: StageDef, x: number, y: number, z: number): Part[] {
    const { release, releaseFarthest } = stage, remains = this.def.remains ?? [];
    const left = this.parts.filter((p) => p.attached && !remains.includes(p.def.name));
    if (release === 'all') return left;
    const distance = (p: Part) => { const at = p.mesh.getWorldPosition(outward); return Math.hypot(at.x - x, (at.y - y) * 0.7, at.z - z); };
    if ('nearest' in release) return left.map((p) => [p, distance(p)] as const).sort((a, b) => a[1] - b[1]).slice(0, release.nearest).map(([p]) => p);
    const chosen = left.filter((p) => release.includes(p.def.name));
    if (releaseFarthest) {
      const candidates = left.filter((p) => p.def.name.startsWith(releaseFarthest));
      if (candidates.length) chosen.push(candidates.reduce((a, b) => (distance(b) > distance(a) ? b : a)));
    }
    return chosen;
  }

  /** Sets `velocity` and `spin`: with the blow, upwards, and outwards from where it landed, with a bit of chance. */
  private aimAway(at: THREE.Vector3, shape: PartDef['shape'], hit: Hit, launch: LaunchDef): void {
    const dx = at.x - hit.x, dz = at.z - hit.z, d = Math.hypot(dx, dz), ox = d > 0.1 ? dx / d : hit.dirX, oz = d > 0.1 ? dz / d : hit.dirZ;
    const strength = random(0.75, 1.2), side = launch.spread * random(0.6, 1.3);
    velocity.set(hit.dirX * launch.forward * strength + ox * side, launch.up * strength, hit.dirZ * launch.forward * strength + oz * side);
    spin.set(random(-1, 1), random(-0.6, 0.6), random(-1, 1)).multiplyScalar(launch.spin);
    if (shape === 'wheel') { velocity.y *= 0.6; spin.multiplyScalar(0.4); }
  }

  private showParts(): void {
    if (!this.whole.visible) return;
    this.whole.visible = false;
    for (const { mesh, def, attached } of this.parts) {
      if (!attached) continue;
      this.root.add(mesh);
      mesh.visible = true;
      mesh.position.copy(def.at);
      mesh.quaternion.identity();
      mesh.scale.setScalar(1);
    }
  }

  private jolt(dirX: number, dirZ: number): void {
    const w = this.wobble, amount = 0.13 / Math.max(1, this.radius * 0.8);
    w.tiltX = dirX * amount;
    w.tiltZ = dirZ * amount;
    w.time = 0;
    w.bounce = 0.7 / Math.max(1, this.radius * 0.8);
  }

  private freeSpot(players: readonly { x: number; z: number }[]): Spot | null {
    const start = this.spots.indexOf(this.spot);
    for (let i = 0; i < this.spots.length; i++) {
      const spot = this.spots[(start + i) % this.spots.length]!;
      if (players.every((p) => this.nearestPoint(p.x, p.z, spot).distance > PLAYER_ROOM)) return spot;
    }
    return null;
  }

  /** `round` is given when the other iPad decided it. */
  private startRebuild(spot: Spot, round?: number): void {
    this.state = 'rebuilding';
    this.round = round ?? this.round + 1;
    this.stage = 0;
    this.timer = this.def.rebuildTime;
    this.collectParts();
    this.straighten();
    this.moveTo(spot);
    this.setSolid(true); // solid from the start, so nobody walks into the gap
    this.whole.visible = true;
    this.showParts();
    this.renderRebuild();
    if (round === undefined) this.context.onRebuild?.(this);
    this.context.events.emit('rebuild', { x: spot.x, y: 0, z: spot.z, size: this.radius });
  }

  /** Parts drop into place one after the other. */
  private renderRebuild(): void {
    const t = 1 - this.timer / this.def.rebuildTime, count = this.parts.length;
    this.parts.forEach(({ mesh, def }, i) => {
      const k = clamp((t - (i / count) * 0.55) / 0.45, 0, 1), eased = k <= 0 ? 0 : backOut(k);
      mesh.visible = k > 0; // not even a tiny one: every piece costs as much to draw as a whole car
      mesh.scale.setScalar(Math.max(0.001, Math.min(1, k * 1.6)));
      mesh.position.set(def.at.x * (1 + (1 - eased) * 0.7), def.at.y + (1 - eased) * 1.7, def.at.z * (1 + (1 - eased) * 0.7));
      mesh.quaternion.copy(turn.setFromAxisAngle(UP, (1 - eased) * 0.8));
    });
  }

  /** Draws all that is still attached in one go. The parts stay where they are, unseen, until something happens to them. */
  private join(): void {
    const attached = this.parts.filter((p) => p.attached);
    this.joined = this.context.standing?.take(this.def, attached.map(({ def, mesh, shades }) => ({ name: def.name, geometry: mesh.geometry, shades }))) ?? null;
    if (!this.joined) return;
    this.root.add(this.joined);
    for (const { mesh } of attached) mesh.layers.disableAll(); // a pane of glass on it is still drawn
  }

  private separate(): void {
    if (!this.joined) return;
    this.context.standing!.giveBack(this.def, this.joined);
    this.joined = null;
    for (const { mesh } of this.parts) mesh.layers.set(0);
  }

  private collectParts(): void {
    this.separate();
    for (const part of this.parts) {
      this.context.fragments.reclaim(part.mesh);
      part.mesh.removeFromParent(); // most of the time only the merged mesh is in the scene
      part.mesh.geometry = part.def.geometry;
      part.attached = true;
    }
  }

  private straighten(): void {
    const w = this.wobble;
    w.leanX = w.leanZ = w.leanToX = w.leanToZ = 0;
    this.sunk.goal = this.sunk.now = this.sunk.speed = 0;
  }

  private restore(spot: Spot): void {
    this.collectParts();
    this.straighten();
    this.state = 'whole';
    this.stage = 0;
    this.sinceHit = Infinity;
    this.whole.visible = true;
    this.setSolid(true);
    this.moveTo(spot);
    this.wobble.time = 0;
    this.render(0);
  }

  /** As solid as what still stands. */
  private fitCollider(): void {
    const { size, stages, terraces } = this.def, { spot, height } = this;
    if (terraces) {
      for (const collider of this.colliders) collider.setTranslation({ x: spot.x, y: 0, z: spot.z });
      this.setSolid(true);
      return;
    }
    const [collider] = this.colliders as [RAPIER_NS.Collider];
    if (stages.some((s) => s.sink)) collider.setHalfExtents({ x: size.x / 2, y: height / 2, z: size.z / 2 });
    collider.setTranslation({ x: spot.x, y: height / 2, z: spot.z });
  }

  private readonly stands = ({ blows }: TerraceDef): boolean => this.stage < blows;

  /** Terraces that have been knocked off are never solid. */
  private setSolid(solid: boolean): void {
    const { terraces } = this.def;
    this.colliders.forEach((collider, i) => collider.setEnabled(solid && (!terraces || this.stands(terraces[i]!))));
  }

  private moveTo(spot: Spot): void {
    this.spot = spot;
    this.fitCollider();
    for (const collider of this.colliders) collider.setRotation({ x: 0, y: Math.sin(spot.yaw / 2), z: 0, w: Math.cos(spot.yaw / 2) });
  }
}
