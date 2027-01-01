// townsfolk: squimbles getting on with their day. an npc whose file has a "does" has something to do:
//   a job or a hobby (FOLK_DOINGS)  keeping a stall, sweeping, washing, fishing, playing in the band... where it was put,
//                                   facing the way its "faces" says, all done with its own arms (poses.js)
//   "stroll"                        wandering from one thing to the next. objects say where there's something to do by
//                                   them ("visit", objects.js): looking over a stall, sitting on a bench, dancing by the
//                                   stage. buying something ("sells") they carry it off, and eat it if it's food
//   "tag"                           little ones chasing each other round where they were put
//   "trail"                         tagging along behind the npc its "trails" names
// "lamps" and "post" at a stop with a "roams" are a round of every lamp or door that near (ROUNDS). lamps are only lit by
// whoever's round it is on a map with one, and anywhere else they come on by themselves (Routines.lamps)
// one on a map can have a whole day of its own instead, off to each at its time (routines.js), and what it's doing now
// is always c.folk.stop
//
// they're there for the feel of the place and never in the way: nobody bumps into them ("passes", npcs.js), strollers
// keep to the right and lean round you, and you can talk to any of them. a band plays along with the map's song, each
// on the notes its own instrument really has in it (Music.note() in music.js).
//
// adding a job: a line in FOLK_DOINGS. it's given the squimble, the seconds it's been at it and its own state f, and
// gives back how it's stood (bodyPose() in poses.js) and what it's holding:
//   paws   [main, other], each { x, y } art px from its middle (y down), or null to let it hang. the main one's the left
//          of the screen facing you, and the nearer side on
//   lean   { x, y } art px its top half leans
//   tools  what it's holding, each { look (FOLK_TOOLS), x, y (its grip), angle, flip, behind (its body's in front) }
//   face   'talk' or 'laugh' (its eyes shut too), 'shut' (just its eyes), or none for its own. its eyes blink by themselves
//   sits   true with its legs out in front of it
//   up     art px it's off the ground
//   frame, wide   the frame of its walk to hold, or its feet apart
// only for show: nothing here changes the game, and off the screen nobody's pose is worked out

const FOLK = {
  // px/s strolling, tagging along and chasing
  speed: 62,
  trotting: 74,
  chasing: 118,
  // px to the right of the middle of the way they're going they keep, and how far off they start leaning round you
  lane: 8,
  room: 46,
  // px across and deep their feet take up, for not walking through things (a tile less the most a hitbox sticks out
  // into it on either side, or they'd jam there), and seconds stuck before they look for another way. twice that and
  // they squeeze through
  feet: [14, 6],
  stuck: 0.8,
  // seconds at each thing they visit, from and to, and how far off (tiles) the next can be
  stays: [7, 18],
  roams: 26,
  // seconds they keep hold of something they've bought before it's put away
  carries: 45,
  // how much harder grass is to walk on than paving, so they keep to the paths, and flowers on top of that
  ground: 2.6,
  planted: 3.5,
  // seconds between each time one waves as you come by
  waves: 40,
};

// what they can hold, a letter a px ('.' for none), drawn pointing right, or as it is at angle 0. grip is the px in
// their paw ([col, row]). a shaft goes through their paw, and anything else is held in front of it
const FOLK_TOOLS = {
  broom: { shaft: true, rows: ['bBbBbBbBbBbBbBbBbBrssssd.', 'BbBbBbBbBbBbBbBbBbrsyyssd', '..................rsssysd', '..................rssssd.'], colours: { b: '#a8744a', B: '#8a5a3a', r: '#c23b34', s: '#e0b45f', y: '#f3d793', d: '#b98a2e' }, grip: [5, 1] },
  hoe: { shaft: true, rows: ['..................gG', '..................gG', 'bBbBbBbBbBbBbBbBbBgG', 'BbBbBbBbBbBbBbBbBb..'], colours: { b: '#a8744a', B: '#8a5a3a', g: '#8b98a8', G: '#5e6a78' }, grip: [5, 2] },
  drumstick: { shaft: true, rows: ['bbbbbbbbbbll', '..........ll'], colours: { b: '#f4e0b8', l: '#fffaf0' }, grip: [1, 0] },
  mallet: { shaft: true, rows: ['.........rr.', 'bbbbbbbbrRrd', '........rrrd', '.........dd.'], colours: { b: '#f4e0b8', R: '#f7b0a0', r: '#e05050', d: '#9c2c32' }, grip: [1, 1] },
  ladle: { shaft: true, rows: ['..........cc', 'bBbBbBbBbbcC', '..........CC'], colours: { b: '#a8744a', B: '#8a5a3a', c: '#c8965f', C: '#8a5a3a' }, grip: [2, 1] },
  rod: { shaft: true, rows: ['BbBBbbbbbbbbbbbbbbbbbbbbbbb', 'kg.........................'], colours: { B: '#6f452c', b: '#b98a52', k: '#343a46', g: '#8b98a8' }, grip: [2, 0] },
  can: { rows: ['..hhh.......', '.h...h....d.', '.gGGGGg..dd.', '.gGGGGdddd..', 'hgGGGGddd...', 'hgGGGGd.....', '.hgGGGd.....'], colours: { h: '#3d8f87', g: '#6cc0b4', G: '#48a39a', d: '#246460' }, grip: [3, 0] },
  sax: { rows: ['.kkk..........', 'k..yy.........', '....yY........', '....dyy.......', '.....yYy......', '.....dyww.....', '......dyY..yYY', '......dyww.yYw', '.......dyY.yYy', '.......dywwyYy', '........dyYYyd', '.........dyydd', '..........ddd.'], colours: { k: '#23272f', y: '#eab844', Y: '#ffe48e', w: '#fff4c0', d: '#a3751f' }, grip: [6, 5] },
  cello: { shaft: true, rows: ['....kk....', '...kkkk...', '....bb....', '....bb....', '....bb....', '....bb....', '....bb....', '..BBbbBB..', '.BRRbbRrB.', 'BRrrbbrrrB', 'BRrrbbrrrB', '.BrrbbrrB.', '.BrkbbkrB.', 'BRrkssKrrB', 'BrrrssrrrB', 'BrrrbbrrrB', 'BrrrkkrrrB', '.BBrrrrBB.', '...BBBB...', '....dd....', '....dd....'], colours: { k: '#23160f', K: '#23160f', b: '#e9d3a0', r: '#b5622f', R: '#d98a50', B: '#7a3a1e', s: '#f4e8dc', d: '#8b98a8' }, grip: [5, 8] },
  bow: { shaft: true, rows: ['bBBBBBBBBBBBBB', 'kwwwwwwwwwwwww'], colours: { b: '#23160f', B: '#8a5a3a', k: '#23160f', w: '#fff4e4' }, grip: [1, 1] },
  shirt: { rows: ['.rr..rr.', 'rrrrrrrr', 'rRrrrrrr', '.rrrrrd.', '.rRrrrd.', '..rrrd..', '..ddd...'], colours: { r: '#5b93c6', R: '#7fb0d8', d: '#4677a8' }, grip: [4, 1] },
  cloth: { rows: ['wwwwww', 'wcwwcw', '.wwwww', '..dd..'], colours: { w: '#fff4e4', c: '#e88ba2', d: '#c4ac98' }, grip: [3, 1] },
  ball: { rows: ['.ccl.', 'cclll', 'cllcc', 'lllcc', '.lcc.'], colours: { c: '#e05050', l: '#fff4e4' }, grip: [2, 2] },
  'ball-blue': { rows: ['.cc.', 'cwcc', 'cccd', '.dd.'], colours: { c: '#5b93c6', w: '#bcdcf2', d: '#345a84' }, grip: [2, 2] },
  'ball-gold': { rows: ['.cc.', 'cwcc', 'cccd', '.dd.'], colours: { c: '#f3c53c', w: '#fff0b8', d: '#b98a1f' }, grip: [2, 2] },
  'ball-red': { rows: ['.cc.', 'cwcc', 'cccd', '.dd.'], colours: { c: '#e05050', w: '#f7b0a0', d: '#9c2c32' }, grip: [2, 2] },
  mug: { rows: ['.wfffw.', '.wwwww.', 'ybBbBbh', 'ybBbBbh', '.bBbBb.', '.ddddd.'], colours: { w: '#fffaf0', f: '#f4e8dc', b: '#b98a52', B: '#a8744a', d: '#6f452c', h: '#8b98a8', y: '#b98a52' }, grip: [5, 3] },
  book: { rows: ['rwwwwrwwwwr', 'rwlwlrlwlwr', 'rwwwwrwwwwr', 'rwllwrwllwr', 'rwwwwrwwwwr', 'rrrrrrrrrrr'], colours: { r: '#8e3526', w: '#fff4e4', l: '#c4ac98' }, grip: [5, 4] },
  // and from the side, its cover to you
  'book-side': { rows: ['....rrr', '...wrrr', '..wwrrd', '..wrrrd', '.wwrrd.', '.wrrrd.', 'wwrrd..', '.rrr...'], colours: { r: '#8e3526', d: '#6d2519', w: '#fff4e4' }, grip: [2, 5] },
  fish: { rows: ['.e..f.', '..fFFf', '.fFFxf', '..fFFf', '.e..f.'], colours: { f: '#8fb0c4', F: '#c8dde6', x: '#23242b', e: '#4a6a80' }, grip: [5, 2] },
  // what each kind of stall sells, as it's carried off
  apples: { rows: ['...hhh...', '..h...h..', '.rRrrRr..', 'rrrrrrrr.', 'bBbBbBbBb', 'BbBbBbBbB', '.bBbBbBb.'], colours: { h: '#8a5a3a', r: '#c23b34', R: '#f08a6a', b: '#c8965f', B: '#a8744a' }, grip: [4, 4] },
  greens: { rows: ['...hhh...', '..h...o..', '.GgGGgo..', 'gGGgGGgo.', 'bBbBbBbBb', 'BbBbBbBbB', '.bBbBbBb.'], colours: { h: '#8a5a3a', G: '#7cba52', g: '#3d8f45', o: '#ea8440', b: '#c8965f', B: '#a8744a' }, grip: [4, 4] },
  bread: { rows: ['........BL', '......BLB.', '....BLB...', '..BLB.....', 'bLB.......', 'bb........'], colours: { B: '#d0954a', L: '#f2d39a', b: '#8a5a38' }, grip: [4, 3] },
  parcel: { rows: ['.ppsppp.', 'ppPsPPpp', 'ssssssss', 'pPPsPPpd', 'pppspppd', '.dddddd.'], colours: { p: '#d8bd8c', P: '#ead3a6', s: '#c23b34', d: '#b99b6b' }, grip: [4, 3] },
  bouquet: { rows: ['..r.y...', '.rRrYyp.', 'yYrgypPp', '.yggggp.', '..gggg..', '..wwww..', '...ww...'], colours: { r: '#e05050', R: '#f7b0a0', y: '#f3c53c', Y: '#fff0b8', p: '#a06c94', P: '#d6b0cc', g: '#3d8f45', w: '#fff4e4' }, grip: [4, 5] },
  pot: { rows: ['..dddd..', '...cc...', '.lccccd.', 'lccccccd', 'lccccccd', '.cccccd.', '..dddd..'], colours: { c: '#4677a8', l: '#7fb0d8', d: '#345a84' }, grip: [4, 4] },
  // carried to work and home
  crate: { rows: ['bBBBBBBBBb', 'BrRrRrRrRB', 'bbbbbbbbbb', 'BkBBBBBBkB', 'bbbbbbbbbb', 'BkBBBBBBkB', 'dddddddddd'], colours: { b: '#b98a52', B: '#a8744a', r: '#c23b34', R: '#f08a6a', k: '#5a3d1f', d: '#6f452c' }, grip: [5, 4] },
  sack: { rows: ['...ss...', '..sSss..', '...dd...', '..sSss..', '.sSssss.', 'sSsssssd', 'ssssssdd', '.sssddd.'], colours: { s: '#e0cba0', S: '#f4e6c6', d: '#b99b6b' }, grip: [4, 5] },
  logs: { rows: ['..bbbbbb..', '.lLbbbbbB.', '.LlbbbbBB.', 'lLlLbbbbbB', 'LlLlBBBBBB'], colours: { b: '#8a5a3a', B: '#5a3d1f', l: '#d9ad74', L: '#c8965f' }, grip: [5, 3] },
  letter: { rows: ['wwwwwwwd', 'wdwwwdwd', 'wwdrdwwd', 'wwwwwwwd', 'dddddddd'], colours: { w: '#fffaf0', d: '#c4ac98', r: '#c23b34' }, grip: [4, 3] },
  hammer: { shaft: true, rows: ['.........gGG', 'bBbBbBbBbgGG', 'BbBbBbBbBgGG', '.........gG.'], colours: { b: '#a8744a', B: '#8a5a3a', g: '#8b98a8', G: '#5e6a78' }, grip: [2, 1] },
  pointer: { shaft: true, rows: ['bbbbbbbbbbbbbbbw'], colours: { b: '#8a5a3a', w: '#fff4e4' }, grip: [2, 0] },
  pole: { shaft: true, rows: ['...................................kk.', 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbkyw', 'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBkyw', '...................................kk.'], colours: { b: '#a8744a', B: '#7a4a2e', k: '#343a46', y: '#ffb84a', w: '#fff0b8' }, grip: [4, 1] },
  brush: { shaft: true, rows: ['bbbbbbggrr'], colours: { b: '#b98a52', g: '#8b98a8', r: '#4677a8' }, grip: [2, 0] },
  knitting: { rows: ['g......g.', '.g....g..', '..grrg...', '.rRrRrr..', '.RrRrRr..', '.rRrRrr..', '.RrRrRr..', '..rRrR...'], colours: { g: '#c9d1da', r: '#c23b34', R: '#f08a6a' }, grip: [4, 3] },
  posy: { rows: ['.r.y.', 'rrgyy', '.ggg.', '..g..', '..g..'], colours: { r: '#e88ba2', y: '#f3c53c', g: '#3d8f45' }, grip: [2, 3] },
  cake: { rows: ['...rr...', '..wwwww.', 'wwwwwwww', 'yYyyyYyy', 'wwwwwwww', 'yyYyyyyY'], colours: { r: '#c23b34', w: '#fff4e4', y: '#e8b86a', Y: '#d09a4c' }, grip: [3, 4] },
  lolly: { rows: ['.clc.', 'clclc', 'lclcl', 'clclc', '.clc.', '..w..', '..w..', '..w..'], colours: { c: '#e05050', l: '#fff4e4', w: '#fffaf0' }, grip: [2, 6] },
  pinwheel: { rows: ['cc.d...', '.ccdd..', '..cdd..', '.ddwcc.', '.dd.ccc', '.d.b.c.', '...b...', '...b...', '...b...'], colours: { c: '#e05050', d: '#f3c53c', w: '#fffaf0', b: '#b98a52' }, grip: [3, 8] },
  honey: { rows: ['.sss.', 'wcccw', 'wlccw', 'wcccw', '.ccc.'], colours: { s: '#e05050', w: '#eef7fa', c: '#ea9a2e', l: '#ffd070' }, grip: [2, 3] },
  kite: { rows: ['....bB....', '...bbBB...', '..bbbBBB..', '.bbbbBBBB.', 'rrrrrRRRRR', '.rrrrRRRR.', '..rrrRRR..', '...rrRR...', '....rR....', '.....y....', '....yy.y..', '......yy..'], colours: { b: '#5b93c6', B: '#4677a8', r: '#e05050', R: '#c23b34', y: '#f3c53c' }, grip: [5, 6] },
  cheese: { rows: ['....Yc', '..YYcc', 'YYcccc', 'caccac', 'cccacc'], colours: { Y: '#ffe48e', c: '#f1c75a', a: '#d99a2e' }, grip: [3, 3] },
};

// what someone can eat as they sit
const FOLK_FOOD = new Set(['bread', 'cake', 'lolly', 'cheese', 'apples']);
// where only whoever it's for goes, not strollers (objects' visit), and what's done with a lantern in the other paw
const KEPT = new Set(['vend']);
// not to the night's music, which is too calm for it
const LIVELY = new Set(['dance', 'clap']);
const LANTERN_DOINGS = new Set(['idle', 'watch', 'look', 'tell', 'wait', 'stroll', 'patrol']);
// what they take to work with them and home again, unless their stop says what they carry
const WORK_TOOLS = { sweep: 'broom', hoe: 'hoe', fish: 'rod', water: 'can', paint: 'brush', knit: 'knitting', read: 'book', mend: 'hammer', patch: 'kite', sax: 'sax', cello: 'cello', drums: 'drumstick', xylophone: 'mallet', vibraphone: 'mallet', lamps: 'pole', post: 'letter' };
// what can be done with what they've brought still in their paws, and what's done with something to eat
const HOLDING_DOINGS = new Set(['idle', 'look', 'tell', 'wait']);
const EATING_DOINGS = new Set(['sit', 'bench', 'eat', 'snack']);
// done all over the place, from the nearest one that's left to the next (Townsfolk.round()), when the stop has a
// "roams": the seconds each takes, and how far through that it's done
const ROUNDS = { lamps: { takes: 2.6, done: 0.5 }, post: { takes: 2.4, done: 0.45 } };
const isRound = (stop) => stop.does in ROUNDS && stop.roams > 0;

// seconds on everyone's clock, for things done together
const folkClock = () => millis() / 1000;
// a steady 0 to 1 for things that go round every `every` seconds
const folkTurn = (t, every) => (((t / every) % 1) + 1) % 1;
// up and back down over a part of it, 0 outside, easing at both ends
const folkBump = (u, from, to) => (u <= from || u >= to ? 0 : Math.sin(((u - from) / (to - from)) * Math.PI));
// there and back, slowing at each end like an arm does
const folkSwing = (t, every) => Math.sin(folkTurn(t, every) * Math.PI * 2);
// 0 to 1 and back over u, quick at both ends and held in between
const folkHold = (u, quick) => easeInOut(constrain(u * quick, 0, 1)) * easeInOut(constrain((1 - u) * quick, 0, 1));
// a main paw x px out: the left of the screen facing you, out in front side on
const folkPaw = (c, x) => (c.facing.x ? x * c.facing.x : -x);
// where something x px across its lap is when it's sat: the same facing you, and out in front side on, the main paw furthest
const folkLap = (c, x) => (c.facing.x ? c.facing.x * (4.5 - x / 4) : x);

// how far up a stick is that comes down on each of note's (Music.note()): thrown up after one, as high as there's time
// for, and down fast onto the next
function folkStrike(note, high) {
  if (!note) return 0;
  const gap = note.since + note.until;
  const u = note.since / Math.max(0.01, gap);
  return high * Math.min(1, gap / 0.35) * (u < 0.45 ? easeOut(u / 0.45) : 1 - Math.max(0, (u - 0.6) / 0.4) ** 2);
}

// something carried, for the way c faces: a long thing upright at its side, and anything else out in front in both paws
function folkCarry(c, look) {
  const side = c.facing.x;
  const bob = c.walking && artFrame({ ...c.settings.walkImage, loop: true }, c.walkedFor()) % 2 ? 1 : 0; // art.js
  if (FOLK_TOOLS[look].shaft) {
    const x = side ? 8 * side : c.facing.y < 0 ? 8 : -8;
    const y = 3 - bob;
    // a cello's drawn stood up already
    const angle = look === 'cello' ? 0 : -Math.PI / 2 + Math.sign(x) * 0.12;
    return { paws: [{ x, y }, null], tools: [{ look, x, y, angle }] };
  }
  if (side) return { paws: [{ x: 7 * side, y: 3 - bob }, null], tools: [{ look, x: 9 * side, y: 2 - bob, flip: side < 0 }] };
  if (c.facing.y < 0) return { paws: [{ x: -4, y: 3 }, { x: 4, y: 3 }], tools: [] };
  return { paws: [{ x: -4, y: 4 - bob }, { x: 4, y: 4 - bob }], tools: [{ look, x: 0, y: 3 - bob }] };
}

// eating what's in its paw: up to its mouth, a bite, and chewing it over. t is seconds
function folkEat(c, look, t) {
  const u = folkTurn(t, 5.5);
  const up = u < 0.12 ? easeInOut(u / 0.12) : u < 0.24 ? 1 : u < 0.36 ? 1 - easeInOut((u - 0.24) / 0.12) : 0;
  const chews = u > 0.26 && u < 0.72 && folkTurn(t, 0.42) < 0.5;
  return {
    paws: [{ x: folkLap(c, -6 + 2 * up), y: -3.5 * up }, { x: folkLap(c, 7), y: 2 }],
    tools: [{ look, x: folkLap(c, -5 + 3 * up) + 2 * c.facing.x, y: -1 - 4 * up, flip: c.facing.x < 0 }],
    face: (u > 0.1 && u < 0.2) || chews ? 'talk' : null,
  };
}

// something small thrown up off the floor by what c's doing, dx world px from its middle and `height` up
function folkPuff(c, effect, dx, height = 0) {
  const f = c.folk;
  const now = folkClock();
  if (now - (f.puffed ?? 0) < 0.06) return;
  f.puffed = now;
  Particles.burst(effect, c.x + dx, c.y + c.h / 2 + 1, { height }); // particles.js
}

// the bit of its job someone's on: one of acts ({ name: seconds }) and how far through it (u, 0 to 1). the first is what
// it goes back to between the rest
function folkAct(f, acts) {
  let act = f.act;
  if (!act || !(act.name in acts) || f.t >= act.until) {
    const [rest, ...others] = Object.keys(acts);
    const name = act?.name === rest ? others[Math.floor(Math.random() * others.length)] : rest;
    act = f.act = { name, from: f.t, until: f.t + acts[name] * randomBetween(0.7, 1.4) };
  }
  return { name: act.name, u: (f.t - act.from) / (act.until - act.from) };
}

// a mallet in each paw, over the bars from `low` (a midi note, on the left) to `high`. the paws take turns, one over the
// note it's just hit and the other going to the one it hits next
function folkMallets(f, part, low, high) {
  const note = Music.note(f.song, part);
  if (!note) return { paws: [{ x: -5, y: 0 }, { x: 5, y: 0 }] };
  const along = (which) => constrain((which - low) / (high - low), 0, 1) * 18 - 9;
  const go = easeInOut(Math.min(1, note.since / Math.max(0.05, (note.since + note.until) * 0.7)));
  if (note.count !== f.struck) Object.assign(f, { struck: note.count, away: f.other ?? along(note.next), other: along(note.which) });
  const hit = { x: along(note.which), y: -1 - Math.min(2.5, note.since * 14) };
  const next = { x: lerp(f.away, along(note.next), go), y: -1 - folkStrike(note, 4) };
  let [a, b] = note.count % 2 ? [next, hit] : [hit, next];
  // never crossing over each other
  if (a.x > b.x - 9) {
    const middle = constrain((a.x + b.x) / 2, -5, 5);
    [a, b] = [{ ...a, x: middle - 4.5 }, { ...b, x: middle + 4.5 }];
  }
  const tools = [a, b].map((paw, i) => ({ look: 'mallet', ...paw, angle: Math.PI / 2 + (i ? 1 : -1) * (0.5 - (paw.y + 1) * 0.12) }));
  return { paws: [a, b], tools, lean: { x: (a.x + b.x) * 0.12, y: folkBump(folkTurn(Music.beats(f.song), 1), 0, 0.5) } };
}

const FOLK_DOINGS = {
  // ---------- the band ----------

  // the sticks take turns, the left on the drums that side and the right on the others
  drums: (c, t, f) => {
    const note = Music.note(f.song, 'drums');
    const high = folkStrike(note, 5);
    if (note && note.count !== f.struck) Object.assign(f, { struck: note.count, left: !f.left });
    const left = { x: -8, y: 1 - (f.left ? 1 : high) };
    const right = { x: 8, y: 1 - (f.left ? high : 1) };
    const beat = Music.beats(f.song);
    return {
      paws: [left, right],
      tools: [{ look: 'drumstick', ...left, angle: Math.PI - 0.3 + (1 - left.y) * 0.15, flip: true }, { look: 'drumstick', ...right, angle: 0.3 - (1 - right.y) * 0.15 }],
      lean: { x: folkSwing(beat, 4) * 1.2, y: folkBump(folkTurn(beat, 1), 0, 0.5) },
      face: f.mood > 0.6 ? 'laugh' : null,
    };
  },

  xylophone: (c, t, f) => folkMallets(f, 'xylophone', 41, 65),
  vibraphone: (c, t, f) => folkMallets(f, 'vibes', 55, 81),

  sax: (c, t, f) => {
    const note = Music.note(f.song, 'sax');
    const playing = note && note.since < note.long + 0.25;
    f.blow = approach(f.blow ?? 0, playing ? 1 : 0, 8, f.dt); // utils.js
    const beat = Music.beats(f.song);
    // up with the long notes, its paws going with the rest
    const up = f.blow * (1 + Math.min(1, (note?.long ?? 0) * 0.8));
    const y = 3 - up * 1.4;
    if (playing && note.count !== f.struck) {
      f.struck = note.count;
      if (Math.random() < 0.16) folkPuff(c, 'music-notes', 30, 30);
    }
    return {
      paws: [{ x: -5, y: y - 1 }, { x: 6, y: y + 2 - (playing && note.since < 0.09 ? 1 : 0) }],
      tools: [{ look: 'sax', x: 1, y }],
      lean: { x: folkSwing(beat, 4) * (0.6 + f.blow), y: -up * 0.6 },
      face: f.blow > 0.4 ? 'shut' : null,
    };
  },

  organ: (c, t, f) => {
    const note = Music.note(f.song, 'organ');
    const down = note ? 1 - Math.min(1, note.since / 0.25) : 0;
    const at = note ? ((note.which - 57) / 12) * 4 : 0;
    const beat = Music.beats(f.song);
    return { paws: [{ x: -6 + at, y: 1 + down * 1.5 }, { x: 6 + at * 0.6, y: 1 + (note?.count % 2 ? down : 0) * 1.5 }], lean: { x: folkSwing(beat, 8) * 1.5, y: folkBump(folkTurn(beat, 2), 0, 0.6) } };
  },

  cello: (c, t, f) => {
    const note = Music.note(f.song, 'strings');
    // long slow bows, the other paw rocking on the neck
    const beat = Music.beats(f.song) + (note?.count ?? 0);
    const across = folkSwing(beat, 4) * 4;
    return {
      paws: [{ x: -6 + across * 0.7, y: 5 }, { x: 4, y: -2 + folkSwing(beat, 1.5) }],
      tools: [{ look: 'cello', x: 0, y: 1 }, { look: 'bow', x: -5 + across * 0.7, y: 5, angle: -0.08 }],
      lean: { x: across * 0.25, y: 0 },
      face: folkTurn(beat, 16) < 0.7 ? 'shut' : null,
    };
  },

  // dancing to the song: a foot and then the other, and its paws up for some of it
  dance: (c, t, f) => {
    const beat = Music.beats(f.song) + f.seed * 0.02;
    const step = Math.floor(beat);
    const part = beat - step;
    const way = step % 2 ? 1 : -1;
    const kind = Math.floor(beat / 8 + f.seed) % 3;
    const hop = folkBump(part, 0, 0.55);
    const base = { up: hop * (kind === 1 ? 3 : 1.5), lean: { x: way * 1.6 * easeOut(Math.min(1, part * 3)), y: 0 }, frame: part < 0.5 ? (step % 2 ? 1 : 3) : 0, face: kind === 1 ? 'laugh' : null };
    if (kind === 0) return { ...base, paws: [{ x: -9, y: 2 - (way < 0 ? 4 : 0) * hop }, { x: 9, y: 2 - (way > 0 ? 4 : 0) * hop }] };
    if (kind === 1) return { ...base, raised: true, paws: [{ x: -12 + way, y: -5 - hop * 2 }, { x: 12 + way, y: -5 - hop * 2 }] };
    return { ...base, paws: [{ x: -6 + way * 3, y: 2 }, { x: 6 + way * 3, y: 2 }] };
  },

  clap: (c, t, f) => {
    const beat = Music.beats(f.song);
    const u = folkTurn(beat + 0.5, 1);
    const apart = u < 0.5 ? easeOut(u * 2) : 1 - ((u - 0.5) * 2) ** 2;
    return { paws: [{ x: -1.5 - apart * 5, y: 1.5 }, { x: 1.5 + apart * 5, y: 1.5 }], lean: { x: folkSwing(beat, 2) * 0.8, y: 0 }, face: f.mood > 0.6 ? 'laugh' : null };
  },

  // ---------- the market ----------

  // keeping a stall: leaning on the counter, and now and then wiping it, holding something up or calling out
  vend: (c, t, f) => {
    const { name, u } = folkAct(f, { rest: 6, wipe: 3.2, show: 3.4, call: 2.4, tidy: 3 });
    if (name === 'wipe') {
      const x = Math.sin(u * Math.PI * 6) * 5;
      return { paws: [{ x: x - 3, y: 3.5 }, { x: 8, y: 3 }], tools: [{ look: 'cloth', x: x - 3, y: 4 }], lean: { x: x * 0.2, y: 1 } };
    }
    if (name === 'show') {
      const up = folkHold(u, 5);
      return { paws: [{ x: -7 - up * 4, y: 3 - up * 8 }, { x: 7, y: 3 }], raised: up > 0.5, tools: up > 0.15 ? [{ look: f.sells ?? c.type.sells ?? 'apples', x: -7 - up * 4, y: 1 - up * 9 }] : [], face: up > 0.9 && folkTurn(t, 0.36) < 0.5 ? 'talk' : null };
    }
    if (name === 'call') {
      const out = folkHold(u, 6);
      return { paws: [{ x: -7 + out, y: 3 - out * 3 }, { x: 7 - out, y: 3 - out * 3 }], lean: { x: 0, y: out }, face: out > 0.8 && folkTurn(t, 0.5) < 0.62 ? 'talk' : null };
    }
    if (name === 'tidy') {
      // setting things straight, one paw after the other
      const a = folkBump(u, 0.05, 0.45);
      const b = folkBump(u, 0.5, 0.95);
      return { paws: [{ x: -7 + a * 5, y: 3 - folkBump(u, 0.15, 0.35) }, { x: 7 - b * 4, y: 3 - folkBump(u, 0.6, 0.85) }], lean: { x: a - b, y: 1 } };
    }
    return { paws: [{ x: -7, y: 3 }, { x: 7, y: 3 }], lean: { x: folkSwing(t + f.seed, 7) * 0.8, y: 0 } };
  },

  // looking over a stall: along it, leaning in, reaching for something, or having a think
  browse: (c, t, f) => {
    const { name, u } = folkAct(f, { look: 3, lean: 2.6, reach: 2.2, think: 2.6 });
    if (name === 'lean') return { lean: { x: folkSwing(u, 1) * 1.4, y: -1 }, paws: [null, null] };
    if (name === 'reach') return { lean: { x: -1, y: -1 }, paws: [{ x: folkPaw(c, 5), y: 2 - folkBump(u, 0, 1) * 2 }, null] };
    if (name === 'think') return { paws: [{ x: folkPaw(c, 4), y: 1 }, null], lean: { x: folkSwing(u, 0.5), y: 0 } };
    return { paws: [null, null] };
  },

  // two or three having a natter: whoever's turn it is talks with its paws, and every so often they all laugh
  chat: (c, t, f) => {
    const now = folkClock();
    const turn = Math.floor(now / 2.8);
    // the one whose line it is, if they're really saying something (chatter.js), or else they take turns murmuring
    const talk = Chatter.talkOf(c);
    if (!talk && turn % 5 === 4) return { paws: [{ x: folkPaw(c, 3), y: 3.5 }, null], lean: { x: 0, y: -(Math.floor(now * 9 + f.seed * 4) % 2) }, face: 'laugh' };
    // nodding along to the other one
    if (talk ? Chatter.speaker(talk) !== c : turn % (f.group ?? 2) !== f.place) return { paws: [null, null], lean: { x: 0, y: folkBump(folkTurn(now + f.seed, 2.3), 0.4, 0.7) } };
    const u = folkTurn(now + f.seed, 1.4);
    const wave = folkBump(u, 0.1, 0.6) * 3;
    return { paws: [{ x: folkPaw(c, 7 + wave * 0.6), y: 2 - wave }, c.facing.x ? null : { x: 7 + wave * 0.4, y: 3 - folkBump(u, 0.4, 0.9) * 2 }], face: folkTurn(now + f.seed, 0.34) < 0.55 ? 'talk' : null };
  },

  // ---------- chores ----------

  // side on: pulled back, and pushed along the ground
  sweep: (c, t) => {
    const u = folkTurn(t, 1.5);
    const push = u < 0.55 ? easeInOut(u / 0.55) : 1 - easeInOut((u - 0.55) / 0.45);
    const way = c.facing.x || 1;
    const x = (5 + push * 3) * way;
    if (u > 0.3 && u < 0.34) folkPuff(c, 'sweepings', way * (34 + push * 8));
    return { paws: [{ x, y: 2 }, { x: x - 3 * way, y: -1 }], tools: [{ look: 'broom', x, y: 2, angle: Math.PI / 2 - way * (0.5 + push * 0.45), flip: way < 0 }], lean: { x: way * (push * 1.6 - 0.4), y: 0 }, wide: true };
  },

  // up, down into the soil, and dragged back
  hoe: (c, t) => {
    const u = folkTurn(t, 2.1);
    const up = u < 0.4 ? easeInOut(u / 0.4) : u < 0.52 ? 1 - ((u - 0.4) / 0.12) ** 2 : 0;
    const drag = u >= 0.52 ? easeInOut((u - 0.52) / 0.48) : 0;
    const way = c.facing.x || 1;
    if (u > 0.52 && u < 0.55) folkPuff(c, 'soil', way * 36);
    const x = (7 - drag * 2) * way;
    const y = 2 - up * 4;
    const angle = 0.75 - up * 1.35 + drag * 0.12;
    return { paws: [{ x, y }, { x: x - 3 * way, y: y + 1 }], tools: [{ look: 'hoe', x, y, angle: way > 0 ? angle : Math.PI - angle, flip: way < 0 }], lean: { x: way * (1.2 - up * 2), y: 0 }, wide: true };
  },

  // scrubbing up and down in the tub, then holding it up to look
  wash: (c, t) => {
    const u = folkTurn(t, 9);
    if (u > 0.78) {
      const up = folkHold((u - 0.78) / 0.22, 3);
      return { paws: [{ x: -4, y: 5 - up * 5 }, { x: 4, y: 5 - up * 5 }], tools: [{ look: 'shirt', x: 0, y: 5 - up * 4 }], lean: { x: 0, y: 1 - up * 2 } };
    }
    const scrub = folkSwing(t, 0.8);
    if (scrub > 0.97) folkPuff(c, 'suds', 0, 14);
    return { paws: [{ x: -3, y: 5 + scrub * 2 }, { x: 3, y: 5 + scrub * 2 }], tools: [{ look: 'shirt', x: 0, y: 6 + scrub * 2 }], lean: { x: 0, y: 1.6 + scrub } };
  },

  // round and round, and a taste
  stir: (c, t) => {
    const u = folkTurn(t, 11);
    if (u > 0.8) {
      const up = folkHold((u - 0.8) / 0.2, 3);
      return { paws: [{ x: -6 + up * 2, y: 3 - up * 4 }, { x: 7, y: 4 }], tools: [{ look: 'ladle', x: -6 + up * 2, y: 3 - up * 4, angle: up > 0.5 ? -0.2 : 1.3 }], face: up > 0.9 ? (folkTurn(t, 0.5) < 0.5 ? 'talk' : 'shut') : null };
    }
    const a = folkTurn(t, 1.9) * Math.PI * 2;
    const x = Math.cos(a) * 4 - 2;
    return { paws: [{ x, y: 2 + Math.sin(a) }, { x: 7, y: 4 }], tools: [{ look: 'ladle', x, y: 2 + Math.sin(a), angle: Math.PI / 2 - Math.cos(a) * 0.25 }], lean: { x: Math.cos(a) * 0.8, y: 0.6 } };
  },

  // knocking a nail in, and stood back for a look at it
  mend: (c, t, f) => {
    const way = c.facing.x || 1;
    const { name, u } = folkAct(f, { knock: 4, look: 1.8 });
    if (name === 'look') return { paws: [{ x: 5 * way, y: 3 }, { x: -3 * way, y: 0 }], tools: [{ look: 'hammer', x: 5 * way, y: 3, angle: way > 0 ? 0.9 : Math.PI - 0.9, flip: way < 0 }], lean: { x: -way * folkBump(u, 0, 1) * 1.5, y: 0 } };
    const k = folkTurn(t, 0.62);
    const up = k < 0.6 ? easeInOut(k / 0.6) : 1 - ((k - 0.6) / 0.4) ** 2;
    const angle = 0.35 - up * 1.5;
    return { paws: [{ x: 7 * way, y: 1 - up * 4 }, { x: 9 * way, y: 3 }], tools: [{ look: 'hammer', x: 7 * way, y: 1 - up * 4, angle: way > 0 ? angle : Math.PI - angle, flip: way < 0 }], lean: { x: way * (1.4 - up), y: 0 }, wide: true };
  },

  // sat with a kite on its lap, a needle in and out of it, and held up to see
  patch: (c, t, f) => {
    const { name, u } = folkAct(f, { sew: 5, show: 2.4 });
    if (name === 'show') {
      const up = folkHold(u, 4);
      return { sits: true, paws: [{ x: folkLap(c, -5), y: 2 - up * 3 }, { x: folkLap(c, 5), y: 2 - up * 3 }], tools: [{ look: 'kite', x: folkLap(c, 0), y: 2 - up * 4 }], lean: { x: 0, y: -up } };
    }
    const k = folkTurn(t, 1.6);
    const out = folkBump(k, 0.35, 0.95);
    return { sits: true, paws: [{ x: folkLap(c, -4), y: 3 }, { x: folkLap(c, 2 + out * 6), y: 1 - out * 4 }], tools: [{ look: 'kite', x: folkLap(c, 0), y: 2 }], lean: { x: 0, y: 1 - out } };
  },

  // down to the ground for one, and up again with it
  pick: (c, t) => {
    const u = folkTurn(t, 5);
    const down = folkHold(Math.min(1, u / 0.6), 3);
    const got = u > 0.3;
    const paw = { x: folkPaw(c, 6), y: 3 + down * 5 };
    return { paws: [paw, { x: folkPaw(c, -4), y: 3 }], tools: got ? [{ look: 'posy', x: paw.x, y: paw.y - 1 }] : [], lean: { x: folkPaw(c, down), y: down * 3 } };
  },

  // hand over hand on the rope, and a breather
  haul: (c, t) => {
    const u = folkTurn(t, 7);
    if (u > 0.75) return { paws: [{ x: -4, y: 4 }, { x: 4, y: 4 }], lean: { x: 0, y: folkBump(u, 0.75, 1) } };
    const k = folkSwing(t, 1.1);
    return { paws: [{ x: -3, y: 1 + k * 4 }, { x: 3, y: 1 - k * 4 }], lean: { x: 0, y: k > 0 ? k : -k } };
  },

  // up to a lamp with a light on the end of a pole: from upright at its side to right on the lamp's wick (Townsfolk.round())
  lamps: (c, t, f) => {
    const way = c.facing.x || 1;
    const up = folkHold(folkTurn(t, ROUNDS.lamps.takes), 3);
    const paw = { x: 8 - up, y: 3 - up * 5 };
    const { x, y } = f.wick ?? { x: 16, y: -38 };
    const angle = lerp(-Math.PI / 2 + 0.12, Math.atan2(y - paw.y, x - paw.x), up);
    return { paws: [{ x: paw.x * way, y: paw.y }, up > 0.3 ? { x: (paw.x - 3) * way, y: paw.y + 3 } : null], tools: [{ look: 'pole', x: paw.x * way, y: paw.y, angle: way > 0 ? angle : Math.PI - angle, flip: way < 0 }], lean: { x: 0, y: -up }, up: up * 1.5, wide: up > 0.3 };
  },

  // a letter out of the bag and through the door
  post: (c, t) => {
    const u = folkTurn(t, ROUNDS.post.takes);
    const out = folkHold(Math.min(1, u / 0.7), 4);
    return { paws: [{ x: folkPaw(c, 5), y: 4 - out * 4 }, { x: folkPaw(c, -5), y: 4 }], tools: u < 0.45 ? [{ look: 'letter', x: folkPaw(c, 5), y: 3 - out * 4, behind: c.facing.y < 0 }] : [], lean: { x: 0, y: -out } };
  },

  // ---------- lessons and hobbies ----------

  // telling them all about it, pointing at the board now and then
  teach: (c, t, f) => {
    const { name, u } = folkAct(f, { tell: 4, point: 3 });
    const talk = folkTurn(t, 0.34) < 0.55 && folkTurn(t, 3.2) < 0.75 ? 'talk' : null;
    if (name === 'point') {
      const up = folkHold(u, 5);
      return { paws: [{ x: -8 - up * 2, y: 2 - up * 5 }, { x: 6, y: 3 }], raised: up > 0.5, tools: [{ look: 'pointer', x: -8 - up * 2, y: 2 - up * 5, angle: Math.PI + 0.9 - up * 0.5, flip: true }], face: talk };
    }
    return { paws: [{ x: -6, y: 3 }, { x: 7, y: 2 - folkBump(folkTurn(t, 1.7), 0.1, 0.6) * 3 }], tools: [{ look: 'pointer', x: -6, y: 3, angle: Math.PI * 0.6, flip: true }], lean: { x: folkSwing(t, 6), y: 0 }, face: talk };
  },

  // sat listening, a paw up to ask something, or a look out of the corner of its eye at who's next to it
  listen: (c, t, f) => {
    const { name, u } = folkAct(f, { rest: 7, ask: 2.6, look: 2 });
    if (name === 'ask') {
      const up = folkHold(u, 6);
      return { sits: true, up: up * 1.4, raised: up > 0.5 && !c.facing.x, paws: [{ x: folkPaw(c, 7 + up * 3), y: 2 - up * 11 }, { x: folkLap(c, 6), y: 2 }], lean: { x: 0, y: -up } };
    }
    return { sits: true, paws: [{ x: folkLap(c, -6), y: 2 }, { x: folkLap(c, 6), y: 2 }], lean: { x: name === 'look' ? folkSwing(u, 1) * 1.5 : 0, y: 0 } };
  },

  // dabbing at a canvas, and leaning back from it
  paint: (c, t, f) => {
    const { name, u } = folkAct(f, { dab: 4, look: 2.4 });
    const back = name === 'look' ? folkHold(u, 3) : 0;
    const x = folkPaw(c, 7 - back * 3);
    const y = -1 + folkSwing(t, 0.9) * 2 * (1 - back) + folkSwing(t, 3.7) * 2 + back * 4;
    const way = Math.sign(x) || 1;
    return { paws: [{ x, y }, { x: folkPaw(c, -5), y: 3 }], tools: [{ look: 'brush', x, y, angle: way > 0 ? -0.5 : Math.PI + 0.5, flip: way < 0, behind: c.facing.y < 0 }], lean: { x: 0, y: back } };
  },

  // needles going, a few rows at a time
  knit: (c, t) => {
    const go = folkTurn(t, 9) < 0.8;
    const k = go ? folkSwing(t, 0.55) : 0;
    return { sits: true, paws: [{ x: folkLap(c, -4 + k), y: 1 }, { x: folkLap(c, 4 + k * 0.6), y: 1 - k * 0.7 }], tools: [{ look: 'knitting', x: folkLap(c, 0), y: 1 }], lean: { x: 0, y: go ? 1 : 0 } };
  },

  // a song of their own: big breaths, and a paw out for the long notes
  sing: (c, t) => {
    const u = folkTurn(t, 4.2);
    const out = folkHold(Math.min(1, u / 0.85), 3);
    if (out > 0.95 && folkTurn(t, 2.1) < 0.02) folkPuff(c, 'music-notes', 0, 30);
    return { paws: [{ x: -6 - out * 5, y: 2 - out * 5 }, { x: 6 + out * 5, y: 2 - out * 4 }], lean: { x: folkSwing(t, 4.2) * 1.4, y: -out }, face: u > 0.08 && u < 0.85 && folkTurn(t, 0.7) < 0.7 ? 'talk' : 'shut' };
  },

  // crumbs for the ducks
  feed: (c, t) => {
    const u = folkTurn(t, 3.4);
    const throwing = folkBump(u, 0.35, 0.75);
    if (u > 0.5 && u < 0.53) folkPuff(c, 'crumbs', folkPaw(c, 34), 16);
    return { paws: [{ x: folkPaw(c, 3 + throwing * 8), y: 3 - throwing * 4 }, { x: folkPaw(c, -4), y: 3 }], tools: [{ look: 'bread', x: folkPaw(c, -3), y: 2 }], lean: { x: folkPaw(c, throwing), y: 0 } };
  },

  // tipping it over the flowers and along
  water: (c, t, f) => {
    const way = c.facing.x || 1;
    const u = folkTurn(t, 6);
    const pour = folkHold((u - 0.1) / 0.75, 6);
    const x = (9 + folkSwing(t, 3) * 1.2 * pour) * way;
    if (pour > 0.9 && Math.random() < 14 * f.dt) folkPuff(c, 'watering', (x / way + 10) * 2 * way, 14);
    return { paws: [{ x, y: 1 - pour }, null], tools: [{ look: 'can', x, y: 1 - pour, angle: (way > 0 ? 0 : Math.PI) + way * pour * 0.5, flip: way < 0 }], lean: { x: way * pour, y: 0 } };
  },

  // ---------- taking it easy ----------

  // a line in the water: waiting, a nibble, and now and then a fish
  fish: (c, t, f) => {
    const way = c.facing.x || 1;
    if (t >= f.next) Object.assign(f, { next: t + randomBetween(16, 34) });
    // the last seconds before the next: two dips, up it comes, a look at it, and back out
    const left = f.next - t;
    const nibble = left < 7 && left > 5.4;
    const up = left < 5.4 && left > 1.2 ? easeOut(Math.min(1, (5.4 - left) * 3)) : left <= 1.2 ? left / 1.2 : 0;
    const x = (8 - up * 2) * way;
    const y = 2 - up * 3;
    const angle = -0.42 - up * 0.75;
    f.line = { way, tip: { x: x + Math.cos(angle) * 25 * way, y: y + Math.sin(angle) * 25 }, up, dip: nibble ? Math.max(0, Math.sin(left * 9)) * 2 : folkSwing(t, 3.1) * 0.5, caught: up > 0.3 && left > 1.6 };
    return { paws: [{ x, y }, { x: x - 4 * way, y: y + 1 }], tools: [{ look: 'rod', x, y, angle: way > 0 ? angle : Math.PI - angle, flip: way < 0 }], lean: { x: way * (nibble ? 1 : -up * 1.5), y: 0 }, face: up > 0.5 ? 'laugh' : null, wide: up > 0.1 };
  },

  // three balls in the air, each paw throwing one as the next comes down to it
  juggle: (c, t) => {
    const every = 0.42;
    const at = t / every;
    const paw = (side) => {
      const u = folkTurn(at + (side > 0 ? 1 : 0), 2);
      return { x: side * (6.5 - folkBump(u, 0, 0.5) * 2), y: 1 + Math.cos(u * Math.PI * 2) * 1.6 };
    };
    const tools = ['ball-red', 'ball-gold', 'ball-blue'].map((look, i) => {
      // which throw it's on, and how far through that. the left paw throws the even ones
      const n = Math.floor((at - i) / 3) * 3 + i;
      const u = (at - n) / 2.4;
      const from = n % 2 ? 1 : -1;
      if (u >= 1) {
        const held = paw(-from);
        return { look, x: held.x, y: held.y - 2 };
      }
      return { look, x: lerp(from * 4.5, -from * 8, u), y: -1 - 76 * u * (1 - u) };
    });
    return { paws: [paw(-1), paw(1)], tools, wide: true };
  },

  // throwing a ball back and forth with the nearest other one doing it (meet()), each drawing it on its own throw
  catch: (c, t, f) => {
    const every = 3.4;
    const flight = 0.95;
    const way = c.facing.x || 1;
    const now = folkClock() + (f.place ? every / 2 : 0);
    // seconds since I last let go, and since they did
    const mine = folkTurn(now, every) * every;
    const theirs = folkTurn(now + every / 2, every) * every;
    const wind = mine > every - 0.5 ? easeInOut((mine - every + 0.5) / 0.5) : 0;
    const thrown = mine < 0.35 ? 1 - easeInOut(mine / 0.35) : 0;
    const ready = folkBump(theirs, 0.4, 1.5);
    const hold = { x: (6 - wind * 8 + thrown * 5) * way, y: 2 - wind * 2 - thrown * 4 - ready * 3 };
    const tools = [];
    if (mine < flight && f.gap) {
      const k = mine / flight;
      tools.push({ look: 'ball', x: lerp(9 * way, f.gap - 8 * way, k), y: lerp(-3, 0, k) - 88 * k * (1 - k) });
    } else if (theirs >= flight && theirs < every / 2 + 0.01) tools.push({ look: 'ball', x: hold.x + 2 * way, y: hold.y - 1 });
    return { paws: [hold, { x: hold.x + way, y: hold.y + 2 }], tools, lean: { x: way * (thrown * 2 - wind * 1.5 + ready), y: 0 }, wide: wind + thrown > 0.1, up: folkBump(theirs, 0.75, 1.05) * 2 };
  },

  // swaying along to the song
  watch: (c, t, f) => {
    const beat = Music.beats(Townsfolk.hears);
    return { paws: [null, null], lean: { x: folkSwing(beat, 4) * 1.4, y: 0 }, up: f.mood > 0.7 ? folkBump(folkTurn(beat, 1), 0, 0.5) * 1.5 : 0 };
  },

  // a good quiet look at something: stood back, a paw up against the light, leaning in
  look: (c, t, f) => {
    const { name, u } = folkAct(f, { rest: 6, shade: 3.4, lean: 2.8 });
    const k = folkHold(u, 5);
    if (name === 'shade') return { raised: k > 0.6 && !c.facing.x, paws: [{ x: folkPaw(c, 7 - k), y: 3 - k * 9 }, null], lean: { x: 0, y: -k } };
    if (name === 'lean') return { paws: [null, null], lean: { x: folkPaw(c, k * 1.6), y: k } };
    return { paws: [null, null], lean: { x: folkSwing(t + f.seed, 9) * 0.6, y: 0 } };
  },

  // telling something that can't answer (bees, a tree) all about it, and waiting in case it does
  tell: (c, t, f) => {
    const { name, u } = folkAct(f, { talk: 4.5, listen: 3 });
    if (name === 'listen') return { paws: [null, null], lean: { x: folkPaw(c, folkHold(u, 4) * 1.8), y: 0.6 + folkBump(u, 0.6, 0.85) } };
    const wave = folkBump(folkTurn(t, 1.5), 0.1, 0.7) * 3;
    return { paws: [{ x: folkPaw(c, 7 + wave * 0.6), y: 3 - wave }, null], lean: { x: folkPaw(c, 0.6), y: 0 }, face: folkTurn(t, 0.36) < 0.55 && folkTurn(t, 2.9) < 0.8 ? 'talk' : null };
  },

  // following a game of catch: leaning with the ball (catch), and up in the air for a good one
  cheer: (c, t, f) => {
    const now = folkClock();
    const round = Math.floor(now / 3.4);
    const over = folkBump(folkTurn(now, 3.4), 0.28, 0.62);
    if ((round + Math.floor(f.seed)) % 3 === 0 && over) return { raised: true, up: over * 4, paws: [{ x: -11, y: -3 - over * 5 }, { x: 11, y: -3 - over * 5 }], face: 'laugh' };
    return { paws: [{ x: -4, y: 3 }, { x: 4, y: 3 }], lean: { x: Math.sin(folkTurn(now, 3.4) * Math.PI * 2) * 1.8, y: 0 } };
  },

  // bent over parting the grass, one side and then the other, and up for a scratch of the head
  search: (c, t, f) => {
    const { name, u } = folkAct(f, { low: 5, think: 2.6 });
    const k = folkHold(u, 5);
    if (name === 'think') return { raised: k > 0.6 && !c.facing.x, paws: [{ x: folkPaw(c, 7), y: 3 - k * 10 + folkSwing(t, 0.4) * k }, null], lean: { x: 0, y: 0 } };
    const part = folkSwing(t, 1.3);
    return { paws: [{ x: folkPaw(c, 3 + k * (2 + part * 2)), y: 3 + k * 5 }, { x: folkPaw(c, -3 - k * (part + 1)), y: 3 + k * 5 }], lean: { x: folkPaw(c, folkSwing(t, 5) * 1.5), y: k * 3 } };
  },

  // directing traffic: along you come, one side then the other, and STOP
  direct: (c, t, f) => {
    const { name, u } = folkAct(f, { rest: 2, left: 3, right: 3, stop: 2.2 });
    const k = folkHold(u, 6);
    if (name === 'stop') return { raised: k > 0.5, paws: [{ x: -9 - k, y: 3 - k * 10 }, { x: 7, y: 3 }], lean: { x: 0, y: -k }, face: k > 0.8 && u < 0.6 ? 'talk' : null };
    if (name === 'rest') return { paws: [null, null], lean: { x: folkSwing(u, 1), y: 0 } };
    const side = name === 'left' ? -1 : 1;
    // the arm that's out points where to go, and the other's waving them on
    const point = { x: side * (7 + k * 6), y: 3 - k * 4 };
    const on = { x: -side * (7 - k * (2 + folkSwing(t, 0.7) * 3)), y: 3 - k * 3 };
    return { paws: side < 0 ? [point, on] : [on, point], lean: { x: side * k, y: 0 }, wide: true };
  },

  // waiting for someone: up on its toes to see, a wave, and a shuffle about
  wait: (c, t, f) => {
    const { name, u } = folkAct(f, { rest: 5, toes: 2.8, wave: 2.4, shuffle: 2 });
    const k = folkHold(u, 5);
    if (name === 'toes') return { up: k * 2.5, paws: [{ x: folkPaw(c, 4), y: 3 }, { x: folkPaw(c, -4), y: 3 }], lean: { x: folkSwing(u, 1) * 1.6, y: -k } };
    if (name === 'wave') return { raised: k > 0.5, up: k, paws: [{ x: folkPaw(c, 9) - folkSwing(t, 0.45) * 2 * k, y: 3 - k * 9 }, null], face: k > 0.8 ? 'talk' : null };
    if (name === 'shuffle') return { paws: [null, null], lean: { x: folkSwing(u, 0.5) * 1.2, y: 0 }, frame: Math.floor(u * 6) % 2 ? 1 : 3 };
    return { paws: [null, null] };
  },

  // down for a good sniff of some flowers, and up again happy
  smell: (c, t) => {
    const u = folkTurn(t, 6);
    const down = folkHold(Math.min(1, u / 0.65), 3);
    return { paws: [{ x: folkPaw(c, 4 + down), y: 3 + down * 2 }, { x: folkPaw(c, -4), y: 3 }], lean: { x: folkPaw(c, down * 2.5), y: down * 3 - folkBump(u, 0.68, 0.95) }, face: u > 0.2 && u < 0.9 ? 'shut' : null };
  },

  // sat down: eating what it's bought, or looking about
  sit: (c, t, f) => {
    if (f.holding && FOLK_FOOD.has(f.holding.look)) return { sits: true, ...folkEat(c, f.holding.look, t) };
    const { name, u } = folkAct(f, { rest: 8, look: 4 });
    return { sits: true, paws: [{ x: folkLap(c, -7), y: 2 }, { x: folkLap(c, 7), y: 2 }], lean: { x: name === 'look' ? folkSwing(u, 1) : 0, y: 0 } };
  },
  bench: (c, t, f) => FOLK_DOINGS.sit(c, t, f),
  eat: (c, t, f) => ({ sits: true, ...folkEat(c, f.holding?.look ?? c.type.sells ?? 'bread', t + f.seed) }),
  // stood up with it
  snack: (c, t, f) => folkEat(c, f.holding?.look ?? 'bread', t + f.seed),
  drink: (c, t, f) => ({ sits: true, ...folkEat(c, 'mug', (t + f.seed) * 0.8) }),
  // a page over now and then
  read: (c, t) => {
    const over = folkBump(folkTurn(t, 8), 0.9, 1);
    return { sits: true, paws: [{ x: folkLap(c, -6), y: 1 }, { x: folkLap(c, 6 - over * 7), y: 1 - over * 3 }], tools: [{ look: c.facing.x ? 'book-side' : 'book', x: folkLap(c, 0) + 3 * c.facing.x, y: 0, flip: c.facing.x < 0 }], lean: { x: 0, y: 1 } };
  },
  // breathing slow and deep
  doze: (c, t) => ({ sits: true, paws: [{ x: folkLap(c, -4), y: 2 }, { x: folkLap(c, 4), y: 2 }], lean: { x: 0, y: folkTurn(t, 4.4) < 0.45 ? 0 : 1 }, face: 'shut' }),

  // paws out to a fire, and a rub of them
  warm: (c, t, f) => {
    const { name } = folkAct(f, { out: 5, rub: 2 });
    const x = name === 'rub' ? 1.5 : 4;
    const k = name === 'rub' ? folkSwing(t, 0.35) : folkSwing(t, 2.6) * 0.5;
    if (c.facing.x) return { paws: [{ x: 8 * c.facing.x, y: 1 + k }, { x: (8 - x / 2) * c.facing.x, y: 2 - k }], lean: { x: c.facing.x, y: 0 } };
    return { paws: [{ x: -x, y: 1 + k }, { x, y: 1 - k }], lean: { x: 0, y: 0 } };
  },

  // up with both arms, a big yawn, and shaking it off
  stretch: (c, t, f) => {
    const { name, u } = folkAct(f, { rest: 3, up: 3.2, side: 2.4 });
    const k = folkHold(u, 3);
    if (name === 'up') return { raised: k > 0.5, paws: [{ x: -8 - k * 3, y: 3 - k * 11 }, { x: 8 + k * 3, y: 3 - k * 11 }], lean: { x: 0, y: -k * 2 }, face: k > 0.6 ? 'talk' : 'shut' };
    if (name === 'side') return { paws: [{ x: -7, y: 3 }, { x: 7, y: 3 }], lean: { x: folkSwing(u, 0.5) * 2, y: 0 }, wide: true };
    return { paws: [null, null], face: f.mood > 0.5 ? 'shut' : null };
  },

  // stood about, looking round
  idle: (c, t, f) => {
    const { name, u } = folkAct(f, { rest: 5, look: 3 });
    return { paws: [null, null], lean: { x: name === 'look' ? folkSwing(u, 1) : 0, y: 0 } };
  },

  // paw up beside its head, side to side from the elbow
  wave: (c, t) => ({ raised: true, paws: [{ x: -11 - folkSwing(t, 0.45) * 2, y: -6 }, null], face: 'talk' }),
};

// ---------- what they're up to ----------

const Townsfolk = {
  // the map it's for, where there's something to do on it (objects' visit), each { x, y (feet), faces, does, sells, by
  // (who's there or on their way) }, and how hard each tile is to walk on (costOf())
  map: null,
  spots: [],
  costs: null,
  // the frame the last route was worked out on, since each takes a moment
  routed: -1,
  // the map's song, the one that's playing now (its night one after dark), and what's on screen (camera.view())
  song: '',
  hears: '',
  view: null,

  // every frame the game runs (sketch.js), before the npcs
  update(dt, map) {
    this.song = lookOf(map).music; // atmosphere.js
    this.hears = Music.wanted(lookOf(map), Lighting.hourOn(map)); // music.js
    this.view = gameCamera.view();
    if (this.map !== map || this.objects !== map.objects || this.count !== map.objects.length) {
      this.learn(map);
      Routines.map = null;
    }
    Routines.update(dt, map); // routines.js
  },

  learn(map) {
    // how hard it is to walk on is worked out now if anyone will, as it takes a few ms
    const strolls = map.npcSpawns.some((spawn) => spawn.day || NPC_TYPES[spawn.type]?.does === 'stroll');
    Object.assign(this, { map, objects: map.objects, count: map.objects.length, costs: strolls ? this.costOf(map) : null });
    this.spots = this.spotsOf(map);
  },

  // the map's been changed, so it's looked over again (the editor)
  forget() {
    this.map = null;
  },

  // every place by an object on map where something's done (visit, objects.js)
  spotsOf: (map) => map.builtObjects().flatMap((obj) => {
    const type = OBJECT_TYPES[obj.type];
    const x = (obj.col + type.width / 2) * TILE;
    const y = (obj.row + type.height) * TILE;
    return (type.visit ?? []).map(([dx, dy, faces = 'up', does = 'browse', seat = does === 'bench' ? FOLK_SIT.bench : 0]) => ({ obj, x: x + dx, y: y + dy, faces, does, seat, sells: type.sells, by: null }));
  }),

  // has c got something to do?
  busy: (c) => Boolean(c.day || c.type.does),

  // the place by an object (a bench, behind a stall) that's at x, y, or undefined
  spotAt(x, y) {
    return this.spots.find((s) => Math.hypot(s.x - x, s.y - y) < ROUTINE.near);
  },

  // c's done with the place it was at, so it's free, unless somebody's taken over there already
  leave(c, f) {
    for (const place of [f.spot, f.job]) if (place?.by === c) place.by = null;
    Object.assign(f, { spot: null, job: null });
  },

  // an npc's controls this frame (Npc.think())
  think(c, world, dt) {
    const f = c.folk;
    if (!f) return STAND_STILL;
    f.dt = dt;
    f.t += dt;
    f.song = this.song;
    f.lantern = false;
    // how they're feeling, now and then
    if (f.t > f.moodAt) Object.assign(f, { moodAt: f.t + randomBetween(3, 9), mood: Math.random() });
    // talked to, they stop and turn, though whoever's sat or behind something stays as they are
    if (Dialogue.active && Dialogue.npc === c && !f.door) {
      const face = Dialogue.shown < Dialogue.currentLine().length ? this.mouth(f) : null;
      const still = f.placed && (f.sat || f.stop.does === 'vend' || f.pose?.sits);
      f.pose = { paws: still && !f.pose?.sits ? [{ x: -7, y: 3 }, { x: 7, y: 3 }] : [null, null], sits: f.pose?.sits, face };
      f.hop = 0;
      return { ...STAND_STILL, aim: still ? this.ahead(c, f.faces) : world.players[0] ?? null };
    }
    // stopped on their way for a chat (chatter.js), though not with a little one tagging along, who can keep up
    const other = this.wandering(c) && !f.door ? Chatter.talkOf(c)?.who.find((o) => o !== c && !this.isAfter(o, c)) : null;
    if (other) {
      f.pose = { ...(f.holding ? folkCarry(c, f.holding.look) : { paws: [null, null] }), face: Chatter.mouthing(c) ? this.mouth(f) : null };
      return { ...STAND_STILL, aim: { x: other.x, y: other.y } };
    }
    const going = Routines.go(c, f, world);
    const controls = going ?? this.act(c, f, world);
    // a lantern after dark, with nothing else in their paws
    if (c.lantern && Lighting.darkness > 0.45 && !f.door && (!f.holding || f.holding.tool) && !(f.stop.does === 'lamps' && !f.heading) && (!f.placed || LANTERN_DOINGS.has(f.stop.does))) Object.assign(f, { lantern: true, pose: null });
    return controls;
  },

  // on with whatever it's got to
  act(c, f, world) {
    const { does } = f.stop;
    if (does === 'stroll') return this.stroll(c, f, world);
    if (does === 'tag') return this.tag(c, f, world);
    if (does === 'trail') return this.trail(c, f, world);
    if (does === 'patrol') return this.patrol(c, f, world);
    if (isRound(f.stop)) return this.round(c, f, world);
    f.placed = true;
    f.sat = false;
    this.work(c, f, does, world);
    return { ...STAND_STILL, aim: this.ahead(c, f.faces) };
  },

  // is it up on a stage (objects' climb)? the band don't talk up there, to you or each other (dialogue.js, chatter.js)
  onStage(c, map) {
    const [col, row] = [map.colAt(c.x), map.rowAt(c.y + c.h / 2 - 0.01)];
    return map.objects.some((obj) => OBJECT_TYPES[obj.type].climb?.some(([x, y, w, h]) => col >= obj.col + x && col < obj.col + x + w && row >= obj.row + y && row < obj.row + y + h));
  },

  // out and about rather than stood at something
  wandering: (c) => Boolean(c.folk && (!c.folk.placed && c.folk.stop?.does !== 'tag')),

  // is c a little one following o?
  isAfter: (c, o) => c.folk?.stop?.does === 'trail' && [o.type.name, o.label].includes(c.folk.stop.who ?? c.type.trails),

  followed(c, f, among) {
    return among.find((o) => o !== c && this.isAfter(c, o));
  },

  // a newcomer's state. seed keeps each out of step with the rest
  meet(c) {
    const seed = Math.random() * 10;
    const { does, faces, seat } = c.type;
    const stops = c.day ?? [{ at: 0, does, faces, seat, fixed: true }];
    return { t: seed * 3, seed, dt: 0, stops, at: 0, stop: stops[0], faces: faces ?? 'down', home: { x: c.x, y: c.y }, pose: null, mood: 0, moodAt: 0, place: 0, next: seed * 3 + randomBetween(10, 24), waved: -Infinity };
  },

  // who it's chatting or playing catch with: the others nearby doing it too, in order from the left. again every second or
  // so, as they come and go
  gather(c, f, does, world) {
    if (f.t < f.groupAt) return;
    f.groupAt = f.t + 1;
    const group = world.npcs.filter((o) => o.folk?.placed && o.folk.stop.does === does && Math.hypot(o.x - c.x, o.y - c.y) < (does === 'catch' ? 260 : 70)).sort((a, b) => a.x - b.x || a.y - b.y);
    const other = group.find((o) => o !== c);
    Object.assign(f, { group: Math.max(2, group.length), place: Math.max(0, group.indexOf(c)), gap: other ? (other.x - c.x) / ART_SCALE : null });
  },

  // a point straight ahead, for facing that way
  ahead: (c, faces) => ({ x: c.x + (faces === 'left' ? -99 : faces === 'right' ? 99 : 0), y: c.y + (faces === 'up' ? -99 : faces === 'down' ? 99 : 0) }),

  // at something: its pose, stopping to wave as you come by
  work(c, f, does, world) {
    const you = world.players[0];
    const now = folkClock();
    if (you && now - f.waved > FOLK.waves && f.faces === 'down' && ['vend', 'idle', 'wait', 'sit', 'bench'].includes(does) && Math.hypot(you.x - c.x, you.y - c.y) < 110) f.waved = now;
    if (does === 'chat' || does === 'catch') this.gather(c, f, does, world);
    if (!this.seen(c)) return;
    f.pose = now - f.waved < 1.5 ? { ...FOLK_DOINGS.wave(c, now - f.waved), sits: does === 'sit' || does === 'bench' } : FOLK_DOINGS[does]?.(c, f.t - (f.began ?? 0), f) ?? null;
    if (f.pose && f.holding && HOLDING_DOINGS.has(does)) Object.assign(f.pose, folkCarry(c, f.holding.look), { raised: false });
    // saying something of their own (chatter.js)
    if (f.pose && Chatter.mouthing(c)) f.pose.face ??= this.mouth(f);
  },

  // is it near enough the screen to be worth working out, with its shadow?
  seen(c) {
    const view = this.view ?? gameCamera.view();
    return c.x > view.left - TILE * 3 && c.x < view.right + TILE * 3 && c.y > view.top - TILE * 3 && c.y < view.bottom + TILE * 3;
  },

  // open and shut while they talk
  mouth: (f) => (folkTurn(f.t, 0.3) < 0.5 ? 'talk' : null),

  // ---------- strolling ----------

  stroll(c, f, world) {
    // put away in the end
    if (f.holding && f.t - f.holding.since > FOLK.carries) f.holding = null;
    // somebody whose place it is got there first, so somewhere else
    if (f.route && f.spot && f.spot.by !== c) Object.assign(f, { spot: null, route: null });
    if (f.spot && !f.route) {
      // there: whatever there is to do
      f.faces = f.spot.faces;
      f.sat = f.spot.does === 'sit' || f.spot.does === 'bench';
      f.seat = f.spot.seat;
      f.placed = true;
      this.work(c, f, f.spot.does, world);
      if (f.t < f.leaves) return { ...STAND_STILL, aim: this.ahead(c, f.faces) };
      if (f.spot.sells && !f.holding && Math.random() < 0.75) f.holding = { look: f.spot.sells, since: f.t };
      else if (f.sat && f.holding && FOLK_FOOD.has(f.holding.look)) f.holding = null;
      this.leave(c, f);
      f.sat = false;
    }
    f.placed = false;
    f.free = true;
    const move = f.route ? this.follow(c, f, world) : null;
    // carried the way they're facing once they've turned, so after the step
    f.pose = f.holding ? folkCarry(c, f.holding.look) : null;
    if (move) return move;
    if (!f.route) {
      this.setOff(c, f, world);
      return STAND_STILL;
    }
    f.route = null;
    f.leaves = f.t + randomBetween(...FOLK.stays);
    f.act = null;
    return STAND_STILL;
  },

  // picks somewhere free and works out the way, one of them a frame
  setOff(c, f, world) {
    if (this.routed === frameCount || f.t < (f.tryAt ?? 0)) return;
    f.tryAt = f.t + 0.5;
    const feet = c.y + c.h / 2;
    const spot = this.somewhere(c, f, { x: f.stop.x ?? c.x, y: f.stop.y ?? feet });
    if (!spot) return;
    this.routed = frameCount;
    const route = this.route(world.map, c.x, feet, spot.x, spot.y);
    if (!route) return;
    spot.by = c;
    Object.assign(f, { spot, last: spot, route });
  },

  // somewhere free for a stroller to go next, near at (their stop, or where they are), or null
  somewhere(c, f, at) {
    // sitting down's mostly for eating what they've bought
    const wants = (s) => (s.does !== 'sit' && s.does !== 'bench') || (f.holding && FOLK_FOOD.has(f.holding.look)) || Math.random() < 0.3;
    // behind a stall is only for whoever keeps it, and there's nothing to see at one that's shut
    const calm = this.hears !== this.song;
    const free = this.spots.filter((s) => !s.by && s !== f.last && !KEPT.has(s.does) && !(calm && LIVELY.has(s.does)) && !Routines.shut(s.obj) && Math.hypot(s.x - at.x, s.y - at.y) < (f.stop.roams ?? FOLK.roams) * TILE && wants(s));
    return free[Math.floor(Math.random() * free.length)] ?? null;
  },

  // along its route a step: the controls to walk it, or null once it's there. they keep to the right of the way, and
  // lean round you
  follow(c, f, world) {
    c.speed = FOLK.speed * (c.pace ?? 1);
    const feet = c.y + c.h / 2;
    const { route } = f;
    const { map } = world;
    const before = f.still ?? 0;
    f.still = f.was && Math.hypot(c.x - f.was.x, feet - f.was.y) < 0.1 ? before + (f.dt ?? 0) : 0;
    f.was = { x: c.x, y: feet };
    if (before <= FOLK.stuck && f.still > FOLK.stuck && route.length) {
      const way = this.route(map, c.x, feet, route[0].x, route[0].y);
      if (way) route.splice(0, 1, ...way);
      route.from = null;
    }
    while (route.length) {
      const at = route[0];
      const last = route.length === 1;
      const from = route.from ??= { x: c.x, y: feet };
      const long = Math.hypot(at.x - from.x, at.y - from.y) || 1;
      const way = { x: (at.x - from.x) / long, y: (at.y - from.y) / long };
      const left = Math.hypot(at.x - c.x, at.y - feet);
      // over to the right of it, but back in for the last few steps
      const lane = last ? Math.min(FOLK.lane, left * 0.3) : FOLK.lane;
      const to = { x: at.x - way.y * lane, y: at.y + way.x * lane };
      const passed = (c.x - at.x) * way.x + (feet - at.y) * way.y > (last ? 4 : -4);
      if (passed || (last && left < 3)) {
        route.shift();
        route.from = at;
        continue;
      }
      const far = Math.hypot(to.x - c.x, to.y - feet) || 1;
      let dx = (to.x - c.x) / far;
      let dy = (to.y - feet) / far;
      const you = world.players[0];
      if (you) {
        const [px, py] = [you.x - c.x, you.y + you.h / 2 - feet];
        const off = Math.hypot(px, py);
        if (off < FOLK.room && px * dx + py * dy > -6) {
          // whichever side of you it's already nearer
          const side = py * dx - px * dy > 0 ? -1 : 1;
          const push = 1.2 * (1 - off / FOLK.room);
          [dx, dy] = [dx - dy * side * push, dy + dx * side * push];
        }
      }
      // onto a seat or in behind a counter, which are in the things they belong to
      f.into = f.still > FOLK.stuck * 2 || (last && left < TILE * 1.5 && this.blocked(map, at.x, at.y));
      // something sticks out into their side of the way, so back to the middle, which is clear
      if (!f.into && this.blocked(map, c.x + dx * 6, feet + dy * 6)) {
        const along = Math.min(long, (c.x - from.x) * way.x + (feet - from.y) * way.y + 12);
        dx = from.x + way.x * along - c.x;
        dy = from.y + way.y * along - feet;
      }
      return { move: folkWay(dx, dy), aim: null, attack: false };
    }
    return null;
  },

  // ---------- the little ones ----------

  // one's "it" and goes after the nearest, who runs for it. caught, they swap over and have a giggle
  tag(c, f, world) {
    f.pose = null;
    const friends = world.npcs.filter((o) => o.folk?.stop.does === 'tag' && o.folk.placed && Math.hypot(o.folk.home.x - f.home.x, o.folk.home.y - f.home.y) < 200);
    if (!friends.some((o) => o.folk.it)) f.it = true;
    const giggling = f.giggles > f.t;
    f.hop = giggling ? Math.abs(Math.sin(f.t * 11 + f.seed)) * 3 : 0;
    const others = friends.filter((o) => o !== c && (f.it || o.folk.it));
    if (giggling || !others.length) return STAND_STILL;
    const gap = (o) => Math.hypot(o.x - c.x, o.y - c.y);
    const near = others.reduce((a, b) => (gap(b) < gap(a) ? b : a));
    const far = gap(near) || 1;
    const [dx, dy] = [(near.x - c.x) / far, (near.y - c.y) / far];
    if (f.it) {
      c.speed = FOLK.chasing;
      if (far > 20) return { move: folkWay(dx, dy), aim: null, attack: false };
      f.it = false;
      near.folk.it = true;
      for (const o of friends) o.folk.giggles = o.folk.t + randomBetween(0.9, 1.3);
      // a head start
      near.folk.giggles += 0.7;
      return STAND_STILL;
    }
    // away from it, quicker the nearer it is, and round rather than out of the garden. nobody bothers while it's miles off
    if (far > 150) return STAND_STILL;
    c.speed = FOLK.chasing * (far < 60 ? 0.97 : 0.8);
    const [hx, hy] = [f.home.x - c.x, f.home.y - c.y];
    const away = Math.hypot(hx, hy) || 1;
    const back = Math.min(1.6, away / 90);
    const turn = f.seed > 5 ? 0.5 : -0.5;
    return { move: folkWay(-dx - dy * turn + (hx / away) * back, -dy + dx * turn + (hy / away) * back), aim: null, attack: false };
  },

  // behind whoever it's with, in their footsteps, and stood by them when they stop. indoors after them too
  trail(c, f, world) {
    f.pose = null;
    f.placed = false;
    f.free = true;
    const who = this.followed(c, f, world.map.npcs ?? world.npcs);
    if (!who) return STAND_STILL;
    const path = (f.path ??= []);
    const there = { x: who.x, y: who.y + who.h / 2 };
    const feet = c.y + c.h / 2;
    const off = Math.hypot(there.x - c.x, there.y - feet);
    // a long way behind (just out of school), it finds its own way to them
    if (off > TILE * 7 && !path.length) {
      if (!f.route && this.routed !== frameCount) {
        this.routed = frameCount;
        f.route = this.route(world.map, c.x, feet, there.x, there.y);
      }
      const move = f.route && this.follow(c, f, world);
      if (move) return move;
      f.route = null;
      return STAND_STILL;
    }
    f.route = null;
    if (who.indoors) {
      // close enough to have gone in with them
      if (off < 20 || !path.length) {
        Object.assign(c, { x: there.x, y: there.y - c.h / 2 });
        f.door = { obj: Routines.doorAt(there.x, there.y)?.obj ?? null, out: false, t: 0 };
        f.path = null;
        return STAND_STILL;
      }
    } else if (!path.length || Math.hypot(there.x - path.at(-1).x, there.y - path.at(-1).y) > 8) path.push(there);
    while (path.length > 1 && Math.hypot(path[0].x - c.x, path[0].y - feet) < 9) path.shift();
    if (path.length > 80) path.shift();
    // sets off a moment after them, not the instant they do
    f.going = who.indoors || off > 44 || (f.going && off > 28);
    if (!f.going) return { ...STAND_STILL, aim: this.ahead(c, 'down') };
    c.speed = off > 80 ? FOLK.chasing : FOLK.trotting;
    return { move: folkWay(path[0].x - c.x, path[0].y - feet), aim: null, attack: false };
  },

  // ---------- on their rounds ----------

  // to the nearest lamp or door that's left and on to the next, till they're all done and there's time to wander about
  round(c, f, world) {
    const { does } = f.stop;
    const done = (f.done ??= new Set());
    f.free = true;
    if (f.job && !f.route) {
      const { job } = f;
      const u = (f.t - f.began) / ROUNDS[does].takes;
      Object.assign(f, { placed: true, sat: false, faces: job.faces });
      if (u >= ROUNDS[does].done && !done.has(job)) {
        done.add(job);
        if (does === 'lamps') Routines.light(job);
      }
      if (u < 1) {
        this.work(c, f, does, world);
        return { ...STAND_STILL, aim: this.ahead(c, f.faces) };
      }
      this.leave(c, f);
      f.began = null;
    }
    f.placed = false;
    const at = { x: f.stop.x ?? c.home.x, y: f.stop.y ?? c.home.y };
    const feet = c.y + c.h / 2;
    const far = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
    if (!f.job) {
      const left = Routines.jobsOf(does).filter((job) => !job.by && !job.on && !done.has(job) && far(job, at) < f.stop.roams * TILE);
      if (!left.length) {
        if (f.holding?.tool) f.holding = null;
        return this.stroll(c, f, world);
      }
      if (this.routed !== frameCount) {
        this.routed = frameCount;
        const here = { x: c.x, y: feet };
        const job = left.reduce((a, b) => (far(b, here) < far(a, here) ? b : a));
        f.route = this.route(world.map, c.x, feet, job.x, job.y);
        if (f.route) {
          Object.assign(f, { job, wick: job.wick });
          job.by = c;
        } else done.add(job);
      }
    }
    const move = f.route ? this.follow(c, f, world) : null;
    c.speed = FOLK.trotting * (c.pace ?? 1);
    f.pose = f.holding ? folkCarry(c, f.holding.look) : null;
    if (move) return move;
    if (f.route) Object.assign(f, { route: null, began: f.t });
    return STAND_STILL;
  },

  // from one of its points to the next and back to where it started, round and round, with a look about at each
  patrol(c, f, world) {
    f.placed = false;
    f.free = true;
    f.pose = f.holding ? folkCarry(c, f.holding.look) : null;
    if (f.t < f.looks) return { ...STAND_STILL, aim: this.ahead(c, ['down', 'left', 'right'][Math.floor((f.looks - f.t) / 1.2) % 3]) };
    const points = [...(f.stop.via ?? []), [f.stop.x ?? c.home.x, f.stop.y ?? c.home.y]];
    if (!f.route) {
      if (this.routed === frameCount || points.length < 2) return STAND_STILL;
      this.routed = frameCount;
      f.leg = ((f.leg ?? -1) + 1) % points.length;
      const [x, y] = points[f.leg];
      f.route = this.route(world.map, c.x, c.y + c.h / 2, x, y) ?? [];
    }
    const move = this.follow(c, f, world);
    if (move) return move;
    Object.assign(f, { route: null, looks: f.t + randomBetween(2.4, 4.8) });
    return STAND_STILL;
  },

  // ---------- finding the way ----------

  // is there something solid where someone's feet would be at x, y? the tiles they can't walk on, and what's drawn a
  // different size to its tiles by its hitbox (TileMap.posts)
  blocked(map, x, y) {
    const costs = (this.costs ??= this.costOf(map));
    const [w, h] = FOLK.feet;
    const box = { x: x - w / 2, y: y - h, w, h };
    for (let row = map.rowAt(box.y); row <= map.rowAt(y - 0.01); row++) {
      for (let col = map.colAt(box.x); col <= map.colAt(box.x + w - 0.01); col++) {
        const i = (row - map.top) * map.cols + col - map.left;
        if (!costs[i] && !map.postCells?.has(i)) return true;
        if (costs.posts.get(i)?.some((post) => boxesOverlap(box, post))) return true;
      }
    }
    return false;
  },

  // how hard each tile is to walk across: paving, dirt and boards are easiest, then grass, flowers are gone round, and
  // it's a bit harder right beside things, so they keep clear of them. 0 can't be walked on
  costOf(map) {
    const { cols, rows } = map;
    const costs = new Float32Array(cols * rows);
    // the hitboxes over each tile (blocked())
    costs.posts = new Map();
    for (const post of map.posts ?? []) {
      for (let row = map.rowAt(post.y); row <= map.rowAt(post.y + post.h - 0.01); row++) {
        for (let col = map.colAt(post.x); col <= map.colAt(post.x + post.w - 0.01); col++) {
          const i = (row - map.top) * cols + col - map.left;
          costs.posts.set(i, [...(costs.posts.get(i) ?? []), post]);
        }
      }
    }
    // flowers, and what stands there without being solid: gone round if it can be (toadstools, a line of washing), and
    // never walked through if it's got a base (a stool, stones)
    const planted = new Set();
    const based = new Set();
    // and where a hitbox sticks out past its own tiles (a fountain's rim)
    for (const i of costs.posts.keys()) if (!map.postCells.has(i)) planted.add(i);
    for (const obj of map.objects) {
      const type = OBJECT_TYPES[obj.type];
      if (!type.plant && (type.solid || !type.standing || type.shadow === 'none')) continue;
      const on = !type.plant && type.shadowDepth ? based : planted;
      for (let r = 0; r < (type.height ?? 1); r++) for (let c = 0; c < (type.width ?? 1); c++) on.add((obj.row + r - map.top) * cols + obj.col + c - map.left);
    }
    // solid things they can get up on (objects' climb), where nothing else is stood on top
    const up = new Set();
    const within = (obj, areas, each) => {
      for (const [c, r, wide, high] of areas) for (let y = 0; y < high; y++) for (let x = 0; x < wide; x++) each(`${obj.col + c + x},${obj.row + r + y}`);
    };
    for (const obj of map.objects) within(obj, OBJECT_TYPES[obj.type].climb ?? [], (at) => up.add(at));
    if (up.size) for (const obj of map.objects) {
      const type = OBJECT_TYPES[obj.type];
      if (type.solid && !type.climb) within(obj, [[0, 0, type.width, type.height]], (at) => up.delete(at));
    }
    const open = (col, row) => {
      const tile = map.footing(col, row);
      return tile && !tile.liquid && !tile.pit && !tile.damagePerSecond && !tile.damagePerStep && (!map.isSolid(col, row) || up.has(`${col},${row}`)) && !based.has((row - map.top) * cols + col - map.left);
    };
    for (let i = 0; i < costs.length; i++) {
      const col = (i % cols) + map.left;
      const row = Math.floor(i / cols) + map.top;
      if (!open(col, row) || map.warpAt(col, row)) continue;
      let cost = ['grass', 'lawn'].includes(map.get(col, row).name) ? FOLK.ground : 1;
      if (planted.has(i)) cost += FOLK.planted;
      for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!open(col + x, row + y)) cost += 0.6;
      costs[i] = cost;
    }
    return costs;
  },

  // the way from x, y to tx, ty (feet, world px) as points to walk to, or null if there isn't one. dijkstra's with a heap
  // over the tiles, towards the end first (a*), then only the ones where it turns. worked out from the far end, so it comes out in order
  route(map, x, y, tx, ty) {
    const costs = (this.costs ??= this.costOf(map));
    const { cols, rows, left, top } = map;
    const index = (px, py) => (map.rowAt(py) - top) * cols + map.colAt(px) - left;
    const [start, end] = [index(tx, ty), index(x, y)];
    const best = new Float64Array(costs.length).fill(Infinity);
    const from = new Int32Array(costs.length).fill(-1);
    if (best[start] === undefined || best[end] === undefined) return null;
    // where they start or end up can be in something, like a seat or behind a counter. then the tile they step out to is
    // the open one they're nearest, and only through it to the front or back if both sides are shut
    const outOf = (at, px, py) => {
      if (costs[at]) return -1;
      const [fx, fy] = [px / TILE - Math.floor(px / TILE), py / TILE - Math.floor(py / TILE)];
      const sides = [[at - cols, fy > 0.5 ? 2 : fy], [at + cols, fy > 0.5 ? 1 - fy : 2], [at - 1, fx], [at + 1, 1 - fx]].filter(([to]) => costs[to]);
      return sides.sort((a, b) => a[1] - b[1])[0]?.[0] ?? -1;
    };
    const [startOut, endOut] = [outOf(start, tx, ty), outOf(end, x, y)];
    // the least it could still be, all on paving
    const [endC, endR] = [end % cols, Math.floor(end / cols)];
    const least = (c, r) => {
      const [dc, dr] = [Math.abs(c - endC), Math.abs(r - endR)];
      return Math.max(dc, dr) + (Math.SQRT2 - 1) * Math.min(dc, dr);
    };
    const heap = [[0, start]];
    const done = new Uint8Array(costs.length);
    best[start] = 0;
    while (heap.length) {
      const [, at] = folkHeapPop(heap);
      if (at === end) break;
      if (done[at]) continue;
      done[at] = 1;
      const far = best[at];
      const c = at % cols;
      const r = (at - c) / cols;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if ((!dc && !dr) || c + dc < 0 || c + dc >= cols || r + dr < 0 || r + dr >= rows) continue;
          const to = at + dr * cols + dc;
          if ((at === start && startOut >= 0 && to !== startOut) || (to === end && endOut >= 0 && at !== endOut)) continue;
          const cost = costs[to] || (to === end ? 1 : 0);
          // not round a corner they'd clip
          if (!cost || (dc && dr && !(costs[at + dc] && costs[at + dr * cols]))) continue;
          const next = far + cost * (dc && dr ? Math.SQRT2 : 1);
          if (next >= best[to]) continue;
          best[to] = next;
          from[to] = at;
          folkHeapPush(heap, [next + least(c + dc, r + dr), to]);
        }
      }
    }
    if (from[end] < 0 && end !== start) return null;
    const route = [];
    let way = 0;
    for (let at = end; at !== start; at = from[at]) {
      const step = from[at] - at;
      // and right beside where they start and end up, which can be in something (a seat), so they get in and out straight
      if (at !== end && (step !== way || from[at] === start || (at === from[end] && !costs[end]))) route.push({ x: (left + (at % cols) + 0.5) * TILE, y: (top + Math.floor(at / cols) + 0.5) * TILE });
      way = step;
    }
    route.push({ x: tx, y: ty });
    return route;
  },

  // ---------- drawing ----------

  // c's body with what it's holding, in world positions (Npc.drawBody()). plain draws it the way everyone is
  draw(c, plain) {
    const f = c.folk;
    const up = (f.hop ?? 0) + (f.pose?.up ?? 0) + (f.pose?.sits ? f.seat ?? 0 : 0);
    if (f.door) return this.drawInDoor(c, f.door, plain);
    // drawn a few times a frame, for its light and shadow too. not worked out every frame on a slow computer
    // (graphics.js), unless it's turned round
    const row = artRow({ directions: 4 }, c.facing);
    if (f.posedAt !== frameCount && (!f.pose || !f.posed || f.posedRow !== row || (frameCount + Math.floor(f.seed * 7)) % Graphics.now.poseEvery === 0)) {
      Object.assign(f, { posedAt: frameCount, posedRow: row, posed: f.pose && posedPicture(c) }); // poses.js
    }
    const { posed } = f;
    if (up) {
      push();
      translate(0, -Math.round(up) * ART_SCALE);
    }
    if (posed) this.drawPosed(c, f, posed);
    else if (f.pose?.sits) this.drawLow(c, plain);
    else plain();
    if (up) pop();
  },

  // sat down in a body that hasn't got poses, like the little ones': lower, with its feet out of sight
  // shortcut: right from behind and the sides. facing you it has no soles till its body gets poses (poses.js)
  drawLow(c, plain) {
    const bottom = c.y + c.h / 2;
    push();
    drawingContext.beginPath();
    drawingContext.rect(c.x - TILE * 2, bottom - TILE * 4, TILE * 4, TILE * 4);
    drawingContext.clip();
    translate(0, FOLK_SIT.low * ART_SCALE);
    plain();
    pop();
  },

  // going up into a doorway or coming down out of it, less and less of them in the dark of it
  drawInDoor(c, door, plain) {
    const u = constrain(door.t / ROUTINE.door, 0, 1);
    const inside = easeInOut(door.out ? 1 - u : u);
    const ctx = drawingContext;
    push();
    ctx.globalAlpha *= constrain((1 - inside) * 2.5, 0, 1);
    translate(0, -Math.round((inside * ROUTINE.step) / ART_SCALE) * ART_SCALE);
    plain();
    pop();
  },

  drawPosed(c, f, { body, over }) {
    const { pose } = f;
    const bottom = c.y + c.h / 2;
    const row = artRow({ directions: 4 }, c.facing);
    const sunk = pose.sits ? FOLK_SIT.down[row === 3 ? 1 : 0] : 0;
    const tools = pose.tools ?? [];
    // with their back to us it's all in front of them, out of sight or behind
    for (const tool of tools) if (tool.behind || row === 3) this.drawTool(c, tool, sunk);
    drawPose(pose.sits ? folkSeated(body, row) : body, c.x, bottom);
    if (row === 3) return;
    const sideOn = pose.sits && row !== 0;
    if (sideOn) drawPose(folkLegs(c, row), c.x, bottom);
    const blinks = folkTurn(f.t + f.seed, 3.7 + f.seed * 0.2) < 0.035;
    const face = pose.face ?? (blinks ? 'shut' : null);
    if (face) this.drawFace(c, face, row, f, sunk);
    if (f.line) this.drawLine(c, f.line);
    const shaft = ({ look }) => FOLK_TOOLS[look].shaft;
    const held = tools.filter((tool) => !tool.behind && shaft(tool));
    for (const tool of held) this.drawTool(c, tool, sunk);
    // the arms in front are on the body too, so they're only drawn again over something
    if (face || f.line || held.length || sideOn) drawPose(pose.sits ? folkSeated(over, row) : over, c.x, bottom);
    for (const tool of tools) if (!tool.behind && !shaft(tool)) this.drawTool(c, tool, sunk);
    // facing you, their feet are out in front of all that
    if (pose.sits && !sideOn) drawPose(folkSoles(c), c.x, bottom);
  },

  // a tool turned to its angle (gunSprite() in guns.js, in steps), on the same px as their picture
  drawTool(c, { look, x, y, angle = 0, flip = false }, sunk) {
    // one held straight out to the left is its picture the other way round, not upside down
    drawGunSprite(gunSprite(look, angle === 0 && flip ? Math.PI : angle, flip), Math.round(x), Math.round(y + sunk), Math.round(c.x), Math.round(c.y));
  },

  // over its own face, going up and down with it
  drawFace(c, kind, row, f, sunk) {
    const { look } = c.settings;
    const sheet = look && lookSheet(look, true); // looks.js
    const at = f.drawn;
    if (!sheet || !at) return;
    const bob = (sheet.part.bob[at.frame] ?? 0) + (row === 0 && at.frame % 2 ? 1 : 0);
    const k = ART_SCALE;
    const box = snapBox(Math.round(c.x) + (at.lean.x - 11) * k, Math.round(c.y + c.h / 2) + (at.lean.y - bob - 32 + sunk) * k, 22 * k, 16 * k); // art.js
    const ctx = drawingContext;
    const smooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(folkFace(kind, row, sheet.colours), box.x, box.y, box.w, box.h);
    ctx.imageSmoothingEnabled = smooth;
  },

  // the fishing line from the end of the rod to its float, or the fish that's on it, a picture px at a time
  drawLine(c, { way, tip, up, dip, caught }) {
    const ctx = drawingContext;
    const at = (x, y) => [onArtGrid(c.x + x * ART_SCALE), onArtGrid(c.y + y * ART_SCALE)];
    const end = { x: lerp(46 * way, tip.x - 4 * way, up), y: lerp(17 + dip, tip.y + 13, up) };
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    const steps = 26;
    for (let i = 0; i <= steps; i++) {
      const k = i / steps;
      const [x, y] = at(lerp(tip.x, end.x, k), lerp(tip.y, end.y, k) + Math.sin(k * Math.PI) * 5 * (1 - up));
      ctx.fillRect(x, y, ART_SCALE, ART_SCALE);
    }
    if (caught) {
      this.drawTool(c, { look: 'fish', x: end.x, y: end.y, angle: -Math.PI / 2 + Math.sin(folkClock() * 16) * 0.35 }, 0);
      return;
    }
    const [x, y] = at(end.x, end.y);
    ctx.fillStyle = '#e05050';
    ctx.fillRect(x - ART_SCALE, y - ART_SCALE, ART_SCALE * 2, ART_SCALE);
    ctx.fillStyle = '#fff4e4';
    ctx.fillRect(x - ART_SCALE, y, ART_SCALE * 2, ART_SCALE);
  },
};

// a list of [number, thing] kept as a heap, the lowest number first
function folkHeapPush(heap, item) {
  let i = heap.push(item) - 1;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (heap[p][0] <= item[0]) break;
    heap[i] = heap[p];
    i = p;
  }
  heap[i] = item;
}

function folkHeapPop(heap) {
  const first = heap[0];
  const last = heap.pop();
  if (!heap.length) return first;
  let i = 0;
  for (;;) {
    let k = 2 * i + 1;
    if (k >= heap.length) break;
    if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++;
    if (heap[k][0] >= last[0]) break;
    heap[i] = heap[k];
    i = k;
  }
  heap[i] = last;
  return first;
}

// a way to walk as controls, the same speed whichever way it goes (Character.walk() slows diagonals)
function folkWay(dx, dy) {
  const k = (dx && dy ? Math.SQRT2 : 1) / (Math.hypot(dx, dy) || 1);
  return { x: dx * k, y: dy * k };
}

// how c's stood for what it's doing, for bodyPose() (poses.js), or null
function folkBody(c) {
  const f = c.folk;
  if (!f?.pose) return null;
  const { paws, lean = { x: 0, y: 0 }, wide = false, frame, raised = false } = f.pose;
  const walking = c.walking ? artFrame({ ...c.settings.walkImage, loop: true }, c.walkedFor()) : null;
  // what its face goes by (drawFace())
  f.drawn = { frame: frame ?? walking ?? (wide ? 4 : 0), lean: { x: Math.round(lean.x), y: constrain(Math.round(lean.y), -2, 3) } };
  // whole px, so a job's the same few poses over and over, each only made once
  const whole = (paw) => paw && { ...paw, x: Math.round(paw.x), y: Math.round(paw.y) };
  // sat side on with nothing in them, its arms hang by its sides
  const sat = !!f.pose.sits && !!c.facing.x;
  const empty = sat && !raised && !f.pose.tools?.length;
  return { paws: empty ? [null, null] : paws.map(whole), sat, lean, wide, raised: raised && !c.facing.x, ...(frame === undefined ? {} : { frame }) };
}

// ---------- their faces ----------

// over the top 16 rows of the body's frames, facing you and facing left: s is skin (over what was there), # its outline
// and m inside its mouth
const FOLK_FACES = {
  talk: [
    { 11: '........######........', 12: '........#mmmm#........', 13: '.........####.........' },
    { 11: '....##................', 12: '..mmm#................', 13: '..####................' },
  ],
  shut: [{ 8: '......###..###........' }, { 8: '......###.............' }],
  laugh: [
    { 7: '.......#......#.......', 8: '......#s#....#s#......', 11: '........######........', 12: '........#mmmm#........', 13: '.........####.........' },
    { 7: '.......#..............', 8: '......#s#.............', 11: '....##................', 12: '..mmm#................', 13: '..####................' },
  ],
};

const folkFaces = new Map();
// colours are kept as a number each, the way they are in px (lookSheet())
const folkCss = (n) => `rgb(${n & 255}, ${(n >> 8) & 255}, ${(n >> 16) & 255})`;
function folkFace(kind, row, { skin, outline }) {
  const key = `${kind} ${row} ${skin} ${outline}`;
  let img = folkFaces.get(key);
  if (img) return img;
  img = document.createElement('canvas');
  img.width = 22;
  img.height = 16;
  const ctx = img.getContext('2d');
  const tones = { s: folkCss(skin), '#': folkCss(outline), m: '#b5524a' };
  for (const [y, line] of Object.entries(FOLK_FACES[kind][row === 0 ? 0 : 1])) {
    [...line].forEach((letter, x) => {
      if (letter === '.') return;
      ctx.fillStyle = tones[letter];
      ctx.fillRect(row === 2 ? 21 - x : x, Number(y), 1, 1);
    });
  }
  folkFaces.set(key, img);
  return img;
}

// ---------- sitting down ----------

// how far down its top half goes, art px, facing you and facing away, and where in the walk's second frame the sole of its
// foot is, which is how you see them with their legs out in front. bench is how high a bench's seat is, and low
// is for a body without poses
const FOLK_SIT = { down: [5, 7], low: 5, bench: 5, sole: { x: 11, y: 24, w: 10, h: 8 } };

// its hips and a leg out in front of it side on, facing right, up from the ground: as short as they are facing you, with
// its foot as tall as those are. s is skin, h shading, b its sole and # outline. the far one's the same from column
// `from` on, in the dark and moved by `far`. left is where the picture starts, art px from its middle
const FOLK_LEG = {
  left: -8,
  from: 10,
  far: { x: 2, y: -1 },
  rows: [
    '............####..',
    '...........#sssb#.',
    '#s.........#ss###.',
    '#s....######sssbb#',
    '#sss##ssssssssssb#',
    '#ssssssssssssssbb#',
    '#hhssssssssssshhb#',
    '.################.',
  ],
};

const folkSeats = new WeakMap();
const folkFeet = new WeakMap();
// a canvas the size of a pose's (makePose() in poses.js), kept in `cache` for `key`
function folkCanvas(cache, key, paint) {
  let canvas = cache.get(key);
  if (canvas) return canvas;
  canvas = document.createElement('canvas');
  canvas.width = POSE.w;
  canvas.height = POSE.h;
  paint(canvas.getContext('2d'));
  cache.set(key, canvas);
  return canvas;
}

// a posed body's (or its arms') canvas sat down: lowered, with its legs left out
function folkSeated(canvas, row) {
  return folkCanvas(folkSeats, canvas, (ctx) => {
    const down = FOLK_SIT.down[row === 3 ? 1 : 0];
    const keep = POSE.feet - down;
    ctx.drawImage(canvas, 0, 0, POSE.w, keep, 0, down, POSE.w, keep);
  });
}

// and the soles of c's feet, side by side, in its own colours
function folkSoles(c) {
  const full = lookSheet(c.settings.look); // looks.js
  return folkCanvas(folkFeet, full, (ctx) => {
    const { x, y, w, h } = FOLK_SIT.sole;
    const fw = full.img.width / full.frames;
    const fh = full.img.height / full.directions;
    for (const turned of [false, true]) {
      ctx.save();
      ctx.translate(POSE.w / 2 + (turned ? w : -w), POSE.feet - h);
      if (turned) ctx.scale(-1, 1);
      ctx.drawImage(full.img.canvas, fw + (fw - 22) / 2 + x, fh - 32 + y, w, h, 0, 0, w, h);
      ctx.restore();
    }
  });
}

// and both its legs side on, facing left (row 1) or right
function folkLegs(c, row) {
  const sheet = lookSheet(c.settings.look, true);
  return folkCanvas(sheet.poses, `legs ${row}`, (ctx) => {
    const { left, from, far, rows } = FOLK_LEG;
    const { skin, shading, outline, belly, soles } = sheet.colours;
    if (row === 1) {
      ctx.translate(POSE.w, 0);
      ctx.scale(-1, 1);
    }
    const leg = (tones, start, dx, dy) =>
      rows.forEach((line, y) => {
        for (let x = start; x < line.length; x++) {
          if (line[x] === '.') continue;
          ctx.fillStyle = folkCss(tones[line[x]]);
          ctx.fillRect(POSE.w / 2 + left + x + dx, POSE.feet - rows.length + y + dy, 1, 1);
        }
      });
    leg({ s: shading, h: shading, b: soles ?? shading, '#': outline }, from, far.x, far.y);
    leg({ s: skin, h: shading, b: belly ?? skin, '#': outline }, 0, 0, 0);
  });
}
