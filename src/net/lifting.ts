import { tuning } from '../config/tuning';
import { angleDelta, clamp } from '../core/math';
import type { Emitter, Vec3Like } from '../core/events';
import type { PlayerController, PlayerView } from '../player/controller';
import type { Friend } from '../player/friend';
import type { Hands, Smash } from '../player/smash';
import type { Happening } from './protocol';

const t = tuning.lift;
/** Seconds without an answer until somebody who was lifted here is shown where he really is again. */
const NO_ANSWER = 1;

/** What has to be known about each of the others. */
export interface Liftable {
  readonly since: number;
  readonly friend: Friend;
  /** Who carries him (that one's `since`) according to his own iPad, or 0. */
  carriedBy: number;
  /** He is left alone until then. */
  restUntil: number;
}

interface Parts {
  player: PlayerController; smash: Smash; events: Emitter;
  tell(h: Happening): void;
  /** Is anything that can be smashed nearer than `distance`? Then that is what he means. */
  blocked(distance: number): boolean;
  /** What the button is for in front of that one (his `since`): in hide and seek he can be found, or nothing at all. */
  use(whom: number): 'lift' | 'find' | null;
}

/**
 * Friends can lift each other up and carry each other around for a few seconds. Nobody loses anything by it. Whoever is
 * carried may hop off at any time, and then he is left alone for a while.
 *
 * It is shown at once on the iPad of the one who lifts, but the one who is lifted decides: his iPad says who carries him
 * for as long as somebody does, and everybody else goes by that.
 */
export class Lifting<P extends Liftable> implements Hands {
  private peers: readonly P[] = [];
  private me = 0;
  private now = 0;
  /** The one whom this player holds up. */
  private rider: { peer: P; at: number; confirmed: boolean } | null = null;
  /** The one who holds this player up, and where he was picked up. */
  private carrier: { peer: P; at: number; from: Vec3Like } | null = null;
  private restUntil = -Infinity;

  constructor(private readonly parts: Parts) { parts.smash.hands = this; }

  /** Who carries this player, for the others; 0 when nobody does. */
  get carriedBy(): number { return this.carrier?.peer.since ?? 0; }
  get carries(): boolean { return this.rider !== null; }
  get full(): boolean { return this.rider !== null || this.carrier !== null; }

  /** Once per frame, when it is known where the others are. */
  update(peers: readonly P[], me: number, now: number): void {
    this.peers = peers;
    this.me = me;
    this.now = now;
    // His answer came so late that it was no longer expected.
    const late = !this.full && peers.find((p) => p.carriedBy === me && p.friend.here);
    if (late) this.rider = { peer: late, at: now, confirmed: true };
    for (const peer of peers) {
      const { friend, carriedBy } = peer, riding = friend.here && (carriedBy !== 0 || this.rider?.peer === peer);
      if (friend.riding && !riding) peer.restUntil = now + t.rest * 1000;
      if (riding && !friend.riding) this.parts.events.emit('lift', { ...friend.position, remote: this.rider?.peer !== peer });
      friend.riding = riding;
      friend.carrying = this.carrier?.peer === peer || peers.some((p) => p.carriedBy === peer.since);
    }

    const { rider, carrier } = this;
    if (rider) {
      const { carriedBy } = rider.peer;
      if (carriedBy === me) rider.confirmed = true;
      const gone = !peers.includes(rider.peer) || !rider.peer.friend.here;
      if (gone || (carriedBy ? carriedBy !== me : rider.confirmed || now - rider.at > NO_ANSWER * 1000)) this.rider = null;
    }
    if (carrier) {
      if (!peers.includes(carrier.peer) || !carrier.peer.friend.here || now - carrier.at > t.seconds * 1000) this.hopOff();
      else this.parts.player.carry(this.seat(), carrier.peer.friend.velocity);
    }
  }

  /** The friend whom a press of the button would lift, if any. */
  get within(): P | null {
    const { player, blocked } = this.parts, { x, y, z } = player.position;
    if (this.full || !player.grounded || player.isRescued) return null;
    let best: P | null = null, nearest = Infinity;
    for (const peer of this.peers) {
      const { friend, restUntil } = peer, use = this.parts.use(peer.since), dx = friend.position.x - x, dz = friend.position.z - z, d = Math.hypot(dx, dz);
      if (!friend.here || friend.tucked || !use || d > nearest || d > (use === 'find' ? tuning.seek.catchReach : t.reach)) continue;
      // Jumping does not save anybody from being found.
      if (use === 'lift' && (friend.riding || friend.carrying || !friend.grounded || restUntil > this.now || Math.abs(friend.position.y - y) > t.step)) continue;
      // Too close to tell which way he is: then it does not matter.
      if (d > 0.3 && Math.abs(angleDelta(player.heading, Math.atan2(dx, dz))) > t.facing) continue;
      best = peer;
      nearest = d;
    }
    return best && !blocked(nearest - tuning.player.radius) ? best : null;
  }

  press(): boolean {
    if (this.rider) { this.parts.tell(['putDown', this.rider.peer.since]); return true; }
    if (this.carrier) return true;
    const peer = this.within;
    if (!peer) return false;
    if (this.parts.use(peer.since) === 'find') { this.parts.tell(['catch', peer.since]); return true; }
    this.rider = { peer, at: this.now, confirmed: false };
    this.parts.tell(['lift', peer.since]);
    return true;
  }

  /** `peer` wants to lift somebody. If it is this player, and nothing speaks against it, up he goes. */
  lifted(peer: P, whom: number): void {
    const { player, smash, events } = this.parts, at = player.position, { friend } = peer;
    if (whom !== this.me || this.parts.use(peer.since) !== 'lift' || this.carrier || player.isRescued || !player.grounded || this.now < this.restUntil) return;
    if (Math.hypot(friend.position.x - at.x, friend.position.z - at.z) > t.reach + t.leeway) return;
    // Both at the same moment: whoever has been here longest is the strongest.
    if (this.rider && (this.rider.confirmed || this.rider.peer !== peer || peer.since > this.me)) return;
    this.rider = null;
    this.carrier = { peer, at: this.now, from: { ...at } };
    smash.cancel();
    player.onHopOff = () => this.hopOff();
    player.carry(this.seat(), friend.velocity);
    friend.carrying = true;
    events.emit('lift', { ...at });
  }

  /** `peer` has had enough of carrying somebody. */
  putDown(peer: P, whom: number): void { if (whom === this.me && this.carrier?.peer === peer) this.hopOff(); }

  /** Everything is let go of at once, for a new start. */
  stop(): void {
    if (this.rider) this.parts.tell(['putDown', this.rider.peer.since]);
    this.rider = null;
    if (this.carrier) this.hopOff();
  }

  /** Where everybody who is carried is drawn. `view` is where this player is drawn, and is moved if he is carried himself. */
  arrange(view: PlayerView): void {
    if (this.carrier) Object.assign(view, this.seat());
    for (const peer of this.peers) {
      const { friend, carriedBy } = peer;
      if (!friend.riding) continue;
      const by = this.rider?.peer === peer || carriedBy === this.me ? view : this.peers.find((p) => p.since === carriedBy)?.friend;
      if (by === view) friend.sit(view, view.heading); else if (by) { const { position, heading } = by as Friend; friend.sit(position, heading); }
    }
  }

  private hopOff(): void {
    const { player, events } = this.parts, { heading } = this.carrier!.peer.friend;
    Object.assign(player.position, this.seat());
    this.carrier = null;
    this.restUntil = this.now + t.rest * 1000;
    player.onHopOff = null;
    player.setDown(Math.sin(heading), Math.cos(heading));
    events.emit('hopOff', { ...player.position });
  }

  /** On top of whoever carries this player, or on the way up there. */
  private seat(): PlayerView {
    const { peer: { friend: { position: p, heading } }, at, from } = this.carrier!, k = rise((this.now - at) / 1000 / t.rise);
    return { x: from.x + (p.x - from.x) * k, y: from.y + (p.y + t.height - from.y) * k, z: from.z + (p.z - from.z) * k, heading };
  }
}

/** Gently off, and gently there. */
export const rise = (share: number): number => { const k = clamp(share, 0, 1); return k * k * (3 - 2 * k); };
