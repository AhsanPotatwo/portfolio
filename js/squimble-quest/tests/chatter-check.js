// checks chatter.js: chats take turns and end, only start with somebody close by, don't get said again straight away
// and never overlap, and everyone in the npc files has somebody real to talk to. run it with
// node js/squimble-quest/tests/chatter-check.js. no output means it all passed
const assert = require('assert');
const { load, asset, assetFolder } = require('./load');

const Dialogue = { active: false, npc: null };
const game = load(['config.js', 'utils.js', 'chatter.js'], {
  Dialogue, VOICES: {}, DIALOGUE_TYPE_SPEED: 45, Sound: { stop: () => {} }, playSound: () => null,
  gameCamera: { view: () => ({ left: -500, right: 500, top: -500, bottom: 500 }) },
});
const { Chatter, CHATTER } = game;
game.Townsfolk = { wandering: (c) => !c.folk.placed, onStage: () => false };

const who = (name, x, type = {}) => {
  const c = { x, y: 0, h: 56, mutters: [], chats: [], does: 'vend', ...type, type: { name } };
  return Object.assign(c, { murmurs: () => c.mutters, folk: { placed: c.does !== 'stroll', stop: { does: c.does } } });
};
const chat = { with: 'b', lines: ['one', 'two', 'three'] };
// runs it, and gives back every line in the order they came up, as [who, line]
const listen = (npcs, seconds, each = () => {}) => {
  const heard = [];
  let last = new Set();
  for (let t = 0; t < seconds; t += 1 / 30) {
    each(t);
    Chatter.update(1 / 30, null, npcs, null);
    const up = new Set(Chatter.talks.map((talk) => `${Chatter.speaker(talk).type.name}: ${talk.lines[talk.at]}`));
    for (const line of up) if (!last.has(line)) heard.push(line);
    last = up;
  }
  return heard;
};
const again = () => Object.assign(Chatter, { talks: [], now: 0, next: 0, said: new Map(), rested: new WeakMap() });

const a = who('a', 0, { chats: [chat] });
assert.deepStrictEqual(listen([a, who('b', 100)], 60), ['a: one', 'b: two', 'a: three'], 'they take turns, once, and it ends');
assert.strictEqual(Chatter.talks.length, 0);
assert.strictEqual(listen([a, who('b', 100)], 100).length, 3, 'and it comes round again later');

again();
assert.deepStrictEqual(listen([who('m', 0, { mutters: [['hot', 'cold']] })], 60), ['m: hot', 'm: cold'], 'a mutter can be a few lines');

again();
assert.deepStrictEqual(listen([a, who('b', CHATTER.far + 10)], 60), [], 'not with somebody too far off');
assert.deepStrictEqual(listen([a, who('b', CHATTER.near + 10, { does: 'stroll' })], 60), [], 'and nearer still if one is out strolling');
assert.deepStrictEqual(listen([a, who('c', 50)], 60), [], 'or with somebody else');
again();
const busy = (does) => who('a', 0, { does, chats: [{ ...chat, when: 'vend' }] });
assert.strictEqual(listen([busy('sweep'), who('b', 100)], 60).length, 0, 'or while it should be doing something else for it');
assert.strictEqual(listen([busy('vend'), who('b', 100)], 60).length, 3);

// talking to one yourself, or leaving the map, ends it
again();
const pair = [a, who('b', 100)];
listen(pair, 0.5);
assert.strictEqual(Chatter.talkOf(pair[1]), Chatter.talks[0]);
Object.assign(Dialogue, { active: true, npc: pair[1] });
listen(pair, 0.1);
assert.strictEqual(Chatter.talks.length, 0, 'you butted in');
assert.deepStrictEqual(listen([who('m', 0, { mutters: ['hm'] })], 30), [], 'nothing starts while you talk');
Object.assign(Dialogue, { active: false, npc: null });
again();
listen(pair, 0.5);
listen([], 0.1);
assert.strictEqual(Chatter.talks.length, 0, 'another map');

// a crowd
again();
const crowd = Array.from({ length: 20 }, (_, i) => who(`n${i}`, -475 + i * 50, { mutters: ['hello', 'goodbye'] }));
assert(listen(crowd, 60, () => {
  assert(Chatter.talks.length <= CHATTER.most, 'only so many at once');
  const xs = Chatter.talks.flatMap((talk) => talk.who.map((c) => c.x));
  xs.forEach((x, i) => xs.slice(i + 1).forEach((o) => assert(Math.abs(x - o) >= CHATTER.apart, "nobody's words on top of anyone's")));
}).length > 10, 'and it keeps going');

// ---------- the files ----------

const files = new Map(assetFolder('npcs'));
const market = asset('maps/marketplace.json').npcs;
for (const [name, { mutters = [], chats = [] }] of files) {
  for (const line of [...mutters.flat(), ...chats.flatMap((c) => c.lines)]) assert(typeof line === 'string' && line && line.length <= 60 && /^[ -~]+$/.test(line), `${name} has a line that's empty, long or has odd characters: ${line}`);
  for (const { with: other, lines } of chats) {
    assert(files.has(other) && other !== name, `${name} chats with "${other}", who isn't in npcs/`);
    assert(lines.length >= 2, `${name}'s chat with ${other} needs a line each`);
    // two who never move have to be close enough where they've been put
    const [here, there] = [name, other].map((n) => market.find((spawn) => spawn.type === n));
    if ([name, other].some((n) => ['stroll', 'tag', 'trail'].includes(files.get(n).does))) continue;
    assert(here && there && Math.hypot(here.col - there.col, here.row - there.row) * game.TILE < CHATTER.far, `${name} is too far from ${other} to chat`);
  }
}
