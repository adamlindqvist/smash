const deg = Math.PI / 180;

interface CameraView { pitch: number; yaw: number; fov: number; distance: number }

const views = {
  /** Recovered from the perspective lines of reference/0-malbild.png. */
  normal: { pitch: 35, yaw: -26.5, fov: 40, distance: 10.8 },
  /** On trial: more from above and farther away, so that more of the town is seen around him. */
  high: { pitch: 43, yaw: -26.5, fov: 36, distance: 17 },
  /** On trial: estimated from a picture of a slam on a round square, where he is smaller and the town is seen all around. */
  wide: { pitch: 38, yaw: -26.5, fov: 36, distance: 19.5 },
} satisfies Record<string, CameraView>;

/**
 * For trying out angles: ?camera=high or ?camera=wide, or ?camera=43,17 for the degrees down and the distance, and after
 * those, if wanted, the degrees sideways and the field of view. Everything that depends on the angle is worked out when the game starts.
 */
export function pickView(wanted: string | null): CameraView {
  const view = wanted && Object.hasOwn(views, wanted) ? views[wanted as keyof typeof views] : views.normal;
  const given = (wanted ?? '').split(',').map((v) => (v.trim() === '' ? NaN : Number(v)));
  const number = (i: number, or: number, min: number, max: number) => (Number.isFinite(given[i]) ? Math.min(Math.max(given[i]!, min), max) : or);
  return {
    pitch: number(0, view.pitch, 25, 70) * deg,
    distance: number(1, view.distance, 6, 30),
    yaw: number(2, view.yaw, -60, 60) * deg,
    fov: number(3, view.fov, 20, 60),
  };
}

export const cameraView = pickView(new URLSearchParams(globalThis.location?.search ?? '').get('camera'));
