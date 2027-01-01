import { create } from 'zustand';

/** How far a round of hide and seek has come. Only ever grows, until the next round. */
export const PHASE = { draw: 1, hide: 2, seek: 3, cheer: 4, over: 5 } as const;
/** `helping` is for those who came in the middle of a round. */
export const ROLE = { hiding: 0, found: 1, helping: 2, seeking: 3 } as const;

/** Hide and seek for the picture on top of the game. Players go by their `since`. */
export interface SeekView {
  phase: number;
  /** The first, second ... of the rounds that follow on one another. */
  turn: number;
  /** How many those are. */
  turns: number;
  /** Which of the zones. */
  zone: number;
  seeker: number;
  me: number;
  role: number;
  /** Everybody in town but those who have not been heard from lately, and what they do in this round. */
  players: readonly { since: number; role: number; eager: boolean }[];
  /** When the phase ends, by `performance.now()`, and how many seconds it lasts in all. */
  endsAt: number;
  seconds: number;
  /** There is something to creep into within reach, or he already sits there. */
  near: boolean;
  tucked: boolean;
}

export const NO_SEEK: SeekView = { phase: PHASE.over, turn: 0, turns: 0, zone: -1, seeker: 0, me: 0, role: ROLE.helping, players: [], endsAt: 0, seconds: 0, near: false, tucked: false };

export const useSeek = create<SeekView>(() => NO_SEEK);
