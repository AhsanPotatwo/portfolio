// worlds: the places the game's maps belong to, each with everything they share. a map names its
// world ("world" in its file) and says where it is in it ("place": outside, inside or underground),
// and gets the rest from its world:
//   its clock     the hour, how long a day takes, where the sun is. every map in a world goes by one
//                 clock, so it's the same hour in a village and in the lodge on it
//   its sky       its colours by day, at dusk and at night, stars, and the ground windows look out on
//   its weather   rain, snow, ash... falling outside, lightning and its thunder, and the weather's
//                 sound. inside you hear it muffled and see the lightning through the windows, and
//                 underground none of it reaches you (PLACES)
//   its looks     the look (atmosphere.js: light, air, fog and colour) of its maps outside, inside and
//                 underground. a map can have a look of its own instead
// so making a new house in a world is just a map that's inside, and it looks right straight away.
// each world is a file in assets/squimble-quest/worlds/ with the settings in WORLD_SETTINGS that
// differ. a map with no world (or one that isn't loaded) goes by WORLD_DEFAULTS: midday, clear.
//
// the editor's Map > Atmosphere… box changes all of it (AtmosphereEditor in atmosphere.js), and Map >
// New world… asks a few questions and makes one (WorldMaker, bottom of this file): what kind of world
// (WORLD_KINDS), its day and night, what it has (outside, inside, underground) and its weather
// (WEATHER_KINDS). it gets a copy of its kind's looks to make its own.
// a window (a light with Window ticked, lightwindows.js) shows its world's sky, or its own glass picture.
// paintView() paints what it sees.
//
// adding a setting: a line in WORLD_SETTINGS (its row on the Time or Weather tab), then read it with
// worldOf(). a new kind of world: a line in WORLD_KINDS (and its looks in atmospheres/)

// where a map can be in its world (map.place, mapfile.js), and how much of its world reaches it:
// sky, the sun and sky light the ground (Light > Sky), weather falls, and hear is how loud its
// weather's sound and thunder are (and whether lightning shows through windows at all)
const PLACES = {
  outside: { say: 'Outside', sky: true, weather: true, hear: 1, about: 'open air: the sky lights it and the weather falls' },
  inside: { say: 'Inside', sky: false, weather: false, hear: 0.35, about: 'under a roof: light comes in at the windows, the weather is heard muffled' },
  underground: { say: 'Underground', sky: false, weather: false, hear: 0, about: 'no sky and no weather at all, only its own light' },
};

// map's place: the atmosphere box's draft of it while that's open on it (map.placeDraft), its own,
// or outside if it hasn't got one it knows
function placeOf(map) {
  const place = map?.placeDraft ?? map?.place;
  return PLACES[place] ? place : 'outside';
}

// every setting's row on the atmosphere box's Time and Weather tabs, like ATMOSPHERE_SETTINGS
// (atmosphere.js explains the parts). lines with no tab have no row: the box's Map tab sets them
const WORLD_SETTINGS = [
  { tab: 'Time', key: 'time', label: 'Time', normal: 12, min: 0, max: 24, step: 0.25, unit: 'h', tip: 'The hour it starts at: where the sun or moon is and the colour of the sky. 12 is midday, 0 midnight' },
  { tab: 'Time', key: 'dayLength', label: 'Day length', normal: 0, min: 0, max: 60, step: 0.5, unit: 'min', tip: 'Minutes for a whole day and night to go round, starting at Time. Nights go by quicker than days. Every map in the world shares it. 0 holds it at Time' },
  { tab: 'Time', key: 'timeless', label: 'Clock', normal: false, tick: 'lost', tip: "The clock in the inventory can't work out what time it is here" },
  { tab: 'Time', section: 'Sun and sky', more: true, key: 'sunFrom', label: 'Sun from', normal: 270, min: 0, max: 355, step: 5, unit: '°', tip: 'Where the sun is at midday. 270 is the top of the screen, so shadows fall down it and it shines in through windows in the top wall. It rises a quarter turn one way and sets a quarter turn the other' },
  { tab: 'Time', section: 'Sun and sky', more: true, key: 'skyDay', label: 'Day sky', normal: '#6fa8e8', colour: true, tip: "The sky high up in the day, as windows show it. It's paler down at the horizon" },
  { tab: 'Time', section: 'Sun and sky', more: true, key: 'skyDusk', label: 'Dusk sky', normal: '#e8875c', colour: true, tip: 'The sky as the sun rises and sets' },
  { tab: 'Time', section: 'Sun and sky', more: true, key: 'skyNight', label: 'Night sky', normal: '#0c1430', colour: true, tip: 'The sky at night' },
  { tab: 'Time', section: 'Sun and sky', more: true, key: 'stars', label: 'Stars', normal: true, tick: 'out at night', tip: 'Stars in windows at night' },
  { tab: 'Time', section: 'Sun and sky', more: true, key: 'ground', label: 'Outside', normal: 'grass', choices: () => ['', ...Object.keys(TILE_TYPES)], say: (name) => (!name ? 'none, just sky' : TILE_TYPES[name] ? name : `${name} (missing)`), tip: "What windows see below the horizon, in that tile's colour, lit by the time of day. Each window can see a different tile, or none (its View tab)" },

  { tab: 'Weather', key: 'weather', label: 'Falling', normal: null, particles: true, tip: 'Particle effects falling all over the screen outside: rain, snow, ash, sand' },
  { tab: 'Weather', when: (w) => w.weather?.length > 0, key: 'weatherAmount', label: 'Amount', normal: 100, min: 0, max: 500, step: 5, unit: '%', tip: "At 100 it's as if every tile on screen made them at their Keep going rate" },
  { tab: 'Weather', when: (w) => w.weather?.length > 0, key: 'weatherNight', label: 'When', normal: false, tick: 'only at night', tip: 'It eases off after dawn and comes back as the sun goes down' },
  { tab: 'Weather', section: 'Lightning', key: 'flashes', label: 'Flashes', normal: 0, min: 0, max: 30, step: 0.5, unit: '/min', tip: 'Flashes of lightning a minute, on average. Inside they come through the windows' },
  { tab: 'Weather', section: 'Lightning', when: (w) => w.flashes > 0, key: 'flashColour', label: 'Colour', normal: '#ffffff', colour: true, tip: 'The colour of the flashes' },
  { tab: 'Weather', section: 'Lightning', when: (w) => w.flashes > 0, key: 'flashSound', label: 'Thunder', normal: '', choices: () => atmosphereSoundChoices(), say: (n) => sayAtmosphereSound(n), tip: 'A sound each flash plays, quieter inside. Silent in the editor' },
  { tab: 'Weather', section: 'Lightning', when: (w) => w.flashes > 0 && w.flashSound, key: 'flashDelay', label: 'Delay', normal: 4, min: 0, max: 10, step: 0.5, unit: 's', tip: 'The most seconds the thunder comes after its flash. Each strike is somewhere between near (bright, loud, straight after) and this far (dimmer, quieter, deeper, later). 0 plays it with the flash' },
  { tab: 'Weather', section: 'Sound', key: 'weatherSound', label: 'Sound', normal: '', choices: () => atmosphereSoundChoices(), say: (n) => sayAtmosphereSound(n), tip: 'The weather\'s own sound, like rain or wind, looping outside and muffled inside. Silent in the editor' },
  { tab: 'Weather', section: 'Sound', when: (w) => w.weatherSound, key: 'weatherVolume', label: 'Volume', normal: 60, min: 0, max: 100, unit: '%', tip: 'How loud the weather is outside' },

  // its looks for each place (atmosphere.js), and the kind it was made as (WORLD_KINDS)
  { key: 'outside', normal: 'meadow' },
  { key: 'inside', normal: 'cottage' },
  { key: 'underground', normal: 'cave' },
  { key: 'kind', normal: '' },
];

const WORLD_DEFAULTS = Object.fromEntries(WORLD_SETTINGS.map(({ key, normal }) => [key, normal]));

// the weather a world can start from, on the Weather tab and in New world: its settings over clear
// (WORLD_SETTINGS' normal ones)
const WEATHER_KINDS = {
  clear: { say: 'clear' },
  drizzle: { say: 'drizzle', weather: ['rain'], weatherAmount: 12, weatherSound: 'rain', weatherVolume: 25 },
  rain: { say: 'rain', weather: ['rain'], weatherAmount: 35, weatherSound: 'rain', weatherVolume: 55 },
  storm: { say: 'storm', weather: ['rain'], weatherAmount: 60, weatherSound: 'rain', weatherVolume: 70, flashes: 4, flashColour: '#e8f0ff', flashSound: 'explosion' },
  snow: { say: 'snow', weather: ['snow'], weatherAmount: 40, weatherSound: 'wind', weatherVolume: 20 },
  blizzard: { say: 'blizzard', weather: ['snow'], weatherAmount: 180, weatherSound: 'wind', weatherVolume: 70 },
  ash: { say: 'falling ash', weather: ['ash'], weatherAmount: 60, weatherSound: 'lava-rumble', weatherVolume: 25 },
  sand: { say: 'blowing sand', weather: ['sand'], weatherAmount: 80, weatherSound: 'wind', weatherVolume: 50 },
  leaves: { say: 'falling leaves', weather: ['leaves'], weatherAmount: 25, weatherSound: 'wind', weatherVolume: 20 },
  spores: { say: 'drifting spores', weather: ['spores'], weatherAmount: 40 },
};

// world w with the weather of kind (a WEATHER_KINDS name), the rest of it as it was
function withWeather(w, kind) {
  const weather = Object.fromEntries(WORLD_SETTINGS.filter((line) => line.tab === 'Weather').map(({ key, normal }) => [key, normal]));
  const { say, ...settings } = WEATHER_KINDS[kind] ?? {};
  return { ...w, ...weather, ...settings };
}

// the kinds of world New world can make: its sky and ground, the hour it starts at (day: 'cycle'
// goes round, 'day', 'dusk' or 'night' holds it there), its weather, and the looks in atmospheres/
// its outside, inside and underground start as
const WORLD_KINDS = {
  meadow: { say: 'meadow', about: 'Grass under an open sky', ground: 'grass', day: 'cycle', weather: 'clear', looks: { outside: 'meadow', inside: 'cottage', underground: 'cave' } },
  forest: { say: 'forest', about: 'Misty woods, fireflies and falling leaves', ground: 'grass', skyDay: '#86b4d4', day: 'cycle', weather: 'leaves', looks: { outside: 'forest', inside: 'cozy-lodge', underground: 'cave' } },
  desert: { say: 'desert', about: 'Sand and heat, old tombs under it', ground: 'sand', skyDay: '#9cc8f2', skyDusk: '#f2a25e', day: 'cycle', weather: 'clear', looks: { outside: 'desert', inside: 'temple', underground: 'crypt' } },
  snow: { say: 'snow', about: 'Cold and white, ice caves below', ground: 'blank', skyDay: '#b8cce4', skyDusk: '#d8a0a8', skyNight: '#0e1630', day: 'cycle', weather: 'snow', looks: { outside: 'snowfield', inside: 'cozy-lodge', underground: 'ice-cave' } },
  swamp: { say: 'swamp', about: 'Murky, damp and buzzing, sewers under it', ground: 'dirt', skyDay: '#9eb092', skyDusk: '#c4925e', skyNight: '#0c140e', day: 'cycle', weather: 'drizzle', looks: { outside: 'swamp', inside: 'cottage', underground: 'sewer' } },
  volcano: { say: 'volcano', about: 'Ash in the air and lava below', ground: 'rock', skyDay: '#9a7a6a', skyDusk: '#e2602e', skyNight: '#1e0808', stars: false, day: 'cycle', weather: 'ash', looks: { outside: 'volcano', inside: 'forge', underground: 'lava-cave' } },
  underwater: { say: 'underwater', about: 'Blue water, light rippling on the sand', ground: 'sand', skyDay: '#3a8cc2', skyDusk: '#2c6c92', skyNight: '#06182a', stars: false, day: 'cycle', weather: 'clear', looks: { outside: 'underwater', inside: 'grotto', underground: 'grotto' } },
  city: { say: 'city', about: 'Streets, neon and rain at night', ground: 'pavement', time: 21, day: 'night', weather: 'rain', looks: { outside: 'neon-night', inside: 'cottage', underground: 'sewer' } },
  haunted: { say: 'haunted', about: 'Graves, storms and a castle', ground: 'grass', skyNight: '#080c1c', time: 22.5, day: 'night', weather: 'storm', looks: { outside: 'haunted', inside: 'haunted-castle', underground: 'crypt' } },
  space: { say: 'space', about: 'Stars all round, a station to be inside', ground: '', skyDay: '#05060c', skyDusk: '#05060c', skyNight: '#020308', time: 0, day: 'night', weather: 'clear', looks: { outside: 'space', inside: 'space-station', underground: 'space-station' } },
  alien: { say: 'alien', about: 'Strange colours and drifting spores', ground: 'grass', skyDay: '#c08cd8', skyDusk: '#e070a2', skyNight: '#140a24', day: 'cycle', weather: 'spores', looks: { outside: 'alien', inside: 'space-station', underground: 'cave' } },
  dream: { say: 'dream', about: 'Soft and pale, like a memory', ground: 'grass', skyDay: '#f0c8e8', skyDusk: '#f0a2c2', skyNight: '#2a1a3a', day: 'cycle', weather: 'clear', looks: { outside: 'dreamy', inside: 'cottage', underground: 'grotto' } },
  wasteland: { say: 'wasteland', about: 'Dust, ruins and a bunker', ground: 'dirt', skyDay: '#c8b898', skyDusk: '#d08452', skyNight: '#141010', day: 'cycle', weather: 'sand', looks: { outside: 'wasteland', inside: 'temple', underground: 'dungeon' } },
};

// what New world's Day and night can be: the hour held there, or null to go round
const WORLD_DAYS = {
  cycle: { say: 'goes round', hour: null },
  day: { say: 'always day', hour: 12 },
  dusk: { say: 'always dusk', hour: 18.6 },
  night: { say: 'always night', hour: 23 },
};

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
  if (map?.worldDraft) return map.worldDraft;
  const w = WORLDS[map?.world] ?? WORLD_DEFAULTS;
  // dev mode's weather (rain.js)
  return typeof Rain === 'undefined' ? w : Rain.over(w);
}

// the parts of a day, in order: the hour each starts, the hours it lasts, and its share of the day length
// (they add up to 1). night gets through its hours quicker, since it's hard to see in. a 20 minute day is
// 2 minutes of dawn, about 9 of daylight, 4 of evening (the sunset, then the light going) and 5 of night.
// the inventory's clock says which it is (DayClock in inventory.js)
const DAY_PARTS = [
  { name: 'Dawn', from: 5, hours: 2, share: 0.1 },
  { name: 'Morning', from: 7, hours: 5, share: 0.22 },
  { name: 'Afternoon', from: 12, hours: 5, share: 0.24 },
  { name: 'Evening', from: 17, hours: 4, share: 0.2 },
  { name: 'Night', from: 21, hours: 8, share: 0.24 },
];

// the part of the day (DAY_PARTS) an hour is in, and how far through the whole day that is, 0 at the
// start of dawn to 1
function dayPart(hour) {
  let left = (((hour - DAY_PARTS[0].from) % 24) + 24) % 24;
  let through = 0;
  for (const part of DAY_PARTS) {
    if (left < part.hours) return { ...part, through: through + (part.share * left) / part.hours };
    left -= part.hours;
    through += part.share;
  }
}

// the hour in world w now, from game seconds (Lighting.time, paused with the game), so every map in it
// agrees, and coming back to one it's gone on without you
function worldHour(w, seconds = Lighting.time) {
  if (!(w.dayLength > 0)) return w.time;
  let left = (((dayPart(w.time).through + seconds / (w.dayLength * 60)) % 1) + 1) % 1;
  for (const { from, hours, share } of DAY_PARTS) {
    if (left < share) return (from + (hours * left) / share) % 24;
    left -= share;
  }
  return DAY_PARTS[0].from; // the shares adding up to a hair under 1
}

// how much of world w's weather there is now, 0 to 1: all of it, unless it only falls at night (weatherNight)
function weatherShare(w, hour = null) {
  if (!w.weatherNight) return 1;
  hour ??= Lighting.devHour ?? worldHour(w);
  const fromNoon = Math.abs((((hour % 24) + 24) % 24) - 12);
  return Math.max(0, Math.min(1, (fromNoon - 5.2) / 1.6));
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
  const star = (i, j) => i >= 0 && j >= 0 && lightHash(i * 31 + j * 7, seed) >= 0.965; // lightkinds.js
  for (let j = 0; j < from - 1; j++) {
    for (let i = 0; i < w; i++) {
      if (!star(i, j) || star(i - 1, j) || star(i, j - 1) || star(i - 1, j - 1) || star(i + 1, j - 1)) continue;
      const dim = 0.55 + 0.45 * lightNoise(t * 0.6 + i + j * 3, seed + 5);
      ctx.fillStyle = rgbText(mix(sky.top, [1, 1, 0.92], sky.night * dim * (1 - j / from)));
      ctx.fillRect(i, j, 1, 1);
    }
  }
}

// base, or base-2, base-3... whichever isn't a name in taken yet
function uniqueName(base, taken) {
  let name = base;
  for (let i = 2; taken[name]; i++) name = `${base}-${i}`;
  return name;
}

// Map > New world… (and New world… in the atmosphere box): a few questions, then a world made from
// them, the map put in it, and done() run (the atmosphere box opening on it). back() runs if it's
// cancelled instead, or null. the world gets its own copy of its kind's look for each place it has,
// to change without changing the kind's, and uses the kind's own for any it hasn't (yet)
const WorldMaker = {
  open(done, back = null) {
    const map = worldMap; // sketch.js
    const kindPicker = new Picker({ w: 180, choices: Object.keys(WORLD_KINDS), value: 'meadow', label: (k) => WORLD_KINDS[k].say, art: drawWorldKind });
    const nameField = new TextField({ w: 180, value: '' });
    const dayPicker = new Picker({ w: 180, choices: Object.keys(WORLD_DAYS), value: 'cycle', label: (d) => WORLD_DAYS[d].say });
    const lengthSlider = rowSlider({ min: 1, max: 60, step: 0.5, unit: 'min' }, 20, 20); // formbox.js
    const has = {
      outside: new Checkbox({ w: 180, value: true, label: 'open air' }),
      inside: new Checkbox({ w: 180, value: true, label: 'rooms and houses' }),
      underground: new Checkbox({ w: 180, value: placeOf(map) === 'underground', label: 'caves and tunnels' }),
    };
    const weatherPicker = new Picker({ w: 180, choices: Object.keys(WEATHER_KINDS), value: 'clear', label: (k) => WEATHER_KINDS[k].say });
    const wide = FORM_BOX.width - 32;
    let kind = '';
    const places = () => Object.keys(PLACES).filter((p) => has[p].value);

    // the world the answers make
    const build = () => {
      const k = WORLD_KINDS[kindPicker.value];
      const day = WORLD_DAYS[dayPicker.value];
      const sky = Object.fromEntries(['skyDay', 'skyDusk', 'skyNight', 'stars', 'sunFrom'].filter((key) => key in k).map((key) => [key, k[key]]));
      const w = withWeather({ ...WORLD_DEFAULTS, ...sky, ground: k.ground ?? WORLD_DEFAULTS.ground, kind: kindPicker.value, ...k.looks }, has.outside.value ? weatherPicker.value : 'clear');
      w.time = day.hour ?? k.time ?? 9;
      w.dayLength = day.hour === null ? lengthSlider.value : 0;
      return w;
    };
    let world = build();

    FormBox.open({
      title: 'New world',
      memory: 'new world',
      hint: 'It gets its own copy of its kind\'s looks, to change on the Atmosphere box',
      confirmLabel: 'Make world',
      rows: [
        { label: 'Kind', field: kindPicker, tip: 'What kind of world: its sky, ground, weather and looks start from this. All of it can be changed after' },
        { field: new FormNote({ w: wide, words: () => WORLD_KINDS[kindPicker.value].about }), wide: true },
        { label: 'Name', field: nameField, tip: 'What maps call it. Left empty it\'s named after its kind' },
        { label: 'Day, night', field: dayPicker, tip: 'Goes round: the sun rises and sets, every map in it sharing the clock. Or held at one time for good' },
        { label: 'Day length', field: lengthSlider, shown: () => dayPicker.value === 'cycle', tip: 'Minutes for a whole day and night' },
        { field: new FormHeading({ w: wide, label: 'It has' }), wide: true },
        { label: 'Outside', field: has.outside, tip: PLACES.outside.about },
        { label: 'Inside', field: has.inside, tip: PLACES.inside.about },
        { label: 'Underground', field: has.underground, tip: PLACES.underground.about },
        { label: 'Weather', field: weatherPicker, shown: () => has.outside.value, tip: 'What falls outside. Inside it\'s heard muffled, with lightning through the windows' },
      ],
      side: (x, y, w, h) => atmospherePreviewSide(x, y, w, h, {
        look: () => ATMOSPHERES[world[this.previewPlace(places())]] ?? ATMOSPHERE_DEFAULTS, // atmosphere.js
        world: () => world,
        place: () => this.previewPlace(places()),
      }),
      sideWidth: ATMOSPHERE_PREVIEW.sideWidth,
      // a new kind starts its day and weather on the kind's
      onUpdate: () => {
        if (kindPicker.value !== kind) {
          kind = kindPicker.value;
          const k = WORLD_KINDS[kind];
          dayPicker.setChoices(dayPicker.choices, k.day);
          weatherPicker.setChoices(weatherPicker.choices, k.weather);
        }
        world = build();
      },
      canConfirm: () => places().length > 0,
      onCancel: () => back?.(),
      onConfirm: () => {
        const name = uniqueName(cleanMapName(nameField.value) || kindPicker.value, WORLDS); // mapfile.js
        for (const place of places()) {
          const look = uniqueName(`${name}-${place}`, ATMOSPHERES);
          ATMOSPHERES[look] = { ...ATMOSPHERE_DEFAULTS, ...ATMOSPHERES[world[place]], name: look };
          world[place] = look;
        }
        WORLDS[name] = { ...world, name };
        map.world = name;
        map.atmosphere = '';
        if (!places().includes(placeOf(map))) map.place = places()[0];
        done?.();
      },
    });
  },

  // the place the preview shows: the map's if the world has it, else the first it has
  previewPlace(places) {
    const own = placeOf(worldMap);
    return places.includes(own) ? own : places[0] ?? 'outside';
  },
};

// a kind of world's little picture in the picker: its sky by day over its ground
function drawWorldKind(name, x, y, size) {
  const k = WORLD_KINDS[name];
  if (!k) return;
  noStroke();
  fill(k.skyDay ?? WORLD_DEFAULTS.skyDay);
  rect(x, y, size, size);
  const ground = TILE_TYPES[k.ground ?? WORLD_DEFAULTS.ground];
  if (ground) {
    fill(ground.colour);
    rect(x, y + size * 0.6, size, size * 0.4);
  }
}
