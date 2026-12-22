// what a teleporter does to you: a warp with activate 'teleport' (warps.js). a hoop of light climbs off the
// pad and clunks back down a notch at a time, taking you apart in chunks. they drop onto the pad, circle
// it and get packed into a little box of you, which it squashes and fires up a beam. at the other end the
// box lands with a thud, bounces, and it all goes backwards, so you're built from the feet up.
//
// the pixels are read off whatever the player's drawn as when it starts (takeApart()), so any look, armour
// or thing in their hands works. what's still in one piece is the player's normal drawing with the rest cut
// off (cut(), called from player.js), so its shadow and light go with it.
//
// it's animated like the sprites are, in drawings: everything's counted in steps, TELEPORT.fps a second,
// and nothing moves between them (only the slide to the middle and the dark closing are smooth). sounds
// and camera kicks go off on a step too (onStep()), so they're always with the drawing they belong to, and
// fps changes the speed of the lot.
//
// it's all drawn by px(), which only fills whole art px on the pad's own grid, in flat colours: the
// player's and the pad's. nothing's see-through, turned or random, so it looks like the art round it
//
// multiplayer: there's one of these, for this computer's player, like Warps.use()

const TELEPORT = {
  // drawings a second. every time below is in these
  fps: 12,
  // before t is 0, while the hoop goes up and you're slid to the middle of the pad
  lock: 5,
  // the hoop comes down over scan. the chunks it's passed come off from the outside in, over loose, and
  // take flight to drop and swing out to their lane
  scan: 10,
  loose: 1,
  flight: 5,
  // the box starts being packed, first off first in, each chunk taking tuck to hop in, and is done at packed
  pack: 11,
  tuck: 2,
  packed: 18,
  // it's squashed (squash below), fired (launch), the dark closes in from shut and it's over at end
  squash: 19,
  fire: 22,
  shut: 23,
  end: 27,
  // how much faster it goes putting you back
  backSpeed: 1.5,
  // art px across a chunk. it's as tall as a notch of the hoop
  chunk: 5,
  // px from the middle of the pad their lanes are, inside and outside, and how far up they float
  lanes: [23, 29],
  hover: 6,
  // radians a step they go round, and how much further round each row of you gets than the one after it.
  // without that they'd be a step apart, and a ring of them looks like it's standing still
  spin: 0.32,
  apart: 0.25,
  // lift-pad.png: its cyan ring, px from the middle, and how far that is above the pad's middle (it has a
  // front edge)
  ring: 21,
  ringUp: 3,
  // how flat the hoop is off the floor
  flat: 0.36,
  // the beam is this many art px each side of the middle
  beam: 9,
  // the dark closes in round the pad to this many px from its middle
  hole: 36,
  // lift-pad.png's own cyan and teal
  colour: '#6fe6f0',
  shade: '#2b6f7c',
  light: { radius: 110, strength: 1.5, height: 8 },
};

// the box, art px: its front with its edge, how deep its top is, how far its bottom's in front of the pad's
// middle, and how far above their feet the top of what's on its front is (their face)
const TELEPORT_BOX = { width: 14, height: 10, depth: 3, front: 5, face: 23 };

// the box's drawings: [art px off the pad, how much wider, how much taller]. it never gets any bigger, so
// it's wide when it's squashed and thin when it's stretched
const BOX_SQUASH = [[0, 2, -2], [0, 4, -4], [0, 5, -5]];
const BOX_LAUNCH = [[8, -3, 8], [50, -5, 18], [130, -6, 24]];
const BOX_LAND = [[130, -6, 24], [78, -6, 20], [28, -5, 14], [0, 6, -5], [0, 4, -3], [4, -2, 2], [6, -1, 1], [4, -1, 1], [0, 3, -2], [0, 1, -1], [0, 0, 0]];
// which of BOX_LAND it hits the pad on, and comes down on again
const BOX_THUD = 3;
const BOX_BOUNCED = 8;

// notes above the sound's own for each notch of the hoop from their feet up: a little tune that comes down
// as you come apart, and goes back up as you're put together. and for each layer of the box
const TELEPORT_TUNE = [0, 2, 7, 4, 7, 9, 12, 9, 12, 14];
const TELEPORT_PACKING = [0, 4, 7, 9, 12];

const Teleport = {
  // the one happening, or null: { warp, player, map, pad (the middle of its ring, world px), from (where
  // they stood), way (1 going, -1 coming back), age (steps since it started going that way), t and drawn
  // (where that is on the timeline, exactly and to the step), free (they've been put back, and there's only
  // the hoop left), chunks, box, top and bottom (of their picture, from pad) }
  now: null,

  // has it got the player?
  busy() {
    return this.now !== null && !this.now.free;
  },

  // Warps.use() calls this once it knows the other end's there
  start(warp, player) {
    player.stopDrawing();
    player.swing = player.follow = null;
    player.placeAt(player.x, player.y);
    this.now = { warp, player, map: worldMap, pad: padMiddle(warp, worldMap), from: { x: player.x, y: player.y }, way: 1, age: 0, t: -TELEPORT.lock, drawn: -TELEPORT.lock, free: false, chunks: [], box: null, top: -TILE, bottom: 0 };
    this.onStep(this.now, 0);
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
    n.age += dt * TELEPORT.fps;
    n.t = timeAt(n, n.age);
    n.drawn = timeAt(n, Math.floor(n.age));
    if (n.way > 0) {
      const stand = standingOnPad(n.pad);
      const slid = gently(1 + n.t / TELEPORT.lock);
      n.player.x = lerp(n.from.x, stand.x, slid);
      n.player.y = lerp(n.from.y, stand.y, slid);
      if (n.t >= 0 && !n.box) this.takeApart(n);
    }
    for (let step = Math.floor(was) + 1; step <= n.age; step++) this.onStep(n, step);
    if (n.way > 0 && n.t >= TELEPORT.end) this.arrive(n);
    else if (n.way < 0 && n.drawn <= -TELEPORT.lock) this.now = null;
  },

  // the sounds and kicks for a step, and letting them go
  onStep(n, step) {
    const t = timeAt(n, step);
    const { lock, scan, pack, tuck, packed, fire } = TELEPORT;
    const note = (name, up = 0) => playSound(name, null, 'teleport', { rate: 2 ** (up / 12) });
    const notch = () => note('teleport-pop', TELEPORT_TUNE[scan - 1 - Math.min(scan - 1, Math.floor(t))]);
    if (n.way > 0) {
      if (t === -lock) playSound('teleport-hum', null, 'teleport');
      if (t >= 0 && t < scan) notch();
      if (t >= pack + tuck && t < packed) note('teleport-knock', TELEPORT_PACKING[t - pack - tuck]);
      if (t === packed) playSound('teleport-clamp', null, 'teleport');
      if (t === fire) {
        playSound('teleport-launch', null, 'teleport');
        n.player.camera?.kick(Math.PI / 2, 5);
      }
      return;
    }
    if (step === BOX_THUD || step === BOX_BOUNCED) {
      const hard = step === BOX_THUD ? 1 : 0.4;
      playSound('teleport-thud', null, 'teleport', { rate: 1.3 - hard * 0.3, volume: hard });
      n.player.camera?.kick(Math.PI / 2, 7 * hard);
    }
    if (t > 0 && t <= scan) notch();
    if (t <= 0 && !n.free) {
      n.free = true;
      playSound('teleport-clamp', null, 'teleport', { rate: 1.5, volume: 0.7 });
    }
  },

  // everything's gone up the beam, and there's only the pad left to see
  arrive(n) {
    Warps.go(n.warp, n.player);
    const there = n.warp.toWarp ? worldMap.warp(n.warp.toWarp) : null;
    Object.assign(n, { map: worldMap, way: -1, age: 0, t: TELEPORT.packed, drawn: TELEPORT.packed });
    n.pad = there ? padMiddle(there, worldMap) : { x: n.player.x, y: n.player.y + feetBelowCentre(PLAYER) };
    Object.assign(n.player, standingOnPad(n.pad));
    // on the same map it'd glide over
    gameCamera.snap();
  },

  // reads the player's pixels off their own drawing, with what's in their hands
  takeApart(n) {
    const c = n.player;
    const corner = c.pictureCorner() ?? { x: Math.round(c.x), y: Math.round(c.y) };
    // art px each way of its corner, enough for whatever they're holding
    const reach = Math.ceil(c.drawnReach() / ART_SCALE);
    const size = reach * 2;
    const x0 = corner.x + Math.floor((c.x - corner.x) / ART_SCALE - reach) * ART_SCALE;
    const y0 = corner.y + Math.floor((c.y - corner.y) / ART_SCALE - reach) * ART_SCALE;
    const g = lightGraphics(size, size); // lighting.js
    g.drawingContext.imageSmoothingEnabled = false;
    // whole, without the hoop behind them
    this.now = null;
    drawingInto(g, () => {
      drawingContext.setTransform(1 / ART_SCALE, 0, 0, 1 / ART_SCALE, -x0 / ART_SCALE, -y0 / ART_SCALE);
      c.drawBehind();
      c.drawBody();
      c.drawHeld();
    });
    this.now = n;
    const { data } = g.drawingContext.getImageData(0, 0, size, size);
    g.remove();
    const atoms = [];
    for (let i = 0; i < size * size; i++) {
      if (data[i * 4 + 3] < 40) continue;
      atoms.push({ x: x0 + (i % size + 0.5) * ART_SCALE - n.pad.x, y: y0 + (Math.floor(i / size) + 0.5) * ART_SCALE - n.pad.y, rgb: [...data.subarray(i * 4, i * 4 + 3)] });
    }
    cutUp(n, atoms);
  },

  // how much of c is still in one piece, 0 to 1, for the light it's holding (LIGHT_SOURCES.held)
  left(c) {
    if (!this.busy() || this.now.player !== c) return 1;
    return 1 - constrain(this.now.drawn / TELEPORT.scan, 0, 1);
  },

  // draws c with only what's in one piece: nothing above the hoop
  cut(c, draw) {
    const n = this.now;
    if (!n || n.player !== c || n.drawn <= 0) return draw();
    const ctx = drawingContext;
    push();
    ctx.beginPath();
    ctx.rect(n.pad.x - TILE * 8, n.pad.y + hoopLine(n), TILE * 16, TILE * 16);
    ctx.clip();
    draw();
    pop();
  },

  // what's behind them: the far side of the hoop, and chunks on the far side (Player.drawBehind())
  drawFar(c) {
    const n = this.now;
    if (!n || n.player !== c || n.drawn > TELEPORT.scan) return;
    noStroke();
    this.drawHoop(n, true);
    this.drawChunks(n, true);
  },

  // the rest, over the light and fog (sketch.js), since it's all light. inside camera.begin/end
  draw(view) {
    const n = this.now;
    if (!n) return;
    noStroke();
    const apart = n.drawn > TELEPORT.scan;
    this.drawHole(n, view);
    if (apart) this.drawHoop(n, true);
    this.drawBeam(n, view);
    if (apart) this.drawChunks(n, true);
    this.drawBox(n, view);
    this.drawChunks(n, false);
    this.drawHoop(n, false);
    // the thud, going out across the floor
    const since = Math.floor(n.age) - BOX_THUD;
    if (n.way < 0 && since >= 0 && since < 3) for (const far of [true, false]) hoop(n.pad, far, TELEPORT.ring / ART_SCALE + [5, 10, 14][since], 0, since < 2 ? TELEPORT.colour : TELEPORT.shade);
  },

  // the dark closing in to only the pad, in rows like the title screen's (titlescreen.js), and the thud
  // knocking it open again. it's the same pad at the other end, so that stays as everything round it changes
  drawHole(n, view) {
    const { shut, end, hole } = TELEPORT;
    const closed = n.way > 0 ? gently((n.t - shut) / (end - 1 - shut)) : 1 - gently((n.age - BOX_THUD) / 5);
    if (closed <= 0) return;
    const { x, y } = n.pad;
    const far = Math.max(x - view.left, view.right - x) + Math.max(y - view.top, view.bottom - y);
    const r = (far * (hole / far) ** closed) / ART_SCALE;
    const cols = Math.ceil((view.right - view.left) / ART_SCALE) + 2;
    const rows = Math.ceil((view.bottom - view.top) / ART_SCALE) + 2;
    fill(TITLE.dark);
    for (let row = -rows; row <= rows; row++) {
      const half = Math.abs(row) < r ? Math.round(Math.sqrt(r * r - row * row)) : 0;
      if (half >= cols || y + row * ART_SCALE < view.top - TILE || y + row * ART_SCALE > view.bottom + TILE) continue;
      px(n.pad, -cols, row, cols - half);
      px(n.pad, half, row, cols - half);
    }
  },

  // a hard edged column that snaps open to fire the box and shut once it's landed: a teal edge, then cyan,
  // with teal bands going the way it's going
  drawBeam(n, view) {
    const step = Math.floor(n.age);
    const opened = n.way > 0 ? [0.4, 0.8, 1][constrain(n.drawn - TELEPORT.fire, -1, 2)] ?? 0 : [1, 0.7, 0.3][Math.max(0, step - BOX_THUD)] ?? 0;
    const half = Math.round(TELEPORT.beam * opened);
    if (half <= 0) return;
    const rows = Math.ceil((n.pad.y - view.top) / ART_SCALE) + 1;
    fill(TELEPORT.shade);
    px(n.pad, -half, -rows, half * 2, rows);
    if (half < 2) return;
    fill(TELEPORT.colour);
    px(n.pad, 1 - half, -rows, half * 2 - 2, rows);
    fill(TELEPORT.shade);
    // rounded at the bottom, where it comes out of the pad
    px(n.pad, 1 - half, 0, half * 2 - 2);
    const [gap, moved] = [18, step * 7 * n.way];
    for (let up = ((moved % gap) + gap) % gap; up < rows; up += gap) if (up > 0) px(n.pad, 1 - half, -up, half * 2 - 2, 1);
  },

  // the hoop, or half of it: climbing over lock, down a notch a step, then on the pad's ring
  drawHoop(n, far) {
    // never lower than the ring, though their feet come down a bit in front of it
    const height = Math.max(0, -(n.drawn < 0 ? lerp(0, n.top, gently(1 + n.drawn / TELEPORT.lock)) : hoopLine(n)));
    hoop(n.pad, far, TELEPORT.ring / ART_SCALE, height, TELEPORT.colour);
  },

  // the chunks in the air, on the far side of them or the near one
  drawChunks(n, far) {
    // put back after, since p5's fill() doesn't set a colour it thinks is already set
    const was = drawingContext.fillStyle;
    for (const chunk of n.chunks) {
      const at = chunkAt(chunk, n.drawn);
      if (!at || at.far !== far) continue;
      const col = Math.round((at.x - chunk.x) / ART_SCALE);
      const row = Math.round((at.y - chunk.y) / ART_SCALE);
      for (const a of chunk.atoms) {
        drawingContext.fillStyle = a.colour;
        px(n.pad, a.col + col, a.row + row);
      }
    }
    drawingContext.fillStyle = was;
  },

  // the box, as much of it as is packed
  drawBox(n, view) {
    const at = boxAt(n);
    if (!at || !n.box) return;
    const { width, height, depth, front } = TELEPORT_BOX;
    const [up, wider, taller] = at.shape;
    const [w, h] = [width + wider, Math.max(1, at.rows + taller)];
    const left = -Math.floor(w / 2);
    const bottom = front - up;
    if (n.pad.y + bottom * ART_SCALE < view.top) return;
    const was = drawingContext.fillStyle; // like drawChunks()
    const edge = at.lit ? TELEPORT.colour : n.box.edge;
    // the top, with its back corners off
    drawingContext.fillStyle = edge;
    px(n.pad, left + 1, bottom - h - depth, w - 2, 1);
    px(n.pad, left, bottom - h - depth + 1, w, h + depth - 1);
    drawingContext.fillStyle = n.box.lid;
    px(n.pad, left + 1, bottom - h - depth + 1, w - 2, depth - 1);
    // the front, stretched to fit in whole px, inside the edge
    for (let row = 1; row < h - 1; row++) {
      const from = n.box.front[Math.max(0, height - at.rows + Math.floor(((row - 0.5) / (h - 2)) * (at.rows - 2)))];
      for (let col = 1; col < w - 1; col++) {
        drawingContext.fillStyle = from[Math.floor(((col - 0.5) / (w - 2)) * (width - 2))];
        px(n.pad, left + col, bottom - h + row);
      }
    }
    drawingContext.fillStyle = was;
  },

  // the pad's light, brighter the more of them it's got (LIGHT_SOURCES.teleport in lightkinds.js)
  lights() {
    if (!this.now) return [];
    const { drawn, way, pad, age } = this.now;
    const { radius, strength, height } = TELEPORT.light;
    const { lock, packed, fire } = TELEPORT;
    let level = strength * (0.35 + 0.45 * constrain(drawn / packed, 0, 1)) * gently(1 + drawn / lock);
    // full on when it's packed, fires and lands
    if (way > 0 ? drawn === packed || drawn >= fire : age < BOX_THUD + 2) level = strength;
    return [{ x: pad.x, y: pad.y, z: height, rgb: hexToRgb(TELEPORT.colour).map((v) => (v / 255) * level), flicker: 1, radius, length: 0, angle: 0, cone: null, aim: 0, shadows: false, owner: null, glow: 0, glowSize: 0 }];
  },
};

// where on the timeline it is, age steps into going n.way. coming back it waits at packed until the box has
// landed, then runs backwards
function timeAt(n, age) {
  if (n.way > 0) return age - TELEPORT.lock;
  return TELEPORT.packed - Math.max(0, age - BOX_LAND.length + 1) * TELEPORT.backSpeed;
}

// atoms ({ x, y (px from the pad's middle), rgb }) into n's chunks and box. a chunk is { x, y (its middle),
// atoms, off (when the hoop passes it), go (when it takes flight), pack (when it hops in the box), lane (px
// from the middle of the pad), further (radians round it goes on top of the spin) }. it all goes by where
// it is on them, so they come off in two arms, one each side
function cutUp(n, atoms) {
  n.chunks = [];
  n.box = packBox(atoms);
  if (!atoms.length) return;
  const { scan, loose, pack, tuck, packed, lanes, apart } = TELEPORT;
  n.top = Math.min(...atoms.map((a) => a.y)) - ART_SCALE / 2;
  n.bottom = Math.max(...atoms.map((a) => a.y)) + ART_SCALE / 2;
  const wide = Math.max(...atoms.map((a) => Math.abs(a.x)));
  const size = TELEPORT.chunk * ART_SCALE;
  // the px row the hoop's down to at each step, so a chunk's exactly what a notch takes off
  const lines = Array.from({ length: scan + 1 }, (_, drawn) => hoopLine({ ...n, drawn }));
  const chunks = new Map();
  for (const a of atoms) {
    const col = Math.floor(a.x / size);
    const off = lines.findIndex((line) => line > a.y);
    const key = `${col},${off}`;
    if (!chunks.has(key)) chunks.set(key, { x: (col + 0.5) * size, y: (lines[off - 1] + lines[off]) / 2, off, atoms: [] });
    // the px it is, the way px() counts them
    chunks.get(key).atoms.push({ col: Math.floor(a.x / ART_SCALE), row: Math.round(a.y / ART_SCALE), colour: `rgb(${a.rgb.join()})` });
  }
  n.chunks = [...chunks.values()];
  for (const c of n.chunks) {
    const down = constrain((c.y - n.top) / (n.bottom - n.top), 0, 1);
    const out = Math.min(1, Math.abs(c.x) / wide);
    c.go = c.off + loose * (1 - out);
    c.pack = pack + (packed - tuck - pack) * down;
    c.lane = lerp(lanes[0], lanes[1], out);
    c.further = apart * scan * (1 - down);
  }
}

// what the box looks like: its edge is their darkest colour, its lid their lightest, and its front's their
// face, with their main colour wherever there's nothing. only colours there's a bit of count
function packBox(atoms) {
  const { width, height, face } = TELEPORT_BOX;
  const count = new Map();
  const at = new Map();
  for (const { x, y, rgb } of atoms) {
    const colour = `rgb(${rgb.join()})`;
    count.set(colour, { colour, times: (count.get(colour)?.times ?? 0) + 1, bright: rgb[0] * 0.3 + rgb[1] * 0.59 + rgb[2] * 0.11 });
    at.set(`${Math.floor(x / ART_SCALE)},${Math.round(y / ART_SCALE)}`, colour);
  }
  const colours = [...count.values()].filter((c) => c.times >= atoms.length * 0.03).sort((a, b) => a.bright - b.bright);
  const main = [...colours].sort((a, b) => b.times - a.times).find((c) => c !== colours[0])?.colour ?? TELEPORT.shade;
  const front = [];
  for (let row = 0; row < height - 2; row++) {
    front.push([]);
    for (let col = 0; col < width - 2; col++) front[row].push(at.get(`${col - (width - 2) / 2},${row - face}`) ?? main);
  }
  return { front, edge: colours[0]?.colour ?? TELEPORT.shade, lid: colours.at(-1)?.colour ?? main };
}

// where a chunk's middle is at t, px from the middle of the pad: { x, y, far (behind them) }, or null while
// it's still part of them or once it's in the box
function chunkAt(c, t) {
  const { flight, hover, spin, tuck } = TELEPORT;
  if (t < c.off || t >= c.pack + tuck) return null;
  // popped off, waiting for the ones outside it to go
  if (t < c.go) return { x: c.x, y: c.y - 4, far: false };
  // dropping, with a little bounce, while it swings out and round from its own side of them
  const u = Math.min(1, (t - c.go) / flight);
  const out = gently(u);
  const angle = (c.x < 0 ? Math.PI : 0) + spin * (t - c.go) + c.further * out;
  const r = lerp(Math.abs(c.x), c.lane, out);
  const height = u < 0.7 ? lerp(4 - c.y, hover, (u / 0.7) ** 2) : hover + Math.sin((Math.PI * (u - 0.7)) / 0.3) * 6;
  const x = Math.cos(angle) * r;
  const y = Math.sin(angle) * r * flatness(height) * out - height;
  if (t < c.pack) return { x, y, far: Math.sin(angle) < 0 };
  // a hop up and into the top of the box
  const v = (t - c.pack) / tuck;
  const top = (TELEPORT_BOX.front - TELEPORT_BOX.depth - boxRows(t)) * ART_SCALE;
  return { x: x * (1 - v), y: lerp(y, top, v) - Math.sin(Math.PI * v) * 12, far: false };
}

// how many rows of the box are packed at t
function boxRows(t) {
  const { pack, tuck, packed } = TELEPORT;
  return Math.round(TELEPORT_BOX.height * constrain((t - pack - tuck + 1) / (packed - pack - tuck + 1), 0, 1));
}

// the box's drawing: { rows (packed), shape (one of the BOX_ lists'), lit (its edge, as it's finished) }, or
// null when there isn't one
function boxAt({ way, age, drawn }) {
  const { packed, squash, fire } = TELEPORT;
  const rows = boxRows(drawn);
  if (!rows) return null;
  const step = Math.floor(age);
  if (way < 0) return { rows, shape: BOX_LAND[step] ?? [0, 0, 0], lit: false };
  const shape = drawn < squash ? [0, 0, 0] : drawn < fire ? BOX_SQUASH[drawn - squash] : BOX_LAUNCH[drawn - fire];
  return shape ? { rows, shape, lit: drawn === packed } : null;
}

// half a hoop, the far one or the near one, r art px across the middle of a pad and height px up: a line an
// art px thick, with a teal underside once it's off the floor
function hoop(pad, far, r, height, colour) {
  const up = Math.round(height / ART_SCALE);
  const flat = flatness(height);
  const wide = Math.floor(r);
  // how many rows from its middle it is, col columns out
  const reach = (col) => (col > wide ? 0 : Math.round(Math.sqrt(Math.max(0, r * r - (col + 0.5) ** 2)) * flat));
  for (let col = 0; col <= wide; col++) {
    // down to the next column's, so there are no gaps
    const [out, next] = [reach(col), Math.min(reach(col), reach(col + 1) + 1)];
    const top = far ? -out : next;
    for (const x of [col, -col - 1]) {
      if (up > 0) {
        fill(TELEPORT.shade);
        px(pad, x, top - up + 1, 1, out - next + 1);
      }
      fill(colour);
      px(pad, x, top - up, 1, out - next + 1);
    }
  }
}

// fills whole art px in the colour that's set, col and row from the middle of the pad: a column starts on the
// middle, and row 0 is across it, like the ring in lift-pad.png
function px(pad, col, row, cols = 1, rows = 1) {
  drawingContext.fillRect(pad.x + col * ART_SCALE, pad.y + (row - 0.5) * ART_SCALE, cols * ART_SCALE, rows * ART_SCALE);
}

// the picture px row the hoop's down to, from the middle of the pad
function hoopLine(n) {
  const rows = (n.bottom - n.top) / ART_SCALE;
  return n.top + Math.ceil(rows * constrain(Math.floor(n.drawn) / TELEPORT.scan, 0, 1)) * ART_SCALE;
}


// the pad's drawn from straight above, so its ring's a circle there, and flatter as it lifts off
function flatness(height) {
  return lerp(1, TELEPORT.flat, gently(height / 14));
}

// the middle of the ring a teleport warp's on, world px: the object over its tile, or just the tile
function padMiddle(warp, map) {
  const { x0, y0, x1, y1 } = padBox(warp, map);
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2 - TELEPORT.ringUp };
}

function padBox(warp, map) {
  const pad = map.objectsAt(warp.col, warp.row)[0];
  const { width, height } = pad ? OBJECT_TYPES[pad.type] : { width: 1, height: 1 };
  const { col, row } = pad ?? warp;
  return { x0: col * TILE, y0: row * TILE, x1: (col + width) * TILE, y1: (row + height) * TILE };
}

// are the player's feet on it?
function onPad(player, warp, map) {
  const { x0, y0, x1, y1 } = padBox(warp, map);
  const y = player.y + feetBelowCentre(player.settings);
  return player.x >= x0 && player.x <= x1 && y >= y0 && y <= y1;
}

// the player's middle with their feet in the middle of a pad
function standingOnPad(pad) {
  return { x: pad.x, y: pad.y - feetBelowCentre(PLAYER) };
}

// 0 to 1, starting and stopping gently (smooth() is p5's)
function gently(u) {
  const k = constrain(u, 0, 1);
  return k * k * (3 - 2 * k);
}
