// the weapon editor: the Weapon, Hit, Feel and Sound tabs for changing any weapon (weapons.js), with a preview
// down the side that keeps doing the whole combo on a dummy, so you can see and feel the reach,
// knockback, hit stop and screen shake as you drag. the map editor's Weapons tab opens it: Edit or right
// click an item (Editor.editItem() puts these tabs after its Item tab), or click one of the enemies' own
// weapons at the end of the tab, which have a badge since only enemies use them (they aren't items, so
// they can't be dropped or given). Export on that tab downloads the changed item and enemy files.
//
// every hit of a combo has its own numbers: the Hit picker at the top of the Hit and Feel tabs picks
// which, and the Combo picker on the Weapon tab adds hits (a new one copies the last) or takes them
// away. Save writes the first hit as the weapon's own settings and every hit's differences from it as
// its combo, the same as a file written by hand. it changes a copy, so Cancel leaves the weapon alone.
//
// the tabs: Weapon (attack, combo, then WEAPON_WIDE_SETTINGS without a tab: combo time, the bow's
// charge settings, carry speed, then colour), Hit and Feel (the HIT_SETTINGS, for the hit picked at the
// top), Sound (the WEAPON_SOUNDS pickers, then the WEAPON_WIDE_SETTINGS with tab 'Sound'; the preview
// only makes its sounds while this tab's open, at full volume). every
// slider marks the value it had when the box opened (rowSlider() and Slider.showNormal in formbox.js),
// per hit, and right click goes back to it.
//
// adding a setting: a WEAPON_DEFAULTS line (weapons.js), then a HIT_SETTINGS line here if each combo
// hit can have its own, or a WEAPON_WIDE_SETTINGS line if it's the whole weapon's. nothing else here
// needs changing. the min and max are only the sliders' ends: a file can go past them (the slider then
// sits at its end until moved).
//
// things to know:
//   - the draft (weaponForm()) has to stay one object for as long as the box is open, because
//     Character.attack() starts a combo over whenever the weapon object changes. update() writes into
//     it in place every frame
//   - Save only writes HIT_SETTINGS into each combo hit (hitsToSettings()), so a hit's own colour or
//     attack written by hand in a file is dropped. attack and colour are the whole weapon's here
//   - the preview's characters are plain Characters with targets(), currentWeapon() and die() swapped
//     out, so anything new that hits or moves characters works in it for free, as long as it only asks
//     the map for what PREVIEW_FLOOR has

// the sliders on the Hit and Feel tabs, one for each setting a combo hit can have its own of
const HIT_SETTINGS = [
  { key: 'damage', tab: 'Hit', label: 'Damage', min: 0, max: 200, tip: 'Taken off each thing it hits' },
  { key: 'tipDamage', tab: 'Hit', label: 'Tip damage', min: 0.5, max: 3, step: 0.05, unit: '×', tip: "Damage times this when a jab lands near the end of its reach, or for the one thing a slam lands square on. Not for swings" },
  { key: 'reach', tab: 'Hit', label: 'Reach', min: 8, max: 600, unit: 'px', tip: "How far a swing reaches from your middle, or how far an arrow flies. A tile's 32" },
  { key: 'arc', tab: 'Hit', label: 'Arc', min: 5, max: 360, unit: '°', tip: 'How wide a swing is, 360 all the way round. Swings only, a jab is a straight line and a slam goes by its impact' },
  { key: 'impact', tab: 'Hit', label: 'Impact', min: 8, max: 160, unit: 'px', tip: 'Slams only. How far round where it lands gets hit' },
  { key: 'shock', tab: 'Hit', label: 'Shockwave', min: 0, max: 300, step: 2, unit: 'px', tip: "Slams only. How far along the ground its shockwave runs, for half the damage. It needs a long enough swing time to get there" },
  { key: 'windup', tab: 'Hit', label: 'Windup', min: 0, max: 1, step: 0.01, unit: 's', tip: 'A pause with the weapon raised before it swings. Heavy, and shows it coming. Getting hit stops it' },
  { key: 'swingTime', tab: 'Hit', label: 'Swing time', min: 0.02, max: 1, step: 0.01, unit: 's', tip: 'How long a swing takes to sweep across, or a jab is out for (its point gets there in the first half)' },
  { key: 'cooldown', tab: 'Hit', label: 'Cooldown', min: 0.02, max: 3, step: 0.01, unit: 's', tip: 'From this attack to the next. Longer on a big last hit' },
  { key: 'arrowSpeed', tab: 'Hit', label: 'Arrow speed', min: 50, max: 1500, step: 10, unit: 'px/s', tip: 'How fast its arrows fly. Shooting and throwing only' },
  { key: 'knockback', tab: 'Feel', label: 'Knockback', min: 0, max: 1500, step: 10, unit: 'px/s', tip: 'How hard it shoves what it hits. They slide about an eighth of this in px' },
  { key: 'stagger', tab: 'Feel', label: 'Stagger', min: 0, max: 2, step: 0.05, unit: 's', tip: "How long what it hits can't walk or attack" },
  { key: 'daze', tab: 'Feel', label: 'Daze', min: 0, max: 5, step: 0.1, unit: 's', tip: "How long what it hits is dazed: it can't walk or attack, and every hit hurts it more. A slam only dazes the closest thing it hits" },
  { key: 'poise', tab: 'Feel', label: 'Poise', min: 0, max: 1, step: 0.05, unit: 's', tip: "While winding up, hits that stagger for this long or less don't stop you, so a heavy swing goes through a crowd's little hits" },
  { key: 'crash', tab: 'Feel', label: 'Crash', min: 0, max: 100, step: 1, tip: "Above 0, hard enough knockback sends what it hits flying where you aim. They and anyone they fly into take this much, or they do off a wall. 0 only shoves" },
  { key: 'lunge', tab: 'Feel', label: 'Lunge', min: 0, max: 800, step: 10, unit: 'px/s', tip: 'Steps the attacker forwards with each attack, hit or miss' },
  { key: 'recoil', tab: 'Feel', label: 'Recoil', min: 0, max: 800, step: 10, unit: 'px/s', tip: 'Shoves the attacker back when a swing or jab lands, or a gun goes off' },
  { key: 'shake', tab: 'Feel', label: 'Shake', min: 0, max: 30, step: 0.5, unit: 'px', tip: 'How hard the screen shakes when the player lands it, or gets hit by it' },
  { key: 'shakeTime', tab: 'Feel', label: 'Shake time', min: 0.05, max: 1.5, step: 0.05, unit: 's', tip: 'How long the shake takes to settle' },
  { key: 'hitStop', tab: 'Feel', label: 'Hit stop', min: 0, max: 0.3, step: 0.01, unit: 's', tip: 'How long both sides freeze when it lands. Makes it feel heavy' },
];

// the sliders on the Weapon tab, for settings that are the whole weapon's rather than one hit's
const WEAPON_WIDE_SETTINGS = [
  { key: 'comboWindow', label: 'Combo time', min: 0, max: 1.5, step: 0.05, unit: 's', tip: 'Seconds after the cooldown that attacking still carries on the combo' },
  { key: 'chargeTime', label: 'Charge time', min: 0, max: 3, step: 0.05, unit: 's', tip: "Seconds holding attack to fully draw a shot, then let go. On a swing, seconds held back to get to its charged hit. 0 goes on click" },
  { key: 'parry', label: 'Parry', min: 0, max: 1, step: 0.01, unit: 's', tip: "Swings only. Seconds after clicking that it hits shots away where it's aimed, and is ready again if it does. 0 can't" },
  { key: 'parryPower', label: 'Parry power', min: 0.5, max: 6, step: 0.1, unit: '×', tip: "A shot that's sent back does its damage times this" },
  { key: 'nearest', label: 'Min throw', min: 0, max: 400, step: 5, unit: 'px', tip: "Throwing only. It can't throw any shorter than this, so it goes over the head of anyone nearer. A tile's 32" },
  { key: 'minPower', label: 'Tap power', min: 0.05, max: 1, step: 0.05, unit: '×', tip: 'How strong a shot let go straight away is. Damage, range, speed and knockback grow to full' },
  { key: 'chargeSlow', label: 'Draw walk', min: 0.1, max: 1, step: 0.05, unit: '×', tip: 'How fast you walk while drawing or charging. 1 is normal speed' },
  { key: 'spread', label: 'Spread', min: 0, max: 30, step: 0.5, unit: '°', tip: 'Guns only. Each shot goes up to this far either side of the aim, at random' },
  { key: 'heal', label: 'Heals', min: 0, max: 60, step: 1, unit: '/s', tip: 'Spraying elixir only. How much health a second whoever is in the stream gets back' },
  { key: 'pierce', label: 'Pierce', min: 0, max: 5, step: 1, tip: 'Shooting only. How many more things a fully drawn arrow flies on through after the first' },
  { key: 'holdTime', label: 'Steady hold', min: 0, max: 3, step: 0.05, unit: 's', tip: 'Shooting only. How long a full draw stays steady before the arm tires and the bow shakes' },
  { key: 'tiredAim', label: 'Tired shake', min: 0, max: 45, step: 1, unit: '°', tip: 'How far off the aim a tired arm shakes the bow, a second past the steady hold. Shots go where it points' },
  { key: 'carrySpeed', label: 'Carry walk', min: 0.3, max: 1.5, step: 0.05, unit: '×', tip: 'How fast you walk while holding it. Below 1 for heavy weapons' },
  // the Sound tab's, under its WEAPON_SOUNDS
  { key: 'soundVolume', tab: 'Sound', label: 'Volume', min: 0, max: 3, step: 0.05, unit: '×', tip: 'How loud all its sounds are. 1 is as loud as the sound itself' },
  { key: 'soundPitch', tab: 'Sound', label: 'Pitch', min: 0.25, max: 4, step: 0.05, unit: '×', tip: 'How high all its sounds are. 2 is an octave up, 0.5 an octave down' },
  { key: 'soundWobble', tab: 'Sound', label: 'Random pitch', min: 0, max: 0.5, step: 0.01, unit: '±', tip: 'How much higher or lower each play is at random, so it never sounds samey. 0 is the same every time' },
  { key: 'soundWeight', tab: 'Sound', label: 'Weight', min: 0, max: 3, step: 0.1, unit: '×', tip: 'How much deeper hits with more knockback sound, like a combo\'s big last hit. Weak bow shots go higher. 0 is off' },
  { key: 'hitHeard', tab: 'Sound', label: 'Heard hits', min: 0, max: 1, step: 0.05, unit: '×', tip: 'How loud your hits are at least, however far away they land, so you hear a bow shot hit. 0 fades with distance like any sound' },
];

// the sound pickers at the top of the Sound tab, each a sound file's name or null for none
const WEAPON_SOUNDS = [
  { key: 'attackSound', label: 'Attack', tip: 'When it swings, jabs or shoots. Picking one plays it' },
  { key: 'drawSound', label: 'Draw', tip: "While a bow with a charge time is drawn back, cut off when it shoots. For a swing, once it's fully charged" },
  { key: 'hitSound', label: 'Hit', tip: 'When it hits something' },
  { key: 'landSound', label: 'Land', tip: 'Slams only. When it hits the ground, whoever it hits' },
  { key: 'killSound', label: 'Kill', tip: 'When it kills something. None uses the hit sound' },
];

// the most hits the Combo picker goes up to
const MAX_COMBO = 6;

const WEAPON_PREVIEW = {
  // seconds it waits after a combo before going again
  pause: 0.7,
  // how much smaller than on the map, so knockback stays in view
  zoom: 0.75,
  // px from the attacker's middle to the dummy's body at the start of each go, and for a bow
  gap: 20,
  shootGap: 110,
};

// the tabs, preview and saving for changing `weapon` in a FormBox. item is the item type it's on, or null
// for an enemy's own. attacker and target are the settings of whose bodies the preview uses (PLAYER, or an enemy kind). gives back
// { tabs, side, update, ok, save } for FormBox.open()'s tabs, side, onUpdate, canConfirm and onConfirm
function weaponForm(weapon, { item = null, attacker, target }) {
  // what the fields have made so far. always the same object, so the preview's combo carries on as you
  // drag (Character.attack() starts over on a different weapon)
  const draft = { ...weapon };
  // every hit's settings in full (comboHit() in weapons.js), and which one the sliders show
  const hits = Array.from({ length: weapon.combo?.length ?? 1 }, (_, i) => onlyHitSettings(comboHit(weapon, i)));
  let shown = 0;
  // a swing that can be held back has one more to pick, what it's like fully charged
  const charged = holdsBack(weapon) ? onlyHitSettings({ ...weapon, ...weapon.charged }) : null;
  const chargedOpened = { ...charged };
  const choices = () => [...hits.keys(), ...(charged ? ['charged'] : [])];
  const settingsOf = (hit) => (hit === 'charged' ? charged : hits[hit]);
  // how each hit was when the box opened, which the sliders mark and right click goes back to (a hit
  // added since copies the last one's)
  const opened = hits.map((hit) => ({ ...hit }));

  const attackPicker = new Picker({ w: 180, choices: Object.keys(WEAPON_ATTACKS), value: weapon.attack, label: (attack) => WEAPON_ATTACKS[attack].label });
  const comboPicker = new Picker({
    w: 180,
    choices: Array.from({ length: MAX_COMBO }, (_, i) => i + 1),
    value: hits.length,
    label: (n) => (n === 1 ? 'none (1 hit)' : `${n} hits`),
  });
  const wideSliders = Object.fromEntries(WEAPON_WIDE_SETTINGS.map((line) => [line.key, rowSlider(line, weapon[line.key])]));
  const colourField = new ColourField({ w: 180, value: weapon.colour }); // textfield.js
  // soundblocks.js. picking one plays it at the weapon's pitch and volume
  const soundPickers = Object.fromEntries(WEAPON_SOUNDS.map(({ key }) => {
    const picker = pickSound(weapon[key], true);
    picker.onChange = (name) => SOUNDS[name] && Sound.preview(SOUNDS[name], { rate: draft.soundPitch, volume: draft.soundVolume });
    return [key, picker];
  }));
  const wideRow = (line) => ({ label: line.label, field: wideSliders[line.key], tip: line.tip });
  // the Hit and Feel tabs have one each, kept on the same hit
  const hitPickers = [0, 1].map(() => new Picker({ w: 180, choices: choices(), value: 0, label: (i) => (i === 'charged' ? 'fully charged' : `${i + 1} of ${hits.length}`) }));
  const sliders = Object.fromEntries(HIT_SETTINGS.map((line) => [line.key, rowSlider(line, hits[0][line.key])]));

  const tabs = [
    {
      label: 'Weapon',
      rows: [
        { label: 'Attack', field: attackPicker, tip: 'Swing it in an arc, jab straight out at one thing like a spear, slam the ground like a club, shoot arrows like a bow, or fire a gun (a laser, bullets or paintballs), whose shots mark what they hit' },
        { label: 'Combo', field: comboPicker, tip: 'How many hits before it starts over. Each gets its own numbers on Hit and Feel' },
        ...WEAPON_WIDE_SETTINGS.filter((line) => !line.tab).map(wideRow),
        { label: 'Colour', field: colourField, tip: "The swoosh, or the arrows' heads" },
      ],
    },
    ...['Hit', 'Feel'].map((tab, i) => ({
      label: tab,
      rows: [
        { label: 'Hit', field: hitPickers[i], tip: 'Which hit of the combo the numbers below are for' },
        ...HIT_SETTINGS.filter((line) => line.tab === tab).map((line) => ({ label: line.label, field: sliders[line.key], tip: line.tip })),
      ],
    })),
    {
      label: 'Sound',
      rows: [
        ...WEAPON_SOUNDS.map(({ key, label, tip }) => ({ label, field: soundPickers[key], tip })),
        ...WEAPON_WIDE_SETTINGS.filter((line) => line.tab === 'Sound').map(wideRow),
      ],
    },
  ];

  // every frame: the sliders go into the hit they show, then the hits into the draft
  const update = () => {
    for (const { key } of HIT_SETTINGS) settingsOf(shown)[key] = sliders[key].value;
    while (hits.length < comboPicker.value) hits.push({ ...hits[hits.length - 1] });
    hits.length = comboPicker.value;
    // a hit picked on either tab, or the one shown was just taken away
    const picked = hitPickers.find((picker) => picker.value !== shown)?.value ?? shown;
    if (picked !== shown || shown >= hits.length) {
      shown = picked === 'charged' ? picked : Math.min(picked, hits.length - 1);
      const was = shown === 'charged' ? chargedOpened : opened[shown] ?? opened[opened.length - 1];
      for (const { key } of HIT_SETTINGS) Object.assign(sliders[key], { value: settingsOf(shown)[key], normal: was[key] });
    }
    for (const picker of hitPickers) {
      if (picker.choices.length !== choices().length || picker.value !== shown) picker.setChoices(choices(), shown);
    }
    Object.assign(draft, hitsToSettings(hits), { attack: attackPicker.value });
    // what isn't on a slider (its own hit sound) stays
    if (charged) {
      const rest = Object.fromEntries(Object.entries(weapon.charged ?? {}).filter(([key]) => !(key in charged)));
      draft.charged = { ...hitDifferences(charged, hits[0]), ...rest };
    }
    for (const { key } of WEAPON_WIDE_SETTINGS) draft[key] = wideSliders[key].value;
    for (const { key } of WEAPON_SOUNDS) draft[key] = soundPickers[key].value;
    // a colour that's halfway through being typed waits until it's finished
    if (HEX_COLOUR.test(colourField.value)) draft.colour = colourField.value;
  };

  return {
    tabs,
    // it makes its sounds only while the Sound tab is open (FormBox.showTab() hides the other tabs' fields)
    side: (x, y, w, h) => [new WeaponPreview({ x, y, w, h, weapon: draft, item, attacker, target, audible: () => soundPickers.attackSound.visible })],
    update,
    ok: () => HEX_COLOUR.test(colourField.value),
    // into the real weapon, so everyone using it changes straight away
    save: () => {
      update();
      Object.assign(weapon, draft);
    },
  };
}

// just the HIT_SETTINGS out of a weapon's settings
function onlyHitSettings(settings) {
  return Object.fromEntries(HIT_SETTINGS.map(({ key }) => [key, settings[key]]));
}

// the weapon settings for a list of hits: the first one's as the weapon's own, and a combo of what's
// different about each hit (the first is always {}), or no combo for one hit
function hitsToSettings(hits) {
  const first = hits[0];
  return { ...first, combo: hits.length > 1 ? hits.map((hit) => hitDifferences(hit, first)) : null };
}

// the settings of hit that aren't the same as first's
function hitDifferences(hit, first) {
  return Object.fromEntries(HIT_SETTINGS.filter(({ key }) => hit[key] !== first[key]).map(({ key }) => [key, hit[key]]));
}

// ---------- enemies' own weapons ----------

// the enemies' own weapons (like the grunt's claws), named like "grunt's weapon" at the end of the
// map editor's Weapons tab (PaletteGrid in editor.js)
function enemyWeaponNames() {
  return Object.keys(ENEMY_TYPES).filter((name) => ENEMY_TYPES[name].weapon).map((name) => `${name}'s weapon`);
}

// the enemy kind a palette name from enemyWeaponNames() belongs to, or undefined for anything else
function enemyWithWeapon(paletteName) {
  return Object.keys(ENEMY_TYPES).find((name) => ENEMY_TYPES[name].weapon && `${name}'s weapon` === paletteName);
}

// the box for an enemy kind's own weapon, with the enemy swinging it at the player in the preview
function editEnemyWeapon(name) {
  const type = ENEMY_TYPES[name];
  const form = weaponForm(type.weapon, { attacker: type, target: PLAYER });
  FormBox.open({
    title: `Weapon: ${name}'s own`,
    hint: 'Only enemies use it. Export in the inspector to keep changes',
    confirmLabel: 'Save',
    tabs: form.tabs,
    side: form.side,
    onUpdate: form.update,
    canConfirm: form.ok,
    onConfirm: form.save,
  });
}

// an enemy's own weapon in the palette, size px square at x, y: three slashes in its colour, and a badge
// in the top right with a little of the enemy in it (like the dual grid badge, drawDualBadge() in
// editor.js), since only enemies use it
function drawEnemyWeaponArt(name, x, y, size) {
  const type = ENEMY_TYPES[name];
  const middleX = x + size / 2;
  const middleY = y + size / 2;
  stroke(type.weapon.colour);
  strokeWeight(2.5);
  for (const along of [-6, 0, 6]) line(middleX + along - 5, middleY + 8, middleX + along + 5, middleY - 8);
  noStroke();
  fill(0, 0, 0, 150);
  rect(x + size - 15, y + 3, 12, 12, 3);
  stroke(type.outline);
  strokeWeight(1);
  fill(type.fill);
  rect(x + size - 11, y + 5, 5, 8, 1);
}

// ---------- the preview ----------

// the preview's floor: flat, endless and normal, with nothing in the way. only what Character and
// Arrow ask a map for (tilemap.js has the real ones)
const PREVIEW_FLOOR = {
  tile: { speed: 1 },
  get() {
    return this.tile;
  },
  footing() {
    return this.get();
  },
  colAt: () => 0,
  rowAt: () => 0,
  moveAlongX: (box, dx) => dx,
  moveAlongY: (box, dy) => dy,
  clearLine: () => true,
  bounds: () => ({ left: -Infinity, right: Infinity, top: -Infinity, bottom: Infinity }),
};

// the preview down the side of the weapon editor: someone using the weapon on a dummy, through its
// whole combo and again, walking up when it's out of reach. they're real Characters (character.js) on
// PREVIEW_FLOOR, so knockback, stagger, recoil and hit stop work exactly like on the map, and it shakes
// with its own camera like the screen would. nothing in it touches the game. click it to start over.
//   weapon    the settings to use (weaponForm()'s draft, which changes as you drag)
//   item      the item type it belongs to, for its picture in the hand, or null for an enemy's own
//   attacker  the settings of whose body uses it (PLAYER, or the enemy kind it belongs to)
//   target    the settings of whose body gets hit (an enemy kind, or PLAYER for an enemy's weapon)
//   audible   a function that says whether its sounds play right now (the weapon form's Sound tab is open)
class WeaponPreview extends UIElement {
  constructor(options) {
    super(options);
    this.weapon = options.weapon;
    // whether its sounds play right now (weaponSound() in weapons.js), or never if it's left out
    this.audible = options.audible ?? (() => false);
    // only its shake is used (Camera.shake())
    this.camera = new Camera();
    // no particles, sounds or damage numbers, since they'd go onto the map
    const character = (settings) => Object.assign(new Character(0, 0, settings), { camera: this.camera, hitParticles: null, inPreview: true });
    this.attacker = character(options.attacker);
    this.target = character(options.target);
    this.attacker.currentWeapon = () => this.weapon;
    this.attacker.heldItem = () => options.item ?? null;
    this.attacker.targets = () => [this.target];
    // the dummy fills straight back up
    this.target.die = () => { this.target.health = this.target.maxHealth; };
    // what characters know (top of character.js)
    this.world = { map: PREVIEW_FLOOR, players: [], enemies: [], npcs: [], characters: [this.attacker, this.target], arrows: [] };
    this.start();
  }

  // everyone back in place for another go
  start() {
    for (const c of [this.attacker, this.target]) {
      Object.assign(c, {
        y: 0, health: c.maxHealth, pushVelocity: { x: 0, y: 0 }, pushLocked: false, stagger: 0, dazed: 0, dazeRest: 0, frozen: 0, swing: null, follow: null, flung: null,
        attackCooldown: 0, attackBuffer: 0, comboStep: 0, comboLeft: 0, backhand: false, roll: null, breath: ROLL.breaths, fighting: 0, winded: 0, gliding: 0, gettingUp: 0, fromRoll: 0, counter: 0,
        invincible: 0, squash: 0, warmFor: 0, heatFor: 0, leadFor: 0,
      });
      c.stopDrawing();
    }
    this.attacker.x = 0;
    // a jab starts near the end of its reach, to show it off, and bows and guns further off
    this.gap = isRanged(this.weapon) ? Math.max(WEAPON_PREVIEW.shootGap, this.weapon.nearest) : this.weapon.attack === 'jab' ? this.weapon.reach * 0.8 : WEAPON_PREVIEW.gap;
    this.target.x = this.gap + this.target.w / 2;
    this.world.arrows = [];
    // seconds it's been waiting since the combo finished
    this.waited = 0;
    // every other go of a swing that can be held back is a charged one
    this.charged = holdsBack(this.weapon) && !this.charged;
  }

  update(hovered) {
    this.hovered = hovered;
    const dt = Math.min(deltaTime / 1000, MAX_DT); // config.js
    const { attacker, target, weapon } = this;
    attacker.audible = target.audible = this.audible();
    const attacking = attacker.comboStep < (this.charged ? 1 : weapon.combo?.length ?? 1);
    // once the combo's finished and settled, a pause and then another go
    if (!attacking && attacker.attackCooldown === 0 && !attacker.swing) this.waited += dt;
    if (this.waited >= WEAPON_PREVIEW.pause || (hovered && Input.buttonsPressed.has('left'))) this.start();

    // walks up when the next hit wouldn't reach, like an enemy would
    const reach = comboHit(weapon, attacker.comboStep).reach;
    const far = !isRanged(weapon) && target.x - target.w / 2 - attacker.x > reach * 0.9;
    attacker.update({ move: { x: attacking && far ? 1 : 0, y: 0 }, aim: { x: target.x, y: target.y }, attack: attacking && !far, charge: this.charged ? (attacking && !far) || attacker.swing?.power < 1 : undefined }, dt, this.world);
    target.update(STAND_STILL, dt, this.world);
    this.world.arrows = this.world.arrows.filter((arrow) => arrow.update(dt, this.world));
    this.camera.updateShake(dt);
  }

  draw() {
    const { x, y, w, h } = this;
    noStroke();
    fill(WORLD_COLOURS.outside); // world.js
    rect(x, y, w, h, 3);
    push();
    // anything knocked off the edge gets cut off
    drawingContext.beginPath();
    drawingContext.rect(x, y, w, h);
    drawingContext.clip();
    // the shake is in screen px, like the real one
    translate(Math.round(x + w * 0.25 + this.camera.shakeX), Math.round(y + h * 0.5 + this.camera.shakeY));
    // further off for a long throw, to fit in who it's thrown at
    const zoom = Math.min(WEAPON_PREVIEW.zoom, (w * 0.75) / (this.gap + this.target.w + TILE));
    scale(zoom);
    // a faint tile grid fixed to the floor, so you can see how far things move
    const left = -w * 0.25 / zoom;
    const right = w * 0.75 / zoom;
    const half = h / 2 / zoom;
    stroke(255, 255, 255, 18);
    strokeWeight(1 / zoom);
    for (let gx = Math.ceil(left / TILE) * TILE; gx < right; gx += TILE) line(gx, -half, gx, half);
    for (let gy = Math.ceil(-half / TILE) * TILE; gy < half; gy += TILE) line(left, gy, right, gy);
    this.target.draw();
    this.attacker.draw();
    for (const arrow of this.world.arrows) arrow.draw();
    pop();

    const hits = this.weapon.combo?.length ?? 1;
    noStroke();
    fill(EDITOR_COLOURS.dimText); // editor.js
    setText(11, BOLD, CENTER, BOTTOM);
    text(hits > 1 ? `Hit ${Math.max(1, Math.min(this.attacker.comboStep, hits))} of ${hits}, click to restart` : 'Click to restart', x + w / 2, y + h - 4);
  }
}
