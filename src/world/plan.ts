import { planBeach } from './beach';
import { planCity } from './city';
import { planForest } from './forest';
import type { SceneryPlan } from './scenery';
import { planTown, type Placement, type Toys } from './town';

/** The whole world: the town, the forest at the end of the trail, the beach and the city. */
export function planWorld(): { objects: Placement[]; toys: Toys; scenery: SceneryPlan } {
  const town = planTown(), beach = planBeach(), city = planCity(), parts = [town, planForest(), beach, city], toys = [town.toys, beach.toys, city.toys];
  return {
    objects: parts.flatMap((p) => p.objects),
    toys: { trampolines: toys.flatMap((t) => t.trampolines), balls: toys.flatMap((t) => t.balls), crabs: toys.flatMap((t) => t.crabs) },
    scenery: {
      paving: parts.flatMap((p) => p.scenery.paving),
      flowers: parts.flatMap((p) => p.scenery.flowers),
      bases: parts.flatMap((p) => p.scenery.bases ?? []),
      covered: (x, z) => parts.some((p) => p.scenery.covered(x, z)),
    },
  };
}
