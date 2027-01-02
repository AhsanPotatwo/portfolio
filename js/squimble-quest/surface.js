// the surface of liquids (tiles with liquid ticked, tiles.js), drawn a picture pixel at a time so it sits with
// the 16 px art. TileMap.drawTiles() (tilemap.js) calls Surface.draw() after the plain tiles and what
// shows under the dual grid pieces' edges, and before the pieces, so the ground's ragged edge lies over
// it like a bank over water. it covers the liquid's tiles and the bits of liquid showing under the
// ground's edges round them (dualUnder() in dualgrid.js), and finds the ground's real edge from
// the pieces' own px (shore()), so everything at the shore follows the art's pixels
// rather than the tiles' straight edges. on it, in each liquid's own colours (colour and surfaceColour):
//   - the bank's shade: the ground's edge cast a few px down onto the liquid below it, so it's always
//     right up against the ground, round its corners too. seen through the moving surface, its edge
//     wavers a px up and down
//   - the bottom, seen through it: shelves going down, stones and weeds, or a pool's tiles (bottom.js, Bottom on its
//     tile), wavering a px, with the shade of what floats over it further down than what it's from
//   - waves: little arches and squiggles of light here and there, each swelling up, rolling along, then parting
//     in the middle and slipping away. more and longer ones where there's a breeze, hardly any where it's calm. only
//     ever strokes, never filled in shapes, which look like oil (Waves and Wave speed on its tile). under
//     everything else on it (waveStrokes())
//   - melt, on lava: soft streaks of hotter and cooler, slowly churning (Melt on its tile, meltStreaks())
//   - sheen, on elixir: a thin film of every colour lying all over it in folds, like oil on water.
//     the folds drift along slowly, and the colours slide over them by themselves and as you walk past (Sheen on its
//     tile, paintSheen())
//   - foam lapping at the shore: a broken line that comes in to the ground's edge and goes back out,
//     a bit of shore at a time, so it never reads as an outline
//   - glints: a short light dash here and there where a wavelet catches the light, gone in a moment.
//     fewer where it's dim, none in the dark
//   - reflections: what glows mirrored in it in its own shape and colours: a sign's or lamp's glowing
//     paint upside down under its feet like mirroring below, each px drawn out into a broken streak
//     (a glitter path) the brighter it is, and lights with no paint (fires, sparks, torches) as a dot
//     as high as they hang. gone by day, outshone, and faint in liquids that mirror little (lava)
//   - mirroring: whoever and whatever stands at the water's edge or in it (people, lamp posts, trees)
//     upside down under their feet, drawn by their own code (mirror()). not a true mirror: every row
//     sliding sideways with the waves, fading into the water further down and breaking into bands
//     that roll away, like the lights' reflections. under everything else on it. what floats (a boat, ducks)
//     is mirrored from its own waterline, which curves along its side (upsideDown())
//   - wakes (wakes.js) and ripples (floor particles with onLiquid and the ripple shape, particles.js)
//   - splashes where particles land in it (ParticleSystem.fallIn(), particles.js): a little ring
//     that opens and breaks up, and for ones that spread through it (blood) a cloud of their colour
//     that grows and crumbles away. seen through the liquid, so none in ones you can't see into.
//     how big and how long are the effect's (its Liquids tab)
//   - a ring round each floating particle where it sits in the surface, lighter while it's jostled,
//     and flickering bright round burning ones
//   - sizzling where particles land in a hot liquid (inHot): a few bright px spitting for a moment
//
// how lit each bit is comes from the lights and sky of the last light map (lightNear(), lighting.js),
// and with no lighting it's daylight. the light map adds what it gives back (lightUp()): the sky's
// light, so liquids stay a touch brighter than the land as it gets dark, and the reflections' light,
// so they shine in the dark. all of it's SURFACE_LIGHT, and Shine on a liquid's tile turns it down.
//
// a map's particles are Particles (particles.js), or its own system if it has one (map.particles,
// like the particle editor's preview)
// nothing's see-through or smoothed: every pixel is one of a few flat colours mixed from the liquid's
// two (palette()), and things fade by breaking up into dashes rather than going see-through. only for
// show, like particles

const SURFACE = {
  // picture px of shade under the ground's edge, a px less here and there, and how dark, as a part of
  // the liquid's colour
  bank: 3,
  // tiles across a chunk of shore worked out at once (shoreChunk())
  chunk: 8,
  bankShade: 0.82,
  // the waves: about one to every cell px across and down, anywhere in it. each lasts life seconds, is length px long
  // (these are all from, to), bends rise px up or down, and rolls this many px across and down in its life. the
  // breeze comes and goes over patches about breeze px across and down, blowing along at gust patches a second, and
  // the higher plenty is the more of them there are. they're painted every frameTime seconds
  waves: { cell: [34, 15], life: [3, 6], length: [9, 40], rise: 2, roll: [5, 3], breeze: [58, 34], gust: 0.09, plenty: 1.25, frameTime: 0.1 },
  // how much lighter than the liquid a stroke's underside, the stroke and the brightest ones are, as steps in
  // lightness (oklab's, 0 to 1), so they're as clear on dark or murky liquids as on blue. all times the tile's Waves
  waveTones: [0.032, 0.066, 0.1],
  // lava's melt: two pictures of its heat slide over each other this many px a second, across and down. bands is how hot
  // (0 to 1) its cooler parts end, and its hotter and hottest begin. speeds are at Wave speed 100%, and it's painted every
  // frameTime seconds
  melt: { slide: [[4, 1.2], [-3, 2.2]], bands: [0.44, 0.55, 0.63], frameTime: 0.25 },
  // elixir's sheen, a film of colour in folds all over it. folds is how many run across its picture (foldField()), bent up to bend
  // px out of line, which drifts drift px a second. a new lie of the folds is worked out every `every` seconds, a few rows
  // at a time, and they move evenly from one to the next. colours is what they go through and back,
  // `repeats` times over the folds (more is thinner bands round them, like oil) and once every across px, going round by themselves `turns` times a second and once
  // every walk px you walk. tones is each fold from its hollow to its crest: how far up it starts (0 to 1), how much
  // lighter it is than the colour (or darker, 0 to 1), and how solid. breaks are where a band thins out along its length,
  // each band in its own places: [how far from the middle of one (0 to 1, in heights of the folds), how
  // much of the film's left, how much lighter it is]. the edges are pale, or a break looks like a dark scratch
  sheen: {
    folds: 3.4, bend: [64, 34], drift: [1.6, 1.1], every: 2, colours: ['#fb8fb6', '#f9dc78', '#8aec9c', '#6ee2e6', '#86a5fb', '#dc96f1'],
    repeats: 5, across: 260, turns: 0.03, walk: 700, tones: [[0, -0.03, 0.34], [0.3, 0, 0.46], [0.7, 0.08, 0.55], [0.93, 0.35, 0.66]], frameTime: 0.15,
    breaks: [[0.045, 0.4, 0.1], [0.09, 0.8, 0.25]],
    shade: 84, // how see-through the bank's shade on it is, 0 to 255
  },
  // water squirted into a sheen (stir()) bends its folds into rings there, like a drop spreading on oil: how many times
  // up and down the folds from the middle out (`rings`), with `pulse` more coming out of it a second, and `warp` bent out of
  // round by the folds that were there. each landing adds `feeds`. they open to size [from, to] px out
  // (flat: how much less up and down) and settle over `lasts` seconds. landing within `near` px of one feeds it, and there
  // are `most` at once. painted every frameTime seconds
  stir: { rings: 0.2, pulse: 0.07, warp: 0.09, feeds: 0.12, size: [12, 46], flat: 0.62, lasts: 3.2, near: 9, most: 40, frameTime: 0.1 },
  // foam laps between these many picture px out from the ground's edge. lapTime is about how many
  // seconds one wave takes, and foam how much of the shore has some at once
  foamNear: 0,
  foamFar: 3,
  lapTime: 3.4,
  foam: 0.4,
  // seconds between glints on each tile (each tile its own, somewhere between) and how long one shows
  glintEvery: [2.5, 7],
  glintFor: 0.8,
  // seconds a splash's ring lasts. at most splashes showing at once (a big fight in a lake), the
  // oldest go first. a cloud's size and time are its effect's (cloudSize, cloudTime)
  ringFor: 0.5,
  splashes: 300,
  // seconds a sizzle spits for, and how many bright px at once
  sizzleFor: 0.4,
  sizzleSpits: 4,
  // something landing in it (plop()): how loud its splash sound is, and how much higher
  plopVolume: 0.45,
  plopRate: 1.35,
  // more liquid tiles on screen than this (zoomed right out) leaves the surface plain. a picture px is
  // under a screen px by then, and the layer would be big for nothing
  maxTiles: 8000,
};

// how liquids react to light (the top of the file). light here is how much reaches a spot, about 0.4
// for moonlight, 1.5 for a sunny midday and 1 near a lamp (lightNear(), lighting.js)
const SURFACE_LIGHT = {
  // glints start showing at the first light and are all there by the second
  glints: [0.3, 0.9],
  // reflections: the most at once, the closest first. one's strength is its brightness times (night -
  // day times the daylight there), so a lamp's shows at night, faintly at dusk and not at all by day,
  // times the liquid's Shine and its Mirrors over clear (all of it from clear up: lava's is faint).
  // px fainter than faintest don't show. a picture's rows are broken (0 to 1) right under its feet,
  // more down to SURFACE_MIRROR's gaps at its far end, into dashes about dash px long. a shape's
  // streak runs up to tail px down (above of that up) at full strength, less the weaker it is,
  // spreading up to spread px either side, broken where wave fronts face you, about crests px
  // apart, rolling down roll crests a second, sparkling flicker times a second. rows wobble up to
  // wobble px at speed. a light with no glowing paint is a dot, 3 x 2 px from a radius of big. light
  // is how much light each px adds to the light map, and tint how much of its colour it's painted in, from
  // the picture (over the surface's whitest) to a streak's end
  reflect: { most: 32, night: 1.25, day: 0.85, clear: 0.6, faintest: 0.12, tail: 14, above: 0.3, broken: 0.4, dash: 4, spread: 2, crests: 2.2, roll: 0.8, wobble: 1.2, speed: 2.2, flicker: 4, big: 100, light: 1.4, tint: [0.85, 0.95] },
  // how much of the sky's light it gives back, and of the sun's or moon's on top
  sky: 0.35,
  sun: 0.4,
  // a low sun on it: the haze it's all there by, the colours the sky goes to towards the sun and away from it (r, g,
  // b, how far), how much the waves show over it, and how many more glints there are on
  // the sun's side
  lowSun: { haze: 0.045, gold: [1, 0.68, 0.62, 0.75], violet: [0.4, 0.46, 0.8, 0.75], waves: 0.4, glints: 5 },
  // picture px the bank's shade wavers up and down, and how quickly
  waver: 1,
  waverSpeed: 1.1,
};

// mirroring things in liquids (mirror(), the top of the file). how clearly each liquid does is its
// tile's Mirrors (reflects). anything with a surface layer could use it, so ice would only need one
const SURFACE_MIRROR = {
  // how much of the thing shows right under its feet (0 to 1, times the tile's reflects), fading to
  // nothing at the far end
  strength: 0.6,
  // how tall the reflection is next to the thing (below 1 rows are left out to squash it), and at most
  // how many picture px. at 1 something's mirrored as far under its feet as it stands above them, as
  // the view's angle has it, so lamps across a road still show in a canal (glowing paint isn't cut
  // short by longest)
  squash: 1,
  longest: 48,
  // picture px each row slides sideways at most, more further down, and how quickly the waves go
  wobble: 1.3,
  speed: 2.6,
  // how much of the far end is gaps (0 to 1), the bands about crests px apart rolling away at roll a
  // second
  gaps: 0.6,
  crests: 3,
  roll: 0.7,
  // at most this many things, the closest to the middle of the screen first
  most: 24,
  // the size of the picture they're all drawn in first. what doesn't fit isn't mirrored
  atlas: [512, 256],
};

// the size of a tile in picture px
const SURFACE_ART = TILE / ART_SCALE; // config.js

const Surface = {
  // the layer (a picture px a pixel), its pixels, and the liquid tiles it covers this frame
  canvas: null,
  pixels: null,
  palettes: new Map(),
  // how things are mirrored in it, which rain's puddles do more calmly (rain.js)
  mirroring: SURFACE_MIRROR,
  // where particles landed in a liquid (splash())
  splashes: [],
  // where water's been squirted into a sheen (stir())
  stirs: [],

  // the surface of every liquid tile from firstCol, firstRow to lastCol, lastRow, in screen positions
  // (inside drawTiles()'s resetMatrix()). x(half) and y(half) are where half tile edges land on screen
  draw(map, firstCol, lastCol, firstRow, lastRow, x, y) {
    // the box round the liquid tiles on screen, and a tile more all round for the ground whose edges
    // hang over them
    let col0 = Infinity, col1 = -Infinity, row0 = Infinity, row1 = -Infinity;
    if (typeof Editor !== 'undefined') {
      this.freshChunks(map);
      this.warmShore(map, firstCol, lastCol, firstRow, lastRow);
    }
    map.eachTileWith('liquid', firstCol, lastCol, firstRow, lastRow, (col, row) => {
      col0 = Math.min(col0, col);
      col1 = Math.max(col1, col);
      row0 = Math.min(row0, row);
      row1 = Math.max(row1, row);
    });
    this.drawn = null;
    this.showing = false;
    if (col0 > col1) return;
    col0 = Math.max(firstCol, col0 - 1);
    col1 = Math.min(lastCol, col1 + 1);
    row0 = Math.max(firstRow, row0 - 1);
    row1 = Math.min(lastRow, row1 + 1);
    const cw = col1 - col0 + 1;
    const ch = row1 - row0 + 1;
    if (cw * ch > SURFACE.maxTiles) return;
    const now = millis() / 1000;
    // on lower levels it's only worked out again every few frames, and what's mirrored in it on one between, so no
    // frame has both (waterEvery in graphics.js)
    const every = typeof Editor !== 'undefined' ? Graphics.now.waterEvery : 1;
    const box = [col0, row0, cw, ch].join();
    const kept = this.keptMap === map && this.keptBox === box && this.keptCanvas === this.canvas && this.shoreKey?.length > 0;
    this.keptMap = map;
    this.keptBox = box;
    const turn = every > 1 ? frameCount % every : 0;
    if (!kept || turn === 0) this.workOut(map, col0, col1, row0, row1, now);
    if (turn === every >> 1 || this.mirrorMap !== map) {
      this.mirrorShows = this.mirror(map, now);
      this.mirrorBox = [col0, row0, col1, row1];
      this.mirrorMap = map;
    }
    this.keptCanvas = this.canvas;

    const ctx = drawingContext;
    const smooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    const left = x(2 * col0);
    const top = y(2 * row0);
    const onWater = (picture) => ctx.drawImage(picture, left, top, x(2 * col1 + 2) - left, y(2 * row1 + 2) - top);
    // where the layer was when it was worked out
    const reflected = ([c0, r0, c1, r1]) => ctx.drawImage(this.mirrorCanvas, x(2 * c0), y(2 * r0), x(2 * c1 + 2) - x(2 * c0), y(2 * r1 + 2) - y(2 * r0));
    if (this.bottomShows) onWater(this.bottomShows);
    if (this.wavesShow) onWater(this.wavesShow);
    if (this.skyShows) onWater(this.skyShows);
    // and again over a sunset: their backs face the darker sky overhead, so they stay the water's own colour
    if (this.wavesShow && this.skyShows && this.lowSun() > 0) {
      ctx.globalAlpha = SURFACE_LIGHT.lowSun.waves * this.lowSun();
      onWater(this.wavesShow);
      ctx.globalAlpha = 1;
    }
    if (this.mirrorShows) reflected(this.mirrorBox);
    onWater(this.canvas);
    ctx.imageSmoothingEnabled = smooth;
    this.drawn = map;
    this.showing = true;
  },

  // works out the layer (draw()) for the tiles from col0, row0 to col1, row1
  workOut(map, col0, col1, row0, row1, now) {
    const cw = col1 - col0 + 1;
    const ch = row1 - row0 + 1;
    this.begin(cw * SURFACE_ART, ch * SURFACE_ART);
    this.ox = col0 * SURFACE_ART;
    this.oy = row0 * SURFACE_ART;
    this.shore(map, col0, row0, cw, ch);
    this.light(map, col0, row0, cw, ch);
    this.bank(now);
    for (const way of SURFACE_WAYS) this.foam(way, now);
    const more = Math.round(this.lowSun() * SURFACE_LIGHT.lowSun.glints);
    if (more) {
      const { left, right } = gameCamera.view();
      this.sunEdge = Lighting.outside.toward.x < 0 ? left : right;
      this.viewWide = right - left;
    }
    for (let row = row0; row <= row1; row++) {
      for (let col = col0; col <= col1; col++) {
        const type = map.get(col, row);
        if (type?.liquid) for (let i = 0; i <= more; i++) this.glint(col, row, now, type, i * 5000);
      }
    }
    this.reflections(map, now);
    for (const s of this.splashes) if (s.cloud) this.cloud(s, now - s.born);
    if (typeof Blooms !== 'undefined') Blooms.draw(now); // elixirgun.js
    for (const s of this.splashes) {
      this.ring(s, now - s.born);
      if (s.sizzle) this.sizzle(s, now - s.born);
    }
    Wakes.draw({ left: col0 * TILE, right: (col1 + 1) * TILE, top: row0 * TILE, bottom: (row1 + 1) * TILE }, this); // wakes.js
    for (const p of (map.particles ?? Particles).list) {
      if (onSurface(p)) this.ripple(p); // particles.js
      else if (p.floating) this.floating(p);
    }

    this.canvas.getContext('2d').putImageData(this.image, 0, 0);
    this.bottomShows = this.bottom(map, now);
    this.wavesShow = this.waves(now);
    this.skyShows = this.sky(map);
  },

  // works out where the liquid shows in the box (cw x ch tiles from col0, row0): this.quarters, the
  // liquid in each quarter tile (its own on a liquid tile, or what shows under the ground's edges,
  // dualUnder() in dualgrid.js), and this.water, 1 for every picture px where the liquid shows, which
  // is those quarters less the dual grid pieces' pixels, so it's the art's real edge.
  // kept while the tiles stay the same. walking along a shore makes it again at every tile, so in the game it's put
  // together from chunks already worked out (shoreChunk()), and it mustn't read anything back off the graphics card:
  // that stalled the game for 16 ms or more
  shore(map, col0, row0, cw, ch) {
    if (typeof Editor !== 'undefined') return this.joinShore(map, col0, row0, cw, ch);
    const key = [col0, row0, cw, ch];
    for (let row = row0 - 1; row <= row0 + ch; row++) {
      for (let col = col0 - 1; col <= col0 + cw; col++) {
        const type = map.get(col, row);
        key.push(type, type?.dualTiles);
      }
    }
    if (this.shoreKey?.length === key.length && this.shoreKey.every((k, i) => k === key[i])) return;
    this.shoreKey = key;
    this.findShore(map, col0, row0, cw, ch);
  },

  // the chunks of the map's shore worked out so far, forgotten once a tile near them's changed, or all of them once
  // how a kind of tile looks has. every frame, as it's what sees that
  freshChunks(map) {
    const kinds = Object.values(TILE_TYPES).flatMap((type) => [type, type.dualTiles]);
    const c = this.chunks;
    const { left, top, cols, rows } = map;
    const size = [left, top, cols, rows].join();
    if (c?.map === map && c.size === size && this.shoreKey && kinds.length === c.kinds.length && kinds.every((k, i) => k === c.kinds[i])) {
      if (c.edits === map.edits) return;
      // painting in the editor: a chunk reads WATERBED.reach tiles past its own edges, and those tiles' neighbours
      const n = SURFACE.chunk;
      const reach = WATERBED.reach + 1;
      map.tiles.forEach((name, i) => {
        if (name === c.tiles[i]) return;
        const col = left + (i % cols);
        const row = top + Math.floor(i / cols);
        for (let cy = Math.floor((row - reach) / n); cy <= Math.floor((row + reach) / n); cy++) {
          for (let cx = Math.floor((col - reach) / n); cx <= Math.floor((col + reach) / n); cx++) c.done.delete(cy * 65536 + cx);
        }
      });
      Object.assign(c, { edits: map.edits, tiles: map.tiles.slice() });
      this.shoreKey = [];
      return;
    }
    this.chunks = { map, edits: map.edits, size, tiles: map.tiles.slice(), kinds, done: new Map() };
    this.shoreKey = [];
  },

  // the shore in chunk cx, cy, SURFACE.chunk tiles square, worked out once: { size (px), water, quarters, bottomPx and
  // bottomSteps (findBottom(), or null), kinds, banks and foams (findEdges(), as x, y and px since the ground in a
  // row) }, or null with no liquid in it. WATERBED.reach tiles more all round go into working it out, as far as anything
  // on a shore reaches
  shoreChunk(map, cx, cy) {
    const { done } = this.chunks;
    const at = cy * 65536 + cx;
    if (done.has(at)) return done.get(at);
    const n = SURFACE.chunk;
    const more = WATERBED.reach; // bottom.js
    const box = [cx * n - more, cy * n - more, n + 2 * more, n + 2 * more];
    let wet = false;
    for (let i = 0; !wet && i < box[2] * box[3]; i++) wet = Boolean(map.get(box[0] + (i % box[2]), box[1] + Math.floor(i / box[2]))?.liquid);
    let chunk = null;
    if (wet) {
      const s = { __proto__: Surface, ox: box[0] * SURFACE_ART, oy: box[1] * SURFACE_ART, w: box[2] * SURFACE_ART, h: box[3] * SURFACE_ART };
      const size = n * SURFACE_ART;
      const edge = more * SURFACE_ART;
      s.findShore(map, ...box, edge);
      const cut = (from, wide, off, across) => {
        const to = new from.constructor(across * across);
        for (let y = 0; y < across; y++) for (let x = 0; x < across; x++) to[y * across + x] = from[(y + off) * wide + x + off];
        return to;
      };
      const px = (list) => {
        const inside = [];
        for (const [i, run] of list) {
          const x = (i % s.w) - edge;
          const y = Math.floor(i / s.w) - edge;
          if (x >= 0 && y >= 0 && x < size && y < size) inside.push(x, y, run);
        }
        return inside;
      };
      const banks = [];
      for (const bank of s.banks) for (let k = 0; k < bank.length; k += 2) banks.push([bank[k], bank[k + 1]]);
      chunk = {
        size, kinds: s.kinds, banks: px(banks),
        water: cut(s.water, s.w, edge, size),
        bottomPx: s.bottomPx && cut(s.bottomPx, s.w, edge, size), bottomSteps: s.bottomPx && cut(s.bottomSteps, s.w, edge, size),
        quarters: cut(s.quarters, s.qw, more * 2, n * 2),
        foams: s.foams.map((lines) => px(lines.flatMap((runs) => runs.flatMap((list, run) => list.map((i) => [i, run]))))),
      };
    }
    done.set(at, chunk);
    return chunk;
  },

  // shore() out of its chunks
  joinShore(map, col0, row0, cw, ch) {
    const { w, h } = this;
    const key = [col0, row0, cw, ch, this.chunks];
    if (this.shoreKey.length === key.length && this.shoreKey.every((k, i) => k === key[i])) return;
    this.shoreKey = key;
    this.qw = cw * 2;
    this.quarters = new Array(cw * 2 * ch * 2).fill(null);
    this.water = new Uint8Array(w * h);
    this.bottomPx = null;
    this.bottomSteps = new Uint8Array(w * h);
    this.banks = Array.from({ length: w }, () => []);
    this.foams = SURFACE_WAYS.map((way) => Array.from({ length: way.dx ? h : w }, () => []));
    const kinds = new Set();
    const n = SURFACE.chunk;
    for (let cy = Math.floor(row0 / n); cy * n < row0 + ch; cy++) {
      for (let cx = Math.floor(col0 / n); cx * n < col0 + cw; cx++) {
        const chunk = this.shoreChunk(map, cx, cy);
        if (!chunk) continue;
        for (const kind of chunk.kinds) kinds.add(kind);
        // its corner on the layer, and the part of it that's on there
        const left = (cx * n - col0) * SURFACE_ART;
        const top = (cy * n - row0) * SURFACE_ART;
        const lay = (from, to, across, wide, tall, x0, y0) => {
          const a = Math.max(0, -x0);
          const b = Math.min(across, wide - x0);
          for (let y = Math.max(0, -y0); y < Math.min(across, tall - y0); y++) to.set(from.subarray(y * across + a, y * across + b), (y + y0) * wide + x0 + a);
        };
        lay(chunk.water, this.water, chunk.size, w, h, left, top);
        if (chunk.bottomPx) {
          lay(chunk.bottomPx, (this.bottomPx ??= new Uint32Array(w * h)), chunk.size, w, h, left, top);
          lay(chunk.bottomSteps, this.bottomSteps, chunk.size, w, h, left, top);
        }
        for (let y = 0; y < n * 2; y++) {
          for (let x = 0; x < n * 2; x++) {
            const qx = x + (cx * n - col0) * 2;
            const qy = y + (cy * n - row0) * 2;
            if (qx >= 0 && qy >= 0 && qx < this.qw && qy < ch * 2) this.quarters[qy * this.qw + qx] = chunk.quarters[y * n * 2 + x];
          }
        }
        const each = (list, put) => {
          for (let k = 0; k < list.length; k += 3) {
            const x = list[k] + left;
            const y = list[k + 1] + top;
            if (x >= 0 && y >= 0 && x < w && y < h) put(x, y, list[k + 2]);
          }
        };
        each(chunk.banks, (x, y, run) => this.banks[x].push(y * w + x, run));
        SURFACE_WAYS.forEach((way, i) => each(chunk.foams[i], (x, y, run) => (this.foams[i][way.dx ? y : x][run] ??= []).push(y * w + x)));
      }
    }
    this.kinds = [...kinds];
  },

  // works out one chunk that's nearly on screen (the tiles from firstCol, firstRow to lastCol, lastRow), so there's
  // nothing to do when it is. then further out, for when the camera zooms out
  warmShore(map, firstCol, lastCol, firstRow, lastRow, further = true) {
    const n = SURFACE.chunk;
    for (let cy = Math.floor(firstRow / n) - 1; cy <= Math.floor(lastRow / n) + 1; cy++) {
      for (let cx = Math.floor(firstCol / n) - 1; cx <= Math.floor(lastCol / n) + 1; cx++) {
        if (this.chunks.done.has(cy * 65536 + cx)) continue;
        // ones with no liquid take no time
        if (this.shoreChunk(map, cx, cy)) return;
      }
    }
    if (!further) return;
    const v = gameCamera.nextView(); // camera.js
    this.warmShore(map, Math.max(map.left, map.colAt(v.left)), Math.min(map.left + map.cols, map.colAt(v.right)), Math.max(map.top, map.rowAt(v.top)), Math.min(map.top + map.rows, map.rowAt(v.bottom)), false);
  },

  // shore()'s working out, of any box. only what's edge px in from its sides has to be right
  findShore(map, col0, row0, cw, ch, edge = 0) {
    const half = SURFACE_ART / 2;
    this.qw = cw * 2;
    this.quarters = new Array(cw * 2 * ch * 2).fill(null);
    const { w, h } = this;
    this.water = new Uint8Array(w * h);
    const kinds = new Set();
    // what drawDualCorner() (dualgrid.js) would draw at each corner, worked out once
    const corners = new Map();
    const cornerAt = (col, row) => {
      const at = (row - row0) * (cw + 1) + col - col0;
      let found = corners.get(at);
      if (!found) {
        found = [];
        drawDualCorner(map, col, row, null, null, found);
        corners.set(at, found);
      }
      return found;
    };
    const dualNear = (col, row) => {
      for (let r = row - 1; r <= row + 1; r++) for (let c = col - 1; c <= col + 1; c++) if (map.get(c, r)?.dualTiles) return true;
      return false;
    };
    for (let row = row0; row < row0 + ch; row++) {
      for (let col = col0; col < col0 + cw; col++) {
        const type = map.get(col, row);
        if (!type?.liquid && !type?.dualTiles) continue;
        const near = dualNear(col, row);
        for (let q = 0; q < 4; q++) {
          const qx = q % 2;
          const qy = q >> 1;
          const found = near ? cornerAt(col + qx, row + qy) : null;
          const liquid = type.liquid ? type : found?.under?.liquid ? found.under : null;
          if (!liquid) continue;
          kinds.add(liquid);
          this.quarters[((row - row0) * 2 + qy) * this.qw + (col - col0) * 2 + qx] = liquid;
          // the tile's quarter is the one across from it in the piece on its corner
          const across = 1 - qx;
          const down = 1 - qy;
          const over = [];
          for (const p of found ?? []) if (p.quarters.includes(down * 2 + across)) over.push((p.bits === 0b1111 ? p.type.dualTiles.whole[p.variant] : p.type.dualTiles[p.bits]).solid); // dualgrid.js
          for (let y = 0; y < half; y++) {
            const from = (down * half + y) * SURFACE_ART + across * half;
            const to = ((row - row0) * SURFACE_ART + qy * half + y) * w + (col - col0) * SURFACE_ART + qx * half;
            if (!over.length) this.water.fill(1, to, to + half);
            else for (let x = 0; x < half; x++) if (!over.some((solid) => solid[from + x])) this.water[to + x] = 1;
          }
        }
      }
    }
    this.kinds = [...kinds];
    // past the map's edge is neither: a river running off it has no bank there (findEdges())
    for (let row = 0; map.inside && row < ch; row++) {
      for (let col = 0; col < cw; col++) {
        if (map.inside(col0 + col, row0 + row)) continue;
        for (let y = 0; y < SURFACE_ART; y++) this.water.fill(2, (row * SURFACE_ART + y) * w + col * SURFACE_ART, (row * SURFACE_ART + y) * w + (col + 1) * SURFACE_ART);
      }
    }
    this.findEdges();
    const bottom = findBottom(this, map, col0, row0, edge); // bottom.js
    this.bottomPx = bottom?.px ?? null;
    this.bottomSteps = bottom?.steps ?? new Uint8Array(w * h);
    for (let i = 0; i < this.water.length; i++) if (this.water[i] === 2) this.water[i] = 0;
  },

  // the bottom (findBottom() in bottom.js) as it's seen now, the size of the layer, or null with none. painted again
  // only when it's wavered or the shore's changed
  bottom(map, now) {
    if (!this.bottomPx) return null;
    const tick = Math.floor(now / WATERBED.waver.frameTime);
    if (this.bottomFor === this.bottomPx && this.bottomTick === tick) return this.bottomCanvas;
    this.bottomFor = this.bottomPx;
    this.bottomTick = tick;
    const { w, h } = this;
    // the same canvas each time, as a new one's slow to start on the graphics card
    this.bottomCanvas ??= document.createElement('canvas');
    if (this.bottomCanvas.width !== w || this.bottomCanvas.height !== h) {
      Object.assign(this.bottomCanvas, { width: w, height: h });
      this.bottomImage = new ImageData(w, h);
    }
    waverBottom(this.bottomPx, new Uint32Array(this.bottomImage.data.buffer), w, h, this.ox, this.oy, this.water, tick * WATERBED.waver.frameTime, this.shades(map));
    this.bottomCanvas.getContext('2d').putImageData(this.bottomImage, 0, 0);
    // the same picture till there's a new one, so the graphics card keeps it (glcanvas.js)
    this.bottomCanvas.stamp = (this.bottomCanvas.stamp ?? 0) + 1;
    return this.bottomCanvas;
  },

  // the shade on the bottom of what floats or swims on map, as ellipses, x, y, rx and ry in picture px from the layer's
  // corner: as far down the screen from what it's from as the bottom is (down)
  shades(map) {
    const list = [];
    const add = (x, y, rx, ry) => {
      const lx = x - this.ox;
      const ly = y - this.oy;
      const type = lx >= 0 && ly >= 0 && lx < this.w && ly < this.h && this.liquidAt(Math.floor(lx), Math.floor(ly));
      const down = type ? bottomShelves(type)[this.bottomSteps[Math.floor(ly) * this.w + Math.floor(lx)]] : 0;
      if (down) list.push({ x: lx + down * WATERBED.sun, y: ly + down, rx, ry, down });
    };
    for (const obj of map.standingObjects?.() ?? []) {
      const type = OBJECT_TYPES[obj.type]; // objects.js
      if (!type.floats) continue;
      const size = artDrawnSize(getArt(map.pictureOf(obj), 'object', type.name)); // art.js
      if (size) add(((obj.col + type.width / 2) * TILE) / ART_SCALE, ((obj.row + type.height) * TILE - size.h * 0.25) / ART_SCALE, (size.w * 0.45) / ART_SCALE, (size.h * 0.25) / ART_SCALE);
    }
    if (typeof worldMap === 'undefined' || map !== worldMap) return list;
    for (const p of LilyPads.shown) if (!p.kind) add(p.x, p.y * PADS.flat, p.r, p.r * PADS.flat); // lilypads.js
    for (const p of [...waders([player, ...enemies, ...npcs]), ...Ducks.wading()]) add(p.x / ART_SCALE, p.y / ART_SCALE, (p.r * 0.8) / ART_SCALE, (p.r * 0.4) / ART_SCALE);
    return list;
  },

  // the waves on it now (SURFACE.waves), the size of the layer, or null with none. painted again only when
  // they've moved on or the shore's changed
  waves(now) {
    const kinds = this.kinds.filter((type) => type.waves || type.melt || type.sheen);
    if (!kinds.length) return null;
    // melt creeps along, so by itself it needn't be painted as often
    const sheen = kinds.some((type) => type.sheen);
    if (this.stirs.length) this.stirs = this.stirs.filter((s) => now - s.fed < SURFACE.stir.lasts);
    const { frameTime } = sheen && this.stirs.length ? SURFACE.stir : kinds.some((type) => type.waves) ? SURFACE.waves : sheen ? SURFACE.sheen : SURFACE.melt;
    const tick = Math.floor(now / frameTime);
    if (this.wavesFor === this.water && this.waveTick === tick) return this.waveCanvas;
    this.wavesFor = this.water;
    this.waveTick = tick;
    const { w, h, water, bottomSteps: on } = this;
    this.waveCanvas ??= document.createElement('canvas');
    if (this.waveCanvas.width !== w || this.waveCanvas.height !== h) {
      Object.assign(this.waveCanvas, { width: w, height: h });
      this.waveImage = new ImageData(w, h);
    }
    const px = new Uint32Array(this.waveImage.data.buffer);
    px.fill(0);
    for (const type of kinds) {
      const time = tick * frameTime * (type.waveSpeed ?? 1);
      const onIt = this.kinds.length === 1 ? (x, y) => water[y * w + x] : (x, y) => water[y * w + x] && this.liquidAt(x, y) === type;
      if (type.melt) {
        const tones = meltTones(type).map(packColour);
        meltStreaks(this.ox, this.oy, w, h, time, (x, y, tone) => {
          if (onIt(x, y)) px[y * w + x] = tones[tone];
        });
      }
      if (type.sheen) {
        const { left, right, top, bottom } = gameCamera.view();
        paintSheen(this, type, time, ((left + right) / 2 + (top + bottom) / 4) / SURFACE.sheen.walk, px);
      }
      if (type.waves) {
        const steps = waveTones(type).map((step) => step.map(packColour));
        waveStrokes(this.ox, this.oy, w, h, time, (x, y, tone) => {
          if (onIt(x, y)) px[y * w + x] = steps[on[y * w + x]][tone];
        });
      }
    }
    this.waveCanvas.getContext('2d').putImageData(this.waveImage, 0, 0);
    this.waveCanvas.stamp = (this.waveCanvas.stamp ?? 0) + 1;
    return this.waveCanvas;
  },

  // the px that could be bank or foam, so finding them again every frame doesn't mean going over every
  // px of the lake: this.banks, each column's px just below the ground as [where in the layer, px since
  // the ground], and this.foams, for each of SURFACE_WAYS each line's px by how far out they are
  findEdges() {
    const { w, h, water } = this;
    const deepest = SURFACE.bank + Math.ceil(SURFACE_LIGHT.waver);
    const furthest = 1 + SURFACE.foamNear + SURFACE.foamFar;
    const along = (way, reach, keep) => {
      const lines = way.dx ? h : w;
      const length = way.dx ? w : h;
      const step = way.dx ? way.dx : way.dy * w;
      for (let line = 0; line < lines; line++) {
        const start = way.dx ? line * w : line;
        let i = way.dx + way.dy > 0 ? start : start + (length - 1) * Math.abs(step);
        // px since the ground, past reach where it isn't known (the box's edge)
        let run = reach;
        for (let n = 0; n < length; n++, i += step) {
          if (water[i] === 2) run = reach;
          else if (!water[i]) run = 0;
          else if (run < reach) keep(line, i, ++run);
        }
      }
    };
    this.banks = Array.from({ length: w }, () => []);
    along({ dx: 0, dy: 1 }, deepest, (line, i, run) => this.banks[line].push(i, run));
    this.foams = SURFACE_WAYS.map((way) => {
      const lines = Array.from({ length: way.dx ? h : w }, () => []);
      along(way, furthest, (line, i, run) => (lines[line][run] ??= []).push(i));
      return lines;
    });
  },

  // ---------- mirroring ----------

  // the things standing on map that could be mirrored in it: everyone (on the game's map) and its
  // standing objects, each { x, y (its feet, world px), w, h (how big it's drawn), draw() }. what floats has flip
  // (upsideDown()) and left (its picture's left edge, world px) instead of draw, with y where it sits in the water
  standing(map) {
    const list = [];
    // feet (world y) this far up or down the screen could have their reflection on the layer
    const highest = (this.oy - this.mirroring.longest - 1) * ART_SCALE;
    const lowest = (this.oy + this.h + 1) * ART_SCALE;
    if (typeof worldMap !== 'undefined' && map === worldMap) {
      for (const c of [player, ...enemies, ...npcs]) {
        if (c.dead || c.y + c.h / 2 < highest || c.y + c.h / 2 > lowest) continue;
        const size = characterDrawnSize(c.settings) ?? { w: c.w, h: c.h }; // character.js
        list.push({ x: c.x, y: c.y + c.h / 2, w: Math.max(size.w, c.w) + 16, h: Math.max(size.h, c.h) + 8, draw: () => c.drawBody() });
      }
    }
    const everywhere = { left: -Infinity, right: Infinity, top: -Infinity, bottom: Infinity };
    for (const obj of map.standingObjects?.() ?? []) {
      const type = OBJECT_TYPES[obj.type]; // objects.js
      const foot = (obj.row + type.height) * TILE;
      if (foot < highest || foot > lowest) continue;
      const art = getArt(map.pictureOf(obj), 'object', type.name); // art.js
      const size = artDrawnSize(art);
      if (type.floats && size) {
        const { w, h } = frameSize(art);
        const flip = upsideDown(art.img.canvas, artFrame(art, millis() / 1000) * w, 0, w, h, MapColours.painted(art.img));
        const x = (obj.col + type.width / 2) * TILE;
        // only its side shows in the water, not its inside or its top
        list.push({ x, y: foot - flip.blank * ART_SCALE, w: size.w, h: size.h * 0.55, flip, left: x - size.w / 2 });
        continue;
      }
      list.push({ x: (obj.col + type.width / 2) * TILE, y: (obj.row + type.height) * TILE, w: Math.max(type.width * TILE, size?.w ?? 0) + 4, h: Math.max(type.height * TILE, size?.h ?? 0) + 4, draw: () => map.drawObject(obj, everywhere), art, type, obj });
    }
    if (typeof Ducks !== 'undefined' && map === worldMap) list.push(...Ducks.mirrored()); // ducks.js
    return list;
  },

  // the things by or in the liquid mirrored upside down under their feet (the top of the file) on
  // this.mirrorCanvas, a picture px a pixel like the layer, then kept only where the liquid shows, as
  // much as its tile mirrors (reflects). each is drawn into an atlas by its own code first (like
  // lightthings.js's silhouettes), then copied back a row at a time. false if nothing's mirrored
  mirror(map, now) {
    const { w, h } = this;
    const things = this.overLiquid(this.standing(map));
    if (!things.length) return false;
    this.pictures(things);
    this.mirrorCanvas ??= document.createElement('canvas');
    if (this.mirrorCanvas.width !== w || this.mirrorCanvas.height !== h) Object.assign(this.mirrorCanvas, { width: w, height: h });
    const mc = this.mirrorCanvas.getContext('2d');
    this.layDown(mc, this.mirrorAtlas.canvas, things, now);
    // only where the liquid shows, as much as it mirrors
    mc.globalCompositeOperation = 'destination-in';
    mc.drawImage(this.mirrorMask(), 0, 0);
    mc.globalCompositeOperation = 'source-over';
    return true;
  },

  // draws the things to mirror into this.mirrorAtlas, each in its slot. fading towards its top (fade()), unless
  // that's left for later (faded false)
  pictures(things, faded = true) {
    const M = this.mirroring;
    // each in its own slot of the atlas, packed in rows, from its picture's top to its feet
    if (!this.mirrorAtlas) {
      this.mirrorAtlas = lightGraphics(...M.atlas); // lighting.js
      this.mirrorAtlas.noSmooth();
    }
    const atlas = this.mirrorAtlas;
    let sx = 0;
    let sy = 0;
    let rowH = 0;
    const drawn = things.filter((t) => !t.flip);
    for (const t of drawn) {
      t.sw = t.half * 2 + 2;
      // no taller than what's mirrored of it, so a row of buildings doesn't fill the atlas
      t.sh = Math.min(Math.ceil(t.h / ART_SCALE), Math.ceil(t.long / M.squash)) + 1;
      if (sx + t.sw > atlas.width) {
        sx = 0;
        sy += rowH + 1;
        rowH = 0;
      }
      t.slot = sy + t.sh <= atlas.height && t.sw <= atlas.width ? { x: sx, y: sy } : null;
      sx += t.sw + 1;
      rowH = Math.max(rowH, t.sh);
    }
    drawingInto(atlas, () => {
      const ctx = drawingContext;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, atlas.width, atlas.height);
      for (const t of drawn) {
        if (!t.slot) continue;
        ctx.save();
        ctx.beginPath();
        ctx.rect(t.slot.x, t.slot.y, t.sw, t.sh);
        ctx.clip();
        // its feet on the slot's bottom row, on the art's grid
        ctx.setTransform(1 / ART_SCALE, 0, 0, 1 / ART_SCALE, t.slot.x - (t.ax - t.half - 1), t.slot.y + t.sh - t.ay);
        push();
        t.draw();
        pop();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        if (faded) this.fade(ctx, t);
        ctx.restore();
      }
    });
    // how much of it's in use
    this.atlasRows = Math.min(atlas.height, sy + rowH);
  },

  // fades thing t in its slot of the atlas (ctx, cut to it) the further it is from its feet
  fade(ctx, t) {
    const M = this.mirroring;
    const feet = t.slot.y + t.sh;
    const fade = ctx.createLinearGradient(0, feet, 0, feet - t.long / M.squash);
    M.stops ??= Array.from({ length: 9 }, (_, i) => [i / 8, `rgba(0, 0, 0, ${M.strength * (1 - i / 8) ** 0.8})`]);
    for (const [far, colour] of M.stops) fade.addColorStop(far, colour);
    ctx.globalAlpha = t.clear ?? 1; // upAt() in rain.js
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = fade;
    ctx.fillRect(t.slot.x, t.slot.y, t.sw, t.sh);
  },

  // the things (pictures(), on the picture atlas) upside down under their feet on mc, a context the size of the
  // layer, each drop(thing) px further down. with solid (the atlas before it's faded) each hides what's behind it,
  // the ones before it in things
  layDown(mc, atlas, things, now, drop = () => 0, solid = null) {
    const M = this.mirroring;
    const { w, h } = this;
    mc.setTransform(1, 0, 0, 1, 0, 0);
    mc.globalCompositeOperation = 'source-over';
    mc.globalAlpha = 1;
    mc.imageSmoothingEnabled = false;
    mc.clearRect(0, 0, w, h);
    const hides = (t, n) => solid && t.slot && things.slice(0, n).some((o) => Math.abs(o.ax - t.ax) < o.half + t.half && o.ay + drop(o) < t.ay + drop(t) + t.long && t.ay + drop(t) < o.ay + drop(o) + o.long);
    for (const [t, from] of things.flatMap((t, n) => (hides(t, n) ? [[t, solid], [t, atlas]] : [[t, atlas]]))) {
      if (!t.slot && !t.flip) continue;
      mc.globalCompositeOperation = from === solid ? 'destination-out' : 'source-over';
      mc.globalAlpha = from === solid ? t.clear ?? 1 : 1;
      const picture = from;
      const down = drop(t) - this.oy;
      // what moves about would shiver if its waves went by where it is
      const seed = t.flip || !t.obj || t.obj.carried ? 0 : (t.ax * 7 + t.ay * 13) % 1000;
      const left = t.flip ? Math.round(t.left / ART_SCALE) : t.ax - t.half - 1;
      // rows next to each other that slide as far go as one strip: its first row, how many, where from and how far
      let strip = null;
      const lay = () => {
        if (!strip) return;
        const top = t.ay + strip.r + down;
        mc.setTransform(1, 0, 0, -1, 0, top * 2 + strip.rows);
        mc.drawImage(picture, t.slot.x, t.slot.y + strip.from - strip.rows + 1, t.sw, strip.rows, left - this.ox + strip.slide, top, t.sw, strip.rows);
        mc.setTransform(1, 0, 0, 1, 0, 0);
        strip = null;
      };
      // an upside down picture starts up where its ends leave the water
      for (let r = t.flip ? -t.flip.early : t.wet[0]; r < (t.flip ? t.long : Math.min(t.long, t.wet[1])); r++) {
        // the row r below its feet shows the row r / squash above them
        const from = t.flip ? r + t.flip.early : t.sh - 1 - Math.floor(r / M.squash);
        if (from < 0 || (t.flip && from >= t.flip.canvas.height)) break;
        const far = Math.max(0, r) / t.long;
        const y = t.ay + r;
        // a gap, more of them further down
        if (far > 0.15 && Math.sin((y / M.crests - now * M.roll) * Math.PI * 2 + seed) < -1 + 2 * far * M.gaps) continue;
        const slide = Math.round(Math.sin(now * M.speed - y * 0.55 + seed) * M.wobble * (0.25 + far));
        if (t.flip) {
          mc.globalAlpha = M.strength * (1 - far) ** 0.8;
          mc.drawImage(t.flip.canvas, 0, from, t.flip.canvas.width, 1, left - this.ox + slide, y + down, t.flip.canvas.width, 1);
        } else if (strip && strip.slide === slide && strip.r + strip.rows === r && strip.from - strip.rows === from) strip.rows++;
        else {
          lay();
          strip = { r, rows: 1, from, slide };
        }
      }
      lay();
      mc.globalAlpha = 1;
    }
  },

  // the things (standing()) to mirror: the ones with liquid showing somewhere under them within their
  // reflection, the closest to the middle of the layer first, at most SURFACE_MIRROR.most. each with
  // its feet in picture px (ax, ay), its reflection's length (long) and half its width (half)
  overLiquid(standing) {
    const M = this.mirroring;
    const { w, h } = this;
    const water = this.mirrors ?? this.water;
    const middle = { x: (this.ox + w / 2) * ART_SCALE, y: (this.oy + h / 2) * ART_SCALE };
    const things = standing.map((t) => {
      const ax = Math.round(t.x / ART_SCALE);
      const ay = Math.round(t.y / ART_SCALE);
      const long = Math.min(M.longest, Math.ceil((t.h / ART_SCALE) * M.squash));
      const half = Math.ceil(t.w / ART_SCALE / 2);
      // all the way across, or it'd come and go walking past something small
      const left = Math.max(0, ax - half - this.ox);
      const right = Math.min(w - 1, ax + half - this.ox);
      const wetAt = (ly) => {
        for (let lx = left; lx <= right; lx += 2) if (water[ly * w + lx]) return true;
        return false;
      };
      let first = Math.max(0, ay - this.oy);
      let last = Math.min(h, ay - this.oy + long) - 1;
      while (first <= last && !wetAt(first)) first++;
      while (last > first && !wetAt(last)) last--;
      // the rows under its feet with liquid in them, a couple over for how they sway
      return first <= last ? { ...t, ax, ay, long, half, wet: [first + this.oy - ay, last + this.oy - ay + 2] } : null;
    }).filter(Boolean);
    things.sort((p, q) => Math.hypot(p.x - middle.x, p.y - middle.y) - Math.hypot(q.x - middle.x, q.y - middle.y));
    things.length = Math.min(things.length, M.most);
    return things;
  },

  // each(i, type) for every px of the layer where the liquid shows, and which it is. a quarter tile at a
  // time, as that's all one liquid
  eachWet(each) {
    // all one kind, there's no need to go by the quarters
    if (this.kinds.length === 1) {
      const { water, kinds: [kind] } = this;
      for (let i = 0; i < water.length; i++) if (water[i]) each(i, kind);
      return;
    }
    const half = SURFACE_ART / 2;
    this.quarters.forEach((type, q) => {
      if (!type) return;
      const left = (q % this.qw) * half;
      const top = Math.floor(q / this.qw) * half;
      for (let y = top; y < top + half; y++) {
        const end = y * this.w + left + half;
        for (let i = end - half; i < end; i++) if (this.water[i]) each(i, type);
      }
    });
  },

  // a picture of where the liquid shows (shore()), each px as solid as its tile mirrors things
  // (reflects), remade when the shore is
  mirrorMask() {
    if (this.maskFor === this.water) return this.mirrorMaskCanvas;
    const { w, h } = this;
    this.mirrorMaskCanvas ??= document.createElement('canvas');
    this.mirrorMaskCanvas.width = w;
    this.mirrorMaskCanvas.height = h;
    const image = new ImageData(w, h);
    const px = new Uint32Array(image.data.buffer);
    const solid = new Map(this.kinds.map((type) => [type, (Math.round(Math.max(0, Math.min(1, type.reflects ?? 0)) * 255) << 24) >>> 0]));
    this.eachWet((i, type) => {
      px[i] = solid.get(type);
    });
    this.mirrorMaskCanvas.getContext('2d').putImageData(image, 0, 0);
    this.maskFor = this.water;
    return this.mirrorMaskCanvas;
  },

  // [r, g, b, how much of it] for sky(), or null
  skyColour(map) {
    if (typeof Lighting === 'undefined' || !Lighting.frame || Lighting.frame.map !== map) return null;
    const colours = LIGHT_SKIES[Lighting.frame.settings?.lightSky];
    const colour = (colours && skyHour(colours, Lighting.hourOn(map))('water')) ?? null;
    return colour?.[3] >= 0.01 ? colour : null;
  },

  // how low the sun is and how clear the air, 0 to 1 at sunset and sunrise
  lowSun() {
    const sky = typeof Lighting === 'undefined' ? null : Lighting.frame?.sky;
    return sky?.haze ? Math.min(1, Math.max(...sky.haze) / SURFACE_LIGHT.lowSun.haze) : 0;
  },

  // colour as the sky has it across the screen while the sun's low: turning gold towards the sun and the horizon,
  // and violet away from them. the sky's far off, so it stays put on the screen as the water goes by
  skyAcross(c, colour) {
    const low = this.lowSun();
    const { gold, violet } = SURFACE_LIGHT.lowSun;
    if (low < 0.01) return rgbText(colour); // lighting.js
    const { left, right, top, bottom } = gameCamera.view();
    const { x: sunX } = Lighting.outside.toward;
    const at = (x, y) => [x / ART_SCALE - this.ox, y / ART_SCALE - this.oy];
    const middle = (left + right) / 2;
    const across = (Math.sign(sunX) * (right - left)) / 3;
    const g = c.createLinearGradient(...at(middle + across, top), ...at(middle - across, bottom));
    const toward = (to) => rgbText(colour.map((v, i) => v + (to[i] - v) * to[3] * low));
    g.addColorStop(0, toward(gold));
    g.addColorStop(0.5, rgbText(colour));
    g.addColorStop(1, toward(violet));
    return g;
  },

  // the sky's colour lying on the water at sunset and sunrise, the size of the layer, or null with none
  // (water in LIGHT_SKIES, lightkinds.js). under the reflections, and lit with the water after
  sky(map) {
    const colour = this.skyColour(map);
    if (!colour) return null;
    const [r, g, b, much] = colour;
    const { w, h } = this;
    this.skyCanvas ??= document.createElement('canvas');
    if (this.skyCanvas.width !== w || this.skyCanvas.height !== h) Object.assign(this.skyCanvas, { width: w, height: h });
    const c = this.skyCanvas.getContext('2d');
    c.globalCompositeOperation = 'copy';
    c.globalAlpha = 1;
    c.drawImage(this.mirrorMask(), 0, 0);
    // twice, as half a pink sky over teal water is grey
    c.globalCompositeOperation = 'source-over';
    c.drawImage(this.mirrorMask(), 0, 0);
    c.globalCompositeOperation = 'source-in';
    c.globalAlpha = much;
    c.fillStyle = this.skyAcross(c, [r, g, b]);
    c.fillRect(0, 0, w, h);
    return this.skyCanvas;
  },

  // how lit the box is (cw x ch tiles from col0, row0) at every tile's corners (lightGrid() in
  // lighting.js), by the lights and sky of the last light map on this map (Lighting.frame). none with
  // no lighting, which is daylight (litAt())
  light(map, col0, row0, cw, ch) {
    const f = typeof Lighting === 'undefined' ? null : Lighting.frame;
    this.frame = f?.map === map && f.lights ? f : null;
    if (!this.frame) return;
    // the same light map as last time, on levels that keep one a while (graphics.js)
    const box = [col0, row0, cw, ch].join();
    if (this.gridOf === f && this.gridBox === box) return;
    this.gridOf = f;
    this.gridBox = box;
    this.gw = cw + 1;
    this.grid = lightGrid(f, col0 * TILE, row0 * TILE, cw + 1, ch + 1, TILE);
    // the sky and sun's light alone, which washes out reflections by day
    this.daylight = Math.max(...f.ambient.map((c, i) => c + (f.sky.sun?.[i] ?? 0)));
  },

  // how lit picture px lx, ly in the box is, blended between its tile's corners: 0 at or under the
  // first light of [from, to], 1 at or over the second. 1 with no lighting
  litAt(lx, ly, [from, to]) {
    if (!this.frame) return 1;
    const gx = Math.max(0, Math.min(this.gw - 1.001, lx / SURFACE_ART));
    const gy = Math.max(0, Math.min(this.grid.length / this.gw - 1.001, ly / SURFACE_ART));
    const c = Math.floor(gx);
    const r = Math.floor(gy);
    const fx = gx - c;
    const fy = gy - r;
    const g = this.grid;
    const at = r * this.gw + c;
    const top = g[at] + (g[at + 1] - g[at]) * fx;
    const bottom = g[at + this.gw] + (g[at + this.gw + 1] - g[at + this.gw]) * fx;
    return Math.max(0, Math.min(1, (top + (bottom - top) * fy - from) / (to - from)));
  },

  // reflections (the top of the file) of what glows on map, the closest to the middle first. each px
  // is kept (mirrored) for lightUp() to light
  reflections(map, now) {
    this.mirrored = [];
    this.gleamOn = null;
    const f = this.frame;
    if (!f) return;
    const R = SURFACE_LIGHT.reflect;
    const washed = R.night - R.day * this.daylight;
    if (washed <= 0) return;
    const middle = { x: this.ox + this.w / 2, y: this.oy + this.h / 2 };
    const sources = this.glowing(map, f);
    sources.sort((p, q) => Math.hypot(p.ax - middle.x, p.ay - middle.y) - Math.hypot(q.ax - middle.x, q.ay - middle.y));
    for (const s of sources.slice(0, R.most)) this.reflect(s, s.level * washed, now);
  },

  // what's mirrored (reflections()), each { ax, ay (its feet, picture px), level (how bright), pic
  // (paintOf()) }: every glowing object's glowing paint (glowImage) as bright as its light is now,
  // and every other light of the frame f as a dot its colour, wider for a bar, bigger for a big light,
  // as high up as it hangs. only ones whose reflection could reach the layer
  glowing(map, f) {
    const R = SURFACE_LIGHT.reflect;
    const list = [];
    const near = (ax, ay, half, up) => ax + half >= this.ox && ax - half < this.ox + this.w && ay < this.oy + this.h && ay + up + R.tail >= this.oy;
    const pictured = new Set();
    const time = millis() / 1000;
    for (const obj of map.standingObjects?.() ?? []) {
      const type = OBJECT_TYPES[obj.type]; // objects.js
      const art = type?.glowImage ? getArt(type.glowImage, 'object', type.name) : null; // art.js
      if (!artLoaded(art)) continue;
      pictured.add(obj);
      const ax = Math.round(((obj.col + type.width / 2) * TILE) / ART_SCALE);
      const ay = Math.round(((obj.row + type.height) * TILE) / ART_SCALE);
      const pic = this.paintOf(art, objectTurn(obj)?.frame ?? artFrame(art, time)); // lightkinds.js
      if (pic && near(ax, ay, pic.w / 2, pic.h)) list.push({ ax, ay, level: f.levels.get(obj) ?? 1, pic });
    }
    for (const l of f.lights) {
      if (l.window || pictured.has(l.owner)) continue;
      const level = Math.max(...l.rgb);
      const ax = Math.round(l.x / ART_SCALE);
      const ay = Math.round(l.y / ART_SCALE);
      const up = Math.round((l.up ?? l.z) / ART_SCALE);
      const big = l.radius >= R.big ? 1 : 0;
      const half = l.length ? Math.round((l.length / 2 / ART_SCALE) * Math.abs(Math.cos(l.angle))) : big;
      if (level <= 0 || !near(ax, ay, half, up)) continue;
      const rgb = l.rgb.map((c) => (c / level) * 255);
      const rows = [];
      for (let k = 0; k <= big; k++) {
        rows[up + k] = [];
        for (let x = -half; x <= half; x++) rows[up + k].push({ x, rgb, lum: 1, top: k === big });
      }
      list.push({ ax, ay, level, pic: { w: half * 2 + 1, h: up + big + 1, rows } });
    }
    return list;
  },

  // the glowing px of a frame of a picture (art.js) on the art grid, { w, h, rows }, rows[up] the px
  // up from its bottom row, each { x (from its middle), rgb, lum (how bright, 0 to 1), top (none
  // glows above it) }. read once a picture and frame
  paintOf(art, frame) {
    this.glowPics ??= new WeakMap();
    let frames = this.glowPics.get(art);
    if (!frames) this.glowPics.set(art, (frames = []));
    if (frames[frame]) return frames[frame];
    // not off the graphics card, which stopped the game for up to 160 ms
    const source = art.img && MapColours.painted(art.img); // mapcolours.js
    if (!source) return null;
    const { w: fw, h: fh } = frameSize(art);
    const w = Math.max(1, Math.round((fw * art.scale) / ART_SCALE));
    const h = Math.max(1, Math.round((fh * art.scale) / ART_SCALE));
    const s = source.width / art.img.width;
    this.reader ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const c = this.reader;
    c.canvas.width = w;
    c.canvas.height = h;
    c.imageSmoothingEnabled = false;
    c.drawImage(source, s * frame * fw, 0, s * fw, s * fh, 0, 0, w, h);
    const data = c.getImageData(0, 0, w, h).data;
    const rows = [];
    const glows = (x, y) => y >= 0 && data[(y * w + x) * 4 + 3] >= 128;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!glows(x, y)) continue;
        const i = (y * w + x) * 4;
        const rgb = [data[i], data[i + 1], data[i + 2]];
        (rows[h - 1 - y] ??= []).push({ x: x - Math.floor(w / 2), rgb, lum: Math.max(...rgb) / 255, top: !glows(x, y - 1) });
      }
    }
    return (frames[frame] = { w, h, rows });
  },

  // one source's reflection (glowing()), strength as bright as it shows: its picture upside down under
  // its feet (SURFACE_MIRROR's squash), every row sliding with the waves and broken into dashes, more
  // of them further down, so a big lit window shimmers rather than showing as a block. under each
  // shape (its top, mirrored) a streak runs on down, longer the brighter it is, broken where wave
  // fronts face you: a lamp's glitter path. streaks first, so the picture's shape stays on top
  reflect(s, strength, now) {
    const R = SURFACE_LIGHT.reflect;
    const M = SURFACE_MIRROR;
    const seed = (s.ax * 7 + s.ay * 13) & 0xffff;
    const flick = Math.floor(now * R.flicker + (seed % 7) / 7);
    const long = Math.ceil(s.pic.h * M.squash) + R.tail + 1;
    // each row down from its feet: how far down (0 to 1), how far it's slid, and its wave front
    const slide = [];
    const front = [];
    for (let dy = 0; dy <= long; dy++) {
      const y = s.ay + dy;
      slide.push(Math.round(Math.sin(now * R.speed + y * 0.9 + seed) * R.wobble * (0.4 + dy / long)));
      front.push(Math.sin((y / R.crests - now * R.roll) * Math.PI * 2 + seed));
    }
    // each px where it's mirrored, and how strongly by the liquid there (Shine, Mirrors). only the
    // rows mirrored onto the layer
    const shown = [];
    const lowest = Math.max(0, Math.floor((this.oy - s.ay) / M.squash));
    const highest = Math.min(s.pic.rows.length - 1, Math.ceil((this.oy + this.h - s.ay) / M.squash));
    for (let up = lowest; up <= highest; up++) {
      const dy = Math.round(up * M.squash);
      const ly = s.ay + dy - this.oy;
      if (ly < 0 || ly >= this.h) continue;
      for (const p of s.pic.rows[up] ?? []) {
        const lx = s.ax + p.x - this.ox;
        if (lx < 0 || lx >= this.w) continue;
        const type = this.liquidAt(lx, ly);
        if (!type) continue;
        const str = Math.min(1, strength * p.lum * (type.shine ?? 1) * Math.min(1, (type.reflects ?? 0) / R.clear));
        if (str >= R.faintest) shown.push({ p, dy, str });
      }
    }
    for (const { p, dy, str } of shown) {
      // weak ones barely streak, so sparks and embers are a px or two
      const tail = p.top ? Math.round(R.tail * str * str) : 0;
      for (let k = -Math.round(tail * R.above); k <= tail; k++) {
        const at = dy + k;
        if (!k || at < 0) continue;
        const along = Math.abs(k) / (tail + 1);
        if (front[at] < -0.3 || surfaceHash(s.ay + at, flick, seed + p.x) > 1 - along * 0.6) continue;
        // a bright one's glitter spreads a px or two either side
        const spread = Math.round(R.spread * str * (1 - along) * surfaceHash(p.x, s.ay + at, seed + flick + 1));
        const tint = R.tint[0] + (R.tint[1] - R.tint[0]) * along;
        for (let dx = -spread; dx <= spread; dx++) this.gleam(s.ax + p.x + slide[at] + dx, s.ay + at, p.rgb, str * (1 - along * 0.6), tint);
      }
    }
    for (const { p, dy, str } of shown) {
      // the part of it that's gaps here
      const far = dy / long;
      const gaps = R.broken + (1 - R.broken) * M.gaps * far;
      const x = s.ax + p.x + slide[dy];
      if (front[dy] < -1 + gaps || surfaceHash(Math.floor((x + (seed % R.dash)) / R.dash), s.ay + dy, seed + flick) < gaps) continue;
      this.gleam(x, s.ay + dy, p.rgb, str * (1 - far * 0.5), R.tint[0]);
    }
  },

  // a reflection's px at ax, ay (picture px) if the liquid shows there: its colour rgb (0 to 255) over
  // the liquid's whitest by tint, a little of the liquid's light tone in it when it's weak (strength)
  gleam(ax, ay, rgb, strength, tint) {
    const lx = ax - this.ox;
    const ly = ay - this.oy;
    if (lx < 0 || ly < 0 || lx >= this.w || ly >= this.h || !this.water[ly * this.w + lx]) return;
    // the liquid's tones, kept while it's the same liquid (reflections() forgets them each frame)
    const type = this.liquidAt(lx, ly);
    if (type !== this.gleamOn) {
      this.gleamOn = type;
      this.gleamTones = this.palette(type).rgb;
    }
    const { light, foam } = this.gleamTones;
    const k = Math.min(1, 0.4 + strength);
    const tone = (i) => light[i] + (foam[i] + (rgb[i] - foam[i]) * tint - light[i]) * k;
    this.pixels[ly * this.w + lx] = packColour([tone(0), tone(1), tone(2)]);
    const lit = (strength * SURFACE_LIGHT.reflect.light) / 255;
    this.mirrored.push({ ax, ay, length: 1, rgb: [rgb[0] * lit, rgb[1] * lit, rgb[2] * lit] });
  },

  // step 1 of the light map (Lighting.build() in lighting.js, its ctx in world positions): the light
  // the liquid gives back, added on wherever this frame's surface showed it (the top of the file)
  lightUp(ctx, f) {
    if (this.drawn !== f.map) return;
    this.drawn = null;
    const { w, h, water } = this;
    if (this.glow?.width !== w || this.glow.height !== h) {
      this.glow ??= document.createElement('canvas');
      this.glow.width = w;
      this.glow.height = h;
      this.glowImage = new ImageData(w, h);
      this.glowPixels = new Uint32Array(this.glowImage.data.buffer);
      this.glowFor = null;
    }
    // [r, g, b] 0 to 255 as the light map stores it (Lighting.stored())
    const stored = (rgb) => rgb.map((c) => Math.min(255, (c / Lighting.headroom) * 255));
    const sky = f.sky.sky.map((c, i) => (c + (f.sky.sun?.[i] ?? 0) * SURFACE_LIGHT.sun) * SURFACE_LIGHT.sky);
    // what each liquid gives back, and packed for the layer
    const given = new Map();
    const gives = (type) => {
      if (!given.has(type)) {
        const rgb = sky.map((c) => c * (type.shine ?? 1));
        given.set(type, { rgb, packed: packColour(stored(rgb)) });
      }
      return given.get(type);
    };
    // the sky's light on every px of it, only gone over again when the shore or the sky's changed
    const px = this.glowPixels;
    const look = this.kinds.map((type) => gives(type).packed).join();
    let changed = false;
    if (this.glowFor !== water || this.glowLook !== look) {
      px.fill(0);
      this.eachWet((i, type) => {
        px[i] = gives(type).packed;
      });
      this.glowFor = water;
      this.glowLook = look;
      changed = true;
    } else {
      for (const i of this.glowed) px[i] = gives(this.liquidAt(i % w, Math.floor(i / w))).packed;
      changed = this.glowed.length > 0;
    }
    // and the reflections' on top, wiped off again next frame
    this.glowed = [];
    for (const m of this.mirrored) {
      const ly = m.ay - this.oy;
      for (let lx = m.ax - this.ox; lx < m.ax - this.ox + m.length; lx++) {
        if (lx < 0 || ly < 0 || lx >= w || ly >= h || !water[ly * w + lx]) continue;
        const from = gives(this.liquidAt(lx, ly)).rgb;
        const max = 255 / Lighting.headroom;
        px[ly * w + lx] = packColour([0, 1, 2].map((c) => Math.min(255, (from[c] + m.rgb[c]) * max)));
        this.glowed.push(ly * w + lx);
      }
    }
    if (changed || this.glowed.length) {
      this.glow.getContext('2d').putImageData(this.glowImage, 0, 0);
      // sent to the graphics card again only when it's changed (glcanvas.js)
      this.glow.stamp = (this.glow.stamp ?? 0) + 1;
    }
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 1;
    ctx.drawImage(this.glow, this.ox * ART_SCALE, this.oy * ART_SCALE, w * ART_SCALE, h * ART_SCALE);
    ctx.restore();
  },

  // the bank's shade: down each column, the first few px of liquid below the ground's edge, wavering
  // (SURFACE_LIGHT.waver)
  bank(now) {
    for (let lx = 0; lx < this.w; lx++) {
      const edge = this.banks[lx];
      if (!edge.length) continue;
      const waver = Math.round(SURFACE_LIGHT.waver * Math.sin(now * SURFACE_LIGHT.waverSpeed + (lx + this.ox) * 0.4));
      const deep = SURFACE.bank - (surfaceNoise((lx + this.ox) / 3, 5) < 0.4 ? 1 : 0) + waver;
      for (let k = 0; k < edge.length; k += 2) {
        if (edge[k + 1] > deep) continue;
        const i = edge[k];
        if (this.bottomPx?.[i]) this.pixels[i] = inShade(this.bottomPx[i]); // bottom.js
        else this.tint(i, 'shade');
      }
    }
  },

  // foam along every bit of shore that's the ground's edge looking way (SURFACE_WAYS): along each line
  // of px that way, the liquid's distance out from the ground rolls in and out, two waves of different
  // lengths so it never quite repeats, and there's only foam where a slowly drifting stretch of it is
  // (surfaceNoise()), white in the middle of a stretch and lighter liquid at its ends
  foam(way, now) {
    const lap = (now / SURFACE.lapTime) * Math.PI * 2;
    const lines = this.foams[SURFACE_WAYS.indexOf(way)];
    for (let line = 0; line < lines.length; line++) {
      if (!lines[line].length) continue;
      const along = line + (way.dx ? this.oy : this.ox);
      const there = surfaceNoise(along / 3 + now * 0.3, way.seed);
      if (there > SURFACE.foam) continue;
      const wave = 0.6 * Math.sin(lap + along * 0.23 + way.seed * 1.3) + 0.4 * Math.sin(lap * 0.47 - along * 0.13 + 2.1);
      const out = 1 + SURFACE.foamNear + Math.round(((wave + 1) / 2) * (SURFACE.foamFar - SURFACE.foamNear));
      const tone = there < SURFACE.foam * 0.6 ? 'foam' : 'light';
      for (const i of lines[line][out] ?? []) this.tint(i, tone);
    }
  },

  // particle p (particles.js) went into liquid (a tile kind) where it is, the way it does in it
  // (PARTICLE_IN_LIQUID or PARTICLE_IN_HOT, its effect's inLiquid if not given). kept until it's
  // faded, and drawn whenever its bit of liquid's on screen. forgotten on changing map (clear())
  splash(p, liquid, way = p.effect.inLiquid) {
    const now = millis() / 1000;
    this.splashes = this.splashes.filter((s) => now - s.born < s.lasts);
    if (this.splashes.length >= SURFACE.splashes) this.splashes.shift();
    const e = p.effect;
    const cloud = way === 'dissolves' && liquid.clarity > 0 && !e.glow && !p.img && e.cloudSize > 0;
    const sizzle = way === 'sizzles';
    const ring = (particleSize(p) * e.splashRing) / 100; // particles.js
    if (!cloud && !ring && !sizzle) return;
    const s = { x: p.x, y: p.y, born: now, ring, cloud, sizzle, size: particleSize(p), lasts: Math.max(SURFACE.ringFor, SURFACE.sizzleFor, cloud ? e.cloudTime : 0), seed: Math.floor(Math.random() * 1e6) };
    if (cloud) {
      // its colour seen through the liquid, stronger in the middle and for more solid effects
      const base = this.palette(liquid).base;
      const rgb = particleRgb(p);
      const strength = e.opacity / 100;
      s.start = particleSize(p) / ART_SCALE / 2 + 0.5;
      s.spread = e.cloudSize / ART_SCALE;
      s.time = e.cloudTime;
      s.core = packColour(mixRgb(base, rgb, Math.min(1, (0.5 + liquid.clarity * 0.6) * strength)));
      s.edge = packColour(mixRgb(base, rgb, (0.3 + liquid.clarity * 0.4) * strength));
    }
    this.splashes.push(s);
  },

  clear() {
    this.splashes = [];
    this.stirs = [];
    if (typeof Blooms !== 'undefined') Blooms.clear();
  },

  // water landing at x, y (world px) in a liquid with a sheen, opening rings in it (SURFACE.stir, stirredFilm())
  stir(x, y) {
    const { near, feeds, most } = SURFACE.stir;
    const now = millis() / 1000;
    const [ax, ay] = [x / ART_SCALE, y / ART_SCALE];
    let s = this.stirs.find((one) => Math.hypot(one.x - ax, one.y - ay) < near);
    if (!s) {
      if (this.stirs.length >= most) this.stirs.shift();
      this.stirs.push((s = { x: ax, y: ay, born: now, much: 0 }));
    }
    s.much = Math.min(1, s.much + feeds);
    s.fed = now;
  },

  // a ring opening on liquid (a tile kind) at x, y (world px), about size px across, like a splash's
  // (ring()). sizzling in a hot one. for whatever touches the surface: an arrow skimming it, bubbles
  // off something sunk
  ringAt(liquid, x, y, size) {
    const now = millis() / 1000;
    this.splashes = this.splashes.filter((s) => now - s.born < s.lasts);
    if (this.splashes.length >= SURFACE.splashes) this.splashes.shift();
    this.splashes.push({ x, y, born: now, ring: size, cloud: false, sizzle: Boolean(liquid.hot), size, lasts: Math.max(SURFACE.ringFor, SURFACE.sizzleFor), seed: Math.floor(Math.random() * 1e6) });
  },

  // something size px across (an arrow, a dropped item) landing in liquid (a tile kind) at x, y on
  // map: a ring, its Dropping in particles (dropParticles, tiles.js), and one of its splash sounds,
  // quieter and higher than someone stepping in (Character.inLiquid() in character.js)
  plop(liquid, x, y, size, map) {
    this.ringAt(liquid, x, y, size);
    if (typeof LilyPads !== 'undefined') LilyPads.landed(x, y, size); // lilypads.js
    if (typeof Ducks !== 'undefined') Ducks.landed(x, y, size); // ducks.js
    for (const effect of liquid.dropParticles ?? []) Particles.burst(effect, x, y); // particles.js
    const sounds = liquid.splashSounds ?? [];
    const sound = sounds[Math.floor(Math.random() * sounds.length)];
    if (sound) playSound(sound, { x, y, map }, null, { volume: SURFACE.plopVolume, rate: SURFACE.plopRate * (0.92 + Math.random() * 0.16), doppler: 0 }); // sound.js
  },

  // the liquid showing at picture px ax, ay (counting from the world's 0, 0) on this frame's layer, or
  // null where there's none (the ground's edge over it, or off it). for drawing things in it, like an
  // arrow's reflection (weapons.js)
  under(ax, ay) {
    const lx = ax - this.ox;
    const ly = ay - this.oy;
    if (!this.showing || lx < 0 || ly < 0 || lx >= this.w || ly >= this.h || !this.water[ly * this.w + lx]) return null;
    return this.liquidAt(lx, ly);
  },

  // a splash's ring, age seconds in: opening out from a px to about the particle's size, light at
  // first, and breaking up as it goes
  ring(s, age) {
    const t = age / SURFACE.ringFor;
    if (t >= 1 || !s.ring) return;
    const rx = 0.5 + t * (1.5 + s.ring / ART_SCALE);
    const ry = Math.max(0.5, rx * 0.5);
    const cx = s.x / ART_SCALE;
    const cy = s.y / ART_SCALE;
    const n = Math.ceil(Math.PI * 2 * rx * 1.5);
    for (let i = 0; i < n; i++) {
      if (surfaceHash(Math.floor((i / n) * 8), s.seed, 4) < t) continue;
      const angle = (i / n) * Math.PI * 2;
      this.put(Math.round(cx + rx * Math.cos(angle)), Math.round(cy + ry * Math.sin(angle)), t < 0.4 ? 'light' : 'mid');
    }
  },

  // a sizzle, age seconds in: a few bright px spitting round where it went in, somewhere new every
  // frame or so, fewer and darker as it dies down
  sizzle(s, age) {
    const t = age / SURFACE.sizzleFor;
    if (t >= 1) return;
    const reach = 1.5 + s.size / ART_SCALE;
    const frame = Math.floor(age * 30);
    const spits = Math.ceil(SURFACE.sizzleSpits * (1 - t));
    for (let i = 0; i < spits; i++) {
      const angle = surfaceHash(frame, i, s.seed) * Math.PI * 2;
      const out = surfaceHash(i, frame, s.seed) * reach;
      this.put(Math.round(s.x / ART_SCALE + Math.cos(angle) * out), Math.round(s.y / ART_SCALE + Math.sin(angle) * out * 0.6), t < 0.5 ? 'foam' : 'light');
    }
  },

  // a splash's cloud, age seconds in: a blob spreading out quickly then slowing, with a ragged edge.
  // its strong middle thins away first, then it breaks up into short dashes like the rest of the
  // surface (which ones go is fixed, so it never flickers)
  cloud(s, age) {
    const t = age / s.time;
    if (t >= 1) return;
    const rx = s.start + s.spread * (1 - (1 - t) ** 2);
    const ry = rx * 0.75;
    const cx = s.x / ART_SCALE;
    const cy = s.y / ART_SCALE;
    for (let ay = Math.floor(cy - ry); ay <= Math.ceil(cy + ry); ay++) {
      for (let ax = Math.floor(cx - rx); ax <= Math.ceil(cx + rx); ax++) {
        const d = ((ax - cx) / rx) ** 2 + ((ay - cy) / ry) ** 2 + (surfaceHash(ax, ay, s.seed) - 0.5) * 0.3;
        if (d > 1 || surfaceHash(ay, Math.floor(ax / 3), s.seed) < t ** 0.8) continue;
        this.put(ax, ay, d < 0.5 - t ? s.core : s.edge);
      }
    }
  },

  // the ring round a floating particle (ParticleSystem.floatOn()) where it sits in the surface, a
  // picture px out from its edge, at its floor spot so it bobs against it. lighter while jostled
  floating(p) {
    const half = particleSize(p) / 2 / ART_SCALE;
    const rx = (p.effect.stretch / 100) * half + 1;
    const ry = Math.max(1, half * 0.5 + 0.5);
    const cx = p.x / ART_SCALE;
    const cy = p.y / ART_SCALE + half * 0.5;
    // burning, the rim flickers bright
    const tone = p.burning !== undefined ? (surfaceHash(Math.floor(p.burning * 12), Math.floor(p.phase * 1000), 9) < 0.5 ? 'foam' : 'light') : p.jostle > 0.3 ? 'light' : 'mid';
    const n = Math.ceil(Math.PI * 2 * rx * 1.5);
    for (let i = 0; i < n; i++) {
      const angle = (i / n) * Math.PI * 2;
      this.put(Math.round(cx + rx * Math.cos(angle)), Math.round(cy + ry * Math.sin(angle)), tone);
    }
  },

  // an empty layer w x h picture px, kept from frame to frame while it's the same size
  begin(w, h) {
    if (this.canvas?.width !== w || this.canvas.height !== h) {
      this.canvas ??= document.createElement('canvas');
      this.canvas.width = w;
      this.canvas.height = h;
      this.image = new ImageData(w, h);
      this.pixels = new Uint32Array(this.image.data.buffer);
    }
    this.w = w;
    this.h = h;
    this.pixels.fill(0);
  },

  // colours a picture px (ax, ay, counting from the world's 0, 0) if the liquid shows there (shore()).
  // colour is one of the liquid's (palette()) by name, or a packed one (packColour())
  put(ax, ay, colour) {
    const lx = ax - this.ox;
    const ly = ay - this.oy;
    if (lx < 0 || ly < 0 || lx >= this.w || ly >= this.h || !this.water[ly * this.w + lx]) return;
    if (typeof colour === 'string') this.tint(ly * this.w + lx, colour);
    else this.pixels[ly * this.w + lx] = colour;
  },

  // one of the liquid's own tones on px i of the layer, where the liquid shows
  tint(i, tone) {
    const type = this.kinds.length === 1 ? this.kinds[0] : this.liquidAt(i % this.w, Math.floor(i / this.w));
    this.pixels[i] = this.palette(type)[tone];
  },

  // the liquid in the quarter tile at lx, ly (picture px in the box), or null
  liquidAt(lx, ly) {
    const half = SURFACE_ART / 2;
    return this.quarters[Math.floor(ly / half) * this.qw + Math.floor(lx / half)];
  },

  // a liquid's few flat colours, packed for the layer, and as css (css) for drawing them elsewhere
  // (the ring round waders, drawInLiquid() in character.js)
  palette(type) {
    let palette = this.palettes.get(type);
    if (palette?.colour === type.colour && palette.surfaceColour === type.surfaceColour && palette.wears === MapColours.name) return palette;
    const base = hexToRgb(MapColours.hex(type.colour)); // particles.js, mapcolours.js
    const top = hexToRgb(type.surfaceColour);
    const tones = { shade: base.map((v) => v * SURFACE.bankShade), mid: mixRgb(base, top, 0.35), light: mixRgb(base, top, 0.7), foam: top };
    palette = { colour: type.colour, surfaceColour: type.surfaceColour, wears: MapColours.name, base, css: {}, rgb: tones };
    for (const [name, rgb] of Object.entries(tones)) {
      palette[name] = packColour(rgb);
      palette.css[name] = `rgb(${rgb.map(Math.round).join(', ')})`;
    }
    // over a rainbow it's the rainbow that's in the shade, not a strip of one colour
    if (type.sheen) palette.shade = ((packColour([60, 32, 108]) & 0xffffff) | (SURFACE.sheen.shade << 24)) >>> 0;
    this.palettes.set(type, palette);
    return palette;
  },

  // now and then a short dash of light somewhere on a tile, growing and shrinking over glintFor
  // seconds. each tile has its own time between them, and every one's somewhere new on it. fewer the
  // less light's on it (SURFACE_LIGHT.glints) and the less it shines (type, its tile kind)
  glint(col, row, now, type, seed = 0) {
    const [soonest, latest] = SURFACE.glintEvery;
    const every = soonest + (latest - soonest) * surfaceHash(col, row, 1 + seed);
    const time = now + surfaceHash(col, row, 2 + seed) * every;
    const shown = (time % every) / SURFACE.glintFor;
    if (shown >= 1) return;
    const n = Math.floor(time / every) + seed;
    const lit = this.litAt(col * SURFACE_ART - this.ox + SURFACE_ART / 2, row * SURFACE_ART - this.oy + SURFACE_ART / 2, SURFACE_LIGHT.glints);
    // the extra ones of a low sun are thickest under it, and gone by the far side
    const near = seed ? 1.1 - 1.5 * Math.abs((col + 0.5) * TILE - this.sunEdge) / this.viewWide : 1;
    if (surfaceHash(col, row, n + 1000) >= lit * near * (type.shine ?? 1)) return;
    const length = Math.round(Math.sin(shown * Math.PI) * 3);
    if (!length) return;
    // clear of the shore's foam, drifting a px along as it goes
    const gx = col * SURFACE_ART + 4 + Math.floor(surfaceHash(col, row, n) * 6) + Math.floor(shown * 2);
    const gy = row * SURFACE_ART + 5 + Math.floor(surfaceHash(row, col, n) * 7);
    for (let i = 0; i < length; i++) this.put(gx + i - (length >> 1), gy, length > 2 && i === 1 ? 'foam' : 'light');
  },

  // a line from x1, y1 to x2, y2 (world px), width px wide, for wakes (Wakes.drawArm()). over a picture
  // px wide it's solid and light, twice as thick over about two. thinner, it's the darker tone and
  // breaks up: it only shows if seed (0 to 1, fixed for that bit) is under how thick it is
  line(x1, y1, x2, y2, width, seed) {
    const ink = width / ART_SCALE;
    if (ink < 1 && seed > ink) return;
    const colour = ink >= 1 ? 'light' : 'mid';
    const ax1 = Math.round(x1 / ART_SCALE);
    const ay1 = Math.round(y1 / ART_SCALE);
    const ax2 = Math.round(x2 / ART_SCALE);
    const ay2 = Math.round(y2 / ART_SCALE);
    const steps = Math.max(Math.abs(ax2 - ax1), Math.abs(ay2 - ay1));
    // thick ones grow across the line
    const flat = Math.abs(ax2 - ax1) >= Math.abs(ay2 - ay1);
    for (let i = 0; i <= steps; i++) {
      const ax = Math.round(ax1 + ((ax2 - ax1) * i) / (steps || 1));
      const ay = Math.round(ay1 + ((ay2 - ay1) * i) / (steps || 1));
      this.put(ax, ay, colour);
      if (ink >= 1.8) this.put(ax + (flat ? 0 : 1), ay + (flat ? 1 : 0), colour);
    }
  },

  // a ripple particle (onSurface()) as a pixel ring in its colour mixed into the liquid's, by how
  // strong it is (opacity). fading, it breaks into fewer and fewer bits of ring rather than going
  // see-through
  ripple(p) {
    const e = p.effect;
    const fade = particleAlpha(p) / (e.opacity / 100);
    if (fade <= 0) return;
    const half = particleSize(p) / 2 / ART_SCALE;
    const rx = (e.stretch / 100) * half;
    const ry = half;
    const cx = p.x / ART_SCALE;
    const cy = p.y / ART_SCALE;
    if (cx < this.ox || cy < this.oy || cx >= this.ox + this.w || cy >= this.oy + this.h) return;
    const type = this.liquidAt(Math.floor(cx - this.ox), Math.floor(cy - this.oy));
    if (!type) return;
    const colour = packColour(mixRgb(this.palette(type).base, p.rgb, Math.min(1, e.opacity / 100)));
    const seed = Math.floor(p.phase * 1000);
    const n = Math.ceil(Math.PI * 2 * Math.max(rx, ry) * 1.5);
    for (let i = 0; i < n; i++) {
      if (surfaceHash(Math.floor((i / n) * 12), seed, 3) > fade) continue;
      const angle = (i / n) * Math.PI * 2;
      this.put(Math.round(cx + rx * Math.cos(angle)), Math.round(cy + ry * Math.sin(angle)), colour);
    }
  },

  // part of a ring round x, y (world px), rx by ry, from and to radians, a picture px at a time, in
  // the current fill colour on the canvas, in world positions. for the ring round waders
  // (drawInLiquid() in character.js)
  arc(x, y, rx, ry, from, to) {
    const ctx = drawingContext;
    const n = Math.ceil(((to - from) * Math.max(rx, ry) * 1.5) / ART_SCALE);
    const done = new Set();
    for (let i = 0; i <= n; i++) {
      const angle = from + ((to - from) * i) / n;
      const ax = Math.round((x + rx * Math.cos(angle)) / ART_SCALE);
      const ay = Math.round((y + ry * Math.sin(angle)) / ART_SCALE);
      if (done.has(ax * 100000 + ay)) continue;
      done.add(ax * 100000 + ay);
      ctx.fillRect(ax * ART_SCALE, ay * ART_SCALE, ART_SCALE, ART_SCALE);
    }
  },
};

// a liquid's waves' colours, [underside, stroke, brightest] over each shelf of its bottom (bottomSteps() in bottom.js)
function waveTones(type) {
  const top = hexToRgb(type.surfaceColour);
  return bottomSteps(type).map((from) => {
    const range = Math.max(0.01, Math.abs(toOklab(top)[0] - toOklab(from)[0])); // mapcolours.js
    return SURFACE.waveTones.map((step) => mixRgb(from, top, Math.min(0.6, (step * type.waves) / range)));
  });
}

// every px of the waves showing at time (seconds) in the box w x h px from left, top (picture px from the world's 0, 0):
// put(x, y, tone), x and y from the box's corner and tone which of waveTones()'s it is
function waveStrokes(left, top, w, h, time, put) {
  const { cell: [cw, ch], life, length, rise, roll, breeze, gust, plenty } = SURFACE.waves;
  const between = ([from, to], v) => from + (to - from) * v;
  const dot = (x, y, tone) => {
    if (x >= left && x < left + w && y >= top && y < top + h) put(x - left, y - top, tone);
  };
  for (let row = Math.floor(top / ch) - 1; row <= (top + h) / ch + 1; row++) {
    for (let col = Math.floor(left / cw) - 1; col <= (left + w) / cw + 1; col++) {
      // each cell has one after another, everything about each its own
      const lasts = between(life, surfaceHash(col, row, 61));
      const lives = time / lasts + surfaceHash(col, row, 62);
      const n = Math.floor(lives);
      const age = lives - n;
      const own = (k) => surfaceHash(col, row, 2000 + n * 8 + k);
      const x = (col + own(0)) * cw;
      const y = (row + own(1) * 0.7) * ch;
      // how breezy it was as it began, along two slanted lines so patches of it have no pattern
      const blown = n * lasts * gust;
      const windy = (surfaceNoise(x / breeze[0] + y / 90 - blown, 71) + surfaceNoise(y / breeze[1] - x / 110 - blown / 2, 72)) / 2;
      if (own(2) > windy * plenty) continue;
      const half = between(length, own(3) * Math.min(1, 0.35 + windy)) / 2;
      const bright = windy > 0.55 ? 2 : 1;
      // mostly swooshes, either way round, and a few arches
      const squiggle = own(6) < 0.8;
      const turn = squiggle ? (own(4) < 0.5 ? 1 : -1) * Math.PI / 2 : 0;
      const mx = x + roll[0] * (age - 0.5);
      const my = Math.round(y + roll[1] * (age - 0.5));
      // the stroke, thicker in the middle, and a shorter, fainter ripple following behind it
      const stroke = (cx, cy, long, late, thick, tone) => {
        const at = Math.max(0, Math.min(1, age * 1.2 - late));
        const reach = long * Math.min(1, Math.sin(at * Math.PI) * 1.7);
        const gap = Math.max(0, at - 0.6) * 1.8 * long;
        if (reach - gap < 2) return; // a speck
        for (let k = -Math.floor(reach); k <= reach; k++) {
          const out = Math.abs(k);
          if (out < gap) continue;
          const sy = cy - Math.round(rise * Math.min(1, long / 11) * Math.cos((k / long) * Math.PI * (squiggle ? 0.8 : 0.5) + turn));
          dot(Math.round(cx) + k, sy, tone);
          if (thick && out < reach * 0.7) dot(Math.round(cx) + k, sy + 1, out < reach * 0.4 ? tone : 0);
        }
      };
      stroke(mx, my, half, 0, true, bright);
      if (half > 6) stroke(mx + (own(5) - 0.5) * half, my - 4, half * 0.6, 0.2, false, 0);
    }
  }
}

// a liquid's melt's colours: [its cooler parts, hotter, hottest], as clear as its Melt
function meltTones(type) {
  const base = hexToRgb(MapColours.hex(type.colour)); // particles.js, mapcolours.js
  const top = hexToRgb(type.surfaceColour);
  return [mixRgb(base, [44, 20, 30], 0.13 * type.melt), mixRgb(base, top, 0.14 * type.melt), mixRgb(base, top, 0.32 * type.melt)];
}

// how hot the melt is, 0 to 1: smooth streaks, wider than they're tall, on a picture that repeats. two of them sliding
// over each other are what makes it churn (meltStreaks())
const MELT_HEAT = { w: 256, h: 128, px: null };
function meltHeat() {
  const { w, h } = MELT_HEAT;
  if (MELT_HEAT.px) return MELT_HEAT.px;
  const px = new Float32Array(w * h);
  const ease = (t) => t * t * (3 - 2 * t);
  for (const [across, down, much] of [[6, 9, 0.66], [15, 20, 0.34]]) {
    const at = (c, r) => surfaceHash(c % across, r % down, 90 + across);
    for (let y = 0; y < h; y++) {
      const r = (y / h) * down;
      const r0 = Math.floor(r);
      const v = ease(r - r0);
      for (let x = 0; x < w; x++) {
        const c = (x / w) * across;
        const c0 = Math.floor(c);
        const u = ease(c - c0);
        const upper = at(c0, r0) * (1 - u) + at(c0 + 1, r0) * u;
        const lower = at(c0, r0 + 1) * (1 - u) + at(c0 + 1, r0 + 1) * u;
        px[y * w + x] += much * (upper * (1 - v) + lower * v);
      }
    }
  }
  return (MELT_HEAT.px = px);
}

// every px of the melt that isn't just the liquid's own colour at time (seconds) in the box w x h px from left, top, like
// waveStrokes(): tone is which of meltTones()'s it is
function meltStreaks(left, top, w, h, time, put) {
  const { slide, bands: [cooler, hotter, hottest] } = SURFACE.melt;
  const heat = meltHeat();
  const wide = MELT_HEAT.w;
  const mw = wide - 1;
  const mh = MELT_HEAT.h - 1;
  const [[ax, ay], [bx, by]] = slide.map((way) => way.map((v) => Math.floor(time * v)));
  for (let y = 0; y < h; y++) {
    const one = ((y + top - ay) & mh) * wide;
    const two = ((y + top - by + 57) & mh) * wide;
    for (let x = 0; x < w; x++) {
      const v = (heat[one + ((x + left - ax) & mw)] + heat[two + ((x + left - bx + 101) & mw)]) / 2;
      if (v < cooler) put(x, y, 0);
      else if (v > hotter) put(x, y, v > hottest ? 2 : 1);
    }
  }
}

// a liquid's sheen's colours, packed and see-through: each of SURFACE.sheen's tones, for each of its colours
// round and back. the whole film first, then again as thin as each of its breaks
const SHEEN_HUES = 32;
const sheenColours = new WeakMap();
function sheenTones(type) {
  const { colours, tones, breaks } = SURFACE.sheen;
  const kept = sheenColours.get(type);
  if (kept?.sheen === type.sheen && kept.wears === MapColours.name) return kept.packed;
  const round = colours.map((hex) => toOklab(hexToRgb(MapColours.hex(hex)))); // particles.js, mapcolours.js
  const back = [...round, ...round.slice(1, -1).reverse()];
  const films = [[0, 1, 0], ...breaks].flatMap(([, left, paler]) => tones.map(([, lighter, solid]) => [lighter + paler, solid * left]));
  const packed = new Uint32Array(films.length * SHEEN_HUES);
  let i = 0;
  for (const [lighter, solid] of films) {
    const seen = Math.round(255 * solid * Math.min(1, type.sheen));
    for (let hue = 0; hue < SHEEN_HUES; hue++) {
      const at = (hue / SHEEN_HUES) * back.length;
      const [L, a, b] = mixRgb(back[Math.floor(at)], back[(Math.floor(at) + 1) % back.length], at % 1);
      const rgb = fromOklab([lighter < 0 ? L + lighter : L + (1 - L) * lighter, a * (1 - Math.max(0, lighter)), b * (1 - Math.max(0, lighter))]);
      packed[i++] = ((packColour(rgb) & 0xffffff) | (seen << 24)) >>> 0;
    }
  }
  sheenColours.set(type, { sheen: type.sheen, wears: MapColours.name, packed });
  return packed;
}

// smooth hills and hollows, 0 to 1, on a picture that repeats: their level lines are what the sheen's folds follow
const FOLD_FIELD = { w: 512, h: 256, px: null };
function foldField() {
  const { w, h } = FOLD_FIELD;
  if (FOLD_FIELD.px) return FOLD_FIELD.px;
  const px = new Float32Array(w * h);
  const ease = (t) => t * t * t * (t * (6 * t - 15) + 10);
  for (const [across, down, much] of [[14, 11, 0.8], [28, 20, 0.2]]) {
    const at = (c, r) => surfaceHash(c % across, r % down, 200 + across);
    for (let y = 0; y < h; y++) {
      const r = (y / h) * down;
      const r0 = Math.floor(r);
      const v = ease(r - r0);
      for (let x = 0; x < w; x++) {
        const c = (x / w) * across;
        const c0 = Math.floor(c);
        const u = ease(c - c0);
        const upper = at(c0, r0) * (1 - u) + at(c0 + 1, r0) * u;
        const lower = at(c0, r0 + 1) * (1 - u) + at(c0 + 1, r0 + 1) * u;
        px[y * w + x] += much * (upper * (1 - v) + lower * v);
      }
    }
  }
  return (FOLD_FIELD.px = px);
}

// how the folds lie (FOLD_HEIGHTS steps up them) at every px of the picture, now and next, and the one after that's being
// worked out. it's the same picture for every liquid and pool, so a big pool costs no more than a little one
const FOLD_HEIGHTS = 1024;
const SheenFolds = {
  // the lies, each `every` seconds on from the last, and how many rows of the last are done
  lies: null,
  first: 0,
  rows: 0,

  // the two lies either side of time, and how far it is from one to the other, 0 to 256
  at(time) {
    const { every } = SURFACE.sheen;
    const n = Math.floor(time / every);
    const { w, h } = FOLD_FIELD;
    if (!this.lies || n < this.first || n > this.first + 1) {
      this.lies ??= [0, 1, 2].map(() => new Uint16Array(w * h));
      this.first = n;
      this.work(0, 0, h);
      this.work(1, 0, h);
      this.rows = 0;
    } else if (n > this.first) {
      this.work(2, this.rows, h);
      this.lies.push(this.lies.shift());
      this.first = n;
      this.rows = 0;
    }
    const part = time / every - n;
    const rows = Math.min(h, Math.ceil(h * part * 1.1));
    if (rows > this.rows) this.work(2, this.rows, rows);
    this.rows = Math.max(this.rows, rows);
    return [this.lies[0], this.lies[1], Math.floor(part * 256)];
  },

  // works out rows from to to of lie i. how far it's bent is worked out every 8 px and even between them, as it's smooth
  work(i, from, to) {
    const { bend, drift, every } = SURFACE.sheen;
    const { w, h } = FOLD_FIELD;
    const field = foldField();
    const lie = this.lies[i];
    const time = (this.first + i) * every;
    // between its px, or the folds' edges come out speckled
    const at = (x, y) => {
      const x0 = Math.floor(x);
      const y0 = Math.floor(y);
      const upper = (y0 & (h - 1)) * w;
      const lower = ((y0 + 1) & (h - 1)) * w;
      const a = x0 & (w - 1);
      const b = (x0 + 1) & (w - 1);
      const over = field[upper + a] + (field[upper + b] - field[upper + a]) * (x - x0);
      return over + (field[lower + a] + (field[lower + b] - field[lower + a]) * (x - x0) - over) * (y - y0);
    };
    for (let y = from; y < to; y++) {
      const across = (x) => (at(x + time * drift[0], y + 90) - 0.5) * bend[0];
      const down = (x) => (at(x + 130, y - time * drift[1]) - 0.5) * bend[1];
      let a0 = across(0);
      let d0 = down(0);
      for (let left = 0; left < w; left += 8) {
        const a1 = across(left + 8);
        const d1 = down(left + 8);
        for (let k = 0; k < 8; k++) {
          lie[y * w + left + k] = at(left + k + a0 + ((a1 - a0) * k) / 8, y + d0 + ((d1 - d0) * k) / 8) * (FOLD_HEIGHTS - 1);
        }
        a0 = a1;
        d0 = d1;
      }
    }
  },
};

// how far over in the folds' picture each band of colour (8 of SHEEN_HUES) looks for its breaks, so no two next to each
// other break in the same place
const SHEEN_BANDS = Int32Array.from({ length: SHEEN_HUES / 8 }, (_, i) => (40 + i * 83) * FOLD_FIELD.w + 60 + i * 197);

// how stirred up each px of s's film is by what's been squirted into it (Surface.stir()) at now (seconds), 0 to 1: most in
// the middle of each and smoothly nothing at its edge
let filmStirs = new Float32Array(0);
function stirredFilm(s, now) {
  const { size: [from, to], flat, lasts } = SURFACE.stir;
  const { ox, oy, w, h } = s;
  if (filmStirs.length !== w * h) filmStirs = new Float32Array(w * h);
  filmStirs.fill(0);
  for (const one of s.stirs) {
    const open = 1 - Math.exp(-(now - one.born) / (lasts * 0.4));
    const left = Math.max(0, 1 - (now - one.fed) / lasts);
    const much = one.much * left * left * (3 - 2 * left);
    const rx = from + (to - from) * open;
    const ry = rx * flat;
    const [cx, cy] = [one.x - ox, one.y - oy];
    for (let y = Math.max(0, Math.ceil(cy - ry)); y < Math.min(h, cy + ry); y++) {
      const down = ((y - cy) / ry) ** 2;
      for (let x = Math.max(0, Math.ceil(cx - rx)); x < Math.min(w, cx + rx); x++) {
        const d = down + ((x - cx) / rx) ** 2;
        // where they meet they run together into one, without piling up
        if (d < 1) filmStirs[y * w + x] += (1 - filmStirs[y * w + x]) * much * (1 - d) ** 2;
      }
    }
  }
  return filmStirs;
}

// paints type's sheen at time (seconds) on s (Surface, or anything with its ox, oy, w, h, water and quarters) into px, its
// layer's packed colours. tilt turns the colours without moving the folds, a whole time round each 1. all of it's looking
// things up, as it's for every px of a lake
function paintSheen(s, type, time, tilt, px) {
  const stirred = s.stirs?.length ? stirredFilm(s, millis() / 1000) : null;
  const { rings, warp, pulse } = SURFACE.stir;
  const ringsOut = (millis() / 1000) * pulse;
  const { folds, repeats, across, turns, tones, breaks } = SURFACE.sheen;
  const { ox, oy, w, h, water } = s;
  const packed = sheenTones(type);
  // hues are counted in 256ths, so the colours creep round px by px rather than all at once
  const hues = SHEEN_HUES * 256;
  const last = SHEEN_HUES - 1;
  const turned = Math.floor((tilt - time * turns) * hues);
  const [now, next, part] = SheenFolds.at(time);
  const { w: fw, h: fh } = FOLD_FIELD;
  const wide = fw - 1;
  // for each height up the folds, where its tone's colours start and how far round them it is
  const toneAt = new Uint16Array(FOLD_HEIGHTS);
  const hueAt = new Int32Array(FOLD_HEIGHTS);
  for (let v = 0; v < FOLD_HEIGHTS; v++) {
    const along = (v / FOLD_HEIGHTS) * folds;
    const on = along - Math.floor(along);
    // up a fold slowly and down it quickly, so each has a side that's lit
    const up = on < 0.7 ? on / 0.7 : (1 - on) / 0.3;
    let tone = tones.length - 1;
    while (up < tones[tone][0]) tone--;
    toneAt[v] = tone * SHEEN_HUES;
    hueAt[v] = (v / FOLD_HEIGHTS) * repeats * hues;
  }
  // for each height, where the film's colours start if that's how high the folds are at a band's own spot (SHEEN_BANDS)
  const thinAt = new Uint16Array(FOLD_HEIGHTS);
  for (let v = 0; v < FOLD_HEIGHTS; v++) {
    const off = Math.abs(v / FOLD_HEIGHTS - 0.5);
    thinAt[v] = (breaks.findIndex(([wide]) => off < wide) + 1) * tones.length * SHEEN_HUES;
  }
  const all = fw * fh - 1;
  const columnHue = new Int32Array(w);
  for (let x = 0; x < w; x++) columnHue[x] = Math.floor(((x + ox) / across) * hues) + turned;
  const one = s.kinds.length === 1;
  const half = SURFACE_ART / 2;
  for (let y = 0; y < h; y++) {
    const row = ((y + oy) & (fh - 1)) * fw;
    const small = (((y + oy) * 2) & (fh - 1)) * fw; // breaks are half the size of the folds
    const rowHue = Math.floor((((y + oy) * 0.8) / across) * hues);
    const kinds = Math.floor(y / half) * s.qw;
    for (let x = 0, i = y * w; x < w; x++, i++) {
      if (water[i] === 0 || (!one && s.quarters[kinds + Math.floor(x / half)] !== type)) continue;
      const f = row + ((x + ox) & wide);
      let v = now[f] + (((next[f] - now[f]) * part) >> 8);
      if (stirred && stirred[i] > 0) {
        // up and down the folds from the middle out, taking over from the folds that were there
        const ring = (stirred[i] * rings + (v / FOLD_HEIGHTS) * warp + ringsOut) % 1;
        const over = Math.min(1, stirred[i] * 1.8);
        v += Math.floor(((ring < 0.5 ? ring : 1 - ring) * 2 * (FOLD_HEIGHTS - 1) - v) * over * over * (3 - 2 * over));
      }
      const hue = ((hueAt[v] + columnHue[x] + rowHue) >> 8) & last;
      const b = (small + (((x + ox) * 2) & wide) + SHEEN_BANDS[hue >> 3]) & all;
      px[i] = packed[thinAt[now[b] + (((next[b] - now[b]) * part) >> 8)] + toneAt[v] + hue];
    }
  }
}

// the ways the ground's edge can look at the liquid, for foam (Surface.foam()): looking down (ground
// above), up, right and left, each its own run of foam (seed)
const SURFACE_WAYS = [
  { dx: 0, dy: 1, seed: 0 },
  { dx: 0, dy: -1, seed: 31 },
  { dx: 1, dy: 0, seed: 62 },
  { dx: -1, dy: 0, seed: 93 },
];

// the picture at sx, sy, w x h px in canvas, upside down under itself the way still water shows something floating:
// each column from the lowest px it has, so it follows a boat's side round instead of starting in a straight line
// below it. { canvas, early (rows it starts above the picture's lowest px), blank (empty rows under that) }. it reads
// the picture back, which is slow, so each one's only done once, and from its file if there's one (from,
// MapColours.painted()). feet is the row each column turns over at, for what doesn't all touch the water
let flippedPictures = new WeakMap();
function upsideDown(canvas, sx, sy, w, h, from = canvas, feet = null) {
  if (!flippedPictures.has(canvas)) flippedPictures.set(canvas, new Map());
  const kept = flippedPictures.get(canvas);
  const key = `${sx} ${sy}`;
  if (kept.has(key)) return kept.get(key);
  // off a copy, or the browser moves the picture itself off the graphics card
  const copy = document.createElement('canvas');
  copy.width = w;
  copy.height = h;
  const ctx = copy.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(from, -sx, -sy);
  const px = new Uint32Array(ctx.getImageData(0, 0, w, h).data.buffer);
  const lowest = Array.from({ length: w }, (_, x) => {
    for (let y = h - 1; y >= 0; y--) if (px[y * w + x] >>> 24 > 127) return y;
    return -1;
  });
  const bottom = Math.max(0, ...lowest);
  const turn = feet ?? lowest;
  const early = bottom - Math.min(bottom, ...turn.filter((y) => y >= 0));
  const image = new ImageData(w, early + bottom + 1);
  const out = new Uint32Array(image.data.buffer);
  lowest.forEach((low, x) => {
    for (let y = low; y >= 0; y--) out[(turn[x] - y + turn[x] - bottom + early) * w + x] = px[y * w + x];
  });
  const flip = { canvas: document.createElement('canvas'), early, blank: h - 1 - bottom };
  // it never changes, so it's only sent to the graphics card once (glcanvas.js)
  flip.canvas.stamp = 0;
  flip.canvas.width = w;
  flip.canvas.height = image.height;
  flip.canvas.getContext('2d').putImageData(image, 0, 0);
  kept.set(key, flip);
  return flip;
}

// people in liquids, as ParticleSystem.update() wants them for shoving floating particles: their feet,
// speed and the half width of the ring round them (drawInLiquid() in character.js)
function waders(characters) {
  return characters.filter((c) => c.sink > 0.05 && c.liquid?.liquid && !c.dead).map((c) => ({ x: c.x, y: c.y + c.h / 2, vx: c.velocity.x, vy: c.velocity.y, r: (c.w * LIQUID.ringWidth) / 2 }));
}

// floor particles the surface draws itself (Surface.ripple()), which Particles.drawFloor() leaves out
function onSurface(p) {
  return p.z <= 0 && p.effect.onLiquid && p.effect.shape === 'ripple';
}

// [r, g, b] a part t of the way from a to b
function mixRgb(a, b, t) {
  return a.map((v, i) => v + (b[i] - v) * t);
}

// [r, g, b] as one of the layer's pixels (every browser's little endian, so it's a, b, g, r)
function packColour([r, g, b]) {
  return ((255 << 24) | (Math.round(b) << 16) | (Math.round(g) << 8) | Math.round(r)) >>> 0;
}

// the same number from 0 to 1 for the same three whole numbers, so things can be random but stay put
function surfaceHash(a, b, c) {
  let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// 0 to 1, changing smoothly with x, a different run of it for each seed
function surfaceNoise(x, seed) {
  const i = Math.floor(x);
  const f = x - i;
  const a = surfaceHash(i, seed, 7);
  return a + (surfaceHash(i + 1, seed, 7) - a) * f * f * (3 - 2 * f);
}
