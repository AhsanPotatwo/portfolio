// going somewhere new. the game only loads the pictures of the region you're in, so it starts quickly however many
// maps there are, and the first time you go to another one you fall through space till that's loaded.
//
// a region is the maps that are loaded together, so there's no waiting between them: a town, its houses and the
// roads round it. a map's in the region its file says ("region"), or without one the region named after its world
// ("world", worlds.js), or without that one of its own. it stays loaded till the page is closed.
//
// what waits is tiles' and objects' pictures (loadTilePictures() in tiles.js, prepareArt() in utils.js). everything
// else is used all over, and small, so it's loaded at the start: the player, items, enemies, npcs, the ui, and
// every map's own file, since warps check where they lead. an object from somewhere else still loads by itself the
// first time it's drawn (getArt() in art.js), it'd just pop in.
//
// the fall: the camera's still as you drop in from the top, speeds up till it's keeping pace with you, and
// then it's the clouds and stars going up past you that show how fast you're falling. you're going down a well
// through the clouds, with one moon a long way off. once the region's in, the camera
// stops and you carry on down, off the bottom. whatever goes by further away goes by slower. it's in the shape of
// a squimble's head, opening round you and shutting after you, like the title screen (TitleScreen.drawHead()).
//
// multiplayer: only for this computer's player, and the world stops while it's up

// how many pictures the editor has coming in at once (Regions.loadAll())
const EDITOR_PICTURES = 6;

const Regions = {
  // the regions asked for, by name, each a promise that finishes once its pictures are in, and the ones that have
  asked: {},
  loaded: new Set(),
  // what the editor's still to load, a list of want()s (loadAll()), and whether it's at it
  left: null,
  loadingAll: false,

  of(name) {
    const map = getMap(name); // maps.js
    return map?.region || map?.world || name;
  },

  ready(name) {
    return this.loaded.has(this.of(name));
  },

  // loads the region map `name` is in. asking again gives back the same promise
  load(name) {
    const region = this.of(name);
    return (this.asked[region] ??= this.fetch(region, Object.keys(MAPS).filter((other) => this.of(other) === region).map(getMap)));
  },

  async fetch(region, maps) {
    const tiles = new Set(maps.flatMap((map) => map.tiles));
    // what windows look out on (lightwindows.js)
    for (const { ground } of [...Object.values(WORLDS), ...Object.values(LIGHT_TYPES)]) tiles.add(ground);
    // and what sounds take along, like the city's cars (soundblocks.js)
    const objects = new Set(maps.flatMap((map) => [...map.objects.map((obj) => obj.type), ...map.sounds.map((block) => block.carries)]));
    this.want(tiles, objects);
    await picturesLoaded(); // art.js
    // what's made from them as they come in, like a tile's pieces, is a moment after
    await breathe(); // sketch.js
    this.loaded.add(region);
  },

  want(tiles, objects) {
    // and the tiles those are drawn with, which no map says it has: trodden patches (dirt-worn), the ground under a cliff
    const all = new Set([...tiles].flatMap((name) => [name, TILE_TYPES[name]?.worn, TILE_TYPES[name]?.cliffGround]));
    for (const name of all) if (TILE_TYPES[name]?.waiting) loadTilePictures(TILE_TYPES[name]);
    for (const name of objects) if (OBJECT_TYPES[name]) loadArtOf(OBJECT_TYPES[name], 'object'); // utils.js
  },

  // every picture there is, for the editor (Editor.open()), a few a frame while it's open: all at once stopped it for
  // seconds. ones the palette shows before their turn load straight away (drawPaletteArt() in editor.js, getArt() in art.js)
  async loadAll() {
    this.left ??= [...Object.keys(TILE_TYPES).map((name) => [[name], []]), ...Object.keys(OBJECT_TYPES).map((name) => [[], [name]])];
    if (this.loadingAll) return;
    this.loadingAll = true;
    while (Editor.active && this.left.length) {
      if (PICTURES.asked - PICTURES.done < EDITOR_PICTURES) this.want(...this.left.shift());
      else await new Promise((done) => setTimeout(done, 16));
    }
    this.loadingAll = false;
  },
};

const FALL = {
  // seconds to drop in, at least how long to fall for, and to drop out of the bottom
  in: 0.9,
  least: 1.2,
  out: 0.8,
  // how far above and below the middle of the screen is out of sight, game px
  drop: 330,
  // seconds each way it's turned to, from and to, and how many times a second its legs kick
  turn: [0.35, 0.8],
  kick: 7,
  // rolled up for this long, coming in and going out, and how many of the ball's frames a second
  ball: 0.45,
  spin: 26,
  // how far the air pushes it about, game px
  sway: 14,
  // the sky, then the banks of cloud up both sides, furthest first (assets/squimble-quest/title), each going round
  // and round: how far off it is, like the stars. what goes by does it between the second bank and the third
  skies: [{ name: 'fall-sky', depth: 0.03 }, { name: 'fall-cloud-1', depth: 0.16 }, { name: 'fall-cloud-2', depth: 0.28 }, { name: 'fall-cloud-3', depth: 0.5 }, { name: 'fall-cloud-4', depth: 0.85 }],
  // stars: how many, how far off they are (1 goes by as fast as it falls), and their colours, furthest first
  stars: 90,
  depths: [0.03, 1],
  colours: ['#4d4f96', '#7f7cc0', '#c3bdec', '#fff3dc'],
  // seconds a star's smeared over, like on film
  smear: 1 / 45,
  // islands far off, and things other people have dropped: seconds between them, and how fast they go up the screen
  islands: { every: [0.7, 1.5], speed: [200, 300] },
  dropped: { every: [0.9, 1.8], speed: [150, 330], turn: [0.12, 0.3] },
  // how far from the middle those are, game px
  across: [100, 300],
  sound: 'wind',
  volume: 0.8,
};

// the ways it turns as it falls, as rows of its sheet and the way that's facing
const FALL_TURNS = [[0, 0, 1], [1, -1, 0], [3, 0, -1], [2, 1, 0]];

const Falling = {
  // the fall that's happening, or null: { then (what to do once it's loaded), dark, loaded, at and out (seconds since it started, and since it began to leave, or null), gone (how far
  // the camera's fallen, game px, starting `from` somewhere different each time so they aren't always the same clouds), stars, passing (what's going by), next, turn, turnAt, wind }
  now: null,
  // on the way into one, while the screen shuts: { move }, the way they're walking on into what they stepped on, or
  // null. the world carries on, so nobody stops dead half way through a roll or a swing, but they can't be
  // controlled or hurt (updatePlaying() in sketch.js, player.js)
  leaving: null,

  // does `then` once the region map `name` is in is loaded, falling till it is if it isn't. dark is for
  // when the screen already is, and `then` opens it up again by itself (teleport.js, magicdoor.js). move is the way
  // to carry on walking till then
  through(name, then, dark = false, move = { x: 0, y: 0 }) {
    if (Regions.ready(name)) return then();
    const from = Math.random() * 1e5;
    const fall = { then, dark, loaded: false, at: 0, out: null, from, gone: from, stars: fallStars(), passing: [], next: { islands: 0.3, dropped: 0.8 }, turn: 0, turnAt: 0, wind: null };
    // even if some of it couldn't load, or you'd fall for ever
    Regions.load(name).finally(() => { fall.loaded = true; });
    const start = () => {
      Sound.stopAll();
      this.leaving = null;
      // or a bow they were holding goes off when they land
      player.loseCharge();
      this.now = fall;
    };
    if (dark) start();
    else {
      this.leaving = { move };
      TitleScreen.shut(start, true); // titlescreen.js
    }
  },

  // every frame instead of the game's (draw() in sketch.js)
  frame(dt) {
    const f = this.now;
    // a slow frame, with a lot of pictures just in, doesn't skip any of it
    const step = Math.min(dt, 1 / 30);
    Music.update(''); // the last place's fades out
    f.at += step;
    if (f.out !== null) f.out += step;
    else if (f.loaded && f.at >= FALL.in + FALL.least) f.out = 0;
    if (f.out >= FALL.out) return this.land();
    // the camera's speed, as a part of the squimble's
    const pace = f.out !== null ? 1 - fallEase(f.out / FALL.out) : fallEase(f.at / FALL.in);
    const speed = pace * FALL.drop * 2 / FALL.in;
    f.gone += speed * step;
    this.blow(f, pace);
    this.passBy(f, pace, step);
    // it's only for show, and p5 stops for good at an error, so if it can't be drawn it's dark till you land
    if (f.broken) return background(TITLE.dark);
    try {
      this.draw(f, speed);
    } catch (e) {
      f.broken = true;
      console.error("The fall couldn't be drawn:", e);
    }
  },

  // there. it's dark till what's next opens up
  land() {
    const { then, dark, wind } = this.now;
    this.now = null;
    Sound.stop(wind);
    background(TITLE.dark);
    then();
    // straight to opening, as the first frame somewhere new is a long one in the dark already
    if (!dark) TitleScreen.opening = TITLE.black + TITLE.blink + TITLE.stare;
  },

  // the wind, as loud as it's going fast. it isn't there straight away the first time (Sound.ready())
  blow(f, pace) {
    f.wind ??= playSound(FALL.sound, null, 'falling', { loop: true, volume: 0 });
    if (f.wind) f.wind.volume = FALL.volume * pace;
    Sound.update({ x: player.x, y: player.y, map: worldMap });
  },

  // islands and dropped things, left behind as fast as the camera's going
  passBy(f, pace, step) {
    for (const thing of f.passing) {
      thing.y -= thing.speed * pace * step;
      thing.age += step;
    }
    f.passing = f.passing.filter((thing) => thing.y > -80);
    if (f.out !== null) return;
    for (const kind of ['islands', 'dropped']) {
      if (f.at < f.next[kind]) continue;
      const { every, speed, turn } = FALL[kind];
      f.next[kind] = f.at + randomBetween(...every);
      // not right over the squimble, or all behind the clouds
      const side = Math.random() < 0.5 ? -1 : 1;
      const thing = { kind, x: GAME_W / 2 + side * randomBetween(...FALL.across), y: GAME_H + 60, speed: randomBetween(...speed), age: 0 };
      if (kind === 'islands') thing.frame = Math.floor(Math.random() * 4);
      else Object.assign(thing, { item: random(Object.values(ITEM_TYPES).filter((type) => type.image)), turn: randomBetween(...turn), way: side });
      f.passing.push(thing);
    }
  },

  draw(f, speed) {
    background(TITLE.dark);
    const [sky, ...clouds] = FALL.skies;
    // always from its top, where the moon is
    drawFallSky(sky, f.gone - f.from);
    noStroke();
    for (const star of f.stars) drawFallStar(star, f.gone, speed);
    for (const cloud of clouds.slice(0, 2)) drawFallSky(cloud, f.gone);
    for (const thing of f.passing) if (thing.kind === 'islands') drawBackgroundFrame('magic-far.png', 4, thing.frame, onArtGrid(thing.x), onArtGrid(thing.y), () => true); // backgrounds.js
    for (const thing of f.passing) if (thing.kind === 'dropped') drawDropped(thing);
    for (const cloud of clouds.slice(2)) drawFallSky(cloud, f.gone);

    // where it is: down from the top as the camera catches up with it, then away off the bottom as that stops
    const y = f.out !== null ? fallenBehind(f.out / FALL.out) * FALL.drop * 2 : -FALL.drop + (f.at < FALL.in ? f.at / FALL.in - fallenBehind(f.at / FALL.in) : 0.5) * FALL.drop * 2;
    const x = GAME_W / 2 + (noise(f.at * 1.3) - 0.5) * 2 * FALL.sway;
    const middle = GAME_H / 2 + y;
    this.drawSquimble(f, onArtGrid(x), onArtGrid(middle));

    // from round its head to the whole screen, by the same share every moment, and back
    const open = f.out !== null ? 1 - f.out / FALL.out : f.at / FALL.in;
    if (open < 1) TitleScreen.drawHead(onArtGrid(x), onArtGrid(middle), ART_SCALE * (GAME_W / 8 / ART_SCALE) ** easeInOut(open), false);
  },

  drawSquimble(f, x, y) {
    const { settings } = player;
    const worn = player.worn();
    if (f.at < FALL.ball || (f.out !== null && f.out > FALL.out - FALL.ball)) {
      const art = characterArt(settings, 'roll'); // character.js
      // past the crouch it starts with (lookRollArt() in looks.js)
      drawCharacter(settings, x, y, { state: 'roll', time: (1.5 + Math.floor(f.at * FALL.spin) % 10) / (art?.fps || 1), worn });
      return;
    }
    if (f.at >= f.turnAt) {
      if (f.turnAt) f.turn = (f.turn + 1) % FALL_TURNS.length;
      f.turnAt = f.at + randomBetween(...FALL.turn);
    }
    const [row, faceX, faceY] = FALL_TURNS[f.turn];
    // the walk's two steps, one after the other
    const frame = Math.floor(f.at * FALL.kick) % 2 ? 3 : 1;
    const art = characterArt(settings, 'walk');
    drawCharacter(settings, x, y, { state: 'walk', time: (frame + 0.5) / (art?.fps || 1), facing: { x: faceX, y: faceY }, worn, posed: fallingPose(player, row, frame) });
  },
};

// 0 to 1, starting and stopping gently, and how far whatever goes at that speed gets by u, where all of it's 0.5
function fallEase(u) {
  const k = constrain(u, 0, 1);
  return k * k * (3 - 2 * k);
}

function fallenBehind(u) {
  const k = constrain(u, 0, 1);
  return k ** 3 - k ** 4 / 2;
}

// one of FALL.skies, up as far as the camera's gone down, and again under itself to the bottom of the screen
function drawFallSky({ name, depth }, gone) {
  const art = titleArt(name); // titlescreen.js
  if (!artLoaded(art)) return;
  const tall = frameSize(art).h * ART_SCALE;
  for (let y = -onArtGrid((gone * depth) % tall); y < GAME_H; y += tall) drawTitleArt(art, 0, y / ART_SCALE);
}

function fallStars() {
  const [far, near] = FALL.depths;
  // most of them are a long way off
  return Array.from({ length: FALL.stars }, () => ({ x: Math.random() * GAME_W, y: Math.random(), depth: far + (near - far) * Math.random() ** 3 }))
    .sort((a, b) => a.depth - b.depth);
}

// it goes up as the camera goes down, and comes round again at the bottom somewhere else
function drawFallStar({ x, y, depth }, gone, speed) {
  const tall = GAME_H + 40;
  const up = y * tall + tall * 1000 - gone * depth;
  const round = Math.floor(up / tall);
  const { colours, smear } = FALL;
  fill(colours[Math.min(colours.length - 1, Math.floor(Math.sqrt(depth) * colours.length))]);
  const long = Math.max(ART_SCALE, onArtGrid(speed * depth * smear));
  rect(onArtGrid((x + (round * 397) % GAME_W) % GAME_W), onArtGrid(up - round * tall), ART_SCALE, long);
}

// something that was dropped, turning over a quarter at a time so its px stay square
function drawDropped({ item, x, y, age, turn, way }) {
  push();
  translate(onArtGrid(x), onArtGrid(y));
  rotate(way * Math.floor(age / turn) * HALF_PI);
  drawArt(getArt(item.image, 'item', item.name), 0, 0, { anchor: 'centre' });
  pop();
}

// c falling: its arms blown up either side of its head by the air. null for one that can't be posed (poses.js),
// which is drawn walking on nothing
function fallingPose(c, row, frame) {
  const sheet = armlessSheet(c);
  if (!sheet) return null;
  const { part } = sheet;
  const bob = part.bob[frame] ?? 0;
  const sideOn = row === 1 || row === 2;
  const arms = part.shoulders[row].map((across, i) => {
    const out = Math.sign(across);
    const shoulder = { x: across, y: -(part.shoulderHeight + bob) };
    if (!sideOn) return { shoulder, hand: { x: across + out * 6, y: shoulder.y - 6.5 }, elbow: { x: out, y: 1 }, joint: null, inward: -out, pawTo: { x: 0, y: -1 } };
    // side on, the near one goes up over the side of its head, clear of its face, and the far one up behind it
    const ahead = row === 1 ? -1 : 1;
    const far = i === 1;
    const [forward, up] = far ? [1, 14] : [-1, 12];
    return { shoulder, hand: { x: across + ahead * forward, y: shoulder.y - up }, behind: far, overHead: !far, dark: far, elbow: { x: -ahead, y: 0 }, joint: null, inward: ahead, pawTo: { x: 0, y: -1 } };
  });
  const key = `falling ${row} ${frame}`;
  return cached(sheet.poses, key, () => makePose(sheet, row, row, frame, squashedBody(sheet, row, frame, 0, 0), { x: 0, y: 0 }, bob, arms), 200).body;
}
