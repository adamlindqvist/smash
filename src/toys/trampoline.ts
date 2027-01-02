import type RAPIER_NS from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { palette as c } from '../config/palette';
import { tuning } from '../config/tuning';
import type { Emitter } from '../core/events';
import { clamp } from '../core/math';
import { Spring } from '../core/spring';
import type { InputState } from '../input/inputState';
import { collision, RAPIER } from '../physics/world';
import type { Attack } from '../player/smash';
import { block, castSimpleShadow, cylinder, knob, roundedBox, Sculpt } from '../render/geometry';
import type { Materials } from '../render/materials';
import { groundHeight } from '../world/layout';

const t = tuning.trampoline, STEP = tuning.physics.step;
const speedFor = (height: number) => Math.sqrt(2 * tuning.player.riseGravity * height);
/** Height of the mat above the ground, and how far out from the middle it begins to carry him. */
const TOP = 0.3, RIM = t.radius + 0.42;

/** What the trampolines need from Buster. */
interface Jumper {
  readonly position: { x: number; y: number; z: number };
  readonly grounded: boolean;
  launch(speed: number): void;
}

function frame(): THREE.BufferGeometry {
  const s = new Sculpt(), blocks = 12, r = t.radius + 0.16, colors = [c.carRed, c.yellow, c.blue];
  for (let i = 0; i < blocks; i++) {
    const a = (i / blocks) * Math.PI * 2, at = [Math.cos(a) * r, 0.15, Math.sin(a) * r] as const, color = colors[i % 3]!;
    s.put(roundedBox(0.4, 0.3, 0.66, 0.06), color, { at, rotate: [0, -a, 0] }).put(knob(0.11, 0.09, 0.03, 9), color, { at: [at[0], 0.34, at[2]] });
  }
  return s.build();
}

/** The mat carries the same arrow as the jump button, turned so that it points up the screen. */
function mat(): THREE.BufferGeometry {
  const arrow = new THREE.Shape([[0, 0.62], [0.55, 0], [0.24, 0], [0.24, -0.55], [-0.24, -0.55], [-0.24, 0], [-0.55, 0]].map(([x, y]) => new THREE.Vector2(x, y)));
  return new Sculpt().put(cylinder(t.radius, 0.08, 0.02, 28), c.jumpBlue)
    .put(new THREE.ShapeGeometry(arrow), c.white, { at: [0, 0.052, 0], quaternion: new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, tuning.camera.yaw)) }).build();
}

/** A hot spring: the same thing, as nature would have made it. */
function rocks(): THREE.BufferGeometry {
  const s = new Sculpt(), count = 11, r = t.radius + 0.2, colors = [c.rock, c.rockLight, c.rockDark];
  for (let i = 0; i < count; i++) { const a = (i / count) * Math.PI * 2, h = 0.34 + ((i * 7) % 4) * 0.07; s.put(block(0.5, h, 0.72, 0.11), colors[(i * 5) % 3]!, { at: [Math.cos(a) * r, h / 2, Math.sin(a) * r], rotate: [0, -a + Math.sin(i * 3) * 0.15, 0] }); }
  return s.build();
}
function pool(): THREE.BufferGeometry {
  const s = new Sculpt().put(cylinder(t.radius + 0.04, 0.08, 0.02, 22), c.lagoon);
  for (const [r, color] of [[0.72, c.water], [0.34, c.white]] as const) s.put(new THREE.CircleGeometry(r, 18), color, { at: [0, 0.05 - r * 0.01, 0], rotate: [-Math.PI / 2, 0, 0] });
  return s.build();
}

/** Where one is, and whether it is a hot spring, which throws him much higher. */
export interface PadPlace { x: number; z: number; geyser?: boolean }
interface Pad extends PadPlace { mat: THREE.Mesh; spring: Spring; rest: number; nextWave: number }

/**
 * Trampolines: run onto one and off he flies, no button needed. Standing still he bounces lower and lower
 * until he stops, and a ground slam sends him highest of all.
 */
export class Trampolines {
  readonly meshes: THREE.Mesh[] = [];
  private readonly pads: Pad[];
  private on: Pad | null = null;
  /** How long he has been pressing the mat down. */
  private dwell = 0;
  /** 1 while the child is doing something; sinks with every bounce when nobody is. */
  private energy = 1;
  private afterSlam = false;

  constructor(scene: THREE.Scene, world: RAPIER_NS.World, materials: Materials, private readonly events: Emitter, places: readonly PadPlace[]) {
    const wooden = [frame(), mat()] as const, natural = [rocks(), pool()] as const;
    this.pads = places.map(({ x, z, geyser }, i) => {
      const [frameShape, matShape] = geyser ? natural : wooden, root = new THREE.Group(), edge = new THREE.Mesh(frameShape, materials.plastic), cloth = new THREE.Mesh(matShape, materials.plastic), y = groundHeight(x, z);
      castSimpleShadow(edge).receiveShadow = cloth.receiveShadow = true;
      root.position.set(x, y, z);
      root.add(edge, cloth);
      this.meshes.push(edge, cloth);
      scene.add(root);
      // Loose pieces and the ball bounce on it as well. Buster is handled below and never collides with it.
      world.createCollider(RAPIER.ColliderDesc.cylinder(TOP / 2, t.radius + 0.3).setTranslation(x, y + TOP / 2, z)
        .setRestitution(1.05).setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Max).setCollisionGroups(collision.terrain));
      return { x, z, geyser, mat: cloth, spring: new Spring(260, 9), rest: 0, nextWave: 1 + i };
    });
  }

  /** One fixed step, after the attack has been decided and before Buster moves. */
  step(input: InputState, player: Jumper, attack: Attack | null): void {
    const { x, y, z } = player.position, active = Math.hypot(input.move.x, input.move.y) > 0.1 || input.jumpPressed || input.smashHeld;
    if (active) this.energy = 1;
    const pad = y < 0.3 ? this.pads.find((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < t.radius ** 2) : undefined;
    const slamming = attack?.kind === 'slam', diving = slamming && attack.hitAt === null;
    if (!pad || !player.grounded || diving) {
      if (this.on) this.on.rest = 0;
      this.on = null;
      this.dwell = 0;
      return;
    }
    if (this.on !== pad) { this.on = pad; this.afterSlam = slamming; }
    this.dwell += STEP;
    pad.rest = -t.dip * (this.afterSlam ? 1.4 : clamp(this.energy + 0.2, 0, 1));
    if (this.energy < 0.2) { pad.rest = -0.05; return; } // come to rest
    if (this.dwell < t.dwell && !input.jumpPressed) return;
    input.jumpPressed = false;
    const height = (this.afterSlam ? t.slamHeight : t.height * this.energy) * (pad.geyser ? t.geyser : 1);
    this.energy *= t.fading;
    pad.rest = 0;
    this.release(pad);
    this.on = null;
    this.dwell = 0;
    player.launch(speedFor(height));
    this.events.emit('bounce', { x: pad.x, y: TOP, z: pad.z, strength: Math.min(1, height / t.slamHeight) });
  }

  private release(pad: Pad): void {
    pad.spring.velocity = 5;
    if (pad.geyser) this.spout(pad, 1);
  }

  private spout({ x, z }: Pad, seconds: number): void { this.events.emit('fountain', { x, y: groundHeight(x, z) + TOP, z, seconds }); }

  /** Somebody else took off from the one at (x, z). */
  spring(x: number, z: number): void {
    const pad = this.pads.find((p) => Math.hypot(p.x - x, p.z - z) < t.radius);
    if (pad) this.release(pad);
  }

  /** How much higher than the ground he should be drawn: up on the mat, and down with it when it gives. */
  lift(x: number, z: number): number {
    for (const pad of this.pads) {
      const d = Math.hypot(x - pad.x, z - pad.z);
      if (d > RIM + 0.4) continue;
      const k = clamp((RIM + 0.4 - d) / 0.5, 0, 1);
      return (TOP + 0.04) * k * k * (3 - 2 * k) + Math.min(0, pad.spring.value) * clamp((t.radius - d) / 0.4, 0, 1);
    }
    return 0;
  }

  render(dt: number, player: { x: number; z: number }): void {
    for (const pad of this.pads) {
      // Now and then an unused one quivers, to say: try me.
      const near = Math.hypot(player.x - pad.x, player.z - pad.z) < 11;
      if (near && (pad.nextWave -= dt) < 0) {
        pad.nextWave = pad.geyser ? 5.2 : 3.2;
        if (pad !== this.on) { pad.spring.velocity += 1.6; if (pad.geyser) this.spout(pad, 0.3); }
      }
      const dip = clamp(pad.spring.update(pad.rest, dt), -0.24, 0.24);
      pad.mat.position.y = TOP + dip;
    }
  }

  reset(): void { this.on = null; this.dwell = 0; this.energy = 1; for (const pad of this.pads) pad.rest = 0; }
}
