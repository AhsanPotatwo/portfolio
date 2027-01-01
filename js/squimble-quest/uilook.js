// how the game's ui looks where it has no UI_ART picture (config.js): panels, slots, tags, keys,
// buttons, and the pause menu's fields. the pause menu's Look tab picks a style from UI_STYLES (the
// shapes) and colours from UI_COLOURS (config.js), and everything here reads them as it draws, so a
// change shows straight away. the map editor keeps its own look (EDITOR_COLOURS in editor.js).
//   drawLookBox()      a box in the look: panels get the style's details, small ones (tags, the health
//                      bar, messages) only its edges. drawPanel() in inventory.js uses it
//   drawTitledPanel()  a panel with headings along its top, on tabs with the folder style
//   drawFolderTab()    one of those tabs
//   drawWell()         somewhere sunk in: the picture of you, a portrait, a slider's bar
//   drawGroove()       a line cut into a panel, between its parts
//   drawRaisedKey()    a key on its edge with no outline, under the primary and arrow buttons
//   drawSlotBox()      an inventory slot, lit up when it's picked, hovered or something fits it
//   drawKeyCap()       a little key with a letter on
//   LookButton         a button in the look: 'primary' (Resume, Respawn), 'plain', 'tab' or 'close'
//   drawLook...()      the pause menu's sliders, tick boxes, pickers and tips (formbox.js asks for
//                      these when FormBox.look is on)
// everything's in ui pixels of UI_PX game px, the size of an art pixel (ART_SCALE), with a notch one
// ui pixel across cut from each corner, so the ui's pixels match the art's. little pictures (the heart,
// wear icons, arrows) are drawn from rows of letters, a ui pixel each (drawBits())

// game px in a ui pixel
const UI_PX = 2;
// how tall an open folder tab is, in game px, and its words' size
const FOLDER_TAB = 22;
const FOLDER_TAB_TEXT = 13;
// px from one line of small words to the next
const LOOK_LINE = 18;

// the style and colours in use now, falling back to the first if the setting's an old name
function uiStyle() {
  return UI_STYLES[GAME_SETTINGS.uiStyle] ? GAME_SETTINGS.uiStyle : Object.keys(UI_STYLES)[0];
}

function uiLook() {
  return UI_COLOURS[GAME_SETTINGS.uiColours] ?? Object.values(UI_COLOURS)[0];
}

// ---------- pixels ----------

// a box with a ui pixel outline and one notch out of each corner, filled with face if there is one
function pxBox(x, y, w, h, outline, face = null) {
  const p = UI_PX;
  noStroke();
  fill(outline);
  rect(x + p, y, w - p * 2, p);
  rect(x + p, y + h - p, w - p * 2, p);
  rect(x, y + p, p, h - p * 2);
  rect(x + w - p, y + p, p, h - p * 2);
  if (face) {
    fill(face);
    rect(x + p, y + p, w - p * 2, h - p * 2);
  }
}

// a solid box with the corner notches
function pxBlob(x, y, w, h, colour) {
  const p = UI_PX;
  noStroke();
  fill(colour);
  rect(x + p, y, w - p * 2, h);
  rect(x, y + p, p, h - p * 2);
  rect(x + w - p, y + p, p, h - p * 2);
}

// a round one in rows of ui pixels, rx and ry of them from its middle at x, y to its edge, with a hole in it `hole` of
// them across its middle each way
function pxDisc(x, y, rx, ry, colour, hole = 0) {
  const p = UI_PX;
  const half = (row, r, across) => (Math.abs(row + 0.5) < r ? Math.round(Math.sqrt(1 - ((row + 0.5) / r) ** 2) * across) : 0);
  noStroke();
  fill(colour);
  for (let row = -ry; row < ry; row++) {
    const out = half(row, ry, rx);
    const gap = half(row, hole, hole);
    if (!gap) rect(x - out * p, y + row * p, out * 2 * p, p);
    else for (const left of [-out, gap]) rect(x + left * p, y + row * p, (out - gap) * p, p);
  }
}

// a stitch line, two ui pixels on and two off, length game px along from x, y. lined up so both ends
// match
function pxDashes(x, y, length, across, colour) {
  const p = UI_PX;
  const n = Math.floor(length / p);
  noStroke();
  fill(colour);
  for (let i = Math.floor(((n - 2) % 4) / 2); i + 2 <= n; i += 4) {
    if (across) rect(x + i * p, y, p * 2, p);
    else rect(x, y + i * p, p, p * 2);
  }
}

// a little picture from rows of letters, each a ui pixel, top left at x, y. colours is a colour for
// '#', or { letter: colour }. a run of the same letter is one rect
function drawBits(rows, x, y, colours) {
  const p = UI_PX;
  const colourOf = (ch) => (typeof colours === 'string' ? (ch === '#' ? colours : null) : colours[ch]);
  noStroke();
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length;) {
      let end = i + 1;
      while (end < row.length && row[end] === row[i]) end++;
      const colour = colourOf(row[i]);
      if (colour) {
        fill(colour);
        rect(x + i * p, y + j * p, (end - i) * p, p);
      }
      i = end;
    }
  });
}

// how many ui pixels wide and tall a picture from drawBits() is
function bitsSize(rows) {
  return { w: rows[0].length * UI_PX, h: rows.length * UI_PX };
}

const UI_BITS = {
  // the health locket's heart, an odd width so it sits in its middle (locketBits() in hud.js). o outline,
  // f fill, l its shine top left, d its shade down the right
  heart: ['.ooo.ooo.', 'ollfofffo', 'olfffffdo', 'offffffdo', '.offffdo.', '..offdo..', '...odo...', '....o....'],
  // what goes in an empty equipment slot, by wear place (WEAR_PLACES in items.js)
  head: ['....###....', '..##...##..', '.#.......#.', '.#.......#.', '###########'],
  body: ['.###...###.', '#...###...#', '#.........#', '.##.....##.', '..#.....#..', '..#.....#..', '..#.....#..', '..#######..'],
  legs: ['#######', '#.....#', '#.....#', '#..#..#', '#.#.#.#', '#.#.#.#', '#.#.#.#', '###.###'],
  feet: ['.####....', '.#..#....', '.#..#....', '.#..#....', '.#...###.', '.#......#', '.########'],
  accessory: ['...#...', '..#.#..', '...#...', '.##.##.', '#.....#', '#.....#', '#.....#', '.#...#.', '..###..'],
  // the pause menu's close button, a tick, and a picker's arrows
  close: ['#.....#', '.#...#.', '..#.#..', '...#...', '..#.#..', '.#...#.', '#.....#'],
  tick: ['......#', '.....#.', '#...#..', '.#.#...', '..#....'],
  back: ['..##', '.##.', '##..', '.##.', '..##'],
  forward: ['##..', '.##.', '..##', '.##.', '##..'],
  // the sun and moon in the inventory's clock
  sun: ['..###..', '.#####.', '#######', '#######', '#######', '.#####.', '..###..'],
  moon: ['..###..', '.##....', '##.....', '##.....', '##....#', '.##..##', '..####.'],
};

// 1 to 9 for the hotbar's slots, like UI_BITS
const UI_DIGITS = [
  ['.#.', '##.', '.#.', '.#.', '###'],
  ['##.', '..#', '.#.', '#..', '###'],
  ['##.', '..#', '.#.', '..#', '##.'],
  ['#.#', '#.#', '###', '..#', '..#'],
  ['###', '#..', '##.', '..#', '##.'],
  ['.##', '#..', '##.', '#.#', '.#.'],
  ['###', '..#', '.#.', '.#.', '.#.'],
  ['.#.', '#.#', '.#.', '#.#', '.#.'],
  ['.#.', '#.#', '.##', '..#', '##.'],
];

// capital letters and digits for a key cap (drawKeyCap()), like UI_BITS, since the pixel font's are hard
// to read that small
const UI_LETTERS = {
  A: ['.##.', '#..#', '####', '#..#', '#..#'],
  B: ['###.', '#..#', '###.', '#..#', '###.'],
  C: ['.###', '#...', '#...', '#...', '.###'],
  D: ['###.', '#..#', '#..#', '#..#', '###.'],
  E: ['####', '#...', '###.', '#...', '####'],
  F: ['####', '#...', '###.', '#...', '#...'],
  G: ['.###', '#...', '#.##', '#..#', '.###'],
  H: ['#..#', '#..#', '####', '#..#', '#..#'],
  I: ['###', '.#.', '.#.', '.#.', '###'],
  J: ['..##', '...#', '...#', '#..#', '.##.'],
  K: ['#..#', '#.#.', '##..', '#.#.', '#..#'],
  L: ['#...', '#...', '#...', '#...', '####'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#'],
  N: ['#..#', '##.#', '#.##', '#..#', '#..#'],
  O: ['.##.', '#..#', '#..#', '#..#', '.##.'],
  P: ['###.', '#..#', '###.', '#...', '#...'],
  Q: ['.##.', '#..#', '#..#', '#.#.', '.#.#'],
  R: ['###.', '#..#', '###.', '#.#.', '#..#'],
  S: ['.###', '#...', '.##.', '...#', '###.'],
  T: ['###', '.#.', '.#.', '.#.', '.#.'],
  U: ['#..#', '#..#', '#..#', '#..#', '.##.'],
  V: ['#...#', '#...#', '.#.#.', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#.#.#', '##.##', '#...#'],
  X: ['#..#', '#..#', '.##.', '#..#', '#..#'],
  Y: ['#.#', '#.#', '.#.', '.#.', '.#.'],
  Z: ['####', '...#', '.##.', '#...', '####'],
  0: ['.#.', '#.#', '#.#', '#.#', '.#.'],
  '/': ['..#', '..#', '.#.', '#..', '#..'],
  '+': ['...', '.#.', '###', '.#.', '...'],
  ':': ['.', '#', '.', '#', '.'],
  '?': ['##.', '..#', '.#.', '...', '.#.'],
  ...Object.fromEntries(UI_DIGITS.map((rows, i) => [i + 1, rows])),
};

// ---------- boxes ----------

// a box in the look. big ones (panels) get the style's stitches or nails too
function drawLookBox(x, y, w, h, big = true) {
  const c = uiLook();
  const p = UI_PX;
  const style = uiStyle();
  [x, y, w, h] = [x, y, w, h].map(Math.round);
  noStroke();
  if (style === 'crate') {
    // sitting on its own darker edge
    pxBlob(x, y + (big ? p * 2 : p), w, h, c.outline);
  } else {
    fill(c.shadow);
    rect(x + p, y + h, w - p * 2, big ? p * 2 : p);
  }
  pxBox(x, y, w, h, c.outline, c.face);
  if (style === 'folder') {
    fill(c.light);
    rect(x + p, y + p, w - p * 2, p);
    fill(c.shade);
    rect(x + p, y + h - (big ? p * 3 : p * 2), w - p * 2, big ? p * 2 : p);
  } else if (style === 'satchel') {
    fill(c.light);
    rect(x + p, y + p, w - p * 2, p);
    if (big) {
      pxDashes(x + p * 5, y + p * 3, w - p * 10, true, c.detail);
      pxDashes(x + p * 5, y + h - p * 4, w - p * 10, true, c.detail);
      pxDashes(x + p * 3, y + p * 5, h - p * 10, false, c.detail);
      pxDashes(x + w - p * 4, y + p * 5, h - p * 10, false, c.detail);
    }
  } else {
    // bevelled: light along the top and left, shade along the bottom and right
    fill(c.light);
    rect(x + p, y + p, w - p * 2, p);
    rect(x + p, y + p, p, h - p * 2);
    fill(c.shade);
    rect(x + p, y + h - p * 2, w - p * 2, p);
    rect(x + w - p * 2, y + p * 2, p, h - p * 3);
    if (big) {
      fill(c.detail);
      for (const [nx, ny] of [[x + p * 4, y + p * 4], [x + w - p * 6, y + p * 4], [x + p * 4, y + h - p * 6], [x + w - p * 6, y + h - p * 6]]) rect(nx, ny, p * 2, p * 2);
    }
  }
}

// a panel with headings along its top, each [words, middle x]. titleHeight px at the top are theirs:
// with the folder style they go on tabs sticking up out of a shorter panel, otherwise they're words in
// that space. UI_ART.panel (config.js) replaces the box, with the headings as words
function drawTitledPanel(x, y, w, h, titleHeight, headings) {
  const c = uiLook();
  if (uiStyle() !== 'folder' || uiArt('panel')) {
    drawPanel(x, y, w, h); // inventory.js
    noStroke();
    fill(c.text);
    setText(16);
    for (const [words, middle] of headings) text(words, middle, y + titleHeight / 2 + 2);
    return;
  }
  drawLookBox(x, y + FOLDER_TAB, w, h - FOLDER_TAB);
  setText(FOLDER_TAB_TEXT);
  for (const [words, middle] of headings) {
    const tabW = Math.round(textWidth(words) / UI_PX) * UI_PX + 32;
    drawFolderTab(middle - tabW / 2, y + FOLDER_TAB, tabW, words, true);
  }
}

// a folder tab sticking up from a panel's top edge at panelTop. an open one is drawn after the panel
// and joins onto it, over its top edge and shine, with a strip of the accent along its top like a
// coloured label. a shut one is shorter and sits behind it. both have the same size words, so the open
// one doesn't fill up
function drawFolderTab(x, panelTop, w, words, open, hovered = false) {
  const c = uiLook();
  const p = UI_PX;
  [x, panelTop, w] = [x, panelTop, w].map(Math.round);
  const h = open ? FOLDER_TAB : FOLDER_TAB - p * 2;
  const top = panelTop - h;
  noStroke();
  fill(c.outline);
  rect(x + p, top, w - p * 2, p);
  rect(x, top + p, p, h);
  rect(x + w - p, top + p, p, h);
  if (open) {
    fill(c.face);
    rect(x + p, top + p, w - p * 2, h + p);
    fill(c.accent);
    rect(x + p * 2, top + p, w - p * 4, p);
  } else {
    fill(hovered ? c.shade : c.tab);
    rect(x + p, top + p, w - p * 2, h - p);
  }
  fill(open || hovered ? c.text : c.dimText);
  setText(FOLDER_TAB_TEXT);
  text(words, x + w / 2, top + h / 2 + (open ? 3 : 1));
}

// a line cut into a panel, w px along from x, y: dark with the panel's light under it
function drawGroove(x, y, w) {
  const c = uiLook();
  [x, y, w] = [x, y, w].map(Math.round);
  noStroke();
  fill(c.wellTop);
  rect(x, y, w, UI_PX);
  fill(c.light);
  rect(x, y + UI_PX, w, UI_PX);
}

// a key standing on its own darker edge, with no outline: shine along its top and a soft shadow under
// it. held, it sinks down onto its edge. gives back where its face's top is, for what goes on it
function drawRaisedKey(x, y, w, h, face, edge, shine, held) {
  const p = UI_PX;
  const depth = p * 2;
  [x, y, w, h] = [x, y, w, h].map(Math.round);
  const top = y + (held ? depth : 0);
  noStroke();
  fill(uiLook().shadow);
  rect(x + p, y + h, w - p * 2, p);
  if (!held) pxBlob(x, y + depth, w, h - depth, edge);
  pxBlob(x, top, w, h - depth, face);
  fill(shine);
  rect(x + p * 2, top + p, w - p * 4, p);
  return top;
}

// somewhere sunk into a panel
function drawWell(x, y, w, h, outline = uiLook().wellOutline) {
  const c = uiLook();
  [x, y, w, h] = [x, y, w, h].map(Math.round);
  pxBox(x, y, w, h, outline, c.well);
  fill(c.wellTop);
  rect(x + UI_PX, y + UI_PX, w - UI_PX * 2, UI_PX);
}

// the line down the inventory screen between what you're wearing and what you're carrying
function drawDivider(x, top, bottom) {
  const c = uiLook();
  x = Math.round(x);
  if (uiStyle() === 'satchel') return pxDashes(x, top, bottom - top, false, c.detail);
  noStroke();
  fill(uiStyle() === 'crate' ? c.shade : c.wellTop);
  rect(x, top, UI_PX, bottom - top);
}

// an inventory slot. picked is the held hotbar slot, fits an equipment slot the dragged item can go in
// (INVENTORY_COLOURS.fits): those get a solid frame two ui pixels thick in place of the outline,
// reaching one out. hovered lightens the outline (the accent is only for picked). gives back how many
// px it lifted up (the crate style's picked slot), so what's in it can go up too
function drawSlotBox(x, y, w, h, { picked = false, fits = false, hovered = false } = {}) {
  const c = uiLook();
  const p = UI_PX;
  [x, y, w, h] = [x, y, w, h].map(Math.round);
  if (!picked && !fits) {
    drawWell(x, y, w, h, hovered ? c.dimText : c.wellOutline);
    return 0;
  }
  const lift = picked && uiStyle() === 'crate' ? p * 2 : 0;
  // standing on its darker edge
  if (lift) pxBlob(x - p, y - p, w + p * 2, h + p * 2, c.accentEdge);
  const top = y - lift;
  pxBlob(x - p, top - p, w + p * 2, h + p * 2, picked ? c.accent : INVENTORY_COLOURS.fits);
  pxBlob(x + p, top + p, w - p * 2, h - p * 2, c.well);
  fill(c.wellTop);
  rect(x + p * 2, top + p, w - p * 4, p);
  return lift;
}

// what goes in an empty equipment slot, middle on x, y
function drawWearBits(wear, x, y) {
  const bits = UI_BITS[wear];
  if (!bits) return;
  const { w, h } = bitsSize(bits);
  drawBits(bits, Math.round((x - w / 2) / UI_PX) * UI_PX, Math.round((y - h / 2) / UI_PX) * UI_PX, uiLook().icon);
}

// a little key with words on (the E over things you can use, the talking box's E). x, y is its top
// left and size its face's height. one outline goes round the face and the darker edge under it, so
// it's two ui pixels taller, and it gets wider for longer words. a letter or digit is drawn from
// UI_LETTERS, with the key a ui pixel wider if that's what puts it in the middle
function drawKeyCap(x, y, size, words) {
  const c = uiLook();
  const p = UI_PX;
  const bits = UI_LETTERS[words];
  setText(Math.round(size * 0.62));
  const w = bits ? size + ((size / p - bits[0].length) % 2) * p : Math.max(size, Math.ceil((textWidth(words) + 10) / p) * p);
  [x, y] = [Math.round(x - (w - size) / 2), Math.round(y)];
  pxBox(x, y, w, size + p * 2, c.outline, c.keyEdge);
  // the face, its bottom corners stepped in onto the edge
  fill(c.key);
  rect(x + p, y + p, w - p * 2, size - p * 3);
  rect(x + p * 2, y + size - p * 2, w - p * 4, p);
  if (!bits) {
    fill(c.keyText);
    return text(words, x + w / 2, y + size / 2);
  }
  const { w: bw, h: bh } = bitsSize(bits);
  drawBits(bits, x + (w - bw) / 2, y + p + Math.floor((size - p * 2 - bh) / 2 / p) * p, c.keyText);
}

// ---------- buttons ----------

// a button in the look. kind is 'primary' (an accent key that sinks when pressed: Resume, Respawn),
// 'plain' (sunk in, like the key buttons), 'tab' (a FormBox tab: with the folder style it's a folder
// tab and the panel's top edge is its bottom), 'close' (an x) or 'arrow' (a little key with bits'
// arrow on: turning the picture of you)
class LookButton extends Button {
  constructor(options) {
    super(options);
    this.kind = options.kind ?? 'plain';
    this.textSize = options.textSize ?? 12;
    this.bits = options.bits ?? null;
  }

  // tabs, arrows and plain buttons tick. primary (Resume, Respawn) and close make their own sound where
  // they lead (pausemenu.js, deathscreen.js)
  click() {
    if (this.kind !== 'primary' && this.kind !== 'close') uiSound('ui-click'); // sound.js
    super.click();
  }

  draw() {
    push();
    if (!this.enabled) drawingContext.globalAlpha *= BUTTON_STYLES.default.disabledAlpha;
    const c = uiLook();
    const p = UI_PX;
    const style = uiStyle();
    const { x, y, w, h } = this;
    const held = this.pressed && this.hovered;
    setText(this.textSize);
    if (this.kind === 'primary') {
      const face = this.hovered ? lerpColor(color(c.accent), color(c.accentLight), 0.4) : c.accent;
      const top = drawRaisedKey(x, y, w, h, face, c.accentEdge, c.accentLight, held);
      fill(c.accentText);
      setText(this.textSize);
      text(this.label, x + w / 2, top + (h - p * 2) / 2 + 1);
    } else if (this.kind === 'arrow') {
      // a little key with an arrow on, this.bits ('back' or 'forward' in UI_BITS)
      const top = drawRaisedKey(x, y, w, h, this.hovered ? c.key : c.keyEdge, c.outline, this.hovered ? c.key : c.dimText, held);
      const bits = UI_BITS[this.bits];
      const { w: bw, h: bh } = bitsSize(bits);
      drawBits(bits, Math.round((x + (w - bw) / 2) / p) * p, Math.round((top + (h - p * 2 - bh) / 2) / p) * p, c.keyText);
    } else if (this.kind === 'tab') {
      this.drawTab(c, style);
    } else if (this.kind === 'close') {
      const { w: bw, h: bh } = bitsSize(UI_BITS.close);
      drawBits(UI_BITS.close, Math.round(x + (w - bw) / 2), Math.round(y + (h - bh) / 2), this.hovered ? c.accent : c.text);
    } else {
      drawWell(x, y, w, h, this.hovered ? c.accent : c.wellOutline);
      fill(c.text);
      text(this.label, x + w / 2, y + h / 2 + 1);
    }
    pop();
  }

  drawTab(c, style) {
    const p = UI_PX;
    const { x, y, w, h } = this;
    if (style === 'folder') return drawFolderTab(x, y + h, w, this.label, this.on, this.hovered);
    if (style === 'crate') {
      // the open one's a key standing up, the rest are sunk in
      if (this.on) {
        pxBlob(x, y + p, w, h - p, c.outline);
        pxBox(x, y, w, h - p, c.outline, c.key);
      } else drawWell(x, y + p, w, h - p, c.outline);
    } else if (this.on) pxBox(x, y, w, h, c.accent, c.accent);
    else drawWell(x, y, w, h, c.outline);
    fill(this.on ? (style === 'crate' ? c.keyText : c.accentText) : this.hovered ? c.text : c.dimText);
    text(this.label, x + w / 2, y + h / 2 + (style === 'crate' && !this.on ? p / 2 : 0) + 1);
  }
}

// ---------- the pause menu's fields ----------
// formbox.js draws its fields with these instead while FormBox.look is on

function drawLookSlider(slider) {
  const c = uiLook();
  const p = UI_PX;
  const middleY = Math.round(slider.y + slider.h / 2);
  const bar = slider.bar();
  drawWell(bar.x, middleY - 5, bar.w, 10);
  const along = Math.round((bar.w - p * 2) * slider.positionOf(slider.value));
  noStroke();
  fill(c.accent);
  rect(Math.round(bar.x) + p, middleY - 3, along, 6);
  // the knob, a little block standing on the bar
  pxBox(Math.round(bar.x) + p + along - 6, middleY - 11, 12, 22, slider.hovered || slider.dragging ? c.accent : c.outline, c.key);
  const box = slider.valueBox();
  if (Slider.typing === slider) {
    drawWell(box.x, middleY - 10, box.w, 20, c.accent);
    fill(c.text);
    setText(12, BOLD, RIGHT, CENTER);
    text(`${slider.typed}${millis() % 1000 < 500 ? '|' : ' '}`, slider.x + slider.w - 6, middleY);
    return;
  }
  const onValue = slider.hovered && Input.mouse.x >= box.x;
  fill(onValue ? c.text : c.dimText);
  setText(12, BOLD, RIGHT, CENTER);
  text(slider.format ? slider.format(slider.value) : `${slider.value} ${slider.unit}`, slider.x + slider.w, middleY);
}

function drawLookCheckbox(box) {
  const c = uiLook();
  const size = 22;
  const left = Math.round(box.x + 4);
  const top = Math.round(box.y + (box.h - size) / 2);
  if (box.value) {
    pxBox(left, top, size, size, box.hovered ? c.outline : c.accentEdge, c.accent);
    drawBits(UI_BITS.tick, left + UI_PX * 2, top + UI_PX * 3, c.accentText);
  } else drawWell(left, top, size, size, box.hovered ? c.accent : c.wellOutline);
  fill(c.dimText);
  setText(12, BOLD, LEFT, CENTER);
  text(box.label, left + size + 8, box.y + box.h / 2);
}

function drawLookPicker(picker, zone, open) {
  const c = uiLook();
  const middleY = Math.round(picker.y + picker.h / 2);
  drawWell(picker.x, picker.y, picker.w, picker.h, picker.hovered || open ? c.accent : c.wellOutline);
  const { w: aw, h: ah } = bitsSize(UI_BITS.back);
  drawBits(UI_BITS.back, Math.round(picker.x + 6), middleY - ah / 2, zone === 'back' ? c.text : c.dimText);
  drawBits(UI_BITS.forward, Math.round(picker.x + picker.w - 6 - aw), middleY - ah / 2, zone === 'forward' ? c.text : c.dimText);
  let textX = picker.x + PICKER_ARROW_WIDTH;
  if (picker.art) {
    picker.art(picker.value, textX, middleY - 8, 16);
    textX += 22;
  }
  fill(c.text);
  setText(12, BOLD, LEFT, CENTER);
  text(fitText(String(picker.label(picker.value)), picker.x + picker.w - PICKER_ARROW_WIDTH - textX), textX, middleY);
}

// a picker's drop down list: the panel's face, the row under the mouse sunk in, the chosen one marked
function drawLookChoiceList(list) {
  const c = uiLook();
  const p = UI_PX;
  const { rowHeight, rows } = CHOICE_LIST;
  const owner = list.owner;
  pxBox(Math.round(list.x), Math.round(list.y), Math.round(list.w), Math.round(list.h), c.outline, c.face);
  const last = Math.min(owner.choices.length, list.scroll + rows);
  for (let i = list.scroll; i < last; i++) {
    const choice = owner.choices[i];
    const top = Math.round(list.y + 2 + (i - list.scroll) * rowHeight);
    const middleY = top + rowHeight / 2;
    noStroke();
    if (i === list.under) {
      fill(c.well);
      rect(list.x + p * 2, top, list.w - p * 4, rowHeight);
    }
    if (owner.isChosen(choice)) {
      fill(c.accent);
      rect(list.x + p * 2, top + 4, p * 2, rowHeight - 8);
    }
    let textX = list.x + 12;
    if (owner.art) {
      owner.art(choice, textX, middleY - 8, 16);
      textX += 22;
    }
    fill(owner.isChosen(choice) || i === list.under ? c.text : c.dimText);
    setText(12, BOLD, LEFT, CENTER);
    text(fitText(String(owner.label(choice)), list.x + list.w - 14 - textX), textX, middleY);
  }
  const max = list.maxScroll();
  if (max > 0) {
    const track = list.h - 6;
    const thumb = Math.max(16, (track * rows) / owner.choices.length);
    fill(c.dimText);
    rect(list.x + list.w - 8, list.y + 3 + (track - thumb) * (list.scroll / max), p, thumb);
  }
}

// a row's tip, lines of words in a small box with its top left at x, y
function drawLookTip(lines, x, y, w) {
  const c = uiLook();
  drawLookBox(x, y, w, 8 + lines.length * LOOK_LINE, false);
  fill(c.text);
  setText(11, BOLD, LEFT, CENTER);
  lines.forEach((line, i) => text(line, x + 8, y + 4 + (i + 0.5) * LOOK_LINE));
}

// a little sample of a UI_COLOURS set, for the Colours picker: its face, outline and accent
function drawColoursSample(name, x, y, size) {
  const c = UI_COLOURS[name];
  pxBox(Math.round(x), Math.round(y), size, size, c.outline, c.face);
  noStroke();
  fill(c.accent);
  rect(Math.round(x) + size / 2 - UI_PX * 2, Math.round(y) + size / 2 - UI_PX * 2, UI_PX * 4, UI_PX * 4);
}
