// light kinds: what a light is and where lights come from (lighting.js has the overview)
//
// ---------- where light comes from ----------
// lights are kinds, like particle effects: a file each in assets/squimble-quest/lights/ with the
// settings in LIGHT_DEFAULTS. a light is round, or a bar (its length), and can be a beam. the map
// editor changes them while the map shows it (LightEditor, lighteditor.js): the Lights tab's Edit and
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
//
//
// ---------- adding things ----------
//   a light kind      Map > Lights in the editor, or a file in lights/ and its name in lights/index.json
//   a light setting   a line in LIGHT_DEFAULTS and LIGHT_SETTINGS (its row in the Lights boxes)
//   a flicker         a function in LIGHT_FLICKERS, given seconds and a random 0 to 1 per light
//   a light source    a function in LIGHT_SOURCES, giving back lights (see lightFrom())
//   a look setting    Light tab settings are lines in ATMOSPHERE_SETTINGS (atmosphere.js), read here

// what a light kind's file can say (assets/squimble-quest/lights/). LIGHT_SETTINGS (lighteditor.js)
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
  // the same by how dark it is outside, for light that comes into a room from the street (a neon sign through
  // the blinds). in a room it's always dark enough for night
  nightOutside: false,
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
  // it swells and sinks as it draws, and the flames licking up make it jump about on top of that
  fire: (t, seed, amount) => 1 - amount * (0.5 * lightNoise(t * 1.7, seed) + 0.35 * lightNoise(t * 7, seed + 2) + 0.25 * lightNoise(t * 17, seed + 3)),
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
  // the sun coming in through a window on space, and the light off the planet under it (spacewindow.js)
  sunrise: (t, seed, amount) => 1 - amount * (1 - SpaceWindow.sunlight),
  planetshine: (t, seed, amount) => 1 - amount * (1 - SpaceWindow.planetlight),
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

// light l's [r, g, b], t of the way out to its radius. fire's reddens as it goes (LIGHTING.ember), the way it's yellow close
// to the flames and deep red where it runs out
function lightAt(l, t) {
  const k = lightFade(t);
  if (!l.ember) return l.rgb.map((c) => c * k);
  const most = Math.max(...l.rgb, 0.001);
  return l.rgb.map((c) => c * k ** (LIGHTING.emberDark + LIGHTING.ember * (1 - c / most)));
}

// how bright light that's added up to `light` (0 up to LIGHTING.headroom) looks: as it is up to the
// knee, then rolling off towards full white without ever hitting it hard
function lightTone(light) {
  const knee = LIGHTING.knee;
  if (light <= knee) return light;
  return knee + (1 - knee) * (1 - Math.exp(-(light - knee) / (1 - knee)));
}

// the sky through the day: at each hour, the light everywhere (sky) and the sun's colour, 0 to 1. in between they
// blend. the sun's goes well over 1 near 6 and 18, as skyAt() (lighting.js) fades it out towards the horizon. the
// hour or so either side of those is the golden hour: a peach sun and long shadows with
// the shade gone violet, as all that lights it is the sky, then a dusk going blue while the lamps come on. keep it
// dimmer than noon and its blue up: brighter and yellower, it's only a tint on everything
const LIGHT_SKY = [
  { hour: 0, sky: [0.08, 0.1, 0.2], sun: [1, 0.55, 0.35], dark: 1, haze: [0, 0, 0], water: [0.4, 0.44, 0.7, 0] },
  { hour: 5, sky: [0.12, 0.12, 0.25], sun: [1.6, 0.8, 0.6], dark: 1, haze: [0, 0, 0], water: [0.5, 0.46, 0.7, 0.2] },
  { hour: 5.9, sky: [0.5, 0.47, 0.62], sun: [0.2, 0.1, 0.08], dark: 0.4, haze: [0.03, 0.022, 0.032], water: [0.86, 0.66, 0.76, 0.4] },
  { hour: 6.1, sky: [0.5, 0.47, 0.62], sun: [1.2, 0.75, 0.55], dark: 0.2, haze: [0.036, 0.024, 0.03], water: [0.9, 0.68, 0.74, 0.42] },
  { hour: 6.6, sky: [0.44, 0.45, 0.6], sun: [1.65, 1.12, 0.72], dark: 0, haze: [0.036, 0.026, 0.026], water: [0.92, 0.74, 0.74, 0.36] },
  { hour: 7.6, sky: [0.46, 0.48, 0.58], sun: [1.15, 0.92, 0.66], dark: 0, haze: [0.018, 0.013, 0.01], water: [1, 0.86, 0.7, 0.1] },
  { hour: 9, sky: [0.47, 0.49, 0.56], sun: [1, 0.9, 0.75], dark: 0, haze: [0, 0, 0], water: [1, 0.86, 0.7, 0] },
  { hour: 12, sky: [0.48, 0.52, 0.6], sun: [1, 0.96, 0.88], dark: 0, haze: [0, 0, 0], water: [1, 0.8, 0.5, 0] },
  { hour: 15, sky: [0.47, 0.49, 0.57], sun: [1.03, 0.92, 0.76], dark: 0, haze: [0, 0, 0], water: [1, 0.8, 0.5, 0] },
  { hour: 16.3, sky: [0.44, 0.46, 0.58], sun: [1.4, 1.05, 0.66], dark: 0, haze: [0.018, 0.012, 0.008], water: [0.94, 0.78, 0.7, 0.15] },
  { hour: 17.3, sky: [0.41, 0.41, 0.56], sun: [2, 1.24, 0.66], dark: 0.05, haze: [0.036, 0.024, 0.024], water: [0.88, 0.64, 0.76, 0.4] },
  { hour: 17.7, sky: [0.42, 0.4, 0.56], sun: [2.35, 1.32, 0.76], dark: 0.25, haze: [0.042, 0.026, 0.03], water: [0.9, 0.6, 0.74, 0.46] },
  { hour: 17.9, sky: [0.43, 0.41, 0.57], sun: [2.7, 1.5, 0.95], dark: 0.4, haze: [0.042, 0.024, 0.036], water: [0.86, 0.57, 0.74, 0.5] },
  { hour: 18.1, sky: [0.45, 0.41, 0.6], sun: [0.2, 0.1, 0.08], dark: 0.55, haze: [0.036, 0.021, 0.038], water: [0.78, 0.54, 0.74, 0.48] },
  { hour: 18.5, sky: [0.39, 0.35, 0.56], sun: [0.2, 0.1, 0.08], dark: 0.85, haze: [0.03, 0.016, 0.036], water: [0.68, 0.5, 0.72, 0.44] },
  { hour: 19.3, sky: [0.2, 0.19, 0.4], sun: [1, 0.5, 0.3], dark: 1, haze: [0.02, 0.01, 0.03], water: [0.5, 0.46, 0.7, 0.3] },
  { hour: 20.5, sky: [0.1, 0.12, 0.24], sun: [1, 0.5, 0.3], dark: 1, haze: [0, 0, 0], water: [0.4, 0.44, 0.7, 0] },
  { hour: 24, sky: [0.08, 0.1, 0.2], sun: [1, 0.55, 0.35], dark: 1, haze: [0, 0, 0], water: [0.4, 0.44, 0.7, 0] },
];
const MOON_COLOUR = [0.32, 0.4, 0.58];

// the skies a look can be under (Sky colours on the atmosphere box's Light tab). each has hours like
// LIGHT_SKY's and its moon's colour. lamps, if it has it, turns everything that comes on at night that
// colour ([r, g, b], 1 is as it was, over 1 brighter), and lampReach has it reach that many times further.
// its hours can have these too:
//   dark   how far lamps and windows have come on, 0 to 1, unless the sky's darker than that
//   haze   [r, g, b] light hanging in the air, strongest on the side the sun's on (drawSkyHaze() in
//          atmosphere.js), and in the sun's rays (sunRays() in lightshadows.js)
//   water  [r, g, b, how much] the sky's colour lying on the water (Surface.sky())
//   edge   how much the edges of the screen sink into its edgeColour, 0 to 1
//   glow   how much of the look's own Glow there is, 0 to 1. a city's is its lamps, so it hasn't any by day
// and moonFrom is where its moon is at midnight, if that isn't where the world's Sun from puts it
const LIGHT_SKIES = {
  '': { say: 'plain', hours: LIGHT_SKY, moon: MOON_COLOUR },
  // a pale pink morning, a cream day, a long gold evening going to rose then violet with the lamps coming on
  // while it's still light, and a deep blue night that's all lamplight
  'honey-and-rose': {
    say: 'honey and rose',
    moon: [0.3, 0.4, 0.62],
    lamps: [1.28, 0.97, 0.7],
    lampReach: 1.35,
    edgeColour: '#1a1238',
    hours: [
      { hour: 0, sky: [0.17, 0.18, 0.35], sun: [1, 0.6, 0.5], dark: 1, haze: [0, 0, 0], edge: 0.4, water: [0.42, 0.55, 0.62, 0.35] },
      { hour: 4.8, sky: [0.19, 0.19, 0.37], sun: [1, 0.6, 0.5], dark: 1, haze: [0, 0, 0], edge: 0.36, water: [0.5, 0.55, 0.66, 0.35] },
      { hour: 6, sky: [0.52, 0.47, 0.6], sun: [1.2, 0.78, 0.62], dark: 0.5, haze: [0.04, 0.027, 0.034], edge: 0.1, water: [0.88, 0.7, 0.78, 0.45] },
      { hour: 7.5, sky: [0.58, 0.54, 0.61], sun: [1.05, 0.86, 0.7], dark: 0, haze: [0.02, 0.015, 0.012], edge: 0, water: [1, 0.8, 0.7, 0] },
      { hour: 10, sky: [0.72, 0.68, 0.68], sun: [1, 0.94, 0.8], dark: 0, haze: [0, 0, 0], edge: 0, water: [1, 0.8, 0.5, 0] },
      { hour: 14.5, sky: [0.72, 0.66, 0.66], sun: [1, 0.92, 0.74], dark: 0, haze: [0, 0, 0], edge: 0, water: [1, 0.8, 0.5, 0] },
      { hour: 16.4, sky: [0.56, 0.52, 0.6], sun: [1.2, 0.88, 0.6], dark: 0, haze: [0.016, 0.01, 0.008], edge: 0, water: [0.9, 0.74, 0.74, 0.2] },
      { hour: 17.3, sky: [0.42, 0.41, 0.56], sun: [1.8, 1.14, 0.66], dark: 0.06, haze: [0.032, 0.021, 0.024], edge: 0.04, water: [0.88, 0.64, 0.76, 0.46] },
      { hour: 17.7, sky: [0.42, 0.4, 0.56], sun: [2.2, 1.26, 0.76], dark: 0.3, haze: [0.038, 0.023, 0.03], edge: 0.08, water: [0.88, 0.6, 0.74, 0.5] },
      { hour: 18, sky: [0.45, 0.42, 0.59], sun: [2.4, 1.3, 0.9], dark: 0.65, haze: [0.036, 0.021, 0.036], edge: 0.12, water: [0.8, 0.55, 0.74, 0.5] },
      { hour: 18.8, sky: [0.42, 0.36, 0.56], sun: [2, 0.9, 0.7], dark: 1, haze: [0.03, 0.014, 0.034], edge: 0.24, water: [0.66, 0.5, 0.7, 0.44] },
      { hour: 19.8, sky: [0.29, 0.24, 0.43], sun: [1, 0.6, 0.5], dark: 1, haze: [0.02, 0.01, 0.03], edge: 0.36, water: [0.5, 0.5, 0.62, 0.35] },
      { hour: 21, sky: [0.17, 0.18, 0.35], sun: [1, 0.6, 0.5], dark: 1, haze: [0, 0, 0], edge: 0.4, water: [0.42, 0.55, 0.62, 0.35] },
      { hour: 24, sky: [0.17, 0.18, 0.35], sun: [1, 0.6, 0.5], dark: 1, haze: [0, 0, 0], edge: 0.4, water: [0.42, 0.55, 0.62, 0.35] },
    ],
  },
  // over a city that never quite goes dark: a cold rose dawn, a clear day with cool blue shade in the streets, a
  // long amber evening down the avenues, and a night that's all neon
  'chrome-and-amber': {
    say: 'chrome and amber',
    moon: MOON_COLOUR,
    moonFrom: 270,
    hours: [
      { hour: 0, sky: [0.08, 0.1, 0.2], sun: [1, 0.55, 0.35], dark: 1, haze: [0, 0, 0], glow: 1, water: [0.4, 0.44, 0.7, 0] },
      { hour: 4.6, sky: [0.1, 0.12, 0.24], sun: [1, 0.55, 0.45], dark: 1, haze: [0, 0, 0], glow: 1, water: [0.5, 0.46, 0.7, 0.1] },
      { hour: 5.9, sky: [0.42, 0.4, 0.55], sun: [1.3, 0.8, 0.66], dark: 0.6, haze: [0.034, 0.024, 0.034], glow: 0.45, water: [0.9, 0.68, 0.76, 0.36] },
      { hour: 6.6, sky: [0.46, 0.48, 0.64], sun: [1.5, 1, 0.74], dark: 0.1, haze: [0.034, 0.025, 0.026], glow: 0.1, water: [0.94, 0.78, 0.76, 0.3] },
      { hour: 7.6, sky: [0.42, 0.47, 0.63], sun: [1.5, 1.16, 0.82], dark: 0, haze: [0.016, 0.012, 0.01], glow: 0, water: [0.9, 0.9, 0.86, 0.16] },
      { hour: 10, sky: [0.42, 0.48, 0.63], sun: [1.4, 1.2, 0.9], dark: 0, haze: [0, 0, 0], glow: 0, water: [0.7, 0.86, 0.95, 0.14] },
      { hour: 14.5, sky: [0.42, 0.48, 0.62], sun: [1.42, 1.18, 0.86], dark: 0, haze: [0, 0, 0], glow: 0, water: [0.7, 0.86, 0.95, 0.14] },
      { hour: 16.3, sky: [0.42, 0.44, 0.61], sun: [1.52, 1.1, 0.7], dark: 0, haze: [0.02, 0.013, 0.01], glow: 0, water: [0.96, 0.76, 0.64, 0.2] },
      { hour: 17.3, sky: [0.42, 0.42, 0.61], sun: [1.72, 1.02, 0.6], dark: 0.12, haze: [0.038, 0.024, 0.024], glow: 0.12, water: [0.98, 0.64, 0.56, 0.34] },
      { hour: 18, sky: [0.4, 0.36, 0.58], sun: [2, 1.02, 0.72], dark: 0.65, haze: [0.04, 0.02, 0.034], glow: 0.4, water: [0.9, 0.52, 0.62, 0.38] },
      { hour: 18.8, sky: [0.3, 0.25, 0.46], sun: [2, 0.8, 0.7], dark: 1, haze: [0.028, 0.013, 0.034], glow: 0.75, water: [0.7, 0.44, 0.7, 0.34] },
      { hour: 20.2, sky: [0.13, 0.13, 0.28], sun: [1, 0.55, 0.45], dark: 1, haze: [0.006, 0.003, 0.01], glow: 1, water: [0.44, 0.44, 0.7, 0.08] },
      { hour: 21.5, sky: [0.1, 0.12, 0.22], sun: [1, 0.55, 0.35], dark: 1, haze: [0, 0, 0], glow: 1, water: [0.4, 0.44, 0.7, 0] },
      { hour: 24, sky: [0.08, 0.1, 0.2], sun: [1, 0.55, 0.35], dark: 1, haze: [0, 0, 0], glow: 1, water: [0.4, 0.44, 0.7, 0] },
    ],
  },
  // a clear pale morning with blue still in the shade, a white hot noon, then saffron going to rose and to a long
  // violet dusk, with the lamps lit early and close in
  'rose-and-saffron': {
    say: 'rose and saffron',
    moon: [0.32, 0.4, 0.64],
    lamps: [1.24, 0.94, 0.66],
    lampReach: 1.15,
    edgeColour: '#1c1040',
    hours: [
      { hour: 0, sky: [0.17, 0.18, 0.36], sun: [1, 0.6, 0.5], dark: 1, haze: [0, 0, 0], edge: 0.36, water: [0.36, 0.5, 0.66, 0.3] },
      { hour: 4.6, sky: [0.2, 0.2, 0.4], sun: [1, 0.6, 0.5], dark: 1, haze: [0, 0, 0], edge: 0.32, water: [0.42, 0.52, 0.68, 0.3] },
      { hour: 5.8, sky: [0.46, 0.46, 0.62], sun: [1.3, 0.8, 0.66], dark: 0.6, haze: [0.03, 0.024, 0.034], edge: 0.1, water: [0.94, 0.7, 0.78, 0.36] },
      { hour: 7.2, sky: [0.54, 0.54, 0.64], sun: [1.24, 0.94, 0.72], dark: 0, haze: [0.022, 0.017, 0.014], edge: 0, water: [1, 0.86, 0.76, 0.12] },
      { hour: 10, sky: [0.68, 0.66, 0.68], sun: [1.06, 0.97, 0.82], dark: 0, haze: [0, 0, 0], edge: 0, water: [1, 0.9, 0.7, 0] },
      { hour: 14.5, sky: [0.68, 0.65, 0.68], sun: [1.06, 0.95, 0.76], dark: 0, haze: [0, 0, 0], edge: 0, water: [1, 0.86, 0.6, 0] },
      { hour: 16.4, sky: [0.5, 0.48, 0.6], sun: [1.4, 0.98, 0.62], dark: 0, haze: [0.02, 0.012, 0.008], edge: 0, water: [1, 0.76, 0.56, 0.14] },
      { hour: 17.4, sky: [0.38, 0.37, 0.55], sun: [1.95, 1.14, 0.6], dark: 0.2, haze: [0.04, 0.022, 0.018], edge: 0.05, water: [1, 0.64, 0.5, 0.3] },
      { hour: 18, sky: [0.4, 0.34, 0.56], sun: [2.4, 1.14, 0.72], dark: 0.7, haze: [0.042, 0.018, 0.032], edge: 0.12, water: [0.96, 0.52, 0.6, 0.38] },
      { hour: 18.8, sky: [0.36, 0.28, 0.53], sun: [2, 0.8, 0.7], dark: 1, haze: [0.03, 0.012, 0.036], edge: 0.22, water: [0.76, 0.42, 0.68, 0.4] },
      { hour: 19.8, sky: [0.26, 0.22, 0.45], sun: [1, 0.6, 0.5], dark: 1, haze: [0.014, 0.008, 0.026], edge: 0.32, water: [0.5, 0.44, 0.7, 0.34] },
      { hour: 21, sky: [0.17, 0.18, 0.36], sun: [1, 0.6, 0.5], dark: 1, haze: [0, 0, 0], edge: 0.36, water: [0.36, 0.5, 0.66, 0.3] },
      { hour: 24, sky: [0.17, 0.18, 0.36], sun: [1, 0.6, 0.5], dark: 1, haze: [0, 0, 0], edge: 0.36, water: [0.36, 0.5, 0.66, 0.3] },
    ],
  },
  // snow: blue shade, a low peach sun, and candles the only warm thing once it's gone
  'frost-and-ember': {
    say: 'frost and ember',
    moon: [0.34, 0.44, 0.7],
    lamps: [1.26, 0.92, 0.62],
    lampReach: 1.15,
    edgeColour: '#101440',
    hours: [
      { hour: 0, sky: [0.17, 0.2, 0.4], sun: [1, 0.6, 0.5], dark: 1, haze: [0, 0, 0], edge: 0.32, water: [0.4, 0.54, 0.78, 0.3] },
      { hour: 4.6, sky: [0.2, 0.23, 0.44], sun: [1, 0.6, 0.5], dark: 1, haze: [0, 0, 0], edge: 0.28, water: [0.44, 0.56, 0.78, 0.3] },
      { hour: 5.8, sky: [0.42, 0.46, 0.62], sun: [1.2, 0.8, 0.72], dark: 0.6, haze: [0.022, 0.024, 0.036], edge: 0.08, water: [0.86, 0.74, 0.86, 0.34] },
      { hour: 7.2, sky: [0.5, 0.54, 0.65], sun: [1.14, 0.92, 0.78], dark: 0, haze: [0.014, 0.016, 0.02], edge: 0, water: [0.9, 0.88, 0.9, 0.12] },
      { hour: 10, sky: [0.62, 0.66, 0.76], sun: [0.96, 0.92, 0.86], dark: 0, haze: [0, 0, 0], edge: 0, water: [0.86, 0.93, 1, 0] },
      { hour: 14.5, sky: [0.61, 0.65, 0.76], sun: [0.98, 0.91, 0.82], dark: 0, haze: [0, 0, 0], edge: 0, water: [0.86, 0.92, 1, 0] },
      { hour: 16.4, sky: [0.48, 0.51, 0.7], sun: [1.26, 0.94, 0.72], dark: 0, haze: [0.014, 0.012, 0.014], edge: 0, water: [0.96, 0.8, 0.74, 0.14] },
      { hour: 17.4, sky: [0.38, 0.4, 0.62], sun: [1.7, 1.04, 0.74], dark: 0.35, haze: [0.03, 0.02, 0.024], edge: 0.05, water: [1, 0.7, 0.66, 0.3] },
      { hour: 18, sky: [0.37, 0.37, 0.61], sun: [1.95, 0.98, 0.82], dark: 0.8, haze: [0.03, 0.016, 0.034], edge: 0.1, water: [0.92, 0.58, 0.72, 0.38] },
      { hour: 18.8, sky: [0.33, 0.32, 0.57], sun: [1.6, 0.74, 0.78], dark: 1, haze: [0.02, 0.012, 0.036], edge: 0.18, water: [0.7, 0.5, 0.78, 0.4] },
      { hour: 19.8, sky: [0.25, 0.26, 0.49], sun: [1, 0.6, 0.5], dark: 1, haze: [0.01, 0.008, 0.026], edge: 0.28, water: [0.5, 0.52, 0.78, 0.34] },
      { hour: 21, sky: [0.17, 0.2, 0.4], sun: [1, 0.6, 0.5], dark: 1, haze: [0, 0, 0], edge: 0.32, water: [0.4, 0.54, 0.78, 0.3] },
      { hour: 24, sky: [0.17, 0.2, 0.4], sun: [1, 0.6, 0.5], dark: 1, haze: [0, 0, 0], edge: 0.32, water: [0.4, 0.54, 0.78, 0.3] },
    ],
  },
  // a sun that never quite gets through the dust: olive shade, bone coloured light, and lamps left on in it
  'low-dust': {
    say: 'low dust',
    moon: [0.34, 0.36, 0.34],
    lamps: [1.2, 0.98, 0.74],
    lampReach: 1.2,
    edgeColour: '#1d1a12',
    hours: [
      { hour: 0, sky: [0.17, 0.18, 0.17], sun: [0.8, 0.6, 0.4], dark: 1, haze: [0, 0, 0], edge: 0.4, water: [0.5, 0.5, 0.42, 0.3] },
      { hour: 5, sky: [0.2, 0.2, 0.19], sun: [0.9, 0.62, 0.42], dark: 1, haze: [0, 0, 0], edge: 0.36, water: [0.5, 0.5, 0.42, 0.3] },
      { hour: 7, sky: [0.47, 0.475, 0.5], sun: [1.1, 0.86, 0.62], dark: 0.3, haze: [0.03, 0.025, 0.016], edge: 0.12, water: [0.8, 0.74, 0.6, 0.3] },
      { hour: 12, sky: [0.66, 0.65, 0.6], sun: [0.95, 0.88, 0.7], dark: 0, haze: [0, 0, 0], edge: 0.04, water: [0.8, 0.76, 0.62, 0.2] },
      { hour: 16.7, sky: [0.48, 0.485, 0.51], sun: [1.36, 1, 0.64], dark: 0.35, haze: [0.034, 0.026, 0.015], edge: 0.12, water: [0.8, 0.7, 0.54, 0.3] },
      { hour: 18.5, sky: [0.36, 0.35, 0.38], sun: [1.5, 0.8, 0.46], dark: 0.9, haze: [0.034, 0.02, 0.012], edge: 0.26, water: [0.7, 0.55, 0.42, 0.3] },
      { hour: 21, sky: [0.17, 0.18, 0.17], sun: [0.8, 0.6, 0.4], dark: 1, haze: [0, 0, 0], edge: 0.4, water: [0.5, 0.5, 0.42, 0.3] },
      { hour: 24, sky: [0.17, 0.18, 0.17], sun: [0.8, 0.6, 0.4], dark: 1, haze: [0, 0, 0], edge: 0.4, water: [0.5, 0.5, 0.42, 0.3] },
    ],
  },
};

// a sky at an hour, as a function giving what it has for a key there (blended between the hours either
// side), or null for one it hasn't got
function skyHour(sky, hour) {
  const h = ((hour % 24) + 24) % 24;
  const next = Math.max(1, sky.hours.findIndex((k) => k.hour >= h));
  const to = sky.hours[next];
  const from = sky.hours[next - 1];
  const t = (h - from.hour) / (to.hour - from.hour || 1);
  return (key) => {
    const a = from[key];
    const b = to[key];
    if (a === undefined) return null;
    return Array.isArray(a) ? a.map((c, i) => c + (b[i] - c) * t) : a + (b - a) * t;
  };
}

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
  loaded: () => {
    Object.keys(LIGHT_TYPES).forEach(lightMarker);
    // stained glass, so it's in before the light first shines (lightGobo() in lightwindows.js)
    for (const type of Object.values(LIGHT_TYPES)) getArt(type.glass, 'light', type.name);
  },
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
  Editor.changes++;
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

// object obj's lights' settings, one for each of its spots. kept while playing, as only the editor changes them
const objectLightsKept = new WeakMap();
function objectLights(obj, spots) {
  const type = OBJECT_TYPES[obj.type];
  const was = objectLightsKept.get(obj);
  if (was?.type === type && was.setting === type.light && was.own === obj.light && was.changes === Editor.changes && !Editor.active) return was.lights;
  const lights = spots.map((spot) => placedLight(placedLight(LIGHT_TYPES[spot.light], spot), obj.light));
  objectLightsKept.set(obj, { type, setting: type.light, own: obj.light, changes: Editor.changes, lights });
  return lights;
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
// seed, time (seconds, for flickers and spin), dark (how far on a night one is). brightness has its flicker in
function lightFrom(type, x, y, { height = type.height, aim = radians(type.aim), owner = null, shadows = type.shadows, seed = null, time = Lighting.time, dark = Lighting.darkness } = {}) {
  const random = seed ?? lightHash(Math.round(x) * 0.37 + Math.round(y) * 0.11, 9);
  const flicker = LIGHT_FLICKERS[type.flicker](time * type.flickerSpeed, random * 100, type.flickerAmount);
  const on = flicker * (type.night ? dark : 1) * (type.nightOutside ? Lighting.outside?.dark ?? 1 : 1);
  const level = type.strength * on;
  // a flame licks about, and its light with it
  if (type.wander > 0) {
    x += (lightNoise(time * 2.3, random * 100 + 11) - 0.5) * 2 * type.wander;
    y += (lightNoise(time * 2.9, random * 100 + 17) - 0.5) * type.wander;
    height += (lightNoise(time * 3.7, random * 100 + 23) - 0.5) * type.wander;
  }
  const l = {
    x, y, z: height,
    rgb: type.rgb.map((c, i) => c * level * (type.night && Lighting.lamps ? Lighting.lamps[i] : 1)),
    flicker: on,
    radius: type.radius * (type.night ? Lighting.lampReach : 1),
    length: type.length,
    angle: radians(type.angle),
    cone: type.cone >= 360 ? null : radians(type.cone),
    aim: aim + radians(type.spin * time),
    shadows,
    owner,
    glow: type.glow * on,
    glowSize: type.glowSize,
    kind: type,
    ember: type.flicker === 'fire',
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
  if (type.follow) ({ x: tx, y: ty, after: l.after } = Lighting.followed(random, l, tx, ty));
  const dx = tx - l.x;
  const dy = ty - l.y;
  const along = Math.hypot(dx, dy);
  if (along > 1) l.aim = Math.atan2(dy, dx);
  const stretch = Math.min(type.follow ? LIGHTING.followStretch : LIGHTING.poolStretch, Math.hypot(l.z, along) / Math.max(1, l.z));
  l.pool = { x: tx, y: ty, r: type.pool / 2, stretch };
  l.radius = Math.max(type.radius, along + (type.pool / 2) * stretch + 8);
  l.cone = null;
  l.length = 0;
}

// what colour fire effect e (fire.js) lights things, 0 to 1
function fireRgb(e) {
  const bright = hexToRgb(e.colour3); // particles.js
  return hexToRgb(e.colour2).map((c, i) => (c + (bright[i] - c) * LIGHTING.fireTint) / 255);
}

// how bright each thing that gives off light is now (0 is off), by its first light, for its glowing paint
function glowLevels(lights) {
  const levels = new Map();
  for (const l of lights) if (l.owner && !levels.has(l.owner)) levels.set(l.owner, l.flicker ?? 1);
  return levels;
}

// the lights of map object obj
function lightsOfObject(obj) {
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
  // out while nobody's in, or at it (routines.js)
  const lit = Routines.lit(obj);
  // one somebody's lit is all the way on, not as dark as it's got
  const dark = Routines.byHand(obj) ? 1 : undefined;
  const kinds = objectLights(obj, spots);
  return spots.map((spot, i) => {
    const light = kinds[i];
    const at = spotAt(obj, spot);
    const l = lightFrom(light, x + at.x, y + at.y, { owner: obj, seed: lightHash(obj.col * 7 + obj.row * 13 + i * 5 + (spot.x ?? 0), 4), dark });
    // a turning one turns to where its first light points now, swinging after you or spinning
    if (lit < 1) {
      l.rgb = l.rgb.map((c) => c * lit);
      l.glow *= lit;
      l.flicker *= lit;
    }
    // (from its base: from its lens, which turning moves, it could flick between two frames for good)
    if (type.turns && i === 0) Lighting.turned.set(obj, l.after ? Math.atan2(l.after.y - y, l.after.x - x) : l.aim);
    if (fire && light.flicker === 'fire') {
      l.rgb = l.rgb.map((c) => c * fire.glow);
      l.glow *= fire.glow;
      l.x += fire.x;
    }
    return l;
  });
}

// where lights come from, each giving back a list of lightFrom()s on the map in the view (its world
// box, with margin). sketch.js's globals are fine here since it's only for show
const LIGHT_SOURCES = {
  objects: (map) => (map.builtObjects?.() ?? map.objects).flatMap(lightsOfObject),
  // what its moving sound blocks carry (soundblocks.js)
  carried: (map) => (map.sounds ? SoundBlocks.carried(map).flatMap(lightsOfObject) : []),
  // little lamps afloat, from wherever they've drifted to (lilypads.js)
  afloat: () => LilyPads.shown.flatMap((p) => {
    const type = LIGHT_TYPES[PADS.kinds[p.kind]?.light];
    return type && p.under < 0.5 ? [lightFrom(type, p.x * ART_SCALE, p.y * PADS.flat * ART_SCALE, { seed: p.phase % 1 })] : [];
  }),
  // what characters hold and wear, from their feet line (as far back as the middle of their shadow's
  // thickness, so two people side by side throw each other's straight along the ground). a beam points
  // where they aim, starting a little in front. one held up where you can see it (heldlights.js) shines from
  // there instead. never inside a wall or a solid thing (a light in one isn't shadowed by it, nearBoxes():
  // facing down a one-row lane, it shone through the wall below)
  held: (map) => [player, ...enemies, ...npcs].flatMap((c) => {
    if (c.dead) return [];
    const held = c.heldItem();
    const up = c.heldLight();
    // where it can't be held: not posts, as it's drawn past those, nor rock, which it goes round smoothly (Cliffs.lampAt())
    const shut = (x, y) => map.blocksFeet(map.colAt(x), map.rowAt(y)) && !Cliffs.kind(map, map.colAt(x), map.rowAt(y));
    return [...HeldLights.fading(c), ...[held, ...c.worn()].filter(Boolean).flatMap((item) => lightSpots(item.light).map((spot) => {
      const light = placedLight(LIGHT_TYPES[spot.light], spot);
      const feet = c.y + c.h / 2 - LIGHTING.thickness / 2;
      const at = item === held ? up : null;
      const ahead = light.cone < 360 ? 10 : 0;
      const lens = at?.look.aims ? HeldLights.beamStart(c, at.shine, feet, shut) : null;
      const eased = at && !lens ? HeldLights.glide(c, at.shine.x, at.down) : null;
      const dx = lens ? lens.x : eased ? eased.x : Math.cos(c.aimAngle) * ahead;
      const dy = lens ? lens.y : eased ? eased.y : Math.sin(c.aimAngle) * ahead;
      // (in small steps, so walking past something it comes in and out smoothly)
      const steps = 100;
      let k = steps;
      while (k > 0 && shut(c.x + (dx * k) / steps, feet + (dy * k) / steps)) k--;
      const l = lightFrom(light, c.x + (dx * k) / steps, feet + (dy * k) / steps, { aim: c.aimAngle, owner: c, seed: c === player ? 0.5 : null });
      // its halo's on the lamp (hidden with it in a roll), and it's only as bright as it's been brought up
      if (at) {
        l.up = l.y - c.y - at.shine.y - c.sunkBy(c.h);
        if (eased) l.glowX = c.x + at.shine.x;
        l.rgb = l.rgb.map((v) => v * at.out);
        l.glow *= at.out * (1 - at.tucked);
      }
      // it's taken apart along with them (teleport.js, magicdoor.js)
      const left = Teleport.left(c) * MagicDoor.left(c);
      l.rgb = l.rgb.map((v) => v * left);
      l.glow *= left;
      if (at) c.lightOut.shone = { l, x: l.x - c.x, y: l.y - c.y };
      return l;
    }))];
  }),
  // the light on the end of a lamplighter's pole (townsfolk.js)
  poles: () => npcs.flatMap((c) => {
    const pole = c.folk?.pose?.tools?.find((tool) => tool.look === 'pole');
    if (!pole || c.folk.door || Lighting.darkness < 0.05) return [];
    const { look, x, y, angle } = pole;
    // the middle of its flame, the last few px
    const long = (FOLK_TOOLS[look].rows[0].length - FOLK_TOOLS[look].grip[0] - 2) * ART_SCALE;
    const up = c.h / 2 - y * ART_SCALE - Math.sin(angle) * long;
    return [lightFrom({ ...LIGHT_TYPES.candle, ...LIGHTING.poleLight }, c.x + x * ART_SCALE + Math.cos(angle) * long - Math.sin(angle), c.y + c.h / 2, { height: up, owner: c, seed: 0.4 })];
  }),
  // people and arrows on fire (fire.js), flickering in their fire's bright band, laser bolts (guns.js)
  // in their colour, and a gun's muzzle flash for its moment (its flashLight). people's cast shadows
  // (not their own: it's their light), arrows' are too small to
  burning: () => {
    const light = (x, y, z, e, { radius, strength }, owner, seed, shadows = false) => {
      const level = strength * LIGHT_FLICKERS.fire(Lighting.time, seed, 0.3);
      return { x, y, z, rgb: fireRgb(e).map((c) => c * level), flicker: 1, radius, length: 0, angle: 0, cone: null, aim: 0, shadows, owner, glow: LIGHTING.fireGlow * level, glowSize: radius * 0.3, ember: true };
    };
    const people = [player, ...enemies, ...npcs].filter((c) => c.burning).map((c, i) => light(c.x, c.y + c.h / 2 - LIGHTING.thickness / 2, LIGHTING.burning.height, c.burning.effect, { ...LIGHTING.burning, strength: LIGHTING.burning.strength * Math.min(1, c.burning.left) }, c, i * 7.3, true));
    const shots = arrows.filter((a) => a.burning && (a.stuck === null || a.stuck < ARROW.stickTime)).map((a, i) => light(a.x, a.y, a.height + 4, a.burning.effect, LIGHTING.burningArrow, null, i * 3.1 + 50));
    const bolts = arrows.filter((a) => a.glows?.()).map((a) => ({ x: a.x, y: a.y, z: a.height, rgb: hexToRgb(a.colour).map((c) => (c / 255) * LIGHTING.laserBolt.strength), flicker: 1, radius: LIGHTING.laserBolt.radius, length: 0, angle: 0, cone: null, aim: 0, shadows: false, owner: null, glow: 0, glowSize: 0 }));
    const flashes = typeof GUNS === 'undefined' ? [] : [player, ...enemies, ...npcs].flatMap((c) => {
      const weapon = c.heldGun();
      const colour = weapon && GUNS[weapon.attack].flashLight;
      if (!colour || !(millis() - c.shotAt < GUN.flashTime * 1000)) return [];
      const { x, y } = gunMuzzle(c, weapon);
      const down = feetBelowCentre(c.settings);
      return [{ x, y: y + down, z: Math.max(1, c.drawnUp()), rgb: hexToRgb(colour).map((v) => (v / 255) * LIGHTING.muzzleFlash.strength), flicker: 1, radius: LIGHTING.muzzleFlash.radius, length: 0, angle: 0, cone: null, aim: 0, shadows: false, owner: null, glow: 0, glowSize: 0 }];
    });
    return [...people, ...shots, ...bolts, ...flashes];
  },
  teleport: () => Teleport.lights(), // teleport.js
  healing: () => player.healLights(), // player.js
  bubbleGuns: () => BubbleGun.lights([player, ...enemies, ...npcs]), // elixirgun.js
  magicDoor: () => MagicDoor.lights(), // magicdoor.js
  // in the dark only, like night lights
  drops: (map) => map.drops.map((drop) => {
    const spot = Drops.where(drop); // inventory.js
    const colour = hexToRgb(drop.item.type.money ? drop.item.type.colour : RARITIES[drop.item.type.rarity]?.colour ?? '#ffffff').map((c) => c / 255); // items.js
    return { ...lightFrom({ ...LIGHT_DEFAULTS, ...LIGHTING.drop, rgb: colour, shadows: false, glow: 0, night: true }, spot.x, spot.y), z: spot.height + LIGHTING.drop.height };
  }),
  particles: (map, view) => {
    const middle = { x: (view.left + view.right) / 2, y: (view.top + view.bottom) / 2 };
    const reach = (p) => Math.max(16, p.size * LIGHTING.particleRadius);
    // (ones just off screen too, whose light reaches onto it)
    const on = (p) => p.effect.glow && p.x + reach(p) > view.left && p.x - reach(p) < view.right && p.y + reach(p) > view.top && p.y - reach(p) < view.bottom;
    const glowing = Particles.list.filter((p) => on(p) && p.effect.shape !== 'fire');
    if (glowing.length > LIGHTING.maxParticleLights) {
      glowing.sort((a, b) => Math.hypot(a.x - middle.x, a.y - middle.y) - Math.hypot(b.x - middle.x, b.y - middle.y));
      glowing.length = LIGHTING.maxParticleLights;
    }
    const lights = glowing.map((p) => {
      // fades as it dies, like the particle does
      const left = 1 - p.age / p.life;
      const rgb = particleRgb(p).map((c) => (c / 255) * left); // particles.js
      return { x: p.x, y: p.y, z: p.z, rgb, flicker: 1, radius: reach(p), length: 0, angle: 0, cone: null, aim: 0, shadows: false, owner: null, glow: 0, glowSize: 0 };
    });
    // the map's fire (fire.js) lights in its bright band, further, flickering. what burns close
    // together shares one light (LIGHTING.fireGroup px squares), as bright as all of it and reaching
    // a bit further, so a burning field isn't hundreds of lights. the brightest cast shadows
    const fires = Fires.lights(view).filter((g) => g.effect).sort((p, q) => q.heat - p.heat);
    for (const g of fires) {
      g.level = Math.min(LIGHTING.fireMost, g.heat);
      g.radius = LIGHTING.fireReach * Math.min(1.5, 0.45 + 0.55 * Math.sqrt(g.reach));
    }
    fires.forEach((g, i) => {
      // all the light there'd be here from every one of them
      const all = fires.reduce((sum, o) => sum + o.level * lightFade(Math.hypot(o.x - g.x, o.y - g.y) / o.radius), 0);
      const seed = Math.floor(g.x / LIGHTING.fireGroup) * 3.7 + Math.floor(g.y / LIGHTING.fireGroup);
      const t = Lighting.time;
      const flicker = LIGHT_FLICKERS.fire(t, seed, 0.35);
      const share = Math.min(1, LIGHTING.fireAll / all);
      const sway = (k) => (lightNoise(t * 2.6, seed + k) - 0.5) * 2 * LIGHTING.fireSway;
      lights.push({
        x: g.x + sway(11), y: g.y + sway(17) * 0.5, z: LIGHTING.fireHeight, rgb: fireRgb(g.effect).map((c) => c * g.level * share * flicker), flicker: 1, radius: g.radius * (0.85 + 0.15 * flicker), length: 0, angle: 0, cone: null, aim: 0, shadows: i < LIGHTING.fireShadowed, owner: null,
        glow: LIGHTING.fireGlow * Math.min(1, g.heat) * share * flicker, glowSize: LIGHTING.fireGlowSize, ember: true,
      });
    });
    return lights;
  },
};
