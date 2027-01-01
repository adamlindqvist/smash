export type QualityName = 'minimal' | 'lower' | 'low' | 'medium' | 'high';

/** How a device plays: how much is drawn in every frame, and whether it draws only 30 of them per second. */
export interface Pace { quality: QualityName; half: boolean }

export interface Quality {
  /** Upper bound for device pixel ratio. The single biggest lever on iPad. */
  maxDpr: number;
  shadowMapSize: number;
  /** The clearcoat layer gives the wet-plastic highlight but costs fill rate. */
  clearcoat: boolean;
}

export const qualityLevels: Record<QualityName, Quality> = {
  minimal: { maxDpr: 0.8, shadowMapSize: 1536, clearcoat: false },
  lower: { maxDpr: 1, shadowMapSize: 1792, clearcoat: false },
  low: { maxDpr: 1.15, shadowMapSize: 2048, clearcoat: false },
  medium: { maxDpr: 1.5, shadowMapSize: 2816, clearcoat: true },
  high: { maxDpr: 2, shadowMapSize: 3584, clearcoat: true },
};

export const isQualityName = (name: unknown): name is QualityName => typeof name === 'string' && Object.hasOwn(qualityLevels, name);

/**
 * Where to start. Web pages are not told which iPad they run on, but the ones with the smaller screens, up to the
 * iPad Pro 10.5" from 2017, are also the older ones. Starting low there spares them the first slow seconds.
 */
export function startQuality(screen: { width: number; height: number }, touch: boolean): QualityName {
  const short = Math.min(screen.width, screen.height), long = Math.max(screen.width, screen.height);
  return touch && short >= 700 && long <= 1112 ? 'low' : 'medium';
}

/** Per-frame ceilings, shadow pass included. The town needs more draw calls than the single car did. */
export const budget = { drawCalls: 300, triangles: 450_000, busterTriangles: 25_000, carTriangles: 12_000, houseTriangles: 15_000 };
