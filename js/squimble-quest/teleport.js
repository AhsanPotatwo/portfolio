// what a teleporter does to you: a warp with activate 'teleport' (warps.js). a thread of light drops onto the
// pad and opens into a beam, which takes your weight and draws you up it a pixel at a time, from the head
// down. each pixel joins a net turning in the beam and runs along its strings, until all of you is in it.
// then it crouches, and the beam takes it. the other end is the same thing backwards: it drops in, and
// you're built from the feet up and set down.
//
// the pixels are read off whatever the player's drawn as when it starts (takeApart()), so any look, armour
// or thing in their hands works. what's still in one piece is the player's normal drawing with the rest cut
// off (cut(), called from player.js), so its shadow and light go with it.
//
// where everything is only goes by n.t, seconds along one timeline, so it runs backwards for nothing. sounds
// and camera kicks are a list of times on it (TELEPORT_CUES). only the rings on the floor (shocks()) go
// forwards both ways, since they're from something landing.
//
// it moves smoothly, but it's all put on one little picture a px to an art px (dot(), TeleportPaper), in the
// player's colours and the pad's, and only the beam's glow is see-through, in flat steps: that's what keeps it
// looking like the art round it
//
// multiplayer: there's one of these, for this computer's player, like Warps.use()

const TELEPORT = {
  // everything here is in seconds from when they start coming apart, or art px, unless it says.
  // before 0, while the beam comes on and they're slid to the middle of the pad
  lock: 0.5,
  // they come apart over scan, and each pixel takes about flight to get to the net
  scan: 1,
  flight: 0.7,
  // the net crouches just before it's fired, the dark closes in from shut, and it's over at end
  crouch: 0.22,
  fire: 2.05,
  shut: 2.2,
  end: 2.7,
  // how much faster it goes putting you back
  backSpeed: 1.3,
  // how far they're lifted off the pad, and how long they take to drop back onto it
  lift: 3,
  drop: 0.14,
  // how much of scan the columns of them are out of step by, so it's a ragged edge and not a line
  ragged: 0.22,
  // the beam's half width, how much wider it's knocked when it fires, and how fast the light climbs it
  beam: 17,
  flare: 5,
  climb: 46,
  // how fast the net turns, radians a second, and how much faster every second once it's winding up
  spin: 1.3,
  windUp: 5,
  // how hard the beam pulls it, art px a second a second, and how much later its bottom goes than its top
  pull: 2100,
  stretch: 0.13,
  // strings a second a pixel runs along
  run: 1.5,
  // lift-pad.png: its cyan ring, art px from the middle, and how far (world px) that is above the pad's
  // middle (it has a front edge)
  ring: 10.5,
  ringUp: 3,
  // how flat a circle in the air is
  flat: 0.36,
  // the dark closes in round the pad to this many world px from its middle
  hole: 36,
  // lift-pad.png's own cyan, and its teal
  colour: '#6fe6f0',
  // the light's tones, darkest first. the second and fourth are the pad's
  tones: ['#1f5361', '#2b6f7c', '#49a9b6', '#6fe6f0', '#d3fbf7'],
  // and its glow, which has to be stronger to still look blue over brown floors
  glow: '#35c9e6',
  light: { radius: 130, strength: 1.5, height: 8 },
};

// the net's rings of knots: [how far up, how far out, how many, how far round (in gaps)]. each is tied to the
// ones above and below it
const TELEPORT_NET = [[9, 0, 1, 0], [20, 11, 4, 0], [34, 16, 4, 0.5], [48, 11, 4, 0], [59, 0, 1, 0]];

// the strands winding round the beam: radians a px up it (minus is the other way round), how much faster than
// the rest of it they climb, how far round they start and how many px across they get
const TELEPORT_STRANDS = [
  { turns: 0.085, speed: 1.4, round: 0, thick: 4 },
  { turns: 0.085, speed: 1.4, round: 3.4, thick: 3 },
  { turns: -0.05, speed: 2, round: 1.2, thick: 2 },
];

// notes above the sound's own, as you come apart: a little tune that comes down, and goes back up as you're
// put together. and as the net's tied
const TELEPORT_TUNE = [14, 12, 9, 12, 9, 7, 4, 7, 2, 0];
const TELEPORT_TYING = [0, 4, 7, 9, 12];

// what's heard and felt, by when on the timeline: [t, sound, { rate, volume }, camera kick]
const TELEPORT_CUES = {
  1: [
    [-TELEPORT.lock, 'teleport-hum'],
    ...TELEPORT_TUNE.map((up, i) => [(TELEPORT.scan * i) / TELEPORT_TUNE.length, 'teleport-pop', { rate: 2 ** (up / 12) }]),
    ...TELEPORT_TYING.map((up, i) => [TELEPORT.scan + 0.1 + i * 0.12, 'teleport-knock', { rate: 2 ** (up / 12), volume: 0.7 }]),
    [TELEPORT.fire - TELEPORT.crouch, 'teleport-clamp'],
    [TELEPORT.fire, 'teleport-launch', {}, 6],
  ],
  // the first thing on its way in is the last on its way out
  [-1]: [
    [TELEPORT.fire, 'teleport-thud', {}, 6],
    ...TELEPORT_TUNE.map((up, i) => [(TELEPORT.scan * (i + 1)) / TELEPORT_TUNE.length, 'teleport-pop', { rate: 2 ** (up / 12) }]).reverse(),
    [-TELEPORT.drop, 'teleport-clamp', { rate: 1.5, volume: 0.7 }, 3],
  ],
};

const Teleport = {
  // the one happening, or null: { warp, player, map, pad (the middle of its ring, world px), from (where
  // they stood), way (1 going, -1 coming back), age (seconds since it started going that way), t (where that
  // is on the timeline), free (they've been put back, and there's only the beam left), bits, solid, strings
  // (cutUp()), readAt (where they were when they were read) }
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
    const n = this.now = { warp, player, map: worldMap, pad: padMiddle(warp, worldMap), from: { x: player.x, y: player.y }, way: 1, age: 0, t: -TELEPORT.lock, free: false, apart: false, bits: [], solid: new Map(), strings: [], readAt: null };
    // only so the beam knows what's in front of it: they're read again once they've stopped
    this.takeApart(n);
    this.cues(n, -Infinity);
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
    const was = n.t;
    n.age += dt;
    n.t = teleportTime(n.way, n.age);
    if (n.way > 0) {
      const stand = standingOnPad(n.pad);
      const slid = gently(1 + n.t / TELEPORT.lock);
      n.player.x = lerp(n.from.x, stand.x, slid);
      n.player.y = lerp(n.from.y, stand.y, slid);
      if (n.t >= 0 && !n.apart) {
        n.apart = true;
        this.takeApart(n);
      }
    }
    this.cues(n, was);
    if (n.way < 0 && n.t <= -TELEPORT.drop) n.free = true;
    if (n.way > 0 && n.t >= TELEPORT.end) Falling.through(n.warp.to, () => this.arrive(n), true); // falling.js
    else if (n.way < 0 && n.t <= -TELEPORT.lock) this.now = null;
  },

  // the sounds and kicks since it was at `was`
  cues(n, was) {
    for (const [t, sound, how = {}, kick = 0] of TELEPORT_CUES[n.way]) {
      if (n.way > 0 ? t <= was || t > n.t : t >= was || t < n.t) continue;
      playSound(sound, null, 'teleport', how);
      if (kick) n.player.camera?.kick(Math.PI / 2, kick);
    }
  },

  // everything's gone up the beam, and there's only the pad left to see
  arrive(n) {
    Warps.go(n.warp, n.player);
    const there = n.warp.toWarp ? worldMap.warp(n.warp.toWarp) : null;
    Object.assign(n, { map: worldMap, way: -1, age: 0, t: TELEPORT.end });
    n.pad = there ? padMiddle(there, worldMap) : { x: n.player.x, y: n.player.y + feetBelowCentre(PLAYER) };
    Object.assign(n.player, standingOnPad(n.pad));
    n.readAt = { x: n.player.x, y: n.player.y };
    // on the same map it'd glide over
    gameCamera.snap();
  },

  // reads the player's pixels and cuts them up
  takeApart(n) {
    // whole, and not lifted
    this.now = null;
    const pixels = playersPixels(n.player);
    this.now = n;
    n.readAt = { x: n.player.x, y: n.player.y };
    cutUp(n, pixels.map(({ x, y, rgb }) => ({ x: pixels.corner.x + x - n.pad.x, y: pixels.corner.y + y - n.pad.y, rgb })));
  },

  // how much of c is still in one piece, 0 to 1, for the light it's holding (LIGHT_SOURCES.held)
  left(c) {
    if (!this.busy() || this.now.player !== c) return 1;
    return 1 - constrain(this.now.t / TELEPORT.scan, 0, 1);
  },

  // draws c with only what's in one piece, lifted off the pad
  cut(c, draw) {
    const n = this.now;
    if (!n || n.player !== c || n.free) return draw();
    if (n.t >= TELEPORT.scan) return;
    const ctx = drawingContext;
    push();
    translate(0, -liftedBy(n) * ART_SCALE);
    if (n.t > 0 && n.bits.length) {
      ctx.beginPath();
      // a column at a time, and a few more each side for their picture having moved since
      for (let col = n.left - 4; col <= n.right + 4; col++) {
        const y = padRow(n.pad) + firstWhole(n, col) * ART_SCALE;
        ctx.rect(onArtGrid(n.pad.x) + col * ART_SCALE, y, ART_SCALE, TILE * 8);
      }
      ctx.clip();
    }
    draw();
    pop();
  },

  // everything but what's left of them, over the light and fog (sketch.js), since it's all light. inside
  // camera.begin/end
  draw(view) {
    const n = this.now;
    if (!n) return;
    noStroke();
    this.drawHole(n, view);
    const paper = TeleportPaper;
    paper.clear(Math.ceil((n.pad.y - view.top) / ART_SCALE) + 1);
    const beam = beamAt(n);
    const net = netAt(n.t);
    // the far side of everything goes behind what's left of them
    paper.behind = wholeBits(n);
    paintFloor(n);
    paintBeam(n, beam, true);
    paintStrings(n, net, true);
    paintBits(n, net, true);
    paper.behind = null;
    paintStrings(n, net, false);
    paintBits(n, net, false);
    paintBeam(n, beam, false);
    paintSparks(n, beam);
    paper.print(n.pad);
  },

  // the dark closing in to only the pad, in rows like the title screen's (titlescreen.js), and opening again
  // as they drop in. it's the same pad at the other end, so that stays as everything round it changes
  drawHole(n, view) {
    const { shut, end, hole } = TELEPORT;
    const closed = n.way > 0 ? gently((n.t - shut) / (end - 0.05 - shut)) : 1 - gently((n.age - 0.3) / 0.5);
    if (closed <= 0) return;
    const x = onArtGrid(n.pad.x); // art.js
    const y = onArtGrid(n.pad.y);
    const far = Math.max(x - view.left, view.right - x) + Math.max(y - view.top, view.bottom - y);
    const r = (far * (hole / far) ** closed) / ART_SCALE;
    const cols = Math.ceil((view.right - view.left) / ART_SCALE) + 2;
    const rows = Math.ceil((view.bottom - view.top) / ART_SCALE) + 2;
    fill(TITLE.dark);
    for (let row = -rows; row <= rows; row++) {
      const half = Math.abs(row) < r ? Math.round(Math.sqrt(r * r - row * row)) : 0;
      if (half >= cols || y + row * ART_SCALE < view.top - TILE || y + row * ART_SCALE > view.bottom + TILE) continue;
      drawingContext.fillRect(x - cols * ART_SCALE, y + row * ART_SCALE, (cols - half) * ART_SCALE, ART_SCALE);
      drawingContext.fillRect(x + half * ART_SCALE, y + row * ART_SCALE, (cols - half) * ART_SCALE, ART_SCALE);
    }
  },

  // the pad's light: as bright as the beam is open, brighter the more of them it's got, and flaring as it
  // fires or something lands (LIGHT_SOURCES.teleport in lightkinds.js)
  lights() {
    if (!this.now) return [];
    const n = this.now;
    const { radius, strength, height } = TELEPORT.light;
    const flare = Math.max(0, ...shocks(n).map(({ since, size }) => size * (1 - since / 0.45)));
    const level = strength * (beamAt(n).open * (0.5 + 0.3 * constrain(n.t / TELEPORT.fire, 0, 1)) + 0.6 * flare);
    return [{ x: n.pad.x, y: n.pad.y, z: height, rgb: hexToRgb(TELEPORT.colour).map((v) => (v / 255) * level), flicker: 1, radius: radius * (1 + 0.3 * flare), length: 0, angle: 0, cone: null, aim: 0, shadows: false, owner: null, glow: 0, glowSize: 0 }];
  },
};

// the picture it's all put on, a px to an art px. col 0 is the first one right of the pad's middle and row 0
// is across it, like the ring in lift-pad.png
const TeleportPaper = {
  // art px each side of the pad and below it. how far up depends how much of the beam's on screen
  side: 52,
  below: 44,
  up: 0,
  // how much of that's on screen
  seen: 0,
  g: null,
  image: null,
  words: null,
  // `col,row` of what nothing can be put over, or null
  behind: null,

  clear(up) {
    this.seen = Math.min(512, up);
    // in big steps, so it isn't made again every time the camera moves
    this.up = Math.min(512, Math.ceil(Math.max(1, up) / 64) * 64);
    const [w, h] = [this.side * 2, this.up + this.below];
    // (the graphics card resetting takes its size away)
    if (!this.g || this.g.width !== w || this.g.height !== h) {
      this.g?.remove();
      this.g = lightGraphics(w, h); // lighting.js
      this.image = this.g.drawingContext.createImageData(w, h);
      this.words = new Uint32Array(this.image.data.buffer);
    }
    this.words.fill(0);
  },

  // onto the map
  print(pad) {
    this.g.drawingContext.putImageData(this.image, 0, 0);
    const { width, height } = this.g;
    drawingContext.drawImage(this.g.canvas ?? this.g.elt, onArtGrid(pad.x) - this.side * ART_SCALE, padRow(pad) - this.up * ART_SCALE, width * ART_SCALE, height * ART_SCALE);
  },
};

// one art px. x and y are art px from the pad's middle, and colour's from word()
function dot(x, y, colour) {
  const paper = TeleportPaper;
  const col = Math.floor(x);
  const row = Math.round(y);
  if (col < -paper.side || col >= paper.side || row < -paper.up || row >= paper.below) return;
  if (paper.behind !== null && paper.behind.has(bitKey(col, row))) return;
  paper.words[(row + paper.up) * paper.side * 2 + col + paper.side] = colour;
}

// a line of them, only the first `much` of it
function dots(x0, y0, x1, y1, colour, much = 1) {
  const steps = Math.min(400, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)));
  for (let i = 0; i <= steps * much; i++) dot(lerp(x0, x1, i / steps), lerp(y0, y1, i / steps), colour);
}

// [r, g, b] the way TeleportPaper keeps it, `much` of the way to another colour
function word(rgb, to = rgb, much = 0, solid = 1) {
  const [r, g, b] = rgb.map((v, i) => Math.round(v + (to[i] - v) * much));
  return ((Math.round(solid * 255) << 24) | (b << 16) | (g << 8) | r) >>> 0;
}

let teleportTones = null;
function tones() {
  return teleportTones ??= TELEPORT.tones.map((hex) => word(hexToRgb(hex)));
}

// the beam's glow, dimmest first
let teleportGlows = null;
function glows() {
  const [glow, pale] = [TELEPORT.glow, TELEPORT.tones.at(-1)].map(hexToRgb);
  return teleportGlows ??= [[0, 0.26], [0.1, 0.38], [0.35, 0.5], [0.7, 0.68]].map(([much, solid]) => word(glow, pale, much, solid));
}

// 0 to 1, always the same for the same i: what makes things uneven without them jumping about
function uneven(i, seed = 0) {
  const v = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

function bitKey(col, row) {
  return col * 4096 + row;
}

// where on the timeline it is, age seconds into going that way
function teleportTime(way, age) {
  return way > 0 ? age - TELEPORT.lock : TELEPORT.end - age * TELEPORT.backSpeed;
}

// how far off the pad they are, art px: drawn up gently, and dropped
function liftedBy({ way, t }) {
  const { lift, lock, drop } = TELEPORT;
  if (way > 0) return Math.round(lift * gently((t + lock * 0.6) / (lock * 0.6)));
  return Math.round(lift * (1 - constrain(-t / drop, 0, 1) ** 2));
}

// atoms ({ x, y (world px from the pad's middle), rgb }) into n's bits: { col, row (where it is on them), go
// (when it comes off), flight, streaks (does it leave a trail when it's fired), way (the knots it runs between,
// from TELEPORT_KNOTS), along (how far along them it starts), own, held (in the net), lit, dim (its colours) }.
// solid is when each of them goes, by bitKey()
function cutUp(n, atoms) {
  const { flight, tones: [, , mid, , pale] } = TELEPORT;
  const rows = atoms.map((a) => Math.round(a.y / ART_SCALE));
  const cols = atoms.map((a) => Math.floor(a.x / ART_SCALE));
  Object.assign(n, { top: Math.min(...rows), bottom: Math.max(...rows), left: Math.min(...cols), right: Math.max(...cols) });
  n.bits = atoms.map((a, i) => ({
    col: cols[i],
    row: rows[i],
    go: goesAt(n, cols[i], rows[i]),
    flight: flight * (0.8 + 0.4 * uneven(i)),
    own: word(a.rgb),
    streaks: uneven(i, 4) < 0.25,
    held: word(a.rgb, hexToRgb(pale), 0.45),
    lit: word(a.rgb, hexToRgb(pale), 0.65),
    dim: word(a.rgb, hexToRgb(mid), 0.6),
  }));
  n.bits.sort((a, b) => a.go - b.go);
  n.solid = new Map(n.bits.map((b) => [bitKey(b.col, b.row), b.go]));
  // the first off go to the top of the net, and it's tied from there down
  n.strings = TELEPORT_KNOTS.strings.map(([a, b]) => ({ a, b, tied: 0, count: 0 }));
  n.bits.forEach((bit, i) => {
    const string = n.strings[Math.floor((i / n.bits.length) * n.strings.length)];
    string.tied += bit.go + bit.flight * 0.8;
    string.count++;
    // in beads, so there's string to see between them
    bit.along = (Math.floor(uneven(i, 1) * 3) + 0.22 * uneven(i, 3)) / 3;
    bit.way = [string.a, string.b];
    if (uneven(i, 2) < 0.5) bit.way.reverse();
    // on to any knot but the one it's just come from
    while (bit.way.length < TELEPORT.run * TELEPORT.end + 3) {
      const next = TELEPORT_KNOTS.tiedTo[bit.way.at(-1)].filter((knot) => knot !== bit.way.at(-2));
      bit.way.push(next[Math.floor(uneven(i, bit.way.length + 2) * next.length)]);
    }
  });
  for (const s of n.strings) s.tied = s.count ? s.tied / s.count : TELEPORT.scan + flight;
}

// when the bit of them at col, row comes off. always later further down a column, so what's left of it is
// one piece (firstWhole())
function goesAt({ top, bottom }, col, row) {
  const { scan, ragged } = TELEPORT;
  return scan * ((1 - ragged) * ((row - top) / Math.max(1, bottom - top)) + ragged * uneven(col, 5) * 0.98) + 0.001;
}

// the row the top of what's left of column col is
function firstWhole(n, col) {
  const { scan, ragged } = TELEPORT;
  const down = ((n.t - 0.001) / scan - ragged * uneven(col, 5) * 0.98) / (1 - ragged);
  return n.top + Math.max(0, Math.floor(down * Math.max(1, n.bottom - n.top)) + 1);
}

// what's left of them, where it's drawn now, for TeleportPaper.behind
function wholeBits(n) {
  if (!n.readAt || n.t >= TELEPORT.scan) return null;
  const col = Math.round((n.player.x - n.readAt.x) / ART_SCALE);
  const row = Math.round((n.player.y - n.readAt.y) / ART_SCALE) - (n.free ? 0 : liftedBy(n));
  return { has: (key) => n.solid.get(key - bitKey(col, row)) > n.t };
}

// the net's knots ({ up, out, round (radians) }), the strings between them (pairs of knots, top ones first)
// and the knots each is tied to
const TELEPORT_KNOTS = (() => {
  const knots = [];
  const rings = TELEPORT_NET.map(([up, out, count, turned]) => Array.from({ length: count }, (_, i) => {
    knots.push({ up, out, round: ((i + turned) / count) * Math.PI * 2 });
    return knots.length - 1;
  }));
  const strings = [];
  rings.forEach((ring, i) => {
    if (ring.length > 1) ring.forEach((knot, k) => strings.push([knot, ring[(k + 1) % ring.length]]));
    const above = rings[i + 1];
    if (!above) return;
    // the two nearest, or the only one
    for (const knot of ring) {
      for (const other of above) {
        const apart = Math.cos(knots[knot].round - knots[other].round);
        if (ring.length === 1 || above.length === 1 || apart > 0.7) strings.push([knot, other]);
      }
    }
  });
  const height = ([a, b]) => knots[a].up + knots[b].up;
  strings.sort((a, b) => height(b) - height(a));
  return { knots, strings, tiedTo: knots.map((_, i) => strings.filter((s) => s.includes(i)).map(([a, b]) => (a === i ? b : a))) };
})();

// where the net's knots are at t: { x (across), z (towards you), up }, art px from the pad's middle
function netAt(t) {
  const { spin, windUp, fire, crouch, pull, stretch, scan } = TELEPORT;
  const winding = constrain(t - scan, 0, fire - scan);
  const turned = spin * t + (windUp * winding ** 2) / 2 + windUp * winding * Math.max(0, t - fire);
  // down and out as it crouches, then up and in as it goes
  const down = t < fire ? gently((t - fire + crouch) / crouch) : 1 - gently((t - fire) / 0.12);
  const gone = gently((t - fire) / 0.2);
  const highest = TELEPORT_NET.at(-1)[0];
  return TELEPORT_KNOTS.knots.map(({ up, out, round }) => {
    const wait = stretch * (1 - up / highest);
    const r = out * (1 + 0.3 * down) * (1 - 0.7 * gone) * (1 + 0.05 * Math.sin(t * 5 + up));
    return {
      x: Math.cos(round + turned) * r,
      z: Math.sin(round + turned) * r,
      up: up * (1 - 0.28 * down) + (pull / 2) * Math.max(0, t - fire - wait) ** 2 + Math.sin(t * 3.1) * 0.8,
    };
  });
}

// where a bit is at t, on or on its way to net (netAt() for the same t). the beam gets hold of it slowly,
// swings it out and round, and it's caught by its string
function bitAt(bit, t, net) {
  const { lift, run } = TELEPORT;
  const since = Math.max(0, t - bit.go);
  const at = bit.along + run * since;
  const k = Math.min(Math.floor(at), bit.way.length - 2);
  const [a, b] = [net[bit.way[k]], net[bit.way[k + 1]]];
  const along = at - k;
  const u = Math.min(1, since / bit.flight);
  const caught = gently(u);
  const round = 2.6 * u * u;
  const out = (bit.col + 0.5) * (1 + 0.7 * u);
  return {
    x: lerp(Math.cos(round) * out, lerp(a.x, b.x, along), caught),
    z: lerp(Math.sin(round) * out, lerp(a.z, b.z, along), caught),
    up: lerp(lift - bit.row + 16 * u * u, lerp(a.up, b.up, along), caught),
    u,
  };
}

// how far down the screen something in the air is
function downAt({ up, z }) {
  return z * TELEPORT.flat - up;
}

// the ones on the far side of it, or the near one
function paintBits(n, net, far) {
  const { t } = n;
  const { fire, scan } = TELEPORT;
  if (t <= -0.1) return;
  const before = 0.03;
  const wasNet = netAt(t - before);
  // light running up them once it's nearly all there, faster and faster
  const pulse = t > scan ? ((t - scan) * (50 + 50 * (t - scan))) % 60 : -10;
  for (const bit of n.bits) {
    if (bit.go > t) {
      // about to go
      if (!far && bit.go - t < 0.07 && t > 0) dot(bit.col, bit.row - TELEPORT.lift, bit.lit);
      continue;
    }
    const at = bitAt(bit, t, net);
    if (at.z < 0 !== far) continue;
    const y = downAt(at);
    // what it's leaving behind it, while it's going anywhere fast
    if (at.u < 1 || (t > fire && bit.streaks)) {
      const was = bitAt(bit, Math.max(bit.go, t - before), wasNet);
      if (Math.abs(downAt(was) - y) + Math.abs(was.x - at.x) > 1.5) dots(was.x, downAt(was), at.x, y, t > fire ? bit.held : bit.dim, 0.8);
    }
    const lit = t - bit.go < 0.12 || Math.abs(at.up - pulse) < 2.5;
    dot(at.x, y, lit ? bit.lit : far ? bit.dim : at.u < 0.6 ? bit.own : bit.held);
  }
}

// the strings that are tied, and the knots on them
function paintStrings(n, net, far) {
  const [, shade, mid, cyan, pale] = tones();
  const knots = new Set();
  for (const { a, b, tied } of n.strings) {
    const much = constrain((n.t - tied) / 0.2, 0, 1);
    if (much <= 0) continue;
    knots.add(a);
    if (much === 1) knots.add(b);
    if (net[a].z + net[b].z < 0 !== far) continue;
    dots(net[a].x, downAt(net[a]), net[b].x, downAt(net[b]), far ? shade : cyan, much);
  }
  for (const i of knots) {
    if (net[i].z < 0 !== far) continue;
    const y = downAt(net[i]);
    for (const [x, down] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) dot(net[i].x + x, y + down, far ? mid : pale);
  }
}

// { half (its half width), open (0 to 1), from (how far up its bottom is: it comes down as a thread) }
function beamAt(n) {
  const { lock, fire, end, beam, flare } = TELEPORT;
  const { t } = n;
  // on, a moment after it's started, and off again once they've gone
  const on = Math.min(t + lock, end - 0.06 - t);
  if (on <= 0) return { half: 0, open: 0, from: 0 };
  const u = constrain((on - 0.1) / 0.24, 0, 1);
  // it goes a bit too wide, and comes back
  const open = u * u * (3 - 2 * u) + 0.16 * Math.sin(Math.PI * u) * u;
  const knocked = t > fire ? Math.exp(-(t - fire) * 9) * Math.min(1, (t - fire) * 40) : 0;
  return { half: Math.max(1, beam * open + flare * knocked), open, from: 260 * (1 - Math.min(1, on / 0.1)) ** 2 };
}

// the light going up it: a glow in a few flat steps with silky streaks in it and a bright edge, and strands
// winding round, the far half of them or the near half
function paintBeam(n, { half, from }, far) {
  if (half <= 0) return;
  const [, shade, mid, cyan, pale] = tones();
  const rows = TeleportPaper.seen;
  if (half < 2) {
    if (!far) for (let up = Math.floor(from); up <= rows; up++) for (const x of [-1, 0]) dot(x, -up, pale);
    return;
  }
  const wide = Math.ceil(half + 2);
  const glow = glows();
  for (let up = far ? -Math.ceil(half * 0.45) : 0; up <= rows; up++) {
    const y = up - TELEPORT.climb * n.t;
    const r = beamWidth(half, up, y);
    if (!far) {
      // the edges, brightest where a bulge is going up them
      const lit = Math.sin(y * 0.09) + Math.sin(y * 0.23 + 2) > 0.9 ? pale : cyan;
      dot(-r, -up, lit);
      dot(r - 1, -up, lit);
      continue;
    }
    // brighter where it comes out of the pad
    const foot = Math.exp(-Math.max(0, up) / 9);
    const bend = 1.6 * Math.sin(y * 0.022);
    for (let col = -wide; col < wide; col++) {
      const e = Math.abs((col + 0.5) / r);
      // round at the bottom
      if (e >= 1 || -up > Math.sqrt(1 - e * e) * r * 0.42) continue;
      const silk = Math.sin(col * 0.85 + bend) * Math.sin(y * 0.03 + col * 0.35);
      const bright = Math.floor(0.7 + 1.5 * e * e * e * e + 0.9 * silk + 2 * foot);
      dot(col, -up, glow[Math.max(0, Math.min(3, bright))]);
    }
  }
  for (const { turns, speed, round, thick } of TELEPORT_STRANDS) {
    for (let up = 0; up <= rows; up++) {
      const y = up - TELEPORT.climb * speed * n.t;
      const angle = y * turns + round;
      const near = Math.cos(angle);
      if (near < 0 !== far) continue;
      const x = Math.sin(angle) * (beamWidth(half, up, up - TELEPORT.climb * n.t) - 1);
      // it swells and thins like a brush stroke, and it's side on at the edges
      const w = thick * (0.45 + 0.55 * Math.sin(y * 0.047 + round * 3)) * Math.abs(near);
      if (w < 0.15) continue;
      const across = Math.max(1, Math.round(w));
      for (let i = 0; i < across; i++) dot(x - across / 2 + i, -up, far ? (across > 1 ? mid : shade) : across > 2 && i > 0 && i < across - 1 ? pale : cyan);
    }
  }
}

// its half width `up` from the pad: not quite straight, and gathered in to the pad's ring at the bottom. y is
// up on the light, which is climbing
function beamWidth(half, up, y) {
  return lerp(half + Math.sin(y * 0.09) * 0.9 + Math.sin(y * 0.037 + 1) * 0.9, Math.min(half, TELEPORT.ring), Math.exp(-Math.max(0, up) / 7));
}

// little dashes of light being pulled up it, faster than the ribbons
function paintSparks(n, { half, open }) {
  if (open < 0.6) return;
  const colours = tones();
  const rows = TeleportPaper.up;
  for (let i = 0; i < 26; i++) {
    const speed = 90 + 130 * uneven(i, 7);
    const up = (((uneven(i, 8) * rows + speed * n.t) % rows) + rows) % rows;
    const x = (uneven(i, 9) * 2 - 1) * half * 0.92;
    dots(x, -up, x, -up - speed / 38, colours[uneven(i, 10) < 0.4 ? 4 : 3]);
  }
}

// what's gone off or landed lately: { since (seconds), size }
function shocks({ way, t }) {
  const { fire, drop, backSpeed } = TELEPORT;
  const all = way > 0 ? [{ since: t - fire, size: 1 }] : [{ since: (fire - t) / backSpeed, size: 1 }, { since: (-drop - t) / backSpeed, size: 0.45 }];
  return all.filter(({ since }) => since >= 0 && since < 0.45);
}

// the pad's ring lit up, dust off the floor being drawn in to it, and rings going out across the floor
function paintFloor(n) {
  const colours = tones();
  const { ring, lock, scan, fire } = TELEPORT;
  const { t } = n;
  const circle = (r, colour, gaps = 0) => {
    const steps = Math.ceil(r * 7);
    for (let i = 0; i < steps; i++) {
      const round = (i / steps) * Math.PI * 2;
      if (gaps && uneven(Math.floor((i / steps) * 28), 11) < gaps) continue;
      dot(Math.cos(round) * r, Math.sin(round) * r, colour);
    }
  };
  if (t < fire + 0.4) circle(ring, colours[t > scan ? 4 : 3]);
  const drawnIn = Math.min(1, (t + lock) / 0.3, (fire - t) / 0.3);
  if (drawnIn > 0) {
    for (let i = 0; i < 30; i++) {
      const u = (((uneven(i, 12) + t * (0.7 + 0.5 * uneven(i, 13))) % 1) + 1) % 1;
      if (uneven(i, 14) > drawnIn) continue;
      const at = (v) => {
        const r = lerp(24 + 18 * uneven(i, 15), ring, v * v);
        const round = uneven(i, 16) * Math.PI * 2 + v * v * 1.3;
        return [Math.cos(round) * r, Math.sin(round) * r];
      };
      dots(...at(Math.max(0, u - 0.07)), ...at(u), colours[u < 0.35 ? 1 : u < 0.75 ? 2 : 3]);
    }
  }
  for (const { since, size } of shocks(n)) {
    const u = since / 0.45;
    const r = ring + 34 * size * (1 - (1 - u) ** 3);
    circle(r, colours[u < 0.25 ? 4 : u < 0.55 ? 3 : 1], u * 0.9);
    if (u < 0.6) circle(r - 1.5, colours[2], 0.2 + u);
  }
}

// a character's pixels read off its own drawing, with what's in its hands: a list of { x, y (their middles, from
// `corner`), rgb }, world px, with `corner` (the picture's top left, world px) on it. magicdoor.js uses it too
function playersPixels(c) {
  const corner = c.pictureCorner() ?? { x: Math.round(c.x), y: Math.round(c.y) };
  // art px each way of its corner, enough for whatever they're holding
  const reach = Math.ceil(c.drawnReach() / ART_SCALE);
  const size = reach * 2;
  const x0 = corner.x + Math.floor((c.x - corner.x) / ART_SCALE - reach) * ART_SCALE;
  const y0 = corner.y + Math.floor((c.y - corner.y) / ART_SCALE - reach) * ART_SCALE;
  const g = lightGraphics(size, size); // lighting.js
  g.drawingContext.imageSmoothingEnabled = false;
  drawingInto(g, () => {
    drawingContext.setTransform(1 / ART_SCALE, 0, 0, 1 / ART_SCALE, -x0 / ART_SCALE, -y0 / ART_SCALE);
    c.drawBehind();
    c.drawBody();
    c.drawHeld();
  });
  const { data } = g.drawingContext.getImageData(0, 0, size, size);
  g.remove();
  const pixels = [];
  for (let i = 0; i < size * size; i++) {
    if (data[i * 4 + 3] < 40) continue;
    pixels.push({ x: (i % size + 0.5) * ART_SCALE, y: (Math.floor(i / size) + 0.5) * ART_SCALE, rgb: [...data.subarray(i * 4, i * 4 + 3)] });
  }
  pixels.corner = { x: x0, y: y0 };
  return pixels;
}

// the middle of the ring a teleport warp's on, world px: the object over its top left tile, or just its tiles
function padMiddle(warp, map) {
  const { x0, y0, x1, y1 } = padBox(warp, map);
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2 - TELEPORT.ringUp };
}

// the top of art px row 0 of everything measured from a pad (cutUp(), dot()), where the art's own px are
function padRow(pad) {
  return Math.floor((pad.y - 1) / ART_SCALE) * ART_SCALE;
}

function padBox(warp, map) {
  const pad = map.objectsAt(warp.col, warp.row)[0];
  const { width, height } = pad ? OBJECT_TYPES[pad.type] : { width: warp.cols, height: warp.rows };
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
