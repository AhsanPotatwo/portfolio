// inventories, the hotbar, the inventory screen, and items on the ground.
//
// an inventory is a row of slots. each slot has one item (items.js) or is empty, and one slot is
// picked: its item is what you're holding (an empty slot means empty hands). the first HOTBAR_SIZE
// slots of the player's inventory (player.inventory) are the hotbar, which are the only ones you can
// pick. then comes the bag, and then what you're wearing (EQUIPMENT_SLOTS), which you only see on the
// inventory screen, next to a picture of you wearing it:
//   1 - 6        pick a slot
//   mouse wheel  go through the slots (in the editor it zooms instead)
//   click        pick a slot
//   E or I       open or close the inventory screen (if there's an npc in reach E talks to them
//                instead). drag between slots to move things, or out of the box to drop them
//   Q            drop the held item. walk away and come back to pick it up again
//   ammo         drop it on its gun or bow to load it, and right click a loaded one to take it out
//                (ammo in items.js). hovering one shows what's in it on its card
//   stacks       left drag takes all of a stack, right drag half, Shift drag one. turn the wheel while
//                dragging for one more or fewer. a part goes in an empty slot or joins its own kind,
//                and dropping a stack on its own kind joins them
//   Shift click  moves a thing (all of a stack) without dragging: between you and an open chest, or with none
//                open, on or off you if it's worn, otherwise between the hotbar and the bag (quickMove())
//   potions      hold one and click to drink it (Player.drink())
//   E by a chest opens it (or anything with storage, StorageObjects at the bottom). its box goes above
//                the inventory screen and you drag things between them

// how many hotbar slots there are. they're the first ones in the inventory
const HOTBAR_SIZE = 6;
// extra bag slots, only on the inventory screen. it's a multiple of HOTBAR_SIZE so the rows line up
// with the hotbar
const BAG_SIZE = 18;

// how much the wheel has to turn to move one slot. one notch is about 100. this stops trackpads, which
// send lots of tiny amounts, racing through the slots
const HOTBAR_SCROLL_STEP = 60;

// in screen px: the slot size, the gap between them, and how far the bottom of the slots is from the
// bottom of the screen
const HOTBAR_LAYOUT = {
  slotSize: 44,
  gap: 6,
  bottom: 16,
  // how far the hotbar's tray reaches out round the slots
  tray: 6,
};

// the slots for things you wear, after the bag, in the order the inventory screen shows them (the
// first four down the left of the picture of you, the rest down the right). each takes items whose wear
// (items.js) is its wear. key is its name in map files (an enemy spawn's wears, editor.js), so renaming
// one loses it from enemies that wear something there
const EQUIPMENT_SLOTS = [
  { key: 'head', wear: 'head', label: 'Head' },
  { key: 'body', wear: 'body', label: 'Body' },
  { key: 'legs', wear: 'legs', label: 'Legs' },
  { key: 'feet', wear: 'feet', label: 'Feet' },
  { key: 'accessory1', wear: 'accessory', label: 'Accessory 1' },
  { key: 'accessory2', wear: 'accessory', label: 'Accessory 2' },
  { key: 'accessory3', wear: 'accessory', label: 'Accessory 3' },
];

class Inventory {
  // size: how many slots for carrying things. equipment: EQUIPMENT_SLOTS for something that wears
  // things (the player), which come after them
  constructor(size, equipment = []) {
    // an item or null for each slot
    this.slots = new Array(size + equipment.length).fill(null);
    this.carrying = size;
    this.equipment = equipment;
    // the picked slot
    this.selected = 0;
  }

  get size() {
    return this.slots.length;
  }

  // the EQUIPMENT_SLOTS entry of a slot, or undefined if it's for carrying things
  equipmentAt(slot) {
    return this.equipment[slot - this.carrying];
  }

  // can the item (or null) go in the slot? anything goes in a carrying slot, but only things worn
  // there go in an equipment one
  fits(slot, item) {
    const equipment = this.equipmentAt(slot);
    return !item || !equipment || item.type.wear === equipment.wear;
  }

  // the item types being worn (Character.worn(), character.js)
  worn() {
    return this.slots.slice(this.carrying).filter(Boolean).map((item) => item.type);
  }

  // the item in the picked slot, or null
  held() {
    return this.slots[this.selected];
  }

  select(slot) {
    if (slot >= 0 && slot < this.size) this.selected = slot;
  }

  // moves 1 forward or back through the first count slots (the hotbar), wrapping round at the ends
  cycle(step, count = this.size) {
    this.selected = (this.selected + step + count) % count;
  }

  // puts it in the first empty carrying slot (never straight onto you), or a counted thing (amount in
  // items.js) onto one of its kind. gives true if there was room. from and to keep it to the slots from one
  // up to the other
  add(item, from = 0, to = this.carrying) {
    const same = item?.count && this.slots.find((had, i) => had?.type === item.type && i >= from && i < to);
    if (same) {
      same.count += item.count;
      return true;
    }
    const slot = this.slots.findIndex((had, i) => had === null && i >= from && i < to);
    if (!item || slot === -1) return false;
    this.slots[slot] = item;
    return true;
  }

  // empties a slot and gives back what was in it (or null). for dropping, giving, chests...
  take(slot) {
    const item = this.slots[slot];
    this.slots[slot] = null;
    return item;
  }

  // also works for moving into an empty slot. does nothing and gives false if either item can't go
  // where the other one was (fits())
  swap(a, b) {
    return this.swapWith(a, this, b);
  }

  // the same between this inventory's slot and another's, like yours and a chest's
  swapWith(slot, other, otherSlot) {
    if (!this.fits(slot, other.slots[otherSlot]) || !other.fits(otherSlot, this.slots[slot])) return false;
    [this.slots[slot], other.slots[otherSlot]] = [other.slots[otherSlot], this.slots[slot]];
    return true;
  }
}

// an item's picture (its image, art.js, playing if it's a sheet), or a placeholder square in its
// colour with the first letter of its label. size is how many px square it is, with its top left at
// x, y. used for dragging. slots and the ground show its rarity too (itemglow.js).
// time is how far into its sheet it is, seconds
function drawItemIcon(item, x, y, size, time = millis() / 1000) {
  if (drawArtBox(getArt(item.type.image, 'item', item.type.name), x, y, size, size, time)) return;
  noStroke();
  fill(item.type.fill);
  rect(x, y, size, size, 4);
  fill(20);
  setText(Math.round(size * 0.57));
  text(item.type.label[0], x + size / 2, y + size / 2 + 1);
}

// a number in pixel digits (UI_LETTERS in uilook.js) on a shadow, with its bottom right at x, y. for
// how many of something there are
function drawCount(n, x, y) {
  const c = uiLook();
  const digits = String(n);
  const left = x - (digits.length * 4 - 1) * UI_PX;
  for (const [colour, by] of [[c.outline, UI_PX], [c.text, 0]]) {
    [...digits].forEach((d, i) => drawBits(UI_LETTERS[d], left + i * 4 * UI_PX + by, y - 5 * UI_PX + by, colour));
  }
}

// how many of an item a slot shows: a counted thing's count, the shots in a gun (0 when it's empty), or
// undefined for anything else
function slotCount(item) {
  return item.type.ammo ? item.loaded?.count ?? 0 : item.count;
}

// how many px an item's icon is in a slot: its picture's own size times the biggest whole number that
// keeps it within 32 px, so every pixel is the same size (10 px icons show at 30, 16 px ones at 32)
function slotIconSize(item) {
  const art = getArt(item.type.image, 'item', item.type.name);
  const own = artLoaded(art) ? frameSize(art).w : 10;
  return own * Math.max(1, Math.floor(32 / own));
}

// ---------- the hotbar ----------

const Hotbar = {
  inventory: null,
  // how far the wheel has turned towards the next slot (HOTBAR_SCROLL_STEP)
  scrolled: 0,

  // called once from setup() with the player's inventory. the slots are ui elements, so clicking on
  // them never swings your weapon
  init(inventory) {
    this.inventory = inventory;
    // the game uses the wheel, so it stops it scrolling the page while you're playing
    Input.captureWheel = true;

    // a row in the middle along the bottom
    const { slotSize: size, gap, bottom } = HOTBAR_LAYOUT;
    const width = HOTBAR_SIZE * size + (HOTBAR_SIZE - 1) * gap;
    const left = (GAME_W - width) / 2;
    const top = GAME_H - size - bottom;

    for (let i = 0; i < HOTBAR_SIZE; i++) {
      UI.add(new ItemSlot({
        x: left + i * (size + gap), y: top, w: size, h: size,
        group: 'hotbar',
        inventory,
        slot: i,
        onClick: () => inventory.select(i),
      }));
    }
  },

  // every frame while playing: the number keys and the wheel
  //
  // multiplayer: picking a slot changes which weapon you attack with, so it's part of the game, not
  // just the ui. it'd be sent along with the controls (sketch.js)
  update() {
    for (let i = 0; i < HOTBAR_SIZE; i++) {
      if (Input.wasPressed(`slot${i + 1}`)) this.inventory.select(i);
    }

    // dragging a stack on the inventory screen, the wheel picks how many go instead
    if (InventoryScreen.dragging) return;
    // down goes to the next slot and up goes back. changing direction starts the count again
    if (Input.wheel !== 0 && Math.sign(Input.wheel) !== Math.sign(this.scrolled)) this.scrolled = 0;
    this.scrolled += Input.wheel;
    // one slot at a time, and any leftover gets thrown away (when I carried it over it sometimes
    // skipped two)
    if (Math.abs(this.scrolled) >= HOTBAR_SCROLL_STEP) {
      this.inventory.cycle(Math.sign(this.scrolled), HOTBAR_SIZE);
      this.scrolled = 0;
    }
  },

  visible: true,

  show(visible) {
    this.visible = visible;
    UI.showGroup('hotbar', visible);
  },

  // if the slots are drawn along with the tray this frame, so UI.draw() needn't
  kept: false,

  // the tray the slots sit in, under them, and the held item's name on a tag above it unless showName is
  // false. in screen positions (uilook.js). the slots go with it in one kept picture (keptPiece() in hud.js)
  // unless something on them moves or the inventory's open: then UI.draw() draws them after
  draw(showName) {
    const slots = this.inventory.slots.slice(0, HOTBAR_SIZE);
    const looks = [uiArt('slot'), uiArt('slotPicked')];
    for (const item of slots) if (item) looks.push(getArt(item.type.image, 'item', item.type.name));
    this.kept = this.visible && !InventoryScreen.active &&
      looks.every((art) => !art?.img || (artLoaded(art) && art.frames === 1));
    if (!this.visible) return;
    if (!this.kept) return this.drawTray(showName);
    const { slotSize: size, gap, bottom, tray } = HOTBAR_LAYOUT;
    const w = HOTBAR_SIZE * size + (HOTBAR_SIZE - 1) * gap + tray * 2;
    const h = size + tray * 2 + 30;
    const elements = UI.group('hotbar');
    const key = [GAME_SETTINGS.uiColours, GAME_SETTINGS.uiStyle, showName, this.inventory.selected, document.fonts?.status,
      ...slots.map((item, i) => (item ? `${item.type.name} ${item.type.rarity} ${itemName(item)}` : '') + (elements[i]?.hovered ? ' hovered' : ''))].join('|');
    keptPiece('hotbar', { x: (GAME_W - w) / 2, y: GAME_H - bottom + tray - h, w, h }, 8, key, () => {
      this.drawTray(showName);
      for (const slot of elements) slot.drawSlot();
    });
  },

  drawTray(showName) {
    const { slotSize: size, gap, bottom, tray } = HOTBAR_LAYOUT;
    const width = HOTBAR_SIZE * size + (HOTBAR_SIZE - 1) * gap + tray * 2;
    const trayTop = GAME_H - bottom - size - tray;
    drawLookBox(GAME_W / 2 - width / 2, trayTop, width, size + tray * 2, false);
    if (!showName) return;

    const item = this.inventory.held();
    const words = item ? itemName(item) : 'Empty hands'; // items.js
    setText(14);
    const w = Math.round(textWidth(words) / UI_PX) * UI_PX + 24;
    const h = 22;
    const top = trayTop - 8 - h;
    drawLookBox(GAME_W / 2 - w / 2, top, w, h, false);
    fill(uiLook().text);
    text(words, GAME_W / 2, top + h / 2 + 1);
  },
};

// the ring round slots the dragged item can be worn in. the rest are the ui's colours (UI_COLOURS)
const INVENTORY_COLOURS = {
  fits: '#7ec8ff',
};

// a slot on the hotbar, the inventory screen or a chest's box. it's a Button so it gets clicking for free, and it
// draws the slot and its item. hotbar slots show their number, and a ring when they're picked. empty
// equipment slots show what goes in them, and while an item's being dragged the ones it can be worn
// in light up and the rest fade
class ItemSlot extends Button {
  constructor(options) {
    super(options);
    this.inventory = options.inventory;
    this.slot = options.slot;
  }

  // what's in it, or null
  get item() {
    return this.inventory.slots[this.slot];
  }

  draw() {
    if (!(Hotbar.kept && this.group === 'hotbar')) this.drawSlot();
  }

  drawSlot() {
    const onHotbar = this.inventory === Hotbar.inventory && this.slot < HOTBAR_SIZE;
    const selected = onHotbar && this.inventory.selected === this.slot;
    const item = this.item;
    const equipment = this.inventory.equipmentAt(this.slot);
    const dragged = InventoryScreen.dragging?.item ?? null;
    // ammo lights up the gun it loads
    const fits = (equipment && dragged && this.inventory.fits(this.slot, dragged)) || takesAmmo(item, dragged); // items.js
    const c = uiLook(); // uilook.js

    push();
    if (equipment && dragged && !fits) drawingContext.globalAlpha *= 0.4;
    // UI_ART's slot pictures (config.js, art.js), with a ring drawn over a slot picture when it's
    // picked (unless that has its own picture), fits or is hovered. or the drawn slot, which can lift
    const pickedArt = selected ? uiArt('slotPicked') : null;
    const art = drawArtBox(pickedArt ?? uiArt('slot'), this.x, this.y, this.w, this.h);
    const lift = art ? 0 : drawSlotBox(this.x, this.y, this.w, this.h, { picked: selected, fits, hovered: this.hovered });
    const top = this.y - lift;
    if (equipment && !item && !drawArt(uiArt('wearIcons', equipment.wear), this.x + this.w / 2, top + this.h / 2, { anchor: 'centre' })) {
      drawWearBits(equipment.wear, this.x + this.w / 2, top + this.h / 2);
    }

    // with its rarity as a strip along the bottom (itemglow.js), kept inside the slot, and faded while
    // it's being dragged. part of a stack being dragged leaves the rest, counted
    if (item) {
      const left = InventoryScreen.dragging === this ? InventoryScreen.leftBehind() : null;
      if (left === 0) drawingContext.globalAlpha *= 0.3;
      clipToNotched(this.x + UI_PX, top + UI_PX, this.w - UI_PX * 2, this.h - UI_PX * 2, UI_PX); // ui.js
      drawSlotItem(item, this.x + this.w / 2, top + this.h / 2, slotIconSize(item), this.w / 2);
      drawingContext.restore();
      // above the rarity strip
      const count = left || slotCount(item);
      if (count !== undefined) drawCount(count, this.x + this.w - UI_PX * 2, top + this.h - UI_PX * 3);
    }

    if (art && (fits || this.hovered || (selected && !pickedArt))) pxBox(this.x, this.y, this.w, this.h, selected ? c.accent : fits ? INVENTORY_COLOURS.fits : c.text);
    pop();

    // the number in the top left corner, in ui pixels (the pixel font's too small to read there)
    if (onHotbar) drawBits(UI_DIGITS[this.slot], this.x + UI_PX * 2, top + UI_PX * 2, selected ? c.accent : c.dimText);
  }
}

// a faint outline of what's worn in a place (WEAR_PLACES in items.js), size px across with its middle
// on x, y, for empty equipment slots. each is a shape in parts of size from the middle
const WEAR_ICONS = {
  // a shirt
  body: [[-0.2, -0.4], [-0.5, -0.18], [-0.38, 0.02], [-0.25, -0.06], [-0.25, 0.42], [0.25, 0.42], [0.25, -0.06], [0.38, 0.02], [0.5, -0.18], [0.2, -0.4], [0.1, -0.3], [-0.1, -0.3]],
  // trousers
  legs: [[-0.3, -0.42], [0.3, -0.42], [0.32, 0.42], [0.08, 0.42], [0, -0.08], [-0.08, 0.42], [-0.32, 0.42]],
  // a boot
  feet: [[-0.3, -0.42], [0.05, -0.42], [0.05, 0.06], [0.42, 0.14], [0.42, 0.4], [-0.3, 0.4]],
};

function drawWearIcon(wear, x, y, size) {
  noFill();
  stroke(255, 255, 255, 55);
  strokeWeight(2);
  if (wear === 'head') {
    // a helmet with a brim
    arc(x, y + size * 0.2, size * 0.8, size * 0.9, PI, TWO_PI, CHORD);
    line(x - size * 0.5, y + size * 0.2, x + size * 0.5, y + size * 0.2);
  } else if (wear === 'accessory') {
    // a ring with a gem
    circle(x, y + size * 0.12, size * 0.6);
    quad(x, y - size * 0.45, x + size * 0.12, y - size * 0.3, x, y - size * 0.15, x - size * 0.12, y - size * 0.3);
  } else if (WEAR_ICONS[wear]) {
    beginShape();
    for (const [px, py] of WEAR_ICONS[wear]) vertex(x + px * size, y + py * size);
    endShape(CLOSE);
  }
}

// a big picture of a character turned towards the mouse, wearing what it's wearing (drawCharacter() in
// character.js), standing on a dark floor. the inventory screen shows you in one and the editor's enemy
// and npc boxes show who's being edited (editor.js). just for show, clicks go through.
//   turnable  facing a set way instead of the mouse, turned by two arrow buttons under its feet that
//             it makes (turnButtons())
//   look  () => { settings, worn, caption }: settings is PLAYER or an enemy or npc type, worn its
//         item types, and caption optional lines of text
//         along the bottom. it's read every frame, so the picture changes as things get put on and
//         taken off
//   background  a UI_ART name (config.js) for its background, drawn as the game's well while it has no
//               picture, or left out for the editor's dark well
// a turnable preview's ways to face, in the order its forward arrow turns it: front, then its right
// side towards you... and px at its bottom for the arrows (and the gap under them)
const PREVIEW_TURNS = [{ x: 0, y: 1 }, { x: 1, y: 0 }, { x: 0, y: -1 }, { x: -1, y: 0 }];
const PREVIEW_TURN_ROW = 28;
// px a caption line takes
const PREVIEW_LINE = 14;

class CharacterPreview extends UIElement {
  constructor(options) {
    super({ ...options, interactive: false });
    this.look = options.look;
    this.background = options.background ?? null;
    // which of PREVIEW_TURNS it's facing, or null to face the mouse
    this.turn = options.turnable ? 0 : null;
  }

  // the arrow buttons that turn it, to add to the ui with it. they sit under its feet, above its caption
  turnButtons(group) {
    const [w, h] = [22, 18];
    const y = this.y + this.h - this.look().caption.length * PREVIEW_LINE - PREVIEW_TURN_ROW;
    const middle = Math.round(this.x + this.w / 2);
    const turn = (by) => { this.turn = (this.turn + by + PREVIEW_TURNS.length) % PREVIEW_TURNS.length; };
    return [['back', -1, middle - w - 3], ['forward', 1, middle + 3]].map(([bits, by, x]) => new LookButton({ x, y, w, h, kind: 'arrow', bits, group, visible: false, onClick: () => turn(by) })); // uilook.js
  }

  draw() {
    const { settings, worn = [], caption = [] } = this.look();
    const { x, y, w, h } = this;
    const lineHeight = PREVIEW_LINE;
    const textH = caption.length * lineHeight;
    // room at the bottom for the caption, and the arrows above it
    const bottomH = textH + (this.turn === null ? 0 : PREVIEW_TURN_ROW);
    // its picture (art.js), or the game's well (uilook.js) when it has a background setting and the
    // editor's (editor.js) when it doesn't
    if (!drawArtBox(this.background && uiArt(this.background), x, y, w, h)) {
      if (this.background) drawWell(x, y, w, h);
      else {
        strokeWeight(1);
        fill(EDITOR_COLOURS.well);
        stroke(EDITOR_COLOURS.edge);
        rect(x, y, w, h, 6);
      }
    }

    // as big as fits, in whole steps so pixel art stays square. a picture can be bigger than the body
    // (drawCharacter() in character.js), so whichever's bigger has to fit
    const size = characterDrawnSize(settings); // character.js
    const zoom = Math.max(1, Math.floor(Math.min((h - bottomH - 28) / Math.max(settings.height, size?.h ?? 0), (w - 20) / Math.max(settings.width, size?.w ?? 0))));
    const cx = Math.round(x + w / 2);
    const cy = Math.round(y + (h - bottomH) / 2);
    // a shadow on the floor under its feet
    const feetY = cy + (settings.height * zoom) / 2;
    pxDisc(cx, feetY, Math.round((settings.width * zoom * 0.7) / UI_PX), Math.round((3 * zoom) / UI_PX), color(0, 0, 0, 110)); // uilook.js
    const facing = this.turn === null ? directionFromAngle(Math.atan2(Input.mouse.y - cy, Input.mouse.x - cx)) : PREVIEW_TURNS[this.turn]; // utils.js
    push();
    translate(cx, cy);
    scale(zoom);
    // standing still, its idle animation playing
    drawCharacter(settings, 0, 0, { facing, worn, time: millis() / 1000 });
    pop();

    noStroke();
    fill(this.background ? uiLook().dimText : EDITOR_COLOURS.dimText);
    setText(11, BOLD, CENTER, CENTER);
    // lower with arrows, to fit them in without a smaller picture
    const captionTop = y + h - textH - 6;
    caption.forEach((words, i) => text(fitText(words, w - 8), cx, captionTop + (i + 0.5) * lineHeight));
  }
}

// ---------- the inventory screen ----------

// in screen px (the slots use HOTBAR_LAYOUT): padding round the edge, the headings along the top, the
// label above the hotbar row, the hint along the bottom, the picture of you between the equipment
// columns and the space either side of it, the gap between the equipment and the bag (with a line
// down the middle), and the gap between a chest's box and yours
const INVENTORY_LAYOUT = {
  pad: 16,
  titleHeight: 40,
  labelHeight: 24,
  hintHeight: 40,
  previewWidth: 136,
  previewGap: 8,
  sectionGap: 33,
  storageGap: 10,
};

// the clock on the top right of your box: an arched window of the sky with the sun or moon crossing it, and the
// time on a plate under it, which sits over the box's edge. in ui pixels (UI_PX): how wide the window is, the
// plate's height and how much of that hangs down onto the box, and how far the sun and moon swing
const DAY_CLOCK = { w: 31, plate: 9, hang: 3, swing: 9, rise: 10 };

// the sky in its window through the day, top and bottom, [r, g, b] 0 to 1, and how far the stars are out. for
// skyHour() (lightkinds.js). cleaner than the real sky, which is mud this small as day turns to dusk
const CLOCK_SKY = {
  hours: [
    { hour: 0, top: [0.05, 0.08, 0.2], low: [0.13, 0.18, 0.36], stars: 1 },
    { hour: 4.5, top: [0.05, 0.08, 0.2], low: [0.13, 0.18, 0.36], stars: 1 },
    { hour: 5.7, top: [0.36, 0.34, 0.58], low: [0.94, 0.62, 0.6], stars: 0.2 },
    { hour: 6.6, top: [0.5, 0.64, 0.86], low: [1, 0.82, 0.66], stars: 0 },
    { hour: 8, top: [0.42, 0.68, 0.93], low: [0.75, 0.88, 0.97], stars: 0 },
    { hour: 15.5, top: [0.42, 0.68, 0.93], low: [0.75, 0.88, 0.97], stars: 0 },
    { hour: 17, top: [0.55, 0.62, 0.82], low: [1, 0.8, 0.5], stars: 0 },
    { hour: 18.2, top: [0.55, 0.36, 0.58], low: [1, 0.56, 0.42], stars: 0 },
    { hour: 19.5, top: [0.18, 0.17, 0.38], low: [0.5, 0.32, 0.52], stars: 0.5 },
    { hour: 21, top: [0.05, 0.08, 0.2], low: [0.13, 0.18, 0.36], stars: 1 },
    { hour: 24, top: [0.05, 0.08, 0.2], low: [0.13, 0.18, 0.36], stars: 1 },
  ],
};

// the clock somewhere it can't tell the time (a world's timeless, worlds.js): dust in the window, a sun that sets off one
// way and thinks better of it, and ??? on the plate. every so often (every, seconds) it has another go: hours there aren't,
// rattling past until each place gives up in turn (tries). and what the hint strip says, a new one each go
const LOST_CLOCK = {
  top: [0.5, 0.43, 0.35],
  low: [0.83, 0.71, 0.52],
  every: 7,
  tries: 1.1,
  says: ['Late afternoon. Still', 'Ask again later. Or earlier', 'A while after everyone left', "It's checking", 'Sometime, probably'],
};

// what's on its plate, seconds in
function lostTime(seconds) {
  const into = seconds % LOST_CLOCK.every;
  if (into >= LOST_CLOCK.tries) return '???';
  const digit = (i) => Math.floor(lightHash(Math.floor(seconds * 11), i) * 10); // lightkinds.js
  return [0, 1, 2].map((i) => (into > LOST_CLOCK.tries * (0.5 + i * 0.25) ? '?' : digit(i))).join('');
}

// the window's gold frame, as drawBits() rows: half a locket (locketBits() in hud.js) with sides going straight
// down to the plate, and nothing where the sky shows
let clockFrame = null;
function clockFrameBits() {
  return clockFrame ??= locketBits(DAY_CLOCK.w).slice(0, Math.ceil(DAY_CLOCK.w / 2)).map((row) => row.replace(/w/g, '.'));
}

class DayClock extends UIElement {
  constructor(panel) {
    const u = UI_PX;
    const w = (DAY_CLOCK.w + 2) * u;
    super({ x: panel.bagRight - w, y: panel.y, w, h: (Math.ceil(DAY_CLOCK.w / 2) + DAY_CLOCK.plate) * u, group: 'inventory', visible: false });
    this.panel = panel;
  }

  draw() {
    const c = uiLook(); // uilook.js
    const u = UI_PX;
    const { panel, w } = this;
    // on the box's top edge, which is lower in the folder style, under its tabs
    this.y = panel.y + (uiStyle() === 'folder' && !uiArt('panel') ? FOLDER_TAB : 0) + DAY_CLOCK.hang * u - this.h;
    const { x, y } = this;
    const frame = clockFrameBits();
    const hour = Lighting.hourOn(worldMap);
    const sky = skyHour(CLOCK_SKY, hour);
    const lost = worldOf(worldMap).timeless; // worlds.js
    const seconds = millis() / 1000;
    const [skyTop, skyLow] = lost ? [LOST_CLOCK.top, LOST_CLOCK.low] : [sky('top'), sky('low')];
    const rows = frame.length;
    const left = x + u;
    const blend = (a, b, t) => a.map((v, i) => (v + (b[i] - v) * t) * 255);
    // the sky, in bands two ui pixels tall, inside the frame's gold
    noStroke();
    frame.forEach((row, j) => {
      const side = row.search(/[^.]/) + 1;
      fill(...blend(skyTop, skyLow, (Math.floor(j / 2) * 2) / rows));
      rect(left + side * u, y + j * u, (DAY_CLOCK.w - side * 2) * u, u);
    });
    fill(255, 255, 255, lost ? 0 : 200 * sky('stars'));
    for (const [i, j] of [[8, 7], [13, 4], [20, 5], [23, 10], [11, 11], [17, 9]]) rect(left + i * u, y + j * u, u, u);
    // up at 6 and down at 18, and the moon the other way round, like skyAt()'s (lighting.js)
    const day = lost || (hour >= 6 && hour < 18);
    const across = Math.PI * (lost ? 0.5 + 0.2 * Math.sin(seconds * 0.5) + 0.14 * Math.sin(seconds * 1.3) : ((hour + 18) % 12) / 12);
    const bits = UI_BITS[day ? 'sun' : 'moon'];
    const middle = (DAY_CLOCK.w - bits[0].length) / 2;
    drawBits(bits, left + Math.round(middle - Math.cos(across) * DAY_CLOCK.swing) * u, y + Math.round(rows - 1 - Math.sin(across) ** 0.7 * DAY_CLOCK.rise) * u, day ? '#ffe07a' : '#f4efdc');
    // hills it goes down behind, dark against the sky
    fill(...blend(skyLow, [0.1, 0.16, 0.12], 0.6));
    for (let i = 2; i < DAY_CLOCK.w - 2; i++) {
      const tall = Math.round(2.2 + Math.sin(i * 0.42 + 0.6) * 1.1);
      rect(left + i * u, y + (rows - tall) * u, u, tall * u);
    }
    drawBits(frame, left, y, { o: c.outline, l: c.accentLight, a: c.accent, e: c.accentEdge });

    // the plate, like the purse's tag (hud.js), with the time in its middle
    const top = y + rows * u;
    const h = DAY_CLOCK.plate * u;
    fill(c.shadow);
    rect(x + u, top + h, w - u * 2, u);
    pxBox(x, top, w, h, c.outline, c.face);
    fill(c.light);
    rect(x + u, top + u, w - u * 2, u);
    fill(c.shade);
    rect(x + u, top + h - u * 2, w - u * 2, u);
    const digits = [...(lost ? lostTime(seconds) : formatHour(hour))].map((letter) => UI_LETTERS[letter]); // debug.js
    const wide = digits.reduce((sum, letter) => sum + letter[0].length + 1, -1);
    let at = x + Math.floor((w / u - wide) / 2) * u;
    for (const letter of digits) {
      drawBits(letter, at, top + u * 2, c.text);
      at += bitsSize(letter).w + u;
    }
  }
}

// the panel behind the inventory screen's slots. it's a ui element so clicks on it never reach the game.
// equipmentMiddle and bagMiddle are the x of the middle of each side, and split the line between them
class InventoryPanel extends UIElement {
  constructor(options) {
    super(options);
    this.equipmentMiddle = options.equipmentMiddle;
    this.bagMiddle = options.bagMiddle;
    this.split = options.split;
    this.bagLeft = options.bagLeft;
    this.bagRight = options.bagRight;
  }

  draw() {
    const { titleHeight, hintHeight } = INVENTORY_LAYOUT;
    const c = uiLook(); // uilook.js
    drawTitledPanel(this.x, this.y, this.w, this.h, titleHeight, [['Equipment', this.equipmentMiddle], ['Inventory', this.bagMiddle]]);
    // the line between what you're wearing and what you're carrying
    drawDivider(this.split, this.y + titleHeight, this.y + this.h - hintHeight);

    // above the hotbar row (which is the bottom row)
    noStroke();
    fill(c.dimText);
    setText(11, BOLD, LEFT, BOTTOM);
    text('Hotbar', this.bagLeft, this.y + this.h - hintHeight - HOTBAR_LAYOUT.slotSize - 4);

    // what's under the mouse, or how it works, under a line across the bottom, in the space between
    // it and the folder style's shaded bottom edge (6 px)
    const groove = this.y + this.h - hintHeight + 10;
    drawGroove(this.x + INVENTORY_LAYOUT.pad, groove, this.w - INVENTORY_LAYOUT.pad * 2);
    fill(c.dimText);
    setText(11, NORMAL, CENTER, CENTER);
    text(InventoryScreen.hint(), this.x + this.w / 2, Math.round((groove + 4 + this.y + this.h - 6) / 2));
  }
}

// opened with E or I. shows every slot: what you're wearing down either side of a picture of you on
// the left, and the bag with the hotbar underneath on the right. opening a chest (StorageObjects) shows
// it with the chest's box above. the game keeps going but the player stands still (sketch.js)
const InventoryScreen = {
  active: false,
  // whose it is (init()) and their inventory
  player: null,
  inventory: null,
  // the ItemSlot being dragged from (yours or a chest's), or null
  dragging: null,
  // whether it's left its slot yet (update()), and if Shift was held when it was pressed
  lifted: false,
  quick: false,
  // the mouse button dragging it, how many of a counted stack go with it (0 for things that aren't
  // counted), and how far the wheel has turned towards one more or fewer (HOTBAR_SCROLL_STEP)
  button: 'left',
  amount: 0,
  scrolled: 0,
  // the chest (or other object with storage) that's open, or null
  storage: null,
  // the top of the box where init() put it, and how many px it's been moved down to make room for a
  // chest's box
  top: 0,
  shifted: 0,

  // called once from setup() with the player. makes the panel, the picture and the slots, hidden to
  // start with
  init(player) {
    const inventory = player.inventory;
    this.player = player;
    this.inventory = inventory;
    const { slotSize: size, gap } = HOTBAR_LAYOUT;
    const { pad, titleHeight, labelHeight, hintHeight, previewWidth, previewGap, sectionGap } = INVENTORY_LAYOUT;
    const bagRows = Math.ceil(BAG_SIZE / HOTBAR_SIZE);
    // equipment goes in two columns, the left one getting the odd one out
    const equipmentRows = Math.ceil(inventory.equipment.length / 2);

    const equipmentW = size * 2 + previewWidth + previewGap * 2;
    const bagW = HOTBAR_SIZE * size + (HOTBAR_SIZE - 1) * gap;
    const contentH = Math.max(equipmentRows * (size + gap) - gap, bagRows * (size + gap) - gap + labelHeight + size);
    const w = pad + equipmentW + sectionGap + bagW + pad;
    const h = titleHeight + contentH + hintHeight;
    const left = Math.round((GAME_W - w) / 2);
    const top = Math.round((GAME_H - h) / 2);
    this.top = top;
    const contentTop = top + titleHeight;
    const bagLeft = left + pad + equipmentW + sectionGap;
    // added first so everything else draws on top of it
    const panel = UI.add(new InventoryPanel({
      x: left, y: top, w, h, group: 'inventory', visible: false,
      equipmentMiddle: left + pad + equipmentW / 2, bagMiddle: bagLeft + bagW / 2, split: bagLeft - sectionGap / 2, bagLeft, bagRight: bagLeft + bagW,
    }));
    UI.add(new DayClock(panel));
    const preview = UI.add(new CharacterPreview({
      x: left + pad + size + previewGap, y: contentTop, w: previewWidth, h: contentH, group: 'inventory', visible: false, background: 'characterPreview', turnable: true,
      look: () => ({ settings: player.settings, worn: player.worn(), caption: [`${Math.ceil(player.health)} / ${player.maxHealth} health`] }),
    }));
    preview.turnButtons('inventory').forEach((button) => UI.add(button));

    const slot = (i, x, y, onClick = null) => UI.add(new ItemSlot({ x, y, w: size, h: size, group: 'inventory', visible: false, inventory, slot: i, onClick }));
    // the bag rows go left to right, and the hotbar goes along the bottom
    const hotbarTop = contentTop + contentH - size;
    for (let i = 0; i < inventory.carrying; i++) {
      const onHotbar = i < HOTBAR_SIZE;
      const bagSlot = i - HOTBAR_SIZE;
      const col = onHotbar ? i : bagSlot % HOTBAR_SIZE;
      const y = onHotbar ? hotbarTop : contentTop + Math.floor(bagSlot / HOTBAR_SIZE) * (size + gap);
      // clicking a hotbar slot picks it, same as the real hotbar, unless Shift's moving what's in it
      slot(i, bagLeft + col * (size + gap), y, onHotbar ? () => { if (!Input.shift) inventory.select(i); } : null);
    }
    // equipment down the left of the picture, then down the right
    inventory.equipment.forEach((_, n) => {
      const onRight = n >= equipmentRows;
      const x = left + pad + (onRight ? size + previewGap * 2 + previewWidth : 0);
      slot(inventory.carrying + n, x, contentTop + (n % equipmentRows) * (size + gap));
    });
  },

  // the words along the bottom: what the item under the mouse is (and where it's worn), what an empty
  // equipment slot is for, or how it works
  hint() {
    const slot = this.hoveredSlot();
    const item = slot?.item;
    const dragged = this.dragging?.item;
    const load = dragged && gunsFor(dragged.type) ? `drop on the ${gunsFor(dragged.type).toLowerCase()} to load` : ''; // items.js
    if (dragged?.count > 1) return `${this.amount} of ${dragged.count}, wheel for more or fewer${load ? `, ${load}` : ''}`;
    if (load) return `Drop it on the ${gunsFor(dragged.type).toLowerCase()} to load it`;
    const ammo = ITEM_TYPES[item?.type.ammo]?.label.toLowerCase();
    if (ammo) return item.loaded ? `${item.type.label}: right click to take the ${ammo} out` : `${item.type.label}: drop ${ammo} on it to load it`;
    if (item?.count > 1) return `${item.type.label}: right drag for half, Shift drag for one`;
    if (item) return item.type.wear ? `${item.type.label} (${WEAR_PLACES[item.type.wear]})` : item.type.label;
    const equipment = slot?.inventory.equipmentAt(slot.slot);
    if (equipment) return `${equipment.label}: drag something you wear there into it`;
    if (UI.hovered instanceof DayClock) {
      if (worldOf(worldMap).timeless) return LOST_CLOCK.says[Math.floor(millis() / 1000 / LOST_CLOCK.every) % LOST_CLOCK.says.length];
      const hour = Lighting.hourOn(worldMap);
      return `${dayPart(hour).name}, ${formatHour(hour)}`; // worlds.js
    }
    if (this.storage) return 'Drag or Shift click items between the boxes, drag outside to drop';
    return 'Drag or Shift click to move or wear things, drag outside to drop';
  },

  // the slot under the mouse, yours or the chest's, or null
  hoveredSlot() {
    const el = UI.hovered;
    return el instanceof ItemSlot && (el.group === 'inventory' || el.group === 'storage') ? el : null;
  },

  // the real hotbar hides while this is open, since its row is in the box anyway. storage is the
  // chest (or other object with storage) to show above it, or null
  show(open, storage = null) {
    // a chest's lid, or your bag rustling. not when dying closes it (deathscreen.js)
    if (open !== this.active && !this.player.dead) {
      const chest = open ? storage : this.storage;
      uiSound(chest ? (open ? 'storage-open' : 'storage-close') : (open ? 'ui-bag-open' : 'ui-bag-close')); // sound.js
    }
    this.active = open;
    this.dragging = null;
    this.storage = open ? storage : null;
    UI.showGroup('inventory', open);
    Hotbar.show(!open);
    // back how init() made it, without the last chest's box
    UI.removeGroup('storage');
    this.moveBy(-this.shifted);
    if (this.storage) this.addStorageBox(this.storage);
  },

  moveBy(dy) {
    for (const el of UI.group('inventory')) el.y += dy;
    this.shifted += dy;
  },

  // a box of the chest's slots above yours. it's made fresh each time since every kind can have its
  // own number of slots (STORAGE_DEFAULTS in objects.js). the two boxes get centred together, so yours
  // moves down to make room
  addStorageBox(obj) {
    const { slotSize: size, gap } = HOTBAR_LAYOUT;
    const { pad, titleHeight, storageGap } = INVENTORY_LAYOUT;
    const { label, columns } = OBJECT_TYPES[obj.type].storage;
    const inventory = obj.inventory;
    const cols = Math.min(columns, inventory.size);
    const rows = Math.ceil(inventory.size / cols);
    const w = pad * 2 + cols * (size + gap) - gap;
    const h = titleHeight + rows * (size + gap) - gap + pad;
    const shift = Math.round((h + storageGap) / 2);
    this.moveBy(shift);
    const left = Math.round((GAME_W - w) / 2);
    const top = this.top + shift - storageGap - h;
    UI.add(new StoragePanel({ x: left, y: top, w, h, group: 'storage', label }));
    for (let i = 0; i < inventory.size; i++) {
      UI.add(new ItemSlot({
        x: left + pad + (i % cols) * (size + gap), y: top + titleHeight + Math.floor(i / cols) * (size + gap), w: size, h: size,
        group: 'storage', inventory, slot: i,
      }));
    }
  },

  // every frame while it's open, after UI.update() (ui.js) has found which element the mouse is over.
  // map and player are for when you drop something out of the box
  update(map, player) {
    const hovered = this.hoveredSlot();

    const item = hovered?.item;

    // right click a loaded gun (yours or a chest's) to take its ammo out, into your bag
    if (!this.dragging && item?.loaded && Input.buttonsPressed.has('right')) this.unload(item);
    // press on an item to start dragging it: left takes all of it, right half a stack (anything else
    // right click does nothing), Shift one of a stack. it's lifted (with a sound) once it leaves its
    // slot, so just clicking one (picking a hotbar slot) is quiet
    else if (!this.dragging && item) {
      const button = ['left', 'right'].find((b) => Input.buttonsPressed.has(b) && (b === 'left' || item.count));
      if (button) {
        this.dragging = hovered;
        this.button = button;
        this.lifted = false;
        this.quick = button === 'left' && Input.shift;
        this.scrolled = 0;
        this.amount = !item.count ? 0 : Input.shift ? 1 : button === 'right' ? Math.ceil(item.count / 2) : item.count;
      }
    }
    if (this.dragging && !this.lifted && hovered !== this.dragging) {
      this.lifted = true;
      uiSound('ui-pick'); // sound.js
    }
    if (this.dragging?.item?.count) this.wheelAmount(this.dragging.item);

    // when you let go: a Shift click sends it across (quickMove()), over a slot (yours or the chest's) it
    // goes in, outside the boxes but over the game it drops, and anywhere else it just goes back
    if (this.dragging && Input.buttonsReleased.has(this.button)) {
      if (this.quick && !this.lifted) this.quickMove(this.dragging);
      else if (hovered) this.putIn(hovered);
      else if (UI.hovered === null && Input.mouse.inside) Drops.toss(map, player, this.lift());
      this.dragging = null;
    }
    // money out of a chest, however it got into your slots, goes in your purse
    const money = player.inventory.slots.findIndex((had) => had?.type.money);
    if (money !== -1) player.takeDubloons(player.inventory.take(money).type.money);
    // like if focus was lost mid drag (so the release never got seen), or Q dropped it
    if (!Input.buttonsHeld.has(this.button) || !this.dragging?.item) this.dragging = null;
  },

  // the wheel turned while dragging a stack: up for one more of it, down for one fewer
  wheelAmount(item) {
    if (Input.wheel !== 0 && Math.sign(Input.wheel) !== Math.sign(this.scrolled)) this.scrolled = 0;
    this.scrolled += Input.wheel;
    if (Math.abs(this.scrolled) < HOTBAR_SCROLL_STEP) return;
    const amount = Math.max(1, Math.min(item.count, this.amount - Math.sign(this.scrolled)));
    this.scrolled = 0;
    if (amount === this.amount) return;
    this.amount = amount;
    uiSound('ui-tick');
  },

  // how many of the dragged stack stay in its slot, 0 when it's all going (or isn't counted)
  leftBehind() {
    const count = this.dragging?.item?.count;
    return count ? count - Math.min(this.amount, count) : 0;
  },

  // what's being dragged, out of its slot: the part of a stack split off it, or the whole thing
  lift() {
    const { inventory, slot, item } = this.dragging;
    return this.leftBehind() ? splitItem(item, this.amount) : inventory.take(slot); // items.js
  },

  // let go over a slot (yours or the chest's): ammo loads the gun there, a stack joins its own kind,
  // and anything else swaps with what's there. a part of a stack only goes in an empty slot. a clink
  // for putting something on or ammo in, a thud for anywhere else, and a no for what doesn't fit.
  // let go on its own slot it just stays
  putIn(slot) {
    const from = this.dragging;
    const item = from.item;
    const there = slot.item;
    if (slot === from) return;
    if (takesAmmo(there, item)) { // items.js
      loadGun(there, this.lift());
      uiSound('ui-equip');
    } else if (item.count && there?.type === item.type) {
      there.count += this.lift().count;
      uiSound('ui-place');
    } else if (this.leftBehind()) {
      const fits = !there && slot.inventory.fits(slot.slot, item);
      if (fits) slot.inventory.slots[slot.slot] = this.lift();
      uiSound(fits ? 'ui-place' : 'ui-deny');
    } else {
      const moved = from.inventory.swapWith(from.slot, slot.inventory, slot.slot);
      uiSound(!moved ? 'ui-deny' : slot.inventory.equipmentAt(slot.slot) ? 'ui-equip' : 'ui-place');
    }
  },

  // a Shift click on a slot (yours or the chest's): what's in it goes to the other box if a chest's open. with
  // none, something worn comes off, something to wear goes on if there's a slot free for it, and the
  // rest swaps between the hotbar and the bag. a no if there's no room
  quickMove({ inventory, slot, item }) {
    const yours = this.inventory;
    const free = yours.equipment.findIndex((place, i) => place.wear === item.type.wear && !yours.slots[yours.carrying + i]);
    let moved = true;
    let sound = 'ui-place';
    if (this.storage) moved = (inventory === yours ? this.storage.inventory : yours).add(item);
    else if (inventory.equipmentAt(slot)) moved = yours.add(item);
    else if (free !== -1) {
      yours.slots[yours.carrying + free] = item;
      sound = 'ui-equip';
    } else moved = slot < HOTBAR_SIZE ? yours.add(item, HOTBAR_SIZE) : yours.add(item, 0, HOTBAR_SIZE);
    if (moved) inventory.take(slot);
    uiSound(moved ? sound : 'ui-deny');
  },

  // the gun's ammo into your inventory, joining a stack of it there, or a no if there's no room
  unload(gun) {
    if (!this.inventory.add(gun.loaded)) {
      uiSound('ui-deny');
      showMessage(`No room for the ${gun.loaded.type.label.toLowerCase()}, your inventory is full`); // hud.js
      return;
    }
    gun.loaded = null;
    uiSound('ui-pick');
  },

  // the dragged item under the mouse, or a card about what's under it: the item in a slot, or what an
  // empty equipment slot is for. drawn after UI.draw() so it's on top
  drawDragged() {
    const slot = this.hoveredSlot();
    if (!this.dragging && slot) {
      const item = slot.item;
      const equipment = slot.inventory.equipmentAt(slot.slot);
      if (item) drawItemCard({ title: item.type.label, colour: itemRarity(item).colour, ...itemFacts(item.type, item) }, Input.mouse.x, Input.mouse.y); // items.js
      else if (equipment) drawItemCard({ title: equipment.label, notes: ['Nothing worn here yet'] }, Input.mouse.x, Input.mouse.y);
    }
    if (!this.dragging) return;
    const size = slotIconSize(this.dragging.item);
    drawItemIcon(this.dragging.item, Input.mouse.x - size / 2, Input.mouse.y - size / 2, size);
    const count = this.amount || slotCount(this.dragging.item);
    if (count !== undefined) drawCount(count, Input.mouse.x + size / 2, Input.mouse.y + size / 2);
  },
};

// the item card (drawItemCard()), all in game px. its words are the small size of GAME_FONT, like the
// menus' (setText() in utils.js): capitals about cap tall and small letters xHeight, to the nearest ui
// pixel (UI_PX), which everything's spaced in:
//   line     baseline to baseline inside a part
//   pad      the box's edge to the words, all the way round (to the top of the capitals and the last
//            baseline)
//   section  from a part's last baseline to the line between parts, and from the line to the next
//            part's capitals
//   mark     the column the rarity dot and the notes' squares sit in, then indent to their words
//   minW, maxW  how narrow and wide the card gets. it fits its words, and notes wrap past maxW
//   gap      how far it sits from the mouse
const ITEM_CARD = {
  size: 12, cap: 10, xHeight: 8,
  line: 16, pad: 10, section: 6, mark: 8, indent: 14,
  minW: 150, maxW: 310, gap: 16,
};

// a card beside the mouse at mx, my: its title, then (if it has a kind) a dot of colour (the item's
// rarity) with its kind, its rows (names on the left, values on the right) and its notes, each with a
// square in front (itemFacts() in items.js). a gun's ammo slot goes along the bottom, like a slot in
// the inventory, with what's in it and what to do beside it: the ammo it takes is faded in an empty
// one. parts with nothing in them are left out. it flips to the mouse's left near the edge of the
// screen
function drawItemCard({ title, kind = null, colour = null, rows = [], notes = [], ammo = null }, mx, my) {
  const { size, cap, xHeight, line, pad, section, mark, indent, minW, maxW, gap } = ITEM_CARD;
  const c = uiLook(); // uilook.js
  setText(size, NORMAL, LEFT, BASELINE, GAME_FONT);
  const titleW = textWidth(title);
  const slot = HOTBAR_LAYOUT.slotSize;
  const ammoName = ammo?.type.label.toLowerCase();
  const ammoWords = !ammo ? [] : ammo.item ? [`${ammo.item.count} ${ammoName}`, 'Right click to take out'] : ['Empty', `Drop ${ammoName} on it to load`];

  // as wide as its widest line, then the notes wrapped to fit
  const widest = Math.max(
    titleW,
    kind ? indent + textWidth(kind) : 0,
    ...rows.map(([name, value]) => textWidth(name) + pad * 2 + textWidth(value)),
    ...notes.map((note) => indent + textWidth(note)),
    ...ammoWords.map((words) => slot + pad + textWidth(words)),
  );
  const w = Math.min(maxW, Math.max(minW, widest + pad * 2));
  const lines = notes.map((note) => wrapText(note, w - pad * 2 - indent));

  // the baselines down the card, from its top, and the lines between its parts
  const after = (baseline) => baseline + section + UI_PX * 2 + section + cap;
  const name = pad + cap;
  const kindLine = name + line;
  let last = kind ? kindLine : name;
  const grooves = [];
  const part = (count) => {
    grooves.push(last + section);
    const first = after(last);
    last = first + (count - 1) * line;
    return first;
  };
  const firstRow = rows.length ? part(rows.length) : 0;
  const firstNote = notes.length ? part(lines.flat().length) : 0;
  // the slot's top, under a line like a part, and its words' first baseline, centred beside it
  let ammoTop = 0;
  if (ammo) {
    grooves.push(last + section);
    ammoTop = last + section + UI_PX * 2 + section;
  }
  const ammoLine = ammoTop + Math.round((slot - line - cap) / 2 / UI_PX) * UI_PX + cap;
  const h = ammo ? ammoTop + slot + pad : last + pad;
  const x = mx + gap + w <= GAME_W - UI_PX * 2 ? mx + gap : mx - gap - w;
  const y = Math.max(UI_PX * 2, Math.min(my, GAME_H - h - UI_PX * 4));
  const [left, top] = [x, y].map((v) => Math.round(v / UI_PX) * UI_PX);
  const right = left + w - pad;
  const say = (words, colour, wx, baseline, align = LEFT) => {
    fill(colour);
    textAlign(align, BASELINE);
    text(words, wx, top + baseline);
  };

  drawLookBox(left, top, w, h, false);
  noStroke();
  say(title, c.text, left + pad, name);
  if (kind) {
    pxBox(left + pad, top + kindLine - xHeight, mark, xHeight, c.outline, colour);
    say(kind, c.dimText, left + pad + indent, kindLine);
  }
  for (const groove of grooves) drawGroove(left + pad, top + groove, w - pad * 2);
  rows.forEach(([label, value], i) => {
    say(label, c.dimText, left + pad, firstRow + i * line);
    say(value, c.text, right, firstRow + i * line, RIGHT);
  });

  // each note's square is centred on the small letters, and its wrapped lines line up after it
  const square = UI_PX * 2;
  let baseline = firstNote;
  for (const noteLines of lines) {
    fill(c.accent);
    rect(left + pad + (mark - square) / 2, top + baseline - (xHeight + square) / 2, square, square);
    noteLines.forEach((words, i) => say(words, c.text, left + pad + indent, baseline + i * line));
    baseline += noteLines.length * line;
  }

  if (!ammo) return;
  const [sx, sy] = [left + pad, top + ammoTop];
  if (!drawArtBox(uiArt('slot'), sx, sy, slot, slot)) drawSlotBox(sx, sy, slot, slot); // art.js, uilook.js
  const shown = { type: ammo.type };
  const icon = slotIconSize(shown);
  push();
  if (!ammo.item) drawingContext.globalAlpha *= 0.3;
  drawItemIcon(shown, sx + (slot - icon) / 2, sy + (slot - icon) / 2, icon);
  pop();
  if (ammo.item) drawCount(ammo.item.count, sx + slot - UI_PX * 2, sy + slot - UI_PX * 3);
  setText(size, NORMAL, LEFT, BASELINE, GAME_FONT);
  noStroke();
  say(ammoWords[0], c.text, sx + slot + pad, ammoLine);
  say(ammoWords[1], c.dimText, sx + slot + pad, ammoLine + line);
}

// ---------- items on the ground ----------

// how close in px the middle of your feet has to be to pick something up
const PICKUP_RANGE = 28;
// an item's picture on the ground: money's can be its own
function dropArt(item) {
  return getArt(item.type.groundImage ?? item.type.image, 'item', item.type.name);
}

// how big an item on the ground is drawn, px: its picture at ART_SCALE (config.js), so every pixel
// is the same size as the world's (10 px icons at 20, 16 px ones at 32)
function dropSize(item) {
  const art = dropArt(item);
  return (artLoaded(art) ? frameSize(art).w : 10) * ART_SCALE;
}
// how many px from the middle of your feet a drop gets thrown towards where you're aiming. it's far
// enough to clear your body when you throw upwards
const DROP_DISTANCE = 48;
// some randomness so things dropped from the same spot don't pile up: up to angle degrees either side
// of where you're aiming, and up to distance px short of DROP_DISTANCE
const DROP_SPREAD = {
  angle: 35,
  distance: 20,
};
// how many px a drop tries to land away from other drops, about the width of an item
const DROP_GAP = 20;
// seconds it spends in the air
const THROW_TIME = 0.4;
// how many px a throw arcs up above the straight line from the player's middle to the ground
const THROW_HEIGHT = 24;
// a drop that lands in a liquid (liquid, tiles.js) splashes (Surface.plop() in surface.js), then sinks
// to the bottom, or floats if its item does (floats, items.js). still there to pick up either way
const DROP_LIQUID = {
  // seconds a sinking one takes to go under, and px it goes down the screen
  sinkTime: 0.7,
  sinkDepth: 6,
  // bubbles off a sunk one (a ring on the surface): about every bubbleEvery seconds for its first
  // bubbleFor, and in liquids you can't see into (lava, See through 0) every hiddenEvery for good, so
  // you can still find it
  bubbleEvery: 0.45,
  bubbleFor: 2.5,
  hiddenEvery: 3,
  // a floating one: how much of it's under, a part of its size
  floatSunk: 0.35,
};

// money (an item's money, items.js), like the dubloons enemies drop (Drops.spill())
const DUBLOONS = {
  // seconds they're in the air for, the part of that they first hit the ground at, and px they bounce
  time: 0.6,
  bounceAt: 0.6,
  bounce: 9,
  // how far from the middle of whatever dropped them they land, px
  spread: [14, 42],
  // px they try to land from each other, a bit more than a coin
  gap: 22,
  // px off the ground they turn at, and how far they bob
  hover: 1,
  bob: 1,
  // they fly to you from this near, px, getting faster by pull (px/s each second) up to top, till they're got
  // this near
  near: 76,
  pull: 1100,
  top: 480,
  got: 12,
  // at least this many seconds between two, so a pile's a run of notes rather than one clank
  every: 0.07,
  // each one you get within streak seconds of the last plays the next note of a little jig (notes above the
  // first), and it starts again after that
  streak: 1.2,
  tune: [0, 4, 7, 4, 9, 7, 12, 9, 14, 12, 16, 12, 19, 16, 12, 7],
};

// items on the ground. each map keeps its own in map.drops (tilemap.js) until you reload. they're
// progress like map.characters, so Export never saves map.drops. items placed in the editor are design
// as well: each is also in map.items, which Export saves, and Drops.restock() puts them on the ground
// (restock() below).
// each one is { item, x, y, ready, from, flight, placed }. x, y is where it is or where it'll land.
// ready is false until the player has been outside PICKUP_RANGE, so you don't pick drops straight back
// up and "inventory full" only shows once each time you walk up to it, not every frame. from is where
// the throw started (under the player) and how high. flight goes from 0 to 1 while it's in the air
// (THROW_TIME), and it can't be picked up until it's landed. placed is its map.items entry if it's one
// placed in the editor. one in a liquid has liquid (the tile kind), wet (seconds it's been in) and
// bubbleIn (DROP_LIQUID)
//
// multiplayer: ready is one flag for everyone, so another player walking away readies it for the one
// stood on it (who'd then pick their own drop straight back up). it'd need to be per player, or to
// remember who dropped it. two players reaching one drop in the same frame is fine if one place
// decides who got it (whoever's updated first)
const Drops = {
  // takes the item out of the slot (of your inventory, or another like a chest's) and throws it roughly
  // where you're aiming. it tries a few random
  // spots and keeps the first one that's DROP_GAP away from other drops (or the clearest one if it's
  // crowded)
  drop(map, player, slot, inventory = player.inventory) {
    this.toss(map, player, inventory.take(slot));
  },

  // the same with an item that's already out of its slot, like part of a stack
  toss(map, player, item) {
    if (!item) return;
    uiSound('ui-toss'); // sound.js
    const best = this.clearest(map, DROP_GAP, () => this.throwSpot(map, player));
    const feet = player.feetBox();
    map.drops.push({
      item, x: best.x, y: best.y, ready: false,
      from: { x: feet.x + feet.w / 2, y: feet.y + feet.h / 2, height: feetBelowCentre(player.settings) },
      flight: 0,
    });
  },

  // the first of a few spots from pick() that's gap px from every other drop, or the clearest if none are
  clearest(map, gap, pick) {
    let best = null;
    for (let i = 0; i < 10; i++) {
      const spot = pick();
      // Infinity if there's nothing else on the ground. down a pit only if there's nowhere else (pits.js)
      spot.gap = Pits.over(map, spot.x, spot.y) ? -1 : Math.min(Infinity, ...map.drops.map((drop) => Math.hypot(drop.x - spot.x, drop.y - spot.y)));
      if (!best || spot.gap > best.gap) best = spot;
      if (best.gap >= gap) break;
    }
    return best;
  },

  // puts each item placed in the editor (map.items) on the ground in the middle of its tile, already
  // landed and ready, unless it's there already. one that doesn't exist (renamed, say) stays off the
  // ground, and Check for problems lists it (mapcheck.js). called when a map's built from its file,
  // when the editor opens (so it shows the whole design, like enemies) and when one's placed
  //
  // shortcut: one picked up comes back on a reload or when the editor opens, since there's no saving.
  // with a save game, skip the entries it says were taken here: this is the only way they reach the
  // ground
  restock(map) {
    for (const entry of map.items) {
      if (!ITEM_TYPES[entry.type] || map.drops.some((drop) => drop.placed === entry)) continue;
      const x = (entry.col + 0.5) * TILE;
      const y = (entry.row + 0.5) * TILE;
      map.drops.push({ item: createItem(entry.type), x, y, ready: true, from: null, flight: 1, placed: entry, ...this.inLiquid(map, x, y, true) });
    }
  },

  // n dubloons bursting out of something whose feet are at x, y, from height px up it, a slice of the circle each
  // so they spread out all round (Enemy.die())
  spill(map, x, y, height, n) {
    if (!ITEM_TYPES.dubloon) return;
    for (let i = 0; i < n; i++) {
      const spot = this.clearest(map, DUBLOONS.gap, () => this.landing(map, x, y, ((i + Math.random()) / n) * Math.PI * 2, randomBetween(...DUBLOONS.spread)));
      map.drops.push({ item: createItem('dubloon'), ...spot, ready: true, from: { x, y, height }, flight: 0 });
    }
  },

  // a random spot about DROP_DISTANCE from the feet, towards where you're aiming (DROP_SPREAD)
  throwSpot(map, player) {
    const angle = player.aimAngle + radians(randomBetween(-DROP_SPREAD.angle, DROP_SPREAD.angle));
    const distance = DROP_DISTANCE - randomBetween(0, DROP_SPREAD.distance);
    const feet = player.feetBox();
    return this.landing(map, feet.x + feet.w / 2, feet.y + feet.h / 2, angle, distance);
  },

  // where something thrown from x, y lands. it moves a small box using the map's collision (tilemap.js),
  // so it stops at walls and you can still reach it
  landing(map, x, y, angle, distance) {
    const box = { x: x - 4, y: y - 4, w: 8, h: 8 };
    box.x += map.moveAlongX(box, Math.cos(angle) * distance);
    box.y += map.moveAlongY(box, Math.sin(angle) * distance);
    return { x: box.x + 4, y: box.y + 4 };
  },

  // where it is on the ground right now (the shadow) and how high above it. in the air it flies from
  // the player's middle to where it lands, arcing up by THROW_HEIGHT. money bounces once on the way (DUBLOONS), and what's come up out of a pit has its own way (high)
  where(drop) {
    const t = drop.flight;
    if (t >= 1) return { x: drop.x, y: drop.y, height: drop.sunk ? -(PIT.gravity * drop.sunk ** 2) / 2 : 0 };
    if (drop.high) return Pits.popped(drop); // pits.js
    const { bounceAt, bounce } = DUBLOONS;
    const bounced = drop.item.type.money && t > bounceAt;
    // how far through the arc, or the bounce after it
    const up = !drop.item.type.money ? t : bounced ? (t - bounceAt) / (1 - bounceAt) : t / bounceAt;
    return {
      x: lerp(drop.from.x, drop.x, t),
      y: lerp(drop.from.y, drop.y, t),
      height: (bounced ? 0 : lerp(drop.from.height, 0, up)) + 4 * (bounced ? bounce : THROW_HEIGHT) * up * (1 - up),
    };
  },

  // every frame while playing: moves things being thrown, and picks up landed drops in range if
  // there's room
  update(map, player, dt) {
    player.sinceDubloon += dt;
    for (const tag of player.pickups) {
      tag.since += dt;
      tag.lit += dt;
    }
    player.pickups = player.pickups.filter(({ since }) => since < HUD.pickups.stay + HUD.pickups.slide);
    const feet = player.feetBox();
    const fx = feet.x + feet.w / 2;
    const fy = feet.y + feet.h / 2;
    map.drops = map.drops.filter((drop) => {
      if (drop.flight < 1) {
        drop.flight = Math.min(1, drop.flight + dt / (drop.high ? Pits.popTime(drop.high) : drop.item.type.money ? DUBLOONS.time : THROW_TIME));
        if (drop.flight >= 1) Object.assign(drop, this.inLiquid(map, drop.x, drop.y, false));
        return true;
      }
      // dropped down a pit, it's thrown back up (pits.js)
      if (Pits.over(map, drop.x, drop.y)) {
        drop.sunk = (drop.sunk ?? 0) + dt;
        if (this.where(drop).height > -PIT.dark) return true;
        Pits.owe(map, drop.item, drop.x, drop.y);
        return false;
      }
      this.bubble(drop, dt);
      if (drop.rest > 0) drop.rest -= dt;
      if (drop.item.type.money) return player.dead || !this.collect(map, drop, player, fx, fy, dt);
      if (Math.hypot(drop.x - fx, drop.y - fy) > PICKUP_RANGE) {
        drop.ready = true;
        return true;
      }
      // the dead don't pick things up (deathscreen.js), but throws still land
      if (!drop.ready || player.dead) return true;
      // picked it up
      if (player.inventory.add(drop.item)) {
        uiSound('ui-pickup'); // sound.js
        player.noticePickup(drop.item);
        return false;
      }
      drop.ready = false;
      uiSound('ui-deny');
      showMessage(`No room for the ${drop.item.type.label.toLowerCase()}, your inventory is full`);
      return true;
    });
  },

  // money on the ground: it flies to the feet at fx, fy once they're near, unless there's a wall between or it's
  // sunk in something, and gives true once they've got it
  collect(map, drop, player, fx, fy, dt) {
    const off = Math.hypot(fx - drop.x, fy - drop.y);
    if (off > (drop.liquid ? PICKUP_RANGE : DUBLOONS.got)) {
      const pulled = !drop.liquid && !(drop.rest > 0) && off < DUBLOONS.near && map.clearLine(drop.x, drop.y, fx, fy);
      drop.speed = pulled ? Math.min(DUBLOONS.top, (drop.speed ?? 0) + DUBLOONS.pull * dt) : 0;
      const step = Math.min(1, (drop.speed * dt) / off);
      drop.x += (fx - drop.x) * step;
      drop.y += (fy - drop.y) * step;
      return false;
    }
    if (player.sinceDubloon < DUBLOONS.every) return false;
    player.takeDubloons(drop.item.type.money);
    return true;
  },

  // what a drop landing at x, y on map is in: { liquid, wet, bubbleIn }, with a splash unless it was
  // already there (settled, placed in the editor), or {} on dry ground
  inLiquid(map, x, y, settled) {
    const liquid = map.get(map.colAt(x), map.rowAt(y));
    if (!liquid?.liquid) return { liquid: null };
    if (!settled) Surface.plop(liquid, x, y, 16, map); // surface.js
    return { liquid, wet: settled ? DROP_LIQUID.bubbleFor : 0, bubbleIn: settled ? DROP_LIQUID.hiddenEvery * Math.random() : DROP_LIQUID.bubbleEvery };
  },

  // a sunk drop's bubbles (DROP_LIQUID)
  bubble(drop, dt) {
    if (!drop.liquid || drop.item.type.floats) return;
    drop.wet += dt;
    drop.bubbleIn -= dt;
    if (drop.bubbleIn > 0) return;
    const early = drop.wet < DROP_LIQUID.bubbleFor;
    if (!early && drop.liquid.clarity > 0) {
      drop.bubbleIn = Infinity;
      return;
    }
    drop.bubbleIn = (early ? DROP_LIQUID.bubbleEvery : DROP_LIQUID.hiddenEvery) * randomBetween(0.6, 1.4);
    Surface.ringAt(drop.liquid, drop.x + randomBetween(-4, 4), drop.y + randomBetween(-2, 2), 5);
  },

  // a drop in a liquid: floating, bobbing with a ring where it meets the surface (drawInLiquid() in
  // character.js), or sunk, going down and seen through it wobbling (drawWobbling()), hidden in ones
  // you can't see into
  drawInLiquid(drop) {
    const size = dropSize(drop.item);
    const liquid = drop.liquid;
    const x = Math.round(drop.x);
    const surface = Math.round(drop.y);
    const seed = drop.x + drop.y;
    if (drop.item.type.floats) {
      const under = size * DROP_LIQUID.floatSunk;
      const y = surface - size / 2 + under;
      drawInLiquid(liquid, x, surface, size, under, Math.round(liquidBob()), () => drawOutlinedItem(drop.item, x, y, size, seed), worldMap, 'liquid');
      return;
    }
    if (liquid.clarity <= 0) return;
    const t = Math.min(1, drop.wet / DROP_LIQUID.sinkTime);
    const top = surface - size;
    push();
    worldMap.clipToLiquid({ left: x - size * 2, right: x + size * 2, top: top - size, bottom: surface + size }); // tilemap.js
    drawingContext.globalAlpha *= 1 - t * (1 - Math.min(1, liquid.clarity * 1.5));
    drawWobbling(top, size + DROP_LIQUID.sinkDepth + 4, Math.round(t * DROP_LIQUID.sinkDepth), () => {
      if (!drop.item.type.money || !drawArtBox(dropArt(drop.item), x - size / 2, top, size, size)) drawOutlinedItem(drop.item, x, top + size / 2, size, seed);
    });
    pop();
  },

  // how money's drawn right now: { x, y (its spot on the floor), up (px its bottom's above that), size, time (into
  // its spin), art }. they're each part way round their own spin
  coin(drop) {
    const { x, y, height } = this.where(drop);
    drop.turn ??= Math.random();
    const bob = drop.flight >= 1 ? Math.sin(millis() / 1000 * 3 + drop.x) * DUBLOONS.bob : 0;
    const art = dropArt(drop.item);
    return { x: Math.round(x), y: Math.round(y), up: Math.round(DUBLOONS.hover + height + bob), size: dropSize(drop.item), time: millis() / 1000 + drop.turn, art };
  },

  // money's shadows, as Lighting.layShots() takes them: each coin a disc stood on its edge, turned as far
  // round as its picture is
  shadowLines(map) {
    // none over a pit, there's no floor for it (pits.js)
    const onFloor = ({ x, y, height }) => height >= 0 && !Pits.over(map, x, y);
    return map.drops.filter((drop) => drop.item.type.money && !drop.liquid && onFloor(this.where(drop))).map((drop) => {
      const { x, y, up, size, time, art } = this.coin(drop);
      const angle = artLoaded(art) ? (artFrame(art, time) / art.frames) * Math.PI : 0;
      const turn = { x: (Math.cos(angle) * size) / 2, y: (Math.sin(angle) * size) / 2 };
      return { from: { x, y, h: up }, to: { x, y, h: up + size }, thick: size / 3, turn, owner: drop };
    });
  },

  // one drop above its shadow. it bobs up and down once it's landed. each
  // one gets drawn on its own so it can be sorted in front of or behind characters (sketch.js). world
  // positions (inside camera.begin/end). in a liquid it's drawInLiquid()
  draw(drop) {
    const { x, y, height } = this.where(drop);
    if (height < 0) Pits.drawIn(worldMap, x, y, -height, TILE, () => this.drawOut(drop)); // pits.js
    else this.drawOut(drop);
  },

  drawOut(drop) {
    const size = dropSize(drop.item);
    const landed = drop.flight >= 1;
    if (landed && drop.liquid) {
      this.drawInLiquid(drop);
      return;
    }
    if (drop.item.type.money) {
      const { x, y, up, size: across, time, art } = this.coin(drop);
      // its shadow's laid with everything else's (shadowLines()), or a plain one in picture px without the lighting
      if (typeof Lighting === 'undefined' || !Lighting.casting) {
        noStroke();
        fill(0, 0, 0, 60);
        rect(x - ART_SCALE * 4, y - ART_SCALE, ART_SCALE * 8, ART_SCALE);
        rect(x - ART_SCALE * 3, y, ART_SCALE * 6, ART_SCALE);
      }
      if (!drawArtBox(art, x - across / 2, y - up - across, across, across, time)) drawItemIcon(drop.item, x - across / 2, y - up - across, across, time);
      return;
    }
    const spot = this.where(drop);
    // + x so drops next to each other don't bob in time
    const bob = landed ? Math.sin(millis() / 1000 * 3 + drop.x) * 3 : 0;
    const x = Math.round(spot.x);
    const y = Math.round(spot.y - size / 2 - 6 - spot.height + bob);

    noStroke();
    // the shadow shrinks as it goes up
    fill(0, 0, 0, 70);
    ellipse(x, Math.round(spot.y), Math.max(4, 16 + bob - spot.height / 4), 5);
    // the seed is the landing spot, which stays the same for the whole throw, so its glints
    // don't jump about as it moves
    drawOutlinedItem(drop.item, x, y, size, drop.x + drop.y);
  },
};

// ---------- storage (chests) ----------

// the panel behind a chest's slots, with its label along the top. it's a ui element so clicks on it
// never reach the game
class StoragePanel extends UIElement {
  constructor(options) {
    super(options);
    this.label = options.label;
  }

  draw() {
    drawTitledPanel(this.x, this.y, this.w, this.h, INVENTORY_LAYOUT.titleHeight, [[this.label, this.x + this.w / 2]]); // uilook.js
  }
}

// a panel behind ui (the inventory screen, a chest's box, the pause menu): UI_ART.panel (config.js,
// art.js) stretched over it, or the drawn box (drawLookBox() in uilook.js)
function drawPanel(x, y, w, h) {
  if (drawArtBox(uiArt('panel'), x, y, w, h)) return;
  drawLookBox(x, y, w, h);
}

// objects you keep items in, like chests: object kinds with a storage setting (objects.js). each one
// on a map has its own Inventory, obj.inventory (TileMap.addObject()). E next to one opens the
// inventory screen with its box above yours. while it's open InventoryScreen.storage is it, and the
// object shows its openImage (TileMap.drawObject() in tilemap.js)
const StorageObjects = {
  // the closest one with any of its tiles in reach of your feet (closestInReach() in warps.js), so a
  // wide one opens from anywhere along it. wanted picks other objects to reach for (interact.js)
  inReach(player, map, wanted = (obj) => obj.inventory) {
    const tiles = [];
    for (const obj of map.objects) {
      if (!wanted(obj)) continue;
      const type = OBJECT_TYPES[obj.type];
      for (let col = obj.col; col < obj.col + type.width; col++) {
        for (let row = obj.row; row < obj.row + type.height; row++) tiles.push({ col, row, obj });
      }
    }
    return closestInReach(player, tiles)?.obj ?? null;
  },

  // empties it and puts in what the map says starts in it: obj.items, a name or null per slot, picked by
  // right clicking it in the editor (storageeditor.js). TileMap.addObject() does it when the map's
  // built from its file, so like placed items (Drops.restock()) what was taken is back after a reload
  //
  // shortcut: no saving, so a chest is always full again after a reload. with a save game, its saved
  // slots would go in instead of these
  fill(obj) {
    const slots = obj.inventory.slots;
    for (let i = 0; i < slots.length; i++) slots[i] = ITEM_TYPES[obj.items?.[i]] ? createItem(obj.items[i]) : null;
  },

  // its lid creaks open and shuts in InventoryScreen.show()
  //
  // multiplayer: two players can have the same chest open, and dragging moves items between the real
  // inventories straight away (InventoryScreen.update()). with a server, each drag would be a "swap
  // these two slots" asked for and checked there, since the other player might have just taken it
  open(obj) {
    // when it opened, for its openImage's animation (TileMap.drawObject())
    this.openedAt = millis();
    InventoryScreen.show(true, obj);
  },

  // the E over the middle of its top edge (npc.js), when it's in reach (interact.js)
  drawPrompt(obj) {
    drawKeyPrompt((obj.col + OBJECT_TYPES[obj.type].width / 2) * TILE, obj.row * TILE - 4);
  },
};
