// how an item shows its rarity. in a slot it's a strip of its colour along the bottom (drawSlotItem()).
// on the ground, being thrown and in the editor's palette it's an outline round the item's own shape
// (drawOutlinedItem()), a picture px thick and shaded like the rest of the art, lit from above. at night
// it also lights the ground round it (drops in lightkinds.js).
//
// each rarity in RARITIES (items.js) has:
//   colour  the strip's and the outline's
//   halo    a second, fainter outline round the first, so the best ones don't only differ in colour
//   glint   about how many seconds between glints of light running across it, 0 for none

const ITEM_OUTLINE = {
  // the outline's top and bottom are its colour mixed this much with these
  light: ['#ffffff', 0.35],
  shade: ['#4a2348', 0.4],
  // the second outline's opacity
  halo: 0.5,
  // a glint: seconds it takes to cross, how many picture px wide it is, how far it moves at a time, and
  // its opacity
  glintTime: 0.45,
  glintWidth: 3,
  glintStep: 2,
  glint: 0.75,
  // picture px of room round the item for both outlines
  room: 2,
};

// an item in a slot, centred on x, y, iconSize px square, over its rarity's strip. half is half the slot's size
function drawSlotItem(item, x, y, iconSize, half) {
  noStroke();
  fill(itemRarity(item).colour);
  rect(x - half, y + half - UI_PX * 2, half * 2, UI_PX);
  drawItemIcon(item, x - iconSize / 2, y - iconSize / 2, iconSize);
}

// an item centred on x, y, iconSize px square, with its rarity's outline round it. seed keeps items next to
// each other from glinting together, and has to stay the same while one moves
function drawOutlinedItem(item, x, y, iconSize, seed = x + y) {
  const rarity = itemRarity(item);
  const time = millis() / 1000;
  const left = x - iconSize / 2;
  const top = y - iconSize / 2;
  const art = getArt(item.type.image, 'item', item.type.name); // art.js
  if (!artLoaded(art)) {
    // no picture: a square round the placeholder's
    if (!art?.img) {
      noStroke();
      fill(rarity.colour);
      rect(left - ART_SCALE, top - ART_SCALE, iconSize + ART_SCALE * 2, iconSize + ART_SCALE * 2, 5);
    }
    drawItemIcon(item, left, top, iconSize);
    return;
  }
  const sheet = outlinedSheet(art, rarity, artFrame(art, time));
  const px = iconSize / frameSize(art).w;
  const room = ITEM_OUTLINE.room * px;
  const box = snapBox(left - room, top - room, sheet.w * px, sheet.h * px);
  drawingContext.drawImage(sheet.canvas, glintFrame(rarity, sheet.glints, time, seed) * sheet.w, 0, sheet.w, sheet.h, box.x, box.y, box.w, box.h);
}

// which picture of its sheet an outlined item's on: 0 with no glint, or how far across the glint is. each
// one comes at a different point in its turn, so they never tick like a clock
function glintFrame(rarity, glints, time, seed) {
  if (!rarity.glint) return 0;
  const turns = time / rarity.glint + glowHash(seed);
  const turn = Math.floor(turns);
  const since = (turns - turn) * rarity.glint - glowHash(turn + seed) * (rarity.glint - ITEM_OUTLINE.glintTime);
  if (since < 0 || since >= ITEM_OUTLINE.glintTime) return 0;
  return 1 + Math.floor((since / ITEM_OUTLINE.glintTime) * glints);
}

// the sheets made so far, by the item's picture, then rarity and frame
const outlinedSheets = new WeakMap();

// a frame of an item's picture with its rarity's outline, then again with a glint at each step across it, side
// by side: { canvas, w, h, glints }. only made once each, so drawing one is a single picture
function outlinedSheet(art, rarity, frame) {
  if (!outlinedSheets.has(art.img)) outlinedSheets.set(art.img, new Map());
  const made = outlinedSheets.get(art.img);
  const key = `${rarity.name} ${frame}`;
  if (made.has(key)) return made.get(key);

  const { room, light, shade, halo, glint, glintWidth, glintStep } = ITEM_OUTLINE;
  const size = frameSize(art);
  const w = size.w + room * 2;
  const h = size.h + room * 2;
  const glints = rarity.glint ? Math.ceil((w + h) / glintStep) : 0;
  const blank = (width) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    return ctx;
  };
  const source = art.img.canvas;
  const s = source.width / art.img.width;
  const stamp = (ctx, dx, dy) => ctx.drawImage(source, s * frame * size.w, 0, s * size.w, s * size.h, room + dx, room + dy, size.w, size.h);
  // its shape grown by reach px, in the light, the colour and the shade from top to bottom
  const outline = (reach) => {
    const ctx = blank(w);
    for (let dy = -reach; dy <= reach; dy++) {
      for (let dx = Math.abs(dy) - reach; dx <= reach - Math.abs(dy); dx++) stamp(ctx, dx, dy);
    }
    ctx.globalCompositeOperation = 'source-atop';
    const base = color(rarity.colour);
    const tones = [lerpColor(base, color(light[0]), light[1]), base, lerpColor(base, color(shade[0]), shade[1])];
    tones.forEach((tone, i) => {
      const from = Math.round((h * i) / 3);
      ctx.fillStyle = tone.toString('#rrggbb');
      ctx.fillRect(0, from, w, Math.round((h * (i + 1)) / 3) - from);
    });
    return ctx.canvas;
  };

  const still = blank(w);
  if (rarity.halo) {
    still.globalAlpha = halo;
    still.drawImage(outline(2), 0, 0);
    still.globalAlpha = 1;
  }
  still.drawImage(outline(1), 0, 0);
  stamp(still, 0, 0);

  const sheet = blank(w * (glints + 1));
  sheet.drawImage(still.canvas, 0, 0);
  for (let i = 0; i < glints; i++) {
    const one = blank(w);
    one.drawImage(still.canvas, 0, 0);
    one.globalCompositeOperation = 'source-atop';
    one.globalAlpha = glint;
    one.fillStyle = light[0];
    // slanted across the way most items point, so it runs along a blade rather than lighting it all at once
    for (let y = 0; y < h; y++) one.fillRect(i * glintStep - h + y, y, glintWidth, 1);
    sheet.drawImage(one.canvas, w * (i + 1), 0);
  }
  const done = { canvas: sheet.canvas, w, h, glints };
  made.set(key, done);
  return done;
}

// turns any number into a random looking 0 to 1 that's always the same for that number
function glowHash(n) {
  const s = Math.sin(n * 12.9898) * 43758.5453;
  return s - Math.floor(s);
}
