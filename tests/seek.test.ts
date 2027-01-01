import { beforeAll, describe, expect, it, vi } from 'vitest';
import { PHASE, ROLE } from '../src/config/seek';
import { tuning } from '../src/config/tuning';
import { angleDelta } from '../src/core/math';
import type { Destructible } from '../src/destruction/destructible';
import { read } from '../src/net/protocol';
import { initPhysics } from '../src/physics/world';
import { planWorld } from '../src/world/plan';
import { BESIDE, isWithin, zones } from '../src/world/zones';
import { dice, Group, strike } from './group';
import { setUp } from './stage';

vi.setConfig({ testTimeout: 60_000 });
beforeAll(initPhysics);

const t = tuning.seek;
type Town = ReturnType<Group['town']>;

/** Towns whose leader always draws the first zone that is not the last one. Whoever came first seeks first. */
function meet(ids: string[], seed = 3) {
  const group = new Group(dice(seed)), towns = ids.map((id, i) => group.town(id, i * 1000));
  for (const town of towns) { town.coop.seek.pick = () => 0; group.enter(town.id); }
  group.run(0.6);
  return { group, towns };
}
const press = (...towns: Town[]) => { for (const { input } of towns) input.seekPressed = true; };
const phases = (towns: Town[]) => towns.map((town) => town.view.phase);
/** Stands beside something and creeps in. */
function hide(group: Group, town: Town, object: Destructible) {
  const { x, z } = object.spot, away = object.def.size.z / 2 + 1.1;
  town.player.place(x + Math.sin(object.spot.yaw) * away, z + Math.cos(object.spot.yaw) * away);
  town.input.smashPressed = true;
  group.run(0.3);
  expect(town.view.tucked).toBe(true);
}
/** A round in which `a` seeks in town, right when the others may hide. */
function begin(ids = ['a', 'b', 'c']) {
  const { group, towns } = meet(ids);
  press(...towns);
  group.run(0.6);
  expect(new Set(phases(towns))).toEqual(new Set([PHASE.draw]));
  group.run(t.drawTime);
  expect(new Set(phases(towns))).toEqual(new Set([PHASE.hide]));
  const whole = (kind: string, nth = 0) => towns[0]!.objects.findIndex((o, i) => o.def.kind === kind && towns[0]!.objects.slice(0, i).filter((p) => p.def.kind === kind).length === nth);
  return { group, towns, a: towns[0]!, b: towns[1]!, c: towns[2]!, house: whole('house'), car: whole('car', 1), tree: whole('tree') };
}

describe('the zones', () => {
  const { objects } = planWorld();
  it.each(zones.map((z) => [z.name, z] as const))('have enough to hide in, and room for five to begin (%s)', (name, zone) => {
    const hideouts = objects.filter((o) => zone.hideouts.has(o.def.kind) && isWithin(zone, o.spots[0]!));
    expect(hideouts.length).toBeGreaterThanOrEqual(name === 'beach' ? 9 : 18);
    expect(hideouts.length).toBeLessThanOrEqual(25);
    // Also where they stand when they have been rebuilt.
    for (const o of hideouts) for (const spot of o.spots) expect(isWithin(zone, spot)).toBe(true);
    const stage = setUp({ at: [...zone.start], things: objects.filter((o) => isWithin(zone, o.spots[0]!)) });
    for (const [dx, dz] of [[0, 0], ...BESIDE] as const) {
      const x = zone.start[0] + dx, z = zone.start[1] + dz;
      expect(isWithin(zone, { x, z })).toBe(true);
      for (const o of stage.objects) expect(o.nearestPoint(x, z).distance, `${o.def.kind} at ${x}, ${z}`).toBeGreaterThan(tuning.player.radius + 0.1);
    }
  });
});

describe('hide and seek', () => {
  it('begins only when everybody has asked for it, and one can change his mind', () => {
    const { group, towns: [a, b, c] } = meet(['a', 'b', 'c']) as { group: Group; towns: [Town, Town, Town] };
    press(a, b);
    group.run(1);
    expect(phases([a, b, c])).toEqual([PHASE.over, PHASE.over, PHASE.over]);
    expect(c.view.players.map((p) => p.eager)).toEqual([true, true, false]);
    press(b);
    group.run(0.5);
    press(c);
    group.run(1);
    expect(a.view.players.map((p) => p.eager)).toEqual([true, false, true]);
    expect(a.view.phase).toBe(PHASE.over);
    press(b);
    group.run(0.5);
    expect(phases([a, b, c])).toEqual([PHASE.draw, PHASE.draw, PHASE.draw]);
    for (const town of [a, b, c]) { expect(town.view.zone).toBe(0); expect(town.view.seeker).toBe(1); expect(town.view.players.some((p) => p.eager)).toBe(false); }
  });

  it('cannot be asked for alone', () => {
    const { group, towns } = meet(['a']);
    press(...towns);
    group.run(1);
    expect(towns[0]!.view.phase).toBe(PHASE.over);
  });

  it('makes everything whole, and lets nobody but those who hide move until then', () => {
    const { group, towns } = meet(['a', 'b']), [a, b] = towns as [Town, Town];
    for (const i of [0, 5, 9]) strike(a.objects[i]!, 2);
    press(a, b);
    group.run(t.drawTime + 2);
    for (const town of towns) expect(town.objects.every((o) => o.isWhole)).toBe(true);
    const [seeker, hider] = [{ ...a.player.position }, { ...b.player.position }];
    for (const { input } of towns) input.move.x = 1;
    group.run(1);
    expect(a.player.position).toEqual(seeker);
    expect(Math.hypot(b.player.position.x - hider.x, b.player.position.z - hider.z)).toBeGreaterThan(2);
  });

  it('finds whoever sits in what is hit, who then helps, and ends when everybody is found', () => {
    const { group, towns, a, b, c, house, car } = begin();
    hide(group, b, b.objects[house]!);
    hide(group, c, c.objects[car]!);
    group.run(0.5);
    expect(a.coop.friends.length).toBe(0); // nobody to be seen
    expect(a.objects[house]!.isWhole).toBe(true);
    group.run(t.hideTime);
    expect(phases(towns)).toEqual([PHASE.seek, PHASE.seek, PHASE.seek]);

    // He flies out of it, turning around, and everybody sees it.
    let highest = 0, seen = 0, turned = 0, heading = b.player.heading, party = 0;
    for (const town of towns) town.events.on('found', () => { party++; });
    strike(a.objects[house]!);
    group.run(1.6, () => {
      highest = Math.max(highest, b.player.position.y);
      for (const friend of a.coop.friends) seen = Math.max(seen, friend.position.y);
      turned += Math.abs(angleDelta(heading, b.player.heading));
      heading = b.player.heading;
    });
    expect(highest).toBeGreaterThan(2.5);
    expect(seen).toBeGreaterThan(2.3);
    expect(turned).toBeGreaterThan(3 * Math.PI);
    expect(b.player.heading).toBeCloseTo(tuning.camera.yaw);
    expect(party).toBe(3);
    for (const town of towns) expect(town.view.players.map((p) => p.role)).toEqual([ROLE.seeking, ROLE.found, ROLE.hiding]);
    expect(b.view.tucked).toBe(false);
    expect(b.player.isTucked).toBe(false);
    expect(a.coop.friends.length).toBe(1);
    expect(a.purse.mine).toBe(t.foundCoins);
    // He stands beside the house, not in it.
    expect(b.objects[house]!.nearestPoint(b.player.position.x, b.player.position.z).distance).toBeGreaterThan(0.4);

    strike(b.objects[car]!);
    group.run(1);
    expect(phases(towns)).toEqual([PHASE.cheer, PHASE.cheer, PHASE.cheer]);
    expect(a.purse.mine).toBe(2 * t.foundCoins);
    expect([b.purse.mine, c.purse.mine]).toEqual([0, 0]);

    // The next round follows by itself, somewhere else.
    group.run(t.cheerTime);
    expect(phases(towns)).toEqual([PHASE.draw, PHASE.draw, PHASE.draw]);
    for (const town of towns) { expect(town.view.turn).toBe(2); expect(town.view.zone).toBe(1); expect(isWithin(zones[1]!, town.player.position)).toBe(true); }
  });

  it('gives whoever is never found coins, and lets everybody go when the time is up', () => {
    const { group, towns, a, b, c, tree, house } = begin();
    hide(group, b, b.objects[tree]!);
    group.run(t.hideTime);
    strike(c.objects[house]!); // nobody in there
    group.run(t.seekTime);
    expect(phases(towns)).toEqual([PHASE.cheer, PHASE.cheer, PHASE.cheer]);
    expect([a.purse.mine, b.purse.mine, c.purse.mine]).toEqual([0, t.unfoundCoins, t.unfoundCoins]);
    expect(b.player.isTucked).toBe(false);
    group.run(0.5);
    expect(a.coop.friends.length).toBe(2);
    for (const town of towns) expect(town.player.fence).toBeNull();
  });

  it('lets one leap out and hide somewhere else, and whoever runs about is found by somebody who gets hold of him', () => {
    const { group, a, b, c, tree, car } = begin();
    hide(group, b, b.objects[tree]!);
    hide(group, c, c.objects[car]!);
    group.run(t.hideTime);
    b.input.jumpPressed = true;
    group.run(1);
    expect(b.view.tucked).toBe(false);
    expect(a.coop.friends.length).toBe(1);
    hide(group, b, b.objects[car]!); // two in the same thing
    group.run(0.3);
    expect(a.coop.friends.length).toBe(0);
    b.input.jumpPressed = true;
    group.run(1);
    b.player.place(-11.5, -7);
    a.player.place(-13.3, -7);
    a.player.heading = Math.PI / 2;
    b.purse.mine = 4;
    group.run(0.5);
    b.input.jumpPressed = true; // no use
    group.run(0.25);
    let swings = 0;
    a.events.on('swing', () => { swings++; });
    a.input.smashPressed = true;
    group.run(1);
    expect(swings).toBe(0); // nobody is hit
    expect(b.view.role).toBe(ROLE.found);
    expect(b.purse.mine).toBe(4); // nothing dropped
    expect(a.purse.mine).toBe(t.foundCoins);
    expect(c.view.role).toBe(ROLE.hiding);
  });

  it('shakes and giggles only when he wants to, and he breaks nothing', () => {
    const { group, a, b, c, tree, house } = begin(), heard: boolean[] = [];
    a.events.on('rustle', ({ giggle }) => heard.push(giggle));
    hide(group, b, b.objects[tree]!);
    c.player.place(c.objects[house]!.spot.x, -10.4);
    group.run(t.hideTime);
    expect(heard).toEqual([]); // his eyes were shut
    group.run(20);
    expect(heard).toEqual([]);
    b.input.smashPressed = true;
    group.run(1);
    expect(heard).toEqual([true]);
    c.input.smashHeld = true;
    group.run(2);
    c.input.smashHeld = false;
    expect(a.objects.every((o) => o.isWhole)).toBe(true);
    expect(b.view.tucked).toBe(true);
  });

  it('lets go of whoever is carried when it begins, and nobody can be lifted until it is over', () => {
    const { group, towns } = meet(['a', 'b', 'c']), [a, b, c] = towns as [Town, Town, Town];
    const face = () => { a.player.place(-13.3, -7); a.player.heading = Math.PI / 2; b.player.place(-11.8, -7); group.run(0.5); a.input.smashPressed = true; group.run(0.6); };
    face();
    expect(b.player.isCarried).toBe(true);
    press(...towns);
    group.run(1);
    expect(a.view.phase).toBe(PHASE.draw);
    for (const town of towns) { expect(town.coop.lifting.full).toBe(false); expect(town.player.isCarried).toBe(false); expect(town.player.position.y).toBeLessThan(0.1); }
    group.run(t.drawTime + t.hideTime);
    face();
    expect([a.view.phase, b.view.role]).toEqual([PHASE.seek, ROLE.found]);
    face(); // he has been found already
    expect([a.coop.lifting.full, b.player.isCarried]).toEqual([false, false]);
    expect(c.view.role).toBe(ROLE.hiding);
  });

  it('keeps everybody in the zone until it is over', () => {
    const { group, b } = begin(['a', 'b']), { minZ } = zones[0]!.area;
    b.player.place(-4.1, -14);
    const { yaw } = tuning.camera;
    b.input.move.x = Math.sin(yaw); b.input.move.y = Math.cos(yaw); // north, through the opening to the forest
    group.run(3);
    expect(b.player.position.z).toBeCloseTo(minZ);
  });

  it('goes on with the next one in turn when the seeker leaves', () => {
    const { group, towns, a, b, c, tree } = begin(['a', 'b', 'c']);
    hide(group, b, b.objects[tree]!);
    group.leave('a'); // leads and seeks
    group.run(0.5);
    expect(phases([b, c])).toEqual([PHASE.draw, PHASE.draw]);
    for (const town of [b, c]) expect([town.view.turn, town.view.turns, town.view.seeker]).toEqual([2, 3, b.view.me]);
    expect(b.player.isTucked).toBe(false);
    expect([b.purse.mine, c.purse.mine]).toEqual([0, 0]);
    expect(a.view.phase).toBe(PHASE.over);
    group.enter('a');
    group.run(1.5);
    expect(new Set(phases(towns))).toEqual(new Set([PHASE.draw]));
    expect(a.view.role).toBe(ROLE.hiding); // he came in time
    group.leave('b');
    group.run(0.5);
    for (const town of [a, c]) expect([town.view.phase, town.view.turn, town.view.seeker]).toEqual([PHASE.draw, 3, c.view.me]);
  });

  it('goes on as if nothing had happened when the leader leaves but does not seek', () => {
    const { group, b, c } = begin(['a', 'b', 'c']);
    for (let i = 0; i < 100 && b.view.turn < 2; i++) group.run(1);
    group.run(t.drawTime);
    expect([b.view.phase, b.view.role]).toEqual([PHASE.hide, ROLE.seeking]);
    group.leave('a');
    group.run(t.hideTime + 1);
    expect(phases([b, c])).toEqual([PHASE.seek, PHASE.seek]);
    expect(c.view.seeker).toBe(b.view.me);
  });

  it('lets somebody who comes in the middle help to seek', () => {
    const { group, a, b, tree } = begin(['a', 'b']), late = group.town('late', 5000);
    hide(group, b, b.objects[tree]!);
    group.run(t.hideTime);
    group.enter('late');
    group.run(1.5);
    expect(late.view.phase).toBe(PHASE.seek);
    expect(late.view.role).toBe(ROLE.helping);
    expect(late.player.fence).not.toBeNull();
    strike(late.objects[tree]!);
    group.run(1);
    expect(a.view.phase).toBe(PHASE.cheer);
    expect(a.purse.mine).toBe(t.foundCoins);
    expect(late.purse.mine).toBe(0);
  });

  it('ends when only one is left', () => {
    const { group, a, b, tree } = begin(['a', 'b']);
    hide(group, b, b.objects[tree]!);
    group.leave('a');
    group.run(0.5);
    expect(b.view.phase).toBe(PHASE.over);
    expect(b.player.isTucked).toBe(false);
    expect(a.player.fence).toBeNull();
  });

  it.each([[2, 4], [3, 3], [4, 4], [5, 5]])('with %i players who do as they like it is %i rounds in a row, in which all seek equally often, and then it waits to be asked', (count, rounds) => {
    const random = dice(11), { group, towns } = meet(['a', 'b', 'c', 'd', 'e'].slice(0, count), 11), draws: string[] = [], seekers: string[] = [];
    for (const town of towns) town.coop.seek.pick = (n) => Math.floor(random() * n);
    const busy = (i: number) => {
      if (i % 40 === 0) for (const { input } of towns) { const w = random() * 7; input.move.x = Math.cos(w); input.move.y = Math.sin(w); input.smashPressed = random() < 0.6; input.jumpPressed = random() < 0.1; }
    };
    const until = (phase: number, seconds: number) => { for (let i = 0; i < seconds * 5 && towns.some((town) => town.view.phase !== phase); i++) group.run(0.2, busy); expect(phases(towns)).toEqual(towns.map(() => phase)); };
    press(...towns);
    for (let turn = 1; turn <= rounds; turn++) {
      until(PHASE.draw, 1 + t.cheerTime);
      const told = new Set(towns.map(({ view }) => `${view.turn} ${view.zone} ${view.seeker} ${view.turns}`));
      expect(told.size).toBe(1);
      expect([...told][0]).toMatch(new RegExp(`^${turn} `));
      const [, zone, seeker, turns] = [...told][0]!.split(' ');
      draws.push(zone!);
      seekers.push(seeker!);
      expect(Number(turns)).toBe(rounds);
      until(PHASE.cheer, t.drawTime + t.hideTime + t.seekTime + 2);
    }
    until(PHASE.over, t.cheerTime + 1);
    for (const { view } of towns) expect(seekers.filter((s) => s === String(view.me)).length).toBe(rounds / count);
    for (let i = 1; i < draws.length; i++) expect(draws[i]).not.toBe(draws[i - 1]);
    for (const { input } of towns) { input.move.x = input.move.y = 0; input.smashPressed = input.jumpPressed = false; }
    group.run(6);
    expect(phases(towns)).toEqual(towns.map(() => PHASE.over));
    for (const town of towns) { expect(town.player.isTucked).toBe(false); expect(town.player.fence).toBeNull(); expect(town.coop.friends.length).toBe(count - 1); }

    press(...towns);
    group.run(0.6);
    for (const town of towns) expect([town.view.phase, town.view.turn]).toEqual([PHASE.draw, 1]);
  });

  it('is only understood when it is complete', () => {
    const report = { t: 's', c: 1, p: [0, 0, 0, 0, 0, 0, 0, 1] };
    expect(read(JSON.stringify({ ...report, r: [1, 1, 1, 0, 1, 4, 100], h: [1, 0, 0, -1] }))).not.toBeNull();
    expect(read(JSON.stringify({ ...report, r: [1, 1, 1, 0, 1, 100] }))).toBeNull();
    expect(read(JSON.stringify({ ...report, h: 7 }))).toBeNull();
  });
});

describe('a ground slam', () => {
  it('reaches only the nearest thing while somebody seeks', () => {
    const { objects } = planWorld(), car = objects.find((o) => o.def.kind === 'car')!.def, at = (x: number) => ({ def: car, spots: [{ x, z: 0, yaw: 0 }] });
    for (const onlyNearest of [false, true]) {
      const { input, smash, run, objects: cars } = setUp({ at: [0, 0], things: [at(-2.6), at(3)] });
      smash.onlyNearest = onlyNearest;
      input.jumpPressed = true;
      run(0.2);
      input.smashPressed = true;
      run(0.4);
      expect(cars.map((o) => o.isWhole)).toEqual([false, onlyNearest]);
    }
  });
});
