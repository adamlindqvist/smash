import { planForest } from './forest';
import type { SceneryPlan } from './scenery';
import { planTown, type Placement } from './town';

/** The whole world: the town, and the forest at the end of the trail. */
export function planWorld(): { objects: Placement[]; scenery: SceneryPlan } {
  const town = planTown(), forest = planForest();
  return {
    objects: [...town.objects, ...forest.objects],
    scenery: {
      paving: [...town.scenery.paving, ...forest.scenery.paving],
      flowers: [...town.scenery.flowers, ...forest.scenery.flowers],
      covered: (x, z) => town.scenery.covered(x, z) || forest.scenery.covered(x, z),
    },
  };
}
