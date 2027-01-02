// all the numbers you might want to tweak, kept in one place

// ---------- screen ----------
// the game is laid out and played at 960 x 540 game px (16:9). that's separate from how sharp it's
// drawn: the canvas draws at the resolution it's shown at (fitResolution() in sketch.js), so it's the
// same game in the page and full screen at 1920 x 1080, just sharper. the game maths never cares about
// the real screen size
const GAME_W = 960;
const GAME_H = 540;

// tile size in px. 960 x 540 fits 30 x about 17 tiles. the camera scrolls, so the half row doesn't
// matter
const TILE = 32;

// ---------- experiments ----------
// things being tried out that might go or change. each has a switch here, and its name in an
// EXPERIMENT(...) comment everywhere it touches the rest of the game, so searching for that finds it all

// EXPERIMENT(attack-poses): characters hold and swing weapons with their own arms, leaning into it. false is
// how it was before. poses.js says how to take it out for good
const ATTACK_POSES = true;

// ---------- art ----------
// how the game's pictures work is in art.js. the art is drawn at 16 px a tile, so each picture px is
// drawn as a 2 x 2 block of game px. a picture's own "scale" setting overrides it. tile textures
// always fill their tile, whatever their size
const ART_SCALE = 2;

// the fonts for the game's words (setText() in utils.js, buttons): GAME_FONT for everything the player
// sees (hud, inventory, talking, menus), EDITOR_FONT (from google fonts, squimble-quest.html) while the
// map editor's open. GAME_FONT is the game's own, drawn in assets/squimble-quest/fonts (make-font.js
// there says how to change a letter) and loaded in css/squimble-quest.css
const GAME_FONT = 'Squimble';
const EDITOR_FONT = 'Quicksand';

// pictures for the game's ui, each a picture setting (art.js) or null for the drawn shapes it has now.
// boxes stretch to fit with their "edge" kept (a nine slice), so one picture fits any size. the map
// editor's own ui stays drawn, apart from its category icons
const UI_ART = {
  // the map editor's category rail (CategoryRail in editor.js), by kind (EDITOR_TABS), 16 x 16 and light
  // on clear. a kind left out or null keeps its drawn line icon
  editorIcons: Object.fromEntries(['accessory', 'ammo', 'armour', 'consumable', 'enemy', 'light', 'material', 'npc', 'particle', 'quest', 'sound', 'tile', 'tool', 'treasure', 'trigger', 'voice', 'weapon']
    .map((kind) => [kind, `assets/squimble-quest/editor-icons/${kind}.png`])),
  // hotbar, inventory and chest slots, and the picked hotbar slot (falls back to slot plus a ring)
  slot: null,
  slotPicked: null,
  // what goes in an empty equipment slot, by wear place (WEAR_PLACES in items.js), drawn in the middle
  wearIcons: { head: null, body: null, legs: null, feet: null, accessory: null },
  // behind the inventory screen and a chest's box, and the pause menu
  panel: null,
  // behind the picture of you on the inventory screen
  characterPreview: null,
  // the talking box along the bottom (dialogue.js), and showMessage()'s box along the top (hud.js)
  dialogue: null,
  message: null,
  // the key over things you can press E on (drawKeyPrompt() in npc.js). the key's letter goes on top
  keyPrompt: null,
  // the mouse, drawn in the middle, and over something clickable (hud.js). Crosshair size scales them
  crosshair: null,
  crosshairOverUI: null,
  // the health bar over a character's head (Character.drawHealthBar()): behind it, and its health
  healthBar: null,
  healthFill: null,
  // the player's health bar in the corner (HUD.health): its frame, the empty part, and the health
  playerHealth: null,
  playerHealthBack: null,
  playerHealthFill: null,
  // the death screen (deathscreen.js): over the whole screen instead of the dark, and instead of
  // "You died"
  deathBackground: null,
  deathTitle: null,
};

// how the game's ui is drawn where it has no UI_ART picture (uilook.js): a style for the shapes and a
// set of colours, both picked on the pause menu's Look tab (GAME_SETTINGS.uiStyle and uiColours), so
// any style goes with any colours. the styles, by name with what the menu calls them:
//   folder   paper folders: headings on tabs sticking up from the top, a darker strip along the bottom
//   satchel  a stitched bag: a dashed stitch line round the inside of every panel
//   crate    a wooden crate: bevelled edges, a nail in each corner, and the picked slot lifts up
const UI_STYLES = {
  folder:  'Folder',
  satchel: 'Satchel',
  crate:   'Crate',
};

// the colour sets, each with:
//   label                         what the pause menu calls it
//   outline                       round every box
//   face, light, shade            panels and tags, and their lighter and darker edges
//   detail                        satchel's stitches and crate's nails
//   tab                           folder tabs that aren't open
//   well, wellTop, wellOutline    slots, bars and tick boxes, sunk in (wellTop is the shadow along their top)
//   text, dimText, icon           words, quieter words (hints, slot numbers) and empty slots' wear icons
//   accent, accentEdge, accentLight, accentText  the picked slot, sliders, buttons and open tabs, their
//                                 edge, the shine along a button's top, and words on them
//   key, keyEdge, keyText         the little keys, like the E over things you can use
//   health, healthLight, healthBack  the health bar, its top row, and its empty part
//   shadow                        under boxes
const UI_COLOURS = {
  leather: {
    label: 'Leather',
    outline: '#4a2c17', face: '#7d5634', light: '#906541', shade: '#6a4729', detail: '#e2c48f', tab: '#664429',
    well: '#5c3d23', wellTop: '#472e19', wellOutline: '#4a2c17',
    text: '#fbefd6', dimText: '#dcc29a', icon: '#9a7350',
    accent: '#f7c843', accentEdge: '#c28a22', accentLight: '#ffe48e', accentText: '#4a2a0e',
    key: '#fbefd6', keyEdge: '#c09a6a', keyText: '#4a2c17',
    health: '#d9534a', healthLight: '#f08a6a', healthBack: '#3b2516',
    shadow: 'rgba(10, 6, 3, 0.45)',
  },
  paper: {
    label: 'Paper',
    outline: '#4b3021', face: '#ecdfc2', light: '#f6eed9', shade: '#d6c29b', detail: '#a88b63', tab: '#cfb98f',
    well: '#d2bc93', wellTop: '#b8a075', wellOutline: '#a88b63',
    text: '#3f2a1d', dimText: '#86684f', icon: '#a3865c',
    accent: '#e8843c', accentEdge: '#b85d22', accentLight: '#f6ac6c', accentText: '#fff6e6',
    key: '#fff6e6', keyEdge: '#c7a982', keyText: '#3f2a1d',
    health: '#d4513f', healthLight: '#f08a6a', healthBack: '#6b4c37',
    shadow: 'rgba(18, 10, 6, 0.45)',
  },
  cocoa: {
    label: 'Cocoa',
    outline: '#22170f', face: '#3b2b22', light: '#55412f', shade: '#2c2019', detail: '#7a5f49', tab: '#2f231c',
    well: '#2a1f19', wellTop: '#1e1611', wellOutline: '#22170f',
    text: '#f4e7cf', dimText: '#b39b80', icon: '#6e5746',
    accent: '#f0b06a', accentEdge: '#b87a3a', accentLight: '#f8cf98', accentText: '#3b2b22',
    key: '#f4e7cf', keyEdge: '#a68c70', keyText: '#3b2b22',
    health: '#e06a50', healthLight: '#f29a78', healthBack: '#1e1611',
    shadow: 'rgba(0, 0, 0, 0.35)',
  },
};

// ---------- hud ----------
// what stays on screen while playing (hud.js), a block per piece. pieces sit round the edges so the
// middle, where you are, stays clear: the hotbar's bottom middle, captions bottom right, messages top
// middle, and dev mode and the editor use the top left.
//   show     false hides it
//   anchor   which part of the screen it's stuck to: 'top left', 'top', 'top right', 'left', 'middle',
//            'right', 'bottom left', 'bottom' or 'bottom right'
//   x, y     px in from the edges it's stuck to. on a middle (like 'bottom'), x moves it right instead
//   w, h     its size in px
// the rest are that piece's own. its pictures are in UI_ART
const HUD = {
  // the player's health, on the hotbar's line so the bottom is one strip and the top stays clear
  health: {
    show: true,
    anchor: 'bottom left',
    x: 16,
    y: 16,
    // the whole thing: the locket with the heart, and the vial of health. the locket is h across, an
    // odd number of ui pixels (UI_PX) so the heart can sit in its middle. its colours are the ui's
    // (UI_COLOURS)
    w: 224,
    h: 38,
    // below this share of max health the heart beats, once every beat seconds
    low: 0.3,
    beat: 0.9,
    // the light part showing health just lost, which drains away (COMBAT.healthDrain)
    trailColour: 'rgba(255, 255, 255, 0.75)',
    // a notch along the vial every this much health
    segment: 10,
    // "73 / 100" on the vial, false for none
    numbers: true,
  },
  // how many dubloons you've got. it's only there for a bit after you pick one up, and with the inventory open
  dubloons: {
    show: true,
    anchor: 'top right',
    x: 16,
    y: 16,
    // room for a long number, which it's as wide as. the coin's h across (its picture at ART_SCALE)
    w: 120,
    h: 32,
    // seconds it stays after the last one, and takes to drop in or go
    stay: 3.5,
    slide: 0.22,
    // seconds the "+10" under it stays after the last one. any you get before then add to it
    gain: 2,
  },
  // a tag for each thing you've just picked up, going down from under the dubloons and their "+10" (the bottom right is the
  // captions', access.js)
  pickups: {
    show: true,
    anchor: 'top right',
    x: 16,
    y: 66,
    // the widest and how tall a tag is, and the gap between them
    w: 240,
    h: 48,
    gap: 6,
    // the most at once. another takes the oldest's place
    most: 5,
    // seconds a tag stays, and takes to slide in or out
    stay: 3,
    slide: 0.22,
  },
};

// the most seconds one frame can count as. without this the player would jump forward after the tab
// was in the background for a while
//
// multiplayer: this means a computer running under 20 fps plays in slow motion, and a hidden tab
// doesn't run at all (the browser stops drawing it), so each computer's game runs at its own speed.
// fine alone, but players would drift apart. the server would run the rules at a steady tick, and
// this cap would only be for drawing
const MAX_DT = 0.05;

// ---------- camera ----------
const CAMERA = {
  // how fast it catches up, higher is snappier. Infinity locks on with no delay
  followSpeed: 8,
  // same thing but for zoom
  zoomSpeed: 10,
  // 1 is normal, 2 is twice as big, 0.5 is half size (so you see twice as much)
  minZoom: 0.25,
  // what's round the screen is got ready for zooming out this far, so it's smooth. further still works, but may
  // stutter on the way
  readyZoom: 0.5,
  maxZoom: 3,
  // seconds a kick (Camera.kick(), a gun firing) takes to mostly spring back, and the most px kicks
  // add up to when they come quickly
  kickTime: 0.06,
  kickMost: 10,
  // a look's gaze (atmosphere.js): seconds you stand still before the view climbs, how long it takes to get
  // there, and to come back once you move
  gazeWait: 1.2,
  gazeTime: 6,
  gazeBack: 0.8,
};

// ---------- combat ----------
// how hits feel, for everyone. each weapon's own numbers (knockback, shake, hit stop...) are its
// settings (weapons.js), changed in the editor's Weapons tab
const COMBAT = {
  // how fast knockback, lunges and recoil slow down, higher stops sooner. something pushed at speed v
  // slides about v / pushFade px
  pushFade: 8,
  // knockback and recoil take over walking until they've slowed to this many px/s
  // (Character.pushedHard())
  pushLockEnd: 40,
  // seconds an attack click is remembered, so clicking just before the weapon's ready (or during a
  // hit stop) still attacks as soon as it can. makes combos easy to keep going
  attackBuffer: 0.2,
  // a killing blow: the swinger's hit stop is at least this many seconds, and the screen shakes this
  // many px more, so finishing something off feels like it (hitWith(), MeleeSwing.strike())
  killHitStop: 0.09,
  killShake: 2,
  // seconds something that's hit gets squashed wide and short for, and how much (0.25 is 25% wider).
  // only how it's drawn, the hitbox stays the same (Character.drawBody())
  squashTime: 0.14,
  squash: 0.25,
  // the same for how far down an enemy crouches before it swings (its tell, Character.coiled())
  coil: 0.24,
  // how much of a health bar the light trail of lost health drains a second, once the hurt flash is
  // over (Character.drawHealthBar())
  healthDrain: 0.6,
};

// being hurt by something that isn't an attack (Character.harm()): spikes, lava, being on fire, a fall.
// damage by the second adds up and comes off in beats (Character.smart()), at least `beat` seconds apart and
// once there's `least` of it, so each one can be seen and heard. no quicker than 3 a second, as the glow
// pulses with it. then what each kind looks and sounds like:
//   sound      (sounds/), with its soundPitch, soundVolume and soundWobble like a weapon's
//   ouch       seconds before the player's own hurtSound can go again
//   bleeds     bursts their hitParticles, like a weapon does
//   particles  effects that burst off them (particles/)
//   shake      the camera's px and seconds
//   stop       a hit stop, seconds
//   number     the colour of the player's damage numbers, if not the usual red (which can't be read on lava)
//   glow       the glow round the player's screen (drawHurtFlash() in hud.js): r, g, b, how strong and its seconds
const HARM = {
  beat: 0.4,
  least: 3,
  kinds: {
    stab: { sound: 'thwack', soundPitch: 1.35, soundVolume: 0.8, soundWobble: 0.08, ouch: 0.5, bleeds: true, particles: [], shake: [4, 0.15], stop: 0.05, glow: { rgb: '200, 20, 20', strong: 0.45, time: 0.6 } },
    // lasts longer than a beat, so it throbs while they're in it rather than blinking
    heat: { sound: 'pan-sizzle', soundPitch: 0.85, soundVolume: 0.7, soundWobble: 0.12, ouch: 1.6, bleeds: false, particles: ['burn-smoke', 'embers', 'embers', 'embers'], shake: [2, 0.12], stop: 0, glow: { rgb: '255, 60, 10', strong: 0.5, time: 1.2 }, number: '#fff1a8' },
    // landing has its own thud, dust and shake (land() in cliffs.js, comeUp() in pits.js)
    fall: { sound: null, ouch: 0, bleeds: false, particles: [], shake: null, stop: 0, glow: { rgb: '200, 20, 20', strong: 0.45, time: 0.6 } },
  },
};

// healing from a potion (Player.drink()). the health itself comes straight away, and the rest is for show:
//   hearts  each one that comes off them (the healing and healing-small effects, particles/): seconds after the
//           drink, px across from the middle, px up from it, and whether it's a small one. by hand, so they take
//           turns either side of the face and never land on each other
//   gulp    they duck at each swallow (at, the same as the drink sound's), then spring up tall and settle: how
//           much (0.1 is 10% shorter), how fast it springs, and how fast that dies away (Player.coiled())
//   warmth  a band of light up through them from the feet (Player.drawWarmth()): when it starts, how long it
//           takes, how many art px tall it is, and its colour, which lights the fur up and leaves the outlines dark
//   light   what it gives off, so the hearts show in the dark (Player.healLights()): its colour, how strong, how
//           far it reaches and how high up it is, px, and the seconds it takes to come up, stays, and dies away
//   chime   seconds until its sound, once some of it's gone down
//   fill    the share of max health a second the hud's vial fills up by
//   soak    seconds between the small hearts coming off anyone while elixir heals them (Character.soothe())
const HEAL = {
  hearts: [
    { at: 0.1, x: -25, up: 8 },
    { at: 0.24, x: 24, up: 12 },
    { at: 0.46, x: -33, up: 0, small: true },
    { at: 0.6, x: 32, up: 2, small: true },
    { at: 0.68, x: -2, up: 36 },
  ],
  gulp: { at: [0, 0.3, 0.58], by: 0.16, spring: 22, dies: 8 },
  warmth: { at: 0.1, time: 0.5, tall: 9, colour: '#70543c' },
  light: { colour: '#ffb896', strength: 0.8, radius: 110, height: 30, rise: 0.25, stay: 0.7, fall: 0.6 },
  chime: 0.2,
  fill: 0.6,
  soak: 0.9,
};

// px: walking straight into a post (an object with a hitbox, like a lamp post) that the feet only
// catch this much of steps round it instead of stopping (Character.slipRound())
const SLIP_ROUND = 14;

// the dodge roll (Character.startRoll()), whatever's in your hand. it goes where you're walking, or
// towards the mouse if you're standing still. it's for fighting, not for getting about:
//   - it's a jump: nothing on the ground it goes over counts (lava, spikes, water, fire), only what it lands
//     on. walls and people still stop it, so you go round them
//   - it pushes off, keeps its speed through the air, bends the way you steer and eases down into a walk
//   - each one takes a breath, and with none left you can't. they're the bars over your head
//     (Character.drawBreath()), gone when they're all full. fighting's what fills them: hurting things,
//     killing them, and all of them when an enemy first comes after you. they hardly come back otherwise, so
//     rolling everywhere isn't a sprint
//   - rolling through an attack (Character.dodged()) gets back the breath it took:
//     you can roll again right away, whoever swung at you stumbles, and your next hit's a counter
//   - it gets you out of a windup or the end of a swing, and your weapon's ready when you come up.
//     attacking then does its rollHit (weapons.js)
const ROLL = {
  // px, about 4 tiles, and seconds. sand and heavy weapons (carrySpeed) make it shorter, like walking
  distance: 140,
  time: 0.36,
  // its speed over it (rollGone() in character.js), in parts of its fastest and of its time: it sets off at
  // `start`, is at its fastest by `rise`, holds that till `ease` and lands at `end`, a bit over walking
  start: 0.45,
  rise: 0.12,
  ease: 0.45,
  end: 0.48,
  // how fast it bends towards where you steer, radians a second
  steer: 5,
  // seconds after it that its speed runs on into walking, and how quickly it does (higher is sooner)
  glide: 0.35,
  glideGrip: 9,
  // seconds from the start where nothing can hit it at all, the dodge itself. after that it can be
  // hit, but its hitbox is still small
  invincible: 0.27,
  // how tall its hitbox (bodyBox()) is while rolling, in parts of its standing height. it stays on its
  // feet, so it ducks under things aimed high
  height: 0.5,
  // seconds from the start of one roll to the next, times the roll of what you're wearing (the quick
  // charm, items.js). and how long a press that can't roll yet is remembered
  cooldown: 0.5,
  buffer: 0.25,
  // how far through a swing's sweep a roll can cut it off, so you can hit and get out
  swingOut: 0.6,
  // how many rolls you've breath for. how much damage you do for one back (damage rather than hits, or a
  // fast gun would never run out), and how many a kill gives on top. and seconds for one to come back by
  // itself (times the same) in a fight, so you're never stuck without, and out of one
  breaths: 3,
  breathDamage: 60,
  killBreath: 0.5,
  breathTime: 2.5,
  idleBreathTime: 10,
  // it's a fight for this many seconds after a hit or a dodge, and with an enemy after you this near, px
  fightTime: 3,
  fightRange: 320,
  // seconds they shake for when you try with none left, and the sound of it (like the ones below)
  winded: 0.25,
  windedSound: ['ui-click', 0.6, 0.6],
  // the last seconds of its picture, getting up again after the roll. attacking cuts it off
  getUp: 0.09,
  // seconds in that a click attacks from, ending the roll early, and seconds after one that an attack still
  // counts as out of it. a bow's already drawn this much of the way
  attackFrom: 0.2,
  attackWindow: 0.2,
  drawn: 0.5,
  // rolling through an attack: seconds whoever swung it stumbles, seconds you've got to hit back, and how
  // much harder that hits and staggers, in the counter's colour
  stumble: 0.45,
  // seconds it hangs there as you go past
  dodgeStop: 0.1,
  counterTime: 1.2,
  counter: 1.6,
  // times the lunge of a counter straight out of the roll, to dash back at whoever you've just gone past
  counterLunge: 3.4,
  counterColour: '#ffd84a',
  // the dust it kicks up setting off and landing (particles.js), and its sounds with their speed and volume
  dust: 'roll-dust',
  // the smear it leaves: how many of it, seconds between them, and how solid the nearest one is
  smear: { count: 5, gap: 0.014, alpha: 0.3 },
  sound: ['swing', 1.2, 0.75],
  landSound: ['dirt-step', 1.25, 0.45],
  dodgeSound: ['dodge', 1.05, 1],
};

// ---------- who can use the dev tools ----------
// what each role is allowed to do: 'dev' is dev mode (debug.js) and 'build' is the map editor
// (editor.js). a player's role is player.role (Player.can() in player.js). a new power is a word here
// and a player.can('word') check wherever it starts
const ROLES = {
  player: [],
  builder: ['build'],
  developer: ['dev', 'build'],
};
// the role this computer's player gets. 'developer' while making the game. set it to 'player' before
// shipping and both are gone: their keys do nothing, nothing about them shows, and a dev mode left on
// in this browser stays off.
//
// multiplayer: this only hides them. the code still ships, so anyone could change their role from the
// browser console. the server would decide each player's role (from their account, or a list of names
// you trust) and send it, and check it again before it accepts anything only a builder or developer
// can do, like changing a map
const PLAYER_ROLE = 'developer';

// ---------- player ----------
// footsteps (Character.footstep()), for everyone. which sound each step makes is up to the tile it
// lands on (its stepSounds, tiles.js, or the tile editor's Footsteps tab)
const FOOTSTEPS = {
  // a step comes each time the walk animation puts a foot down: 4 a second for the player, about 42 px
  // apart, and slower on slow tiles (sand). ones closer than this many px to the last are left out, so
  // people with slow little steps don't patter. the same foot twice (turning round can do it) has to be
  // further
  closest: 25,
  sameFoot: 40,
  // px between the swells steps make in the wakes in water (wakes.js)
  stride: 44,
  // enemies' and npcs' steps, times as loud as yours. 0 turns them off
  othersVolume: 0.6,
  // and townsfolk's (passes, npcs.js). off, as there's enough of them that a busy square would never stop pattering
  crowdVolume: 0,
  // each step is somewhere from this to 1 times as loud, as nobody puts their feet down exactly the same
  softest: 0.8,
};

// how everyone sits in liquids, for every liquid (a tile's sink and the rest, tiles.js). what each
// liquid looks like is its tile's; this is how it moves (Character.checkTile(), drawInLiquid() in
// character.js)
const LIQUID = {
  // how quickly it sinks in (an approach() speed, utils.js). 10 is most of the way in
  // a fifth of a second, so the edge of a lake reads as wading in rather than a step down
  sinkSpeed: 10,
  // and coming out, quicker, so it's up out of it by the time it's on the shore even rolling out
  riseSpeed: 30,
  // px from the shore it takes to get to a liquid's full depth, from the moment the whole body's in
  // (Character.depthAt()), like walking down a beach. smaller is a steeper bank
  shore: 24,
  // the surface bobs up and down this many px, this many times a second
  bob: 1,
  bobSpeed: 0.4,
  // the part under shows in strips this many px tall, each pushed sideways up to wobble px (in whole
  // picture px), like the surface bending it. lower strips are more work for every character in a liquid
  strip: 2,
  wobble: 2,
  // the part under looks this much shorter, since water makes things look shallower than they are
  refract: 0.85,
  // the surface ring is this many times as wide as the body, and this much as tall as it's wide
  // (it's a circle seen from above at the game's angle)
  ringWidth: 1.5,
  ringSquash: 0.35,
  // seconds between ripples standing still, and before the first one after stopping. moving makes a
  // wake instead (WAKE in wakes.js), and moving without making one (a liquid with no wake) ripples
  // this many times as often
  rippleEvery: 1.3,
  rippleStopping: 0.25,
  rippleMoving: 3,
};

const PLAYER = {
  // for warnings about its pictures (prepareArt() in utils.js, from setup() in sketch.js)
  name: 'player',
  // its pictures (art.js: a file, or a sheet of frames and directions), or null for the placeholder
  // rectangle. drawn at their own size with their bottom middle on the feet (drawCharacter() in
  // character.js), so they can be bigger than the hitbox. image is standing still, and the rest are
  // what it's doing, each falling back to image if it's null (characterArt()). standing is the walk's
  // first frame (fps 0 holds it). a foot comes down every second frame, which is
  // when it steps (Character.footstep())
  image: { image: 'assets/squimble-quest/npcs/squimble-final.png', frames: 4, fps: 0, directions: 4 },
  walkImage: { image: 'assets/squimble-quest/npcs/squimble-final.png', frames: 4, fps: 8, directions: 4 },
  // what it looks like, built from parts and recoloured (looks.js), drawn instead of the pictures above
  // but at their speeds. dev mode's Player look changes it in this browser (player.js)
  look: { parts: { body: 'squimble-final-body' } },
  attackImage: null,
  hurtImage: null,
  rollImage: null,
  // what's left where they died until they respawn (Player.draw(), player.js), or null for nothing:
  // they disappear. a sheet that doesn't loop plays once and stays on its last frame
  deathImage: null,
  // its hitbox, what attacks hit (bodyBox() in character.js). the rectangle you see is drawn this
  // size, but a sprite can be any size. a bit under 32x64 (1 x 2 tiles)
  width: 28,
  height: 56,
  // px/s. 170 is about 5 tiles a second
  speed: 170,
  // only the feet bump into walls (feetBox() in character.js). smaller than a tile both ways so the
  // player fits through 1 tile gaps
  feetWidth: 24,
  feetHeight: 14,
  maxHealth: 100,
  // what's in the inventory at the start, filling from hotbar slot 1 (names are item files, items/). you
  // attack with the item in the picked slot, and empty hands can't attack. every other weapon and its ammo is in the
  // chest by the spawn (the example map)
  startingItems: ['sword', 'healing-potion', 'healing-potion', 'healing-potion'],
  // seconds after drinking a potion before they can drink or attack again, so it's a risk in a fight
  drinkTime: 0.8,
  colour: '#4a7bd8',
  outline: '#23407a',
  // quick flash when hurt
  hurtColour: '#e05050',
  hurtFlashTime: 0.15,
  // seconds after a weapon hits them that nothing else can (they blink), so a crowd can't hit them
  // over and over in one go. any character can have this, enemies don't by default (hitWith())
  hitInvincible: 0.6,
  // seconds after respawning that nothing can hit them (they blink), so whatever killed them near the
  // spawn can't kill them again before they can move (Player.respawn())
  respawnSafeTime: 2,
  // the sound (sounds/) when a weapon hits them, on top of the weapon's hit sound (hitWith()). only
  // this computer's player hears their own
  hurtSound: 'hurt',
  // health bar over their head, only shown once hurt
  healthBarColour: '#4ade80',
  // the particle effect that bursts out when an enemy's swing hits them (particles.js)
  hitParticles: 'blood',
};

// ---------- aiming ----------
// the player always faces the mouse
const AIM = {
  // when the mouse is closer than this many px to the player's middle it stops turning them,
  // otherwise they spin around wildly
  deadzone: 6,
};

const CROSSHAIR = {
  // dot width, px
  size: 8,
  colour: '#23407a',
  // outline so it still shows up on dark ground
  outline: '#ffffff',
  // colour while left click is held, so you can tell clicks are working
  heldColour: '#d84a4a',
};

// ---------- buttons ----------
// button looks (button.js), picked by name like style: 'primary'. each style only needs the settings
// that are different from default. colours can be any css colour. art, hoverArt and pressedArt are
// pictures (art.js, usually with an "edge" so they stretch to any button) drawn instead of the box,
// hover and pressed falling back to art. the editor's styles keep their drawn boxes (art: null)
const BUTTON_STYLES = {
  default: {
    art:           null,
    hoverArt:      null,
    pressedArt:    null,
    fill:          '#2f3542',
    hoverFill:     '#3d4556',
    pressedFill:   '#252a35',
    // toggle buttons while they're on
    onFill:        '#3f8f52',
    border:        '#141820',
    borderWeight:  2,
    // corner radius, 0 for square corners
    radius:        6,
    textColour:    '#ffffff',
    // null for the game's font, or the editor's while it's open (setText() in utils.js)
    font:          null,
    textSize:      16,
    // 'normal', 'bold' or 'italic'
    textStyle:     'bold',
    // how far it sinks while held down
    pressOffset:   2,
    // a colour to make it a key: a face with stepped corners (steppedRect() in ui.js) on a solid edge this colour,
    // edgeDepth px of its height. pressOffset the same so it sinks onto it. null for a plain box
    edge:          null,
    edgeDepth:     0,
    // how see-through it is while disabled
    disabledAlpha: 0.4,
  },
  primary: {
    fill:        '#4a7bd8',
    hoverFill:   '#5b8ae3',
    pressedFill: '#3d69bd',
    border:      '#23407a',
    edge:        '#23407a',
    edgeDepth:   5,
    pressOffset: 5,
  },
  danger: {
    fill:        '#c94545',
    hoverFill:   '#d65858',
    pressedFill: '#a93838',
    border:      '#5e1c1c',
  },
  // see-through with an outline, for less important buttons. the text is white so it needs a dark
  // background behind it
  ghost: {
    fill:        'rgba(0, 0, 0, 0.35)',
    hoverFill:   'rgba(255, 255, 255, 0.12)',
    pressedFill: 'rgba(0, 0, 0, 0.5)',
    border:      '#ffffff',
    borderWeight: 1.5,
  },
  // the map editor's small flat toolbar buttons (editor.js, formbox.js)
  editor: {
    art:         null,
    hoverArt:    null,
    pressedArt:  null,
    fill:        '#2b303a',
    hoverFill:   '#373d49',
    pressedFill: '#22262e',
    onFill:      '#3d5f9e',
    border:      '#3a404c',
    borderWeight: 1,
    radius:      3,
    textSize:    12,
    pressOffset: 0,
  },
  editorPrimary: {
    art:         null,
    hoverArt:    null,
    pressedArt:  null,
    fill:        '#4a7bd8',
    hoverFill:   '#5b8ae3',
    pressedFill: '#3d69bd',
    onFill:      '#4a7bd8',
    border:      '#5b8ae3',
    borderWeight: 1,
    radius:      3,
    textSize:    12,
    pressOffset: 0,
  },
};
// the same with smaller words, to fit beside a heading
BUTTON_STYLES.editorSmall = { ...BUTTON_STYLES.editor, textSize: 10 };

// ---------- controls ----------
// the keys for each action, as e.code names. those go by where the key is, not the letter printed on
// it, so WASD still works on other keyboard layouts. 'Control+' at the front means Ctrl has to be
// held too, like 'Control+KeyD'
const KEYS = {
  up:    ['KeyW', 'ArrowUp'],
  down:  ['KeyS', 'ArrowDown'],
  left:  ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  // dodge roll (ROLL). Space first, since tapping Shift over and over brings up Windows' sticky keys
  roll:  ['Space', 'ShiftLeft', 'ShiftRight'],

  // hotbar slots (inventory.js)
  slot1: ['Digit1', 'Numpad1'],
  slot2: ['Digit2', 'Numpad2'],
  slot3: ['Digit3', 'Numpad3'],
  slot4: ['Digit4', 'Numpad4'],
  slot5: ['Digit5', 'Numpad5'],
  slot6: ['Digit6', 'Numpad6'],

  // talk to a nearby npc, and move the conversation on (dialogue.js)
  interact: ['KeyE'],
  // open and close the inventory (inventory.js). E only does it when there's nobody to talk to and no
  // warp in reach, so I always works
  inventory: ['KeyE', 'KeyI'],
  // drop the held item (inventory.js)
  drop: ['KeyQ'],
  // presses the picked button on the title screen, and so does interact (titlescreen.js)
  confirm: ['Enter', 'Space'],
  // full screen on and off (toggleFullscreen() in sketch.js). holding Escape leaves it too
  fullscreen: ['KeyF'],
  // marks the moment in the speed report (speed.js), for when it lags but you don't want to stop
  lagging: ['F8'],
  // opens the pause menu in the game (pausemenu.js), and in the editor drops the selection or what's
  // being pasted (edittools.js). boxes that are being typed in get it as typing instead
  escape: ['Escape'],

  // turns dev mode on and off (debug.js). ` is the key under Esc, and Ctrl + D is for keyboards that
  // don't have one. everything below this only works in dev mode, apart from the editor's keys, which
  // work for anyone whose role can build (ROLES)
  devMode:   ['Backquote', 'Control+KeyD'],
  // opens and closes the dev menu
  devMenu:   ['KeyH'],
  zoomIn:    ['Equal', 'NumpadAdd'],
  zoomOut:   ['Minus', 'NumpadSubtract'],
  zoomReset: ['Digit0', 'Numpad0'],
  // shows or hides the tile grid and the (0, 0) lines
  grid:      ['KeyG'],
  // shows or hides the enemy routes (pathfinding.js)
  enemyPaths: ['KeyP'],
  // shows or hides the texture inspector (inspector.js)
  textureInspector: ['KeyU'],
  teleport:  ['KeyT'],
  // lighting off and on again, to see the map plain while testing (lighting.js). with Shift, just the
  // light, to see what it's doing
  lighting:  ['KeyJ'],
  // held, wind the time of day back and forward for testing the light (with Shift, slowly), and O
  // goes back to the map's own time (Lighting.windClock())
  clockBack:    ['Semicolon'],
  clockForward: ['Quote'],
  // the weather round to the next, and with Shift the map's own (rain.js)
  weather:         ['KeyY'],
  clockReset:   ['KeyO'],
  nextMap:   ['KeyM'],
  // B for build (E is already used for talking). works without dev mode too, for builders
  editor:    ['KeyB'],

  // the map editor's own keys (EDITOR_COMMANDS in editormenu.js, which says what each does). they only
  // do anything while it's open. Shift with undo redoes, and Shift with save saves as
  editorUndo:      ['Control+KeyZ'],
  editorRedo:      ['Control+KeyY'],
  editorCut:       ['Control+KeyX'],
  editorCopy:      ['Control+KeyC'],
  editorPaste:     ['Control+KeyV'],
  editorSelectAll: ['Control+KeyA'],
  editorDelete:    ['Delete', 'Backspace'],
  editorSave:      ['Control+KeyS'],
  editorOpen:      ['Control+KeyO'],
  editorSearch:    ['Slash', 'Control+KeyF'],
  // the palette category above and below the open one (the rail down the side of the dock)
  editorPrevTab:   ['KeyQ'],
  editorNextTab:   ['KeyE'],
  editorHideUI:    ['Tab'],
  editorPlayHere:  ['Space'],
  toolPaint:       ['KeyN'],
  toolErase:       ['KeyX'],
  toolFill:        ['KeyL'],
  toolRect:        ['KeyR'],
  toolSelect:      ['KeyV'],
  toolPick:        ['KeyK'],
  brushSmaller:    ['Comma'],
  brushBigger:     ['Period'],
};

// they're here so the files that use them (camera.js, weapons.js) work without the menu, like in the
// tests. sound volumes are in Sound.volumes (sound.js) for the same reason
// the pause menu's settings (pausemenu.js, whose SETTING_ROWS puts each on a tab), kept in the browser.
// a new one is a line here, a row there, and whatever reads it. fractions show as % on the menu
const GAME_SETTINGS = {
  // ---------- speed ----------
  // a GRAPHICS_LEVELS name, or 'auto' to go by how fast it runs (graphics.js)
  graphics: 'auto',
  // ---------- seeing ----------
  // the camera shakes on big hits (Camera.shake())
  screenShake: true,
  // numbers pop out of whatever gets hit (DamageNumbers in weapons.js)
  damageNumbers: true,
  // a COLOUR_BLIND_TYPES name and how strong, 0 to 1 (colourblind.js)
  colourBlind: 'off',
  colourBlindStrength: 1,
  // how bright lightning and the red hurt glow get, 0 to 1 (drawAtmosphereScreen() in atmosphere.js,
  // drawHurtFlash() in hud.js). 0 is none, for players that flashing light bothers
  flashes: 1,
  // how big the crosshair is, 1 to 3 (drawCrosshair() in hud.js)
  crosshairSize: 1,
  // ---------- hearing ----------
  // words in the corner for sounds, with an arrow to where they are (Captions in access.js)
  captions: false,
  // the same sound in both ears, for one sided hearing or one earphone (Sound.panAt() in sound.js)
  monoSound: false,
  // ---------- assist ----------
  // pauses when you switch window or tab, so nothing gets you while you're away (pausemenu.js)
  pauseWhenAway: true,
  // ---------- look ----------
  // the ui's shapes and colours, a UI_STYLES and a UI_COLOURS name (uilook.js)
  uiStyle: 'folder',
  uiColours: 'leather',
};

// browser mouse button numbers to names. I left middle click out because on windows it starts auto
// scroll, which fights with the game
const MOUSE_BUTTONS = {
  0: 'left',
  2: 'right',
};
