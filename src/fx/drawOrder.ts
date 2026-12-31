/**
 * The comic flash ignores depth, so order decides what covers it: the world, then the flash, then Buster
 * and his fist, and last the small stuff flying around. Were that drawn earlier, the flash would show
 * through wherever a piece passes in front of his arm. A Buster who is being boxed is part of the world for that
 * moment: the flash belongs on him.
 */
export const DRAW_ORDER = { boxed: 0.5, burst: 1, buster: 2, bits: 3 };
