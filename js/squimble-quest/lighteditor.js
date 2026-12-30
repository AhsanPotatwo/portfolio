// the editor's side of lighting: the Lights boxes (LightEditor), the little lit world they preview in
// (LightPreview), light markers on the map, Help > Lights and buildings and View > Tile heights

// ---------- the Lights boxes ----------

// every light setting's row in the Lights boxes, like ATMOSPHERE_SETTINGS (atmosphere.js explains the
// parts). options is a picker of a fixed list. placed ones are only for one light on the map
const LIGHT_SETTINGS = [
  { tab: 'Light', key: 'colour', label: 'Colour', colour: true, tip: 'Its colour. Lights add up like real ones: red and blue make purple, red, green and blue make white' },
  { tab: 'Light', key: 'strength', label: 'Brightness', min: 0, max: 3, step: 0.05, tip: 'How bright its middle is. Above 1 its middle gets bigger and whiter' },
  { tab: 'Light', key: 'radius', label: 'Reach', min: 16, max: 600, step: 2, unit: 'px', tip: 'How far along the ground it reaches' },
  { tab: 'Light', key: 'shadows', label: 'Shadows', tick: 'casts shadows', tip: 'Walls, buildings and anything standing block it. Untick for small glows that would cost too much' },
  { tab: 'Light', key: 'night', label: 'Night', tick: 'only on in the dark', tip: 'Fades in at dusk and out at dawn, like street lamps and windows' },
  { tab: 'Light', key: 'nightOutside', label: 'From the street', tick: 'only when it\'s dark outside', tip: 'For light that comes into a room from outside, like a neon sign through the blinds. Night is always on in a room' },
  { tab: 'Shape', key: 'length', label: 'Length', min: 0, max: 480, step: 2, unit: 'px', tip: 'Makes it a bar of light this long: a neon tube, a strip light, a row of windows. 0 is a point' },
  { tab: 'Shape', key: 'angle', label: 'Lies at', min: 0, max: 175, step: 5, unit: '°', tip: 'Which way a bar lies. 0 is across, 90 up and down' },
  { tab: 'Shape', key: 'cone', label: 'Beam width', min: 5, max: 360, step: 5, unit: '°', tip: 'How wide a beam it is. 360 shines all round. A bar\'s beam is as wide as the bar where it starts' },
  { tab: 'Shape', key: 'aim', label: 'Points', min: 0, max: 355, step: 5, unit: '°', tip: 'Which way a beam points. 0 is right, 90 down, 180 left, 270 up. Held ones point where their holder aims' },
  { tab: 'Shape', key: 'spin', label: 'Spin', min: -360, max: 360, step: 5, unit: '°/s', tip: 'Turns its beam round, like a lighthouse or a police light' },
  { tab: 'Place', key: 'x', label: 'Across', min: -160, max: 160, unit: 'px', placed: true, tip: 'Moves it right, or left below 0, from where it would be. A tile is 32 px' },
  { tab: 'Place', key: 'y', label: 'Down', min: -160, max: 160, unit: 'px', placed: true, tip: 'Moves it down the screen, or up below 0, along the ground. How high it hangs is Height' },
  { tab: 'Place', key: 'height', label: 'Height', min: 0, max: 200, unit: 'px', tip: 'How high it hangs. Shadows are shorter under a high light, and long and stretched from a low one' },
  { tab: 'Flicker', key: 'flicker', label: 'Flicker', options: { none: 'steady', fire: 'fire', candle: 'candle', neon: 'neon stutter', failing: 'failing lamp', panels: 'dance floor', sunrise: 'sunrise in space', planetshine: 'light off the planet' }, tip: 'Fire is restless, candles slow, neon stutters now and then, a failing lamp goes out for a while, dance floor panels switch on the beat' },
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
  { tab: 'Spot', key: 'shaft', label: 'Beam shows', min: 0, max: 1, step: 0.05, tip: 'How much a spotlight\'s or window\'s beam shows in the air, like a hazy or dusty room. 0 for none' },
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

// what's picked under the preview, kept between boxes. scene is null till one's picked, which is night, or day
// for something with no light of its own (lightScene()). person is where they stand, or null for nobody
const LightPreviewState = { scene: null, lightOnly: false, person: { ...LIGHT_PREVIEW.person } };

function lightScene(what) {
  const thing = what.object?.();
  return LightPreviewState.scene ?? (thing && !what.light && !thing.light && !OBJECT_TYPES[thing.type]?.light ? 'day' : 'night');
}

// a box's side column (FormBox's side, with sideWidth LIGHT_PREVIEW.sideWidth): the preview, then
// its scene and two ticks under it. what is LightPreview's options
function lightPreviewSide(what) {
  return (x, y, w, h) => {
    const rows = 2 * 28;
    const preview = new LightPreview({ x, y, w, h: h - rows, ...what });
    const scene = new Picker({
      x, y: y + h - rows + 4, w, h: 24,
      choices: Object.keys(LIGHT_PREVIEW.scenes),
      value: lightScene(what),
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

// a picture for a preview to draw its little world into, with the art's px kept square like the game's
function previewGraphics(w, h) {
  const g = lightGraphics(w, h); // lighting.js
  g.noSmooth();
  return g;
}

// a camera (camera.js) for drawing a little world into a picture w x h px
class PreviewCamera {
  // moved up to half a px, so the art lands on whole ones and isn't smeared over two
  constructor(x, y, zoom, w, h) {
    const whole = (at, size) => (size / 2 - Math.round(size / 2 - at * zoom)) / zoom;
    Object.assign(this, { x: whole(x, w), y: whole(y, h), zoom, w, h });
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
      drawCrisp(this.g.elt, 0, 0, this.g.width, this.g.height, x, y, w, h); // palette.js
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
    const scene = P.scenes[lightScene(this)];
    const a = { ...ATMOSPHERE_DEFAULTS, lightSun: scene.sun, lightAmbient: '#000000' }; // atmosphere.js

    if (this.g?.width !== w || this.g?.height !== h) {
      this.g?.remove();
      this.g = previewGraphics(w, h);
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
    { text: 'A spotlight is a light with a Pool, hung up at Height and pointed (Points, Throw) where its pool lands. Its glass picture is what it throws: leaves, a mirror ball\'s specks. Follow swings it onto the player. Beam shows and Dust show its beam in hazy air, for windows too.' },
    { heading: 'The preview' },
    { text: 'The preview is a little world drawn and lit like the map. Pick night, dusk, day or a cave with no sky, tick Just the light to see the light and shadows on their own, and drag in it to move the person standing there and watch their shadow go round.' },
    { heading: 'Putting it in the game' },
    { text: 'Save keeps it until the page reloads. Save and export downloads the files: put the object\'s .json and its pictures in assets/squimble-quest/objects/ and add its name to objects/index.json (the message says which). New lights go in lights/ the same way, from the Lights tab\'s Export. The pictures are found by their file name, so keep it.' },
  ];
  UI.add(new GuideWindow({ title: 'Lights and buildings', w: 440, h: 480, group: 'editor', blocks }));
}
