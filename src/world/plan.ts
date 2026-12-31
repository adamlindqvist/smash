import { planBeach } from './beach';
import { planForest } from './forest';
import type { SceneryPlan } from './scenery';
import { planTown, type Placement, type Toys } from './town';

/** The whole world: the town, the forest at the end of the trail, and the beach. */
export function planWorld(): { objects: Placement[]; toys: Toys; scenery: SceneryPlan } {
  const town = planTown(), beach = planBeach(), parts = [town, planForest(), beach];
  return {
    objects: parts.flatMap((p) => p.objects),
    toys: { trampolines: [...town.toys.trampolines, ...beach.toys.trampolines], balls: [...town.toys.balls, ...beach.toys.balls], crabs: beach.toys.crabs },
    scenery: {
      paving: parts.flatMap((p) => p.scenery.paving),
      flowers: parts.flatMap((p) => p.scenery.flowers),
      covered: (x, z) => parts.some((p) => p.scenery.covered(x, z)),
    },
  };
}
