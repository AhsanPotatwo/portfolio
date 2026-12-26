// the object box (ObjectEditor): an object's picture, glow picture, size, shadow and its lights, with
// a lit preview (LightPreview, lighteditor.js)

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
    const folderField = new TextField({ w: 180, value: draft.folder ?? '', maxLength: 40, allowed: FOLDER_LETTERS }); // palette.js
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
    const overheadField = new Checkbox({ w: 180, value: draft.overhead, label: 'over everyone' });
    const shootOverField = new Checkbox({ w: 180, value: draft.shootOver, label: 'arrows fly over it' });
    const hitWidthField = new Slider({ w: 180, labelWidth: 0, label: '', min: 0, max: 192, step: 2, unit: 'px', value: draft.hitbox?.[0] ?? 0, normal: 0 });
    const hitDepthField = new Slider({ w: 180, labelWidth: 0, label: '', min: 0, max: 192, step: 2, unit: 'px', value: draft.hitbox?.[1] ?? 0, normal: 0 });
    const damageField = new NumberField({ w: 90, value: draft.damagePerStep, max: 9999 }); // textfield.js
    const fuelField = new NumberField({ w: 90, value: draft.fuel, max: 120 });
    const stopsFromField = new NumberField({ w: 60, value: draft.stopsCars?.[0] ?? 0, min: 0, max: 99 });
    const stopsToField = new NumberField({ w: 60, value: draft.stopsCars?.[1] ?? 0, min: 0, max: 99 });
    let exporting = false;
    const objectRows = [
      { label: 'Save as', field: nameField, tip: 'Its name. Saving under a new name makes a new object and leaves this one' },
      { label: 'Folder', field: folderField, tip: 'Where it is on the Objects tab. A / puts it in a folder inside another, like Market/Stalls. Empty is Unsorted' },
      { label: 'Picture', field: pictureButton('image', 'picture'), tip: 'A png from your computer. Its bottom middle sits on the middle of its base, so a building can be taller than its tiles' },
      { label: 'Glow', field: pictureButton('glowImage', 'glow'), tip: 'The same size as its picture, with only the parts that light up (lit windows, neon) and the rest see-through. They stay bright at night' },
      { label: 'Art px', field: scaleField, tip: 'How many game px each pixel of its pictures is. 2 for art drawn at 16 px a tile, 1 for 32' },
      { label: 'Width', field: widthField, tip: 'How many tiles its base covers across' },
      { label: 'Depth', field: heightField, tip: 'How many tiles its base covers going back. A house\'s roof is part of its picture above that' },
      { label: 'Standing', field: standingField, tip: 'Stands up off the floor, so characters behind it are hidden by it. Untick for rugs and puddles' },
      { label: '', field: new Button({ w: 180, label: 'Save and export', style: 'editor', onClick: () => { exporting = true; FormBox.confirm(); } }), tip: 'Saves, then downloads its file and any pictures you chose, for objects/' },
    ];

    // the Blocking tab: what it stops
    const blockingRows = [
      { label: 'Solid', field: solidField, tip: 'Blocks the player' },
      { label: 'Overhead', field: overheadField, tip: 'For a standing thing up over people\'s heads, like a chandelier: it is drawn over them wherever they stand' },
      { label: 'Low', field: shootOverField, tip: 'For a low solid thing: arrows and shots go over it instead of stopping at it, through its fire if it burns one' },
      { label: 'Post width', field: hitWidthField, tip: 'For a solid post (a lamp post): how wide the foot is that you bump into, px, in the middle of its base, so you brush past it instead of its whole tile. 0 blocks its whole base' },
      { label: 'Post depth', field: hitDepthField, tip: 'How deep that foot is, px, back from the front of its base' },
      { label: 'Damage', field: damageField, after: 'per step', tip: 'Hurts whoever steps onto a tile it covers, whatever the ground is, like spikes. It paints with the brush like a tile' },
      { label: 'Fuel', field: fuelField, after: 'seconds', tip: "For something dry that lies flat or grows, like wheat or a rug: fire spreads across the tiles it covers, whatever the ground is, for this long. 0 doesn't burn" },
      { label: 'Cars stop', field: stopsFromField, after: 'from frame', tip: 'For a traffic light: while its picture is on these frames (counting from 1), cars going past stop before the crossing tile next to it. 0 for never' },
      { label: '', field: stopsToField, after: 'to frame' },
    ];

    // the Shadow tab
    const shadows = { normal: 'normal (picture if standing)', sprite: 'its picture, slanted', box: 'a block (buildings)', none: 'none' };
    if (Array.isArray(draft.shadow)) shadows.boxes = 'its list of blocks (file)';
    const shadowNow = Array.isArray(draft.shadow) ? 'boxes' : draft.shadow ?? 'normal';
    const shadowField = new Picker({ w: 180, choices: Object.keys(shadows), value: shadowNow, label: (k) => shadows[k] });
    const shadowHeightField = new Slider({ w: 180, labelWidth: 0, label: '', min: 0, max: 480, step: 2, unit: 'px', value: draft.shadowHeight ?? 0, normal: 0 });
    const gableField = new Slider({ w: 180, labelWidth: 0, label: '', min: 0, max: 240, step: 2, unit: 'px', value: draft.gable ?? 0, normal: 0 });
    const shadowDepthField = new Slider({ w: 180, labelWidth: 0, label: '', min: 0, max: 128, step: 2, unit: 'px', value: draft.shadowDepth ?? 0, normal: 0 });
    const bases = { box: 'box', round: 'round, flat top', peak: 'round, with a peak' };
    const baseField = new Picker({ w: 180, choices: Object.keys(bases), value: draft.peak ? 'peak' : draft.round ? 'round' : 'box', label: (k) => bases[k] });
    // what townsfolk do with it (townsfolk.js, routines.js). lists are typed as rows of numbers and words
    const numbers = (row) => row.split(/[\s,]+/).filter(Boolean).map((bit) => (Number.isFinite(Number(bit)) ? Number(bit) : bit));
    const visitField = new TextArea({ w: 180, value: (draft.visit ?? []).map((spot) => spot.join(', ')), empty: '0, 20, up, browse' });
    const climbField = new TextArea({ w: 180, value: (draft.climb ?? []).map((area) => area.join(', ')), empty: '0, 1, 4, 2' });
    const visits = () => visitField.value.map(numbers);
    const climbs = () => climbField.value.map(numbers);
    const visitOk = ([x, y, faces = 'up', does = 'browse', seat = 0]) => [x, y, seat].every(Number.isFinite) && ['up', 'down', 'left', 'right'].includes(faces) && isDoing(does);
    const folkOk = () => visits().every(visitOk) && climbs().every((area) => area.length === 4 && area.every(Number.isFinite));
    const sellsField = new Picker({ w: 180, choices: ['', ...Object.keys(FOLK_TOOLS).sort()], value: draft.sells ?? '', label: (tool) => tool || 'nothing' });
    const doorField = new Checkbox({ w: 180, value: Boolean(draft.door), label: 'people can go in' });
    const lampField = new Checkbox({ w: 180, value: draft.lamp, label: 'lit by hand' });
    const roundField = new Checkbox({ w: 180, value: Boolean(draft.door?.round), label: 'round at the top' });
    const doorSlider = (key, min, max, normal) => new Slider({ w: 180, labelWidth: 0, label: '', min, max, unit: 'px', value: draft.door?.[key] ?? normal, normal });
    const doorFields = { x: doorSlider('x', -256, 256, 0), w: doorSlider('w', 4, 64, 16), h: doorSlider('h', 8, 96, 32), up: doorSlider('up', 0, 64, 0) };
    const hasDoor = () => doorField.value;
    const folkRows = [
      { label: 'Door', field: doorField, tip: 'Somewhere to live. Its lights are only on while somebody is in and up. Send them to it in their day (right click an npc)' },
      { label: 'Across', field: doorFields.x, shown: hasDoor, tip: "The door's middle, from the middle of its base. Below 0 is left" },
      { label: 'Door width', field: doorFields.w, shown: hasDoor, tip: 'Of the hole it opens, in the px of its picture' },
      { label: 'Door height', field: doorFields.h, shown: hasDoor, tip: 'In the px of its picture' },
      { label: 'Step up', field: doorFields.up, shown: hasDoor, tip: 'How far up off the ground it is, in the px of its picture' },
      { label: '', field: roundField, shown: hasDoor },
      { label: 'Shut', field: pictureButton('closedImage', 'shut'), tip: "A stall's picture while nobody keeps it, the same size as its picture" },
      { label: 'Sells', field: sellsField, tip: 'What people carry off from it' },
      { label: 'Lamp', field: lampField, tip: 'On a map where somebody lights the lamps in their day, it stays dark till they get to it. On any other it comes on by itself' },
      { label: 'Places', field: visitField, tall: 3, tip: 'Where people use it, a row each: px across and down from the middle of its front edge, which way they face, and what they do. "vend" is behind a stall' },
      { label: 'Walk on', field: climbField, tall: 2, tip: "Parts of a solid thing people can get up on, like a stage. A row each: tiles from its left, from its top, then how many across and down" },
    ];
    const shadowRows = [
      { label: 'Shadow', field: shadowField, tip: 'Its picture slanted along the ground for trees, posts and signs. A block for buildings, so light can\'t get through it and its front and roof are lit right' },
      { label: 'Block height', field: shadowHeightField, tip: 'How tall its front wall is, px, with roof above, lit by the sky. Its shadow is its picture\'s shape. 0 works it out from its picture' },
      { label: 'Gable', field: gableField, tip: 'For a block: how far its front rises to a point in the middle above its Block height, px, for a gable end facing you (a crypt, a chapel). The roof either side of the point is lit as roof. 0 for a flat top' },
      { label: 'Base depth', field: shadowDepthField, tip: 'For a picture slanted: how many px of its picture are its top seen from above, like the top of a boulder, a car or a table. Its shadow comes from all of it, and its top stays lit with the light behind. 0 for flat upright things: trees, posts, signs' },
      { label: 'Base shape', field: baseField, tip: 'For a Base depth. Box: crates, tables and stalls. Round: a flat top, like a barrel. Round, with a peak: narrows as it goes up, like a rock' },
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

    // the Plant tab, only for one that grows (PLANT_SETTINGS in plants.js)
    const plantFields = draft.plant && PLANT_SETTINGS.map((line) => [line, lightRowField(line, line.from(draft.plant))]); // lighteditor.js
    const plantRows = (plantFields ?? []).map(([{ label, tip }, field]) => ({ label, field, tip }));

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
    const coloursOk = () => (!fields.colour || HEX_COLOUR.test(fields.colour.value)) && // textfield.js
      (plantFields ?? []).every(([line, field]) => !line.colour || HEX_COLOUR.test(field.value));

    // copies the fields into the draft, and the draft into the object if it's changed
    let shown = null;
    const read = () => {
      draft.folder = cleanFolder(folderField.value);
      draft.width = widthField.value;
      draft.height = heightField.value;
      draft.standing = standingField.value;
      draft.solid = solidField.value;
      draft.overhead = overheadField.value;
      draft.shootOver = shootOverField.value;
      draft.damagePerStep = damageField.value;
      draft.fuel = fuelField.value;
      draft.hitbox = hitWidthField.value > 0 && hitDepthField.value > 0 ? [hitWidthField.value, hitDepthField.value] : null;
      if (folkOk()) {
        draft.visit = visitField.value.length ? visits() : null;
        draft.climb = climbField.value.length ? climbs() : null;
      }
      draft.sells = sellsField.value || null;
      draft.lamp = lampField.value;
      draft.door = doorField.value ? { ...Object.fromEntries(Object.entries(doorFields).map(([key, field]) => [key, field.value])), ...(roundField.value ? { round: true } : {}) } : null;
      draft.stopsCars = stopsFromField.value > 0 ? [stopsFromField.value, Math.max(stopsFromField.value, stopsToField.value)] : null;
      const scale = scaleField.value;
      for (const setting of OBJECT_PICTURES) {
        if (draft[setting] && (pictureObject(draft[setting]).scale ?? ART_SCALE) !== scale) draft[setting] = { ...pictureObject(draft[setting]), scale };
      }
      if (shadowField.value !== 'boxes') draft.shadow = shadowField.value === 'normal' ? null : shadowField.value;
      draft.shadowHeight = shadowHeightField.value > 0 ? shadowHeightField.value : null;
      draft.shadowDepth = shadowDepthField.value;
      draft.round = baseField.value === 'round';
      draft.peak = baseField.value === 'peak';
      draft.gable = gableField.value;
      draft.particles = particlesField.value;
      draft.particleRate = rateField.value / 100;
      draft.particleX = particleXField.value;
      draft.particleY = particleYField.value;
      if (plantFields && coloursOk()) for (const [line, field] of plantFields) line.into(draft.plant, field.value);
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
        ...(plantRows.length > 0 ? [{ label: 'Plant', rows: plantRows }] : []),
        { label: 'Object', rows: objectRows },
        { label: 'Blocking', rows: blockingRows },
        { label: 'Shadow', rows: shadowRows },
        { label: 'People', rows: folkRows },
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
      canConfirm: () => savedName() !== '' && coloursOk() && folkOk() && (savedName() === key || !OBJECT_TYPES[savedName()] || savedName() === name),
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
    for (const setting of OBJECT_PICTURES) {
      const path = draft[setting] && pictureObject(draft[setting]).image;
      if (this.pictures[path]) useChosenPicture(draft[setting], this.pictures[path].img, key);
    }
    defineObject(key, JSON.parse(JSON.stringify(objectToData({ ...OBJECT_DEFAULTS, ...draft }))));
    prepareArt({ [key]: OBJECT_TYPES[key] }, 'object'); // utils.js
    worldMap.updateSolidCells(); // sketch.js, tilemap.js
    Townsfolk.forget(); // its door and places might have moved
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
    const used = new Set(Object.values(OBJECT_TYPES).flatMap((type) => [...OBJECT_PICTURES, 'openImage', 'wetImage'].map((setting) => type[setting] && pictureObject(type[setting]).image)));
    const pictures = [];
    for (const [path, { file }] of Object.entries(this.pictures)) {
      if (!used.has(path)) continue;
      pictures.push({ name: file.name, data: file, folder: DATA_KINDS.object });
      delete this.pictures[path];
    }
    DataFiles.export(['object'], [...pictures, ...glassToExport()]);
  },
};

// the picture settings its box can change
const OBJECT_PICTURES = ['image', 'glowImage', 'closedImage'];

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
