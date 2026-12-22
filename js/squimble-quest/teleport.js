// what a teleporter does to you: a warp with activate 'teleport' (warps.js). a hoop of light rises off the
// pad and comes back down taking you apart a row at a time, your pixels wind down into the pad's track and
// run round it, and it fires them up a beam. the other end catches them and does it all backwards, so
// you're built from the feet up.
//
// the pixels are read off whatever the player's drawn as when it starts (takeApart()), so any look, armour
// or thing in their hands works. it's one timeline, t seconds, run forwards at one end and backwards at the
// other: atomAt() says where a pixel is at any t. what's still in one piece is the player's normal drawing
// with the rest cut off (cut(), called from player.js), so its shadow and light go with it.
//
// it's all drawn by px(), which only fills whole art px on the pad's own grid, in flat colours: the
// player's and the pad's. nothing's see-through, turned or random, so it looks like the art round it
//
// multiplayer: there's one of these, for this computer's player, like Warps.use()

const TELEPORT = {
  // seconds before t is 0, while the hoop goes up and you're slid to the middle of the pad
  lock: 0.3,
  // the hoop comes down over scan. a row it's passed comes off from the outside in, over loose, and each
  // pixel takes flight to reach the track
  scan: 0.6,
  loose: 0.08,
  flight: 0.4,
  // the pad starts firing here, their top row first and their feet spread later, and it's over at end
  fire: 1.1,
  spread: 0.12,
  end: 1.4,
  // how much faster it goes putting you back
  backSpeed: 1.2,
  // lift-pad.png: its cyan ring, px from the middle, how far that is above the pad's middle (it has a front
  // edge), and the inside and outside of the dark track in the ring
  ring: 21,
  ringUp: 3,
  track: [13, 17],
  // how fast they go round it (radians a second) at t = 0, and how much that goes up a second
  spin: 4,
  spinUp: 14,
  // how flat the hoop is off the floor
  flat: 0.36,
  // seconds a pixel's lit up for as it comes off
  lit: 0.05,
  // the beam is this many art px each side of the middle
  beam: 7,
  // the dark closes in round the pad to this many px from its middle, from t = shut
  hole: 36,
  shut: 1.05,
  // lift-pad.png's own cyan and teal
  colour: '#6fe6f0',
  shade: '#2b6f7c',
  light: { radius: 110, strength: 1.5, height: 8 },
};

const Teleport = {
  // the one happening, or null: { warp, player, map, pad (the middle of its ring, world px), from (where
  // they stood), way (1 going, -1 coming back), t, atoms, top and bottom (of their picture, from pad) }
  now: null,

  busy() {
    return this.now !== null;
  },

  // Warps.use() calls this once it knows the other end's there
  start(warp, player) {
    player.stopDrawing();
    player.swing = player.follow = null;
    player.placeAt(player.x, player.y);
    this.now = { warp, player, map: worldMap, pad: padMiddle(warp, worldMap), from: { x: player.x, y: player.y }, way: 1, t: -TELEPORT.lock, atoms: [], top: -TILE, bottom: 0 };
    playSound('teleport-out', null, 'teleport');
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
    n.t += dt * (n.way > 0 ? 1 : -TELEPORT.backSpeed);
    const stand = standingOnPad(n.pad);
    // there before the hoop comes back down
    const slid = gently((1 + n.t / TELEPORT.lock) * 1.8);
    n.player.x = lerp(n.from.x, stand.x, slid);
    n.player.y = lerp(n.from.y, stand.y, slid);
    if (n.way > 0 && was < 0 && n.t >= 0) this.takeApart(n);
    if (was < TELEPORT.fire && n.t >= TELEPORT.fire) n.player.camera?.shake(3, 0.3);
    if (n.way > 0 && n.t >= TELEPORT.end) this.arrive(n);
    else if (n.way < 0 && n.t <= 0) this.now = null;
  },

  // everything's gone up the beam, and there's only the pad left to see
  arrive(n) {
    Warps.go(n.warp, n.player);
    const there = n.warp.toWarp ? worldMap.warp(n.warp.toWarp) : null;
    Object.assign(n, { map: worldMap, way: -1, t: TELEPORT.end });
    n.pad = there ? padMiddle(there, worldMap) : { x: n.player.x, y: n.player.y + feetBelowCentre(PLAYER) };
    n.from = standingOnPad(n.pad);
    // on the same map it'd glide over
    gameCamera.snap();
    playSound('teleport-in', null, 'teleport');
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
    n.atoms = [];
    for (let i = 0; i < size * size; i++) {
      if (data[i * 4 + 3] < 40) continue;
      n.atoms.push({ x: x0 + (i % size + 0.5) * ART_SCALE - n.pad.x, y: y0 + (Math.floor(i / size) + 0.5) * ART_SCALE - n.pad.y, colour: `rgb(${data.subarray(i * 4, i * 4 + 3).join()})` });
    }
    if (!n.atoms.length) return;
    n.top = Math.min(...n.atoms.map((a) => a.y)) - ART_SCALE / 2;
    n.bottom = Math.max(...n.atoms.map((a) => a.y)) + ART_SCALE / 2;
    const wide = Math.max(...n.atoms.map((a) => Math.abs(a.x)));
    for (const a of n.atoms) timeAtom(a, n, wide);
  },

  // how much of c is still in one piece, 0 to 1, for the light it's holding (LIGHT_SOURCES.held)
  left(c) {
    if (!this.busy() || this.now.player !== c) return 1;
    return 1 - constrain(this.now.t / TELEPORT.scan, 0, 1);
  },

  // draws c with only what's in one piece: nothing above the hoop
  cut(c, draw) {
    const n = this.now;
    if (!n || n.player !== c || n.t <= 0) return draw();
    const ctx = drawingContext;
    push();
    ctx.beginPath();
    ctx.rect(n.pad.x - TILE * 8, n.pad.y + hoopLine(n), TILE * 16, TILE * 16);
    ctx.clip();
    draw();
    pop();
  },

  // what's behind them: the far side of the hoop, and pixels on the far side (Player.drawBehind())
  drawFar(c) {
    const n = this.now;
    if (!n || n.player !== c || n.t > TELEPORT.scan) return;
    noStroke();
    this.drawHoop(n, true);
    this.drawAtoms(n, (at) => at.far);
  },

  // the rest, over the light and fog (sketch.js), since it's all light. inside camera.begin/end
  draw(view) {
    const n = this.now;
    if (!n) return;
    noStroke();
    const apart = n.t > TELEPORT.scan;
    this.drawHole(n, view);
    if (apart) this.drawHoop(n, true);
    this.drawBeam(n, view);
    this.drawAtoms(n, (at) => apart || !at.far);
    this.drawHoop(n, false);
  },

  // the dark closing in to only the pad, in rows like the title screen's (titlescreen.js). it's the same pad
  // at the other end, so that stays as everything round it changes
  drawHole(n, view) {
    const shut = gently((n.t - TELEPORT.shut) / (TELEPORT.end - 0.05 - TELEPORT.shut));
    if (shut <= 0) return;
    const { x, y } = n.pad;
    const far = Math.max(x - view.left, view.right - x) + Math.max(y - view.top, view.bottom - y);
    const r = (far * (TELEPORT.hole / far) ** shut) / ART_SCALE;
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

  // a hard edged column, opening out from its middle: a teal edge, then cyan. their pixels go up over it
  drawBeam(n, view) {
    const half = Math.round(TELEPORT.beam * gently((n.t - TELEPORT.fire + 0.04) / 0.1));
    if (half <= 0) return;
    const rows = Math.ceil((n.pad.y - view.top) / ART_SCALE) + 1;
    fill(TELEPORT.shade);
    px(n.pad, -half, -rows, half * 2, rows);
    fill(TELEPORT.colour);
    // rounded at the bottom, where it comes out of the pad
    if (half > 1) {
      px(n.pad, 1 - half, -rows, half * 2 - 2, rows);
      fill(TELEPORT.shade);
      px(n.pad, 1 - half, 0, half * 2 - 2);
    }
  },

  // half of the hoop, the far one or the near one, a line an art px thick, with a teal underside once it's off
  // the pad. on the pad it's on its ring
  drawHoop(n, far) {
    // never lower than the ring, though their feet come down a bit in front of it
    const height = Math.max(0, -(n.t < 0 ? lerp(0, n.top, gently(1 + n.t / TELEPORT.lock)) : hoopLine(n)));
    const up = Math.round(height / ART_SCALE);
    const r = TELEPORT.ring / ART_SCALE;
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
          px(n.pad, x, top - up + 1, 1, out - next + 1);
        }
        fill(TELEPORT.colour);
        px(n.pad, x, top - up, 1, out - next + 1);
      }
    }
  },

  // the pixels in the air that pass which(where it is)
  drawAtoms(n, which) {
    for (const a of n.atoms) {
      const at = atomAt(a, n.t);
      if (!at || !which(at)) continue;
      drawingContext.fillStyle = n.t - a.off < TELEPORT.lit ? TELEPORT.colour : a.colour;
      const row = Math.round(at.y / ART_SCALE);
      // going up the beam, as far as it's gone since the last frame or so
      const from = at.shot ? Math.round(atomAt(a, n.t - 0.02).y / ART_SCALE) : row;
      px(n.pad, Math.floor(at.x / ART_SCALE), row, 1, Math.max(1, from - row));
    }
  },

  // the pad's light, brighter the more it's got going round (LIGHT_SOURCES.teleport in lightkinds.js)
  lights() {
    if (!this.now) return [];
    const { t, way, pad } = this.now;
    const { radius, strength, height } = TELEPORT.light;
    const full = 0.35 + 0.65 * constrain(t / TELEPORT.fire, 0, 1);
    const level = strength * full * (way < 0 ? constrain(t / 0.3, 0, 1) : gently(1 + t / TELEPORT.lock));
    return [{ x: pad.x, y: pad.y, z: height, rgb: hexToRgb(TELEPORT.colour).map((v) => (v / 255) * level), flicker: 1, radius, length: 0, angle: 0, cone: null, aim: 0, shadows: false, owner: null, glow: 0, glowSize: 0 }];
  },
};

// a pixel is { x, y (its middle, from the pad's), colour, off (when the hoop passes it), go (when it takes
// flight), fires (when it goes up the beam), lane (px from the middle of the track it goes in), column (px
// across the beam) }. the times and places all go by where it is on them, so they come off in two arms, one
// each side, and go up the beam in the order they're made. wide is how far out they go
function timeAtom(a, { top, bottom }, wide) {
  const down = (a.y - ART_SCALE / 2 - top) / (bottom - top);
  const out = Math.abs(a.x) / wide;
  const [inside, outside] = TELEPORT.track;
  a.off = TELEPORT.scan * down;
  a.go = a.off + TELEPORT.loose * (1 - out);
  a.fires = TELEPORT.fire + TELEPORT.spread * down;
  a.lane = lerp(inside, outside, out);
  a.column = (a.x / wide) * (TELEPORT.beam - 1.5) * ART_SCALE;
}

// where a pixel is at t, px from the middle of the pad: { x, y, far (behind them), shot (going up the
// beam) }, or null while it's still part of them
function atomAt(a, t) {
  if (t < a.off) return null;
  if (t < a.go) return { x: a.x, y: a.y, far: false, shot: false };
  // round from its own side of them, swinging out and coming in to its lane, lower all the time
  const u = Math.min(1, (t - a.go) / TELEPORT.flight);
  const out = gently(u);
  const turned = (time) => TELEPORT.spin * time + (TELEPORT.spinUp * time * time) / 2;
  const angle = (a.x < 0 ? Math.PI : 0) + turned(t) - turned(a.go);
  const r = lerp(Math.abs(a.x), a.lane, out) + Math.sin(Math.PI * u) * 6;
  const height = -a.y * (1 - u * u);
  const x = Math.cos(angle) * r;
  const y = Math.sin(angle) * r * flatness(height) * out - height;
  const age = t - a.fires;
  if (age <= 0) return { x, y, far: Math.sin(angle) < 0, shot: false };
  // pulled into the middle, then up
  const pulled = gently(age / 0.05);
  return { x: lerp(x, a.column, pulled), y: y * (1 - pulled) - 26000 * Math.max(0, age - 0.02) ** 2, far: false, shot: age > 0.02 };
}

// fills whole art px in the colour that's set, col and row from the middle of the pad: a column starts on the
// middle, and row 0 is across it, like the ring in lift-pad.png
function px(pad, col, row, cols = 1, rows = 1) {
  drawingContext.fillRect(pad.x + col * ART_SCALE, pad.y + (row - 0.5) * ART_SCALE, cols * ART_SCALE, rows * ART_SCALE);
}

// the picture px row the hoop's down to, from the middle of the pad
function hoopLine(n) {
  const rows = (n.bottom - n.top) / ART_SCALE;
  return n.top + Math.ceil(rows * constrain(n.t / TELEPORT.scan, 0, 1)) * ART_SCALE;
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
