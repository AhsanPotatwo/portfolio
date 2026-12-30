// the box Map > Colour grading… opens: a map's colour grade (grading.js), changed with sliders while the
// map itself shows it. it changes a copy (map.gradeDraft), so Cancel leaves everything alone. Save puts it
// in MAP_GRADES under its name and gives it to the map, and a new name makes a copy. maps with the same
// grade share it. like particles there's no rename or delete, since maps name them. do it by hand.

// the sliders: [tab, label, tip, min, max, get(grade), set(grade, value), unit]. they show whole numbers, and only
// one that's moved is set, so a grade's exact numbers are kept
const GRADE_SLIDERS = [
  ['Grade', 'Amount', 'How much of all this there is', 0, 100, (g) => g.amount * 100, (g, v) => { g.amount = v / 100; }, '%'],
  ['Grade', 'At sunset', 'How much is left at sunrise and sunset, which have colours of their own. Only outside', 0, 100, (g) => g.dusk * 100, (g, v) => { g.dusk = v / 100; }, '%'],
  ['Grade', 'At night', "How much is left at night. Only outside", 0, 100, (g) => g.night * 100, (g, v) => { g.night = v / 100; }, '%'],
  ['Light', 'Brightness', 'Lifts or lowers everything in between. Black and white stay put', -100, 100, (g) => g.lift * 500, (g, v) => { g.lift = v / 500; }],
  ['Light', 'Contrast', 'Pulls light and dark further apart, or closer together', -100, 100, (g) => g.contrast * 200, (g, v) => { g.contrast = v / 200; }],
  ['Light', 'Warmth', 'Warmer to the right, cooler to the left', -100, 100, (g) => g.warmth * 100, (g, v) => { g.warmth = v / 100; }],
  ['Light', 'Colour', 'How strong every colour is. 0 is black and white, 100 is as painted', 0, 200, (g) => g.strength * 100, (g, v) => { g.strength = v / 100; }, '%'],
  ['Light', 'Shade tint', 'How much of the shade colour goes into the dark parts', 0, 100, (g) => g.shade[1] * 100, (g, v) => { g.shade = [g.shade[0], v / 100]; }, '%'],
  ['Light', 'Light tint', 'How much of the light colour goes into the bright parts', 0, 100, (g) => g.light[1] * 100, (g, v) => { g.light = [g.light[0], v / 100]; }, '%'],
  // each colour on its own, a tab for each thing you can do to them
  ...[
    ['Hue', 'Moves the {} round the colour wheel, a few degrees at a time', -40, 40, 1, '°'],
    ['Strength', 'How strong the {} are. 0 is grey, 100 is as painted', 0, 200, 100, '%'],
    ['Lightness', 'Makes the {} lighter or darker', -100, 100, 100, ''],
  ].flatMap(([tab, tip, min, max, times, unit], i) => Object.keys(GRADE_COLOURS).map((name) => [
    tab, name[0].toUpperCase() + name.slice(1), tip.replace('{}', name), min, max,
    (g) => (g.colours[name] ?? [0, 1, 0])[i] * times,
    (g, v) => { g.colours = { ...g.colours, [name]: (g.colours[name] ?? [0, 1, 0]).with(i, v / times) }; },
    unit,
  ])),
];

// the times it can be looked at (Lighting.devHour), null for the map's own
const GRADE_HOURS = { now: null, midday: 12, sunset: 17.25, night: 0 };

const GradeEditor = {
  // keep is the box's state when another grade's picked, which opens it again: { grade, hour, hourWas }
  open(map, keep = {}) {
    const grade = keep.grade ?? map.grade;
    const hourWas = 'hourWas' in keep ? keep.hourWas : Lighting.devHour;
    const start = MAP_GRADES[grade] ?? { ...GRADE_DEFAULTS };
    let draft = start;
    const change = (set) => {
      draft = { ...draft, cube: GRADE_ROUGH };
      set(draft);
    };
    const picker = gradePicker(grade);
    const name = new TextField({ w: 180, value: grade });
    const hour = new Picker({ w: 180, choices: Object.keys(GRADE_HOURS), value: keep.hour ?? 'now', label: (h) => h });
    const without = new Checkbox({ w: 180, label: 'show the map without it' });
    let exporting = false;

    const tabs = ['Grade', 'Light', 'Hue', 'Strength', 'Lightness'].map((label) => ({ label, rows: [] }));
    const rowsOf = (label) => tabs.find((tab) => tab.label === label).rows;
    for (const [tab, label, tip, min, max, get, set, unit] of GRADE_SLIDERS) {
      const field = new Slider({ w: 180, labelWidth: 0, min, max, step: 1, value: get(start), unit, format: (v) => `${Math.round(v)}${unit ?? ''}`, showNormal: true, onChange: (v) => change((g) => set(g, v)) });
      rowsOf(tab).push({ label, field, tip });
    }
    const colours = ['shade', 'light'].map((key) => {
      const field = new ColourField({ w: 180, value: start[key][0] });
      const row = { label: key === 'shade' ? 'Shade' : 'Light', field, tip: `The colour that goes into the ${key === 'shade' ? 'dark' : 'bright'} parts. It needs some tint under it to show` };
      rowsOf('Light').splice(rowsOf('Light').findIndex(({ label }) => label === `${row.label} tint`), 0, row);
      return [key, field];
    });

    const typed = () => cleanMapName(name.value); // mapfile.js
    // the other maps that change with it, or what else saving does
    const note = () => {
      if (!Grading.shows()) return Atmosphere.hidden() ? "Hidden now: turn on View > Atmosphere to see it" : "Can't be seen now: without a graphics card, only on Low and Lowest graphics";
      if (typed() !== grade && MAP_GRADES[typed()]) return `Saving replaces the ${typed()} there is`;
      const others = Object.keys(MAPS).filter((other) => other !== map.name && getMap(other).grade === typed()); // maps.js
      return !typed() ? 'Change something, or name it, to make a new one' : others.length > 0 ? `Also on: ${others.join(', ')}` : 'Only this map uses it';
    };
    rowsOf('Grade').unshift(
      { label: 'Grade', field: picker, tip: 'The one this map uses. Pick another to start from it' },
      { label: 'Save as', field: name, tip: 'A new name makes a copy, so maps with the old one stay as they are' },
      { field: new FormNote({ w: FORM_BOX.width - 32, words: note }), wide: true },
    );
    rowsOf('Grade').push(
      { label: 'Look at', field: hour, tip: 'See it at another time of day while this is open. Only outside' },
      { label: 'Compare', field: without, tip: 'Tick it to see the map with no grade' },
      { label: '', field: new Button({ w: 180, label: 'Save and export', style: 'editor', onClick: () => { exporting = true; FormBox.confirm(); } }), tip: 'Saves, then downloads its file for grades/. Export the map too if you gave it another grade' },
    );

    const close = () => {
      delete map.gradeDraft;
      Lighting.devHour = hourWas;
    };
    FormBox.open({
      title: `Colour grading: ${map.name}`,
      hint: 'Right click a slider to put it back',
      confirmLabel: 'Save',
      tabs,
      aside: true,
      onUpdate: () => {
        if (picker.value !== grade) {
          FormBox.close();
          this.open(map, { grade: picker.value, hour: hour.value, hourWas });
          return;
        }
        for (const [key, field] of colours) {
          if (HEX_COLOUR.test(field.value) && field.value !== draft[key][0]) change((g) => { g[key] = [field.value, g[key][1]]; }); // textfield.js
        }
        // the proper one once it's let go of
        if (draft.cube && !Input.buttonsHeld.has('left')) draft = { ...draft, cube: undefined };
        map.gradeDraft = without.value ? '' : draft;
        Lighting.devHour = GRADE_HOURS[hour.value] ?? hourWas;
      },
      canConfirm: () => colours.every(([, field]) => HEX_COLOUR.test(field.value)),
      onCancel: close,
      onConfirm: () => {
        close();
        const changed = JSON.stringify(gradeSettings(draft)) !== JSON.stringify(gradeSettings(start));
        let saved = typed();
        // changed with no name to save it under: it gets a new one, rather than the changes being lost
        if (!saved && changed) {
          const base = cleanMapName(map.name) || 'new';
          saved = base;
          for (let i = 2; MAP_GRADES[saved]; i++) saved = `${base}-${i}`;
        }
        if (saved && (changed || saved !== grade)) MAP_GRADES[saved] = { ...draft, name: saved, cube: undefined };
        map.grade = saved;
        if (exporting) DataFiles.export(['grade']);
      },
    });
  },
};
