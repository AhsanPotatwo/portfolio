// pits: holes and ravines with no bottom, painted with a tile that has `pit` on (tiles.js).
//
// a roll's a jump, so it clears one (about 4 tiles), and so does anyone leaping or batted through the air. anyone else
// over one falls in. you get thrown back out where you last stood, a bit hurt. enemies are gone for good, and what they
// were carrying comes back up on your side, as does anything dropped in. a boss is too much of a mouthful, so it's
// thrown back as well.
//
// enemies never walk into one, and routes go round (tileHarm() and spotTile() in pathfinding.js), so they have to be
// knocked in, or get out of the way of a lunge with one behind you (safeBlow() in tactics.js).
//
// seen from the front and above, like everything: there's the far wall going down into the dark, and hardly anything of
// the sides. falling is down the screen, behind the near edge (drawIn()).
//
// shadows don't lie across one: they stop at the edge, and the far wall only has the light that comes in over the pit at the
// angle it's at, shadows in it and all (sunIn(), lampsIn()).

// px, px/s and seconds. grace: how long you can be walking over one before you drop, so a late roll still saves you.
// clear: how long it takes to get clear of the edge, and carry how much of its speed it does that with. deep: how far
// down it's gone, and dark where it can't be seen any more. wait: till it comes back up. toss: how long you're in the air, from
// `from` down and `high` over the edge. hurts: you, and hurtsBig the part of its health a boss loses. safe: nothing hits you
// for this long after.
// pop: things that come back up. every: how long after the one before. from: how far down they start, and high: how far over
// the edge they get, at random between the two. hops: each time they're in the air, how high (a part of high) and px they
// have left to go after it, few enough that they never bounce on nothing. scatter: how far apart they land. rest: how long dubloons lie there before they'll fly to you
const PIT = {
  grace: 0.09, clear: 0.14, carry: 0.12, gravity: 1400, deep: 260, dark: 120, turns: 1.6, wait: 0.35, toss: 0.6, from: 60, high: 70,
  hurts: 20, hurtsBig: 0.08, safe: 1, look: 7,
  pop: { every: 0.12, from: 110, high: [30, 50], gravity: 800, hops: [[1, 9], [0.22, 2], [0.05, 0]], scatter: 26, rest: 0.8 },
  fallSound: ['slide-whistle', 1, 1], tossSound: ['swing-2', 0.8, 0.8], thud: ['club-slam', 1.6, 0.3], coinSound: 'ui-toss',
};
// the sheet (tiles/normal/pit_rock.png), art px: how big a tile is, and how many of the far wall join up across and down. after
// those across come the same ending on the left, on the right, and ones a tile wide. under them, from row edges, is what goes on
// the ground round a pit, in quarters: a corner that sticks out, sides, top and bottom, a corner that pokes in. then those with
// grass on, for ground with this field, and the rock in a pit's own corners. worn: how much is off a corner that sticks out,
// a row at a time
const PIT_SHEET = { px: 16, across: 8, down: 2, edges: 2, grassy: 6, corners: 10, grass: 'grass_field.png', worn: [4, 2, 1, 1] };
// sun, lamp: how much of their light gets all through a pit, off its sides, however it's shaded (arrows and coins over one
// are lit by this too). deep: how far down a wall light shining
// right on it gets, px. lowest: lamps count as at least this high, or one on the floor would only catch the edge
const PIT_LIGHT = { sun: 0.6, lamp: 0.25, deep: 72, lowest: 12 };

const Pits = {
  // what's on its way back up: { map, item, x, y (where it went in), wait }
  owed: [],

  on(map) {
    if (!map.forFrame) return false;
    const kept = map.forFrame('pitsOn');
    if (!kept.has('any')) kept.set('any', map.tiles.some((name) => TILE_TYPES[name]?.pit));
    return kept.get('any');
  },

  // is there nothing under world x, y?
  over(map, x, y) {
    return Boolean(map.get(map.colAt(x), map.rowAt(y))?.pit);
  },

  // ---------- falling in ----------

  // every frame for everyone with their feet on the floor (Character.update()): remembers where it's safe to stand,
  // and drops them in if there's nothing under the middle of their feet
  check(who, map, dt) {
    if (!this.on(map)) return;
    const { x, y, w, h } = who.feetBox();
    if (!this.over(map, x + w / 2, y + h / 2)) {
      who.overPit = 0;
      if (who.air === 0 && [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].every(([cx, cy]) => this.standable(map, map.colAt(cx), map.rowAt(cy)))) who.stoodAt = { map, x: who.x, y: who.y };
      return;
    }
    if (who.air > 0) return;
    who.overPit += dt;
    if (who.camera && !who.pushedHard() && who.overPit < PIT.grace) return;
    this.drop(who, map);
  },

  standable(map, col, row) {
    const tile = map.footing(col, row);
    return Boolean(tile) && !map.isSolid(col, row) && tileHarm(tile) === 0 && !tile.slippery && !tile.pushDirection; // pathfinding.js
  },

  // stops someone at the edge: everyone walking but you, and you lunging. gives back how far they get of dx, dy
  keepOff(who, map, dx, dy) {
    if (!this.on(map)) return { dx, dy };
    const feet = who.feetBox();
    const [x, y] = [feet.x + feet.w / 2, feet.y + feet.h / 2];
    if (this.over(map, x, y)) return { dx, dy };
    if (this.over(map, x + dx, y)) dx = 0;
    if (this.over(map, x + dx, y + dy)) dy = 0;
    return { dx, dy };
  },

  // fall (who.fall, like going over a cliff): { pit: true, x, y (where from), by (over to clear of the edge), time, up (px,
  // less than 0 once it's below the edge), turned, way, out (coming back up: { x, y, to }, or null) }
  drop(who, map) {
    const spot = this.clearOf(map, who);
    const speed = who.pushVelocity.x + who.velocity.x;
    who.fall = { pit: true, map, x: who.x, y: who.y, by: { x: spot.x - who.x, y: spot.y - who.y }, time: 0, up: 0, turned: 0, way: speed < 0 ? -1 : 1, out: null };
    if (!who.flung) who.cry?.('launch'); // enemy.js
    who.swing = who.follow = who.roll = who.flung = null;
    who.loseCharge();
    who.velocity = { x: 0, y: 0 };
    who.pushVelocity = { x: 0, y: 0 };
    who.pushLocked = false;
    who.overPit = 0;
    who.rollSound(PIT.fallSound);
  },

  // where in the pit its body's clear of the edges, on the way it was going. world px
  clearOf(map, who) {
    const feet = who.feetBox();
    const [x, y] = [feet.x + feet.w / 2, feet.y + feet.h / 2];
    // how far the pit goes on from there, up to 2 tiles
    const run = (dx, dy) => {
      let px = 0;
      while (px < TILE * 2 && this.over(map, x + dx * (px + 2), y + dy * (px + 2))) px += 2;
      return px;
    };
    const fit = (at, low, high, room) => (high - low < room * 2 ? (low + high) / 2 : constrain(at, low + room, high - room));
    const go = (axis) => (who.velocity[axis] + who.pushVelocity[axis]) * PIT.carry;
    return {
      x: fit(who.x + go('x'), who.x - run(-1, 0), who.x + run(1, 0), who.w / 2),
      y: who.y - y + fit(y + go('y'), y - run(0, -1), y + run(0, 1), feet.h / 2 + 2),
    };
  },

  // moves someone falling (fallOn() in cliffs.js)
  fallOn(who, dt) {
    const fall = who.fall;
    fall.time += dt;
    if (fall.out) return this.comeUp(who, fall);
    const part = Math.min(1, fall.time / PIT.clear);
    who.x = fall.x + fall.by.x * part;
    who.y = fall.y + fall.by.y * part;
    fall.up = -(PIT.gravity * fall.time ** 2) / 2;
    fall.turned = fall.way * PIT.turns * fall.time;
    if (fall.up > -PIT.deep) return;
    fall.up = -PIT.deep;
    if (!who.camera && !who.settings.title) {
      who.health = 0;
      who.die();
      // one that fills its health up instead (ENEMY_DEATHS in enemies.js)
      if (who.dead) return;
    }
    if (fall.time < Math.sqrt((2 * PIT.deep) / PIT.gravity) + PIT.wait) return;
    const at = who.stoodAt?.map === fall.map ? who.stoodAt : null;
    const side = at ?? this.side(fall.map, who.x, who.y + feetBelowCentre(who.settings));
    const to = at ?? { x: side.x, y: side.y - feetBelowCentre(who.settings) };
    fall.out = { x: who.x, y: who.y, to };
    fall.time = 0;
    who.rollSound(PIT.tossSound);
  },

  // thrown back out, onto its back
  comeUp(who, fall) {
    const { x, y, to } = fall.out;
    const part = Math.min(1, fall.time / PIT.toss);
    who.x = lerp(x, to.x, part);
    who.y = lerp(y, to.y, part);
    fall.up = part < 1 ? lerp(-PIT.from, 0, part) + 4 * PIT.high * part * (1 - part) : 0;
    fall.turned = (to.x < x ? -1 : 1) * part;
    if (part < 1) return;
    who.fall = null;
    who.squash = COMBAT.squashTime;
    who.camera?.shake(CLIFF_FALL.shake * 2, CLIFF_FALL.shakeTime);
    who.rollDust(undefined, 'slam-dust');
    who.rollSound(PIT.thud);
    const damage = who.camera ? PIT.hurts : Math.round(who.maxHealth * PIT.hurtsBig);
    if (!who.inPreview) DamageNumbers.add(who, damage, Boolean(who.camera)); // weapons.js
    who.stagger = Math.max(who.stagger, CLIFF_FALL.stagger);
    who.hurt(damage);
    if (who.camera) who.safe = Math.max(who.safe, PIT.safe);
  },

  // ---------- coming back up ----------

  // item's gone in at x, y, so it's coming back. n: how many went in before it at once
  owe(map, item, x, y, n = 0) {
    this.owed.push({ map, item, x, y, wait: PIT.wait + n * PIT.pop.every });
  },

  update(dt) {
    this.owed = this.owed.filter((o) => {
      o.wait -= dt;
      if (o.wait > 0) return true;
      const side = this.side(o.map, o.x, o.y);
      const spot = Drops.clearest(o.map, DUBLOONS.gap, () => Drops.landing(o.map, side.x, side.y, Math.random() * Math.PI * 2, randomBetween(0, PIT.pop.scatter))); // inventory.js
      const safe = this.standable(o.map, o.map.colAt(spot.x), o.map.rowAt(spot.y)) ? spot : side;
      o.map.drops.push({ item: o.item, x: safe.x, y: safe.y, ready: true, from: { x: o.x, y: o.y }, flight: 0, high: randomBetween(...PIT.pop.high), rest: PIT.pop.rest });
      playSound(PIT.coinSound, { x: o.x, y: o.y, map: o.map }, null, { rate: randomBetween(0.9, 1.2) }); // sound.js
      return false;
    });
  },

  // each time something popping back up (high px over the edge) is in the air: { high, rise (seconds to the top), time, left }
  hops(high) {
    const { from, gravity, hops } = PIT.pop;
    return hops.map(([part, left], i) => {
      const fall = Math.sqrt((2 * high * part) / gravity);
      const rise = i ? fall : Math.sqrt((2 * (high + from)) / gravity);
      return { high: high * part, rise, time: rise + fall, left };
    });
  },
  popTime(high) {
    return this.hops(high).reduce((sum, { time }) => sum + time, 0);
  },

  // where one is, { x, y, height } (Drops.where() in inventory.js)
  popped({ x, y, from, flight, high }) {
    let t = flight * this.popTime(high);
    const far = Math.hypot(x - from.x, y - from.y);
    let along = 0;
    let height = 0;
    for (const hop of this.hops(high)) {
      const end = Math.max(along, 1 - hop.left / far);
      if (t < hop.time) {
        height = hop.high - (PIT.pop.gravity * (t - hop.rise) ** 2) / 2;
        along = lerp(along, end, t / hop.time);
        break;
      }
      t -= hop.time;
      along = end;
    }
    return { x: lerp(from.x, x, along), y: lerp(from.y, y, along), height };
  },

  // the middle of the nearest good ground to world x, y in a pit, on your side of it: with no pit between there and you
  side(map, x, y) {
    const you = typeof player !== 'undefined' && map === worldMap && !player.dead ? player : null;
    const stood = you?.fall && you.stoodAt?.map === map ? you.stoodAt : you;
    const near = stood && { x: stood.x, y: stood.y + feetBelowCentre(you.settings) };
    const across = (at) => {
      const far = Math.hypot(near.x - at.x, near.y - at.y);
      for (let px = 0; px < far; px += TILE / 2) if (this.over(map, lerp(at.x, near.x, px / far), lerp(at.y, near.y, px / far))) return true;
      return false;
    };
    for (let look = PIT.look; look <= PIT.look * 8; look *= 2) {
      let best = null;
      let least = Infinity;
      const [col0, row0] = [map.colAt(x), map.rowAt(y)];
      for (let row = row0 - look; row <= row0 + look; row++) {
        for (let col = col0 - look; col <= col0 + look; col++) {
          if (!this.standable(map, col, row) || map.get(col, row).liquid) continue;
          const at = { x: (col + 0.5) * TILE, y: (row + 0.5) * TILE };
          let far = Math.hypot(at.x - x, at.y - y);
          // the other side's only for when there's nowhere on yours
          if (far < least && near && across(at)) far += TILE * look * 2;
          if (far < least) [best, least] = [at, far];
        }
      }
      if (best) return best;
    }
    return { x, y };
  },

  // ---------- light ----------

  // what light has to go by, worked out once till a tile changes, world px boxes { x0, y0, x1, y1 }:
  //   holes  all that's over nothing, right up to the ground and its worn corners (leaving any of it lit as ground is a
  //          bright line round it)
  //   walls  the far walls you can see, y0 the edge they go down from
  shapes(map) {
    const kept = map.forFrame('pitShapes');
    if (kept.has('all')) return kept.get('all');
    const all = { holes: [], walls: [] };
    const pit = (col, row) => Boolean(map.get(col, row)?.pit);
    for (let row = map.top; row < map.top + map.rows; row++) {
      // runs of the same along the row: [the key, its box]
      const runs = (what, list) => {
        for (let col = map.left, end; col < map.left + map.cols; col = end) {
          const is = pit(col, row) ? what(col) : null;
          for (end = col + 1; end < map.left + map.cols && pit(end, row) && is && what(end)?.join() === is.join(); end++);
          if (is) list.push({ x0: col * TILE, x1: end * TILE, y0: is[0], y1: is[1] });
        }
      };
      runs(() => [row * TILE, (row + 1) * TILE], all.holes);
      runs((col) => {
        const up = map.get(col, row - 1);
        if (!up || up.pit || up.overWater) return null;
        return [row * TILE, (row + (pit(col, row + 1) ? PIT_SHEET.down : 1)) * TILE];
      }, all.walls);
      for (let col = map.left; col < map.left + map.cols; col++) if (this.hasEdge(map.get(col, row))) all.holes.push(...this.wornOff(pit, col, row));
    }
    kept.set('all', all);
    return all;
  },

  // what's worn off the corners of ground tile col, row (PIT_SHEET.worn), as world px boxes. pit(col, row): is that one a pit?
  wornOff(pit, col, row) {
    const { px, worn } = PIT_SHEET;
    const art = TILE / px;
    const boxes = [];
    for (let i = 0; i < 4; i++) {
      const [right, low] = [i % 2 === 1, i > 1];
      if (!pit(col + (right ? 1 : -1), row) || !pit(col, row + (low ? 1 : -1))) continue;
      for (let j = 0, end; j < worn.length; j = end) {
        for (end = j + 1; worn[end] === worn[j]; end++);
        const x0 = (col + (right ? 1 : 0)) * TILE - (right ? worn[j] * art : 0);
        const y0 = (row + (low ? 1 : 0)) * TILE + (low ? -end : j) * art;
        boxes.push({ x0, x1: x0 + worn[j] * art, y0, y1: y0 + (end - j) * art });
      }
    }
    return boxes;
  },

  // where the light on a far wall `down` px below its edge came in, level with the ground: { y, parts: [{ x0, x1 (along the
  // wall), from, to (along the ground) }] }, only the parts that came in over the pit and not through the ground.
  // at: wall x to ground x, { y, x, by } (x + by times it)
  // shortcut: only looks where it came in, so a thin strip of ground further in doesn't shade the wall
  comesIn(map, wall, { y, x, by }) {
    const parts = [];
    const row = map.rowAt(y);
    const [from, to] = [x + by * wall.x0, x + by * wall.x1];
    for (let col = map.colAt(from), end; col * TILE < to; col = end) {
      const open = Boolean(map.get(col, row)?.pit);
      for (end = col + 1; end * TILE < to && Boolean(map.get(end, row)?.pit) === open; end++);
      if (!open) continue;
      const [a, b] = [Math.max(from, col * TILE), Math.min(to, end * TILE)];
      if (b > a) parts.push({ x0: (a - x) / by, x1: (b - x) / by, from: a, to: b });
    }
    return { y, parts };
  },

  // puts the light that came in on the far walls, a light px row at a time. lit: what reaches the ground, shadows and
  // all, a canvas with world ox, oy at its top left, the same as ctx's. ray(wall, down): comesIn()'s `at`, with much (how
  // much of it gets there, 0 to 1)
  lightWalls(ctx, lit, map, walls, { ox, oy, cell }, ray) {
    const px = (v, o) => (v - o) / cell;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    ctx.imageSmoothingEnabled = false;
    for (const wall of walls) {
      for (let y = wall.y0; y < wall.y1; y += cell) {
        const down = y + cell / 2 - wall.y0;
        const at = ray(wall, down);
        const much = at.much * (1 - down / PIT_LIGHT.deep);
        if (much <= 0.01) continue;
        ctx.globalAlpha = much;
        const { parts } = this.comesIn(map, wall, at);
        for (const p of parts) ctx.drawImage(lit, px(p.from, ox), Math.floor(px(at.y, oy)), (p.to - p.from) / cell, 1, px(p.x0, ox), px(y, oy), (p.x1 - p.x0) / cell, 1);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  },

  // the holes and walls in or near a world box
  near(map, x0, y0, x1, y1) {
    const { holes, walls } = this.shapes(map);
    const inside = (b) => b.x0 < x1 && b.x1 > x0 && b.y0 < y1 && b.y1 > y0;
    return { holes: holes.filter(inside), walls: walls.filter(inside) };
  },

  // makes span (a world box, { left, right, top, bottom }) big enough for all the sun on the far walls in view comes in by
  spread(map, view, span, away) {
    if (away.y >= 0) return;
    for (const b of this.near(map, view.left, view.top, view.right, view.bottom).walls) {
      const down = b.y1 - b.y0;
      span.bottom = Math.max(span.bottom, b.y0 - away.y * down);
      span.left = Math.min(span.left, Math.max(view.left, b.x0) - Math.max(0, away.x) * down);
      span.right = Math.max(span.right, Math.min(view.right, b.x1) - Math.min(0, away.x) * down);
    }
  },

  // the sun on frame f's sun canvas, once its shadows are down: none lie on nothing, and the far wall only has what comes
  // in at the angle it's at, which for a sun behind it is none. away: how far along the ground a px of height's shadow goes
  // spare: a canvas to copy it to
  sunIn(f, sun, spare, colour, away) {
    if (!this.on(f.map)) return;
    const { holes, walls } = this.near(f.map, f.ox, f.oy, f.ox + f.cols * f.cell, f.oy + f.rows * f.cell);
    if (!holes.length) return;
    // people aren't in the light map on the lowest level, so what's behind them can't be darker than the ground
    const { people } = Graphics.now;
    const facing = Math.min(1, -away.y / (Math.hypot(away.x, away.y) || 1) / LIGHTING.frontFade);
    const shines = people && facing > 0 && walls.length > 0;
    if (shines) this.copy(sun, spare, f.cols, f.rows);
    const c = sun.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
    const box = (b) => [(b.x0 - f.ox) / f.cell, (b.y0 - f.oy) / f.cell, (b.x1 - b.x0) / f.cell, (b.y1 - b.y0) / f.cell];
    for (const b of holes) c.clearRect(...box(b));
    c.globalAlpha = people ? PIT_LIGHT.sun : 1;
    c.fillStyle = colour;
    for (const b of holes) c.fillRect(...box(b));
    c.globalAlpha = 1;
    if (shines) this.lightWalls(c, spare.canvas, f.map, walls, f, (wall, down) => ({ x: -away.x * down, by: 1, y: wall.y0 - away.y * down, much: facing * (1 - PIT_LIGHT.sun) }));
  },

  // the same for lamps with shadows, each on its own square of `one` (drawOwnBatch() in lightlamps.js). spare and flat:
  // canvases to use, into(ctx, s): keeps ctx to a square, in world px
  lampsIn(map, squares, one, spare, flat, w, h, cell, into) {
    if (!this.on(map) || !Graphics.now.people) return;
    const found = squares.map((s) => ({ s, ...this.near(map, s.x0, s.y0, s.x0 + s.size * cell, s.y0 + s.size * cell) })).filter((n) => n.holes.length);
    if (!found.length) return;
    this.copy(one, spare, w, h);
    fitCanvas(flat, w, h);
    flat.ctx.setTransform(1, 0, 0, 1, 0, 0);
    flat.ctx.globalAlpha = 1;
    flat.ctx.globalCompositeOperation = 'source-over';
    flat.ctx.clearRect(0, 0, w, h);
    const c = one.ctx;
    for (const { s, holes, walls } of found) {
      const { l } = s;
      // a beam's all where it's pointed
      const loose = l.cone === null && !l.pool && PIT_LIGHT.lamp > 0;
      if (loose) {
        into(flat.ctx, s);
        Lighting.drawLight(flat.ctx, l, true);
        flat.ctx.restore();
      }
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = 'source-over';
      for (const b of holes) {
        const x = Math.max(b.x0, s.x0);
        const y = Math.max(b.y0, s.y0);
        const box = [s.sx + (x - s.x0) / cell, s.sy + (y - s.y0) / cell, (Math.min(b.x1, s.x0 + s.size * cell) - x) / cell, (Math.min(b.y1, s.y0 + s.size * cell) - y) / cell];
        c.globalAlpha = 1;
        c.clearRect(...box);
        c.globalAlpha = PIT_LIGHT.lamp;
        if (loose) c.drawImage(flat.canvas, ...box, ...box);
      }
      const high = Math.max(l.z, PIT_LIGHT.lowest);
      const kept = walls.map((b) => ({ ...b, x0: Math.max(b.x0, s.x0), x1: Math.min(b.x1, s.x0 + s.size * cell), y1: Math.min(b.y1, s.y0 + s.size * cell) })).filter((b) => b.y0 >= s.y0);
      this.lightWalls(c, spare.canvas, map, kept, { ox: s.x0 - s.sx * cell, oy: s.y0 - s.sy * cell, cell }, (wall, down) => {
        // on a line from the lamp, over the edge and down. it's spread thinner by the time it's there
        const part = high / (high + down);
        return { x: l.x * (1 - part), by: part, y: lerp(l.y, wall.y0, part), much: part ** 2 * constrain((l.y - wall.y0) / TILE, 0, 1) };
      });
    }
  },

  copy(from, to, w, h) {
    fitCanvas(to, w, h);
    to.ctx.setTransform(1, 0, 0, 1, 0, 0);
    to.ctx.globalAlpha = 1;
    to.ctx.globalCompositeOperation = 'copy';
    to.ctx.drawImage(from.canvas, 0, 0, w, h, 0, 0, w, h);
    to.ctx.globalCompositeOperation = 'source-over';
  },

  // ---------- drawing ----------

  // the pits in a box of tiles and the edge of the ground round them, with x(half) and y(half) where half tile edges land,
  // over the ground (drawTiles() in tilemap.js). a bridge has no wall under it
  draw(map, firstCol, lastCol, firstRow, lastRow, x, y) {
    if (map.forFrame && !this.on(map)) return;
    for (let row = firstRow; row <= lastRow; row++) {
      for (let col = firstCol; col <= lastCol; col++) {
        const type = map.get(col, row);
        if (type?.pit) this.drawHole(map, type, col, row, x, y);
        else if (this.hasEdge(type)) this.drawEdge(map, type, col, row, x, y);
      }
    }
  },

  // does the rock show where a pit meets a tile of this type?
  ground(type) {
    return Boolean(type) && !type.pit && !type.overWater;
  },

  // and does this ground end in a rim of rock there? not a wall or a cliff, they've their own
  hasEdge(type) {
    return this.ground(type) && !type.solid && !type.cliff;
  },

  // part of the sheet (tile sx, sy of it) on tile col, row: all of it, or quarter i (0 to 3, up left first)
  put(img, sx, sy, col, row, x, y, i = null) {
    const { px } = PIT_SHEET;
    const [across, down, wide] = i === null ? [0, 0, 2] : [i % 2, i >> 1, 1];
    const left = x(2 * col + across);
    const top = y(2 * row + down);
    const size = (px / 2) * wide;
    image(img, left, top, x(2 * col + across + wide) - left, y(2 * row + down + wide) - top, sx * px + (across * px) / 2, sy * px + (down * px) / 2, size, size);
  },

  drawHole(map, type, col, row, x, y) {
    const { across, corners } = PIT_SHEET;
    const left = x(2 * col);
    const top = y(2 * row);
    fill(type.fill);
    rect(left, top, x(2 * col + 2) - left, y(2 * row + 2) - top);
    const img = type.pitImg;
    if (!img) return;
    const wall = this.wallAt(map, col, row);
    if (wall) this.put(img, ...wall, col, row, x, y);
    const nth = ((col % across) + across) % across;
    const rock = (c, r) => this.ground(map.get(c, r));
    for (let i = 0; i < 4; i++) if (rock(col + (i % 2 ? 1 : -1), row) && rock(col, row + (i > 1 ? 1 : -1))) this.put(img, nth, corners, col, row, x, y, i);
  },

  // the tile of the sheet with the far wall at tile col, row, [x, y], or null if it's too far down to see or there isn't one
  wallAt(map, col, row) {
    const { across, down } = PIT_SHEET;
    let under = 0;
    while (under < down && map.get(col, row - 1 - under)?.pit) under++;
    const edge = row - 1 - under;
    if (under === down || !this.ground(map.get(col, edge))) return null;
    // which sides the ground it goes down from ends on
    const ends = (map.get(col - 1, edge)?.pit ? 1 : 0) + (map.get(col + 1, edge)?.pit ? 2 : 0);
    return [ends * across + (ends === 3 ? tileHash(col, edge) : ((col % across) + across)) % across, under];
  },

  // the rim of rock the ground ends in, and its worn corners, on the ground tile beside a pit
  drawEdge(map, type, col, row, x, y) {
    const pit = (c, r) => (map.get(c, r)?.pit ? map.get(c, r) : null);
    const { across, edges, grassy, grass } = PIT_SHEET;
    for (let i = 0; i < 4; i++) {
      const [c, r] = [col + (i % 2 ? 1 : -1), row + (i > 1 ? 1 : -1)];
      const side = pit(c, row);
      const end = pit(col, r);
      const hole = side ?? end ?? pit(c, r);
      if (!hole?.pitImg) continue;
      const kind = side && end ? 0 : side ? 1 : end ? 2 : 3;
      this.put(hole.pitImg, tileHash(col, row) % across, (type.field === grass ? grassy : edges) + kind, col, row, x, y, i);
      // the far wall shows past a worn corner at the back
      const wall = kind === 0 && i < 2 && this.wallAt(map, col, row);
      if (wall) this.behindCorner(hole.pitImg, wall, col, row, x, y, i);
    }
  },

  behindCorner(img, [sx, sy], col, row, x, y, i) {
    const { px, worn } = PIT_SHEET;
    const [x0, y0] = [x(2 * col), y(2 * row)];
    const [w, h] = [(x(2 * col + 2) - x0) / px, (y(2 * row + 2) - y0) / px];
    worn.forEach((n, j) => {
      const from = i ? px - n : 0;
      image(img, x0 + from * w, y0 + j * h, n * w, h, sx * px + from, sy * px + j, n, 1);
    });
  },

  // draws something in a pit, `down` px below its edge with its foot over world x, y, hidden by the edge in front of it
  // and darker the further down it is. r: how far from there it reaches, px
  drawIn(map, x, y, down, r, draw) {
    if (down >= PIT.dark) return;
    const ctx = drawingContext;
    push();
    ctx.save();
    ctx.beginPath();
    // what's still above the edge isn't hidden by anything
    ctx.rect(x - r, y - r * 2, r * 2, r * 2);
    for (let row = map.rowAt(y); row <= map.rowAt(y + down); row++) {
      for (let col = map.colAt(x - r); col <= map.colAt(x + r); col++) {
        if (map.get(col, row)?.pit) ctx.rect(col * TILE, row * TILE, TILE, TILE);
      }
    }
    ctx.clip();
    ctx.globalAlpha *= 1 - (down / PIT.dark) ** 1.5;
    draw();
    ctx.restore();
    pop();
  },
};
