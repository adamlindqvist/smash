import { palette as c } from '../config/palette';

/** The colours that differ from one Buster to the next. */
export interface Look { skin: number; hair: number; hairDark: number; shorts: number; shortsLight: number }

const orange = { shorts: c.shorts, shortsLight: c.shortsLight }, blue = { shorts: 0x2468c8, shortsLight: 0x3a82e4 };

/** What a child can choose between. Far enough apart to tell two players from each other at a glance. */
export const looks = {
  green: { skin: c.skin, hair: c.hair, hairDark: c.hairDark, ...orange },
  blue: { skin: 0x2f8fe8, hair: 0x1f3f9c, hairDark: 0x1a3585, ...orange },
  red: { skin: 0xe2382c, hair: 0x6e1420, hairDark: 0x5c101b, ...blue },
  purple: { skin: 0x9355dc, hair: 0x46218a, hairDark: 0x3a1b74, ...orange },
  yellow: { skin: 0xffc916, hair: 0xa8500f, hairDark: 0x8f430c, ...blue },
  pink: { skin: 0xf77fbe, hair: 0xa02a78, hairDark: 0x872265, ...blue },
} as const satisfies Record<string, Look>;

export type LookName = keyof typeof looks;
export const LOOK_NAMES = Object.keys(looks) as LookName[];
export const isLookName = (name: unknown): name is LookName => typeof name === 'string' && Object.hasOwn(looks, name);
