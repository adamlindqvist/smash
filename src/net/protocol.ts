import type { AttackKind, HitSource } from '../core/events';
import type { Placement, Toys } from '../world/town';

/** Raise this when the messages below change. */
const VERSION = 8;

export const ATTACKS = ['punch', 'overhead', 'slam'] as const satisfies readonly AttackKind[];
export const SOURCES = ['fist', 'slam', 'run', 'ball', 'chain'] as const satisfies readonly HitSource[];

/** x, y, z, heading, velocity x, y, z, and whether he stands on the ground (1 or 0). */
export type Body = [number, number, number, number, number, number, number, number];
/** kind, side, serial, time, and when it landed (-1 until then). */
export type Blow = [number, number, number, number, number];
/** Which ball, how many times it has changed hands, whose it is (his `since`), position and velocity. */
export type BallState = [number, number, number, number, number, number, number, number, number];
/** Which object, how often it has been rebuilt, how many stages are gone, and at which of its places it stands. */
export type ObjectState = [number, number, number, number];

export type Happening =
  | ['hit', object: number, round: number, stage: number, x: number, z: number, dirX: number, dirZ: number, source: number]
  | ['rebuild', object: number, round: number, spot: number]
  | ['swing', kind: number] | ['slam'] | ['jump'] | ['land', speed: number]
  | ['bounce', x: number, z: number, strength: number]
  | ['ball', ball: number, strength: number]
  /** One of the coins that came out of an object in that round was picked up. */
  | ['coin', object: number, round: number, coin: number]
  /** I lift somebody (his `since`), or want to put him down again. It is for him to say that he is carried, see `u`. */
  | ['lift', whom: number] | ['putDown', whom: number]
  /** Hide and seek: I crept into this object or out of it (0), or giggle in there so that it shakes (1). */
  | ['rustle', object: number, giggle: number]
  /** I saw somebody (his `since`) who was not hidden, and got hold of him. */
  | ['catch', whom: number]
  /** I hid, and was found. */
  | ['found']
  /** I smashed my piggy bank here, and got this hat (its number counted from 1, or 0 for none). */
  | ['gift', x: number, z: number, hat: number];

/** Hide and seek as I know it: how many rounds there have been, how far this one has come, who seeks (his `since`), in which zone, which one it is of how many that follow on one another, and milliseconds left of the phase. */
export type RoundState = [n: number, phase: number, seeker: number, zone: number, turn: number, turns: number, left: number];
/** My part in it: the latest round I know of, whether I want to play another (1 or 0), my role, and which object I am in (-1 for none). */
export type PartState = [n: number, eager: number, role: number, inside: number];

/** Where my big piggy bank stands, and how many blows it has taken. */
export type PigState = [x: number, z: number, hits: number];

export type Message =
  /** How things are with me, `c` milliseconds on my clock, how many coins I have if any, who carries me (his `since`) if anybody, which hat I wear (its number counted from 1), my piggy bank if it is out, and what has happened since last time. */
  | { t: 's'; c: number; p: Body; n?: number; u?: number; w?: number; g?: PigState; a?: Blow; b?: BallState[]; e?: Happening[]; r?: RoundState; h?: PartState }
  /** The whole town, for the one who just came. The second time, a moment later, only what he has missed counts. */
  | { t: 'w'; to: string; again: number; o: ObjectState[]; b: BallState[] };

/** Three decimals are a millimetre at this scale. */
export const short = (v: number) => Math.round(v * 1000) / 1000;

const sound = (v: unknown): boolean => (typeof v === 'number' ? Number.isFinite(v) : typeof v === 'string' || (Array.isArray(v) && v.every(sound)));
const lists = (v: unknown, length: number) => v === undefined || (Array.isArray(v) && v.every((x) => Array.isArray(x) && x.length === length));

/** Null for anything that is not a complete message. */
export function read(text: string): Message | null {
  let m: Message;
  try { m = JSON.parse(text); } catch { return null; }
  if (!m || typeof m !== 'object' || !Object.values(m).every(sound)) return null;
  if (m.t === 'w') return Array.isArray(m.o) && lists(m.o, 4) && Array.isArray(m.b) && lists(m.b, 9) ? m : null;
  if (m.t !== 's' || typeof m.c !== 'number' || !lists([m.p], 8) || !['undefined', 'number'].includes(typeof m.n) || !['undefined', 'number'].includes(typeof m.u) || !['undefined', 'number'].includes(typeof m.w) || !lists(m.g && [m.g], 3) || !lists(m.b, 9)) return null;
  if (!lists(m.r && [m.r], 7) || !lists(m.h && [m.h], 4)) return null;
  return (m.a === undefined || m.a.length === 5) && (m.e === undefined || (Array.isArray(m.e) && m.e.every(Array.isArray))) ? m : null;
}

/**
 * iPads can only share a town if it is the same town. After an update one of them may still show the old
 * one, so each says which it has.
 */
export function describeWorld(placements: readonly Placement[], toys: Toys): string {
  let hash = 2166136261;
  const add = (v: string | number) => {
    // Browsers may disagree about the last decimals of a sine.
    const text = typeof v === 'number' ? Math.floor(v * 100 + 0.3137) : v;
    for (const ch of `${text};`) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619);
  };
  for (const { def, spots } of placements) { add(def.kind); add(def.stages.length); for (const s of spots) { add(s.x); add(s.z); add(s.yaw); } }
  for (const { x, z } of [...toys.balls, ...toys.trampolines]) { add(x); add(z); }
  return `${VERSION}-${(hash >>> 0).toString(16)}`;
}
