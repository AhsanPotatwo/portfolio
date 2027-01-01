// what's behind a map: the picture its empty tiles are holes onto (a sky, a starry night), for places that float. a
// map names one ("background" in its file, or Background in the editor's New map and Atmosphere boxes) and then:
//   empty tiles   are open air. nobody can walk there, but you see and shoot across it (openAir() in tilemap.js)
//   ground        hangs over the air below it on rock, by itself (rockUnder())
// so making an island is painting any floor on an empty map. on a map with no background, empty tiles are walls of
// nothing, like round a room.
//
// each is a file in assets/squimble-quest/backgrounds/ with the settings in BACKGROUND_DEFAULTS that differ, its
// pictures in pictures/ there. the smallest one's { "image": "stars.png", "repeat": "both" }.
//
// it draws tiles that rise too (`rises` in tiles.js), stepping stones: they wait down in the dark and come up as you
// get near. any map can have them.
//
// all of it's drawn before the other tiles (drawWorld() in world.js).
//
// multiplayer: tiles only rise for this computer's player. it's only for show, they're floor either way

const BACKGROUND_DEFAULTS = {
  // its picture, at the art's own size
  image: null,
  // "across" goes on for ever sideways, with a top and a bottom (a sky). "both" goes on every way (stars, water)
  repeat: 'across',
  // how much of the camera's way it keeps up with: 1 is stuck to the screen, so very far off, and 0 is by the ground
  follow: 0.92,
  // the colours above and below an "across" one's picture, for when more than that's on screen
  top: '#000000',
  bottom: '#000000',
  // what tiles that rise fade to, waiting down there
  deep: '#000000',
  // the rock ground hangs on: 8 pieces side by side, by BACKGROUND_ROCK. null for none
  under: null,
  // things floating a long way off: { image, frames (how many are side by side in it), things }, each thing
  // { frame, x, y (world px from the middle), follow, drift (px a second sideways) }. they come round again every
  // BACKGROUND.wide and tall, so there are some however big the map gets. null for none
  far: null,
  // more pictures in front of it, back to front, each closer than the last, so they slide past one another as you walk
  // (a skyline). each is { image, follow, x, y (world px its middle's moved), drift (px a second sideways), every (world
  // px from one to the next, its own width if it isn't said) }. what's under one's picture is `bottom`
  layers: [],
  // other pictures for other times of day: [{ at (the hour), pictures, top, bottom }] in order. each time's is the same
  // file with that on its end ("-day": sky.png is sky-day.png), so one of all of its pictures, or as they are if it isn't
  // said. it fades from one to the next between their hours. null and it's always the same
  hours: null,
  // it's as bright as it's painted, whatever the time (a city's windows). false and it's lit like the ground is
  lit: false,
};

const BACKGROUND = {
  folder: `${DATA_FOLDER}${DATA_KINDS.background}pictures/`,
  wide: 1300,
  tall: 760,
  // how far behind the ground's edge its rock starts, world px
  tuck: 10,
};

// tiles that rise
const RISING = {
  // how close you have to be, tiles, how far down they wait, world px, and the spring that brings them up
  near: 3.4,
  sunk: 34,
  spring: 130,
  damping: 15,
  // how hard one's trodden down, world px a second
  tread: 70,
  // how faded they are: nearly up, on the way, and right down
  fade: [0, 0.35, 0.62],
  // treadSound's notes, semitones up, a step for every tile along. it goes up and back down, so it never gets high
  notes: [0, 2, 4, 7, 9, 7, 4, 2],
  // seconds between them at least, or running along a path is a racket
  quiet: 0.45,
};

// the rock's pieces, by how far down it's got at their left and right (0 is the island's end)
const BACKGROUND_ROCK = { '0,1': [0], '1,2': [1], '2,2': [2, 3], '2,1': [4], '1,0': [5], '1,1': [6], '0,0': [7] };

const BACKGROUNDS = {};

DataFiles.register('background', {
  define: (name, settings) => defineType(BACKGROUNDS, BACKGROUND_DEFAULTS, 'background', name, settings), // utils.js
  // so they're there by the time anyone sees one
  loaded: () => {
    for (const { image, under, far, layers, hours } of Object.values(BACKGROUNDS)) {
      for (const file of [image, ...layers.map((l) => l.image)]) if (file) for (const time of hours ?? [{}]) backgroundArt(timedPicture(file, time), 1);
      for (const file of [under, far?.image]) if (file) backgroundArt(file, 1);
    }
  },
});

// a map's background, or null: the atmosphere box's pick while that's open (map.backgroundDraft), or its own
function backgroundOf(map) {
  return BACKGROUNDS[map.backgroundDraft ?? map.background] ?? null;
}

// picture file at one of its background's hours
function timedPicture(file, { pictures = '' }) {
  return file.replace(/(?=\.\w+$)/, pictures);
}

// which of its hours a background's at: [the last one, the next, how far it's faded to that, 0 to 1]
function backgroundTime({ hours }, hour) {
  if (!hours) return [{}, {}, 0];
  const next = hours.findIndex((h) => h.at > hour);
  const to = hours[Math.max(0, next)];
  const from = hours[next < 1 ? hours.length - 1 : next - 1];
  const long = (to.at - from.at + 24) % 24 || 24;
  const t = ((hour - from.at + 24) % 24) / long;
  return [from, to, to.pictures === from.pictures ? 0 : t * t * (3 - 2 * t)];
}

const Backgrounds = {
  // what's on the map now: { map, stamp, rock [{ x, y, frame }], rising [{ x, y, col, row, type, down, speed }] }
  here: null,
  time: 0,
  // the rising tile they're on, and when one last made a sound
  on: null,
  rang: -Infinity,

  // the ground's edges and the tiles that rise, found again when the map's changed
  look(map) {
    const { here } = this;
    if (here?.map === map && here.stamp === map.stamp) return here;
    const ground = (col, row) => {
      const type = map.get(col, row);
      return Boolean(type) && !type.rises;
    };
    const now = { map, stamp: map.stamp, rock: [], rising: [] };
    for (let row = map.top; row < map.top + map.rows; row++) {
      let from = null;
      for (let col = map.left; col <= map.left + map.cols; col++) {
        const type = map.get(col, row);
        if (type?.rises) {
          const old = here?.map === map && here.rising.find((s) => s.col === col && s.row === row);
          now.rising.push({ ...(old || { col, row, ...risingSpot(col, row), down: 1, speed: 0 }), type });
        }
        // along the bottom of an island
        if (ground(col, row) && !ground(col, row + 1)) from ??= col;
        else if (from !== null) {
          now.rock.push(...rockUnder(from, col, row, ground(from - 1, row), ground(col, row)));
          from = null;
        }
      }
    }
    this.here = now;
    return now;
  },

  // every frame while playing (sketch.js), once the player's moved
  update(dt, map, player) {
    this.time += dt;
    const { rising } = this.look(map);
    if (!rising.length) return;
    const { near, spring, damping, tread, sunk, notes, quiet } = RISING;
    const x = player.x;
    const y = player.y + feetBelowCentre(PLAYER);
    const on = rising.find((s) => s.col === map.colAt(x) && s.row === map.rowAt(y)) ?? null;
    for (const s of rising) {
      const rest = Math.hypot(s.x + TILE / 2 - x, s.y + TILE / 2 - y) < near * TILE ? 0 : 1;
      s.speed += ((rest - s.down) * spring - s.speed * damping) * dt;
      s.down += s.speed * dt;
    }
    if (on && on !== this.on) {
      on.speed += tread / sunk;
      const { treadSound } = on.type;
      if (treadSound && this.time - this.rang >= quiet) {
        this.rang = this.time;
        const along = (((on.col + on.row) % notes.length) + notes.length) % notes.length;
        playSound(treadSound, null, 'tread', { rate: 2 ** (notes[along] / 12) });
      }
    }
    this.on = on;
  },

  // the sheet the world's being drawn on (worldCanvas() in sketch.js), or null straight on the screen. the camera's
  // whole px of it shake what's slow and far off back and forth, so that's laid on the screen again where it really is
  // (lay())
  sheet: null,
  // scratch pictures at least as big as the sheet: what's far off, and what's in front of it. they only grow, as the
  // sheet's another size every frame of a zoom
  apart: null,
  // the world px its picture's off the sheet's grid. what else is far off goes on its grid, not the ground's
  off: { x: 0, y: 0 },
  // it settles onto the ground's grid once the camera stops, like Steady in sketch.js: where it was, and how much of
  // `off` is left, 0 to 1
  still: { x: 0, y: 0, much: 0 },

  // over the sheet on the screen, whose corner's at x, y: what's far off where it really is, then the rest again.
  // people are who might be stood in front of it
  lay(x, y, map, view, people) {
    if (!this.sheet) return;
    const { zoom, x: cx, y: cy } = gameCamera;
    const moved = Math.abs(cx - this.still.x) + Math.abs(cy - this.still.y) > 0.01;
    const much = moved ? 1 : approach(this.still.much, 0, Steady.settle, deltaTime / 1000); // utils.js
    this.still = { x: cx, y: cy, much };
    const [offX, offY] = [this.off.x, this.off.y].map((v) => gameCamera.pixelSnap(v * much) * zoom);
    if (!offX && !offY) return;
    const { canvas } = this.sheet;
    const { width: cols, height: rows } = canvas;
    const [far, front] = this.scratch(cols, rows);
    this.drawOpen(far, map, view, people);
    const onto = (g, op, from) => {
      g.drawingContext.globalCompositeOperation = op;
      g.drawingContext.drawImage(from, 0, 0);
      g.drawingContext.globalCompositeOperation = 'source-over';
    };
    onto(front, 'source-over', canvas);
    onto(front, 'destination-out', far.canvas);
    onto(far, 'source-in', canvas);
    const [w, h] = [cols * ART_SCALE * zoom, rows * ART_SCALE * zoom];
    const ctx = drawingContext;
    const smooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(far.canvas, 0, 0, cols, rows, x + offX, y + offY, w, h);
    ctx.drawImage(front.canvas, 0, 0, cols, rows, x, y, w, h);
    ctx.imageSmoothingEnabled = smooth;
  },

  scratch(w, h) {
    const had = this.apart?.[0];
    if (!had || had.width < w || had.height < h) {
      const [wide, tall] = [Math.max(w, had?.width ?? 0), Math.max(h, had?.height ?? 0)];
      this.apart?.forEach((g) => g.remove());
      this.apart = [0, 1].map(() => lightGraphics(wide, tall)); // lighting.js
    }
    for (const g of this.apart) g.drawingContext.clearRect(0, 0, g.width, g.height);
    return this.apart;
  },

  // the shape of what's far off on g, a px for each of the sheet's: everywhere, less what's in front of it
  drawOpen(g, map, view, people) {
    const density = this.sheet.pixelDensity();
    // with the sheet's px, so everything rounds to the same ones
    drawingInto({ _renderer: g._renderer, _pixelDensity: density, drawingContext: g.drawingContext }, () => { // lighting.js
      const ctx = drawingContext;
      push();
      ctx.setTransform(density, 0, 0, density, 0, 0);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, GAME_W + 8, GAME_H + 8);
      ctx.globalCompositeOperation = 'destination-out';
      const { chunks, sx, sy } = TileCache.drawn; // tilemap.js
      for (const layer of ['base', 'pieces']) TileCache.drawLayer(chunks, layer, sx, sy);
      gameCamera.begin();
      // what isn't in those
      const fillTile = (col, row) => ctx.fillRect(col * TILE, row * TILE, TILE, TILE);
      for (const c of chunks) for (const [col, row] of c.animated) fillTile(col, row);
      map.eachTileWith('liquid', map.colAt(view.left), map.colAt(view.right), map.rowAt(view.top), map.rowAt(view.bottom), fillTile);
      this.drawNear(map, view);
      const seen = seenIn(view);
      const over = ({ x0, y0, x1, y1 }) => seen(x0, y0, x1 - x0, y1 - y0) && this.open(map, { left: x0, top: y0, right: x1, bottom: y1 });
      for (const o of map.builtObjects()) if (!OBJECT_TYPES[o.type].plant && over(map.objectBox(o))) map.drawObject(o, view, false);
      for (const c of people) {
        const r = c.drawnReach();
        if (!c.dead && over({ x0: c.x - r, y0: c.y - r, x1: c.x + r, y1: c.y + r })) c.drawBody();
      }
      gameCamera.end();
      pop();
    });
  },

  // whether any of it shows in a box (view), world px
  open(map, view) {
    const right = map.colAt(view.right) + 1;
    const bottom = map.rowAt(view.bottom) + 1;
    for (let row = map.rowAt(view.top) - 1; row <= bottom; row++) {
      for (let col = map.colAt(view.left) - 1; col <= right; col++) {
        const type = map.get(col, row);
        if (!type || type.rises) return true;
      }
    }
    return false;
  },

  // onto its picture's grid
  snap(value, axis) {
    return gameCamera.pixelSnap(value - this.off[axis]);
  },

  // inside camera.begin/end, before the map
  draw(map, view) {
    const back = backgroundOf(map);
    if (!back || !this.open(map, view)) this.sheet = null;
    if (!back) {
      this.apart?.forEach((g) => g.remove());
      this.apart = null;
    }
    if (back) {
      const [from, to, faded] = backgroundTime(back, Lighting.hourOn(map));
      // the next hour's over the last's, as solid as it's got. they're the same shapes
      const both = (draw) => {
        draw(from);
        if (faded < 0.01) return;
        drawingContext.globalAlpha = faded;
        draw(to);
        drawingContext.globalAlpha = 1;
      };
      both((time) => this.drawPicture(back, map, view, time));
      for (const layer of back.layers) both((time) => this.drawLayer(layer, map, view, time));
      this.drawFar(back, map, view, seenIn(view));
    }
    this.drawNear(map, view);
  },

  // the rock under the ground, and the tiles that rise
  drawNear(map, view) {
    const back = backgroundOf(map);
    const { rock, rising } = this.look(map);
    const seen = seenIn(view);
    if (back?.under) for (const { x, y, frame } of rock) drawBackgroundFrame(back.under, 8, frame, x, y, seen);
    for (const s of rising) {
      // all up in the editor, to see what you're painting
      const down = Editor.active ? 0 : s.down;
      const w = TILE;
      const img = tileImageAt(s.type, s.col, s.row); // tiles.js
      const h = img ? (TILE * img.height) / img.width : TILE;
      const y = s.y + gameCamera.pixelSnap(down * RISING.sunk);
      if (!seen(s.x, y, w, h)) continue;
      if (!img) {
        fill(s.type.fill);
        rect(s.x, y, w, h);
        continue;
      }
      const fade = RISING.fade[down > 0.7 ? 2 : down > 0.3 ? 1 : 0];
      drawingContext.drawImage(fade ? fadedPicture(img.canvas, back?.deep ?? BACKGROUND_DEFAULTS.deep, fade) : img.canvas, s.x, y, w, h);
    }
  },

  // where the middle of something that keeps up with `follow` of the camera's way is
  middle(map, view, follow) {
    const along = (low, high, from, size) => {
      const mid = (from + size / 2) * TILE;
      return mid + ((low + high) / 2 - mid) * follow;
    };
    return { x: along(view.left, view.right, map.left, map.cols), y: along(view.top, view.bottom, map.top, map.rows) };
  },

  drawPicture(back, map, view, time) {
    noStroke();
    const wide = view.right - view.left;
    const tall = view.bottom - view.top;
    const both = back.repeat === 'both';
    const art = back.image && backgroundArt(timedPicture(back.image, time), 1);
    const size = art && artLoaded(art) ? artDrawnSize(art) : { w: 0, h: 0 }; // art.js
    let { x, y } = this.middle(map, view, back.follow);
    // it stops at its own top and bottom, so a very tall map doesn't run out of sky
    const spare = Math.max(0, (size.h - tall) / 2);
    const mid = (view.top + view.bottom) / 2;
    if (!both) y = Math.max(mid - spare, Math.min(mid + spare, y));
    this.off = this.sheet ? { x: x - gameCamera.pixelSnap(x), y: y - gameCamera.pixelSnap(y) } : { x: 0, y: 0 };
    x = this.snap(x, 'x');
    y = this.snap(y, 'y');
    const top = y - size.h / 2;
    if (!both || !size.w) {
      fill(time.top ?? back.top);
      rect(view.left, view.top, wide, tall);
      fill(time.bottom ?? back.bottom);
      if (top + size.h < view.bottom) rect(view.left, Math.max(view.top, top + size.h), wide, view.bottom - Math.max(view.top, top + size.h));
    }
    if (!size.w) return;
    const first = (at, from, step) => at - Math.ceil((at - from) / step) * step;
    for (let row = both ? first(top, view.top, size.h) : top; row < view.bottom; row += size.h) {
      for (let left = first(x - size.w / 2, view.left, size.w); left < view.right; left += size.w) drawingContext.drawImage(art.img.canvas, left, row, size.w, size.h);
      if (!both) break;
    }
  },

  drawLayer({ image, follow = 0.8, x = 0, y = 0, drift = 0, every }, map, view, time) {
    const art = backgroundArt(timedPicture(image, time), 1);
    if (!artLoaded(art)) return;
    const { w, h } = artDrawnSize(art);
    const mid = this.middle(map, view, follow);
    const top = this.snap(mid.y + y - h / 2, 'y');
    if (top >= view.bottom || top + h <= view.top) return;
    const step = every ?? w;
    const from = this.snap(mid.x + x + this.time * drift - w / 2, 'x');
    for (let left = from - Math.floor((from + w - view.left) / step) * step; left < view.right; left += step) drawingContext.drawImage(art.img.canvas, left, top, w, h);
  },

  // on a map whose background's lit, its empty tiles: fn(x, y, w, h) for each run of them in the view
  eachOpen(map, view, fn) {
    if (!backgroundOf(map)?.lit) return;
    const right = map.colAt(view.right);
    for (let row = Math.max(map.top, map.rowAt(view.top)); row <= Math.min(map.top + map.rows - 1, map.rowAt(view.bottom)); row++) {
      let from = null;
      for (let col = map.colAt(view.left); col <= right + 1; col++) {
        const open = col <= right && !map.get(col, row);
        if (open) from ??= col;
        else if (from !== null) {
          fn(from * TILE, row * TILE, (col - from) * TILE, TILE);
          from = null;
        }
      }
    }
  },

  drawFar(back, map, view, seen) {
    const { wide, tall } = BACKGROUND;
    // v, or however many `size`s from it is nearest to `mid`
    const nearest = (v, mid, size) => v - Math.round((v - mid) / size) * size;
    for (const thing of back.far?.things ?? []) {
      const { x, y } = this.middle(map, view, thing.follow ?? back.follow);
      const left = nearest(x + thing.x + this.time * (thing.drift ?? 0), (view.left + view.right) / 2, wide);
      const top = nearest(y + thing.y, (view.top + view.bottom) / 2, tall);
      drawBackgroundFrame(back.far.image, back.far.frames ?? 1, thing.frame ?? 0, this.snap(left, 'x'), this.snap(top, 'y'), seen);
    }
  },
};

// whether a box shows in view
function seenIn(view) {
  return (x, y, w, h) => x < view.right && x + w > view.left && y < view.bottom && y + h > view.top;
}

// where a rising tile's drawn: none sit quite square on their tile
function risingSpot(col, row) {
  const h = tileHash(col, row); // tiles.js
  return { x: col * TILE + ((h >> 4) % 3 - 1) * ART_SCALE, y: row * TILE + ((h >> 8) % 4 - 1) * ART_SCALE };
}

const BACKGROUND_ART = {};
function backgroundArt(file, frames) {
  return getArt((BACKGROUND_ART[`${file} ${frames}`] ??= { image: BACKGROUND.folder + file, frames, fps: 0 }), 'background', file); // art.js
}

// a frame of one of its sheets, its top left at x, y
function drawBackgroundFrame(file, frames, frame, x, y, seen) {
  const art = backgroundArt(file, frames);
  if (!artLoaded(art)) return;
  const { w, h } = artDrawnSize(art);
  if (!seen(x, y, w, h)) return;
  const { canvas } = art.img;
  drawingContext.drawImage(canvas, (canvas.width / frames) * frame, 0, canvas.width / frames, canvas.height, x, y, w, h);
}

// a copy of a picture's canvas `amount` (0 to 1) of the way to a colour. made again if the picture's painted again
// (canvas.stamp, mapcolours.js), and all of them once the graphics card's reset (remakePictures() in art.js)
let fadedPictures = new WeakMap();
function fadedPicture(canvas, colour, amount) {
  if (!fadedPictures.has(canvas)) fadedPictures.set(canvas, {});
  const kept = fadedPictures.get(canvas);
  const key = `${colour} ${amount}`;
  if (kept[key] && kept[key].from === canvas.stamp) return kept[key].canvas;
  const copy = document.createElement('canvas');
  copy.width = canvas.width;
  copy.height = canvas.height;
  const ctx = copy.getContext('2d');
  ctx.drawImage(canvas, 0, 0);
  ctx.globalCompositeOperation = 'source-atop';
  ctx.globalAlpha = amount;
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, copy.width, copy.height);
  kept[key] = { from: canvas.stamp, canvas: copy };
  return copy;
}

// the rock under a run of ground from col `from` to before `to`, with nothing under it. it gets deeper away from its
// ends, unless there's more ground beside one (leftOn, rightOn)
function rockUnder(from, to, row, leftOn, rightOn) {
  const deep = (edge) => Math.min(2, leftOn ? 2 : edge - from, rightOn ? 2 : to - edge);
  const pieces = [];
  for (let col = from; col < to; col++) {
    const frames = BACKGROUND_ROCK[`${deep(col)},${deep(col + 1)}`] ?? BACKGROUND_ROCK['2,2'];
    pieces.push({ x: col * TILE, y: (row + 1) * TILE - BACKGROUND.tuck, frame: frames[(col - from) % frames.length] });
  }
  return pieces;
}

// a Picker for a map's background, each with a bit of its picture (New map in editor.js, and atmosphere.js)
function backgroundPicker(value) {
  return new Picker({
    w: 180,
    choices: [...new Set(['', ...Object.keys(BACKGROUNDS), value])],
    value,
    label: (name) => (!name ? 'none' : BACKGROUNDS[name] ? name : `${name} (missing)`),
    art: (name, x, y, size) => {
      const { image, top } = BACKGROUNDS[name] ?? {};
      if (!top) return;
      noStroke();
      fill(top);
      rect(x, y, size, size);
      const art = image && backgroundArt(image, 1);
      if (!art || !artLoaded(art)) return;
      const { canvas } = art.img;
      const side = Math.min(canvas.width, canvas.height);
      drawingContext.drawImage(canvas, (canvas.width - side) / 2, (canvas.height - side) / 2, side, side, x, y, size, size);
    },
  });
}
