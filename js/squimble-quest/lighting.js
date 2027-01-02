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
// light-playhouse (a band on a raised stage lit by gels on lighting towers and a lamp under the valance,
// two follow spots on stands, a turning mirror ball over a lit dance floor, table lamps), joined in a
// ring by their doors. their art is in objects/indoor-test/ and lights/glass/.
//
// ---------- the files ----------
// lighting.js is the core: this overview, LIGHTING, the frame (Lighting.draw(), build()), canvases and
// light shapes. the rest add to it (Object.assign(Lighting, ...)), each with its own header:
//   lightkinds.js    light kinds (lights/), their settings, flickers, and where lights come from
//   lightshadows.js  what blocks light: walls, buildings, standing things' shadows (steps 3 and 5)
//   lightwindows.js  indoors: windows, spotlight pools, beams in the air, bounce and corners
//   glcanvas.js      the canvases light's worked out on, on the graphics card (LIGHTING.gpu)
//   lightlanding.js  step 4: the light through windows on the things in its way
//   lightgl.js       WebGL helpers: ShaftGL, and without glcanvas.js, ShadowGL and StripGL
//   lightlamps.js    step 4: lights with shadows, each on its own slot
//   lightthings.js   steps 2 and 6: silhouettes, and each thing's own light, rim and glow
//   lightplants.js   step 6: the light on grass, flowers and shrubs, and shrubs' shadows
//   lightlive.js     on lower levels, the lights and glowing paint drawn over the light map each frame
//   lighteditor.js   the Lights boxes, their preview, Help > Lights and buildings, View > Tile heights
//   objecteditor.js  the object box (picture, size, shadow and lights of an object)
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
//      then some of the sky's light is taken off the ground round their feet (groundshade.js)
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
// all), more than the drawing they do, and as much again in the browser's GPU process. so all of this
// goes on the graphics card (glcanvas.js), the calls the same but only written down, then drawn
// together. without WebGL 2 it's on 2D canvases, where standing things' shadows, hundreds of copies of silhouettes,
// go down on the GPU in one go (ShadowGL), and so does their light at their feet with a crowd about
// (StripGL); shadows that couldn't land where they're used aren't drawn (layShadow()'s clip); and
// cutting things out of the glow skips anywhere nothing glows yet (GlowMarks). LIGHTING.gpuShadows
// off puts the shadows back on 2D canvases, exactly as they were
// liquids react to it too (surface.js): the frame's lights and sky are kept (Lighting.frame), and the
// surface drawn next frame glints and mirrors the lights by how lit it is there
// (lightNear()). in step 1 the liquid adds the sky's light it gives back, and the lights' reflections,
// to the light map (Surface.lightUp()).
// while the sun's low (the golden hour, LIGHT_SKY in lightkinds.js) it also lights the air, with the shade of
// whatever's in its way streaking through it (sunRays(), on the glow), and wraps round the side of things it's on
// (wrapSun()). neither's on Low.
// then Lighting.drawGlow() (sketch.js, after the atmosphere so it shows through fog) puts the glowing
// paint over the top in its lit colours (an object's glowImage is the same picture as its image with
// only the glowing pixels, drawn lit: the windows yellow, the neon tubes bright), as bright as its light
// is now, so a night light's windows are dark by day and a neon sign's tubes stutter with its light.
// then the glow: halos round lights, and a light pixel of bloom round glowing paint.
//
//
// ---------- taking it out ----------
// delete the files above and their <script> tags (squimble-quest.html) and lines atop sketch.js, surface.js's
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
// shortcut: lights that don't cast shadows (glowing particles, items, glowing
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
  // how far up a wall a lamp's light stays full, as a part of how far it reaches, before it fades (lampsUpFaces())
  faceFade: 0.55,
  // and one shining at something standing (a tree) lights a round patch of it, fading off over this many world
  // px above that (beamUp())
  beamFade: 56,
  // light pixels towards the sun its light is sampled from, so a character's own shadow (which starts
  // at its feet) doesn't put it in shade
  nudge: 2,
  // the light map's worked out on the graphics card (glcanvas.js), when there's WebGL 2. off, or
  // without it, it's on 2D canvases, helped by the two below
  gpu: true,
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
  // the light outdoors in the dead of night, [r, g, b] 0 to 1, the same under every sky. like Stardew Valley's
  // it has hardly any red or green in it, so things lose their own colours and sink into one deep blue: you
  // can make out where you're going, and not much else without a light. lower is darker
  night: [0.045, 0.055, 0.26],
  // how much of the moon's light and shadows is left then, 0 to 1. they pick out the shape of everything, so
  // the more there is the easier it is to see
  nightMoon: 0.1,
  // how far up the moon is when it's fully dark, 0 to 1 of the way to its highest. it gets darker bit by bit
  // till then (0.75 is about 21:15), and sunsets and sunrises keep their light
  nightFull: 0.75,
  lowest: 10,
  // a low sun (sky.low, 0 to 1): how far up it is when it starts (0 the horizon, 1 midday) and how much lower when
  // it's all there. by then shadows are up to `shadow` times as long as their thing's tall and at least `shade`
  // dark, and anything over `up` px tall has the sun on its top even where its feet are in the shade, `tops` as
  // bright as its colour in LIGHT_SKIES, all of it by `full` px
  lowSun: { from: 0.6, over: 0.35, shadow: 2.4, shade: 0.9, up: 40, full: 150, tops: 0.42 },
  // a low sun in the air (sunRays()): how bright, times the sky's haze (LIGHT_SKIES), how far things' shade
  // streaks through it, px, light px in one of its own, as it's soft anyway, and how bright the sun is when all of it
  // (and of sunWrap) shows, so they go down with it
  rays: { strength: 2.4, length: 260, step: 4, sun: 0.7 },
  // and round the side of things it's on (wrapSun()): how far in it goes, times how big the thing is, and how
  // much of their light again it adds at the edge
  sunWrap: { reach: 0.3, much: 0.7 },
  // the longest a shadow gets, px
  longestShadow: 360,
  // and times as long as its thing is tall, eased up to rather than stopped at (shadowLength()): the sun's,
  // and a lamp's, which is also kept under lampShadowMost px. by its real length a lamp post's at sunset was
  // a faint line across half the screen. buildings block a lamp for as far as it goes
  sunShadow: 1.3,
  lampShadow: 2.5,
  lampShadowMost: 160,
  // items on the ground, and glowing particles (their radius is their size times this)
  drop: { radius: 44, strength: 0.55, height: 6 },
  particleRadius: 7,
  // light off anything burning (a light whose flicker is fire, and fire.js's) goes redder the further it gets: its
  // dimmer colours fall off this much faster than its brightest (emberFade()), and all of it this much
  // faster than a lamp's, so it's a warm pool with the dark close round it
  ember: 1.3,
  emberDark: 1.25,
  // fire (fire.js): its light's colour, this much of the way from its body's to its bright band's, how far its light
  // gets (px, for a full light) and how high off the ground it is, and people and arrows on fire light
  // round them this far (px) this brightly
  fireTint: 0.28,
  fireReach: 220,
  fireHeight: 14,
  // fire particles share a light per this many px square, at most this bright (1 is a full light). lights on top of each
  // other share their brightness, so a whole field burning is never brighter than fireAll anywhere
  fireGroup: 64,
  fireMost: 1.15,
  fireAll: 1.4,
  // how far it moves about with the flames, px, and its glow in the air round it: how bright, and how big, px
  fireSway: 9,
  fireGlow: 0.24,
  fireGlowSize: 72,
  // the brightest this many of those cast shadows (the rest just light up), leaving lamps room in
  // maxShadowed
  fireShadowed: 2,
  burning: { radius: 140, strength: 0.85, height: 24 },
  burningArrow: { radius: 64, strength: 0.6 },
  // a laser bolt (guns.js) lights round it this far, this brightly
  laserBolt: { radius: 56, strength: 0.7 },
  // the light on the end of a lamplighter's pole, over a candle's settings (lightkinds.js)
  poleLight: { radius: 120, strength: 0.75, glow: 0.6, glowSize: 7, wander: 0 },
  // a gun's muzzle flash (guns.js) lights round it this far, this brightly, for its moment
  muzzleFlash: { radius: 110, strength: 1.1 },
  // windows: how much of the sky spills in as their soft beam, how bright the sky is for their glass
  // to glow fully, and how side on the sun can be (0 to 1, along the wall) and still come through
  windowSpill: 0.55,
  windowFull: 0.45,
  windowGrazing: 0.04,
  // how far past grazing the sun must come in, and how bright it must be (0 to 1), for a window's
  // spill shadows to go wholly the sun's way (awayFrom())
  windowSunFull: 0.3,
  // spotlights: the most a low one's pool stretches (one that follows less, so it's a round spot you stand in,
  // not slivers of light down either side of your shadow), how fast one that follows catches up (bigger is
  // quicker), and how big the lens its beam leaves from is, px
  poolStretch: 3,
  followStretch: 2,
  followSpeed: 2.5,
  // how far up you one that follows points, px: at your feet, its light stopped at your knees on a wall behind you
  followUp: 12,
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

// ---------- the sun and moon ----------

// the hour's sky light, and the sun or moon: { sky, sun, elevation (degrees), angle (radians, the way
// along the ground towards it), dark (how far lamps are on, 0 to 1), day (it's the sun, not the moon), haze
// ([r, g, b] light in the air) }, sun null
// when neither's up. a is the atmosphere. outdoors nights are darkened (LIGHTING.night), unless darken is false: what comes in
// through windows (Lighting.outside) isn't, so moonbeams still show in a dark room
function skyAt(a, hour, darken = true) {
  const h = ((hour % 24) + 24) % 24;
  const colours = LIGHT_SKIES[a.lightSky] ?? LIGHT_SKIES['']; // lightkinds.js
  const mix = skyHour(colours, hour);
  const reach = a.lightSun / 100;
  const sky = mix('sky').map((c) => c * reach);
  // by the sky before the night darkens it, or a bluer night would turn the lamps down
  const dark = Math.max(mix('dark'), Math.min(1, (0.42 - Math.max(...sky)) / 0.2));
  // up is 0 at the horizon and 1 at midday (or midnight for the moon)
  const day = h >= 6 && h <= 18;
  const up = Math.sin(Math.PI * (((day ? h : h + 24 - 18) % 24) - (day ? 6 : 0)) / 12);
  const haze = mix('haze').map((c) => c * reach);
  // how much of the look's own glow (lightAmbient) there is
  const glow = mix('glow') ?? 1;
  if (up <= 0 || reach <= 0) return { sky, sun: null, dark, day, haze, glow };
  const colour = day ? mix('sun') : colours.moon;
  const t = day || !darken ? 0 : Math.min(1, up / LIGHTING.nightFull);
  const night = t * t * (3 - 2 * t);
  // some skies' moon keeps to its own side, whichever way their sun goes (moonFrom in LIGHT_SKIES)
  const from = (day ? null : colours.moonFrom) ?? a.lightSunFrom;
  const moonlit = 1 - (1 - LIGHTING.nightMoon) * night;
  // it rises a quarter turn round from where it is at midday and sets a quarter turn the other way
  const through = day ? (h - 6) / 12 : ((h + 6) % 24) / 12;
  const angle = radians(from + 90 - through * 180);
  const highest = day ? LIGHTING.sunHighest : LIGHTING.moonHighest;
  // it comes up slowly: by its square root alone it was suddenly there, and gone at sunset
  const risen = Math.min(up ** 0.5, up * 4.5);
  const low = day ? Math.max(0, Math.min(1, (LIGHTING.lowSun.from - up) / LIGHTING.lowSun.over)) : 0;
  return {
    low,
    // it's still on the tops of things after it's gone from the ground
    tops: low > 0 ? colour.map((c) => c * reach * LIGHTING.lowSun.tops * Math.min(1, up * 20)) : null,
    sky: sky.map((c, i) => c + (LIGHTING.night[i] * reach - c) * night),
    dark,
    day,
    haze,
    glow,
    sun: colour.map((c) => c * reach * risen * (day ? 1 : 0.6) * moonlit),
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
  const { ambient } = f;
  const { sun } = f.sky;
  const rgb = [ambient[0] + (sun ? sun[0] : 0), ambient[1] + (sun ? sun[1] : 0), ambient[2] + (sun ? sun[2] : 0)];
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

// the brightest of lightNear()'s r, g and b at each corner of a grid, cols x rows of them step px apart from x0, y0,
// row by row. a light at a time over just the corners it reaches, as a lake has thousands of them
function lightGrid(f, x0, y0, cols, rows, step) {
  const sum = new Float64Array(cols * rows * 3);
  const { sun } = f.sky;
  for (let i = 0; i < sum.length; i++) sum[i] = f.ambient[i % 3] + (sun ? sun[i % 3] : 0);
  for (const l of f.lights) {
    const cos = l.length ? Math.cos(l.angle) : 0;
    const sin = l.length ? Math.sin(l.angle) : 0;
    const half = l.length ? l.length / 2 : 0;
    const wide = l.radius + Math.abs(cos) * half;
    const tall = l.radius + Math.abs(sin) * half;
    const lastCol = Math.min(cols - 1, Math.floor((l.x + wide - x0) / step));
    const lastRow = Math.min(rows - 1, Math.floor((l.y + tall - y0) / step));
    for (let row = Math.max(0, Math.ceil((l.y - tall - y0) / step)); row <= lastRow; row++) {
      for (let col = Math.max(0, Math.ceil((l.x - wide - x0) / step)); col <= lastCol; col++) {
        let dx = x0 + col * step - l.x;
        let dy = y0 + row * step - l.y;
        if (half) {
          const along = Math.max(-half, Math.min(half, dx * cos + dy * sin));
          dx -= cos * along;
          dy -= sin * along;
        }
        const d = Math.hypot(dx, dy);
        if (d >= l.radius) continue;
        if (l.cone !== null && d > 0) {
          const off = Math.abs(((Math.atan2(dy, dx) - l.aim + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
          if (off > l.cone / 2) continue;
        }
        const k = lightFade(d / l.radius);
        const at = (row * cols + col) * 3;
        for (let i = 0; i < 3; i++) sum[at + i] += l.rgb[i] * k;
      }
    }
  }
  const grid = new Float32Array(cols * rows);
  for (let i = 0; i < grid.length; i++) grid[i] = Math.max(sum[i * 3], sum[i * 3 + 1], sum[i * 3 + 2]);
  return grid;
}

// ---------- canvases ----------

// how many parts building() is in, at most
const LIGHT_PARTS = 11;

// a plain canvas that only ever grows, so changing size (zooming) doesn't keep remaking it
function lightCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  return { canvas, ctx: canvas.getContext('2d') };
}

function fitCanvas(c, w, h) {
  if (c.canvas.width >= w && c.canvas.height >= h) return;
  if (c.canvas.width < w) c.canvas.width = grownTo(w); // glcanvas.js
  if (c.canvas.height < h) c.canvas.height = grownTo(h);
}

// a p5 graphics that things can be drawn into with their own drawing code (drawingInto())
function lightGraphics(w, h) {
  const g = createGraphics(w, h);
  g.pixelDensity(1);
  // wiped by the graphics card resetting (remakePictures() in art.js): too small for anyone, so they make another
  g.canvas.addEventListener('contextrestored', () => { g.width = g.height = 0; });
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

// how much of a beam, in from each side, its light fades over, radians
function beamSoft(l) {
  return Math.min(l.cone / 2, Math.max(radians(6), l.cone * LIGHTING.beamSoftness));
}

// a wedge of a beam from x, y with soft sides, fading in over LIGHTING.beamSoftness of its width from
// its edge, so nothing ever goes past it (a sign's 180 degree beam stops dead along its front): a conic
// gradient going round from straight behind it, so its middle is halfway
function beamWedge(ctx, l, x, y) {
  const turn = Math.PI * 2;
  const half = l.cone / 2 / turn;
  const soft = beamSoft(l) / turn;
  const mask = ctx.createConicGradient(l.aim - Math.PI, x, y);
  mask.addColorStop(0, 'rgba(0, 0, 0, 0)');
  mask.addColorStop(0.5 - half, 'rgba(0, 0, 0, 0)');
  mask.addColorStop(0.5 - half + soft, '#000');
  mask.addColorStop(0.5 + half - soft, '#000');
  mask.addColorStop(0.5 + half, 'rgba(0, 0, 0, 0)');
  mask.addColorStop(1, 'rgba(0, 0, 0, 0)');
  return mask;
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

  // the box round everything marked, in light px of a light map that's cols x rows of them, cell world px each,
  // or null if there's nothing
  box(which, cell, cols, rows) {
    const grid = this[which];
    let [c0, r0, c1, r1] = [Infinity, Infinity, -1, -1];
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (!grid[r * this.cols + c]) continue;
        c0 = Math.min(c0, c);
        c1 = Math.max(c1, c);
        r0 = Math.min(r0, r);
        r1 = r;
      }
    }
    const x = Math.floor((c0 * this.size) / cell);
    const y = Math.floor((r0 * this.size) / cell);
    const w = Math.min(cols, Math.ceil(((c1 + 1) * this.size) / cell)) - x;
    const h = Math.min(rows, Math.ceil(((r1 + 1) * this.size) / cell)) - y;
    return w > 0 && h > 0 ? { x, y, w, h } : null;
  },

  // a light's halo (drawHalo()), and its window's view (drawWindowView()), with room to spare
  markHalo(l, cell) {
    const r = l.glowSize + l.length / 2 + 2 * cell;
    this.mark('glow', (l.glowX ?? l.x) - r, l.y - (l.up ?? l.z) - r, r * 2, r * 2);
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
  // what colour the look's sky turns what comes on at night (LIGHT_SKIES in lightkinds.js), or null
  lamps: null,
  // how many times further they reach under it
  lampReach: 1,
  // the light map is stored divided by this, to leave room for lights adding up (LIGHTING.headroom).
  // 1 in browsers that can't filter a canvas, which then just go white where lights overlap
  headroom: 1,
  // the context the canvases below are on (GLCanvas.on()), or false if they're 2D ones
  onGpu: false,
  // plain canvases (sheet()): the light map and the rolled off one, the glow, the glowing paint,
  // the sun, one light, a shadow mask, the strips each thing's light is sampled into, a thing on its
  // own, a strip averaged, and the silhouettes shrunk a little (core)
  canvases: null,
  // the silhouettes and glowing paint of this frame's things (p5 graphics, drawingInto())
  atlas: null,
  glowAtlas: null,
  // the canvases the silhouettes and their glowing paint end up on, a slot each: the atlases', or with the
  // lighting on the graphics card, sheets the atlases are only part of
  bodies: null,
  paints: null,
  // what this frame drew, for dev mode's info panel
  stats: { lights: 0, shadowed: 0, things: 0, ms: 0 },
  // true shows just the light map (Shift + J in dev mode), the easiest way to see what it's doing
  onlyLight: false,
  // are shots' shadows laid with everything else's now (layShots())? if not they draw a plain one (weapons.js)
  casting: false,
  // set if something went wrong, which turns it off until the page reloads rather than break the game
  broken: false,
  // the sky outside, whatever Sky % is, for windows (windowFrom()): { sky, sun (or null), toward (the
  // way along the ground to it), elevation }, lightning added in. made each frame by build()
  outside: { sky: [0.48, 0.52, 0.6], sun: null, toward: { x: 0, y: -1 }, elevation: 60 },
  // goes up every time StripGL's sources might have changed (flushSamples())
  sampleStamp: 0,
  // what each spotlight that follows is swinging after now, by its random, { x, y, t }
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

  // window l's room this frame (windowRoom()), or an indoor spotlight's (the one its lamp stands in, so its
  // beam doesn't hang over the walls and the dark past them), or null if it hasn't got one
  roomOf(l) {
    const on = this.roomsOn;
    if (!on || !(l.window || (l.pool && placeOf(on.map) === 'inside'))) return null; // atmosphere.js
    const from = l.window ? l : { x: l.x, y: l.y - 1 - TILE / 2, aim: Math.PI / 2 };
    const key = `${Math.floor((from.x + (Math.cos(from.aim) * TILE) / 2) / TILE)},${Math.floor((from.y + (Math.sin(from.aim) * TILE) / 2) / TILE)}`;
    if (!this.rooms.has(key)) {
      on.tiles ??= openTiles(on.map, on.area);
      this.rooms.set(key, windowRoom(on.tiles, from));
    }
    return this.rooms.get(key);
  },

  // clips ctx (in world positions) to light l's room, if it has one (roomOf())
  clipToRoom(ctx, l) {
    const room = this.roomOf(l);
    if (!room) return;
    ctx.beginPath();
    for (const r of room) ctx.rect(r.x, r.y, r.w, r.h);
    ctx.clip();
  },

  // where a spotlight that follows (at l, normally pointed at x, y) is pointed now: swinging towards
  // the player while they're in its reach, and back when they leave, catching up like a heavy lamp
  // someone's turning would. `after` is what it's swinging after, which its stand turns to
  // (lightsOfObject()): not worked out from where the lens is, as turning moves that
  followed(key, l, x, y) {
    const you = typeof player !== 'undefined' && player && !player.dead ? { x: player.x, y: player.y + player.h / 2 } : null;
    // through your middle, so it lands that much further on
    const on = l.z / Math.max(1, l.z - LIGHTING.followUp);
    const want = you && Math.hypot(you.x - l.x, you.y - l.y) < l.kind.radius ? you : { x: l.x + (x - l.x) / on, y: l.y + (y - l.y) / on };
    let aim = this.aims.get(key);
    if (!aim) this.aims.set(key, (aim = { ...want, t: this.time }));
    const dt = Math.max(0, Math.min(0.1, this.time - aim.t));
    aim.t = this.time;
    const k = 1 - Math.exp(-dt * LIGHTING.followSpeed);
    aim.x += (want.x - aim.x) * k;
    aim.y += (want.y - aim.y) * k;
    return { x: l.x + (aim.x - l.x) * on, y: l.y + (aim.y - l.y) * on, after: aim };
  },

  // the look map is lit by (Atmosphere.current() in atmosphere.js), or null while lighting's off: dev
  // mode's J, or it broke
  settings(map) {
    if (this.broken || this.off || !map) return null;
    return Atmosphere.current(map);
  },

  // the tops of this frame's map's tall walls, indoors (build())
  tallTops: [],

  // how many light maps there have been. a preview's is on the same canvases as the game's
  built: 0,
  // the next one, if it's being made in parts (building())
  making: null,

  // J in dev mode turns it off to see a map plain (debug.js)
  off: false,

  // every frame the game isn't paused (sketch.js)
  update(dt, map) {
    this.time += dt;
    // new and renamed light kinds show up in the Lights tab
    if (Editor.active && this.tabFilled !== Editor.changes) {
      fillLightsTab();
      this.tabFilled = Editor.changes;
    }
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
    const last = this.frame;
    this.frame = null;
    const a = this.settings(map);
    const level = Graphics.now; // graphics.js
    this.casting = Boolean(a) && a.lightShadows > 0 && level.cast;
    if (!a) return;
    const started = performance.now();
    try {
      const settings = level.plain ? { ...a, ...GRAPHICS_PLAIN } : a;
      const left = last && level.lightParts ? this.framesLeft(last, camera) : 0;
      if (!this.lasts(last, camera, map, level)) this.frame = this.build(camera, map, settings, null, level);
      else if (level.lightParts && !this.making && last.age < level.lightEvery && left > LIGHT_PARTS) this.frame = last;
      else if (level.lightParts) {
        // the last one's used till the next is done, a part of it each frame, or more if the camera's nearly off its edge
        if (this.making && this.onGpu) GLCanvas.frame(); // real canvases have changed since its last part
        if (!this.making) this.partsDone = 0;
        this.making ??= this.building(camera, map, settings, null, level);
        this.frame = last;
        for (let i = Math.ceil((LIGHT_PARTS - this.partsDone) / Math.max(1, left - 1)) || 1; i > 0; i--) {
          this.partsDone++;
          const { done, value } = this.making.next();
          if (!done) continue;
          this.frame = value;
          this.making = null;
          break;
        }
      } else {
        if (this.follow(last)) last.lay(); // lightthings.js
        this.frame = last;
      }
      this.freshLights(this.frame, map, level, camera.view()); // lightlive.js
      this.compose(this.frame, this.onlyLight);
    } catch (err) {
      // never let an experiment stop the game
      console.warn(`Lighting stopped working, so it's off until the page reloads: ${err.stack ?? err}`);
      this.broken = true;
      this.casting = false;
      this.frame = this.making = null;
    }
    this.stats.ms = performance.now() - started;
  },

  // can the light from a frame or two back be used again? (lower graphics levels)
  lasts(f, camera, map, level) {
    // its canvases went with the graphics card's context, or remakePictures() let them go (art.js)
    if (!this.canvases || this.onGpu !== (LIGHTING.gpu && GLCanvas.on())) return false;
    // nor if they've been wiped by it growing for the rain's
    if (this.onGpu && f?.grown !== GLCanvas.grown) return false;
    if (!f || (++f.age >= level.lightEvery && !level.lightParts) || f.map !== map || f.built !== this.built || f.stamp !== map.stamp || Atmosphere.flash > 0) return false;
    // someone walking with a light swings every shadow round them, which jumps along if it's only now and then
    if (!level.lightParts && f.age >= level.lightCarried && f.carried.some((c) => c.owner.x !== c.x || c.owner.y !== c.y || c.owner.lightGone)) return false;
    const v = camera.view();
    return v.left >= f.view.left && v.right <= f.view.right && v.top >= f.view.top && v.bottom <= f.view.bottom;
  },

  // how many frames till the camera's off the edge of f's light map, at the speed it's going now
  framesLeft(f, camera) {
    const v = camera.view();
    const was = this.lastView ?? v;
    this.lastView = v;
    const sides = [['left', -1], ['right', 1], ['top', -1], ['bottom', 1]].map(([side, out]) => {
      const speed = (v[side] - was[side]) * out;
      return speed > 0.01 ? ((f.view[side] - v[side]) * out) / speed : Infinity;
    });
    return Math.min(...sides);
  },

  // a canvas to work light out on: on the graphics card, or a 2D one. ones drawn on by anything but the
  // lighting (a window's view) are always 2D (lightCanvas())
  sheet() {
    return Lighting.onGpu ? GLCanvas.sheet() : lightCanvas();
  },

  // the light map f over what's drawn (in world positions), or instead of it (onlyLight)
  compose(f, onlyLight) {
    const ctx = drawingContext;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalCompositeOperation = onlyLight ? 'source-over' : 'multiply';
    ctx.drawImage(this.lightNow(f).canvas, 0, 0, f.cols * f.sharp, f.rows * f.sharp, f.ox, f.oy, f.cols * f.cell, f.rows * f.cell);
    ctx.restore();
  },

  // the glowing paint, then the halos, after the atmosphere (sketch.js)
  drawGlow(f = this.frame) {
    if (!f) return;
    const ctx = drawingContext;
    if (f.paint) this.drawPaint(ctx, f);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    // only the part with anything on it (GlowMarks), if there is any
    const part = (canvas, at, b) => {
      if (b) ctx.drawImage(canvas, b.x * f.sharp, at + b.y * f.sharp, b.w * f.sharp, b.h * f.sharp, f.ox + b.x * f.cell, f.oy + b.y * f.cell, b.w * f.cell, b.h * f.cell);
    };
    if (!f.paint) part(f.emitCanvas, f.emitAt, f.emitBox);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(1, f.settings.lightGlow / 100);
    if (ctx.globalAlpha > 0) part(f.glowCanvas, f.glowAt, f.glowBox);
    ctx.restore();
    this.drawLiveHalos(ctx, f); // lightlive.js
  },

  // how many sharp light map pixels across one of the light map's (step 6): enough that one is a world
  // px at the normal 2 px light pixels. bigger light pixels (Light pixel 4 px) stay at 2, for speed
  sharpness(cell) {
    return cell >= 2 ? Graphics.now.lightSharp : 1;
  },

  // an [r, g, b] of light as it's stored in the light map (headroom above)
  stored(rgb, alpha = 1) {
    const h = this.headroom;
    return rgbTextOf(rgb[0] / h, rgb[1] / h, rgb[2] / h, alpha);
  },

  // works out the light map (steps at the top of the file) and gives back the frame:
  // { settings, cell, ox, oy, cols, rows, view, sun }. scene is for a preview (LightPreview): only the
  // map's objects' lights plus scene.lights, and scene.characters instead of the game's. level is a GRAPHICS_LEVELS one
  build(...from) {
    // (one being made in parts was on the same canvases)
    this.making = null;
    const parts = this.building(...from);
    for (;;) {
      const { done, value } = parts.next();
      if (done) return value;
    }
  },

  // build() in parts, stopping at each yield, for levels that do one a frame (lightParts in graphics.js). only the
  // last part touches what's on the screen meanwhile (f.lay())
  *building(camera, map, a, scene = null, level = GRAPHICS_LEVELS.high) {
    const gpu = LIGHTING.gpu && GLCanvas.on();
    if (!this.canvases || gpu !== this.onGpu) {
      this.onGpu = gpu;
      this.canvases = Object.fromEntries(['light', 'sharp', 'sharpGlow', 'sharpEmit', 'halos', 'final', 'glow', 'emit', 'sun', 'one', 'mask', 'strips', 'thing', 'average', 'rim', 'bloom', 'core', 'patch', 'tints', 'bounce', 'spread', 'corners', 'ground', 'groundLost', 'solids', 'unlit', 'body', 'paint', 'drop', 'rays', 'raysTo', 'wrap', 'wrapTo'].map((name) => [name, this.sheet()]));
      // the world shrunk, for its bounce (drawBounce())
      this.canvases.world = lightCanvas();
      // the beams, when they're worked out here (shaftsInJs())
      this.canvases.shaft = lightCanvas();
      for (const g of [this.atlas, this.glowAtlas]) g?.remove();
      this.atlas = lightGraphics(1024, gpu ? 128 : 512);
      this.glowAtlas = lightGraphics(1024, gpu ? 128 : 512);
      this.headroom = gpu || 'filter' in CanvasRenderingContext2D.prototype ? LIGHTING.headroom : 1;
    }
    if (gpu) GLCanvas.frame();
    const view = camera.view();
    const m = level.lightMargin;
    Object.assign(view, { left: view.left - m, right: view.right + m, top: view.top - m, bottom: view.bottom + m, margin: m });
    this.exact = gpu || LIGHTING.gpuShadows && Boolean(ShadowGL.start()) && !ShadowGL.gl.isContextLost();
    // the look's light pixel, a number, though the picker gives back its words' key
    const cell = Math.max(level.lightCell, Number(a.lightPixel) || LIGHTING.cell);
    // what's around: the lights that reach the view, shadow boxes, and the things standing up
    // up on a hill a shadow's further from what cast it, by as much as it comes down (Cliffs.sunShade())
    const hill = Cliffs.on(map) ? Math.max(0, ...Cliffs.shapes(map).levels) : 0;
    const wide = 400 + hill * LIGHTING.sunShadow;
    const reach = { left: view.left - wide, right: view.right + wide, top: view.top - wide - hill, bottom: view.bottom + 400 };
    // the map's world's clock and sun (worlds.js). a preview's scene keeps its own hour, whatever dev
    // mode's clock says
    const inWorld = worldOf(map);
    const hour = scene ? scene.hour : this.hourOn(map);
    const sunAt = { lightSun: a.lightSun, lightSunFrom: inWorld.sunFrom, lightSky: a.lightSky };
    const sky = Rain.cloudOver(skyAt(sunAt, hour)); // rain.js
    this.frameWorld = { world: inWorld, hour };
    this.lamps = LIGHT_SKIES[a.lightSky]?.lamps ?? null;
    this.lampReach = LIGHT_SKIES[a.lightSky]?.lampReach ?? 1;
    this.darkness = sky.dark;
    // lightning, which only lights as much of here as the sky reaches, and the windows
    const flash = Atmosphere.flash * ATMOSPHERE_FLASH.bright * GAME_SETTINGS.flashes; // atmosphere.js
    const flashRgb = hexToRgb(inWorld.flashColour).map((c) => (c / 255) * flash);
    this.flashRgb = flashRgb;
    const reachSky = a.lightSun / 100;
    // the sky outside, for windows to let in (before the lights, which read it)
    const out = skyAt({ ...sunAt, lightSun: 100 }, hour, false);
    this.outside = {
      sky: out.sky.map((c, i) => c + flashRgb[i] * 0.6),
      sun: out.sun || flash > 0 ? (out.sun ?? [0, 0, 0]).map((c, i) => c + flashRgb[i]) : null,
      toward: out.sun ? { x: Math.cos(out.angle), y: Math.sin(out.angle) } : { x: Math.cos(radians(inWorld.sunFrom)), y: Math.sin(radians(inWorld.sunFrom)) },
      elevation: out.sun ? out.elevation : 55,
      dark: out.dark,
    };
    // the rooms stay worked out while the tiles they're found in are the same: the same map and tile
    // box round the view, and none of them changed
    const roomsKey = [Math.floor(reach.left / TILE), Math.floor(reach.right / TILE), Math.floor(reach.top / TILE), Math.floor(reach.bottom / TILE), map.stamp].join();
    if (scene || this.roomsOn?.map !== map || this.roomsOn?.key !== roomsKey) {
      this.rooms.clear();
      this.roomsOn = { map, area: reach, key: scene ? null : roomsKey };
    }
    // the live ones are drawn over the light map each frame (lightlive.js), and are only in f.lights here
    const live = scene ? [] : this.liveSources(level);
    const sourced = [...(scene ? ['objects'] : Object.keys(LIGHT_SOURCES)).flatMap((name) => {
      const from = LIGHT_SOURCES[name](map, view);
      if (live.includes(name)) for (const l of from) l.live = true;
      return from;
    }), ...(scene?.lights ?? [])];
    let things = this.things(map, reach, cell, scene?.characters ?? (level.people ? [player, ...enemies, ...npcs] : []), sourced);
    // cars are left out where people are (graphics.js)
    if (!level.people) things = things.filter((t) => !t.owner.carried);
    // where only buildings cast a shadow, the rest just darken the ground round their feet (groundshade.js)
    if (!level.cast) for (const t of things) if (t.shadow === 'sprite') t.shadow = 'foot';
    // glowing paint goes straight onto the game where people aren't in the light map, so it's behind who's in front
    // of it (drawPaint() in lightlive.js)
    if (!level.people) {
      for (const t of things) {
        t.paint = t.drawGlow;
        t.drawGlow = null;
      }
    }
    // a thing's light is what's at its feet, or past its own shadow for the sun's (sample(), nudged()), so
    // the light map reaches wherever everything on screen reads. one whose spot was off its edge read
    // nothing and went dark: a stall at the bottom with its feet off screen, or a rock or tree at the top
    const span = { ...view };
    for (const t of things) {
      if (t.box.x > view.right || t.box.x + t.box.w < view.left || t.box.y > view.bottom || t.box.y + t.box.h < view.top) continue;
      span.left = Math.min(span.left, t.box.x);
      span.right = Math.max(span.right, t.box.x + t.box.w);
      span.bottom = Math.max(span.bottom, t.box.y + t.box.h);
      for (const n of [{ x: 0, y: 0 }, this.nudged(t, this.outside.toward, cell)]) {
        const { sx, sy } = this.sampledAt(t, 0, 0, cell, n.x, n.y);
        span.left = Math.min(span.left, sx * cell);
        span.right = Math.max(span.right, (sx + t.cols) * cell);
        span.top = Math.min(span.top, sy * cell);
        span.bottom = Math.max(span.bottom, (sy + 1) * cell);
      }
    }
    // and as far as the sun comes from to get down a pit's far wall (pits.js)
    if (Pits.on(map)) {
      const { toward, elevation } = this.outside;
      const per = shadowLength(1 / Math.tan(radians(elevation)), 0, sunLongest(sky.low)); // lightshadows.js
      Pits.spread(map, view, span, { x: -toward.x * per, y: -toward.y * per });
    }
    const ox = Math.floor(span.left / cell) * cell - cell;
    const oy = Math.floor(span.top / cell) * cell - cell;
    const cols = Math.ceil((span.right - ox) / cell) + 2;
    const rows = Math.ceil((span.bottom - oy) / cell) + 2;
    const f = { settings: a, cell, ox, oy, cols, rows, view, sun: null, map, stamp: map.stamp, sharp: this.sharpness(cell), age: 0, built: 0, plain: level.plain };
    // things off the light map (most of them, often: the rest are only about for their shadows) get no
    // light of their own worked out, since none of it would show (sample(), drawThings())
    const right = ox + cols * cell;
    const bottom = oy + rows * cell;
    const margin = cell * 2;
    for (const t of things) t.seen = !t.held && t.box.x - margin < right && t.box.x + t.box.w + margin > ox && t.box.y - margin < bottom && t.box.y + t.box.h + margin > oy;
    f.paint = level.people ? null : things.filter((t) => t.seen && t.paint);
    const { light, final, glow, emit } = this.canvases;
    for (const c of [light, glow, emit]) fitCanvas(c, cols, rows);
    const world = (ctx) => ctx.setTransform(1 / cell, 0, 0, 1 / cell, -ox / cell, -oy / cell);

    const reaching = sourced.filter((l) => {
      // one that's off (a street lamp by day) lights nothing, so its shadows aren't worked out either
      if (!l.window && !(l.glow > 0) && !l.rgb.some((c) => c > 0)) return false;
      const reach = l.radius + l.length / 2;
      return l.x + reach > span.left && l.x - reach < span.right && l.y + reach > span.top && l.y - reach < span.bottom + l.z;
    });
    const lights = reaching.filter((l) => !l.live);
    // lights with shadows and beams get their own canvas, the closest ones to the middle first
    const middle = { x: camera.x, y: camera.y };
    const closest = (p, q) => Math.hypot(p.x - middle.x, p.y - middle.y) - Math.hypot(q.x - middle.x, q.y - middle.y);
    const own = [
      ...lights.filter((l) => l.shadows).sort(closest).slice(0, Math.min(LIGHTING.maxShadowed, level.shadowed)),
      ...lights.filter((l) => !l.shadows && l.cone !== null).sort(closest).slice(0, Math.min(LIGHTING.maxBeams, level.beams)),
    ];
    const plain = lights.filter((l) => !own.includes(l));
    const boxes = shadowBoxes(map, reach);
    f.boxes = boxes;
    // indoors, the tops of tall walls: a spotlight's floor pool going on under one isn't up on it
    this.tallTops = placeOf(map) === 'inside' ? boxes.filter((b) => b.tile && b.h >= WALL_HEIGHT && b.face > b.y0) : []; // atmosphere.js, tiles.js
    // the map this light's on, for its cliffs
    this.on = map;
    Cliffs.lamps = new WeakMap(); // cliffs.js
    f.carried = own.filter((l) => l.shadows && l.owner instanceof Character).map(({ owner }) => ({ owner, x: owner.x, y: owner.y }));
    f.shots = scene ? [] : [...arrows.flatMap((s) => s.shadowLines()), ...Drops.shadowLines(map)]; // weapons.js, inventory.js
    this.stats = { lights: lights.length, shadowed: own.length, things: things.length, ms: this.stats.ms };
    this.markBodies(f, things, own, lights, sky, flash, reachSky, inWorld);
    this.drawSilhouettes(things, cell);
    // a building in the atlas casts its silhouette (layShadow()), so its block's only for one that isn't
    const cast = new Set(things.filter((t) => t.blocks && t.slot && t.body).map((t) => t.owner));
    const blocks = boxes.filter((b) => !cast.has(b.owner));

    yield;

    // 1. the sky, glowing tiles and lights without shadows. the sky and glow are darker into corners
    const ambient = hexToRgb(a.lightAmbient).map((c, i) => (c / 255) * (sky.glow ?? 1) + sky.sky[i] + flashRgb[i] * 0.6 * reachSky);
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
    // a building's own windows and signs light the ground in front of it, not its walls, so they go on once it's taken
    // its light (below)
    const buildings = new Set(things.filter((t) => t.blocks).map((t) => t.owner));
    const [others, onWalls] = [plain.filter((l) => !buildings.has(l.owner)), plain.filter((l) => buildings.has(l.owner))];
    const pour = (list) => {
      lc.globalCompositeOperation = 'lighter';
      if (gpu || level.people || !list.length) {
        world(lc);
        for (const l of list) this.drawUnshadowed(lc, l, map, cell, 'plain', this.sheet);
      } else {
        // at half size, a quarter of the px: they're smooth, so it doesn't show
        const small = (this.canvases.small ??= lightCanvas());
        const [w, h] = [Math.ceil(cols / 2), Math.ceil(rows / 2)];
        fitCanvas(small, w, h);
        const sc = small.ctx;
        sc.setTransform(1, 0, 0, 1, 0, 0);
        sc.globalAlpha = 1;
        sc.globalCompositeOperation = 'source-over';
        sc.fillStyle = '#000000';
        sc.fillRect(0, 0, small.canvas.width, small.canvas.height);
        sc.globalCompositeOperation = 'lighter';
        sc.setTransform(0.5 / cell, 0, 0, 0.5 / cell, (-ox * 0.5) / cell, (-oy * 0.5) / cell);
        for (const l of list) this.drawUnshadowed(sc, l, map, cell, 'plain', this.sheet);
        lc.setTransform(1, 0, 0, 1, 0, 0);
        lc.imageSmoothingEnabled = true;
        lc.drawImage(small.canvas, 0, 0, w, h, 0, 0, w * 2, h * 2);
        lc.imageSmoothingEnabled = false;
        world(lc);
      }
    };
    pour(others);
    // what liquids give back: the sky, and the lights mirrored in them (surface.js)
    Object.assign(f, { ambient, sky, lights: reaching, levels: glowLevels(sourced) });
    Surface.lightUp(lc, f);
    Rain.lightUp(lc, f); // rain.js
    if (!scene) {
      world(lc);
      lc.globalCompositeOperation = 'lighter';
      Footprints.lightUp(lc, view); // footprints.js
      ElixirTrail.lightUp(lc, view, map); // elixirgun.js
      Blooms.lightUp(lc, view);
    }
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

    yield;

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
    this.stripsGL = !gpu && things.length >= LIGHTING.gpuStripsFrom ? StripGL.recorder(stripsW, stripsH, ++this.sampleStamp) : null;
    if (this.stripsGL) StripGL.render(false);
    this.stripsCtx = this.stripsGL?.ctx ?? sc;
    this.stripsSize = { w: stripsW, h: stripsH };
    const atFeet = (which) => {
      things.forEach((t, i) => { if (which(t)) this.sample(this.stripsCtx, light.canvas, ox, oy, cell, t, i, 0, 0, 1); });
      this.flushSamples();
    };
    if (onWalls.length) {
      atFeet((t) => t.blocks);
      pour(onWalls);
    }
    atFeet((t) => !t.blocks || !onWalls.length);
    // less of the sky gets in round their feet. after they've taken their light, so it never darkens them
    if (!scene && map === worldMap) this.shadeGround(f, ambient, sky.sun, corners, world);

    yield;

    // 3. the sun or moon (with lightning added to it)
    const low = sky.low ?? 0;
    const shade = a.lightShadows / 100;
    const sunShade = shade > 0 ? shade + Math.max(0, LIGHTING.lowSun.shade - shade) * low : 0;
    if (sky.sun || (flash > 0 && reachSky > 0)) {
      const sun = sky.sun ?? [0, 0, 0];
      const angle = sky.sun ? sky.angle : radians(inWorld.sunFrom);
      const elevation = sky.sun ? sky.elevation : 70;
      const colour = sun.map((c, i) => c + flashRgb[i] * 0.4 * reachSky);
      yield* this.drawSun(f, colour, angle, elevation, blocks, things, sunShade, world);
    }
    if (own.length) yield;

    // 4. lights with shadows and beams, each on its own canvas, then the sun through windows
    this.drawOwnLights(f, own, blocks, things, shade);
    this.drawWindows(f, lights, blocks, things, shade);
    this.landWindows(f, lights, blocks, things);
    // light bouncing back off everything lit so far, in its colour
    this.drawBounce(f, things, corners);
    // beams in the air, before the things, which hide what's behind them. a spotlight's pointing away from you
    // goes over everything behind its lamp, so those wait for their turn among the things (drawThings())
    const away = (l) => Boolean(l.pool) && l.pool.y < l.y;
    this.drawShafts(f, lights.filter((l) => !away(l)), world, things, this.canvases.glow.ctx);
    this.beamsAway(f, lights.filter(away), world, things);

    yield;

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
    // a background that's lit is as bright as it's painted (backgrounds.js). what stands in front of it goes on after
    lc.fillStyle = this.stored([1, 1, 1]);
    Backgrounds.eachOpen(map, { left: ox, top: oy, right, bottom }, (x, y, w, h) => lc.fillRect(x, y, w, h));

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
    // the last frame's glow is still being shown while this one's made in parts, so they take turns on two canvases
    if (level.lightParts) [this.canvases.sharpGlow, this.canvases.spareGlow] = [this.canvases.spareGlow ?? this.sheet(), this.canvases.sharpGlow];
    const { sharp, sharpGlow, sharpEmit } = this.canvases;
    this.stripsDone();
    // walls are drawn again over what's behind them on the map being played (drawWallsOver() in
    // tilemap.js), and the things' light under them goes the same way (drawThings())
    f.walls = !scene && map === worldMap;
    f.lain = this.shrubbed(f); // lightplants.js
    // and with what shines on the floor and walls by itself on it. it's kept off the one plants and things are lit from,
    // or a bush with a bit of elixir at its root was lit all the way up
    f.shone = f.lain;
    if (!scene && (ElixirTrail.shines(view, map) || Footprints.films.length)) {
      f.shone = this.canvases.shone ??= this.sheet();
      this.copyLight(f.shone, f.lain, { w: cols, h: rows });
      world(f.shone.ctx);
      f.shone.ctx.globalCompositeOperation = 'lighter';
      Footprints.shineOn(f.shone.ctx, view); // footprints.js
      ElixirTrail.shineOn(f.shone.ctx, view, map); // elixirgun.js
    }
    // streams of it only shine if the light's made fresh every frame, or it's left behind where they were
    f.streams = !scene && level.lightEvery === 1 ? ElixirTrail.streams(view) : [];
    f.things = things;
    // a frame used again (lasts()) does this part again with the characters where they are by then
    // (follow()), or their light trails after them, a silhouette of them where they were. only the patches
    // they're in (f.patches), as doing all of it was half of what using it again saves
    f.laying = function* () {
      fitCanvas(final, cols * k, rows * k);
      const layers = [sharp, sharpGlow, sharpEmit, final].map((c) => c.ctx);
      if (f.patches) {
        for (const c of layers) {
          c.save();
          c.setTransform(1, 0, 0, 1, 0, 0);
          c.beginPath();
          for (const p of f.patches) c.rect(((p.x0 - ox) * k) / cell, ((p.y0 - oy) * k) / cell, ((p.x1 - p.x0) * k) / cell, ((p.y1 - p.y0) * k) / cell);
          c.clip();
        }
      }
      for (const [from, to] of [[f.shone, sharp], [glow, sharpGlow], [emit, sharpEmit]]) {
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
      f.loose = scene ? [] : this.loose(f);
      yield* this.drawThings(f, things, lights, world, ambient, sky, { lc: sharp.ctx, gc: sharpGlow.ctx, ec: sharpEmit.ctx });
      yield;
      this.layRays(f, sharpGlow.ctx);
      f.glowBox = GlowMarks.box('glow', cell, cols, rows);
      f.emitBox = GlowMarks.box('emit', cell, cols, rows);

      // rolled off towards white
      const fc = final.ctx;
      fc.setTransform(1, 0, 0, 1, 0, 0);
      fc.globalCompositeOperation = 'copy';
      fc.filter = this.headroom > 1 ? toneFilter(this.headroom) : 'none';
      fc.drawImage(sharp.canvas, 0, 0, cols * k, rows * k, 0, 0, cols * k, rows * k);
      fc.filter = 'none';
      fc.globalCompositeOperation = 'source-over';
      if (f.patches) for (const c of layers) c.restore();
      // what compose() and drawGlow() draw, each where it is on its canvas. off the graphics card they're all
      // on the one, one above the other
      f.lightCanvas = final.canvas;
      f.glowCanvas = sharpGlow.canvas;
      f.emitCanvas = sharpEmit.canvas;
      f.emitAt = f.glowAt = 0;
      if (gpu) {
        const shown = GLCanvas.present([final.canvas, f.glowCanvas, f.emitCanvas], cols * k, rows * k);
        f.lightCanvas = f.glowCanvas = f.emitCanvas = shown;
        f.grown = GLCanvas.grown;
        f.glowAt = rows * k;
        f.emitAt = rows * k * 2;
      }
    }.bind(this);
    f.lay = () => { for (const part of f.laying()); };
    yield* f.laying();
    f.built = ++this.built;
    return f;
  },

  // takes the sky's light lost round the foot of what's standing on the ground (GroundShade in groundshade.js) off
  // the light map, leaving what's come from anything else
  shadeGround(f, ambient, sun, corners, world) {
    if (!GroundShade.shown.length && !GroundShade.loose.length) return;
    const { ground, groundLost } = this.canvases;
    for (const sheet of [ground, groundLost]) {
      fitCanvas(sheet, f.cols, f.rows);
      const { ctx } = sheet;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, f.cols, f.rows);
    }
    world(ground.ctx);
    GroundShade.put(ground.ctx, GROUND_SHADE.sky);
    // none on nothing (pits.js)
    if (Pits.on(f.map)) for (const b of Pits.shapes(f.map).holes) ground.ctx.clearRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
    // as much of the sky's light as is lost, out of what the corners left. it's the colour of the sky and sun
    // together, as taking the blue sky's off a low sun's would leave a yellow glow
    const all = ambient.map((v, i) => v + (sun?.[i] ?? 0));
    const share = Math.min(...ambient.map((v, i) => v / Math.max(all[i], 0.001)));
    const c = groundLost.ctx;
    const lost = all.map((v) => v * share);
    // nor more blue than the rest, for a night sky's round a lamp
    lost[2] = Math.min(lost[2], Math.max(lost[0], lost[1]));
    c.fillStyle = this.stored(lost);
    c.fillRect(0, 0, f.cols, f.rows);
    c.globalCompositeOperation = 'destination-in';
    c.drawImage(ground.canvas, 0, 0, f.cols, f.rows, 0, 0, f.cols, f.rows);
    c.globalCompositeOperation = 'destination-out';
    if (corners) c.drawImage(corners, 0, 0, f.cols, f.rows, 0, 0, f.cols, f.rows);
    const lc = this.canvases.light.ctx;
    lc.setTransform(1, 0, 0, 1, 0, 0);
    lc.globalAlpha = 1;
    lc.globalCompositeOperation = 'difference';
    lc.drawImage(groundLost.canvas, 0, 0, f.cols, f.rows, 0, 0, f.cols, f.rows);
    lc.globalCompositeOperation = 'source-over';
  },

  // the characters', straight onto the game (in world positions), on levels where they're not in the light map
  peopleShadows(people) {
    if (Graphics.now.people || !(this.settings(worldMap)?.lightShadows > 0)) return;
    const px = ART_SCALE;
    drawingContext.fillStyle = 'rgba(0, 0, 0, 0.3)';
    for (const c of people) {
      const x = onArtGrid(c.x);
      const y = onArtGrid(c.y + c.h / 2);
      // one lying along the floor has its own shape under it: its second cut up, about its belly (lightshadows.js)
      const lying = lyingShape(c, characterDrawnSize(c.settings));
      if (lying && artLoaded(lying.slices)) {
        const { w, h, row, first } = sliceRow(lying);
        const { canvas, width } = lying.slices.img;
        const s = canvas.width / width;
        drawingContext.globalAlpha = 0.3;
        drawingContext.drawImage(canvas, s * (first + 1) * w, s * row * h, s * w, s * h, x - (w * px) / 2, y - h * px, w * px, h * px);
        drawingContext.globalAlpha = 1;
        continue;
      }
      const half = Math.round(((characterDrawnSize(c.settings)?.w ?? c.w) * 0.35) / px) * px;
      drawingContext.fillRect(x - half + 2 * px, y - 2 * px, 2 * half - 4 * px, px);
      drawingContext.fillRect(x - half, y - px, 2 * half, 2 * px);
      drawingContext.fillRect(x - half + 2 * px, y + px, 2 * half - 4 * px, px);
    }
  },

  // a light's glow onto ctx (in world positions), coloured, fading smoothly to nothing at its reach
  // (a bar's from its whole length). a beam that isn't on its own canvas (other lights are on that canvas) is a few
  // narrower and narrower ones, so its sides aren't a hard line. on its own (own) they're left for cutBeam() to fade softly
  drawLight(ctx, l, own) {
    if (l.pool) {
      // (without going up walls as on its own canvas, poolUpFace())
      ctx.save();
      if (this.tallTops.length) {
        const reach = l.radius * 2;
        ctx.beginPath();
        ctx.rect(l.x - reach, l.y - reach, reach * 2, reach * 2);
        for (const b of this.tallTops) {
          const x0 = Math.max(b.x0, l.x - reach);
          const x1 = Math.min(b.x1, l.x + reach);
          const y0 = Math.max(b.y0, l.y - reach);
          const y1 = Math.min(b.face, l.y + reach);
          if (x0 < x1 && y0 < y1) ctx.rect(x0, y0, x1 - x0, y1 - y0);
        }
        ctx.clip('evenodd');
      }
      this.drawPool(ctx, l);
      ctx.restore();
      return;
    }
    if (l.cone !== null && !own && !l.part) {
      // (not as many on the graphics card, where the dots it hides its steps with add up)
      const parts = this.onGpu && !l.live ? 5 : 10;
      const rgb = l.rgb.map((v) => v / parts);
      for (let i = 0; i < parts; i++) this.drawLight(ctx, { ...l, cone: l.cone * (1.05 - (0.65 * i) / (parts - 1)), rgb, part: true }, false);
      return;
    }
    ctx.save();
    this.clipToRoom(ctx, l);
    if (l.cone !== null && !own) {
      ctx.beginPath();
      beamPath(ctx, l, l.radius + l.length);
      ctx.clip();
    }
    // a spark's only a few px across, so fewer steps do
    fillLightShape(ctx, l.x, l.y, l.radius, l.length, l.angle, (t) => {
      const [r, g, b] = lightAt(l, t);
      return rgbTextOf(r / this.headroom, g / this.headroom, b / this.headroom);
    }, l.radius > 24 ? 12 : 4);
    ctx.restore();
  },

  // the halo round a light (along a bar), up where it hangs (or where it's drawn: glowX, up), fading out smoothly
  drawHalo(ctx, l) {
    if (l.glow <= 0 || l.glowSize <= 0) return;
    const brightest = Math.max(...l.rgb, 0.001);
    fillLightShape(ctx, l.glowX ?? l.x, l.y - (l.up ?? l.z), l.glowSize, l.length, l.angle, (t) => rgbText(lightAt(l, t).map((c) => (c / brightest) * l.glow)), 6);
  },

  // the tiles from firstCol, firstRow to lastCol, lastRow that glow, a pass for each radius: { radius, tiles: [col, row,
  // lights], flickers, blends (some have a few lights) }
  glowingTiles(map, firstCol, lastCol, firstRow, lastRow) {
    const passes = new Map();
    map.eachTileWith('light', firstCol, lastCol, firstRow, lastRow, (col, row, type) => {
      const lights = lightSpots(type.light).map((spot) => LIGHT_TYPES[spot.light]);
      if (!lights.length) return;
      const { radius } = lights[0];
      if (!passes.has(radius)) passes.set(radius, { radius, tiles: [], flickers: false, blends: false });
      const pass = passes.get(radius);
      pass.tiles.push([col, row, lights]);
      pass.flickers ||= lights[0].flicker !== 'none';
      pass.blends ||= lights.length > 1;
    });
    return [...passes.values()];
  },

  // paints a pass of glowing tiles (glowingTiles()) on its canvas, a px a tile from firstCol, firstRow, w x h of them
  paintTileGlow(pass, firstCol, firstRow, w, h) {
    if (!pass.canvas) {
      pass.canvas = document.createElement('canvas');
      pass.canvas.width = w;
      pass.canvas.height = h;
      pass.image = new ImageData(w, h);
      pass.px = new Uint32Array(pass.image.data.buffer);
    }
    const most = 255 / this.headroom;
    for (const [col, row, lights] of pass.tiles) {
      const [l] = lights;
      let { rgb } = l;
      let level = l.strength * LIGHT_FLICKERS[l.flicker](this.time * l.flickerSpeed, (col * 0.13 + row * 0.07) % 1 * 100, l.flickerAmount);
      // ones with a few lights (elixir) go from each to the next over a few tiles, and slowly round
      if (lights.length > 1) {
        // (surface.js), only two or three showing at once: more than that blur into each other and come out white
        const at = this.time * 0.2 + (surfaceNoise(col * 0.3 + row * 0.18 + this.time * 0.04, 301) + surfaceNoise(row * 0.34 - col * 0.14 - this.time * 0.03, 302)) * 5;
        const from = lights[Math.floor(at) % lights.length];
        const to = lights[Math.floor(at + 1) % lights.length];
        rgb = mixRgb(from.rgb, to.rgb, at % 1);
        level = from.strength + (to.strength - from.strength) * (at % 1);
      }
      pass.px[(row - firstRow) * w + col - firstCol] = packColour(rgb.map((c) => Math.min(255, c * level * most)));
    }
    pass.canvas.getContext('2d').putImageData(pass.image, 0, 0);
    // sent to the graphics card again only when it's changed (glcanvas.js)
    pass.canvas.stamp = (pass.canvas.stamp ?? 0) + 1;
  },

  // the glowing tiles (their "light"): a light pixel per tile, blurred by their reach. ones reaching
  // more than half a tile blend smoothly into each other (lava); the rest light just their own tile,
  // its edges softened (lit floor panels).
  // a pass per radius: one blur for all of them took the biggest in reach, so lava coming near the
  // view's edge blurred every lit panel on screen flat, switching them dim and back as you walked
  drawTileGlow(lc, map, f) {
    // all of the light map, which goes past the view to the feet of what's in it (building())
    const view = { left: f.ox, top: f.oy, right: f.ox + f.cols * f.cell, bottom: f.oy + f.rows * f.cell };
    const margin = 4;
    const firstCol = Math.max(map.left, Math.floor(view.left / TILE) - margin);
    const lastCol = Math.min(map.left + map.cols - 1, Math.floor(view.right / TILE) + margin);
    const firstRow = Math.max(map.top, Math.floor(view.top / TILE) - margin);
    const lastRow = Math.min(map.top + map.rows - 1, Math.floor(view.bottom / TILE) + margin);
    const w = lastCol - firstCol + 1;
    const h = lastRow - firstRow + 1;
    const s = TILE / f.cell;
    // the tiles glowing in view by how far they reach, and their picture, kept while the tiles and the view stay the same
    const box = [firstCol, firstRow, w, h, map.stamp].join();
    if (this.tileGlow?.map !== map || this.tileGlow.box !== box) this.tileGlow = { map, box, passes: this.glowingTiles(map, firstCol, lastCol, firstRow, lastRow) };
    for (const pass of this.tileGlow.passes) {
      // only painted again when it's changed: every frame if any flicker, now and then if their colours go round
      const tick = pass.flickers ? this.time : pass.blends ? Math.floor(this.time * 10) : 0;
      if (pass.tick !== tick) {
        pass.tick = tick;
        this.paintTileGlow(pass, firstCol, firstRow, w, h);
      }
      const { radius } = pass;
      lc.save();
      lc.setTransform(1, 0, 0, 1, 0, 0);
      lc.imageSmoothingEnabled = radius > TILE / 2;
      // blur is in light pixels on the light map, so a tile's glow reaches about its radius
      lc.filter = `blur(${Math.max(1, radius / f.cell / 2.5)}px)`;
      lc.drawImage(pass.canvas, 0, 0, w, h, (firstCol * TILE - f.ox) / f.cell, (firstRow * TILE - f.oy) / f.cell, w * s, h * s);
      lc.restore();
    }
  },
};
