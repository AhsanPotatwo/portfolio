// lily pads: objects (objects.js) with "pads", each pad floating on its own rather than being part of a picture.
// its stem holds it loosely to where it grew, and the water carries it: shoved aside by whoever wades through
// (and what they push ahead of them shoves the next one), rocking as their wake goes under, knocked about by
// swings, ducks and whatever lands in the water, then drifting slowly home. one with nowhere to go is trodden under
// and bobs back up behind them. a swing takes a flower's petals off, and it grows back
//
// drawn a picture px at a time like plants, sorted in by where they float, so one in front of you is over the part
// of you that's under water. the object's image is only its picture in the editor's lists and boxes, so draw it
// laid out the same. only for show
//
// "pads" is a list of them: x, y (art px from the middle of the object's bottom edge), r (art px across its middle,
// halved), turn (degrees its notch points, 0 right, 90 down the screen) and flower (true for one on it). one with a
// kind (PADS.kinds) is that floating there instead of a pad: petals, a whole flower, a little lamp that's lit at night

const PADS = {
  colours: { edge: '#3d8f45', top: '#5fae49', shine: '#93cc58', under: '#1f5f4a', wet: '#3f8f58', sunk: '#2f7f74' },
  flower: {
    rows: ['..l.p..', '.plplp.', 'pllyllp', '.pyyyp.', '..ppp..'],
    colours: { p: '#e58fb0', l: '#ffd9e4', y: '#f7c843' },
    // seconds till it's back
    regrow: 25,
  },
  // what else floats: rows are its pictures (which one's by where it is), light the one it has at night (lights/)
  kinds: {
    petals: {
      rows: [
        ['.ab......', 'abb...a..', '.....abb.', '..ab..b..', '..bb.....'],
        ['.....ab..', '.ab..bb..', 'abb......', '......ab.', '...a..bb.'],
        ['...abb...', '...bb...a', 'a......ab', 'ab...a...', '....bb...'],
      ],
      colours: { a: '#fbaed0', b: '#d9574f' },
    },
    'marigold-petals': {
      rows: [
        ['.ab......', '.bb...a..', '......bb.', '..ab.....', '...b.....'],
        ['.....ab..', '.a...b...', '.bb......', '......ab.', '......bb.'],
      ],
      colours: { a: '#ffe49a', b: '#f09e2c' },
    },
    'white-petals': {
      rows: [
        ['.aa......', 'abb..aa..', '.....ab..', '..a......', '.ab......'],
        ['....aa...', '.a..ab...', 'ab.......', '.....aa..', '......b..'],
      ],
      colours: { a: '#fffaf1', b: '#e4dbd9' },
    },
    marigold: { rows: [['.aba.', 'abcba', 'bcdcb', 'eccce', '.eee.']], colours: { a: '#ffe49a', b: '#fac555', c: '#f09e2c', d: '#d3741f', e: '#9c4a22' } },
    rose: { rows: [['.aab.', 'abcab', 'acdcb', 'ebabe', '.eee.']], colours: { a: '#ef8a72', b: '#d9574f', c: '#b8323f', d: '#8c2038', e: '#5c1630' } },
    lotus: {
      rows: [['......b......', '..b..bcb..b..', '.bcb.bcb.bcb.', '.bccbcccbccb.', 'bbcbbcccbbcbb', 'bccbcbybcbccb', '.bccbyyybccb.', '..abccccccba.', '...aaabbaaa..']],
      colours: { a: '#a8215f', b: '#ef6dab', c: '#fddde8', y: '#fac555' },
    },
    // the white water lily bengal's ponds are full of
    shapla: {
      rows: [['.....c.....', '..c.cbc.c..', '.cbccbccbc.', '..cbcbcbc..', 'ccbcbybcbcc', '.bccyyyccb.', '..abcccba..', '...aabaa...']],
      colours: { a: '#a096b0', b: '#e4dbd9', c: '#fffaf1', y: '#fac555' },
    },
    // a clay lamp on a leaf, with a petal or two
    diya: {
      rows: [['....n....', '...nNn...', '....N....', '..cbbbc..', '.gcaaacg.', 'gGccccccg', '.gGGrGgg.', '...ggg...']],
      colours: { n: '#f09e2c', N: '#fff0bd', a: '#d3741f', b: '#c97e52', c: '#8a4a34', g: '#2a583f', G: '#69a148', r: '#d63a86' },
      light: 'diya',
    },
  },
  // how tall they look next to how wide, lying on the water
  flat: 0.56,
  // ways a pad's drawn turned, and half of how wide its notch is, radians
  turns: 24,
  notch: 0.34,
  // the stem: how hard it pulls for each px past its slack, the slack, and the furthest it lets one go (art px)
  pull: 1.1,
  slack: 1,
  most: 30,
  // how quickly the water stops one moving, turning and rocking, a second
  drag: 1.7,
  turnDrag: 1.1,
  still: 1.3,
  // people: how far past their ring they push the water (art px), how much of their speed it picks up, and how
  // hard it's parted to the sides of them
  ahead: 16,
  carry: 4.5,
  part: 1.1,
  // how far off a wader rocks them (art px), the most they rock (px up and down), and rocks a second
  rocks: 46,
  rock: 1.7,
  rockSpeed: 1.1,
  // how close two pads can get, as a part of both their sizes
  touch: 0.86,
  // a swing: art px a second it sends one off, from its reach and this much past it. something landing: the same,
  // and how far round it's felt
  swing: 60,
  breath: 1.3,
  land: 26,
  landNear: 18,
  // a gust (Plants.windAt()) blows them along, art px a second each second
  wind: 3,
  // seconds between rings off one being shoved
  ringEvery: 0.45,
};

const LilyPads = {
  // the map's colours have changed (MapColours.wear()), so they're drawn again in them
  forgetColours() {
    padPictures.clear();
    kindPictures.clear();
    padFlowerPicture = null;
  },

  clock: 0,
  // each object's pads (bed()), and the ones on or near the screen this frame, in one list
  beds: new WeakMap(),
  shown: [],
  wasEditing: false,

  // every frame the game runs, the editor too (sketch.js), after everyone's moved
  update(dt, map, view) {
    this.clock += dt;
    // the editor shows them where they grow
    if (Editor.active !== this.wasEditing) this.beds = new WeakMap();
    this.wasEditing = Editor.active;
    this.shown = map.builtObjects().flatMap((obj) => {
      const x = obj.col * TILE;
      const y = obj.row * TILE;
      return !OBJECT_TYPES[obj.type].pads || x > view.right + TILE * 2 || x < view.left - TILE * 3 || y > view.bottom + TILE * 2 || y < view.top - TILE * 3 ? [] : this.bed(obj);
    });
    if (Editor.active || !this.shown.length) return;
    const ducks = typeof Ducks === 'undefined' ? [] : Ducks.wading(); // ducks.js
    const people = [...waders([player, ...enemies, ...npcs]), ...ducks].map((w) => ({ x: w.x / ART_SCALE, y: w.y / ART_SCALE / PADS.flat, vx: w.vx / ART_SCALE, vy: w.vy / ART_SCALE / PADS.flat, r: w.r / ART_SCALE })); // surface.js
    const wind = Plants.windOn(map) * PADS.wind; // plants.js
    for (const p of this.shown) this.move(p, dt, map, people, wind);
    this.apart(map);
    for (const c of [player, ...enemies, ...npcs]) if (c.swing) this.swung(c);
  },

  // an object's pads, made the first time: everything about the water is measured on the floor, in art px, with y
  // stretched by PADS.flat so a round pad's round: { hx, hy (where it grew), x, y, vx, vy, r, turn and spin
  // (radians), rock (how far it's going up and down, px), under (how far it's been trodden under, 0 to 1), flower }
  bed(obj) {
    const type = OBJECT_TYPES[obj.type];
    let bed = this.beds.get(obj);
    if (!bed || bed.type !== type || bed.col !== obj.col || bed.row !== obj.row) {
      const x = ((obj.col + type.width / 2) * TILE) / ART_SCALE;
      const y = ((obj.row + type.height) * TILE) / ART_SCALE;
      const pads = type.pads.map((p, i) => {
        const hx = x + p.x;
        const hy = (y + p.y) / PADS.flat;
        // each object's turned its own way, so a pond of them isn't a pattern
        const turn = radians(p.turn ?? 0) + (surfaceHash(obj.col, obj.row, 500 + i) - 0.5) * 2.4; // surface.js
        return { hx, hy, x: hx, y: hy, vx: 0, vy: 0, r: p.r, turn, home: turn, spin: 0, rock: 0, phase: (hx + hy) * 0.4, under: 0, flower: Boolean(p.flower), kind: PADS.kinds[p.kind] ? p.kind : null, bare: 0, hushed: 0, swing: null };
      });
      this.beds.set(obj, bed = { type, col: obj.col, row: obj.row, pads });
    }
    return bed.pads;
  },

  // ---------- what moves them ----------

  // a frame of one pad: its stem, the wind, the water and whoever's wading by
  move(p, dt, map, people, wind) {
    const dx = p.hx - p.x;
    const dy = p.hy - p.y;
    const far = Math.hypot(dx, dy);
    const pull = far > PADS.slack ? (PADS.pull * (far - PADS.slack)) / far : 0;
    const drag = Math.exp(-PADS.drag * dt);
    p.vx = (p.vx + (dx * pull + wind * Plants.windAt(p.x, p.y * PADS.flat)) * dt) * drag;
    p.vy = (p.vy + dy * pull * dt) * drag;
    p.spin = (p.spin + Math.sin(p.home - p.turn) * 0.35 * dt) * Math.exp(-PADS.turnDrag * dt);
    p.rock *= Math.exp(-PADS.still * dt);
    p.bare = Math.max(0, p.bare - dt);
    let trodden = false;
    for (const w of people) {
      const ox = p.x - w.x;
      const oy = p.y - w.y;
      const off = Math.hypot(ox, oy) || 0.01;
      const speed = Math.hypot(w.vx, w.vy);
      p.rock = Math.max(p.rock, PADS.rock * Math.min(1, speed / 40) * Math.max(0, 1 - off / PADS.rocks));
      // px of water between them, and how hard it's being pushed there
      const gap = off - w.r - p.r;
      if (gap > PADS.ahead) continue;
      const nx = ox / off;
      const ny = oy / off;
      const near = 1 - Math.max(0, gap) / PADS.ahead;
      const k = Math.min(1, near * PADS.carry * dt);
      // carried along ahead of them, and parted to the side they're on. none behind, where it closes up again
      const going = speed > 1 ? Math.max(0, (nx * w.vx + ny * w.vy) / speed) : 0;
      p.vx += (w.vx * 0.8 + nx * speed * PADS.part - p.vx) * k * going;
      p.vy += (w.vy * 0.8 + ny * speed * PADS.part - p.vy) * k * going;
      // rolling along their side turns it
      p.spin += (((nx * w.vy - ny * w.vx) / p.r) * 0.6 - p.spin) * k;
      if (gap >= 0) continue;
      // up against them: it goes where there's room, and under them if there isn't
      if (speed > 8) this.ring(p, map, p.r);
      const room = this.slide(p, -nx * gap, -ny * gap, map);
      if (!room && off < w.r + p.r * 0.5) trodden = true;
    }
    p.under = approach(p.under, trodden ? 1 : 0, trodden ? 14 : 3, dt); // utils.js
    // popping back up, it rocks
    if (!trodden && p.under > 0.3) p.rock = PADS.rock;
    if (!this.slide(p, p.vx * dt, p.vy * dt, map)) {
      p.vx *= 0.5;
      p.vy *= 0.5;
    }
    p.turn += p.spin * dt;
  },

  // moves a pad by dx, dy, as far as its stem and the shore let it, each way by itself so it slides along them.
  // false if neither did
  slide(p, dx, dy, map) {
    const ok = (x, y) => {
      // back towards home's always fine: some grow with an edge over the shore
      if (Math.hypot(x - p.hx, y - p.hy) <= Math.hypot(p.x - p.hx, p.y - p.hy)) return true;
      if (Math.hypot(x - p.hx, y - p.hy) > PADS.most) return false;
      const ex = x + Math.sign(x - p.x) * p.r;
      const ey = y + Math.sign(y - p.y) * p.r;
      return Boolean(map.get(map.colAt(ex * ART_SCALE), map.rowAt(ey * PADS.flat * ART_SCALE))?.liquid);
    };
    const mx = dx !== 0 && ok(p.x + dx, p.y);
    if (mx) p.x += dx;
    const my = dy !== 0 && ok(p.x, p.y + dy);
    if (my) p.y += dy;
    return mx || my;
  },

  // pads that have been pushed into each other shove off again, half each
  // shortcut: every pair on screen, fine for a pond of them. sort them by x first if a map gets hundreds
  apart(map) {
    // petals lie over anything
    const list = this.shown.filter((p) => !p.kind?.endsWith('petals'));
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const p = list[i];
        const q = list[j];
        const dx = q.x - p.x;
        const dy = q.y - p.y;
        // ones that grow closer than that stay that close
        const least = Math.min((p.r + q.r) * PADS.touch, Math.hypot(q.hx - p.hx, q.hy - p.hy));
        const off = Math.hypot(dx, dy) || 0.01;
        if (off >= least) continue;
        const nx = dx / off;
        const ny = dy / off;
        const push = (least - off) / 2;
        this.slide(p, -nx * push, -ny * push, map);
        this.slide(q, nx * push, ny * push, map);
        // and the one that was going hits the other along
        const hit = ((p.vx - q.vx) * nx + (p.vy - q.vy) * ny) * 0.5;
        if (hit <= 0) continue;
        p.vx -= nx * hit;
        p.vy -= ny * hit;
        q.vx += nx * hit;
        q.vy += ny * hit;
        q.rock = Math.max(q.rock, Math.min(PADS.rock, hit / 12));
      }
    }
  },

  // a swing (weapons.js) over them, once each: they're blown off the way it's going, and flowers lose their petals
  swung(c) {
    const s = c.swing;
    // a slam's still up (Slam in weapons.js)
    if (s.windingUp || s.landed === null || !(s.weapon.reach > 0)) return;
    const reach = s.weapon.reach / ART_SCALE;
    // a jab's only what's along it
    const half = s instanceof Jab ? 0.25 : radians(s.weapon.arc) / 2;
    for (const p of this.shown) {
      if (p.swing === s) continue;
      const dx = p.x - c.x / ART_SCALE;
      const dy = p.y * PADS.flat - (c.y + c.h / 4) / ART_SCALE;
      const off = Math.hypot(dx, dy);
      if (off - p.r > reach * PADS.breath || Math.abs(angleDifference(Math.atan2(dy, dx), s.angle)) > half) continue;
      p.swing = s;
      this.shove(p, dx / (off || 1), dy / (off || 1), PADS.swing * Math.max(0.3, 1 - off / (reach * PADS.breath)));
      if (!p.flower || p.bare || off - p.r > reach) continue;
      p.bare = PADS.flower.regrow;
      Particles.burst('petals', p.x * ART_SCALE, p.y * PADS.flat * ART_SCALE, { height: 6, angle: s.angle, rgb: hexToRgb(PADS.flower.colours.p) }); // particles.js
    }
  },

  // something size px across landing in the water at world px x, y (Surface.plop())
  landed(x, y, size) {
    for (const p of this.shown) {
      const dx = p.x - x / ART_SCALE;
      const dy = p.y - y / ART_SCALE / PADS.flat;
      const off = Math.hypot(dx, dy);
      const near = 1 - Math.max(0, off - p.r) / PADS.landNear;
      if (near > 0) this.shove(p, dx / (off || 1), dy / (off || 1), PADS.land * near * Math.min(1, size / 10));
    }
  },

  // sends one off along dx, dy (1 long) at speed art px a second, turning and rocking
  shove(p, dx, dy, speed) {
    p.vx += dx * speed;
    p.vy += dy * speed;
    p.spin += (Math.sin(p.phase + this.clock) * speed) / 14;
    p.rock = Math.max(p.rock, Math.min(PADS.rock, speed / 12));
  },

  // a ring on the water round one, not too often
  ring(p, map, r) {
    if (p.hushed > this.clock) return;
    p.hushed = this.clock + PADS.ringEvery;
    const x = p.x * ART_SCALE;
    const y = p.y * PADS.flat * ART_SCALE;
    const liquid = map.get(map.colAt(x), map.rowAt(y));
    if (liquid?.liquid) Surface.ringAt(liquid, x, y, r * ART_SCALE * 1.2);
  },

  // ---------- drawing ----------

  // the ones on screen as things to sort in with everyone (sketch.js), each { y, draw() }
  things() {
    // one that's been trodden under is below everyone
    return this.shown.map((p) => ({ y: p.y * PADS.flat * ART_SCALE - (p.under > 0.5 ? TILE * 3 : 0), draw: () => this.draw(p) }));
  },

  draw(p) {
    const up = Math.sin(this.clock * PADS.rockSpeed * Math.PI * 2 + p.phase) * p.rock;
    // down in a dip the water's over its edge
    const look = p.under > 0.5 ? 2 : up < -0.7 ? 1 : 0;
    const img = p.kind ? kindPicture(p.kind, Math.floor(Math.abs(p.phase) * 7)) : padPicture(p.r, p.turn, look);
    const x = Math.round(p.x);
    const y = Math.round(p.y * PADS.flat) - Math.round(up) + (look === 2 ? 1 : 0);
    const ctx = drawingContext;
    const smooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    const put = (pic, left, top) => {
      const box = snapBox(left * ART_SCALE, top * ART_SCALE, pic.width * ART_SCALE, pic.height * ART_SCALE); // art.js
      ctx.drawImage(pic, box.x, box.y, box.w, box.h);
    };
    put(img, x - (img.width >> 1), y - (img.height >> 1));
    if (p.flower && !p.bare && look < 2) put(padFlower(), x - 3, y - 5);
    ctx.imageSmoothingEnabled = smooth;
  },
};

// a pad r art px from its middle to its edge, turned (one of PADS.turns), as a little canvas with its middle in the
// middle: 0 floating, 1 with water lapping over its edge, 2 pushed under. made once each
const padPictures = new Map();
let padFlowerPicture = null;
function padPicture(r, turn, look) {
  const step = ((Math.round((turn / TWO_PI) * PADS.turns) % PADS.turns) + PADS.turns) % PADS.turns;
  const key = `${r} ${step} ${look}`;
  let img = padPictures.get(key);
  if (img) return img;
  const way = (step / PADS.turns) * TWO_PI;
  const ry = r * PADS.flat;
  img = document.createElement('canvas');
  img.width = Math.ceil(r) * 2 + 3;
  img.height = Math.ceil(ry) * 2 + 5;
  const ctx = img.getContext('2d');
  const cx = img.width >> 1;
  const cy = img.height >> 1;
  const inside = (x, y, less = 0) => {
    const u = x / (r - less);
    const v = y / (ry - less * 0.75);
    if (u * u + v * v > 1) return false;
    const out = Math.hypot(x, y / PADS.flat);
    return out < 1.6 || Math.abs(angleDifference(Math.atan2(y / PADS.flat, x), way)) > PADS.notch;
  };
  const { edge, top, shine, under, wet, sunk } = PADS.colours;
  for (let y = -cy; y <= cy; y++) {
    for (let x = -cx; x <= cx; x++) {
      let colour = null;
      if (look === 2) colour = inside(x, y, 0.6) ? sunk : null;
      else if (inside(x, y, look)) colour = inside(x + 0.5, y + 0.5, 1.6) ? top : look ? wet : edge;
      // its thickness, along the front
      else if (!look && inside(x, y - 1)) colour = under;
      // catching the light at the back left, wherever it's turned to
      if (colour === top && y === -Math.round(ry * 0.35) && x >= -Math.round(r * 0.5) && x < -Math.round(r * 0.5) + Math.max(2, Math.round(r * 0.4))) colour = shine;
      if (!colour) continue;
      ctx.fillStyle = MapColours.hex(colour); // mapcolours.js
      ctx.fillRect(cx + x, cy + y, 1, 1);
    }
  }
  padPictures.set(key, img);
  return img;
}

function padFlower() {
  return padFlowerPicture ??= typedPicture(PADS.flower.rows, PADS.flower.colours);
}

// a kind's nth picture (PADS.kinds), made once each
const kindPictures = new Map();
function kindPicture(kind, n) {
  const { rows, colours } = PADS.kinds[kind];
  const key = `${kind} ${n % rows.length}`;
  if (!kindPictures.has(key)) kindPictures.set(key, typedPicture(rows[n % rows.length], colours));
  return kindPictures.get(key);
}

// rows of letters as a little canvas, each a px of its colour and . none
function typedPicture(rows, colours) {
  const img = document.createElement('canvas');
  img.width = rows[0].length;
  img.height = rows.length;
  const ctx = img.getContext('2d');
  rows.forEach((row, y) => [...row].forEach((letter, x) => {
    if (letter === '.') return;
    ctx.fillStyle = MapColours.hex(colours[letter]);
    ctx.fillRect(x, y, 1, 1);
  }));
  return img;
}
