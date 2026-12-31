import { tuning } from '../config/tuning';
import { groundHeight } from '../world/layout';
import type { Destructible } from './destructible';
import type { FragmentPool } from './fragments';

const STEP = tuning.physics.step, t = tuning.chain;

/** Lets fast pieces break whatever they fly into, for a limited number of generations. */
export class ChainReactions {
  private pause = 0;

  constructor(private readonly objects: readonly Destructible[], private readonly fragments: FragmentPool) {}

  step(): void {
    this.pause -= STEP;
    if (this.pause > 0) return;
    this.fragments.forEachDangerous(2.4, t.maxGeneration, (piece) => {
      if (this.pause > 0) return;
      for (const object of this.objects) {
        const { spot, def, radius, height } = object, dx = piece.x - spot.x, dz = piece.z - spot.z;
        if (Math.abs(dx) > radius + 0.4 || Math.abs(dz) > radius + 0.4 || piece.owner === object || !object.canBeHit) continue;
        if (piece.speed < def.toughness || piece.y > groundHeight(spot.x, spot.z) + height + 0.2) continue;
        const p = object.nearestPoint(piece.x, piece.z), flat = Math.hypot(piece.vx, piece.vz);
        if (p.distance > 0.35 || flat < 0.5) continue;
        // Only what flies towards it counts, not what is on its way past.
        if (-dx * piece.vx - dz * piece.vz < 0) continue;
        if (!object.hit({ x: p.x, z: p.z, dirX: piece.vx / flat, dirZ: piece.vz / flat, power: 1, source: 'chain', generation: piece.generation })) continue;
        piece.spend();
        this.pause = t.minInterval;
        return;
      }
    });
  }
}
