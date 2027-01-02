// lights in the hand: a flashlight, torch or lantern (an item with heldLight, items.js) held out where its light
// comes from, rather than it shining out of whoever's got it. poses.js puts their paw on it, the way it does
// for guns, and LIGHT_SOURCES.held (lightkinds.js) shines from its lamp:
//   flashlight  points where they aim, so they face that way too (Character.turn()), like with a gun
//   torch       held up beside their head, elbow down (POSE.raised in poses.js), or out in front side on, with a real
//               little fire on it (FireField in fire.js) that streams back as they move
//   lantern     hangs off their paw and swings: thrown back as they set off, forward as they stop, and a
//               bit with every step. its light swings with it
//
// a new one is a HELD_LIGHTS line, and "heldLight": its name in the item's file. only for show

// rows are its picture, a letter a px in its colours ('.' for none), with the px at grip ([col, row]) in their paw
// and its light coming from lamp. one that aims or burns is drawn pointing right, and one that hangs hanging down
const HELD_LIGHTS = {
  flashlight: {
    aims: true,
    rows: [
      '........hhhl',
      'kwwwwrwwwwwl',
      'kssssssssssl',
      '........dddl',
    ],
    colours: { h: '#f8fafc', w: '#d9dee6', s: '#98a2b1', d: '#6d7686', k: '#3e4452', r: '#ff4b3e', l: '#ffe48a' },
    grip: [2, 1],
    lamp: [12, 1.5],
  },
  torch: {
    // a fire particle effect (fire.js), how many art px wide it burns (even, like its head), how far down
    // its head from the lamp it starts, and how hot
    fire: 'campfire-fire',
    wide: 6,
    deep: 1,
    heat: 0.6,
    rows: [
      '..............gG',
      'bbBbbbBbbbBbbBgG',
      'BBBBBBBBBBBBBBgG',
      '..............GG',
    ],
    colours: { b: '#a5673a', B: '#70452a', g: '#cdb787', G: '#a08a5c' },
    grip: [5, 1],
    lamp: [16, 1.5],
  },
  lantern: {
    hangs: true,
    rows: [
      '..kkk..',
      '.k...k.',
      '..bbb..',
      'cbbbbbB',
      '.byyyB.',
      '.bywyB.',
      '.bywyB.',
      '.byyyB.',
      'cBBBBBB',
      '.ddddd.',
    ],
    colours: { k: '#4a4f5c', c: '#f0d08a', b: '#b98a4c', B: '#8a6430', y: '#ffd86a', w: '#fff6cf', d: '#5a3d1f' },
    grip: [3, -1],
    lamp: [3, 6],
  },
};

const HELD_LIGHT = {
  // where the paw holds a torch or lantern, art px from their middle (down is +), out to their main paw's side
  // facing you or away, and in front side on
  front: { torch: [13, -2], lantern: [11, -2] },
  side: { torch: [9, 2], lantern: [10, -2] },
  // degrees a torch leans out from straight up, facing you or away, and forward side on
  lean: 8,
  leanSide: 45,
  // how far in front of their feet a light held facing you (or behind, facing away) is over the floor, px
  ahead: 8,
  // seconds its light takes to come most of the way round to a new spot, so everything's shadow swings round when they
  // turn instead of jumping. its glow stays on the lamp
  glide: 0.12,
  // seconds it takes to bring it up from their side, and to tuck it in against them as they roll
  raise: 0.2,
  // and for its light to go once it's put away
  fade: 0.35,
  tuck: 0.08,
  // the lantern: swings a second, how quickly it stops, radians a second it's thrown for each px/s they speed up,
  // radians it trails behind for each px/s they're going, how hard each step rocks it, and the furthest it swings
  swings: 1.5,
  settle: 2.4,
  throw: 0.02,
  trail: 0.0011,
  step: 12,
  most: 0.75,
  // how much of the way they move its flame's left behind each step of the fire, like FIRE.trail
  stream: 0.1,
};

const HeldLights = {
  // what c's holding up now, or null: { look, x, y (its grip, whole art px from their middle), angle (a pointing one's),
  // lamp: { x, y } (where its lamp is, world px from their middle), shine: { x, y } (where its light comes from: that,
  // or their middle with it tucked in for a roll), tucked (how far in it is, 0 to 1), down (where it's over the floor, px from their feet, not a pointing one's: beamStart()),
  // out (how far up it's been brought, 0 to 1), behind (drawn before their body), aside (held out past their
  // side with their back to you) }
  at(c) {
    const type = c.dead ? null : c.heldItem();
    const look = HELD_LIGHTS[type?.heldLight];
    if (!look) return null;
    const s = this.state(c, type);
    const out = easeOut(Math.min(1, (millis() / 1000 - s.since) / HELD_LIGHT.raise)); // swings.js
    // up and down a bit with the body as they walk
    const bob = c.walking && artFrame({ ...c.settings.walkImage, loop: true }, c.walkedFor()) % 2 ? 1 : 0; // art.js
    const lift = (1 - out) * 4;
    const { tucked } = s;
    const shineAt = (lamp) => ({ x: lamp.x * (1 - tucked), y: lamp.y * (1 - tucked) });
    const [along, across] = [look.lamp[0] - look.grip[0], look.lamp[1] - look.grip[1]];
    if (look.aims) {
      const angle = c.aimAngle;
      const long = along * ART_SCALE;
      const hold = clearFloor(c, gunOut(angle) + long, 1, [angle])[0] - long; // swings.js, guns.js
      const x = Math.round((Math.cos(angle) * hold) / ART_SCALE);
      const y = Math.round((Math.sin(angle) * hold) / ART_SCALE + lift) - bob;
      const reach = hold + long;
      const lamp = { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach };
      return { look, name: type.heldLight, x, y, angle, lamp, shine: shineAt(lamp), tucked, out, behind: Math.sin(angle) < -0.4, aside: false };
    }
    const { facing } = c;
    const away = facing.x === 0 && facing.y < 0;
    // their main paw's on the left of the screen facing you
    const way = facing.x || (away ? 1 : -1);
    const [gx, gy] = HELD_LIGHT[facing.x ? 'side' : 'front'][type.heldLight];
    const x = Math.round(gx * way * (0.6 + 0.4 * out));
    const y = Math.round(gy + lift) - bob;
    const down = facing.x ? 0 : Math.sign(facing.y) * HELD_LIGHT.ahead;
    let angle = 0;
    let lamp;
    if (look.hangs) lamp = { x: x + Math.tan(s.angle) * across, y: y + across };
    else {
      angle = -Math.PI / 2 + radians(facing.x ? HELD_LIGHT.leanSide : HELD_LIGHT.lean) * way;
      // from the middle of the px in their paw, flipped over like its picture (gunSprite() in guns.js)
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      const side = cos < 0 ? -across : across;
      lamp = { x: x + 0.5 + cos * along - sin * side, y: y + 0.5 + sin * along + cos * side };
    }
    lamp = { x: lamp.x * ART_SCALE, y: lamp.y * ART_SCALE };
    return { look, name: type.heldLight, x, y, angle, sway: s.angle, lamp, shine: shineAt(lamp), tucked, down: down * (1 - tucked), out, behind: away, aside: away };
  },

  // where the beam of c's pointing light starts, px from the middle of their feet (world y feet): at its lens
  // (shine, from at()) as you see it, not on the floor under it, which had it come out beside it aimed diagonally.
  // with that somewhere it can't be (shut(x, y), world px: in a wall or a solid thing), it's the nearest spot that isn't, back along the beam or lower: always back
  // first, and with it a px into something it jumped all the way back to their chest
  beamStart(c, lamp, feet, shut) {
    const reach = Math.hypot(lamp.x, lamp.y);
    const top = c.y + c.sunkBy(c.h) - feet;
    let best = { x: 0, y: 0 };
    let least = Infinity;
    for (let y = top; y < 0 && y - top < least; y += 0.5) {
      for (let back = 0; back <= reach && Math.hypot(back, y - top) < least; back += 0.5) {
        const k = reach ? 1 - back / reach : 0;
        const at = { x: lamp.x * k, y: y + lamp.y * k };
        if (shut(c.x + at.x, feet + at.y)) continue;
        best = at;
        least = Math.hypot(back, y - top);
      }
    }
    return best;
  },

  // where on the ground c's light is lighting from, px from the middle of their feet: x, y, a moment behind (HELD_LIGHT.glide)
  glide(c, x, y) {
    const s = c.lightOut;
    const now = Lighting.time;
    s.from ??= { x, y, t: now };
    const k = 1 - Math.exp(-Math.max(0, now - s.from.t) / HELD_LIGHT.glide);
    s.from = { x: s.from.x + (x - s.from.x) * k, y: s.from.y + (y - s.from.y) * k, t: now };
    return s.from;
  },

  // the light of one c's just put away, going out: { l, x, y (from c), left (1 to 0) }, or none
  fading(c) {
    const gone = c.lightGone;
    return gone ? [{ ...gone.l, x: c.x + gone.x, y: c.y + gone.y, rgb: gone.l.rgb.map((v) => v * gone.left), glow: 0 }] : [];
  },

  // does c have to face the way its light points?
  aims: (c) => Boolean(HELD_LIGHTS[c.heldItem()?.heldLight]?.aims),

  // what's kept about c's light while it's out: when it was (seconds), how far its lantern's swung (radians, + to
  // the right) and how fast that's changing, how far it's tucked in (0 to 1), and its torch's fire. a new one when it swaps what it's holding
  state(c, type) {
    if (c.lightOut?.type !== type) c.lightOut = { type, since: millis() / 1000, angle: 0, spin: 0, tucked: 0, was: c.velocity.x, field: null, drift: 0 };
    return c.lightOut;
  },

  // every frame the game runs (sketch.js): the lanterns swing, and they're tucked in for a roll and brought back out
  update(dt) {
    for (const c of [player, ...enemies, ...npcs]) {
      const type = c.dead ? null : c.heldItem();
      if (!HELD_LIGHTS[type?.heldLight]) {
        if (c.lightOut?.shone) c.lightGone = { ...c.lightOut.shone, left: 1 };
        else if (c.lightGone && (c.lightGone.left -= dt / HELD_LIGHT.fade) <= 0) c.lightGone = null;
        c.lightOut = null;
        continue;
      }
      c.lightGone = null;
      const s = this.state(c, type);
      s.tucked = c.rolling() ? Math.min(1, s.tucked + dt / HELD_LIGHT.tuck) : Math.max(0, s.tucked - dt / HELD_LIGHT.raise);
      if (HELD_LIGHTS[type.heldLight].hangs) this.swing(s, c, dt);
    }
  },

  // a frame of a lantern swinging from c's paw: a pendulum, thrown about by how the paw moves
  swing(s, c, dt) {
    const w = HELD_LIGHT.swings * Math.PI * 2;
    const vx = c.velocity.x;
    s.spin -= (vx - s.was) * HELD_LIGHT.throw;
    s.was = vx;
    // two steps to a walk's four frames
    if (c.walking) s.spin += Math.cos((c.walkedFor() * c.settings.walkImage.fps * Math.PI) / 2) * HELD_LIGHT.step * dt;
    s.spin += (-w * w * (s.angle + vx * HELD_LIGHT.trail) - HELD_LIGHT.settle * s.spin) * dt;
    s.angle += s.spin * dt;
    if (Math.abs(s.angle) > HELD_LIGHT.most) {
      s.angle = Math.sign(s.angle) * HELD_LIGHT.most;
      s.spin *= -0.2;
    }
    // hung still, it's really still
    if (!c.walking && Math.abs(s.angle) < 0.01 && Math.abs(s.spin) < 0.05) s.angle = s.spin = 0;
  },

  // ---------- the torch's fire ----------

  // a step of the fire on c's torch (Fires.stepMap()): a little sheet of its own that goes where they go, like a
  // burning person's (stepPerson() in fire.js), so its flames stream back instead of leaving a trail. it's kept
  // from the px in their paw (fireAt()), so it's always on the torch's own px and bobs with it
  stepFire(c) {
    const at = this.at(c);
    const e = PARTICLE_EFFECTS[at?.look.fire]; // particles.js
    if (!e) return;
    const s = c.lightOut;
    const field = (s.field ??= new FireField());
    const dx = c.x - (s.wasX ?? c.x);
    s.wasX = c.x;
    // turning round, it's in their other paw, and none's left burning where it was
    if (Math.abs(at.lamp.x - (s.lampX ?? at.lamp.x)) > TILE / 4) field.clear();
    s.lampX = at.lamp.x;
    if (Math.abs(dx) < TILE * 2) s.drift -= (dx * HELD_LIGHT.stream) / ART_SCALE;
    const shift = Math.trunc(s.drift);
    s.drift -= shift;
    field.shift(shift);
    field.step();
    // rolling, it's tucked away with the torch, and it flares up again after
    if (c.rolling()) return field.clear();
    // its torch is in pieces, so what's left burns out
    if (Teleport.left(c) < 0.9 || MagicDoor.left(c) < 0.9) return; // teleport.js, magicdoor.js
    const { look, angle } = at;
    const x = at.lamp.x - (at.x + Math.cos(angle) * look.deep) * ART_SCALE;
    const y = at.lamp.y - (at.y + Math.sin(angle) * look.deep) * ART_SCALE;
    // it stands on the floor under it, a px in front so bobbing never puts it behind them
    const floor = c.y + c.h / 2 - this.fireAt(c, at).y * ART_SCALE + ART_SCALE;
    // its bottom row's as wide as its head, and it swells out over that
    for (const up of [0, 1]) field.feed(x, y - up * ART_SCALE, look.wide - 2 + up * 2, look.heat * at.out, Fires.numberOf(e), floor, false);
  },

  // the sheets of fire on people's torches, for Fires.people() to draw
  fireOf: (c) => (c.dead ? null : c.lightOut?.field ?? null),

  // where that sheet is (art px): the px in their paw, right where draw() puts it
  fireAt(c, at = this.at(c)) {
    return { x: Math.round(c.x) / ART_SCALE + (at?.x ?? 0), y: (Math.round(c.y) + c.sunkBy(c.h)) / ART_SCALE + (at?.y ?? 0) };
  },

  // ---------- drawing ----------

  // c's light (at()) in its hand, world positions
  draw(c, { look, name, x, y, angle, sway }) {
    push();
    // on the same px as their picture, like a gun (drawGun() in guns.js)
    translate(Math.round(c.x), Math.round(c.y));
    if (look.hangs) drawGunSprite(this.hanging(look, sway), x, y);
    else drawGunSprite(gunSprite(name, angle, Math.cos(angle) < 0), x, y);
    pop();
  },

  // a hanging one's picture swung over: each row slid along by how far down it is, so every px stays whole. made
  // once each, like gunSprite()'s
  hung: new Map(),
  hanging(look, angle) {
    const { rows, colours, grip } = look;
    const reach = rows.length;
    const over = Math.round(Math.tan(angle) * reach);
    const key = `${rows} ${over}`;
    let sprite = this.hung.get(key);
    if (sprite) return sprite;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = (reach + rows[0].length) * 2 + 1;
    const middle = reach + rows[0].length;
    const ctx = canvas.getContext('2d');
    rows.forEach((row, r) => [...row].forEach((letter, col) => {
      if (letter === '.') return;
      ctx.fillStyle = colours[letter];
      ctx.fillRect(middle + col - grip[0] + Math.round((over * (r - grip[1])) / reach), middle + r - grip[1], 1, 1);
    }));
    this.hung.set(key, sprite = { canvas, reach: middle });
    return sprite;
  },
};
