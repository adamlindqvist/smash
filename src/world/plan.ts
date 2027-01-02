import { planBeach } from './beach';
import { planCity } from './city';
import { planDino } from './dino';
import { planForest } from './forest';
import type { SceneryPlan } from './scenery';
import { planTown, type Placement, type Toys } from './town';

/** The whole world: the town, the forest at the end of the trail, the beach, the city and the land of the dinosaurs. */
export function planWorld(): { objects: Placement[]; toys: Toys; scenery: SceneryPlan } {
  const town = planTown(), beach = planBeach(), city = planCity(), dino = planDino(), parts = [town, planForest(), beach, city, dino], toys = [town.toys, beach.toys, city.toys, dino.toys];
  return {
    objects: parts.flatMap((p) => p.objects),
    toys: { trampolines: toys.flatMap((t) => t.trampolines), balls: toys.flatMap((t) => t.balls), crabs: toys.flatMap((t) => t.crabs), dinos: toys.flatMap((t) => t.dinos ?? []) },
    scenery: {
      paving: parts.flatMap((p) => p.scenery.paving),
      flowers: parts.flatMap((p) => p.scenery.flowers),
      bases: parts.flatMap((p) => p.scenery.bases ?? []),
      bare: parts.flatMap((p) => p.scenery.bare ?? []),
      covered: (x, z) => parts.some((p) => p.scenery.covered(x, z)),
    },
  };
}
