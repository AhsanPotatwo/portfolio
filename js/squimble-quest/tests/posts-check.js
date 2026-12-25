// checks posts (objects with a hitbox, objects.js): feet stop at the post's small box rather than its
// whole tile, walking past along the next tile doesn't touch it, walking into its edge steps round it
// (Character.slipRound()), square on it stops, and paths still treat its tile as solid (isSolid()).
// run it with node js/squimble-quest/tests/posts-check.js
// no output means it all passed
const assert = require('assert');
const { loadFighting } = require('./load');

const game = loadFighting({
  ENEMY_TYPES: {}, NPC_TYPES: {}, UIElement: class {},
  SoundBlocks: { carried: () => [] },
  TILE_TYPES: { floor: { name: 'floor', speed: 1 } },
  OBJECT_TYPES: { post: { width: 1, height: 1, solid: true, hitbox: [12, 8] }, crate: { width: 1, height: 1, solid: true },
    ruin: { width: 3, height: 1, solid: true, posts: [[-20, 0, 30, 10], [20, 6, 40, 12]] } },
}, ['tilemap.js']);
const { TileMap, Character, PLAYER, TILE, SLIP_ROUND } = game;

const map = new TileMap(0, 0, 20, 20, 'floor');
map.objects.push({ type: 'post', col: 10, row: 10 });
map.updateSolidCells();
const post = map.posts[0];
assert.strictEqual(JSON.stringify(post), JSON.stringify({ x: 10 * TILE + 10, y: 11 * TILE - 8, w: 12, h: 8 }), 'its box is in the middle at the front of its tile');
assert(map.isSolid(10, 10), 'paths still go round its tile');
assert(!map.blocksFeet(10, 10), 'but feet only stop at its box');

// more than one box (posts), for a foot that isn't square
const wide = new TileMap(0, 0, 20, 20, 'floor');
wide.objects.push({ type: 'ruin', col: 4, row: 4 });
wide.updateSolidCells();
assert.strictEqual(JSON.stringify(wide.posts), JSON.stringify([
  { x: 5.5 * TILE - 35, y: 5 * TILE - 10, w: 30, h: 10 }, { x: 5.5 * TILE, y: 5 * TILE - 18, w: 40, h: 12 },
]), 'each box is measured from the middle of its base, at the front');
assert(!wide.blocksFeet(5, 4), 'and feet only stop at them');

const world = { map, characters: [], enemies: [], arrows: [] };
const walker = (x, feetBottom) => {
  const who = Object.assign(new Character(x, 0, PLAYER), { hitParticles: null });
  who.y = feetBottom - who.h / 2;
  world.characters = [who];
  return who;
};
const walk = (who, move, seconds) => {
  for (let t = 0; t < seconds; t += 1 / 60) who.update({ move, aim: null, attack: false }, 1 / 60, { ...world, players: [who] });
};

// straight down onto its middle: stops on top of the box, inside its tile, not at the tile's edge
let who = walker(post.x + post.w / 2, 9 * TILE);
walk(who, { x: 0, y: 1 }, 1);
const feet = who.feetBox();
assert(Math.abs(feet.y + feet.h - post.y) < 0.01, `stops at the box (${feet.y + feet.h} vs ${post.y})`);
assert(Math.abs(who.x - (post.x + post.w / 2)) < 0.01, 'and doesn\'t slide off square on');

// from the side, level with it: a post is thinner than feet are deep, so it steps round
who = walker(8 * TILE, post.y + post.h);
walk(who, { x: 1, y: 0 }, 1);
assert(who.x > 12 * TILE, 'steps round a post from the side');

// along the row above its box, feet clear of it: walks straight past
who = walker(8 * TILE, post.y - 1);
walk(who, { x: 1, y: 0 }, 1);
assert(who.x > 12 * TILE, 'walks past above its foot');

// catching its top edge by a few px: steps up round it and carries on
who = walker(8 * TILE, post.y + 4);
walk(who, { x: 1, y: 0 }, 1);
assert(who.x > 12 * TILE, 'steps round a post it only catches the edge of');
assert(who.feetBox().y + who.feetBox().h <= post.y + 0.01, 'by going over it');

// walking down onto it a little off to the side: steps round sideways
who = walker(post.x + post.w + PLAYER.feetWidth / 2 - SLIP_ROUND + 4, 9 * TILE);
walk(who, { x: 0, y: 1 }, 1);
assert(who.y > 12 * TILE, 'steps round it going down too');

// a crate (no hitbox) still blocks its whole tile
map.objects.push({ type: 'crate', col: 10, row: 5 });
map.updateSolidCells();
assert(map.blocksFeet(10, 5), 'a solid object without a hitbox blocks its tile');
who = walker(8 * TILE, 6 * TILE - 2);
walk(who, { x: 1, y: 0 }, 1);
assert(Math.abs(who.feetBox().x + who.feetBox().w - 10 * TILE) < 0.01, 'stops at the crate\'s tile');

// rounding can leave feet a billionth of a px inside a box they've walked up to: it still stops them, all four
// ways, and doesn't let them through as if they'd been put on top of it
for (const [move, x, bottom] of [
  [{ x: 0, y: 1 }, post.x + post.w / 2, post.y + 1e-9],
  [{ x: 0, y: -1 }, post.x + post.w / 2, post.y + post.h + PLAYER.feetHeight - 1e-9],
  [{ x: 1, y: 0 }, post.x - PLAYER.feetWidth / 2 + 1e-9, post.y + post.h],
  [{ x: -1, y: 0 }, post.x + post.w + PLAYER.feetWidth / 2 - 1e-9, post.y + post.h],
]) {
  who = walker(x, bottom);
  const got = who.stopAtOthers(world, who.feetBox(), move.x ? 'x' : 'y', (move.x || move.y) * 5);
  assert(Math.abs(got) < 0.01, `still stopped going ${move.x}, ${move.y} from a hair inside (${got})`);
}

// put down right in a post, it can walk back out the way that's nearer, but not on through it
for (const [x, out] of [[post.x - 4, -1], [post.x + post.w + 4, 1]]) {
  who = walker(x, post.y + post.h);
  const feet = who.feetBox();
  assert.strictEqual(who.stopAtOthers(world, feet, 'x', out * 5), out * 5, 'out of a post');
  assert.strictEqual(who.stopAtOthers(world, feet, 'x', -out * 5), 0, 'not on through it');
}
