import type { Emitter, Vec3Like } from '../core/events';
import type { DestructionContext, Destructible } from '../destruction/destructible';
import type { PlayerController } from '../player/controller';
import type { Friend } from '../player/friend';
import type { Smash } from '../player/smash';
import type { Ball } from '../toys/ball';
import type { Trampolines } from '../toys/trampoline';
import { chooseTarget } from '../player/targeting';
import { HAT_NAMES, type HatName } from '../config/savings';
import type { SeekView } from '../config/seek';
import { HideAndSeek, type Mate } from './hideAndSeek';
import { Lifting, type Liftable } from './lifting';
import { Playout } from './playout';
import { ATTACKS, read, short, SOURCES, type BallState, type Blow, type Body, type Happening, type Message, type ObjectState, type PartState, type PigState } from './protocol';
import type { Member } from './roster';

/** Milliseconds between reports: while something happens, and when all is still. The free plan of the relay is counted in messages. */
const SEND_EVERY = 66, STILL_EVERY = 1000;
/** Without a word for this long somebody is taken to be gone, until he is heard from again. */
const SILENT_MS = 4000;
/** A newcomer is told once more what the town looks like, in case something was on its way to the host the first time. */
const AGAIN_MS = 1500;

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
  /** The hat this player wears, and his big piggy bank if it is out. */
  belongings(): { hat: HatName | null; pig: PigState | undefined };
  /** Told now and then how many somebody else has. */
  onCoins(id: string, coins: number): void;
  /** Somebody else picked up a coin that lies here as well. */
  takeCoin(object: number, round: number, n: number, by: Vec3Like): void;
  /** Called when this player joins a town where there already are `others`. */
  onJoined(others: number): void;
  /** Hide and seek has put this player somewhere else. */
  onMoved(): void;
  /** Something about hide and seek has changed. */
  onSeek(view: SeekView): void;
}

interface Peer extends Liftable { id: string; playout: Playout<Report>; heardAt: number; silent: boolean; tellAgainAt: number; /** What he does in hide and seek. */ part: PartState | undefined }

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
  readonly lifting: Lifting<Peer>;
  readonly seek: HideAndSeek;

  constructor(private readonly wire: Wire, private readonly world: string, private readonly parts: CoopParts, clock = () => performance.now()) {
    const { context, objects, balls, events } = parts;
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
    const { player, smash, onMoved, onSeek: onChange } = parts, sturdy = [...objects.filter((o) => !o.isFragile), ...balls];
    this.lifting = new Lifting<Peer>({
      player, smash, events, tell: (h) => this.tell(h),
      blocked(distance) { const aim = chooseTarget(sturdy, player.position.x, player.position.z, player.heading); return aim !== null && aim.distance < distance; },
      use: (whom) => (!this.seek.live ? 'lift' : this.seek.wants(whom) ? 'find' : null),
    });
    this.seek = new HideAndSeek({ objects, player, smash, events, onMoved, onChange, tell: (h) => this.tell(h), letGo: () => this.lifting.stop() }, clock);
    wire.onMessage = (from, text) => this.hear(from, text, clock());
  }

  jumped(): void { this.tell(['jump']); }
  tookCoin(object: number, round: number, n: number): void { this.tell(['coin', object, round, n]); }
  /** This player smashed his piggy bank. */
  opened(hat: HatName | null, { x, z }: { x: number; z: number }): void { this.tell(['gift', short(x), short(z), hat ? HAT_NAMES.indexOf(hat) + 1 : 0]); }
  landed(speed: number): void { this.tell(['land', short(speed)]); }

  /** Somebody else is in the same town. */
  get together(): boolean { return this.peers.size > 0; }
  /** Decides what is rebuilt and when. Alone, that is always this iPad. */
  get leads(): boolean { for (const p of this.peers.values()) if (p.since < this.me && !p.silent) return false; return true; }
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
      if (peer.silent) peer.friend.leave();
      else if (shown) peer.friend.show(shown.a, shown.b, shown.k, (shown.b.c - shown.a.c) / 1000, shown.beyond);
    }
    const peers = [...this.peers.values()];
    this.seek.update(this.leads && this.agreed, peers.map(({ since, silent, part }): Mate => ({ since, silent, part })));
    this.all = peers.map((p) => p.friend).filter((f) => f.here);
    this.present = this.all.filter((f) => !f.tucked);
    this.lifting.update(peers, this.me, now);
  }

  /** Once per frame, after the world has moved. */
  report(now: number): void {
    const since = now - this.sentAt;
    if (!this.together || since < SEND_EVERY || !this.agreed) return;
    const { player, smash, balls } = this.parts, coins = this.parts.coins(), up = this.lifting.carriedBy, { position: p, velocity: v } = player, { attack } = smash;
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
    const { hat, pig } = this.parts.belongings(), w = hat ? HAT_NAMES.indexOf(hat) + 1 : 0;
    const { r, h } = this.seek.told, current = JSON.stringify([body, blow, coins, up, w, pig, r?.slice(0, 6), h]);
    if (current === this.last && !moved.length && !this.happened.length && !still) return;
    this.last = current;
    this.sentAt = now;
    this.say({ t: 's', c: Math.round(now), p: body, ...(coins && { n: coins }), ...(up && { u: up }), ...(w && { w }), ...(pig && { g: pig }), ...(blow && { a: blow }), ...(moved.length && { b: moved }), ...(r && { r }), ...(h && { h }), ...(this.happened.length && { e: this.happened }) });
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
      this.peers.set(name, { id: name, since, friend, playout: new Playout(), heardAt: now, silent: false, tellAgainAt: Infinity, carriedBy: 0, restUntil: -Infinity, part: undefined });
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
  private reached(peer: Peer, { p, n = 0, u = 0, w = 0, g, b = [], e = [], r, h: part }: Report): void {
    const { id, friend } = peer;
    peer.carriedBy = u;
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
      case 'land': friend.land(h[1]); footfall('land', at, h[1], true); break;
      case 'bounce': trampolines.spring(h[1], h[2]); events.emit('bounce', { x: h[1], y: 0.3, z: h[2], strength: h[3], remote: true }); break;
      case 'ball': if (balls[h[1]]?.mine === false) balls[h[1]]!.thump(h[2]); break;
      case 'coin': this.parts.takeCoin(h[1], h[2], h[3], friend.position); break;
      case 'lift': this.lifting.lifted(peer, h[1]); break;
      case 'putDown': this.lifting.putDown(peer, h[1]); break;
      case 'rustle': this.seek.hearRustle(h[1], h[2] === 1); break;
      case 'catch': if (h[1] === this.me) this.seek.caught(); break;
      case 'found': this.seek.hearFound(friend.position); break;
      case 'gift': friend.opened(HAT_NAMES[h[3] - 1] ?? null, h[1], h[2]); break;
    }
    friend.has(HAT_NAMES[w - 1] ?? null, g);
    if (r) this.seek.hear(r, ![...this.peers.values()].some((other) => other.since < peer.since && !other.silent) && peer.since < this.me);
  }

  private ballState(ball: Ball, i: number): BallState {
    const { position: p, velocity: v } = ball;
    return [i, ball.turn, ball.holder, ...[p.x, p.y, p.z, v.x, v.y, v.z].map(short)] as unknown as BallState;
  }

  private say(message: Message): void { this.wire.send(JSON.stringify(message)); }
}
