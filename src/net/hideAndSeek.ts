import { NO_SEEK, PHASE, ROLE, type SeekView } from '../config/seek';
import { tuning } from '../config/tuning';
import type { Emitter } from '../core/events';
import type { Destructible } from '../destruction/destructible';
import type { InputState } from '../input/inputState';
import type { PlayerController } from '../player/controller';
import type { Smash } from '../player/smash';
import { BESIDE, isWithin, zones, type Zone } from '../world/zones';
import type { Happening, PartState, RoundState } from './protocol';

const t = tuning.seek;
/** The leader's clock may differ by this many milliseconds before this iPad's is put right. */
const SLACK = 400;

/** Somebody else in town. */
export interface Mate { readonly since: number; readonly silent: boolean; readonly part: PartState | undefined }

export interface SeekParts {
  objects: readonly Destructible[];
  player: PlayerController;
  smash: Smash;
  events: Emitter;
  tell(h: Happening): void;
  /** Lets go of whoever this player carries, or hops off from whoever carries him. */
  letGo(): void;
  /** This player was put somewhere else. */
  onMoved(): void;
  onChange(view: SeekView): void;
}

interface Round { n: number; phase: number; seeker: number; zone: number; turn: number; turns: number }

/**
 * Hide and seek. The others hide inside cars, houses and trees, and whoever seeks finds them by smashing those. It
 * begins when everybody in town has asked for it, and then there are a few rounds in a row. Whoever leads the town also leads the round: he says whose turn it is
 * to seek, draws where, and says when it goes on. Everybody passes on what he knows, and since a round only ever goes forwards it does
 * not matter if somebody misses something or if the leader leaves. Whether somebody was found is for his own iPad to say.
 */
export class HideAndSeek {
  /** Draws a number below `count`; the tests decide for themselves. */
  pick = (count: number): number => Math.floor(Math.random() * count);

  private round: Round = { n: 0, phase: PHASE.over, seeker: 0, zone: -1, turn: 0, turns: 0 };
  private endsAt = 0;
  private me = 0;
  private mates: readonly Mate[] = [];
  private eager = false;
  private role: number = ROLE.helping;
  /** What this player sits in. */
  hideout: Destructible | null = null;
  /** Where he stood before he crept in. */
  private readonly outside = { x: 0, z: 0 };
  /** The one he would creep into. */
  private near: Destructible | null = null;
  private quietUntil = 0;
  private hintAt = Infinity;
  private shown = '';

  constructor(private readonly parts: SeekParts, private readonly clock: () => number) {}

  /** From the draw until everybody is found or the time is up. */
  get live(): boolean { return this.round.phase < PHASE.cheer; }
  get phase(): number { return this.round.phase; }
  get zone(): Zone | undefined { return zones[this.round.zone]; }
  get isTucked(): boolean { return this.hideout !== null; }
  /** He keeps his eyes shut, and should not hear where they go either. */
  get isBlind(): boolean { return this.round.phase === PHASE.hide && this.role === ROLE.seeking; }
  /** Is this player still to be found? */
  private get isWanted(): boolean { return this.round.phase === PHASE.seek && this.role === ROLE.hiding; }
  /** The same for somebody else. */
  wants(since: number): boolean { return this.round.phase === PHASE.seek && this.roleOf(this.mates.find((m) => m.since === since)) === ROLE.hiding; }

  /** What this iPad has to say about it, unless nobody has ever played. */
  get told(): { r?: RoundState; h?: PartState } {
    const { n, phase, seeker, zone, turn, turns } = this.round;
    if (!n && !this.eager) return {};
    return { r: [n, phase, seeker, zone, turn, turns, Math.max(0, Math.round(this.endsAt - this.clock()))], h: [n, this.eager ? 1 : 0, this.role, this.hideout ? this.parts.objects.indexOf(this.hideout) : -1] };
  }

  /** This player has come to a town, or left it. */
  forget(me: number): void {
    this.me = me;
    this.mates = [];
    this.eager = false;
    this.round = { n: 0, phase: PHASE.over, seeker: 0, zone: -1, turn: 0, turns: 0 };
    this.release();
  }

  /** Somebody else tells how far it has come. The leader is right when two say different things. */
  hear([n, phase, seeker, zone, turn, turns, left]: RoundState, leads: boolean): void {
    const { round } = this, now = this.clock(), ends = now + left;
    if (n < round.n || (n === round.n && phase < round.phase)) return;
    const further = n > round.n || phase > round.phase;
    if (!further && !leads) return;
    if (further || seeker !== round.seeker || zone !== round.zone) this.go({ n, phase, seeker, zone, turn, turns }, ends);
    else if (phase !== PHASE.over && Math.abs(ends - this.endsAt) > SLACK) this.endsAt = ends;
  }

  /** Once per frame, when everybody has been heard. */
  update(leads: boolean, mates: readonly Mate[]): void {
    this.mates = mates;
    const { round } = this, now = this.clock(), here = mates.filter((m) => !m.silent);
    if (this.live && !here.length) this.go({ ...round, phase: PHASE.over }, now);
    else if (leads) this.lead(here, now);
    this.show();
  }

  /** One fixed step, before anything else that listens to the buttons. */
  step(input: InputState): void {
    const { player, smash } = this.parts, { phase } = this.round, now = this.clock();
    if (input.seekPressed) {
      input.seekPressed = false;
      if (!this.live) this.eager = !this.eager && this.mates.length > 0;
    }
    smash.onlyNearest = phase === PHASE.seek;
    if (!this.live) { this.near = null; return; }
    if (phase === PHASE.draw || this.isBlind) {
      input.move.x = input.move.y = 0;
      input.jumpPressed = input.smashPressed = input.smashHeld = false;
      return;
    }
    if (this.role !== ROLE.hiding) { this.near = null; return; }

    // Nobody who hides breaks anything: his button is for creeping in, and then for giggling.
    const { smashPressed, jumpPressed } = input;
    input.smashPressed = input.smashHeld = false;
    if (this.hideout) {
      if (!this.hideout.isWhole) { this.found(); return; }
      if (jumpPressed) { input.jumpPressed = false; this.creepOut(); return; }
      if (smashPressed || now >= this.hintAt) this.giggle(now);
      return;
    }
    const near = player.isRescued ? null : this.nearest();
    if (near && near !== this.near) near.rustle(0.3); // says: try me
    this.near = near;
    if (smashPressed && near) this.creepIn(near);
  }

  /** Somebody got hold of him while he was not hidden. */
  caught(): void { if (this.isWanted && !this.hideout) this.found(); }

  /** Somebody's fist, or what flew into his hiding place, has found him. */
  private found(): void {
    const { player, smash, events, tell } = this.parts, { height, time, turns } = t.leap, to = this.hideout ? this.outside : player.position;
    this.role = ROLE.found;
    this.near = this.hideout = null;
    smash.cancel();
    player.leapOut(to, height, time);
    player.twirl(turns, time);
    tell(['found']);
    events.emit('found', { ...player.position, who: player.position });
  }

  /** Somebody else was found, here. */
  hearFound(at: { x: number; y: number; z: number }): void {
    this.parts.events.emit('found', { ...at, who: at, remote: true });
    if (this.role === ROLE.seeking) this.award(t.foundCoins);
  }

  /** Somebody else creeps in or out, or giggles. */
  hearRustle(index: number, giggle: boolean): void {
    const object = this.parts.objects[index];
    if (!object || this.isBlind) return;
    if (object.isWhole) object.rustle(giggle ? 1 : 0.5);
    this.parts.events.emit('rustle', { x: object.spot.x, y: 0, z: object.spot.z, giggle, remote: true });
  }

  private roleOf(mate: Mate | undefined): number {
    if (!mate) return ROLE.helping;
    if (mate.since === this.round.seeker) return ROLE.seeking;
    return mate.part?.[0] === this.round.n ? mate.part[2] : ROLE.hiding; // he has not said yet
  }

  private lead(here: readonly Mate[], now: number): void {
    const { round } = this, due = now >= this.endsAt, on = (phase: number, seconds: number) => this.go({ ...round, phase }, now + seconds * 1000);
    if (this.live && round.seeker !== this.me && !here.some((m) => m.since === round.seeker)) { this.next(here, now); return; }
    switch (round.phase) {
      case PHASE.over: {
        if (!this.eager || !here.length || !here.every(({ part }) => part?.[0] === round.n && part[1] === 1)) return;
        // As near to the usual number as it gets when everybody is to seek equally often.
        const players = here.length + 1;
        this.draw(1, players * Math.max(1, Math.round(t.rounds / players)), here, now);
        return;
      }
      // Once more, for what flying pieces have broken since.
      case PHASE.draw: if (due) { on(PHASE.hide, t.hideTime); this.mend(); } return;
      case PHASE.hide: if (due) on(PHASE.seek, t.seekTime); return;
      case PHASE.seek: if (due || (this.role !== ROLE.hiding && here.every((m) => this.roleOf(m) !== ROLE.hiding))) on(PHASE.cheer, t.cheerTime); return;
      case PHASE.cheer: if (due) this.next(here, now);
    }
  }

  /** On to the next round, if there are any left. */
  private next(here: readonly Mate[], now: number): void {
    const { turn, turns } = this.round;
    if (turn < turns && here.length) this.draw(turn + 1, turns, here, now);
    else this.go({ ...this.round, phase: PHASE.over }, now);
  }

  /** They take turns to seek, in the order in which they came to town. Where is drawn, but not in the same place twice in a row. */
  private draw(turn: number, turns: number, here: readonly Mate[], now: number): void {
    const { n, zone, seeker } = this.round, all = [this.me, ...here.map((m) => m.since)].sort((a, b) => a - b), others = zones.map((_, i) => i).filter((i) => i !== zone);
    this.go({ n: n + 1, phase: PHASE.draw, seeker: all.find((since) => since > seeker) ?? all[0]!, zone: others[this.pick(others.length)]!, turn, turns }, now + t.drawTime * 1000);
    this.mend();
  }

  /** Makes the whole zone whole again, so that there is as much as possible to hide in. */
  private mend(): void {
    const starts = [0, 1, 2, 3, 4].map((i) => this.place(i));
    for (const object of this.parts.objects) if (isWithin(this.zone!, object.spot)) object.mend(starts);
  }

  /** The round goes on, or another one begins. */
  private go(next: Round, endsAt: number): void {
    const before = this.round, another = next.n !== before.n || next.seeker !== before.seeker || next.zone !== before.zone;
    this.round = next;
    this.endsAt = endsAt;
    if (another) this.eager = false;
    if (this.live) {
      if (another) this.gather();
      if (next.phase === PHASE.seek && !(before.phase === PHASE.seek && !another)) {
        this.hintAt = this.clock() + t.hintAfter * 1000;
        this.parts.events.emit('round', { over: false });
      }
      return;
    }
    if (another) this.role = ROLE.helping;
    if (next.phase === PHASE.cheer && !another) {
      if (before.phase === PHASE.seek && this.role === ROLE.hiding) this.award(t.unfoundCoins);
      this.parts.events.emit('round', { over: true });
    }
    this.release();
  }

  /** Everybody to the place where it begins. */
  private gather(): void {
    const { player, smash, letGo, onMoved } = this.parts, { seeker, phase } = this.round, zone = this.zone!;
    this.role = seeker === this.me ? ROLE.seeking : phase <= PHASE.hide ? ROLE.hiding : ROLE.helping;
    this.hideout = this.near = null;
    letGo();
    smash.cancel();
    const { x, z } = this.place([...this.mates.map((m) => m.since)].filter((since) => since < this.me).length);
    player.fence = zone.area;
    player.placeNear(x, z);
    onMoved();
  }

  private place(i: number): { x: number; z: number } {
    const [x, z] = this.zone!.start, [dx, dz] = i ? BESIDE[(i - 1) % BESIDE.length]! : [0, 0];
    return { x: x + dx, z: z + dz };
  }

  /** Free to go wherever he likes. */
  private release(): void {
    this.creepOut(true);
    this.near = null;
    this.parts.player.fence = null;
  }

  private nearest(): Destructible | null {
    const { objects, player } = this.parts, { x, z } = player.position, zone = this.zone!;
    let best: Destructible | null = null, least: number = t.reach;
    for (const object of objects) {
      if (!object.isWhole || !zone.hideouts.has(object.def.kind) || !isWithin(zone, object.spot)) continue;
      const { distance } = object.nearestPoint(x, z);
      if (distance < least) { least = distance; best = object; }
    }
    return best;
  }

  private creepIn(object: Destructible): void {
    const { player, smash } = this.parts;
    Object.assign(this.outside, { x: player.position.x, z: player.position.z });
    this.hideout = object;
    this.quietUntil = this.clock() + t.giggleGap * 1000;
    smash.cancel();
    player.tuckIn(object.spot.x, object.spot.z);
    this.rustle(object, false);
  }

  private creepOut(quietly = false): void {
    const { hideout } = this;
    if (!hideout) return;
    this.hideout = null;
    this.parts.player.leapOut(this.outside);
    if (!quietly) this.rustle(hideout, false);
  }

  private giggle(now: number): void {
    if (now >= this.hintAt) this.hintAt = now + t.hintEvery * 1000;
    if (now < this.quietUntil) return;
    this.quietUntil = now + t.giggleGap * 1000;
    this.rustle(this.hideout!, true);
  }

  private rustle(object: Destructible, giggle: boolean): void {
    const { objects, events, tell } = this.parts;
    object.rustle(giggle ? 1 : 0.5);
    tell(['rustle', objects.indexOf(object), giggle ? 1 : 0]);
    events.emit('rustle', { x: object.spot.x, y: 0, z: object.spot.z, giggle });
  }

  /** The purse listens to the same event as when a coin is picked up. */
  private award(coins: number): void {
    const { player: { position: at }, events } = this.parts;
    for (let i = 0; i < coins; i++) events.emit('coin', { ...at });
    events.emit('glitter', { x: at.x, y: at.y + 2.9, z: at.z });
  }

  private show(): void {
    const { round, me, role, eager, endsAt } = this, { phase } = round;
    const seconds = phase === PHASE.draw ? t.drawTime : phase === PHASE.hide ? t.hideTime : phase === PHASE.seek ? t.seekTime : t.cheerTime;
    const here = this.mates.filter((m) => !m.silent), players = [{ since: me, role, eager }, ...here.map((m) => ({ since: m.since, role: this.roleOf(m), eager: m.part?.[0] === round.n && m.part[1] === 1 }))];
    const view: SeekView = me ? { phase, turn: round.turn, turns: round.turns, zone: round.zone, seeker: round.seeker, me, role, players: players.sort((a, b) => a.since - b.since), endsAt, seconds, near: this.near !== null || this.isTucked, tucked: this.isTucked } : NO_SEEK;
    const text = JSON.stringify(view);
    if (text === this.shown) return;
    this.shown = text;
    this.parts.onChange(view);
  }
}
