// warps: tiles, or boxes of them, that move the player to another map or somewhere else on this one (doors, caves,
// manholes, trapdoors, secret passages, teleporters. "warp" is just what games usually call them).
// you place and link them in the editor's Triggers tab (editor.js). a warp to somewhere on the same
// map is a teleport, and only the player moves. maps stay how they were when you left them (loadMap()
// in sketch.js). a teleporter takes you apart and puts you back together (teleport.js).
//
// each warp on a map is { name, col, row, cols, rows, to, toWarp, activate, enemies }
//   name      what other warps link to. no two on the same map can share one
//   col, row  its top left tile. it can share its tiles with objects, enemies and npcs
//   cols, rows  how many tiles it covers, so one warp can fill a whole path or a double door
//   to        the name of the map it goes to (maps.js). '' goes nowhere, so you can only arrive there
//   toWarp    the warp you arrive at on that map. '' means its spawn
//   activate  'step' goes off when you step onto it. 'interact' needs E within WARP_REACH (KEYS
//             in config.js). 'teleport' needs it too, but only standing on the object on its tile (a
//             pad), and you arrive in the middle of the other end's. 'magic' is 'interact' at a
//             magic-door, which swallows you and spits you out (magicdoor.js)
//   enemies   true lets enemies that are chasing you follow you through (sendFollowers()), if they
//             can (canFollow())
//
// every warp is both a way out and a place to arrive, so a house needs two that lead to each other.
// links go by name, so moving a warp is fine, but renaming one breaks any links to it (warpProblem()).
//
// step warps only go off when the player steps onto them from outside, and the tile you arrive on
// counts as already stepped on, so arriving (and walking about on a big one) doesn't bounce you
// straight back.
//
// you arrive as far along the other end as you were along this one (alongWarp(), arriveOn()), so
// walking off the left side of a path comes out on the left side of the next, whatever their sizes.
//
// warps live on the map rather than in tiles or objects, because those can't store where to go. what
// shows you there's a warp is whatever's on its tile (a door or trapdoor object, a gap in a wall). an
// 'interact' warp works under a solid object, since WARP_REACH reaches it from the next tile.
//
// warps only move the player. other things you press E on (signs, levers) should be their own kind of
// trigger, a line in INTERACTABLES (interact.js) like chests and sound blocks

// how many px from the middle of your feet to the middle of an 'interact' warp's tile. it's more than
// a tile so it works from the tile in front, even if the warp's tile can't be walked on
const WARP_REACH = 40;

// only used in the editor. while playing, the tile and objects show where warps are
const WARP_COLOURS = {
  fill:   'rgba(179, 107, 255, 0.35)', // see-through so the tile shows
  edge:   '#b36bff',
  // where it goes doesn't exist (warpProblem())
  broken: '#ff6b6b',
};

const Warps = {
  // enemies following you to another map that are on their way. they aren't on either map until they
  // come out (sendFollowers())
  //
  // multiplayer: this, sendFollowers() and comeOut() all use the game's enemies and worldMap
  // (sketch.js), so they assume the one player is on one of the two maps. with rooms, a follower would
  // leave its room's enemies and join the other room's when it comes out, whoever's there
  followers: [],

  // loadMap() (sketch.js) and Player.respawn() call this after placing the player. their tile counts
  // as stepped on, so a step warp (or step sound block) there doesn't go off, and what E would have
  // used was by where they were (interact.js)
  arrived(player, map) {
    player.stepTile = feetTile(player, map);
    Interact.target = null;
  },

  // every frame while playing, after everyone's moved. sets off a step warp if the player just stepped
  // onto one. player.stepTile (player.js) is the tile their feet were on last frame, so standing on one
  // or walking from one of its tiles to another does nothing. SoundBlocks.checkStep() (soundblocks.js) reads it too, so it has to go first
  checkStep(player, map) {
    const [col, row] = feetTile(player, map);
    const [lastCol, lastRow] = player.stepTile ?? [];
    if (col === lastCol && row === lastRow) return;
    player.stepTile = [col, row];
    const warp = map.warpAt(col, row);
    if (warp && warp.activate === 'step' && warp !== map.warpAt(lastCol, lastRow)) this.use(warp, player);
  },

  // the 'teleport' warp they're standing on, or the closest 'interact' one within WARP_REACH of the feet,
  // that goes somewhere, or null
  inReach(player, map) {
    const out = map.warps.filter((warp) => warp.to);
    return out.find((warp) => warp.activate === 'teleport' && !Teleport.now && onPad(player, warp, map)) // teleport.js
      ?? closestInReach(player, out.filter((warp) => usesDoor(warp)).flatMap(warpTiles))?.warp ?? null;
  },

  // `player` uses it. if where it goes is broken they stay put and a message says why
  use(warp, player) {
    if (!warp.to) return;
    const problem = warpProblem(warp);
    if (problem) {
      showMessage(`This warp is broken: ${problem}`); // hud.js
      console.warn(`The warp "${warp.name}" is broken: ${problem}.`);
      return;
    }
    if (warp.activate === 'teleport') Teleport.start(warp, player); // it calls go() when they've gone
    else if (warp.activate === 'magic') MagicDoor.start(warp, player); // so does it, magicdoor.js
    else this.go(warp, player);
  },

  // `player` goes through
  //
  // multiplayer: it takes a player, but loadMap() moves the game's own player and the whole world with
  // them (sketch.js). the message is only for whoever used it
  go(warp, player) {
    // from where they are now, since they might walk on a bit
    const along = alongWarp(warp, player.x, player.y + feetBelowCentre(player.settings));
    // falling through space first if where it goes isn't loaded yet (falling.js), walking on into one they stepped on
    Falling.through(warp.to, () => {
      this.sendFollowers(warp, player);
      loadMap(warp.to, warp.toWarp, along); // in sketch.js
    }, false, warp.activate === 'step' ? Input.direction() : undefined);
  },

  // enemies chasing `player` follow them through, if canFollow() says they can. each one takes as long
  // as it would to walk there in a straight line, plus its doorOpenTime (enemies.js) for E warps, and
  // then comes out the other end (comeOut()). on the same map they actually walk there
  // (Enemy.update() in enemy.js). to another map they can't, because maps the player isn't on stand
  // still, so they leave now and wait in followers.
  // chasing means enemy.chasing (sensePlayer() in enemies.js). enemies and worldMap are the game's
  // (sketch.js)
  sendFollowers(warp, player) {
    const chasing = enemies.filter((enemy) => !enemy.following && enemy.chasing === player && enemy.speed > 0 && canFollow(enemy, warp));
    for (const enemy of chasing) {
      const feetY = enemy.y + feetBelowCentre(enemy.settings);
      const { x, y } = nearestOnWarp(warp, enemy.x, feetY);
      const walk = Math.hypot(x - enemy.x, y - feetY) / enemy.speed;
      const open = usesDoor(warp) ? enemy.type.doorOpenTime : 0;
      enemy.following = { warp, time: walk + open, along: alongWarp(warp, x, y) };
    }
    if (getMap(warp.to) === worldMap) return;
    this.followers.push(...chasing);
    enemies = enemies.filter((enemy) => !chasing.includes(enemy));
  },

  // every frame while playing: counts down the followers on their way, and brings out any that arrive
  update(dt) {
    for (const enemy of this.followers) {
      enemy.following.time -= dt;
      if (enemy.following.time <= 0) this.comeOut(enemy);
    }
  },

  // a follower comes out where its warp leads. this is the moment it goes through, so a door opening
  // (an animation or sound) would start here. it joins enemies if the player's on that map, otherwise
  // it goes in the characters that map is keeping (loadMap() in sketch.js)
  comeOut(enemy) {
    const { warp, along } = enemy.following;
    enemy.following = null;
    this.followers = this.followers.filter((other) => other !== enemy);
    const map = getMap(warp.to);
    const arrive = map.warp(warp.toWarp);
    if (arrive) {
      const { col, row } = arriveOn(arrive, map, along);
      enemy.placeFeetOnTile(col, row);
    } else {
      // the spawn is the player's middle, so find the tile under their feet
      enemy.placeFeetOnTile(map.colAt(map.spawn.x), map.rowAt(map.spawn.y + feetBelowCentre(PLAYER)));
    }
    if (map === worldMap) {
      if (!enemies.includes(enemy)) enemies.push(enemy);
    } else {
      // a map that's been opened from a file since then doesn't have kept characters yet, and will
      // make its own
      map.characters?.enemies.push(enemy);
    }
  },

  // the E over a warp you can reach (interact.js), or over your head on a teleporter, since you're in
  // front of it. world positions (before camera.end())
  drawPrompt(warp) {
    if (warp.activate === 'teleport') return drawKeyPrompt(player.x, player.y - player.h / 2 - 16, 'Teleport');
    drawKeyPrompt((warp.col + warp.cols / 2) * TILE, warp.row * TILE - 4); // npc.js
  },
};

// is it a door you press E at?
function usesDoor(warp) {
  return warp.activate === 'interact' || warp.activate === 'magic';
}

// every tile a warp covers, as { col, row, warp }
function warpTiles(warp) {
  const tiles = [];
  for (let row = warp.row; row < warp.row + warp.rows; row++) {
    for (let col = warp.col; col < warp.col + warp.cols; col++) tiles.push({ col, row, warp });
  }
  return tiles;
}

// do two boxes of tiles ({ col, row, cols, rows }) share any?
function tilesOverlap(a, b) {
  return a.col < b.col + b.cols && b.col < a.col + a.cols && a.row < b.row + b.rows && b.row < a.row + a.rows;
}

// the closest spot on a warp to a world position, at least half a tile in from its edges
function nearestOnWarp(warp, x, y) {
  const nearest = (at, start, size) => Math.min(Math.max(at, (start + 0.5) * TILE), (start + size - 0.5) * TILE);
  return { x: nearest(x, warp.col, warp.cols), y: nearest(y, warp.row, warp.rows) };
}

// how far across and down a warp a world position is, 0 to 1 each. always the middle of a side that's
// only one tile, where it'd just be which edge you stepped over
function alongWarp(warp, x, y) {
  const along = (at, start, size) => (size === 1 ? 0.5 : Math.min(Math.max((at / TILE - start) / size, 0), 1));
  return { x: along(x, warp.col, warp.cols), y: along(y, warp.row, warp.rows) };
}

// where to arrive on a warp, coming from `along` (alongWarp()) the one that led here, or its middle.
// { col, row } like a tile, but it can be part way between two. if something solid's in the way it's
// the closest of its tiles that's free
function arriveOn(warp, map, along = { x: 0.5, y: 0.5 }) {
  // to 1/100 of a tile, so rounding errors don't count as touching the next one
  const place = (start, size, t) => start + Math.round(Math.min(Math.max(t * size - 0.5, 0), size - 1) * 100) / 100;
  const col = place(warp.col, warp.cols, along.x);
  const row = place(warp.row, warp.rows, along.y);
  const tiles = warpTiles(warp);
  const free = tiles.filter((tile) => !map.isSolid(tile.col, tile.row));
  const under = tiles.filter((tile) => Math.abs(tile.col - col) < 1 && Math.abs(tile.row - row) < 1);
  if (free.length === 0 || under.every((tile) => free.includes(tile))) return { col, row };
  const distance = (tile) => Math.hypot(tile.col - col, tile.row - row);
  const closest = free.reduce((best, tile) => (distance(tile) < distance(best) ? tile : best));
  return { col: closest.col, row: closest.row };
}

// can `enemy` follow the player through `warp`? the one place that decides, so new rules go here (a
// locked door, a hole too small for big enemies, a key it has to carry...). the warp has to let
// enemies through (its enemies box), the enemy has to follow through warps (followsThroughWarps, its
// kind's or its spawn's, enemy.js), and an E warp counts as a door, so it has to be able to open
// doors (doorOpenTime isn't null, enemies.js)
function canFollow(enemy, warp) {
  if (!warp.enemies || !enemy.followsThroughWarps) return false;
  return !usesDoor(warp) || enemy.type.doorOpenTime !== null;
}

// [col, row] of the tile under the player's feet right now. like player.tileCol/tileRow
// (character.js), except those only update when they move. so after dying and respawning in the
// middle of a frame they'd still have the tile you died on, which made the respawn tile look like you
// just stepped onto it, and sent you back out the warp you arrived by
function feetTile(player, map) {
  return [map.colAt(player.x), map.rowAt(player.y + feetBelowCentre(player.settings))];
}

// the closest of `things` (anything with a col and row) within WARP_REACH of the player's feet, or
// null. used for everything you press E on that sits on a tile (INTERACTABLES, interact.js)
function closestInReach(player, things) {
  const feetX = player.x;
  const feetY = player.y + feetBelowCentre(player.settings);
  let closest = null;
  let closestDistance = WARP_REACH;
  for (const thing of things) {
    const distance = Math.hypot((thing.col + 0.5) * TILE - feetX, (thing.row + 0.5) * TILE - feetY);
    if (distance <= closestDistance) {
      closest = thing;
      closestDistance = distance;
    }
  }
  return closest;
}

// what's wrong with where a warp goes, as a sentence, or null if nothing is. used when warping, for
// the red markers in the editor, and by checkAllWarps()
function warpProblem(warp) {
  if (!warp.to) return null;
  // builds the map the first time it's asked for, then keeps it (maps.js)
  const map = getMap(warp.to);
  if (!map) return `there's no map called "${warp.to}"`;
  if (warp.toWarp && !map.warp(warp.toWarp)) return `the map "${warp.to}" has no warp called "${warp.toWarp}"`;
  return null;
}

// the names of a map's warps, for the editor's "arrive at" picker
function warpNamesOn(mapName) {
  return getMap(mapName)?.warps.map((warp) => warp.name) ?? [];
}

// console warnings for every broken warp on every map. runs once after the maps load (sketch.js).
// shortcut: builds every map to read its warps, fine until there are lots of big maps
function checkAllWarps() {
  for (const name of Object.keys(MAPS)) {
    for (const warp of getMap(name).warps) {
      const problem = warpProblem(warp);
      if (problem) console.warn(`The warp "${warp.name}" on the map "${name}" is broken: ${problem}.`);
    }
  }
}

// the editor's marker: a see-through purple box (red if it's broken), an E if it opens with E, and
// its name above it. px is one screen pixel (Editor.drawCursor())
function drawWarpMarker(warp, px) {
  const x = warp.col * TILE;
  const y = warp.row * TILE;
  const colour = warpProblem(warp) ? WARP_COLOURS.broken : WARP_COLOURS.edge;
  drawWarpBox(x, y, warp.cols * TILE, warp.rows * TILE, colour, warp.activate !== 'step', px);

  // its name, with a dark outline so it shows up on anything
  fill(255);
  stroke(0, 0, 0, 200);
  strokeWeight(3 * px);
  setText(10, BOLD, CENTER, BOTTOM);
  text(warp.name, x + (warp.cols * TILE) / 2, y - 2);
  noStroke();
}

// the marker's box, which is also the warp's picture in the editor palette
function drawWarpBox(x, y, w, h, colour, showE, px = 1) {
  fill(WARP_COLOURS.fill);
  stroke(colour);
  strokeWeight(2 * px);
  rect(x + px, y + px, w - 2 * px, h - 2 * px, 3);
  if (showE) {
    noStroke();
    fill(255);
    setText(Math.min(w, h) * 0.5, BOLD, CENTER, CENTER);
    text('E', x + w / 2, y + h / 2 + 1);
  }
}
