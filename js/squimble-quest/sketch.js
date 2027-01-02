// squimble quest, a top down rpg of quests and combat across worlds with their own themes: forests,
// underwater, volcanoes and fire, deserts, wastelands, snow, caves, space and alien planets. each map
// gets its feel from an atmosphere (atmosphere.js). if you're new to the code, read README.md in this
// folder first.
//
// this file is the game loop. squimble-quest.html loads all the other files before it, in this order:
//   config.js     settings: sizes, speeds, controls, button styles
//   utils.js      helpers: maths, text, catalogues, loading/downloading files
//   art.js        pictures for everything: the picture format, sheets of frames, drawing them
//   mapcolours.js a map's own colours: its tiles, objects, plants and water pulled towards a few that go together
//   datafiles.js  the data folders: a file per tile, sound, item, enemy... and loading/exporting them
//   grading.js    colour grades: a map's own finish over the whole world once it's lit, on the graphics card
//   gradeeditor.js Map > Colour grading, the box that changes them
//   input.js      keyboard and mouse
//   camera.js     what's on screen, and turning world positions into screen ones and back
//   tiles.js      tile kinds and what they do, from tiles/
//   dualgrid.js   dual grid tiles: ground that blends into its neighbours
//   cliffs.js     hills and cliffs: how high the ground is, which rock goes where, their shadows
//   pits.js       holes and ravines: falling in, and what comes back up
//   objects.js    object kinds (furniture, decorations...)
//   pathfinding.js enemy routes round walls and harm, and dev mode's view of them
//   tactics.js    how enemies fight, a style for each kind of weapon, and what they do when they aren't
//   enemies.js    enemy kinds and their ai (after pathfinding.js)
//   npcs.js       npc kinds and what they say
//   weapons.js    weapons, their swings and arrows
//   swings.js     how swings and jabs look: the weapon in the hand and its slash
//   batting.js    how a baseball bat's swung, from the stance to over the shoulder
//   pan.js        the frying pan: hitting shots back with it
//   poses.js      how a character holds what's in its hands: its arms, and its body behind a blow (EXPERIMENT(attack-poses))
//   particles.js  particle effects: bits that fly up, fall and fade (blood when something's hit)
//   wakes.js      the V behind whoever wades through a liquid
//   footprints.js the prints feet leave in sand and dirt, filling back in
//   groundshade.js the shade on the floor round the foot of whatever stands on it
//   bottom.js     the bottom of liquids seen through them: shelves, stones and weeds, a pool's tiles
//   surface.js    liquids' surfaces a picture px at a time: foam at the shore, glints, wakes and ripples
//   rain.js       rain on the ground: wet stone, puddles with the sky in them, neon in the wet road, dev mode's weather
//   fire.js       fire: one sheet of it over the map, a cell a picture px, rising and spreading like a sand game
//   plants.js     grass, flowers and shrubs: stems that sway, part round legs, get cut, burn and grow back
//   lilypads.js   lily pads: pushed aside by waders, rocking on their wakes, drifting home
//   critters.js   butterflies and birds, and the birdsong and crickets you only hear, only for show
//   mist.js       low mist lying in banks on the ground, that things stand up out of and walkers part
//   ducks.js      ducks and ducklings on the water round a duck house (after critters.js)
//   spacewindow.js  the view out of the training deck's big window: a planet, sun, moon and stars
//   wordring.js   words that go round and round something that glows
//   goo.js        what melting things leave on the floor: creeps, pools and dries to a stain
//   guns.js       guns, their shots, and the marks they leave on walls, objects, floors and people
//   watergun.js   the water gun's stream, its splashes and the wet it leaves
//   elixirgun.js  the elixir pistol: its bubbles, its stream and the film it leaves that heals
//   junk.js       throwing junk: old boots, cans and tyres, lobbed by the sqwomp lobber
//   heldlights.js flashlights, torches and lanterns in the hand, where their light shines from
//   items.js      item kinds and their weapons, from items/
//   tilemap.js    a tile map: storing, drawing, resizing, collision
//   maps.js       start map, visited maps
//   mapfile.js    saving and loading map files
//   world.js      draws the world (map + dev mode lines)
//   character.js  shared by player/enemies/npcs: walking, health, attacking, drawing
//   player.js     the player (after character.js)
//   enemy.js      an enemy (after character.js)
//   npc.js        an npc (after character.js)
//   townsfolk.js  npcs with something to do: keeping stalls, strolling, playing in a band (after npc.js)
//   routines.js   a townsfolk's day: where they go, when, and what they do there (after townsfolk.js)
//   looks.js      what characters look like: parts (body, eyes, shirt...) from parts/, stacked and recoloured
//   ui.js         UIElement and the UI manager, and windows you can drag around
//   button.js     buttons (after ui.js)
//   uilook.js     the ui's look: its styles and colours, picked in the pause menu, drawing panels, slots, keys (after button.js)
//   textfield.js  text and number boxes (after ui.js)
//   formbox.js    the editors' ask-for-things box, Picker and Checkbox
//   hud.js        non-ui overlays (crosshair, messages, panels)
//   inventory.js  inventories, hotbar, inventory screen and equipment, character previews, items on the ground (after button.js)
//   itemglow.js   an item's rarity: its outline on the ground, its strip in a slot
//   behind.js     the outline round you and enemies behind walls and objects
//   dialogue.js   talking to npcs: who's in range, the text box
//   chatter.js    words floating over npcs as they talk to themselves and each other
//   warps.js      warps (doors, caves, teleporters...): using them, checking targets
//   teleport.js   what a teleporter does to you: taken apart, beamed over, put back together
//   magicdoor.js  what the magic door does to you: slurped in, spat out (after teleport.js)
//   backgrounds.js  what empty tiles are holes onto (a sky), the rock floating islands hang on, and stepping stones
//   warpgraph.js  editor's diagram of linked warps (after button.js)
//   sound.js      the sound library and synthesiser: working sounds out, playing them, drawing them
//   music.js      songs playing over a whole map (after sound.js)
//   soundblocks.js sound blocks: tiles that play a sound, and their settings box (after sound.js)
//   interact.js   everything you press E on (npcs, warps, chests, sound blocks) and which wins
//   editor.js     the map editor, from dev mode (after button.js, textfield.js)
//   palette.js    the editor's palette: its folders, squares and the big picture of what the mouse is on (after editor.js)
//   dayplanner.js an npc's day made on the map: where they go, when, and what they do and say there (after editor.js)
//   edittools.js  the editor's tools (fill, rectangle, select...) and copy and paste (after editor.js)
//   edithistory.js the editor's undo and redo, and keeping unsaved maps in the browser
//   editormenu.js the editor's menu bar, tool strip and keys (after edittools.js)
//   mapcheck.js   the editor's problem list and art report
//   tileeditor.js editor's tile box (after editor.js)
//   particleeditor.js the particle editor box and its preview (after tileeditor.js)
//   atmosphere.js a map's fog, colour, weather and background sound, and its editor box (after particleeditor.js)
//   lighting.js   light and shadow: lamps, fires, neon, the sun and moon, shadows off walls, buildings and sprites
//   lightkinds.js light kinds and where lights come from
//   lightshadows.js what blocks light: walls, buildings and standing things' shadows
//   lightwindows.js light indoors: windows, spotlight pools, beams in the air
//   lightlanding.js the light through windows on the furniture and people in its way
//   lightplants.js  the light on grass, flowers and shrubs
//   lightlive.js    the lights that move and glowing paint, each frame on the lower graphics levels
//   lightgl.js    lighting's WebGL helpers
//   glcanvas.js   canvases on the graphics card, for lighting
//   lightlamps.js lights that cast shadows, each on its own slot
//   lightthings.js standing things' silhouettes and their own light
//   lighteditor.js the Lights boxes and their preview, View > Tile heights
//   objecteditor.js the object box: picture, shadow and lights of an object
//   worlds.js     worlds: maps sharing a clock and what their windows see outside, and the World box
//   weaponeditor.js the weapon editor tabs, enemy weapons in the palette, and the combo preview (after editor.js)
//   storageeditor.js the box for what starts in a chest, opened by right clicking one in the editor
//   soundeditor.js the sound editor, a full screen synthesiser (after editor.js)
//   colourblind.js colour blind filters over the whole canvas, picked in the pause menu
//   graphics.js   graphics levels for slower computers, picked by hand or by how fast it runs
//   speed.js      why it's slow on someone's computer: times everything, a test, and a report to copy (after graphics.js)
//   access.js     accessibility settings that draw: sound captions (after sound.js)
//   pausemenu.js  the pause menu: sound, screen, accessibility and assist settings, and keys (after formbox.js)
//   deathscreen.js the placeholder death screen: "You died" and Respawn (after button.js)
//   titlescreen.js the title screen: a bedroom ceiling with the logo, the buttons and glow in the dark stars (after button.js)
//   falling.js    loading a region of maps the first time you go there, and the fall through space while it does
//   inspector.js  the texture inspector: what tile, picture and dual grid piece is drawn where (U)
//   artguide.js   Help > Art guide: making tiles, walls, objects and characters, drawn with the real art
//   debug.js      dev mode (` or Ctrl + D)
//
// every spot that'd get in the way of multiplayer is marked with a "multiplayer:" comment, so search
// for that to find them all

// multiplayer: one player and one running map. these globals are this computer's player and the map
// it's on, and lots of files read them directly (worldMap in weapons.js, player.js, warps.js...). with
// players on different maps, each occupied map would be a "room" holding its own enemies, npcs, arrows
// and players, and these would just point at this computer's player and its room
let player;
// not called "camera" because p5 already has camera() for 3D
let gameCamera;
// the map the player is on
let worldMap;
// the enemies and npcs that are alive on it right now (see spawnCharacters())
let enemies = [];
let npcs = [];
// arrows in the air on it (Arrow in weapons.js), from anyone. they're forgotten on changing map, and
// whenever the characters are made again (spawnCharacters())
let arrows = [];
// false until the tiles and maps have loaded, and a loading screen shows until then
let mapsReady = false;
// true for the frames loadGame() draws behind the loading screen, which are paused
let warmingUp = false;

// p5's text(), with words in the game's own font started on a whole game px. centring an odd width puts
// them on a half, which blurs their pixels on some screens. words wrapped in a box are left alone
const p5Text = p5.prototype.text;
p5.prototype.text = function (words, x, y, ...box) {
  if (!box.length && this.textFont() === GAME_FONT) {
    const half = this.drawingContext.textAlign === 'center' ? this.textWidth(words) / 2 : 0;
    x = Math.round(x - half) + half;
    y = Math.round(y);
  }
  return p5Text.call(this, words, x, y, ...box);
};

function setup() {
  // phones and tablets get a message instead (squimble-quest.css), so none of the game's loaded
  if (onPhone) {
    noCanvas();
    noLoop();
    return;
  }
  const canvas = createCanvas(GAME_W, GAME_H);
  canvas.parent('sqCanvas');
  // about 60 a second, however fast the screen is (setPace()). everything moves by dt, so it's the same speed at any rate
  frameRate(60);
  // draws at the resolution it's shown at, now and whenever that changes (full screen, resizing the
  // window, browser zoom)
  new ResizeObserver(() => {
    const { width } = canvas.elt;
    fitResolution();
    // a new resolution wipes it, and the page's one might not be drawn again for a while (setPace())
    if (mapsReady && canvas.elt.width !== width && !document.fullscreenElement) redraw();
  }).observe(canvas.elt.parentElement);
  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    setPace();
  }, { rootMargin: '100px' }).observe(canvas.elt.parentElement);
  // the full screen button in the bar under the game (squimble-quest.html). F does it too (draw())
  document.getElementById('sqFullscreen')?.addEventListener('click', toggleFullscreen);
  // the game's only played full screen, since people would take the small one on the page as how it's
  // meant to look. clicking or tabbing to it goes full screen (enterFullscreen()), and leaving lets go
  // of it, back to "Click to play" (hud.js), pausing like switching tab does
  canvas.elt.addEventListener('focus', () => {
    if (!document.fullscreenElement) enterFullscreen();
  });
  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement) return setPace();
    // the "full screen" message is out of date once it's left, however it was left
    hudMessage = null; // hud.js
    canvas.elt.blur();
    PauseMenu.leave();
    setPace();
  });
  // keeps pixel art sharp when it's scaled up. p5 keeps it when fitResolution() changes the resolution
  noSmooth();

  // the pause menu's saved settings and keys, before the keys are listened for (pausemenu.js)
  PauseMenu.load();
  // canvas.elt is the actual <canvas> element
  Input.attach(canvas.elt);
  // closing the page asks first if a map has changes that couldn't be kept in the browser
  // (edithistory.js), which only happens if its storage is full or blocked
  window.addEventListener('beforeunload', (e) => {
    if (EditHistory.notKept.size > 0) e.preventDefault();
  });

  // starts loading the player's (PLAYER in config.js), the ui's (UI_ART, BUTTON_STYLES) and
  // the title screen's. loadGame() waits for them (art.js)
  prepareArt({ player: PLAYER }, 'player');
  // its look over those, as picked in this browser (player.js)
  loadPlayerLook();
  loadUiArt();
  TitleScreen.loadArt(); // titlescreen.js
  // the graphics card makes its programs while the files come in (glcanvas.js). loadGame() waits for them
  if (LIGHTING.gpu) GLCanvas.made();

  player = new Player(0, 0);
  gameCamera = new Camera();
  gameCamera.follow(player);
  // shakes when the player hits or gets hit (hitWith() in weapons.js)
  player.camera = gameCamera;
  Hotbar.init(player.inventory);
  // E or I opens it (it's hidden until then)
  InventoryScreen.init(player);

  // turns dev mode back on if it was on last time
  Debug.init();
  Editor.init();
  Dialogue.init();
  DeathScreen.init(player);

  loadGame();

  // to add ui: UI.add(new Button({ x: 20, y: 20, w: 120, h: 40, label: 'Play', onClick: () => { ... } }));
  // see the guide in button.js
}

// if the game's in sight on the page (setup())
let onScreen = true;

// how many frames a second to play at on a screen with this many ms between its own: 60, or the next rate up it
// can keep evenly. asking p5 for 60 on a 75, 90 or 100 Hz screen has it miss frames, which is only 50, 45 or 50
let playingRate = 60;

function evenRate(gap) {
  return 1000 / (gap * Math.max(1, Math.floor(17 / gap)));
}

// times the screen for 60 of its frames. the shortest are the screen's own, since a slow computer misses some
function timeScreen() {
  const times = [];
  const tick = (time) => {
    times.push(time);
    if (times.length <= 60) return requestAnimationFrame(tick);
    const gaps = times.slice(1).map((time, i) => time - times[i]).sort((a, b) => a - b);
    playingRate = Math.max(60, evenRate(gaps[6]));
    setPace(false);
  };
  requestAnimationFrame(tick);
}

// the game's only played full screen, so on the page it does just enough to look right, and the page scrolls
// smoothly: the title screen's stars fade the same at 30, nothing moves behind the pause menu, and neither
// is drawn at all once it's scrolled away. it carries on as normal with Auto pause off
function setPace(time = true) {
  if (Graphics.checking) return; // graphics.js
  // away is about to be paused (updatePlaying())
  const paused = PauseMenu.active || PauseMenu.away;
  const playing = document.fullscreenElement || !(TitleScreen.active || paused);
  frameRate(playing ? playingRate : paused ? 5 : 30);
  // it might be on another screen now
  if (playing && time) timeScreen();
  if (playing || onScreen) loop();
  else noLoop();
}

// lets the page scroll and draw in the middle of something long
function breathe() {
  return window.scheduler?.yield ? scheduler.yield() : new Promise((done) => setTimeout(done));
}

// every kind of data (DATA_KINDS in datafiles.js) loads at once, then the maps, since loading a map
// checks its tiles, sounds and characters exist. then it starts on START_MAP (maps.js), behind the
// loading screen (gameLoading in squimble-quest.html) till every picture's in, so nothing's ever seen as
// its placeholder. a file that's missing just gets skipped
async function loadGame() {
  Speed.start(); // speed.js
  // the bar's first half is the data files, and its second the pictures, which they ask for
  let data = true;
  const bar = setInterval(() => {
    const { asked, done } = data ? DataFiles.files : PICTURES;
    gameLoading.progress((data ? 0 : 0.5) + (done / asked) / 2);
    gameLoading.text(DataFiles.stuck > 0 ? "Can't reach the game's files. Trying again…" : 'Loading…');
  }, 100);

  await Promise.all(Object.keys(DATA_KINDS).filter((kind) => kind !== 'map').map((kind) => DataFiles.load(kind)));
  await DataFiles.load('map');
  data = false;
  Speed.mark('data files');
  player.giveStartingItems();
  // the editor starts with the first tile picked, which exists now
  Editor.checkSelected();
  if (Object.keys(MAPS).length === 0) {
    // the site's files are broken, which a player can't do anything about but come back
    if (location.protocol !== 'file:') {
      console.error('No map files could be loaded. The warnings above say why.');
      clearInterval(bar);
      gameLoading.text("The game couldn't load. Try refreshing the page in a minute.");
      return;
    }
    // the page was opened without a server, so nothing can load: use the blank stand-in map (maps.js), which says so
    console.warn('No map files could be loaded, so the game is on a blank stand-in map.');
    addMap(FALLBACK_MAP, buildFallbackMap);
  }

  let first = START_MAP;
  if (!MAPS[first]) {
    first = Object.keys(MAPS)[0];
    console.warn(`START_MAP is "${START_MAP}", but that map didn't load. Starting on "${first}" instead.`);
  }
  // only the pictures of where it starts. the rest are for when you go there (falling.js)
  Regions.load(first);
  loadMap(first);
  // console warnings for broken warp links (warps.js)
  checkAllWarps();

  // long sounds take a moment to work out (sound.js), which would be a stutter once it's going, so the map's
  // loops, birdsong (critters.js), quacks (ducks.js) teleporters and the magic door are done now, while the pictures come in, and kept
  const look = lookOf(worldMap); // worlds.js
  const loops = [look.sound, look.sound2, look.sound3, ...worldMap.sounds.filter((block) => block.activate === 'loop').map((block) => block.sound)];
  for (const [names, loop] of [[loops, true], [[...CRITTERS.songs, 'quack', 'cheep', ...Object.keys(SOUNDS).filter((name) => /^(teleport|magic)-/.test(name))], false]]) {
    for (const name of names) {
      if (!SOUNDS[name]) continue;
      Sound.render(SOUNDS[name], loop);
      await breathe();
    }
  }

  // the pictures, and the font the game draws with, though it doesn't wait long for that
  const font = document.fonts.load(`20px "${GAME_FONT}"`).catch(() => {});
  await Promise.all([picturesLoaded(), Promise.race([font, new Promise((done) => setTimeout(done, 3000))])]);
  Speed.mark('pictures and sounds');
  // and for pictures the wrong size (mapcheck.js)
  checkArtSizes();

  // the graphics card's ready, or it's lightgl.js without one
  if (LIGHTING.gpu) await GLCanvas.made();
  if (!(LIGHTING.gpu && GLCanvas.start()) && LIGHTING.gpuShadows) ShadowGL.start();
  Speed.mark('graphics card');
  await breathe();

  // the game's first frames are slow (the light's set up, the tiles are drawn), so they're done here where
  // they can't be seen. paused, so nothing moves or makes a sound yet
  mapsReady = true;
  fitResolution();
  warmingUp = true;
  redraw();
  await breathe();
  redraw();
  warmingUp = false;
  // anything only asked for once it was drawn
  await picturesLoaded();
  Speed.mark('first frames');
  clearInterval(bar);
  gameLoading.progress(1);
  // how good the graphics can be here, walking up and down so the picture keeps changing (graphics.js)
  gameLoading.text('Finding the best graphics for your computer…');
  noLoop();
  warmingUp = true;
  const { x } = player;
  let step = 0;
  await Graphics.check(() => {
    step = (step + 1) % 40;
    player.x = x + Math.min(step, 40 - step) * 3;
    gameCamera.snap();
    redraw();
  });
  player.x = x;
  gameCamera.snap();
  warmingUp = false;
  fitResolution();
  // looking away while it loaded doesn't count as pausing
  PauseMenu.away = false;
  // over the game till Play (titlescreen.js), drawn once so it's there as the loading screen fades
  if (TITLE.show) TitleScreen.open();
  redraw();
  setPace();
  gameLoading.hide();
  Speed.mark('graphics test');
}

// makes the canvas draw at about the resolution it's shown at: its width on the page times the
// screen's own pixels per page px (devicePixelRatio, 2 on most high res screens). the game is still
// GAME_W x GAME_H game px (config.js), so only how sharp it is changes, and the page shows it as big as
// the window allows (squimble-quest.css).
// an art px (ART_SCALE game px) is always a whole number of real pixels, so every pixel is the same
// size: anything in between rounds up to the next half step and the browser shrinks the picture
// smoothly to fit. 1280 px wide draws 1440 and shrinks it, rather than drawing art px 2 or 3 pixels
// wide, which makes uneven pixels that shimmer as things move. a screen that fits exactly (1080p is 2,
// 1440p is 3, 4k is 4) is drawn pixel for pixel and kept crisp. capped at 4 (3840 x 2160) so a huge
// screen doesn't slow it down
function fitResolution() {
  // loadGame() does it once the graphics level's known. the loading screen's over it till then
  if (!mapsReady) return;
  const canvas = drawingContext.canvas;
  // the graphics test is for playing, which is always full screen (graphics.js)
  const shown = Graphics.checking ? Math.min(screen.width, (screen.height * GAME_W) / GAME_H) : canvas.getBoundingClientRect().width;
  // 0 while it's hidden (phones get a message instead)
  if (!shown) return;
  const fit = (shown * window.devicePixelRatio) / GAME_W;
  // a hair over a step (a rounded page width) stays on it, rather than drawing a lot more to shrink
  const step = 1 / ART_SCALE;
  const density = Math.min(Graphics.now.density, Math.max(step, Math.ceil(fit / step - 0.01) * step));
  if (Math.abs(density - pixelDensity()) > 0.001) pixelDensity(density);
  // pixel for pixel, or each one 2 or 3 across, stays sharp even on a half px position. otherwise
  // smooth, since shrinking or growing it by anything between is what made the uneven pixels
  const across = Math.max(1, Math.round(fit / density));
  canvas.style.imageRendering = Math.abs(fit - density * across) < 0.01 ? 'pixelated' : 'auto';
}

// full screen on and off, from the button under the game and F. the button took the keyboard, so
// focusing the game gives it back, and goes full screen (setup())
function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else drawingContext.canvas.focus();
}

// full screen for the frame round the game, which then fills the screen with the game in the middle,
// black bars if the monitor isn't 16:9 (squimble-quest.css). the browser only allows it just after a
// click or key press, and if it says no the game lets go of the keyboard, back to "Click to play".
// Escape normally leaves full screen straight away, but the editor's boxes use it too (formbox.js,
// soundeditor.js, warpgraph.js), so in browsers that can (Chrome, Edge) the keyboard lock keeps a tap of
// Escape for the game and holding it leaves (the browser says so at the top). others leave on a tap
function enterFullscreen() {
  const canvas = drawingContext.canvas;
  canvas.closest('.sq-game-frame').requestFullscreen()
    .then(() => {
      navigator.keyboard?.lock(['Escape']).catch(() => {});
      showMessage(`Full screen. Press ${keyName(KEYS.fullscreen[0])} or ${navigator.keyboard ? 'hold' : 'press'} Esc to leave`); // hud.js
    })
    .catch(() => {
      canvas.blur();
      showMessage("The browser didn't allow full screen, which the game needs");
    });
}

// goes to map `name` (MAPS, maps.js), arriving on warp `warpName` (warps.js), or on the map's spawn
// if there isn't one. dying always respawns you at the spawn (Player.respawn(), player.js). the camera
// jumps to a new map but glides on the same one. warps and dev mode's M use this. along is how far
// along the warp they left by they were, to arrive as far along this one (alongWarp() in warps.js)
//
// maps stay how you left them until you reload: the tiles and any editor changes (getMap(), maps.js),
// and the characters, which get stored on the map when you leave and put back when you return
// (defeated ones stay gone, hurt ones stay hurt). going to the same map (a warp somewhere else on it)
// keeps the same characters, so it's just a teleport
//
// multiplayer: this swaps the whole world (everyone's enemies, npcs, arrows, particles) over to the new
// map, because it assumes the one player is the only one there. with more players a warp would move
// just that player from one room to another, and the old map keeps running if anyone's still on it
function loadMap(name, warpName = '', along = undefined) {
  if (Dialogue.active) Dialogue.close();
  // worldMap is undefined the very first time
  if (worldMap) worldMap.characters = { enemies, npcs };
  const map = getMap(name);
  Regions.load(name); // falling.js. it already is, unless it was the editor that went there
  const sameMap = map === worldMap;
  worldMap = map;
  // particles are just for show, so the last map's are forgotten (particles.js), and so are its arrows
  if (!sameMap) {
    Particles.clear();
    Wakes.clear(); // wakes.js
    Footprints.clear(); // footprints.js
    Mist.clear(); // mist.js
    Surface.clear(); // surface.js
    Rain.clear(); // rain.js
    DamageNumbers.clear(); // weapons.js
    Remains.clear(); // character.js
    arrows = [];
    Graphics.arrive(); // graphics.js
  }

  // a warp that doesn't exist (warpProblem() in warps.js normally catches it first) arrives at the
  // spawn instead
  const warp = warpName ? worldMap.warp(warpName) : null;
  const spot = warp && arriveOn(warp, worldMap, along); // warps.js
  const arrive = !warp ? worldMap.spawn
    : warp.activate === 'teleport' ? standingOnPad(padMiddle(warp, worldMap)) // teleport.js
    : standingOnTile(PLAYER, spot.col, spot.row);
  player.placeAt(arrive.x, arrive.y);
  // the tile you arrive on counts as stepped on, so its warp doesn't send you straight back (warps.js)
  Warps.arrived(player, worldMap);

  // fresh characters on the first visit, and always in the editor (it shows the design, Editor.open())
  if (worldMap.characters && !Editor.active) {
    ({ enemies, npcs } = worldMap.characters);
  } else {
    spawnCharacters();
  }

  gameCamera.bounds = worldMap.bounds();
  // in the editor the camera follows the editor's view, so move that too
  if (Editor.active) {
    Editor.view.x = arrive.x;
    Editor.view.y = arrive.y;
  }
  // gliding over from the last map would look wrong. on the same map it glides, like after dying
  if (!sameMap) gameCamera.snap();
}

// makes every enemy and npc again from the spawn lists, at full health, including defeated ones. runs
// the first time you visit a map, and when the editor opens, closes or changes them (so it's a quick
// way to reset enemies)
//
// multiplayer: opening the editor resets the map's enemies and npcs for everyone on it, mid fight. fine
// while the editor's dev only, but it'd want to be off (or only on an empty map) once others can join
function spawnCharacters() {
  // the npc you're talking to is about to be replaced
  if (Dialogue.active) Dialogue.close();
  // they'd hang in the air in the editor, or hit the new characters, and the dead's remains go too
  arrows = [];
  Remains.clear();
  enemies = worldMap.enemySpawns.map((spawn) => {
    const enemy = new Enemy(spawn.type, spawn.col, spawn.row, spawn.ai, spawn.follows, spawn.stats);
    // its particles, where null (none) is a pick too (particles.js)
    if (spawn.hitParticles !== undefined) enemy.hitParticles = spawn.hitParticles;
    if (spawn.deathParticles !== undefined) enemy.deathParticles = spawn.deathParticles;
    // what it's wearing, by EQUIPMENT_SLOTS key (inventory.js)
    if (spawn.wears) enemy.wears = spawn.wears;
    // and what it holds instead of its own weapon (enemy.js)
    if (spawn.holds !== undefined) enemy.holds = spawn.holds;
    return fromSpawn(enemy, spawn);
  });
  npcs = worldMap.npcSpawns.map((spawn) => fromSpawn(new Npc(spawn.type, spawn.col, spawn.row, spawn.voice, spawn.look, spawn), spawn));
  // everyone, even while they're indoors and not on the list above (routines.js)
  worldMap.npcs = npcs;
}

// E at a console (resets, objects.js): the map's fights from the top. everyone's back at their spawns,
// you're at full health and breath, and dying brings you back to where you're standing
// (Player.respawn()). it's the whole map's enemies, so nobody's still chasing you from another room
//
// multiplayer: like opening the editor, it resets the map for everyone on it
function restartFights() {
  spawnCharacters();
  player.health = player.trailHealth = player.healthShown = player.maxHealth;
  player.breath = ROLL.breaths;
  player.fighting = 0;
  player.checkpoint = { map: worldMap, x: player.x, y: player.y };
  uiSound('ui-respawn'); // sound.js
  showMessage('Reset. You come back here if you die'); // hud.js
}

// what every character takes from its spawn: the sound it loops wherever it goes, its own if its spawn
// picked one, otherwise its kind's (soundblocks.js plays them), and which spawn it came from (its id,
// takeId() in tilemap.js), so a save game can say whose enemy is dead or where an npc's got to
function fromSpawn(character, spawn) {
  character.sound = spawn.sound ?? character.type.sound;
  character.spawnId = spawn.id;
  return character;
}

// a frame of the game being played, not paused or in the editor (draw()): the player, then everyone
// and everything else, then what E does and step triggers, then dying. aim is the mouse in world
// positions, or null
function updatePlaying(dt, aim) {
  // switching window or tab pauses (pausemenu.js). otherwise Escape closes the inventory, or pauses
  // (not on the way somewhere new, where it waits till you land)
  const { leaving } = Falling; // falling.js
  if (Speed.testing) {
    // it puts you back and opens the menu itself (speed.js)
    if (PauseMenu.away || Input.wasPressed('escape')) Speed.testing.stop = true;
  } else if (leaving) {
    if (InventoryScreen.active) InventoryScreen.show(false);
  } else if (PauseMenu.away) {
    PauseMenu.open();
  } else if (Input.wasPressed('escape')) {
    if (InventoryScreen.active) InventoryScreen.show(false);
    else PauseMenu.open();
  }
  // before anything's worked out, since it can change the map. they can't do anything while it's got them
  Teleport.update(dt); // teleport.js
  MagicDoor.update(dt); // magicdoor.js
  const stuck = Teleport.busy() || MagicDoor.busy() || leaving !== null || Speed.testing !== null;
  if (Input.wasPressed('lagging')) Speed.markNow();
  // what characters know about the world (top of character.js). characters is made once here
  // instead of once per character. a dead player isn't one of the players, so enemies lose interest
  // (sensePlayer() in enemies.js) and nothing attacks them until they respawn (deathscreen.js)
  //
  // multiplayer: players is a list already, so everything that reads it works with more. the other
  // players would go in here (and in characters), each updated with the controls their computer sent
  const world = { map: worldMap, players: player.dead || Speed.testing ? [] : [player], enemies, npcs, characters: [player, ...enemies, ...npcs], arrows };

  // the dead don't do anything until they respawn (deathscreen.js)
  if (!player.dead) {
    // the number keys and wheel pick the held item, Q drops it, and the open inventory drags items
    // around (inventory.js). not while talking though, since the dialogue box hides the hotbar
    //
    // multiplayer: these change the game straight from the keyboard and mouse (which item's held,
    // what's in which slot, dropping things), round the side of the controls. picking a slot, swapping
    // slots and dropping would each want to be an action sent like { move, aim, attack }, so whoever
    // runs the rules can apply them for any player (Hotbar and InventoryScreen in inventory.js)
    if (!Dialogue.active && !stuck) {
      Hotbar.update();
      if (Input.wasPressed('drop')) Drops.drop(worldMap, player, player.inventory.selected);
    }
    if (InventoryScreen.active) InventoryScreen.update(worldMap, player);

    // mousePressed() ignores clicks on the ui. with the inventory open you stand still and the mouse
    // moves items. while talking you can't attack, but walking away ends the conversation
    // (dialogue.js). both put a drawn bow or a raised bat down instead of using it, since not holding charge would
    // let it go (Character.updateCharge())
    if (InventoryScreen.active || Dialogue.active) player.loseCharge();
    // on the way out they walk on, and keep holding back whatever they were
    player.update(leaving ? { ...STAND_STILL, move: leaving.move, charge: player.holding } : InventoryScreen.active || stuck ? STAND_STILL : {
      move: Input.direction(),
      aim,
      // a gun keeps firing while it's held (Player.firesHeld())
      attack: !Dialogue.active && (Input.mousePressed('left') || (Input.mouseHeld('left') && player.firesHeld())),
      // held, for drawing a bow or charging a bat. pressed counts too, so a click that's let go within a frame still
      // shoots
      charge: !Dialogue.active && (Input.mouseHeld('left') || Input.mousePressed('left')),
      roll: !Dialogue.active && Input.wasPressed('roll'),
    }, dt, world);
  }
  // picks up items that are close enough, and moves thrown ones through the air (inventory.js)
  //
  // multiplayer: only this computer's player picks things up, and it also moves drops through the air.
  // it'd go once per player, with the throw moving once per frame on its own (Drops in inventory.js)
  Drops.update(worldMap, player, dt);
  Pits.update(dt); // pits.js

  for (const enemy of enemies) enemy.update(dt, world);
  // the map keeps this list when you leave, so defeated ones stay gone (loadMap())
  enemies = enemies.filter((enemy) => !enemy.dead);
  Townsfolk.update(dt, worldMap); // townsfolk.js, who's about now
  world.npcs = npcs;
  Chatter.update(dt, worldMap, npcs, world.players[0]); // chatter.js
  for (const npc of npcs) npc.update(dt, world);
  // cars hit the player and enemies in their way (soundblocks.js)
  SoundBlocks.runOver([...world.players, ...enemies], worldMap);
  // after the characters, so arrows shot this frame fly from the start (weapons.js). world.arrows
  // is the same list, which shooting pushed onto
  arrows = arrows.filter((arrow) => arrow.update(dt, world));
  // enemies following you to another map come out when it's time (warps.js)
  Warps.update(dt);
  // loop sound blocks start when you come close enough to hear them, and so do the sounds
  // characters carry around and tiles make, like lava bubbling (soundblocks.js)
  SoundBlocks.update(worldMap);
  SoundBlocks.updateCharacters([...enemies, ...npcs], worldMap);
  SoundBlocks.updateTiles(worldMap);

  // E uses the first thing in reach (INTERACTABLES in interact.js: an npc, an E warp, a chest, an E
  // sound block). nothing's in reach while talking (E moves the conversation on instead, dialogue.js),
  // in the inventory or dead. with nothing in reach E opens or closes the inventory (I always does, and
  // closes a chest too). talking is from before E, so the line E opens with isn't skipped straight away
  const talking = Dialogue.active;
  const used = Interact.update(player, worldMap, talking || InventoryScreen.active || player.dead || stuck, Input.wasPressed('interact'));
  if (talking) Dialogue.update(player, worldMap, dt);
  else if (!used && !player.dead && !stuck && Input.wasPressed('inventory')) InventoryScreen.show(!InventoryScreen.active);
  // step triggers go after E, which might have changed the map, so they never look at the new map in
  // the same frame. sound blocks go before warps, since Warps.checkStep() is what remembers the tile
  // you're on
  if (!used && !player.dead && !leaving && !Speed.testing) {
    SoundBlocks.checkStep(player, worldMap);
    Warps.checkStep(player, worldMap);
  }
  // last, after everything that could kill them this frame. E respawns (deathscreen.js)
  DeathScreen.update(dt, Input.wasPressed('interact'));
}

// the world and everything in it but text, lit, in world positions: { view, standing (the standing objects on screen) }
function drawScene() {
  gameCamera.begin();
  drawWorld(gameCamera, worldMap, Debug.shows('grid'));
  // particles lying on the floor go under everything (particles.js). wakes and ripples are on
  // liquids' surfaces, with the tiles (surface.js)
  const view = gameCamera.view();
  // for what's kept in pictures as big as the view (camera.js)
  const wide = gameCamera.wideView();
  // burnt ground, on the tiles under everything else (fire.js)
  Fires.drawScorch(view, worldMap);
  Wet.draw(worldMap, view.left, view.top, view.right, view.bottom); // watergun.js
  ElixirTrail.draw(worldMap, view.left, view.top, view.right, view.bottom); // elixirgun.js
  Rain.draw(worldMap, view, wide); // rain.js
  Footprints.draw(view); // footprints.js
  // shockwaves, and shadows under who's leaping or knocked flying (weapons.js)
  for (const c of [player, ...enemies]) {
    if (c.dead) continue;
    c.swing?.drawFloor?.();
    // off a cliff, once it's past the rock (cliffs.js)
    const up = c.fall && c.fall.time < c.fall.lasts * c.fall.clear ? 0 : c.fall?.up ?? c.flung?.up;
    // none over a pit, there's no floor for it
    if (up > 0 && !Pits.over(worldMap, c.x, feetY(c))) drawAirShadow(c, up); // swings.js
  }
  GroundShade.draw(worldMap, view); // groundshade.js
  Lighting.peopleShadows([player, ...enemies, ...npcs].filter((c) => !c.dead && c.air >= 0 && !Pits.over(worldMap, c.x, feetY(c)) && c.x > view.left - TILE && c.x < view.right + TILE && c.y > view.top - TILE && c.y < view.bottom + TILE)); // lighting.js
  // the shade under plants, which also draws them ready for their bands to be sorted in below (plants.js)
  Plants.drawFloor(wide, worldMap);
  Particles.drawFloor(view, worldMap);
  // sort by feet so whatever's lower on screen is in front. drops sort by their shadow (even while
  // they're being thrown), and so do arrows and flying particles. drops show in the editor too,
  // since you can place them there. standing objects (trees, wardrobes, objects.js) sort by their
  // base (or their wall's, objectFoot() in tilemap.js) and dead enemies' remains by where they fell (character.js). there can be thousands of
  // flying particles, so they keep their own sorted list and get drawn in runs between these
  // (particles.js). only what can reach onto the screen goes in: a village of npcs is mostly off it
  const near = (x, y, r) => x + r > view.left && x - r < view.right && y + r > view.top && y - r < view.bottom;
  const across = (art) => Math.max(artDrawnSize(art)?.w ?? 0, artDrawnSize(art)?.h ?? 0) + TILE;
  const characters = [];
  for (const c of [player, ...enemies, ...npcs]) {
    if (near(c.x, c.y, c.drawnReach())) characters.push(c);
    // what its picture's showing still moves on, which the lighting goes by for its shadow
    else c.artState();
  }
  // characters and standing objects behind a wall have the wall drawn again over them (wallsInFront()
  // in tilemap.js), so its height hides them. something on a wall (a sign) is part of it. what's
  // in their hands is drawn after and keeps itself behind walls (hideBehindWalls() in swings.js). no
  // swing once dead
  const character = (c) => {
    const feet = c.y + c.h / 2;
    const r = c.drawnReach();
    // down a pit (pits.js)
    if (c.air < 0) return { y: feet, draw: () => Pits.drawIn(worldMap, c.x, feet, -c.air, r, () => c.drawBody()) };
    return { y: feet, draw: () => {
      if (!c.dead) c.drawBehind();
      c.drawBody();
      worldMap.drawWallsOver({ x0: c.x - r, y0: c.y - r, x1: c.x + r, y1: feet + 4 }, feet);
      if (!c.dead && !c.swinging()) c.drawHeld();
    } };
  };
  // the near side of a swing goes over whoever's stood inside it, so it's drawn where it gets to
  const swing = (c) => ({ y: c.y + c.h / 2 + swingDepth(c.swinging()), draw: () => c.drawHeld() }); // swings.js
  const object = (o) => {
    const y = worldMap.objectFoot(o);
    return { y, draw: () => {
      // a tree you're behind opens up round you (plants.js)
      const opening = Editor.active ? null : Plants.treeOpening(o, worldMap, player);
      if (opening) Plants.drawOpened(o, worldMap, opening);
      else worldMap.drawObject(o, view);
      if (!worldMap.standsOnWall(o)) worldMap.drawWallsOver(worldMap.objectBox(o), y);
    } };
  };
  const standing = worldMap.standingObjects().filter((o) => worldMap.objectOnScreen(o, view));
  const things = [
    ...characters.map(character),
    ...characters.filter((c) => !c.dead && c.swinging()).map(swing),
    ...standing.map(object),
    // the dead and dropped things behind a wall are hidden by it too
    ...Remains.list.filter((r) => near(r.x, r.bottom, across(r.art))).map((r) => ({ y: r.bottom, draw: () => {
      Remains.draw(r);
      const a = across(r.art);
      worldMap.drawWallsOver({ x0: r.x - a, y0: r.bottom - a, x1: r.x + a, y1: r.bottom + 4 }, r.bottom);
    } })),
    ...worldMap.drops.map((d) => [d, Drops.where(d)]).filter(([, at]) => near(at.x, at.y, at.height + TILE * 2)).map(([d, at]) => ({ y: at.y, draw: () => {
      Drops.draw(d);
      worldMap.drawWallsOver({ x0: at.x - TILE, y0: at.y - at.height - TILE, x1: at.x + TILE, y1: at.y + 4 }, at.y);
    } })),
    // an arrow flying behind a wall is hidden by it like anything else, but not one whose spot's gone
    // over a wall's top edge: its tip's on the top then (Arrow.blocked() in weapons.js)
    ...arrows.filter((a) => near(a.x, a.y, a.height + ARROW.length * 2)).map((a) => ({ y: a.y, draw: () => {
      if (a.batted) drawStreak(a); // pan.js
      a.draw();
      if (!a.over) worldMap.drawWallsOver({ x0: a.x - ARROW.length, y0: a.y - a.height - ARROW.length, x1: a.x + ARROW.length, y1: a.y + 4 }, a.y);
    } })),
    // the fire on the map, in bands by where it stands (fire.js)
    ...Fires.things(Particles.fireField, view),
    ...Fires.people(),
    // grass, in bands by where it stands
    ...Plants.things(worldMap),
    ...LilyPads.things(),
    ...Critters.things(view),
    ...Ducks.things(view),
    ...Mist.things(worldMap, wide, view),
  ];
  things.sort((a, b) => a.y - b.y);
  Particles.drawFlyingWith(Mist.join(things), view, worldMap);
  // light and shadow over the map and its things (lighting.js)
  Lighting.draw(gameCamera, worldMap);
  Mist.drawGlow(); // mist.js
  // fog, colour and the rest of the map's atmosphere over all of it, then its areas' (atmosphere.js),
  // but under damage numbers, prompts and the editor's cursor so they stay readable
  Atmosphere.draw(gameCamera, worldMap);
  // halos round lights and glowing paint, through the fog
  Lighting.drawGlow();
  // the map's own finish over all of that (grading.js)
  Grading.draw(worldMap);
  // you and enemies outlined where something's in front of them (behind.js)
  if (!Editor.active) drawBehindOutlines(characters.filter((c) => !c.dead && (c === player || enemies.includes(c))), standing, worldMap, view);
  gameCamera.end();
  return { view, standing, characters };
}

// the world's drawn with a px for each of the art's (ART_SCALE), then scaled up under the text and ui, so everything in
// it is on one pixel grid, even what's turned, scaled or between two px (weapons, particles, shadows, light...).
// null draws it straight on, zoomed out so far that the art's px are smaller than the screen's
let worldSheet = null;
function worldCanvas() {
  const { zoom } = gameCamera;
  const density = 1 / (ART_SCALE * zoom);
  if (density >= pixelDensity()) return null;
  const px = ART_SCALE * zoom;
  const cols = Math.ceil(GAME_W / px - 0.01);
  const rows = Math.ceil(GAME_H / px - 0.01);
  if (!worldSheet) {
    const g = createGraphics(2, 2);
    g.noSmooth();
    // the graphics card reset, and it's forgotten its settings (remakePictures() in art.js)
    g.canvas.addEventListener('contextrestored', () => { if (worldSheet === g) { g.remove(); worldSheet = null; } });
    worldSheet = g;
  }
  if (worldSheet.pixelDensity() !== density || worldSheet.canvas.width !== cols || worldSheet.canvas.height !== rows) {
    worldSheet.pixelDensity(density);
    // a hair over, as p5 rounds down
    worldSheet.resizeCanvas((cols + 0.01) * px, (rows + 0.01) * px);
    worldSheet.noSmooth();
  }
  return worldSheet;
}

// puts it on the screen. the camera moves in whole px of it, so it's moved by what's left over, or walking
// would judder, and its edge px fill the gap that leaves. gives back where its corner went
function layWorld(world) {
  const { canvas } = world;
  const ctx = drawingContext;
  const camera = gameCamera;
  const px = ART_SCALE * camera.zoom;
  const over = (v) => (Math.round(v / ART_SCALE) * ART_SCALE - camera.pixelSnap(v)) * camera.zoom;
  // whole px of it to the middle, like Camera.middle()
  const x = over(camera.x + camera.shakeX) + GAME_W / 2 - Math.round(GAME_W / 2 / px) * px;
  const y = over(camera.y + camera.shakeY) + GAME_H / 2 - Math.round(GAME_H / 2 / px) * px;
  const { width: cols, height: rows } = canvas;
  const [w, h] = [cols * px, rows * px];
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  if (x > 0) ctx.drawImage(canvas, 0, 0, 1, rows, x - px, y, px, h);
  if (x + w < GAME_W) ctx.drawImage(canvas, cols - 1, 0, 1, rows, x + w, y, px, h);
  if (y > 0) ctx.drawImage(canvas, 0, 0, cols, 1, x, y - px, w, px);
  if (y + h < GAME_H) ctx.drawImage(canvas, 0, rows - 1, cols, 1, x, y + h, w, px);
  ctx.drawImage(canvas, 0, 0, cols, rows, x, y, w, h);
  ctx.imageSmoothingEnabled = smooth;
  return { x, y };
}

// the player and enemies on the screen: on whole art px the camera glides past them unevenly, and anyone keeping up with
// it looks like they're shaking. so while they move, their px (lit and all) are laid again over the sheet, right where
// they are, and they settle back onto the grid once they stop
const Steady = {
  // how fast they settle
  settle: 14,
  // where each was last frame, and how much of the way there from the grid they are, 0 to 1, and world px
  // that is: { x, y, much, offX, offY }
  of: new WeakMap(),
  // scratch pictures, an art px a pixel, with everyone down them: their shapes, what goes over the sheet (twice as
  // wide), and what's in front of them
  sheets: null,

  // real is where they really are, [character, x, y] each, back to front by their feet. inside onTheGrid(), so they're on the grid
  // (drawScene() gives what's on it: standing and characters)
  draw(world, real, dt, { standing, characters }) {
    const camera = gameCamera;
    const density = pixelDensity();
    const view = camera.view();
    const spots = [];
    let [w, h] = [256, 0];
    for (const [c, cx, cy] of real) {
      const was = this.of.get(c);
      const moved = was && Math.abs(cx - was.x) + Math.abs(cy - was.y) > 0.01;
      const much = moved ? 1 : approach(was?.much ?? 0, 0, this.settle, dt);
      const now = { x: cx, y: cy, much, offX: 0, offY: 0 };
      this.of.set(c, now);
      if (c.dead || Editor.active || (c === player && (Teleport.busy() || MagicDoor.busy()))) continue;
      const far = c.drawnReach();
      if (c.x + far < view.left || c.x - far > view.right || c.y + far < view.top || c.y - far > view.bottom) continue;
      const on = camera.drawnPosition(c.x, c.y);
      // rounded once, from where they are to the camera, or two roundings would shake them by a px
      const whole = (v) => Math.round(v * density) / density;
      const x = whole((whole((cx - camera.x - camera.shakeX) * camera.zoom) + GAME_W / 2 - on.x) * much);
      const y = whole((whole((cy - camera.y - camera.shakeY) * camera.zoom) + GAME_H / 2 - on.y) * much);
      if (!x && !y) continue;
      now.offX = x / camera.zoom;
      now.offY = y / camera.zoom;
      // the box round them, from a whole art px: world px, and its size in art px
      const reach = Math.ceil(far / ART_SCALE);
      spots.push({ c, x, y, left: c.x - reach * ART_SCALE, top: c.y - reach * ART_SCALE, size: reach * 2, row: h });
      w = Math.max(w, reach * 2);
      h += reach * 2;
    }
    if (!spots.length) return;

    const [shape, over, cover] = this.sized(w, h);
    const loose = this.loose(characters, spots, shape);
    drawingInto(shape, () => {
      for (const spot of spots) this.drawShape(spot);
    });
    drawingInto(cover, () => {
      for (const spot of spots) this.drawCover(spot, standing, loose, view);
    });
    const px = ART_SCALE * camera.zoom;
    // where their boxes are on the sheet
    drawingInto(world, () => {
      for (const spot of spots) {
        const corner = camera.drawnPosition(spot.left, spot.top);
        spot.at = { x: Math.round(corner.x / px), y: Math.round(corner.y / px) };
      }
    });
    // all of one before the next, since going between canvases is what's slow
    const ctx = over.drawingContext;
    const half = over.width / 2;
    // over and over, so what's see-through (blinking, rolling, the bars) is solid: it's only for its shape
    for (let i = 0; i < 5; i++) for (const at of [0, half]) ctx.drawImage(shape.canvas, at, 0);
    // less what's in front, or its px would be moved too, in their shape. and a px more of it: on the side they're going,
    // so they don't slide over its edge, and on the other for what's next to them, so its edge isn't smeared over them
    ctx.globalCompositeOperation = 'destination-out';
    for (const { x, y, size, row, covered } of spots) {
      if (!covered) continue;
      for (const [at, way] of [[0, 1], [half, -1]]) {
        for (const dx of new Set([0, Math.sign(x) * way])) for (const dy of new Set([0, Math.sign(y) * way])) ctx.drawImage(cover.canvas, 0, row, size, size, at + dx, row + dy, size, size);
      }
    }
    ctx.globalCompositeOperation = 'source-atop';
    for (const { x, y, at, size, row } of spots) {
      ctx.drawImage(world.canvas, at.x - Math.sign(x), at.y - Math.sign(y), size, size, 0, row, size, size);
      ctx.drawImage(world.canvas, at.x, at.y, size, size, half, row, size, size);
    }
    const smooth = drawingContext.imageSmoothingEnabled;
    drawingContext.imageSmoothingEnabled = false;
    for (const { x, y, left, top, size, row } of spots) {
      const corner = camera.drawnPosition(left, top);
      // what's next to them over the edge they're leaving, then them
      drawingContext.drawImage(over.canvas, 0, row, size, size, corner.x, corner.y, size * px, size * px);
      drawingContext.drawImage(over.canvas, half, row, size, size, corner.x + x, corner.y + y, size * px, size * px);
    }
    drawingContext.imageSmoothingEnabled = smooth;
  },

  // everyone, the dead and the dropped, in the order drawScene() has them when their feet are level: { c, x, y, r, feet, draw }, all
  // of each within r of x, y. whoever's in spots is copied off their shapes, which is quicker
  loose(characters, spots, shape) {
    const spotOf = new Map(spots.map((spot) => [spot.c, spot]));
    return [
      // nobody down a pit's in front of anyone (pits.js)
      ...characters.filter((c) => !(c.air < 0)).map((c) => ({ c, x: c.x, y: c.y, r: c.drawnReach(), feet: c.y + c.h / 2, draw: () => {
        // over and over while it's blinking see-through, as in behindOutlines() (behind.js)
        for (let i = c.invincible > 0 || c.safe > 0 ? 8 : 1; i > 0; i--) {
          const spot = spotOf.get(c);
          if (spot) {
            const { left, top, size, row } = spot;
            drawingContext.drawImage(shape.canvas, 0, row, size, size, left, top, size * ART_SCALE, size * ART_SCALE);
            continue;
          }
          if (!c.dead) c.drawBehind();
          c.drawBody();
          if (!c.dead) c.drawHeld();
        }
      } })),
      ...Remains.list.map((r) => ({ x: r.x, y: r.bottom, r: Math.max(artDrawnSize(r.art)?.w ?? 0, artDrawnSize(r.art)?.h ?? 0) + TILE, feet: r.bottom, draw: () => Remains.draw(r) })),
      ...worldMap.drops.map((d) => [d, Drops.where(d)]).map(([d, at]) => ({ x: at.x, y: at.y, r: at.height + TILE * 2, feet: at.y, draw: () => Drops.draw(d) })),
    ];
  },

  // draw() in world positions, kept to a spot's place on the scratch pictures
  inSpot({ left, top, size, row }, draw) {
    const ctx = drawingContext;
    push();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.beginPath();
    ctx.rect(0, row, size, size);
    ctx.clip();
    ctx.setTransform(1 / ART_SCALE, 0, 0, 1 / ART_SCALE, -left / ART_SCALE, row - top / ART_SCALE);
    draw(ctx);
    pop();
  },

  // everything of theirs that's moved with them
  drawShape(spot) {
    this.inSpot(spot, () => {
      spot.c.drawBehind();
      spot.c.drawBody();
      spot.c.drawHeld();
      drawBars([spot.c], false);
    });
  },

  // what's in front of them, which stays where it is: others, things and walls
  drawCover(spot, standing, loose, view) {
    const { c, left, top, size } = spot;
    const feet = c.y + c.h / 2;
    const box = { x0: left, y0: top, x1: left + size * ART_SCALE, y1: top + size * ART_SCALE };
    const over = (b) => b.x0 < box.x1 && b.x1 > box.x0 && b.y0 < box.y1 && b.y1 > box.y0;
    const own = loose.findIndex((o) => o.c === c);
    const close = (o) => over({ x0: o.x - o.r, y0: o.y - o.r, x1: o.x + o.r, y1: o.y + o.r });
    const others = loose.filter((o, i) => (o.feet > feet || (o.feet === feet && i > own)) && close(o));
    // bars go over everyone, even whoever's in front
    const barred = loose.filter((o) => o.c && o.c !== c && !npcs.includes(o.c) && close(o)).map((o) => o.c);
    // not a tree that's opened up round you (plants.js)
    const things = standing.filter((o) => over(worldMap.objectBox(o)) && worldMap.objectFoot(o) >= feet && !Plants.treeOpening(o, worldMap, player));
    const walls = worldMap.wallsInFront(box, feet);
    spot.covered = others.length + barred.length + things.length + walls.length > 0;
    if (!spot.covered) return;
    this.inSpot(spot, (ctx) => {
      const rub = (draw) => {
        ctx.globalCompositeOperation = 'destination-out';
        draw();
        ctx.globalCompositeOperation = 'source-over';
      };
      // a swing goes over whoever's stood inside it, as in drawScene()
      const swing = c.swinging();
      const near = swing ? feet + swingDepth(swing) : -Infinity; // swings.js
      const inside = others.filter((o) => o.feet <= near);
      for (const o of inside) o.draw();
      if (inside.length) rub(() => c.drawHeld());
      for (const o of others) if (o.feet > near) o.draw();
      for (const o of things) worldMap.drawObject(o, view, false);
      ctx.fillStyle = '#000';
      for (const b of walls) ctx.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
      drawBars(barred, Teleport.busy() || MagicDoor.busy());
      // nothing's in front of these
      rub(() => drawBars([c], false));
    });
  },

  // the scratch pictures, cleared, for w by h of shapes. they only grow, and are never small, as the browser keeps
  // little ones off the graphics card, and copying from it to them is slow
  sized(w, h) {
    const [had] = this.sheets ?? [];
    if (!had || had.width < w || had.height < h || !this.sheets[1].width) {
      const [wide, high] = [w, h].map((v, i) => Math.ceil(Math.max(v, (i ? had?.height : had?.width) ?? 0) / 256) * 256);
      this.sheets?.forEach((g) => g.remove());
      this.sheets = [wide, wide * 2, wide].map((v) => lightGraphics(v, high)); // lighting.js
    }
    for (const g of this.sheets) {
      const ctx = g.drawingContext;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, g.width, g.height);
    }
    return this.sheets;
  },
};

// runs draw() with everyone on whole art px, so all of them (body, paws, weapon, bars) moves together
function onTheGrid(draw) {
  const moved = [player, ...enemies, ...npcs].map((c) => [c, c.x, c.y]);
  const real = moved.slice(0, 1 + enemies.length).sort((a, b) => a[2] + a[0].h / 2 - b[2] - b[0].h / 2);
  for (const [c] of moved) {
    c.x = onArtGrid(c.x); // art.js
    c.y = onArtGrid(c.y);
  }
  try {
    draw(real);
  } finally {
    for (const [c, cx, cy] of moved) {
      c.x = cx;
      c.y = cy;
    }
  }
}

// health bars, meters and stars over the light, fog and glowing paint, so they stay readable in the dark and in front of a
// lit door without lighting the ground round them (npcs and the dead have none)
function drawBars(characters, onTheWay) {
  const shown = characters.filter((c) => !c.dead && !(c === player && onTheWay));
  for (const c of shown) if (c.trailHealth < c.maxHealth && !(c.air < 0)) c.drawHealthBar();
  for (const c of shown) drawDazed(c); // weapons.js
  if (!shown.includes(player)) return;
  player.drawBreath();
  player.drawWindup();
}

function draw() {
  // the loading screen covers it till then (loadGame())
  if (!mapsReady) return;

  // how long the last frame took in seconds, capped (MAX_DT in config.js)
  const dt = Math.min(deltaTime / 1000, MAX_DT);

  // 1. input
  Input.update();
  // before anything else uses the mouse, so clicking on the ui doesn't also count as a click in the game
  UI.update();
  if (Input.wasPressed('fullscreen')) toggleFullscreen();
  // the title screen has the whole screen, and the game waits (titlescreen.js)
  TitleScreen.skip();
  if (TitleScreen.active) return TitleScreen.frame(dt);
  // and so does the fall to somewhere new (falling.js)
  if (Falling.now) return Falling.frame(dt);

  // the mouse in world positions
  const aimScreen = Input.aimPoint();
  const aim = aimScreen ? gameCamera.screenToWorld(aimScreen.x, aimScreen.y) : null;

  // 2. update: dev tools first (they can move the player and zoom), and the camera last
  // the screen's shutting: going back to the title screen, which stops the world, or off to somewhere new, which doesn't
  const shutting = TitleScreen.closing !== null;
  const goingBack = shutting && !Falling.leaving;
  if (!shutting) Debug.update(player, gameCamera, worldMap, aim, dt);
  // in the editor WASD moves the camera and everyone stands still. the pause menu stops everything
  // (pausemenu.js)
  //
  // multiplayer: both of these stop the whole world: enemies, arrows, warps, particles. one player
  // can't pause everyone else's game, so the pause menu (and Auto pause when the window loses focus)
  // would become just a menu over a world that keeps going, with your player standing still like the
  // inventory does. the editor opening would need the same, or to only work alone. any other box open
  // while playing (dev mode's Player look, player.js) pauses it the same way, so typing doesn't walk
  const paused = !Editor.active && (PauseMenu.active || FormBox.active || warmingUp || goingBack);
  // cars drive on, stopping at red lights and for each other, before anything reads where they are
  // this frame (soundblocks.js). in the editor too, honking at nobody
  if (!paused) SoundBlocks.drive(worldMap, dt, Editor.active ? [] : [player, ...enemies, ...npcs]);
  if (Editor.active) {
    Editor.update(worldMap, gameCamera, aim, dt);
  } else if (paused) {
    if (FormBox.active) FormBox.update();
  } else {
    updatePlaying(dt, aim);
  }
  gameCamera.lookUp = Editor.active ? 0 : Atmosphere.lookUp(worldMap);
  gameCamera.gaze = Editor.active ? 0 : Atmosphere.lookUp(worldMap, 'gaze');
  gameCamera.lead = player.leadFor > 0 && !player.dead ? player.lead : { x: 0, y: 0 };
  gameCamera.update(dt);
  Graphics.watch(deltaTime, !paused && !Editor.active); // graphics.js
  // the colours its art's in, before anything grows or is drawn in them (mapcolours.js)
  MapColours.wear(Atmosphere.showing(worldMap)?.colours ?? '', worldMap);
  // in the editor too, so the Particles tab can try them out and tiles show theirs while you edit them
  // (particles.js). tiles and objects on screen that keep making particles go first, but not under the
  // full screen editors, where you can't see them
  if (!WarpGraph.active && !SoundEditor.active && !paused) ParticleEmitters.update(dt, worldMap, gameCamera.view());
  // the map's fire burns and spreads, fed by everything burning (fire.js)
  if (!paused) Fires.update(dt, worldMap, gameCamera.view());
  if (!paused) Goo.update(dt, worldMap); // goo.js
  // grass and the like sways, and feels everything that's just moved, swung, flown or burnt (plants.js)
  if (!paused) Plants.update(dt, worldMap, gameCamera.wideView());
  if (!paused) LilyPads.update(dt, worldMap, gameCamera.view()); // lilypads.js
  if (!paused) Critters.update(dt, worldMap, gameCamera.view()); // critters.js
  if (!paused) Ducks.update(dt, worldMap); // ducks.js
  if (!paused) Backgrounds.update(dt, worldMap, player); // backgrounds.js
  if (!paused) SpaceWindow.update(dt, worldMap, gameCamera.view(), gameCamera); // spacewindow.js
  // the map's and its areas' flashes of lightning and background sounds (atmosphere.js), going by
  // where the player's feet are, or the middle of the screen in the editor. their weather is
  // particles, so it's in ParticleEmitters
  if (!paused) {
    Atmosphere.update(worldMap, dt, Editor.active ? gameCamera : { x: player.x, y: player.y + feetBelowCentre(PLAYER) });
    Particles.update(dt, worldMap, waders([player, ...enemies, ...npcs])); // surface.js
    Wakes.update(dt); // wakes.js
    Footprints.update(dt); // footprints.js
    Mist.update(dt, worldMap, [player, ...enemies, ...npcs]); // mist.js
    Rain.update(dt, worldMap, [player, ...enemies, ...npcs]); // rain.js
    HeldLights.update(dt); // heldlights.js
    Lighting.update(dt, worldMap); // lighting.js
    DamageNumbers.update(dt);
    Remains.update(dt); // character.js
  }
  // sounds get quieter the further they are from the player's feet, and higher or lower as they and
  // the player move (the doppler effect, sound.js). this runs in the editor too, so finished sounds
  // (like the sound editor's previews) still get tidied up
  Sound.update({ x: player.x, y: player.y + feetBelowCentre(PLAYER), map: worldMap }, dt);
  // the map's song for the hour, quieter under someone talking or the pause menu (music.js)
  if (!warmingUp) Music.update(Editor.active || shutting ? '' : Music.wanted(lookOf(worldMap), Lighting.hourOn(worldMap)), PauseMenu.active ? MUSIC.paused : Dialogue.active ? MUSIC.talking : 1);

  // 3. draw, from back to front. the warp graph and the sound editor cover the whole screen
  // (warpgraph.js, soundeditor.js), so skip drawing the world under them. a big map with lots of warps
  // is slow and would slow them down
  if (!WarpGraph.active && !SoundEditor.active) onTheGrid((real) => {
    const world = worldCanvas();
    const onTheWay = Teleport.busy() || MagicDoor.busy();
    let shown;
    Backgrounds.sheet = world; // backgrounds.js
    const scene = () => {
      shown = drawScene();
      gameCamera.begin();
      drawBars([player, ...enemies], onTheWay);
      gameCamera.end();
    };
    if (world) {
      drawingInto(world, scene); // lighting.js
      const { x, y } = layWorld(world);
      Backgrounds.lay(x, y, worldMap, shown.view, [player, ...enemies, ...npcs]); // backgrounds.js
      Steady.draw(world, real, dt, shown);
    } else {
      scene();
      Steady.of = new WeakMap();
    }
    const { view } = shown;
    gameCamera.begin();
    for (const enemy of enemies) {
      const { offX = 0, offY = 0 } = Steady.of.get(enemy) ?? {};
      enemy.x += offX;
      enemy.y += offY;
      enemy.drawWords(); // enemy.js
      enemy.x -= offX;
      enemy.y -= offY;
    }
    // over everything, so they're never hidden behind someone (weapons.js)
    DamageNumbers.draw();
    // your pixels in a teleporter, and the dark closing in
    if (!Editor.active) Teleport.draw(view);
    if (!Editor.active) MagicDoor.draw(view);
    // what each tile is to the light: floor, a wall's face or top and how tall (lighting.js)
    if (Debug.shows('heights')) drawTileHeights(worldMap, gameCamera);
    // dev mode: each enemy's ai and its route (pathfinding.js)
    if (Debug.shows('paths')) drawEnemyPlans(enemies, gameCamera);
    // dev mode: red boxes round what attacks hit (character.js)
    if (Debug.shows('bodies')) drawHitboxes([player, ...enemies, ...npcs], gameCamera);
    // sound blocks set to be seen (soundblocks.js). the editor draws every block its own way
    if (!Editor.active) SoundBlocks.draw(worldMap);
    // what npcs are saying to themselves and each other (chatter.js)
    if (!Editor.active) Chatter.draw();
    // the E over whatever's in reach (interact.js)
    if (!Editor.active && !Dialogue.active) Interact.drawPrompt();
    if (Editor.active) Editor.drawCursor(worldMap, gameCamera, aim);
    // the texture inspector's outlines, while the mouse is on the map and not a window (inspector.js)
    if (Debug.shows('textures') && UI.hovered === null) TextureInspector.drawOnMap(worldMap, aim);
    gameCamera.end();
    // red round the edges when the player's just been hit (hud.js)
    if (!Editor.active) drawHurtFlash(player);
  });
  // dark with "You died" over the world while dead, not in the editor, and its Respawn button not over
  // the pause menu (deathscreen.js)
  DeathScreen.draw(!Editor.active, !Editor.active && !paused);

  // the ui, in screen positions. the editor fades it out while you move (editor.js), and globalAlpha
  // lasts until pop()
  push();
  if (Editor.active) drawingContext.globalAlpha = Editor.uiAlpha;
  Debug.draw(player, gameCamera, worldMap, aim);
  if (!Editor.active) Hotbar.draw(!Dialogue.active && !InventoryScreen.active && !player.dead);
  // health and the rest (hud.js). the dialogue box covers the bottom, and the death screen says enough
  if (!Editor.active && !Dialogue.active && !player.dead) drawHud(player);
  // the texture inspector's panel, under windows and menus (inspector.js)
  if (Debug.shows('textures') && UI.hovered === null) TextureInspector.draw(worldMap, aim);
  // dev mode can outline every ui element (debug.js)
  UI.draw(Debug.shows('hitboxes'));
  InventoryScreen.drawDragged();
  pop();
  if (Speed.testing) showMessage(Speed.testing.say); // speed.js
  drawMessage();
  // words for sounds, if they're on (access.js)
  Captions.draw();
  if (worldMap.name === FALLBACK_MAP) drawNoMapsMessage();
  if (Input.focused) {
    drawCrosshair(Input.mouse, Input.mouseHeld('left'), UI.hovered !== null);
  } else {
    drawClickToPlay();
  }
  // the hole the title screen leaves by, opening on the player
  TitleScreen.drawHole(dt);
}
