import * as THREE from 'three';
import { attachAudio } from './audio/audio';
import { FollowCamera } from './camera/followCamera';
import { SeeThrough } from './camera/seeThrough';
import { Animator, type Motion } from './character/animator';
import { createBuster } from './character/busterModel';
import { tuning } from './config/tuning';
import { FixedClock } from './core/clock';
import { Emitter } from './core/events';
import { ChainReactions } from './destruction/chain';
import { Destructible, type DestructionContext } from './destruction/destructible';
import { FragmentPool } from './destruction/fragments';
import { LooseBricks } from './destruction/looseBricks';
import type { ObjectKind } from './destruction/types';
import { ContactShadows } from './fx/contactShadows';
import { DRAW_ORDER } from './fx/drawOrder';
import { FxSystem } from './fx/fxSystem';
import type { InputState } from './input/inputState';
import { attachKeyboard } from './input/keyboard';
import { createPhysicsWorld } from './physics/world';
import { PlayerController, type PlayerView } from './player/controller';
import { Smash } from './player/smash';
import type { Materials } from './render/materials';
import { ShadowCulling } from './render/shadowCulling';
import { addGroundColliders } from './world/bounds';
import { groundHeight } from './world/layout';
import type { Placement } from './world/town';

/** While something is being rebuilt it is drawn piece by piece. More than this at once would be too much to draw. */
const MAX_REBUILDING = 2;

export interface GameStats {
  bodies: number; colliders: number; fragments: number; objects: number;
  destroyed: number; byKind: Partial<Record<ObjectKind, number>>; states: Record<string, number>; rescues: number;
}

export interface Game {
  /** Buster's position; shadows are sharpest around it. */
  focus: THREE.Vector3;
  update(dt: number, camera: THREE.Camera): void;
  /** Shows one of everything for a frame behind the loading picture, so nothing stutters the first time it appears. */
  warm(visible: boolean): void;
  stats(): GameStats;
  dispose(): void;
}

export function createGame(scene: THREE.Scene, materials: Materials, input: InputState, placements: readonly Placement[]): Game {
  const events = new Emitter(), world = createPhysicsWorld();
  addGroundColliders(world);
  const fragments = new FragmentPool(world, events);
  const bricks = new LooseBricks(scene, materials, fragments, placements.flatMap((p) => [...p.def.bits]));
  const context: DestructionContext = { scene, world, fragments, bricks, events, materials };
  const objects = placements.map(({ def, spots }) => new Destructible(context, def, spots));
  const fragile = objects.filter((o) => o.def.fragile), chain = new ChainReactions(objects, fragments);
  const player = new PlayerController(world), smash = new Smash(objects, events);
  world.step(); // lets the first movement query see the colliders

  const buster = createBuster(materials.plastic), animator = new Animator(buster.rig);
  buster.mesh.renderOrder = DRAW_ORDER.buster;
  scene.add(buster.mesh);
  const contact = new ContactShadows(scene, objects);
  const fx = new FxSystem(scene, materials, events), seeThrough = new SeeThrough(objects, materials), shadows = new ShadowCulling();
  const detachAudio = attachAudio(events, player.position), detachKeyboard = attachKeyboard(input);

  const clock = new FixedClock(tuning.physics.step, tuning.physics.maxStepsPerFrame);
  const camera = new FollowCamera(), view: PlayerView = { x: 0, y: 0, z: 0, heading: 0 }, chest = new THREE.Vector3(), feet = new THREE.Vector3();
  const motion: Motion = { velocity: player.velocity, heading: 0, grounded: true, landingSpeed: 0, attack: null };
  // Shapes that are not in the scene yet but will be needed in the middle of the action.
  const samples = new THREE.Group();
  for (const shape of [...bricks.shapes, ...placements.flatMap((p) => p.def.stages.flatMap((s) => Object.values(s.replace ?? {})))]) {
    const mesh = new THREE.Mesh(shape, materials.plastic);
    mesh.frustumCulled = false;
    samples.add(mesh);
  }
  let freeze = 0, rescues = 0, wasRescued = false;
  camera.snap(player.position);

  const footing = () => ({ x: player.position.x, y: player.position.y, z: player.position.z });
  player.onJump = () => events.emit('jump', footing());
  player.onLand = (speed) => { if (smash.attack?.kind !== 'slam') events.emit('land', { ...footing(), speed }); };
  animator.onStep = () => events.emit('step', footing());
  events.on('impact', ({ point, dirX, dirZ, final, source, radius }) => {
    const big = final && radius > 1.05;
    if (source === 'chain') { if (big) camera.kick(dirX, dirZ, 0.3); return; }
    if (source === 'run') { camera.kick(dirX, dirZ, 0.2); return; }
    camera.watch(point.x + dirX * 1.5, point.z + dirZ * 1.5);
    if (source === 'slam') return; // the slam itself has already shaken everything
    freeze = big ? tuning.smash.bigHitStop : tuning.smash.hitStop;
    camera.kick(dirX, dirZ, big ? 1 : 0.65);
    if (big) camera.backOff();
  });
  events.on('slam', ({ x, z }) => {
    freeze = tuning.smash.bigHitStop;
    camera.kick(0, 1, 1);
    camera.backOff();
    fragments.blast(x, z, tuning.smash.slam.radius + 1, tuning.smash.slam.blast);
  });
  events.on('land', ({ speed }) => { if (speed > 8) camera.kick(0, 0.6, 0.35); });

  function reset(): void {
    input.resetPressed = false;
    smash.cancel();
    fragments.clear();
    fx.stopFountains();
    for (const object of objects) object.reset();
    player.reset();
    camera.snap(player.position);
  }

  /** He runs straight through fences and piles of bricks. */
  function trample(): void {
    const { x, y, z } = player.position, { velocity } = player, speed = Math.hypot(velocity.x, velocity.z);
    if (speed < 1.5) return;
    for (const object of fragile) {
      const dx = object.spot.x - x, dz = object.spot.z - z, reach = object.radius + tuning.player.radius;
      if (dx * dx + dz * dz > reach * reach || !object.canBeHit || y > object.def.size.y) continue;
      const p = object.nearestPoint(x, z);
      if (p.distance > tuning.player.radius) continue;
      object.hit({ x: x - (velocity.x / speed) * 0.2, z: z - (velocity.z / speed) * 0.2, dirX: velocity.x / speed, dirZ: velocity.z / speed, power: 1, source: 'run' });
    }
  }

  function step(): void {
    smash.step(input, player);
    player.step(input, smash.drive);
    trample();
    world.step();
    fragments.step(player);
    chain.step();
    let rebuilding = objects.reduce((n, o) => n + (o.state === 'rebuilding' ? 1 : 0), 0);
    for (const object of objects) {
      const before = object.state;
      object.step(player.position, rebuilding >= MAX_REBUILDING);
      if (before === 'gone' && object.state === 'rebuilding') rebuilding++;
    }
    if (player.isRescued && !wasRescued) rescues++;
    wasRescued = player.isRescued;
  }

  return {
    focus: buster.mesh.position,
    update(dt, threeCamera) {
      if (input.resetPressed) reset();

      // Hit stop: the world holds its breath while camera, flash and dust carry on.
      const played = Math.max(0, dt - freeze);
      freeze = Math.max(0, freeze - dt);
      for (let i = clock.advance(played); i > 0 && freeze === 0; i--) step();

      player.view(clock.alpha, view);
      view.y += groundHeight(view.x, view.z);
      fragments.render(clock.alpha);
      for (const object of objects) object.render(dt);
      buster.mesh.position.set(view.x, view.y, view.z);
      buster.mesh.rotation.y = view.heading;
      motion.heading = view.heading;
      motion.grounded = player.grounded;
      motion.landingSpeed = player.landingSpeed;
      motion.attack = smash.attack;
      player.landingSpeed = 0;
      animator.update(motion, played);

      contact.update(view);
      fx.update(dt, played > 0, fragments);
      camera.update(view, player.velocity, played);
      camera.apply(threeCamera, dt);
      seeThrough.update(threeCamera.position, chest.set(view.x, view.y + 1.1, view.z), feet.set(view.x, view.y + 0.25, view.z), dt);
      shadows.look(threeCamera);
      for (const object of objects) object.cullShadow(shadows);
    },
    warm(visible) {
      fx.warm(visible);
      seeThrough.warm(visible);
      if (visible) scene.add(samples); else samples.removeFromParent();
      // One broken object of every kind uploads all the parts; they share their shapes with the others.
      const seen = new Set<unknown>();
      for (const object of objects) if (!seen.has(object.def)) { seen.add(object.def); object.showEverything(visible); }
    },
    stats() {
      const byKind: GameStats['byKind'] = {}, states: Record<string, number> = {};
      let destroyed = 0;
      for (const { def, timesDestroyed, state } of objects) {
        byKind[def.kind] = (byKind[def.kind] ?? 0) + timesDestroyed;
        states[state] = (states[state] ?? 0) + 1;
        destroyed += timesDestroyed;
      }
      return { bodies: world.bodies.len(), colliders: world.colliders.len(), fragments: fragments.activeCount, objects: objects.length, destroyed, byKind, states, rescues };
    },
    dispose() {
      detachKeyboard();
      detachAudio();
      world.free();
    },
  };
}
