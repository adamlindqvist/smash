import * as THREE from 'three';
import { tuning } from '../src/config/tuning';
import { Emitter, type GameEvents } from '../src/core/events';
import { Destructible, type DestructionContext } from '../src/destruction/destructible';
import { FragmentPool } from '../src/destruction/fragments';
import { LooseBricks } from '../src/destruction/looseBricks';
import type { DestructibleDef, Spot } from '../src/destruction/types';
import { createInputState } from '../src/input/inputState';
import { createPhysicsWorld } from '../src/physics/world';
import { PlayerController } from '../src/player/controller';
import { Smash } from '../src/player/smash';
import type { Materials } from '../src/render/materials';
import { Ball } from '../src/toys/ball';
import { Trampolines } from '../src/toys/trampoline';
import { addGroundColliders } from '../src/world/bounds';

export const STEP = tuning.physics.step;
const { yaw } = tuning.camera, plain = new THREE.MeshBasicMaterial();
export const materials = { plastic: plain, ground: plain, glass: plain } as unknown as Materials;

interface Options { at: [number, number]; pad?: [number, number]; ball?: [number, number]; things?: { def: DestructibleDef; spots: Spot[] }[] }
/** The whole game without a picture: Buster, toys and the given things to smash. */
export function setUp({ at, pad, ball: home, things = [] }: Options) {
  const scene = new THREE.Scene(), world = createPhysicsWorld(), events = new Emitter();
  addGroundColliders(world);
  const fragments = new FragmentPool(world, events), bricks = new LooseBricks(scene, materials, fragments, [0xffffff, ...things.flatMap((o) => [...o.def.bits])]);
  const context: DestructionContext = { scene, world, fragments, bricks, events, materials }, objects = things.map(({ def, spots }) => new Destructible(context, def, spots));
  const pads = new Trampolines(scene, world, materials, events, pad ? [{ x: pad[0], z: pad[1] }] : []);
  const ball = new Ball(scene, world, materials, events, home ? { x: home[0], z: home[1] } : { x: -14, z: 14 }, [0xff0000]);
  const player = new PlayerController(world), input = createInputState(), smash = new Smash([...objects, ball], events);
  player.place(...at);
  world.step();
  const heard: Partial<Record<keyof GameEvents, number>> = {};
  for (const name of ['bounce', 'ball', 'splash', 'slam'] as const) events.on(name, () => { heard[name] = (heard[name] ?? 0) + 1; });
  const step = () => {
    smash.step(input, player); pads.step(input, player, smash.attack); player.step(input, smash.drive);
    world.step(); fragments.step(player); ball.step(player, objects);
    for (const o of objects) o.step(player.position);
  };
  const run = (seconds: number, watch?: () => void) => { for (let i = Math.round(seconds / STEP); i > 0; i--) { step(); watch?.(); } };
  const steer = (dx: number, dz: number) => { const d = Math.hypot(dx, dz) || 1; input.move.x = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / d; input.move.y = (-dx * Math.sin(yaw) - dz * Math.cos(yaw)) / d; };
  /** Holds the stick towards a point. Returns whether he got there. */
  const walk = (toX: number, toZ: number, seconds = 4) => {
    for (let i = seconds / STEP; i > 0; i--) {
      const dx = toX - player.position.x, dz = toZ - player.position.z;
      if (Math.hypot(dx, dz) < 0.3) { input.move.x = input.move.y = 0; return true; }
      steer(dx, dz);
      step();
    }
    return false;
  };
  return { scene, world, events, context, objects, player, input, smash, ball, heard, run, steer, walk, fragments };
}
