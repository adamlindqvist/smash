export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Eases towards a target at the same pace whatever the frame rate. */
export const damp = (from: number, to: number, rate: number, dt: number) => to + (from - to) * Math.exp(-rate * dt);

/** Shortest signed difference between two angles. */
export const angleDelta = (from: number, to: number) => {
  const d = (to - from) % (Math.PI * 2);
  return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d;
};

export const dampAngle = (from: number, to: number, rate: number, dt: number) =>
  from + angleDelta(from, to) * (1 - Math.exp(-rate * dt));
