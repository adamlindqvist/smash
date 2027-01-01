/**
 * The comic flash ignores depth, so order decides what covers it: the world, then the flash, then Buster
 * and his fist, and last the small stuff flying around. Were that drawn earlier, the flash would show
 * through wherever a piece passes in front of his arm.
 */
export const DRAW_ORDER = { burst: 1, buster: 2, bits: 3 };
