// shadows: what blocks light, walls and buildings as boxes (step 3 and 5 of lighting.js) and standing
// things' silhouettes laid along the ground (layShadow())
//
// ---------- what casts shadows ----------
// the game can't tell from a picture how tall a thing is or which pixels are its roof, so the files
// say, with "shadow" and "shadowHeight":
//   tiles     shadowHeight: px tall (tileHeight() in tiles.js). null (normal) is WALL_HEIGHT for
//             solid tiles that block sight (walls), and none for the rest. one short of the ceiling
//             (reachesCeiling()) is a low wall (a barrier, a counter): it blocks what's lower and shadows what's behind it,
//             and a lamp well above it (LIGHTING.overWall) lights its top. 0 is a wall's face: a wall
//             is its top and the faces under it, blocking light as one block from the faces' foot
//             (shadowBoxes()), and the faces are lit as the floor at their foot is (fillBoxShadows(),
//             faceLight()). a shadow reaching a face climbs it rather than lying on past it as if it
//             were floor: a box's as far up as the line past its top gets (boxOnFace()), a standing
//             thing's upright, as high as it had height left (layWallShadow()). faces need a wall with a
//             height above them (up the screen) or light goes straight through them (mapLightLeaks()
//             finds those). walls up to the ceiling are the solid mass: lamps hang below them,
//             so nothing gets past and their tops only get the sky. standing things' shadows never
//             fall on a wall's top (cutShadows()'s except), it's above them
//   objects   shadow: "sprite" (normal for standing objects) slants its picture along the ground as its
//             shadow, for trees, lamp posts, signs and anything that isn't a box. "box" is a building
//             (houses, shacks, skyscrapers): its shadow's its picture slanted the same way, so it's
//             the picture's shape (logs past its sides, a chimney, a spire), less its roof, drawn as
//             deep as its tiles above its front, which isn't height. it blocks all the light, like a
//             wall (its tiles as a block till its picture's loaded). shadowHeight is how tall its
//             front wall is, the roof above it lit by the sky (normal: its picture's height above its
//             tiles). gable: px its front rises to a point in the middle above that, for a gable end
//             facing us (a crypt), so the roof either side of the point is lit as roof. a list of boxes, each { "x", "y", "w", "h", "height" } in tiles from its top left
//             tile, for buildings that aren't one block (an L shaped house, a tower on a shop). "none"
//             for nothing (rugs, puddles). lying down objects are "none" normally
//             shadowDepth: px. a picture slanted is a flat thing standing up (a tree, a post, a sign),
//             but a boulder, a cart or a crate is drawn with its top showing, shadowDepth px of its
//             picture, which is its base seen from above, not height. its shadow is then cast from
//             all of that base, front to back, each slice its picture less those px (layShadow()), as
//             a building's blocks are, so it's as thick lit
//             from the side as from the front, only what's above the base counts as height, and its
//             top stays lit with the light behind it (facing()). 0 (normal) for flat upright things.
//             round: that base is round, not a box, with a flat top (a barrel). peak: round, and it
//             narrows as it goes up (a rock), so more of its picture is height
//   characters  always "sprite", from their silhouette, or their real shape if they lie along the floor (shadowImage
//             in enemies.js, lyingShape())
// a building's picture is front wall at the bottom (shadowHeight px of it) and roof above, which is how
// it knows to light the front by what reaches its base and the roof by the sky.
// a standing object's front (a building's front wall, anything else's whole picture) stands at its base
// like a wall's face, so a shadow reaching it climbs it rather than going on under it (frontsLit()).
// View > Tile heights in the editor shows what every tile is and outlines those fronts
// (drawTileHeights())
//

// ---------- shadows: what blocks light ----------

// where light gets through walls on a map (the editor's Check for problems, mapProblems() in
// mapcheck.js, and tests/lighting-check.js for every map), each { text, col, row }:
//   a wall's face (a solid tile, shadowHeight 0) with floor straight behind it up the screen, not a
//   wall with a height, so light goes through it both ways. one per run of them along a row
//   a lamp without shadows near enough a wall to light the floor behind it, where it'd be in the
//   wall's shadow if it had them
// map is a TileMap or like one: left, top, cols, rows, get(col, row) and objects
function mapLightLeaks(map) {
  const leaks = [];
  const face = (type) => wallFace(type) && !type.ledge;
  const floor = (type) => Boolean(type) && !type.solid;
  for (let row = map.top; row < map.top + map.rows; row++) {
    let run = null;
    for (let col = map.left; col <= map.left + map.cols; col++) {
      let behind = row;
      if (face(map.get(col, row))) while (face(map.get(col, behind - 1))) behind--;
      const leaky = face(map.get(col, row)) && behind === row && floor(map.get(col, row - 1));
      if (leaky && !run) run = { col, name: map.get(col, row).name };
      if (!leaky && run) {
        const n = col - run.col;
        leaks.push({ text: `${n === 1 ? 'A' : n} ${run.name} wall tile${n === 1 ? ' has' : 's have'} floor right behind, so light goes through. Put a wall with a height (shadowHeight above 0) behind, or give it one`, col: run.col, row });
        run = null;
      }
    }
  }
  for (const obj of map.objects) {
    const type = OBJECT_TYPES[obj.type];
    for (const spot of lightSpots(type?.light)) {
      const l = placedLight(placedLight(LIGHT_TYPES[spot.light], spot), obj.light);
      if (!l || l.shadows || l.window) continue;
      const x = (obj.col + type.width / 2) * TILE + placedNumber(obj.light, 'x', 0) + (spot.x ?? 0);
      const y = (obj.row + type.height) * TILE - (type.lightMarker ? TILE / 2 : 0) + placedNumber(obj.light, 'y', 0) + (spot.y ?? 0);
      if (lightBlocked(map, x, y, l, l.radius / 2)) leaks.push({ text: `A ${obj.type}'s light (${spot.light}) has no shadows and shines through a wall. Tick its Shadows, or make it smaller`, col: obj.col, row: obj.row });
    }
  }
  return leaks;
}

// does light l (its settings) at x, y (world px) light any floor within reach px, in its beam, that a
// wall should hide from it? the line to a spot on the floor passes a wall h tall at a part t of the way
// there under its height * (1 - t)
function lightBlocked(map, x, y, l, reach) {
  const z = l.height;
  const c0 = Math.floor(x / TILE);
  const r0 = Math.floor(y / TILE);
  const span = Math.ceil(reach / TILE);
  for (let row = r0 - span; row <= r0 + span; row++) {
    for (let col = c0 - span; col <= c0 + span; col++) {
      const type = map.get(col, row);
      if (!type || type.solid) continue;
      const tx = (col + 0.5) * TILE;
      const ty = (row + 0.5) * TILE;
      const d = Math.hypot(tx - x, ty - y);
      if (d > reach) continue;
      const off = Math.abs(((Math.atan2(ty - y, tx - x) * 180) / Math.PI - l.aim + 540) % 360 - 180);
      if (l.cone < 360 && off > l.cone / 2) continue;
      for (let step = TILE / 4; step < d; step += TILE / 4) {
        const t = step / d;
        const wc = Math.floor((x + (tx - x) * t) / TILE);
        const wr = Math.floor((y + (ty - y) * t) / TILE);
        if (wc === c0 && wr === r0) continue;
        if (tileHeight(map.get(wc, wr)) > z * (1 - t)) return true;
      }
    }
  }
  return false;
}

// the solid blocks in a world box: walls and objects that are "box" or a list of boxes. a wall is a
// column's run of tops the same height and the faces under them (how tall tiles stand, tiles.js), one
// block standing from the faces' foot, and the same walls side by side are one box, so a wall is a box
// or two rather than hundreds. each { x0, y0, x1, y1, h, owner, tile, face (where a wall's faces start,
// y1 with none) }, world px
function shadowBoxes(map, area) {
  const boxes = [...wallBoxes(map, area)];
  for (const obj of map.builtObjects?.() ?? map.objects) {
    const type = OBJECT_TYPES[obj.type];
    if (!type) continue;
    for (const box of objectBoxes(obj, type)) {
      if (box.x1 < area.left || box.x0 > area.right || box.y1 < area.top || box.y0 > area.bottom) continue;
      boxes.push(box);
    }
  }
  return boxes;
}

// the walls of shadowBoxes(). they're the same till the area's over other tiles or a tile's changed
const WALL_BOXES = { map: null, key: '', boxes: [] };

function wallBoxes(map, area) {
  const key = [area.left, area.right, area.top, area.bottom].map((v) => Math.floor(v / TILE)).join() + ` ${map.stamp}`;
  if (WALL_BOXES.map !== map || WALL_BOXES.key !== key) Object.assign(WALL_BOXES, { map, key, boxes: findWallBoxes(map, area) });
  return WALL_BOXES.boxes;
}

function findWallBoxes(map, area) {
  const boxes = [];
  const firstCol = Math.max(map.left, Math.floor(area.left / TILE));
  const lastCol = Math.min(map.left + map.cols - 1, Math.floor(area.right / TILE));
  const firstRow = Math.max(map.top, Math.floor(area.top / TILE));
  const lastRow = Math.min(map.top + map.rows - 1, Math.floor(area.bottom / TILE));
  // the column before's walls, by "top,face,foot,height", to join this column's onto
  let open = new Map();
  for (let col = firstCol; col <= lastCol; col++) {
    const now = new Map();
    for (let row = firstRow; row <= lastRow; row++) {
      const h = tileHeight(map.get(col, row));
      if (h <= 0) continue;
      // its top and faces, even past the area
      let top = row;
      while (top > map.top && tileHeight(map.get(col, top - 1)) === h) top--;
      while (row < lastRow && tileHeight(map.get(col, row + 1)) === h) row++;
      const face = row + 1;
      while (wallFace(map.get(col, row + 1))) row++;
      // a wall's faces go on down to the floor behind a raised wall's top drawn over them (a divider
      // meeting a back wall, TileMap.raisedWall()), so it stands as the rest of it does. they're lit
      // only down to `shown`, where they're drawn: below it the divider's top is lit as the rest of it
      const shown = (row + 1) * TILE;
      const raised = h > 0 && map.raisedWall?.(col, row + 1);
      if (raised && raised.top === row + 1 && wallFace(map.get(col, row))) row = Math.min(row + raised.up, raised.foot - 1);
      // a divider's top climbing a back wall (TileMap.openGround()) is drawn over the wall, not floor
      const climbs = Boolean(map.raisedWall?.(col, top)) && Boolean(map.get(col, top - 1)?.solid);
      const key = `${top},${face},${row},${h},${shown},${climbs}`;
      const before = open.get(key);
      if (before) {
        before.x1 = (col + 1) * TILE;
        now.set(key, before);
      } else {
        // a tall wall's top is drawn its faces' height above where it stands, so it stands from back to
        // its foot: a pillar (a top over three faces) on its foot tile, not four tiles deep. a low wall's
        // top isn't sky lit (step 5), so it stays in its own shadow
        const back = h >= WALL_HEIGHT ? top + (row + 1 - face) : top;
        const box = { x0: col * TILE, y0: top * TILE, x1: (col + 1) * TILE, y1: (row + 1) * TILE, h, owner: null, tile: true, ceiling: reachesCeiling(map.get(col, top)), raised: Boolean(map.raisedWall?.(col, top)), stands: Boolean(map.freeStanding?.(col, top)), face: face * TILE, back: Math.min(back, row) * TILE, shown, climbs };
        boxes.push(box);
        now.set(key, box);
      }
    }
    open = now;
  }
  return boxes;
}

// an object's blocks, from its shadow setting (top of the file)
function objectBoxes(obj, type) {
  const shadow = objectShadow(type);
  if (Array.isArray(shadow)) {
    return shadow.map((b) => ({ x0: (obj.col + b.x) * TILE, y0: (obj.row + b.y) * TILE, x1: (obj.col + b.x + b.w) * TILE, y1: (obj.row + b.y + b.h) * TILE, h: b.height ?? objectHeight(type), owner: obj, tile: false }));
  }
  if (shadow !== 'box') return [];
  // (a building in the light map's atlas casts its silhouette instead, layShadow())
  return [{ x0: obj.col * TILE, y0: obj.row * TILE, x1: (obj.col + type.width) * TILE, y1: (obj.row + type.height) * TILE, h: objectHeight(type), owner: obj, tile: false }];
}

function objectShadow(type) {
  return type.shadow ?? (type.standing ? 'sprite' : 'none');
}

// how tall a box object is: its shadowHeight, or its picture's height above its tiles, or a tile
function objectHeight(type) {
  if (type.shadowHeight !== null && type.shadowHeight !== undefined) return type.shadowHeight;
  const size = artDrawnSize(getArt(type.image, 'object', type.name)); // art.js
  return size ? Math.max(4, size.h - type.height * TILE) : TILE;
}

// solid things with a base (shadowDepth) standing side by side, touching on the same row (a row of
// crates, benches end to end), as a Map of each to the middle of its row (world px across): a close
// light's shadow of each goes the way from the light to that, so they lie side by side like one wide
// thing's. each going its own way from its own middle, they parted, light between them
function rowMiddles(objects) {
  const rows = new Map();
  for (const obj of objects) {
    const type = OBJECT_TYPES[obj.type];
    if (!type?.solid || !(type.shadowDepth > 0) || objectShadow(type) !== 'sprite') continue;
    const feet = obj.row + type.height;
    if (!rows.has(feet)) rows.set(feet, []);
    rows.get(feet).push({ obj, x0: obj.col, x1: obj.col + type.width });
  }
  const middles = new Map();
  for (const row of rows.values()) {
    row.sort((p, q) => p.x0 - q.x0);
    for (let i = 0; i < row.length;) {
      let j = i;
      let right = row[i].x1;
      while (j + 1 < row.length && row[j + 1].x0 <= right) right = Math.max(right, row[++j].x1);
      if (j > i) for (let k = i; k <= j; k++) middles.set(row[k].obj, ((row[i].x0 + right) / 2) * TILE);
      i = j + 1;
    }
  }
  return middles;
}

// px along the ground a px of height's shadow goes for something h px tall, from how far it really would
// (per, Infinity from a light no higher than it): the same while it's short, easing up to `times` its height,
// or `most` px if that's less, so it still grows as the sun goes down but never into a streak
function shadowLength(per, h, times = LIGHTING.sunShadow, most = LIGHTING.longestShadow) {
  const limit = Math.min(times, most / Math.max(1, h));
  return limit * Math.tanh(per / limit);
}

// the most times its height a thing's shadow from the sun gets: more the lower it is (low, skyAt() in lighting.js)
function sunLongest(low = 0) {
  return LIGHTING.sunShadow + (LIGHTING.lowSun.shadow - LIGHTING.sunShadow) * low;
}

// the shadow of a box from a light, as a list of points round it on the ground (convex, including the
// box's own footprint). from a point light at x, y, z (z LIGHTING.overWall or more above the box: the
// top's corners are pushed out from the light until they hit the ground; lower, the shadow runs out
// past reach). from the
// sun, `away` is how far a px of height pushes it, { x, y }. base (px up) puts the ground that high
// instead: the shadow on a low wall's top
function boxShadow(box, light, away, base = 0) {
  // where it stands on the ground: a wall from its back (shadowBoxes())
  const y0 = box.back ?? box.y0;
  const corners = [[box.x0, y0], [box.x1, y0], [box.x1, box.y1], [box.x0, box.y1]];
  if (!away && light.z < box.h + (light.over ?? LIGHTING.overWall)) {
    // all of the wedge behind it, between its outermost corners from the light, out past reach, with
    // a ray down the middle too: its corners pushed out alone stopped short of reach past the far side
    // of a long wall right by the light (a flashlight held against it shone on past)
    const middle = Math.atan2((y0 + box.y1) / 2 - light.y, (box.x0 + box.x1) / 2 - light.x);
    const turns = corners.map(([x, y]) => ((Math.atan2(y - light.y, x - light.x) - middle + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    const from = Math.min(...turns);
    const to = Math.max(...turns);
    const far = light.radius * 1.6 + Math.max(...corners.map(([x, y]) => Math.hypot(x - light.x, y - light.y)));
    const rays = [from, (from + to) / 2, to].map((t) => [light.x + Math.cos(middle + t) * far, light.y + Math.sin(middle + t) * far]);
    return convexHull([...corners, ...rays]);
  }
  const pushed = corners.map(([x, y]) => {
    if (away) {
      const k = Math.min(box.h - base, LIGHTING.longestShadow / Math.max(0.01, Math.hypot(away.x, away.y)));
      return [x + away.x * k, y + away.y * k];
    }
    const dx = x - light.x;
    const dy = y - light.y;
    const far = (light.radius * 1.6 + Math.hypot(dx, dy)) / Math.max(1, Math.hypot(dx, dy));
    const k = Math.min(far, (light.z - base) / (light.z - box.h));
    return [light.x + dx * k, light.y + dy * k];
  });
  return convexHull([...corners, ...pushed]);
}

// where a light in a wall box is inside it, world px: from `from`, or a pillar walked behind
// (TileMap.freeStanding()) only from its foot tile, where it stands: its top and upper faces are drawn
// over open floor, and a flashlight held there is behind it, so it's shadowed by it
function solidFrom(box, from) {
  return box.stands ? box.back : from;
}

// where a wall box's faces stop being drawn, world px: its foot, or a divider's top drawn over the
// rest (shadowBoxes())
function shownTo(box) {
  return box.shown ?? box.y1;
}

// where a convex shape (points round it) crosses the line y = at, [left, right], or null
function hullAcross(points, at) {
  let left = Infinity;
  let right = -Infinity;
  points.forEach(([x0, y0], i) => {
    const [x1, y1] = points[(i + 1) % points.length];
    if ((y0 - at) * (y1 - at) > 0 || y0 === y1) return;
    const x = x0 + ((at - y0) / (y1 - y0)) * (x1 - x0);
    left = Math.min(left, x);
    right = Math.max(right, x);
  });
  return left < right ? [left, right] : null;
}

// box's shadow up wall's face from light l (or the sun, `away` as in boxShadow()), as points round it
// in world px, a face drawn with its height going up the screen from its foot (y1). where the lines
// from the light past the box's corners meet the face's upright plane, so a low wall's shadow climbs
// a wall behind it only part way, higher the nearer it stands, rather than all the way up it. null when
// that can't be worked out (the box isn't wholly in front of the face with the light in front of it,
// or the light's too low to see over it, when its shadow's endless): the face then takes the shadow on
// the floor at its foot, straight up it (faceShadow())
function boxOnFace(box, wall, l, away) {
  const back = box.back ?? box.y0;
  if (box === wall || back < wall.y1) return null;
  let a = null;
  if (away) {
    // only as long as it is on the floor (boxShadow())
    const k = Math.min(1, LIGHTING.longestShadow / (Math.max(0.01, Math.hypot(away.x, away.y)) * box.h));
    a = { x: away.x * k, y: away.y * k };
    if (a.y > -0.01) return null;
  } else if (l.y <= box.y1 + 0.5 || l.z < box.h + LIGHTING.overWall) return null;
  const points = [];
  for (const x of [box.x0, box.x1]) {
    for (const y of [back, box.y1]) {
      for (const z of [0, box.h]) {
        if (a) {
          // px of height it drops getting from y to the face's plane
          const drop = (wall.y1 - y) / a.y;
          points.push([x + a.x * drop, wall.y1 - (z - drop)]);
        } else {
          const t = (wall.y1 - l.y) / (y - l.y);
          points.push([l.x + t * (x - l.x), wall.y1 - (l.z + t * (z - l.z))]);
        }
      }
    }
  }
  return convexHull(points);
}

// the shadows of boxes (near light l, or the sun) on wall's face, added to ctx's path in world
// positions, cut to world box `clip` (the face, or the part of it that's used): each box's up the face
// where it can be (boxOnFace()), otherwise what's on the floor at the face's foot, straight up (its own
// from a light behind it, a wall beside it). hulls: each box's boxShadow(), worked out once for all
// the faces. cut here rather than with the canvas's clip, which was a lot of canvas calls a face
function faceShadow(ctx, boxes, hulls, wall, l, away, clip) {
  const foot = wall.y1 + 0.5;
  // the tops of low walls the floor at its foot runs over, lit by a lamp well above them, with only
  // taller boxes' shadows on them (fillBoxShadows()): a barrier up against a wall's foot
  const tops = away ? [] : boxes.filter((b) => b.tile && !b.ceiling && l.z >= b.h + LIGHTING.overWall && b.y0 <= foot && foot < b.face);
  boxes.forEach((box, i) => {
    const up = boxOnFace(box, wall, l, away);
    if (up) {
      const cut = clipToBox(up, clip);
      if (cut.length < 3) return;
      ctx.moveTo(cut[0][0], cut[0][1]);
      for (const [x, y] of cut.slice(1)) ctx.lineTo(x, y);
      ctx.closePath();
      return;
    }
    const across = hullAcross(hulls[i], foot);
    if (!across) return;
    let parts = [[Math.max(across[0], clip.x0), Math.min(across[1], clip.x1)]];
    for (const t of tops) {
      if (box.h > t.h) continue;
      parts = parts.flatMap(([a, b]) => [[a, Math.min(b, t.x0)], [Math.max(a, t.x1), b]]);
    }
    for (const [a, b] of parts) if (a < b) ctx.rect(a, clip.y0, b - a, clip.y1 - clip.y0);
  });
}

// the part of a convex shape (points round it) inside box { x0, y0, x1, y1 } (Sutherland-Hodgman)
function clipToBox(points, box) {
  let out = points;
  for (const [axis, edge, keep] of [[0, box.x0, 1], [0, box.x1, -1], [1, box.y0, 1], [1, box.y1, -1]]) {
    const inside = (p) => (p[axis] - edge) * keep >= 0;
    const was = out;
    out = [];
    was.forEach((p, i) => {
      const q = was[(i + 1) % was.length];
      if (inside(p)) out.push(p);
      if (inside(p) !== inside(q)) {
        const t = (edge - p[axis]) / (q[axis] - p[axis]);
        out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    });
    if (!out.length) return out;
  }
  return out;
}

// wall's face (a box, world px) and margin px round it, but not past a side another of faces is
// beside: a shadow drawn there to soften against was cut into that face too, a dark stripe down its edge
function pastFace(wall, faces, margin) {
  const next = (test) => faces.some((o) => o !== wall && test(o));
  const across = (o) => o.x0 < wall.x1 && o.x1 > wall.x0;
  const upDown = (o) => o.face < wall.y1 && o.y1 > wall.face;
  return {
    x0: wall.x0 - (next((o) => upDown(o) && o.x1 <= wall.x0 && o.x1 > wall.x0 - margin) ? 0 : margin),
    x1: wall.x1 + (next((o) => upDown(o) && o.x0 >= wall.x1 && o.x0 < wall.x1 + margin) ? 0 : margin),
    y0: wall.face - (next((o) => across(o) && o.y1 <= wall.face && o.y1 > wall.face - margin) ? 0 : margin),
    y1: wall.y1 + (next((o) => across(o) && o.face >= wall.y1 && o.face < wall.y1 + margin) ? 0 : margin),
  };
}

// the box round rects ({ x, y, w, h })
function boundsOf(rects) {
  const x = Math.min(...rects.map((r) => r.x));
  const y = Math.min(...rects.map((r) => r.y));
  return { x, y, w: Math.max(...rects.map((r) => r.x + r.w)) - x, h: Math.max(...rects.map((r) => r.y + r.h)) - y };
}

// the points round the outside of some points, in order (monotone chain)
function convexHull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower.at(-2), lower.at(-1), q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper = [];
  for (const q of p.reverse()) {
    while (upper.length >= 2 && cross(upper.at(-2), upper.at(-1), q) <= 0) upper.pop();
    upper.push(q);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

// how far up thing t's picture (px over its feet) what stands on its base's middle starts. a round thing is as wide
// as it gets in line with its middle, half its base up
function middleUp(t) {
  return t.round ? t.depth / 2 : t.top;
}

// how many rows (cell px each) at the top of thing t's picture, whose top's up px over middleUp(), aren't it standing
// any higher but the back of its top, seen from above. narrowing to the back edge, they gave its shadow a point
function skippedRows(t, up, cell) {
  return t.round ? Math.max(0, Math.round((up - (t.height - t.top)) / cell)) : 0;
}

// a standing thing's shadow is its picture slanted: each px across it stays a px across, each px of
// height goes `along` ({ x, y } per px) away from the light. lit from the side that's a line (along
// is across), so the thing's thickness front to back comes from tilting its rows: each px across
// also goes `tilt` px back, so its width spans its thickness and side on its shadow's a band that
// thick (the same as a solid that thick, its tip rounded off). the tilt's only what tops the picture
// slanted up to that thickness, so it's nothing (the picture slanted, exactly, starting on its base)
// until the light's within a few degrees of side on, all of it side on. tilting any more moved
// the sides of a dummy's shadow back off its base, as if it started behind it. which way the rows tilt
// is the way that keeps them apart from along; it flips as the light crosses the line of its feet,
// faded across LIGHTING.flipBand (narrower for a thin tilt, which lines up with along sooner) so it
// never jumps. a list of { tilt (px back per px across), alpha }
function shadowTilts(along, tilt) {
  const length = Math.hypot(along.x, along.y);
  if (length < 1e-9) return [];
  const k = Math.max(0, (tilt * Math.abs(along.x) - Math.abs(along.y)) / length);
  if (k < 1e-6) return [{ tilt: 0, alpha: 1 }];
  const band = Math.min(LIGHTING.flipBand, 0.25 * k);
  const front = Math.max(0, Math.min(1, (1 + along.y / length / band) / 2));
  const side = Math.sign(along.x);
  return [
    { tilt: -k * side, alpha: front },
    { tilt: k * side, alpha: 1 - front },
  ].filter((l) => l.alpha > 0);
}

// things' cross-sections (laySlices()), how far apart they're laid
// along the ground at most (px, half that for bare branches), the most of them, and how much of the way up its leaves start
const SLICE = { apart: 9, most: 48, leaves: 0.35 };

// what Lighting.things() has for a character that lies along the floor (shadowImage in enemies.js): its cross-sections,
// how much of its picture is its length and not its height, how far back it goes, and how far off the floor it is now
// (in the air, or sunk in a liquid)
const LYING_STATES = ['idle', 'walk', 'attack', 'hurt', 'death'];

function lyingShape(c, size) {
  const s = c.settings;
  if (!s.shadowImage || !size) return null;
  const { state, time } = c.artState();
  const shown = LYING_STATES.includes(state) && s[CHARACTER_STATES[state]] ? state : 'idle'; // character.js
  let row = 0;
  let rows = 0;
  for (const name of LYING_STATES) {
    if (name === shown) row = rows;
    if (s[CHARACTER_STATES[name]]) rows += characterArt(s, name)?.frames ?? 0;
  }
  const art = characterArt(s, shown);
  const way = art ? artRow({ directions: 4 }, c.facing) : 0; // art.js
  return {
    slices: getArt(s.shadowImage, 'shadow', s.name),
    cut: { row: row + (art ? artFrame(art, time) : 0), rows, way, every: s.shadowEvery, raised: c.air - c.sunkBy(c.h) },
    top: size.h - s.shadowTall,
    depth: s.shadowBack[way],
  };
}

// thing t's cross-sections (shadowImage) for its picture now: one's size, art px, which row they're on, the first
// one's column, how many there are, how far up each is from the last and how far behind its feet line their middle is
function sliceRow(t) {
  if (t.cut) {
    const { w } = frameSize(t.slices);
    const h = t.slices.img.height / t.cut.rows;
    const cuts = t.slices.frames / 4;
    return { w, h, row: t.cut.row, first: t.cut.way * cuts, cuts, every: t.cut.every, under: h / 2 };
  }
  const type = OBJECT_TYPES[t.owner.type];
  const sheet = getArt(type.image, 'object', type.name); // art.js
  // a row for each of the sheet's different trees, or a stall's open then shut
  const h = t.slices.img.height / (sheet.frames * (type.closedImage ? 2 : 1));
  const shut = type.closedImage && t.map.pictureOf(t.owner) === type.closedImage; // tilemap.js
  return { w: frameSize(t.slices).w, h, row: (objectFrame(t.owner, sheet, t.map) ?? 0) + (shut ? sheet.frames : 0), first: 0, cuts: t.slices.frames, every: type.shadowEvery, under: GROUND_UNDER };
}

Object.assign(Lighting, {
  // the shadows of boxes from light l (or the sun, `away`) filled on ctx in world positions, giving
  // back whether there were any. boxes the light is inside or on don't count, or it'd be all shadow,
  // and a wall with a light on its face (a torch) is just its top for it.
  // a wall's faces get the shadows on the floor at their foot instead (below). a low wall's top (a
  // tile short of the ceiling, reachesCeiling()) under a lamp hanging well above it is lit, so it's cleared again, and
  // only taller boxes' shadows at its height fall on it
  // the boxes that shadow light l (all of them for the sun): near enough, not its own or one it's in,
  // and one with it on its face (a torch) just its top. a raised wall (TileMap.raisedWall()) stands
  // only on its foot: a light on the open floor behind it is behind it, and one held up against it
  // (a flashlight just ahead of you) is on the side of it it's nearer
  nearBoxes(boxes, l, away) {
    if (away) return boxes;
    const onFace = (box) => box.tile && !box.raised && l.x >= box.x0 && l.x <= box.x1 && l.y >= solidFrom(box, box.face) && l.y <= box.y1;
    const against = (box) => {
      if (!box.raised || l.x < box.x0 || l.x > box.x1 || l.y < box.back || l.y > box.y1) return box;
      return l.y < (box.back + box.y1) / 2 ? { ...box, back: Math.min(box.y1, l.y + 1) } : { ...box, y1: Math.max(box.back, l.y - 1) };
    };
    return boxes.filter((box) => {
      if (box.owner && box.owner === l.owner) return false;
      if (!box.raised && l.x >= box.x0 && l.x <= box.x1 && l.y >= solidFrom(box, box.y0) && l.y <= (box.tile ? box.face : box.y1)) return false;
      const nx = Math.max(box.x0, Math.min(l.x, box.x1));
      const ny = Math.max(box.y0, Math.min(l.y, box.y1));
      return Math.hypot(nx - l.x, ny - l.y) <= l.radius + l.length / 2;
    }).map((box) => (onFace(box) ? { ...box, y1: box.face, back: box.y0 } : against(box)));
  },

  fillBoxShadows(ctx, boxes, l, away) {
    const path = (list, base = 0) => {
      ctx.beginPath();
      for (const box of list) {
        const points = boxShadow(box, l, away, base);
        ctx.moveTo(points[0][0], points[0][1]);
        for (const [x, y] of points.slice(1)) ctx.lineTo(x, y);
        ctx.closePath();
      }
      ctx.fill();
    };
    const near = this.nearBoxes(boxes, l, away);
    if (!near.length) return false;
    ctx.fillStyle = '#000';
    path(near);
    // a raised wall's top (TileMap.raisedWall()) is drawn over the open floor behind where it stands
    // (back), so the light on that floor isn't its. a light too low to see over it never reaches its
    // top from any side (its faces take their foot's light, faceLight())
    if (!away) {
      const low = near.filter((b) => b.raised && b.back > b.y0 && l.z < b.h + LIGHTING.overWall);
      if (low.length) {
        ctx.beginPath();
        for (const b of low) ctx.rect(b.x0, b.y0, b.x1 - b.x0, b.back - b.y0);
        ctx.fill();
      }
    }
    // only the parts of ctx inside rect (world px) are changed by draw()
    const within = (x0, y0, x1, y1, draw) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, y0, x1 - x0, y1 - y0);
      ctx.clip();
      ctx.clearRect(x0, y0, x1 - x0, y1 - y0);
      draw();
      ctx.restore();
    };
    // a face stands across the floor: boxes in front throw their shadows up it, the rest are as on the
    // floor at its foot, straight up it (faceShadow()). lamps' faces are faceLight()'s
    if (away) {
      // the sun's on a low wall's top too, but for what's taller than it. its own shadow is on the ground
      const tops = near.filter((box) => box.tile && !box.ceiling && box.y0 < box.face);
      for (const h of new Set(tops.map((top) => top.h))) {
        const taller = near.filter((box) => box.h > h);
        ctx.save();
        ctx.beginPath();
        for (const top of tops) if (top.h === h) ctx.rect(top.x0, top.y0, top.x1 - top.x0, top.face - top.y0);
        ctx.clip();
        for (const top of tops) if (top.h === h) ctx.clearRect(top.x0, top.y0, top.x1 - top.x0, top.face - top.y0);
        // (a raised one's top is drawn its height up, as below)
        if (tops.some((top) => top.h === h && top.raised)) ctx.translate(0, -h);
        if (taller.length) path(taller, h);
        ctx.restore();
      }
      const faces = near.filter((wall) => wall.tile && wall.face < shownTo(wall));
      const hulls = faces.length ? near.map((box) => boxShadow(box, l, away)) : [];
      for (const wall of faces) {
        within(wall.x0, wall.face, wall.x1, shownTo(wall), () => {
          ctx.beginPath();
          faceShadow(ctx, near, hulls, wall, l, away, { x0: wall.x0, y0: wall.face, x1: wall.x1, y1: shownTo(wall) });
          ctx.fill();
        });
      }
      return true;
    }
    // a raised wall's top (TileMap.raisedWall()) is drawn its height up from the ground under it, so
    // the shadows on it go up with it
    for (const top of near) {
      if (!top.tile || top.ceiling || l.z < top.h + LIGHTING.overWall) continue;
      const taller = near.filter((box) => box.h > top.h);
      within(top.x0, top.y0, top.x1, top.face, () => {
        if (!taller.length) return;
        if (top.raised) ctx.translate(0, -top.h);
        path(taller, top.h);
      });
    }
    return true;
  },

  // lays thing t's silhouette down on ctx (in world positions) as its shadow, the shadow of a solid
  // its picture's shape across and up and t.thick px front to back, behind its feet line: each px of
  // height goes along ({ x, y } per px, or a function of where on the ground, giving null for none)
  // away from the light, and its thickness comes from tilting its rows (shadowTilts()). a thing with
  // a base (depth, shadowDepth at the top of the file) is laid down from slices of it, from the front
  // of its base to the back, each standing that far back and only what's above the base counting as
  // height, so its shadow is the whole solid's, and its tilt only has to join each slice to the next (two
  // strips of the base, overlapping, as the picture's narrower than its box, or they showed as bands).
  // the tilt's pulled in by half its spread (inset), so side on nothing runs past the feet line in
  // front or the back of the base. on the GPU a lamp's shadow of it is one copy swept through its depth
  // instead of slices (drawProjected()), and each copy's in perspective from
  // where shadowFrom() says, so it spreads out as it goes, wider the nearer the light, as it does up a
  // wall (layWallShadow()). overlapping copies add up ('lighter'), so fading from one tilt to the
  // other (flipping) stays solid. a thing with its own cross-sections goes by those instead (laySlices())
  // clip ({ x0, y0, x1, y1 } world px) is the only part that's used, if given: anything laid wholly
  // outside it (with room for the softening) isn't drawn
  layShadow(ctx, t, along, cell, clip = null) {
    if (t.slices && artLoaded(t.slices)) return this.laySlices(ctx, t, along, cell, clip);
    if (!t.slot || (t.shadow !== 'sprite' && !t.blocks)) return false;
    const pad = (LIGHTING.softness * 4 + 6) * cell;
    // does the atlas rect w x h drawn through transform m land in clip?
    const lands = (m, w, h) => {
      if (!clip) return true;
      const x0 = m[4] + Math.min(0, m[0] * w) + Math.min(0, m[2] * h);
      const x1 = m[4] + Math.max(0, m[0] * w) + Math.max(0, m[2] * h);
      const y0 = m[5] + Math.min(0, m[1] * w) + Math.min(0, m[3] * h);
      const y1 = m[5] + Math.max(0, m[1] * w) + Math.max(0, m[3] * h);
      return x1 + pad > clip.x0 && x0 - pad < clip.x1 && y1 + pad > clip.y0 && y0 - pad < clip.y1;
    };
    // the same for a copy in perspective (m by rows, 9) of its rows v0 to h
    const landsProjected = (m, w, v0, h) => {
      if (!clip) return true;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let corner = 0; corner < 4; corner++) {
        const u = corner & 1 ? w : 0;
        const v = corner & 2 ? h : v0;
        const z = m[6] * u + m[7] * v + m[8];
        const x = (m[0] * u + m[1] * v + m[2]) / z;
        const y = (m[3] * u + m[4] * v + m[5]) / z;
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
      return x1 + pad > clip.x0 && x0 - pad < clip.x1 && y1 + pad > clip.y0 && y0 - pad < clip.y1;
    };
    // along's per px of height, and a building's picture stands squash of that a px
    const each = typeof along === 'function' ? along : () => along;
    // the point light it's from, when it can be laid in perspective
    const light = typeof along === 'function' && typeof ctx.drawProjected === 'function' ? along.light : null;
    const squash = t.squash ?? 1;
    const at = squash === 1 ? each : (x, y) => {
      const a = each(x, y);
      return a && { x: a.x * squash, y: a.y * squash };
    };
    // which way from the light: from its own middle, or its row's for things side by side (rowMiddles())
    const ax = t.rowMiddle ?? t.foot.x;
    const a0 = at(ax, t.foot.y - t.thick / 2);
    if (!a0 || Math.hypot(a0.x, a0.y) < 1e-4) return false;
    // a silhouette px (i, j) is s = bx + i cell - feet across from its feet and v = up - j cell up, and
    // goes to the ground at its slice's feet + s (1, tilt) + v along. the silhouette was drawn shift
    // along (a character on an odd px, drawSilhouettes()), so its px are that much further on too:
    // left out, its shadow started a px past its feet, a pale line between
    const bx = t.box.x + t.shift.x;
    const by = t.box.y + t.shift.y;
    const s0 = bx - t.foot.x;
    // falling down the screen, it's slid back towards the light (LIGHTING.contact) so its softened
    // start is under its feet. along its own way, so its sides stay on the lines from its base's
    // corners (slid straight up, a dummy's sides came off its base). falling up the screen its start's
    // behind the thing already, and slid back it'd show in front of its feet
    const toLight = Math.hypot(a0.x, a0.y);
    const slide = (LIGHTING.contact * cell * Math.min(1, Math.max(0, (4 * a0.y) / toLight))) / toLight;
    const lift = { x: -a0.x * slide, y: -a0.y * slide };
    // lit from the side, slices lie side by side across the shadow, and thin spikes (crystals,
    // stalagmites) in them are lines that far apart: further than a light px they showed as a comb.
    // lit from the front or back they lie along it, overlapping, so fewer do
    const across = Math.abs(a0.x) / Math.hypot(a0.x, a0.y);
    const slices = t.depth > 0 ? Math.max(t.round ? 8 : 2, Math.round(t.depth / (3 * cell)), Math.round((t.depth * across) / cell)) : 0;
    const tilts = shadowTilts(a0, slices ? (2 * t.depth) / ((slices + 1) * t.width) : t.thick / t.width);
    const inset = (Math.abs(tilts[0].tilt) * t.width) / 2;
    let any = false;
    // each copy goes on through ctx's own transform (base) times its own, with 'lighter', and ctx is
    // put back after: setting those once beats a save() and restore() round every copy
    const base = ctx.getTransform();
    const was = { op: ctx.globalCompositeOperation, alpha: ctx.globalAlpha };
    ctx.globalCompositeOperation = 'lighter';
    const put = (m, alpha, sx, sy, sw, sh, dy) => {
      ctx.globalAlpha = alpha;
      ctx.setTransform(base.a * m[0] + base.c * m[1], base.b * m[0] + base.d * m[1], base.a * m[2] + base.c * m[3], base.b * m[2] + base.d * m[3], base.a * m[4] + base.c * m[5] + base.e, base.b * m[4] + base.d * m[5] + base.f);
      ctx.drawImage(this.bodies, sx, sy, sw, sh, 0, dy, sw, sh);
    };
    // every slice goes the one way, from the light to the middle of its base, and is seen from the
    // one spot: each its own way from its own spot, a light close beside a boulder fanned them out into
    // strips with light between (as one wide thing's parts did, rowMiddles())
    const ay = slices ? t.foot.y - t.depth / 2 : t.foot.y - t.thick / 2;
    const a = slices ? at(ax, ay) : a0;
    const from = light && this.shadowFrom(light, t, each(ax, ay), ax, ay);
    // in perspective a slice further back is drawn bigger too, the more the nearer the light, so near
    // a lamp slices a px apart at the base were further apart out along the shadow, with light
    // between (a fan of strips). there the front slice is swept to the back one on the GPU instead
    // (drawProjected()), every slice between, so its depth is solid however near the lamp
    // a round thing (round in objects.js) is swept from the sun too, as each slice of it's as wide as it
    // is there. every slice as wide as its picture was a box, and a boulder's shadow had a box's corners
    const sweep = slices && (from || (t.round && typeof ctx.drawProjected === 'function')) ? { x: 0, y: -(t.depth - 2 * inset) } : null;
    if (sweep && t.round) Object.assign(sweep, { mid: -s0 / cell, half: t.width / 2 / cell });
    for (let n = 0; a && n <= (sweep ? 0 : slices); n++) {
      const fy = t.foot.y - inset - (slices ? ((t.depth - 2 * inset) * n) / slices : 0);
      // what stands above its base's top (drawn that far up its picture, so not height), the same for
      // every slice of it. counting what's above each slice instead made
      // the front ones the base's depth too tall, and the shadow that much too long. a thing with no
      // base stands at its feet, moved back to fy
      const up = t.foot.y - middleUp(t) - by;
      const above = Math.min(t.rows, up / cell);
      const skip = skippedRows(t, up, cell);
      if (above <= skip) continue;
      // how much of its width a round one has this far back
      const wide = t.round && !sweep ? Math.sqrt(1 - ((2 * n) / slices - 1) ** 2) : 1;
      if (wide < 0.1) continue;
      const len = Math.hypot(a.x, a.y);
      for (const { tilt, alpha } of tilts) {
        // a px across lies down this thick (light px) across the shadow. thinner than LIGHTING.thinnest
        // it's drawn again, nudged across, until the copies fill that much, centred on where it lies
        const thick = Math.abs(a.y - tilt * a.x) / len;
        const spread = Math.max(0, LIGHTING.thinnest - thick);
        const copies = spread > 0 ? Math.min(8, Math.ceil(spread / thick)) : 0;
        for (let c = 0; c <= copies; c++) {
          const o = copies ? (c / copies - 0.5) * spread * cell : 0;
          if (from || sweep) {
            // a px of it (i, j), h px up, lands at from + (its spot on the ground - from) / (1 - h /
            // from.z), slid by move. rows near the light's height would land past everything (none of
            // its picture's that high, only the room round it in the atlas), so it's drawn from where
            // it's halfway from its top to the light
            const move = { x: lift.x - (a.y / len) * o, y: lift.y + (a.x / len) * o };
            // the sun's as far off as it gets: nothing's any bigger, and h up goes h along
            const k = from ? squash / from.z : 0;
            const px = from ? (from.x + move.x) * k : -a.x;
            const py = from ? (from.y + move.y) * k : -a.y;
            const top = from ? Math.max(skip, Math.ceil((up - (t.height - (t.top || 0) + from.z) / 2 / squash) / cell)) : skip;
            if (top >= above) continue;
            const m = [
              cell, px * cell, bx - px * up + move.x,
              tilt * cell, py * cell, fy + s0 * tilt - py * up + move.y,
              0, k * cell, 1 - k * up,
            ];
            const back = sweep && m.map((v, i) => (i === 5 ? v + sweep.y : v));
            if (!landsProjected(m, t.cols, top, above) && !(back && landsProjected(back, t.cols, top, above))) continue;
            ctx.globalAlpha = alpha;
            ctx.setTransform(base);
            ctx.drawProjected(this.bodies, t.slot.x, t.slot.y + top, t.cols, above - top, 0, top, m, sweep);
            any = true;
            continue;
          }
          const m = [cell * wide, tilt * cell * wide, -a.x * cell, -a.y * cell, t.foot.x + lift.x + s0 * wide + up * a.x - (a.y / len) * o, fy + lift.y + s0 * wide * tilt + up * a.y + (a.x / len) * o];
          if (!lands(m, t.cols, above)) continue;
          put(m, alpha, t.slot.x, t.slot.y + skip, t.cols, above - skip, skip);
          any = true;
        }
      }
    }
    // and its feet where they stand, as far as it slid: hidden under them, but softened they reach the
    // row just under its feet, which the shadow's own softened start left pale (floating)
    const feet = (t.foot.y - by) / cell;
    const rows = Math.min(feet, LIGHTING.contact + 1);
    if (any && slide > 0 && rows > 0 && lands([cell, 0, 0, cell, bx, by + (feet - rows) * cell], t.cols, rows)) {
      put([cell, 0, 0, cell, bx, by], Math.min(1, (slide * toLight) / (LIGHTING.contact * cell)), t.slot.x, t.slot.y + feet - rows, t.cols, rows, feet - rows);
    }
    ctx.setTransform(base);
    ctx.globalCompositeOperation = was.op;
    ctx.globalAlpha = was.alpha;
    return any;
  },

  // layShadow() for a thing with its own cross-sections (shadowImage in objects.js), a tree or a cart: each is laid on the
  // ground as far along as it's high up, close enough together to make the one shape. so it starts right under the
  // trunk and is as wide as the tree is from wherever it's lit. from the front its picture's shape would do, but
  // from the side that's a card stood on its edge, and it started at the front of its roots
  laySlices(ctx, t, along, cell, clip) {
    if (t.shadow !== 'sprite') return false;
    const { canvas } = t.slices.img;
    canvas.stamp ??= 0; // (glcanvas.js)
    const obj = t.owner;
    // nothing for a character
    const type = t.cut ? {} : OBJECT_TYPES[obj.type];
    const { w, h, row, first, cuts, every: rise, under: behind } = sliceRow(t);
    const raised = t.cut?.raised ?? 0;
    const s = canvas.width / t.slices.img.width;
    const x = t.foot.x;
    const y = t.foot.y - (t.cut ? t.depth / 2 : GROUND_UNDER * ART_SCALE);
    // how far the cuts' middle is from there
    const down = t.foot.y - behind * ART_SCALE - y;
    const a = typeof along === 'function' ? along(x, y) : along;
    if (!a) return false;
    // from a lamp each is bigger the higher up it is, as it's nearer the lamp
    const from = along.light ? this.shadowFrom(along.light, t, a, x, y) : null;
    const sway = type.tree ? Plants.swayOf(obj, t.map) : null; // plants.js
    const pad = (LIGHTING.softness * 4 + 6) * cell;
    const every = rise * ART_SCALE;
    const tall = Math.min(t.height - (t.top || 0), cuts * every);
    // a low light (a campfire) shines in under the leaves, so theirs starts behind the trunk, not all round it: how
    // far back that is
    const len = Math.hypot(a.x, a.y) || 1;
    const under = from && type.crown && !along.light.window ? Math.max(0, 1 - along.light.z / tall) : 0;
    const back = under * Math.hypot((a.x / len) * (type.crown?.[0] ?? 0), (a.y / len) * (type.crown?.[1] ?? 0)) * (ART_SCALE / 2);
    // none of it anywhere that's used?
    const reach = Math.hypot(w, h) * ART_SCALE * (from ? from.z / (from.z - tall) : 1) * 0.5 + pad;
    const [tx, ty] = [x + a.x * tall + (a.x / len) * back, y + a.y * tall + (a.y / len) * back];
    if (clip && (Math.min(x, tx) - reach > clip.x1 || Math.max(x, tx) + reach < clip.x0 || Math.min(y, ty) - reach > clip.y1 || Math.max(y, ty) + reach < clip.y0)) return false;
    const n = Math.min(SLICE.most, Math.max(Math.ceil(cuts / 2), Math.ceil((len * tall + back) / (type.crown ? SLICE.apart : SLICE.apart / 2))));
    const was = { op: ctx.globalCompositeOperation, alpha: ctx.globalAlpha };
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 1;
    let any = false;
    for (let i = 0; i < n; i++) {
      const at = ((i + 0.5) / n) * tall;
      const up = at + raised;
      if (up < 0) continue;
      const big = from ? from.z / (from.z - up) : 1;
      const over = sway ? Plants.leanAt(sway, up / t.height) * ART_SCALE : 0;
      const past = back * Math.min(1, up / (tall * SLICE.leaves)) ** 2;
      const sw = w * ART_SCALE * big;
      const sh = h * ART_SCALE * big;
      const left = (from ? from.x + (x + over - from.x) * big : x + over + a.x * up) + (a.x / len) * past - sw / 2;
      const top = (from ? from.y + (y + down - from.y) * big : y + down + a.y * up) + (a.y / len) * past - sh / 2;
      if (clip && (left - pad > clip.x1 || left + sw + pad < clip.x0 || top - pad > clip.y1 || top + sh + pad < clip.y0)) continue;
      ctx.drawImage(canvas, s * (first + Math.floor(at / every)) * w, s * row * h, s * w, s * h, left, top, sw, sh);
      any = true;
    }
    ctx.globalCompositeOperation = was.op;
    ctx.globalAlpha = was.alpha;
    return any;
  },

  // the shadows of shots in the air (arrows, bullets, the water gun's stream) on ctx in world positions: each a
  // line { from, to ({ x, y (its spot on the floor), h (px up) }), thick (px), owner }, each end going as far
  // from its spot as anything that high does. alongOf(h): what layShadow() takes, for something h tall. one
  // with a turn is a disc stood on its edge instead (a coin), from its bottom to its top: turn's from its middle
  // to its rim along the floor, { x, y }, and thick is through it.
  // shortcut: only on the floor, not up walls
  layShots(ctx, shots, alongOf, cell, clip, owner = null) {
    if (!shots.length) return false;
    if (!this.solid) {
      this.solid = lightCanvas();
      fitCanvas(this.solid, 4, 4);
      this.solid.ctx.fillRect(0, 0, 4, 4);
      this.solid.canvas.stamp = 0;
      this.disc = lightCanvas();
      fitCanvas(this.disc, 32, 32);
      this.disc.ctx.arc(16, 16, 15.5, 0, Math.PI * 2);
      this.disc.ctx.fill();
      this.disc.canvas.stamp = 0;
    }
    const lands = ({ x, y, h }) => {
      const along = alongOf(h);
      const a = (typeof along === 'function' ? along(x, y) : along) ?? { x: 0, y: 0 };
      return { x: x + a.x * h, y: y + a.y * h };
    };
    const base = ctx.getTransform();
    const op = ctx.globalCompositeOperation;
    ctx.globalCompositeOperation = 'lighter';
    let any = false;
    for (const s of shots) {
      if (owner && s.owner === owner) continue;
      const p = lands(s.from);
      const q = lands(s.to);
      const pad = s.thick + 8 * cell;
      if (Math.max(p.x, q.x) + pad < clip.x0 || Math.min(p.x, q.x) - pad > clip.x1 || Math.max(p.y, q.y) + pad < clip.y0 || Math.min(p.y, q.y) - pad > clip.y1) continue;
      if (s.turn) {
        // light squashes a disc into an ellipse: the one its two radii (along the floor, and up it once that's
        // laid on the floor) and half its thickness make together, so it's never thinner than its edge
        const { x: ax, y: ay } = s.turn;
        const [bx, by] = [(q.x - p.x) / 2, (q.y - p.y) / 2];
        const edge = s.thick / 2 / Math.hypot(ax, ay);
        const xx = ax * ax + bx * bx + (ay * edge) ** 2;
        const yy = ay * ay + by * by + (ax * edge) ** 2;
        const xy = ax * ay + bx * by - ax * ay * edge * edge;
        // the square root of that matrix takes a round disc to it
        const det = Math.sqrt(Math.max(0, xx * yy - xy * xy));
        const k = 1 / Math.sqrt(xx + yy + 2 * det);
        ctx.save();
        ctx.transform((xx + det) * k, xy * k, xy * k, (yy + det) * k, (p.x + q.x) / 2, (p.y + q.y) / 2);
        ctx.drawImage(this.disc.canvas, 0, 0, 32, 32, -1, -1, 2, 2);
        ctx.restore();
        any = true;
        continue;
      }
      const long = Math.hypot(q.x - p.x, q.y - p.y);
      const [ux, uy] = long > 0.01 ? [(q.x - p.x) / long, (q.y - p.y) / long] : [1, 0];
      // no shorter than it's thick, round its middle
      const len = Math.max(long, s.thick);
      const x = (p.x + q.x) / 2 - (ux * len - uy * s.thick) / 2;
      const y = (p.y + q.y) / 2 - (uy * len + ux * s.thick) / 2;
      ctx.save();
      ctx.transform((ux * len) / 4, (uy * len) / 4, (-uy * s.thick) / 4, (ux * s.thick) / 4, x, y);
      ctx.drawImage(this.solid.canvas, 0, 0, 4, 4, 0, 0, 4, 4);
      ctx.restore();
      any = true;
    }
    ctx.setTransform(base);
    ctx.globalCompositeOperation = op;
    return any;
  },

  // thing t's shadow up the faces of walls (faces: boxes, world px) it falls on, on ctx in world
  // positions. a face stands across the shadow's way, so what of it would lie on past a face's foot
  // stands up the face instead, as high as it had height left on reaching it: its picture upright
  // (a face is upright too), moved along the ground as far as reaching the face takes it and down by
  // the height that used up. near a wall all of it stands up it, further off only its top, so the
  // shadow comes along the floor and bends up the wall. layShadow() leaves faces be (cutShadows()'s
  // except). each face's copy is drawn `margin` px past it, so softened its edges stay dark, and is cut
  // only into the faces (cutShadows()'s only). a thing with a base does it from slices of it, its
  // depth climbing the wall too. from a lamp it's bigger the nearer the lamp is (wallSpot())
  layWallShadow(ctx, t, along, cell, faces, margin) {
    if (!t.slot || t.shadow !== 'sprite' || !faces.length) return false;
    const each = typeof along === 'function' ? along : () => along;
    const light = typeof along === 'function' && this.exactShadows() ? along.light : null;
    const ax = t.rowMiddle ?? t.foot.x;
    const bx = t.box.x + t.shift.x;
    const by = t.box.y + t.shift.y;
    // as in layShadow(): only what stands above its base's top is height
    const up = t.foot.y - middleUp(t) - by;
    const above = Math.min(t.rows, up / cell);
    const skip = skippedRows(t, up, cell);
    if (above <= skip) return false;
    const a0 = each(ax, t.foot.y);
    if (!a0 || a0.y > -0.01) return false;
    // slices close enough that their copies, each a little higher and along, meet, up to a few: each
    // copy runs on down past the face's foot, so they're nested and only the top edge steps
    const slices = t.depth > 0 ? Math.min(6, Math.max(2, Math.ceil((t.depth * Math.max(1, Math.abs(a0.x))) / (-a0.y * cell)))) : 0;
    const was = { op: ctx.globalCompositeOperation, alpha: ctx.globalAlpha };
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 1;
    let any = false;
    for (const w of faces) {
      if (w.y1 > t.foot.y || w.x1 + margin < t.box.x - up * 2 - t.box.w * LIGHTING.widest || w.x0 - margin > t.box.x + t.box.w * (1 + LIGHTING.widest) + up * 2) continue;
      let c = null;
      if (t.cut) {
        any = this.layWallCuts(ctx, t, each, light, w, pastFace(w, faces, margin)) || any;
        continue;
      }
      for (let n = 0; n <= slices; n++) {
        const fy = t.foot.y - (slices ? (t.depth * n) / slices : 0);
        const a = slices ? each(ax, fy) : a0;
        if (!a || a.y > -0.01 || fy < w.y1) continue;
        const spot = this.wallSpot(t, a, light, ax, fy, w.y1, bx, up);
        if (!spot) continue;
        const { x, y } = spot;
        // world px a silhouette px is up the wall
        const px = cell * spot.k;
        // cut to the face (and margin) by drawing only that part of the picture: a canvas clip for
        // each was most of what they cost
        c ??= pastFace(w, faces, margin);
        const x0 = Math.max(x, c.x0);
        const y0 = Math.max(y + skip * px, c.y0);
        const x1 = Math.min(x + t.cols * px, c.x1);
        const y1 = Math.min(y + above * px, c.y1);
        if (x0 >= x1 || y0 >= y1) continue;
        ctx.drawImage(this.bodies, t.slot.x + (x0 - x) / px, t.slot.y + (y0 - y) / px, (x1 - x0) / px, (y1 - y0) / px, x0, y0, x1 - x0, y1 - y0);
        any = true;
      }
    }
    ctx.globalCompositeOperation = was.op;
    ctx.globalAlpha = was.alpha;
    return any;
  },

  // layWallShadow() on face w for someone lying along the floor (lyingShape()), only inside clip c: their far end can be
  // against the wall and only a few px high while their head's as tall as they get, so each of their cuts goes up it
  // on its own, in a few strips front to back, each px as high as the light passing over it is by the time it's there
  layWallCuts(ctx, t, each, light, w, c) {
    if (!artLoaded(t.slices)) return false;
    const { canvas } = t.slices.img;
    canvas.stamp ??= 0; // (glcanvas.js)
    const cut = sliceRow(t);
    const s = canvas.width / t.slices.img.width;
    const x = t.foot.x;
    const tall = Math.min(t.height - t.top, cut.cuts * cut.every * ART_SCALE);
    const strips = Math.max(1, Math.round(t.depth / 24));
    const deep = Math.ceil(t.depth / strips / ART_SCALE);
    const n = Math.ceil(tall / 4);
    let any = false;
    ctx.save();
    ctx.beginPath();
    ctx.rect(c.x0, c.y0, c.x1 - c.x0, c.y1 - c.y0);
    ctx.clip();
    const base = ctx.getTransform();
    for (let k = 0; k < strips; k++) {
      // art px of the cut from its bottom edge, the feet line, up to this strip's far side
      const back = Math.min(cut.h, (k + 1) * deep);
      const y = t.foot.y - (back - deep / 2) * ART_SCALE;
      const a = y > w.y1 ? each(x, y) : null;
      if (!a || a.y > -0.01) continue;
      const from = light ? this.shadowFrom(light, t, a, x, y) : null;
      if (light && (!from || from.y <= y)) continue;
      // how much bigger it is on the wall, and how fast that changes going back
      const big = from ? (from.y - w.y1) / (from.y - y) : 1;
      const turn = from ? big / (from.y - y) : 0;
      for (let i = 0; i < n; i++) {
        const at = ((i + 0.5) / n) * tall;
        const up = at + t.cut.raised;
        if (up < 0) continue;
        const high = from ? from.z + big * (up - from.z) : up - (y - w.y1) / -a.y;
        const rise = from ? turn * (from.z - up) : 1 / -a.y;
        // all of the strip's come down to the floor before it gets there
        if (rise <= 0 || high + (rise * deep * ART_SCALE) / 2 <= 0) continue;
        ctx.setTransform(base);
        ctx.transform(big, 0, from ? turn * (x - from.x) : a.x / -a.y, rise, from ? from.x + big * (x - from.x) : x + (a.x * (y - w.y1)) / -a.y, w.y1 - high);
        ctx.drawImage(canvas, s * (cut.first + Math.floor(at / (cut.every * ART_SCALE))) * cut.w, s * ((cut.row + 1) * cut.h - back), s * cut.w, s * deep, (-cut.w * ART_SCALE) / 2, (-deep * ART_SCALE) / 2, cut.w * ART_SCALE, deep * ART_SCALE);
        any = true;
      }
    }
    ctx.restore();
    return any;
  },

  // where thing t's silhouette goes up a face whose foot is at wy (world px), cast from its slice
  // standing at fy (its box's left at bx, its top up px above its base): { x, y (its top left), k (how
  // big, 1 its own size) }, or null when none of it reaches. a is along (per px of height) at ax, fy.
  // from the sun it's upright, moved along as far as reaching the face takes it and down by the height
  // that used. from point light `light` (when floor shadows are in perspective too, layShadow()) it's
  // as seen from where shadowFrom() says, so bigger the nearer that is, going on up from where its
  // floor shadow meets the face
  wallSpot(t, a, light, ax, fy, wy, bx, up) {
    if (light) {
      const from = this.shadowFrom(light, t, a, ax, fy);
      if (!from || from.y <= fy) return null;
      const k = (from.y - wy) / (from.y - fy);
      if (from.z + k * (t.height - (t.top || 0) - from.z) <= 0) return null;
      return { x: from.x + k * (bx - from.x), y: wy - from.z + k * (from.z - up), k };
    }
    // px of height used up getting from fy to the face's foot
    const climb = (fy - wy) / -a.y;
    if (climb >= up) return null;
    return { x: bx + a.x * climb, y: wy - up + climb, k: 1 };
  },

  // are standing things' floor shadows from lamps laid in perspective (layShadow(), on the GPU)? walls
  // follow them, or the two wouldn't meet. worked out once a frame (build())
  exactShadows() {
    return this.exact ?? false;
  },

  // ---------- light and shadow up the fronts of things ----------
  // a standing object (a house, a crate, a tree) stands across the floor at its feet like a wall's
  // face, so a shadow reaching it climbs its front (layWallShadow()) rather than going on under it out
  // of sight, and a beam shining at it (a flashlight) lights a round patch of it. its light comes from its
  // feet though, the same all the way up (sample(), drawThings()), so one that a shadow or beam does this to gets that
  // light here instead: its feet's, stretched up its front, less the shadows, in a patch of its own, added onto
  // f.gained in its slot of the atlas. each one's its own since they overlap on screen: taken off
  // by where it was on screen, what a tree behind lost came off the one in front too, right down to black.
  // frontsLit() reads their feet before the floor's shadows are laid, and frontsShaded() does the rest.
  // groups: things lit together on canvas c, each { ox, oy (world px of c's top left), area (light px
  // of c it has, null for all), owner (the light's, which lights none of these), beam (the light, if it's a beam),
  // near (the things), casters (what of them throws shadows), along(t) (what layShadow() takes), amount(t) (how much its
  // front gets, facing()), nudge(t) (where its feet's read, nudged()), soft (light px its shadows are
  // softened over) }. each is given `got`, the things done here, for sample() to leave out
  // shortcut: characters don't take them (others' shadows don't darken them), and a window's patch
  // (drawWindows()) shadows only the floor

  // does thing t's shadow (along as layShadow() takes) climb front w (a face, world px)? as
  // layWallShadow() works it out, a little generously
  climbs(t, along, w) {
    if (w.y1 >= t.foot.y) return false;
    const ax = t.rowMiddle ?? t.foot.x;
    const a = typeof along === 'function' ? along(ax, t.foot.y) : along;
    if (!a || a.y > -0.01) return false;
    const up = t.foot.y - middleUp(t) - (t.box.y + t.shift.y);
    const light = typeof along === 'function' && this.exactShadows() ? along.light : null;
    const spot = this.wallSpot(t, a, light, ax, t.foot.y - (t.depth || 0), w.y1, t.box.x + t.shift.x, up);
    if (!spot) return false;
    const room = (t.depth || 0) + 4 * LIGHTING.cell;
    return spot.x - room < w.x1 && spot.x + t.box.w * spot.k + room > w.x0;
  },

  // the patches for groups' things (above), each { g, r (the thing), by (what shadows it), beam, row (of the feet
  // canvas), top (rows down its box its front starts), w, h (light px) }
  frontsLit(c, groups, cell) {
    const patches = [];
    for (const g of groups) {
      g.got = new Set();
      const casters = g.casters.filter((t) => t.slot && t.shadow === 'sprite' && t.owner !== g.owner);
      for (const r of g.near) {
        if (!r.front || !r.slot || !r.seen || r.owner === g.owner) continue;
        // something about as low as the light's lit all over anyway
        const beam = g.beam && r.height > g.beam.z * 2 ? g.beam : null;
        const by = casters.filter((t) => t !== r && this.climbs(t, g.along(t), r.front));
        const low = g.below?.(r);
        if (!by.length && !beam && !low) continue;
        const n = g.nudge(r);
        const { sx, sy } = this.sampledAt(r, g.ox, g.oy, cell, n.x, n.y);
        const a = g.area ?? { x: 0, y: 0, w: c.width, h: c.height };
        const inset = beam ? 0 : feetInset(r);
        const left = Math.max(inset, a.x - sx);
        const right = Math.min(r.cols - inset, a.x + a.w - sx);
        g.got.add(r);
        const top = Math.max(0, Math.floor((r.front.face - r.box.y) / cell));
        if (low) {
          // down below the hill the light's on: the light that crosses it as you see it, not its feet's
          patches.push({ g, r, by, low, part: low.up, from: { x: sx, y: Math.round((r.box.y - g.oy) / cell) + top }, area: a, top, w: r.cols, h: Math.min(r.rows, Math.ceil((r.front.y1 - r.box.y) / cell)) - top });
          if (low.up >= 1) continue;
        }
        if (sy < a.y || sy >= a.y + a.h || left >= right) continue;
        patches.push({ g, r, by, beam, part: low ? 1 - low.up : 1, sx, sy, left, right, inset, row: patches.length, top, w: r.cols, h: Math.min(r.rows, Math.ceil((r.front.y1 - r.box.y) / cell)) - top });
      }
    }
    if (!patches.length) return null;
    // their feet's rows: averaged as drawThings() does, or a beam's as it is. then each three rows tall, as
    // stretching one with smoothing blends in the rows round it
    const rows = (this.canvases.feetRows ??= this.sheet());
    const feet = (this.canvases.feet ??= this.sheet());
    const W = Math.max(...patches.map((p) => p.w));
    const H = patches.length;
    fitCanvas(rows, W, H);
    fitCanvas(feet, W, H * 3);
    for (const { ctx, canvas } of [rows, feet]) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    rows.ctx.imageSmoothingEnabled = true;
    rows.ctx.imageSmoothingQuality = 'high';
    feet.ctx.imageSmoothingEnabled = false;
    for (const p of patches) {
      if (p.low) continue;
      p.across = p.beam ? p.w : feetAcross(p.r);
      const k = p.across / (p.w - 2 * p.inset);
      rows.ctx.drawImage(c, p.sx + p.left, p.sy, p.right - p.left, 1, (p.left - p.inset) * k, p.row, (p.right - p.left) * k, 1);
    }
    feet.ctx.drawImage(rows.canvas, 0, 0, W, H, 0, 0, W, H * 3);
    return patches;
  },

  // frontsLit()'s patches' light, less what's outside their beam and shade of it under the shadows that climb
  // them, added onto f.gained
  frontsShaded(patches, shade, cell, f) {
    if (!patches) return;
    const { feet } = this.canvases;
    const light = (this.canvases.fronts ??= this.sheet());
    const mask = (this.canvases.climbs ??= this.sheet());
    // px a patch's shadows are laid past it, so softened its edges stay dark
    const past = (p) => Math.ceil(p.g.soft * 4 + 1);
    const pad = Math.max(...patches.map(past));
    if (!f.gained) {
      f.gained = (this.canvases.gained ??= this.sheet());
      fitCanvas(f.gained, this.atlas.width, this.atlasRows);
      f.gained.ctx.setTransform(1, 0, 0, 1, 0, 0);
      f.gained.ctx.clearRect(0, 0, f.gained.canvas.width, f.gained.canvas.height);
      f.gained.ctx.globalCompositeOperation = 'lighter';
    }
    packSlots(patches, pad * 2, (batch) => {
      const w = Math.max(...batch.map((p) => p.sx + p.w)) + pad * 2;
      const h = Math.max(...batch.map((p) => p.sy + p.h)) + pad * 2;
      for (const c of [light, mask]) {
        fitCanvas(c, w, h);
        c.ctx.setTransform(1, 0, 0, 1, 0, 0);
        c.ctx.globalCompositeOperation = 'source-over';
        c.ctx.globalAlpha = 1;
        c.ctx.clearRect(0, 0, w, h);
      }
      const lc = light.ctx;
      const mc = mask.ctx;
      const softs = new Set();
      for (const p of batch) {
        const { g, r } = p;
        lc.globalAlpha = Math.min(1, g.amount(r)) * p.part;
        lc.imageSmoothingEnabled = !p.beam;
        if (p.low) this.lowLight(lc, p, p.sx + pad, p.sy + pad, cell);
        else lc.drawImage(feet.canvas, 0, p.row * 3 + 1, p.across, 1, p.sx + pad, p.sy + pad, p.w, p.h);
        if (!p.by.length) continue;
        mc.setTransform(1 / cell, 0, 0, 1 / cell, p.sx + pad - r.box.x / cell, p.sy + pad - p.top - r.box.y / cell);
        for (const t of p.by) if (this.layWallShadow(mc, t, g.along(t), cell, [r.front], past(p) * cell)) softs.add(g.soft);
      }
      for (const p of batch) if (p.beam) this.beamUp(lc, p, p.sx + pad, p.sy + pad, cell);
      lc.setTransform(1, 0, 0, 1, 0, 0);
      lc.globalCompositeOperation = 'destination-out';
      lc.globalAlpha = shade;
      // one blur for the lot, or one each when they aren't all as soft
      for (const soft of softs) {
        lc.filter = soft > 0 ? `blur(${soft}px)` : 'none';
        if (softs.size === 1) lc.drawImage(mask.canvas, 0, 0, w, h, 0, 0, w, h);
        else for (const p of batch) if (p.g.soft === soft && p.by.length) lc.drawImage(mask.canvas, p.sx, p.sy, p.w + pad * 2, p.h + pad * 2, p.sx, p.sy, p.w + pad * 2, p.h + pad * 2);
      }
      lc.filter = 'none';
      lc.globalAlpha = 1;
      lc.globalCompositeOperation = 'source-over';
      for (const p of batch) f.gained.ctx.drawImage(light.canvas, p.sx + pad, p.sy + pad, p.w, p.h, p.r.slot.x, p.r.slot.y + p.top, p.w, p.h);
    });
  },

  // the light on patch p of something below the hill the light's on (Cliffs.below()), at x, y on ctx, light px: what crosses
  // it, less what the hill hides, from its foot up
  lowLight(ctx, { g, r, low, from, area, top, w, h }, x, y, cell) {
    const left = Math.max(0, area.x - from.x);
    const right = Math.min(w, area.x + area.w - from.x);
    const up = Math.max(0, area.y - from.y);
    const down = Math.min(h, area.y + area.h - from.y);
    if (left >= right || up >= down) return;
    ctx.drawImage(g.open, from.x + left, from.y + up, right - left, down - up, x + left, y + up, right - left, down - up);
    const columns = [];
    for (let c = left; c <= right; c += 2) columns.push([c, low.hidden(r.box.x + c * cell)]);
    if (!columns.some(([, hidden]) => hidden[0] > 0)) return;
    const foot = y + (r.foot.y - r.box.y) / cell - top;
    const parts = CLIFF_LIGHT.parts.length;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000';
    for (let n = 0; n < parts && columns.some(([, hidden]) => hidden[n] > 0); n++) {
      ctx.globalAlpha = 1 / (parts - n);
      ctx.beginPath();
      ctx.moveTo(x + left, y + h);
      for (const [c, hidden] of columns) ctx.lineTo(x + c, hidden[n] > 0 ? foot - hidden[n] / cell : y + h);
      ctx.lineTo(x + columns.at(-1)[0], y + h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  },

  // takes the light off patch p (at x, y on ctx, light px) above where its beam goes: round, as wide up and down as it
  // is across by the time it's there, about as high up as it's held, fading off over LIGHTING.beamFade past that
  beamUp(ctx, { beam, r, top, w, h }, x, y, cell) {
    const spread = Math.tan(Math.min(beam.cone, radians(170)) / 2);
    const [ux, uy] = [Math.cos(beam.aim), Math.sin(beam.aim)];
    const dy = r.foot.y - beam.y;
    const middle = y - top + (r.foot.y - beam.z - r.box.y) / cell;
    const soft = LIGHTING.beamFade / cell;
    const fade = ctx.createLinearGradient(0, -soft, 0, 0);
    fade.addColorStop(0, '#000');
    fade.addColorStop(0.5, 'rgba(0, 0, 0, 0.7)');
    fade.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = fade;
    for (let c = 0; c < w; c++) {
      const dx = r.box.x + (c + 0.5) * cell - beam.x;
      const wide = Math.max(0, dx * ux + dy * uy) * spread;
      const off = Math.abs(dx * uy - dy * ux);
      // nothing there to take off
      if (off > wide + 2 * cell) continue;
      const line = middle - Math.sqrt(Math.max(0, wide ** 2 - off ** 2)) / cell;
      if (line <= y) continue;
      ctx.setTransform(1, 0, 0, 1, 0, line);
      ctx.fillRect(x + c, y - line, 1, Math.min(line, y + h) - y);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  },

  // where standing things' shadows go for a w x h mask: mask itself, or if it's a 2D canvas ShadowGL's
  // stand in when it can. done() gives back what cutShadows() takes them out with
  shadowsInto(mask, w, h) {
    const gl = LIGHTING.gpuShadows && !this.onGpu ? ShadowGL.recorder(w, h, this.atlasFrame) : null;
    if (!gl) return { ctx: mask.ctx, done: () => mask };
    return { ctx: gl.ctx, done: () => ({ canvas: ShadowGL.render(), ctx: gl.ctx }) };
  },

  // buildings' silhouettes' shadows onto mask (its top left w x h) with the walls', which block all
  // the light: laid by lay(ctx) (giving back whether there were any) where shadowsInto() says, then
  // added to mask in one go
  buildingsInto(mask, w, h, lay) {
    const into = this.shadowsInto(mask, w, h);
    if (!lay(into.ctx)) return false;
    const done = into.done();
    if (done === mask) return true;
    const m = mask.ctx;
    m.save();
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.globalCompositeOperation = 'lighter';
    m.globalAlpha = 1;
    m.drawImage(done.canvas, 0, 0, w, h, 0, 0, w, h);
    m.restore();
    return true;
  },

  // takes the shadows drawn on mask (size light px square, from the top left) out of canvas c, by
  // `amount` (1 blocks all the light), edges softened, then clears the mask and puts its world
  // transform back (x0, y0). area ({ x, y, w, h } light px) is optional, the only part of c that has
  // any light: blurring just that (and enough round it for the blur) is the same and much quicker. or
  // a list of them, not overlapping (each light's slot's faces), each with its own soft (light px) if
  // it's softer or crisper than softness.
  // softness: light px its edges are softened over. except: { x, y, w, h } light px of c (not
  // overlapping) left as they are, the tops of walls under standing things' shadows (wallTops()). only:
  // rects like except, the only parts of c changed (walls' faces)
  cutShadows(c, mask, size, amount, x0, y0, cell, area = null, softness = LIGHTING.softness, except = null, only = null) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'destination-out';
    c.globalAlpha = amount;
    if (except?.length) {
      c.save();
      c.beginPath();
      c.rect(0, 0, size.w, size.h);
      for (const r of except) c.rect(r.x, r.y, r.w, r.h);
      c.clip('evenodd');
    }
    if (only) {
      c.save();
      c.beginPath();
      for (const r of only) c.rect(r.x, r.y, r.w, r.h);
      c.clip();
    }
    // areas softened differently: each softness blurs once, all round its areas, kept to them (a blur
    // each was dozens of passes in the castle)
    const bySoft = new Map();
    for (const a of Array.isArray(area) ? area : [area]) {
      const soft = a?.soft ?? softness;
      if (!bySoft.has(soft)) bySoft.set(soft, []);
      bySoft.get(soft).push(a);
    }
    for (const [soft, areas] of bySoft) {
      c.filter = soft > 0 ? `blur(${soft}px)` : 'none';
      const margin = Math.ceil(soft * 4);
      const kept = bySoft.size > 1;
      if (kept) {
        c.save();
        c.beginPath();
        for (const a of areas) c.rect(a.x, a.y, a.w, a.h);
        c.clip();
      }
      for (const a of kept ? [boundsOf(areas)] : areas) {
        const ax = a ? Math.max(0, a.x - margin) : 0;
        const ay = a ? Math.max(0, a.y - margin) : 0;
        const aw = a ? Math.min(size.w, a.x + a.w + margin) - ax : size.w;
        const ah = a ? Math.min(size.h, a.y + a.h + margin) - ay : size.h;
        if (aw > 0 && ah > 0) c.drawImage(mask.canvas, ax, ay, aw, ah, ax, ay, aw, ah);
      }
      if (kept) c.restore();
    }
    if (except?.length) c.restore();
    if (only) c.restore();
    c.filter = 'none';
    c.globalAlpha = 1;
    mask.ctx.setTransform(1, 0, 0, 1, 0, 0);
    mask.ctx.clearRect(0, 0, size.w, size.h);
    mask.ctx.setTransform(1 / cell, 0, 0, 1 / cell, -x0 / cell, -y0 / cell);
  },

  // the tops of low walls in boxes, inside world box `within`, as light px rects of a canvas whose
  // (sx, sy) is world (x0, y0): standing things' shadows don't fall on them (cutShadows()), as they're
  // above where those shadows lie. the tops of walls up to the ceiling get the sky over everything
  // anyway (step 5).
  // shortcut: a thing taller than a low wall would shadow its top a little. it'd need its shadow laid
  // again, from its height above the wall
  wallTops(boxes, within, x0, y0, sx, sy, cell) {
    return boxes.filter((b) => b.tile && !b.ceiling).map((b) => this.lightRect(within, x0, y0, sx, sy, cell, b.x0, b.y0, b.x1, b.face)).filter(Boolean);
  },

  // adds shadows that stay put to mask m, painted by paint(ctx, size, world, within) only when they've changed (key, null
  // for every time) or the view's got past the bit extra painted round it. name is whose they are
  keptShade(name, m, f, key, paint) {
    const { cell } = f;
    const kept = (this.canvases[name] ??= this.sheet());
    const past = f.ox < kept.x || f.oy < kept.y || f.ox + f.cols * cell > kept.x + kept.cols * cell || f.oy + f.rows * cell > kept.y + kept.rows * cell;
    if (!key || key !== kept.key || past) {
      const room = key ? Math.ceil(128 / cell) : 0;
      const [x, y, cols, rows] = [f.ox - room * cell, f.oy - room * cell, f.cols + room * 2, f.rows + room * 2];
      Object.assign(kept, { key, x, y, cols, rows });
      for (const c of [kept, this.canvases.drop]) fitCanvas(c, cols, rows);
      const { ctx } = kept;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, cols, rows);
      paint(ctx, { w: cols, h: rows }, (to) => to.setTransform(1 / cell, 0, 0, 1 / cell, -x / cell, -y / cell), { x0: x, y0: y, x1: x + cols * cell, y1: y + rows * cell });
    }
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.globalCompositeOperation = 'lighter';
    m.globalAlpha = 1;
    m.drawImage(kept.canvas, (f.ox - kept.x) / cell, (f.oy - kept.y) / cell, f.cols, f.rows, 0, 0, f.cols, f.rows);
    m.globalCompositeOperation = 'source-over';
    return true;
  },

  // step 3: sunlight over the light map, minus the shadows, sampled by the things on the way
  *drawSun(f, colour, angle, elevation, boxes, things, shade, world) {
    const sun = this.canvases.sun;
    const mask = this.canvases.mask;
    for (const c of [sun, mask]) fitCanvas(c, f.cols, f.rows);
    const c = sun.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
    c.fillStyle = this.stored(colour);
    c.fillRect(0, 0, f.cols, f.rows);
    // a px of height pushes a shadow this far along the ground, away from the sun
    const per = shadowLength(1 / Math.tan(radians(elevation)), 0, sunLongest(f.sky.low));
    const away = { x: -Math.cos(angle) * per, y: -Math.sin(angle) * per };
    const size = { w: f.cols, h: f.rows };
    const m = mask.ctx;
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.globalCompositeOperation = 'source-over';
    m.globalAlpha = 1;
    m.clearRect(0, 0, f.cols, f.rows);
    world(m);
    // only the light map's used (the things sample it, and they're on it)
    const mapBox = { x0: f.ox, y0: f.oy, x1: f.ox + f.cols * f.cell, y1: f.oy + f.rows * f.cell };
    // a px of height's shadow, as long as it gets for something t tall
    const along = (t) => {
      const k = Math.min(1, LIGHTING.longestShadow / (per * t.height));
      return { x: away.x * k, y: away.y * k };
    };
    // walls and buildings (their silhouettes) block all of it, standing things Shadows % of it
    let walls = this.fillBoxShadows(m, boxes, null, away);
    // on streets one above another, each lands on the ground it's over (Terraces in cliffs.js)
    const terraces = Terraces.on(this.on);
    if (terraces || Cliffs.on(this.on)) fitCanvas(this.canvases.drop, f.cols, f.rows);
    const solid = (t) => ({ x0: t.foot.x - t.width / 2, x1: t.foot.x + t.width / 2, y0: t.foot.y - t.deep, y1: t.foot.y, h: t.height });
    // how far each side of its line a shadow goes, and room for a tree's sway
    const wide = (t) => {
      const s = t.slices && artLoaded(t.slices) ? sliceRow(t) : null;
      return s ? { x: (s.w * ART_SCALE) / 2 + 8, y: (s.h / 2 + s.under) * ART_SCALE + 8 } : { x: t.width / 2 + 8, y: Math.max(t.deep ?? 0, t.depth ?? 0) + 8 };
    };
    // (cut: only what's in clip shows, so nothing's laid for the softening round it)
    const spare = (LIGHTING.softness * 4 + 6) * f.cell;
    const inner = (b) => ({ x0: b.x0 + spare, y0: b.y0 + spare, x1: b.x1 - spare, y1: b.y1 - spare });
    const cast = (list) => list.map((t) => ({ x: t.foot.x, y: t.foot.y, tall: t.height, box: t.blocks ? solid(t) : null, reach: t.width + Math.hypot(away.x, away.y) * t.height, tip: { x: along(t).x * t.height, y: along(t).y * t.height }, wide: wide(t), lay: (ctx, clip, cut = false) => this.layShadow(ctx, t, along(t), f.cell, cut ? inner(clip) : clip) }));
    // the city's stay put till the sun's gone far enough for the tallest to move about a light pixel
    const still = (t) => t.blocks || Boolean(t.map && (getArt(OBJECT_TYPES[t.owner.type].image, 'object', t.owner.type)?.frames ?? 1) === 1); // art.js
    const settled = terraces && !Editor.active && things.every((t) => !t.slices || artLoaded(t.slices));
    const key = settled ? [this.on.name, this.on.stamp, this.on.objects.length, f.cell, GAME_SETTINGS.graphics, Math.round(away.x * 150), Math.round(away.y * 150)].join() : null;
    walls = (terraces ? this.keptShade('sunWalls', m, f, key, (ctx, ...on) => Terraces.sunShade(ctx, this.canvases.drop, this.on, on[0], on[1], away, on[2], cast(things.filter((t) => t.blocks)), { faces: boxes })) : this.buildingsInto(mask, f.cols, f.rows, (ctx) => {
      world(ctx);
      let any = false;
      for (const t of things) if (t.blocks) any = this.layShadow(ctx, t, along(t), f.cell, mapBox) || any;
      return any;
    })) || walls;
    if (walls) this.cutShadows(c, mask, size, 1, f.ox, f.oy, f.cell, null, LIGHTING.wallSoftness);
    const toward = { x: Math.cos(angle), y: Math.sin(angle) };
    const sc = this.stripsCtx;
    // in front, its shadows going up the screen, it climbs things' fronts (frontsLit()), so what has a
    // front takes its light from before the shadows, faded in as it comes round in front
    const len = Math.hypot(away.x, away.y);
    const ahead = shade > 0 && len > 0 ? Math.max(0, Math.min(1, -away.y / len / LIGHTING.frontFade)) : 0;
    let fronts = null;
    if (ahead > 0) {
      const amount = (t) => ahead * this.facing(t, toward.x, toward.y, Math.sin(radians(elevation)));
      const group = { ox: f.ox, oy: f.oy, area: { x: 0, y: 0, w: f.cols, h: f.rows }, owner: null, near: things, casters: things, along, amount, nudge: (t) => this.nudged(t, toward, f.cell), soft: LIGHTING.softness };
      fronts = this.frontsLit(sun.canvas, [group], f.cell);
      things.forEach((t, i) => {
        if (!t.front || group.got.has(t)) return;
        const n = this.nudged(t, toward, f.cell);
        this.sample(sc, sun.canvas, f.ox, f.oy, f.cell, t, i, n.x, n.y, amount(t));
      });
      this.flushSamples();
    }
    yield;
    if (shade > 0) {
      let any = false;
      // on hills, each lands on the ground it's over (cliffs.js)
      const hills = Cliffs.on(this.on);
      const into = hills || terraces ? { done: () => mask } : this.shadowsInto(mask, f.cols, f.rows);
      const laid = things.filter((t) => !t.blocks);
      const shots = (ctx) => this.layShots(ctx, f.shots, () => away, f.cell, mapBox);
      if (terraces) {
        any = this.keptShade('sunThings', m, f, key, (ctx, ...on) => Terraces.sunShade(ctx, this.canvases.drop, this.on, on[0], on[1], away, on[2], cast(laid.filter(still))));
        Terraces.sunShade(m, this.canvases.drop, this.on, size, world, away, mapBox, cast(laid.filter((t) => !still(t))), { flat: shots });
      }
      else if (hills) any = Cliffs.sunShade(m, this.canvases.drop, this.on, size, world, away, mapBox, cast(laid), shots);
      else {
        world(into.ctx);
        for (const t of laid) any = this.layShadow(into.ctx, t, along(t), f.cell, mapBox) || any;
        any = this.layShots(into.ctx, f.shots, () => away, f.cell, mapBox) || any;
      }
      const faces = this.faceRects(boxes, mapBox, f.ox, f.oy, 0, 0, f.cell);
      if (any) this.cutShadows(c, into.done(), size, shade, f.ox, f.oy, f.cell, null, LIGHTING.softness, [...this.wallTops(boxes, mapBox, f.ox, f.oy, 0, 0, f.cell), ...faces]);
      // and up the faces they reach (layWallShadow())
      const walls = boxes.filter((b) => b.tile && b.face < b.y1);
      if (faces.length) {
        let up = false;
        const onWalls = { ctx: mask.ctx, done: () => mask };
        world(onWalls.ctx);
        const margin = Math.ceil(LIGHTING.softness * 4 + 1) * f.cell;
        for (const t of things) if (!t.blocks) up = this.layWallShadow(onWalls.ctx, t, along(t), f.cell, walls, margin) || up;
        if (up) this.cutShadows(c, onWalls.done(), size, shade, f.ox, f.oy, f.cell, boundsOf(faces), LIGHTING.softness, null, faces);
      }
      this.frontsShaded(fronts, shade, f.cell, f);
    }
    yield;
    // sampled a little towards the sun, past the thing's own shadow
    things.forEach((t, i) => {
      const n = this.nudged(t, toward, f.cell);
      this.sample(sc, sun.canvas, f.ox, f.oy, f.cell, t, i, n.x, n.y, this.facing(t, toward.x, toward.y, Math.sin(radians(elevation))) * (t.front ? 1 - ahead : 1));
    });
    this.flushSamples();
    f.sun = { colour, toward, elevation, away, shade };
    // (before the pits, which shade nothing in the air)
    this.sunRays(f);
    Pits.sunIn(f, sun, this.canvases.unlit, this.stored(colour), away); // pits.js
    const lc = this.canvases.light.ctx;
    lc.setTransform(1, 0, 0, 1, 0, 0);
    lc.globalCompositeOperation = 'lighter';
    lc.drawImage(sun.canvas, 0, 0, f.cols, f.rows, 0, 0, f.cols, f.rows);
    this.castShrubsSun(f, away, shade, world); // lightplants.js
  },

  // which way a low sun's light comes down the screen, { x, y } 1 long: along the ground, and down as it's falling
  sunFalls({ toward, elevation }) {
    const x = -toward.x;
    const y = -toward.y + Math.tan(radians(elevation));
    const length = Math.hypot(x, y) || 1;
    return { x: x / length, y: y / length };
  },

  // the low sun in the air (LIGHTING.rays): the sunlight on the ground, shadows and all, smeared the way it falls,
  // so whatever's really in its way leaves a streak of shade in the haze and the gaps between are shafts of light.
  // layRays() puts it on
  sunRays(f) {
    const { strength, length, step } = LIGHTING.rays;
    const { colour } = f.sun;
    const { haze, day } = f.sky;
    if (f.plain || !day || Math.max(...haze) * strength < 0.004) return;
    let { rays: from, raysTo: to } = this.canvases;
    const w = Math.ceil(f.cols / step);
    const h = Math.ceil(f.rows / step);
    for (const c of [from, to]) {
      fitCanvas(c, w, h);
      c.ctx.setTransform(1, 0, 0, 1, 0, 0);
      c.ctx.globalAlpha = 1;
      c.ctx.imageSmoothingEnabled = true;
    }
    // on black, as shade's see-through on it, and averaging would skip it
    from.ctx.globalCompositeOperation = 'source-over';
    from.ctx.fillStyle = '#000000';
    from.ctx.fillRect(0, 0, w, h);
    from.ctx.drawImage(this.canvases.sun.canvas, 0, 0, f.cols, f.rows, 0, 0, f.cols / step, f.rows / step);
    // halfway to itself further and further along. off the edge it's as it was, not dark
    const way = this.sunFalls(f.sun);
    for (let d = length / 2 / f.cell / step; d >= 0.5; d /= 2) {
      to.ctx.globalCompositeOperation = 'copy';
      to.ctx.drawImage(from.canvas, 0, 0, w, h, 0, 0, w, h);
      to.ctx.globalCompositeOperation = 'source-over';
      to.ctx.globalAlpha = 0.5;
      to.ctx.drawImage(from.canvas, 0, 0, w, h, way.x * d, way.y * d, w, h);
      to.ctx.globalAlpha = 1;
      [from, to] = [to, from];
    }
    // times itself, so the shafts stand out from the shade, then the haze's colour where it's all sun
    to.ctx.globalCompositeOperation = 'copy';
    to.ctx.drawImage(from.canvas, 0, 0, w, h, 0, 0, w, h);
    to.ctx.globalCompositeOperation = 'multiply';
    to.ctx.drawImage(from.canvas, 0, 0, w, h, 0, 0, w, h);
    const much = strength * Math.min(1, Math.max(...colour) / LIGHTING.rays.sun);
    to.ctx.fillStyle = rgbText(haze.map((c, i) => Math.min(1, (c * much) / Math.max(0.001, Math.min(1, colour[i] / this.headroom) ** 2)))); // lighting.js
    to.ctx.fillRect(0, 0, w, h);
    f.rays = { canvas: to.canvas, w, h };
  },

  // over the things, onto the glow (gc)
  layRays(f, gc) {
    if (!f.rays) return;
    const { canvas, w, h } = f.rays;
    const k = LIGHTING.rays.step * f.sharp;
    gc.setTransform(1, 0, 0, 1, 0, 0);
    gc.globalAlpha = 1;
    gc.globalCompositeOperation = 'lighter';
    gc.imageSmoothingEnabled = true;
    gc.drawImage(canvas, 0, 0, w, h, 0, 0, w * k, h * k);
    gc.imageSmoothingEnabled = false;
    GlowMarks.mark('glow', f.ox, f.oy, f.cols * f.cell, f.rows * f.cell);
  },

  // how much of a light lights thing t's front (step 6): all of it from in front or overhead, less
  // from behind. dx, dy the way to the light along the ground, up how far overhead it is (0 to 1).
  // buildings work theirs out from their own shadow, so get all of it
  // which way, and how far, a px of thing t's height goes along the ground from point light l, for each
  // spot of it (layShadow()): straight away from the light, further the further away it is and the
  // lower the light. shorter over the last few px (a lamp held out over a wall), to next to nothing
  // right under it, or the whole of it went at once
  awayFrom(light, t) {
    // (from up a hill, as it is from the ground t's on: cliffs.js)
    const l = (this.on && t.foot && Cliffs.below(this.on, light, t)?.lamp) || light;
    // how high it stands: its picture less its base seen from above (shadowDepth). counting that as height too
    // threw a boulder's shadow half as far again as it should
    const tall = t.height - (t.top || 0);
    const away = (x, y) => {
      const dx = x - l.x;
      const dy = Math.abs(y - l.y) < 0.05 ? 0.05 : y - l.y;
      const ground = Math.hypot(dx, dy);
      const per = l.z > tall + 1 ? ground / (l.z - tall) : Infinity;
      const length = t.blocks ? Math.min(per, LIGHTING.longestShadow / tall) : shadowLength(per, tall, LIGHTING.lampShadow, LIGHTING.lampShadowMost);
      const k = (length * Math.min(1, ground / 8)) / ground;
      return { x: dx * k, y: dy * k };
    };
    // which light, for shadowFrom()
    away.light = l;
    // a window's spill turns to the sun's way (its patch's, drawWindowBatch()) as the sun comes in
    // through it, so shadows go with the light. faded in by how straight in and how bright it is
    const p = l.window && windowPatch(l);
    if (!p) return away;
    const full = LIGHTING.windowSunFull;
    const straight = Math.min(1, (p.D.x * Math.cos(l.aim) + p.D.y * Math.sin(l.aim) - LIGHTING.windowGrazing) / full);
    const w = straight * Math.min(1, Math.max(...Lighting.outside.sun) / full);
    if (!(w > 0)) return away;
    const k = shadowLength(p.k, t.height);
    const sun = { x: p.D.x * k, y: p.D.y * k };
    const turned = (x, y) => {
      const a = away(x, y) ?? { x: 0, y: 0 };
      return { x: a.x + (sun.x - a.x) * w, y: a.y + (sun.y - a.y) * w };
    };
    // seen from further back the more it's the sun's (parallel when wholly), never a jump
    turned.light = { ...l, x: l.x - p.D.x * w * LIGHTING.longestShadow * 4, y: l.y - p.D.y * w * LIGHTING.longestShadow * 4 };
    return turned;
  },

  // where thing t's shadow is cast from by point light l, so that it spreads out from it as a real one
  // does, rather than staying the thing's width: a shadow from a lamp is the thing seen from the lamp,
  // bigger the further from it it lands, on the floor and up a wall alike. a (awayFrom()'s, per px of
  // height) at ground spot x, y says how far its top's shadow lands (kept short of
  // LIGHTING.longestShadow), and from l the shadow lands there exactly. a lamp low or close enough to
  // spread it more than LIGHTING.widest is moved back along the ground, and up, till it doesn't, its
  // top's shadow still landing there. { x, y (ground), z (up) }
  shadowFrom(l, t, a, x, y) {
    if (!a) return null;
    const len = Math.hypot(a.x, a.y);
    const top = t.height - (t.top || 0);
    if (len < 1e-6 || top <= 0) return null;
    const far = Math.max(Math.hypot(x - l.x, y - l.y), (top * len) / (LIGHTING.widest - 1));
    return { x: x - (a.x / len) * far, y: y - (a.y / len) * far, z: top + far / len };
  },

  // light px from thing t's feet its light's sampled at with the light toward ({ x, y }, along the
  // ground), past its own shadow, since facing() is what darkens a side away from the light. a
  // building's is its base. a thing with a base shadows all of it whichever way the light is, so it's
  // in front of it, going round behind it as the light does. a tree's leaves shade the ground all round its trunk
  // from a high sun, so it's out past them
  nudged(t, toward, cell) {
    if (t.shadow === 'box') return { x: 0, y: 0 };
    const n = LIGHTING.nudge;
    const crown = OBJECT_TYPES[t.owner.type]?.crown; // objects.js
    if (crown) return { x: Math.round(toward.x * ((crown[0] * ART_SCALE) / 2 / cell + n)), y: Math.round(toward.y * ((crown[1] * ART_SCALE) / 2 / cell + n) - (GROUND_UNDER * ART_SCALE) / cell) };
    const behind = t.depth ? Math.min(1, Math.max(0, -toward.y * 3)) : 0;
    // something long that runs away from you (a bridge's side): past its far end is somewhere else altogether, so
    // it's beside its foot, on the light's side
    if (behind && t.depth > t.box.w * 3) return { x: (toward.x < 0 ? -1 : 1) * (t.cols + n), y: -n };
    const y = t.depth ? n * (1 - behind) - (t.depth / cell + n) * behind : toward.y * n;
    return { x: Math.round(toward.x * n), y: Math.round(y) };
  },

  facing(t, dx, dy, up) {
    if (t.shadow === 'box') return 1;
    const length = Math.hypot(dx, dy) || 1;
    const front = Math.max(up, (dy / length + 1) / 2);
    // a thing with a base (shadowDepth) shows its top too, which faces up whichever side the light is
    // (a body's back is rounded, so only about half of it does)
    const behind = t.depth ? Math.max(LIGHTING.behind, (t.depth / t.height) * (t.cut ? 0.5 : 1)) : LIGHTING.behind;
    return behind + (1 - behind) * front;
  },
});
