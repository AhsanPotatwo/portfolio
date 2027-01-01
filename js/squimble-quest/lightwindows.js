// light indoors: windows, spotlight pools, beams in the air, bounce and corners (lighting.js has the
// overview)
//
// ---------- indoors ----------
// a map inside or underground has no sky (lookOf() in atmosphere.js), so its light comes in through
// windows, from lamps, and back off
// whatever's lit. the time of day is the map's world's (worlds.js), so windows show and let in the
// same hour as outside:
//   windows      a light with window ticked is the sky outside coming in (windowFrom()): its soft
//                spill, and the sun, moon or lightning through the glass as a patch on the floor in the
//                glass's shape, moving round with the time of day, things in the room shadowing it
//                (all of it: it's the sun itself, so the panes never show through a crate's shadow)
//                (drawWindows()). the glass is panes, or a picture (stained glass), and shows the
//                outside at that hour (drawWindowView(), paintView() in worlds.js) or its glow picture
//   spotlights   a light with a pool throws its glass (a gobo) onto the floor where it's pointed
//                (drawPool()), and can follow the player
//   in the air   shaft and dust: a window's or spotlight's beam showing in dusty air (drawShafts()),
//                dark past anything standing in it (shaftBlocks())
//   flames       wander moves a light about, so the shadows it casts sway
//   bounce       Light > Indoors > Bounce: light coming back off what it lit, in its colour (drawBounce())
//   corners      Light > Indoors > Corners: less of the sky and bounce gets into corners (cornerShade())
// a wall's face is a solid tile with shadowHeight 0, lit like the floor at its foot. a light
// on it (a torch, a candle on a mantel) has its spot up the wall (y below 0) and a low height, so it
// lights the wall round where it is.
//

// ---------- glass, pools and beams in the air ----------
// a window's and a spotlight's light go through a picture, its gobo (a theatre word): the window's
// glass, or the pool a spotlight throws. it's laid on the floor by an affine transform (a window's
// glass pixel lands where the sun through it reaches the ground), and the beam in the air between is
// the same picture slid from where the light leaves to the floor in slices (drawShafts())

// gobos by what they're made from, each { canvas, w, h, solid } with solid(u, v) whether
// there's glass at u, v (0 to 1 across and down), made once
const LIGHT_GOBOS = new Map();

function goboFrom(key, make) {
  if (LIGHT_GOBOS.has(key)) return LIGHT_GOBOS.get(key);
  const gobo = make();
  // it never changes, so it's sent to the graphics card once (glcanvas.js)
  gobo.canvas.stamp = 0;
  // its pixels (r, g, b, a 0 to 255), read the first time they're wanted
  let pixels = null;
  gobo.pixels = () => (pixels ??= gobo.canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, gobo.w, gobo.h).data);
  gobo.solid = (u, v) => {
    const i = Math.min(gobo.h - 1, Math.max(0, Math.floor(v * gobo.h))) * gobo.w + Math.min(gobo.w - 1, Math.max(0, Math.floor(u * gobo.w)));
    return gobo.pixels()[i * 4 + 3] > 40;
  };
  LIGHT_GOBOS.set(key, gobo);
  return gobo;
}

// light l's gobo: its glass picture once that's loaded, else a pool's round spot or a window's panes
// (an art px each, white glass with see-through frames between)
function lightGobo(l) {
  const type = l.kind;
  if (type.glass) {
    const art = getArt(type.glass, 'light', type.name); // art.js
    if (artLoaded(art)) return goboFrom(`glass ${type.glass}`, () => ({ canvas: art.img.canvas, w: art.img.width, h: art.img.height }));
  }
  if (l.pool) {
    // brightest in the middle, falling off a little, then a ring a step dimmer at its edge. about a
    // light px a gobo px, and not smoothed, so its edge lands on the art's pixels
    return goboFrom('pool', () => {
      const size = 128;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext('2d');
      const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      g.addColorStop(0, '#fff');
      g.addColorStop(0.94, 'rgb(220, 220, 220)');
      g.addColorStop(0.94, 'rgb(150, 150, 150)');
      g.addColorStop(1, 'rgb(150, 150, 150)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
      ctx.fill();
      return { canvas, w: size, h: size };
    });
  }
  const w = Math.max(1, Math.round(l.length / ART_SCALE)); // config.js
  const h = Math.max(1, Math.round((l.z - l.window.sill) / ART_SCALE));
  const { panes, paneRows, frame } = type;
  return goboFrom(`panes ${w} ${h} ${panes} ${paneRows} ${frame}`, () => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    for (let i = 1; i < panes; i++) ctx.clearRect(Math.round((i * w) / panes - frame / 2), 0, frame, h);
    for (let j = 1; j < paneRows; j++) ctx.clearRect(0, Math.round((j * h) / paneRows - frame / 2), w, frame);
    return { canvas, w, h };
  });
}

// a transform [a, b, c, d, e, f] (canvas's) taking gobo g's px onto the world, s of the way from
// where light l leaves (0: the glass on the wall, a spotlight's lens) to where it lands (1: the floor).
// for a window it's p (the patch, windowPatch()); in between, height comes back up the screen
function goboAt(l, g, p, s) {
  if (l.pool) {
    const { x, y, r, stretch } = l.pool;
    const ax = Math.cos(l.aim);
    const ay = Math.sin(l.aim);
    const lens = LIGHTING.lens / 2;
    const along = lens + (r * stretch - lens) * s;
    const across = lens + (r - lens) * s;
    const cx = l.x + (x - l.x) * s;
    const cy = l.y - l.z + (y - l.y + l.z) * s;
    return [(2 * ax * along) / g.w, (2 * ay * along) / g.w, (-2 * ay * across) / g.h, (2 * ax * across) / g.h, cx - ax * along + ay * across, cy - ay * along - ax * across];
  }
  const { W, D, k, sill } = p;
  const top = l.z;
  // a px of height goes this far along the ground, and up the screen what's left of it
  const hx = s * k * D.x;
  const hy = s * k * D.y - (1 - s);
  const wide = l.length / g.w;
  const tall = (top - sill) / g.h;
  return [W.x * wide, W.y * wide, -hx * tall, -hy * tall, l.x - (W.x * l.length) / 2 + hx * top, l.y - (W.y * l.length) / 2 + hy * top];
}

// the room window l lights: the tiles reachable from just inside it without going through a wall (a
// tile with a shadow height, tileHeight()) or off the map onto nothing, wall faces included, in
// the world box `area`. as rects { x, y, w, h } in world px, a run of tiles each, or null if just
// inside it is a wall (then it isn't clipped). its light stays in here, so it never shines through
// the walls or out over the black beyond the map. tiles is openTiles() of the map and world box
function windowRoom(tiles, l) {
  const { c0, c1, r0, r1, w } = tiles;
  const open = (col, row) => col >= c0 && col <= c1 && row >= r0 && row <= r1 && tiles.open[(row - r0) * w + col - c0] === 1;
  const col = Math.floor((l.x + (Math.cos(l.aim) * TILE) / 2) / TILE);
  const row = Math.floor((l.y + (Math.sin(l.aim) * TILE) / 2) / TILE);
  if (!open(col, row)) return null;
  const seen = new Uint8Array(w * (r1 - r0 + 1));
  const todo = [[col, row]];
  seen[(row - r0) * w + col - c0] = 1;
  while (todo.length) {
    const [c, r] = todo.pop();
    for (const [nc, nr] of [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]]) {
      if (!open(nc, nr) || seen[(nr - r0) * w + nc - c0]) continue;
      seen[(nr - r0) * w + nc - c0] = 1;
      todo.push([nc, nr]);
    }
  }
  // runs along each row, and a run the same as one just above it makes that one taller: the same
  // area in far fewer rects, so clipping to it is quicker
  const rects = [];
  let above = new Map();
  for (let r = r0; r <= r1; r++) {
    const here = new Map();
    for (let c = c0; c <= c1; c++) {
      if (!seen[(r - r0) * w + c - c0]) continue;
      let end = c;
      while (end < c1 && seen[(r - r0) * w + end + 1 - c0]) end++;
      const key = c * 100000 + end;
      const rect = above.get(key);
      if (rect) rect.h += TILE;
      else rects.push({ x: c * TILE, y: r * TILE, w: (end - c + 1) * TILE, h: TILE });
      here.set(key, rect ?? rects[rects.length - 1]);
      c = end;
    }
    above = here;
  }
  return rects;
}

// which tiles of map in the world box `area` light can be in, for windowRoom(): on the map with no
// shadow height (floors and wall faces), 1 each in open, a row of w at a time from c0, r0
function openTiles(map, area) {
  const c0 = Math.max(map.left, Math.floor(area.left / TILE));
  const c1 = Math.min(map.left + map.cols - 1, Math.floor(area.right / TILE));
  const r0 = Math.max(map.top, Math.floor(area.top / TILE));
  const r1 = Math.min(map.top + map.rows - 1, Math.floor(area.bottom / TILE));
  const w = Math.max(0, c1 - c0 + 1);
  const open = new Uint8Array(w * Math.max(0, r1 - r0 + 1));
  for (let row = r0; row <= r1; row++) {
    for (let col = c0; col <= c1; col++) {
      const type = map.get(col, row);
      if (type && tileHeight(type) === 0) open[(row - r0) * w + col - c0] = 1;
    }
  }
  return { c0, c1, r0, r1, w, open };
}

// how bright a beam in the air is s of the way from where it leaves (0) to the floor (1): brightest by
// the glass or lens, where it's thickest with light, thinning as it goes down to `end`. a spotlight's goes to
// nothing: what was left past someone standing in it stuck up either side of their head like horns
function shaftFade(s, end = 0.2) {
  return end + (1 - end) * (1 - s) ** 1.4;
}

// slice m (goboAt()) in frame f's light px: x = a u + c v + e and y = b u + d v + h for gobo px u, v,
// and how many gobo px one light px is across each of its edges (gu, gv, for going a light px past
// them), or null if it's flat
function sliceInFrame(m, f) {
  const { cell } = f;
  const a = m[0] / cell;
  const b = m[1] / cell;
  const c = m[2] / cell;
  const d = m[3] / cell;
  const det = a * d - b * c;
  if (Math.abs(det) < 1e-9) return null;
  return { a, b, c, d, e: (m[4] - f.ox) / cell, h: (m[5] - f.oy) / cell, det, gu: Math.hypot(c, d) / Math.abs(det), gv: Math.hypot(a, b) / Math.abs(det) };
}

// one slice of a beam onto image (ImageData over frame f, a light px each, its alpha all 255), the
// same as a canvas drawing gobo g there through m (goboAt()) in colour tint ([r, g, b] 0 to 255) with
// 'lighten' and no smoothing: the gobo px under each light px's middle times tint (as tinted() makes
// it), taking the brighter of that and what's there as much as the slice covers the px (4 x 4 spots
// in it, like a canvas smooths edges, so a slice squashed thinner than a quarter px can miss them
// all) and the gobo px's alpha. mask (light px of the frame, 1 to light) keeps it in a room, or null.
// ShaftGL's shader does the same. blocks (shaftBlocks()) leaves out the part of each ray past where it's
// stopped, along (0 to 1) being how far this slice is
function shaftSlice(image, mask, m, g, tint, f, box, blocks = null, along = 0) {
  const s = sliceInFrame(m, f);
  if (!s) return;
  const { a, b, c, d, e, h, det } = s;
  const gw = g.w;
  const gh = g.h;
  const xs = [0, gw].flatMap((u) => [0, gh].map((v) => a * u + c * v + e));
  const ys = [0, gw].flatMap((u) => [0, gh].map((v) => b * u + d * v + h));
  const x0 = Math.max(box.x0, Math.floor(Math.min(...xs)));
  const x1 = Math.min(box.x1, Math.ceil(Math.max(...xs)));
  const y0 = Math.max(box.y0, Math.floor(Math.min(...ys)));
  const y1 = Math.min(box.y1, Math.ceil(Math.max(...ys)));
  const px = g.pixels();
  const out = image.data;
  const width = image.width;
  // gobo px per light px across and down
  const ux = d / det;
  const uy = -c / det;
  const vx = -b / det;
  const vy = a / det;
  // how far a light px's spots get from its middle: further in than this they all are, further out none
  const mu = 0.375 * (Math.abs(ux) + Math.abs(uy));
  const mv = 0.375 * (Math.abs(vx) + Math.abs(vy));
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const cx = x + 0.5 - e;
      const cy = y + 0.5 - h;
      const u = ux * cx + uy * cy;
      const v = vx * cx + vy * cy;
      if (u < -mu || v < -mv || u >= gw + mu || v >= gh + mv) continue;
      let inside = u >= mu && v >= mv && u < gw - mu && v < gh - mv ? 16 : 0;
      for (let j = 0; j < 4 && inside < 16; j++) {
        for (let i = 0; i < 4; i++) {
          const su = u + ux * ((i + 0.5) / 4 - 0.5) + uy * ((j + 0.5) / 4 - 0.5);
          const sv = v + vx * ((i + 0.5) / 4 - 0.5) + vy * ((j + 0.5) / 4 - 0.5);
          if (su >= 0 && sv >= 0 && su < gw && sv < gh) inside++;
        }
      }
      if (inside === 0) continue;
      const k = y * width + x;
      if (mask && !mask[k]) continue;
      if (blocks && along > blocks.at(u, v)) continue;
      const gi =(Math.min(gh - 1, Math.max(0, Math.floor(v))) * gw + Math.min(gw - 1, Math.max(0, Math.floor(u)))) * 4;
      const ga = px[gi + 3] / 255;
      if (ga === 0) continue;
      const o = k * 4;
      const al = (ga * inside) / 16;
      for (let n = 0; n < 3; n++) {
        const src = tint[n] * (1 - ga + (ga * px[gi + n]) / 255);
        const dst = out[o + n];
        if (src > dst) out[o + n] = dst + al * (src - dst);
      }
    }
  }
}

// how far (0 to 1) each ray of beam l (gobo g, at(s) its slice s of the way, goboAt()) gets before a
// standing thing in things stops it, so a throne in front of a window or someone walking through a
// spotlight leaves the dusty beam past them dark, as its floor is. each thing is a box: its picture's
// width, its base's depth (or LIGHTING.thickness) and its height above that. null when none is in its
// way, or { w, h, data (Uint8Array, 255 for never stopped), at(u, v) (gobo px, 0 to 1) }, over the
// gobo at most LIGHTING.shaftBlocks px a side. kept from frame to frame while nothing in it moves
// walls (shadowBoxes()) behind a spotlight's floor stop its beam at their faces, where its pool goes up them
// (poolUpFace()).
// shortcut: boxes, not silhouettes (a ray past a squimble's ear stops too), and walls don't stop a window's
function shaftBlocks(l, g, at, things, walls = []) {
  const m0 = at(0);
  const m1 = at(1);
  const point = (m, u, v) => [m[0] * u + m[2] * v + m[4], m[1] * u + m[3] * v + m[5]];
  // where a ray leaves from, on the ground and up: the glass (its height down the gobo) or the lens
  const from = (u, v) => {
    const z = l.pool ? l.z : l.z - ((l.z - l.window.sill) * v) / g.h;
    const [x, y] = point(m0, u, v);
    return [x, y + z, z];
  };
  // only things in its way: a ray's only as low as something h tall the last h / (its height) of the
  // way, so near where it lands (the corners' floor ends), that part of the longest way a ray goes
  const corners = [[0, 0], [g.w, 0], [0, g.h], [g.w, g.h]];
  const starts = corners.map(([u, v]) => from(u, v));
  const lands = corners.map(([u, v]) => point(m1, u, v));
  const x0 = Math.min(...lands.map((p) => p[0]));
  const x1 = Math.max(...lands.map((p) => p[0]));
  const y0 = Math.min(...lands.map((p) => p[1]));
  const y1 = Math.max(...lands.map((p) => p[1]));
  const lowest = Math.max(1, Math.min(...starts.map((p) => p[2])));
  const longest = Math.max(...starts.map((p, k) => Math.hypot(lands[k][0] - p[0], lands[k][1] - p[1])));
  // each box's x0, x1, y0, y1 (its back and feet), height, in a row
  const boxes = [];
  for (const t of things) {
    if (t.held || t.owner === l.owner || (t.shadow !== 'sprite' && !t.blocks)) continue;
    const half = t.width / 2;
    const back = t.foot.y - Math.max(t.depth || 0, LIGHTING.thickness);
    const up = t.height - (t.top || 0);
    const near = Math.min(1, up / lowest) * longest;
    if (up > 0 && t.foot.x + half > x0 - near && t.foot.x - half < x1 + near && t.foot.y > y0 - near && back < y1 + near) boxes.push(t.foot.x - half, t.foot.x + half, back, t.foot.y, up);
  }
  for (const b of l.pool ? walls : []) {
    if (b.tile && b.y1 < l.y - LIGHTING.lens && b.y1 > y0 && b.x1 > Math.min(x0, l.x) && b.x0 < Math.max(x1, l.x)) boxes.push(b.x0, b.x1, b.back, b.y1, Math.max(b.h, b.y1 - b.face));
  }
  if (!boxes.length) return null;
  // the same as last frame (nothing moved in it, nor the light more than a light px, as the sun through
  // a window creeps round): last frame's
  const key = `${l.x},${l.y},${l.kind.name}`;
  const same = m0.concat(m1).map((v) => Math.round(v / LIGHTING.cell)).concat(boxes).join();
  const kept = SHAFT_BLOCKS.get(key);
  if (kept?.same === same) return kept.blocks;
  const n = boxes.length;
  const side = Math.max(8, Math.min(LIGHTING.shaftBlocks, Math.round(Math.sqrt(LIGHTING.shaftTests / (n / 5)))));
  const w = Math.min(g.w, side);
  const h = Math.min(g.h, side);
  const data = new Uint8Array(w * h).fill(255);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const u = ((i + 0.5) * g.w) / w;
      const v = ((j + 0.5) * g.h) / h;
      // where it leaves from (on the ground, and up) and lands, as from() and point() say
      const oz = l.pool ? l.z : l.z - ((l.z - l.window.sill) * v) / g.h;
      const ox = m0[0] * u + m0[2] * v + m0[4];
      const oy = m0[1] * u + m0[3] * v + m0[5] + oz;
      const px = m1[0] * u + m1[2] * v + m1[4];
      const py = m1[1] * u + m1[3] * v + m1[5];
      // a ray s of the way is at o + s (p - o) on the ground, oz (1 - s) up: where it's inside each box
      const dx = px - ox;
      const dy = py - oy;
      let first = 1;
      for (let k = 0; k < n; k += 5) {
        let enter = Math.max(0, 1 - boxes[k + 4] / oz);
        let leave = 1;
        if (Math.abs(dx) < 1e-9) {
          if (ox < boxes[k] || ox > boxes[k + 1]) continue;
        } else {
          const p = (boxes[k] - ox) / dx;
          const q = (boxes[k + 1] - ox) / dx;
          enter = Math.max(enter, Math.min(p, q));
          leave = Math.min(leave, Math.max(p, q));
        }
        if (Math.abs(dy) < 1e-9) {
          if (oy < boxes[k + 2] || oy > boxes[k + 3]) continue;
        } else {
          const p = (boxes[k + 2] - oy) / dy;
          const q = (boxes[k + 3] - oy) / dy;
          enter = Math.max(enter, Math.min(p, q));
          leave = Math.min(leave, Math.max(p, q));
        }
        if (enter < leave && enter < first) first = enter;
      }
      data[j * w + i] = Math.round(first * 255);
    }
  }
  const blocks = { w, h, data, at: (u, v) => data[Math.min(h - 1, Math.max(0, Math.floor((v * h) / g.h))) * w + Math.min(w - 1, Math.max(0, Math.floor((u * w) / g.w)))] / 255 };
  if (SHAFT_BLOCKS.size > 64) SHAFT_BLOCKS.clear();
  SHAFT_BLOCKS.set(key, { same, blocks });
  return blocks;
}

// shaftBlocks()'s last for each beam, by where its light is and its kind
const SHAFT_BLOCKS = new Map();

// where the sun, moon or lightning through window l lands, or null if it can't get in:
// { W (along the wall), D (the way it goes along the ground), k (px along the ground per px of
// height), sill, elevation }
function windowPatch(l) {
  if (!l.sun) return null;
  const o = Lighting.outside;
  const D = { x: -o.toward.x, y: -o.toward.y };
  if (D.x * Math.cos(l.aim) + D.y * Math.sin(l.aim) < LIGHTING.windowGrazing) return null;
  const k = Math.min(1 / Math.tan(radians(o.elevation)), LIGHTING.longestShadow / Math.max(1, l.z));
  return { W: { x: Math.cos(l.angle), y: Math.sin(l.angle) }, D, k, sill: l.window.sill, elevation: o.elevation };
}

Object.assign(Lighting, {
  // keeps only a beam (beamEnds()) of what's on ctx, its sides soft. needs a conic gradient (Chrome,
  // Edge, Firefox, Safari 16.4 on), or the sides are cut hard. a bar's soft sides are its mask (barMask()),
  // already drawn on bars.canvas at bars.x, bars.y, bars.w, bars.h, the same px of ctx's canvas
  cutBeam(ctx, l, bars) {
    const reach = l.radius + l.length;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    if (!ctx.createConicGradient) {
      ctx.beginPath();
      beamPath(ctx, l, reach);
      ctx.fillStyle = '#000';
      ctx.fill();
    } else if (beamEnds(l).length === 1) {
      ctx.fillStyle = beamWedge(ctx, l, l.x, l.y);
      ctx.fillRect(l.x - reach, l.y - reach, reach * 2, reach * 2);
    } else {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(bars.canvas, bars.x, bars.y, bars.w, bars.h, bars.x, bars.y, bars.w, bars.h);
    }
    ctx.restore();
  },

  // a bar's beam with soft sides (cutBeam()) on ctx (in world positions): its wedges and band added up
  barMask(ctx, l) {
    const reach = l.radius + l.length;
    ctx.globalCompositeOperation = 'lighter';
    for (const { x, y } of beamEnds(l)) {
      ctx.fillStyle = beamWedge(ctx, l, x, y);
      ctx.fillRect(x - reach, y - reach, reach * 2, reach * 2);
    }
    // the band is full right up to the bar. fading it in left a dark arch in front of windows, the
    // wedges lighting either end of it and nothing lighting the middle
    const band = beamBand(l, reach);
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.moveTo(band[0].x, band[0].y);
    for (const p of band.slice(1)) ctx.lineTo(p.x, p.y);
    ctx.fill();
  },

  // gobo g in each of colours (css), side by side on the tints canvas from `at` px along, which it
  // gives back
  tinted(g, colours, at = 0) {
    const t = this.canvases.tints;
    fitCanvas(t, at + g.w * colours.length, g.h);
    const c = t.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1;
    colours.forEach((colour, i) => {
      const x = at + i * g.w;
      c.save();
      c.beginPath();
      c.rect(x, 0, g.w, g.h);
      c.clip();
      c.globalCompositeOperation = 'copy';
      c.drawImage(g.canvas, 0, 0, g.w, g.h, x, 0, g.w, g.h);
      c.globalCompositeOperation = 'multiply';
      c.fillStyle = colour;
      c.fillRect(x, 0, g.w, g.h);
      c.globalCompositeOperation = 'destination-in';
      c.drawImage(g.canvas, 0, 0, g.w, g.h, x, 0, g.w, g.h);
      c.restore();
    });
    return t.canvas;
  },

  // a spotlight's pool on ctx (in world positions): its gobo laid on the floor where it's pointed. at is
  // where it's already tinted on the tints canvas (drawOwnBatch()), or null to tint it now
  drawPool(ctx, l, at = null) {
    const g = lightGobo(l);
    const tints = at === null ? this.tinted(g, [this.stored(l.rgb)]) : this.canvases.tints.canvas;
    ctx.save();
    ctx.transform(...goboAt(l, g, null, 1));
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tints, at ?? 0, 0, g.w, g.h, 0, 0, g.w, g.h);
    ctx.restore();
  },

  // step 4: the sun, moon or lightning through the windows, like drawSun() but only the patch each one's
  // glass throws on the floor: its gobo laid down along the light, minus the shadows of what's in the
  // room (walls and buildings all of it, things standing Shadows % of it), sampled by the things in it.
  // like drawOwnLights(), each patch has a slot of one canvas (patch, its shadows the same slot of
  // mask) and each step's done for all of them at once, so the browser isn't flushing canvases between
  // windows
  drawWindows(f, lights, boxes, things, shade) {
    const { cell, cols, rows } = f;
    // a softened shadow's blur reaches this far round a patch (cutShadows())
    const margin = Math.ceil(LIGHTING.softness * 4);
    const patches = [];
    for (const l of lights) {
      const p = l.window && windowPatch(l);
      if (!p) continue;
      const g = lightGobo(l);
      // where the patch is, light px: its gobo's corners on the floor
      const m = goboAt(l, g, p, 1);
      const xs = [0, g.w].flatMap((i) => [0, g.h].map((j) => (m[0] * i + m[2] * j + m[4] - f.ox) / cell));
      const ys = [0, g.w].flatMap((i) => [0, g.h].map((j) => (m[1] * i + m[3] * j + m[5] - f.oy) / cell));
      // its slot is round it and its blur, on the light map (none off it: it'd light nothing)
      const x = Math.max(0, Math.floor(Math.min(...xs)) - 1 - margin);
      const y = Math.max(0, Math.floor(Math.min(...ys)) - 1 - margin);
      const w = Math.min(cols, Math.ceil(Math.max(...xs)) + 2 + margin) - x;
      const h = Math.min(rows, Math.ceil(Math.max(...ys)) + 2 + margin) - y;
      if (w > 0 && h > 0) patches.push({ l, p, g, m, x, y, w, h });
    }
    packSlots(patches, margin + 2, (batch) => this.drawWindowBatch(f, batch, boxes, things, shade));
  },

  // drawWindows()'s patches, each { l, p (windowPatch()), g (its gobo), m (goboAt() on the floor), x, y,
  // w, h (light px of the light map it covers), sx, sy (its slot) }
  drawWindowBatch(f, patches, boxes, things, shade) {
    const { cell } = f;
    const patch = this.canvases.patch;
    const mask = this.canvases.mask;
    const w = Math.max(...patches.map((s) => s.sx + s.w)) + 1;
    const h = Math.max(...patches.map((s) => s.sy + s.h)) + 1;
    for (const c of [patch, mask]) {
      fitCanvas(c, w, h);
      c.ctx.setTransform(1, 0, 0, 1, 0, 0);
      c.ctx.globalCompositeOperation = 'source-over';
      c.ctx.globalAlpha = 1;
      c.ctx.clearRect(0, 0, w, h);
    }
    // every glass in its colour first, side by side on the tints canvas
    let along = 0;
    for (const s of patches) {
      s.at = along;
      along += s.g.w;
    }
    fitCanvas(this.canvases.tints, along, Math.max(...patches.map((s) => s.g.h)));
    const tints = this.canvases.tints.canvas;
    for (const s of patches) this.tinted(s.g, [this.stored(s.l.sun)], s.at);
    const pc = patch.ctx;
    const mc = mask.ctx;
    // ctx kept to patch s's slot, in world positions there. restore() after
    const into = (ctx, s) => {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.beginPath();
      ctx.rect(s.sx, s.sy, s.w, s.h);
      ctx.clip();
      ctx.setTransform(1 / cell, 0, 0, 1 / cell, s.sx - s.x - f.ox / cell, s.sy - s.y - f.oy / cell);
    };
    for (const s of patches) {
      into(pc, s);
      this.clipToRoom(pc, s.l);
      pc.transform(...s.m);
      pc.imageSmoothingEnabled = false;
      pc.drawImage(tints, s.at, 0, s.g.w, s.g.h, 0, 0, s.g.w, s.g.h);
      pc.restore();
    }
    const all = { w, h };
    const shadowed = patches.filter((s) => s.l.window.shadows);
    let walls = false;
    for (const s of shadowed) {
      const l = s.l;
      // only what's in the room, in front of the glass: the wall it's in would cover all of it
      const n = { x: Math.cos(l.aim), y: Math.sin(l.aim) };
      const inside = boxes.filter((b) => [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]].some(([x, y]) => (x - l.x) * n.x + (y - l.y) * n.y > 1));
      into(mc, s);
      walls = this.fillBoxShadows(mc, inside, l, { x: s.p.D.x * s.p.k, y: s.p.D.y * s.p.k }) || walls;
      mc.restore();
    }
    // and buildings' silhouettes
    walls = this.buildingsInto(mask, w, h, (ctx) => {
      let any = false;
      for (const s of shadowed) {
        const away = { x: s.p.D.x * s.p.k, y: s.p.D.y * s.p.k };
        into(ctx, s);
        // its slot's all that's used of it (into())
        const patchBox = { x0: f.ox + s.x * cell, y0: f.oy + s.y * cell, x1: f.ox + (s.x + s.w) * cell, y1: f.oy + (s.y + s.h) * cell };
        for (const t of things) {
          if (!t.blocks || t.owner === s.l.owner) continue;
          const most = Math.min(1, LIGHTING.longestShadow / Math.max(1, s.p.k * t.height));
          any = this.layShadow(ctx, t, { x: away.x * most, y: away.y * most }, cell, patchBox) || any;
        }
        ctx.restore();
      }
      return any;
    }) || walls;
    if (walls) this.cutShadows(pc, mask, all, 1, 0, 0, cell, null, LIGHTING.wallSoftness);
    if (shade > 0) {
      let any = false;
      const sprites = this.shadowsInto(mask, w, h);
      for (const s of shadowed) {
        into(sprites.ctx, s);
        // its slot's all that's used of it (into())
        const patchBox = { x0: f.ox + s.x * cell, y0: f.oy + s.y * cell, x1: f.ox + (s.x + s.w) * cell, y1: f.oy + (s.y + s.h) * cell };
        for (const t of things) {
          if (t.owner === s.l.owner || t.blocks) continue;
          const k = shadowLength(s.p.k, t.height);
          any = this.layShadow(sprites.ctx, t, { x: s.p.D.x * k, y: s.p.D.y * k }, cell, patchBox) || any;
        }
        const k = shadowLength(s.p.k, 0);
        any = this.layShots(sprites.ctx, f.shots, () => ({ x: s.p.D.x * k, y: s.p.D.y * k }), cell, patchBox) || any;
        sprites.ctx.restore();
      }
      // all of it: it's the sun straight through the glass, and Shadows % of it left the glass's panes
      // showing through a crate's or a throne's shadow. what lights a shadow is the room's other light
      if (any) this.cutShadows(pc, sprites.done(), all, 1, 0, 0, cell);
    }
    const sc = this.stripsCtx;
    for (const s of patches) {
      const toward = { x: -s.p.D.x, y: -s.p.D.y };
      const up = Math.sin(radians(s.p.elevation));
      const area = { x: s.sx, y: s.sy, w: s.w, h: s.h };
      things.forEach((t, i) => {
        if (t.owner === s.l.owner) return;
        const much = this.landsOn(f, t) ? LANDING.bounce * Math.min(1, LANDING.bounceUp / Math.max(1, t.height)) : 1; // lightlanding.js
        const n = this.nudged(t, toward, cell);
        this.sample(sc, patch.canvas, f.ox + (s.x - s.sx) * cell, f.oy + (s.y - s.sy) * cell, cell, t, i, n.x, n.y, much * this.facing(t, toward.x, toward.y, up), area);
      });
    }
    this.flushSamples();
    const lc = this.canvases.light.ctx;
    lc.setTransform(1, 0, 0, 1, 0, 0);
    lc.globalCompositeOperation = 'lighter';
    for (const s of patches) lc.drawImage(patch.canvas, s.sx, s.sy, s.w, s.h, s.x, s.y, s.w, s.h);
  },

  // Light > Indoors > Corners: how much less of the sky and of the light bouncing about gets into the
  // corners of a room and in round things, black see-through by how shut in each spot is, over the
  // frame in light px (or null for none). solid tiles and flat objects shut it in, and they themselves are
  // left as they are, so a wall's face isn't darkened. a standing thing's real foot has its own shade
  // (groundshade.js): its tiles left as they were showed as a pale box round it
  cornerShade(f, map) {
    const a = f.settings;
    const amount = a.lightCorners / 100;
    if (!(amount > 0)) return null;
    const { cell, view, cols, rows } = f;
    const solids = this.canvases.solids;
    const out = this.canvases.corners;
    for (const c of [solids, out]) {
      fitCanvas(c, cols, rows);
      c.ctx.setTransform(1, 0, 0, 1, 0, 0);
      c.ctx.globalCompositeOperation = 'source-over';
      c.ctx.globalAlpha = 1;
      c.ctx.filter = 'none';
      c.ctx.clearRect(0, 0, cols, rows);
    }
    const sc = solids.ctx;
    sc.setTransform(1 / cell, 0, 0, 1 / cell, -f.ox / cell, -f.oy / cell);
    sc.fillStyle = '#000';
    const firstCol = Math.max(map.left, Math.floor(view.left / TILE) - 2);
    const lastCol = Math.min(map.left + map.cols - 1, Math.floor(view.right / TILE) + 2);
    const firstRow = Math.max(map.top, Math.floor(view.top / TILE) - 2);
    const lastRow = Math.min(map.top + map.rows - 1, Math.floor(view.bottom / TILE) + 2);
    for (let row = firstRow; row <= lastRow; row++) {
      for (let col = firstCol; col <= lastCol; col++) if (map.get(col, row)?.solid) sc.fillRect(col * TILE, row * TILE, TILE, TILE);
    }
    for (const obj of map.objects) {
      const type = OBJECT_TYPES[obj.type];
      if (type?.solid && !type.standing && !type.lightMarker) sc.fillRect(obj.col * TILE, obj.row * TILE, type.width * TILE, type.height * TILE);
    }
    const oc = out.ctx;
    oc.filter = `blur(${Math.max(1, a.lightCornerReach / cell / 2)}px)`;
    oc.globalAlpha = Math.min(1, amount);
    oc.drawImage(solids.canvas, 0, 0, cols, rows, 0, 0, cols, rows);
    oc.filter = 'none';
    oc.globalAlpha = 1;
    oc.globalCompositeOperation = 'destination-out';
    oc.drawImage(solids.canvas, 0, 0, cols, rows, 0, 0, cols, rows);
    oc.globalCompositeOperation = 'source-over';
    return out.canvas;
  },

  // Light > Indoors > Bounce: light bouncing back off what it's lit. what's drawn times the light map so
  // far is what each spot gives back, in its own colour, so it's worked out small, spread out by
  // Bounce reach, darkened into corners and added on: a sunny patch of floor lights up the room round
  // it, and a red rug under a lamp glows red on what's near. things get it at their feet too.
  // shortcut: only what's on screen bounces, so a bright patch just off the edge lights nothing
  drawBounce(f, things, corners) {
    const a = f.settings;
    const amount = a.lightBounce / 100;
    if (!(amount > 0)) return;
    const { cell, cols, rows } = f;
    const step = LIGHTING.bounceStep;
    const bw = Math.ceil(cols / step);
    const bh = Math.ceil(rows / step);
    const { bounce, spread } = this.canvases;
    fitCanvas(bounce, bw, bh);
    fitCanvas(spread, cols, rows);
    const bc = bounce.ctx;
    bc.setTransform(1, 0, 0, 1, 0, 0);
    bc.globalAlpha = 1;
    bc.filter = 'none';
    bc.globalCompositeOperation = 'source-over';
    bc.fillStyle = '#000';
    bc.fillRect(0, 0, bw, bh);
    bc.imageSmoothingEnabled = true;
    bc.imageSmoothingQuality = 'high';
    // the world as it's drawn so far (the game's canvas, or a preview's), shrunk into bounce px. on a 2D
    // canvas first, so if this is on the graphics card only that little has to be sent over
    const { world } = this.canvases;
    fitCanvas(world, bw, bh);
    const wc = world.ctx;
    wc.setTransform(1, 0, 0, 1, 0, 0);
    wc.fillStyle = '#000';
    wc.fillRect(0, 0, bw, bh);
    wc.imageSmoothingEnabled = true;
    wc.imageSmoothingQuality = 'high';
    const scale = 1 / (cell * step);
    wc.setTransform(new DOMMatrix([scale, 0, 0, scale, -f.ox * scale, -f.oy * scale]).multiply(drawingContext.getTransform().inverse()));
    wc.drawImage(drawingContext.canvas, 0, 0);
    bc.drawImage(world.canvas, 0, 0, bw, bh, 0, 0, bw, bh);
    bc.globalCompositeOperation = 'multiply';
    bc.drawImage(this.canvases.light.canvas, 0, 0, cols, rows, 0, 0, cols / step, rows / step);
    bc.globalCompositeOperation = 'source-over';
    const sp = spread.ctx;
    sp.setTransform(1, 0, 0, 1, 0, 0);
    sp.globalCompositeOperation = 'copy';
    sp.globalAlpha = Math.min(1, amount);
    sp.imageSmoothingEnabled = true;
    sp.filter = `blur(${Math.max(1, a.lightBounceReach / cell / 2)}px)`;
    sp.drawImage(bounce.canvas, 0, 0, bw, bh, 0, 0, bw * step, bh * step);
    sp.filter = 'none';
    sp.globalAlpha = 1;
    sp.globalCompositeOperation = 'source-over';
    if (corners) sp.drawImage(corners, 0, 0, cols, rows, 0, 0, cols, rows);
    const lc = this.canvases.light.ctx;
    lc.setTransform(1, 0, 0, 1, 0, 0);
    lc.globalCompositeOperation = 'lighter';
    lc.drawImage(spread.canvas, 0, 0, cols, rows, 0, 0, cols, rows);
    const sc = this.stripsCtx;
    things.forEach((t, i) => this.sample(sc, spread.canvas, f.ox, f.oy, cell, t, i, 0, 0, 1));
    this.flushSamples();
  },

  // beams in the air (shaft) and the dust in them (dust), for spotlights and the sun through windows:
  // the light's gobo slid from where it leaves to the floor, a slice every light px, each dimmer the
  // further down it is (shaftFade()), kept as the brightest at each spot so overlapping slices don't
  // add up to white, then added to the glow, which things in front hide.
  // a 2D canvas blends 'lighten' on the GPU by copying the whole canvas first, every slice, which cost
  // indoor maps half their frame rate. so the slices go to ShaftGL, whose GPU blend takes the brighter
  // with no copying, or are worked out in js (shaftSlice()) without WebGL. gc is the canvas they go on
  drawShafts(f, lights, world, things, gc) {
    const lit = lights.filter((l) => (l.kind?.shaft > 0 || l.kind?.dust > 0) && (l.pool || windowPatch(l)));
    if (lit.length === 0) return;
    const { cell, cols, rows } = f;
    const levels = 16;
    // in js every 3rd slice of a spotlight's is enough, as they're wide, and they're most of what a
    // city's light costs. a window's narrow bars would come out in steps
    const gpu = ShaftGL.start();
    // each beam's { g, room, box (light px it can reach), slices ({ m, tint, s }), blocks (shaftBlocks()) }
    const beams = [];
    for (const l of lit) {
      const p = l.pool ? null : windowPatch(l);
      const g = lightGobo(l);
      const colour = l.pool ? l.rgb : l.sun;
      const at = (t) => goboAt(l, g, p, t);
      const blocks = shaftBlocks(l, g, at, things, f.boxes);
      if (l.kind.shaft > 0) {
        // each level's colour, as a canvas would round it, 0 to 255
        const tints = Array.from({ length: levels }, (_, q) => colour.map((v) => Math.max(0, Math.min(255, Math.round(v * l.kind.shaft * ((q + 1) / levels) * 255)))));
        // as many slices as light px the furthest corner goes
        const corners = (m) => [[0, 0], [g.w, 0], [0, g.h], [g.w, g.h]].map(([i, j]) => [m[0] * i + m[2] * j + m[4], m[1] * i + m[3] * j + m[5]]);
        const from = corners(at(0));
        const to = corners(at(1));
        const far = Math.max(...from.map(([x, y], k) => Math.hypot(to[k][0] - x, to[k][1] - y)));
        const count = Math.max(4, Math.min(LIGHTING.shaftSlices, Math.ceil(far / (cell * (gpu || !l.pool ? 1 : 3)))));
        // the slices move in straight lines, so all of them are inside the box round the first and last
        const xs = [...from, ...to].map(([x]) => (x - f.ox) / cell);
        const ys = [...from, ...to].map(([, y]) => (y - f.oy) / cell);
        const box = { x0: Math.max(0, Math.floor(Math.min(...xs))), y0: Math.max(0, Math.floor(Math.min(...ys))), x1: Math.min(cols, Math.ceil(Math.max(...xs)) + 1), y1: Math.min(rows, Math.ceil(Math.max(...ys)) + 1) };
        if (box.x1 > box.x0 && box.y1 > box.y0) {
          const slices = [];
          for (let k = 0; k <= count; k++) {
            const t = k / count;
            const level = Math.round(shaftFade(t, l.pool ? 0 : undefined) * levels) - 1;
            if (level >= 0) slices.push({ m: at(t), tint: tints[Math.min(levels - 1, level)], s: t });
          }
          beams.push({ g, room: this.roomOf(l), box, slices, blocks });
        }
      }
      if (l.kind.dust > 0) {
        this.drawDust(gc, l, g, at, colour, world, cell, blocks);
        GlowMarks.mark('glow', -1e9, -1e9, 2e9, 2e9);
      }
    }
    if (beams.length === 0) return;
    const box = {
      x0: Math.min(...beams.map((b) => b.box.x0)),
      y0: Math.min(...beams.map((b) => b.box.y0)),
      x1: Math.max(...beams.map((b) => b.box.x1)),
      y1: Math.max(...beams.map((b) => b.box.y1)),
    };
    const canvas = ShaftGL.draw(beams, f) ?? this.shaftsInJs(beams, f, box);
    // it's drawn on more than once a frame (beamsAway()), so it's sent to the graphics card each time (glcanvas.js)
    canvas.stamp = (canvas.stamp ?? 0) + 1;
    gc.setTransform(1, 0, 0, 1, 0, 0);
    gc.globalCompositeOperation = 'lighter';
    gc.drawImage(canvas, box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0, box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0);
    GlowMarks.mark('glow', f.ox + (box.x0 - 1) * cell, f.oy + (box.y0 - 1) * cell, (box.x1 - box.x0 + 2) * cell, (box.y1 - box.y0 + 2) * cell);
  },

  // spotlights' beams that point away from you, on a canvas for each place their lamps stand, back to front, as
  // f.beams: [{ y, canvas }]. hidden by everything on the screen like the others, they showed only in the gaps
  // between rows of seats they pass over the top of, as if they ran along the floor under them
  beamsAway(f, lights, world, things) {
    const stands = [...new Set(lights.filter((l) => l.kind?.shaft > 0 || l.kind?.dust > 0).map((l) => l.y))].sort((a, b) => a - b);
    f.beams = stands.map((y, i) => {
      const sheet = (this.canvases[`beams${i}`] ??= this.sheet());
      fitCanvas(sheet, f.cols, f.rows);
      sheet.ctx.setTransform(1, 0, 0, 1, 0, 0);
      sheet.ctx.clearRect(0, 0, f.cols, f.rows);
      this.drawShafts(f, lights.filter((l) => l.y === y), world, things, sheet.ctx);
      return { y, canvas: sheet.canvas };
    });
  },

  // drawShafts()'s beams worked out in js instead, onto a canvas it gives back (the shaft canvas, over
  // frame f, black where there's none). box is the part they cover
  shaftsInJs(beams, f, box) {
    const { cols, rows } = f;
    // the light px (r, g, b, a). kept from frame to frame, with only last frame's part put back to black
    let s = this.shaftPixels;
    if (s?.image.width !== cols || s?.image.height !== rows) {
      s = this.shaftPixels = { image: new ImageData(cols, rows), box: null, mask: new Uint8Array(cols * rows) };
      for (let i = 3; i < s.image.data.length; i += 4) s.image.data[i] = 255;
    } else if (s.box) {
      const d = s.image.data;
      for (let y = s.box.y0; y < s.box.y1; y++) {
        for (let i = (y * cols + s.box.x0) * 4, end = (y * cols + s.box.x1) * 4; i < end; i += 4) d[i] = d[i + 1] = d[i + 2] = 0;
      }
    }
    s.box = box;
    for (const beam of beams) {
      const mask = this.shaftMask(s, beam.room, f, beam.box);
      for (const { m, tint, s: along } of beam.slices) shaftSlice(s.image, mask, m, beam.g, tint, f, beam.box, beam.blocks, along);
    }
    const shaft = this.canvases.shaft;
    fitCanvas(shaft, cols, rows);
    shaft.ctx.putImageData(s.image, 0, 0, box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0);
    return shaft.canvas;
  },

  // which light px in box a beam can light: 1 inside its light's room (roomOf(), the clip
  // clipToRoom() gives the others), or null when it isn't kept to one (room null). s.mask is reused
  shaftMask(s, room, f, box) {
    if (!room) return null;
    const { mask } = s;
    const { cols } = f;
    for (let y = box.y0; y < box.y1; y++) mask.fill(0, y * cols + box.x0, y * cols + box.x1);
    for (const r of room) {
      // rooms are whole tiles, so their edges land on light px
      const x0 = Math.max(box.x0, Math.round((r.x - f.ox) / f.cell));
      const x1 = Math.min(box.x1, Math.round((r.x + r.w - f.ox) / f.cell));
      const y0 = Math.max(box.y0, Math.round((r.y - f.oy) / f.cell));
      const y1 = Math.min(box.y1, Math.round((r.y + r.h - f.oy) / f.cell));
      for (let y = y0; y < y1; y++) mask.fill(1, y * cols + x0, y * cols + x1);
    }
    return mask;
  },

  // specks of dust drifting slowly about in a beam, a light px each, seen only when one turns and
  // catches the light. each drifts on its own through the beam (at(s) is where its slice s is) and
  // fades out near the beam's edges, so one going out one side and back in the other doesn't show
  drawDust(gc, l, g, at, colour, world, cell, blocks) {
    const seed = lightHash(Math.round(l.x) * 0.13 + Math.round(l.y) * 0.07, 3) * 100;
    const t = this.time;
    const wrap = (v) => v - Math.floor(v);
    gc.save();
    world(gc);
    this.clipToRoom(gc, l);
    gc.globalCompositeOperation = 'lighter';
    for (let i = 0; i < l.kind.dust; i++) {
      const drift = (axis, speed) => wrap(lightHash(i, seed + axis) + (lightNoise(t * speed + i * 7.3, seed + axis + 40) - 0.5) * 0.6);
      const u = drift(1, 0.07);
      const v = drift(2, 0.09);
      const s = drift(3, 0.05);
      const edge = Math.min(1, 6 * Math.min(u, 1 - u, v, 1 - v, s, 1 - s));
      const glint = Math.max(0, lightNoise(t * 0.8 + i * 3.1, seed + 60) - 0.45) / 0.55;
      const bright = edge * glint * LIGHTING.dustBright;
      if (bright < 0.03 || !g.solid(u, v) || (blocks && s > blocks.at(u * g.w, v * g.h))) continue;
      const m = at(s);
      const x = m[0] * u * g.w + m[2] * v * g.h + m[4];
      const y = m[1] * u * g.w + m[3] * v * g.h + m[5];
      gc.fillStyle = rgbText(colour.map((c) => c * bright));
      gc.fillRect(Math.floor(x / cell) * cell, Math.floor(y / cell) * cell, cell, cell);
    }
    gc.restore();
  },

  // what window l's glass shows outside (view 'outside'), painted onto ctx (the glowing paint, light px
  // over the frame) where its glass is up the wall: its world's sky at this hour and the ground it sees
  // (paintView() in worlds.js), lightning flashing in it, cut to the glass's shape (its gobo, so frames
  // and arches show). a window in a side wall, seen from above, keeps its glow picture
  drawWindowView(ctx, l, f, k = 1) {
    if (!l.window || l.kind.view !== 'outside' || Math.abs(Math.sin(l.angle)) > 0.5) return;
    // (drawPaint() does it if there's f.paint, straight onto the game: k 0)
    if (f.paint && k) return;
    const cell = f.paint ? Math.min(f.cell, LIGHTING.cell) : f.cell;
    const w = Math.max(1, Math.round(l.length / cell));
    const h = Math.max(1, Math.round((l.z - l.window.sill) / cell));
    const o = this.outside;
    const { world, hour } = this.frameWorld;
    // each window's view is kept and painted again only LIGHTING.viewsEvery a second (the sky's slow
    // and the stars twinkle slowly), or straight away when it's changed or lightning flashes
    const views = (this.views ??= new Map());
    if (views.size > 64) views.clear();
    const where = `${Math.round(l.x)},${Math.round(l.y)},${w},${h}`;
    const flash = Math.max(...this.flashRgb);
    const now = [world, Math.round(hour * 20), l.kind.horizon, l.kind.ground, lightGobo(l).canvas, flash > 0 ? this.time : Math.floor(this.time * LIGHTING.viewsEvery)];
    let v = views.get(where);
    if (!v) views.set(where, (v = { ...lightCanvas(), was: [] }));
    if (now.some((k, i) => k !== v.was[i])) {
      v.was = now;
      v.canvas.stamp = (v.canvas.stamp ?? 0) + 1;
      fitCanvas(v, w, h);
      const c = v.ctx;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'source-over';
      paintView(c, w, h, world, hour, {
        horizon: l.kind.horizon,
        ground: l.kind.ground || world.ground,
        light: o.sky.map((sky, i) => sky + (o.sun?.[i] ?? 0)),
        seed: lightHash(Math.round(l.x) * 0.7 + Math.round(l.y) * 0.3, 11) * 100,
        t: this.time,
      });
      if (flash > 0) {
        c.globalCompositeOperation = 'lighter';
        c.fillStyle = rgbText(this.flashRgb.map((k) => k * 0.8));
        c.fillRect(0, 0, w, h);
      }
      const g = lightGobo(l);
      c.globalCompositeOperation = 'destination-in';
      c.imageSmoothingEnabled = false;
      c.drawImage(g.canvas, 0, 0, g.w, g.h, 0, 0, w, h);
      c.globalCompositeOperation = 'source-over';
    }
    // the glass's left end (or right, for one lying the other way) and top, on the light grid
    const x = Math.round((l.x - Math.abs(Math.cos(l.angle)) * l.length / 2) / cell) * cell;
    const y = Math.round((l.y - l.z) / cell) * cell;
    // (k: ctx has k of its pixels across a light pixel, the sharp copies in drawThings())
    ctx.save();
    if (k) ctx.setTransform(k / f.cell, 0, 0, k / f.cell, (-f.ox * k) / f.cell, (-f.oy * k) / f.cell);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(v.canvas, 0, 0, w, h, x, y, w * cell, h * cell);
    ctx.restore();
  },
});
