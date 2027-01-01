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
  fallSound: ['swing', 0.55, 0.8], tossSound: ['swing-2', 0.8, 0.8], thud: ['club-slam', 1.6, 0.3], coinSound: 'ui-toss',
};
// the sheet (tiles/normal/pit_rock.png), art px: how big a tile is, how many of the far wall join up across and down, then
// the left and right edges
const PIT_SHEET = { px: 16, across: 8, down: 2 };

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

  // ---------- drawing ----------

  // the pits in a box of tiles, with x(half) and y(half) where half tile edges land, over the normal tiles (paintTiles()
  // in tilemap.js). a bridge has no wall under it
  draw(map, firstCol, lastCol, firstRow, lastRow, x, y) {
    const { px, across, down } = PIT_SHEET;
    for (let row = firstRow; row <= lastRow; row++) {
      for (let col = firstCol; col <= lastCol; col++) {
        const type = map.get(col, row);
        if (!type?.pit) continue;
        const left = x(2 * col);
        const top = y(2 * row);
        const w = x(2 * col + 2) - left;
        const h = y(2 * row + 2) - top;
        fill(type.fill);
        rect(left, top, w, h);
        const img = type.pitImg;
        if (!img) continue;
        const rock = (c, r) => {
          const other = map.get(c, r);
          return other && !other.pit && !other.overWater;
        };
        const put = (sx, sy) => image(img, left, top, w, h, sx * px, sy * px, px, px);
        let under = 0;
        while (under < down && map.get(col, row - 1 - under)?.pit) under++;
        if (under < down && rock(col, row - 1 - under)) put(((col % across) + across) % across, under);
        const turn = ((row % down) + down) % down;
        if (rock(col - 1, row)) put(across, turn);
        if (rock(col + 1, row)) put(across + 1, turn);
      }
    }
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
