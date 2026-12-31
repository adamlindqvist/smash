import type { LookName } from '../character/looks';

/** What the relay and the game tell each other. Everything else goes straight through to the others, with the sender's id and a | in front. */

/** Somebody in the room. Without a look he is still choosing one and does not take part. */
export interface Member { id: string; look: LookName | null; since: number; world: string }

/** Sent whenever somebody comes, goes or begins to play. The one with the lowest `since` has played longest, and his town counts. */
export interface Roster { t: 'roster'; members: Member[] }

export interface Play { t: 'play'; look: LookName; world: string }

/** How many can play together. */
export const PLACES = 5;
export const FULL = 4001, REPLACED = 4002;
