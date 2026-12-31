import type { ObjectKind } from '../destruction/types';

export interface Vec3Like { x: number; y: number; z: number }

export type AttackKind = 'punch' | 'overhead' | 'slam';
/** Buster's fists, his ground slam, his feet as he runs, the big ball, or a piece that something else threw. */
export type HitSource = 'fist' | 'slam' | 'run' | 'ball' | 'chain';

/** Everything that systems tell each other about. Effects, sound and camera only ever listen. */
export interface GameEvents {
  /** An attack begins. */
  swing: { kind: AttackKind };
  /** Something was hit. `final` means that it falls apart. */
  impact: {
    point: Vec3Like; dirX: number; dirZ: number; final: boolean; source: HitSource; kind: ObjectKind;
    /** Colours for the small debris, and how big the thing is. */
    bits: readonly number[]; radius: number;
  };
  /** Both fists into the ground. */
  slam: Vec3Like;
  /** Water shoots up here for a while. */
  fountain: Vec3Like & { seconds: number };
  jump: Vec3Like;
  land: Vec3Like & { speed: number };
  step: Vec3Like;
  /** A loose piece knocked against something. */
  clack: { speed: number };
  rebuild: Vec3Like & { size: number };
  /** Thrown into the air by a trampoline. `strength` is 0-1. */
  bounce: Vec3Like & { strength: number };
  /** The big ball was kicked or bounced off something. */
  ball: Vec3Like & { strength: number };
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
