export type QualityName = 'minimal' | 'lower' | 'low' | 'medium' | 'high';

/** How a device plays: how much is drawn in every frame, and whether it draws only 30 of them per second. */
export interface Pace { quality: QualityName; half: boolean }

export interface Quality {
  /** Upper bound for device pixel ratio. The single biggest lever on iPad. */
  maxDpr: number;
  shadowMapSize: number;
  /** The clearcoat layer gives the wet-plastic highlight but costs fill rate. */
  clearcoat: boolean;
  /** Plainer studs on the ground, in fewer and larger chunks. */
  plainStuds: boolean;
  /** How many loose pieces there may be at once. In the middle of wild play they are what costs the processor most. */
  loosePieces: number;
}

export const qualityLevels: Record<QualityName, Quality> = {
  minimal: { maxDpr: 0.8, shadowMapSize: 1152, clearcoat: false, plainStuds: true, loosePieces: 24 },
  lower: { maxDpr: 1, shadowMapSize: 1792, clearcoat: false, plainStuds: false, loosePieces: Infinity },
  low: { maxDpr: 1.15, shadowMapSize: 2048, clearcoat: false, plainStuds: false, loosePieces: Infinity },
  medium: { maxDpr: 1.5, shadowMapSize: 2816, clearcoat: true, plainStuds: false, loosePieces: Infinity },
  high: { maxDpr: 2, shadowMapSize: 3584, clearcoat: true, plainStuds: false, loosePieces: Infinity },
};

export const isQualityName = (name: unknown): name is QualityName => typeof name === 'string' && Object.hasOwn(qualityLevels, name);

/**
 * Where to start. Web pages are not told which iPad they run on, but the ones with the smaller screens are also the older
 * ones. Starting low there spares them the first slow seconds. An iPad Pro 10.5" from 2017 only keeps up on the lowest level.
 * Computers start at the top: how much a device has to spare cannot be measured, since every frame waits for the screen, but too
 * little is noticed within seconds.
 */
export function startQuality(screen: { width: number; height: number }, touch: boolean): QualityName {
  const short = Math.min(screen.width, screen.height), long = Math.max(screen.width, screen.height);
  if (!touch) return 'high';
  if (short < 700 || long > 1112) return 'medium';
  return short === 810 ? 'low' : 'minimal'; // the 10.2" ones came later than the rest
}

/** Per-frame ceilings, shadow pass included. The town needs more draw calls than the single car did. */
export const budget = { drawCalls: 300, triangles: 450_000, busterTriangles: 25_000, carTriangles: 12_000, houseTriangles: 15_000 };
