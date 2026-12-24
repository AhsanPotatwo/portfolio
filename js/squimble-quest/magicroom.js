// the place the magic door goes (maps/magic-room.json): bits of everywhere else floating in the sky, with a door on each.
// it's two tiles, by what they say for `magic` (tiles.js):
//   sky     nothing there. the sky shows through, and the ground beside it hangs over on rock
//   stone   a stepping stone that waits down in the dark and comes up as you get near. each plays a note when you
//           first tread on it, higher the further it is from the map's spawn, so a path's a little tune
// so making another island is painting any floor on the sky, with a door on it and stones to it.
//
// all of it's drawn before the tiles (drawWorld() in world.js), which have holes where these are. on a map with none
// it does nothing.
//
// multiplayer: stones only come up for this computer's player. it's only for show, they're floor either way

const MAGIC_ROOM = {
  folder: 'assets/squimble-quest/objects/magic/',
  // how much of the camera's way the sky keeps up with (1 is stuck to the screen), and its top and bottom colours,
  // for further out than its picture goes
  follow: 0.92,
  top: '#241c56',
  bottom: '#eda9c4',
  // the islands a long way off: where they are from the middle of the map (world px), how much of the camera's way they
  // keep up with, how fast they drift (px a second) and which of magic-far.png they are
  far: [[-390, -150, 0.8, 2.2, 1], [-150, -205, 0.86, 1.3, 3], [330, -190, 0.82, 1.8, 0], [120, 40, 0.88, 1.1, 1], [-300, 130, 0.72, 3, 2], [430, 90, 0.7, 3.4, 3]],
  farWide: 1300,
  // how far behind the ground's edge its rock starts, world px
  tuck: 10,
  // stones: how close you have to be, tiles, how far down they wait, world px, and the spring that brings them up
  near: 3.4,
  sunk: 34,
  spring: 130,
  damping: 15,
  // how hard one's trodden down, world px a second
  tread: 70,
  // notes they go up by, a step for every tile away
  scale: [0, 2, 4, 7, 9],
  pictures: 4,
};

// magic-under.png's pieces, by how far down the rock's got at their left and right (0 is the island's end)
const MAGIC_ROCK = { '0,1': [0], '1,2': [1], '2,2': [2, 3], '2,1': [4], '1,0': [5], '1,1': [6], '0,0': [7] };

const MagicRoom = {
  // what's on the map now: { map, edits, sky (is there any), under [{ x, y, frame }], stones [{ x, y, col, row, frame, down, speed }] }
  here: null,
  time: 0,
  // the stone they're on
  on: null,

  // the tiles that are sky and stones, found again when the map's changed
  look(map) {
    const { here } = this;
    if (here?.map === map && !Editor.active && here.edits === (map.edits ?? 0)) return here;
    const kind = (col, row) => TILE_TYPES[map.get(col, row)?.name]?.magic;
    const ground = (col, row) => Boolean(map.get(col, row)) && !kind(col, row);
    const now = { map, edits: map.edits ?? 0, sky: false, under: [], stones: [] };
    for (let row = map.top; row < map.top + map.rows; row++) {
      let from = null;
      for (let col = map.left; col <= map.left + map.cols; col++) {
        const is = kind(col, row);
        if (is) now.sky = true;
        if (is === 'stone') {
          const old = here?.map === map && here.stones.find((s) => s.col === col && s.row === row);
          now.stones.push(old || { col, row, ...stoneSpot(col, row), down: 1, speed: 0 });
        }
        // along the bottom of an island
        const edge = ground(col, row) && Boolean(kind(col, row + 1));
        if (edge) from ??= col;
        else if (from !== null) {
          now.under.push(...rockUnder(from, col, row, ground(from - 1, row), ground(col, row)));
          from = null;
        }
      }
    }
    this.here = now;
    return now;
  },

  // every frame while playing (sketch.js), once the player's moved
  update(dt, map, player) {
    const { stones, sky } = this.look(map);
    if (!sky) return;
    this.time += dt;
    const { near, spring, damping, tread, scale } = MAGIC_ROOM;
    const x = player.x;
    const y = player.y + feetBelowCentre(PLAYER);
    const on = stones.find((s) => s.col === map.colAt(x) && s.row === map.rowAt(y)) ?? null;
    for (const s of stones) {
      const rest = Math.hypot(s.x + TILE / 2 - x, s.y + TILE / 2 - y) < near * TILE ? 0 : 1;
      s.speed += ((rest - s.down) * spring - s.speed * damping) * dt;
      s.down += s.speed * dt;
    }
    if (on && on !== this.on) {
      on.speed += tread / MAGIC_ROOM.sunk;
      const away = Math.round(Math.hypot(on.x + TILE / 2 - map.spawn.x, on.y + TILE / 2 - map.spawn.y) / TILE);
      const note = scale[away % scale.length] + 12 * Math.floor(away / scale.length);
      playSound('magic-step', null, 'magic-room', { rate: 2 ** (note / 12) });
    }
    this.on = on;
  },

  // inside camera.begin/end, before the map
  draw(map, view) {
    const { sky, under, stones } = this.look(map);
    if (!sky) return;
    const middle = { x: (map.left + map.cols / 2) * TILE, y: (map.top + map.rows / 2) * TILE };
    const at = { x: (view.left + view.right) / 2, y: (view.top + view.bottom) / 2 };
    const seen = (x, y, w, h) => x < view.right && x + w > view.left && y < view.bottom && y + h > view.top;
    // how far a thing that keeps up with f of the camera's way has gone
    const gone = (f) => ({ x: gameCamera.pixelSnap(middle.x + (at.x - middle.x) * f), y: gameCamera.pixelSnap(middle.y + (at.y - middle.y) * f) });
    this.drawSky(view, gone(MAGIC_ROOM.follow));
    for (const [x, y, f, drift, frame] of MAGIC_ROOM.far) {
      const w = MAGIC_ROOM.farWide;
      const along = (((x + this.time * drift + w / 2) % w) + w) % w - w / 2;
      const to = gone(f);
      drawMagic('magic-far', 4, frame, gameCamera.pixelSnap(to.x + along), to.y + y, seen);
    }
    for (const { x, y, frame } of under) drawMagic('magic-under', 8, frame, x, y, seen);
    for (const s of stones) {
      // darker further down
      const shade = s.down > 0.7 ? 2 : s.down > 0.3 ? 1 : 0;
      drawMagic('magic-stone', MAGIC_ROOM.pictures * 3, s.frame + shade * MAGIC_ROOM.pictures, s.x, s.y + gameCamera.pixelSnap(s.down * MAGIC_ROOM.sunk), seen);
    }
  },

  drawSky(view, { x, y }) {
    noStroke();
    const wide = view.right - view.left;
    const art = magicArt('magic-sky', 1);
    const size = artLoaded(art) ? artDrawnSize(art) : { w: 0, h: 0 }; // art.js
    const top = y - size.h / 2;
    fill(MAGIC_ROOM.top);
    rect(view.left, view.top, wide, view.bottom - view.top);
    fill(MAGIC_ROOM.bottom);
    if (top + size.h < view.bottom) rect(view.left, top + size.h, wide, view.bottom - top - size.h);
    if (!size.w) return;
    for (let left = x - size.w / 2 - Math.ceil((x - size.w / 2 - view.left) / size.w) * size.w; left < view.right; left += size.w) {
      drawingContext.drawImage(art.img.canvas, left, top, size.w, size.h);
    }
  },
};

// where a stone's drawn and which picture it is: none sit quite square on their tile
function stoneSpot(col, row) {
  const h = tileHash(col, row); // tiles.js
  return { x: col * TILE + ((h >> 4) % 3 - 1) * ART_SCALE, y: row * TILE + ((h >> 8) % 4 - 1) * ART_SCALE, frame: h % MAGIC_ROOM.pictures };
}

const MAGIC_ART = {};
function magicArt(name, frames) {
  return getArt((MAGIC_ART[name] ??= { image: `${MAGIC_ROOM.folder}${name}.png`, frames, fps: 0 }), 'picture', name); // art.js
}

// a frame of one of the room's pictures, its top left at x, y
function drawMagic(name, frames, frame, x, y, seen) {
  const art = magicArt(name, frames);
  if (!artLoaded(art)) return;
  const { w, h } = artDrawnSize(art);
  if (!seen(x, y, w, h)) return;
  const { canvas } = art.img;
  drawingContext.drawImage(canvas, (canvas.width / frames) * frame, 0, canvas.width / frames, canvas.height, x, y, w, h);
}

// the rock under a run of ground from col `from` to before `to`, with sky under it. it gets deeper away from its
// ends, unless there's more ground beside one (leftOn, rightOn)
function rockUnder(from, to, row, leftOn, rightOn) {
  const deep = (edge) => Math.min(2, leftOn ? 2 : edge - from, rightOn ? 2 : to - edge);
  const pieces = [];
  for (let col = from; col < to; col++) {
    const frames = MAGIC_ROCK[`${deep(col)},${deep(col + 1)}`] ?? MAGIC_ROCK['2,2'];
    pieces.push({ x: col * TILE, y: (row + 1) * TILE - MAGIC_ROOM.tuck, frame: frames[(col - from) % frames.length] });
  }
  return pieces;
}
