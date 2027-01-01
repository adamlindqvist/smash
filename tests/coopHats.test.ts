import { beforeAll, describe, expect, it, vi } from 'vitest';
import { tuning } from '../src/config/tuning';
import { read } from '../src/net/protocol';
import { initPhysics } from '../src/physics/world';
import { dice, Group } from './group';

vi.setConfig({ testTimeout: 60_000 });
beforeAll(initPhysics);

/** Two towns with somebody in each, and what the second one hears of the first one's piggy bank and hats. */
function meet() {
  const pair = new Group(dice(11)), a = pair.town('a'), b = pair.town('b', 9000), heard: string[] = [];
  b.events.on('pig', ({ what, remote }) => heard.push(`pig ${what}${remote ? '' : ' by himself'}`));
  b.events.on('hat', ({ what, remote }) => heard.push(`hat ${what}${remote ? '' : ' by himself'}`));
  return { pair, a, b, heard, friend: () => b.coop.friends[0]! };
}

describe('hats and piggy banks of friends', () => {
  it('are there from the beginning, and nobody makes a fuss about what he already wore', () => {
    const { pair, a, heard, friend } = meet();
    a.belongings = { hat: 'pirate', pig: undefined };
    pair.enter('a'); pair.enter('b');
    pair.run(1);
    expect([friend().headwear.hat, friend().headwear.isWorn]).toEqual(['pirate', true]);
    expect(heard).toEqual([]);
  });

  it('change for everybody, also while both stand still', () => {
    const { pair, a, heard, friend } = meet();
    pair.enter('a'); pair.enter('b');
    pair.run(1);
    for (const hat of ['crown', 'viking', null] as const) {
      a.belongings = { hat, pig: undefined };
      pair.run(0.5);
      expect(friend().headwear.hat).toBe(hat);
    }
    expect(heard).toEqual(['hat swap', 'hat swap', 'hat off']);
  });

  it('show the whole story: the pig comes, takes blows and goes to pieces, and the hat rises out of it', () => {
    const { pair, a, b, heard, friend } = meet();
    pair.enter('a'); pair.enter('b');
    pair.run(1);
    a.belongings = { hat: null, pig: [-7, -3.25, 0] };
    pair.run(1);
    expect([friend().pig.state, friend().pig.position.x, friend().pig.position.z]).toEqual(['waiting', -7, -3.25]);
    for (const hits of [1, 2]) { a.belongings = { hat: null, pig: [-7, -3.25, hits] }; pair.run(0.4); expect(friend().pig.hits).toBe(hits); }
    a.coop.opened('fire', { x: -7, z: -3.25 });
    a.belongings = { hat: 'fire', pig: undefined };
    pair.run(1);
    expect([friend().pig.state, friend().headwear.hat, friend().headwear.isWorn]).toEqual(['away', 'fire', false]); // still in the air
    pair.run(3);
    expect(friend().headwear.isWorn).toBe(true);
    expect(heard.filter((h) => !['pig hop', 'hat shine'].includes(h))).toEqual(['pig land', 'pig hit', 'pig hit', 'pig open', 'hat rise', 'hat land']);
    expect(b.purse.mine).toBe(0);
  });

  it('take the pig away when it leaves or when he does, without any noise', () => {
    const { pair, a, b, heard, friend } = meet();
    pair.enter('a'); pair.enter('b');
    a.belongings = { hat: 'chef', pig: [-7, -3.25, 1] };
    pair.run(1.5);
    const { pig, headwear } = friend();
    expect([pig.state, pig.hits]).toEqual(['waiting', 1]);
    a.belongings = { hat: 'chef', pig: undefined };
    pair.run(0.4);
    expect(pig.state).toBe('away');
    a.belongings = { hat: 'chef', pig: [3, 3, 0] };
    pair.run(1.5);
    expect(pig.state).toBe('waiting');
    pair.leave('a');
    pair.run(0.5);
    expect([pig.state, pig.mesh.visible, headwear.hat]).toEqual(['away', false, null]);
    expect(b.coop.friends.length).toBe(0);
    expect(heard.filter((h) => h === 'pig open' || h === 'pig hit')).toEqual([]);
  });

  it('let nobody but the owner break it, and never hold anybody fast', () => {
    const { pair, a, b, friend } = meet();
    pair.enter('a'); pair.enter('b');
    b.player.place(-9, 2);
    a.belongings = { hat: null, pig: [-9, 2, 0] }; // right on top of the other one
    b.input.smashHeld = true;
    pair.run(3);
    b.input.smashHeld = false;
    expect([friend().pig.state, friend().pig.hits]).toEqual(['waiting', 0]);
    b.input.move.x = 1;
    pair.run(1);
    expect(Math.hypot(b.player.position.x + 9, b.player.position.z - 2)).toBeGreaterThan(tuning.piggy.radius + tuning.player.radius);
  });

  it('are only believed if they make sense', () => {
    const report = { t: 's', c: 1, p: [0, 0, 0, 0, 0, 0, 0, 1] };
    expect(read(JSON.stringify({ ...report, w: 3, g: [1, 2, 0] }))).not.toBeNull();
    for (const bad of [{ w: '3' }, { g: [1, 2] }, { g: 7 }, { g: [1, null, 2] }]) expect(read(JSON.stringify({ ...report, ...bad })), JSON.stringify(bad)).toBeNull();
    const { pair, a, b, friend } = meet();
    pair.enter('a'); pair.enter('b');
    pair.run(0.5);
    b.wire.onMessage!('a', JSON.stringify({ ...report, c: pair.now + 1, w: 99, e: [['gift', 1, 1, 99]] }));
    pair.run(0.5);
    expect(friend().headwear.hat).toBeNull();
    expect(a.coop.friends.length).toBe(1);
  });
});
