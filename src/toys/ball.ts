import type RAPIER_NS from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { palette as c } from '../config/palette';
import { tuning } from '../config/tuning';
import type { Emitter } from '../core/events';
import { clamp } from '../core/math';
import { Spring } from '../core/spring';
import type { Destructible, Hit } from '../destruction/destructible';
import { collision, RAPIER } from '../physics/world';
import type { Target } from '../player/targeting';
import { castSimpleShadow, Sculpt } from '../render/geometry';
import type { Materials } from '../render/materials';
import { isInside } from '../world/bounds';
import { groundHeight, isSea, seaDistance, WATER_LEVEL } from '../world/layout';

const t = tuning.ball, STEP = tuning.physics.step, R = t.radius;

/** Six coloured stripes and a white button at either end. */
function beachBall(colors: readonly number[]): THREE.BufferGeometry {
  const s = new Sculpt(), wedge = (Math.PI * 2) / 6, cap = 0.3;
  const plain = (g: THREE.BufferGeometry, shadow: THREE.BufferGeometry | null = null) => { g.userData = { shadow }; return g; };
  for (let i = 0; i < 6; i++) s.put(plain(new THREE.SphereGeometry(R, 5, 14, i * wedge, wedge, cap, Math.PI - 2 * cap)), i % 2 ? c.white : colors[(i >> 1) % colors.length]!);
  const stand = new THREE.SphereGeometry(R * 0.98, 12, 8);
  for (const end of [0, 1]) s.put(plain(new THREE.SphereGeometry(R * 1.012, 18, 3, 0, Math.PI * 2, 0, cap + 0.03), end ? null : stand), c.white, { rotate: [end * Math.PI, 0, 0] });
  return s.build();
}

interface Pusher { readonly position: { x: number; y: number; z: number }; readonly velocity: { x: number; z: number } }

/**
 * A ball almost as big as Buster. He dribbles it by running, sends it off with a punch, and whatever it
 * rolls into gets knocked over. It can neither block him nor get lost.
 */
export class Ball implements Target {
  readonly mesh: THREE.Mesh;
  private readonly body: RAPIER_NS.RigidBody;
  private readonly collider: RAPIER_NS.Collider;
  private readonly from = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  private readonly fromTurn = new THREE.Quaternion();
  private readonly toTurn = new THREE.Quaternion();
  /** Velocity before the latest step: what it had when it ran into something. */
  private readonly before = new THREE.Vector3();
  private readonly squash = new Spring(500, 16);
  private sinceTouch = Infinity;
  private sinceKick = 1;
  private pressed = 0;
  /** Seconds left of passing through loose pieces. */
  private passing = 0;
  private wet = false;
  /**
   * With several iPads, the one whose player touched it last decides where it goes; the others just show it.
   * `turn` counts how often it has changed hands and `holder` says to whom, so that all agree on who was last.
   */
  mine = true;
  turn = 0;
  holder = 0;
  /** What this iPad's own player is called as a holder. */
  me = 0;
  private readonly guide = { at: new THREE.Vector3(), velocity: new THREE.Vector3(), age: 0 };
  private size = 1;

  constructor(scene: THREE.Scene, world: RAPIER_NS.World, materials: Materials, private readonly events: Emitter, private readonly home: { x: number; z: number }, colors: readonly number[]) {
    this.mesh = castSimpleShadow(new THREE.Mesh(beachBall(colors), materials.plastic));
    this.mesh.receiveShadow = true;
    scene.add(this.mesh);
    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setLinearDamping(0.32).setAngularDamping(0.5).setCcdEnabled(true).setCanSleep(false));
    this.collider = world.createCollider(RAPIER.ColliderDesc.ball(R).setDensity(1).setFriction(0.7).setRestitution(0.72).setCollisionGroups(collision.ball), this.body);
    this.goHome();
    this.size = 1;
  }

  get position(): THREE.Vector3 { return this.to; }
  /** How close to the ground it is, 0-1, for the darkness under it. */
  get presence(): number { return this.size * clamp(1 - (this.to.y - R - groundHeight(this.to.x, this.to.z)) / 1.5, 0, 1); }

  get canBeHit(): boolean { return this.size > 0.8 && this.to.y < 2.4; }
  nearestPoint(x: number, z: number): { x: number; z: number; distance: number } {
    const dx = x - this.to.x, dz = z - this.to.z, d = Math.hypot(dx, dz), k = d > R ? R / d : 1;
    return { x: this.to.x + dx * k, z: this.to.z + dz * k, distance: Math.max(0, d - R) };
  }
  hit({ dirX, dirZ, power, source }: Hit): boolean {
    this.claim();
    const slam = source === 'slam', speed = slam ? 9 : t.punchSpeed * (power > 1 ? 1.2 : 1);
    this.move(dirX * speed, slam ? 9 : 4.6, dirZ * speed);
    this.kicked(1);
    return true;
  }

  get velocity(): RAPIER_NS.Vector { return this.body.linvel(); }

  /** The friend's iPad says where it is. */
  follow(turn: number, holder: number, x: number, y: number, z: number, vx: number, vy: number, vz: number): void {
    if (this.mine || turn !== this.turn) this.sinceTouch = 0;
    this.mine = false;
    this.turn = turn;
    this.holder = holder;
    this.guide.at.set(x, y, z);
    this.guide.velocity.set(vx, vy, vz);
    this.guide.age = 0;
  }

  /** The friend's player kicked it, or it bounced off something over there. */
  thump(strength: number): void { this.kicked(strength, true); }

  /** One fixed step, after the physics. */
  step(player: Pusher, objects: readonly Destructible[], friends: readonly Pusher[] = []): void {
    if (!this.mine) this.obey();
    this.from.copy(this.to);
    this.fromTurn.copy(this.toTurn);
    const p = this.body.translation(), r = this.body.rotation(), v = this.body.linvel();
    this.to.set(p.x, p.y, p.z);
    this.toTurn.set(r.x, r.y, r.z, r.w);
    this.sinceTouch += STEP;
    this.sinceKick += STEP;
    if (this.passing > 0 && (this.passing -= STEP) <= 0) this.collider.setCollisionGroups(collision.ball);
    this.size = Math.min(1, this.size + STEP / 0.35);

    // A sudden change of speed means that it bounced off something.
    const jolt = Math.hypot(v.x - this.before.x, v.y - this.before.y, v.z - this.before.z);
    if (this.mine && jolt > 4 && this.sinceKick > 0.12) this.kicked(clamp(jolt / 16, 0.2, 0.8));
    if (this.mine) this.knockOver(objects);
    this.meet(player);
    this.float();
    const now = this.body.linvel(), flat = Math.hypot(now.x, now.z);
    if (flat > t.maxSpeed) this.body.setLinvel({ x: (now.x / flat) * t.maxSpeed, y: now.y, z: (now.z / flat) * t.maxSpeed }, true);
    this.before.copy(this.body.linvel());

    if (!this.mine) return;
    const distance = ({ position: at }: Pusher) => Math.hypot(p.x - at.x, p.z - at.z);
    const away = Math.min(distance(player), ...friends.map(distance)), strayed = Math.hypot(p.x - this.home.x, p.z - this.home.z) > 3;
    // Left behind, it waits where it belongs, so that there is always a ball to be found there.
    if (!isInside(p.x, p.z, -0.6) || p.y < -1 || (strayed && away > 17 && this.sinceTouch > 8)) this.goHome();
  }

  render(alpha: number, dt: number): void {
    const s = this.squash.update(0, dt), wide = this.size * (1 + s * 0.5), y = this.wet ? 0.24 : 0;
    this.mesh.position.lerpVectors(this.from, this.to, alpha);
    this.mesh.position.y -= y + (1 - this.size) * R;
    this.mesh.quaternion.slerpQuaternions(this.fromTurn, this.toTurn, alpha);
    this.mesh.scale.set(wide, wide, wide);
  }

  /** Back to where it belongs, where it pops up out of nothing. */
  goHome(): void {
    const { x, z } = this.home;
    this.body.setTranslation({ x, y: groundHeight(x, z) + R + 0.02, z }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setRotation({ x: 0.36, y: 0, z: 0.3, w: 0.88 }, true);
    const p = this.body.translation(), r = this.body.rotation();
    this.from.set(p.x, p.y, p.z); this.to.copy(this.from);
    this.fromTurn.set(r.x, r.y, r.z, r.w); this.toTurn.copy(this.fromTurn);
    this.before.set(0, 0, 0);
    this.size = 0.001;
    this.sinceTouch = Infinity;
    this.pressed = 0;
  }

  /** From now on it is decided here where it goes. */
  claim(): void {
    if (this.mine) return;
    this.holder = this.me;
    this.mine = true;
    this.turn++;
  }

  /** Glides to where it is on the other iPad, or pops up there if that is far away. */
  private obey(): void {
    const { at, velocity: v } = this.guide, p = this.body.translation();
    // It has rolled on since the latest report, unless there should have been a new one by now.
    if ((this.guide.age += STEP) < 0.25) at.addScaledVector(v, STEP);
    const dx = at.x - p.x, dy = at.y - p.y, dz = at.z - p.z, jump = dx * dx + dy * dy + dz * dz > 16, k = jump ? 1 : 0.22;
    this.body.setTranslation({ x: p.x + dx * k, y: p.y + dy * k, z: p.z + dz * k }, true);
    this.body.setLinvel(v, true);
    this.body.setAngvel({ x: v.z / R, y: 0, z: -v.x / R }, true);
    if (!jump) return;
    this.to.copy(at);
    this.size = 0.001;
  }

  private move(x: number, y: number, z: number): void {
    this.body.setLinvel({ x, y, z }, true);
    // Rolling the way it flies.
    this.body.setAngvel({ x: z / R, y: 0, z: -x / R }, true);
    this.before.set(x, y, z);
    this.sinceTouch = 0;
  }

  private kicked(strength: number, remote = false): void {
    this.sinceKick = 0;
    this.squash.velocity -= 5 * strength;
    this.events.emit('ball', { x: this.to.x, y: this.to.y, z: this.to.z, strength, remote });
  }

  /** Fast enough, it breaks what it runs into. Things that fall apart hardly slow it down. */
  private knockOver(objects: readonly Destructible[]): void {
    const { x, y, z } = this.to, { x: vx, z: vz } = this.before, speed = Math.hypot(vx, vz);
    if (speed < t.breakSpeed) return;
    for (const object of objects) {
      const { spot, radius, def } = object, dx = spot.x - x, dz = spot.z - z, reach = radius + R + 0.2;
      if (dx * dx + dz * dz > reach * reach || !object.canBeHit || y - R > def.size.y || dx * vx + dz * vz < 0) continue;
      if (!def.fragile && speed < t.breakSpeed * 1.4) continue;
      const p = object.nearestPoint(x, z);
      if (p.distance > R + 0.15) continue;
      if (!object.hit({ x: p.x, z: p.z, dirX: vx / speed, dirZ: vz / speed, power: 1, source: 'ball' })) continue;
      // The pieces it knocks loose start out in the same place. Were it to bump into those, it would stop dead.
      if (this.passing <= 0) this.collider.setCollisionGroups(collision.ballPassing);
      this.passing = t.passTime;
      if (object.canBeHit) continue; // still standing: the physics makes the ball bounce off
      const keep = def.fragile ? 0.92 : 0.65;
      this.body.setLinvel({ x: vx * keep, y: Math.max(this.body.linvel().y, 1.5), z: vz * keep }, true);
    }
  }

  /** Buster pushes it ahead of him as he runs. */
  private meet({ position: at, velocity }: Pusher): void {
    const dx = this.to.x - at.x, dz = this.to.z - at.z, d = Math.hypot(dx, dz) || 0.01, touch = R + tuning.player.radius;
    if (d > touch || this.to.y - R > at.y + 2 || this.to.y + R < at.y + 0.1) { this.pressed = 0; return; }
    this.claim();
    const running = Math.hypot(velocity.x, velocity.z), ahead = (dx * velocity.x + dz * velocity.z) / d, v = this.body.linvel(), out = (v.x * dx + v.z * dz) / d;
    // Mostly the way he runs, so that it stays in front of him instead of slipping off to one side.
    const bx = running > 0.5 && ahead > 0 ? velocity.x / running : 0, bz = running > 0.5 && ahead > 0 ? velocity.z / running : 0;
    let ux = dx / d + bx * 1.6, uz = dz / d + bz * 1.6;
    const l = Math.hypot(ux, uz) || 1;
    ux /= l; uz /= l;
    const want = Math.max(1.6, ahead > 0 ? running * t.push + 0.8 : 0);
    this.sinceTouch = 0;
    this.pressed = ahead > 1 ? this.pressed + STEP : 0;
    if (this.pressed > t.stuckTime) {
      // Squeezed against something: it pops up over his head, and the game goes on.
      this.move((-dx / d) * 3.4, 10.5, (-dz / d) * 3.4);
      this.kicked(0.8);
      this.pressed = 0;
    } else if (out < want) {
      const harder = want - out;
      this.body.setLinvel({ x: ux * want, y: Math.max(v.y, ahead > 3 ? 1.8 : v.y), z: uz * want }, true);
      this.body.setAngvel({ x: (uz * want) / R, y: 0, z: (-ux * want) / R }, true);
      if (harder > 2.5 && this.sinceKick > 0.25) this.kicked(clamp(harder / 14, 0.25, 0.6));
    }
  }

  /** In the water it bobs, and the waves bring it back. */
  private float(): void {
    const low = this.to.y < R + 0.35, sea = isSea(this.to.x, this.to.z) && low;
    const v = this.body.linvel();
    if (sea && !this.wet && Math.hypot(v.x, v.y, v.z) > 2) this.events.emit('splash', { x: this.to.x, y: WATER_LEVEL, z: this.to.z, size: 1 });
    this.wet = isSea(this.to.x, this.to.z);
    if (!sea) return;
    // Hardest by the water's edge, to get it up the slope.
    const push = 2.2 + 3 * clamp(2 - seaDistance(this.to.x, this.to.z), 0, 2);
    this.body.setLinvel({ x: v.x * 0.985 - push * STEP, y: v.y, z: v.z * 0.985 }, true);
  }
}
