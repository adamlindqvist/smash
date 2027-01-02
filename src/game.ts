import * as THREE from 'three';
import { attachAudio } from './audio/audio';
import { FollowCamera } from './camera/followCamera';
import { SeeThrough } from './camera/seeThrough';
import { Animator, type Motion } from './character/animator';
import { createBuster } from './character/busterModel';
import { hatShapes } from './character/hats';
import { Headwear } from './character/headwear';
import type { Look } from './character/looks';
import { Coop, type Wire } from './net/coop';
import { describeWorld, short } from './net/protocol';
import { useHint } from './config/hint';
import type { Quality } from './config/quality';
import { fullness, useSavings, type HatName } from './config/savings';
import { useScore } from './config/score';
import { PHASE, useSeek, type SeekView } from './config/seek';
import { useSession } from './config/session';
import { tuning } from './config/tuning';
import { useWardrobe } from './config/wardrobe';
import { FixedClock } from './core/clock';
import { angleDelta, damp, dampAngle } from './core/math';
import { Emitter, type Vec3Like } from './core/events';
import { ChainReactions } from './destruction/chain';
import { Destructible, type DestructionContext } from './destruction/destructible';
import { FragmentPool } from './destruction/fragments';
import { LooseBricks } from './destruction/looseBricks';
import { RestingShadows } from './destruction/restingShadows';
import { Standing } from './destruction/standing';
import type { ObjectKind } from './destruction/types';
import { DRAW_ORDER } from './fx/drawOrder';
import { FxSystem } from './fx/fxSystem';
import type { InputState } from './input/inputState';
import { attachKeyboard } from './input/keyboard';
import { createPhysicsWorld } from './physics/world';
import { PlayerController, type PlayerView } from './player/controller';
import { Friend } from './player/friend';
import { Smash } from './player/smash';
import type { Materials } from './render/materials';
import { ShadowCulling } from './render/shadowCulling';
import { Ball } from './toys/ball';
import { LooseCoins } from './toys/coins';
import { Crabs } from './toys/crabs';
import { Crater } from './toys/crater';
import { Herd } from './toys/herd';
import { Longneck } from './toys/longneck';
import { PiggyBank } from './toys/piggyBank';
import { Trampolines } from './toys/trampoline';
import { addGroundColliders } from './world/bounds';
import { groundHeight, isSea, WATER_LEVEL } from './world/layout';
import { BESIDE } from './world/zones';
import type { Placement, Toys } from './world/town';

const STEP = tuning.physics.step;
/** Room between the piggy banks of two friends. How near this player has to be to poke somebody else's, and how far to either side it may be. */
const PIGS_APART = 2.6, POKE = 2.6, POKE_WIDE = 1;
/** While something is being rebuilt it is drawn piece by piece. More than this at once would be too much to draw. */
const MAX_REBUILDING = 2;
/** For whatever minds where he is, while he sits inside something and nobody should notice. */
const NOWHERE = { position: { x: 0, y: 1000, z: 1000 }, velocity: { x: 0, y: 0, z: 0 } };
/** Buster's height, and how much of the height of his hiding place he takes up in there. */
const TALL = 2.4, SNUG = 0.8;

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
  setQuality(quality: Quality): void;
  /** Changes Buster's colours. */
  setLook(look: Look): void;
  /** Identifies this town to the friend's iPad. */
  world: string;
  /** Where the others are; for the tests. */
  friends(): Vec3Like[];
  /** How each thing stands, for comparing two iPads in the tests. */
  condition(): string;
  /** Puts everything back as it was at the start. */
  reset(): void;
  /** The same, and without any coins, for the next one who plays. */
  newRound(): void;
  /** Hide and seek; for the tests. */
  seek(): SeekView;
  /** Where coins lie; for the tests. */
  coins(): { x: number; z: number }[];
  /** The big piggy bank, and whether he has a hat on; for the tests. */
  piggy(): { state: PiggyBank['state']; hits: number; x: number; z: number; hat: boolean };
  /** What the others wear and how their piggy banks stand; for the tests. */
  belongings(): { hat: HatName | null; pig: PiggyBank['state']; hits: number }[];
  /** Puts Buster somewhere else at once; only for tests and pictures. */
  place(x: number, z: number): void;
  dispose(): void;
}

export function createGame(scene: THREE.Scene, materials: Materials, input: InputState, placements: readonly Placement[], toys: Toys, wire: Wire): Game {
  const events = new Emitter(), world = createPhysicsWorld();
  addGroundColliders(world);
  const fragments = new FragmentPool(world, events);
  const bricks = new LooseBricks(scene, materials, fragments, placements.flatMap((p) => [...p.def.bits]));
  const standing = new Standing(placements.map((p) => p.def), materials), context: DestructionContext = { scene, world, fragments, bricks, events, materials, standing };
  const objects = placements.map(({ def, spots }) => new Destructible(context, def, spots));
  const resting = context.resting = new RestingShadows(scene, materials.plastic, objects);
  const fragile = objects.filter((o) => o.def.fragile), chain = new ChainReactions(objects, fragments);
  const trampolines = new Trampolines(scene, world, materials, events, toys.trampolines), balls = toys.balls.map((b) => new Ball(scene, world, materials, events, b, b.colors));
  const savings = useSavings.getState, piggy: PiggyBank = new PiggyBank(scene, world, materials, events, { isFull: () => fullness(savings()) === 1, open: () => savings().open() }, objects, (x, z, near, extra) => coins.hasRoom(x, z, near, extra) && coop.everybody.every(({ pig }) => pig.state === 'away' || Math.hypot(pig.position.x - x, pig.position.z - z) > PIGS_APART));
  const player = new PlayerController(world), smash = new Smash([...objects, ...balls, piggy], events);
  world.step(); // lets the first movement query see the colliders

  const buster = createBuster(materials.plasticFigure), animator = new Animator(buster.rig);
  buster.mesh.renderOrder = DRAW_ORDER.buster;
  scene.add(buster.mesh);
  const headwear = new Headwear(scene, materials.plastic, buster.rig);
  headwear.wear(savings().worn);
  headwear.onShow = (what, { x, y, z }) => events.emit('hat', { x, y, z, what, who: player.position });
  // Chosen in the menu. One that comes out of the piggy bank is put on here as well, but not until everybody has seen it.
  const stopSavings = useSavings.subscribe(({ hats, worn }, before) => { if (worn !== before.worn && hats === before.hats) headwear.change(worn); });
  piggy.onOpened = (hat, at) => { coop.opened(hat, at); if (hat) headwear.receive(hat, at); };
  const crabs = new Crabs(scene, materials, events, objects, toys.crabs), herd = new Herd(scene, materials, events, objects, toys.dinos ?? [], toys.trampolines), longneck = new Longneck(scene, world, materials, events), crater = new Crater(scene, materials, events, objects);
  const coins = new LooseCoins(scene, materials, events, objects, toys.trampolines);
  context.onSmashed = (object, hit) => coins.drop(object, hit);
  const fx = new FxSystem(scene, materials, events), seeThrough = new SeeThrough(objects, materials), shadows = new ShadowCulling();
  const detachAudio = attachAudio(events, player.position), detachKeyboard = attachKeyboard(input);

  const clock = new FixedClock(tuning.physics.step, tuning.physics.maxStepsPerFrame);
  const camera = new FollowCamera(), view: PlayerView = { x: 0, y: 0, z: 0, heading: 0 }, chest = new THREE.Vector3(), feet = new THREE.Vector3();
  const motion: Motion = { velocity: player.velocity, heading: 0, grounded: true, landingSpeed: 0, attack: null };
  // Shapes that are not in the scene yet but will be needed in the middle of the action.
  const samples = new THREE.Group();
  for (const shape of [...hatShapes().all, ...hatShapes(true).all, ...bricks.shapes, ...placements.flatMap((p) => p.def.stages.flatMap((s) => Object.values(s.replace ?? {})))]) {
    const mesh = new THREE.Mesh(shape, materials.plastic);
    mesh.frustumCulled = false;
    samples.add(mesh);
  }
  samples.add(...standing.meshes);
  let freeze = 0, rescues = 0, wasRescued = false, size = 1, floor = 0;
  camera.snap(player.position);

  /** In the sea every step, leap and landing splashes. */
  function footfall(kind: 'jump' | 'land' | 'step', { x, y, z }: Vec3Like, speed: number, remote: boolean): void {
    const wet = y <= 0.3 && isSea(x, z);
    if (wet) events.emit('splash', { x, y: WATER_LEVEL, z, size: kind === 'jump' ? 0.5 : kind === 'step' ? 0.25 : speed > 8 ? 1 : 0.6 });
    if (kind === 'jump') events.emit('jump', { x, y, z, remote });
    else if (wet) return;
    else if (kind === 'step') events.emit('step', { x, y, z, remote });
    else events.emit('land', { x, y, z, speed, remote });
  }
  /** The first one is made beforehand, so that nothing stutters when he comes. */
  const newFriend = () => new Friend(scene, world, materials, events), firstFriend = newFriend(), worldName = describeWorld(placements, toys);
  const coop = new Coop(wire, worldName, {
    context, objects, balls, trampolines, player, smash, events, footfall, newFriend, spare: [firstFriend],
    coins: () => useScore.getState().mine,
    belongings: () => ({ hat: savings().worn, pig: piggy.state === 'away' ? undefined : [short(piggy.position.x), short(piggy.position.z), piggy.hits] }),
    onCoins: (id, count) => useScore.getState().hear(id, count),
    takeCoin: (...coin) => coins.take(...coin),
    // Not right on top of the others, who most likely began in the same place.
    onJoined(others) {
      coins.clear(); // they came from his own town, which is no more
      const [x, z] = tuning.player.start, [dx, dz] = BESIDE[others - 1] ?? BESIDE[0]!;
      if (Math.hypot(player.position.x - x, player.position.z - z) > 0.5) return;
      player.place(x + dx, z + dz);
      camera.snap(player.position);
    },
    onMoved: () => camera.snap(player.position),
    onSeek: (view) => useSeek.setState(view, true),
  });
  coins.onTaken = (...coin) => coop.tookCoin(...coin);
  player.onJump = () => { coop.jumped(); footfall('jump', player.position, 0, false); };
  player.onLand = (speed) => {
    // A slam makes its own, much bigger noise, but not in the water.
    if (smash.attack?.kind === 'slam' && !isSea(player.position.x, player.position.z)) return;
    coop.landed(speed);
    footfall('land', player.position, speed, false);
  };
  animator.onStep = () => footfall('step', player.position, 0, false);
  events.on('impact', ({ point, dirX, dirZ, final, source, radius, remote }) => {
    if (remote) return;
    const big = final && radius > 1.05;
    if (source === 'chain') { if (big) camera.kick(dirX, dirZ, 0.3); return; }
    if (source === 'run') { camera.kick(dirX, dirZ, 0.2); return; }
    if (source === 'ball') { camera.kick(dirX, dirZ, big ? 0.6 : 0.35); camera.watch(point.x, point.z); return; }
    camera.watch(point.x + dirX * 1.5, point.z + dirZ * 1.5);
    if (source === 'slam') return; // the slam itself has already shaken everything
    freeze = big ? tuning.smash.bigHitStop : tuning.smash.hitStop;
    camera.kick(dirX, dirZ, big ? 1 : 0.65);
    if (big) camera.backOff();
  });
  events.on('coin', ({ remote }) => { if (!remote) { useScore.getState().earn(1); savings().put(1); } });
  events.on('pig', ({ x, z, what, remote }) => {
    if (what === 'hop' || remote) return;
    camera.watch(x, z);
    camera.kick(0, 1, what === 'open' ? 1 : 0.5);
    if (what === 'land') return;
    freeze = what === 'open' ? tuning.smash.bigHitStop : tuning.smash.hitStop;
    if (what === 'open') camera.backOff();
  });
  // Somebody else's piggy bank cannot be broken, but it does not just stand there either.
  events.on('swing', ({ x, z, kind, remote }) => {
    if (remote || kind === 'slam') return;
    for (const { pig } of coop.everybody) {
      const dx = pig.position.x - x, dz = pig.position.z - z, d = Math.hypot(dx, dz) || 1;
      if (d < POKE && Math.abs(angleDelta(player.heading, Math.atan2(dx, dz))) < POKE_WIDE) pig.poke(dx / d, dz / d, tuning.smash[kind].impact);
    }
  });
  events.on('slam', ({ x, z, remote }) => {
    if (!remote) {
      freeze = tuning.smash.bigHitStop;
      camera.kick(0, 1, 1);
      camera.backOff();
    }
    fragments.blast(x, z, tuning.smash.slam.radius + 1, tuning.smash.slam.blast);
  });
  // Everybody who is near gets to see who it was.
  events.on('found', ({ x, z }) => {
    if (Math.hypot(x - player.position.x, z - player.position.z) > 12) return;
    camera.watch(x, z);
    camera.kick(0, 1, 1);
    camera.backOff();
  });
  events.on('settle', ({ x, z, remote }) => { if (!remote && Math.hypot(x - player.position.x, z - player.position.z) < 8) camera.kick(0, 0.7, 0.4); });
  events.on('land', ({ speed, remote }) => { if (speed > 8 && !remote) camera.kick(0, 0.6, 0.35); });

  function reset(): void {
    input.resetPressed = false;
    if (coop.seek.live) return; // no way out of a round of hide and seek
    coop.lifting.stop();
    smash.cancel();
    player.reset();
    camera.snap(player.position);
    if (coop.together) return; // the town belongs to the others as well
    fragments.clear();
    fx.stopFountains();
    for (const object of objects) object.reset();
    for (const ball of balls) ball.goHome();
    trampolines.reset();
    forgetCoins();
  }

  function forgetCoins(): void {
    coins.clear();
    useScore.getState().clear();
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
    const company = coop.friends, places = company.map((f) => f.position), leads = coop.leads;
    coop.seek.step(input);
    const seen = coop.seek.isTucked ? NOWHERE : player;
    smash.step(input, player);
    trampolines.step(input, player, smash.attack);
    player.step(input, smash.drive);
    // So that the child can see how the hat looks.
    if (useWardrobe.getState().open && !player.isCarried) player.heading = dampAngle(player.heading, tuning.camera.yaw, 10, STEP);
    trample();
    world.step();
    fragments.step(seen, ...company);
    chain.step();
    coins.step(seen);
    for (const friend of coop.everybody) friend.step(player.position);
    const { seek, lifting } = coop;
    piggy.step(player, useSession.getState().screen === 'playing' && seek.phase === PHASE.over && !lifting.carries && !player.isCarried);
    for (const ball of balls) ball.step(seen, objects, company);
    let rebuilding = objects.reduce((n, o) => n + (o.state === 'rebuilding' ? 1 : 0), 0);
    for (const object of objects) {
      const before = object.state;
      object.step(player.position, rebuilding >= MAX_REBUILDING, places, leads);
      if (before === 'gone' && object.state === 'rebuilding') rebuilding++;
    }
    if (player.isRescued && !wasRescued) rescues++;
    wasRescued = player.isRescued;
  }

  return {
    focus: buster.mesh.position,
    update(dt, threeCamera) {
      if (input.resetPressed) reset();
      coop.update(performance.now());

      // Hit stop: the world holds its breath while camera, flash and dust carry on.
      const played = Math.max(0, dt - freeze);
      freeze = Math.max(0, freeze - dt);
      for (let i = clock.advance(played); i > 0 && freeze === 0; i--) step();

      player.view(clock.alpha, view);
      coop.lifting.arrange(view);
      trampolines.render(played, view);
      view.y += groundHeight(view.x, view.z) + trampolines.lift(view.x, view.z);
      for (const ball of balls) ball.render(clock.alpha, played);
      const company = coop.friends, places = company.map((f) => f.position);
      crabs.update(played, view, places);
      // The small dinosaurs run after everybody, but they do not give away who sits hidden.
      herd.update(played, view, coop.seek.isTucked ? places : [view, ...places]);
      longneck.update(played, view);
      crater.update(played, view, [view, ...places]);
      fragments.render(clock.alpha);
      coins.render(played, view);
      piggy.render(played, view, ...places);
      for (const object of objects) object.render(dt);
      buster.mesh.position.set(view.x, view.y, view.z);
      buster.mesh.rotation.y = view.heading;
      // Things turn see-through when he is behind them, and in the same way he sees himself sitting in there.
      const { hideout } = coop.seek;
      size = damp(size, hideout ? Math.min(0.6, (hideout.def.size.y * SNUG) / TALL) : 1, 14, dt);
      buster.mesh.scale.setScalar(size > 0.995 ? 1 : size);
      motion.heading = view.heading;
      motion.grounded = player.grounded;
      motion.landingSpeed = player.landingSpeed;
      motion.attack = smash.attack;
      motion.carrying = coop.lifting.carries;
      motion.riding = player.isCarried;
      motion.hatted = headwear.isWorn;
      player.landingSpeed = 0;
      animator.update(motion, played);
      headwear.update(dt, view.heading, coop.lifting.carries, Math.hypot(player.velocity.x, player.velocity.z));

      for (const friend of coop.everybody) friend.render(dt, (x, z) => groundHeight(x, z) + trampolines.lift(x, z), view);
      const { lifting } = coop, within = smash.isIdle ? lifting.within : null, find = within !== null && coop.seek.wants(within.since), lift = lifting.carries || (within !== null && !find), hint = useHint.getState();
      if (hint.lift !== lift || hint.find !== find) useHint.setState({ lift, find });
      coop.report(performance.now());

      fx.update(dt, played > 0, fragments);
      // Whoever sits on top of him has to fit in the picture as well.
      if (player.grounded) floor = player.position.y;
      camera.update(coop.lifting.carries ? { ...view, y: view.y + 1.6 } : view, player.velocity, played, floor);
      camera.apply(threeCamera, dt);
      seeThrough.update(threeCamera.position, chest.set(view.x, view.y + 1.1, view.z), feet.set(view.x, view.y + 0.25, view.z), dt);
      shadows.look(threeCamera);
      for (const object of objects) object.cull(shadows);
    },
    warm(visible) {
      fx.warm(visible);
      seeThrough.warm(visible);
      firstFriend.warm(visible);
      coins.warm(visible);
      piggy.warm(visible);
      headwear.warm(visible);
      for (const mesh of [crabs.mesh, crater.mesh, ...herd.meshes, ...longneck.meshes, ...trampolines.meshes, ...balls.map((b) => b.mesh)]) { mesh.visible = true; mesh.frustumCulled = !visible; }
      for (const mesh of [...standing.meshes, ...resting.meshes]) mesh.frustumCulled = !visible;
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
    setQuality({ loosePieces }) { fragments.limit = loosePieces; },
    setLook: buster.setLook,
    world: worldName,
    friends: () => coop.friends.map((f) => f.position),
    condition: () => objects.map((o) => (o.state === 'rebuilding' ? `${o.round}.0.${o.spotIndex}` : `${o.round}.${o.stage}.${o.spotIndex}`)).join(' '),
    reset,
    newRound() { coop.seek.forget(0); reset(); forgetCoins(); piggy.leave(); }, // also when the town was shared and stayed as it was
    seek: useSeek.getState,
    coins: () => coins.places.map(({ x, z }) => ({ x, z })),
    piggy: () => ({ state: piggy.state, hits: piggy.hits, x: piggy.position.x, z: piggy.position.z, hat: headwear.isWorn }),
    belongings: () => coop.friends.map(({ headwear: { hat }, pig }) => ({ hat, pig: pig.state, hits: pig.hits })),
    place(x, z) { player.place(x, z); camera.snap(player.position); },
    dispose() {
      stopSavings();
      detachKeyboard();
      detachAudio();
      world.free();
    },
  };
}
