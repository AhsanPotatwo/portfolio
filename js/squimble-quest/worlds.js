// worlds: maps that share a time of day and what's outside. a map names its world ("world" in its
// file, picked on the atmosphere box's Main tab), and every map in it goes by one clock, so it's the
// same hour in a village and in the lodge on it, and the lodge's windows show the village's sky at
// that hour. each world is a file in assets/squimble-quest/worlds/ with the settings in
// WORLD_SETTINGS that differ, like atmospheres. a map with no world (or one that isn't loaded) goes
// by WORLD_DEFAULTS: midday, held there. the atmosphere box's Time tab changes it:
//   the hour it starts at and how long a day takes. lighting.js lights every map in it by this
//   Sun and sky: where the sun is at midday, the sky's colour by day, at dusk and at night, stars,
//   and the tile windows look out on below the horizon (its colour), or none, just sky
// a window (a light with Window ticked, lighting.js) shows the outside or its own glass picture, and
// how much ground it sees (its View settings). paintView() paints what it sees.
//
// adding a setting: a line in WORLD_SETTINGS (its row on the Time tab), then read it with worldOf().
// taking it out: this file and its <script> tag, `world:` in DATA_KINDS (datafiles.js), the "world"
// lines in mapfile.js, tilemap.js and edithistory.js, the world rows and worldDraft in
// AtmosphereEditor (atmosphere.js), worlds/, and lighting.js's worldOf() and paintView() calls

// every setting's row on the atmosphere box's Time tab, like ATMOSPHERE_SETTINGS (atmosphere.js
// explains the parts)
const WORLD_SETTINGS = [
  { tab: 'Time', key: 'time', label: 'Time', normal: 12, min: 0, max: 24, step: 0.25, unit: 'h', tip: 'The hour it starts at: where the sun or moon is and the colour of the sky. 12 is midday, 0 midnight' },
  { tab: 'Time', key: 'dayLength', label: 'Day length', normal: 0, min: 0, max: 60, step: 0.5, unit: 'min', tip: 'Minutes for a whole day and night to go round, starting at Time. Every map in the world shares it. 0 holds it at Time' },
  { tab: 'Time', section: 'Sun and sky', more: true, key: 'sunFrom', label: 'Sun from', normal: 270, min: 0, max: 355, step: 5, unit: '°', tip: 'Where the sun is at midday. 270 is the top of the screen, so shadows fall down it and it shines in through windows in the top wall. It rises a quarter turn one way and sets a quarter turn the other' },
  { tab: 'Time', section: 'Sun and sky', more: true, key: 'skyDay', label: 'Day sky', normal: '#6fa8e8', colour: true, tip: 'The sky high up in the day, as windows show it. It\'s paler down at the horizon' },
  { tab: 'Time', section: 'Sun and sky', more: true, key: 'skyDusk', label: 'Dusk sky', normal: '#e8875c', colour: true, tip: 'The sky as the sun rises and sets' },
  { tab: 'Time', section: 'Sun and sky', more: true, key: 'skyNight', label: 'Night sky', normal: '#0c1430', colour: true, tip: 'The sky at night' },
  { tab: 'Time', section: 'Sun and sky', more: true, key: 'stars', label: 'Stars', normal: true, tick: 'out at night', tip: 'Stars in windows at night' },
  { tab: 'Time', section: 'Sun and sky', more: true, key: 'ground', label: 'Outside', normal: 'grass', choices: () => ['', ...Object.keys(TILE_TYPES)], say: (name) => (!name ? 'none, just sky' : TILE_TYPES[name] ? name : `${name} (missing)`), tip: 'What windows see below the horizon, in that tile\'s colour, lit by the time of day. Each window can see a different tile, or none (its View tab)' },
];

const WORLD_DEFAULTS = Object.fromEntries(WORLD_SETTINGS.map(({ key, normal }) => [key, normal]));

// filled in from the world files
const WORLDS = {};

function defineWorld(name, settings) {
  defineType(WORLDS, WORLD_DEFAULTS, 'world', name, settings); // utils.js
}

DataFiles.register('world', {
  define: defineWorld,
  names: () => Object.keys(WORLDS),
  toData: (name) => typeToData(WORLDS[name], WORLD_DEFAULTS), // utils.js
});

// the world map is in: the atmosphere box's draft of it while that's open on the map (map.worldDraft,
// atmosphere.js), its own, or the defaults
function worldOf(map) {
  return map?.worldDraft ?? WORLDS[map?.world] ?? WORLD_DEFAULTS;
}

// the hour in world w now, from game seconds (Lighting.time, paused with the game), so every map in it
// agrees, and coming back to one it's gone on without you
function worldHour(w, seconds = Lighting.time) {
  if (!(w.dayLength > 0)) return w.time;
  return (((w.time + (seconds * 24) / (w.dayLength * 60)) % 24) + 24) % 24;
}

// the sky in world w at hour h, as windows see it: { top, horizon } colours [r, g, b] 0 to 1, and
// night, 0 (day) to 1, for stars. day, dusk and night blend by how high the sun is (6 to 18 is day,
// like lighting.js's skyAt())
function skyView(w, hour) {
  const up = Math.sin((Math.PI * (((hour % 24) + 24) % 24 - 6)) / 12);
  const step = (a, b, x) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const day = step(0.05, 0.4, up);
  const dusk = (1 - day) * step(-0.3, 0.05, up);
  const night = 1 - day - dusk;
  const rgb = (hex) => hexToRgb(hex).map((c) => c / 255); // particles.js
  const blend = (d, k, n) => d.map((c, i) => c * day + k[i] * dusk + n[i] * night);
  const toward = (c, to, t) => c.map((v, i) => v + (to[i] - v) * t);
  const [D, K, N] = [rgb(w.skyDay), rgb(w.skyDusk), rgb(w.skyNight)];
  // paler at the horizon: hazy white by day, a warm glow at dusk, a little lighter at night
  return {
    top: blend(D, K, N),
    horizon: blend(toward(D, [1, 1, 1], 0.45), toward(K, [1, 0.85, 0.55], 0.55), toward(N, [0.2, 0.26, 0.45], 0.4)),
    night,
  };
}

// paints what a window sees onto ctx, w x h px (one each per light px), from its top: world `world`'s
// sky at `hour`, and below `horizon` % up from the bottom the tile `ground` (a name, '' for none) lit
// by `light` ([r, g, b], the sky and sun outside), hazy into the sky where they meet, and stars at
// night that now and then dim (the air moving). seed keeps each window's stars its own, t is seconds
function paintView(ctx, w, h, world, hour, { horizon, ground, light, seed = 0, t = 0 }) {
  const sky = skyView(world, hour);
  const groundRgb = TILE_TYPES[ground] ? hexToRgb(TILE_TYPES[ground].colour).map((c, i) => (c / 255) * Math.min(1, light[i] * 0.9)) : null;
  const from = groundRgb ? Math.round(h * (1 - Math.max(0, Math.min(100, horizon)) / 100)) : h;
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  for (let j = 0; j < h; j++) {
    let c;
    if (j < from) c = mix(sky.top, sky.horizon, Math.pow((j + 0.5) / Math.max(1, from), 1.6));
    else c = mix(groundRgb, sky.horizon, 0.45 * Math.max(0, 1 - (j - from) / Math.max(2, (h - from) * 0.35)));
    ctx.fillStyle = rgbText(c); // lighting.js
    ctx.fillRect(0, j, w, 1);
  }
  if (!world.stars || sky.night < 0.05) return;
  // a pixel each, never touching another, so none clump into a sparkle
  const star = (i, j) => i >= 0 && j >= 0 && lightHash(i * 31 + j * 7, seed) >= 0.965; // lighting.js
  for (let j = 0; j < from - 1; j++) {
    for (let i = 0; i < w; i++) {
      if (!star(i, j) || star(i - 1, j) || star(i, j - 1) || star(i - 1, j - 1) || star(i + 1, j - 1)) continue;
      const dim = 0.55 + 0.45 * lightNoise(t * 0.6 + i + j * 3, seed + 5);
      ctx.fillStyle = rgbText(mix(sky.top, [1, 1, 0.92], sky.night * dim * (1 - j / from)));
      ctx.fillRect(i, j, 1, 1);
    }
  }
}
