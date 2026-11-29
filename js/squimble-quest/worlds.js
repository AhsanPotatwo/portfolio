// worlds: maps that share a time of day and what's outside. a map names its world ("world" in its
// file, Map > World… in the editor), and every map in it goes by one clock, so it's the same hour in a
// village and in the lodge on it, and the lodge's windows show the village's sky at that hour. each
// world is a file in assets/squimble-quest/worlds/ with the settings in WORLD_SETTINGS that differ,
// like atmospheres. a map with no world (or one that isn't loaded) goes by WORLD_DEFAULTS: midday,
// held there.
//   Clock    the hour it starts at, how long a day takes, where the sun is at midday. lighting.js
//            lights every map in it by this
//   Sky      its colour by day, at dusk and dawn and at night, and stars, as windows show it
//   Outside  the tile windows look out on below the horizon (its colour), or none, just sky
// a window (a light with Window ticked, lighting.js) shows the outside or its own glass picture, and
// how much ground it sees (its View settings). paintView() paints what it sees.
//
// adding a setting: a line in WORLD_SETTINGS (its row in the World box), then read it with worldOf().
// taking it out: this file and its <script> tag, `world:` in DATA_KINDS (datafiles.js), the "world"
// lines in mapfile.js, tilemap.js and edithistory.js, `world` in EDITOR_COMMANDS and EDITOR_MENUS
// (editormenu.js), worlds/, and lighting.js's worldOf() and paintView() calls

// every setting's row in the World box, like ATMOSPHERE_SETTINGS (atmosphere.js explains the parts)
const WORLD_SETTINGS = [
  { tab: 'Clock', key: 'time', label: 'Time', normal: 12, min: 0, max: 24, step: 0.25, unit: 'h', tip: 'The hour it starts at: where the sun or moon is and the colour of the sky. 12 is midday, 0 midnight' },
  { tab: 'Clock', key: 'dayLength', label: 'Day length', normal: 0, min: 0, max: 60, step: 0.5, unit: 'min', tip: 'Minutes for a whole day and night to go round, starting at Time. Every map in the world shares it. 0 holds it at Time' },
  { tab: 'Clock', key: 'sunFrom', label: 'Sun from', normal: 270, min: 0, max: 355, step: 5, unit: '°', tip: 'Where the sun is at midday. 270 is the top of the screen, so shadows fall down it and it shines in through windows in the top wall. It rises a quarter turn one way and sets a quarter turn the other' },
  { tab: 'Sky', key: 'skyDay', label: 'Day', normal: '#6fa8e8', colour: true, tip: 'The sky high up in the day, as windows show it. It\'s paler down at the horizon' },
  { tab: 'Sky', key: 'skyDusk', label: 'Dusk', normal: '#e8875c', colour: true, tip: 'The sky as the sun rises and sets' },
  { tab: 'Sky', key: 'skyNight', label: 'Night', normal: '#0c1430', colour: true, tip: 'The sky at night' },
  { tab: 'Sky', key: 'stars', label: 'Stars', normal: true, tick: 'out at night', tip: 'Stars in windows at night' },
  { tab: 'Outside', key: 'ground', label: 'Ground', normal: 'grass', choices: () => ['', ...Object.keys(TILE_TYPES)], say: (name) => (!name ? 'none, just sky' : TILE_TYPES[name] ? name : `${name} (missing)`), tip: 'What windows see below the horizon, in that tile\'s colour, lit by the time of day. Each window can see a different tile, or none (its View tab)' },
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

// the world map is in: the World box's draft while it's open on it, its own, or the defaults
function worldOf(map) {
  if (WorldEditor.draft && WorldEditor.map === map) return WorldEditor.draft;
  return WORLDS[map?.world] ?? WORLD_DEFAULTS;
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

// Map > World…: which world this map is in, and that world's settings, changing every map in it as
// you drag (worldOf() reads the draft). Save keeps it, Save as a new name makes a new world, Save and
// export downloads it for worlds/. the side shows a window looking out at the hour you're on
const WorldEditor = {
  // while the box is open: the map it's for, and the settings it shows there
  map: null,
  draft: null,

  open(name = worldMap.world) {
    const map = worldMap; // sketch.js
    const draft = { ...WORLD_DEFAULTS, ...WORLDS[name] };
    delete draft.name;
    this.map = map;
    this.draft = draft;
    const usePicker = new Picker({ w: 180, choices: [...new Set(['', ...Object.keys(WORLDS), name])], value: name, label: (n) => (!n ? 'none (midday)' : WORLDS[n] ? n : `${n} (missing)`) });
    const nameField = new TextField({ w: 180, value: name });
    let exporting = false;
    const fields = {};
    const tabs = [{
      label: 'Main',
      rows: [
        { label: 'World', field: usePicker, tip: 'Which world this map is in. Every map in a world shares its clock and what its windows see. Picking another starts on that one' },
        { label: 'Save as', field: nameField, tip: 'Saving under a new name makes a new world. Left empty this map\'s in no world, unless you\'ve changed something: then it gets one named after the map' },
      ],
    }];
    for (const line of WORLD_SETTINGS) {
      fields[line.key] = atmosphereRowField(line, draft[line.key]); // atmosphere.js
      let tab = tabs.find(({ label }) => label === line.tab);
      if (!tab) tabs.push(tab = { label: line.tab, rows: [] });
      tab.rows.push({ label: line.label, field: fields[line.key], tip: line.tip });
    }
    tabs[0].rows.push({
      label: '',
      field: new Button({ w: 180, label: 'Save and export', style: 'editor', onClick: () => { exporting = true; FormBox.confirm(); } }),
      tip: 'Saves, then downloads new or changed worlds for worlds/. Save the map too (Ctrl + S), so it remembers which world it\'s in',
    });
    const coloursOk = () => WORLD_SETTINGS.every((line) => !line.colour || HEX_COLOUR.test(fields[line.key].value)); // textfield.js
    const close = () => {
      this.map = null;
      this.draft = null;
    };
    FormBox.open({
      title: `World of ${map.name}`,
      hint: 'Every map in the world changes as you drag. Time shows in the window',
      confirmLabel: 'Save',
      tabs,
      side: (x, y, w, h) => [new WorldPreview({ x, y, w, h, world: draft })],
      onUpdate: () => {
        if (usePicker.value !== name) {
          close();
          FormBox.close();
          this.open(usePicker.value);
          return;
        }
        for (const line of WORLD_SETTINGS) {
          const value = fields[line.key].value;
          if (!line.colour || HEX_COLOUR.test(value)) draft[line.key] = value;
        }
      },
      canConfirm: coloursOk,
      onCancel: close,
      onConfirm: () => {
        close();
        let saved = cleanMapName(nameField.value); // mapfile.js
        if (!saved && WORLD_SETTINGS.some(({ key }) => draft[key] !== WORLD_DEFAULTS[key])) {
          const base = cleanMapName(map.name) || 'world';
          saved = base;
          for (let i = 2; WORLDS[saved]; i++) saved = `${base}-${i}`;
        }
        if (saved) WORLDS[saved] = { ...draft, name: saved };
        map.world = saved;
        if (exporting) DataFiles.export(['world']);
      },
    });
  },
};

// the World box's side: a window with four panes looking out at the world at its Time, so dragging
// Time goes through the day
class WorldPreview extends UIElement {
  constructor(options) {
    super(options);
    this.world = options.world;
    this.canvas = document.createElement('canvas');
  }

  draw() {
    const { x, y, w, h } = this;
    noStroke();
    fill('#3b2a1e');
    rect(x, y, w, h);
    // the view at a light px per 6 screen px, for its pixel art look
    const px = 6;
    const vw = Math.floor((w - 40) / px);
    const vh = Math.floor((h - 40) / px);
    if (vw < 2 || vh < 2) return;
    this.canvas.width = vw;
    this.canvas.height = vh;
    const ctx = this.canvas.getContext('2d');
    const hour = this.world.time;
    const out = skyAt({ lightSun: 100, lightSunFrom: this.world.sunFrom }, hour); // lighting.js
    const light = out.sky.map((c, i) => c + (out.sun?.[i] ?? 0));
    paintView(ctx, vw, vh, this.world, hour, { horizon: 30, ground: this.world.ground, light, seed: 3, t: millis() / 1000 });
    drawingContext.imageSmoothingEnabled = false;
    drawingContext.drawImage(this.canvas, x + 20, y + 20, vw * px, vh * px);
    // the frame across the middle each way
    fill('#3b2a1e');
    rect(x + 20 + Math.floor(vw / 2) * px, y + 20, px, vh * px);
    rect(x + 20, y + 20 + Math.floor(vh / 2) * px, vw * px, px);
  }
}
