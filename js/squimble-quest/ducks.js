// ducks: a few on the water round every duck-house (objects/), and a line of ducklings behind the first. left alone
// they paddle about, float, go tails up for something to eat, preen, stretch their wings and quack at each other,
// and at night they go home and sleep. nobody can walk through one:
//   - come near and they swim off round you, keeping an eye on you
//   - rush them, swing something or drop something by them and the grown ups take off, flapping, and come down
//     somewhere else. ducklings can't fly, so they scurry off over the water, and dive if they're cornered
//   - stand still at the edge of the water and they come over to see if you've got anything
// they push lily pads aside (lilypads.js), leave wakes (wakes.js) and are mirrored (Surface.standing()). only for
// show: nothing can hit them, they aren't saved, and the editor hides them

const DUCKS = {
  // how many at each house, how many ducklings, and how far from it they go, tiles
  ducks: 3,
  ducklings: 4,
  roam: 9,
  // px a second: paddling, getting out of your way, a duckling scurrying. flying is the px a second over the water
  speed: 24,
  hurry: 74,
  scurry: 125,
  flying: 190,
  // how quickly they get up to speed and stop, a second
  ease: 3.2,
  // how near someone gets (px, from their edge) before they move off, and before they're off for good. anyone going
  // faster than rush px a second, or swinging, counts as this many times nearer
  wary: 46,
  scared: 13,
  rush: 170,
  rushed: 2.6,
  // how far off something landing in the water sets them off, px
  startled: 60,
  // how far they fly, px, and how high
  flight: [130, 290],
  high: 46,
  // seconds under for a duckling's dive, and how far it gets, px
  dive: [0.9, 1.5],
  dives: [60, 110],
  // how close they get to each other, px
  room: 30,
  // px between ducklings in their line, and behind the first duck
  line: 17,
  behind: 27,
  // seconds between one thing and the next, and how long each thing they do takes
  rests: [1.5, 6],
  does: { dabble: [1.8, 3.6], preen: [2, 4], stretch: [0.9, 1.3] },
  // begging: how far off they'll come from (px), the seconds you have to stand still, how long they stay, and how
  // long till they'd bother again
  begs: 260,
  still: 1.4,
  stays: [7, 13],
  bored: [14, 26],
  // how loud, and the seconds between quacks for nothing
  volume: 0.4,
  quacks: [9, 26],
};

// pictures, a picture px a letter, facing right (critterPicture() in critters.js). the bottom row's where they sit in
// the water. side has two so its head goes to and fro as it paddles
CRITTER_ART.duck = {
  side: [
    '..........HHh...',
    '.........Hhhhh..',
    '.........hhhehy.',
    '.........hhhhyyy',
    't........nnnn...',
    'tt...wwwwbbcc...',
    'bttwwwwwwwbccc..',
    '.bbwwwwwwwbcccc.',
    '.bbbvvvwwbbcccc.',
    '..bbbbbbbbbccc..',
    '...lllllllllll..',
  ],
  paddle: [
    '...........HHh..',
    '..........Hhhhh.',
    '..........hhhehy',
    '..........hhhhyy',
    't........nnnnn..',
    'tt...wwwwbbcc...',
    'bttwwwwwwwbccc..',
    '.bbwwwwwwwbcccc.',
    '.bbbvvvwwbbcccc.',
    '..bbbbbbbbbccc..',
    '...lllllllllll..',
  ],
  away: [
    '...Hhh...',
    '..Hhhhh..',
    '..hhhhh..',
    '..hhhhh..',
    '...nnn...',
    '..bbbbb..',
    '.wwbbbww.',
    'wwwwbwwww',
    'wwwwbwwww',
    '.vwwtwwv.',
    '..bbtbb..',
    '..lllll..',
  ],
  towards: [
    '...HHh...',
    '..Hhhhh..',
    '..ehhhe..',
    '..hyyyh..',
    '..hyyyh..',
    '...nnn...',
    '..ccccc..',
    '.bccccccw',
    'wbcccccbw',
    'wbcccccbw',
    '.bbcccbb.',
    '..lllll..',
  ],
  dabble: [
    '.....tt.....',
    '....ttt.....',
    '....tbbb....',
    '...bbbbbb...',
    '..ybbbbbb...',
    '...wwwbbbb..',
    '..wwwwbbbb..',
    '..lllllllll.',
  ],
  dabble2: [
    '............',
    '....tt......',
    '....ttb.....',
    '...bbbbbb...',
    '...bbbbbb...',
    '..ywwwbbbb..',
    '..wwwwbbbb..',
    '..lllllllll.',
  ],
  preen: [
    '.....HHhh.......',
    '....hhehhh......',
    '...yyhhhhnn.....',
    't...yyhhnnnn....',
    'tt..wwwwwbbcc...',
    'bttwwwwwwwbccc..',
    '.bbwwwwwwwbcccc.',
    '.bbbvvvwwbbcccc.',
    '..bbbbbbbbbccc..',
    '...lllllllllll..',
  ],
  asleep: [
    '......HHhh......',
    '.....Hhhhhh.....',
    't....yyhhhnn....',
    'tt..wwwwwnnncc..',
    'bttwwwwwwwbccc..',
    '.bbwwwwwwwbcccc.',
    '.bbbvvvwwbbccc..',
    '...lllllllllll..',
  ],
  up: [
    '....ww...........',
    '...wwww..........',
    '...wwwww...HHh...',
    '...vwwwww.Hhhhh..',
    '....vwwww.hhhehy.',
    '....vwwwwwhhhhyyy',
    't....vwwwwnnnn...',
    'tt...bvwwbbcc....',
    'bttbbbbbbbbccc...',
    '.bbbbbbbbbcccc...',
    '..bbbbbbbbccc....',
    '...lllllllll.....',
  ],
  down: [
    '...........HHh...',
    '..........Hhhhh..',
    '..........hhhehy.',
    '..........hhhhyyy',
    't.........nnnn...',
    'tt...bbbbbbcc....',
    'bttbwwwwwwbccc...',
    '.bbwwwwwwwwccc...',
    '..wwwwwwwwwcc....',
    '..vwwwwwwlll.....',
    '..vvwwww.........',
    '...vvv...........',
  ],
};
CRITTER_ART.duckling = {
  side: [
    '.....Hhh..',
    '....hhhey.',
    '....hhhhyy',
    't...bbb...',
    'bbwwwbbb..',
    '.bwwwbbb..',
    '..lllll...',
  ],
  paddle: [
    '......Hhh.',
    '.....hhhey',
    '.....hhhhy',
    't...bbbb..',
    'bbwwwbbb..',
    '.bwwwbbb..',
    '..lllll...',
  ],
  away: [
    '..Hhh..',
    '..hhh..',
    '..hhh..',
    '.bbbbb.',
    '.wbbbw.',
    '.wbtbw.',
    '..lll..',
  ],
  towards: [
    '..Hhh..',
    '..ehe..',
    '..hyh..',
    '.bbbbb.',
    '.wbbbw.',
    '.wbbbw.',
    '..lll..',
  ],
  dabble: [
    '...t...',
    '..bbb..',
    '..bbbb.',
    '.ybbbb.',
    '..llll.',
  ],
  dabble2: [
    '.......',
    '..tb...',
    '..bbbb.',
    '..bbbb.',
    '.yllll.',
  ],
  preen: [
    '...hhh....',
    '..yhehh...',
    't..hhbb...',
    'bbwwwbbb..',
    '.bwwwbbb..',
    '..lllll...',
  ],
  asleep: [
    '...hhh....',
    't.yhhhb...',
    'bbwwwbbb..',
    '.bwwwbbb..',
    '..lllll...',
  ],
  up: [
    '......Hhh.',
    '..ww.hhhey',
    '..wwwhhhhy',
    't..wwbbb..',
    'bbbwbbbb..',
    '.bbbbbb...',
    '..llll....',
  ],
  down: [
    '......Hhh.',
    '.....hhhey',
    '.....hhhhy',
    't...bbbb..',
    'bbwwwwbb..',
    '.wwwwbb...',
    '.wwlll....',
  ],
};
// H is a light on the head, n the neck, c the chest, w the wing and v its tip, t the tail, and l where they're in the
// shade by the water. a white one, a drake and a brown one
CRITTER_COLOURS.duck = [
  { H: '#ffffff', h: '#fbf6ea', n: '#ece3d0', c: '#f6efe0', b: '#fbf6ea', w: '#e9dfca', v: '#cfc2a8', t: '#ffffff', e: '#241a14', y: '#f0a03c', l: '#b9bfc4' },
  { H: '#4a9b6e', h: '#2f7a55', n: '#f4ecd8', c: '#8a5638', b: '#cdc1ac', w: '#a59680', v: '#4c72b4', t: '#4b4038', e: '#10201a', y: '#f3c53c', l: '#7d7a78' },
  { H: '#b98c62', h: '#94694a', n: '#ad8258', c: '#b98c62', b: '#94694a', w: '#76503a', v: '#533728', t: '#a87f58', e: '#241a14', y: '#dd8d3c', l: '#5d4a48' },
];
CRITTER_COLOURS.duckling = [
  { H: '#fff0a0', h: '#ffdf6a', b: '#ffdf6a', w: '#eec04e', t: '#eec04e', e: '#3a2a14', y: '#f08a3c', l: '#c79f48' },
  { H: '#fff0a0', h: '#f4cf5c', b: '#f4cf5c', w: '#a87f4a', t: '#a87f4a', e: '#3a2a14', y: '#e0803c', l: '#a88a4c' },
];

const Ducks = {
  map: null,
  // which houses they came out of, as text, so moving one in the editor moves them
  from: '',
  list: [],
  clock: 0,
  // seconds you've been standing still
  still: 0,

  // every frame the game runs (sketch.js), after everyone's moved
  update(dt, map) {
    const houses = Editor.active ? [] : map.builtObjects().filter((obj) => obj.type === 'duck-house');
    const from = houses.map((obj) => `${obj.col},${obj.row}`).join(' ');
    if (this.map !== map || this.from !== from) {
      Object.assign(this, { map, from, list: [] });
      for (const house of houses) this.hatch(house);
    }
    if (!this.list.length) return;
    this.clock += dt;
    this.still = Math.hypot(player.velocity.x, player.velocity.y) < 4 && !player.swing && !player.dead ? this.still + dt : 0;
    const people = [player, ...enemies, ...npcs].filter((c) => !c.dead).map((c) => {
      const speed = Math.hypot(c.velocity.x, c.velocity.y);
      return { x: c.x, y: c.y + c.h / 2, vx: c.velocity.x, vy: c.velocity.y, r: c.w / 2, rushing: speed > DUCKS.rush || Boolean(c.swing && !c.swing.windingUp) };
    });
    const asleep = Lighting.darkness > 0.6;
    for (const d of this.list) this.step(d, dt, people, asleep);
  },

  // the ones that live at a house, somewhere on the water by it
  hatch(house) {
    const type = OBJECT_TYPES[house.type];
    const home = { x: (house.col + type.width / 2) * TILE, y: (house.row + type.height + 1) * TILE };
    let first = null;
    let ahead = null;
    for (let i = 0; i < DUCKS.ducks + DUCKS.ducklings; i++) {
      const small = i >= DUCKS.ducks;
      const at = this.spot(home, small ? ahead : home, small ? [0, 50] : [20, 150]);
      if (!at) return;
      const colours = CRITTER_COLOURS[small ? 'duckling' : 'duck'];
      // w and h are for their wakes (wakes.js), which come off their middle, and r how much room they take up
      const d = { kind: small ? 'duckling' : 'duck', small, ...at, w: small ? 8 : 16, h: 0, r: small ? 7 : 12, vx: 0, vy: 0, z: 0, way: Math.random() < 0.5 ? -1 : 1, view: 'side', turned: 0, home, ahead: small ? ahead : null, doing: 'float', left: randomBetween(0.5, 4), to: null, bored: randomBetween(0, 5), quack: randomBetween(...DUCKS.quacks), rate: randomBetween(0.9, 1.12), seed: Math.random() * 10, strokes: 0, colours: colours[i % colours.length] };
      first ??= d;
      // ducklings follow the first duck, then each other
      ahead = small ? d : first;
      this.list.push(d);
    }
  },

  // can a duck r px across its middle sit at x, y? water with nothing in it, and room for its head under a bank
  open(x, y, r = 12) {
    return [[0, 4], [r, 0], [-r, 0], [0, -16]].every(([dx, dy]) => {
      const col = this.map.colAt(x + dx);
      const row = this.map.rowAt(y + dy);
      return this.map.get(col, row)?.liquid && !this.map.isSolid(col, row);
    });
  },

  // open water near to (from, to px off it), in reach of home, with none of people about, or null. from someone
  // (away), only on the far side of near from them
  spot(home, near, [from, to], people = [], away = null) {
    for (let i = 0; i < 24; i++) {
      const a = Math.random() * Math.PI * 2;
      const far = randomBetween(from, to);
      const p = { x: near.x + Math.cos(a) * far, y: near.y + Math.sin(a) * far * 0.7 };
      if (away && (p.x - near.x) * (near.x - away.x) + (p.y - near.y) * (near.y - away.y) < 0) continue;
      if (Math.hypot(p.x - home.x, p.y - home.y) < DUCKS.roam * TILE && this.open(p.x, p.y) && !people.some((c) => Math.hypot(c.x - p.x, c.y - p.y) < 110)) return p;
    }
    return null;
  },

  // the way to go for dx, dy (1 long) with water ahead: that way, or turned as little as it takes. null if boxed in
  steer(d, dx, dy, people) {
    for (const turn of [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2, -2]) {
      const x = dx * Math.cos(turn) - dy * Math.sin(turn);
      const y = dx * Math.sin(turn) + dy * Math.cos(turn);
      const ahead = { x: d.x + x * 26, y: d.y + y * 26 };
      if (!this.open(d.x + x * 12, d.y + y * 12, d.r) || !this.open(ahead.x, ahead.y, d.r)) continue;
      // nor into anyone
      if (people.some((c) => Math.hypot(c.x - ahead.x, c.y - ahead.y) < c.r + d.r && Math.hypot(c.x - d.x, c.y - d.y) > Math.hypot(c.x - ahead.x, c.y - ahead.y))) continue;
      return { x, y };
    }
    return null;
  },

  // ---------- a frame of one ----------

  step(d, dt, people, asleep) {
    d.quack -= dt;
    d.bored -= dt;
    if (d.doing === 'fly') return this.fly(d, dt, people);
    if (d.doing === 'under') return this.dive(d, dt, people);

    // whoever's nearest, from their edge to its, up and down the screen counting for more as it's seen at an angle
    let near = null;
    let gap = Infinity;
    for (const c of people) {
      const off = Math.hypot(c.x - d.x, (c.y - d.y) * 1.3) - c.r - d.r;
      const felt = c.rushing ? off / DUCKS.rushed : off;
      if (felt < gap) [near, gap] = [c, felt];
    }
    let want = { x: 0, y: 0 };
    if (gap < DUCKS.scared) {
      this.away(d, near, people);
      if (d.doing === 'fly' || d.doing === 'under') return;
    }
    if (gap < DUCKS.wary || d.doing === 'scurry') want = this.leave(d, dt, near, gap, people);
    else if (d.ahead && this.follows(d)) want = this.follow(d, dt, people);
    else want = this.potter(d, dt, people, asleep);

    if (d.doing === 'fly' || d.doing === 'under') return;

    // off gently and stopping gently, and not through each other
    const k = 1 - Math.exp(-DUCKS.ease * (d.doing === 'scurry' ? 3 : 1) * dt);
    d.vx += (want.x - d.vx) * k;
    d.vy += (want.y - d.vy) * k;
    for (const o of this.list) {
      if (o === d || o.z > 4 || o.doing === 'under') continue;
      const ox = d.x - o.x;
      const oy = (d.y - o.y) * 1.3;
      const off = Math.hypot(ox, oy) || 0.01;
      const room = (DUCKS.room * (d.r + o.r)) / 24;
      if (off > room) continue;
      const push = (1 - off / room) * 90 * dt;
      d.vx += (ox / off) * push;
      d.vy += (oy / off) * push;
    }
    // never under anyone's feet, however they got there
    for (const c of people) {
      const ox = d.x - c.x;
      const oy = (d.y - c.y) * 1.3;
      const off = Math.hypot(ox, oy) || 0.01;
      const over = c.r + d.r * 0.8 - off;
      if (over <= 0 || !this.slide(d, (ox / off) * Math.min(over, 240 * dt), (oy / off) * Math.min(over, 240 * dt))) continue;
      d.vx += (ox / off) * 60 * dt;
    }
    if (!this.slide(d, d.vx * dt, d.vy * dt)) {
      d.vx *= 0.5;
      d.vy *= 0.5;
      d.to = null;
    }
    this.face(d, dt);
    const tile = this.map.get(this.map.colAt(d.x), this.map.rowAt(d.y));
    if (tile?.liquid) Wakes.follow(d, tile, d.small ? 0.35 : 0.6, dt); // wakes.js
    if (d.quack < 0 && !asleep) this.say(d, 0.6);
  },

  // moves it as far as the water goes, each way by itself so it slides along a bank. false if it couldn't
  slide(d, dx, dy) {
    // somewhere it shouldn't be (the map changed under it) anywhere's fine
    const free = !this.open(d.x, d.y, d.r);
    const mx = free || this.open(d.x + dx, d.y, d.r);
    if (mx) d.x += dx;
    const my = free || this.open(d.x, d.y + dy, d.r);
    if (my) d.y += dy;
    return mx && my;
  },

  // which way it's drawn: side on, or to or away from you, once it's kept going that way a moment
  face(d, dt) {
    const speed = Math.hypot(d.vx, d.vy);
    d.strokes += speed * dt;
    let { view, way } = d;
    if (d.look) {
      const dx = d.look.x - d.x;
      const dy = d.look.y - d.y;
      view = Math.abs(dx) > Math.abs(dy) * 0.7 ? 'side' : dy < 0 ? 'away' : 'towards';
      way = Math.sign(dx) || 1;
    } else if (speed > 5) {
      view = Math.abs(d.vx) > Math.abs(d.vy) * 0.75 ? 'side' : d.vy < 0 ? 'away' : 'towards';
      way = Math.sign(d.vx) || 1;
    }
    if (view === d.view && (way === d.way || view !== 'side')) d.turned = 0;
    else if ((d.turned += dt) > 0.12) Object.assign(d, { view, way, turned: 0 });
  },

  // ---------- what they do left alone ----------

  // one thing after another, where they like
  potter(d, dt, people, asleep) {
    d.left -= dt;
    const beg = !asleep && this.begging(d, dt, people);
    if (beg) return beg;
    d.look = null;
    if (d.to) {
      const dx = d.to.x - d.x;
      const dy = d.to.y - d.y;
      const far = Math.hypot(dx, dy);
      const way = far > 8 && d.left > 0 ? this.steer(d, dx / far, dy / far, people) : null;
      if (way) return { x: way.x * DUCKS.speed, y: way.y * DUCKS.speed };
      Object.assign(d, { to: null, doing: 'float', left: randomBetween(...DUCKS.rests) });
    }
    if (asleep && !d.to && Math.hypot(d.x - d.home.x, d.y - d.home.y) < 100) d.doing = 'asleep';
    else if (!asleep && d.doing === 'asleep') d.left = 0;
    if (d.left > 0 || d.doing === 'asleep') return { x: 0, y: 0 };
    // on to something else
    const tile = this.map.get(this.map.colAt(d.x), this.map.rowAt(d.y));
    const pick = Math.random();
    if (d.doing === 'float' && !asleep && pick < 0.5) {
      d.doing = pick < 0.24 ? 'dabble' : pick < 0.4 ? 'preen' : 'stretch';
      d.left = randomBetween(...DUCKS.does[d.doing]);
      if (tile?.liquid && d.doing !== 'preen') Surface.ringAt(tile, d.x, d.y, d.small ? 12 : 22);
    } else {
      d.doing = 'float';
      d.left = randomBetween(6, 14);
      d.to = asleep ? this.spot(d.home, d.home, [0, 80]) : d.ahead ? null : this.spot(d.home, d, [50, 200], people);
      if (!d.to) d.left = randomBetween(...DUCKS.rests);
      // late home
      else if (asleep && !d.small && Math.random() < 0.4) this.takeOff(d, d.to);
    }
    return { x: 0, y: 0 };
  },

  // standing still by the water: they come to the edge nearest you, look up at you, and give up after a while
  begging(d, dt, people) {
    if (d.ahead) {
      // ducklings go where the first one does, but look at you too
      if (this.first(d).look) d.look = player;
      return null;
    }
    const feet = { x: player.x, y: player.y + player.h / 2 };
    const far = Math.hypot(feet.x - d.x, feet.y - d.y);
    if (this.still < DUCKS.still || far > DUCKS.begs || d.bored > 0) {
      if (d.begs) Object.assign(d, { begs: 0, to: null, left: 0 });
      return null;
    }
    if (!d.begs) {
      // the nearest water to you on the way, and how long they'll wait
      const steps = Math.ceil(far / 6);
      const i = Array.from({ length: steps }, (_, n) => n).find((n) => n * 6 > DUCKS.wary + 34 && this.open(lerp(feet.x, d.x, n / steps), lerp(feet.y, d.y, n / steps)));
      if (i === undefined) {
        d.bored = 4;
        return null;
      }
      Object.assign(d, { begs: randomBetween(...DUCKS.stays), doing: 'float', to: { x: lerp(feet.x, d.x, i / steps), y: lerp(feet.y, d.y, i / steps) } });
    }
    // something in the way's close enough
    const to = d.to ?? d;
    const dx = to.x - d.x;
    const dy = to.y - d.y;
    const off = Math.hypot(dx, dy);
    if (off > DUCKS.room * 0.9) {
      const way = this.steer(d, dx / off, dy / off, people);
      if (way) return { x: way.x * DUCKS.speed * 1.5, y: way.y * DUCKS.speed * 1.5 };
    }
    d.look = player;
    d.begs -= dt;
    if (Math.random() < 0.35 * dt) this.say(d, 0.8);
    if (d.begs <= 0) Object.assign(d, { begs: 0, to: null, look: null, left: 0, bored: randomBetween(...DUCKS.bored) });
    return { x: 0, y: 0 };
  },

  first(d) {
    while (d.ahead) d = d.ahead;
    return d;
  },

  // a duckling's only off doing its own thing while the one in front's close
  follows(d) {
    const far = Math.hypot(d.ahead.x - d.x, d.ahead.y - d.y);
    return far > (d.ahead.small ? DUCKS.line : DUCKS.behind) * (d.doing === 'float' ? 1.15 : 2);
  },

  follow(d, dt, people) {
    const dx = d.ahead.x - d.x;
    const dy = d.ahead.y - d.y;
    const far = Math.hypot(dx, dy);
    Object.assign(d, { doing: 'float', look: null, to: null, left: randomBetween(1, 4) });
    // round the wrong side of something (a pier), it goes under that
    d.lost = far > 90 && Math.hypot(d.vx, d.vy) < 20 ? (d.lost ?? 0) + dt : 0;
    const to = d.lost > 1.5 && d.ahead.z < 1 && this.spot(d.home, d.ahead, [15, 45], people);
    if (to) this.goUnder(d, to);
    const way = to ? null : this.steer(d, dx / far, dy / far, people);
    if (!way) return { x: 0, y: 0 };
    // quicker the further behind it's got, flapping along if it's a long way
    const speed = Math.min(DUCKS.scurry * 0.8, 8 + (far - DUCKS.line) * 1.6);
    return { x: way.x * speed, y: way.y * speed };
  },

  // ---------- getting out of your way ----------

  // swimming off from someone near, round them if it's cornered
  leave(d, dt, near, gap, people) {
    if (d.doing === 'scurry') d.left -= dt;
    if (d.doing === 'scurry' && d.left <= 0) d.doing = 'float';
    if (d.doing !== 'scurry') Object.assign(d, { doing: 'float', left: randomBetween(1, 3) });
    Object.assign(d, { to: null, look: null, begs: 0 });
    const dx = d.x - near.x;
    const dy = d.y - near.y;
    const far = Math.hypot(dx, dy) || 1;
    const way = this.steer(d, dx / far, dy / far, people);
    if (!way) return { x: 0, y: 0 };
    const hurry = d.doing === 'scurry' ? DUCKS.scurry : DUCKS.hurry * Math.min(1, 0.35 + 1 - gap / DUCKS.wary);
    return { x: way.x * hurry, y: way.y * hurry };
  },

  // someone's right on top of it. c is null for something that landed
  away(d, c, people) {
    if (!d.small) {
      const to = this.spot(d.home, d, DUCKS.flight, people, c) ?? this.spot(d.home, d, DUCKS.flight, people) ?? this.spot(d.home, d.home, [0, DUCKS.roam * TILE], people);
      if (to) {
        this.say(d, 1);
        return this.takeOff(d, to);
      }
    }
    // a duckling runs for it, or goes under if there's nowhere to run or it's been caught up
    const off = c ? Math.hypot(c.x - d.x, c.y - d.y) || 1 : 0;
    const boxed = c && (off < c.r + d.r + 8 || !this.steer(d, (d.x - c.x) / off, (d.y - c.y) / off, people));
    if (d.doing === 'scurry' && !boxed && d.left > 0.15) return;
    if (boxed || d.doing === 'scurry') {
      return this.goUnder(d, this.spot(d.home, d, DUCKS.dives, people, c) ?? this.spot(d.home, d, DUCKS.dives, people) ?? this.spot(d.home, d, [0, 200]) ?? { x: d.x, y: d.y });
    }
    Object.assign(d, { doing: 'scurry', left: randomBetween(0.7, 1.1) });
    this.splash(d, 8);
    this.say(d, 1);
  },

  takeOff(d, to) {
    this.splash(d, 12);
    Object.assign(d, { doing: 'fly', from: { x: d.x, y: d.y }, to, t: 0, time: 0.35 + Math.hypot(to.x - d.x, to.y - d.y) / DUCKS.flying, way: Math.sign(to.x - d.x) || 1, look: null, begs: 0, bored: 8 });
  },

  goUnder(d, to) {
    this.splash(d, 9);
    Object.assign(d, { doing: 'under', from: { x: d.x, y: d.y }, to, t: 0, time: randomBetween(...DUCKS.dive), lost: 0 });
  },

  // up, over and down, flapping
  fly(d, dt, people) {
    d.t += dt / d.time;
    const t = Math.min(1, d.t);
    const along = t * t * (3 - 2 * t);
    d.x = lerp(d.from.x, d.to.x, along);
    d.y = lerp(d.from.y, d.to.y, along);
    d.z = Math.sin(Math.PI * t ** 0.8) * DUCKS.high;
    if (t < 1) return;
    // someone's got there first, so it only touches the water and goes again
    const taken = people.find((c) => Math.hypot(c.x - d.x, c.y - d.y) < c.r + d.r + 12);
    if (taken) return this.away(d, taken, people);
    const far = Math.hypot(d.to.x - d.from.x, d.to.y - d.from.y) || 1;
    // skids on a bit
    Object.assign(d, { doing: 'float', z: 0, to: null, left: randomBetween(1, 3), view: 'side', vx: ((d.to.x - d.from.x) / far) * 70, vy: ((d.to.y - d.from.y) / far) * 70 });
    this.splash(d, 14);
  },

  dive(d, dt, people) {
    d.t += dt / d.time;
    const t = Math.min(1, d.t);
    d.x = lerp(d.from.x, d.to.x, t);
    d.y = lerp(d.from.y, d.to.y, t);
    // not up under anyone
    if (t < 1) return;
    if (people.some((c) => Math.hypot(c.x - d.x, c.y - d.y) < c.r + d.r + 20)) {
      const to = this.spot(d.home, d, DUCKS.dives, people) ?? this.spot(d.home, d.home, [0, DUCKS.roam * TILE], people);
      if (to) return Object.assign(d, { from: { x: d.x, y: d.y }, to, t: 0 });
      return;
    }
    Object.assign(d, { doing: 'float', to: null, vx: 0, vy: 0, left: randomBetween(1, 2) });
    this.splash(d, 8);
    this.say(d, 0.8);
  },

  // something size px across landed in the water at x, y (Surface.plop())
  landed(x, y, size) {
    if (this.splashing) return;
    for (const d of this.list) {
      if (d.doing !== 'fly' && d.doing !== 'under' && Math.hypot(d.x - x, d.y - y) < DUCKS.startled * Math.min(1.4, size / 10)) this.away(d, null, []);
    }
  },

  // a splash where it is, which doesn't set the others off
  splash(d, size) {
    const tile = this.map.get(this.map.colAt(d.x), this.map.rowAt(d.y));
    if (!tile?.liquid) return;
    this.splashing = true;
    Surface.plop(tile, d.x, d.y, size, this.map); // surface.js
    this.splashing = false;
  },

  say(d, loud) {
    d.quack = randomBetween(...DUCKS.quacks);
    const at = { x: d.x, y: d.y, map: this.map };
    playSound(d.small ? 'cheep' : 'quack', at, null, { rate: d.rate * randomBetween(0.95, 1.05), volume: DUCKS.volume * loud * (d.small ? 0.6 : 1), channel: 'world' }); // sound.js
  },

  // ---------- for the water ----------

  // the ones on the water as things wading in it (waders() in surface.js), to push lily pads aside
  wading() {
    return this.list.filter((d) => d.z < 1 && d.doing !== 'under').map((d) => ({ x: d.x, y: d.y, vx: d.vx, vy: d.vy, r: d.r }));
  },

  // each one's reflection (Surface.standing()), further below it the higher up it is
  mirrored() {
    return this.list.filter((d) => d.doing !== 'under').map((d) => {
      const img = this.picture(d);
      const w = img.width * ART_SCALE;
      return { x: d.x, y: this.height(d) + d.z, w, h: img.height * ART_SCALE, flip: upsideDown(img, 0, 0, img.width, img.height), left: onArtGrid(d.x - w / 2) }; // surface.js, art.js
    });
  },

  // ---------- drawing ----------

  // how far down the screen it sits, bobbing a picture px
  height(d) {
    return onArtGrid(d.y) + (Math.sin(this.clock * 1.1 + d.seed) > 0 && d.z < 1 ? ART_SCALE : 0);
  },

  picture(d) {
    const beat = (perSecond) => Math.floor((this.clock + d.seed) * perSecond) % 2;
    let frame = d.view;
    if (d.doing === 'fly' || d.doing === 'scurry' || d.doing === 'stretch') frame = beat(d.doing === 'stretch' ? 9 : 15) ? 'up' : 'down';
    else if (d.doing === 'dabble') frame = beat(2.5) ? 'dabble' : 'dabble2';
    else if (d.doing === 'preen') frame = beat(1.2) && beat(6) ? 'asleep' : 'preen';
    else if (d.doing === 'asleep') frame = 'asleep';
    else if (d.view === 'side' && Math.floor(d.strokes / 9) % 2) frame = 'paddle';
    return critterPicture(d.kind, d.colours, frame, d.way < 0); // critters.js
  },

  // the ones on screen as things to sort in with everyone (sketch.js), each { y, draw() }
  things(view) {
    if (Editor.active || this.map !== worldMap) return [];
    return this.list.filter((d) => d.doing !== 'under' && d.x > view.left - TILE && d.x < view.right + TILE && d.y > view.top - TILE && d.y - d.z < view.bottom + TILE).map((d) => ({ y: d.y + d.z * 2, draw: () => this.draw(d) }));
  },

  draw(d) {
    const img = this.picture(d);
    const ctx = drawingContext;
    const w = img.width * ART_SCALE;
    const h = img.height * ART_SCALE;
    const box = snapBox(onArtGrid(d.x - w / 2), this.height(d) - onArtGrid(d.z) - h, w, h); // art.js
    const smooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, box.x, box.y, box.w, box.h);
    ctx.imageSmoothingEnabled = smooth;
  },
};
