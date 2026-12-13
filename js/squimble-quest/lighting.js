// lighting: light and shadow over the world, kept in pixel art. lamps, campfires, neon, torches and
// flashlights in any colour, the sun and moon going round, shadows off walls, buildings, trees and
// characters, glows round lights, and glowing paint (neon tubes, lit windows) that stays bright in the
// dark.
//
// every map is lit, by its look (atmosphere.js: its Glow, shadows, bounce and corners) and its world
// (worlds.js: the hour, the sun and sky, lightning). a map with no world is midday, held there. J in
// dev mode turns it off to see a map plain (Shift + J shows just the light, to see what it's doing).
// it only ever changes how things look: nothing in the game reads it, and if it ever throws an error
// it turns itself off and says so in the console rather than stop the game.
// the test maps are light-city (a neon city at night: street lights, signs, turning searchlights, a
// canal mirroring it all, art in objects/city/), light-village (the day goes
// round in 3 minutes) and light-cave (no sky at all), joined by warps. their stand-in art is in
// objects/lighting-test/. indoors there's light-lodge (a day going round in 4 minutes through its
// windows, a fire), light-castle (moonlight through barred, stained and side windows, lightning,
// torches, a chandelier over the hall, a throne on a dais) and
// light-playhouse (a raised stage lit by gels on lighting towers and a lamp under the valance, a
// follow spot on its stand, a turning mirror ball over a lit dance floor, table lamps), joined in a
// ring by their doors. their art is in objects/indoor-test/ and lights/glass/.
//
// ---------- indoors ----------
// a map inside or underground has no sky (lookOf() in atmosphere.js), so its light comes in through
// windows, from lamps, and back off
// whatever's lit. the time of day is the map's world's (worlds.js), so windows show and let in the
// same hour as outside:
//   windows      a light with window ticked is the sky outside coming in (windowFrom()): its soft
//                spill, and the sun, moon or lightning through the glass as a patch on the floor in the
//                glass's shape, moving round with the time of day, things in the room shadowing it
//                (all of it: it's the sun itself, so the panes never show through a crate's shadow)
//                (drawWindows()). the glass is panes, or a picture (stained glass), and shows the
//                outside at that hour (drawWindowView(), paintView() in worlds.js) or its glow picture
//   spotlights   a light with a pool throws its glass (a gobo) onto the floor where it's pointed
//                (drawPool()), and can follow the player
//   in the air   shaft and dust: a window's or spotlight's beam showing in dusty air (drawShafts()),
//                dark past anything standing in it (shaftBlocks())
//   flames       wander moves a light about, so the shadows it casts sway
//   bounce       Light > Indoors > Bounce: light coming back off what it lit, in its colour (drawBounce())
//   corners      Light > Indoors > Corners: less of the sky and bounce gets into corners (cornerShade())
// a wall's face is a solid tile with shadowHeight 0, lit like the floor at its foot. a light
// on it (a torch, a candle on a mantel) has its spot up the wall (y below 0) and a low height, so it
// lights the wall round where it is.
//
// ---------- the idea ----------
// the game draws everything as normal. then this works out how much light reaches each spot on screen
// as a picture, the light map, and multiplies the world by it, so black is dark and white leaves it as
// drawn. coloured light tints, and lights add up like real light does: red and blue make purple, red,
// green and blue make white. the light map is in light pixels (LIGHTING.cell, 2 world px, one art pixel
// of the 16 px tiles) lined up with the map's own pixel grid, then scaled up without blending, so every
// edge lands on the art's pixels: no half pixels, no mixels.
//
// light fades smoothly, and lights that overlap add up past full brightness (LIGHTING.headroom) and
// then roll off towards white (lightTone()), so two lamps side by side make one bigger glow instead of
// a flat white patch with a hard edge.
//
// the game's seen from an angle, so up the screen is both further away and higher up. light and
// shadow work on the ground, in world px, and height is separate: a lamp hangs `height` px above its
// spot, a character's shadow is its picture slanted along the ground away from the light, feet on its
// feet, and a building's shadow is its footprint pushed out by its height. from a lamp it's the thing
// as seen from the lamp, so it spreads out the further it goes, and the nearer the lamp the bigger, on
// the floor and up a wall alike (shadowFrom()). a character, tree or door
// is a little thick front to back too, so lit from the side its shadow's a straight line along its
// feet, starting at its side (layShadow())
//
// each frame (Lighting.draw(), called by sketch.js after the things on the map, before the atmosphere):
//   1. the light map starts as the sky's light (ambient), plus glowing tiles (lava), and the lights
//      that don't cast shadows (particles, items on the ground, the faint light round the player)
//   2. every standing thing (characters, standing objects) is drawn again, small, into a sheet of
//      silhouettes (the atlas), by its own drawing code, so its shadow and light follow its real shape
//      whatever it looks like now. one off the light map only if its shadow could reach it
//      (markBodies())
//   3. the sun or moon: sunlight everywhere, minus the shadows of walls and buildings (their footprint
//      pushed away from the sun by their height, blocking all of it) and of everything standing (its
//      silhouette slanted along the ground, blocking Shadows % of it)
//   4. each light that casts shadows or is a beam, on its own square: its glow, cut to its beam with
//      soft sides, minus the same shadows from where it is (their edges softened a light pixel), then
//      added on. the squares are slots of one canvas, every light done a step at a time together
//      (drawOwnLights()), and windows' patches the same (drawWindows()): one light after another on
//      one small canvas had the browser flushing canvases between them
//   (only things on the light map get their own light worked out in steps 3 to 6. the rest are about
//   for their shadows)
//   5. the tops of walls only get the sky, so the inside of rock never glows. low walls' tops keep the
//      lamps above them (fillBoxShadows())
//   6. the things, front to back like sketch.js draws them: each one gets the light that reached its
//      feet (sampled in steps 1 to 4 before its own shadow was laid down), averaged so a thin shadow
//      under it doesn't stripe it, a bit brighter on the side nearer the light, kept just inside its
//      outline so it never lights the ground round it. so a character in a shadow is in shadow head to
//      toe. lights behind something light it less from the front and give it a bright edge instead
//      (rim light). a building's front gets the light along its base, and its roof gets the sky
//   7. the light map rolls off towards white (above) and multiplies the world
// what costs most is the number of canvas calls, a couple of microseconds each (drawImage() most of
// all), more than the drawing they do. so standing things' shadows, hundreds of copies of silhouettes,
// go down on the GPU in one go (ShadowGL), and so does their light at their feet with a crowd about
// (StripGL); shadows that couldn't land where they're used aren't drawn (layShadow()'s clip); and
// cutting things out of the glow skips anywhere nothing glows yet (GlowMarks). LIGHTING.gpuShadows
// off puts the shadows back on 2D canvases, exactly as they were
// liquids react to it too (surface.js): the frame's lights and sky are kept (Lighting.frame), and the
// surface drawn next frame glints and mirrors the lights by how lit it is there
// (lightNear()). in step 1 the liquid adds the sky's light it gives back, and the lights' reflections,
// to the light map (Surface.lightUp()).
// then Lighting.drawGlow() (sketch.js, after the atmosphere so it shows through fog) puts the glowing
// paint over the top in its lit colours (an object's glowImage is the same picture as its image with
// only the glowing pixels, drawn lit: the windows yellow, the neon tubes bright), as bright as its light
// is now, so a night light's windows are dark by day and a neon sign's tubes stutter with its light.
// then the glow: halos round lights, and a light pixel of bloom round glowing paint.
//
// ---------- where light comes from ----------
// lights are kinds, like particle effects: a file each in assets/squimble-quest/lights/ with the
// settings in LIGHT_DEFAULTS. a light is round, or a bar (its length), and can be a beam. the map
// editor changes them while the map shows it (LightEditor, at the bottom): the Lights tab's Edit and
// New (or Map > Lights) for a kind, and right clicking one on the map for just that one, which the map
// file keeps as the object's own "light" (placedLight()). an object's own lights, picture and shadow
// are the object box's (ObjectEditor, for putting your own buildings in). the boxes have a preview, a
// little world lit by the real thing (LightPreview), and Help > Lights and buildings explains it all.
// anything that gives off light names one:
//   objects   "light": "street-lamp" on its file (objects/), from the middle of its base. or a list,
//             each with its own spot: [{ "light": "window", "x": -20, "y": 0, "height": 50 }], x and y
//             in world px from the middle of its base. a spot can have any light setting of its own
//             too, over its kind's: "length": 48 for a wide window, "colour", "aim"... the editor's
//             object box (ObjectEditor, right click an object or Edit on the Objects tab) sets them
//   on its own  every light kind can be placed by itself from the editor's Lights tab, as a light-<name>
//             object (made here, lightMarker()) that's only seen in the editor (drawLightMark())
//   tiles     "light": "lava-glow". every tile of that kind glows (soft, no shadows, one pass for all)
//   items     "light": "torch" lights whoever holds it, or wears it. a beam (a flashlight) points
//             where they aim
//   particles every particle effect that glows (its Glow setting) lights up round itself
//   drops     items on the ground glow faintly in their rarity's colour, so they're findable in the dark
//   the player  a faint light round them (Light > Your light) so you never lose yourself in the dark
//
// ---------- what casts shadows ----------
// the game can't tell from a picture how tall a thing is or which pixels are its roof, so the files
// say, with "shadow" and "shadowHeight":
//   tiles     shadowHeight: px tall (tileHeight() in tiles.js). null (normal) is WALL_HEIGHT for
//             solid tiles that block sight (walls), and none for the rest. one short of the ceiling
//             (reachesCeiling()) is a low wall (a barrier, a counter): it blocks what's lower and shadows what's behind it,
//             and a lamp well above it (LIGHTING.overWall) lights its top. 0 is a wall's face: a wall
//             is its top and the faces under it, blocking light as one block from the faces' foot
//             (shadowBoxes()), and the faces are lit as the floor at their foot is (fillBoxShadows(),
//             faceLight()). a shadow reaching a face climbs it rather than lying on past it as if it
//             were floor: a box's as far up as the line past its top gets (boxOnFace()), a standing
//             thing's upright, as high as it had height left (layWallShadow()). faces need a wall with a
//             height above them (up the screen) or light goes straight through them (mapLightLeaks()
//             finds those). walls up to the ceiling are the solid mass: lamps hang below them,
//             so nothing gets past and their tops only get the sky. standing things' shadows never
//             fall on a wall's top (cutShadows()'s except), it's above them
//   objects   shadow: "sprite" (normal for standing objects) slants its picture along the ground as its
//             shadow, for trees, lamp posts, signs and anything that isn't a box. "box" is a building
//             (houses, shacks, skyscrapers): its shadow's its picture slanted the same way, so it's
//             the picture's shape (logs past its sides, a chimney, a spire), less its roof, drawn as
//             deep as its tiles above its front, which isn't height. it blocks all the light, like a
//             wall (its tiles as a block till its picture's loaded). shadowHeight is how tall its
//             front wall is, the roof above it lit by the sky (normal: its picture's height above its
//             tiles). gable: px its front rises to a point in the middle above that, for a gable end
//             facing us (a crypt), so the roof either side of the point is lit as roof. a list of boxes, each { "x", "y", "w", "h", "height" } in tiles from its top left
//             tile, for buildings that aren't one block (an L shaped house, a tower on a shop). "none"
//             for nothing (rugs, puddles). lying down objects are "none" normally
//             shadowDepth: px. a picture slanted is a flat thing standing up (a tree, a post, a sign),
//             but a boulder, a cart or a crate is drawn with its top showing, shadowDepth px of its
//             picture, which is its base seen from above, not height. its shadow is then cast from
//             all of that base, front to back, each slice its picture less those px (layShadow()), as
//             a building's blocks are, so it's as thick lit
//             from the side as from the front, only what's above the base counts as height, and its
//             top stays lit with the light behind it (facing()). 0 (normal) for flat upright things
//   characters  always "sprite", from their silhouette
// a building's picture is front wall at the bottom (shadowHeight px of it) and roof above, which is how
// it knows to light the front by what reaches its base and the roof by the sky.
// a standing object's front (a building's front wall, anything else's whole picture) stands at its base
// like a wall's face, so a shadow reaching it climbs it rather than going on under it (frontsLit()).
// View > Tile heights in the editor shows what every tile is and outlines those fronts
// (drawTileHeights())
//
// ---------- adding things ----------
//   a light kind      Map > Lights in the editor, or a file in lights/ and its name in lights/index.json
//   a light setting   a line in LIGHT_DEFAULTS and LIGHT_SETTINGS (its row in the Lights boxes)
//   a flicker         a function in LIGHT_FLICKERS, given seconds and a random 0 to 1 per light
//   a light source    a function in LIGHT_SOURCES, giving back lights (see lightFrom())
//   a look setting    Light tab settings are lines in ATMOSPHERE_SETTINGS (atmosphere.js), read here
//
// ---------- taking it out ----------
// delete this file and its <script> tag (squimble-quest.html) and line atop sketch.js, surface.js's
// light() and lightUp() (liquids then keep to daylight), the three
// Lighting lines and drawTileHeights() in sketch.js, `heights` in DEV_OVERLAYS (debug.js) and EDITOR_COMMANDS, the lighting lines in debug.js, `lights` and `lightGuide` in EDITOR_COMMANDS and EDITOR_MENUS
// (editormenu.js), the lines in editor.js that say lighting.js (the Lights and Objects tabs' buttons,
// right clicking a light or object, the inspector), the Light tab lines in
// ATMOSPHERE_SETTINGS and `outside` in drawAtmosphereScreen() (atmosphere.js), `light:` in DATA_KINDS
// (datafiles.js), and lights/. the light and shadow settings in TILE_DEFAULTS, OBJECT_DEFAULTS,
// ITEM_DEFAULTS, glowImage in PICTURE_SETTINGS, the lightMarker and objectTurn() lines in TileMap.drawObject() and the
// objects' `light` in mapfile.js, tilemap.js, edittools.js and edithistory.js, objects' names and
// toData (objects.js) and FormBox's sideWidth can stay (they do nothing) or go with the "light", "shadow", "shadowHeight" and "glowImage" lines in the data files.
// maps with light-<name> objects in them would warn about them, so take those out in the editor first.
//
// ---------- ideas for later ----------
//   - lightAt(x, y) for gameplay (monsters that hate light, stealth in shadows). it'd be worked out in
//     plain javascript from the same lights and boxes, never read back from the light map
//   - areas with their own light (a dark cave mouth on a sunny map), lights you switch with E, lights
//     on enemies and npcs (a lantern carrier, glowing eyes: a "light" on their kind, like items)
//   - window light through an open door, and curtains you can draw
//
// shortcut: other characters' shadows from lamps don't darken you, only the sun's do (trees' shade),
// since each thing's light is sampled before lamp shadows are laid down so it never darkens itself.
// shortcut: lights that don't cast shadows (glowing particles, items, the light round you, glowing
// tiles) aren't stopped by walls, they're small enough that it doesn't show. wall tops only get the
// sky, never a lamp (but low walls do), and a roof only gets the sky too

const LIGHTING = {
  // world px in a light pixel, one art pixel of the 16 px tiles. 1 would match the 32 px art
  // whatever the zoom: bigger light pixels zoomed out blurred and lost shadows, so a map looked
  // different from afar (zoomed right out it's about 2 million light pixels, which costs little)
  cell: 2,
  // how much brighter than full lights can add up to before they're rolled off to white (lightTone()).
  // 1 is no room: overlapping lights go flat white
  headroom: 2,
  // up to here (0 to 1) light is as it is, and above it brighter light rolls off slowly towards white
  knee: 0.6,
  // px a light hangs above a wall or box, at least, to shine over it (light a low wall's top and the
  // floor past it). one just over it threw its light out past a long shadow, where it looked like it
  // came through the wall (a flashlight held at a low wall)
  overWall: 16,
  // light pixels lamp and sun shadows' edges are softened over
  softness: 1,
  // and walls' and buildings', crisper, so a building's shadow keeps its picture's shape (the log ends
  // down a cabin's sides)
  wallSoftness: 0.5,
  // and a window's (its sky coming in from all of its glass, not one spot)
  windowSoftness: 3,
  // how far round in front (as a part of its way along the ground, up the screen) the sun's shadows
  // fade into climbing things' fronts rather than darkening them from their feet (drawSun())
  frontFade: 0.2,
  // light pixels in from each side a building's front reads the light along its base from (step 6).
  // its outermost columns are past its sides, or in its own shadow's softened edge, and lit the front's
  // sides in stripes that came and went with the sun
  frontInset: 4,
  // light pixels a standing thing's shadow is slid back along itself, towards the light, when it falls
  // down the screen (layShadow()), so its softened start is hidden under its feet and the shadow's full
  // where it comes out. 0 leaves a pale line under the feet that makes characters look like they're
  // floating
  contact: 1.5,
  // how soft a beam's sides are, as a part of its width
  beamSoftness: 0.35,
  // how thick, front to back, a standing thing with no Base depth is, px (a character, a door, a post,
  // a dummy): lit from the side its shadow's a straight line this thick, its front on its feet line.
  // they're drawn flat, face on, so any thicker and the back of it shows past their sides, as if the
  // shadow started behind them
  thickness: 4,
  // how far off side on (as a part of the shadow's length, sideways) the shadow fades from one way
  // round to the other, rather than flipping over at once (shadowTilts())
  flipBand: 0.1,
  // the widest a standing thing's shadow from a lamp gets, at its far end, times the thing's width. a
  // lamp's shadow spreads out from it, the more the nearer it is to the thing's height, so one held
  // low (a flashlight, a candle) would throw one wider than the room (layShadow(), shadowFrom())
  widest: 3,
  // the thinnest a px of a shadow is drawn, light px: a pole at a low slant lays each px down thinner
  // than a light px, and canvas, sampling at px centres, broke it into dots (layShadow())
  thinnest: 1,
  // how much of a light behind something still lights its front, 0 to 1 (step 6 above)
  behind: 0.35,
  // a light beside a wall's end, behind its front, lights that much of the front's corner (as facing()
  // does an object side on), fading off over faceSideFade world px along it (faceLight())
  faceSide: 0.65,
  faceSideFade: 48,
  // a beam (a light with a cone) lights a face up to its own height and as far again above as it's
  // spread out sideways by then, fading off over this many world px above that (faceLight())
  faceBeamSoft: 16,
  // light pixels towards the sun its light is sampled from, so a character's own shadow (which starts
  // at its feet) doesn't put it in shade
  nudge: 2,
  // standing things' shadows go down on the GPU (ShadowGL), when there's WebGL
  gpuShadows: true,
  // and their light's sampled at their feet on the GPU (StripGL) from this many things on: with
  // fewer, sending the canvases it reads over cost more than it saved (indoors, with beams in the air)
  gpuStripsFrom: 100,
  // the most lights with shadows at once, and beams without (windows, neon), the closest to the middle
  // of the screen, each on its own canvas. the rest light up without shadows, and beams with hard sides
  maxShadowed: 32,
  maxBeams: 24,
  // how big, light px, the canvas those lights are worked out on is (drawOwnLights()), at least. more
  // than fit on it are done in turns
  ownSlots: 2048,
  // the most glowing particles that light up round themselves, the closest to the middle
  maxParticleLights: 40,
  // how many times a second a window's view outside is painted again (drawWindowView())
  viewsEvery: 10,
  // the box a character's silhouette is drawn into, at least, px. bigger art makes it bigger
  characterBox: { w: 96, h: 128 },
  // the tallest the atlas things are drawn into grows to, light px (drawSilhouettes())
  atlasMost: 2048,
  // how dark anywhere gets at the darkest, [r, g, b] 0 to 1, so nothing's ever pure black
  floor: [0.04, 0.04, 0.06],
  // the sun and moon's highest, degrees above the horizon, and the lowest they light from (shadows
  // stop getting longer below it)
  sunHighest: 62,
  moonHighest: 48,
  lowest: 10,
  // the longest a shadow gets, px
  longestShadow: 360,
  // items on the ground, and glowing particles (their radius is their size times this)
  drop: { radius: 44, strength: 0.55, height: 6 },
  particleRadius: 7,
  // fire (fire.js): fire particles light this much further than other glowing ones, and people and
  // arrows on fire light round them this far (px) this brightly
  fireRadius: 1.6,
  // fire particles share a light per this many px square, at most this bright (1 is a full light)
  fireGroup: 64,
  fireMost: 1.6,
  // the brightest this many of those cast shadows (the rest just light up), leaving lamps room in
  // maxShadowed
  fireShadowed: 6,
  burning: { radius: 150, strength: 0.9, height: 24 },
  burningArrow: { radius: 60, strength: 0.6 },
  // the faint light round the player, its colour and brightness (its size is Light > Your light)
  you: { colour: [1, 0.95, 0.86], strength: 0.4, height: 30 },
  // windows: how much of the sky spills in as their soft beam, how bright the sky is for their glass
  // to glow fully, and how side on the sun can be (0 to 1, along the wall) and still come through
  windowSpill: 0.55,
  windowFull: 0.45,
  windowGrazing: 0.04,
  // how far past grazing the sun must come in, and how bright it must be (0 to 1), for a window's
  // spill shadows to go wholly the sun's way (awayFrom())
  windowSunFull: 0.3,
  // spotlights: the most a low one's pool stretches, how fast one that follows catches up (bigger is
  // quicker), and how big the lens its beam leaves from is, px
  poolStretch: 3,
  followSpeed: 2.5,
  lens: 5,
  // beams in the air: how bright the dust is, and the most slices a beam's drawn in
  dustBright: 0.9,
  shaftSlices: 160,
  // how many px a side, at most, where a beam's rays are stopped by things in it is worked out over
  // (shaftBlocks()), and fewer when there's a lot in its way: about this many rays times things a beam
  shaftBlocks: 32,
  shaftTests: 6000,
  // light bouncing off things (Light > Indoors > Bounce): light px in a bounce px, as it's worked out
  // small and spread out
  bounceStep: 4,
};

// what a light kind's file can say (assets/squimble-quest/lights/). LIGHT_SETTINGS (bottom of the file)
// is each one's row in the Lights box
const LIGHT_DEFAULTS = {
  colour: '#ffd7a0',
  // px it reaches along the ground
  radius: 160,
  // how bright in the middle. above 1 makes the bright middle bigger and whiter
  strength: 1,
  // px above the ground it hangs (a campfire's flames are low, a street lamp's high up). shadows get
  // shorter under a high light, and its halo is drawn up there
  height: 24,
  // degrees wide, 360 all round. less is a beam (flashlights, headlights), pointing at aim
  cone: 360,
  // degrees it points, for beams on objects: 0 right, 90 down, 180 left, 270 up. held ones point where
  // their holder aims
  aim: 90,
  // degrees a second it turns, for a lighthouse or a police light
  spin: 0,
  // px long, for bars of light: a neon tube, a strip light, a row of windows. 0 is a point
  length: 0,
  // degrees a bar lies at: 0 across, 90 up and down the screen
  angle: 0,
  shadows: true,
  // only on when it's dark (street lamps, windows, neon), fading in at dusk and out at dawn
  night: false,
  // a LIGHT_FLICKERS name, how much it dims at most (0 to 1), and how fast (1 is normal)
  flicker: 'none',
  flickerAmount: 0.2,
  flickerSpeed: 1,
  // the halo round it (drawGlow()): how bright, 0 to 1 or more, and how big, px
  glow: 0.35,
  glowSize: 12,
  // a window to outside (drawWindows()): `length` px wide, lying at `angle`, shining into the room the
  // way it points (aim), its spot the foot of the wall. its light is the sky's now, tinted by colour
  // (white is clear glass): the sky's soft light spilling in as its beam, and the sun, moon or
  // lightning coming straight through as a patch the glass's shape on the floor, which moves round
  // and changes colour with the time of day. things in the room cast shadows in it if shadows is on
  window: false,
  // px up the wall the glass starts. it goes up to height
  sill: 24,
  // the glass: panes across and down with a frame (art px) between, or a picture (glass, a png) with
  // each pixel the colour of the glass there and see-through for the frame, like stained glass. a
  // spotlight's glass is the picture its pool throws (a gobo): leaves, a star, a mirror ball's specks
  panes: 2,
  paneRows: 2,
  frame: 1,
  glass: '',
  // what a window's glass shows (drawWindowView()): 'outside', its world's sky at this hour with the
  // ground below the horizon (worlds.js), or 'glass', its object's glow picture (stained or frosted
  // glass). horizon is how far up the glass the ground comes, %, 0 for only sky (a high window), and
  // ground the tile it looks out on, '' for its world's
  view: 'outside',
  horizon: 30,
  ground: '',
  // a spotlight (drawPool()): throws a pool `pool` px across, `throw` px away the way it points, from
  // up at height, so the pool stretches when it comes in low. follow swings it onto the player when
  // they're in reach (radius), like someone working it
  pool: 0,
  throw: 0,
  follow: false,
  // how much a window's or spotlight's beam shows in the air, like a dusty or hazy room (0 to 1), and
  // how many specks of dust drift in it, catching the light now and then (drawShafts())
  shaft: 0,
  dust: 0,
  // px a flame's light moves about with it, so the shadows it casts sway
  wander: 0,
};

// how a light's brightness wavers, from 0 (out) to 1 (full), given seconds, a random 0 to 1 for this
// light (so no two flicker together), and how much (flickerAmount). each one copies a real reason, not
// a wave: flames are restless noise, neon tubes stutter now and then, a failing lamp drops out
const LIGHT_FLICKERS = {
  none: () => 1,
  fire: (t, seed, amount) => 1 - amount * (0.6 * lightNoise(t * 7, seed) + 0.4 * lightNoise(t * 19, seed + 3)),
  candle: (t, seed, amount) => 1 - amount * (0.75 * lightNoise(t * 3, seed) + 0.25 * lightNoise(t * 13, seed + 5)),
  // a tube on a tired transformer: steady with a faint buzz most of the time, then now and then (every
  // few seconds, never on a beat) a stutter of uneven blinks, each dimming it by a different amount,
  // thinning out as the tube catches again
  neon: (t, seed, amount) => {
    const buzz = 1 - amount * 0.04 * lightNoise(t * 23, seed + 7);
    const window = Math.floor(t / 3.1);
    if (lightHash(window, seed) > 0.5) return buzz;
    const start = window * 3.1 + lightHash(window, seed + 1) * 2.2;
    const into = (t - start) / (0.25 + lightHash(window, seed + 2) * 0.6);
    if (into < 0 || into > 1) return buzz;
    // blinks of uneven length: the count goes up at a wobbling speed
    const blink = Math.floor((t - start) * 16 + lightNoise((t - start) * 5, seed + 3) * 3);
    if (lightHash(blink, seed + 4) >= 0.75 - into * 0.6) return buzz;
    return 1 - amount * (0.55 + 0.45 * lightHash(blink, seed + 5));
  },
  // goes out for a while now and then, crackling as it goes and comes back
  failing: (t, seed, amount) => {
    const window = Math.floor(t / 3.4);
    if (lightHash(window, seed) > 0.45) return 1;
    const start = window * 3.4 + lightHash(window, seed + 1) * 1.4;
    const length = 0.3 + lightHash(window, seed + 2) * 1.6;
    if (t < start || t > start + length) return 1;
    const edge = Math.min(t - start, start + length - t) < 0.12;
    return edge && lightHash(Math.floor(t / 0.03), seed + 3) < 0.5 ? 1 : 1 - amount;
  },
  // a lit dance floor panel: on the beat (two a second) it's on or off at random, each panel its own
  // way, switching over a moment rather than snapping
  panels: (t, seed, amount) => {
    const beat = Math.floor(t * 2);
    const on = (b) => (lightHash(b, seed) < 0.55 ? 1 : 0);
    const level = on(beat - 1) + (on(beat) - on(beat - 1)) * Math.min(1, (t * 2 - beat) / 0.12);
    return 1 - amount * (1 - level);
  },
};

// a random 0 to 1 for whole number i, the same every time
function lightHash(i, seed) {
  const s = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// smooth random 0 to 1 along t
function lightNoise(t, seed) {
  const i = Math.floor(t);
  const f = t - i;
  const a = lightHash(i, seed);
  return a + (lightHash(i + 1, seed) - a) * f * f * (3 - 2 * f);
}

// how bright a light is t of the way out to its radius (0 to 1). a bright middle that falls away
// softly and reaches nothing at its edge, so there's no line where it stops
function lightFade(t) {
  return t >= 1 ? 0 : (1 - t * t) ** 2;
}

// how bright light that's added up to `light` (0 up to LIGHTING.headroom) looks: as it is up to the
// knee, then rolling off towards full white without ever hitting it hard
function lightTone(light) {
  const knee = LIGHTING.knee;
  if (light <= knee) return light;
  return knee + (1 - knee) * (1 - Math.exp(-(light - knee) / (1 - knee)));
}

// the sky through the day: at each hour, the light everywhere (sky) and the sun's colour, 0 to 1. in
// between they blend
const LIGHT_SKY = [
  { hour: 0, sky: [0.08, 0.1, 0.2], sun: [1, 0.55, 0.35] },
  { hour: 5, sky: [0.12, 0.12, 0.25], sun: [1, 0.55, 0.35] },
  { hour: 6.2, sky: [0.42, 0.32, 0.38], sun: [1, 0.58, 0.36] },
  { hour: 7.5, sky: [0.46, 0.46, 0.53], sun: [1, 0.84, 0.64] },
  { hour: 12, sky: [0.48, 0.52, 0.6], sun: [1, 0.96, 0.88] },
  { hour: 16.5, sky: [0.46, 0.44, 0.5], sun: [1, 0.84, 0.6] },
  { hour: 17.8, sky: [0.4, 0.28, 0.36], sun: [1, 0.5, 0.3] },
  { hour: 19.3, sky: [0.12, 0.12, 0.27], sun: [1, 0.5, 0.3] },
  { hour: 24, sky: [0.08, 0.1, 0.2], sun: [1, 0.55, 0.35] },
];
const MOON_COLOUR = [0.32, 0.4, 0.58];

// filled in from the light files
const LIGHT_TYPES = {};

function defineLight(name, settings) {
  defineType(LIGHT_TYPES, LIGHT_DEFAULTS, 'light', name, settings); // utils.js
  checkLight(LIGHT_TYPES[name]);
}

// a flicker that isn't one goes back to none, and works out its colour as numbers
function checkLight(type) {
  if (!LIGHT_FLICKERS[type.flicker]) {
    console.warn(`The light "${type.name}" has a flicker "${type.flicker}" that isn't one of ${Object.keys(LIGHT_FLICKERS).join(', ')} (lighting.js), so it's none`);
    type.flicker = 'none';
  }
  type.rgb = hexToRgb(type.colour).map((c) => c / 255); // particles.js
}

DataFiles.register('light', {
  define: defineLight,
  // every light kind can be placed on its own (lightMarkers()). it has to be before the maps load,
  // since they drop objects that don't exist (mapfile.js), and lights load before maps
  loaded: () => Object.keys(LIGHT_TYPES).forEach(lightMarker),
  names: () => Object.keys(LIGHT_TYPES),
  toData: (name) => typeToData(LIGHT_TYPES[name], LIGHT_DEFAULTS), // utils.js
});

// ---------- lights on their own ----------
// so any light kind can be put anywhere without an object file for it, each one has an object
// "light-<name>" made here: a tile's worth of its colour in the editor, nothing in the game
// (TileMap.drawObject()), lighting from the middle of its tile. they're placed, moved and erased like
// any object and saved in maps the same way. they aren't object files, so objects can't be exported
// with them in (objects don't export anyway)

function lightMarker(name) {
  const key = `light-${name}`;
  // a real object file with that name wins
  if (OBJECT_TYPES[key] && !OBJECT_TYPES[key].lightMarker) return;
  OBJECT_TYPES[key] = { ...OBJECT_DEFAULTS, name: key, colour: LIGHT_TYPES[name].colour, fill: LIGHT_TYPES[name].colour, light: name, lightMarker: true };
}

// the editor's Lights tab (editor.js): every object that gives off light, own ones first. the tab's
// list is kept in place since the editor holds on to it (EDITOR_CATALOGUES)
function fillLightsTab() {
  const tab = EDITOR_TABS.find(({ kind }) => kind === 'light'); // editor.js
  if (!tab) return;
  tab.place ??= (map, name, col, row) => Editor.placeObject(map, name, col, row);
  const lit = Object.entries(OBJECT_TYPES).filter(([, type]) => type.light).sort(([, a], [, b]) => Boolean(b.lightMarker) - Boolean(a.lightMarker));
  const names = lit.map(([name]) => name);
  if (Object.keys(tab.types).join() === names.join()) return;
  for (const name of Object.keys(tab.types)) delete tab.types[name];
  for (const [name, type] of lit) tab.types[name] = type;
}

// a placed light's own settings over its kind's, as a kind of its own. own is a map object's "light"
// (mapfile.js): any LIGHT_DEFAULTS setting, plus x and y (px it's moved from its usual spot, used by
// LIGHT_SOURCES.objects). anything it can't use is left out, so a map file can't break a light
function placedLight(type, own) {
  if (!own) return type;
  const light = { ...type };
  for (const [key, normal] of Object.entries(LIGHT_DEFAULTS)) {
    const value = own[key];
    if (typeof value !== typeof normal || (typeof value === 'number' && !Number.isFinite(value))) continue;
    if ((key === 'colour' && !HEX_COLOUR.test(value)) || (key === 'flicker' && !LIGHT_FLICKERS[value])) continue; // textfield.js
    light[key] = value;
  }
  if (light.colour !== type.colour) light.rgb = hexToRgb(light.colour).map((c) => c / 255); // particles.js
  return light;
}

// the settings of draft that differ from base (both kinds with x and y), for a map object's "light",
// or undefined if none do
function placedDiff(base, draft) {
  const own = {};
  for (const key of [...Object.keys(LIGHT_DEFAULTS), 'x', 'y']) if (draft[key] !== (base[key] ?? 0)) own[key] = draft[key];
  return Object.keys(own).length > 0 ? own : undefined;
}

// a number from a placed light's own settings, or normal
function placedNumber(own, key, normal) {
  return Number.isFinite(own?.[key]) ? own[key] : normal;
}

// an object's, tile's or item's "light" setting as a list of { light, x, y, height, aim }, or none
function lightSpots(setting) {
  if (!setting) return [];
  const list = Array.isArray(setting) ? setting : [setting];
  return list.map((spot) => (typeof spot === 'string' ? { light: spot } : spot)).filter((spot) => LIGHT_TYPES[spot.light]);
}

// a turning object's (objects.js "turns") frame of its sheet now and the way that frame points
// (radians): the frame nearest where its first light pointed when last lit, or where it's set to point
// before then. null for one that doesn't turn, or whose sheet hasn't loaded
function objectTurn(obj) {
  const type = OBJECT_TYPES[obj.type];
  const art = type?.turns ? getArt(type.image, 'object', type.name) : null;
  if (!artLoaded(art)) return null;
  let aim = Lighting.turned.get(obj);
  if (aim === undefined) {
    const spot = lightSpots(type.light)[0];
    aim = spot ? radians(placedLight(placedLight(LIGHT_TYPES[spot.light], spot), obj.light).aim) : 0;
  }
  const step = (Math.PI * 2) / art.frames;
  const frame = ((Math.round(aim / step) % art.frames) + art.frames) % art.frames;
  return { frame, angle: frame * step };
}

// where an object's light spot is from the middle of its base. a turning object's spots are where they
// are when it points right, and turn with it, so the light stays on its lens
function spotAt(obj, spot) {
  const x = spot.x ?? 0;
  const y = spot.y ?? 0;
  const turn = objectTurn(obj);
  if (!turn) return { x, y };
  const cos = Math.cos(turn.angle);
  const sin = Math.sin(turn.angle);
  return { x: x * cos - y * sin, y: x * sin + y * cos };
}

// a light to draw this frame, from kind `type` (or settings like it) at ground spot x, y. options:
// height, aim (radians), owner (the thing it's on, which doesn't block it or shadow it), shadows,
// seed, time (seconds, for flickers and spin). brightness has its flicker in
function lightFrom(type, x, y, { height = type.height, aim = radians(type.aim), owner = null, shadows = type.shadows, seed = null, time = Lighting.time } = {}) {
  const random = seed ?? lightHash(Math.round(x) * 0.37 + Math.round(y) * 0.11, 9);
  const flicker = LIGHT_FLICKERS[type.flicker](time * type.flickerSpeed, random * 100, type.flickerAmount);
  const on = flicker * (type.night ? Lighting.darkness : 1);
  const level = type.strength * on;
  // a flame licks about, and its light with it
  if (type.wander > 0) {
    x += (lightNoise(time * 2.3, random * 100 + 11) - 0.5) * 2 * type.wander;
    y += (lightNoise(time * 2.9, random * 100 + 17) - 0.5) * type.wander;
    height += (lightNoise(time * 3.7, random * 100 + 23) - 0.5) * type.wander;
  }
  const l = {
    x, y, z: height,
    rgb: type.rgb.map((c) => c * level),
    flicker: on,
    radius: type.radius,
    length: type.length,
    angle: radians(type.angle),
    cone: type.cone >= 360 ? null : radians(type.cone),
    aim: aim + radians(type.spin * time),
    shadows,
    owner,
    glow: type.glow * on,
    glowSize: type.glowSize,
    kind: type,
  };
  if (type.window) windowFrom(l, type, on);
  if (type.pool > 0) poolFrom(l, type, random);
  return l;
}

// a window's light is the sky outside's (Lighting.outside): its beam the sky spilling in, l.sun what
// comes straight through (or null), and its glass glows as bright as the sky is. its Shadows are for
// the patch (drawWindows()) and the spill, softer (LIGHTING.windowSoftness), so a crate by the glass
// stands in its light
function windowFrom(l, type, on) {
  const o = Lighting.outside;
  const level = type.strength * on;
  l.flicker = on * Math.min(1, Math.max(...o.sky) / LIGHTING.windowFull);
  l.rgb = type.rgb.map((c, i) => c * o.sky[i] * level * LIGHTING.windowSpill);
  l.sun = o.sun ? type.rgb.map((c, i) => c * o.sun[i] * level) : null;
  l.window = { sill: Math.min(type.sill, l.z - 2), shadows: l.shadows };
  l.glow = 0;
}

// a spotlight's pool: where it lands (followed onto the player if it follows), and the light pointed
// at it, its reach out past it
function poolFrom(l, type, random) {
  let tx = l.x + Math.cos(l.aim) * type.throw;
  let ty = l.y + Math.sin(l.aim) * type.throw;
  if (type.follow) ({ x: tx, y: ty } = Lighting.followed(random, l, tx, ty));
  const dx = tx - l.x;
  const dy = ty - l.y;
  const along = Math.hypot(dx, dy);
  if (along > 1) l.aim = Math.atan2(dy, dx);
  const stretch = Math.min(LIGHTING.poolStretch, Math.hypot(l.z, along) / Math.max(1, l.z));
  l.pool = { x: tx, y: ty, r: type.pool / 2, stretch };
  l.radius = Math.max(type.radius, along + (type.pool / 2) * stretch + 8);
  l.cone = null;
  l.length = 0;
}

// where lights come from, each giving back a list of lightFrom()s on the map in the view (its world
// box, with margin). sketch.js's globals are fine here since it's only for show
const LIGHT_SOURCES = {
  // the map's objects and what its moving sound blocks carry (soundblocks.js)
  objects: (map) => map.objects.concat(map.sounds ? SoundBlocks.carried(map) : []).flatMap((obj) => {
    const type = OBJECT_TYPES[obj.type];
    const spots = lightSpots(type?.light);
    if (spots.length === 0) return [];
    // a light on its own shines from the middle of its tile, and one changed in the editor (its own
    // "light") from wherever it was moved to
    const own = obj.light;
    const x = (obj.col + type.width / 2) * TILE + placedNumber(own, 'x', 0);
    const y = (obj.row + type.height) * TILE - (type.lightMarker ? TILE / 2 : 0) + placedNumber(own, 'y', 0);
    // each spot's own settings over its kind's, then the placed one's over those
    // its fire's lights flare and lean with the flames (fire.js)
    const fire = type.fire ? Fires.lightOf(obj) : null;
    return spots.map((spot, i) => {
      const light = placedLight(placedLight(LIGHT_TYPES[spot.light], spot), own);
      const at = spotAt(obj, spot);
      const l = lightFrom(light, x + at.x, y + at.y, { owner: obj, seed: lightHash(obj.col * 7 + obj.row * 13 + i * 5 + (spot.x ?? 0), 4) });
      // a turning one turns to where its first light points now, swinging after you or spinning
      if (type.turns && i === 0) Lighting.turned.set(obj, l.aim);
      if (fire && light.flicker === 'fire') {
        l.rgb = l.rgb.map((c) => c * fire.glow);
        l.glow *= fire.glow;
        l.x += fire.x;
      }
      return l;
    });
  }),
  // what characters hold and wear, from their feet line (as far back as the middle of their shadow's
  // thickness, so two people side by side throw each other's straight along the ground). a beam points
  // where they aim, starting a little in front, never inside a wall or a solid thing (a light in one
  // isn't shadowed by it, nearBoxes(): facing down a one-row lane, it shone through the wall below)
  held: (map) => [player, ...enemies, ...npcs].flatMap((c) => {
    if (c.dead) return [];
    const items = [c.heldItem(), ...c.worn()].filter(Boolean);
    return items.flatMap((item) => lightSpots(item.light).map((spot) => {
      const light = placedLight(LIGHT_TYPES[spot.light], spot);
      const feet = c.y + c.h / 2 - LIGHTING.thickness / 2;
      let ahead = light.cone < 360 ? 10 : 0;
      while (ahead > 0 && map.isSolid(map.colAt(c.x + Math.cos(c.aimAngle) * ahead), map.rowAt(feet + Math.sin(c.aimAngle) * ahead))) ahead -= 2;
      return lightFrom(light, c.x + Math.cos(c.aimAngle) * ahead, feet + Math.sin(c.aimAngle) * ahead, { aim: c.aimAngle, owner: c, seed: c === player ? 0.5 : null });
    }));
  }),
  // people and arrows on fire (fire.js), flickering in their fire's bright band. people's cast
  // shadows (not their own: it's their light), arrows' are too small to
  burning: () => {
    const light = (x, y, z, e, { radius, strength }, owner, seed, shadows = false) => {
      const level = strength * LIGHT_FLICKERS.fire(Lighting.time, seed, 0.3);
      return { x, y, z, rgb: hexToRgb(e.colour3).map((c) => (c / 255) * level), flicker: 1, radius, length: 0, angle: 0, cone: null, aim: 0, shadows, owner, glow: 0, glowSize: 0 }; // particles.js
    };
    const people = [player, ...enemies, ...npcs].filter((c) => c.burning).map((c, i) => light(c.x, c.y + c.h / 2 - LIGHTING.thickness / 2, LIGHTING.burning.height, c.burning.effect, { ...LIGHTING.burning, strength: LIGHTING.burning.strength * Math.min(1, c.burning.left) }, c, i * 7.3, true));
    const shots = arrows.filter((a) => a.burning && (a.stuck === null || a.stuck < ARROW.stickTime)).map((a, i) => light(a.x, a.y, a.height + 4, a.burning.effect, LIGHTING.burningArrow, null, i * 3.1 + 50));
    return [...people, ...shots];
  },
  // in the dark only, like night lights
  drops: (map) => map.drops.map((drop) => {
    const spot = Drops.where(drop); // inventory.js
    const colour = hexToRgb(RARITIES[drop.item.type.rarity]?.colour ?? '#ffffff').map((c) => c / 255); // items.js
    return { ...lightFrom({ ...LIGHT_DEFAULTS, ...LIGHTING.drop, rgb: colour, shadows: false, glow: 0, night: true }, spot.x, spot.y), z: spot.height + LIGHTING.drop.height };
  }),
  particles: (map, view) => {
    const middle = { x: (view.left + view.right) / 2, y: (view.top + view.bottom) / 2 };
    const on = (p) => p.effect.glow && p.x > view.left && p.x < view.right && p.y > view.top && p.y < view.bottom;
    const glowing = Particles.list.filter((p) => on(p) && p.effect.shape !== 'fire');
    if (glowing.length > LIGHTING.maxParticleLights) {
      glowing.sort((a, b) => Math.hypot(a.x - middle.x, a.y - middle.y) - Math.hypot(b.x - middle.x, b.y - middle.y));
      glowing.length = LIGHTING.maxParticleLights;
    }
    const lights = glowing.map((p) => {
      // fades as it dies, like the particle does
      const left = 1 - p.age / p.life;
      const rgb = particleRgb(p).map((c) => (c / 255) * left); // particles.js
      return { x: p.x, y: p.y, z: p.z, rgb, flicker: 1, radius: Math.max(16, p.size * LIGHTING.particleRadius), length: 0, angle: 0, cone: null, aim: 0, shadows: false, owner: null, glow: 0, glowSize: 0 };
    });
    // the map's fire (fire.js) lights in its bright band, further, flickering. what burns close
    // together shares one light (LIGHTING.fireGroup px squares), as bright as all of it and reaching
    // a bit further, so a burning field isn't hundreds of lights. the brightest cast shadows
    const fires = Fires.lights(view).filter((g) => g.effect).sort((p, q) => q.heat - p.heat);
    fires.forEach((g, i) => {
      const level = Math.min(LIGHTING.fireMost, g.heat) * LIGHT_FLICKERS.fire(Lighting.time, Math.floor(g.x / LIGHTING.fireGroup) * 3.7 + Math.floor(g.y / LIGHTING.fireGroup), 0.25);
      const size = 18;
      lights.push({ x: g.x, y: g.y, z: size / 2, rgb: hexToRgb(g.effect.colour3).map((c) => (c / 255) * level), flicker: 1, radius: size * LIGHTING.particleRadius * LIGHTING.fireRadius * (0.6 + 0.4 * Math.sqrt(g.reach)), length: 0, angle: 0, cone: null, aim: 0, shadows: i < LIGHTING.fireShadowed, owner: null, glow: 0, glowSize: 0 }); // particles.js
    });
    return lights;
  },
};

// ---------- shadows: what blocks light ----------

// where light gets through walls on a map (the editor's Check for problems, mapProblems() in
// mapcheck.js, and tests/lighting-check.js for every map), each { text, col, row }:
//   a wall's face (a solid tile, shadowHeight 0) with floor straight behind it up the screen, not a
//   wall with a height, so light goes through it both ways. one per run of them along a row
//   a lamp without shadows near enough a wall to light the floor behind it, where it'd be in the
//   wall's shadow if it had them
// map is a TileMap or like one: left, top, cols, rows, get(col, row) and objects
function mapLightLeaks(map) {
  const leaks = [];
  const face = (type) => wallFace(type) && !type.ledge;
  const floor = (type) => Boolean(type) && !type.solid;
  for (let row = map.top; row < map.top + map.rows; row++) {
    let run = null;
    for (let col = map.left; col <= map.left + map.cols; col++) {
      let behind = row;
      if (face(map.get(col, row))) while (face(map.get(col, behind - 1))) behind--;
      const leaky = face(map.get(col, row)) && behind === row && floor(map.get(col, row - 1));
      if (leaky && !run) run = { col, name: map.get(col, row).name };
      if (!leaky && run) {
        const n = col - run.col;
        leaks.push({ text: `${n === 1 ? 'A' : n} ${run.name} wall tile${n === 1 ? ' has' : 's have'} floor right behind, so light goes through. Put a wall with a height (shadowHeight above 0) behind, or give it one`, col: run.col, row });
        run = null;
      }
    }
  }
  for (const obj of map.objects) {
    const type = OBJECT_TYPES[obj.type];
    for (const spot of lightSpots(type?.light)) {
      const l = placedLight(placedLight(LIGHT_TYPES[spot.light], spot), obj.light);
      if (!l || l.shadows || l.window) continue;
      const x = (obj.col + type.width / 2) * TILE + placedNumber(obj.light, 'x', 0) + (spot.x ?? 0);
      const y = (obj.row + type.height) * TILE - (type.lightMarker ? TILE / 2 : 0) + placedNumber(obj.light, 'y', 0) + (spot.y ?? 0);
      if (lightBlocked(map, x, y, l, l.radius / 2)) leaks.push({ text: `A ${obj.type}'s light (${spot.light}) has no shadows and shines through a wall. Tick its Shadows, or make it smaller`, col: obj.col, row: obj.row });
    }
  }
  return leaks;
}

// does light l (its settings) at x, y (world px) light any floor within reach px, in its beam, that a
// wall should hide from it? the line to a spot on the floor passes a wall h tall at a part t of the way
// there under its height * (1 - t)
function lightBlocked(map, x, y, l, reach) {
  const z = l.height;
  const c0 = Math.floor(x / TILE);
  const r0 = Math.floor(y / TILE);
  const span = Math.ceil(reach / TILE);
  for (let row = r0 - span; row <= r0 + span; row++) {
    for (let col = c0 - span; col <= c0 + span; col++) {
      const type = map.get(col, row);
      if (!type || type.solid) continue;
      const tx = (col + 0.5) * TILE;
      const ty = (row + 0.5) * TILE;
      const d = Math.hypot(tx - x, ty - y);
      if (d > reach) continue;
      const off = Math.abs(((Math.atan2(ty - y, tx - x) * 180) / Math.PI - l.aim + 540) % 360 - 180);
      if (l.cone < 360 && off > l.cone / 2) continue;
      for (let step = TILE / 4; step < d; step += TILE / 4) {
        const t = step / d;
        const wc = Math.floor((x + (tx - x) * t) / TILE);
        const wr = Math.floor((y + (ty - y) * t) / TILE);
        if (wc === c0 && wr === r0) continue;
        if (tileHeight(map.get(wc, wr)) > z * (1 - t)) return true;
      }
    }
  }
  return false;
}

// the solid blocks in a world box: walls and objects that are "box" or a list of boxes. a wall is a
// column's run of tops the same height and the faces under them (how tall tiles stand, tiles.js), one
// block standing from the faces' foot, and the same walls side by side are one box, so a wall is a box
// or two rather than hundreds. each { x0, y0, x1, y1, h, owner, tile, face (where a wall's faces start,
// y1 with none) }, world px. worked out every frame, so the editor's changes show straight away
function shadowBoxes(map, area) {
  const boxes = [];
  const firstCol = Math.max(map.left, Math.floor(area.left / TILE));
  const lastCol = Math.min(map.left + map.cols - 1, Math.floor(area.right / TILE));
  const firstRow = Math.max(map.top, Math.floor(area.top / TILE));
  const lastRow = Math.min(map.top + map.rows - 1, Math.floor(area.bottom / TILE));
  // the column before's walls, by "top,face,foot,height", to join this column's onto
  let open = new Map();
  for (let col = firstCol; col <= lastCol; col++) {
    const now = new Map();
    for (let row = firstRow; row <= lastRow; row++) {
      const h = tileHeight(map.get(col, row));
      if (h <= 0) continue;
      // its top and faces, even past the area
      let top = row;
      while (top > map.top && tileHeight(map.get(col, top - 1)) === h) top--;
      while (row < lastRow && tileHeight(map.get(col, row + 1)) === h) row++;
      const face = row + 1;
      while (wallFace(map.get(col, row + 1))) row++;
      // a wall's faces go on down to the floor behind a raised wall's top drawn over them (a divider
      // meeting a back wall, TileMap.raisedWall()), so it stands as the rest of it does. they're lit
      // only down to `shown`, where they're drawn: below it the divider's top is lit as the rest of it
      const shown = (row + 1) * TILE;
      const raised = h > 0 && map.raisedWall?.(col, row + 1);
      if (raised && raised.top === row + 1 && wallFace(map.get(col, row))) row = Math.min(row + raised.up, raised.foot - 1);
      // a divider's top climbing a back wall (TileMap.openGround()) is drawn over the wall, not floor
      const climbs = Boolean(map.raisedWall?.(col, top)) && Boolean(map.get(col, top - 1)?.solid);
      const key = `${top},${face},${row},${h},${shown},${climbs}`;
      const before = open.get(key);
      if (before) {
        before.x1 = (col + 1) * TILE;
        now.set(key, before);
      } else {
        // a tall wall's top is drawn its faces' height above where it stands, so it stands from back to
        // its foot: a pillar (a top over three faces) on its foot tile, not four tiles deep. a low wall's
        // top isn't sky lit (step 5), so it stays in its own shadow
        const back = h >= WALL_HEIGHT ? top + (row + 1 - face) : top;
        const box = { x0: col * TILE, y0: top * TILE, x1: (col + 1) * TILE, y1: (row + 1) * TILE, h, owner: null, tile: true, ceiling: reachesCeiling(map.get(col, top)), raised: Boolean(map.raisedWall?.(col, top)), stands: Boolean(map.freeStanding?.(col, top)), face: face * TILE, back: Math.min(back, row) * TILE, shown, climbs };
        boxes.push(box);
        now.set(key, box);
      }
    }
    open = now;
  }
  for (const obj of map.objects) {
    const type = OBJECT_TYPES[obj.type];
    if (!type) continue;
    for (const box of objectBoxes(obj, type)) {
      if (box.x1 < area.left || box.x0 > area.right || box.y1 < area.top || box.y0 > area.bottom) continue;
      boxes.push(box);
    }
  }
  return boxes;
}

// an object's blocks, from its shadow setting (top of the file)
function objectBoxes(obj, type) {
  const shadow = objectShadow(type);
  if (Array.isArray(shadow)) {
    return shadow.map((b) => ({ x0: (obj.col + b.x) * TILE, y0: (obj.row + b.y) * TILE, x1: (obj.col + b.x + b.w) * TILE, y1: (obj.row + b.y + b.h) * TILE, h: b.height ?? objectHeight(type), owner: obj, tile: false }));
  }
  if (shadow !== 'box') return [];
  // (a building in the light map's atlas casts its silhouette instead, layShadow())
  return [{ x0: obj.col * TILE, y0: obj.row * TILE, x1: (obj.col + type.width) * TILE, y1: (obj.row + type.height) * TILE, h: objectHeight(type), owner: obj, tile: false }];
}

function objectShadow(type) {
  return type.shadow ?? (type.standing ? 'sprite' : 'none');
}

// how tall a box object is: its shadowHeight, or its picture's height above its tiles, or a tile
function objectHeight(type) {
  if (type.shadowHeight !== null && type.shadowHeight !== undefined) return type.shadowHeight;
  const size = artDrawnSize(getArt(type.image, 'object', type.name)); // art.js
  return size ? Math.max(4, size.h - type.height * TILE) : TILE;
}

// solid things with a base (shadowDepth) standing side by side, touching on the same row (a row of
// crates, benches end to end), as a Map of each to the middle of its row (world px across): a close
// light's shadow of each goes the way from the light to that, so they lie side by side like one wide
// thing's. each going its own way from its own middle, they parted, light between them
function rowMiddles(objects) {
  const rows = new Map();
  for (const obj of objects) {
    const type = OBJECT_TYPES[obj.type];
    if (!type?.solid || !(type.shadowDepth > 0) || objectShadow(type) !== 'sprite') continue;
    const feet = obj.row + type.height;
    if (!rows.has(feet)) rows.set(feet, []);
    rows.get(feet).push({ obj, x0: obj.col, x1: obj.col + type.width });
  }
  const middles = new Map();
  for (const row of rows.values()) {
    row.sort((p, q) => p.x0 - q.x0);
    for (let i = 0; i < row.length;) {
      let j = i;
      let right = row[i].x1;
      while (j + 1 < row.length && row[j + 1].x0 <= right) right = Math.max(right, row[++j].x1);
      if (j > i) for (let k = i; k <= j; k++) middles.set(row[k].obj, ((row[i].x0 + right) / 2) * TILE);
      i = j + 1;
    }
  }
  return middles;
}

// the shadow of a box from a light, as a list of points round it on the ground (convex, including the
// box's own footprint). from a point light at x, y, z (z LIGHTING.overWall or more above the box: the
// top's corners are pushed out from the light until they hit the ground; lower, the shadow runs out
// past reach). from the
// sun, `away` is how far a px of height pushes it, { x, y }. base (px up) puts the ground that high
// instead: the shadow on a low wall's top
function boxShadow(box, light, away, base = 0) {
  // where it stands on the ground: a wall from its back (shadowBoxes())
  const y0 = box.back ?? box.y0;
  const corners = [[box.x0, y0], [box.x1, y0], [box.x1, box.y1], [box.x0, box.y1]];
  if (!away && light.z < box.h + LIGHTING.overWall) {
    // all of the wedge behind it, between its outermost corners from the light, out past reach, with
    // a ray down the middle too: its corners pushed out alone stopped short of reach past the far side
    // of a long wall right by the light (a flashlight held against it shone on past)
    const middle = Math.atan2((y0 + box.y1) / 2 - light.y, (box.x0 + box.x1) / 2 - light.x);
    const turns = corners.map(([x, y]) => ((Math.atan2(y - light.y, x - light.x) - middle + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    const from = Math.min(...turns);
    const to = Math.max(...turns);
    const far = light.radius * 1.6 + Math.max(...corners.map(([x, y]) => Math.hypot(x - light.x, y - light.y)));
    const rays = [from, (from + to) / 2, to].map((t) => [light.x + Math.cos(middle + t) * far, light.y + Math.sin(middle + t) * far]);
    return convexHull([...corners, ...rays]);
  }
  const pushed = corners.map(([x, y]) => {
    if (away) {
      const k = Math.min(box.h - base, LIGHTING.longestShadow / Math.max(0.01, Math.hypot(away.x, away.y)));
      return [x + away.x * k, y + away.y * k];
    }
    const dx = x - light.x;
    const dy = y - light.y;
    const far = (light.radius * 1.6 + Math.hypot(dx, dy)) / Math.max(1, Math.hypot(dx, dy));
    const k = Math.min(far, (light.z - base) / (light.z - box.h));
    return [light.x + dx * k, light.y + dy * k];
  });
  return convexHull([...corners, ...pushed]);
}

// where a light in a wall box is inside it, world px: from `from`, or a pillar walked behind
// (TileMap.freeStanding()) only from its foot tile, where it stands: its top and upper faces are drawn
// over open floor, and a flashlight held there is behind it, so it's shadowed by it
function solidFrom(box, from) {
  return box.stands ? box.back : from;
}

// where a wall box's faces stop being drawn, world px: its foot, or a divider's top drawn over the
// rest (shadowBoxes())
function shownTo(box) {
  return box.shown ?? box.y1;
}

// where a convex shape (points round it) crosses the line y = at, [left, right], or null
function hullAcross(points, at) {
  let left = Infinity;
  let right = -Infinity;
  points.forEach(([x0, y0], i) => {
    const [x1, y1] = points[(i + 1) % points.length];
    if ((y0 - at) * (y1 - at) > 0 || y0 === y1) return;
    const x = x0 + ((at - y0) / (y1 - y0)) * (x1 - x0);
    left = Math.min(left, x);
    right = Math.max(right, x);
  });
  return left < right ? [left, right] : null;
}

// box's shadow up wall's face from light l (or the sun, `away` as in boxShadow()), as points round it
// in world px, a face drawn with its height going up the screen from its foot (y1). where the lines
// from the light past the box's corners meet the face's upright plane, so a low wall's shadow climbs
// a wall behind it only part way, higher the nearer it stands, rather than all the way up it. null when
// that can't be worked out (the box isn't wholly in front of the face with the light in front of it,
// or the light's too low to see over it, when its shadow's endless): the face then takes the shadow on
// the floor at its foot, straight up it (faceShadow())
function boxOnFace(box, wall, l, away) {
  const back = box.back ?? box.y0;
  if (box === wall || back < wall.y1) return null;
  let a = null;
  if (away) {
    // only as long as it is on the floor (boxShadow())
    const k = Math.min(1, LIGHTING.longestShadow / (Math.max(0.01, Math.hypot(away.x, away.y)) * box.h));
    a = { x: away.x * k, y: away.y * k };
    if (a.y > -0.01) return null;
  } else if (l.y <= box.y1 + 0.5 || l.z < box.h + LIGHTING.overWall) return null;
  const points = [];
  for (const x of [box.x0, box.x1]) {
    for (const y of [back, box.y1]) {
      for (const z of [0, box.h]) {
        if (a) {
          // px of height it drops getting from y to the face's plane
          const drop = (wall.y1 - y) / a.y;
          points.push([x + a.x * drop, wall.y1 - (z - drop)]);
        } else {
          const t = (wall.y1 - l.y) / (y - l.y);
          points.push([l.x + t * (x - l.x), wall.y1 - (l.z + t * (z - l.z))]);
        }
      }
    }
  }
  return convexHull(points);
}

// the shadows of boxes (near light l, or the sun) on wall's face, added to ctx's path in world
// positions, cut to world box `clip` (the face, or the part of it that's used): each box's up the face
// where it can be (boxOnFace()), otherwise what's on the floor at the face's foot, straight up (its own
// from a light behind it, a wall beside it). hulls: each box's boxShadow(), worked out once for all
// the faces. cut here rather than with the canvas's clip, which was a lot of canvas calls a face
function faceShadow(ctx, boxes, hulls, wall, l, away, clip) {
  const foot = wall.y1 + 0.5;
  // the tops of low walls the floor at its foot runs over, lit by a lamp well above them, with only
  // taller boxes' shadows on them (fillBoxShadows()): a barrier up against a wall's foot
  const tops = away ? [] : boxes.filter((b) => b.tile && !b.ceiling && l.z >= b.h + LIGHTING.overWall && b.y0 <= foot && foot < b.face);
  boxes.forEach((box, i) => {
    const up = boxOnFace(box, wall, l, away);
    if (up) {
      const cut = clipToBox(up, clip);
      if (cut.length < 3) return;
      ctx.moveTo(cut[0][0], cut[0][1]);
      for (const [x, y] of cut.slice(1)) ctx.lineTo(x, y);
      ctx.closePath();
      return;
    }
    const across = hullAcross(hulls[i], foot);
    if (!across) return;
    let parts = [[Math.max(across[0], clip.x0), Math.min(across[1], clip.x1)]];
    for (const t of tops) {
      if (box.h > t.h) continue;
      parts = parts.flatMap(([a, b]) => [[a, Math.min(b, t.x0)], [Math.max(a, t.x1), b]]);
    }
    for (const [a, b] of parts) if (a < b) ctx.rect(a, clip.y0, b - a, clip.y1 - clip.y0);
  });
}

// the part of a convex shape (points round it) inside box { x0, y0, x1, y1 } (Sutherland-Hodgman)
function clipToBox(points, box) {
  let out = points;
  for (const [axis, edge, keep] of [[0, box.x0, 1], [0, box.x1, -1], [1, box.y0, 1], [1, box.y1, -1]]) {
    const inside = (p) => (p[axis] - edge) * keep >= 0;
    const was = out;
    out = [];
    was.forEach((p, i) => {
      const q = was[(i + 1) % was.length];
      if (inside(p)) out.push(p);
      if (inside(p) !== inside(q)) {
        const t = (edge - p[axis]) / (q[axis] - p[axis]);
        out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    });
    if (!out.length) return out;
  }
  return out;
}

// wall's face (a box, world px) and margin px round it, but not past a side another of faces is
// beside: a shadow drawn there to soften against was cut into that face too, a dark stripe down its edge
function pastFace(wall, faces, margin) {
  const next = (test) => faces.some((o) => o !== wall && test(o));
  const across = (o) => o.x0 < wall.x1 && o.x1 > wall.x0;
  const upDown = (o) => o.face < wall.y1 && o.y1 > wall.face;
  return {
    x0: wall.x0 - (next((o) => upDown(o) && o.x1 <= wall.x0 && o.x1 > wall.x0 - margin) ? 0 : margin),
    x1: wall.x1 + (next((o) => upDown(o) && o.x0 >= wall.x1 && o.x0 < wall.x1 + margin) ? 0 : margin),
    y0: wall.face - (next((o) => across(o) && o.y1 <= wall.face && o.y1 > wall.face - margin) ? 0 : margin),
    y1: wall.y1 + (next((o) => across(o) && o.face >= wall.y1 && o.face < wall.y1 + margin) ? 0 : margin),
  };
}

// the box round rects ({ x, y, w, h })
function boundsOf(rects) {
  const x = Math.min(...rects.map((r) => r.x));
  const y = Math.min(...rects.map((r) => r.y));
  return { x, y, w: Math.max(...rects.map((r) => r.x + r.w)) - x, h: Math.max(...rects.map((r) => r.y + r.h)) - y };
}

// the points round the outside of some points, in order (monotone chain)
function convexHull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower.at(-2), lower.at(-1), q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper = [];
  for (const q of p.reverse()) {
    while (upper.length >= 2 && cross(upper.at(-2), upper.at(-1), q) <= 0) upper.pop();
    upper.push(q);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

// a standing thing's shadow is its picture slanted: each px across it stays a px across, each px of
// height goes `along` ({ x, y } per px) away from the light. lit from the side that's a line (along
// is across), so the thing's thickness front to back comes from tilting its rows: each px across
// also goes `tilt` px back, so its width spans its thickness and side on its shadow's a band that
// thick (the same as a solid that thick, its tip rounded off). the tilt's only what tops the picture
// slanted up to that thickness, so it's nothing (the picture slanted, exactly, starting on its base)
// until the light's within a few degrees of side on, all of it side on. tilting any more moved
// the sides of a dummy's shadow back off its base, as if it started behind it. which way the rows tilt
// is the way that keeps them apart from along; it flips as the light crosses the line of its feet,
// faded across LIGHTING.flipBand (narrower for a thin tilt, which lines up with along sooner) so it
// never jumps. a list of { tilt (px back per px across), alpha }
function shadowTilts(along, tilt) {
  const length = Math.hypot(along.x, along.y);
  if (length < 1e-9) return [];
  const k = Math.max(0, (tilt * Math.abs(along.x) - Math.abs(along.y)) / length);
  if (k < 1e-6) return [{ tilt: 0, alpha: 1 }];
  const band = Math.min(LIGHTING.flipBand, 0.25 * k);
  const front = Math.max(0, Math.min(1, (1 + along.y / length / band) / 2));
  const side = Math.sign(along.x);
  return [
    { tilt: -k * side, alpha: front },
    { tilt: k * side, alpha: 1 - front },
  ].filter((l) => l.alpha > 0);
}

// ---------- the sun and moon ----------

// the hour's sky light, and the sun or moon: { sky, sun, elevation (degrees), angle (radians, the way
// along the ground towards it) }, sun null when neither's up. a is the atmosphere
function skyAt(a, hour) {
  const h = ((hour % 24) + 24) % 24;
  const next = LIGHT_SKY.findIndex((k) => k.hour >= h);
  const to = LIGHT_SKY[Math.max(1, next)];
  const from = LIGHT_SKY[Math.max(1, next) - 1];
  const t = (h - from.hour) / (to.hour - from.hour || 1);
  const mix = (key) => from[key].map((c, i) => c + (to[key][i] - c) * t);
  const reach = a.lightSun / 100;
  const sky = mix('sky').map((c) => c * reach);
  // up is 0 at the horizon and 1 at midday (or midnight for the moon)
  const day = h >= 6 && h <= 18;
  const up = Math.sin(Math.PI * (((day ? h : h + 24 - 18) % 24) - (day ? 6 : 0)) / 12);
  if (up <= 0 || reach <= 0) return { sky, sun: null };
  const colour = day ? mix('sun') : MOON_COLOUR;
  // it rises a quarter turn round from where it is at midday and sets a quarter turn the other way
  const through = day ? (h - 6) / 12 : ((h + 6) % 24) / 12;
  const angle = radians(a.lightSunFrom + 90 - through * 180);
  const highest = day ? LIGHTING.sunHighest : LIGHTING.moonHighest;
  return {
    sky,
    sun: colour.map((c) => c * reach * up ** 0.5 * (day ? 1 : 0.6)),
    elevation: Math.max(LIGHTING.lowest, highest * up),
    angle,
  };
}

// about how much light reaches x, y on the ground (world px) in frame f (Lighting.build()), as
// [r, g, b]: the sky, the sun or moon and every light, added up like the light map does. worked out in
// plain javascript, never read back from the light map, so it's quick. for liquids (surface.js)
// shortcut: no shadows, and a bar's beam is aimed from its nearest point. a shadow over water still
// glints. walking the boxes like drawSun() would fix it
function lightNear(f, x, y) {
  const rgb = f.ambient.map((c, i) => c + (f.sky.sun?.[i] ?? 0));
  for (const l of f.lights) {
    let dx = x - l.x;
    let dy = y - l.y;
    if (l.length) {
      const along = Math.max(-l.length / 2, Math.min(l.length / 2, dx * Math.cos(l.angle) + dy * Math.sin(l.angle)));
      dx -= Math.cos(l.angle) * along;
      dy -= Math.sin(l.angle) * along;
    }
    const d = Math.hypot(dx, dy);
    if (d >= l.radius) continue;
    if (l.cone !== null && d > 0) {
      const off = Math.abs(((Math.atan2(dy, dx) - l.aim + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (off > l.cone / 2) continue;
    }
    const k = lightFade(d / l.radius);
    for (let i = 0; i < 3; i++) rgb[i] += l.rgb[i] * k;
  }
  return rgb;
}

// ---------- canvases ----------

// a plain canvas that only ever grows, so changing size (zooming) doesn't keep remaking it
function lightCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  return { canvas, ctx: canvas.getContext('2d') };
}

function fitCanvas(c, w, h) {
  if (c.canvas.width >= w && c.canvas.height >= h) return;
  c.canvas.width = Math.max(c.canvas.width, Math.ceil(w));
  c.canvas.height = Math.max(c.canvas.height, Math.ceil(h));
}

// a p5 graphics that things can be drawn into with their own drawing code (drawingInto())
function lightGraphics(w, h) {
  const g = createGraphics(w, h);
  g.pixelDensity(1);
  return g;
}

// runs draw() with p5's drawing (and the global drawingContext) going into graphics g instead of the
// game's canvas, then puts it back. this is how a thing's silhouette comes from its own draw code.
// pixelDensity() says g's too, or drawing that rounds to whole screen px (drawTiles() in tilemap.js)
// rounds to the game canvas's and leaves seams, a faint grid over the tiles
function drawingInto(g, draw) {
  const game = p5.instance;
  const renderer = game._renderer;
  const density = game._pixelDensity;
  const ctx = window.drawingContext;
  game._renderer = g._renderer;
  game._pixelDensity = g._pixelDensity;
  window.drawingContext = g.drawingContext;
  try {
    draw();
  } finally {
    game._renderer = renderer;
    game._pixelDensity = density;
    window.drawingContext = ctx;
  }
}

function rgbText([r, g, b], alpha = 1) {
  return rgbTextOf(r, g, b, alpha);
}

// rgbText() of r, g, b. a light's gradient asks for hundreds of these a frame, so whole ones are kept
const RGB_TEXTS = new Map();

function rgbTextOf(r, g, b, alpha = 1) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  if (alpha !== 1) return `rgba(${c(r)}, ${c(g)}, ${c(b)}, ${alpha})`;
  const key = (c(r) << 16) | (c(g) << 8) | c(b);
  let text = RGB_TEXTS.get(key);
  if (!text) {
    if (RGB_TEXTS.size > 50000) RGB_TEXTS.clear();
    text = `rgba(${c(r)}, ${c(g)}, ${c(b)}, 1)`;
    RGB_TEXTS.set(key, text);
  }
  return text;
}

// the svg filter that rolls the light map off towards white (lightTone()), the same for red, green and
// blue so colours don't split apart. made once, its id
function toneFilter(headroom) {
  const id = 'sqLightTone';
  if (!document.getElementById(id)) {
    const values = Array.from({ length: 33 }, (_, i) => lightTone((i / 32) * headroom).toFixed(4)).join(' ');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '0');
    svg.setAttribute('height', '0');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.position = 'absolute';
    svg.innerHTML = `<filter id="${id}" color-interpolation-filters="sRGB"><feComponentTransfer>${['R', 'G', 'B'].map((c) => `<feFunc${c} type="table" tableValues="${values}"/>`).join('')}</feComponentTransfer></filter>`;
    document.body.appendChild(svg);
  }
  return `url(#${id})`;
}

// ---------- light shapes ----------

// fills a light's shape on ctx: round, r px out from x, y, or for a bar `length` px long lying at
// `angle` (radians), r px out from the line, which is a band along it and half of a round one at each
// end. colourAt(t) is its colour t of the way out (0 to 1), in `steps` steps. the pieces meet edge to
// edge, so added up ('lighter') there's no seam
function fillLightShape(ctx, x, y, r, length, angle, colourAt, steps) {
  const half = length / 2;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const stops = [];
  for (let k = 0; k <= steps; k++) stops.push(colourAt(k / steps));
  const round = (cx, from, to) => {
    ctx.fillStyle = lightGradient(ctx, `r${cx},${r},${stops}`, () => {
      const gradient = ctx.createRadialGradient(cx, 0, 0, cx, 0, r);
      stops.forEach((c, k) => gradient.addColorStop(k / steps, c));
      return gradient;
    });
    ctx.fillRect(from, -r, to - from, r * 2);
  };
  if (half <= 0) {
    round(0, -r, r);
  } else {
    round(-half, -half - r, -half);
    round(half, half, half + r);
    const band = [];
    for (let k = 0; k <= steps * 2; k++) band.push(colourAt(Math.abs(k / steps - 1)));
    ctx.fillStyle = lightGradient(ctx, `b${r},${band}`, () => {
      const gradient = ctx.createLinearGradient(0, -r, 0, r);
      band.forEach((c, k) => gradient.addColorStop(k / (steps * 2), c));
      return gradient;
    });
    ctx.fillRect(-half, -r, length, r * 2);
  }
  ctx.restore();
}

// ctx's gradient for key (its shape and colours), made by make() the first time. the same lights ask
// for the same ones every frame, and making them was a good part of what drawing a light cost. flickering
// lights ask for new ones, so past a few hundred they're all let go
const LIGHT_GRADIENTS = new WeakMap();

function lightGradient(ctx, key, make) {
  let kept = LIGHT_GRADIENTS.get(ctx);
  if (!kept || kept.size > 400) LIGHT_GRADIENTS.set(ctx, (kept = new Map()));
  let g = kept.get(key);
  if (!g) kept.set(key, (g = make()));
  return g;
}

// a beam is every point of its light shining the same way. a point light's is one wedge. a bar's is a
// wedge from each end and the band between them going the way it points, which together are what all
// its points light: straight along the bar for a strip light on a wall, a slab for a narrow beam

// a beam's wedges' tips: a point light's spot, or a bar's two ends
function beamEnds(l) {
  const half = l.length / 2;
  if (half <= 0) return [{ x: l.x, y: l.y }];
  const dx = Math.cos(l.angle) * half;
  const dy = Math.sin(l.angle) * half;
  return [{ x: l.x - dx, y: l.y - dy }, { x: l.x + dx, y: l.y + dy }];
}

// the band between a bar's ends going `reach` px the way it points, as 4 corners going round the same
// way as canvas arcs do (so filled together with the wedges, nothing cancels out), or null for a point
function beamBand(l, reach) {
  const ends = beamEnds(l);
  if (ends.length < 2) return null;
  const ahead = { x: Math.cos(l.aim) * reach, y: Math.sin(l.aim) * reach };
  const band = [ends[0], ends[1], { x: ends[1].x + ahead.x, y: ends[1].y + ahead.y }, { x: ends[0].x + ahead.x, y: ends[0].y + ahead.y }];
  const area = band.reduce((sum, p, i) => sum + p.x * band[(i + 1) % 4].y - band[(i + 1) % 4].x * p.y, 0);
  return area < 0 ? band.reverse() : band;
}

// adds a beam's shape to ctx's path, hard edged, `reach` px out
function beamPath(ctx, l, reach) {
  for (const { x, y } of beamEnds(l)) {
    ctx.moveTo(x, y);
    ctx.arc(x, y, reach, l.aim - l.cone / 2, l.aim + l.cone / 2);
    ctx.closePath();
  }
  const band = beamBand(l, reach);
  if (!band) return;
  ctx.moveTo(band[0].x, band[0].y);
  for (const p of band.slice(1)) ctx.lineTo(p.x, p.y);
  ctx.closePath();
}

// a wedge of a beam from x, y with soft sides, fading in over LIGHTING.beamSoftness of its width from
// its edge, so nothing ever goes past it (a sign's 180 degree beam stops dead along its front): a conic
// gradient going round from straight behind it, so its middle is halfway
function beamWedge(ctx, l, x, y) {
  const turn = Math.PI * 2;
  const half = l.cone / 2 / turn;
  const soft = Math.min(half, Math.max(radians(6), l.cone * LIGHTING.beamSoftness) / turn);
  const mask = ctx.createConicGradient(l.aim - Math.PI, x, y);
  mask.addColorStop(0, 'rgba(0, 0, 0, 0)');
  mask.addColorStop(0.5 - half, 'rgba(0, 0, 0, 0)');
  mask.addColorStop(0.5 - half + soft, '#000');
  mask.addColorStop(0.5 + half - soft, '#000');
  mask.addColorStop(0.5 + half, 'rgba(0, 0, 0, 0)');
  mask.addColorStop(1, 'rgba(0, 0, 0, 0)');
  return mask;
}

// ---------- glass, pools and beams in the air ----------
// a window's and a spotlight's light go through a picture, its gobo (a theatre word): the window's
// glass, or the pool a spotlight throws. it's laid on the floor by an affine transform (a window's
// glass pixel lands where the sun through it reaches the ground), and the beam in the air between is
// the same picture slid from where the light leaves to the floor in slices (drawShafts())

// gobos by what they're made from, each { canvas, w, h, solid } with solid(u, v) whether
// there's glass at u, v (0 to 1 across and down), made once
const LIGHT_GOBOS = new Map();

function goboFrom(key, make) {
  if (LIGHT_GOBOS.has(key)) return LIGHT_GOBOS.get(key);
  const gobo = make();
  // its pixels (r, g, b, a 0 to 255), read the first time they're wanted
  let pixels = null;
  gobo.pixels = () => (pixels ??= gobo.canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, gobo.w, gobo.h).data);
  gobo.solid = (u, v) => {
    const i = Math.min(gobo.h - 1, Math.max(0, Math.floor(v * gobo.h))) * gobo.w + Math.min(gobo.w - 1, Math.max(0, Math.floor(u * gobo.w)));
    return gobo.pixels()[i * 4 + 3] > 40;
  };
  LIGHT_GOBOS.set(key, gobo);
  return gobo;
}

// light l's gobo: its glass picture once that's loaded, else a pool's round spot or a window's panes
// (an art px each, white glass with see-through frames between)
function lightGobo(l) {
  const type = l.kind;
  if (type.glass) {
    const art = getArt(type.glass, 'light', type.name); // art.js
    if (artLoaded(art)) return goboFrom(`glass ${type.glass}`, () => ({ canvas: art.img.canvas, w: art.img.width, h: art.img.height }));
  }
  if (l.pool) {
    // brightest in the middle, falling off a little, then a ring a step dimmer at its edge. about a
    // light px a gobo px, and not smoothed, so its edge lands on the art's pixels
    return goboFrom('pool', () => {
      const size = 128;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext('2d');
      const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      g.addColorStop(0, '#fff');
      g.addColorStop(0.94, 'rgb(220, 220, 220)');
      g.addColorStop(0.94, 'rgb(150, 150, 150)');
      g.addColorStop(1, 'rgb(150, 150, 150)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
      ctx.fill();
      return { canvas, w: size, h: size };
    });
  }
  const w = Math.max(1, Math.round(l.length / ART_SCALE)); // config.js
  const h = Math.max(1, Math.round((l.z - l.window.sill) / ART_SCALE));
  const { panes, paneRows, frame } = type;
  return goboFrom(`panes ${w} ${h} ${panes} ${paneRows} ${frame}`, () => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    for (let i = 1; i < panes; i++) ctx.clearRect(Math.round((i * w) / panes - frame / 2), 0, frame, h);
    for (let j = 1; j < paneRows; j++) ctx.clearRect(0, Math.round((j * h) / paneRows - frame / 2), w, frame);
    return { canvas, w, h };
  });
}

// a transform [a, b, c, d, e, f] (canvas's) taking gobo g's px onto the world, s of the way from
// where light l leaves (0: the glass on the wall, a spotlight's lens) to where it lands (1: the floor).
// for a window it's p (the patch, windowPatch()); in between, height comes back up the screen
function goboAt(l, g, p, s) {
  if (l.pool) {
    const { x, y, r, stretch } = l.pool;
    const ax = Math.cos(l.aim);
    const ay = Math.sin(l.aim);
    const lens = LIGHTING.lens / 2;
    const along = lens + (r * stretch - lens) * s;
    const across = lens + (r - lens) * s;
    const cx = l.x + (x - l.x) * s;
    const cy = l.y - l.z + (y - l.y + l.z) * s;
    return [(2 * ax * along) / g.w, (2 * ay * along) / g.w, (-2 * ay * across) / g.h, (2 * ax * across) / g.h, cx - ax * along + ay * across, cy - ay * along - ax * across];
  }
  const { W, D, k, sill } = p;
  const top = l.z;
  // a px of height goes this far along the ground, and up the screen what's left of it
  const hx = s * k * D.x;
  const hy = s * k * D.y - (1 - s);
  const wide = l.length / g.w;
  const tall = (top - sill) / g.h;
  return [W.x * wide, W.y * wide, -hx * tall, -hy * tall, l.x - (W.x * l.length) / 2 + hx * top, l.y - (W.y * l.length) / 2 + hy * top];
}

// the room window l lights: the tiles reachable from just inside it without going through a wall (a
// tile with a shadow height, tileHeight()) or off the map onto nothing, wall faces included, in
// the world box `area`. as rects { x, y, w, h } in world px, a run of tiles each, or null if just
// inside it is a wall (then it isn't clipped). its light stays in here, so it never shines through
// the walls or out over the black beyond the map. tiles is openTiles() of the map and world box
function windowRoom(tiles, l) {
  const { c0, c1, r0, r1, w } = tiles;
  const open = (col, row) => col >= c0 && col <= c1 && row >= r0 && row <= r1 && tiles.open[(row - r0) * w + col - c0] === 1;
  const col = Math.floor((l.x + (Math.cos(l.aim) * TILE) / 2) / TILE);
  const row = Math.floor((l.y + (Math.sin(l.aim) * TILE) / 2) / TILE);
  if (!open(col, row)) return null;
  const seen = new Uint8Array(w * (r1 - r0 + 1));
  const todo = [[col, row]];
  seen[(row - r0) * w + col - c0] = 1;
  while (todo.length) {
    const [c, r] = todo.pop();
    for (const [nc, nr] of [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]]) {
      if (!open(nc, nr) || seen[(nr - r0) * w + nc - c0]) continue;
      seen[(nr - r0) * w + nc - c0] = 1;
      todo.push([nc, nr]);
    }
  }
  // runs along each row, and a run the same as one just above it makes that one taller: the same
  // area in far fewer rects, so clipping to it is quicker
  const rects = [];
  let above = new Map();
  for (let r = r0; r <= r1; r++) {
    const here = new Map();
    for (let c = c0; c <= c1; c++) {
      if (!seen[(r - r0) * w + c - c0]) continue;
      let end = c;
      while (end < c1 && seen[(r - r0) * w + end + 1 - c0]) end++;
      const key = c * 100000 + end;
      const rect = above.get(key);
      if (rect) rect.h += TILE;
      else rects.push({ x: c * TILE, y: r * TILE, w: (end - c + 1) * TILE, h: TILE });
      here.set(key, rect ?? rects[rects.length - 1]);
      c = end;
    }
    above = here;
  }
  return rects;
}

// which tiles of map in the world box `area` light can be in, for windowRoom(): on the map with no
// shadow height (floors and wall faces), 1 each in open, a row of w at a time from c0, r0
function openTiles(map, area) {
  const c0 = Math.max(map.left, Math.floor(area.left / TILE));
  const c1 = Math.min(map.left + map.cols - 1, Math.floor(area.right / TILE));
  const r0 = Math.max(map.top, Math.floor(area.top / TILE));
  const r1 = Math.min(map.top + map.rows - 1, Math.floor(area.bottom / TILE));
  const w = Math.max(0, c1 - c0 + 1);
  const open = new Uint8Array(w * Math.max(0, r1 - r0 + 1));
  for (let row = r0; row <= r1; row++) {
    for (let col = c0; col <= c1; col++) {
      const type = map.get(col, row);
      if (type && tileHeight(type) === 0) open[(row - r0) * w + col - c0] = 1;
    }
  }
  return { c0, c1, r0, r1, w, open };
}

// how bright a beam in the air is s of the way from where it leaves (0) to the floor (1): brightest by
// the glass or lens, where it's thickest with light, thinning as it goes down
function shaftFade(s) {
  return 0.2 + 0.8 * (1 - s) ** 1.4;
}

// beams' slices drawn with WebGL (drawShafts()). its blend can take the brighter of two colours (MAX)
// on the GPU itself, as 'lighten' does, with nothing copied, so hundreds of slices cost next to
// nothing. they go on its canvas a light px a px, the frame in its top left, and the glow takes them
// from there. a window's beam is kept to its room by the stencil. draw() gives null where there's no
// WebGL, or it's been lost, and then drawShafts() works them out in js
const ShaftGL = {
  // the context (false once it's failed), its blend, program, attribute and uniform places, buffer,
  // the floats going into it, and each gobo's texture
  gl: null,
  max: 0,
  program: null,
  at: null,
  buffer: null,
  floats: new Float32Array(4096),
  textures: new WeakMap(),
  // floats a corner: x, y, u, v, r, g, b, the gobo px a light px moves (u across, u down, v
  // across, v down), and how far its slice is from where the light leaves (0) to the floor (1)
  floatsEach: 12,
  // a texture where nothing's stopped (shaftBlocks() null)
  open: null,

  start() {
    if (this.gl !== null) return this.gl;
    this.gl = false;
    const canvas = document.createElement('canvas');
    const options = { alpha: false, antialias: false, depth: false, stencil: true, preserveDrawingBuffer: true, premultipliedAlpha: false };
    const gl = canvas.getContext('webgl2', options) ?? canvas.getContext('webgl', options);
    const max = gl && (gl.MAX ?? gl.getExtension('EXT_blend_minmax')?.MAX_EXT);
    if (!max) return false;
    const shader = (type, source) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, source);
      gl.compileShader(s);
      return s;
    };
    const program = gl.createProgram();
    // a slice's corner in light px, its spot on the gobo (gobo px, a px past its edges all round), its
    // tint (0 to 1) and the gobo px a light px moves across and down (u then v)
    gl.attachShader(program, shader(gl.VERTEX_SHADER, `
      attribute vec2 a_pos; attribute vec2 a_uv; attribute vec3 a_tint; attribute vec4 a_step; attribute float a_along;
      uniform vec2 u_size;
      varying vec2 v_uv; varying vec3 v_tint; varying vec4 v_step; varying float v_along;
      void main() {
        v_uv = a_uv; v_tint = a_tint; v_step = a_step; v_along = a_along;
        gl_Position = vec4(a_pos.x / u_size.x * 2.0 - 1.0, 1.0 - a_pos.y / u_size.y * 2.0, 0.0, 1.0);
      }`));
    // the gobo px under the light px's middle times the tint (like tinted() makes it), faded by its
    // alpha and by how many of 4 x 4 spots in the light px the slice covers, as shaftSlice() does in
    // js. a GPU's MAX can't fade towards what's there, so a part covered px goes on dimmer instead,
    // which is the same over black. u_plain is for the room's rects going into the stencil. past where
    // its ray's stopped (u_blocks, shaftBlocks()) there's none
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, `
      precision highp float;
      uniform sampler2D u_gobo; uniform sampler2D u_blocks; uniform float u_plain; uniform vec2 u_tex; uniform vec2 u_blocksSize;
      varying vec2 v_uv; varying vec3 v_tint; varying vec4 v_step; varying float v_along;
      void main() {
        if (u_plain > 0.5) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
        vec2 b = clamp(floor(v_uv / u_tex * u_blocksSize), vec2(0.0), u_blocksSize - 1.0);
        if (v_along > texture2D(u_blocks, (b + 0.5) / u_blocksSize).a + 0.5 / 255.0) discard;
        float inside = 0.0;
        for (int j = 0; j < 4; j++) {
          for (int i = 0; i < 4; i++) {
            vec2 o = (vec2(float(i), float(j)) + 0.5) / 4.0 - 0.5;
            vec2 p = v_uv + vec2(v_step.x * o.x + v_step.y * o.y, v_step.z * o.x + v_step.w * o.y);
            if (p.x >= 0.0 && p.y >= 0.0 && p.x < u_tex.x && p.y < u_tex.y) inside += 1.0;
          }
        }
        if (inside == 0.0) discard;
        vec4 t = texture2D(u_gobo, (clamp(floor(v_uv), vec2(0.0), u_tex - 1.0) + 0.5) / u_tex);
        if (t.a == 0.0) discard;
        gl_FragColor = vec4(v_tint * (1.0 - t.a + t.a * t.rgb) * t.a * inside / 16.0, 1.0);
      }`));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.gl = false;
    });
    const at = {
      pos: gl.getAttribLocation(program, 'a_pos'),
      uv: gl.getAttribLocation(program, 'a_uv'),
      tint: gl.getAttribLocation(program, 'a_tint'),
      size: gl.getUniformLocation(program, 'u_size'),
      plain: gl.getUniformLocation(program, 'u_plain'),
      gobo: gl.getUniformLocation(program, 'u_gobo'),
      tex: gl.getUniformLocation(program, 'u_tex'),
      step: gl.getAttribLocation(program, 'a_step'),
      along: gl.getAttribLocation(program, 'a_along'),
      blocks: gl.getUniformLocation(program, 'u_blocks'),
      blocksSize: gl.getUniformLocation(program, 'u_blocksSize'),
    };
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    const stride = ShaftGL.floatsEach * 4;
    gl.enableVertexAttribArray(at.pos);
    gl.vertexAttribPointer(at.pos, 2, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(at.uv);
    gl.vertexAttribPointer(at.uv, 2, gl.FLOAT, false, stride, 8);
    gl.enableVertexAttribArray(at.tint);
    gl.vertexAttribPointer(at.tint, 3, gl.FLOAT, false, stride, 16);
    gl.enableVertexAttribArray(at.step);
    gl.vertexAttribPointer(at.step, 4, gl.FLOAT, false, stride, 28);
    gl.enableVertexAttribArray(at.along);
    gl.vertexAttribPointer(at.along, 1, gl.FLOAT, false, stride, 44);
    gl.useProgram(program);
    gl.uniform1i(at.gobo, 0);
    gl.uniform1i(at.blocks, 1);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    const open = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, open);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.ALPHA, 1, 1, 0, gl.ALPHA, gl.UNSIGNED_BYTE, new Uint8Array([255]));
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.open = open;
    this.blocks = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.blocks);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.enable(gl.BLEND);
    gl.blendEquation(max);
    Object.assign(this, { gl, max, program, at, buffer });
    return gl;
  },

  // gobo g's texture, made the first time
  texture(g) {
    const gl = this.gl;
    let t = this.textures.get(g);
    if (t) return t;
    t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, g.canvas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.textures.set(g, t);
    return t;
  },

  // draws drawShafts()'s beams over frame f and gives back the canvas they're on, or null
  draw(beams, f) {
    const gl = this.start();
    if (!gl || gl.isContextLost()) return null;
    const { cols, rows, cell, ox, oy } = f;
    const canvas = gl.canvas;
    // it only grows, so a preview's smaller frame doesn't make it start again
    if (canvas.width < cols || canvas.height < rows) {
      canvas.width = Math.max(canvas.width, cols);
      canvas.height = Math.max(canvas.height, rows);
    }
    // every beam's room rects then slices, 6 corners each
    const each = this.floatsEach;
    const quads = beams.reduce((n, b) => n + (b.room?.length ?? 0) + b.slices.length, 0);
    if (this.floats.length < quads * 6 * each) this.floats = new Float32Array(quads * 6 * each * 2);
    const v = this.floats;
    let n = 0;
    const flat = [0, 0, 0, 0];
    const corner = (x, y, u, w, tint, step = flat, along = 0) => {
      v[n++] = x;
      v[n++] = y;
      v[n++] = u;
      v[n++] = w;
      v[n++] = tint[0] / 255;
      v[n++] = tint[1] / 255;
      v[n++] = tint[2] / 255;
      v[n++] = step[0];
      v[n++] = step[1];
      v[n++] = step[2];
      v[n++] = step[3];
      v[n++] = along;
    };
    const none = [0, 0, 0];
    const runs = beams.map((b) => {
      const start = n / each;
      for (const r of b.room ?? []) {
        const x0 = (r.x - ox) / cell;
        const y0 = (r.y - oy) / cell;
        const x1 = x0 + r.w / cell;
        const y1 = y0 + r.h / cell;
        corner(x0, y0, 0, 0, none);
        corner(x1, y0, 0, 0, none);
        corner(x1, y1, 0, 0, none);
        corner(x0, y0, 0, 0, none);
        corner(x1, y1, 0, 0, none);
        corner(x0, y1, 0, 0, none);
      }
      const roomEnd = n / each;
      const { w: gw, h: gh } = b.g;
      for (const { m, tint, s: along } of b.slices) {
        const s = sliceInFrame(m, f);
        if (!s) continue;
        // a px past each edge, for the smoothed edges
        const u0 = -s.gu;
        const u1 = gw + s.gu;
        const v0 = -s.gv;
        const v1 = gh + s.gv;
        const step = [s.d / s.det, -s.c / s.det, -s.b / s.det, s.a / s.det];
        const at = (u, w) => corner(s.a * u + s.c * w + s.e, s.b * u + s.d * w + s.h, u, w, tint, step, along);
        at(u0, v0);
        at(u1, v0);
        at(u1, v1);
        at(u0, v0);
        at(u1, v1);
        at(u0, v1);
      }
      return { b, start, roomEnd, end: n / each };
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, v.subarray(0, n), gl.DYNAMIC_DRAW);
    // the frame in the top left of the canvas (its y goes up)
    gl.viewport(0, canvas.height - rows, cols, rows);
    gl.uniform2f(this.at.size, cols, rows);
    gl.disable(gl.STENCIL_TEST);
    gl.colorMask(true, true, true, true);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0);
    for (const { b, start, roomEnd, end } of runs) {
      if (b.room) {
        // the room into the stencil, then only there
        gl.enable(gl.STENCIL_TEST);
        gl.clear(gl.STENCIL_BUFFER_BIT);
        gl.stencilFunc(gl.ALWAYS, 1, 0xff);
        gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
        gl.colorMask(false, false, false, false);
        gl.uniform1f(this.at.plain, 1);
        gl.drawArrays(gl.TRIANGLES, start, roomEnd - start);
        gl.colorMask(true, true, true, true);
        gl.stencilFunc(gl.EQUAL, 1, 0xff);
        gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
      } else gl.disable(gl.STENCIL_TEST);
      gl.uniform1f(this.at.plain, 0);
      gl.uniform2f(this.at.tex, b.g.w, b.g.h);
      gl.activeTexture(gl.TEXTURE1);
      if (b.blocks) {
        gl.bindTexture(gl.TEXTURE_2D, this.blocks);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.ALPHA, b.blocks.w, b.blocks.h, 0, gl.ALPHA, gl.UNSIGNED_BYTE, b.blocks.data);
        gl.uniform2f(this.at.blocksSize, b.blocks.w, b.blocks.h);
      } else {
        gl.bindTexture(gl.TEXTURE_2D, this.open);
        gl.uniform2f(this.at.blocksSize, 1, 1);
      }
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.texture(b.g));
      gl.drawArrays(gl.TRIANGLES, roomEnd, end - roomEnd);
    }
    return canvas;
  },
};

// lots of little drawImage()s done on the GPU in one go: standing things' shadows (layShadow(), a
// copy of a silhouette each, hundreds a frame, thousands with a crowd of npcs) and their light
// sampled at their feet (sample()). each call cost more than its drawing, and they were most of what
// shadows cost. recorder() gives a stand in for a 2D context that those draw into as they always have:
// it keeps each drawImage() as a quad (its source canvas, transform, alpha and clip), and render()
// draws them all onto its own canvas, which a 2D canvas then reads (cutShadows(), drawThings()). each
// px is worked out the way Chrome's 2D canvas draws a picture, found by trying it: turned or skewed,
// the picture's sampled smoothly at the px's middle, kept inside the part asked for, times how much of
// the px the quad covers (its edges faded over a px); straight, its box's edges are rounded to whole px
// and it's sampled as it is. null without WebGL, and they go on the 2D canvas as before
function quadGL() {
  return {
    // the context (false once it's failed), program, attribute and uniform places, buffer, the floats
    // going into it, a texture per source canvas and what it was last sent for (stamp)
    gl: null,
    program: null,
    at: null,
    buffer: null,
    floats: new Float32Array(16384),
    textures: new Map(),
    sent: new Map(),
    stamp: 0,
    // floats a quad (one instance of the 6 corners in corners): its box (4, canvas px), the inverse
    // transform (9: a picture in perspective, a shadow from a lamp, has a third row, 0 0 1 otherwise),
    // the source rect (4), alpha (negative for a straight one), clip (4), sweep (2, drawProjected()).
    // written once a quad rather than once a corner, which was most of what a frame's thousands cost
    floatsEach: 24,
    quads: [],
    size: { w: 0, h: 0 },

    start() {
      if (this.gl !== null) return this.gl;
      this.gl = false;
      const canvas = document.createElement('canvas');
      const options = { alpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true, premultipliedAlpha: true };
      const gl = canvas.getContext('webgl2', options) ?? canvas.getContext('webgl', options);
      if (!gl) return false;
      // instances: WebGL 2 has them, WebGL 1 nearly always through this
      const ext = gl.drawArraysInstanced ? null : gl.getExtension('ANGLE_instanced_arrays');
      if (!gl.drawArraysInstanced && !ext) return false;
      const divisor = (i, n) => (ext ? ext.vertexAttribDivisorANGLE(i, n) : gl.vertexAttribDivisor(i, n));
      const shader = (type, source) => {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, source);
        gl.compileShader(sh);
        return sh;
      };
      const program = gl.createProgram();
      // a corner picks its box's edges (not mixed between them, which could land a hair off)
      gl.attachShader(program, shader(gl.VERTEX_SHADER, `
        attribute vec2 a_corner; attribute vec4 a_box; attribute vec3 a_inv0; attribute vec3 a_inv1; attribute vec3 a_inv2; attribute vec4 a_src; attribute float a_alpha; attribute vec4 a_clip; attribute vec2 a_sweep;
        uniform vec2 u_size;
        varying vec3 v_inv0; varying vec3 v_inv1; varying vec3 v_inv2; varying vec4 v_src; varying float v_alpha; varying vec4 v_clip; varying vec2 v_sweep;
        void main() {
          v_inv0 = a_inv0; v_inv1 = a_inv1; v_inv2 = a_inv2; v_src = a_src; v_alpha = a_alpha; v_clip = a_clip; v_sweep = a_sweep;
          vec2 pos = vec2(a_corner.x > 0.5 ? a_box.z : a_box.x, a_corner.y > 0.5 ? a_box.w : a_box.y);
          gl_Position = vec4(pos.x / u_size.x * 2.0 - 1.0, 1.0 - pos.y / u_size.y * 2.0, 0.0, 1.0);
        }`));
      // p: the px's middle in canvas px (gl_FragCoord counts up from the bottom). (x, y) where it is in
      // the source rect (0 to its w and h, before the transform), over q in perspective. its distance
      // to each edge in canvas px, over a px either side, is how much it covers
      // a swept one (v_sweep: the way it's swept, canvas px at its own size) is every copy of it moved
      // up to that way times how much bigger it's drawn there (1 / q), as a solid's depth is (layShadow())
      gl.attachShader(program, shader(gl.FRAGMENT_SHADER, `
        precision highp float;
        uniform sampler2D u_src; uniform vec2 u_tex; uniform float u_height;
        varying vec3 v_inv0; varying vec3 v_inv1; varying vec3 v_inv2; varying vec4 v_src; varying float v_alpha; varying vec4 v_clip; varying vec2 v_sweep;
        // (lo, hi) kept to where a + b v is within min to max
        vec2 within(vec2 r, float a, float b, float lo, float hi) {
          if (abs(b) < 1e-9) return a >= lo && a <= hi ? r : vec2(1.0, 0.0);
          float v0 = (lo - a) / b;
          float v1 = (hi - a) / b;
          return vec2(max(r.x, min(v0, v1)), min(r.y, max(v0, v1)));
        }
        // the most of the picture any copy puts at p. the transform the other way (f) is the inverse's
        // inverse; a copy s of the way along puts the picture's (x, y) at (f01 (x, y, 1) + s way) / w,
        // w = f2 (x, y, 1). for p that's two straight lines in x, s and y, so the px of the picture that
        // land on p lie on a line through it: kept to the picture and 0 <= s <= 1, it's stepped along
        // half a px of the picture at a time. stepping along the canvas instead, lit side on (the
        // picture squashed flat) a step crossed several of its px, and stepped over they left stripes
        vec4 swept(vec2 p) {
          vec3 c0 = cross(v_inv1, v_inv2);
          vec3 c1 = cross(v_inv2, v_inv0);
          vec3 c2 = cross(v_inv0, v_inv1);
          float det = dot(v_inv0, c0);
          if (abs(det) < 1e-12) return vec4(0.0);
          vec3 f0 = vec3(c0.x, c1.x, c2.x) / det;
          vec3 f1 = vec3(c0.y, c1.y, c2.y) / det;
          vec3 f2 = vec3(c0.z, c1.z, c2.z) / det;
          float a11 = f0.x - p.x * f2.x;
          float a21 = f1.x - p.y * f2.x;
          float d = a11 * v_sweep.y - v_sweep.x * a21;
          if (abs(d) < 1e-9) return vec4(0.0);
          vec2 b1 = vec2(p.x * f2.z - f0.z, p.x * f2.y - f0.y);
          vec2 b2 = vec2(p.y * f2.z - f1.z, p.y * f2.y - f1.y);
          // x = X.x + X.y y, s = S.x + S.y y, w = W.x + W.y y
          vec2 X = (v_sweep.y * b1 - v_sweep.x * b2) / d;
          vec2 S = (a11 * b2 - a21 * b1) / d;
          vec2 W = vec2(f2.x * X.x + f2.z, f2.x * X.y + f2.y);
          vec2 r = vec2(0.0, v_src.w);
          r = within(r, X.x, X.y, 0.0, v_src.z);
          r = within(r, S.x, S.y, 0.0, 1.0);
          r = within(r, W.x, W.y, 1e-6, 1e9);
          if (r.x > r.y) return vec4(0.0);
          float steps = min(256.0, ceil(2.0 * (r.y - r.x) * max(1.0, abs(X.y))));
          vec4 c = vec4(0.0);
          for (int i = 0; i <= 256; i++) {
            if (float(i) > steps) break;
            float y = mix(r.x, r.y, steps > 0.0 ? float(i) / steps : 0.0);
            vec2 uv = clamp(v_src.xy + vec2(X.x + X.y * y, y), v_src.xy + 0.5, v_src.xy + max(vec2(0.5), v_src.zw - 0.5));
            c = max(c, texture2D(u_src, uv / u_tex));
          }
          return c;
        }
        void main() {
          vec2 p = vec2(gl_FragCoord.x, u_height - gl_FragCoord.y);
          if (p.x < v_clip.x || p.y < v_clip.y || p.x >= v_clip.z || p.y >= v_clip.w) discard;
          vec4 c = vec4(0.0);
          float q = dot(v_inv2, vec3(p, 1.0));
          if (q > 0.0) {
            float x = dot(v_inv0, vec3(p, 1.0)) / q;
            float y = dot(v_inv1, vec3(p, 1.0)) / q;
            vec2 uv = vec2(v_src.x + x, v_src.y + y);
            float cover = 1.0;
            // straight ones are cut to their rounded box (the clip) and sampled as they are
            if (v_alpha > 0.0) {
              float lx = length((v_inv0.xy - x * v_inv2.xy) / q);
              float ly = length((v_inv1.xy - y * v_inv2.xy) / q);
              cover = clamp(x / lx + 0.5, 0.0, 1.0) * clamp((v_src.z - x) / lx + 0.5, 0.0, 1.0)
                * clamp(y / ly + 0.5, 0.0, 1.0) * clamp((v_src.w - y) / ly + 0.5, 0.0, 1.0);
              uv = clamp(uv, v_src.xy + 0.5, v_src.xy + max(vec2(0.5), v_src.zw - 0.5));
            }
            if (cover > 0.0) c = texture2D(u_src, uv / u_tex) * cover;
          }
          if (v_sweep != vec2(0.0)) c = max(c, swept(p));
          if (c.a <= 0.0) discard;
          gl_FragColor = c * abs(v_alpha);
        }`));
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
      canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        this.gl = false;
      });
      const at = {};
      for (const n of ['corner', 'box', 'inv0', 'inv1', 'inv2', 'src', 'alpha', 'clip', 'sweep']) at[n] = gl.getAttribLocation(program, 'a_' + n);
      for (const u of ['size', 'src', 'tex', 'height']) at['u_' + u] = gl.getUniformLocation(program, 'u_' + u);
      // two triangles, corners in the order they always were: top left, top right, bottom right, top
      // left, bottom right, bottom left
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(at.corner);
      gl.vertexAttribPointer(at.corner, 2, gl.FLOAT, false, 0, 0);
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      // the rest a quad each, pointed at each run's first in render()
      this.fields = [['box', 4], ['inv0', 3], ['inv1', 3], ['inv2', 3], ['src', 4], ['alpha', 1], ['clip', 4], ['sweep', 2]];
      for (const [n] of this.fields) {
        gl.enableVertexAttribArray(at[n]);
        divisor(at[n], 1);
      }
      this.instances = (n) => (ext ? ext.drawArraysInstancedANGLE(gl.TRIANGLES, 0, 6, n) : gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, n));
      gl.useProgram(program);
      gl.uniform1i(at.u_src, 0);
      gl.enable(gl.BLEND);
      // 'lighter': added, already premultiplied
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      Object.assign(this, { gl, program, at, buffer });
      return gl;
    },

    // a stand in for a w x h canvas's 2D context, or null without WebGL. stamp: sources are sent to
    // the GPU once for each stamp (a number that changes when they might have)
    recorder(w, h, stamp) {
      const gl = this.start();
      if (!gl || gl.isContextLost()) return null;
      this.stamp = stamp;
      this.quads = [];
      this.size = { w, h };
      const self = this;
      const stack = [];
      // what a 2D context keeps that the draws use, as plain numbers: DOMMatrix objects made on every
      // call cost more than the drawing did
      let a = 1, b = 0, c = 0, d = 1, e = 0, f = 0;
      let clip = null;
      let path = null;
      const ctx = {
        globalAlpha: 1,
        globalCompositeOperation: 'source-over',
        imageSmoothingEnabled: true,
        getTransform: () => ({ a, b, c, d, e, f }),
        setTransform: (na, nb, nc, nd, ne, nf) => {
          if (typeof na === 'object') ({ a, b, c, d, e, f } = na);
          else [a, b, c, d, e, f] = [na, nb, nc, nd, ne, nf];
        },
        transform: (na, nb, nc, nd, ne, nf) => {
          [a, b, c, d, e, f] = [a * na + c * nb, b * na + d * nb, a * nc + c * nd, b * nc + d * nd, a * ne + c * nf + e, b * ne + d * nf + f];
        },
        save: () => stack.push([a, b, c, d, e, f, clip, ctx.globalAlpha, ctx.globalCompositeOperation]),
        restore: () => {
          const st = stack.pop();
          if (st) [a, b, c, d, e, f, clip, ctx.globalAlpha, ctx.globalCompositeOperation] = st;
        },
        beginPath: () => {
          path = null;
        },
        // only a rect with no turn, which is all the slots are
        rect: (x, y, rw, rh) => {
          const x0 = a * x + c * y + e;
          const y0 = b * x + d * y + f;
          path = { x0, y0, x1: x0 + rw * a, y1: y0 + rh * d };
        },
        clip: () => {
          if (!path) return;
          clip = clip ? { x0: Math.max(clip.x0, path.x0), y0: Math.max(clip.y0, path.y0), x1: Math.min(clip.x1, path.x1), y1: Math.min(clip.y1, path.y1) } : path;
        },
        clearRect: () => {},
        // only 'lighter', which is all these are
        drawImage: (img, sx, sy, sw, sh, dx, dy) => {
          self.quads.push({ img, a, b, c, d, e, f, sx, sy, sw, sh, dx, dy, alpha: ctx.globalAlpha, clip });
        },
        // drawImage() with the picture in perspective: px (u, v) of where it'd go (dx, dy and on, w by
        // h as it is) goes to (x, y) / w for [x, y, w] = m (9, by rows) times [u, v, 1], through the
        // transform. a 2D context can't, so only this has it. sweep ({ x, y }, optional) draws it as every
        // copy with m's [x, y] moved up to that far (a solid's depth, layShadow()) in one go
        drawProjected: (img, sx, sy, sw, sh, dx, dy, m, sweep) => {
          const p = [a * m[0] + c * m[3] + e * m[6], a * m[1] + c * m[4] + e * m[7], a * m[2] + c * m[5] + e * m[8], b * m[0] + d * m[3] + f * m[6], b * m[1] + d * m[4] + f * m[7], b * m[2] + d * m[5] + f * m[8], m[6], m[7], m[8]];
          const way = sweep && { x: a * sweep.x + c * sweep.y, y: b * sweep.x + d * sweep.y };
          self.quads.push({ img, p, sx, sy, sw, sh, dx, dy, alpha: ctx.globalAlpha, clip, sweep: way });
        },
      };
      return { canvas: gl.canvas, ctx };
    },

    // the quads recorded since the last render() onto the canvas (its top left w x h), cleared first
    // unless keep. gives back the canvas
    render(keep = false) {
      const gl = this.gl;
      const { w, h } = this.size;
      const canvas = gl.canvas;
      if (canvas.width < w || canvas.height < h) {
        canvas.width = Math.max(canvas.width, w);
        canvas.height = Math.max(canvas.height, h);
        keep = false;
      }
      gl.viewport(0, canvas.height - h, w, h);
      if (!keep) {
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
      const quads = this.quads;
      this.quads = [];
      if (quads.length === 0) return canvas;
      const each = this.floatsEach;
      const need = quads.length * each;
      if (this.floats.length < need) this.floats = new Float32Array(need * 2);
      const v = this.floats;
      let n = 0;
      // runs of quads from the same source, each { img, from, to } in quads
      const runs = [];
      for (const q of quads) {
        // the transform as 3 rows of 3 (affine ones' last 0 0 1)
        const m = q.p ?? [q.a, q.c, q.e, q.b, q.d, q.f, 0, 0, 1];
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        let behind = false;
        // swept, its far copy's corners count too
        const way = q.sweep;
        for (let k = 0; k < 4; k++) {
          const u = q.dx + (k & 1 ? q.sw : 0);
          const t = q.dy + (k & 2 ? q.sh : 0);
          const z = m[6] * u + m[7] * t + m[8];
          if (z <= 0) behind = true;
          const x = (m[0] * u + m[1] * t + m[2]) / z;
          const y = (m[3] * u + m[4] * t + m[5]) / z;
          for (let s = 0; s <= (way ? 1 : 0); s++) {
            const sx = s ? x + way.x / z : x;
            const sy = s ? y + way.y / z : y;
            if (sx < x0) x0 = sx;
            if (sx > x1) x1 = sx;
            if (sy < y0) y0 = sy;
            if (sy > y1) y1 = sy;
          }
        }
        let c = q.clip ?? { x0: 0, y0: 0, x1: w, y1: h };
        // drawn neither turned nor skewed and at least a px each way, Chrome rounds its box's edges
        // to whole px rather than smoothing them, and samples the picture without keeping inside the
        // part asked for
        if (behind) continue;
        const straight = !q.p && ((Math.abs(q.b) < 1e-9 && Math.abs(q.c) < 1e-9) || (Math.abs(q.a) < 1e-9 && Math.abs(q.d) < 1e-9));
        const hard = straight && x1 - x0 >= 1 && y1 - y0 >= 1;
        if (hard) {
          const r = (z) => Math.floor(z + 0.5);
          c = { x0: Math.max(c.x0, r(x0)), y0: Math.max(c.y0, r(y0)), x1: Math.min(c.x1, r(x1)), y1: Math.min(c.y1, r(y1)) };
        }
        x0 = Math.max(Math.floor(x0) - 1, c.x0, 0);
        y0 = Math.max(Math.floor(y0) - 1, c.y0, 0);
        x1 = Math.min(Math.ceil(x1) + 1, c.x1, w);
        y1 = Math.min(Math.ceil(y1) + 1, c.y1, h);
        if (x1 <= x0 || y1 <= y0) continue;
        // its inverse, by rows. an affine one's worked out as it always was, so it draws the same
        let inv;
        if (!q.p) {
          const det = q.a * q.d - q.b * q.c;
          if (Math.abs(det) < 1e-12) continue;
          inv = [q.d / det, -q.c / det, (q.c * q.f - q.d * q.e) / det, -q.b / det, q.a / det, (q.b * q.e - q.a * q.f) / det, 0, 0, 1];
        } else {
          const [p0, p1, p2, p3, p4, p5, p6, p7, p8] = m;
          const c0 = p4 * p8 - p5 * p7;
          const c1 = p5 * p6 - p3 * p8;
          const c2 = p3 * p7 - p4 * p6;
          const det = p0 * c0 + p1 * c1 + p2 * c2;
          if (Math.abs(det) < 1e-12) continue;
          inv = [c0 / det, (p2 * p7 - p1 * p8) / det, (p1 * p5 - p2 * p4) / det, c1 / det, (p0 * p8 - p2 * p6) / det, (p2 * p3 - p0 * p5) / det, c2 / det, (p1 * p6 - p0 * p7) / det, (p0 * p4 - p1 * p3) / det];
        }
        const alpha = hard ? -Math.max(q.alpha, 1e-6) : q.alpha;
        if (runs.length === 0 || runs[runs.length - 1].img !== q.img) runs.push({ img: q.img, from: n / each, to: n / each });
        v[n++] = x0;
        v[n++] = y0;
        v[n++] = x1;
        v[n++] = y1;
        // (x, y) of the source rect is a row over the last, less dx, dy (times the last, the same)
        v[n++] = inv[0] - q.dx * inv[6];
        v[n++] = inv[1] - q.dx * inv[7];
        v[n++] = inv[2] - q.dx * inv[8];
        v[n++] = inv[3] - q.dy * inv[6];
        v[n++] = inv[4] - q.dy * inv[7];
        v[n++] = inv[5] - q.dy * inv[8];
        v[n++] = inv[6];
        v[n++] = inv[7];
        v[n++] = inv[8];
        v[n++] = q.sx;
        v[n++] = q.sy;
        v[n++] = q.sw;
        v[n++] = q.sh;
        v[n++] = alpha;
        v[n++] = c.x0;
        v[n++] = c.y0;
        v[n++] = c.x1;
        v[n++] = c.y1;
        v[n++] = way ? way.x : 0;
        v[n++] = way ? way.y : 0;
        runs[runs.length - 1].to = n / each;
      }
      if (n === 0) return canvas;
      gl.useProgram(this.program);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, v.subarray(0, n), gl.DYNAMIC_DRAW);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform2f(this.at.u_size, w, h);
      gl.uniform1f(this.at.u_height, canvas.height);
      const stride = each * 4;
      for (const run of runs) {
        gl.bindTexture(gl.TEXTURE_2D, this.texture(run.img));
        gl.uniform2f(this.at.u_tex, run.img.width, run.img.height);
        let offset = run.from * stride;
        for (const [name, size] of this.fields) {
          gl.vertexAttribPointer(this.at[name], size, gl.FLOAT, false, stride, offset);
          offset += size * 4;
        }
        this.instances(run.to - run.from);
      }
      return canvas;
    },

    // source canvas img's texture, sent to the GPU if it hasn't been for this stamp
    texture(img) {
      const gl = this.gl;
      let t = this.textures.get(img);
      if (!t) {
        // canvases come and go (the atlas grows), so past a few the old ones go
        if (this.textures.size > 32) {
          for (const old of this.textures.values()) gl.deleteTexture(old);
          this.textures.clear();
          this.sent.clear();
        }
        t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        this.textures.set(img, t);
      }
      gl.bindTexture(gl.TEXTURE_2D, t);
      if (this.sent.get(img) !== this.stamp) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        this.sent.set(img, this.stamp);
      }
      return t;
    },
  };
}

// standing things' shadows on their masks (Lighting.shadowsInto()), and their light at their feet on
// the strips (Lighting.sample())
const ShadowGL = quadGL();
const StripGL = quadGL();

// slice m (goboAt()) in frame f's light px: x = a u + c v + e and y = b u + d v + h for gobo px u, v,
// and how many gobo px one light px is across each of its edges (gu, gv, for going a light px past
// them), or null if it's flat
function sliceInFrame(m, f) {
  const { cell } = f;
  const a = m[0] / cell;
  const b = m[1] / cell;
  const c = m[2] / cell;
  const d = m[3] / cell;
  const det = a * d - b * c;
  if (Math.abs(det) < 1e-9) return null;
  return { a, b, c, d, e: (m[4] - f.ox) / cell, h: (m[5] - f.oy) / cell, det, gu: Math.hypot(c, d) / Math.abs(det), gv: Math.hypot(a, b) / Math.abs(det) };
}

// one slice of a beam onto image (ImageData over frame f, a light px each, its alpha all 255), the
// same as a canvas drawing gobo g there through m (goboAt()) in colour tint ([r, g, b] 0 to 255) with
// 'lighten' and no smoothing: the gobo px under each light px's middle times tint (as tinted() makes
// it), taking the brighter of that and what's there as much as the slice covers the px (4 x 4 spots
// in it, like a canvas smooths edges, so a slice squashed thinner than a quarter px can miss them
// all) and the gobo px's alpha. mask (light px of the frame, 1 to light) keeps it in a room, or null.
// ShaftGL's shader does the same. blocks (shaftBlocks()) leaves out the part of each ray past where it's
// stopped, along (0 to 1) being how far this slice is
function shaftSlice(image, mask, m, g, tint, f, box, blocks = null, along = 0) {
  const s = sliceInFrame(m, f);
  if (!s) return;
  const { a, b, c, d, e, h, det } = s;
  const gw = g.w;
  const gh = g.h;
  const xs = [0, gw].flatMap((u) => [0, gh].map((v) => a * u + c * v + e));
  const ys = [0, gw].flatMap((u) => [0, gh].map((v) => b * u + d * v + h));
  const x0 = Math.max(box.x0, Math.floor(Math.min(...xs)));
  const x1 = Math.min(box.x1, Math.ceil(Math.max(...xs)));
  const y0 = Math.max(box.y0, Math.floor(Math.min(...ys)));
  const y1 = Math.min(box.y1, Math.ceil(Math.max(...ys)));
  const px = g.pixels();
  const out = image.data;
  const width = image.width;
  // gobo px per light px across and down
  const ux = d / det;
  const uy = -c / det;
  const vx = -b / det;
  const vy = a / det;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const cx = x + 0.5 - e;
      const cy = y + 0.5 - h;
      const u = ux * cx + uy * cy;
      const v = vx * cx + vy * cy;
      let inside = 0;
      for (let j = 0; j < 4; j++) {
        for (let i = 0; i < 4; i++) {
          const su = u + ux * ((i + 0.5) / 4 - 0.5) + uy * ((j + 0.5) / 4 - 0.5);
          const sv = v + vx * ((i + 0.5) / 4 - 0.5) + vy * ((j + 0.5) / 4 - 0.5);
          if (su >= 0 && sv >= 0 && su < gw && sv < gh) inside++;
        }
      }
      if (inside === 0) continue;
      const k = y * width + x;
      if (mask && !mask[k]) continue;
      if (blocks && along > blocks.at(u, v)) continue;
      const gi =(Math.min(gh - 1, Math.max(0, Math.floor(v))) * gw + Math.min(gw - 1, Math.max(0, Math.floor(u)))) * 4;
      const ga = px[gi + 3] / 255;
      if (ga === 0) continue;
      const o = k * 4;
      const al = (ga * inside) / 16;
      for (let n = 0; n < 3; n++) {
        const src = tint[n] * (1 - ga + (ga * px[gi + n]) / 255);
        const dst = out[o + n];
        if (src > dst) out[o + n] = dst + al * (src - dst);
      }
    }
  }
}

// how far (0 to 1) each ray of beam l (gobo g, at(s) its slice s of the way, goboAt()) gets before a
// standing thing in things stops it, so a throne in front of a window or someone walking through a
// spotlight leaves the dusty beam past them dark, as its floor is. each thing is a box: its picture's
// width, its base's depth (or LIGHTING.thickness) and its height above that. null when none is in its
// way, or { w, h, data (Uint8Array, 255 for never stopped), at(u, v) (gobo px, 0 to 1) }, over the
// gobo at most LIGHTING.shaftBlocks px a side. kept from frame to frame while nothing in it moves
// shortcut: boxes, not silhouettes (a ray past a squimble's ear stops too), and walls (low ones)
// don't stop them
function shaftBlocks(l, g, at, things) {
  const m0 = at(0);
  const m1 = at(1);
  const point = (m, u, v) => [m[0] * u + m[2] * v + m[4], m[1] * u + m[3] * v + m[5]];
  // where a ray leaves from, on the ground and up: the glass (its height down the gobo) or the lens
  const from = (u, v) => {
    const z = l.pool ? l.z : l.z - ((l.z - l.window.sill) * v) / g.h;
    const [x, y] = point(m0, u, v);
    return [x, y + z, z];
  };
  // only things in its way: a ray's only as low as something h tall the last h / (its height) of the
  // way, so near where it lands (the corners' floor ends), that part of the longest way a ray goes
  const corners = [[0, 0], [g.w, 0], [0, g.h], [g.w, g.h]];
  const starts = corners.map(([u, v]) => from(u, v));
  const lands = corners.map(([u, v]) => point(m1, u, v));
  const x0 = Math.min(...lands.map((p) => p[0]));
  const x1 = Math.max(...lands.map((p) => p[0]));
  const y0 = Math.min(...lands.map((p) => p[1]));
  const y1 = Math.max(...lands.map((p) => p[1]));
  const lowest = Math.max(1, Math.min(...starts.map((p) => p[2])));
  const longest = Math.max(...starts.map((p, k) => Math.hypot(lands[k][0] - p[0], lands[k][1] - p[1])));
  // each box's x0, x1, y0, y1 (its back and feet), height, in a row
  const boxes = [];
  for (const t of things) {
    if (t.owner === l.owner || (t.shadow !== 'sprite' && !t.blocks)) continue;
    const half = t.width / 2;
    const back = t.foot.y - Math.max(t.depth || 0, LIGHTING.thickness);
    const up = t.height - (t.top || 0);
    const near = Math.min(1, up / lowest) * longest;
    if (up > 0 && t.foot.x + half > x0 - near && t.foot.x - half < x1 + near && t.foot.y > y0 - near && back < y1 + near) boxes.push(t.foot.x - half, t.foot.x + half, back, t.foot.y, up);
  }
  if (!boxes.length) return null;
  // the same as last frame (nothing moved in it, nor the light more than a light px, as the sun through
  // a window creeps round): last frame's
  const key = `${l.x},${l.y},${l.kind.name}`;
  const same = m0.concat(m1).map((v) => Math.round(v / LIGHTING.cell)).concat(boxes).join();
  const kept = SHAFT_BLOCKS.get(key);
  if (kept?.same === same) return kept.blocks;
  const n = boxes.length;
  const side = Math.max(8, Math.min(LIGHTING.shaftBlocks, Math.round(Math.sqrt(LIGHTING.shaftTests / (n / 5)))));
  const w = Math.min(g.w, side);
  const h = Math.min(g.h, side);
  const data = new Uint8Array(w * h).fill(255);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const u = ((i + 0.5) * g.w) / w;
      const v = ((j + 0.5) * g.h) / h;
      // where it leaves from (on the ground, and up) and lands, as from() and point() say
      const oz = l.pool ? l.z : l.z - ((l.z - l.window.sill) * v) / g.h;
      const ox = m0[0] * u + m0[2] * v + m0[4];
      const oy = m0[1] * u + m0[3] * v + m0[5] + oz;
      const px = m1[0] * u + m1[2] * v + m1[4];
      const py = m1[1] * u + m1[3] * v + m1[5];
      // a ray s of the way is at o + s (p - o) on the ground, oz (1 - s) up: where it's inside each box
      const dx = px - ox;
      const dy = py - oy;
      let first = 1;
      for (let k = 0; k < n; k += 5) {
        let enter = Math.max(0, 1 - boxes[k + 4] / oz);
        let leave = 1;
        if (Math.abs(dx) < 1e-9) {
          if (ox < boxes[k] || ox > boxes[k + 1]) continue;
        } else {
          const p = (boxes[k] - ox) / dx;
          const q = (boxes[k + 1] - ox) / dx;
          enter = Math.max(enter, Math.min(p, q));
          leave = Math.min(leave, Math.max(p, q));
        }
        if (Math.abs(dy) < 1e-9) {
          if (oy < boxes[k + 2] || oy > boxes[k + 3]) continue;
        } else {
          const p = (boxes[k + 2] - oy) / dy;
          const q = (boxes[k + 3] - oy) / dy;
          enter = Math.max(enter, Math.min(p, q));
          leave = Math.min(leave, Math.max(p, q));
        }
        if (enter < leave && enter < first) first = enter;
      }
      data[j * w + i] = Math.round(first * 255);
    }
  }
  const blocks = { w, h, data, at: (u, v) => data[Math.min(h - 1, Math.max(0, Math.floor((v * h) / g.h))) * w + Math.min(w - 1, Math.max(0, Math.floor((u * w) / g.w)))] / 255 };
  if (SHAFT_BLOCKS.size > 64) SHAFT_BLOCKS.clear();
  SHAFT_BLOCKS.set(key, { same, blocks });
  return blocks;
}

// shaftBlocks()'s last for each beam, by where its light is and its kind
const SHAFT_BLOCKS = new Map();

// where the sun, moon or lightning through window l lands, or null if it can't get in:
// { W (along the wall), D (the way it goes along the ground), k (px along the ground per px of
// height), sill, elevation }
function windowPatch(l) {
  if (!l.sun) return null;
  const o = Lighting.outside;
  const D = { x: -o.toward.x, y: -o.toward.y };
  if (D.x * Math.cos(l.aim) + D.y * Math.sin(l.aim) < LIGHTING.windowGrazing) return null;
  const k = Math.min(1 / Math.tan(radians(o.elevation)), LIGHTING.longestShadow / Math.max(1, l.z));
  return { W: { x: Math.cos(l.angle), y: Math.sin(l.angle) }, D, k, sill: l.window.sill, elevation: o.elevation };
}

// gives each of rects ({ w, h }) a slot ({ sx, sy }) on a canvas LIGHTING.ownSlots px square (bigger
// for a bigger one), gap px apart, packed in rows biggest first, and runs run(batch) for each canvasful.
// each starts on a multiple of 8 px, so a gradient's dithering (in 8 px tiles of the canvas) lands on
// its light the same wherever its slot is
function packSlots(rects, gap, run) {
  const biggest = Math.max(0, ...rects.map((r) => Math.max(r.w, r.h))) + gap * 2;
  const W = Math.max(LIGHTING.ownSlots, biggest);
  const H = Math.max(LIGHTING.ownSlots, biggest);
  const on8 = (v) => Math.ceil(v / 8) * 8;
  let batch = [];
  let x = 0;
  let y = 0;
  let rowH = 0;
  for (const r of [...rects].sort((p, q) => q.h - p.h)) {
    if (x + r.w + gap > W) {
      x = 0;
      y = on8(y + rowH + gap);
      rowH = 0;
    }
    if (y + r.h + gap > H) {
      run(batch);
      batch = [];
      x = y = 0;
      rowH = 0;
    }
    Object.assign(r, { sx: x, sy: y });
    batch.push(r);
    x = on8(x + r.w + gap);
    rowH = Math.max(rowH, r.h);
  }
  if (batch.length) run(batch);
}

// ---------- the light map ----------

// which parts of the glow and glowing paint canvases (build()) have had anything drawn on them yet this
// frame, in squares of size world px. taking things out of them (cutOut(), drawThings()) skips where
// there's nothing yet, which is most places: hundreds of arrows each cut out of an empty canvas was
// most of what they cost. marks are boxes round what's drawn, a bit bigger, never smaller
const GlowMarks = {
  size: 32,
  ox: 0,
  oy: 0,
  cols: 0,
  rows: 0,
  glow: new Uint8Array(0),
  emit: new Uint8Array(0),

  // a frame's: world px x, y to x + w, y + h, all empty
  start(x, y, w, h) {
    this.ox = x;
    this.oy = y;
    this.cols = Math.ceil(w / this.size) + 1;
    this.rows = Math.ceil(h / this.size) + 1;
    const n = this.cols * this.rows;
    if (this.glow.length < n) {
      this.glow = new Uint8Array(n);
      this.emit = new Uint8Array(n);
    } else {
      this.glow.fill(0, 0, n);
      this.emit.fill(0, 0, n);
    }
  },

  // calls fn(index) for every square under the world box, or none if it's off the canvases
  each(x, y, w, h, fn) {
    const c0 = Math.max(0, Math.floor((x - this.ox) / this.size));
    const r0 = Math.max(0, Math.floor((y - this.oy) / this.size));
    const c1 = Math.min(this.cols - 1, Math.floor((x + w - this.ox) / this.size));
    const r1 = Math.min(this.rows - 1, Math.floor((y + h - this.oy) / this.size));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) if (fn(r * this.cols + c)) return true;
    }
    return false;
  },

  // which: 'glow' or 'emit'
  mark(which, x, y, w, h) {
    const grid = this[which];
    this.each(x, y, w, h, (i) => {
      grid[i] = 1;
    });
  },

  any(which, x, y, w, h) {
    const grid = this[which];
    return this.each(x, y, w, h, (i) => grid[i] === 1);
  },

  // a light's halo (drawHalo()), and its window's view (drawWindowView()), with room to spare
  markHalo(l, cell) {
    const r = l.glowSize + l.length / 2 + 2 * cell;
    this.mark('glow', l.x - r, l.y - l.z - r, r * 2, r * 2);
  },
  markView(l, cell) {
    if (l.window) this.mark('emit', l.x - l.length / 2 - 2 * cell, l.y - l.z - 2 * cell, l.length + 4 * cell, l.z + 4 * cell);
  },
};

const Lighting = {
  // seconds of game time, for flickers, spinning and worlds' clocks (paused with the game)
  time: 0,
  // how dark the sky is now, 0 (day) to 1 (night or underground), for lights that are only on at night
  darkness: 0,
  // the light map is stored divided by this, to leave room for lights adding up (LIGHTING.headroom).
  // 1 in browsers that can't filter a canvas, which then just go white where lights overlap
  headroom: 1,
  // plain canvases (lightCanvas()): the light map and the rolled off one, the glow, the glowing paint,
  // the sun, one light, a shadow mask, the strips each thing's light is sampled into, a thing on its
  // own, a strip averaged, and the silhouettes shrunk a little (core)
  canvases: null,
  // the silhouettes and glowing paint of this frame's things (p5 graphics, drawingInto())
  atlas: null,
  glowAtlas: null,
  // what this frame drew, for dev mode's info panel
  stats: { lights: 0, shadowed: 0, things: 0, ms: 0 },
  // true shows just the light map (Shift + J in dev mode), the easiest way to see what it's doing
  onlyLight: false,
  // set if something went wrong, which turns it off until the page reloads rather than break the game
  broken: false,
  // the sky outside, whatever Sky % is, for windows (windowFrom()): { sky, sun (or null), toward (the
  // way along the ground to it), elevation }, lightning added in. made each frame by build()
  outside: { sky: [0.48, 0.52, 0.6], sun: null, toward: { x: 0, y: -1 }, elevation: 60 },
  // goes up every time StripGL's sources might have changed (flushSamples())
  sampleStamp: 0,
  // where each spotlight that follows is pointed now, by its random, { x, y, t }
  aims: new Map(),
  // which way each turning object's first light pointed when it was last lit (objectTurn())
  turned: new WeakMap(),
  // this frame's windows' rooms (windowRoom()) by the tile just inside them, and the map and world box
  // they're worked out on, with its openTiles() once one's wanted
  rooms: new Map(),
  roomsOn: null,
  // the beams in the air worked out in js (drawShafts()): { image, box, mask }, the light px, the part
  // lit last frame and a room mask
  shaftPixels: null,

  // window l's room this frame (windowRoom()), or null if it's not a window or hasn't got one
  roomOf(l) {
    if (!l.window || !this.roomsOn) return null;
    const key = `${Math.floor((l.x + (Math.cos(l.aim) * TILE) / 2) / TILE)},${Math.floor((l.y + (Math.sin(l.aim) * TILE) / 2) / TILE)}`;
    if (!this.rooms.has(key)) {
      const on = this.roomsOn;
      on.tiles ??= openTiles(on.map, on.area);
      this.rooms.set(key, windowRoom(on.tiles, l));
    }
    return this.rooms.get(key);
  },

  // clips ctx (in world positions) to window l's room, if l's a window with one
  clipToRoom(ctx, l) {
    const room = this.roomOf(l);
    if (!room) return;
    ctx.beginPath();
    for (const r of room) ctx.rect(r.x, r.y, r.w, r.h);
    ctx.clip();
  },

  // where a spotlight that follows (at l, normally pointed at x, y) is pointed now: swinging towards
  // the player while they're in its reach, and back when they leave, catching up like a heavy lamp
  // someone's turning would
  followed(key, l, x, y) {
    const you = typeof player !== 'undefined' && player && !player.dead ? { x: player.x, y: player.y + player.h / 2 } : null;
    const want = you && Math.hypot(you.x - l.x, you.y - l.y) < l.kind.radius ? you : { x, y };
    let aim = this.aims.get(key);
    if (!aim) this.aims.set(key, (aim = { ...want, t: this.time }));
    const dt = Math.max(0, Math.min(0.1, this.time - aim.t));
    aim.t = this.time;
    const k = 1 - Math.exp(-dt * LIGHTING.followSpeed);
    aim.x += (want.x - aim.x) * k;
    aim.y += (want.y - aim.y) * k;
    return aim;
  },

  // the look map is lit by (Atmosphere.current() in atmosphere.js), or null while lighting's off: dev
  // mode's J, or it broke
  settings(map) {
    if (this.broken || this.off || !map) return null;
    return Atmosphere.current(map);
  },

  // J in dev mode turns it off to see a map plain (debug.js)
  off: false,

  // every frame the game isn't paused (sketch.js)
  update(dt, map) {
    this.time += dt;
    // new and renamed light kinds show up in the Lights tab
    if (Editor.active) fillLightsTab();
  },

  // the hour it is on map now, its world's (worlds.js). dev mode's clock (devHour) holds it, on any
  // map, until it's reset
  hourOn(map) {
    if (this.devHour !== null) return this.devHour;
    return worldHour(worldOf(map));
  },

  // dev mode's clock (debug.js): the hour it's held at for testing, or null for the map's own. never
  // saved, and dev mode turning off lets go of it
  devHour: null,

  // winds dev mode's clock by `hours` from whatever time it is on map, and holds it there. false if
  // there's no lighting on map to wind
  windClock(map, hours) {
    const a = this.settings(map);
    if (!a) return false;
    this.devHour = ((((this.devHour ?? this.hourOn(map)) + hours) % 24) + 24) % 24;
    return true;
  },

  // J in dev mode
  toggle() {
    this.off = !this.off;
    showMessage(`Lighting ${this.off ? 'off' : 'on'}`); // hud.js
  },

  // the world, in world positions (inside camera.begin/end), after its things are drawn (sketch.js)
  draw(camera, map) {
    this.frame = null;
    const a = this.settings(map);
    if (!a) return;
    const started = performance.now();
    try {
      this.frame = this.build(camera, map, a);
      this.compose(this.frame, this.onlyLight);
    } catch (err) {
      // never let an experiment stop the game
      console.warn(`Lighting stopped working, so it's off until the page reloads: ${err.stack ?? err}`);
      this.broken = true;
      this.frame = null;
    }
    this.stats.ms = performance.now() - started;
  },

  // the light map f over what's drawn (in world positions), or instead of it (onlyLight)
  compose(f, onlyLight) {
    const ctx = drawingContext;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalCompositeOperation = onlyLight ? 'source-over' : 'multiply';
    ctx.drawImage(this.canvases.final.canvas, 0, 0, f.cols * f.sharp, f.rows * f.sharp, f.ox, f.oy, f.cols * f.cell, f.rows * f.cell);
    ctx.restore();
  },

  // the glowing paint, then the halos, after the atmosphere (sketch.js)
  drawGlow(f = this.frame) {
    if (!f) return;
    const ctx = drawingContext;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const k = f.sharp;
    ctx.drawImage(f.emitCanvas, 0, 0, f.cols * k, f.rows * k, f.ox, f.oy, f.cols * f.cell, f.rows * f.cell);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(1, f.settings.lightGlow / 100);
    ctx.drawImage(f.glowCanvas, 0, 0, f.cols * k, f.rows * k, f.ox, f.oy, f.cols * f.cell, f.rows * f.cell);
    ctx.restore();
  },

  // how many sharp light map pixels across one of the light map's (step 6): enough that one is a world
  // px at the normal 2 px light pixels. bigger light pixels (Light pixel 4 px) stay at 2, for speed
  sharpness(cell) {
    return cell >= 2 ? 2 : 1;
  },

  // an [r, g, b] of light as it's stored in the light map (headroom above)
  stored(rgb, alpha = 1) {
    const h = this.headroom;
    return rgbTextOf(rgb[0] / h, rgb[1] / h, rgb[2] / h, alpha);
  },

  // works out the light map (steps at the top of the file) and gives back the frame:
  // { settings, cell, ox, oy, cols, rows, view, sun }. scene is for a preview (LightPreview): only the
  // map's objects' lights plus scene.lights, and scene.characters instead of the game's
  build(camera, map, a, scene = null) {
    if (!this.canvases) {
      this.canvases = Object.fromEntries(['light', 'sharp', 'sharpGlow', 'sharpEmit', 'halos', 'final', 'glow', 'emit', 'sun', 'one', 'mask', 'strips', 'thing', 'average', 'rim', 'bloom', 'core', 'patch', 'tints', 'shaft', 'bounce', 'spread', 'corners', 'solids', 'unlit'].map((name) => [name, lightCanvas()]));
      this.atlas = lightGraphics(1024, 512);
      this.glowAtlas = lightGraphics(1024, 512);
      this.headroom = 'filter' in CanvasRenderingContext2D.prototype ? LIGHTING.headroom : 1;
    }
    const view = camera.view();
    this.exact = LIGHTING.gpuShadows && Boolean(ShadowGL.start()) && !ShadowGL.gl.isContextLost();
    // the look's light pixel, a number, though the picker gives back its words' key
    const cell = Number(a.lightPixel) || LIGHTING.cell;
    // what's around: the lights that reach the view, shadow boxes, and the things standing up
    const reach = { left: view.left - 400, right: view.right + 400, top: view.top - 400, bottom: view.bottom + 400 };
    // the map's world's clock and sun (worlds.js). a preview's scene keeps its own hour, whatever dev
    // mode's clock says
    const inWorld = worldOf(map);
    const hour = scene ? scene.hour : this.hourOn(map);
    const sunAt = { lightSun: a.lightSun, lightSunFrom: inWorld.sunFrom };
    const sky = skyAt(sunAt, hour);
    this.frameWorld = { world: inWorld, hour };
    this.darkness = Math.max(0, Math.min(1, (0.42 - Math.max(...sky.sky)) / 0.2));
    // lightning, which only lights as much of here as the sky reaches, and the windows
    const flash = Atmosphere.flash * ATMOSPHERE_FLASH.bright * GAME_SETTINGS.flashes; // atmosphere.js
    const flashRgb = hexToRgb(inWorld.flashColour).map((c) => (c / 255) * flash);
    this.flashRgb = flashRgb;
    const reachSky = a.lightSun / 100;
    // the sky outside, for windows to let in (before the lights, which read it)
    const out = skyAt({ ...sunAt, lightSun: 100 }, hour);
    this.outside = {
      sky: out.sky.map((c, i) => c + flashRgb[i] * 0.6),
      sun: out.sun || flash > 0 ? (out.sun ?? [0, 0, 0]).map((c, i) => c + flashRgb[i]) : null,
      toward: out.sun ? { x: Math.cos(out.angle), y: Math.sin(out.angle) } : { x: Math.cos(radians(inWorld.sunFrom)), y: Math.sin(radians(inWorld.sunFrom)) },
      elevation: out.sun ? out.elevation : 55,
    };
    // the rooms stay worked out while the tiles they're found in are the same: the same map and tile
    // box round the view, outside the editor (which changes tiles)
    const roomsKey = [Math.floor(reach.left / TILE), Math.floor(reach.right / TILE), Math.floor(reach.top / TILE), Math.floor(reach.bottom / TILE)].join();
    if (Editor.active || scene || this.roomsOn?.map !== map || this.roomsOn?.key !== roomsKey) {
      this.rooms.clear();
      this.roomsOn = { map, area: reach, key: Editor.active || scene ? null : roomsKey };
    }
    const sources = scene ? [LIGHT_SOURCES.objects] : Object.values(LIGHT_SOURCES);
    const sourced = [...sources.flatMap((source) => source(map, view)), ...(scene?.lights ?? [])];
    const things = this.things(map, reach, cell, scene?.characters ?? [player, ...enemies, ...npcs], sourced);
    // a thing's light is what's at its feet (sample()), so the light map reaches the feet of everything
    // on screen. a market stall at the bottom with its feet just off screen read past the light map's
    // edge and went dark
    const span = { ...view };
    for (const t of things) {
      if (t.box.x > view.right || t.box.x + t.box.w < view.left || t.box.y > view.bottom || t.box.y + t.box.h < view.top) continue;
      span.left = Math.min(span.left, t.box.x);
      span.right = Math.max(span.right, t.box.x + t.box.w);
      span.bottom = Math.max(span.bottom, t.box.y + t.box.h);
    }
    const ox = Math.floor(span.left / cell) * cell - cell;
    const oy = Math.floor(view.top / cell) * cell - cell;
    const cols = Math.ceil((span.right - ox) / cell) + 2;
    const rows = Math.ceil((span.bottom - oy) / cell) + 2;
    const f = { settings: a, cell, ox, oy, cols, rows, view, sun: null, map, sharp: this.sharpness(cell) };
    // things off the light map (most of them, often: the rest are only about for their shadows) get no
    // light of their own worked out, since none of it would show (sample(), drawThings())
    const right = ox + cols * cell;
    const bottom = oy + rows * cell;
    const margin = cell * 2;
    for (const t of things) t.seen = t.box.x - margin < right && t.box.x + t.box.w + margin > ox && t.box.y - margin < bottom && t.box.y + t.box.h + margin > oy;
    const { light, final, glow, emit } = this.canvases;
    for (const c of [light, glow, emit]) fitCanvas(c, cols, rows);
    fitCanvas(final, cols * f.sharp, rows * f.sharp);
    const world = (ctx) => ctx.setTransform(1 / cell, 0, 0, 1 / cell, -ox / cell, -oy / cell);

    const lights = sourced.filter((l) => {
      const reach = l.radius + l.length / 2;
      return l.x + reach > span.left && l.x - reach < span.right && l.y + reach > view.top && l.y - reach < span.bottom + l.z;
    });
    // the light round you, only in the dark. a preview's scene.you has it instead
    const you = scene ? scene.you : !player.dead && !Editor.active && player;
    if (a.lightPlayer > 0 && this.darkness > 0 && you) {
      lights.push({ x: you.x, y: you.y + you.h / 2, z: LIGHTING.you.height, rgb: LIGHTING.you.colour.map((c) => c * LIGHTING.you.strength * this.darkness), flicker: 1, radius: a.lightPlayer, length: 0, angle: 0, cone: null, aim: 0, shadows: false, owner: you, glow: 0, glowSize: 0, you: true });
    }
    // lights with shadows and beams get their own canvas, the closest ones to the middle first
    const middle = { x: camera.x, y: camera.y };
    const closest = (p, q) => Math.hypot(p.x - middle.x, p.y - middle.y) - Math.hypot(q.x - middle.x, q.y - middle.y);
    const own = [
      ...lights.filter((l) => l.shadows).sort(closest).slice(0, LIGHTING.maxShadowed),
      ...lights.filter((l) => !l.shadows && l.cone !== null).sort(closest).slice(0, LIGHTING.maxBeams),
    ];
    const plain = lights.filter((l) => !own.includes(l));
    const boxes = shadowBoxes(map, reach);
    this.stats = { lights: lights.length, shadowed: own.length, things: things.length, ms: this.stats.ms };
    this.markBodies(f, things, own, lights, sky, flash, reachSky, inWorld);
    this.drawSilhouettes(things, cell);
    // a building in the atlas casts its silhouette (layShadow()), so its block's only for one that isn't
    const cast = new Set(things.filter((t) => t.blocks && t.slot && t.body).map((t) => t.owner));
    const blocks = boxes.filter((b) => !cast.has(b.owner));

    // 1. the sky, glowing tiles and lights without shadows. the sky and glow are darker into corners
    const ambient = hexToRgb(a.lightAmbient).map((c, i) => c / 255 + sky.sky[i] + flashRgb[i] * 0.6 * reachSky);
    const lc = light.ctx;
    lc.setTransform(1, 0, 0, 1, 0, 0);
    lc.globalCompositeOperation = 'source-over';
    lc.globalAlpha = 1;
    lc.filter = 'none';
    lc.fillStyle = this.stored(ambient);
    lc.fillRect(0, 0, cols, rows);
    const corners = this.cornerShade(f, map);
    if (corners) lc.drawImage(corners, 0, 0, cols, rows, 0, 0, cols, rows);
    lc.globalCompositeOperation = 'lighter';
    this.drawTileGlow(lc, map, f);
    world(lc);
    for (const l of plain) this.drawLight(lc, l, false);
    // what liquids give back: the sky, and the lights mirrored in them (surface.js)
    Object.assign(f, { ambient, sky, lights });
    Surface.lightUp(lc, f);
    // the glow's halos for lights not on a thing (the rest go on with their thing, step 6)
    const gc = glow.ctx;
    for (const c of [glow.ctx, emit.ctx]) {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = 1;
      c.clearRect(0, 0, cols, rows);
    }
    world(gc);
    gc.globalCompositeOperation = 'lighter';
    GlowMarks.start(ox, oy, cols * cell, rows * cell);
    // (a thing with no room in the atlas isn't drawn there, so its halos go on here)
    const thingOwners = new Set(things.filter((t) => t.slot).map((t) => t.owner));
    for (const l of lights) {
      if (thingOwners.has(l.owner)) continue;
      this.drawHalo(gc, l);
      GlowMarks.markHalo(l, cell);
      this.drawWindowView(emit.ctx, l, f);
      GlowMarks.markView(l, cell);
    }

    // every thing's light starts as what's reached its feet so far. on the GPU (StripGL) when it can,
    // put on the strips canvas before the things are (flushSamples(), stripsDone())
    const strips = this.canvases.strips;
    const stripsW = Math.max(1, ...things.map((t) => t.cols));
    const stripsH = Math.max(1, things.length);
    fitCanvas(strips, stripsW, stripsH);
    const sc = strips.ctx;
    sc.setTransform(1, 0, 0, 1, 0, 0);
    sc.globalCompositeOperation = 'source-over';
    sc.globalAlpha = 1;
    sc.clearRect(0, 0, strips.canvas.width, strips.canvas.height);
    this.stripsGL = things.length >= LIGHTING.gpuStripsFrom ? StripGL.recorder(stripsW, stripsH, ++this.sampleStamp) : null;
    if (this.stripsGL) StripGL.render(false);
    this.stripsCtx = this.stripsGL?.ctx ?? sc;
    this.stripsSize = { w: stripsW, h: stripsH };
    things.forEach((t, i) => this.sample(this.stripsCtx, light.canvas, ox, oy, cell, t, i, 0, 0, 1));
    this.flushSamples();

    // 3. the sun or moon (with lightning added to it)
    const shade = a.lightShadows / 100;
    if (sky.sun || (flash > 0 && reachSky > 0)) {
      const sun = sky.sun ?? [0, 0, 0];
      const angle = sky.sun ? sky.angle : radians(inWorld.sunFrom);
      const elevation = sky.sun ? sky.elevation : 70;
      const colour = sun.map((c, i) => c + flashRgb[i] * 0.4 * reachSky);
      this.drawSun(f, colour, angle, elevation, blocks, things, shade, world);
    }

    // 4. lights with shadows and beams, each on its own canvas, then the sun through windows
    this.drawOwnLights(f, own, blocks, things, shade);
    this.drawWindows(f, lights, blocks, things, shade);
    // light bouncing back off everything lit so far, in its colour
    this.drawBounce(f, things, corners);
    // beams in the air, before the things, which hide what's behind them
    this.drawShafts(f, lights, world, things);

    // 5. the tops of walls up to the ceiling get the sky and nothing else (low walls keep their lamps)
    const top = this.stored(ambient.map((c, i) => c + (sky.sun?.[i] ?? 0)));
    world(lc);
    lc.globalCompositeOperation = 'source-over';
    lc.fillStyle = top;
    for (const box of boxes) if (box.ceiling) lc.fillRect(box.x0, box.y0, box.x1 - box.x0, box.face - box.y0);
    // and so does the space past the map's edges, with nothing to land on (zoomed out, trees' shadows
    // and lamps' pools lay across it). a preview's scene is off its map, so it keeps its light
    if (!scene) {
      const b = map.bounds();
      lc.beginPath();
      lc.rect(ox, oy, cols * cell, rows * cell);
      lc.rect(b.left, b.top, b.right - b.left, b.bottom - b.top);
      lc.fill('evenodd');
    }

    // 6. the things, back to front, onto a copy of the light map with its pixels split (f.sharp across,
    // a world px each normally), so a character's light lines up with its picture wherever it stands
    // (shift, things()). on the light map's own pixels, one standing on an odd px had a light pixel
    // across each of its edge pixels, lighting them in halves
    // the glow and glowing paint too, so things hide what glows behind them right up to their edges.
    // the darkest it gets goes on first, on the light map's own pixels ('lighten' copies the canvas, so
    // on the sharp copy it costs four times as much), and drawThings() keeps the things' light above it
    lc.setTransform(1, 0, 0, 1, 0, 0);
    lc.globalAlpha = 1;
    lc.globalCompositeOperation = 'lighten';
    lc.fillStyle = this.stored(LIGHTING.floor);
    lc.fillRect(0, 0, cols, rows);
    lc.globalCompositeOperation = 'source-over';
    const k = f.sharp;
    const sharp = k > 1 ? this.canvases.sharp : light;
    f.glowCanvas = (k > 1 ? this.canvases.sharpGlow : glow).canvas;
    f.emitCanvas = (k > 1 ? this.canvases.sharpEmit : emit).canvas;
    if (k > 1) {
      for (const [from, to] of [[light, sharp], [glow, this.canvases.sharpGlow], [emit, this.canvases.sharpEmit]]) {
        fitCanvas(to, cols * k, rows * k);
        const hc = to.ctx;
        hc.setTransform(1, 0, 0, 1, 0, 0);
        hc.globalAlpha = 1;
        hc.filter = 'none';
        hc.imageSmoothingEnabled = false;
        hc.globalCompositeOperation = 'copy';
        hc.drawImage(from.canvas, 0, 0, cols, rows, 0, 0, cols * k, rows * k);
        hc.globalCompositeOperation = 'source-over';
      }
    }
    this.stripsDone();
    f.loose = scene ? [] : this.loose(f);
    // walls are drawn again over what's behind them on the map being played (drawWallsOver() in
    // tilemap.js), and the things' light under them goes the same way (drawThings())
    f.walls = !scene && map === worldMap;
    this.drawThings(f, things, lights, world, ambient, sky, {
      lc: sharp.ctx,
      gc: (k > 1 ? this.canvases.sharpGlow : glow).ctx,
      ec: (k > 1 ? this.canvases.sharpEmit : emit).ctx,
    });

    // rolled off towards white
    const fc = final.ctx;
    fc.setTransform(1, 0, 0, 1, 0, 0);
    fc.globalCompositeOperation = 'copy';
    fc.filter = this.headroom > 1 ? toneFilter(this.headroom) : 'none';
    fc.drawImage(sharp.canvas, 0, 0, cols * k, rows * k, 0, 0, cols * k, rows * k);
    fc.filter = 'none';
    fc.globalCompositeOperation = 'source-over';
    return f;
  },

  // what sketch.js draws in among the things that isn't one: arrows, swings and shots being drawn,
  // drops and remains. no silhouettes, so drawThings() cuts them out of the glow and glowing paint
  // itself (cutOut()), or a lit door painted over an arrow stuck in it. each { y (sorted by, like
  // sketch.js), box (world px round all it draws), draw() }, on frame f's light map
  loose(f) {
    const list = [];
    const add = (y, x, top, w, h, draw) => {
      if (x > f.ox + f.cols * f.cell || x + w < f.ox || top > f.oy + f.rows * f.cell || top + h < f.oy) return;
      list.push({ y, box: { x, y: top, w, h }, draw });
    };
    const len = ARROW.length + 2;
    for (const a of arrows) add(a.y, a.x - len, a.y - a.height - len, len * 2, a.height + len * 2, () => a.draw());
    for (const c of [player, ...enemies]) {
      if (c.dead || (!c.swing && c.charge === null)) continue;
      // the shot's line goes out to its reach, a bit past at full power, and sinking lowers it a body
      const r = Math.max(c.swing?.weapon.reach ?? 0, c.charge !== null ? c.chargeWeapon.reach * 2 : 0) + 8;
      add(c.y + c.h / 2, c.x - r, c.y - r, r * 2, r * 2 + c.h, () => c.drawHeld());
    }
    for (const d of f.map.drops ?? []) {
      const at = Drops.where(d);
      const r = DROP_SIZE + GLOW_PIXEL_SIZE * 2;
      add(at.y, at.x - r, at.y - at.height - DROP_SIZE - r, r * 2, at.height + DROP_SIZE + r * 2, () => Drops.draw(d));
    }
    for (const rm of Remains.list) {
      const size = artDrawnSize(rm.art);
      if (size) add(rm.bottom, rm.x - size.w, rm.bottom - size.h - 2, size.w * 2, size.h + 4, () => Remains.draw(rm));
    }
    return list.sort((p, q) => p.y - q.y);
  },

  // loose things (loose()) out of the glow and glowing paint canvases (ctxs, drawThings()), drawn by
  // their own code into a scratch canvas a world px a pixel (normally) and taken out where they are
  cutOut(items, f, ctxs) {
    const s = f.sharp / f.cell;
    const left = Math.max(0, Math.floor((Math.min(...items.map((i) => i.box.x)) - f.ox) * s));
    const top = Math.max(0, Math.floor((Math.min(...items.map((i) => i.box.y)) - f.oy) * s));
    const right = Math.min(f.cols * f.sharp, Math.ceil((Math.max(...items.map((i) => i.box.x + i.box.w)) - f.ox) * s));
    const bottom = Math.min(f.rows * f.sharp, Math.ceil((Math.max(...items.map((i) => i.box.y + i.box.h)) - f.oy) * s));
    const w = right - left;
    const h = bottom - top;
    if (w <= 0 || h <= 0) return;
    if (!this.cuts || this.cuts.width < w || this.cuts.height < h) {
      const was = this.cuts;
      this.cuts = lightGraphics(Math.max(w, was?.width ?? 0), Math.max(h, was?.height ?? 0));
      was?.remove();
    }
    const ctx = this.cuts.drawingContext;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    drawingInto(this.cuts, () => {
      ctx.save();
      ctx.setTransform(s, 0, 0, s, -f.ox * s - left, -f.oy * s - top);
      for (const i of items) {
        push();
        i.draw();
        pop();
      }
      ctx.restore();
    });
    for (const c of ctxs) {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'destination-out';
      c.drawImage(this.cuts.canvas, 0, 0, w, h, left, top, w, h);
      c.globalCompositeOperation = 'source-over';
    }
  },

  // the standing things the light map treats one by one (step 6), front to back like sketch.js sorts
  // them. each { owner, foot: { x, y }, height (standing, px), width (its picture's, px), depth (its base
  // seen from above, px), top (px of its picture that aren't height: its base's), squash (its height
  // over its picture's: a building's, whose roof is drawn above its front), blocks (a building, whose
  // silhouette's shadow blocks all the light), thick (front to back, px:
  // layShadow()), box (world px, on the light grid), cols, rows, shadow ('sprite', 'box' or 'none'),
  // roofAt (where its front's sides stop and roof starts), gable (px its front rises above that in
  // the middle), drawBody(), drawGlow(), flicker }. characters are who's about,
  // and an object's flicker is its first light's, from the frame's lights
  things(map, area, cell, characters, lights) {
    const list = [];
    const firstLight = new Map();
    for (const l of lights) if (l.owner && !firstLight.has(l.owner)) firstLight.set(l.owner, l);
    const snap = (v) => Math.floor(v / cell) * cell;
    const add = (owner, footX, footY, w, h, below, extra) => {
      const left = snap(footX - w / 2);
      const top = snap(footY - h);
      const box = { x: left, y: top, w: snap(footX + w / 2) + cell - left, h: snap(footY + below) + cell - top };
      if (box.x > area.right || box.x + box.w < area.left || box.y > area.bottom || box.y + box.h < area.top) return;
      list.push({ owner, foot: { x: footX, y: footY }, box, cols: box.w / cell, rows: box.h / cell, shift: { x: 0, y: 0 }, ...extra });
      if (extra.front) Object.assign(extra.front, { x0: box.x, x1: box.x + box.w });
    };
    // characters move a px at a time, so their pictures can sit off the light grid. shift (world px, in
    // steps of the sharp light map's pixels, step 6) is how far, so drawSilhouettes() draws them on the
    // grid and drawThings() puts their light back where they are
    const step = cell / this.sharpness(cell);
    const off = (v) => Math.floor((((v % cell) + cell) % cell) / step) * step;
    for (const c of characters) {
      const size = characterDrawnSize(c.settings); // character.js
      const w = Math.max(LIGHTING.characterBox.w, (size?.w ?? 0) + 24);
      const h = Math.max(LIGHTING.characterBox.h, (size?.h ?? 0) + 24);
      const corner = c.pictureCorner();
      const shift = corner ? { x: off(corner.x), y: off(corner.y) } : { x: 0, y: 0 };
      add(c, c.x, c.y + c.h / 2, w, h, 6, { height: size?.h ?? c.h, width: size?.w ?? c.w, top: 0, thick: LIGHTING.thickness, shadow: 'sprite', drawBody: () => c.drawBody(), drawGlow: null, flicker: 1, shift });
    }
    const huge = { left: -Infinity, right: Infinity, top: -Infinity, bottom: Infinity };
    const standing = map.standingObjects();
    const middles = rowMiddles(standing);
    for (const obj of standing) {
      const type = OBJECT_TYPES[obj.type];
      const size = artDrawnSize(getArt(type.image, 'object', type.name));
      const w = Math.max(type.width * TILE, size?.w ?? 0) + 4;
      const h = Math.max(type.height * TILE, size?.h ?? 0) + 4;
      const shadow = objectShadow(type);
      const depth = shadow === 'sprite' ? Math.max(0, Math.min(type.shadowDepth ?? 0, (size?.h ?? TILE) - 2)) : 0;
      // a building's roof is drawn as deep as its tiles above its front, so it stands that much less
      // than its picture: its shadow's the whole picture, squashed to that (layShadow())
      const roof = shadow === 'box' && size ? Math.max(0, Math.min(type.height * TILE, size.h - 2)) : 0;
      const glowArt = type.glowImage ? getArt(type.glowImage, 'object', type.name) : null;
      const x = (obj.col + type.width / 2) * TILE;
      const y = (obj.row + type.height) * TILE;
      // its front, standing across the floor at its feet like a wall's face, for shadows to climb
      // (frontsLit()): a building's front wall, or all of anything else's picture. one on a wall is
      // part of the wall's face
      const tall = shadow === 'box' ? objectHeight(type) : size?.h ?? 0;
      const front = shadow !== 'none' && tall > 0 && !map.standsOnWall(obj) ? { face: y - tall, y1: y } : null;
      add(obj, x, y, w, h, 2, {
        front,
        height: (size?.h ?? type.height * TILE) - roof,
        width: size?.w ?? type.width * TILE,
        depth,
        top: depth,
        squash: roof ? (size.h - roof) / size.h : 1,
        blocks: shadow === 'box' && Boolean(size),
        thick: depth || LIGHTING.thickness,
        shadow: shadow === 'none' ? 'none' : shadow === 'sprite' ? 'sprite' : 'box',
        roofAt: shadow === 'sprite' || shadow === 'none' ? null : y - objectHeight(type),
        gable: type.gable ?? 0,
        drawBody: () => map.drawObject(obj, huge),
        // its fire is the map's (Fires.loose() in drawThings())
        drawGlow: glowArt ? () => drawArt(glowArt, onArtGrid(x), onArtGrid(y), { time: millis() / 1000, frame: objectTurn(obj)?.frame }) : null,
        flicker: firstLight.get(obj)?.flicker ?? 1,
        rowMiddle: middles.get(obj),
      });
    }
    // the same order sketch.js draws them in
    list.sort((p, q) => p.foot.y - q.foot.y);
    return list;
  },

  // which things' silhouettes (step 2) are wanted this frame, as t.body: everything on the light map,
  // and a standing thing off it only if its shadow could reach it (from the sun, a light with shadows
  // near it, or a window). most off it are a long way round, and none of them would show
  markBodies(f, things, own, lights, sky, flash, reachSky, inWorld) {
    const map = { x0: f.ox, y0: f.oy, x1: f.ox + f.cols * f.cell, y1: f.oy + f.rows * f.cell };
    const shade = f.settings.lightShadows > 0;
    const sunUp = shade && (sky.sun || (flash > 0 && reachSky > 0));
    const angle = sky.sun ? sky.angle : radians(inWorld.sunFrom);
    const per = 1 / Math.tan(radians(sky.sun ? sky.elevation : 70));
    const away = { x: -Math.cos(angle), y: -Math.sin(angle) };
    const windows = shade && lights.some((l) => l.window);
    const shadowed = shade ? own.filter((l) => l.shadows) : [];
    for (const t of things) {
      t.body = t.seen;
      if (t.body || (t.shadow !== 'sprite' && !t.blocks)) continue;
      if (windows) {
        t.body = true;
        continue;
      }
      const reach = Math.min(LIGHTING.longestShadow, per * t.height);
      // its box, swept along its shadow, and room all round for the tilts and softening
      const room = t.box.w + 12 * f.cell;
      const x0 = t.box.x + Math.min(0, away.x * reach) - room;
      const x1 = t.box.x + t.box.w + Math.max(0, away.x * reach) + room;
      const y0 = t.box.y + Math.min(0, away.y * reach) - room;
      const y1 = t.box.y + t.box.h + Math.max(0, away.y * reach) + room;
      t.body = (sunUp && x1 > map.x0 && x0 < map.x1 && y1 > map.y0 && y0 < map.y1) ||
        shadowed.some((l) => Math.hypot(t.foot.x - l.x, t.foot.y - l.y) < l.radius + l.length / 2 + t.box.w / 2);
    }
  },

  // step 2: every thing drawn small into the atlas by its own code, a box each, packed in rows. then a
  // copy shrunk a little (core: each pixel's coverage to the power of 8, so only the ones the thing
  // covers all of are left) that its light goes on, so light never spills onto the ground round it
  drawSilhouettes(things, cell) {
    // 2 px apart and in from the edge, so what's worked out round each one a px out (its glow's
    // bloom, drawThings()) never runs into the next
    // tallest first, so each row is things about as tall. packed in the order they're drawn, a tall
    // building near the end found the atlas full and went unlit, its glow off, things behind it
    // showing through (the arcade in light-city)
    const W = this.atlas.width;
    const byHeight = [...things].sort((p, q) => q.rows - p.rows);
    const pack = (H) => {
      let x = 1;
      let y = 1;
      let rowH = 0;
      for (const t of byHeight) {
        if (x + t.cols + 1 > W) {
          x = 1;
          y += rowH + 2;
          rowH = 0;
        }
        // out of room (hundreds of things on screen): no silhouette, though it counts towards the
        // height wanted
        t.slot = y + t.rows + 1 > H || t.cols + 2 > W ? null : { x, y };
        x += t.cols + 2;
        rowH = Math.max(rowH, t.rows);
      }
      return y + rowH + 2;
    };
    let used = pack(this.atlas.height);
    // still too many: a taller atlas, up to LIGHTING.atlasMost
    if (used > this.atlas.height && this.atlas.height < LIGHTING.atlasMost) {
      const h = Math.min(LIGHTING.atlasMost, Math.ceil(used / 256) * 256);
      for (const g of [this.atlas, this.glowAtlas]) g.remove();
      this.atlas = lightGraphics(W, h);
      this.glowAtlas = lightGraphics(W, h);
      used = pack(h);
    }
    const H = this.atlas.height;
    // how far down the atlas is used
    this.atlasRows = Math.min(H, used);
    for (const g of [this.atlas, this.glowAtlas]) {
      const ctx = g.drawingContext;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, W, H);
    }
    const into = (g, t, draw) => {
      const ctx = g.drawingContext;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.beginPath();
      ctx.rect(t.slot.x, t.slot.y, t.cols, t.rows);
      ctx.clip();
      ctx.setTransform(1 / cell, 0, 0, 1 / cell, t.slot.x - (t.box.x + t.shift.x) / cell, t.slot.y - (t.box.y + t.shift.y) / cell);
      draw();
      ctx.restore();
    };
    this.atlasFrame = (this.atlasFrame ?? 0) + 1;
    drawingInto(this.atlas, () => {
      for (const t of things) if (t.slot && t.body) into(this.atlas, t, () => { push(); t.drawBody(); pop(); });
    });
    drawingInto(this.glowAtlas, () => {
      for (const t of things) if (t.slot && t.seen && t.drawGlow) into(this.glowAtlas, t, () => { push(); t.drawGlow(); pop(); });
    });
    const core = this.canvases.core;
    fitCanvas(core, W, H);
    const cc = core.ctx;
    cc.setTransform(1, 0, 0, 1, 0, 0);
    cc.globalAlpha = 1;
    cc.globalCompositeOperation = 'copy';
    cc.drawImage(this.atlas.canvas, 0, 0);
    cc.globalCompositeOperation = 'destination-in';
    for (let i = 0; i < 3; i++) cc.drawImage(core.canvas, 0, 0);
    cc.globalCompositeOperation = 'source-over';
  },

  // the samples so far onto StripGL's canvas, before what they read changes. the sources are sent to
  // the GPU again each time (a new stamp)
  flushSamples() {
    if (!this.stripsGL) return;
    StripGL.stamp = ++this.sampleStamp;
    StripGL.render(true);
  },

  // the strips from StripGL onto the strips canvas, for drawThings()
  stripsDone() {
    if (!this.stripsGL) return;
    this.flushSamples();
    const { w, h } = this.stripsSize;
    const sc = this.canvases.strips.ctx;
    sc.setTransform(1, 0, 0, 1, 0, 0);
    sc.globalAlpha = 1;
    sc.globalCompositeOperation = 'copy';
    sc.drawImage(StripGL.gl.canvas, 0, 0, w, h, 0, 0, w, h);
    sc.globalCompositeOperation = 'source-over';
    this.stripsGL = null;
  },

  // adds what canvas src (light pixels, its top left at world ox, oy) has along thing t's feet onto
  // its strip, row i. nudge (light px) moves where it looks, and amount is how much of it counts. area
  // ({ x, y, w, h } of src's px) keeps it to one light's slot (drawOwnLights()), or null for all of src.
  // a thing off the light map (seen, build()) has none of it shown, so it's left out
  sample(sc, src, ox, oy, cell, t, i, nudgeX, nudgeY, amount, area = null) {
    if (amount <= 0 || !t.seen) return;
    const { sx, sy } = this.sampledAt(t, ox, oy, cell, nudgeX, nudgeY);
    let from = 0;
    let w = t.cols;
    if (area) {
      if (sy < area.y || sy >= area.y + area.h) return;
      from = Math.max(0, area.x - sx);
      w = Math.min(t.cols, area.x + area.w - sx) - from;
      if (w <= 0) return;
    }
    sc.globalCompositeOperation = 'lighter';
    sc.globalAlpha = Math.min(1, amount);
    sc.drawImage(src, sx + from, sy, w, 1, from, i, w, 1);
    sc.globalAlpha = 1;
  },

  // where sample() reads thing t's feet's light on a canvas whose top left is world ox, oy: its left
  // column and row, light px
  sampledAt(t, ox, oy, cell, nudgeX, nudgeY) {
    const row = t.shadow === 'box' ? t.foot.y : t.foot.y - cell;
    return { sx: (t.box.x - ox) / cell + nudgeX, sy: Math.floor((row - oy) / cell) + nudgeY };
  },

  // a light's glow onto ctx (in world positions), coloured, fading smoothly to nothing at its reach
  // (a bar's from its whole length). a beam's sides are cut hard when it isn't on its own canvas (other
  // lights are on that canvas). on its own (own) they're left for cutBeam() to fade softly
  drawLight(ctx, l, own) {
    if (l.pool) return this.drawPool(ctx, l);
    ctx.save();
    this.clipToRoom(ctx, l);
    if (l.cone !== null && !own) {
      ctx.beginPath();
      beamPath(ctx, l, l.radius + l.length);
      ctx.clip();
    }
    fillLightShape(ctx, l.x, l.y, l.radius, l.length, l.angle, (t) => {
      const k = lightFade(t) / this.headroom;
      return rgbTextOf(l.rgb[0] * k, l.rgb[1] * k, l.rgb[2] * k);
    }, 12);
    ctx.restore();
  },

  // keeps only a beam (beamEnds()) of what's on ctx, its sides soft. needs a conic gradient (Chrome,
  // Edge, Firefox, Safari 16.4 on), or the sides are cut hard. a bar's soft sides are its mask (barMask()),
  // already drawn on bars.canvas at bars.x, bars.y, bars.w, bars.h, the same px of ctx's canvas
  cutBeam(ctx, l, bars) {
    const reach = l.radius + l.length;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    if (!ctx.createConicGradient) {
      ctx.beginPath();
      beamPath(ctx, l, reach);
      ctx.fillStyle = '#000';
      ctx.fill();
    } else if (beamEnds(l).length === 1) {
      ctx.fillStyle = beamWedge(ctx, l, l.x, l.y);
      ctx.fillRect(l.x - reach, l.y - reach, reach * 2, reach * 2);
    } else {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(bars.canvas, bars.x, bars.y, bars.w, bars.h, bars.x, bars.y, bars.w, bars.h);
    }
    ctx.restore();
  },

  // a bar's beam with soft sides (cutBeam()) on ctx (in world positions): its wedges and band added up
  barMask(ctx, l) {
    const reach = l.radius + l.length;
    ctx.globalCompositeOperation = 'lighter';
    for (const { x, y } of beamEnds(l)) {
      ctx.fillStyle = beamWedge(ctx, l, x, y);
      ctx.fillRect(x - reach, y - reach, reach * 2, reach * 2);
    }
    // the band is full right up to the bar. fading it in left a dark arch in front of windows, the
    // wedges lighting either end of it and nothing lighting the middle
    const band = beamBand(l, reach);
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.moveTo(band[0].x, band[0].y);
    for (const p of band.slice(1)) ctx.lineTo(p.x, p.y);
    ctx.fill();
  },

  // gobo g in each of colours (css), side by side on the tints canvas from `at` px along, which it
  // gives back
  tinted(g, colours, at = 0) {
    const t = this.canvases.tints;
    fitCanvas(t, at + g.w * colours.length, g.h);
    const c = t.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1;
    colours.forEach((colour, i) => {
      const x = at + i * g.w;
      c.save();
      c.beginPath();
      c.rect(x, 0, g.w, g.h);
      c.clip();
      c.globalCompositeOperation = 'copy';
      c.drawImage(g.canvas, 0, 0, g.w, g.h, x, 0, g.w, g.h);
      c.globalCompositeOperation = 'multiply';
      c.fillStyle = colour;
      c.fillRect(x, 0, g.w, g.h);
      c.globalCompositeOperation = 'destination-in';
      c.drawImage(g.canvas, 0, 0, g.w, g.h, x, 0, g.w, g.h);
      c.restore();
    });
    return t.canvas;
  },

  // a spotlight's pool on ctx (in world positions): its gobo laid on the floor where it's pointed. at is
  // where it's already tinted on the tints canvas (drawOwnBatch()), or null to tint it now
  drawPool(ctx, l, at = null) {
    const g = lightGobo(l);
    const tints = at === null ? this.tinted(g, [this.stored(l.rgb)]) : this.canvases.tints.canvas;
    ctx.save();
    ctx.transform(...goboAt(l, g, null, 1));
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tints, at ?? 0, 0, g.w, g.h, 0, 0, g.w, g.h);
    ctx.restore();
  },

  // step 4: the sun, moon or lightning through the windows, like drawSun() but only the patch each one's
  // glass throws on the floor: its gobo laid down along the light, minus the shadows of what's in the
  // room (walls and buildings all of it, things standing Shadows % of it), sampled by the things in it.
  // like drawOwnLights(), each patch has a slot of one canvas (patch, its shadows the same slot of
  // mask) and each step's done for all of them at once, so the browser isn't flushing canvases between
  // windows
  drawWindows(f, lights, boxes, things, shade) {
    const { cell, cols, rows } = f;
    // a softened shadow's blur reaches this far round a patch (cutShadows())
    const margin = Math.ceil(LIGHTING.softness * 4);
    const patches = [];
    for (const l of lights) {
      const p = l.window && windowPatch(l);
      if (!p) continue;
      const g = lightGobo(l);
      // where the patch is, light px: its gobo's corners on the floor
      const m = goboAt(l, g, p, 1);
      const xs = [0, g.w].flatMap((i) => [0, g.h].map((j) => (m[0] * i + m[2] * j + m[4] - f.ox) / cell));
      const ys = [0, g.w].flatMap((i) => [0, g.h].map((j) => (m[1] * i + m[3] * j + m[5] - f.oy) / cell));
      // its slot is round it and its blur, on the light map (none off it: it'd light nothing)
      const x = Math.max(0, Math.floor(Math.min(...xs)) - 1 - margin);
      const y = Math.max(0, Math.floor(Math.min(...ys)) - 1 - margin);
      const w = Math.min(cols, Math.ceil(Math.max(...xs)) + 2 + margin) - x;
      const h = Math.min(rows, Math.ceil(Math.max(...ys)) + 2 + margin) - y;
      if (w > 0 && h > 0) patches.push({ l, p, g, m, x, y, w, h });
    }
    packSlots(patches, margin + 2, (batch) => this.drawWindowBatch(f, batch, boxes, things, shade));
  },

  // drawWindows()'s patches, each { l, p (windowPatch()), g (its gobo), m (goboAt() on the floor), x, y,
  // w, h (light px of the light map it covers), sx, sy (its slot) }
  drawWindowBatch(f, patches, boxes, things, shade) {
    const { cell } = f;
    const patch = this.canvases.patch;
    const mask = this.canvases.mask;
    const w = Math.max(...patches.map((s) => s.sx + s.w)) + 1;
    const h = Math.max(...patches.map((s) => s.sy + s.h)) + 1;
    for (const c of [patch, mask]) {
      fitCanvas(c, w, h);
      c.ctx.setTransform(1, 0, 0, 1, 0, 0);
      c.ctx.globalCompositeOperation = 'source-over';
      c.ctx.globalAlpha = 1;
      c.ctx.clearRect(0, 0, w, h);
    }
    // every glass in its colour first, side by side on the tints canvas
    let along = 0;
    for (const s of patches) {
      s.at = along;
      along += s.g.w;
    }
    fitCanvas(this.canvases.tints, along, Math.max(...patches.map((s) => s.g.h)));
    const tints = this.canvases.tints.canvas;
    for (const s of patches) this.tinted(s.g, [this.stored(s.l.sun)], s.at);
    const pc = patch.ctx;
    const mc = mask.ctx;
    // ctx kept to patch s's slot, in world positions there. restore() after
    const into = (ctx, s) => {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.beginPath();
      ctx.rect(s.sx, s.sy, s.w, s.h);
      ctx.clip();
      ctx.setTransform(1 / cell, 0, 0, 1 / cell, s.sx - s.x - f.ox / cell, s.sy - s.y - f.oy / cell);
    };
    for (const s of patches) {
      into(pc, s);
      this.clipToRoom(pc, s.l);
      pc.transform(...s.m);
      pc.imageSmoothingEnabled = false;
      pc.drawImage(tints, s.at, 0, s.g.w, s.g.h, 0, 0, s.g.w, s.g.h);
      pc.restore();
    }
    const all = { w, h };
    const shadowed = patches.filter((s) => s.l.window.shadows);
    let walls = false;
    for (const s of shadowed) {
      const l = s.l;
      // only what's in the room, in front of the glass: the wall it's in would cover all of it
      const n = { x: Math.cos(l.aim), y: Math.sin(l.aim) };
      const inside = boxes.filter((b) => [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]].some(([x, y]) => (x - l.x) * n.x + (y - l.y) * n.y > 1));
      into(mc, s);
      walls = this.fillBoxShadows(mc, inside, l, { x: s.p.D.x * s.p.k, y: s.p.D.y * s.p.k }) || walls;
      mc.restore();
    }
    // and buildings' silhouettes
    walls = this.buildingsInto(mask, w, h, (ctx) => {
      let any = false;
      for (const s of shadowed) {
        const away = { x: s.p.D.x * s.p.k, y: s.p.D.y * s.p.k };
        into(ctx, s);
        // its slot's all that's used of it (into())
        const patchBox = { x0: f.ox + s.x * cell, y0: f.oy + s.y * cell, x1: f.ox + (s.x + s.w) * cell, y1: f.oy + (s.y + s.h) * cell };
        for (const t of things) {
          if (!t.blocks || t.owner === s.l.owner) continue;
          const most = Math.min(1, LIGHTING.longestShadow / Math.max(1, s.p.k * t.height));
          any = this.layShadow(ctx, t, { x: away.x * most, y: away.y * most }, cell, patchBox) || any;
        }
        ctx.restore();
      }
      return any;
    }) || walls;
    if (walls) this.cutShadows(pc, mask, all, 1, 0, 0, cell, null, LIGHTING.wallSoftness);
    if (shade > 0) {
      let any = false;
      const sprites = this.shadowsInto(mask, w, h);
      for (const s of shadowed) {
        const away = { x: s.p.D.x * s.p.k, y: s.p.D.y * s.p.k };
        into(sprites.ctx, s);
        // its slot's all that's used of it (into())
        const patchBox = { x0: f.ox + s.x * cell, y0: f.oy + s.y * cell, x1: f.ox + (s.x + s.w) * cell, y1: f.oy + (s.y + s.h) * cell };
        for (const t of things) {
          if (t.owner === s.l.owner || t.blocks) continue;
          const most = Math.min(1, LIGHTING.longestShadow / Math.max(1, s.p.k * t.height));
          any = this.layShadow(sprites.ctx, t, { x: away.x * most, y: away.y * most }, cell, patchBox) || any;
        }
        sprites.ctx.restore();
      }
      // all of it: it's the sun straight through the glass, and Shadows % of it left the glass's panes
      // showing through a crate's or a throne's shadow. what lights a shadow is the room's other light
      if (any) this.cutShadows(pc, sprites.done(), all, 1, 0, 0, cell);
    }
    const sc = this.stripsCtx;
    for (const s of patches) {
      const toward = { x: -s.p.D.x, y: -s.p.D.y };
      const up = Math.sin(radians(s.p.elevation));
      const area = { x: s.sx, y: s.sy, w: s.w, h: s.h };
      things.forEach((t, i) => {
        if (t.owner === s.l.owner) return;
        const n = this.nudged(t, toward, cell);
        this.sample(sc, patch.canvas, f.ox + (s.x - s.sx) * cell, f.oy + (s.y - s.sy) * cell, cell, t, i, n.x, n.y, this.facing(t, toward.x, toward.y, up), area);
      });
    }
    this.flushSamples();
    const lc = this.canvases.light.ctx;
    lc.setTransform(1, 0, 0, 1, 0, 0);
    lc.globalCompositeOperation = 'lighter';
    for (const s of patches) lc.drawImage(patch.canvas, s.sx, s.sy, s.w, s.h, s.x, s.y, s.w, s.h);
  },

  // Light > Indoors > Corners: how much less of the sky and of the light bouncing about gets into the
  // corners of a room and in round things, black see-through by how shut in each spot is, over the
  // frame in light px (or null for none). solid tiles and objects shut it in, and they themselves are
  // left as they are, so a wall's face isn't darkened
  cornerShade(f, map) {
    const a = f.settings;
    const amount = a.lightCorners / 100;
    if (!(amount > 0)) return null;
    const { cell, view, cols, rows } = f;
    const solids = this.canvases.solids;
    const out = this.canvases.corners;
    for (const c of [solids, out]) {
      fitCanvas(c, cols, rows);
      c.ctx.setTransform(1, 0, 0, 1, 0, 0);
      c.ctx.globalCompositeOperation = 'source-over';
      c.ctx.globalAlpha = 1;
      c.ctx.filter = 'none';
      c.ctx.clearRect(0, 0, cols, rows);
    }
    const sc = solids.ctx;
    sc.setTransform(1 / cell, 0, 0, 1 / cell, -f.ox / cell, -f.oy / cell);
    sc.fillStyle = '#000';
    const firstCol = Math.max(map.left, Math.floor(view.left / TILE) - 2);
    const lastCol = Math.min(map.left + map.cols - 1, Math.floor(view.right / TILE) + 2);
    const firstRow = Math.max(map.top, Math.floor(view.top / TILE) - 2);
    const lastRow = Math.min(map.top + map.rows - 1, Math.floor(view.bottom / TILE) + 2);
    for (let row = firstRow; row <= lastRow; row++) {
      for (let col = firstCol; col <= lastCol; col++) if (map.get(col, row)?.solid) sc.fillRect(col * TILE, row * TILE, TILE, TILE);
    }
    for (const obj of map.objects) {
      const type = OBJECT_TYPES[obj.type];
      if (type?.solid && !type.lightMarker) sc.fillRect(obj.col * TILE, obj.row * TILE, type.width * TILE, type.height * TILE);
    }
    const oc = out.ctx;
    oc.filter = `blur(${Math.max(1, a.lightCornerReach / cell / 2)}px)`;
    oc.globalAlpha = Math.min(1, amount);
    oc.drawImage(solids.canvas, 0, 0, cols, rows, 0, 0, cols, rows);
    oc.filter = 'none';
    oc.globalAlpha = 1;
    oc.globalCompositeOperation = 'destination-out';
    oc.drawImage(solids.canvas, 0, 0, cols, rows, 0, 0, cols, rows);
    oc.globalCompositeOperation = 'source-over';
    return out.canvas;
  },

  // Light > Indoors > Bounce: light bouncing back off what it's lit. what's drawn times the light map so
  // far is what each spot gives back, in its own colour, so it's worked out small, spread out by
  // Bounce reach, darkened into corners and added on: a sunny patch of floor lights up the room round
  // it, and a red rug under a lamp glows red on what's near. things get it at their feet too.
  // shortcut: only what's on screen bounces, so a bright patch just off the edge lights nothing
  drawBounce(f, things, corners) {
    const a = f.settings;
    const amount = a.lightBounce / 100;
    if (!(amount > 0)) return;
    const { cell, cols, rows } = f;
    const step = LIGHTING.bounceStep;
    const bw = Math.ceil(cols / step);
    const bh = Math.ceil(rows / step);
    const { bounce, spread } = this.canvases;
    fitCanvas(bounce, bw, bh);
    fitCanvas(spread, cols, rows);
    const bc = bounce.ctx;
    bc.setTransform(1, 0, 0, 1, 0, 0);
    bc.globalAlpha = 1;
    bc.filter = 'none';
    bc.globalCompositeOperation = 'source-over';
    bc.fillStyle = '#000';
    bc.fillRect(0, 0, bw, bh);
    bc.imageSmoothingEnabled = true;
    bc.imageSmoothingQuality = 'high';
    // the world as it's drawn so far (the game's canvas, or a preview's), shrunk into bounce px
    const scale = 1 / (cell * step);
    bc.setTransform(new DOMMatrix([scale, 0, 0, scale, -f.ox * scale, -f.oy * scale]).multiply(drawingContext.getTransform().inverse()));
    bc.drawImage(drawingContext.canvas, 0, 0);
    bc.setTransform(1, 0, 0, 1, 0, 0);
    bc.globalCompositeOperation = 'multiply';
    bc.drawImage(this.canvases.light.canvas, 0, 0, cols, rows, 0, 0, cols / step, rows / step);
    bc.globalCompositeOperation = 'source-over';
    const sp = spread.ctx;
    sp.setTransform(1, 0, 0, 1, 0, 0);
    sp.globalCompositeOperation = 'copy';
    sp.globalAlpha = Math.min(1, amount);
    sp.imageSmoothingEnabled = true;
    sp.filter = `blur(${Math.max(1, a.lightBounceReach / cell / 2)}px)`;
    sp.drawImage(bounce.canvas, 0, 0, bw, bh, 0, 0, bw * step, bh * step);
    sp.filter = 'none';
    sp.globalAlpha = 1;
    sp.globalCompositeOperation = 'source-over';
    if (corners) sp.drawImage(corners, 0, 0, cols, rows, 0, 0, cols, rows);
    const lc = this.canvases.light.ctx;
    lc.setTransform(1, 0, 0, 1, 0, 0);
    lc.globalCompositeOperation = 'lighter';
    lc.drawImage(spread.canvas, 0, 0, cols, rows, 0, 0, cols, rows);
    const sc = this.stripsCtx;
    things.forEach((t, i) => this.sample(sc, spread.canvas, f.ox, f.oy, cell, t, i, 0, 0, 1));
    this.flushSamples();
  },

  // beams in the air (shaft) and the dust in them (dust), for spotlights and the sun through windows:
  // the light's gobo slid from where it leaves to the floor, a slice every light px, each dimmer the
  // further down it is (shaftFade()), kept as the brightest at each spot so overlapping slices don't
  // add up to white, then added to the glow, which things in front hide.
  // a 2D canvas blends 'lighten' on the GPU by copying the whole canvas first, every slice, which cost
  // indoor maps half their frame rate. so the slices go to ShaftGL, whose GPU blend takes the brighter
  // with no copying, or are worked out in js (shaftSlice()) without WebGL
  drawShafts(f, lights, world, things) {
    const lit = lights.filter((l) => (l.kind?.shaft > 0 || l.kind?.dust > 0) && (l.pool || windowPatch(l)));
    if (lit.length === 0) return;
    const { cell, cols, rows } = f;
    const gc = this.canvases.glow.ctx;
    const levels = 16;
    // each beam's { g, room, box (light px it can reach), slices ({ m, tint, s }), blocks (shaftBlocks()) }
    const beams = [];
    for (const l of lit) {
      const p = l.pool ? null : windowPatch(l);
      const g = lightGobo(l);
      const colour = l.pool ? l.rgb : l.sun;
      const at = (t) => goboAt(l, g, p, t);
      const blocks = shaftBlocks(l, g, at, things);
      if (l.kind.shaft > 0) {
        // each level's colour, as a canvas would round it, 0 to 255
        const tints = Array.from({ length: levels }, (_, q) => colour.map((v) => Math.max(0, Math.min(255, Math.round(v * l.kind.shaft * ((q + 1) / levels) * 255)))));
        // as many slices as light px the furthest corner goes
        const corners = (m) => [[0, 0], [g.w, 0], [0, g.h], [g.w, g.h]].map(([i, j]) => [m[0] * i + m[2] * j + m[4], m[1] * i + m[3] * j + m[5]]);
        const from = corners(at(0));
        const to = corners(at(1));
        const far = Math.max(...from.map(([x, y], k) => Math.hypot(to[k][0] - x, to[k][1] - y)));
        const count = Math.max(4, Math.min(LIGHTING.shaftSlices, Math.ceil(far / cell)));
        // the slices move in straight lines, so all of them are inside the box round the first and last
        const xs = [...from, ...to].map(([x]) => (x - f.ox) / cell);
        const ys = [...from, ...to].map(([, y]) => (y - f.oy) / cell);
        const box = { x0: Math.max(0, Math.floor(Math.min(...xs))), y0: Math.max(0, Math.floor(Math.min(...ys))), x1: Math.min(cols, Math.ceil(Math.max(...xs)) + 1), y1: Math.min(rows, Math.ceil(Math.max(...ys)) + 1) };
        if (box.x1 > box.x0 && box.y1 > box.y0) {
          const slices = [];
          for (let k = 0; k <= count; k++) {
            const t = k / count;
            slices.push({ m: at(t), tint: tints[Math.max(0, Math.min(levels - 1, Math.round(shaftFade(t) * levels) - 1))], s: t });
          }
          beams.push({ g, room: this.roomOf(l), box, slices, blocks });
        }
      }
      if (l.kind.dust > 0) {
        this.drawDust(gc, l, g, at, colour, world, cell, blocks);
        GlowMarks.mark('glow', -1e9, -1e9, 2e9, 2e9);
      }
    }
    if (beams.length === 0) return;
    const box = {
      x0: Math.min(...beams.map((b) => b.box.x0)),
      y0: Math.min(...beams.map((b) => b.box.y0)),
      x1: Math.max(...beams.map((b) => b.box.x1)),
      y1: Math.max(...beams.map((b) => b.box.y1)),
    };
    const canvas = ShaftGL.draw(beams, f) ?? this.shaftsInJs(beams, f, box);
    gc.setTransform(1, 0, 0, 1, 0, 0);
    gc.globalCompositeOperation = 'lighter';
    gc.drawImage(canvas, box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0, box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0);
    GlowMarks.mark('glow', f.ox + (box.x0 - 1) * cell, f.oy + (box.y0 - 1) * cell, (box.x1 - box.x0 + 2) * cell, (box.y1 - box.y0 + 2) * cell);
  },

  // drawShafts()'s beams worked out in js instead, onto a canvas it gives back (the shaft canvas, over
  // frame f, black where there's none). box is the part they cover
  shaftsInJs(beams, f, box) {
    const { cols, rows } = f;
    // the light px (r, g, b, a). kept from frame to frame, with only last frame's part put back to black
    let s = this.shaftPixels;
    if (s?.image.width !== cols || s?.image.height !== rows) {
      s = this.shaftPixels = { image: new ImageData(cols, rows), box: null, mask: new Uint8Array(cols * rows) };
      for (let i = 3; i < s.image.data.length; i += 4) s.image.data[i] = 255;
    } else if (s.box) {
      const d = s.image.data;
      for (let y = s.box.y0; y < s.box.y1; y++) {
        for (let i = (y * cols + s.box.x0) * 4, end = (y * cols + s.box.x1) * 4; i < end; i += 4) d[i] = d[i + 1] = d[i + 2] = 0;
      }
    }
    s.box = box;
    for (const beam of beams) {
      const mask = this.shaftMask(s, beam.room, f, beam.box);
      for (const { m, tint, s: along } of beam.slices) shaftSlice(s.image, mask, m, beam.g, tint, f, beam.box, beam.blocks, along);
    }
    const shaft = this.canvases.shaft;
    fitCanvas(shaft, cols, rows);
    shaft.ctx.putImageData(s.image, 0, 0, box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0);
    return shaft.canvas;
  },

  // which light px in box a beam can light: 1 inside its window's room (roomOf(), the clip
  // clipToRoom() gives the others), or null when it isn't kept to one (room null). s.mask is reused
  shaftMask(s, room, f, box) {
    if (!room) return null;
    const { mask } = s;
    const { cols } = f;
    for (let y = box.y0; y < box.y1; y++) mask.fill(0, y * cols + box.x0, y * cols + box.x1);
    for (const r of room) {
      // rooms are whole tiles, so their edges land on light px
      const x0 = Math.max(box.x0, Math.round((r.x - f.ox) / f.cell));
      const x1 = Math.min(box.x1, Math.round((r.x + r.w - f.ox) / f.cell));
      const y0 = Math.max(box.y0, Math.round((r.y - f.oy) / f.cell));
      const y1 = Math.min(box.y1, Math.round((r.y + r.h - f.oy) / f.cell));
      for (let y = y0; y < y1; y++) mask.fill(1, y * cols + x0, y * cols + x1);
    }
    return mask;
  },

  // specks of dust drifting slowly about in a beam, a light px each, seen only when one turns and
  // catches the light. each drifts on its own through the beam (at(s) is where its slice s is) and
  // fades out near the beam's edges, so one going out one side and back in the other doesn't show
  drawDust(gc, l, g, at, colour, world, cell, blocks) {
    const seed = lightHash(Math.round(l.x) * 0.13 + Math.round(l.y) * 0.07, 3) * 100;
    const t = this.time;
    const wrap = (v) => v - Math.floor(v);
    gc.save();
    world(gc);
    this.clipToRoom(gc, l);
    gc.globalCompositeOperation = 'lighter';
    for (let i = 0; i < l.kind.dust; i++) {
      const drift = (axis, speed) => wrap(lightHash(i, seed + axis) + (lightNoise(t * speed + i * 7.3, seed + axis + 40) - 0.5) * 0.6);
      const u = drift(1, 0.07);
      const v = drift(2, 0.09);
      const s = drift(3, 0.05);
      const edge = Math.min(1, 6 * Math.min(u, 1 - u, v, 1 - v, s, 1 - s));
      const glint = Math.max(0, lightNoise(t * 0.8 + i * 3.1, seed + 60) - 0.45) / 0.55;
      const bright = edge * glint * LIGHTING.dustBright;
      if (bright < 0.03 || !g.solid(u, v) || (blocks && s > blocks.at(u * g.w, v * g.h))) continue;
      const m = at(s);
      const x = m[0] * u * g.w + m[2] * v * g.h + m[4];
      const y = m[1] * u * g.w + m[3] * v * g.h + m[5];
      gc.fillStyle = rgbText(colour.map((c) => c * bright));
      gc.fillRect(Math.floor(x / cell) * cell, Math.floor(y / cell) * cell, cell, cell);
    }
    gc.restore();
  },

  // what window l's glass shows outside (view 'outside'), painted onto ctx (the glowing paint, light px
  // over the frame) where its glass is up the wall: its world's sky at this hour and the ground it sees
  // (paintView() in worlds.js), lightning flashing in it, cut to the glass's shape (its gobo, so frames
  // and arches show). a window in a side wall, seen from above, keeps its glow picture
  drawWindowView(ctx, l, f, k = 1) {
    if (!l.window || l.kind.view !== 'outside' || Math.abs(Math.sin(l.angle)) > 0.5) return;
    const { cell } = f;
    const w = Math.max(1, Math.round(l.length / cell));
    const h = Math.max(1, Math.round((l.z - l.window.sill) / cell));
    const o = this.outside;
    const { world, hour } = this.frameWorld;
    // each window's view is kept and painted again only LIGHTING.viewsEvery a second (the sky's slow
    // and the stars twinkle slowly), or straight away when it's changed or lightning flashes
    const views = (this.views ??= new Map());
    if (views.size > 64) views.clear();
    const where = `${Math.round(l.x)},${Math.round(l.y)},${w},${h}`;
    const flash = Math.max(...this.flashRgb);
    const now = [world, Math.round(hour * 20), l.kind.horizon, l.kind.ground, lightGobo(l).canvas, flash > 0 ? this.time : Math.floor(this.time * LIGHTING.viewsEvery)];
    let v = views.get(where);
    if (!v) views.set(where, (v = { ...lightCanvas(), was: [] }));
    if (now.some((k, i) => k !== v.was[i])) {
      v.was = now;
      fitCanvas(v, w, h);
      const c = v.ctx;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'source-over';
      paintView(c, w, h, world, hour, {
        horizon: l.kind.horizon,
        ground: l.kind.ground || world.ground,
        light: o.sky.map((sky, i) => sky + (o.sun?.[i] ?? 0)),
        seed: lightHash(Math.round(l.x) * 0.7 + Math.round(l.y) * 0.3, 11) * 100,
        t: this.time,
      });
      if (flash > 0) {
        c.globalCompositeOperation = 'lighter';
        c.fillStyle = rgbText(this.flashRgb.map((k) => k * 0.8));
        c.fillRect(0, 0, w, h);
      }
      const g = lightGobo(l);
      c.globalCompositeOperation = 'destination-in';
      c.imageSmoothingEnabled = false;
      c.drawImage(g.canvas, 0, 0, g.w, g.h, 0, 0, w, h);
      c.globalCompositeOperation = 'source-over';
    }
    // the glass's left end (or right, for one lying the other way) and top, on the light grid
    const x = Math.round((l.x - Math.abs(Math.cos(l.angle)) * l.length / 2) / cell) * cell;
    const y = Math.round((l.y - l.z) / cell) * cell;
    // (k: ctx has k of its pixels across a light pixel, the sharp copies in drawThings())
    ctx.save();
    ctx.setTransform(k / cell, 0, 0, k / cell, (-f.ox * k) / cell, (-f.oy * k) / cell);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(v.canvas, 0, 0, w, h, x, y, w * cell, h * cell);
    ctx.restore();
  },

  // the halo round a light (along a bar), up where it hangs, fading out smoothly
  drawHalo(ctx, l) {
    if (l.glow <= 0 || l.glowSize <= 0) return;
    const brightest = Math.max(...l.rgb, 0.001);
    fillLightShape(ctx, l.x, l.y - l.z, l.glowSize, l.length, l.angle, (t) => rgbText(l.rgb.map((c) => (c / brightest) * l.glow * lightFade(t))), 6);
  },

  // the glowing tiles (their "light"): a light pixel per tile, blurred by their reach. ones reaching
  // more than half a tile blend smoothly into each other (lava); the rest light just their own tile,
  // its edges softened (lit floor panels).
  // a pass per radius: one blur for all of them took the biggest in reach, so lava coming near the
  // view's edge blurred every lit panel on screen flat, switching them dim and back as you walked
  drawTileGlow(lc, map, f) {
    const { view } = f;
    const margin = 4;
    const firstCol = Math.max(map.left, Math.floor(view.left / TILE) - margin);
    const lastCol = Math.min(map.left + map.cols - 1, Math.floor(view.right / TILE) + margin);
    const firstRow = Math.max(map.top, Math.floor(view.top / TILE) - margin);
    const lastRow = Math.min(map.top + map.rows - 1, Math.floor(view.bottom / TILE) + margin);
    // radius -> [col, row, light] of the tiles glowing that far
    const passes = new Map();
    for (let row = firstRow; row <= lastRow; row++) {
      for (let col = firstCol; col <= lastCol; col++) {
        const type = map.get(col, row);
        const spot = type?.light && lightSpots(type.light)[0];
        if (!spot) continue;
        const l = LIGHT_TYPES[spot.light];
        if (!passes.has(l.radius)) passes.set(l.radius, []);
        passes.get(l.radius).push([col, row, l]);
      }
    }
    const w = lastCol - firstCol + 1;
    const h = lastRow - firstRow + 1;
    const s = TILE / f.cell;
    for (const [radius, tiles] of passes) {
      const tiny = this.canvases.mask;
      fitCanvas(tiny, w, h);
      tiny.ctx.setTransform(1, 0, 0, 1, 0, 0);
      tiny.ctx.globalCompositeOperation = 'source-over';
      tiny.ctx.globalAlpha = 1;
      tiny.ctx.clearRect(0, 0, w + 1, h + 1);
      for (const [col, row, l] of tiles) {
        const level = l.strength * LIGHT_FLICKERS[l.flicker](this.time * l.flickerSpeed, (col * 0.13 + row * 0.07) % 1 * 100, l.flickerAmount);
        tiny.ctx.fillStyle = this.stored(l.rgb.map((c) => c * level));
        tiny.ctx.fillRect(col - firstCol, row - firstRow, 1, 1);
      }
      lc.save();
      lc.setTransform(1, 0, 0, 1, 0, 0);
      lc.imageSmoothingEnabled = radius > TILE / 2;
      // blur is in light pixels on the light map, so a tile's glow reaches about its radius
      lc.filter = `blur(${Math.max(1, radius / f.cell / 2.5)}px)`;
      lc.drawImage(tiny.canvas, 0, 0, w, h, (firstCol * TILE - f.ox) / f.cell, (firstRow * TILE - f.oy) / f.cell, w * s, h * s);
      lc.restore();
    }
  },

  // the shadows of boxes from light l (or the sun, `away`) filled on ctx in world positions, giving
  // back whether there were any. boxes the light is inside or on don't count, or it'd be all shadow,
  // and a wall with a light on its face (a torch) is just its top for it.
  // a wall's faces get the shadows on the floor at their foot instead (below). a low wall's top (a
  // tile short of the ceiling, reachesCeiling()) under a lamp hanging well above it is lit, so it's cleared again, and
  // only taller boxes' shadows at its height fall on it
  // the boxes that shadow light l (all of them for the sun): near enough, not its own or one it's in,
  // and one with it on its face (a torch) just its top. a raised wall (TileMap.raisedWall()) stands
  // only on its foot: a light on the open floor behind it is behind it, and one held up against it
  // (a flashlight just ahead of you) is on the side of it it's nearer
  nearBoxes(boxes, l, away) {
    if (away) return boxes;
    const onFace = (box) => box.tile && !box.raised && l.x >= box.x0 && l.x <= box.x1 && l.y >= solidFrom(box, box.face) && l.y <= box.y1;
    const against = (box) => {
      if (!box.raised || l.x < box.x0 || l.x > box.x1 || l.y < box.back || l.y > box.y1) return box;
      return l.y < (box.back + box.y1) / 2 ? { ...box, back: Math.min(box.y1, l.y + 1) } : { ...box, y1: Math.max(box.back, l.y - 1) };
    };
    return boxes.filter((box) => {
      if (box.owner && box.owner === l.owner) return false;
      if (!box.raised && l.x >= box.x0 && l.x <= box.x1 && l.y >= solidFrom(box, box.y0) && l.y <= (box.tile ? box.face : box.y1)) return false;
      const nx = Math.max(box.x0, Math.min(l.x, box.x1));
      const ny = Math.max(box.y0, Math.min(l.y, box.y1));
      return Math.hypot(nx - l.x, ny - l.y) <= l.radius + l.length / 2;
    }).map((box) => (onFace(box) ? { ...box, y1: box.face, back: box.y0 } : against(box)));
  },

  fillBoxShadows(ctx, boxes, l, away) {
    const path = (list, base = 0) => {
      ctx.beginPath();
      for (const box of list) {
        const points = boxShadow(box, l, away, base);
        ctx.moveTo(points[0][0], points[0][1]);
        for (const [x, y] of points.slice(1)) ctx.lineTo(x, y);
        ctx.closePath();
      }
      ctx.fill();
    };
    const near = this.nearBoxes(boxes, l, away);
    if (!near.length) return false;
    ctx.fillStyle = '#000';
    path(near);
    // a raised wall's top (TileMap.raisedWall()) is drawn over the open floor behind where it stands
    // (back), so the light on that floor isn't its. a light too low to see over it never reaches its
    // top from any side (its faces take their foot's light, faceLight())
    if (!away) {
      const low = near.filter((b) => b.raised && b.back > b.y0 && l.z < b.h + LIGHTING.overWall);
      if (low.length) {
        ctx.beginPath();
        for (const b of low) ctx.rect(b.x0, b.y0, b.x1 - b.x0, b.back - b.y0);
        ctx.fill();
      }
    }
    // only the parts of ctx inside rect (world px) are changed by draw()
    const within = (x0, y0, x1, y1, draw) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, y0, x1 - x0, y1 - y0);
      ctx.clip();
      ctx.clearRect(x0, y0, x1 - x0, y1 - y0);
      draw();
      ctx.restore();
    };
    // a face stands across the floor: boxes in front throw their shadows up it, the rest are as on the
    // floor at its foot, straight up it (faceShadow()). lamps' faces are faceLight()'s
    if (away) {
      const faces = near.filter((wall) => wall.tile && wall.face < shownTo(wall));
      const hulls = faces.length ? near.map((box) => boxShadow(box, l, away)) : [];
      for (const wall of faces) {
        within(wall.x0, wall.face, wall.x1, shownTo(wall), () => {
          ctx.beginPath();
          faceShadow(ctx, near, hulls, wall, l, away, { x0: wall.x0, y0: wall.face, x1: wall.x1, y1: shownTo(wall) });
          ctx.fill();
        });
      }
      return true;
    }
    // a raised wall's top (TileMap.raisedWall()) is drawn its height up from the ground under it, so
    // the shadows on it go up with it
    for (const top of near) {
      if (!top.tile || top.ceiling || l.z < top.h + LIGHTING.overWall) continue;
      const taller = near.filter((box) => box.h > top.h);
      within(top.x0, top.y0, top.x1, top.face, () => {
        if (!taller.length) return;
        if (top.raised) ctx.translate(0, -top.h);
        path(taller, top.h);
      });
    }
    return true;
  },

  // lays thing t's silhouette down on ctx (in world positions) as its shadow, the shadow of a solid
  // its picture's shape across and up and t.thick px front to back, behind its feet line: each px of
  // height goes along ({ x, y } per px, or a function of where on the ground, giving null for none)
  // away from the light, and its thickness comes from tilting its rows (shadowTilts()). a thing with
  // a base (depth, shadowDepth at the top of the file) is laid down from slices of it, from the front
  // of its base to the back, each standing that far back and only what's above the base counting as
  // height, so its shadow is the whole solid's, and its tilt only has to join each slice to the next (two
  // strips of the base, overlapping, as the picture's narrower than its box, or they showed as bands).
  // the tilt's pulled in by half its spread (inset), so side on nothing runs past the feet line in
  // front or the back of the base. on the GPU a lamp's shadow of it is one copy swept through its depth
  // instead of slices (drawProjected()), and each copy's in perspective from
  // where shadowFrom() says, so it spreads out as it goes, wider the nearer the light, as it does up a
  // wall (layWallShadow()). overlapping copies add up ('lighter'), so fading from one tilt to the
  // other (flipping) stays solid
  // clip ({ x0, y0, x1, y1 } world px) is the only part that's used, if given: anything laid wholly
  // outside it (with room for the softening) isn't drawn
  layShadow(ctx, t, along, cell, clip = null) {
    if (!t.slot || (t.shadow !== 'sprite' && !t.blocks)) return false;
    const pad = (LIGHTING.softness * 4 + 6) * cell;
    // does the atlas rect w x h drawn through transform m land in clip?
    const lands = (m, w, h) => {
      if (!clip) return true;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const [u, v] of [[0, 0], [w, 0], [0, h], [w, h]]) {
        const x = m[0] * u + m[2] * v + m[4];
        const y = m[1] * u + m[3] * v + m[5];
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
      return x1 + pad > clip.x0 && x0 - pad < clip.x1 && y1 + pad > clip.y0 && y0 - pad < clip.y1;
    };
    // the same for a copy in perspective (m by rows, 9) of its rows v0 to h
    const landsProjected = (m, w, v0, h) => {
      if (!clip) return true;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const [u, v] of [[0, v0], [w, v0], [0, h], [w, h]]) {
        const z = m[6] * u + m[7] * v + m[8];
        const x = (m[0] * u + m[1] * v + m[2]) / z;
        const y = (m[3] * u + m[4] * v + m[5]) / z;
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
      return x1 + pad > clip.x0 && x0 - pad < clip.x1 && y1 + pad > clip.y0 && y0 - pad < clip.y1;
    };
    // along's per px of height, and a building's picture stands squash of that a px
    const each = typeof along === 'function' ? along : () => along;
    // the point light it's from, when it can be laid in perspective
    const light = typeof along === 'function' && typeof ctx.drawProjected === 'function' ? along.light : null;
    const squash = t.squash ?? 1;
    const at = squash === 1 ? each : (x, y) => {
      const a = each(x, y);
      return a && { x: a.x * squash, y: a.y * squash };
    };
    // which way from the light: from its own middle, or its row's for things side by side (rowMiddles())
    const ax = t.rowMiddle ?? t.foot.x;
    const a0 = at(ax, t.foot.y - t.thick / 2);
    if (!a0 || Math.hypot(a0.x, a0.y) < 0.01) return false;
    // a silhouette px (i, j) is s = bx + i cell - feet across from its feet and v = up - j cell up, and
    // goes to the ground at its slice's feet + s (1, tilt) + v along. the silhouette was drawn shift
    // along (a character on an odd px, drawSilhouettes()), so its px are that much further on too:
    // left out, its shadow started a px past its feet, a pale line between
    const bx = t.box.x + t.shift.x;
    const by = t.box.y + t.shift.y;
    const s0 = bx - t.foot.x;
    // falling down the screen, it's slid back towards the light (LIGHTING.contact) so its softened
    // start is under its feet. along its own way, so its sides stay on the lines from its base's
    // corners (slid straight up, a dummy's sides came off its base). falling up the screen its start's
    // behind the thing already, and slid back it'd show in front of its feet
    const toLight = Math.hypot(a0.x, a0.y);
    const slide = (LIGHTING.contact * cell * Math.min(1, Math.max(0, (4 * a0.y) / toLight))) / toLight;
    const lift = { x: -a0.x * slide, y: -a0.y * slide };
    // lit from the side, slices lie side by side across the shadow, and thin spikes (crystals,
    // stalagmites) in them are lines that far apart: further than a light px they showed as a comb.
    // lit from the front or back they lie along it, overlapping, so fewer do
    const across = Math.abs(a0.x) / Math.hypot(a0.x, a0.y);
    const slices = t.depth > 0 ? Math.max(2, Math.round(t.depth / (3 * cell)), Math.round((t.depth * across) / cell)) : 0;
    const tilts = shadowTilts(a0, slices ? (2 * t.depth) / ((slices + 1) * t.width) : t.thick / t.width);
    const inset = (Math.abs(tilts[0].tilt) * t.width) / 2;
    let any = false;
    // each copy goes on through ctx's own transform (base) times its own, with 'lighter', and ctx is
    // put back after: setting those once beats a save() and restore() round every copy
    const base = ctx.getTransform();
    const was = { op: ctx.globalCompositeOperation, alpha: ctx.globalAlpha };
    ctx.globalCompositeOperation = 'lighter';
    const put = (m, alpha, sx, sy, sw, sh, dy) => {
      ctx.globalAlpha = alpha;
      ctx.setTransform(base.a * m[0] + base.c * m[1], base.b * m[0] + base.d * m[1], base.a * m[2] + base.c * m[3], base.b * m[2] + base.d * m[3], base.a * m[4] + base.c * m[5] + base.e, base.b * m[4] + base.d * m[5] + base.f);
      ctx.drawImage(this.atlas.canvas, sx, sy, sw, sh, 0, dy, sw, sh);
    };
    // every slice goes the one way, from the light to the middle of its base, and is seen from the
    // one spot: each its own way from its own spot, a light close beside a boulder fanned them out into
    // strips with light between (as one wide thing's parts did, rowMiddles())
    const ay = slices ? t.foot.y - t.depth / 2 : t.foot.y - t.thick / 2;
    const a = slices ? at(ax, ay) : a0;
    const from = light && this.shadowFrom(light, t, each(ax, ay), ax, ay);
    // in perspective a slice further back is drawn bigger too, the more the nearer the light, so near
    // a lamp slices a px apart at the base were further apart out along the shadow, with light
    // between (a fan of strips). there the front slice is swept to the back one on the GPU instead
    // (drawProjected()), every slice between, so its depth is solid however near the lamp
    const sweep = from && slices ? { x: 0, y: -(t.depth - 2 * inset) } : null;
    for (let n = 0; a && n <= (sweep ? 0 : slices); n++) {
      const fy = t.foot.y - inset - (slices ? ((t.depth - 2 * inset) * n) / slices : 0);
      // what stands above its base's top (drawn that far up its picture, so not height), the same for
      // every slice of it. counting what's above each slice instead made
      // the front ones the base's depth too tall, and the shadow that much too long. a thing with no
      // base stands at its feet, moved back to fy
      const up = t.foot.y - t.top - by;
      const above = Math.min(t.rows, up / cell);
      if (above <= 0) continue;
      const len = Math.hypot(a.x, a.y);
      for (const { tilt, alpha } of tilts) {
        // a px across lies down this thick (light px) across the shadow. thinner than LIGHTING.thinnest
        // it's drawn again, nudged across, until the copies fill that much, centred on where it lies
        const thick = Math.abs(a.y - tilt * a.x) / len;
        const spread = Math.max(0, LIGHTING.thinnest - thick);
        const copies = spread > 0 ? Math.min(8, Math.ceil(spread / thick)) : 0;
        for (let c = 0; c <= copies; c++) {
          const o = copies ? (c / copies - 0.5) * spread * cell : 0;
          if (from) {
            // a px of it (i, j), h px up, lands at from + (its spot on the ground - from) / (1 - h /
            // from.z), slid by move. rows near the light's height would land past everything (none of
            // its picture's that high, only the room round it in the atlas), so it's drawn from where
            // it's halfway from its top to the light
            const move = { x: lift.x - (a.y / len) * o, y: lift.y + (a.x / len) * o };
            const k = squash / from.z;
            const top = Math.max(0, Math.ceil((up - (t.height - (t.top || 0) + from.z) / 2 / squash) / cell));
            if (top >= above) continue;
            const m = [
              cell, (from.x + move.x) * k * cell, bx - (from.x + move.x) * k * up + move.x,
              tilt * cell, (from.y + move.y) * k * cell, fy + s0 * tilt - (from.y + move.y) * k * up + move.y,
              0, k * cell, 1 - k * up,
            ];
            const back = sweep && m.map((v, i) => (i === 5 ? v + sweep.y : v));
            if (!landsProjected(m, t.cols, top, above) && !(back && landsProjected(back, t.cols, top, above))) continue;
            ctx.globalAlpha = alpha;
            ctx.setTransform(base);
            ctx.drawProjected(this.atlas.canvas, t.slot.x, t.slot.y + top, t.cols, above - top, 0, top, m, sweep);
            any = true;
            continue;
          }
          const m = [cell, tilt * cell, -a.x * cell, -a.y * cell, t.foot.x + lift.x + s0 + up * a.x - (a.y / len) * o, fy + lift.y + s0 * tilt + up * a.y + (a.x / len) * o];
          if (!lands(m, t.cols, above)) continue;
          put(m, alpha, t.slot.x, t.slot.y, t.cols, above, 0);
          any = true;
        }
      }
    }
    // and its feet where they stand, as far as it slid: hidden under them, but softened they reach the
    // row just under its feet, which the shadow's own softened start left pale (floating)
    const feet = (t.foot.y - by) / cell;
    const rows = Math.min(feet, LIGHTING.contact + 1);
    if (any && slide > 0 && rows > 0 && lands([cell, 0, 0, cell, bx, by + (feet - rows) * cell], t.cols, rows)) {
      put([cell, 0, 0, cell, bx, by], Math.min(1, (slide * toLight) / (LIGHTING.contact * cell)), t.slot.x, t.slot.y + feet - rows, t.cols, rows, feet - rows);
    }
    ctx.setTransform(base);
    ctx.globalCompositeOperation = was.op;
    ctx.globalAlpha = was.alpha;
    return any;
  },

  // thing t's shadow up the faces of walls (faces: boxes, world px) it falls on, on ctx in world
  // positions. a face stands across the shadow's way, so what of it would lie on past a face's foot
  // stands up the face instead, as high as it had height left on reaching it: its picture upright
  // (a face is upright too), moved along the ground as far as reaching the face takes it and down by
  // the height that used up. near a wall all of it stands up it, further off only its top, so the
  // shadow comes along the floor and bends up the wall. layShadow() leaves faces be (cutShadows()'s
  // except). each face's copy is drawn `margin` px past it, so softened its edges stay dark, and is cut
  // only into the faces (cutShadows()'s only). a thing with a base does it from slices of it, its
  // depth climbing the wall too. from a lamp it's bigger the nearer the lamp is (wallSpot())
  layWallShadow(ctx, t, along, cell, faces, margin) {
    if (!t.slot || t.shadow !== 'sprite' || !faces.length) return false;
    const each = typeof along === 'function' ? along : () => along;
    const light = typeof along === 'function' && this.exactShadows() ? along.light : null;
    const ax = t.rowMiddle ?? t.foot.x;
    const bx = t.box.x + t.shift.x;
    const by = t.box.y + t.shift.y;
    // as in layShadow(): only what stands above its base's top is height
    const up = t.foot.y - t.top - by;
    const above = Math.min(t.rows, up / cell);
    if (above <= 0) return false;
    const a0 = each(ax, t.foot.y);
    if (!a0 || a0.y > -0.01) return false;
    // slices close enough that their copies, each a little higher and along, meet, up to a few: each
    // copy runs on down past the face's foot, so they're nested and only the top edge steps
    const slices = t.depth > 0 ? Math.min(6, Math.max(2, Math.ceil((t.depth * Math.max(1, Math.abs(a0.x))) / (-a0.y * cell)))) : 0;
    const was = { op: ctx.globalCompositeOperation, alpha: ctx.globalAlpha };
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 1;
    let any = false;
    for (const w of faces) {
      if (w.y1 > t.foot.y || w.x1 + margin < t.box.x - up * 2 - t.box.w * LIGHTING.widest || w.x0 - margin > t.box.x + t.box.w * (1 + LIGHTING.widest) + up * 2) continue;
      let c = null;
      for (let n = 0; n <= slices; n++) {
        const fy = t.foot.y - (slices ? (t.depth * n) / slices : 0);
        const a = slices ? each(ax, fy) : a0;
        if (!a || a.y > -0.01 || fy < w.y1) continue;
        const spot = this.wallSpot(t, a, light, ax, fy, w.y1, bx, up);
        if (!spot) continue;
        const { x, y } = spot;
        // world px a silhouette px is up the wall
        const px = cell * spot.k;
        // cut to the face (and margin) by drawing only that part of the picture: a canvas clip for
        // each was most of what they cost
        c ??= pastFace(w, faces, margin);
        const x0 = Math.max(x, c.x0);
        const y0 = Math.max(y, c.y0);
        const x1 = Math.min(x + t.cols * px, c.x1);
        const y1 = Math.min(y + above * px, c.y1);
        if (x0 >= x1 || y0 >= y1) continue;
        ctx.drawImage(this.atlas.canvas, t.slot.x + (x0 - x) / px, t.slot.y + (y0 - y) / px, (x1 - x0) / px, (y1 - y0) / px, x0, y0, x1 - x0, y1 - y0);
        any = true;
      }
    }
    ctx.globalCompositeOperation = was.op;
    ctx.globalAlpha = was.alpha;
    return any;
  },

  // where thing t's silhouette goes up a face whose foot is at wy (world px), cast from its slice
  // standing at fy (its box's left at bx, its top up px above its base): { x, y (its top left), k (how
  // big, 1 its own size) }, or null when none of it reaches. a is along (per px of height) at ax, fy.
  // from the sun it's upright, moved along as far as reaching the face takes it and down by the height
  // that used. from point light `light` (when floor shadows are in perspective too, layShadow()) it's
  // as seen from where shadowFrom() says, so bigger the nearer that is, going on up from where its
  // floor shadow meets the face
  wallSpot(t, a, light, ax, fy, wy, bx, up) {
    if (light) {
      const from = this.shadowFrom(light, t, a, ax, fy);
      if (!from || from.y <= fy) return null;
      const k = (from.y - wy) / (from.y - fy);
      if (from.z + k * (t.height - (t.top || 0) - from.z) <= 0) return null;
      return { x: from.x + k * (bx - from.x), y: wy - from.z + k * (from.z - up), k };
    }
    // px of height used up getting from fy to the face's foot
    const climb = (fy - wy) / -a.y;
    if (climb >= up) return null;
    return { x: bx + a.x * climb, y: wy - up + climb, k: 1 };
  },

  // are standing things' floor shadows from lamps laid in perspective (layShadow(), on the GPU)? walls
  // follow them, or the two wouldn't meet. worked out once a frame (build())
  exactShadows() {
    return this.exact ?? false;
  },

  // ---------- shadows up the fronts of things ----------
  // a standing object (a house, a crate, a tree) stands across the floor at its feet like a wall's
  // face, so a shadow reaching it climbs its front (layWallShadow()) rather than going on under it out
  // of sight. its light comes from its feet though (drawThings()), so what each light loses up its
  // front is added up on f.lost (light px, over the light map) and taken off its light there. done
  // round laying the floor's shadows: frontsLit() before, as the light at its feet is wanted from
  // before them, and frontsShaded() after (they share the mask).
  // groups: things lit together on canvas c, each { ox, oy (world px of c's top left), area (light px
  // of c it has, null for all), owner (the light's, which lights none of these), near (the things),
  // along(t) (what layShadow() takes), amount(t) (how much its front gets, facing()), nudge(t) (where
  // its feet's read, nudged()), into(ctx) (ctx to world px there, kept to area; restore() after), soft
  // (light px its shadows are softened over) }
  // shortcut: characters don't take them (others' shadows don't darken them), and a window's patch
  // (drawWindows()) shadows only the floor

  // does thing t's shadow (along as layShadow() takes) climb front w (a face, world px)? as
  // layWallShadow() works it out, a little generously
  climbs(t, along, w) {
    if (w.y1 >= t.foot.y) return false;
    const ax = t.rowMiddle ?? t.foot.x;
    const a = typeof along === 'function' ? along(ax, t.foot.y) : along;
    if (!a || a.y > -0.01) return false;
    const up = t.foot.y - t.top - (t.box.y + t.shift.y);
    const light = typeof along === 'function' && this.exactShadows() ? along.light : null;
    const spot = this.wallSpot(t, a, light, ax, t.foot.y - (t.depth || 0), w.y1, t.box.x + t.shift.x, up);
    if (!spot) return false;
    const room = (t.depth || 0) + 4 * LIGHTING.cell;
    return spot.x - room < w.x1 && spot.x + t.box.w * spot.k + room > w.x0;
  },

  // the things in groups a shadow climbs, each group's as a Map of group to [{ r, by (its casters) }],
  // with the light at their feet stretched up their fronts on the fronts canvas (c's px, w x h), as
  // much as reaches them. null for none
  frontsLit(c, w, h, groups, cell) {
    let plan = null;
    const fc = (this.canvases.fronts ??= lightCanvas()).ctx;
    for (const g of groups) {
      const casters = g.near.filter((t) => t.slot && t.shadow === 'sprite' && t.owner !== g.owner);
      const a = g.area ?? { x: 0, y: 0, w, h };
      for (const r of g.near) {
        if (!r.front || !r.slot || !r.seen || r.owner === g.owner) continue;
        const by = casters.filter((t) => t !== r && this.climbs(t, g.along(t), r.front));
        if (!by.length) continue;
        const n = g.nudge(r);
        const { sx, sy } = this.sampledAt(r, g.ox, g.oy, cell, n.x, n.y);
        const dx = sx - n.x;
        const left = Math.max(a.x, dx);
        const right = Math.min(a.x + a.w, dx + r.cols);
        const top = Math.max(a.y, Math.floor((r.front.face - g.oy) / cell));
        const bottom = Math.min(a.y + a.h, Math.ceil((r.front.y1 - g.oy) / cell));
        if (sy < a.y || sy >= a.y + a.h || left >= right || top >= bottom) continue;
        if (!plan) {
          plan = new Map();
          fitCanvas(this.canvases.fronts, w, h);
          fc.setTransform(1, 0, 0, 1, 0, 0);
          fc.globalCompositeOperation = 'source-over';
          fc.clearRect(0, 0, w, h);
          // a row stretched with smoothing blends in the rows round it
          fc.imageSmoothingEnabled = false;
        }
        fc.globalAlpha = Math.min(1, g.amount(r));
        fc.drawImage(c, left + n.x, sy, right - left, 1, left, top, right - left, bottom - top);
        if (!plan.has(g)) plan.set(g, []);
        plan.get(g).push({ r, by });
      }
    }
    fc.globalAlpha = 1;
    return plan;
  },

  // frontsLit()'s plan: the casters' shadows up those fronts on the mask (left clear after), softened,
  // taking shade of the light there, added onto f.lost
  frontsShaded(plan, w, h, shade, cell, f) {
    if (!plan) return;
    const mask = this.canvases.mask;
    const mc = mask.ctx;
    let any = false;
    for (const [g, list] of plan) {
      const margin = Math.ceil(g.soft * 4 + 1) * cell;
      g.into(mc);
      for (const t of new Set(list.flatMap(({ by }) => by))) {
        const fronts = list.filter(({ by }) => by.includes(t)).map(({ r }) => r.front);
        any = this.layWallShadow(mc, t, g.along(t), cell, fronts, margin) || any;
      }
      mc.restore();
    }
    if (any) {
      const pass = (this.canvases.lostPass ??= lightCanvas());
      fitCanvas(pass, w, h);
      const pc = pass.ctx;
      pc.setTransform(1, 0, 0, 1, 0, 0);
      pc.globalCompositeOperation = 'source-over';
      pc.globalAlpha = 1;
      pc.clearRect(0, 0, w, h);
      // the shadows, softened (only round each group's area, the blur's what costs) and as dark as
      // shade, then the light they take off out of them
      pc.globalAlpha = shade;
      for (const g of plan.keys()) {
        const round = Math.ceil(g.soft * 4);
        pc.filter = g.soft > 0 ? `blur(${g.soft}px)` : 'none';
        const a = g.area ?? { x: 0, y: 0, w, h };
        const x0 = Math.max(0, a.x - round);
        const y0 = Math.max(0, a.y - round);
        const x1 = Math.min(w, a.x + a.w + round);
        const y1 = Math.min(h, a.y + a.h + round);
        if (x1 > x0 && y1 > y0) pc.drawImage(mask.canvas, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
      }
      pc.filter = 'none';
      pc.globalAlpha = 1;
      pc.globalCompositeOperation = 'source-in';
      pc.drawImage(this.canvases.fronts.canvas, 0, 0);
      pc.globalCompositeOperation = 'source-over';
      // onto f.lost, black (none lost) till then
      if (!f.lost) {
        f.lost = (this.canvases.lost ??= lightCanvas());
        fitCanvas(f.lost, f.cols, f.rows);
        f.lost.ctx.setTransform(1, 0, 0, 1, 0, 0);
        f.lost.ctx.globalAlpha = 1;
        f.lost.ctx.globalCompositeOperation = 'copy';
        f.lost.ctx.fillStyle = '#000';
        f.lost.ctx.fillRect(0, 0, f.cols, f.rows);
      }
      const lc = f.lost.ctx;
      lc.globalCompositeOperation = 'lighter';
      for (const g of plan.keys()) {
        const a = g.area ?? { x: 0, y: 0, w, h };
        lc.drawImage(pass.canvas, a.x, a.y, a.w, a.h, (g.ox - f.ox) / cell + a.x, (g.oy - f.oy) / cell + a.y, a.w, a.h);
      }
      lc.globalCompositeOperation = 'source-over';
    }
    mc.setTransform(1, 0, 0, 1, 0, 0);
    mc.clearRect(0, 0, w, h);
  },

  // where standing things' shadows go for a w x h mask: ShadowGL's stand in when it can, or mask
  // itself. done() gives back what cutShadows() takes them out with
  shadowsInto(mask, w, h) {
    const gl = LIGHTING.gpuShadows ? ShadowGL.recorder(w, h, this.atlasFrame) : null;
    if (!gl) return { ctx: mask.ctx, done: () => mask };
    return { ctx: gl.ctx, done: () => ({ canvas: ShadowGL.render(), ctx: gl.ctx }) };
  },

  // buildings' silhouettes' shadows onto mask (its top left w x h) with the walls', which block all
  // the light: laid by lay(ctx) (giving back whether there were any) where shadowsInto() says, then
  // added to mask in one go
  buildingsInto(mask, w, h, lay) {
    const into = this.shadowsInto(mask, w, h);
    if (!lay(into.ctx)) return false;
    const done = into.done();
    if (done === mask) return true;
    const m = mask.ctx;
    m.save();
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.globalCompositeOperation = 'lighter';
    m.globalAlpha = 1;
    m.drawImage(done.canvas, 0, 0, w, h, 0, 0, w, h);
    m.restore();
    return true;
  },

  // takes the shadows drawn on mask (size light px square, from the top left) out of canvas c, by
  // `amount` (1 blocks all the light), edges softened, then clears the mask and puts its world
  // transform back (x0, y0). area ({ x, y, w, h } light px) is optional, the only part of c that has
  // any light: blurring just that (and enough round it for the blur) is the same and much quicker. or
  // a list of them, not overlapping (each light's slot's faces), each with its own soft (light px) if
  // it's softer or crisper than softness.
  // softness: light px its edges are softened over. except: { x, y, w, h } light px of c (not
  // overlapping) left as they are, the tops of walls under standing things' shadows (wallTops()). only:
  // rects like except, the only parts of c changed (walls' faces)
  cutShadows(c, mask, size, amount, x0, y0, cell, area = null, softness = LIGHTING.softness, except = null, only = null) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'destination-out';
    c.globalAlpha = amount;
    if (except?.length) {
      c.save();
      c.beginPath();
      c.rect(0, 0, size.w, size.h);
      for (const r of except) c.rect(r.x, r.y, r.w, r.h);
      c.clip('evenodd');
    }
    if (only) {
      c.save();
      c.beginPath();
      for (const r of only) c.rect(r.x, r.y, r.w, r.h);
      c.clip();
    }
    // areas softened differently: each softness blurs once, all round its areas, kept to them (a blur
    // each was dozens of passes in the castle)
    const bySoft = new Map();
    for (const a of Array.isArray(area) ? area : [area]) {
      const soft = a?.soft ?? softness;
      if (!bySoft.has(soft)) bySoft.set(soft, []);
      bySoft.get(soft).push(a);
    }
    for (const [soft, areas] of bySoft) {
      c.filter = soft > 0 ? `blur(${soft}px)` : 'none';
      const margin = Math.ceil(soft * 4);
      const kept = bySoft.size > 1;
      if (kept) {
        c.save();
        c.beginPath();
        for (const a of areas) c.rect(a.x, a.y, a.w, a.h);
        c.clip();
      }
      for (const a of kept ? [boundsOf(areas)] : areas) {
        const ax = a ? Math.max(0, a.x - margin) : 0;
        const ay = a ? Math.max(0, a.y - margin) : 0;
        const aw = a ? Math.min(size.w, a.x + a.w + margin) - ax : size.w;
        const ah = a ? Math.min(size.h, a.y + a.h + margin) - ay : size.h;
        if (aw > 0 && ah > 0) c.drawImage(mask.canvas, ax, ay, aw, ah, ax, ay, aw, ah);
      }
      if (kept) c.restore();
    }
    if (except?.length) c.restore();
    if (only) c.restore();
    c.filter = 'none';
    c.globalAlpha = 1;
    mask.ctx.setTransform(1, 0, 0, 1, 0, 0);
    mask.ctx.clearRect(0, 0, size.w, size.h);
    mask.ctx.setTransform(1 / cell, 0, 0, 1 / cell, -x0 / cell, -y0 / cell);
  },

  // the tops of low walls in boxes, inside world box `within`, as light px rects of a canvas whose
  // (sx, sy) is world (x0, y0): standing things' shadows don't fall on them (cutShadows()), as they're
  // above where those shadows lie. the tops of walls up to the ceiling get the sky over everything
  // anyway (step 5).
  // shortcut: a thing taller than a low wall would shadow its top a little. it'd need its shadow laid
  // again, from its height above the wall
  wallTops(boxes, within, x0, y0, sx, sy, cell) {
    return boxes.filter((b) => b.tile && !b.ceiling).map((b) => this.lightRect(within, x0, y0, sx, sy, cell, b.x0, b.y0, b.x1, b.face)).filter(Boolean);
  },

  // step 3: sunlight over the light map, minus the shadows, sampled by the things on the way
  drawSun(f, colour, angle, elevation, boxes, things, shade, world) {
    const sun = this.canvases.sun;
    const mask = this.canvases.mask;
    for (const c of [sun, mask]) fitCanvas(c, f.cols, f.rows);
    const c = sun.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
    c.fillStyle = this.stored(colour);
    c.fillRect(0, 0, f.cols, f.rows);
    // a px of height pushes a shadow this far along the ground, away from the sun
    const per = 1 / Math.tan(radians(elevation));
    const away = { x: -Math.cos(angle) * per, y: -Math.sin(angle) * per };
    const size = { w: f.cols, h: f.rows };
    const m = mask.ctx;
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.globalCompositeOperation = 'source-over';
    m.globalAlpha = 1;
    m.clearRect(0, 0, f.cols, f.rows);
    world(m);
    // only the light map's used (the things sample it, and they're on it)
    const mapBox = { x0: f.ox, y0: f.oy, x1: f.ox + f.cols * f.cell, y1: f.oy + f.rows * f.cell };
    // a px of height's shadow, as long as it gets for something t tall
    const along = (t) => {
      const k = Math.min(1, LIGHTING.longestShadow / (per * t.height));
      return { x: away.x * k, y: away.y * k };
    };
    // walls and buildings (their silhouettes) block all of it, standing things Shadows % of it
    let walls = this.fillBoxShadows(m, boxes, null, away);
    walls = this.buildingsInto(mask, f.cols, f.rows, (ctx) => {
      world(ctx);
      let any = false;
      for (const t of things) if (t.blocks) any = this.layShadow(ctx, t, along(t), f.cell, mapBox) || any;
      return any;
    }) || walls;
    if (walls) this.cutShadows(c, mask, size, 1, f.ox, f.oy, f.cell, null, LIGHTING.wallSoftness);
    const toward = { x: Math.cos(angle), y: Math.sin(angle) };
    const sc = this.stripsCtx;
    // in front, its shadows going up the screen, it climbs things' fronts (frontsLit()), so what has a
    // front takes its light from before the shadows, faded in as it comes round in front
    const len = Math.hypot(away.x, away.y);
    const ahead = shade > 0 && len > 0 ? Math.max(0, Math.min(1, -away.y / len / LIGHTING.frontFade)) : 0;
    let fronts = null;
    if (ahead > 0) {
      const amount = (t) => ahead * this.facing(t, toward.x, toward.y, Math.sin(radians(elevation)));
      things.forEach((t, i) => {
        if (!t.front) return;
        const n = this.nudged(t, toward, f.cell);
        this.sample(sc, sun.canvas, f.ox, f.oy, f.cell, t, i, n.x, n.y, amount(t));
      });
      this.flushSamples();
      const group = { ox: f.ox, oy: f.oy, area: null, owner: null, near: things, along, amount, nudge: (t) => this.nudged(t, toward, f.cell), into: (ctx) => { ctx.save(); world(ctx); }, soft: LIGHTING.softness };
      fronts = this.frontsLit(sun.canvas, f.cols, f.rows, [group], f.cell);
    }
    if (shade > 0) {
      let any = false;
      const into = this.shadowsInto(mask, f.cols, f.rows);
      world(into.ctx);
      for (const t of things) {
        if (t.blocks) continue;
        any = this.layShadow(into.ctx, t, along(t), f.cell, mapBox) || any;
      }
      const faces = this.faceRects(boxes, mapBox, f.ox, f.oy, 0, 0, f.cell);
      if (any) this.cutShadows(c, into.done(), size, shade, f.ox, f.oy, f.cell, null, LIGHTING.softness, [...this.wallTops(boxes, mapBox, f.ox, f.oy, 0, 0, f.cell), ...faces]);
      // and up the faces they reach (layWallShadow())
      const walls = boxes.filter((b) => b.tile && b.face < b.y1);
      if (faces.length) {
        let up = false;
        const onWalls = { ctx: mask.ctx, done: () => mask };
        world(onWalls.ctx);
        const margin = Math.ceil(LIGHTING.softness * 4 + 1) * f.cell;
        for (const t of things) if (!t.blocks) up = this.layWallShadow(onWalls.ctx, t, along(t), f.cell, walls, margin) || up;
        if (up) this.cutShadows(c, onWalls.done(), size, shade, f.ox, f.oy, f.cell, boundsOf(faces), LIGHTING.softness, null, faces);
      }
      this.frontsShaded(fronts, f.cols, f.rows, shade, f.cell, f);
    }
    // sampled a little towards the sun, past the thing's own shadow
    things.forEach((t, i) => {
      const n = this.nudged(t, toward, f.cell);
      this.sample(sc, sun.canvas, f.ox, f.oy, f.cell, t, i, n.x, n.y, this.facing(t, toward.x, toward.y, Math.sin(radians(elevation))) * (t.front ? 1 - ahead : 1));
    });
    this.flushSamples();
    const lc = this.canvases.light.ctx;
    lc.setTransform(1, 0, 0, 1, 0, 0);
    lc.globalCompositeOperation = 'lighter';
    lc.drawImage(sun.canvas, 0, 0, f.cols, f.rows, 0, 0, f.cols, f.rows);
    f.sun = { colour, toward, elevation };
  },

  // how much of a light lights thing t's front (step 6): all of it from in front or overhead, less
  // from behind. dx, dy the way to the light along the ground, up how far overhead it is (0 to 1).
  // buildings work theirs out from their own shadow, so get all of it
  // which way, and how far, a px of thing t's height goes along the ground from point light l, for each
  // spot of it (layShadow()): straight away from the light, further the further away it is and the
  // lower the light, or null right under it
  awayFrom(l, t) {
    const away = (x, y) => {
      const ground = Math.hypot(x - l.x, y - l.y);
      if (ground < 3) return null;
      const length = l.z > t.height + 1 ? Math.min(ground / (l.z - t.height), LIGHTING.longestShadow / t.height) : LIGHTING.longestShadow / t.height;
      return { x: ((x - l.x) / ground) * length, y: ((y - l.y) / ground) * length };
    };
    // which light, for shadowFrom()
    away.light = l;
    // a window's spill turns to the sun's way (its patch's, drawWindowBatch()) as the sun comes in
    // through it, so shadows go with the light. faded in by how straight in and how bright it is
    const p = l.window && windowPatch(l);
    if (!p) return away;
    const full = LIGHTING.windowSunFull;
    const straight = Math.min(1, (p.D.x * Math.cos(l.aim) + p.D.y * Math.sin(l.aim) - LIGHTING.windowGrazing) / full);
    const w = straight * Math.min(1, Math.max(...Lighting.outside.sun) / full);
    if (!(w > 0)) return away;
    const most = Math.min(1, LIGHTING.longestShadow / Math.max(1, p.k * t.height));
    const sun = { x: p.D.x * p.k * most, y: p.D.y * p.k * most };
    const turned = (x, y) => {
      const a = away(x, y) ?? { x: 0, y: 0 };
      return { x: a.x + (sun.x - a.x) * w, y: a.y + (sun.y - a.y) * w };
    };
    // seen from further back the more it's the sun's (parallel when wholly), never a jump
    turned.light = { ...l, x: l.x - p.D.x * w * LIGHTING.longestShadow * 4, y: l.y - p.D.y * w * LIGHTING.longestShadow * 4 };
    return turned;
  },

  // where thing t's shadow is cast from by point light l, so that it spreads out from it as a real one
  // does, rather than staying the thing's width: a shadow from a lamp is the thing seen from the lamp,
  // bigger the further from it it lands, on the floor and up a wall alike. a (awayFrom()'s, per px of
  // height) at ground spot x, y says how far its top's shadow lands (kept short of
  // LIGHTING.longestShadow), and from l the shadow lands there exactly. a lamp low or close enough to
  // spread it more than LIGHTING.widest is moved back along the ground, and up, till it doesn't, its
  // top's shadow still landing there. { x, y (ground), z (up) }
  shadowFrom(l, t, a, x, y) {
    if (!a) return null;
    const len = Math.hypot(a.x, a.y);
    const top = t.height - (t.top || 0);
    if (len < 1e-6 || top <= 0) return null;
    const far = Math.max(Math.hypot(x - l.x, y - l.y), (top * len) / (LIGHTING.widest - 1));
    return { x: x - (a.x / len) * far, y: y - (a.y / len) * far, z: top + far / len };
  },

  // light px from thing t's feet its light's sampled at with the light toward ({ x, y }, along the
  // ground), past its own shadow, since facing() is what darkens a side away from the light. a
  // building's is its base. a thing with a base shadows all of it whichever way the light is, so it's
  // in front of it, going round behind it as the light does
  nudged(t, toward, cell) {
    if (t.shadow === 'box') return { x: 0, y: 0 };
    const n = LIGHTING.nudge;
    const behind = t.depth ? Math.min(1, Math.max(0, -toward.y * 3)) : 0;
    const y = t.depth ? n * (1 - behind) - (t.depth / cell + n) * behind : toward.y * n;
    return { x: Math.round(toward.x * n), y: Math.round(y) };
  },

  facing(t, dx, dy, up) {
    if (t.shadow === 'box') return 1;
    const length = Math.hypot(dx, dy) || 1;
    const front = Math.max(up, (dy / length + 1) / 2);
    // a thing with a base (shadowDepth) shows its top too, which faces up whichever side the light is
    const behind = t.depth ? Math.max(LIGHTING.behind, t.depth / t.height) : LIGHTING.behind;
    return behind + (1 - behind) * front;
  },

  // step 4: the lights with shadows or soft sided beams, each on its own square the size of its reach:
  // its glow cut to its beam, minus walls and buildings (all the light), then the things near it sample
  // it, then their own shadows go down (Shadows % of the light), then it's added to the light map.
  // the squares are slots of one canvas (one, and its shadows the same slots of mask), packed in rows,
  // and each step's done for every light before the next: worked out a light at a time on one small
  // canvas, the browser flushed and copied canvases between every light, most of what they cost
  drawOwnLights(f, own, boxes, things, shade) {
    const { cell } = f;
    const squares = own.map((l) => {
      const reach = l.radius + l.length / 2;
      return { l, reach, x0: Math.floor((l.x - reach) / cell) * cell, y0: Math.floor((l.y - reach) / cell) * cell, size: Math.ceil((reach * 2) / cell) + 2 };
    });
    // a window's sky comes in from all of its glass, so its shadows are softer (soft, light px).
    // worked out with the rest: a canvasful of their own cost a sixth of the castle's frame
    for (const s of squares) {
      s.w = s.h = s.size;
      s.soft = s.l.window && s.l.shadows ? LIGHTING.windowSoftness : null;
    }
    // apart by more than a softened shadow's blur reaches (cutShadows()), so none runs into the next
    const gap = Math.ceil(Math.max(LIGHTING.softness, ...squares.map((s) => s.soft ?? 0)) * 4) + 2;
    packSlots(squares, gap, (batch) => this.drawOwnBatch(f, batch, boxes, things, shade));
  },

  // light px rect { x, y, w, h } of a canvas whose (sx, sy) is world (x0, y0), of world box x0..x1,
  // y0..y1 cut to world box `within`, or null if none of it's in it
  lightRect(within, x0, y0, sx, sy, cell, left, top, right, bottom) {
    const l = Math.max(left, within.x0);
    const r = Math.min(right, within.x1);
    const t = Math.max(top, within.y0);
    const b = Math.min(bottom, within.y1);
    return l < r && t < b ? { x: sx + (l - x0) / cell, y: sy + (t - y0) / cell, w: (r - l) / cell, h: (b - t) / cell } : null;
  },

  // the faces of walls in boxes inside world box `within`, as light px rects like wallTops()
  faceRects(boxes, within, x0, y0, sx, sy, cell) {
    return boxes.filter((b) => b.tile && b.face < shownTo(b)).map((b) => this.lightRect(within, x0, y0, sx, sy, cell, b.x0, b.face, b.x1, shownTo(b))).filter(Boolean);
  },

  // a divider's top where it climbs a back wall (box.climbs, y0 to back) is lit as the rest of its top:
  // the light on its first row standing on the floor (back), straight up, in drawOwnBatch()'s squares
  // on ctx. the floor worked out there was behind the back wall, in its shadow
  climbedLight(ctx, squares, boxes, cell) {
    const climbed = boxes.filter((b) => b.climbs && b.back > b.y0);
    if (!climbed.length) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'copy';
    ctx.globalAlpha = 1;
    const smooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    // each { x, y (the row stretched up), w, top (where it goes from, to y) }
    const jobs = [];
    for (const s of squares) {
      if (!s.l.shadows) continue;
      for (const b of climbed) {
        const x0 = Math.max(b.x0, s.x0);
        const x1 = Math.min(b.x1, s.x0 + s.size * cell);
        const y0 = Math.max(b.y0, s.y0);
        if (x0 >= x1 || y0 >= b.back || b.back + cell > s.y0 + s.size * cell) continue;
        const px = (x) => s.sx + Math.round((x - s.x0) / cell);
        const py = (y) => s.sy + Math.round((y - s.y0) / cell);
        jobs.push({ x: px(x0), y: py(b.back), w: px(x1) - px(x0), top: py(y0) });
      }
    }
    if (!jobs.length) {
      ctx.imageSmoothingEnabled = smooth;
      return;
    }
    // the rows copied out first, a row each: drawing a canvas onto itself copies all of it, every time.
    // one whose row an earlier one's already drawn over reads it off the canvas itself, as it changed
    const rows = (this.canvases.climbed ??= lightCanvas());
    fitCanvas(rows, Math.max(...jobs.map((j) => j.w)), jobs.length);
    const rc = rows.ctx;
    rc.setTransform(1, 0, 0, 1, 0, 0);
    rc.globalCompositeOperation = 'source-over';
    rc.globalAlpha = 1;
    rc.clearRect(0, 0, rows.canvas.width, rows.canvas.height);
    jobs.forEach((j, i) => {
      j.direct = jobs.slice(0, i).some((o) => j.y >= o.top && j.y < o.y && j.x < o.x + o.w && j.x + j.w > o.x);
      if (!j.direct) rc.drawImage(ctx.canvas, j.x, j.y, j.w, 1, 0, i, j.w, 1);
    });
    jobs.forEach((j, i) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(j.x, j.top, j.w, j.y - j.top);
      ctx.clip();
      if (j.direct) ctx.drawImage(ctx.canvas, j.x, j.y, j.w, 1, j.x, j.top, j.w, j.y - j.top);
      else ctx.drawImage(rows.canvas, 0, i, j.w, 1, j.x, j.top, j.w, j.y - j.top);
      ctx.restore();
    });
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = smooth;
  },

  // walls' faces in drawOwnBatch()'s squares on ctx (one) get the light that reached the floor at their
  // foot before any shadows (unlit, a copy of ctx then), straight up them, as a face stands there, and
  // then their own shadows (faceShadow()). what was worked out on a face itself was the floor further
  // back, so a flashlight shining past a pillar's side lit its front. a light on a face (a torch) still
  // lights the face round it, and lights without shadows go through walls anyway.
  // shortcut: a building's silhouette (layShadow()) doesn't reach a face under a lamp; give faceShadow()
  // its block if one ever stands in front of a wall
  faceLight(ctx, squares, boxes, cell, unlit) {
    const faces = boxes.filter((b) => b.tile && b.face < shownTo(b));
    const lit = squares.filter((s) => s.l.shadows);
    if (!faces.length || !lit.length) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    const smooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    // which faces of which squares got their foot's light, to have their shadows cut, and then the
    // light round a pillar's side
    const done = [];
    for (const s of lit) {
      const right = s.x0 + s.size * cell;
      const bottom = s.y0 + s.size * cell;
      for (const b of faces) {
        const x0 = Math.max(b.x0, s.x0);
        const x1 = Math.min(b.x1, right);
        const y0 = Math.max(b.face, s.y0);
        const y1 = Math.min(shownTo(b), bottom);
        if (x0 >= x1 || y0 >= y1) continue;
        if (!b.raised && s.l.x >= b.x0 && s.l.x <= b.x1 && s.l.y >= solidFrom(b, b.face) && s.l.y <= b.y1) continue;
        const px = (x) => s.sx + Math.round((x - s.x0) / cell);
        const py = (y) => s.sy + Math.round((y - s.y0) / cell);
        ctx.clearRect(px(x0), py(y0), px(x1) - px(x0), py(y1) - py(y0));
        // past the square, the floor at its foot is past the light's reach
        if (b.y1 + cell <= bottom) ctx.drawImage(unlit.canvas, px(x0), py(b.y1), px(x1) - px(x0), 1, px(x0), py(y0), px(x1) - px(x0), py(y1) - py(y0));
        done.push({ s, b, x0, x1, y0, y1, px, py });
      }
    }
    if (!done.length) {
      ctx.imageSmoothingEnabled = smooth;
      return;
    }
    // then their shadows cut straight out, each face's kept to itself, and crisp: softened, a face's
    // edges paled unless drawn past it, and cutting them only into the faces then cost a tenth of the
    // frame in the cave
    const near = new Map();
    const rects = done.map((d) => ({ x: d.px(d.x0), y: d.py(d.y0), w: d.px(d.x1) - d.px(d.x0), h: d.py(d.y1) - d.py(d.y0) }));
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000';
    ctx.beginPath();
    done.forEach((d, i) => {
      if (!near.has(d.s)) {
        const list = this.nearBoxes(boxes, d.s.l, null);
        near.set(d.s, { list, hulls: list.map((box) => boxShadow(box, d.s.l, null)) });
      }
      // the light px it took its foot's light into, as world px
      const r = rects[i];
      const at = (x, y) => [d.s.x0 + (x - d.s.sx) * cell, d.s.y0 + (y - d.s.sy) * cell];
      const [x0, y0] = at(r.x, r.y);
      const [x1, y1] = at(r.x + r.w, r.y + r.h);
      // points go on the path through the transform set when they're added, so it's set for each
      ctx.setTransform(1 / cell, 0, 0, 1 / cell, d.s.sx - d.s.x0 / cell, d.s.sy - d.s.y0 / cell);
      const n = near.get(d.s);
      faceShadow(ctx, n.list, n.hulls, d.b, d.s.l, null, { x0, y0, x1, y1 });
    });
    ctx.fill();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    // the side light reads the floor with its shadows from a copy, so drawing it doesn't read what
    // it's drawing on. made only once one needs it, as it's rare and the whole canvas
    let copy = null;
    const copied = () => {
      if (copy) return copy;
      copy = this.canvases.faces ??= lightCanvas();
      fitCanvas(copy, ctx.canvas.width, ctx.canvas.height);
      copy.ctx.setTransform(1, 0, 0, 1, 0, 0);
      copy.ctx.globalCompositeOperation = 'copy';
      copy.ctx.drawImage(ctx.canvas, 0, 0);
      return copy;
    };
    for (const { s, b, x0, x1, y0, y1, px, py } of done) {
      const right = s.x0 + s.size * cell;
      const bottom = s.y0 + s.size * cell;
      // a light beside a tall wall (a pillar), behind its front, lights its side and so the corner of
      // its front, as it does an object side on (facing()): the floor beside its side (back to foot)
      // level with the light, where a beam at it lands, fading off along it, a pillar lit round from
      // that side. less the more it's behind rather than beside, and low walls are as they were. not
      // a side with a wall beside its front (a divider meeting a wall across), which has no corner
      ctx.globalCompositeOperation = 'lighter';
      for (const side of b.h >= WALL_HEIGHT ? [-1, 1] : []) {
        const edge = side < 0 ? b.x0 : b.x1;
        const beside = edge + (side * cell);
        if (boxes.some((o) => o.tile && o !== b && beside >= o.x0 && beside < o.x1 && b.y1 - cell >= o.face && b.y1 - cell < o.y1)) continue;
        const dx = (s.l.x - edge) * side;
        const dy = b.y1 - s.l.y;
        const behind = Math.min(1, Math.max(0, dy / TILE)) * (dx / Math.hypot(dx, Math.max(0, dy - (b.y1 - (b.back ?? b.y0)))));
        if (dx <= 0 || !(behind > 0)) continue;
        const sx = edge + side * 2 * cell;
        const sy = Math.max((b.back ?? b.y0) + cell, Math.min(b.y1 - cell, s.l.y));
        if (Math.hypot(sx - s.l.x, sy - s.l.y) > s.l.radius || sx < s.x0 || sx >= right || sy < s.y0 || sy >= bottom || boxes.some((o) => o.tile && sx >= o.x0 && sx < o.x1 && sy >= o.y0 && sy < o.y1)) continue;
        const fade = LIGHTING.faceSideFade / cell;
        for (let j = 0; j < fade; j++) {
          const col = side < 0 ? px(b.x0) + j : px(b.x1) - 1 - j;
          if (col < px(x0) || col >= px(x1)) continue;
          ctx.globalAlpha = LIGHTING.faceSide * behind * (1 - j / fade);
          ctx.drawImage(copied().canvas, px(sx), py(sy), 1, 1, col, py(y0), 1, py(y1) - py(y0));
        }
        ctx.globalAlpha = 1;
      }
    }
    this.beamsUpFaces(ctx, done, cell);
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = smooth;
  },

  // a beam spreads up a face as it spreads across the floor: from the foot up to the light's height,
  // and above that as far as it's widened sideways getting there (its cone), fading off over
  // LIGHTING.faceBeamSoft. a face's light is its foot's stretched up it, so a flashlight held along a
  // wall lit its face to the top with the brightest of its light, right by it: a lit block in a corner.
  // lamps (no cone) still light faces all the way up. done: faceLight()'s faces of each square
  beamsUpFaces(ctx, done, cell) {
    const beams = done.filter((d) => d.s.l.cone !== null && !d.s.l.pool && !(d.s.l.length > 0));
    if (!beams.length) return;
    // alpha 1 above the line (0) to none at it, moved down to each column's line
    const soft = LIGHTING.faceBeamSoft / cell;
    const fade = ctx.createLinearGradient(0, -soft, 0, 0);
    fade.addColorStop(0, '#000');
    fade.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = fade;
    for (const { s, b, x0, x1, y0, y1, px, py } of beams) {
      const { l } = s;
      const spread = Math.tan(Math.min(l.cone, radians(170)) / 2);
      for (let c = px(x0); c < px(x1); c++) {
        const x = s.x0 + (c - s.sx + 0.5) * cell;
        const line = s.sy + (b.y1 - l.z - Math.hypot(x - l.x, b.y1 - l.y) * spread - s.y0) / cell;
        if (line <= py(y0)) continue;
        ctx.setTransform(1, 0, 0, 1, 0, line);
        ctx.fillRect(c, py(y0) - line, 1, Math.min(line, py(y1)) - py(y0));
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  },

  // drawOwnLights()'s squares, each { l, reach, x0, y0 (world px of its top left), size, sx, sy (its
  // slot), soft (light px its shadows are softened over, or null for LIGHTING's softness and
  // wallSoftness) }
  drawOwnBatch(f, squares, boxes, things, shade) {
    const { cell } = f;
    // each square's own softness, as cutShadows()'s areas, if any has one (or null: all the same)
    const softAreas = (normal, list = squares) => (squares.some((s) => s.soft) ? list.map((s) => ({ x: s.sx, y: s.sy, w: s.size, h: s.size, soft: s.soft ?? normal })) : null);
    // how much of light l lights thing t's front (facing())
    const facingLamp = (l, t) => {
      const dx = l.x - t.foot.x;
      const dy = l.y - t.foot.y;
      const up = l.owner === t.owner ? 1 : Math.sin(Math.atan2(l.z, Math.hypot(dx, dy)));
      return this.facing(t, dx, dy, up);
    };
    const one = this.canvases.one;
    const mask = this.canvases.mask;
    const w = Math.max(...squares.map((s) => s.sx + s.size)) + 1;
    const h = Math.max(...squares.map((s) => s.sy + s.size)) + 1;
    for (const c of [one, mask]) {
      fitCanvas(c, w, h);
      c.ctx.setTransform(1, 0, 0, 1, 0, 0);
      c.ctx.globalCompositeOperation = 'source-over';
      c.ctx.globalAlpha = 1;
      c.ctx.clearRect(0, 0, w, h);
    }
    const oc = one.ctx;
    const mc = mask.ctx;
    // ctx kept to square s's slot, in world positions there. restore() after
    const into = (ctx, s) => {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.beginPath();
      ctx.rect(s.sx, s.sy, s.size, s.size);
      ctx.clip();
      ctx.setTransform(1 / cell, 0, 0, 1 / cell, s.sx - s.x0 / cell, s.sy - s.y0 / cell);
    };
    // spotlights' gobos in their colours first, side by side, so the tints canvas is done before it's read
    const pools = squares.filter((s) => s.l.pool);
    let along = 0;
    for (const s of pools) {
      s.at = along;
      along += lightGobo(s.l).w;
    }
    if (pools.length) {
      fitCanvas(this.canvases.tints, along, Math.max(...pools.map((s) => lightGobo(s.l).h)));
      for (const s of pools) this.tinted(lightGobo(s.l), [this.stored(s.l.rgb)], s.at);
    }
    const all = { w, h };
    let walls = false;
    for (const s of squares) {
      into(oc, s);
      oc.globalCompositeOperation = 'lighter';
      if (s.l.pool) this.drawPool(oc, s.l, s.at);
      else this.drawLight(oc, s.l, true);
      oc.restore();
      if (!s.l.shadows) continue;
      into(mc, s);
      walls = this.fillBoxShadows(mc, boxes, s.l, null) || walls;
      mc.restore();
    }
    // buildings' silhouettes block all of it too
    walls = this.buildingsInto(mask, w, h, (ctx) => {
      let any = false;
      for (const s of squares) {
        if (!s.l.shadows) continue;
        into(ctx, s);
        // its square's all that's used of it (into())
        const square = { x0: s.x0, y0: s.y0, x1: s.x0 + s.size * cell, y1: s.y0 + s.size * cell };
        for (const t of things) {
          if (!t.blocks || t.owner === s.l.owner || Math.hypot(t.foot.x - s.l.x, t.foot.y - s.l.y) >= s.reach + t.box.w / 2) continue;
          any = this.layShadow(ctx, t, this.awayFrom(s.l, t), cell, square) || any;
        }
        ctx.restore();
      }
      return any;
    }) || walls;
    // beams cut to their soft sides. bars' masks are all drawn first, in the same slots of a canvas of
    // their own, so it's only read once it's done
    const beams = squares.filter((s) => s.l.cone !== null && !s.l.pool);
    const bars = oc.createConicGradient ? beams.filter((s) => beamEnds(s.l).length > 1) : [];
    if (bars.length) {
      this.beamMask ??= lightCanvas();
      fitCanvas(this.beamMask, w, h);
      const bc = this.beamMask.ctx;
      bc.setTransform(1, 0, 0, 1, 0, 0);
      bc.globalCompositeOperation = 'source-over';
      bc.globalAlpha = 1;
      bc.clearRect(0, 0, w, h);
      for (const s of bars) {
        into(bc, s);
        this.barMask(bc, s.l);
        bc.restore();
      }
    }
    for (const s of beams) {
      into(oc, s);
      this.cutBeam(oc, s.l, { canvas: this.beamMask?.canvas, x: s.sx, y: s.sy, w: s.size, h: s.size });
      oc.restore();
    }
    // faces start from the light at their foot before any shadows (faceLight())
    const unlit = this.canvases.unlit ??= lightCanvas();
    if (boxes.some((b) => b.tile && b.face < b.y1)) {
      fitCanvas(unlit, w, h);
      unlit.ctx.setTransform(1, 0, 0, 1, 0, 0);
      unlit.ctx.globalCompositeOperation = 'copy';
      unlit.ctx.drawImage(one.canvas, 0, 0, w, h, 0, 0, w, h);
    }
    if (walls) this.cutShadows(oc, mask, all, 1, 0, 0, cell, softAreas(LIGHTING.wallSoftness), LIGHTING.wallSoftness);
    this.faceLight(oc, squares, boxes, cell, unlit);
    this.climbedLight(oc, squares, boxes, cell);
    const sc = this.stripsCtx;
    for (const s of squares) {
      const l = s.l;
      const area = { x: s.sx, y: s.sy, w: s.size, h: s.size };
      s.near = [];
      things.forEach((t, i) => {
        if (Math.hypot(t.foot.x - l.x, t.foot.y - l.y) >= s.reach + t.box.w / 2) return;
        s.near.push(t);
        // a building's own lights (windows, signs) shine out of it, not onto its wall
        if (t.shadow === 'box' && t.owner === l.owner) return;
        this.sample(sc, one.canvas, s.x0 - s.sx * cell, s.y0 - s.sy * cell, cell, t, i, 0, 0, facingLamp(l, t), area);
      });
    }
    this.flushSamples();
    if (shade > 0) {
      const lit = squares.filter((s) => s.l.shadows);
      // the fronts their shadows climb, from the light at their feet now (frontsLit())
      const none = { x: 0, y: 0 };
      const fronts = this.frontsLit(one.canvas, w, h, lit.map((s) => ({
        ox: s.x0 - s.sx * cell, oy: s.y0 - s.sy * cell, area: { x: s.sx, y: s.sy, w: s.size, h: s.size }, owner: s.l.owner, near: s.near,
        along: (t) => this.awayFrom(s.l, t), amount: (t) => facingLamp(s.l, t), nudge: () => none, into: (ctx) => into(ctx, s), soft: s.soft ?? LIGHTING.softness,
      })), cell);
      let any = false;
      const sprites = this.shadowsInto(mask, w, h);
      for (const s of squares) {
        const l = s.l;
        if (!l.shadows) continue;
        into(sprites.ctx, s);
        // its square's all that's used of it (into())
        const square = { x0: s.x0, y0: s.y0, x1: s.x0 + s.size * cell, y1: s.y0 + s.size * cell };
        for (const t of s.near) {
          if (t.owner === l.owner || t.shadow !== 'sprite') continue;
          any = this.layShadow(sprites.ctx, t, this.awayFrom(l, t), cell, square) || any;
        }
        sprites.ctx.restore();
      }
      const box = (s) => ({ x0: s.x0, y0: s.y0, x1: s.x0 + s.size * cell, y1: s.y0 + s.size * cell });
      const faces = new Map(lit.map((s) => [s, this.faceRects(boxes, box(s), s.x0, s.y0, s.sx, s.sy, cell)]));
      const tops = lit.flatMap((s) => this.wallTops(boxes, box(s), s.x0, s.y0, s.sx, s.sy, cell));
      if (any) this.cutShadows(oc, sprites.done(), all, shade, 0, 0, cell, softAreas(LIGHTING.softness), LIGHTING.softness, [...tops, ...[...faces.values()].flat()]);
      // and up the faces they reach, cut into each light's faces that got any. on the mask itself: a few
      // copies, where a second go on the GPU cost more than they did
      const onWalls = { ctx: mask.ctx, done: () => mask };
      const up = [];
      for (const s of lit) {
        if (!faces.get(s).length) continue;
        const b = box(s);
        const walls = boxes.filter((o) => o.tile && o.face < o.y1 && o.x1 > b.x0 && o.x0 < b.x1 && o.y1 > b.y0 && o.face < b.y1);
        let got = false;
        const margin = Math.ceil((s.soft ?? LIGHTING.softness) * 4 + 1) * cell;
        into(onWalls.ctx, s);
        for (const t of s.near) {
          if (t.owner !== s.l.owner && t.shadow === 'sprite') got = this.layWallShadow(onWalls.ctx, t, this.awayFrom(s.l, t), cell, walls, margin) || got;
        }
        onWalls.ctx.restore();
        if (got) up.push({ rects: faces.get(s), soft: s.soft });
      }
      if (up.length) this.cutShadows(oc, onWalls.done(), all, shade, 0, 0, cell, up.map((u) => ({ ...boundsOf(u.rects), soft: u.soft ?? undefined })), LIGHTING.softness, null, up.flatMap((u) => u.rects));
      this.frontsShaded(fronts, w, h, shade, cell, f);
    }
    const lc = this.canvases.light.ctx;
    lc.setTransform(1, 0, 0, 1, 0, 0);
    lc.globalCompositeOperation = 'lighter';
    for (const s of squares) lc.drawImage(one.canvas, s.sx, s.sy, s.size, s.size, (s.x0 - f.ox) / cell, (s.y0 - f.oy) / cell, s.size, s.size);
  },

  // the halos of the lights on things that are drawn (drawThings()), each worked out on the light map's
  // own pixels in a slot of the halos canvas, packed in rows 2 px apart. a Map of light to { sx, sy (its
  // slot), x, y (where it goes, light px), w, h }
  haloSlots(f, things, lights) {
    const { cell } = f;
    const owners = new Set(things.filter((t) => t.slot).map((t) => t.owner));
    const slots = new Map();
    const W = 1024;
    let sx = 1;
    let sy = 1;
    let rowH = 0;
    for (const l of lights) {
      if (!owners.has(l.owner) || l.glow <= 0 || l.glowSize <= 0) continue;
      const r = l.glowSize + l.length / 2;
      const x = Math.max(0, Math.floor((l.x - r - f.ox) / cell) - 1);
      const y = Math.max(0, Math.floor((l.y - l.z - r - f.oy) / cell) - 1);
      const w = Math.min(f.cols, Math.ceil((l.x + r - f.ox) / cell) + 1) - x;
      const h = Math.min(f.rows, Math.ceil((l.y - l.z + r - f.oy) / cell) + 1) - y;
      if (w <= 0 || h <= 0 || w + 2 > W) continue;
      if (sx + w + 1 > W) {
        sx = 1;
        sy += rowH + 2;
        rowH = 0;
      }
      slots.set(l, { sx, sy, x, y, w, h });
      sx += w + 2;
      rowH = Math.max(rowH, h);
    }
    const c = this.canvases.halos;
    fitCanvas(c, W, sy + rowH + 2);
    const hc = c.ctx;
    hc.setTransform(1, 0, 0, 1, 0, 0);
    hc.globalAlpha = 1;
    hc.globalCompositeOperation = 'source-over';
    hc.clearRect(0, 0, W, sy + rowH + 2);
    for (const [l, s] of slots) {
      hc.save();
      hc.beginPath();
      hc.rect(s.sx, s.sy, s.w, s.h);
      hc.clip();
      // the world moved so the light px at s.x, s.y lands on the slot's corner
      hc.setTransform(1 / cell, 0, 0, 1 / cell, s.sx - s.x - f.ox / cell, s.sy - s.y - f.oy / cell);
      hc.globalCompositeOperation = 'lighter';
      this.drawHalo(hc, l);
      hc.restore();
    }
    return slots;
  },

  // step 6: each thing's light over its silhouette, then its rim light, glowing paint and halos
  // lc, gc and ec are the light map's, glow's and glowing paint's sharp copies (f.sharp of their pixels
  // across one of the light map's, build())
  drawThings(f, things, lights, world, ambient, sky, { lc, gc, ec }) {
    const { cell } = f;
    const a = f.settings;
    const k = f.sharp;
    // where thing t goes on the sharp copies, moved by its shift back to where it's drawn
    const place = (t) => ({ x: ((t.box.x + t.shift.x - f.ox) * k) / cell, y: ((t.box.y + t.shift.y - f.oy) * k) / cell });
    // things' own lights' halos, on the light map's own pixels as they always have been, each in a slot
    // of the halos canvas, all of them first, so putting them on the sharp copy below only reads it
    // (working each one out between putting things down had the browser flushing canvases every light)
    const halos = k > 1 ? this.haloSlots(f, things, lights) : null;
    const { thing, average, rim, bloom } = this.canvases;
    const strips = this.canvases.strips.canvas;
    const core = this.canvases.core.canvas;
    const glowAtlas = this.glowAtlas.canvas;
    // each thing's light, rim and bloom are worked out first, all of them at once, in their slots of
    // the atlas (drawSilhouettes()), then put down back to front. working each one out on a little
    // canvas of its own between putting the last one down had the browser copying canvases over and
    // over, and it was most of the time the light took
    const W = this.atlas.width;
    const H = this.atlasRows;
    for (const c of [thing, rim, bloom]) fitCanvas(c, W, H);
    fitCanvas(average, 64, things.length * 3);
    for (const c of [thing, rim, bloom, average]) {
      c.ctx.setTransform(1, 0, 0, 1, 0, 0);
      c.ctx.globalAlpha = 1;
      c.ctx.globalCompositeOperation = 'source-over';
      c.ctx.clearRect(0, 0, c.canvas.width, c.canvas.height);
    }
    const tc = thing.ctx;
    const ac = average.ctx;
    const rc = rim.ctx;
    // its feet's light, averaged into a few pixels so a thin shadow crossing its feet doesn't stripe
    // it: two for a character or tree (the sides nearer and further from a light), one every six light
    // pixels along a building's front. then stretched over it smoothly. each is put in three rows and
    // stretched from the middle one, or stretching it would blend in the rows round it. only things on
    // the light map: the rest are about for their shadows
    const lit = things.filter((t) => t.slot && t.seen && t.shadow !== 'none');
    const row = new Map(things.map((t, i) => [t, i]));
    const across = (t) => (t.shadow === 'box' ? Math.max(2, Math.min(64, Math.round(t.cols / 6))) : 2);
    ac.imageSmoothingEnabled = true;
    ac.imageSmoothingQuality = 'high';
    // a building's from inside its base's sides (LIGHTING.frontInset)
    const inset = (t) => (t.shadow === 'box' ? Math.min(LIGHTING.frontInset, Math.floor(t.cols / 4)) : 0);
    for (const t of lit) for (let k = 0; k < 3; k++) ac.drawImage(strips, inset(t), row.get(t), t.cols - 2 * inset(t), 1, 0, row.get(t) * 3 + k, across(t), 1);
    // no darker than the darkest it gets (build() puts that on the light map before the things)
    ac.globalCompositeOperation = 'lighten';
    ac.fillStyle = this.stored(LIGHTING.floor);
    ac.fillRect(0, 0, 64, things.length * 3);
    ac.globalCompositeOperation = 'source-over';
    tc.imageSmoothingEnabled = true;
    for (const t of lit) tc.drawImage(average.canvas, 0, row.get(t) * 3 + 1, across(t), 1, t.slot.x, t.slot.y, t.cols, t.rows);
    tc.imageSmoothingEnabled = false;
    // less what the lights lost up their fronts under shadows climbing them (f.lost, frontsShaded()),
    // no more than they have there (darken) and never below the darkest it gets. black (none lost)
    // everywhere else, so every other thing's light is left as it was
    const climbed = f.lost ? lit.filter((t) => t.front) : [];
    if (climbed.length) {
      const lost = (this.canvases.lostAtlas ??= lightCanvas());
      fitCanvas(lost, W, H);
      const xc = lost.ctx;
      xc.setTransform(1, 0, 0, 1, 0, 0);
      xc.globalAlpha = 1;
      xc.globalCompositeOperation = 'copy';
      xc.fillStyle = '#000';
      xc.fillRect(0, 0, W, H);
      xc.globalCompositeOperation = 'source-over';
      for (const t of climbed) xc.drawImage(f.lost.canvas, (t.box.x - f.ox) / cell, (t.box.y - f.oy) / cell, t.cols, t.rows, t.slot.x, t.slot.y, t.cols, t.rows);
      xc.globalCompositeOperation = 'darken';
      xc.drawImage(thing.canvas, 0, 0, W, H, 0, 0, W, H);
      xc.globalCompositeOperation = 'source-over';
      tc.globalCompositeOperation = 'difference';
      tc.drawImage(lost.canvas, 0, 0, W, H, 0, 0, W, H);
      tc.globalCompositeOperation = 'lighten';
      tc.fillStyle = this.stored(LIGHTING.floor);
      for (const t of climbed) tc.fillRect(t.slot.x, t.slot.y, t.cols, t.rows);
      tc.globalCompositeOperation = 'source-over';
    }
    // a building's front is its bottom shadowHeight px, and above that is roof, which gets the sky. a
    // gable end facing us rises to a point in the middle, so the roof's cut along its slopes, a column
    // at a time (on the art grid)
    tc.fillStyle = this.stored(ambient.map((c, i) => Math.max(LIGHTING.floor[i], c + (sky.sun?.[i] ?? 0) * 0.85)));
    for (const t of lit) {
      if (t.roofAt === null || t.roofAt === undefined) continue;
      const roof = (rise) => Math.max(0, Math.round((t.roofAt - rise - t.box.y) / cell));
      if (!t.gable) {
        tc.fillRect(t.slot.x, t.slot.y, t.cols, roof(0));
        continue;
      }
      for (let c = 0; c < t.cols; c++) {
        const across = Math.abs(t.box.x + (c + 0.5) * cell - t.foot.x) / (t.width / 2);
        tc.fillRect(t.slot.x + c, t.slot.y, 1, roof(t.gable * Math.max(0, 1 - across)));
      }
    }
    // only on them (destination-in clears all the rest of the canvas, so it's done once for them all)
    tc.globalCompositeOperation = 'destination-in';
    tc.drawImage(core, 0, 0);
    tc.globalCompositeOperation = 'source-over';
    // rims (rimOf()): their colour, minus their silhouette moved a px towards the light, on them
    const rims = a.lightRim > 0 ? lit.filter((t) => t.shadow === 'sprite' && (t.rim = this.rimOf(t, lights, f))) : [];
    for (const t of rims) {
      rc.fillStyle = t.rim.fill;
      rc.fillRect(t.slot.x, t.slot.y, t.cols, t.rows);
    }
    rc.globalCompositeOperation = 'destination-out';
    for (const t of rims) rc.drawImage(core, t.slot.x, t.slot.y, t.cols, t.rows, t.slot.x - t.rim.sx, t.slot.y - t.rim.sy, t.cols, t.rows);
    rc.globalCompositeOperation = 'destination-in';
    if (rims.length) rc.drawImage(core, 0, 0);
    rc.globalCompositeOperation = 'source-over';
    // glowing paint blooms a light pixel out round itself, the corners too, fainter, so a lone glowing
    // pixel blooms round instead of into a plus (which reads as a sparkle)
    const glows = things.filter((t) => t.slot && t.seen && t.drawGlow && t.flicker > 0.01);
    if (glows.length) {
      const bc = bloom.ctx;
      bc.globalCompositeOperation = 'lighter';
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        bc.globalAlpha = dx && dy ? 0.15 : 0.3;
        bc.drawImage(glowAtlas, 0, 0, W, H, dx, dy, W, H);
      }
      bc.globalAlpha = 1;
      bc.globalCompositeOperation = 'source-over';
    }
    // fire (fire.js) is glowing paint too, painted
    // in among the things by where it stands, so whatever's in front of it hides it
    const loose = Fires.loose(f.view);
    let painted = 0;
    const paintLoose = (until) => {
      for (; painted < loose.length && loose[painted].y < until; painted++) {
        ec.setTransform(k / cell, 0, 0, k / cell, (-f.ox * k) / cell, (-f.oy * k) / cell);
        ec.globalCompositeOperation = 'source-over';
        ec.globalAlpha = 1;
        loose[painted].draw(ec);
        const b = loose[painted].box;
        if (b) GlowMarks.mark('emit', b.x - cell, b.y - cell, b.w + 2 * cell, b.h + 2 * cell);
        else GlowMarks.mark('emit', -1e9, -1e9, 2e9, 2e9);
      }
    };
    // arrows, swings, drops and remains (loose()) hide what glowed behind them so far, and what glows
    // in front of them still goes over them, like the things
    const cuts = f.loose ?? [];
    let cut = 0;
    const cutLoose = (until) => {
      const from = cut;
      while (cut < cuts.length && cuts[cut].y < until) cut++;
      if (cut === from) return;
      // only the ones over something glowing, out of the canvases with something there
      const over = (i, which) => GlowMarks.any(which, i.box.x - cell, i.box.y - cell, i.box.w + 2 * cell, i.box.h + 2 * cell);
      const items = cuts.slice(from, cut).filter((i) => over(i, 'glow') || over(i, 'emit'));
      const ctxs = [[gc, 'glow'], [ec, 'emit']].filter(([, which]) => items.some((i) => over(i, which))).map(([c]) => c);
      if (items.length && ctxs.length) this.cutOut(items, f, ctxs);
    };
    // the bits of wall in front of each thing (wallsInFront() in tilemap.js), and the light map before
    // the things to put back over its light there, as the walls are drawn back over it. something on a
    // wall (a sign) is part of it
    const hidden = new Map();
    if (f.walls) {
      for (const t of lit) {
        if (!(t.owner instanceof Character) && f.map.standsOnWall(t.owner)) continue;
        const x0 = t.box.x + t.shift.x;
        const y0 = t.box.y + t.shift.y;
        const box = { x0, y0, x1: x0 + t.box.w, y1: y0 + t.box.h };
        const walls = f.map.wallsInFront(box, t.foot.y);
        if (walls.length) hidden.set(t, walls);
      }
    }
    const unlit = this.canvases.unlit;
    if (hidden.size) {
      fitCanvas(unlit, f.cols * k, f.rows * k);
      unlit.ctx.setTransform(1, 0, 0, 1, 0, 0);
      unlit.ctx.globalCompositeOperation = 'copy';
      unlit.ctx.drawImage(lc.canvas, 0, 0, f.cols * k, f.rows * k, 0, 0, f.cols * k, f.rows * k);
      unlit.ctx.globalCompositeOperation = 'source-over';
    }
    for (const t of things) {
      paintLoose(t.foot.y);
      cutLoose(t.foot.y);
      if (!t.slot) continue;
      const at = place(t);
      const w = t.cols * k;
      const h = t.rows * k;
      const { x, y } = t.slot;
      if (t.seen && t.shadow !== 'none') {
        lc.setTransform(1, 0, 0, 1, 0, 0);
        lc.globalCompositeOperation = 'source-over';
        lc.drawImage(thing.canvas, x, y, t.cols, t.rows, at.x, at.y, w, h);
        if (t.rim) {
          lc.globalCompositeOperation = 'lighter';
          lc.drawImage(rim.canvas, x, y, t.cols, t.rows, at.x, at.y, w, h);
          t.rim = null;
        }
        // walls in front of it hide its light too (the light map's opaque, so this replaces it)
        lc.globalCompositeOperation = 'source-over';
        for (const r of hidden.get(t) ?? []) {
          const rx = Math.round(((r.x0 - f.ox) * k) / cell);
          const ry = Math.round(((r.y0 - f.oy) * k) / cell);
          const rw = Math.round(((r.x1 - f.ox) * k) / cell) - rx;
          const rh = Math.round(((r.y1 - f.oy) * k) / cell) - ry;
          if (rw > 0 && rh > 0) lc.drawImage(unlit.canvas, rx, ry, rw, rh, rx, ry, rw, rh);
        }
        // whatever glowed behind it is hidden by it
        const bx = t.box.x + t.shift.x - cell;
        const by = t.box.y + t.shift.y - cell;
        for (const [c, which] of [[gc, 'glow'], [ec, 'emit']]) {
          if (!GlowMarks.any(which, bx, by, (t.cols + 2) * cell, (t.rows + 2) * cell)) continue;
          c.setTransform(1, 0, 0, 1, 0, 0);
          c.globalCompositeOperation = 'destination-out';
          c.drawImage(this.atlas.canvas, x, y, t.cols, t.rows, at.x, at.y, w, h);
        }
      }
      // glowing paint goes over it in its lit colours, as bright as its light is now (off by day for
      // night lights), with its bloom round it in the glow
      if (t.seen && t.drawGlow && t.flicker > 0.01) {
        ec.setTransform(1, 0, 0, 1, 0, 0);
        ec.globalCompositeOperation = 'source-over';
        ec.globalAlpha = t.flicker;
        ec.drawImage(glowAtlas, x, y, t.cols, t.rows, at.x, at.y, w, h);
        GlowMarks.mark('emit', t.box.x + t.shift.x - cell, t.box.y + t.shift.y - cell, (t.cols + 2) * cell, (t.rows + 2) * cell);
        GlowMarks.mark('glow', t.box.x + t.shift.x - 2 * cell, t.box.y + t.shift.y - 2 * cell, (t.cols + 4) * cell, (t.rows + 4) * cell);
        ec.globalAlpha = 1;
        gc.setTransform(1, 0, 0, 1, 0, 0);
        gc.globalCompositeOperation = 'lighter';
        gc.globalAlpha = t.flicker;
        gc.drawImage(bloom.canvas, x - 1, y - 1, t.cols + 2, t.rows + 2, at.x - k, at.y - k, w + 2 * k, h + 2 * k);
        // only round it, not over it, which would wash its colours out to white
        gc.globalAlpha = 1;
        gc.globalCompositeOperation = 'destination-out';
        gc.drawImage(glowAtlas, x, y, t.cols, t.rows, at.x, at.y, w, h);
      }
      // its windows' views (on the glowing paint, so things in front hide them), and its own lights'
      // halos in front of it, but not over the walls in front of it (a flashlight behind a wall)
      const behind = lights.some((l) => l.owner === t.owner && l.glow > 0) ? hidden.get(t) : null;
      if (behind) {
        gc.save();
        gc.setTransform(1, 0, 0, 1, 0, 0);
        gc.beginPath();
        gc.rect(0, 0, gc.canvas.width, gc.canvas.height);
        for (const r of behind) {
          const rx = Math.round(((r.x0 - f.ox) * k) / cell);
          const ry = Math.round(((r.y0 - f.oy) * k) / cell);
          gc.rect(rx, ry, Math.round(((r.x1 - f.ox) * k) / cell) - rx, Math.round(((r.y1 - f.oy) * k) / cell) - ry);
        }
        gc.clip('evenodd');
      }
      for (const l of lights) {
        if (l.owner !== t.owner) continue;
        this.drawWindowView(ec, l, f, k);
        GlowMarks.markView(l, cell);
        GlowMarks.markHalo(l, cell);
        const halo = halos?.get(l);
        if (halo) {
          gc.setTransform(1, 0, 0, 1, 0, 0);
          gc.globalCompositeOperation = 'lighter';
          gc.drawImage(this.canvases.halos.canvas, halo.sx, halo.sy, halo.w, halo.h, halo.x * k, halo.y * k, halo.w * k, halo.h * k);
        } else if (!halos) {
          world(gc);
          gc.globalCompositeOperation = 'lighter';
          this.drawHalo(gc, l);
        }
      }
      if (behind) gc.restore();
    }
    paintLoose(Infinity);
    cutLoose(Infinity);
  },

  // a bright edge on the side of a character, tree or post facing the strongest light behind or beside
  // it (its front's darker from it, facing()), one light pixel wide, inside its outline: which way the
  // light is { sx, sy } and its fill, or null for none (drawn in drawThings())
  rimOf(t, lights, f) {
    let best = null;
    let bestAmount = 0.08;
    for (const l of lights) {
      if (l.owner === t.owner) continue;
      const dx = l.x - t.foot.x;
      const dy = l.y - t.foot.y;
      const ground = Math.hypot(dx, dy);
      const reach = l.radius + l.length / 2;
      if (ground >= reach) continue;
      if (l.cone !== null) {
        const off = Math.abs(((Math.atan2(-dy, -dx) - l.aim + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        if (off > l.cone / 2) continue;
      }
      const behind = 1 - this.facing(t, dx, dy, Math.sin(Math.atan2(l.z, ground)));
      const amount = Math.max(...l.rgb) * lightFade(ground / reach) * behind;
      if (amount > bestAmount) {
        best = l;
        bestAmount = amount;
      }
    }
    const sun = f.sun;
    if (sun && f.settings.lightShadows > 0) {
      const amount = Math.max(...sun.colour) * (1 - this.facing(t, sun.toward.x, sun.toward.y, Math.sin(radians(sun.elevation)))) * 0.6;
      if (amount > bestAmount) {
        best = { x: t.foot.x + sun.toward.x * 1000, y: t.foot.y + sun.toward.y * 1000, z: 1000 * Math.tan(radians(sun.elevation)), rgb: sun.colour };
        bestAmount = amount;
      }
    }
    if (!best) return null;
    // which way the light is on screen from the thing's middle, to the nearest of 8
    const mx = t.foot.x;
    const my = t.foot.y - t.height / 2;
    const angle = Math.atan2(best.y - best.z - my, best.x - mx);
    const sx = Math.round(Math.cos(angle));
    const sy = Math.round(Math.sin(angle));
    const brightest = Math.max(...best.rgb, 0.001);
    return { sx, sy, fill: this.stored(best.rgb.map((c) => (c / brightest) * Math.min(1, bestAmount * 1.6)), Math.min(1, f.settings.lightRim / 100)) };
  },
};

// ---------- the Lights boxes ----------

// every light setting's row in the Lights boxes, like ATMOSPHERE_SETTINGS (atmosphere.js explains the
// parts). options is a picker of a fixed list. placed ones are only for one light on the map
const LIGHT_SETTINGS = [
  { tab: 'Light', key: 'colour', label: 'Colour', colour: true, tip: 'Its colour. Lights add up like real ones: red and blue make purple, red, green and blue make white' },
  { tab: 'Light', key: 'strength', label: 'Brightness', min: 0, max: 3, step: 0.05, tip: 'How bright its middle is. Above 1 its middle gets bigger and whiter' },
  { tab: 'Light', key: 'radius', label: 'Reach', min: 16, max: 600, step: 2, unit: 'px', tip: 'How far along the ground it reaches' },
  { tab: 'Light', key: 'shadows', label: 'Shadows', tick: 'casts shadows', tip: 'Walls, buildings and anything standing block it. Untick for small glows that would cost too much' },
  { tab: 'Light', key: 'night', label: 'Night', tick: 'only on in the dark', tip: 'Fades in at dusk and out at dawn, like street lamps and windows' },
  { tab: 'Shape', key: 'length', label: 'Length', min: 0, max: 480, step: 2, unit: 'px', tip: 'Makes it a bar of light this long: a neon tube, a strip light, a row of windows. 0 is a point' },
  { tab: 'Shape', key: 'angle', label: 'Lies at', min: 0, max: 175, step: 5, unit: '°', tip: 'Which way a bar lies. 0 is across, 90 up and down' },
  { tab: 'Shape', key: 'cone', label: 'Beam width', min: 5, max: 360, step: 5, unit: '°', tip: 'How wide a beam it is. 360 shines all round. A bar\'s beam is as wide as the bar where it starts' },
  { tab: 'Shape', key: 'aim', label: 'Points', min: 0, max: 355, step: 5, unit: '°', tip: 'Which way a beam points. 0 is right, 90 down, 180 left, 270 up. Held ones point where their holder aims' },
  { tab: 'Shape', key: 'spin', label: 'Spin', min: -360, max: 360, step: 5, unit: '°/s', tip: 'Turns its beam round, like a lighthouse or a police light' },
  { tab: 'Place', key: 'x', label: 'Across', min: -160, max: 160, unit: 'px', placed: true, tip: 'Moves it right, or left below 0, from where it would be. A tile is 32 px' },
  { tab: 'Place', key: 'y', label: 'Down', min: -160, max: 160, unit: 'px', placed: true, tip: 'Moves it down the screen, or up below 0, along the ground. How high it hangs is Height' },
  { tab: 'Place', key: 'height', label: 'Height', min: 0, max: 200, unit: 'px', tip: 'How high it hangs. Shadows are shorter under a high light, and long and stretched from a low one' },
  { tab: 'Flicker', key: 'flicker', label: 'Flicker', options: { none: 'steady', fire: 'fire', candle: 'candle', neon: 'neon stutter', failing: 'failing lamp', panels: 'dance floor' }, tip: 'Fire is restless, candles slow, neon stutters now and then, a failing lamp goes out for a while, dance floor panels switch on the beat' },
  { tab: 'Flicker', key: 'flickerAmount', label: 'Dims by', min: 0, max: 1, step: 0.05, tip: 'How much darker it gets when it flickers. 1 goes right out' },
  { tab: 'Flicker', key: 'flickerSpeed', label: 'Speed', min: 0.1, max: 5, step: 0.1, tip: 'How fast it flickers. 1 is normal' },
  { tab: 'Flicker', key: 'glow', label: 'Halo', min: 0, max: 2, step: 0.05, tip: 'How bright the glow round it is, where it hangs' },
  { tab: 'Flicker', key: 'glowSize', label: 'Halo size', min: 0, max: 60, unit: 'px', tip: 'How big the glow round it is' },
  { tab: 'Flicker', key: 'wander', label: 'Wander', min: 0, max: 12, step: 0.5, unit: 'px', tip: 'How far a flame\'s light moves about, so the shadows it casts sway. 0 holds still' },
  { tab: 'Window', key: 'window', label: 'Window', tick: 'lets the sky in', tip: 'A window to outside: its light is the sky\'s at the hour in its world (Map > Time of day), Colour tints it like the glass. The sky spills in softly, and the sun, moon or lightning shines through as a patch the shape of the glass that moves with the time of day. Put it at the foot of the wall, pointing into the room, with Length its width' },
  { tab: 'Window', key: 'sill', label: 'Sill', min: 0, max: 200, unit: 'px', tip: 'How far up the wall the glass starts. It goes up to Height. Line both up with the glass in its object\'s picture' },
  { tab: 'Window', key: 'view', label: 'Shows', options: { outside: 'the outside', glass: 'its glow picture' }, tip: 'What its glass looks like: the outside at this hour (its world\'s sky, stars at night, the ground), drawn over the glass in its picture, or its object\'s glow picture, bright by day and dim at night (stained glass). Windows in a side wall keep their glow picture' },
  { tab: 'Window', key: 'horizon', label: 'Ground', min: 0, max: 100, unit: '%', tip: 'How far up the glass the ground outside comes. 0 for only sky, like a high window or one upstairs' },
  { tab: 'Window', key: 'ground', label: 'Looks out on', choices: () => ['', ...Object.keys(TILE_TYPES)], say: (name) => (!name ? 'its world\'s ground' : TILE_TYPES[name] ? name : `${name} (missing)`), tip: 'The tile it sees below the horizon, in that tile\'s colour. Its world\'s is normal (Map > Time of day > Sun and sky > Outside)' },
  { tab: 'Glass', key: 'glass', label: 'Picture', picture: true, tip: 'A png of its glass, each pixel the colour of the glass there and see-through for the frame (stained glass, bars, an arch), stretched over the glass. For a spotlight it\'s what its pool throws: leaves, a star, a mirror ball\'s specks. None uses the panes below' },
  { tab: 'Glass', key: 'panes', label: 'Panes across', min: 1, max: 12, tip: 'Panes of glass across it, with a frame between, when it has no glass picture' },
  { tab: 'Glass', key: 'paneRows', label: 'Panes down', min: 1, max: 12, tip: 'Panes of glass down it' },
  { tab: 'Glass', key: 'frame', label: 'Frame', min: 0, max: 6, unit: 'art px', tip: 'How thick the frame between panes is' },
  { tab: 'Spot', key: 'pool', label: 'Pool', min: 0, max: 600, step: 4, unit: 'px', tip: 'Makes it a spotlight throwing a pool this wide, from up at Height, where it Points. 0 is a normal light. Its Glass picture is what it throws' },
  { tab: 'Spot', key: 'throw', label: 'Throw', min: 0, max: 600, step: 4, unit: 'px', tip: 'How far along the ground, the way it Points, the pool lands. 0 is straight down. Further and lower stretches it' },
  { tab: 'Spot', key: 'follow', label: 'Follow', tick: 'swings onto the player', tip: 'Turns to keep its pool on the player while they\'re within its Reach, catching up like someone working it' },
  { tab: 'Spot', key: 'shaft', label: 'Beam in the air', min: 0, max: 1, step: 0.05, tip: 'How much a spotlight\'s or window\'s beam shows in the air, like a hazy or dusty room. 0 for none' },
  { tab: 'Spot', key: 'dust', label: 'Dust', min: 0, max: 80, tip: 'Specks of dust drifting in its beam, catching the light now and then' },
];

// a light setting's field in a box: a glass picture's picker, or an atmosphere-like row
function lightRowField(line, value) {
  return line.picture ? glassPicker(value) : atmosphereRowField(line, value); // atmosphere.js
}

// glass pictures chosen from your computer since the page loaded, by the path they'll have in
// lights/glass/: { file, img }. Export downloads the ones a light uses (exportGlass())
const GLASS_PICTURES = {};

// a picker of glass pictures: none, the ones lights use or that have been chosen, and choosing a png
// from your computer, which then goes in the list picked
function glassPicker(value) {
  const choose = 'choose';
  const known = () => [...new Set(['', ...Object.values(LIGHT_TYPES).map((t) => t.glass), ...Object.keys(GLASS_PICTURES), value].filter((p) => p !== undefined))];
  let last = value;
  const picker = new Picker({
    w: 180,
    choices: [...known(), choose],
    value,
    label: (p) => (p === choose ? 'a png from your computer…' : p ? p.split('/').pop() : 'none, its panes'),
    onChange: (p) => {
      if (p !== choose) {
        last = p;
        return;
      }
      // back to what it was until a picture's chosen, so the box never reads "choose"
      picker.setChoices([...known(), choose], last);
      TileEditor.choosePicture((file, img) => { // tileeditor.js
        const path = `${DATA_FOLDER}${DATA_KINDS.light}glass/${file.name}`; // datafiles.js
        GLASS_PICTURES[path] = { file, img };
        LIGHT_GOBOS.delete(`glass ${path}`);
        useChosenPicture(path, img, 'glass');
        last = path;
        picker.setChoices([...known(), choose], path);
      });
    },
  });
  return picker;
}

// the glass pictures chosen that a light kind or an object's light uses, as DataFiles.export() extras
// for lights/glass/ (each once)
function glassToExport() {
  const used = new Set([...Object.values(LIGHT_TYPES).map((t) => t.glass), ...Object.values(OBJECT_TYPES).flatMap((t) => lightSpots(t.light).map((spot) => spot.glass))]);
  const pictures = [];
  for (const [path, { file }] of Object.entries(GLASS_PICTURES)) {
    if (!used.has(path)) continue;
    pictures.push({ name: file.name, data: file, folder: `${DATA_KINDS.light}glass/` });
    delete GLASS_PICTURES[path];
  }
  return pictures;
}

// the tabs of a Lights box for draft (a light kind, with x and y for a placed one), with `first` rows
// at the top of the first tab and `last` after its settings. placed adds the settings only one light
// on the map has, and normal is what right clicking a slider puts it back to. read() copies the fields
// into the draft, ready() is whether every colour is a whole one
function lightTabs(draft, first, last, placed, normal) {
  const fields = {};
  const tabs = [{ label: 'Light', rows: [...first] }];
  for (const line of LIGHT_SETTINGS) {
    if (line.placed && !placed) continue;
    fields[line.key] = lightRowField({ ...line, normal: normal[line.key] }, draft[line.key]);
    let tab = tabs.find(({ label }) => label === line.tab);
    if (!tab) tabs.push(tab = { label: line.tab, rows: [] });
    tab.rows.push({ label: line.label, field: fields[line.key], tip: line.tip });
  }
  tabs[0].rows.push(...last);
  const lines = LIGHT_SETTINGS.filter((line) => fields[line.key]);
  return {
    tabs,
    ready: () => lines.every((line) => !line.colour || HEX_COLOUR.test(fields[line.key].value)), // textfield.js
    // a colour that's halfway through being typed waits until it's finished
    read: () => {
      for (const line of lines) if (!line.colour || HEX_COLOUR.test(fields[line.key].value)) draft[line.key] = fields[line.key].value;
      draft.rgb = hexToRgb(draft.colour).map((c) => c / 255);
    },
  };
}

// just a light kind's settings out of a draft
function lightKindSettings(draft) {
  return Object.fromEntries(Object.keys(LIGHT_DEFAULTS).map((key) => [key, draft[key]]));
}

// the light kind an object on the Lights tab gives off (its first, for one with a few), or null
function lightKindOf(objectName) {
  return lightSpots(OBJECT_TYPES[objectName]?.light)[0]?.light ?? null;
}

// a light on its own's marker is its kind's colour
function colourMarker(name) {
  const marker = OBJECT_TYPES[`light-${name}`];
  if (marker?.lightMarker) Object.assign(marker, { colour: LIGHT_TYPES[name].colour, fill: LIGHT_TYPES[name].colour });
}

// the boxes from the map editor: a light kind's (the Lights tab's Edit and New, right clicking one in
// the palette, or Map > Lights) and one light on the map's (right clicking it). both have a preview
// down the side (LightPreview). like atmospheres there's no rename or delete, since objects and maps
// name lights. do it by hand (the file and index.json)
const LightEditor = {
  // a light kind's box: change it while the map shows it, then Save, or Save as a new name for a new
  // kind, placed straight away from the Lights tab. Cancel puts it back. name null makes a new one
  open(name = Object.keys(LIGHT_TYPES)[0] ?? null) {
    const type = LIGHT_TYPES[name] ?? null;
    // the kind itself changes while the box is open, so everything using it shows it. this is how it
    // was, for Cancel
    const before = type && { ...type };
    const draft = { ...LIGHT_DEFAULTS, ...type };
    draft.rgb = hexToRgb(draft.colour).map((c) => c / 255);
    const nameField = new TextField({ w: 180, value: name ?? this.freeName() });
    const picker = type && new Picker({ w: 180, choices: Object.keys(LIGHT_TYPES), value: name, label: (n) => n, art: (n, x, y, size) => drawLightChoice(n, x, y, size) });
    let exporting = false;
    const first = picker ? [{ label: 'Light', field: picker, tip: 'Which one to change. Picking another starts on that one' }] : [];
    const last = [
      { label: 'Save as', field: nameField, tip: 'Saving under a new name makes a new light, placed from the Lights tab as light-<name>' },
      {
        label: '',
        field: new Button({ w: 180, label: 'Save and export', style: 'editor', onClick: () => { exporting = true; FormBox.confirm(); } }),
        tip: 'Saves, then downloads the files of new or changed lights for lights/, and any glass pictures you chose for lights/glass/',
      },
    ];
    const { tabs, ready, read } = lightTabs(draft, first, last, false, LIGHT_DEFAULTS);
    const putBack = () => {
      if (!type) return;
      Object.assign(type, before);
      colourMarker(name);
    };
    FormBox.open({
      title: type ? 'Lights' : 'New light',
      hint: 'Right click a slider to put it back to normal',
      confirmLabel: 'Save',
      tabs,
      minRows: 9,
      sideWidth: LIGHT_PREVIEW.sideWidth,
      side: lightPreviewSide({ light: () => draft }),
      // the light changes on the map as you drag
      onUpdate: () => {
        if (picker && picker.value !== name) {
          putBack();
          FormBox.close();
          this.open(picker.value);
          return;
        }
        read();
        if (!type) return;
        Object.assign(type, draft);
        checkLight(type);
        colourMarker(name);
      },
      canConfirm: () => ready() && cleanMapName(nameField.value) !== '', // mapfile.js
      onCancel: putBack,
      onConfirm: () => {
        const saved = cleanMapName(nameField.value);
        if (saved !== name) putBack();
        defineLight(saved, lightKindSettings(draft));
        lightMarker(saved);
        fillLightsTab();
        if (Editor.tab === 'light') Editor.pick({ kind: 'light', name: `light-${saved}` });
        if (exporting) DataFiles.export(['light'], glassToExport());
      },
    });
  },

  // one light on the map, a light on its own or an object's: its own settings over its kind's, saved
  // with the map as its "light" (mapfile.js). an object with a few lights (a row of windows) changes
  // them all. before is what it had of its own when the box opened, for Cancel
  openPlaced(obj, before = obj.light) {
    const spots = lightSpots(OBJECT_TYPES[obj.type]?.light);
    if (spots.length === 0) return;
    const spot = spots[0];
    // what it is with nothing of its own: its kind, as its object's file has it
    const base = { ...placedLight(LIGHT_TYPES[spot.light], spot), x: 0, y: 0 };
    const draft = { ...placedLight(base, obj.light), x: placedNumber(obj.light, 'x', 0), y: placedNumber(obj.light, 'y', 0) };
    const nameField = new TextField({ w: 180, value: '' });
    const last = [
      { label: 'Save as', field: nameField, tip: 'Give it a name to also make it a light kind of its own, to place again from the Lights tab' },
      {
        label: '',
        field: new Button({ w: 180, label: 'Back to its kind', style: 'editor', onClick: () => { FormBox.close(true); obj.light = undefined; this.openPlaced(obj, before); } }),
        tip: `Forgets everything this one has of its own, so it's a plain ${spot.light} again`,
      },
      {
        label: '',
        field: new Button({ w: 180, label: `Change every ${spot.light}`, style: 'editor', onClick: () => { FormBox.close(true); this.open(spot.light); } }),
        tip: 'Changes the light kind itself, everywhere. What this one has of its own stays',
      },
      // an object that isn't just a light: its picture, shadow and each of its lights
      ...(OBJECT_TYPES[obj.type].lightMarker ? [] : [{
        label: '',
        field: new Button({ w: 180, label: `The ${obj.type} itself`, style: 'editor', onClick: () => { FormBox.close(true); ObjectEditor.open(obj.type); } }),
        tip: 'Its picture, shadow and each of its lights, for every one of them',
      }]),
    ];
    const { tabs, ready, read } = lightTabs(draft, [], last, true, base);
    FormBox.open({
      title: `Light: ${obj.type}`,
      hint: "Only this one changes. Right click a slider for its kind's",
      confirmLabel: 'Save',
      tabs,
      minRows: 9,
      sideWidth: LIGHT_PREVIEW.sideWidth,
      side: lightPreviewSide({ object: () => ({ type: obj.type, light: obj.light }), marks: () => objectLightMarks(obj.type, obj.light) }),
      // the light changes on the map as you drag. a new object each time, never changed after, so undo's
      // copies (edithistory.js) keep theirs
      onUpdate: () => {
        read();
        const own = placedDiff(base, draft);
        if (JSON.stringify(own) !== JSON.stringify(obj.light)) obj.light = own;
      },
      canConfirm: () => ready() && (nameField.value.trim() === '' || cleanMapName(nameField.value) !== ''),
      onCancel: () => { obj.light = before; },
      onConfirm: () => {
        const saved = cleanMapName(nameField.value);
        if (!saved) return;
        defineLight(saved, lightKindSettings(draft));
        lightMarker(saved);
        fillLightsTab();
        // a light on its own becomes one of the new kind, keeping where it was moved to
        if (OBJECT_TYPES[obj.type].lightMarker) {
          obj.type = `light-${saved}`;
          obj.light = placedDiff({ ...LIGHT_TYPES[saved], x: 0, y: 0 }, draft);
        }
      },
    });
  },

  // the first free name out of new-light, new-light-2...
  freeName() {
    let name = 'new-light';
    for (let n = 2; LIGHT_TYPES[name]; n++) name = `new-light-${n}`;
    return name;
  },
};

// ---------- the preview ----------

// the preview down the side of the light and object boxes: a little world of its own far off the
// map, drawn and lit by the game's own code (TileMap's drawing, Lighting.build()), so it looks just
// like the map. what the box is changing is in the middle (an object with its lights, or a light on
// its own), and someone stands by it for its shadows: drag in the preview to move them. under it are
// the scene (night, dusk, day, or a cave with no sky at all) and Just the light, the light map on its
// own, which is the clearest way to see shadows. they stay picked from one box to the next
const LIGHT_PREVIEW = {
  // its world's top left tile and size, far enough off any map that nothing of the map is near it
  col: 100000,
  row: 100000,
  cols: 48,
  rows: 40,
  // how wide the boxes' side column is, px, and the most it zooms in
  sideWidth: 300,
  zoom: 2,
  scenes: {
    night: { say: 'night', hour: 23, sun: 100 },
    dusk: { say: 'dusk', hour: 18.4, sun: 100 },
    day: { say: 'day', hour: 10.5, sun: 100 },
    cave: { say: 'cave, no sky', hour: 12, sun: 0 },
  },
  // the ground: the first of these tiles there is, or else any you can walk on
  ground: ['pavement', 'asphalt', 'grass'],
  // where someone stands at first, px from the middle of the object's base (or the light's spot)
  person: { x: -88, y: 56 },
};

// what's picked under the preview, kept between boxes. person is where they stand, or null for nobody
const LightPreviewState = { scene: 'night', lightOnly: false, person: { ...LIGHT_PREVIEW.person } };

// a box's side column (FormBox's side, with sideWidth LIGHT_PREVIEW.sideWidth): the preview, then
// its scene and two ticks under it. what is LightPreview's options
function lightPreviewSide(what) {
  return (x, y, w, h) => {
    const rows = 2 * 28;
    const preview = new LightPreview({ x, y, w, h: h - rows, ...what });
    const scene = new Picker({
      x, y: y + h - rows + 4, w, h: 24,
      choices: Object.keys(LIGHT_PREVIEW.scenes),
      value: LightPreviewState.scene,
      label: (key) => `Scene: ${LIGHT_PREVIEW.scenes[key].say}`,
      onChange: (key) => { LightPreviewState.scene = key; },
    });
    const half = (w - 8) / 2;
    const lightOnly = new Checkbox({ x, y: y + h - 26, w: half, h: 24, value: LightPreviewState.lightOnly, label: 'just the light' });
    const someone = new Checkbox({ x: x + half + 8, y: y + h - 26, w: half, h: 24, value: LightPreviewState.person !== null, label: 'someone by it' });
    preview.ticks = { lightOnly, someone };
    return [preview, scene, lightOnly, someone];
  };
}

// a camera (camera.js) for drawing a little world into a picture w x h px
class PreviewCamera {
  constructor(x, y, zoom, w, h) {
    Object.assign(this, { x, y, zoom, w, h });
  }

  begin() {
    push();
    translate(this.w / 2, this.h / 2);
    scale(this.zoom);
    translate(-this.x, -this.y);
  }

  end() {
    pop();
  }

  view() {
    const w = this.w / 2 / this.zoom;
    const h = this.h / 2 / this.zoom;
    return { left: this.x - w, right: this.x + w, top: this.y - h, bottom: this.y + h };
  }

  drawnPosition(wx, wy) {
    return { x: (wx - this.x) * this.zoom + this.w / 2, y: (wy - this.y) * this.zoom + this.h / 2 };
  }

  // a point in the picture to a world one
  toWorld(px, py) {
    return { x: (px - this.w / 2) / this.zoom + this.x, y: (py - this.h / 2) / this.zoom + this.y };
  }
}

// the preview itself. options:
//   object  () => { type, light }: an object to show, by its OBJECT_TYPES name, and a placed one's own
//           light settings (placedLight()) or undefined. or null
//   light   () => a light kind's settings to shine on its own (a box's draft), or null
//   marks   () => [light settings with x and y, px from the middle of the object's base] to show where
//           lights are, like the editor shows a light on its own (drawLightSpot()), or null
class LightPreview extends UIElement {
  constructor(options) {
    super(options);
    this.object = options.object ?? null;
    this.light = options.light ?? null;
    this.marks = options.marks ?? null;
    // the Just the light and Someone by it ticks under it (lightPreviewSide())
    this.ticks = null;
    // its own picture to draw into, little world, someone to stand there, and last frame's camera and
    // middle, for dragging
    this.g = null;
    this.map = null;
    this.person = null;
    this.camera = null;
    this.middle = null;
    // what went wrong drawing it, if anything did
    this.problem = null;
  }

  update(hovered) {
    this.hovered = hovered;
    if (this.ticks) {
      LightPreviewState.lightOnly = this.ticks.lightOnly.value;
      if (!this.ticks.someone.value) LightPreviewState.person = null;
      else LightPreviewState.person ??= { ...LIGHT_PREVIEW.person };
    }
    // dragging in it moves whoever's standing there
    if (hovered && Input.buttonsHeld.has('left') && this.camera && LightPreviewState.person) {
      const at = this.camera.toWorld(Input.mouse.x - this.x, Input.mouse.y - this.y);
      LightPreviewState.person = { x: Math.round(at.x - this.middle.x), y: Math.round(at.y - this.middle.y) };
    }
  }

  draw() {
    const { x, y, w, h } = this;
    try {
      this.render(Math.round(w), Math.round(h));
      const ctx = drawingContext;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this.g.elt, 0, 0, this.g.width, this.g.height, x, y, w, h);
      ctx.restore();
    } catch (err) {
      // never let the preview break the box
      if (this.problem === null) console.warn(`The light preview couldn't draw: ${err.stack ?? err}`);
      this.problem = err;
      noStroke();
      fill(WORLD_COLOURS.outside); // world.js
      rect(x, y, w, h);
      fill(EDITOR_COLOURS.dimText); // editor.js
      setText(11, BOLD, CENTER, CENTER);
      text("The preview couldn't draw this", x + w / 2, y + h / 2);
    }
    noFill();
    stroke(EDITOR_COLOURS.edge);
    strokeWeight(1);
    rect(x + 0.5, y + 0.5, w - 1, h - 1, 3);
    if (LightPreviewState.person) {
      noStroke();
      fill(255, 255, 255, 140);
      setText(10, BOLD, RIGHT, BOTTOM);
      text('drag to move them', x + w - 6, y + h - 4);
    }
  }

  // draws the little world into this.g, w x h px
  render(w, h) {
    const P = LIGHT_PREVIEW;
    const walkable = (name) => TILE_TYPES[name] && !TILE_TYPES[name].solid;
    const ground = P.ground.find(walkable) ?? Object.keys(TILE_TYPES).find(walkable) ?? null;
    if (this.map?.ground !== ground) {
      this.map = new TileMap(P.col, P.row, P.cols, P.rows, ground); // tilemap.js
      this.map.ground = ground;
    }
    const map = this.map;
    const midCol = P.col + Math.floor(P.cols / 2);
    const midRow = P.row + Math.floor(P.rows / 2);
    // the middle of the object's base, or the light's spot
    const middle = { x: midCol * TILE, y: midRow * TILE };
    const what = this.object?.();
    const type = what ? OBJECT_TYPES[what.type] : null;
    map.objects = [];
    if (type) {
      const col = midCol - Math.floor(type.width / 2);
      middle.x = (col + type.width / 2) * TILE;
      map.objects.push({ type: what.type, col, row: midRow - type.height, light: what.light, id: 'preview' });
    }
    this.middle = middle;
    const kind = this.light?.();
    const lights = kind ? [lightFrom(kind, middle.x, middle.y)] : [];
    const spot = LightPreviewState.person;
    if (spot) {
      this.person ??= new Character(0, 0, PLAYER); // character.js, config.js
      this.person.x = middle.x + spot.x;
      this.person.y = middle.y + spot.y - this.person.h / 2;
    }
    const characters = spot ? [this.person] : [];

    // zoomed to fit the object and its light, in whole steps so the pixel art stays sharp
    const size = type ? artDrawnSize(getArt(type.image, 'object', type.name)) : null;
    const objectW = type ? Math.max(type.width * TILE, size?.w ?? 0) : 0;
    const objectH = type ? Math.max(type.height * TILE, size?.h ?? 0) : 0;
    // a spotlight's looked at halfway to its pool, and fitted round that
    const pool = kind?.pool > 0 ? { x: (Math.cos(radians(kind.aim)) * kind.throw) / 2, y: (Math.sin(radians(kind.aim)) * kind.throw) / 2 } : { x: 0, y: 0 };
    const reach = kind ? (kind.pool > 0 ? kind.throw / 2 + kind.pool : kind.radius + kind.length / 2) : 0;
    let zoom = Math.min(P.zoom, w / Math.max(160, objectW * 1.5 + 64, reach * 2), h / Math.max(120, objectH * 1.3 + 64, reach * 1.6));
    zoom = zoom >= 1 ? Math.floor(zoom) : 1 / Math.ceil(1 / zoom);
    const camera = new PreviewCamera(middle.x + pool.x, middle.y + pool.y - (type ? objectH / 2 - 16 : 8), zoom, w, h);
    this.camera = camera;

    // the scene's sky, on a map lit with every other light setting as normal
    const scene = P.scenes[LightPreviewState.scene] ?? P.scenes.night;
    const a = { ...ATMOSPHERE_DEFAULTS, lightSun: scene.sun, lightAmbient: '#000000', lightPlayer: 0 }; // atmosphere.js

    if (this.g?.width !== w || this.g?.height !== h) {
      this.g?.remove();
      this.g = lightGraphics(w, h);
    }
    // the preview's light map uses the game's canvases after the game's own is on screen, and puts back
    // what the dev info panel and night lights go by
    const keep = { stats: this.stats, darkness: Lighting.darkness, lightStats: Lighting.stats };
    drawingInto(this.g, () => {
      push();
      background(WORLD_COLOURS.outside);
      camera.begin();
      map.drawTiles(camera);
      const view = camera.view();
      const standing = characters.map((c) => ({ y: c.y + c.h / 2, draw: () => c.draw() }));
      for (const obj of map.objects) {
        const objType = OBJECT_TYPES[obj.type];
        if (objType.lightMarker) continue;
        if (objType.standing) standing.push({ y: (obj.row + objType.height) * TILE, draw: () => map.drawObject(obj, view) });
        else map.drawObject(obj, view);
      }
      standing.sort((p, q) => p.y - q.y).forEach((s) => s.draw());
      const f = Lighting.build(camera, map, a, { lights, characters, hour: scene.hour });
      Lighting.compose(f, LightPreviewState.lightOnly);
      Lighting.drawGlow(f);
      for (const mark of this.marks?.() ?? []) drawLightSpot(middle.x + mark.x, middle.y + mark.y, mark);
      camera.end();
      pop();
    });
    Lighting.darkness = keep.darkness;
    Lighting.stats = keep.lightStats;
  }
}

// a light kind's little picture in the picker: a dark square with its glow in the middle (a bar's
// along it)
function drawLightChoice(name, x, y, size) {
  const type = LIGHT_TYPES[name];
  if (!type) return;
  noStroke();
  fill('#15131c');
  rect(x, y, size, size);
  const ctx = drawingContext;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, size, size);
  ctx.clip();
  const bar = Math.min(type.length / Math.max(type.radius, 1), 1.5) * size * 0.4;
  fillLightShape(ctx, x + size / 2, y + size / 2, size / 2, bar, radians(type.angle), (t) => rgbText(type.rgb.map((c) => c * Math.min(1, type.strength) * lightFade(t))), 4);
  ctx.restore();
}

// where a light is, as the editor shows it: a dot of its colour on the ground where it shines from,
// its bar if it's one, which way its beam points, and a line up to where it hangs. light is its
// settings (a kind's, or placedLight()'s). world positions
function drawLightSpot(lx, ly, light) {
  const angle = radians(light.angle);
  const aim = radians(light.aim);
  push();
  stroke(255, 255, 255, 70);
  strokeWeight(1);
  if (light.height > 0) line(lx, ly, lx, ly - light.height);
  // dark under its colour, so it shows on any ground
  for (const [weight, colour] of [[6, 'rgba(0, 0, 0, 0.55)'], [3, light.colour]]) {
    stroke(colour);
    strokeWeight(weight);
    if (light.length > 0) line(lx - (Math.cos(angle) * light.length) / 2, ly - (Math.sin(angle) * light.length) / 2, lx + (Math.cos(angle) * light.length) / 2, ly + (Math.sin(angle) * light.length) / 2);
    if (light.cone < 360) line(lx, ly, lx + Math.cos(aim) * 16, ly + Math.sin(aim) * 16);
  }
  noStroke();
  fill(0, 0, 0, 140);
  circle(lx, ly, 10);
  fill(light.colour);
  circle(lx, ly, 7);
  if (light.height > 0) circle(lx, ly - light.height, 4);
  pop();
}

// a light on its own in the editor (TileMap.drawObject() in tilemap.js): its tile faintly, so it can
// be found, and where it is (drawLightSpot())
function drawLightMark(obj, x, y, w, h) {
  const kind = LIGHT_TYPES[OBJECT_TYPES[obj.type]?.light];
  if (!kind) return;
  push();
  noFill();
  stroke(255, 255, 255, 70);
  strokeWeight(1);
  rect(x + 2, y + 2, w - 4, h - 4, 4);
  pop();
  drawLightSpot(x + w / 2 + placedNumber(obj.light, 'x', 0), y + h / 2 + placedNumber(obj.light, 'y', 0), placedLight(kind, obj.light));
}

// every light of an object as LightPreview's marks: each spot's settings over its kind's, then a
// placed one's own (own) over those, x and y from the middle of its base. a light on its own shines
// from the middle of its tile
function objectLightMarks(name, own) {
  const type = OBJECT_TYPES[name];
  return lightSpots(type?.light).map((spot) => {
    const at = spotAt({ type: name, light: own }, spot);
    return {
      ...placedLight(placedLight(LIGHT_TYPES[spot.light], spot), own),
      x: at.x + placedNumber(own, 'x', 0),
      y: at.y + placedNumber(own, 'y', 0) - (type.lightMarker ? TILE / 2 : 0),
    };
  });
}

// the editor's inspector for something on the Lights tab (editor.js)
function lightInspector(name) {
  const kind = LIGHT_TYPES[lightKindOf(name)];
  if (!kind) return { title: name, kind: 'Light', rows: [] };
  const shape = kind.length > 0 ? `bar, ${kind.length} px` : 'point';
  if (!OBJECT_TYPES[name].lightMarker) {
    const count = lightSpots(OBJECT_TYPES[name].light).length;
    return {
      title: name,
      kind: 'Object with light',
      rows: [['Lights', `${count}, first ${kind.name}`]],
      note: 'Click the map to place it. Right click it here (or Edit) for its picture, shadow and lights. Right click one on the map to change just that one',
    };
  }
  return {
    title: name,
    kind: 'Light',
    rows: [['Colour', kind.colour], ['Reach', `${kind.radius} px`], ['Shape', kind.cone < 360 ? `${shape}, ${kind.cone}° beam` : shape]],
    note: 'Click the map to place it. Right click one on the map to change just that one. Right click it here (or Edit) to change every one',
  };
}

// ---------- the object box ----------

// the settings in the object box (ObjectEditor) for each of an object's lights that can be its own,
// over its kind's (any LIGHT_SETTINGS line can go here)
// each light on an object has every light setting of its own (LIGHT_SETTINGS, on the same tabs as the
// Lights box, the first called Its light so it isn't mixed up with the Lights tab), plus where it is on
// the object, these
const OBJECT_LIGHT_PLACES = {
  x: { label: 'Across', min: -256, max: 256, tip: 'From the middle of its base, px. Below 0 is left' },
  y: { label: 'Down', min: -128, max: 128, tip: 'Along the ground from its base, px. Below 0 is further back. How high it is is Height' },
};

// an object's look, shadow and lights, for putting your own buildings, lamps and signs in the game: its
// picture (any png from your computer) and a picture of just its parts that glow, its size, its shadow,
// and every light it gives off, each where it is on the picture and with settings of its own (a wide
// window, a dimmer one). the object changes while the box is open, so the map and the preview show it.
// Cancel puts it back, Save as a new name makes a new object, and Save and export downloads its file and
// any pictures chosen, for objects/. Help > Lights and buildings walks through it. it opens from the
// Objects tab (Edit, New, right click one), the Lights tab (an object), and right clicking an object on
// the map. like lights there's no rename or delete (maps name objects): do it by hand
const ObjectEditor = {
  // pictures chosen since the page loaded, by their path: { file, img }. Export downloads the ones used
  pictures: {},

  // name: an OBJECT_TYPES name, or null for a new object. state carries the box over when it reopens
  // for another light: { key, isNew, original, draft, spot, savedName }
  open(name = null, state = null) {
    if (OBJECT_TYPES[name]?.lightMarker) return LightEditor.open(OBJECT_TYPES[name].light);
    if (!state) {
      // a new one is an object straight away (so the preview and map can draw it), gone again on Cancel
      const key = name ?? this.freeName();
      if (!name) defineObject(key, { colour: '#8a8f99', standing: true, solid: true }); // objects.js
      prepareArt({ [key]: OBJECT_TYPES[key] }, 'object'); // utils.js
      const type = OBJECT_TYPES[key];
      // apply() makes a new type each time, so this one stays as it was, for Cancel
      state = { key, isNew: !name, original: type, draft: JSON.parse(JSON.stringify(typeToData(type, OBJECT_DEFAULTS))), spot: 0 };
      state.draft = { ...JSON.parse(JSON.stringify(OBJECT_DEFAULTS)), ...state.draft };
    }
    const { key, draft } = state;
    const spots = lightSpots(draft.light).map((spot) => ({ ...spot }));
    draft.light = spots.length > 0 ? spots : null;
    state.spot = Math.max(0, Math.min(state.spot, spots.length - 1));
    const reopen = () => {
      FormBox.close(true);
      this.open(name, state);
    };
    const picked = spots[state.spot] ?? null;

    // the Object tab
    const nameField = new TextField({ w: 180, value: state.savedName ?? key });
    const pictureButton = (setting, label) => new Button({
      w: 180,
      label: `${label}: ${draft[setting] ? pictureFile(draft[setting]) : 'none'}`,
      style: 'editor',
      onClick: () => TileEditor.choosePicture((file, img) => { // tileeditor.js
        const path = `${DATA_FOLDER}${DATA_KINDS.object}${file.name}`; // datafiles.js
        this.pictures[path] = { file, img };
        draft[setting] = { image: path, scale: pictureScale(draft) };
        state.savedName = nameField.value;
        reopen();
      }),
    });
    const scaleField = new Slider({ w: 180, labelWidth: 0, label: '', min: 1, max: 4, value: pictureScale(draft), normal: ART_SCALE }); // config.js
    const widthField = new Slider({ w: 180, labelWidth: 0, label: '', min: 1, max: 12, value: draft.width, unit: ' tiles' });
    const heightField = new Slider({ w: 180, labelWidth: 0, label: '', min: 1, max: 12, value: draft.height, unit: ' tiles' });
    const standingField = new Checkbox({ w: 180, value: draft.standing, label: 'stands up' });
    const solidField = new Checkbox({ w: 180, value: draft.solid, label: 'blocks the way' });
    const hitWidthField = new Slider({ w: 180, labelWidth: 0, label: '', min: 0, max: 64, step: 2, unit: 'px', value: draft.hitbox?.[0] ?? 0, normal: 0 });
    const hitDepthField = new Slider({ w: 180, labelWidth: 0, label: '', min: 0, max: 64, step: 2, unit: 'px', value: draft.hitbox?.[1] ?? 0, normal: 0 });
    const stopsFromField = new NumberField({ w: 60, value: draft.stopsCars?.[0] ?? 0, min: 0, max: 99 }); // textfield.js
    const stopsToField = new NumberField({ w: 60, value: draft.stopsCars?.[1] ?? 0, min: 0, max: 99 });
    let exporting = false;
    const objectRows = [
      { label: 'Save as', field: nameField, tip: 'Its name. Saving under a new name makes a new object and leaves this one' },
      { label: 'Picture', field: pictureButton('image', 'picture'), tip: 'A png from your computer. Its bottom middle sits on the middle of its base, so a building can be taller than its tiles' },
      { label: 'Glow', field: pictureButton('glowImage', 'glow'), tip: 'The same size as its picture, with only the parts that light up (lit windows, neon) and the rest see-through. They stay bright at night' },
      { label: 'Art px', field: scaleField, tip: 'How many game px each pixel of its pictures is. 2 for art drawn at 16 px a tile, 1 for 32' },
      { label: 'Width', field: widthField, tip: 'How many tiles its base covers across' },
      { label: 'Depth', field: heightField, tip: 'How many tiles its base covers going back. A house\'s roof is part of its picture above that' },
      { label: 'Standing', field: standingField, tip: 'Stands up off the floor, so characters behind it are hidden by it. Untick for rugs and puddles' },
      { label: 'Solid', field: solidField, tip: 'Blocks the player' },
      { label: 'Post width', field: hitWidthField, tip: 'For a solid post (a lamp post): how wide the foot is that you bump into, px, in the middle of its base, so you brush past it instead of its whole tile. 0 blocks its whole base' },
      { label: 'Post depth', field: hitDepthField, tip: 'How deep that foot is, px, back from the front of its base' },
      { label: 'Cars stop', field: stopsFromField, after: 'from frame', tip: 'For a traffic light: while its picture is on these frames (counting from 1), cars going past stop before the crossing tile next to it. 0 for never' },
      { label: '', field: stopsToField, after: 'to frame' },
      { label: '', field: new Button({ w: 180, label: 'Save and export', style: 'editor', onClick: () => { exporting = true; FormBox.confirm(); } }), tip: 'Saves, then downloads its file and any pictures you chose, for objects/' },
    ];

    // the Shadow tab
    const shadows = { normal: 'normal (picture if standing)', sprite: 'its picture, slanted', box: 'a block (buildings)', none: 'none' };
    if (Array.isArray(draft.shadow)) shadows.boxes = 'its list of blocks (file)';
    const shadowNow = Array.isArray(draft.shadow) ? 'boxes' : draft.shadow ?? 'normal';
    const shadowField = new Picker({ w: 180, choices: Object.keys(shadows), value: shadowNow, label: (k) => shadows[k] });
    const shadowHeightField = new Slider({ w: 180, labelWidth: 0, label: '', min: 0, max: 480, step: 2, unit: 'px', value: draft.shadowHeight ?? 0, normal: 0 });
    const gableField = new Slider({ w: 180, labelWidth: 0, label: '', min: 0, max: 240, step: 2, unit: 'px', value: draft.gable ?? 0, normal: 0 });
    const shadowDepthField = new Slider({ w: 180, labelWidth: 0, label: '', min: 0, max: 128, step: 2, unit: 'px', value: draft.shadowDepth ?? 0, normal: 0 });
    const shadowRows = [
      { label: 'Shadow', field: shadowField, tip: 'Its picture slanted along the ground for trees, posts and signs. A block for buildings, so light can\'t get through it and its front and roof are lit right' },
      { label: 'Block height', field: shadowHeightField, tip: 'How tall its front wall is, px, with roof above, lit by the sky. Its shadow is its picture\'s shape. 0 works it out from its picture' },
      { label: 'Gable', field: gableField, tip: 'For a block: how far its front rises to a point in the middle above its Block height, px, for a gable end facing you (a crypt, a chapel). The roof either side of the point is lit as roof. 0 for a flat top' },
      { label: 'Base depth', field: shadowDepthField, tip: 'For a picture slanted: how many px of its picture are its top seen from above, like the top of a boulder, a car or a table. Its shadow comes from all of it, and its top stays lit with the light behind. 0 for flat upright things: trees, posts, signs' },
    ];

    // the Particles tab: effects it keeps making (a fire's embers, a chimney's smoke), from where
    const particlesField = particleMultiPicker(draft.particles); // particleeditor.js
    const rateField = new Slider({ w: 180, labelWidth: 0, label: '', min: 0, max: 500, step: 5, unit: '%', value: Math.round((draft.particleRate ?? 1) * 100), normal: 100 });
    const particleXField = new Slider({ w: 180, labelWidth: 0, label: '', min: -256, max: 256, unit: 'px', value: draft.particleX ?? 0, normal: 0 });
    const particleYField = new Slider({ w: 180, labelWidth: 0, label: '', min: -256, max: 256, unit: 'px', value: draft.particleY ?? 0, normal: 0 });
    const particleRows = [
      { label: 'Particles', field: particlesField, tip: "Particle effects it keeps making, like a fire's flames and embers or a chimney's smoke (Particles tab, New to make one)" },
      { label: 'How often', field: rateField, tip: "Faster or slower than each effect's own Keep going rate" },
      { label: 'Across', field: particleXField, tip: 'Moves where they come from, from the middle of its tiles, px. Below 0 is left' },
      { label: 'Down', field: particleYField, tip: 'Moves where they come from down the screen, px. Below 0 is up, like the top of a chimney' },
    ];

    // the Lights tab: which light, add and take away, its kind. then where it is and how it looks
    const lightChoice = new Picker({
      w: 180,
      choices: spots.length > 0 ? spots.map((_, i) => i) : [-1],
      value: spots.length > 0 ? state.spot : -1,
      label: (i) => (i < 0 ? 'none yet' : `${i + 1} of ${spots.length}: ${spots[i].light}`),
    });
    const kindField = picked && new Picker({ w: 180, choices: Object.keys(LIGHT_TYPES), value: picked.light, label: (n) => n, art: drawLightChoice });
    const lightRows = [
      { label: 'Light', field: lightChoice, tip: 'Which of its lights to change. The preview marks it' },
      ...(kindField ? [{ label: 'Kind', field: kindField, tip: 'The light it is. Anything below that differs from the kind is this light\'s own' }] : []),
      {
        label: '',
        field: new Button({ w: 180, label: 'Add a light', style: 'editor', onClick: () => {
          const copy = picked ? { ...picked, x: (picked.x ?? 0) + 16 } : { light: Object.keys(LIGHT_TYPES).includes('window') ? 'window' : Object.keys(LIGHT_TYPES)[0] };
          draft.light = [...spots, copy];
          state.spot = draft.light.length - 1;
          state.savedName = nameField.value;
          reopen();
        } }),
        tip: 'Adds one, a copy of this one a little to the right',
      },
      ...(picked ? [{
        label: '',
        field: new Button({ w: 180, label: 'Take this one away', style: 'editor', onClick: () => {
          draft.light = spots.filter((_, i) => i !== state.spot);
          state.spot -= 1;
          state.savedName = nameField.value;
          reopen();
        } }),
        tip: 'Takes this light off it',
      }] : []),
    ];
    // the picked light's settings: its own where it has them, its kind's where it doesn't
    const fields = {};
    const spotTabs = [];
    if (picked) {
      const kind = LIGHT_TYPES[picked.light];
      const now = placedLight(kind, picked);
      // where it is on the object goes just before its height, on the Place tab
      const places = Object.entries(OBJECT_LIGHT_PLACES).map(([key, place]) => ({ ...place, key, unit: 'px', tab: 'Place' }));
      const lines = LIGHT_SETTINGS.filter((line) => !line.placed).flatMap((line) => (line.key === 'height' ? [...places, line] : [line]));
      for (const line of lines) {
        const { key } = line;
        const place = OBJECT_LIGHT_PLACES[key];
        const value = place ? picked[key] ?? 0 : now[key];
        fields[key] = lightRowField({ ...line, normal: place ? 0 : kind[key] }, value);
        const tab = line.tab === 'Light' ? 'Its light' : line.tab;
        let entry = spotTabs.find(({ label }) => label === tab);
        if (!entry) spotTabs.push(entry = { label: tab, rows: [] });
        entry.rows.push({ label: line.label, field: fields[key], tip: line.tip });
      }
    }
    const coloursOk = () => !fields.colour || HEX_COLOUR.test(fields.colour.value); // textfield.js

    // copies the fields into the draft, and the draft into the object if it's changed
    let shown = null;
    const read = () => {
      draft.width = widthField.value;
      draft.height = heightField.value;
      draft.standing = standingField.value;
      draft.solid = solidField.value;
      draft.hitbox = hitWidthField.value > 0 && hitDepthField.value > 0 ? [hitWidthField.value, hitDepthField.value] : null;
      draft.stopsCars = stopsFromField.value > 0 ? [stopsFromField.value, Math.max(stopsFromField.value, stopsToField.value)] : null;
      const scale = scaleField.value;
      for (const setting of ['image', 'glowImage']) {
        if (draft[setting] && (pictureObject(draft[setting]).scale ?? ART_SCALE) !== scale) draft[setting] = { ...pictureObject(draft[setting]), scale };
      }
      if (shadowField.value !== 'boxes') draft.shadow = shadowField.value === 'normal' ? null : shadowField.value;
      draft.shadowHeight = shadowHeightField.value > 0 ? shadowHeightField.value : null;
      draft.shadowDepth = shadowDepthField.value;
      draft.gable = gableField.value;
      draft.particles = particlesField.value;
      draft.particleRate = rateField.value / 100;
      draft.particleX = particleXField.value;
      draft.particleY = particleYField.value;
      if (picked && coloursOk()) {
        const kind = LIGHT_TYPES[picked.light];
        const own = { light: picked.light };
        for (const key of Object.keys(fields)) {
          const value = fields[key].value;
          if (OBJECT_LIGHT_PLACES[key] ? value !== 0 : value !== kind[key]) own[key] = value;
        }
        spots[state.spot] = own;
        draft.light = spots;
      }
      const text = JSON.stringify(draft);
      if (text === shown) return;
      shown = text;
      this.apply(key, draft);
    };
    // a kind of light picked: its own settings start again from the new kind's, but it stays where it is
    const kindChanged = () => {
      if (!picked || kindField.value === picked.light) return false;
      spots[state.spot] = { light: kindField.value, ...(picked.x ? { x: picked.x } : {}), ...(picked.y ? { y: picked.y } : {}) };
      draft.light = spots;
      state.savedName = nameField.value;
      reopen();
      return true;
    };

    const savedName = () => cleanMapName(nameField.value); // mapfile.js
    FormBox.open({
      title: `Object: ${state.isNew ? 'new' : name}`,
      hint: 'Changes show on the map and in the preview as you go',
      confirmLabel: 'Save',
      tabs: [
        { label: 'Object', rows: objectRows },
        { label: 'Shadow', rows: shadowRows },
        { label: 'Particles', rows: particleRows },
        { label: 'Lights', rows: lightRows },
        ...spotTabs,
      ],
      minRows: 10,
      sideWidth: LIGHT_PREVIEW.sideWidth,
      side: lightPreviewSide({
        object: () => ({ type: key }),
        marks: () => (picked ? [objectLightMarks(key)[state.spot]].filter(Boolean) : []),
      }),
      onUpdate: () => {
        if (lightChoice.value >= 0 && lightChoice.value !== state.spot) {
          state.spot = lightChoice.value;
          state.savedName = nameField.value;
          reopen();
          return;
        }
        if (kindChanged()) return;
        read();
      },
      canConfirm: () => savedName() !== '' && coloursOk() && (savedName() === key || !OBJECT_TYPES[savedName()] || savedName() === name),
      onCancel: () => this.putBack(state),
      onConfirm: () => {
        read();
        const saved = savedName();
        if (saved !== key) {
          // a copy under its new name, and the one it started from back how it was
          this.putBack(state);
          this.apply(saved, draft);
        }
        if (Editor.tab === 'object') Editor.pick({ kind: 'object', name: saved });
        if (exporting) this.export();
      },
    });
  },

  // makes object `key` what the draft says, as its file would
  apply(key, draft) {
    // chosen pictures aren't files yet, so the game is handed them first (art.js), or it'd look for
    // them in the game's folders
    for (const setting of ['image', 'glowImage']) {
      const path = draft[setting] && pictureObject(draft[setting]).image;
      if (this.pictures[path]) useChosenPicture(draft[setting], this.pictures[path].img, key);
    }
    defineObject(key, JSON.parse(JSON.stringify(typeToData({ ...OBJECT_DEFAULTS, ...draft }, OBJECT_DEFAULTS))));
    prepareArt({ [key]: OBJECT_TYPES[key] }, 'object'); // utils.js
    worldMap.updateSolidCells(); // sketch.js, tilemap.js
  },

  // puts the object back how it was when the box opened (a new one goes again)
  putBack(state) {
    if (state.isNew) delete OBJECT_TYPES[state.key];
    else OBJECT_TYPES[state.key] = state.original;
    worldMap.updateSolidCells();
  },

  // the first free name out of new-object, new-object-2...
  freeName() {
    let name = 'new-object';
    for (let n = 2; OBJECT_TYPES[name]; n++) name = `new-object-${n}`;
    return name;
  },

  // downloads the files of new or changed objects and the pictures chosen for them (datafiles.js)
  export() {
    const used = new Set(Object.values(OBJECT_TYPES).flatMap((type) => ['image', 'glowImage', 'openImage'].map((setting) => type[setting] && pictureObject(type[setting]).image)));
    const pictures = [];
    for (const [path, { file }] of Object.entries(this.pictures)) {
      if (!used.has(path)) continue;
      pictures.push({ name: file.name, data: file, folder: DATA_KINDS.object });
      delete this.pictures[path];
    }
    DataFiles.export(['object'], [...pictures, ...glassToExport()]);
  },
};

// a picture setting (art.js) as { image, ... }, its scale, and its file's name
function pictureObject(setting) {
  return typeof setting === 'string' ? { image: setting } : setting;
}

function pictureScale(draft) {
  const setting = draft.image ?? draft.glowImage;
  return setting ? pictureObject(setting).scale ?? ART_SCALE : ART_SCALE;
}

function pictureFile(setting) {
  return pictureObject(setting).image.split('/').pop();
}

// tells the game a picture setting's picture is img, one chosen from the computer that isn't in
// the game's folders yet (getArt() in art.js would try to load it from there)
function useChosenPicture(setting, img, name) {
  const key = typeof setting === 'string' ? setting : JSON.stringify(setting);
  if (ART_CACHE.get(key)?.img === img) return;
  const art = { ...PICTURE_DEFAULTS, ...pictureObject(setting), still: null, kind: 'object', name, img };
  art.scale ??= ART_SCALE;
  ART_CACHE.set(key, art);
}

// ---------- Help > Lights and buildings ----------

// how lighting works and how to put your own lights, buildings and signs in the game, in a GuideWindow
// (ui.js) like Help > Making tiles. change the words here
// ---------- View > Tile heights ----------
// what the light makes of the map, over it (the editor, or dev mode's menu): each tile's part in a
// wall (tileHeight() and wallFace() in tiles.js), its height on the top row of each wall top, and the
// fronts of objects that shadows climb (things()). floor's left clear. each [words, colour]
const HEIGHT_KEY = {
  top: ['Wall top (px tall)', [235, 80, 70]],
  low: ['Low wall top', [245, 160, 50]],
  face: ['Wall face', [70, 140, 255]],
  ledge: ['Ledge (light goes over)', [80, 200, 120]],
  front: ['Object front', [250, 225, 90]],
};

function drawTileHeights(map, camera) {
  const view = camera.view();
  const px = 1 / camera.zoom;
  const kindOf = (type) => {
    const h = tileHeight(type);
    if (reachesCeiling(type)) return 'top';
    if (h > 0) return 'low';
    if (wallFace(type)) return type.ledge ? 'ledge' : 'face';
    return null;
  };
  push();
  noStroke();
  setText(9 * px, BOLD, CENTER, CENTER);
  const c0 = Math.max(map.left, Math.floor(view.left / TILE));
  const c1 = Math.min(map.left + map.cols - 1, Math.floor(view.right / TILE));
  const r0 = Math.max(map.top, Math.floor(view.top / TILE));
  const r1 = Math.min(map.top + map.rows - 1, Math.floor(view.bottom / TILE));
  for (let row = r0; row <= r1; row++) {
    for (let col = c0; col <= c1; col++) {
      const type = map.get(col, row);
      const kind = kindOf(type);
      if (!kind) continue;
      fill(...HEIGHT_KEY[kind][1], 90);
      rect(col * TILE, row * TILE, TILE, TILE);
      // the height once, on a top's first row, when there's room for it
      if ((kind === 'top' || kind === 'low') && camera.zoom >= 1.5 && tileHeight(map.get(col, row - 1)) !== tileHeight(type)) {
        fill(255);
        text(tileHeight(type), (col + 0.5) * TILE, (row + 0.5) * TILE);
      }
    }
  }
  noFill();
  stroke(...HEIGHT_KEY.front[1]);
  strokeWeight(px);
  for (const obj of map.standingObjects()) {
    const type = OBJECT_TYPES[obj.type];
    const shadow = objectShadow(type);
    if (shadow === 'none' || map.standsOnWall(obj)) continue;
    const w = Math.max(type.width * TILE, artDrawnSize(getArt(type.image, 'object', type.name))?.w ?? 0);
    const tall = shadow === 'box' ? objectHeight(type) : artDrawnSize(getArt(type.image, 'object', type.name))?.h ?? 0;
    const x = (obj.col + type.width / 2) * TILE - w / 2;
    const y = (obj.row + type.height) * TILE;
    if (tall > 0 && x < view.right && x + w > view.left && y > view.top && y - tall < view.bottom) rect(x, y - tall, w, tall);
  }
  // the key, in the top left under the editor's bars
  const rows = Object.values(HEIGHT_KEY);
  const kx = view.left + 56 * px;
  const ky = view.top + 40 * px;
  noStroke();
  fill(0, 0, 0, 170);
  rect(kx, ky, 160 * px, (rows.length * 14 + 8) * px);
  setText(11 * px, BOLD, LEFT, CENTER);
  rows.forEach(([words, colour], i) => {
    const y = ky + (11 + i * 14) * px;
    fill(...colour);
    rect(kx + 6 * px, y - 4 * px, 8 * px, 8 * px);
    fill(255);
    text(words, kx + 20 * px, y);
  });
  pop();
}

function openLightGuide() {
  const blocks = [
    { heading: 'How a map is lit' },
    { text: 'Every map is lit. Map > Atmosphere is the one box for it: the Map tab puts the map in a world and says whether it\'s outside, inside or underground, and the map gets its world\'s look for there. Light sets its Glow (the light everywhere, so a room isn\'t black without lamps), shadows, and under Bounce and corners how light fills a room. The time of day, the sky and the weather are its world\'s (Time and Weather), so it\'s the same hour inside a house as outside it. In dev mode J turns lighting off and Shift + J shows just the light, the clearest way to see what it\'s doing. Holding ; or \' winds the time of day back or forward to test it (Shift for slowly), and O puts the map\'s own time back.' },
    { heading: 'Lights are kinds' },
    { text: 'Every light is a kind, a file in lights/: a street lamp, a window, a torch. Lights tab > New makes one, and Edit (or right click it in the palette) changes it, everywhere at once. A light is a point, or a bar when it has a Length (a neon tube, a strip light, a row of windows). Beam width under 360 makes it a beam pointing one way: a window or a sign shines out of its front and not behind it. Night lights only come on in the dark.' },
    { heading: 'Placing lights' },
    { text: 'Every kind can be placed on its own from the Lights tab, as light-<name>, a mark in the editor and nothing in the game. Right click any light on the map to change just that one: its colour, where it sits, its shape. That\'s saved in the map, and Save as turns it into a kind of its own.' },
    { heading: 'Your own building' },
    { text: 'Objects tab > New (or right click an object) opens the object box. Picture: a png from your computer, drawn with its bottom middle on the middle of its base, so a building\'s roof goes up above its tiles. Width and Depth are the tiles its base covers. Art px is 2 for art drawn at 16 px a tile.' },
    { text: 'Glow is a second png the same size, with only the parts that light up (windows, neon tubes) and everything else see-through. Those stay bright at night and dark by day, and flicker with its first light.' },
    { text: 'Shadow: a block for buildings, so light can\'t get through them, their front is lit by what reaches their base and their roof by the sky. Its shadow is its picture\'s shape, less its roof (drawn as deep as its tiles above its front), slanted away from each light. Block height is how tall the front wall is in px, with roof above it. Trees, posts and signs use their picture, slanted along the ground away from each light. Something drawn with its top showing (a boulder, a car, a table) wants a Base depth: the px of its picture that are its top seen from above, so its shadow comes from the whole of it and only what stands above it counts as height.' },
    { heading: 'Lights on a building' },
    { text: 'On the Lights tab, Add a light for each window or lamp. Across and Down put it on the picture, from the middle of its base (the preview marks the one you\'re on), and Height is how far up it is. A wide window wants a longer Length than a small one, and any setting here is just this light\'s, over its kind\'s, so each window can be its own size, colour and brightness.' },
    { heading: 'Indoors' },
    { text: 'A map that\'s inside or underground gets no sky, only its own light. Light > Bounce and corners: Bounce sends light back off whatever it lights, in its colour, and Corners darkens the foot of walls and round furniture. A wall\'s face is a solid tile with Height none under a wall\'s top, lit like the floor at its foot.' },
    { heading: 'Walls, floors and heights' },
    { text: 'A tile is floor, a wall\'s top or a wall\'s face, by its Solid tick and its Height (tile box, Light tab). Floor isn\'t solid. A wall is a top (solid, with a height: 32 normally, 96 for a tall wall) over faces (solid, Height none), one tile wide or a whole room\'s side, and a pillar is the same thing one tile wide. Make a top as tall as its faces are deep (96 over three rows of faces). Under 32 is a low wall a lamp above can shine over. View > Tile heights colours the map by what each tile is and outlines the fronts of objects, so you can see why light does what it does, and Map > Check for problems finds faces light gets through.' },
    { text: 'Shadows climb what they reach: walls\' faces, and the fronts of buildings, crates, trees and anything standing, so a dummy in front of a house throws its shadow up the wall. A window with Shadows ticked shadows its soft light too, so a crate by the glass leaves a soft shade behind it.' },
    { text: 'A window is a light with Window ticked, at the foot of the wall, pointing into the room, Length as wide as the glass, from Sill up to Height. It lets in the sky outside: a soft glow, and the sun, moon or lightning straight through as a patch the shape of its panes that moves with the time of day. Its Shows setting draws the outside on its glass (its world\'s sky at this hour, stars at night, and Ground % of it the ground it looks out on), or its object\'s glow picture. The Glass tab\'s Picture is a png of the glass (stained glass, bars, an arch) instead of panes.' },
    { heading: 'Worlds' },
    { text: 'Map > New world asks what kind of world (meadow, desert, haunted, space...), whether its days go round, what it has (outside, inside, underground) and its weather, and makes it with a look of its own for each place. The atmosphere box\'s Time tab (also Map > Time of day) changes its clock and, under Sun and sky, where the sun is, the sky\'s colours, stars and the ground its windows look out on. Weather is what falls outside, its lightning and its sound: inside it\'s muffled with the lightning at the windows, and underground it doesn\'t reach. Every map in a world changes with it. Save and export downloads it for worlds/, and save the map so it remembers which world it\'s in.' },
    { text: 'A spotlight is a light with a Pool, hung up at Height and pointed (Points, Throw) where its pool lands. Its glass picture is what it throws: leaves, a mirror ball\'s specks. Follow swings it onto the player. Beam in the air and Dust show its beam in hazy air, for windows too.' },
    { heading: 'The preview' },
    { text: 'The preview is a little world drawn and lit like the map. Pick night, dusk, day or a cave with no sky, tick Just the light to see the light and shadows on their own, and drag in it to move the person standing there and watch their shadow go round.' },
    { heading: 'Putting it in the game' },
    { text: 'Save keeps it until the page reloads. Save and export downloads the files: put the object\'s .json and its pictures in assets/squimble-quest/objects/ and add its name to objects/index.json (the message says which). New lights go in lights/ the same way, from the Lights tab\'s Export. The pictures are found by their file name, so keep it.' },
  ];
  UI.add(new GuideWindow({ title: 'Lights and buildings', w: 440, h: 480, group: 'editor', blocks }));
}
