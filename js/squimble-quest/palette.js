// the editor's palette (editor.js): a square for each thing in the open category, in folders that open and shut.
//
// a thing's folder is the "folder" in its file, like "Market/Stalls" for Stalls inside Market, set on its box in the
// editor. folders are in alphabetical order with what's in none last (Unsorted), and a category with no folders at
// all is just its squares. they start shut, with little pictures of what's in them, and which are open is kept in
// this browser. searching opens everything with a match in it, and a folder's name counts as a match.
//
//   PaletteGrid     the squares and folders. click picks, right click changes, the wheel scrolls
//   drawThingCard() what the mouse is on, at the size it is in the game, beside the palette
//   tilePatch()     a patch of a tile as it's drawn on a map, for its square, its card and the tile editor

// the localStorage key for which folders are open
const PALETTE_FOLDERS_KEY = 'sq-editor-folders';
const UNSORTED = 'Unsorted';

// px: a folder's row and one inside another, how far in that one is, and the little pictures on a shut one
const PALETTE_FOLDER = { h: 24, innerH: 22, indent: 10, gap: 2, picture: 16, pictures: 4 };

// what can be typed in a Folder box, and it tidied up: no spare spaces or /s, null for nothing
const FOLDER_LETTERS = /^[a-zA-Z0-9 _/-]$/;
function cleanFolder(words) {
  return words.split('/').map((part) => part.trim()).filter(Boolean).join('/') || null;
}

// the folder something's in, or null. the Lights tab has two of its own
function folderOf(kind, name) {
  const type = EDITOR_CATALOGUES[kind][name];
  if (kind === 'light') return type?.lightMarker ? 'Lights on their own' : 'Things that light up';
  return type?.folder ?? null;
}

class PaletteGrid extends UIElement {
  constructor(options) {
    super(options);
    // how many px each tab is scrolled, kept when switching between them
    this.scroll = {};
    // the name of the square the mouse is over, or null, and the folder
    this.hoveredName = null;
    this.hoveredFolder = null;
    // what names() and rows() last worked out, as it's a lot to put in order every frame
    this.keptNames = new Map();
    this.keptRows = null;
    // the open folders, each like "object/Market/Stalls"
    this.open = new Set();
    try {
      const saved = JSON.parse(localStorage.getItem(PALETTE_FOLDERS_KEY));
      if (Array.isArray(saved)) this.open = new Set(saved);
    } catch (e) {}
  }

  saveOpen() {
    this.keptRows = null;
    try { localStorage.setItem(PALETTE_FOLDERS_KEY, JSON.stringify([...this.open])); } catch (e) {}
  }

  // everything on a tab that matches the search box, if it has anything in it, a folder at a time. the Weapons tab
  // also has the enemies' own weapons at the end (weaponeditor.js). lights on their own are only on the Lights tab.
  // kept till the search or what there is changes, so don't change the list
  names(tab = Editor.tab) {
    const { text } = Editor.search;
    const kept = this.keptNames.get(tab);
    if (kept?.text === text && kept.changes === Editor.changes) return kept.list;
    const list = this.findNames(tab);
    this.keptNames.set(tab, { text, changes: Editor.changes, list });
    return list;
  }

  findNames(tab) {
    const names = Object.keys(EDITOR_CATALOGUES[tab]).filter((name) => tab !== 'object' || !OBJECT_TYPES[name].lightMarker);
    const all = tab === 'weapon' ? [...names, ...enemyWeaponNames()] : names;
    const found = all.filter((name) => Editor.search.matches(name, EDITOR_CATALOGUES[tab][name]?.label, folderOf(tab, name)));
    const order = (a, b) => (a === b ? 0 : a === null ? 1 : b === null ? -1 : a.localeCompare(b));
    return found.sort((a, b) => order(folderOf(tab, a), folderOf(tab, b)));
  }

  // are folder `path` of the open tab's and the ones it's in open?
  isOpen(path) {
    if (Editor.search.text) return true;
    return path.split('/').every((_, i, parts) => this.open.has(`${Editor.tab}/${parts.slice(0, i + 1).join('/')}`));
  }

  // opens or shuts one, scrolled so what's in it shows
  toggle(path) {
    const key = `${Editor.tab}/${path}`;
    if (this.open.has(key)) this.open.delete(key);
    else this.open.add(key);
    this.saveOpen();
    const row = this.rows().find((r) => r.folder === path);
    const scroll = this.scroll[Editor.tab] ?? 0;
    this.scroll[Editor.tab] = Math.min(row.top, Math.max(scroll, row.end + EDITOR_LAYOUT.padding - this.h));
  }

  // every folder on the open tab, with the ones inside them
  folders() {
    const paths = new Set();
    for (const name of this.names()) {
      const parts = (folderOf(Editor.tab, name) ?? UNSORTED).split('/');
      parts.forEach((_, i) => paths.add(parts.slice(0, i + 1).join('/')));
    }
    return [...paths];
  }

  anyOpen() {
    return this.folders().some((path) => this.open.has(`${Editor.tab}/${path}`));
  }

  // the button by the category's name: shuts every folder on the tab, or opens them all if they're shut
  toggleAll() {
    const any = this.anyOpen();
    for (const path of this.folders()) this.open[any ? 'delete' : 'add'](`${Editor.tab}/${path}`);
    this.scroll[Editor.tab] = 0;
    this.saveOpen();
  }

  hasFolders(tab = Editor.tab) {
    return Object.keys(EDITOR_CATALOGUES[tab]).some((name) => folderOf(tab, name));
  }

  // what's in the palette from the top down, px from its top before scrolling: folders as { folder (its path), label,
  // depth, open, names, top, h, end (where what's in it stops) } and squares as { name, x (across), top }. kept like names()
  rows() {
    const names = this.names();
    if (this.keptRows?.names !== names) this.keptRows = { names, list: this.layRows(names) };
    return this.keptRows.list;
  }

  layRows(names) {
    const L = EDITOR_LAYOUT;
    const F = PALETTE_FOLDER;
    const columns = Math.floor((this.w - L.padding * 2 - L.scrollbarWidth) / L.cellSize);
    const gap = (L.cellSize - L.swatchSize) / 2;
    const left = (this.w - L.scrollbarWidth - columns * L.cellSize) / 2 + gap;
    const rows = [];
    let top = L.padding;
    const squares = (list) => {
      list.forEach((name, i) => rows.push({ name, x: left + (i % columns) * L.cellSize, top: top + Math.floor(i / columns) * L.cellSize + gap }));
      if (list.length) top += Math.ceil(list.length / columns) * L.cellSize + F.gap;
    };
    if (!this.hasFolders()) {
      squares(names);
      this.length = top;
      return rows;
    }
    const inside = (list, parent, depth) => {
      const groups = new Map();
      for (const name of list) {
        const rest = (folderOf(Editor.tab, name) ?? UNSORTED).split('/').slice(depth);
        // straight in this folder, not one inside it
        const label = rest[0] ?? '';
        if (!groups.has(label)) groups.set(label, []);
        groups.get(label).push(name);
      }
      squares(groups.get('') ?? []);
      for (const [label, within] of groups) {
        if (!label) continue;
        const path = parent ? `${parent}/${label}` : label;
        const row = { folder: path, label, depth, names: within, open: this.isOpen(path), top, h: depth ? F.innerH : F.h };
        rows.push(row);
        top += row.h + F.gap;
        if (row.open) inside(within, path, depth + 1);
        row.end = top;
      }
    };
    inside(names, '', 0);
    this.length = top;
    return rows;
  }

  // the furthest it can scroll (0 if everything fits)
  maxScroll() {
    return Math.max(0, this.length + EDITOR_LAYOUT.padding - this.h);
  }

  // scrolls the open tab so the square called name shows, opening its folder (after picking it from the map)
  reveal(name) {
    if (!this.names().includes(name)) return;
    if (this.hasFolders()) {
      const parts = (folderOf(Editor.tab, name) ?? UNSORTED).split('/');
      parts.forEach((_, i) => this.open.add(`${Editor.tab}/${parts.slice(0, i + 1).join('/')}`));
      this.saveOpen();
    }
    const L = EDITOR_LAYOUT;
    const { top } = this.rows().find((row) => row.name === name);
    this.scroll[Editor.tab] = constrain(this.scroll[Editor.tab] ?? 0, top + L.cellSize + L.padding - this.h, top - L.padding - PALETTE_FOLDER.h);
  }

  // the open folder whose name has scrolled off the top, which stays there so it can be shut, or null
  stuck(rows) {
    const scroll = this.scroll[Editor.tab] ?? 0;
    return rows.findLast((row) => row.folder && row.open && row.top < scroll && row.end - row.h > scroll) ?? null;
  }

  update(hovered) {
    this.hovered = hovered;
    // it's still in the ui while you play, and putting everything in order takes a while
    if (!Editor.active) return;
    const tab = Editor.tab;
    const size = EDITOR_LAYOUT.swatchSize;
    const rows = this.rows();

    // used up here so the camera doesn't zoom as well
    let scroll = this.scroll[tab] ?? 0;
    if (hovered && Input.wheel !== 0) {
      scroll += Input.wheel * EDITOR_LAYOUT.scrollRate;
      Input.wheel = 0;
    }
    // kept in range every frame, since a tab can lose squares
    this.scroll[tab] = scroll = constrain(scroll, 0, this.maxScroll());

    // what the mouse is over. the gaps between squares don't count
    this.hoveredName = null;
    this.hoveredFolder = null;
    if (!hovered) return;
    const x = Input.mouse.x - this.x;
    const y = Input.mouse.y - this.y + scroll;
    const stuck = this.stuck(rows);
    const under = stuck && y - scroll < stuck.h ? stuck : rows.find((row) => (row.folder ? y >= row.top && y < row.top + row.h : x >= row.x && x < row.x + size && y >= row.top && y < row.top + size));
    if (under?.folder) {
      this.hoveredFolder = under.folder;
      if (Input.buttonsPressed.has('left') && !Editor.search.text) this.toggle(under.folder);
      return;
    }
    this.hoveredName = under?.name ?? null;
    if (!this.hoveredName) return;
    // an enemy's own weapon can't be placed or given, so any click opens it
    const enemy = tab === 'weapon' && enemyWithWeapon(this.hoveredName);
    if (enemy) {
      if (Input.buttonsPressed.has('left') || Input.buttonsPressed.has('right')) editEnemyWeapon(enemy);
      return;
    }
    // Shift + click pins it in the recent row instead
    if (Input.buttonsPressed.has('left') && Input.shift) return Editor.togglePin({ kind: tab, name: this.hoveredName });
    if (Input.buttonsPressed.has('left')) Editor.pick({ kind: tab, name: this.hoveredName });
    if (tab === 'tile' && Input.buttonsPressed.has('right')) TileEditor.open(TILE_TYPES[this.hoveredName]);
    if (isItemKind(tab) && Input.buttonsPressed.has('right')) Editor.editItem(this.hoveredName);
    if (isSoundKind(tab) && Input.buttonsPressed.has('right')) SoundEditor.open(this.hoveredName);
    if (tab === 'particle' && Input.buttonsPressed.has('right')) ParticleEditor.open(this.hoveredName);
    if ((tab === 'object' || tab === 'light') && Input.buttonsPressed.has('right')) ObjectEditor.open(this.hoveredName); // objecteditor.js
  }

  draw() {
    const L = EDITOR_LAYOUT;
    const C = EDITOR_COLOURS;
    const rows = this.rows();
    const size = L.swatchSize;
    const scroll = this.scroll[Editor.tab] ?? 0;

    // cut off squares that are scrolled past the edges (the canvas's clip() lasts until restore())
    drawingContext.save();
    drawingContext.beginPath();
    drawingContext.rect(this.x, this.y, this.w, this.h);
    drawingContext.clip();
    for (const row of rows) {
      const y = this.y + row.top - scroll;
      if (y + (row.h ?? size) < this.y || y > this.y + this.h) continue;
      if (row.folder) {
        this.drawFolder(row, y);
        continue;
      }
      const x = this.x + row.x;
      drawPaletteArt(Editor.tab, row.name, x, y, size);
      // a yellow edge for the picked one, and white for the one the mouse is over
      noFill();
      if (Editor.isSelected(Editor.tab, row.name)) {
        stroke(C.picked);
        strokeWeight(2);
      } else {
        stroke(row.name === this.hoveredName ? 255 : C.edge);
        strokeWeight(1);
      }
      rect(x, y, size, size);
    }
    const stuck = this.stuck(rows);
    if (stuck) {
      noStroke();
      fill(C.bar);
      rect(this.x, this.y, this.w, stuck.h + 1);
      this.drawFolder(stuck, this.y, stuck.folder.replaceAll('/', ' / '));
    }
    drawingContext.restore();

    noStroke();
    if (rows.length === 0) {
      fill(C.dimText);
      setText(11, BOLD, CENTER, TOP);
      const empty = isItemKind(Editor.tab) ? `Nothing here yet. Items whose file says "category": "${Editor.tab}" show up here` : 'Nothing here yet';
      text(Editor.search.text ? this.otherMatches() : empty, this.x + 10, this.y + 22, this.w - 20, this.h - 30);
    }

    // a scrollbar when they don't all fit
    const max = this.maxScroll();
    if (max > 0) {
      const trackX = this.x + this.w - L.scrollbarWidth - 3;
      const track = this.h - 6;
      const thumb = Math.max(20, track * this.h / (this.h + max));
      fill(C.well);
      rect(trackX, this.y + 3, L.scrollbarWidth, track, 2);
      fill(this.hovered ? '#5d6575' : '#474e5c');
      rect(trackX, this.y + 3 + (track - thumb) * (Math.min(scroll, max) / max), L.scrollbarWidth, thumb, 2);
    }

    // what the mouse is on: a tile, object or character big beside the palette, and the rest just named, in a little
    // box above its square (or below it on the top row), on top of everything
    const on = this.hoveredName && rows.find((row) => row.name === this.hoveredName);
    if (!on) return;
    const name = this.hoveredName;
    const kind = Editor.tab;
    const x = this.x + on.x + size / 2;
    const top = this.y + on.top - scroll;
    if (hasCard(kind, name)) return UI.drawOnTop(() => drawThingCard(kind, name, this.x - L.railWidth - 8, top + size / 2));
    UI.drawOnTop(() => drawTip(name, x, top - 22 < this.y ? top + size + 4 : top - 22, this.x + 2, this.x + this.w - 2));
  }

  // a folder's row at y: an arrow, its name and how many it has, and while it's shut a few of them
  drawFolder({ folder, label, depth, names, open, h }, y, words = label) {
    const C = EDITOR_COLOURS;
    const F = PALETTE_FOLDER;
    const hot = this.hoveredFolder === folder;
    const x = this.x + EDITOR_LAYOUT.padding + depth * F.indent;
    const right = this.x + this.w - EDITOR_LAYOUT.padding - EDITOR_LAYOUT.scrollbarWidth;
    const middleY = y + h / 2;
    noStroke();
    fill(hot ? '#333947' : depth ? '#242932' : C.tabHover);
    rect(x, y, right - x, h, 3);
    stroke(hot || open ? C.text : C.dimText);
    strokeWeight(1.5);
    noFill();
    const ax = x + 9;
    if (open) {
      line(ax - 3.5, middleY - 1.5, ax, middleY + 2);
      line(ax, middleY + 2, ax + 3.5, middleY - 1.5);
    } else {
      line(ax - 1.5, middleY - 3.5, ax + 2, middleY);
      line(ax + 2, middleY, ax - 1.5, middleY + 3.5);
    }
    noStroke();
    fill(hot || open ? C.text : '#c4c9d2');
    setText(depth ? 11 : 12, BOLD, LEFT, CENTER);
    text(words, x + 19, middleY + 1);
    const after = x + 25 + textWidth(words);
    fill(C.dimText);
    setText(10, BOLD, LEFT, CENTER);
    text(names.length, after, middleY + 1);
    if (open) return;
    // spread through it, so a folder of folders shows some of each
    const room = Math.floor((right - 4 - after - 22) / (F.picture + 2));
    const n = Math.min(F.pictures, room, names.length);
    for (let i = 0; i < n; i++) {
      drawPaletteArt(Editor.tab, names[Math.floor((i * names.length) / n)], right - 4 - (n - i) * (F.picture + 2) + 2, middleY - F.picture / 2, F.picture);
    }
  }

  // while searching and nothing on this tab matches: which tabs have some
  otherMatches() {
    const found = EDITOR_TABS.filter(({ kind }) => kind !== Editor.tab && this.names(kind).length > 0).map(({ kind, label }) => `${label} (${this.names(kind).length})`);
    return found.length > 0 ? `Nothing here matches. Try ${found.join(', ')}` : 'Nothing anywhere matches';
  }
}

// ---------- what the mouse is on ----------

function hasCard(kind, name) {
  return kind === 'tile' || kind === 'object' || isCharacterKind(kind) || (kind === 'light' && !OBJECT_TYPES[name]?.lightMarker);
}

// a tile, object or character at the size it is in the game (smaller if it's huge), with its name and what it's like,
// in a box whose right edge is at `right`, beside middleY
function drawThingCard(kind, name, right, middleY) {
  const C = EDITOR_COLOURS;
  const type = EDITOR_CATALOGUES[kind][name];
  const tile = kind === 'tile';
  const patch = tile ? tilePatch(type) : null;
  const art = tile || type.plant ? null : isCharacterKind(kind) ? characterArt(type, 'idle') : getArt(type.image, kind, name); // character.js, art.js
  const own = tile
    ? { w: patch.width * ART_SCALE, h: patch.height * ART_SCALE }
    : type.plant ? { w: TILE * 2, h: type.plant.height[1] * ART_SCALE + TILE } : artDrawnSize(art) ?? { w: type.width * (isCharacterKind(kind) ? 1 : TILE), h: type.height * (isCharacterKind(kind) ? 1 : TILE) };
  const most = { w: 300, h: 260 };
  // whole steps down, so the px stay even
  const shrink = 1 / Math.max(1, Math.ceil(Math.max(own.w / most.w, own.h / most.h)));
  const w = own.w * shrink;
  const h = own.h * shrink;

  const facts = [tile ? (type.liquid ? 'Liquid' : type.dualGrid ? 'Blends into its neighbours' : 'Tile') : isCharacterKind(kind) ? type.label ?? 'Enemy' : `${type.width} × ${type.height} tile${type.width * type.height > 1 ? 's' : ''}`, type.solid ? 'solid' : null].filter(Boolean).join('   ·   ');
  const where = folderOf(kind, name)?.replace('/', ' / ');
  setText(13, BOLD, LEFT, CENTER);
  let boxW = textWidth(name);
  setText(10, BOLD, LEFT, CENTER);
  boxW = Math.max(boxW, textWidth(facts), where ? textWidth(where) : 0, w) + 20;
  const boxH = h + 20 + (where ? 46 : 32);
  const x = right - boxW;
  const y = constrain(middleY - boxH / 2, EDITOR_LAYOUT.toolbarHeight + 4, GAME_H - EDITOR_LAYOUT.statusHeight - 4 - boxH);
  stroke(C.edge);
  strokeWeight(1);
  fill(C.bar);
  rect(x, y, boxW, boxH, 4);
  noStroke();
  fill(C.text);
  setText(13, BOLD, LEFT, CENTER);
  text(name, x + 10, y + 14);
  fill(C.dimText);
  setText(10, BOLD, LEFT, CENTER);
  text(facts, x + 10, y + 29);
  if (where) text(where, x + 10, y + 42);

  const left = x + (boxW - w) / 2;
  const bottom = y + boxH - 10;
  if (tile) return drawSharp(patch, 0, 0, patch.width, patch.height, left, bottom - h, w, h);
  push();
  translate(left + w / 2, bottom);
  scale(shrink);
  if (type.plant) Plants.drawStill(type, 0, 0);
  else if (!art || !drawArt(art, 0, 0, { time: millis() / 1000 })) {
    fill(type.fill);
    rect(-own.w / 2, -own.h, own.w, own.h, 4);
  }
  pop();
}

// part of a canvas (sx, sy, sw, sh) with its px kept square
function drawCrisp(canvas, sx, sy, sw, sh, x, y, w, h) {
  const ctx = drawingContext;
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  const box = snapBox(x, y, w, h); // art.js
  ctx.drawImage(canvas, sx, sy, sw, sh, box.x, box.y, box.w, box.h);
  ctx.imageSmoothingEnabled = smooth;
}

// a still picture (a canvas, or part of one: sx, sy, sw, sh) in the editor at any size, with its px even. left
// to the canvas, one that isn't a whole number of times bigger or smaller gets some px wider than others, or
// loses whole rows of them, which mangles faces. so it's made bigger in whole steps, then eased down to size.
// only for pictures that don't change, since each size is kept
let sharpPictures = new WeakMap();
function drawSharp(canvas, sx, sy, sw, sh, x, y, w, h) {
  const box = snapBox(x, y, w, h); // art.js
  const m = drawingContext.getTransform();
  const wide = Math.round(box.w * m.a);
  const high = Math.round(box.h * m.d);
  const times = Math.max(wide / sw, high / sh);
  if (wide < 1 || high < 1 || m.b || m.c || (Number.isInteger(wide / sw) && Number.isInteger(high / sh))) return drawCrisp(canvas, sx, sy, sw, sh, x, y, w, h);
  if (!sharpPictures.has(canvas)) sharpPictures.set(canvas, new Map());
  const made = cached(sharpPictures.get(canvas), `${sx} ${sy} ${sw} ${sh} ${wide} ${high}`, () => { // looks.js
    const step = Math.ceil(times);
    const sized = (from, fx, fy, fw, fh, cw, ch, smooth) => {
      const c = document.createElement('canvas');
      c.width = cw;
      c.height = ch;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = smooth;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(from, fx, fy, fw, fh, 0, 0, cw, ch);
      return c;
    };
    const big = sized(canvas, sx, sy, sw, sh, sw * step, sh * step, false);
    return sized(big, 0, 0, big.width, big.height, wide, high, true);
  }, 60);
  drawCrisp(made, 0, 0, wide, high, box.x, box.y, box.w, box.h);
}

// a whole p5 image with drawSharp()
function drawSharpImage(img, x, y, w, h) {
  drawSharp(img.canvas, 0, 0, img.canvas.width, img.canvas.height, x, y, w, h);
}

// ---------- tiles as they look on a map ----------

// how many tiles across a patch is, and the tiles it's cut from the top left corner of: far enough that where they're
// trodden shows
const PATCH = { tiles: 4 };
let tilePatches = new WeakMap();

// a patch of a tile as a canvas, a picture px a px, drawn by the map's own code, so ground has its edge, its big
// picture of the ground and where it's trodden. drawn once, and again when the tile's pictures change
function tilePatch(type) {
  const made = [type.img, type.dualTiles, type.fieldArt, type.variantImgs, type.colour, type.surfaceColour, type.waves, type.melt, type.sheen, type.worn, TILE_TYPES[type.worn]?.dualTiles, type.rises];
  const kept = tilePatches.get(type);
  if (kept && made.every((v, i) => v === kept.made[i])) return kept.canvas;
  const px = TILE / ART_SCALE;
  const n = PATCH.tiles;
  // ground that blends hangs half a tile over the edges of where it is
  const edge = type.dualTiles ? px / 2 : 0;
  const size = n * px + edge * 2;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = lightGraphics(size, size); // lighting.js
  g.noSmooth();
  drawingInto(g, () => {
    noStroke();
    const at = (half) => (half * px) / 2 + edge;
    if (type.dualTiles) {
      const map = { get: (col, row) => (col >= 0 && col < n && row >= 0 && row < n ? type : null) };
      for (let row = 0; row <= n; row++) for (let col = 0; col <= n; col++) drawDualCorner(map, col, row, at, at); // dualgrid.js
      return;
    }
    for (let row = 0; row < n; row++) {
      for (let col = 0; col < n; col++) {
        const img = type.variantImgs.length ? [type.img, ...type.variantImgs][tileHash(col, row) % (type.variantImgs.length + 1)] : type.img;
        // a stepping stone's side hangs below its tile
        if (img) image(img, col * px, row * px, px, type.rises ? (px * img.height) / img.width : px);
        else {
          fill(type.fill);
          rect(col * px, row * px, px, px);
        }
      }
    }
    if (!type.liquid) return;
    // its waves and glints here and there, as it has on a map (surface.js)
    if (type.waves) {
      const tones = waveTones(type).at(-1); // over its deepest
      waveStrokes(0, 0, n * px, n * px, 3, (x, y, tone) => {
        drawingContext.fillStyle = `rgb(${tones[tone].map(Math.round).join(', ')})`;
        drawingContext.fillRect(x, y, 1, 1);
      });
    }
    if (type.melt) {
      const tones = meltTones(type);
      meltStreaks(0, 0, n * px, n * px, 3, (x, y, tone) => {
        drawingContext.fillStyle = `rgb(${tones[tone].map(Math.round).join(', ')})`;
        drawingContext.fillRect(x, y, 1, 1);
      });
    }
    if (type.sheen) {
      const size = n * px;
      const image = new ImageData(size, size);
      const all = { ox: 0, oy: 0, w: size, h: size, water: new Uint8Array(size * size).fill(1), kinds: [type] };
      paintSheen(all, type, millis() / 1000, 0, new Uint32Array(image.data.buffer));
      const sheen = document.createElement('canvas');
      sheen.width = sheen.height = size;
      sheen.getContext('2d').putImageData(image, 0, 0);
      drawingContext.drawImage(sheen, 0, 0);
    }
    const tones = Surface.palette(type).css;
    for (let i = 0; i < n * n; i++) {
      const left = (i % n) * px + Math.floor(surfaceHash(i, 1, 31) * 10);
      const top = Math.floor(i / n) * px + 2 + Math.floor(surfaceHash(i, 2, 31) * 11);
      drawingContext.fillStyle = i % 3 ? tones.mid : tones.light;
      drawingContext.fillRect(left, top, 2 + (i % 3) * 2, 1);
    }
  });
  canvas.getContext('2d').drawImage(g.elt, 0, 0);
  g.remove();
  tilePatches.set(type, { made, canvas });
  return canvas;
}

// a tile's square: the corner of a patch for ground that blends, so its edge and what it's made of both show, and
// some of the surface for a liquid with no picture, or a whole stepping stone. middle takes it from the middle of the patch instead. false for a tile that's just its picture or colour
function drawTileSquare(type, x, y, size, middle = false) {
  // one that rises is all of its picture, side and all
  if (type.rises && type.img) {
    const w = (size * type.img.width) / Math.max(type.img.width, type.img.height);
    const h = (size * type.img.height) / Math.max(type.img.width, type.img.height);
    noStroke();
    fill(EDITOR_COLOURS.well);
    rect(x, y, size, size);
    drawSharpImage(type.img, x + (size - w) / 2, y + (size - h) / 2, w, h);
    return true;
  }
  if (!type.dualTiles && !(type.liquid && !type.img)) return false;
  // a little square (in a shut folder) hasn't room for an edge
  const inside = middle || size < TILE / 2 + 4;
  // a picture px a game px, so there's a couple of tiles of it, but a tile on the map's its real size
  const across = middle ? size / ART_SCALE : size;
  const from = inside ? (TILE / ART_SCALE) * 1.5 : type.dualTiles ? 5 : 0;
  noStroke();
  fill(EDITOR_COLOURS.well);
  rect(x, y, size, size);
  drawSharp(tilePatch(type), from, from, across, across, x, y, size, size);
  return true;
}
