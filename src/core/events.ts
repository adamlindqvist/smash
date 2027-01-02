import type { ObjectKind } from '../destruction/types';

export interface Vec3Like { x: number; y: number; z: number }

export type AttackKind = 'punch' | 'overhead' | 'slam';
/** Buster's fists, his ground slam, his feet as he runs, the big ball, or a piece that something else threw. */
export type HitSource = 'fist' | 'slam' | 'run' | 'ball' | 'chain';

/** Set on what the friend on the other iPad does. It is seen and heard, but neither shakes nor stops this picture. */
interface Whose { remote?: boolean }

/** Everything that systems tell each other about. Effects, sound and camera only ever listen. */
export interface GameEvents {
  /** An attack begins. */
  swing: Whose & Vec3Like & { kind: AttackKind };
  /** Something was hit. `final` means that it falls apart. */
  impact: Whose & {
    point: Vec3Like; dirX: number; dirZ: number; final: boolean; source: HitSource; kind: ObjectKind;
    /** Colours for the small debris, and how big the thing is. */
    bits: readonly number[]; radius: number;
  };
  /** Somebody picked up a coin. */
  coin: Whose & Vec3Like;
  /** Hide and seek: somebody crept into something or out of it, or giggles in there. */
  rustle: Whose & Vec3Like & { giggle: boolean };
  /** Hide and seek: somebody was found, who was here. `who` follows him as he flies. */
  found: Whose & Vec3Like & { who: Vec3Like };
  /** Hide and seek: now somebody comes looking, or now it is over. */
  round: { over: boolean };
  /** That coin has leapt up over the head of whoever took it, and glitters there. */
  glitter: Vec3Like;
  /** The full piggy bank came down here, hopped, was hit, or was smashed. */
  pig: Whose & Vec3Like & { what: 'land' | 'hop' | 'hit' | 'open'; /** There was no hat in it. */ empty?: boolean };
  /** A hat rises out of the piggy bank, glitters up there, or lands on somebody's head. Or he has put on another one of his, or taken it off. `who` follows him as he runs. */
  hat: Whose & Vec3Like & { what: 'rise' | 'shine' | 'land' | 'swap' | 'off'; who: Vec3Like };
  /** Both fists into the ground. */
  slam: Whose & Vec3Like;
  /** Water, or lava, shoots up here for a while. */
  fountain: Vec3Like & { seconds: number; lava?: boolean };
  /** A dinosaur says something: one of the small ones, or the big one. */
  call: Vec3Like & { big: boolean };
  jump: Whose & Vec3Like;
  land: Whose & Vec3Like & { speed: number };
  step: Whose & Vec3Like;
  /** Somebody who stood here is lifted up by a friend. `remote` unless this player is one of the two. */
  lift: Whose & Vec3Like;
  /** This player hops down from the friend who carried him. */
  hopOff: Vec3Like;
  /** A loose piece knocked against something. */
  clack: { speed: number };
  rebuild: Vec3Like & { size: number };
  /** What was left of a tall building came down with a thump, after a storey was knocked out from under it. */
  settle: Whose & Vec3Like & { size: number };
  /** Thrown into the air by a trampoline. `strength` is 0-1. */
  bounce: Whose & Vec3Like & { strength: number };
  /** The big ball was kicked or bounced off something. */
  ball: Whose & Vec3Like & { strength: number };
  /** Something fell or stepped into the sea. `size` is 1 for the ball, less for a foot. */
  splash: Vec3Like & { size: number };
}

type Handler<T> = (event: T) => void;

export class Emitter {
  private readonly handlers: { [K in keyof GameEvents]?: Handler<GameEvents[K]>[] } = {};

  on<K extends keyof GameEvents>(name: K, handler: Handler<GameEvents[K]>): void {
    ((this.handlers[name] ??= []) as Handler<GameEvents[K]>[]).push(handler);
  }

  emit<K extends keyof GameEvents>(name: K, event: GameEvents[K]): void {
    const list = this.handlers[name] as Handler<GameEvents[K]>[] | undefined;
    if (list) for (const handler of list) handler(event);
  }
}
