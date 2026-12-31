export type QualityName = 'minimal' | 'low' | 'medium' | 'high';

export interface Quality {
  /** Upper bound for device pixel ratio. The single biggest lever on iPad. */
  maxDpr: number;
  shadowMapSize: number;
  /** The clearcoat layer gives the wet-plastic highlight but costs fill rate. */
  clearcoat: boolean;
}

export const qualityLevels: Record<QualityName, Quality> = {
  minimal: { maxDpr: 0.8, shadowMapSize: 1536, clearcoat: false },
  low: { maxDpr: 1.15, shadowMapSize: 2048, clearcoat: false },
  medium: { maxDpr: 1.5, shadowMapSize: 2816, clearcoat: true },
  high: { maxDpr: 2, shadowMapSize: 3584, clearcoat: true },
};

export const defaultQuality: QualityName = 'medium';

/** Per-frame ceilings, shadow pass included. The town needs more draw calls than the single car did. */
export const budget = { drawCalls: 300, triangles: 450_000, busterTriangles: 25_000, carTriangles: 12_000, houseTriangles: 15_000 };
