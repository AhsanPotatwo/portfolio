// the item catalogue: things you carry in an inventory (inventory.js). each item is a file in
// assets/squimble-quest/items/, like items/axe.json, listed in items/index.json (datafiles.js), with
// its weapon (weapons.js) inside it if it has one. this file loads them into ITEM_TYPES and can turn
// them back into files, the same way tiles.js does.
//
// an item isn't part of whoever's carrying it. createItem() makes one, and then it can move between
// slots, the ground and other inventories. holding an item that has a weapon lets you attack, and
// empty hands can't.
//
// ============================== how to make an item ==============================
//
// in the map editor (dev mode, then B), right click an item in one of the item tabs, like Weapons (or press
// Edit) to change its name, rarity, colour and weapon numbers. the changes show straight away, and
// Export downloads the file of each item that's changed, to put in assets/squimble-quest/items/.
//
// a new item is a file named after it in items/ (copy one that's close), with only the settings that
// are different from ITEM_DEFAULTS, and its name added to items/index.json. items/axe.json is:
//   { "label": "Axe", "category": "weapon", "weapon": { "damage": 35, "reach": 68 }, "rarity": "rare", "colour": "#b0773a" }
//
//   the file's name is what the code calls it (like in PLAYER.startingItems in config.js). renaming
//   it breaks anything that uses the old name
//   label     the name the player sees
//   category  an ITEM_CATEGORIES key, which decides its editor palette tab
//   weapon    its weapon's settings (weapons.js) if holding it lets you attack, otherwise null
//   ammo      the ammo item it fires, like "arrows" for the bow, or null if it never runs out. each
//             one holds a single stack of it (item.loaded), and can't fire once that's used up. drag
//             the ammo over it on the inventory screen and right click to load it (inventory.js)
//   amount    how many of it come in one, like 20 arrows, for things that are counted (ammo, potions). 0 for
//             things that aren't. counted things of the same kind join up when you pick them up
//   wear      where it's worn, a WEAR_PLACES key like "feet", or null if it can't be. it fits the
//             inventory screen's slots for that place (EQUIPMENT_SLOTS in inventory.js), shows on
//             whoever wears it, and enemies can be given it in the editor. on its own it doesn't do
//             anything, it's settings like roll that do
//   roll      how long you wait between dodge rolls wearing it (ROLL.cooldown and its breath times in config.js
//             are multiplied by it), like the quick charm's 0.55. null changes nothing
//   heal      how much health drinking it gives back, like the healing potion's 40. click with it held to use
//             one up (Player.drink()). 0 for things you can't drink
//   money     how many dubloons it's worth. it never goes in your bag: picking it up adds it to your purse
//             (Player.takeDubloons()). 0 for things that aren't money
//   rarity    a RARITIES key, which decides its outline on the ground (itemglow.js)
//   colour    placeholder colour in the hotbar
//   image     its icon (art.js), like "assets/squimble-quest/items/axe.png": in slots, on the ground,
//             and dragged, stretched to a square. a sheet of frames plays (a
//             glinting gem)
//   groundImage money's picture on the ground, if it's not its icon (a smaller coin)
//   heldImage a swing or jab weapon in the hands while it attacks (swings.js), drawn pointing right with
//             the hands on its left end and its edge, if it's only got one, down. without one it's the
//             icon, turned
//   hands     how many paws hold it while it's swung or jabbed, 1 or 2 (poses.js. EXPERIMENT(attack-poses): take it out)
//   wornImage what it looks like on whoever wears it, drawn over their picture with its bottom middle
//             on their feet, in the same frame and direction as their body, so draw it as a sheet
//             matching the body's (a paper doll). without one it's a band on placeholder bodies
//
// new settings (like a price) need a default in ITEM_DEFAULTS, which is also what makes
// them get saved
//
// ====================================================================================

// each category and the name of its tab in the editor palette (editor.js) and the chest box
// (storageeditor.js), in that order. a new line here makes a new tab. what each is for is only a
// guide: nothing in the game reads the category, it's for finding things. item is the default, for
// anything that doesn't fit the rest
const ITEM_CATEGORIES = {
  // swords, axes, bows, staffs: anything you hold to attack with
  weapon: 'Weapons',
  // arrows, bolts, throwing stones: what ranged weapons use up
  ammo: 'Ammo',
  // helmets, chestplates, leggings, boots: worn on the head, body, legs or feet
  armour: 'Armour',
  // rings, amulets, charms: worn in the accessory slots
  accessory: 'Accessories',
  // potions, food, scrolls: used up when used
  consumable: 'Consumables',
  // wood, ore, hides, monster parts: for crafting or trading
  material: 'Materials',
  // pickaxes, fishing rods, torches, lockpicks: used on the world rather than in a fight
  tool: 'Tools',
  // keys, letters, things a quest asks for
  quest: 'Quest items',
  // gems, gold, relics: worth something to sell
  treasure: 'Treasure',
  item: 'Other',
};

// where things can be worn (an item's wear) and the words for each. the inventory screen has a slot for
// each, and three for accessories (EQUIPMENT_SLOTS in inventory.js). a new place is a line here, its
// slot there, and a band on the body (WORN_BANDS in character.js) or it goes down the side like
// accessories do
const WEAR_PLACES = {
  head: 'Head',
  body: 'Body',
  legs: 'Legs',
  feet: 'Feet',
  accessory: 'Accessory',
};

// from least to most rare, with how they show on the ground and in slots (itemglow.js). these are
// placeholders so change them however you like, just keep ITEM_DEFAULTS.rarity in the list
const RARITIES = {
  primitive: { label: 'Primitive', colour: '#9c8b78', halo: false, glint: 0 },
  common:    { label: 'Common',    colour: '#e8e8e8', halo: false, glint: 0 },
  uncommon:  { label: 'Uncommon',  colour: '#5ed15e', halo: false, glint: 7 },
  rare:      { label: 'Rare',      colour: '#4aa3ff', halo: false, glint: 5 },
  legendary: { label: 'Legendary', colour: '#ffa726', halo: true, glint: 3.5 },
  mythical:  { label: 'Mythical',  colour: '#ff4fd8', halo: true, glint: 2.5 },
};
// each one knows its own name
for (const [name, rarity] of Object.entries(RARITIES)) rarity.name = name;

const ITEM_DEFAULTS = {
  label: '?',
  category: 'item',
  weapon: null,
  ammo: null,
  amount: 0,
  wear: null,
  roll: null,
  heal: 0,
  money: 0,
  rarity: 'common',
  colour: '#ff00ff',
  image: null,
  groundImage: null,
  heldImage: null,
  hands: 1, // EXPERIMENT(attack-poses): take it out
  wornImage: null,
  // the light it gives whoever holds or wears it, a lights/ name (lightkinds.js)
  light: null,
  // how it looks held up with that light coming out of it, a HELD_LIGHTS name (heldlights.js), or null to not show
  heldLight: null,
  // dropped in a liquid it floats (wood), rather than sinking to the bottom (Drops in inventory.js)
  floats: false,
};

// filled in from the item files (bottom of this file)
const ITEM_TYPES = {};

// the same items split up by category, like ITEMS_BY_CATEGORY.weapon.sword. the editor's tabs show these
const ITEMS_BY_CATEGORY = Object.fromEntries(Object.keys(ITEM_CATEGORIES).map((category) => [category, {}]));

// defineType() is in utils.js. a category or rarity that doesn't exist goes back to the default, so a
// typo in an item's file can't break the game
function defineItem(name, settings) {
  defineType(ITEM_TYPES, ITEM_DEFAULTS, 'item', name, settings);
  const type = ITEM_TYPES[name];
  if (!RARITIES[type.rarity]) {
    console.warn(`The item "${name}" has a rarity "${type.rarity}" that isn't in RARITIES, so it's ${ITEM_DEFAULTS.rarity}`);
    type.rarity = ITEM_DEFAULTS.rarity;
  }
  if (!ITEM_CATEGORIES[type.category]) {
    console.warn(`The item "${name}" has a category "${type.category}" that isn't in ITEM_CATEGORIES, so it's ${ITEM_DEFAULTS.category}`);
    type.category = ITEM_DEFAULTS.category;
  }
  if (type.wear !== null && !WEAR_PLACES[type.wear]) {
    console.warn(`The item "${name}" has a wear "${type.wear}" that isn't in WEAR_PLACES, so it can't be worn`);
    type.wear = null;
  }
  type.weapon = makeWeapon(type.weapon, `the item "${name}"`); // weapons.js
  ITEMS_BY_CATEGORY[type.category][name] = type;
}

// the item's entry in RARITIES
function itemRarity(item) {
  return RARITIES[item.type.rarity];
}

// what the item card says about an item type (drawItemCard() in inventory.js): what kind of thing it
// is, rows of [name, value] and notes, a line each. a weapon's rows and notes are weaponFacts()'s
// (weapons.js). lights reach in tiles
// given the item as well, ammo's card says how many there are, and a gun's shows its ammo slot: ammo
// is { item, type }, the ammo item in it (or null) and the kind it takes
function itemFacts(type, item = null) {
  const rarity = RARITIES[type.rarity].label;
  const ammo = item && ITEM_TYPES[type.ammo] ? { item: item.loaded, type: ITEM_TYPES[type.ammo] } : null;
  if (type.weapon) return { kind: `${rarity} ${isRanged(type.weapon) ? 'ranged' : 'melee'} weapon`, ...weaponFacts(type.weapon), ammo };
  const rows = item?.count ? [['Count', `${item.count}`]] : [];
  const notes = [];
  if (gunsFor(type)) notes.push(`Loads the ${gunsFor(type)}`);
  // an accessory's kind already says where it goes
  if (type.wear && type.wear !== 'accessory') rows.push(['Worn on', WEAR_PLACES[type.wear]]);
  const light = LIGHT_TYPES[type.light]; // lightkinds.js
  if (light) {
    rows.push(['Light', `${+(light.radius / TILE).toFixed(1)} tiles`]);
    notes.push(light.cone < 360 ? 'A beam that points where you aim' : 'Lights up all round you');
  }
  if (type.heal) {
    rows.push(['Heals', `${type.heal} health`]);
    notes.push('Hold it and click to drink');
  }
  if (type.money) notes.push('Goes straight in your purse');
  if (type.roll) notes.push(`Dodge roll again ${Math.round((1 - type.roll) * 100)}% sooner`);
  return { kind: `${rarity} ${type.category === 'quest' ? 'quest item' : type.category}`, rows, notes };
}

// makes one item for an inventory. each one is its own object, so it keeps its own state: count, how
// many of a counted thing it is (amount), and loaded, the ammo item in a gun (ammo). a new gun comes
// loaded with one of its ammo, so one found in a chest works straight away
function createItem(name) {
  if (!ITEM_TYPES[name]) {
    console.warn(`There's no item called "${name}", add its file to ${DATA_FOLDER}${DATA_KINDS.item}`);
    return null;
  }
  // multiplayer: an item is only told apart from another sword by being a different object. sending
  // "pick up that one" or "swap these" between computers would need each to have an id
  const type = ITEM_TYPES[name];
  const item = { type };
  if (type.amount) item.count = type.amount;
  if (type.ammo) item.loaded = createItem(type.ammo);
  return item;
}

// n of a counted item taken off it as an item of its own (the inventory screen's split stacks).
// fewer than it has, or the whole stack should just move
function splitItem(item, n) {
  item.count -= n;
  return { ...item, count: n };
}

// the guns that fire this ammo, like "Bow", or '' if it isn't any's
function gunsFor(type) {
  return Object.values(ITEM_TYPES).filter((gun) => gun.ammo === type.name).map((gun) => gun.label).join(' or ');
}

// is the ammo item what the gun item fires?
function takesAmmo(gun, ammo) {
  return Boolean(gun?.type.ammo) && gun.type.ammo === ammo?.type.name;
}

// puts the ammo item in the gun, joining what's loaded already. false if it isn't the gun's ammo
function loadGun(gun, ammo) {
  if (!takesAmmo(gun, ammo)) return false;
  if (gun.loaded) gun.loaded.count += ammo.count;
  else gun.loaded = ammo;
  return true;
}

// what an item's called with its count, like "Bow (12)" or "Arrows (20)", for the hotbar's tag
function itemName(item) {
  if (item.type.ammo) return `${item.type.label} (${item.loaded?.count ?? 'empty'})`;
  return item.count ? `${item.type.label} (${item.count})` : item.type.label;
}

// ---------- the item files ----------

// an item's settings for its file: only the ones that aren't normal, including its weapon's
// (typeToData() in utils.js)
function itemToData(type) {
  const data = typeToData(type, ITEM_DEFAULTS);
  if (data.weapon) data.weapon = typeToData(type.weapon, WEAPON_DEFAULTS);
  return data;
}

// every item loads once at the start (datafiles.js)
DataFiles.register('item', {
  define: defineItem,
  // colours and pictures (utils.js)
  loaded: () => prepareArt(ITEM_TYPES, 'item'),
  names: () => Object.keys(ITEM_TYPES),
  toData: (name) => itemToData(ITEM_TYPES[name]),
});
