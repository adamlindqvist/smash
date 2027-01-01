import { clamp } from '../core/math';
import type { AttackKind, Emitter } from '../core/events';
import { tuning } from '../config/tuning';
import type { InputState } from '../input/inputState';
import type { Drive } from './controller';
import { chooseTarget, type Aim, type Target } from './targeting';

const s = tuning.smash, STEP = tuning.physics.step;

export interface Attack {
  kind: AttackKind;
  /** Which fist: 1 is left, -1 right. Both for the other kinds. */
  side: number;
  /** Changes with every new attack. */
  serial: number;
  time: number;
  /** When it landed, or null while it is still on its way. */
  hitAt: number | null;
}

/** What else the button is for: lifting a friend, and putting him down again. */
export interface Hands {
  /** He carries somebody or is carried himself, and cannot smash anything. */
  readonly full: boolean;
  readonly carries: boolean;
  /** Returns true if that was what the button was for. */
  press(): boolean;
}

interface Player { position: { x: number; y: number; z: number }; heading: number; grounded: boolean }

/**
 * Buster's attacks. One button does it all: tap for a punch, keep going and every third blow is a
 * two-handed smash, press in the air for a ground slam. Nobody can be hit: right in front of a friend it lifts him up.
 */
export class Smash {
  attack: Attack | null = null;
  /** What the attack asks of the legs. */
  readonly drive: Drive = { heading: null, velocity: null, speedScale: 1, fall: null };

  hands: Hands | null = null;
  /** Hide and seek: a ground slam only reaches the one thing nearest to him, or it would find everybody at once. */
  onlyNearest = false;

  private side = -1;
  private serial = 0;
  private combo = 0;
  private sinceAttack = Infinity;
  private queued = false;
  /** The button has lifted somebody and does nothing more until it is let go. */
  private spent = false;
  private aim: Aim | null = null;
  private readonly glide = { x: 0, z: 0 };

  constructor(private readonly targets: readonly Target[], private readonly events: Emitter) {}

  /** One fixed step, before the player moves. */
  step(input: InputState, player: Player): void {
    const { hands } = this;
    if (!input.smashHeld) this.spent = false;
    if (input.smashPressed) {
      input.smashPressed = false;
      // Whoever is busy smashing goes on with that.
      if (hands && (hands.full || this.isIdle) && hands.press()) this.spent = true;
      else this.queued = true;
    }
    if (hands?.full) {
      this.spent = input.smashHeld;
      if (this.attack) this.cancel();
      this.queued = false;
      this.sinceAttack = Infinity;
      this.drive.speedScale = hands.carries ? tuning.lift.speedScale : 1;
      return;
    }
    const wanted = this.queued || (input.smashHeld && !this.spent), { attack } = this;
    this.sinceAttack = attack ? 0 : this.sinceAttack + STEP;
    if (!attack) {
      if (wanted) this.start(player);
    } else if (attack.kind === 'slam') this.stepSlam(attack, player);
    else {
      const timing = s[attack.kind], before = attack.time;
      attack.time += STEP;
      if (before < timing.impact && attack.time >= timing.impact) this.land(attack, player, timing.damage);
      if (wanted && attack.time >= timing.chain) this.start(player);
      else if (attack.time >= timing.end) this.attack = null;
    }
    this.updateDrive();
  }

  /** Neither smashing nor about to go on with it. */
  get isIdle(): boolean { return !this.attack && this.sinceAttack >= s.comboWindow; }

  cancel(): void {
    this.attack = null;
    this.aim = null;
    this.queued = false;
    this.combo = 0;
    this.updateDrive();
  }

  private start(player: Player): void {
    this.queued = false;
    this.aim = null;
    const { x, y, z } = player.position, inAir = !player.grounded && y > 0.25;
    this.combo = this.sinceAttack < s.comboWindow ? this.combo + 1 : 1;
    const kind: AttackKind = inAir ? 'slam' : this.combo % 3 === 0 ? 'overhead' : 'punch';
    if (kind === 'punch') this.side = -this.side;
    this.attack = { kind, side: this.side, serial: ++this.serial, time: 0, hitAt: null };
    this.events.emit('swing', { kind, x, y, z });
    if (kind === 'slam') return;

    const timing = s[kind];
    this.aim = chooseTarget(this.targets, x, z, player.heading);
    if (this.aim && this.aim.distance < 0.01) {
      // He stands on top of it: straight ahead and down, without gliding anywhere.
      this.aim.angle = player.heading;
      this.glide.x = this.glide.z = 0;
    } else if (this.aim) {
      const move = clamp(this.aim.distance - timing.reach, this.aim.target.isFragile ? 0 : -s.maxStepBack, s.maxLunge) / timing.impact;
      this.glide.x = Math.sin(this.aim.angle) * move;
      this.glide.z = Math.cos(this.aim.angle) * move;
    }
  }

  private land(attack: Attack, player: Player, damage: number): void {
    attack.hitAt = attack.time;
    const { aim } = this;
    this.aim = null;
    if (!aim?.target.canBeHit) return;
    const p = aim.target.nearestPoint(player.position.x, player.position.z);
    aim.target.hit({ x: p.x, z: p.z, dirX: Math.sin(aim.angle), dirZ: Math.cos(aim.angle), power: damage, source: 'fist', y: player.position.y });
  }

  private stepSlam(attack: Attack, player: Player): void {
    attack.time += STEP;
    if (attack.hitAt === null) {
      if (attack.time > s.slam.hang && player.grounded) this.slam(attack, player);
    } else if (attack.time - attack.hitAt >= s.slam.end) this.attack = null;
  }

  /** Everything around him takes the blow at once, hardest close by. */
  private slam(attack: Attack, player: Player): void {
    attack.hitAt = attack.time;
    this.combo = 0;
    const { x, y, z } = player.position;
    this.events.emit('slam', { x, y: Math.max(0, y), z });
    let within = this.targets.filter((target) => target.canBeHit).map((target) => ({ target, p: target.nearestPoint(x, z) })).filter(({ p }) => p.distance <= s.slam.radius);
    if (this.onlyNearest) {
      // Small stuff that nobody could be in breaks as well, but does not count.
      const nearest = within.filter(({ target }) => !target.isFragile).sort((a, b) => a.p.distance - b.p.distance)[0];
      within = within.filter((t) => t === nearest || t.target.isFragile);
    }
    for (const { target, p } of within) {
      const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz);
      const dirX = d > 0.05 ? dx / d : Math.sin(player.heading), dirZ = d > 0.05 ? dz / d : Math.cos(player.heading);
      target.hit({ x: p.x, z: p.z, dirX, dirZ, power: p.distance < s.slam.innerRadius ? 2 : 1, source: 'slam', y });
    }
  }

  private updateDrive(): void {
    const { drive, aim, attack } = this, aiming = attack !== null && aim !== null;
    drive.heading = aiming ? aim.angle : null;
    drive.velocity = aiming ? this.glide : null;
    drive.speedScale = attack ? s.speedScale : 1;
    drive.fall = null;
    if (attack?.kind === 'slam') {
      if (attack.hitAt === null) drive.fall = attack.time < s.slam.hang ? s.slam.hangSpeed : -s.slam.fallSpeed;
      else drive.speedScale = 0.15; // planted for a moment
    }
  }
}
