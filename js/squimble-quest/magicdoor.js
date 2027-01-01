// what the magic door does to you: a warp with activate 'magic' (warps.js) in front of a magic-door object. the
// knocker wakes up, the door swings open and slurps you in head first like a noodle, then slams with its cheeks full.
// the other end is another magic door, which can't hold you for long and spits you out.
//
// you're drawn as your own pixels (playersPixels() in teleport.js), a row at a time: each row's somewhere between
// where it is on you and the doorway, thinner the closer it gets, and rows that have come apart are stretched over the
// gap (paint()). it's drawn in place of you (cut(), called from player.js), so it's lit and in front of or behind
// things like you are. how far in you are is one number (slurped()), so coming out is the same thing backwards.
//
// the door's sheet is shut and asleep, awake, 5 of it swinging open and shut with its cheeks full (frame())
//
// multiplayer: there's one of these, for this computer's player, like Teleport

const MAGIC_DOOR = {
  // going in, seconds from pressing E: it starts to open, it's open, you start to go, you've gone, it's shut, and
  // the dark's all the way in
  in: { opens: 0.08, open: 0.36, pull: 0.3, gone: 0.95, shuts: 0.98, shut: 1.07, close: 1.15, end: 1.7 },
  // coming out, from arriving: the dark's gone, it bursts open, you start to come out, you've landed, and it swings
  // to behind you and goes back to sleep
  out: { clear: 0.4, opens: 0.36, open: 0.46, pull: 0.42, gone: 0.86, shuts: 1.25, shut: 1.6, end: 2.1 },
  // the frames of its sheet
  asleep: 0,
  awake: 1,
  open: 6,
  full: 7,
  // how much later your feet go than your head, and how much slower you start than you finish
  lag: 1.7,
  suck: 1.5,
  // how far over the straight way in you go, and how far you wobble, art px
  over: 7,
  wobble: 3,
  // the middle of its doorway above its bottom edge, world px
  mouth: 38,
  // the hole in the dark is its doorway: half as wide as this and this many times as tall as that, art px
  hole: 13,
  tall: 1.6,
  // the light that falls out of it
  light: { radius: 170, strength: 1.5, height: 30, colour: '#d9a0f0' },
  // the picture you're painted on, art px
  paper: 128,
};

// what's heard and felt: [seconds, sound, { rate, volume }, camera kick]
const MAGIC_DOOR_CUES = {
  1: [[0.06, 'magic-creak'], [MAGIC_DOOR.in.pull, 'magic-pull'], [MAGIC_DOOR.in.shut, 'magic-thud', {}, 6]],
  [-1]: [[MAGIC_DOOR.out.opens, 'magic-pop', {}, 4], [MAGIC_DOOR.out.gone, 'magic-thud', { rate: 1.3, volume: 0.6 }, 3], [MAGIC_DOOR.out.shuts, 'magic-creak', { rate: 0.85, volume: 0.6 }]],
};

const MagicDoor = {
  // the one happening, or null: { warp, player, map, door (its object, or null if there's only the warp), mouth
  // (the middle of its doorway, world px), way (1 going in, -1 coming out), age (seconds since), free (you've been
  // put down, and there's only the door to shut), body (your rows of pixels, readBody()) }
  now: null,
  paper: null,

  // has it got the player?
  busy() {
    return this.now !== null && !this.now.free;
  },

  // Warps.use() calls this once it knows the other end's there
  start(warp, player) {
    player.stopDrawing();
    player.swing = player.follow = null;
    player.placeAt(player.x, player.y);
    player.facing = { x: 0, y: -1 };
    // straight back in while it's still open
    const age = this.now && ajar(this.now) > 0.5 ? MAGIC_DOOR.in.pull - 0.01 : 0;
    const n = this.now = { warp, player, map: worldMap, ...doorOver(warp, worldMap), way: 1, age, free: false, body: null };
    this.readBody(n);
  },

  // every frame while playing, before anyone moves (sketch.js)
  update(dt) {
    const n = this.now;
    if (!n) return;
    // something else moved them to another map (dev mode), or burning finished them off
    if (n.map !== worldMap || n.player.dead) {
      this.now = null;
      return;
    }
    const was = n.age;
    n.age += dt;
    for (const [at, sound, how = {}, kick = 0] of MAGIC_DOOR_CUES[n.way]) {
      if (at <= was || at > n.age) continue;
      playSound(sound, null, 'magic-door', how);
      if (kick) n.player.camera?.kick(Math.PI / 2, kick);
    }
    if (n.way > 0) {
      if (n.age >= MAGIC_DOOR.in.end) Falling.through(n.warp.to, () => this.arrive(n), true); // falling.js
      return;
    }
    if (!n.free && n.age >= MAGIC_DOOR.out.gone) {
      // down on their feet, knees bent
      n.free = true;
      n.player.squash = COMBAT.squashTime; // config.js
      Particles.burst(ROLL.dust, n.player.x, n.player.y + n.player.h / 2); // particles.js
    }
    if (n.age >= MAGIC_DOOR.out.end) this.now = null;
  },

  // it's all dark
  arrive(n) {
    Warps.go(n.warp, n.player);
    const there = n.warp.toWarp ? worldMap.warp(n.warp.toWarp) : null;
    Object.assign(n, { map: worldMap, way: -1, age: 0 }, there ? doorOver(there, worldMap) : { door: null, mouth: { x: n.player.x, y: n.player.y } });
    n.player.facing = { x: 0, y: 1 };
    this.readBody(n);
    gameCamera.snap(); // on the same map it'd glide over
  },

  // the player's pixels in rows: { x, y (its top left corner from their middle, world px), rows (colours, 0 for none) }
  readBody(n) {
    // whole
    this.now = null;
    const pixels = playersPixels(n.player); // teleport.js
    this.now = n;
    const col = (p) => Math.round(p.x / ART_SCALE - 0.5);
    const row = (p) => Math.round(p.y / ART_SCALE - 0.5);
    const least = (of) => pixels.reduce((low, p) => Math.min(low, of(p)), Infinity);
    const most = (of) => pixels.reduce((high, p) => Math.max(high, of(p)), -Infinity);
    if (!pixels.length) {
      n.body = null;
      return;
    }
    const [left, top] = [least(col), least(row)];
    const rows = Array.from({ length: most(row) - top + 1 }, () => new Uint32Array(most(col) - left + 1));
    for (const p of pixels) rows[row(p) - top][col(p) - left] = word(p.rgb);
    // from the corner of the picture they were read off, which is on their grid
    n.body = { x: pixels.corner.x - n.player.x + left * ART_SCALE, y: pixels.corner.y - n.player.y + top * ART_SCALE, rows, painted: null };
  },

  // how much of c is still out here, 0 to 1, for the light it's holding (heldlights.js)
  left(c) {
    return this.busy() && this.now.player === c ? 1 - slurped(this.now) : 1;
  },

  // draws c, or what it looks like on its way in, in place of its body. the rest of it's in that picture
  cut(c, draw, isBody = false) {
    const n = this.now;
    if (!n || n.player !== c || n.free) return draw();
    const s = slurped(n);
    if (s <= 0) return draw();
    if (s >= 1 || !isBody || !n.body) return;
    const { x, y, size } = this.paint(n, s);
    drawingContext.drawImage(this.paper.canvas ?? this.paper.elt, x, y, size, size);
  },

  // you on your way in, on a picture a px to an art px. gives back where it goes, world px
  paint(n, s) {
    const { paper: size, lag, suck, over, wobble } = MAGIC_DOOR;
    const { body, player, mouth } = n;
    const wide = body.rows[0].length;
    // the picture's middle is halfway between them and the doorway, on their grid
    const x = player.x + body.x + Math.round(wide / 2 - size / 2 + (mouth.x - player.x) / ART_SCALE / 2) * ART_SCALE;
    const y = player.y + body.y + Math.round(body.rows.length / 2 - size / 2 + (mouth.y - player.y) / ART_SCALE / 2) * ART_SCALE;
    const at = { x, y, size: size * ART_SCALE };
    if (body.painted === s && this.paper?.width === size) return at;
    body.painted = s;
    if (this.paper?.width !== size) {
      this.paper?.remove();
      this.paper = lightGraphics(size, size); // lighting.js
    }
    const image = this.paper.drawingContext.createImageData(size, size);
    const px = new Uint32Array(image.data.buffer);
    const left = (player.x + body.x - x) / ART_SCALE + wide / 2;
    const top = (player.y + body.y - y) / ART_SCALE;
    const [goX, goY] = [(mouth.x - x) / ART_SCALE, (mouth.y - y) / ART_SCALE];
    const last = body.rows.length - 1;
    const rows = body.rows.map((cells, i) => {
      const u = constrain(s * (1 + lag) - (last ? i / last : 0) * lag, 0, 1);
      const e = u ** suck;
      const arc = 4 * e * (1 - e);
      return { cells, in: e, x: lerp(left, goX, e) + Math.sin(i * 0.35 + s * 16) * wobble * arc, y: Math.round(lerp(top + i, goY, e) - over * arc) };
    });
    rows.forEach((row, i) => {
      if (row.in >= 0.98) return;
      const next = rows[i + 1]?.y ?? row.y + 1;
      const thin = lerp(1, 0.14, row.in);
      const half = Math.max(1, Math.round((wide * thin) / 2));
      const middle = Math.round(row.x);
      for (let to = row.y; to < Math.max(row.y + 1, next); to++) {
        if (to < 0 || to >= size) continue;
        for (let c = -half; c < half; c++) {
          const colour = row.cells[Math.floor(((c + half + 0.5) / (half * 2)) * wide)];
          if (colour && middle + c >= 0 && middle + c < size) px[to * size + middle + c] = colour;
        }
      }
    });
    this.paper.drawingContext.putImageData(image, 0, 0);
    return at;
  },

  // which of its sheet's pictures obj shows, or undefined if it isn't the door that's busy (objectFrame() in tilemap.js)
  frame(obj) {
    const n = this.now;
    if (!n || n.door !== obj) return undefined;
    const { asleep, awake, full } = MAGIC_DOOR;
    const { opens, shut } = MAGIC_DOOR[n.way > 0 ? 'in' : 'out'];
    if (n.age < opens) return n.way > 0 ? awake : full;
    if (n.age >= shut) return n.way > 0 ? full : n.age > shut + 0.3 ? asleep : awake;
    return Math.round(lerp(awake, MAGIC_DOOR.open, ajar(n)));
  },

  // the dark closing in to the doorway, waiting a moment, and shutting. over the light (sketch.js), inside
  // camera.begin/end
  draw(view) {
    const n = this.now;
    if (!n) return;
    const { hole, tall } = MAGIC_DOOR;
    const { close, end } = MAGIC_DOOR.in;
    const closed = n.way > 0 ? (n.age - close) / (end - 0.04 - close) : 1 - n.age / MAGIC_DOOR.out.clear;
    if (closed <= 0) return;
    const x = onArtGrid(n.mouth.x); // art.js
    const y = onArtGrid(n.mouth.y);
    const far = (Math.max(x - view.left, view.right - x) + Math.max(y - view.top, view.bottom - y)) / ART_SCALE;
    // to the doorway by 0.6, off again at 0.85
    const r = closed < 0.6 ? far * (hole / far) ** gently(closed / 0.6) : hole * (1 - gently((closed - 0.85) / 0.15)); // teleport.js
    const h = r * tall;
    const cols = Math.ceil((view.right - view.left) / ART_SCALE) + 2;
    noStroke();
    fill(TITLE.dark);
    for (let row = Math.floor((view.top - y) / ART_SCALE) - 1; row <= (view.bottom - y) / ART_SCALE + 1; row++) {
      const up = row + h - r;
      const half = Math.abs(row) >= h ? 0 : up >= 0 ? Math.round(r) : Math.round(Math.sqrt(Math.max(0, r * r - up * up)));
      if (half >= cols) continue;
      const top = y + row * ART_SCALE;
      drawingContext.fillRect(x - cols * ART_SCALE, top, (cols - half) * ART_SCALE, ART_SCALE);
      drawingContext.fillRect(x + half * ART_SCALE, top, (cols - half) * ART_SCALE, ART_SCALE);
    }
  },

  // what falls out of it while it's open (LIGHT_SOURCES.magicDoor in lightkinds.js)
  lights() {
    if (!this.now) return [];
    const { radius, strength, height, colour } = MAGIC_DOOR.light;
    const level = strength * ajar(this.now);
    if (level <= 0) return [];
    const { mouth } = this.now;
    return [{ x: mouth.x, y: mouth.y + MAGIC_DOOR.mouth, z: height, rgb: hexToRgb(colour).map((v) => (v / 255) * level), flicker: 1, radius, length: 0, angle: 0, cone: null, aim: 0, shadows: false, owner: null, glow: 0, glowSize: 0 }];
  },
};

// the magic door a warp's in front of or under, { door, mouth }. with none it's just the warp's middle
function doorOver(warp, map) {
  const door = [0, -1].flatMap((up) => map.objectsAt(warp.col, warp.row + up)).find((obj) => obj.type === 'magic-door') ?? null;
  if (!door) return { door, mouth: { x: (warp.col + warp.cols / 2) * TILE, y: (warp.row + warp.rows / 2) * TILE } };
  const { width, height } = OBJECT_TYPES[door.type];
  return { door, mouth: { x: (door.col + width / 2) * TILE, y: (door.row + height) * TILE - MAGIC_DOOR.mouth } };
}

// how far in you are, 0 to 1
function slurped({ way, age }) {
  const { pull, gone } = MAGIC_DOOR[way > 0 ? 'in' : 'out'];
  const s = constrain((age - pull) / (gone - pull), 0, 1);
  return way > 0 ? s : 1 - s;
}

// how far open it is, 0 to 1
function ajar({ way, age }) {
  const { opens, open, shuts, shut } = MAGIC_DOOR[way > 0 ? 'in' : 'out'];
  return Math.min(gently((age - opens) / (open - opens)), 1 - gently((age - shuts) / (shut - shuts)));
}
