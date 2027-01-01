// an outline of whoever's behind something, so you never lose them: white for the player, red for enemies
// (drawBehindOutlines()). only once most of them is hidden (hiddenShare()), and only on the part that is, by a
// wall or a standing object, a picture px thick. it's drawn over the light and fog (sketch.js), so it shows in the dark too

const BEHIND = {
  player: '#ffffff',
  enemy: '#ff4a4a',
  // px something has to reach in over their picture to count, so brushing past a barrel draws nothing
  least: 8,
  // how much of them has to be hidden (0 to 1) for it to start showing, and for all of it to
  from: 0.85,
  full: 0.95,
};

// scratch pictures an art px a pixel, made as they're needed, with everyone hidden side by side: their
// shapes, what's in front of them, the shapes without their edges, and the outlines. a step at a time
// for all of them, since going between canvases is what's slow
let behindSheets = null;

// characters are the player and enemies near the screen, objects the standing ones on it (standingObjects()
// in tilemap.js). world positions, inside camera.begin/end
function drawBehindOutlines(characters, objects, map, view) {
  if (!characters.length) return;
  // spikes only hide feet
  const boxes = objects.filter((o) => !OBJECT_TYPES[o.type].damagePerStep && !OBJECT_TYPES[o.type].overhead).map((o) => ({ o, foot: (o.row + OBJECT_TYPES[o.type].height) * TILE, box: map.objectBox(o) }));
  // each one's place on the sheets: x, w and h, art px
  const spots = [];
  let [w, h] = [0, 0];
  for (const c of characters) {
    const box = behindBox(c);
    const front = thingsInFront(box, c.y + c.h / 2, boxes, map);
    if (!front.objects.length && !front.walls.length) continue;
    const much = Math.min(1, (hiddenShare(c, front, map) - BEHIND.from) / (BEHIND.full - BEHIND.from));
    if (much <= 0) continue;
    const spot = { c, box, front, much, x: w, w: (box.x1 - box.x0) / ART_SCALE, h: (box.y1 - box.y0) / ART_SCALE };
    spots.push(spot);
    w += spot.w;
    h = Math.max(h, spot.h);
  }
  if (!spots.length) return;
  const outlines = behindOutlines(spots, w, h, map, view);
  drawingContext.save();
  for (const { box, much, x, w, h } of spots) {
    const at = snapBox(box.x0, box.y0, w * ART_SCALE, h * ART_SCALE); // art.js
    drawingContext.globalAlpha = much;
    drawingContext.drawImage(outlines, x, 0, w, h, at.x, at.y, at.w, at.h);
  }
  drawingContext.restore();
}

// how much of c is hidden by what's in front of it (thingsInFront()), 0 to 1. goes by every other px of its standing
// picture and of theirs, so gaps in a fence or between leaves don't hide it, and neither does a tree that's
// opened up round you (Plants.treeOpening())
// shortcut: a moving object counts as its first frame, and nothing drawn onto one (a windmill's sails) counts
function hiddenShare(c, front, map) {
  const own = characterArt(c.settings, 'idle'); // character.js
  const corner = artLoaded(own) ? c.pictureCorner() : null;
  const x0 = corner?.x ?? c.x - c.w / 2;
  const y0 = corner?.y ?? c.y - c.h / 2;
  const { w, h } = corner ? characterDrawnSize(c.settings) : c;
  const body = corner ? pictureSolid(own, 0, artRow(own, c.facing), x0, y0) : () => true;
  const covers = front.objects.map((o) => objectSolid(o, map));
  const step = ART_SCALE * 2;
  let [all, hidden] = [0, 0];
  for (let y = y0 + step / 2; y < y0 + h; y += step) {
    for (let x = x0 + step / 2; x < x0 + w; x += step) {
      if (!body(x, y)) continue;
      all++;
      if (front.walls.some((b) => x >= b.x0 && x < b.x1 && y >= b.y0 && y < b.y1)) hidden++;
      else hidden += covers.reduce((most, cover) => Math.max(most, cover(x, y)), 0);
    }
  }
  return all ? hidden / all : 0;
}

// (x, y) => how much object o hides what's behind it there, 0 to 1, world px
function objectSolid(o, map) {
  const type = OBJECT_TYPES[o.type];
  if (type.lightMarker) return () => 0;
  const art = getArt(map.pictureOf(o), 'object', type.name);
  // no picture: it's drawn as a box on its tiles
  if (!artLoaded(art)) return (x, y) => Number(x >= o.col * TILE && x < (o.col + type.width) * TILE && y >= o.row * TILE && y < (o.row + type.height) * TILE);
  const { w, h } = artDrawnSize(art);
  const solid = pictureSolid(art, objectFrame(o, art, map) ?? 0, 0, onArtGrid((o.col + type.width / 2) * TILE) - Math.round(w / 2), onArtGrid((o.row + type.height) * TILE) - h);
  const opening = Plants.treeOpening(o, map, player);
  if (!opening) return (x, y) => Number(solid(x, y));
  // as Plants.rubOut() fades it
  return (x, y) => {
    const out = Math.hypot(x - opening.x, y - opening.y) / opening.r;
    return solid(x, y) ? 1 - opening.much * Math.max(0, Math.min(1, (1 - out) / (1 - PLANTS.open))) : 0;
  };
}

// (x, y) => is there anything of a frame and row of art there, drawn with its top left at left, top? world px
function pictureSolid(art, frame, row, left, top) {
  const px = Plants.pxOf(art); // plants.js
  const { w, h } = frameSize(art);
  return (x, y) => {
    const i = Math.floor((x - left) / art.scale);
    const j = Math.floor((y - top) / art.scale);
    return i >= 0 && i < w && j >= 0 && j < h && px[(row * h + j) * art.img.width + frame * w + i] >>> 24 > 127;
  };
}

// the box round c's picture with room to spare, world px, with its picture's px on whole art px of it
function behindBox(c) {
  const size = characterDrawnSize(c.settings); // character.js
  const corner = c.pictureCorner() ?? { x: Math.round(c.x), y: Math.round(c.y) };
  const w = Math.max(size?.w ?? 0, c.w) + TILE;
  const h = Math.max(size?.h ?? 0, c.h) + TILE + c.air;
  const on = (v, grid) => grid + Math.floor((v - grid) / ART_SCALE) * ART_SCALE;
  const x0 = on(c.x - w / 2, corner.x);
  const y0 = on(c.y + c.h / 2 + TILE / 2 - h, corner.y);
  return { x0, y0, x1: x0 + Math.ceil(w / ART_SCALE) * ART_SCALE, y1: y0 + Math.ceil(h / ART_SCALE) * ART_SCALE };
}

// what's drawn over someone in box (behindBox()) with their feet at feet, by BEHIND.least or more:
// { objects, walls }. objects level with them are too, the same as the order in sketch.js. boxes are
// { o, foot, box }
function thingsInFront(box, feet, boxes, map) {
  const inset = TILE / 2 + BEHIND.least;
  const inner = { x0: box.x0 + inset, y0: box.y0 + inset, x1: box.x1 - inset, y1: box.y1 - inset };
  const over = (b) => b.x0 < inner.x1 && b.x1 > inner.x0 && b.y0 < inner.y1 && b.y1 > inner.y0;
  return {
    objects: boxes.filter((b) => b.foot >= feet && over(b.box)).map((b) => b.o),
    walls: map.wallsInFront(inner, feet).length ? map.wallsInFront(box, feet) : [],
  };
}

// the outlines of everyone in spots, on a canvas w by h
function behindOutlines(spots, w, h, map, view) {
  if (!behindSheets || behindSheets[0].width < w || behindSheets[0].height < h) {
    const was = behindSheets?.[0];
    behindSheets?.forEach((g) => g.remove());
    behindSheets = Array.from({ length: 4 }, () => lightGraphics(Math.max(w, was?.width ?? 0), Math.max(h, was?.height ?? 0))); // lighting.js
  }
  const [shape, cover, inside, outline] = behindSheets;
  for (const { drawingContext: ctx } of behindSheets) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, w, h);
  }
  // draw() for each one in world positions, kept to their place on sheet g
  const each = (g, draw) => drawingInto(g, () => {
    for (const spot of spots) {
      push();
      drawingContext.beginPath();
      drawingContext.rect(spot.x, 0, spot.w, spot.h);
      drawingContext.clip();
      drawingContext.setTransform(1 / ART_SCALE, 0, 0, 1 / ART_SCALE, spot.x - spot.box.x0 / ART_SCALE, -spot.box.y0 / ART_SCALE);
      draw(spot);
      pop();
    }
  });
  const onto = (g, blend, from, dx = 0, dy = 0) => {
    g.drawingContext.globalCompositeOperation = blend;
    g.drawingContext.drawImage(from.canvas, 0, 0, w, h, dx, dy, w, h);
  };

  each(shape, ({ c }) => {
    // over and over while it's blinking see-through (blink() in character.js), or its middle would show
    for (let i = c.invincible > 0 || c.safe > 0 ? 8 : 1; i > 0; i--) c.drawBody();
  });
  each(cover, ({ front }) => {
    for (const o of front.objects) map.drawObject(o, view, false);
    drawingContext.fillStyle = '#000000';
    for (const b of front.walls) drawingContext.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
  });
  // the shape's own outermost px, so it's just their size: all of it less the px with some of it on every side
  onto(inside, 'source-over', shape);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) onto(inside, 'destination-in', shape, dx, dy);
  onto(outline, 'source-over', shape);
  onto(outline, 'destination-out', inside);
  onto(outline, 'destination-in', cover);
  const ctx = outline.drawingContext;
  ctx.globalCompositeOperation = 'source-in';
  // source-in clears all but what it's filling unless it's clipped, so all red, then the player's white over that
  ctx.fillStyle = BEHIND.enemy;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = BEHIND.player;
  for (const { c, x, w, h } of spots) if (c === player) ctx.fillRect(x, 0, w, h);
  return outline.canvas;
}
