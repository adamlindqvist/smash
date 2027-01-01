import { tuning } from '../config/tuning';
import type { Emitter, Vec3Like } from '../core/events';
import type { DestructionContext, Destructible, Hit } from '../destruction/destructible';
import { isInside } from '../world/bounds';
import type { PlayerController } from '../player/controller';
import { jolt, type Friend } from '../player/friend';
import type { Smash } from '../player/smash';
import type { Ball } from '../toys/ball';
import type { Trampolines } from '../toys/trampoline';
import type { SeekView } from '../config/seek';
import { HideAndSeek, type Mate } from './hideAndSeek';
import { Playout } from './playout';
import { ATTACKS, read, short, SOURCES, type BallState, type Blow, type Body, type Happening, type Message, type ObjectState, type PartState } from './protocol';
import type { Member } from './roster';

/** Milliseconds between reports: while something happens, and when all is still. The free plan of the relay is counted in messages. */
const SEND_EVERY = 66, STILL_EVERY = 1000;
/** Without a word for this long somebody is taken to be gone, until he is heard from again. */
const SILENT_MS = 4000;
/** A newcomer is told once more what the town looks like, in case something was on its way to the host the first time. */
const AGAIN_MS = 1500;
const SHIELD_MS = tuning.box.shield * 1000;
/** How far a boxed friend flies, more or less. */
const HOP_LENGTH = 2.2;

type Report = Extract<Message, { t: 's' }>;
type Town = Extract<Message, { t: 'w' }>;

/** The part of the line that is needed here; the tests use one without a network. */
export interface Wire {
  readonly id: string;
  /** Everybody in the room, also this iPad and those who are still choosing a colour. */
  readonly members: readonly Member[];
  onMessage: ((from: string, text: string) => void) | null;
  /** To all the others. */
  send(text: string): void;
}

export interface CoopParts {
  context: DestructionContext;
  objects: readonly Destructible[];
  balls: readonly Ball[];
  trampolines: Trampolines;
  player: PlayerController;
  smash: Smash;
  events: Emitter;
  newFriend(): Friend;
  /** Friends made in advance. */
  spare: Friend[];
  /** Steps, leaps and landings sound different in the sea. */
  footfall(kind: 'jump' | 'land' | 'step', at: Vec3Like, speed: number, remote: boolean): void;
  /** How many coins this player has. */
  coins(): number;
  /** Told now and then how many somebody else has. */
  onCoins(id: string, coins: number): void;
  /** Somebody else picked up a coin that lies here as well. */
  takeCoin(object: number, round: number, n: number, by: Vec3Like): void;
  /** This player was boxed and drops up to `most` of his coins, if he has any. Returns where they land. */
  dropCoins(owner: number, drop: number, most: number): { x: number; z: number }[];
  /** Somebody else at `from` dropped some. */
  coinsDropped(owner: number, drop: number, from: Vec3Like, places: { x: number; z: number }[]): void;
  /** Called when this player joins a town where there already are `others`. */
  onJoined(others: number): void;
  /** Hide and seek has put this player somewhere else. */
  onMoved(): void;
  /** Something about hide and seek has changed. */
  onSeek(view: SeekView): void;
}

/** How much somebody has been boxed lately. All count along, but his own iPad decides. */
class Tally {
  private sum = 0;
  private at = -Infinity;

  /** Returns true if that was enough. */
  add(strong: boolean, now: number): boolean {
    this.sum = (now - this.at > tuning.box.forget * 1000 ? 0 : this.sum) + (strong ? 2 : 1);
    this.at = now;
    if (this.sum < tuning.box.enough) return false;
    this.clear();
    return true;
  }
  clear(): void { this.sum = 0; }
}

interface Peer { id: string; since: number; friend: Friend; playout: Playout<Report>; heardAt: number; silent: boolean; tellAgainAt: number; shieldedUntil: number; boxed: Tally; /** What he does in hide and seek. */ part: PartState | undefined }

/**
 * Keeps up to five towns alike. Each iPad runs its own Buster and everything he hits, at once and without asking.
 * What happened is told to the others, who do the same to their own towns. How far gone a thing is can only
 * increase, so it does not matter if several hit it at the same time. Only one decides when things are rebuilt: the
 * one who has been there longest. Flying pieces are not shared; they land where they land.
 */
export class Coop {
  private readonly peers = new Map<string, Peer>();
  private present: Friend[] = [];
  private all: Friend[] = [];
  private happened: Happening[] = [];
  /** The roster and this player's place in it when they were last looked at. */
  private seen: readonly Member[] | null = null;
  private me = 0;
  /** False until somebody who was there before has told what the town looks like. */
  private agreed = true;
  private sentAt = -Infinity;
  private last = '';
  private readonly lastBalls: string[] = [];
  private shieldedUntil = -Infinity;
  private readonly tally = new Tally();
  readonly seek: HideAndSeek;

  constructor(private readonly wire: Wire, private readonly world: string, private readonly parts: CoopParts, private readonly clock = () => performance.now()) {
    const { context, objects, balls, events, player, smash, onMoved, onSeek: onChange } = parts;
    this.seek = new HideAndSeek({ objects, player, smash, events, onMoved, onChange, tell: (h) => this.tell(h) }, clock);
    const index = new Map(objects.map((o, i) => [o, i]));
    context.onHit = (object, { x, z, dirX, dirZ, source }) =>
      this.tell(['hit', index.get(object)!, object.round, object.stage, short(x), short(z), short(dirX), short(dirZ), SOURCES.indexOf(source)]);
    context.onRebuild = (object) => this.tell(['rebuild', index.get(object)!, object.round, object.spotIndex]);
    events.on('swing', ({ kind, remote }) => { if (!remote) this.tell(['swing', ATTACKS.indexOf(kind)]); });
    events.on('slam', ({ remote }) => { if (!remote) this.tell(['slam']); });
    events.on('bounce', ({ x, z, strength, remote }) => { if (!remote) this.tell(['bounce', x, z, short(strength)]); });
    events.on('ball', ({ x, z, strength, remote }) => {
      if (remote) return;
      const i = balls.findIndex((b) => b.position.x === x && b.position.z === z);
      if (i >= 0) this.tell(['ball', i, short(strength)]);
    });
    wire.onMessage = (from, text) => this.hear(from, text, clock());
  }

  jumped(): void { this.tell(['jump']); }
  tookCoin(object: number, round: number, n: number): void { this.tell(['coin', object, round, n]); }
  landed(speed: number): void { this.tell(['land', short(speed)]); }

  /** Somebody else is in the same town. */
  get together(): boolean { return this.peers.size > 0; }
  /** Decides what is rebuilt and when. Alone, that is always this iPad. */
  get leads(): boolean { for (const p of this.peers.values()) if (p.since < this.me && !p.silent) return false; return true; }
  /** Seconds left during which nobody can box this player. */
  get shield(): number { return Math.max(0, this.shieldedUntil - this.clock()) / 1000; }
  /** Those who can be seen, for everything that has to keep clear of them. Whoever sits inside something is not among them. */
  get friends(): readonly Friend[] { return this.present; }
  /** These as well, for drawing them, or rather not. */
  get everybody(): readonly Friend[] { return this.all; }

  /** Once per frame, before the world moves. */
  update(now: number): void {
    this.meet(now);
    if (this.leads) this.agreed = true; // nobody is left who could describe the town
    for (const peer of this.peers.values()) {
      peer.silent = now - peer.heardAt >= SILENT_MS;
      if (peer.tellAgainAt < now) { peer.tellAgainAt = Infinity; if (this.leads) this.describe(peer, 1); }
      const shown = this.agreed ? peer.playout.play(now, (r) => this.reached(peer, r)) : null;
      peer.friend.shield = Math.max(0, peer.shieldedUntil - now) / 1000;
      if (peer.silent) peer.friend.leave();
      else if (shown) peer.friend.show(shown.a, shown.b, shown.k, (shown.b.c - shown.a.c) / 1000, shown.beyond);
    }
    const peers = [...this.peers.values()];
    this.seek.update(this.leads && this.agreed, peers.map(({ since, silent, part }): Mate => ({ since, silent, part })));
    this.all = peers.map((p) => p.friend).filter((f) => f.here);
    this.present = this.all.filter((f) => !f.tucked);
  }

  /** Once per frame, after the world has moved. */
  report(now: number): void {
    const since = now - this.sentAt;
    if (!this.together || since < SEND_EVERY || !this.agreed) return;
    const { player, smash, balls } = this.parts, coins = this.parts.coins(), { position: p, velocity: v } = player, { attack } = smash;
    const body = [...[p.x, p.y, p.z, player.heading, v.x, v.y, v.z].map(short), player.grounded ? 1 : 0] as Body;
    const blow = attack ? [ATTACKS.indexOf(attack.kind), attack.side, attack.serial, short(attack.time), attack.hitAt === null ? -1 : short(attack.hitAt)] as Blow : undefined;
    const still = since >= STILL_EVERY, moved: BallState[] = [];
    balls.forEach((ball, i) => {
      if (!ball.mine) return;
      const state = this.ballState(ball, i), text = state.join();
      if (text === this.lastBalls[i] && !still) return;
      this.lastBalls[i] = text;
      moved.push(state);
    });
    const { r, h } = this.seek.told, current = JSON.stringify([body, blow, coins, r?.slice(0, 6), h]);
    if (current === this.last && !moved.length && !this.happened.length && !still) return;
    this.last = current;
    this.sentAt = now;
    this.say({ t: 's', c: Math.round(now), p: body, ...(coins && { n: coins }), ...(blow && { a: blow }), ...(moved.length && { b: moved }), ...(r && { r }), ...(h && { h }), ...(this.happened.length && { e: this.happened }) });
    this.happened = [];
  }

  private tell(h: Happening): void { if (this.together && this.agreed) this.happened.push(h); }

  /** Notices when somebody comes, goes, or comes back. */
  private meet(now: number): void {
    const { members, id } = this.wire;
    if (members === this.seen) return;
    this.seen = members;
    const { balls, spare } = this.parts, me = members.find((m) => m.id === id && m.look)?.since ?? 0;
    const others = me ? members.filter((m) => m.id !== id && m.look && m.world === this.world) : [];
    const entered = me !== this.me;
    this.me = me;
    if (entered) this.seek.forget(me);
    for (const ball of balls) { ball.me = me; if (ball.mine) ball.holder = me; }

    for (const peer of this.peers.values()) {
      if (!entered && others.some((m) => m.id === peer.id && m.since === peer.since)) continue;
      peer.playout.finish((r) => this.reached(peer, r));
      peer.friend.leave();
      spare.push(peer.friend);
      this.peers.delete(peer.id);
    }
    const newcomers = others.filter((m) => !this.peers.has(m.id));
    for (const { id: name, since, look } of newcomers) {
      const friend = spare.pop() ?? this.parts.newFriend();
      friend.setLook(look!);
      friend.onStep = () => this.parts.footfall('step', friend.position, 0, true);
      const peer: Peer = { id: name, since, friend, playout: new Playout(), heardAt: now, silent: false, tellAgainAt: Infinity, shieldedUntil: -Infinity, boxed: new Tally(), part: undefined };
      friend.onBoxed = (hit) => this.box(peer, hit);
      friend.onTouchdown = (at, speed) => this.parts.footfall('land', at, speed, true);
      this.peers.set(name, peer);
    }
    if (entered) {
      this.happened = [];
      // Somebody was here first: his town counts, and he is about to describe it.
      this.agreed = !others.some((m) => m.since < me);
      if (!this.agreed) this.parts.onJoined(others.length);
    } else if (!this.together) this.agreed = true;
    if (!this.leads) return;
    // Balls that belonged to somebody who left would otherwise lie dead.
    for (const ball of balls) if (!ball.mine && ![...this.peers.values()].some((p) => p.since === ball.holder)) ball.claim();
    for (const { id: name, since } of newcomers) if (since > me) {
      const peer = this.peers.get(name)!;
      this.describe(peer, 0);
      peer.tellAgainAt = now + AGAIN_MS;
    }
  }

  /**
   * This player's fist reached somebody. It is seen and heard here at once, also the hop if that should be enough, but
   * only his own iPad knows for sure how many others have boxed him, and what he has got to drop.
   */
  private box(peer: Peer, { dirX, dirZ, power }: Hit): void {
    const strong = power > 1, final = this.isEnough(peer, strong);
    this.tell(['box', peer.since, short(dirX), short(dirZ), strong ? 1 : 0]);
    peer.friend.flinch(dirX, dirZ, jolt(strong, final));
    if (final) this.protect(peer);
    if (final) peer.friend.knock(dirX, dirZ, this.roomFor(peer.friend.position, dirX, dirZ), strong ? tuning.smash.bigHitStop : tuning.smash.hitStop);
    this.parts.events.emit('box', { ...peer.friend.position, dirX, dirZ, strong, final });
  }

  /** In hide and seek one blow finds whoever hides, and nobody else can have had enough. */
  private isEnough(peer: Peer, strong: boolean): boolean { return this.seek.live ? this.seek.wants(peer.since) : peer.boxed.add(strong, this.clock()); }

  /** How far he can fly before he bumps into something. */
  private roomFor({ x, z }: Vec3Like, dirX: number, dirZ: number): number {
    const { radius } = tuning.player, solid = this.parts.objects.filter((o) => o.canBeHit && !o.isFragile && Math.hypot(o.spot.x - x, o.spot.z - z) < o.radius + radius + HOP_LENGTH);
    for (let d = 0.2; d < HOP_LENGTH; d += 0.2) {
      const px = x + dirX * d, pz = z + dirZ * d;
      if (!isInside(px, pz, radius) || solid.some((o) => o.nearestPoint(px, pz).distance < radius)) return d - 0.2;
    }
    return HOP_LENGTH;
  }

  private protect(peer: Peer): void {
    peer.boxed.clear();
    peer.shieldedUntil = this.clock() + SHIELD_MS;
    peer.friend.shield = tuning.box.shield;
  }

  /** Somebody boxed this player. When it is enough: a hop, and a coin or a few on the ground for whoever wants them. */
  private boxed(dirX: number, dirZ: number, strong: boolean): void {
    const { player, events, dropCoins } = this.parts;
    if (this.shield > 0 || player.isRescued) return;
    const { seek } = this, wanted = seek.isWanted, final = seek.live ? wanted : this.tally.add(strong, this.clock());
    events.emit('box', { ...player.position, dirX, dirZ, strong, final, remote: true, me: true });
    if (!final) return;
    this.shieldedUntil = this.clock() + SHIELD_MS;
    const drop = Math.floor(Math.random() * 1e9); // as good as never the same twice, not even if the game is started again in between
    const places = wanted ? [] : dropCoins(-this.me, drop, strong ? tuning.box.strongCoins : tuning.box.coins);
    this.tell(['boxed', drop, ...places.flatMap(({ x, z }) => [x, z])]);
    player.hop(dirX, dirZ);
    if (wanted) seek.found();
  }

  private describe({ id }: Peer, again: number): void {
    const o = this.parts.objects.map((object, i): ObjectState => [i, object.round, object.stage, object.spotIndex]).filter(([, round, stage, spot]) => round || stage || spot);
    this.say({ t: 'w', to: id, again, o, b: this.parts.balls.map((b, i) => this.ballState(b, i)) });
  }

  private hear(from: string, text: string, now: number): void {
    const message = read(text);
    this.meet(now); // he may have come since the last frame
    const peer = this.peers.get(from);
    if (!message || !peer) return;
    peer.heardAt = now;
    if (message.t === 's') { if (this.agreed) peer.playout.push(message.c, message, now); } else if (message.to === this.wire.id) this.learn(message);
  }

  /** The first time everything is made as it is over there, whatever this iPad had smashed by itself. After that only what has gone further counts. */
  private learn({ again, o, b }: Town): void {
    const { objects, balls } = this.parts;
    if (again) {
      for (const [i, round, stage, spot] of o) { const own = objects[i]; if (own && (round > own.round || (round === own.round && stage > own.stage))) own.adopt(round, stage, spot); }
      return;
    }
    const states = new Map(o.map((s) => [s[0], s]));
    objects.forEach((object, i) => { const [, round, stage, spot] = states.get(i) ?? [i, 0, 0, 0]; object.adopt(round, stage, spot); });
    for (const [i, ...state] of b) balls[i]?.follow(...state);
    this.agreed = true;
  }

  /** Its time has come: does here what was done there. */
  private reached(peer: Peer, { p, n = 0, b = [], e = [], r, h: part }: Report): void {
    const { id, friend } = peer;
    peer.part = part;
    friend.tucked = part !== undefined && part[3] >= 0;
    this.parts.onCoins(id, n);
    const { objects, balls, trampolines, events, footfall } = this.parts, at = { x: p[0], y: p[1], z: p[2] };
    for (const [i, turn, holder, ...rest] of b) {
      const ball = balls[i];
      // Touched by two at the same moment, it goes to the one who has been here longest.
      if (ball && (turn > ball.turn || (turn === ball.turn && holder <= ball.holder))) ball.follow(turn, holder, ...rest);
    }
    for (const h of e) switch (h[0]) {
      case 'hit': { const [, i, round, stage, x, z, dirX, dirZ, source] = h; objects[i]?.followHit(round, stage, { x, z, dirX, dirZ, source: SOURCES[source] ?? 'fist' }); break; }
      case 'rebuild': objects[h[1]]?.followRebuild(h[2], h[3]); break;
      case 'swing': events.emit('swing', { ...at, kind: ATTACKS[h[1]] ?? 'punch', remote: true }); break;
      case 'slam': events.emit('slam', { ...at, y: Math.max(0, at.y), remote: true }); break;
      case 'jump': footfall('jump', at, 0, true); break;
      case 'land': if (friend.land(h[1])) footfall('land', at, h[1], true); break;
      case 'bounce': trampolines.spring(h[1], h[2]); events.emit('bounce', { x: h[1], y: 0.3, z: h[2], strength: h[3], remote: true }); break;
      case 'ball': if (balls[h[1]]?.mine === false) balls[h[1]]!.thump(h[2]); break;
      case 'coin': this.parts.takeCoin(h[1], h[2], h[3], friend.position); break;
      case 'box': {
        const [, whom, dirX, dirZ, strong] = h;
        if (whom === this.me) { this.boxed(dirX, dirZ, strong === 1); break; }
        for (const other of this.peers.values()) if (other.since === whom) {
          const hard = strong === 1, final = this.isEnough(other, hard);
          other.friend.flinch(dirX, dirZ, jolt(hard, final));
          events.emit('box', { ...other.friend.position, dirX, dirZ, strong: hard, final, remote: true });
        }
        break;
      }
      case 'rustle': this.seek.hearRustle(h[1], h[2] === 1); break;
      case 'found': this.seek.hearFound(friend.position); break;
      case 'boxed': {
        const [, drop, ...places] = h;
        this.protect(peer);
        friend.confirm();
        this.parts.coinsDropped(-peer.since, drop, at, Array.from({ length: places.length >> 1 }, (_, i) => ({ x: places[2 * i]!, z: places[2 * i + 1]! })));
        break;
      }
    }
    if (r) this.seek.hear(r, ![...this.peers.values()].some((other) => other.since < peer.since && !other.silent) && peer.since < this.me);
  }

  private ballState(ball: Ball, i: number): BallState {
    const { position: p, velocity: v } = ball;
    return [i, ball.turn, ball.holder, ...[p.x, p.y, p.z, v.x, v.y, v.z].map(short)] as unknown as BallState;
  }

  private say(message: Message): void { this.wire.send(JSON.stringify(message)); }
}
