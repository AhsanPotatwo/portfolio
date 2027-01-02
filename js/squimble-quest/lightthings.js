// standing things in the light (steps 2 and 6 of lighting.js): who's about (things()), their
// silhouettes, the light sampled at their feet, and each one's own light, rim light, glow and halos
// drawn over them (drawThings()). loose() and cutOut() keep arrows, swings and drops out of the glow

// how many px thing t's light at its feet is averaged into (drawThings()), and how far in from its sides it's read: a
// building's from inside its base's (LIGHTING.frontInset)
function feetAcross(t) {
  return t.shadow === 'box' ? Math.max(2, Math.min(64, Math.round(t.cols / 6))) : 2;
}

function feetInset(t) {
  return t.shadow === 'box' ? Math.min(LIGHTING.frontInset, Math.floor(t.cols / 4)) : 0;
}

// the frames of a shadeImage (objects.js): which way the light is, degrees round from the right, clockwise (90 is towards
// you). left, front left, front, front right, right, and behind
const SHADE_FROM = [180, 135, 90, 45, 0, 259];

// art px up between the cuts of a roofImage (objects.js)
const ROOF_EVERY = 3;

// the frames light from angle (degrees) falls between, and how much of each: [[frame, share], ...]
function shadeFrames(angle) {
  const turn = (a) => ((a % 360) + 360) % 360;
  const near = SHADE_FROM.map((a, i) => [i, turn(angle - a)]).sort((p, q) => p[1] - q[1]);
  const [i, past] = near[0];
  const [j, short] = near[near.length - 1];
  const share = past / (past + 360 - short);
  return share < 0.02 ? [[i, 1]] : share > 0.98 ? [[j, 1]] : [[i, 1 - share], [j, share]];
}

// how far off the light grid (cell) character c's picture is, world px, in steps of step
function offGrid(c, cell, step) {
  const corner = c.pictureCorner();
  const off = (v) => Math.floor((((v % cell) + cell) % cell) / step) * step;
  return corner ? { x: off(corner.x), y: off(corner.y) } : { x: 0, y: 0 };
}

Object.assign(Lighting, {
  // what sketch.js draws in among the things that isn't one: arrows, swings and shots being drawn,
  // drops and remains. no silhouettes, so drawThings() cuts them out of the glow and glowing paint
  // itself (cutOut()), or a lit door painted over an arrow stuck in it. each { y (sorted by, like
  // sketch.js), box (world px round all it draws), draw() }, on frame f's light map
  loose(f) {
    const list = [];
    const add = (y, x, top, w, h, draw) => {
      if (x > f.ox + f.cols * f.cell || x + w < f.ox || top > f.oy + f.rows * f.cell || top + h < f.oy) return;
      list.push({ y, box: { x, y: top, w, h }, draw });
    };
    const len = ARROW.length + 2;
    for (const a of arrows) add(a.y, a.x - len, a.y - a.height - len, len * 2, a.height + len * 2, () => a.draw());
    for (const c of [player, ...enemies]) {
      const swing = c.swinging();
      const bow = c.bowHeld();
      if (c.dead || (!swing && !bow)) continue;
      // the shot's line goes out to its reach, a bit past at full power, and sinking lowers it a body
      const r = Math.max(swing?.weapon.reach ?? 0, bow ? bow.weapon.reach * 2 : 0) + 8;
      // EXPERIMENT(attack-poses): take out bowBehind()
      // the far side of a swing's behind its body, the near side in front of who's in it (swings.js). a bow
      // aimed up the screen's behind it too
      if (swing || c.bowBehind()) add(c.y + c.h / 2 - 1, c.x - r, c.y - r, r * 2, r * 2 + c.h, () => c.drawBehind());
      add(c.y + c.h / 2 + (swing ? swingDepth(swing) : 0), c.x - r, c.y - r, r * 2, r * 2 + c.h, () => c.drawHeld());
    }
    for (const d of f.map.drops ?? []) {
      const at = Drops.where(d);
      const size = dropSize(d.item); // inventory.js
      const r = size + 8;
      add(at.y, at.x - r, at.y - at.height - size - r, r * 2, at.height + size + r * 2, () => Drops.draw(d));
    }
    for (const rm of Remains.list) {
      const size = artDrawnSize(rm.art);
      if (size) add(rm.bottom, rm.x - size.w, rm.bottom - size.h - 2, size.w * 2, size.h + 4, () => Remains.draw(rm));
    }
    return list.sort((p, q) => p.y - q.y);
  },

  // loose things (loose()) out of the glow and glowing paint canvases (ctxs, drawThings()), drawn by
  // their own code into a scratch canvas a world px a pixel (normally) and taken out where they are
  cutOut(items, f, ctxs) {
    const s = f.sharp / f.cell;
    const left = Math.max(0, Math.floor((Math.min(...items.map((i) => i.box.x)) - f.ox) * s));
    const top = Math.max(0, Math.floor((Math.min(...items.map((i) => i.box.y)) - f.oy) * s));
    const right = Math.min(f.cols * f.sharp, Math.ceil((Math.max(...items.map((i) => i.box.x + i.box.w)) - f.ox) * s));
    const bottom = Math.min(f.rows * f.sharp, Math.ceil((Math.max(...items.map((i) => i.box.y + i.box.h)) - f.oy) * s));
    const w = right - left;
    const h = bottom - top;
    if (w <= 0 || h <= 0) return;
    if (!this.cuts || this.cuts.width < w || this.cuts.height < h) {
      const was = this.cuts;
      this.cuts = lightGraphics(Math.max(w, was?.width ?? 0), Math.max(h, was?.height ?? 0));
      was?.remove();
    }
    const ctx = this.cuts.drawingContext;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    drawingInto(this.cuts, () => {
      ctx.save();
      ctx.setTransform(s, 0, 0, s, -f.ox * s - left, -f.oy * s - top);
      for (const i of items) {
        push();
        i.draw();
        pop();
      }
      ctx.restore();
    });
    // it's drawn on more than once a frame
    if (this.onGpu) GLCanvas.changed(this.cuts.canvas);
    for (const c of ctxs) {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'destination-out';
      c.drawImage(this.cuts.canvas, 0, 0, w, h, left, top, w, h);
      c.globalCompositeOperation = 'source-over';
    }
  },

  // the standing things the light map treats one by one (step 6), front to back like sketch.js sorts
  // them. each { owner, foot: { x, y }, height (standing, px), width (its picture's, px), depth (its base
  // seen from above, px), top (px of its picture that aren't height: its base's), squash (its height
  // over its picture's: a building's, whose roof is drawn above its front), blocks (a building, whose
  // silhouette's shadow blocks all the light), thick (front to back, px:
  // layShadow()), box (world px, on the light grid), cols, rows, shadow ('sprite', 'box', 'none', 'foot': build(), or 'plant': lit, but casts none),
  // roofAt (where its front's sides stop and roof starts), gable (px its front rises above that in
  // the middle), held (true for the weapon in someone's hands, only about for its shadow), drawBody(), drawGlow(), flicker }. characters are who's about,
  // and an object's flicker is its first light's, from the frame's lights
  things(map, area, cell, characters, lights) {
    const list = [];
    const levels = glowLevels(lights); // lightkinds.js
    const snap = (v) => Math.floor(v / cell) * cell;
    const away = (footX, footY, w, h, below) => snap(footX - w / 2) > area.right || snap(footX + w / 2) + cell < area.left || snap(footY - h) > area.bottom || snap(footY + below) + cell < area.top;
    const add = (owner, footX, footY, w, h, below, extra) => {
      if (away(footX, footY, w, h, below)) return;
      const left = snap(footX - w / 2);
      const top = snap(footY - h);
      const box = { x: left, y: top, w: snap(footX + w / 2) + cell - left, h: snap(footY + below) + cell - top };
      list.push({ owner, foot: { x: footX, y: footY }, box, cols: box.w / cell, rows: box.h / cell, shift: { x: 0, y: 0 }, ...extra });
      if (extra.front) Object.assign(extra.front, { x0: box.x, x1: box.x + box.w });
    };
    // characters move a px at a time, so their pictures can sit off the light grid. shift (world px, in
    // steps of the sharp light map's pixels, step 6) is how far, so drawSilhouettes() draws them on the
    // grid and drawThings() puts their light back where they are
    const step = cell / this.sharpness(cell);
    for (const c of characters) {
      // townsfolk a long way off the screen (townsfolk.js)
      if (c.folk && !Townsfolk.seen(c)) continue;
      // or down a pit (pits.js)
      if (c.air < 0) continue;
      const size = characterDrawnSize(c.settings); // character.js
      const w = Math.max(LIGHTING.characterBox.w, (size?.w ?? 0) + 24) + (c.flung ? TILE : 0);
      const h = Math.max(LIGHTING.characterBox.h, (size?.h ?? 0) + 24) + c.air;
      const shift = offGrid(c, cell, step);
      add(c, c.x, c.y + c.h / 2, w, h, 6, { height: size?.h ?? c.h, width: size?.w ?? c.w, top: 0, thick: LIGHTING.thickness, shadow: 'sprite', drawBody: () => c.drawBody(), drawGlow: null, flicker: 1, shift, fall: c.fall, ...lyingShape(c, size) }); // lightshadows.js
      // and what's in its hands, only for its shadow: standing up from its feet like its body, so the two
      // make the one shape
      const reach = c.weaponReach();
      if (reach > 0) add(c, c.x, c.y + c.h / 2, reach * 2, reach + c.h / 2, 6, { held: true, height: size?.h ?? c.h, width: size?.w ?? c.w, top: 0, thick: LIGHTING.thickness, shadow: 'sprite', drawBody: () => c.drawWeapon(), drawGlow: null, flicker: 1, shift });
    }
    const huge = { left: -Infinity, right: Infinity, top: -Infinity, bottom: Infinity };
    const standing = map.standingObjects();
    const middles = rowMiddles(standing);
    for (const obj of standing) {
      const type = OBJECT_TYPES[obj.type];
      const size = artDrawnSize(getArt(type.image, 'object', type.name));
      const w = Math.max(type.width * TILE, size?.w ?? 0, WordRings.wide(type)) + 4; // wordring.js
      const h = Math.max(type.height * TILE, size?.h ?? 0) + 4;
      const x = (obj.col + type.width / 2) * TILE;
      const y = (obj.row + type.height) * TILE;
      // most of a big map isn't near, so don't work the rest out for it
      if (away(x, y, w, h, 2)) continue;
      const shadow = objectShadow(type);
      const depth = shadow === 'sprite' ? Math.max(0, Math.min(type.shadowDepth ?? 0, (size?.h ?? TILE) - 2)) : 0;
      // a building's roof is drawn as deep as its tiles above its front, so it stands that much less
      // than its picture: its shadow's the whole picture, squashed to that (layShadow())
      const roof = shadow === 'box' && size ? Math.max(0, Math.min(type.height * TILE, size.h - 2)) : 0;
      const glowArt = type.glowImage ? getArt(type.glowImage, 'object', type.name) : null;
      // its front, standing across the floor at its feet like a wall's face, for shadows to climb
      // (frontsLit()): a building's front wall, or all of anything else's picture. one on a wall is
      // part of the wall's face. a gable's point counts, or the light on it stopped dead at the eaves
      // whenever a shadow was climbing the wall under it
      const tall = shadow === 'box' ? objectHeight(type) + (type.gable ?? 0) : size?.h ?? 0;
      const front = shadow !== 'none' && tall > 0 && !map.standsOnWall(obj) ? { face: y - tall, y1: y } : null;
      add(obj, x, y, w, h, 2, {
        map,
        front,
        height: (size?.h ?? type.height * TILE) - roof,
        width: size?.w ?? type.width * TILE,
        deep: roof,
        depth,
        round: (type.round || type.peak) && depth > 0,
        // how much of its picture isn't height. a flat top is drawn a whole base further up than it stands, a
        // peak only half, as it's over the middle of its base, and a third for its far side, which you see over its top
        top: type.peak ? (depth * 5) / 6 : depth,
        squash: roof ? (size.h - roof) / size.h : 1,
        blocks: shadow === 'box' && Boolean(size),
        thick: depth || LIGHTING.thickness,
        // a tree's own shape, cut across every so far up (laySlices())
        slices: shadow === 'sprite' && type.shadowImage ? getArt(type.shadowImage, 'shadow', type.name) : null,
        shades: type.shadeImage ? getArt(type.shadeImage, 'shade', type.name) : null,
        roofs: type.roofImage ? getArt(type.roofImage, 'roof', type.name) : null,
        shadow: shadow === 'none' ? 'none' : shadow === 'sprite' ? 'sprite' : 'box',
        roofAt: shadow === 'sprite' || shadow === 'none' ? null : y - objectHeight(type),
        gable: type.gable ?? 0,
        lightFade: type.lightFade,
        drawBody: () => map.drawObject(obj, huge),
        // its fire is the map's (Fires.loose() in drawThings())
        glowArt,
        drawGlow: glowArt ? () => {
          const art = type.tree ? Plants.swayed(obj, glowArt, map) : glowArt; // plants.js
          if (type.ringImage) WordRings.draw(type, 'far', x, y); // wordring.js
          drawArt(art, onArtGrid(x), onArtGrid(y), { time: millis() / 1000, frame: objectFrame(obj, art, map) });
          if (type.ringImage) WordRings.draw(type, 'near', x, y);
        } : null,
        flicker: (levels.get(obj) ?? 1) * (type.glowNight ? this.outside.dark : 1),
        rowMiddle: middles.get(obj),
        // open round you while you're behind it, so what's in there keeps its own light
        opening: type.tree && map === worldMap && !Editor.active ? Plants.treeOpening(obj, map, player) : null,
      });
    }
    // plants take the light of whatever's behind them, which is the ground, or near enough. against a building
    // that's its wall, so a bush by the door was lit in two halves. those get their own, from their feet, and cast nothing.
    // so do shrubs, or the light on the legs of whoever's behind one showed on it
    // (lightplants.js does all of that better, where it can)
    const alone = map === worldMap && !this.plantsLit(map);
    const walls = alone ? list.filter((t) => t.blocks) : [];
    const shrubs = alone && Graphics.now.people;
    for (const bed of walls.length || shrubs ? Plants.shown : []) {
      const { x, y, w, h } = Plants.reach(bed); // plants.js
      if (!(shrubs && bed.plant.grows === 'shrub') && !walls.some((t) => t.foot.y < y && t.foot.y > y - h && Math.abs(t.foot.x - x) < (t.width + w) / 2)) continue;
      add(bed, x, y, w, h, 8, { height: h, width: w, top: 0, thick: LIGHTING.thickness, shadow: 'plant', drawBody: () => Plants.drawBed(bed), drawGlow: null, flicker: 1 });
    }
    // the same order sketch.js draws them in
    list.sort((p, q) => p.foot.y - q.foot.y);
    return list;
  },

  // which things' silhouettes (step 2) are wanted this frame, as t.body: everything on the light map,
  // and a standing thing off it only if its shadow could reach it (from the sun, a light with shadows
  // near it, or a window). most off it are a long way round, and none of them would show
  markBodies(f, things, own, lights, sky, flash, reachSky, inWorld) {
    const map = { x0: f.ox, y0: f.oy, x1: f.ox + f.cols * f.cell, y1: f.oy + f.rows * f.cell };
    const shade = f.settings.lightShadows > 0;
    const sunUp = shade && (sky.sun || (flash > 0 && reachSky > 0));
    const angle = sky.sun ? sky.angle : radians(inWorld.sunFrom);
    const per = shadowLength(1 / Math.tan(radians(sky.sun ? sky.elevation : 70)), 0, sunLongest(sky.low)); // lightshadows.js
    const away = { x: -Math.cos(angle), y: -Math.sin(angle) };
    const windows = shade && lights.some((l) => l.window);
    const hills = Cliffs.on(f.map);
    const shadowed = shade ? own.filter((l) => l.shadows) : [];
    for (const t of things) {
      t.body = t.seen;
      if (t.body || (t.shadow !== 'sprite' && !t.blocks)) continue;
      if (windows) {
        t.body = true;
        continue;
      }
      const reach = Math.min(LIGHTING.longestShadow, per * t.height);
      // its base, swept along its shadow, and room all round for softening, and for the tilt up and down
      // the screen its sides can have
      const room = 12 * f.cell;
      const tilt = t.box.w / 2 + (t.depth ?? 0) + room;
      // off a hill it can come down on the ground below too, further on (Cliffs.sunShade())
      const high = hills ? Cliffs.level(f.map, t.foot.x, t.foot.y - 1) : 0;
      const over = away.x * per * high;
      const down = (away.y * per + 1) * high;
      const x0 = t.box.x + Math.min(0, away.x * reach) + Math.min(0, over) - room;
      const x1 = t.box.x + t.box.w + Math.max(0, away.x * reach) + Math.max(0, over) + room;
      const y0 = (t.blocks ? t.box.y : t.foot.y) + Math.min(0, away.y * reach) + Math.min(0, down) - tilt;
      const y1 = t.foot.y + Math.max(0, away.y * reach) + Math.max(0, down) + tilt;
      t.body = (sunUp && x1 > map.x0 && x0 < map.x1 && y1 > map.y0 && y0 < map.y1) ||
        shadowed.some((l) => Math.hypot(t.foot.x - l.x, t.foot.y - l.y) < l.radius + l.length / 2 + t.box.w / 2);
    }
  },

  // step 2: every thing drawn small into the atlas by its own code, a box each, packed in rows. then a
  // copy shrunk a little (core: each pixel's coverage to the power of 8, so only the ones the thing
  // covers all of are left) that its light goes on, so light never spills onto the ground round it
  drawSilhouettes(things, cell) {
    if (this.onGpu) return this.stampSilhouettes(things, cell);
    // 2 px apart and in from the edge, so what's worked out round each one a px out (its glow's
    // bloom, drawThings()) never runs into the next
    // tallest first, so each row is things about as tall. packed in the order they're drawn, a tall
    // building near the end found the atlas full and went unlit, its glow off, things behind it
    // showing through (the arcade in light-city)
    const W = this.atlas.width;
    const byHeight = [...things].sort((p, q) => q.rows - p.rows);
    const pack = (H) => {
      let x = 1;
      let y = 1;
      let rowH = 0;
      for (const t of byHeight) {
        if (x + t.cols + 1 > W) {
          x = 1;
          y += rowH + 2;
          rowH = 0;
        }
        // out of room (hundreds of things on screen): no silhouette, though it counts towards the
        // height wanted
        t.slot = y + t.rows + 1 > H || t.cols + 2 > W ? null : { x, y };
        x += t.cols + 2;
        rowH = Math.max(rowH, t.rows);
      }
      return y + rowH + 2;
    };
    let used = pack(this.atlas.height);
    // still too many: a taller atlas, up to LIGHTING.atlasMost
    if (used > this.atlas.height && this.atlas.height < LIGHTING.atlasMost) {
      const h = Math.min(LIGHTING.atlasMost, Math.ceil(used / 256) * 256);
      for (const g of [this.atlas, this.glowAtlas]) g.remove();
      this.atlas = lightGraphics(W, h);
      this.glowAtlas = lightGraphics(W, h);
      used = pack(h);
    }
    const H = this.atlas.height;
    // how far down the atlas is used
    this.atlasRows = Math.min(H, used);
    for (const g of [this.atlas, this.glowAtlas]) {
      const ctx = g.drawingContext;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, W, H);
    }
    this.atlasFrame = (this.atlasFrame ?? 0) + 1;
    const bodies = things.filter((t) => t.slot && t.body);
    for (const t of bodies) if ((t.stamp = this.stampArt(t))) this.stampBody(this.atlas.drawingContext, t, t.stamp, cell);
    this.drawSlots(this.atlas, bodies.filter((t) => !t.stamp), 'drawBody', cell);
    this.drawSlots(this.glowAtlas, things.filter((t) => t.slot && t.seen && t.drawGlow), 'drawGlow', cell);
    this.bodies = this.atlas.canvas;
    this.paints = this.glowAtlas.canvas;
    fitCanvas(this.canvases.core, W, H);
    this.shrinkSilhouettes();
  },

  // the silhouettes shrunk a little (core), onto its canvas
  shrinkSilhouettes() {
    const W = this.atlas.width;
    const cc = this.canvases.core.ctx;
    if (this.onGpu) {
      cc.clearRect(0, 0, W, this.atlasRows);
      cc.drawCore(this.bodies, W, this.atlasRows);
      return;
    }
    cc.setTransform(1, 0, 0, 1, 0, 0);
    cc.globalAlpha = 1;
    // these change the whole canvas, not just where they draw, so they're kept to the rows in use
    cc.save();
    cc.beginPath();
    cc.rect(0, 0, W, this.atlasRows);
    cc.clip();
    cc.globalCompositeOperation = 'copy';
    cc.drawImage(this.atlas.canvas, 0, 0, W, this.atlasRows, 0, 0, W, this.atlasRows);
    cc.globalCompositeOperation = 'destination-in';
    // the atlas seven more times, not core onto itself three: a canvas drawn onto itself is copied whole
    // first, which was up to a millisecond a frame. without people in it, it's all pictures on their own px, which
    // have no soft edges to take off, and this is 40 ms of it off the graphics card
    for (let i = 0; i < 7 && Graphics.now.people; i++) cc.drawImage(this.atlas.canvas, 0, 0, W, this.atlasRows, 0, 0, W, this.atlasRows);
    cc.restore();
  },

  // drawSilhouettes() on the graphics card: pictures stay on it, so most things are stamped from there.
  // only what's drawn by its own code (characters, a chest that's open) goes through the 2D atlases,
  // which have just those in them, in the same slots, as sending them over is what costs
  stampSilhouettes(things, cell) {
    const W = this.atlas.width;
    const byHeight = [...things].sort((p, q) => q.rows - p.rows);
    const groups = [[], [], []];
    for (const t of byHeight) {
      t.stamp = t.body ? this.stampArt(t) : null;
      t.glowStamp = t.seen && t.drawGlow && this.stamps(t.glowArt) && !OBJECT_TYPES[t.owner.type]?.ringImage ? t.glowArt : null;
      t.byHand = Boolean(t.body && !t.stamp);
      t.glowByHand = Boolean(t.seen && t.drawGlow && !t.glowStamp);
      groups[t.byHand || t.glowByHand ? 0 : t.body ? 1 : 2].push(t);
    }
    // 2 px apart, as in drawSilhouettes(). what's got no silhouette to draw has an empty slot at the end
    let y = 1;
    const ends = groups.map((group) => {
      let x = 1;
      let rowH = 0;
      for (const t of group) {
        if (x + t.cols + 1 > W) {
          x = 1;
          y += rowH + 2;
          rowH = 0;
        }
        t.slot = y + t.rows + 1 > LIGHTING.atlasMost || t.cols + 2 > W ? null : { x, y };
        x += t.cols + 2;
        rowH = Math.max(rowH, t.rows);
      }
      if (rowH) y += rowH + 2;
      return Math.min(LIGHTING.atlasMost, y);
    });
    this.atlasRows = ends[1];
    const { body, paint, core } = this.canvases;
    for (const c of [body, paint, core]) {
      fitCanvas(c, W, Math.ceil(ends[2] / 64) * 64);
      c.ctx.clearRect(0, 0, W, c.canvas.height);
      c.ctx.imageSmoothingEnabled = this.atlas.drawingContext.imageSmoothingEnabled;
    }
    for (const [name, sheet, picked, draw] of [['atlas', body, 'byHand', 'drawBody'], ['glowAtlas', paint, 'glowByHand', 'drawGlow']]) {
      const own = groups[0].filter((t) => t[picked] && t.slot);
      if (!own.length) continue;
      if (this[name].height < ends[0]) {
        this[name].remove();
        this[name] = lightGraphics(W, Math.ceil(ends[0] / 64) * 64);
      }
      const g = this[name];
      g.drawingContext.setTransform(1, 0, 0, 1, 0, 0);
      g.drawingContext.clearRect(0, 0, W, g.height);
      this.drawSlots(g, own, draw, cell);
      sheet.ctx.drawImage(g.canvas, 0, 0, W, ends[0], 0, 0, W, ends[0]);
    }
    for (const t of things) {
      if (!t.slot) continue;
      if (t.stamp) this.stampBody(body.ctx, t, t.stamp, cell);
      if (t.glowStamp) this.stampBody(paint.ctx, t, t.glowStamp, cell);
    }
    this.bodies = body.canvas;
    this.paints = paint.canvas;
    this.shrinkSilhouettes();
  },

  // a frame that's being used again (lasts() in lighting.js) with its characters where they are now, in the
  // pose they're in. their boxes stay the same and shift takes up how far they've gone. their shadows, and the
  // light at their feet, stay as they were. true if there's anything to lay again (f.lay()): f.patches, the
  // world boxes that changed, and f.only, the things in them. not with no graphics card (f.paint), where it
  // takes as long as the rest of the frame
  follow(f) {
    if (f.paint) return false;
    const { cell } = f;
    const still = (t) => t.owner !== player && t.owner.shown?.state === 'idle' && Math.round(t.owner.x) === Math.round(t.foot.x) && Math.round(t.owner.y + t.owner.h / 2) === Math.round(t.foot.y);
    const footOf = (o) => {
      if (o instanceof Character) return { x: o.x, y: o.y + o.h / 2 };
      const { width, height } = OBJECT_TYPES[o.type];
      return { x: (o.col + width / 2) * TILE, y: (o.row + height) * TILE };
    };
    const drove = (t) => Boolean(t.owner.carried) && (footOf(t.owner).x !== t.foot.x || footOf(t.owner).y !== t.foot.y);
    const moved = f.things.filter((t) => t.seen && t.slot && !t.held && (t.owner instanceof Character ? !still(t) : drove(t)));
    if (!moved.length) return false;
    // someone's just gone over a cliff, or landed: their feet are somewhere else altogether (goOver() in cliffs.js)
    if (moved.some((t) => t.owner instanceof Character && t.owner.fall !== t.fall)) return false;
    // where a thing's light and bloom go
    const box = (t) => {
      const x = t.box.x + Math.floor(t.shift.x / cell) * cell;
      const y = t.box.y + Math.floor(t.shift.y / cell) * cell;
      return { x0: x - cell * 2, y0: y - cell * 2, x1: x + t.box.w + cell * 3, y1: y + t.box.h + cell * 3 };
    };
    f.patches = moved.map(box);
    const g = this.atlas.drawingContext;
    g.setTransform(1, 0, 0, 1, 0, 0);
    for (const t of moved) {
      const c = t.owner;
      const foot = footOf(c);
      t.from ??= t.foot;
      if (c.carried) t.shift = { x: onArtGrid(foot.x) - onArtGrid(t.from.x), y: onArtGrid(foot.y) - onArtGrid(t.from.y) };
      else {
        const past = offGrid(c, cell, cell / f.sharp);
        t.shift = { x: Math.floor((foot.x - t.from.x) / cell) * cell + past.x, y: Math.floor((foot.y - t.from.y) / cell) * cell + past.y };
      }
      t.foot = foot;
      f.patches.push(box(t));
      g.clearRect(t.slot.x, t.slot.y, t.cols, t.rows);
    }
    this.drawSlots(this.atlas, moved, 'drawBody', cell);
    if (this.onGpu) {
      GLCanvas.frame();
      const { ctx } = this.canvases.body;
      for (const { slot: s, cols, rows } of moved) {
        ctx.clearRect(s.x, s.y, cols, rows);
        ctx.drawImage(this.atlas.canvas, s.x, s.y, cols, rows, s.x, s.y, cols, rows);
      }
    }
    this.shrinkSilhouettes();
    // a light's halo and a window's view reach past the thing they're on
    const inPatch = (b) => f.patches.some((p) => b.x0 < p.x1 && b.x1 > p.x0 && b.y0 < p.y1 && b.y1 > p.y0);
    const glowing = new Set();
    for (const l of f.lights) {
      const r = l.glowSize + l.length / 2 + cell * 2;
      const x = l.glowX ?? l.x;
      const y = l.y - (l.up ?? l.z);
      if (l.owner && (l.window || (l.glow > 0 && inPatch({ x0: x - r, y0: y - r, x1: x + r, y1: y + r })))) glowing.add(l.owner);
    }
    f.only = f.things.filter((t) => glowing.has(t.owner) || (t.seen && inPatch(box(t))));
    return true;
  },

  // things drawn by their own code (draw, 'drawBody' or 'drawGlow') into their slots of graphics g
  drawSlots(g, things, draw, cell) {
    const ctx = g.drawingContext;
    drawingInto(g, () => {
      for (const t of things) {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.beginPath();
        ctx.rect(t.slot.x, t.slot.y, t.cols, t.rows);
        ctx.clip();
        ctx.setTransform(1 / cell, 0, 0, 1 / cell, t.slot.x - (t.box.x + t.shift.x) / cell, t.slot.y - (t.box.y + t.shift.y) / cell);
        push();
        t[draw]();
        pop();
        ctx.restore();
      }
    });
  },

  // can a picture be stamped (stampBody())?
  stamps(art) {
    return artLoaded(art) && art.directions === 1 && art.scale === ART_SCALE;
  },

  // the picture of an object that's only its picture, or null if there's more to it
  stampArt(t) {
    const obj = t.owner;
    const type = OBJECT_TYPES[obj.type];
    if (obj instanceof Character || !type || InventoryScreen.storage === obj || type.lightMarker || obj.marks) return null;
    const art = getArt(t.map.pictureOf(obj), 'object', type.name);
    return this.stamps(art) ? art : null;
  },

  // object t's picture straight into its slot of the atlas (ctx): the same px as its own drawing code,
  // without all the saving and clipping that takes
  stampBody(ctx, t, art, cell) {
    const obj = t.owner;
    if (OBJECT_TYPES[obj.type].tree && t.seen) art = Plants.swayed(obj, art, t.map); // plants.js
    this.stampFrame(ctx, t, art, cell, objectFrame(obj, art, t.map) ?? artFrame(art, millis() / 1000)); // tilemap.js
  },

  // one frame of a picture as wide as object t's into its slot of the atlas, where its own is, or up art px above its foot
  stampFrame(ctx, t, art, cell, frame, up = 0) {
    const { w, h } = frameSize(art);
    const x = onArtGrid(t.foot.x);
    const y = onArtGrid(t.foot.y) - up * art.scale;
    // whole px of the atlas, like snapBox()
    const left = t.slot.x - (t.box.x + t.shift.x) / cell;
    const top = t.slot.y - (t.box.y + t.shift.y) / cell;
    const x0 = Math.round((x - Math.round((w * art.scale) / 2)) / cell + left);
    const x1 = Math.round((x - Math.round((w * art.scale) / 2) + w * art.scale) / cell + left);
    const y0 = Math.round((y - h * art.scale) / cell + top);
    const y1 = Math.round(y / cell + top);
    const { canvas } = art.img;
    // (it stays the same, so it's only sent to the graphics card once. mapcolours.js moves it on)
    canvas.stamp ??= 0;
    const s = canvas.width / art.img.width;
    ctx.drawImage(canvas, s * frame * w, 0, s * w, s * h, x0, y0, x1 - x0, y1 - y0);
  },

  // the samples so far onto StripGL's canvas, before what they read changes. the sources are sent to
  // the GPU again each time (a new stamp)
  flushSamples() {
    if (!this.stripsGL) return;
    StripGL.stamp = ++this.sampleStamp;
    StripGL.render(true);
  },

  // the strips from StripGL onto the strips canvas, for drawThings()
  stripsDone() {
    if (!this.stripsGL) return;
    this.flushSamples();
    const { w, h } = this.stripsSize;
    const sc = this.canvases.strips.ctx;
    sc.setTransform(1, 0, 0, 1, 0, 0);
    sc.globalAlpha = 1;
    sc.globalCompositeOperation = 'copy';
    sc.drawImage(StripGL.gl.canvas, 0, 0, w, h, 0, 0, w, h);
    sc.globalCompositeOperation = 'source-over';
    this.stripsGL = null;
  },

  // adds what canvas src (light pixels, its top left at world ox, oy) has along thing t's feet onto
  // its strip, row i. nudge (light px) moves where it looks, and amount is how much of it counts. area
  // ({ x, y, w, h } of src's px) keeps it to one light's slot (drawOwnLights()), or null for all of src.
  // a thing off the light map (seen, build()) has none of it shown, so it's left out
  sample(sc, src, ox, oy, cell, t, i, nudgeX, nudgeY, amount, area = null) {
    if (amount <= 0 || !t.seen) return;
    const { sx, sy } = this.sampledAt(t, ox, oy, cell, nudgeX, nudgeY);
    let from = 0;
    let w = t.cols;
    if (area) {
      if (sy < area.y || sy >= area.y + area.h) return;
      from = Math.max(0, area.x - sx);
      w = Math.min(t.cols, area.x + area.w - sx) - from;
      if (w <= 0) return;
    }
    sc.globalCompositeOperation = 'lighter';
    sc.globalAlpha = Math.min(1, amount);
    sc.drawImage(src, sx + from, sy, w, 1, from, i, w, 1);
    sc.globalAlpha = 1;
  },

  // where sample() reads thing t's feet's light on a canvas whose top left is world ox, oy: its left
  // column and row, light px. falling off a cliff that's the light up where they are, not down in its shade
  sampledAt(t, ox, oy, cell, nudgeX, nudgeY) {
    const row = t.shadow === 'box' ? t.foot.y : t.foot.y - cell - (t.fall?.up ?? 0);
    return { sx: (t.box.x - ox) / cell + nudgeX, sy: Math.floor((row - oy) / cell) + nudgeY };
  },

  // step 6: each thing's light over its silhouette, then its rim light, glowing paint and halos
  // lc, gc and ec are the light map's, glow's and glowing paint's sharp copies (f.sharp of their pixels
  // across one of the light map's, build()). in parts, one a yield: their light, then laying it
  *drawThings(f, things, lights, world, ambient, sky, { lc, gc, ec }) {
    const { cell } = f;
    const a = f.settings;
    const k = f.sharp;
    // only some of them if the rest are down already (follow())
    const laid = f.only ?? things;
    // where thing t goes on the sharp copies, moved by its shift back to where it's drawn
    const place = (t) => ({ x: ((t.box.x + t.shift.x - f.ox) * k) / cell, y: ((t.box.y + t.shift.y - f.oy) * k) / cell });
    // things' own lights' halos, on the light map's own pixels as they always have been, each in a slot
    // of the halos canvas, all of them first, so putting them on the sharp copy below only reads it
    // (working each one out between putting things down had the browser flushing canvases every light)
    const halos = k > 1 ? this.haloSlots(f, laid, lights) : null;
    const { thing, average, rim, bloom } = this.canvases;
    const strips = this.canvases.strips.canvas;
    const core = this.canvases.core.canvas;
    const glowAtlas = this.paints;
    // each thing's light, rim and bloom are worked out first, all of them at once, in their slots of
    // the atlas (drawSilhouettes()), then put down back to front. working each one out on a little
    // canvas of its own between putting the last one down had the browser copying canvases over and
    // over, and it was most of the time the light took
    const W = this.atlas.width;
    const H = this.atlasRows;
    for (const c of [thing, rim, bloom]) fitCanvas(c, W, H);
    fitCanvas(average, 64, things.length * 3);
    for (const c of [thing, rim, bloom, average]) {
      c.ctx.setTransform(1, 0, 0, 1, 0, 0);
      c.ctx.globalAlpha = 1;
      c.ctx.globalCompositeOperation = 'source-over';
      c.ctx.clearRect(0, 0, c.canvas.width, c.canvas.height);
    }
    const tc = thing.ctx;
    const ac = average.ctx;
    const rc = rim.ctx;
    // its feet's light, averaged into a few pixels so a thin shadow crossing its feet doesn't stripe
    // it: two for a character or tree (the sides nearer and further from a light), one every six light
    // pixels along a building's front. then stretched over it smoothly. each is put in three rows and
    // stretched from the middle one, or stretching it would blend in the rows round it. only things on
    // the light map: the rest are about for their shadows
    const lit = laid.filter((t) => t.slot && t.seen && t.shadow !== 'none');
    const row = new Map(things.map((t, i) => [t, i]));
    // 2D canvases blend in the rows round it shrinking it all at once too, and things off the screen
    // have black ones, which turned trees and characters near them black. so there it's stretched to
    // 16 times the px wanted, then halved 4 times, which only ever blends the 2 px side by side
    const halves = this.onGpu ? 0 : 4;
    let rows = (this.canvases.averageRows ??= this.sheet());
    fitCanvas(rows, 64 << halves, things.length);
    const wc = rows.ctx;
    wc.clearRect(0, 0, rows.canvas.width, rows.canvas.height);
    wc.imageSmoothingEnabled = true;
    wc.imageSmoothingQuality = halves ? 'low' : 'high';
    for (const t of lit) wc.drawImage(strips, feetInset(t), row.get(t), t.cols - 2 * feetInset(t), 1, 0, row.get(t), feetAcross(t) << halves, 1);
    for (let h = halves; h > 0; h--) {
      const half = h % 2 ? this.canvases.averageRows : (this.canvases.averageHalf ??= this.sheet());
      fitCanvas(half, 64 << halves, things.length);
      half.ctx.imageSmoothingQuality = 'low';
      half.ctx.globalCompositeOperation = 'copy';
      half.ctx.drawImage(rows.canvas, 0, 0, 64 << h, things.length, 0, 0, 32 << h, things.length);
      half.ctx.globalCompositeOperation = 'source-over';
      rows = half;
    }
    ac.imageSmoothingEnabled = false;
    ac.drawImage(rows.canvas, 0, 0, 64, things.length, 0, 0, 64, things.length * 3);
    // no darker than the darkest it gets (build() puts that on the light map before the things)
    ac.globalCompositeOperation = 'lighten';
    ac.fillStyle = this.stored(LIGHTING.floor);
    ac.fillRect(0, 0, 64, things.length * 3);
    ac.globalCompositeOperation = 'source-over';
    tc.imageSmoothingEnabled = true;
    for (const t of lit) tc.drawImage(average.canvas, 0, row.get(t) * 3 + 1, feetAcross(t), 1, t.slot.x, t.slot.y, t.cols, t.rows);
    tc.imageSmoothingEnabled = false;
    // and the light that isn't the same all the way up them: under shadows climbing them, and beams (frontsLit())
    if (f.gained) {
      tc.globalCompositeOperation = 'lighter';
      tc.drawImage(f.gained.canvas, 0, 0, W, H, 0, 0, W, H);
      tc.globalCompositeOperation = 'source-over';
    }
    // a building's front is its bottom shadowHeight px, and above that is roof, which gets the sky. a
    // gable end facing us rises to a point in the middle, so the roof's cut along its slopes, a column
    // at a time (on the art grid)
    tc.fillStyle = this.stored(ambient.map((c, i) => Math.max(LIGHTING.floor[i], c + (sky.sun?.[i] ?? 0) * 0.85)));
    for (const t of lit) {
      if (t.roofAt === null || t.roofAt === undefined) continue;
      const roof = (rise) => Math.max(0, Math.round((t.roofAt - rise - t.box.y) / cell));
      if (!t.gable) {
        tc.fillRect(t.slot.x, t.slot.y, t.cols, roof(0));
        continue;
      }
      for (let c = 0; c < t.cols; c++) {
        const across = Math.abs(t.box.x + (c + 0.5) * cell - t.foot.x) / (t.width / 2);
        tc.fillRect(t.slot.x + c, t.slot.y, 1, roof(t.gable * Math.max(0, 1 - across)));
      }
    }
    if (sky.tops) this.lightTops(lit, sky, ambient, cell);
    // the light through windows, on each part of them it lands on (lightlanding.js)
    if (f.landed) {
      tc.globalCompositeOperation = 'lighter';
      tc.drawImage(f.landed.canvas, 0, 0, W, H, 0, 0, W, H);
      tc.globalCompositeOperation = 'source-over';
    }
    this.shadeInside(f, lit, lights, ambient);
    // lamps low on something tall fade out up it (lightFade), as dark as it is: by day it's all sky anyway
    for (const t of lit) {
      if (!t.lightFade || !(this.darkness > 0)) continue;
      const [from, to] = t.lightFade;
      for (let r = 0; r < t.rows; r++) {
        const up = (t.foot.y - (t.box.y + (r + 0.5) * cell) - from) / (to - from);
        if (up <= 0) break;
        tc.globalAlpha = Math.min(1, up) * this.darkness;
        tc.fillRect(t.slot.x, t.slot.y + r, t.cols, 1);
      }
    }
    tc.globalAlpha = 1;
    // only on them (destination-in clears all the rest of the canvas, so it's done once for them all)
    tc.globalCompositeOperation = 'destination-in';
    tc.drawImage(core, 0, 0);
    tc.globalCompositeOperation = 'source-over';
    // rims (rimOf()): their colour, minus their silhouette moved a px towards the light, on them
    const rims = a.lightRim > 0 ? lit.filter((t) => t.shadow === 'sprite' && (t.rim = this.rimOf(t, lights, f))) : [];
    for (const t of rims) {
      rc.fillStyle = t.rim.fill;
      rc.fillRect(t.slot.x, t.slot.y, t.cols, t.rows);
    }
    rc.globalCompositeOperation = 'destination-out';
    for (const t of rims) rc.drawImage(core, t.slot.x, t.slot.y, t.cols, t.rows, t.slot.x - t.rim.sx, t.slot.y - t.rim.sy, t.cols, t.rows);
    rc.globalCompositeOperation = 'destination-in';
    if (rims.length) {
      rc.drawImage(core, 0, 0);
      // onto their light, so each is put down once
      tc.globalCompositeOperation = 'lighter';
      tc.drawImage(rim.canvas, 0, 0, W, H, 0, 0, W, H);
      tc.globalCompositeOperation = 'source-over';
    }
    rc.globalCompositeOperation = 'source-over';
    this.wrapSun(f, lit, a, W, H);
    // glowing paint blooms a light pixel out round itself, the corners too, fainter, so a lone glowing
    // pixel blooms round instead of into a plus (which reads as a sparkle)
    const glows = laid.filter((t) => t.slot && t.seen && t.drawGlow && t.flicker > 0.01);
    if (glows.length) {
      const bc = bloom.ctx;
      bc.globalCompositeOperation = 'lighter';
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        bc.globalAlpha = dx && dy ? 0.15 : 0.3;
        // (only their slots on the graphics card, where it's how many px that costs, not how many calls)
        if (this.onGpu) for (const { slot: s, cols, rows } of glows) bc.drawImage(glowAtlas, s.x, s.y, cols, rows, s.x + dx, s.y + dy, cols, rows);
        else bc.drawImage(glowAtlas, 0, 0, W, H, dx, dy, W, H);
      }
      bc.globalAlpha = 1;
      bc.globalCompositeOperation = 'source-over';
    }
    // fire (fire.js) is glowing paint too, painted
    // in among the things by where it stands, so whatever's in front of it hides it
    // (drawPaint() does it if there's f.paint)
    const loose = f.paint ? [] : Fires.loose(f.view);
    let painted = 0;
    const paintLoose = (until) => {
      for (; painted < loose.length && loose[painted].y < until; painted++) {
        ec.setTransform(k / cell, 0, 0, k / cell, (-f.ox * k) / cell, (-f.oy * k) / cell);
        ec.globalCompositeOperation = 'source-over';
        ec.globalAlpha = 1;
        loose[painted].draw(ec);
        const b = loose[painted].box;
        if (b) GlowMarks.mark('emit', b.x - cell, b.y - cell, b.w + 2 * cell, b.h + 2 * cell);
        else GlowMarks.mark('emit', -1e9, -1e9, 2e9, 2e9);
      }
    };
    // arrows, swings, drops and remains (loose()) hide what glowed behind them so far, and what glows
    // in front of them still goes over them, like the things
    const cuts = f.loose ?? [];
    let cut = 0;
    const cutLoose = (until) => {
      const from = cut;
      while (cut < cuts.length && cuts[cut].y < until) cut++;
      if (cut === from) return;
      // only the ones over something glowing, out of the canvases with something there
      const over = (i, which) => GlowMarks.any(which, i.box.x - cell, i.box.y - cell, i.box.w + 2 * cell, i.box.h + 2 * cell);
      const items = cuts.slice(from, cut).filter((i) => over(i, 'glow') || over(i, 'emit'));
      const ctxs = [[gc, 'glow'], [ec, 'emit']].filter(([, which]) => items.some((i) => over(i, which))).map(([c]) => c);
      if (items.length && ctxs.length) this.cutOut(items, f, ctxs);
    };
    // the bits of wall in front of each thing (wallsInFront() in tilemap.js), and the light map before
    // the things to put back over its light there, as the walls are drawn back over it. something on a
    // wall (a sign) is part of it
    const hidden = new Map();
    if (f.walls) {
      for (const t of lit) {
        if (!(t.owner instanceof Character) && t.shadow !== 'plant' && f.map.standsOnWall(t.owner)) continue;
        const x0 = t.box.x + t.shift.x;
        const y0 = t.box.y + t.shift.y;
        const box = { x0, y0, x1: x0 + t.box.w, y1: y0 + t.box.h };
        const walls = f.map.wallsInFront(box, t.foot.y);
        if (walls.length) hidden.set(t, walls);
      }
    }
    // spotlights' beams pointing away from you, over what's behind their lamps (beamsAway() in lightwindows.js)
    const beams = f.beams ?? [];
    let shone = 0;
    const shine = (until) => {
      for (; shone < beams.length && beams[shone].y < until; shone++) {
        gc.setTransform(1, 0, 0, 1, 0, 0);
        gc.globalCompositeOperation = 'lighter';
        gc.globalAlpha = 1;
        gc.imageSmoothingEnabled = false;
        gc.drawImage(beams[shone].canvas, 0, 0, f.cols, f.rows, 0, 0, f.cols * k, f.rows * k);
      }
    };
    yield;
    const unlit = this.canvases.unlit;
    if (hidden.size) {
      fitCanvas(unlit, f.cols * k, f.rows * k);
      unlit.ctx.setTransform(1, 0, 0, 1, 0, 0);
      unlit.ctx.globalCompositeOperation = 'copy';
      unlit.ctx.drawImage(lc.canvas, 0, 0, f.cols * k, f.rows * k, 0, 0, f.cols * k, f.rows * k);
      unlit.ctx.globalCompositeOperation = 'source-over';
    }
    const middle = laid[laid.length >> 1];
    const plantBands = this.plantLayer(f, lc); // lightplants.js
    // elixir in the air (elixirgun.js) shines in among them too, in front of what it's in front of
    let streamed = 0;
    const plants = (until) => {
      for (; streamed < f.streams.length && f.streams[streamed].y < until; streamed++) {
        plantBands(f.streams[streamed].y);
        lc.setTransform(k / cell, 0, 0, k / cell, (-f.ox * k) / cell, (-f.oy * k) / cell);
        lc.globalCompositeOperation = 'lighter';
        lc.globalAlpha = 1;
        f.streams[streamed].draw(lc);
      }
      plantBands(until);
    };
    for (const t of laid) {
      if (t === middle) yield;
      plants(t.foot.y);
      paintLoose(t.foot.y);
      cutLoose(t.foot.y);
      shine(t.foot.y);
      if (!t.slot || t.held) continue;
      const at = place(t);
      const w = t.cols * k;
      const h = t.rows * k;
      const { x, y } = t.slot;
      if (t.seen && t.shadow !== 'none') {
        lc.setTransform(1, 0, 0, 1, 0, 0);
        lc.globalCompositeOperation = 'source-over';
        if (t.opening) {
          tc.save();
          tc.setTransform(1, 0, 0, 1, 0, 0);
          tc.globalAlpha = 1;
          Plants.rubOut(tc, t.opening, x + (t.opening.x - t.box.x - t.shift.x) / cell, y + (t.opening.y - t.box.y - t.shift.y) / cell, 1 / cell);
          tc.fillRect(x, y, t.cols, t.rows);
          tc.restore();
        }
        lc.globalAlpha = 1;
        lc.drawImage(thing.canvas, x, y, t.cols, t.rows, at.x, at.y, w, h);
        t.rim = null;
        ElixirTrail.shineOnThing(lc, t.owner, f, k); // elixirgun.js
        // walls in front of it hide its light too (the light map's opaque, so this replaces it)
        lc.globalCompositeOperation = 'source-over';
        for (const r of hidden.get(t) ?? []) {
          const rx = Math.round(((r.x0 - f.ox) * k) / cell);
          const ry = Math.round(((r.y0 - f.oy) * k) / cell);
          const rw = Math.round(((r.x1 - f.ox) * k) / cell) - rx;
          const rh = Math.round(((r.y1 - f.oy) * k) / cell) - ry;
          if (rw > 0 && rh > 0) lc.drawImage(unlit.canvas, rx, ry, rw, rh, rx, ry, rw, rh);
        }
        // whatever glowed behind it is hidden by it
        const bx = t.box.x + t.shift.x - cell;
        const by = t.box.y + t.shift.y - cell;
        for (const [c, which] of [[gc, 'glow'], [ec, 'emit']]) {
          if (!GlowMarks.any(which, bx, by, (t.cols + 2) * cell, (t.rows + 2) * cell)) continue;
          c.setTransform(1, 0, 0, 1, 0, 0);
          c.globalCompositeOperation = 'destination-out';
          c.globalAlpha = 1 - (t.opening?.much ?? 0);
          c.drawImage(this.bodies, x, y, t.cols, t.rows, at.x, at.y, w, h);
          c.globalAlpha = 1;
        }
      }
      // glowing paint goes over it in its lit colours, as bright as its light is now (off by day for
      // night lights), with its bloom round it in the glow
      if (t.seen && t.drawGlow && t.flicker > 0.01) {
        ec.setTransform(1, 0, 0, 1, 0, 0);
        ec.globalCompositeOperation = 'source-over';
        ec.globalAlpha = t.flicker;
        ec.drawImage(glowAtlas, x, y, t.cols, t.rows, at.x, at.y, w, h);
        GlowMarks.mark('emit', t.box.x + t.shift.x - cell, t.box.y + t.shift.y - cell, (t.cols + 2) * cell, (t.rows + 2) * cell);
        GlowMarks.mark('glow', t.box.x + t.shift.x - 2 * cell, t.box.y + t.shift.y - 2 * cell, (t.cols + 4) * cell, (t.rows + 4) * cell);
        ec.globalAlpha = 1;
        gc.setTransform(1, 0, 0, 1, 0, 0);
        gc.globalCompositeOperation = 'lighter';
        gc.globalAlpha = t.flicker;
        gc.drawImage(bloom.canvas, x - 1, y - 1, t.cols + 2, t.rows + 2, at.x - k, at.y - k, w + 2 * k, h + 2 * k);
        // only round it, not over it, which would wash its colours out to white
        gc.globalAlpha = 1;
        gc.globalCompositeOperation = 'destination-out';
        gc.drawImage(glowAtlas, x, y, t.cols, t.rows, at.x, at.y, w, h);
      }
      // its windows' views (on the glowing paint, so things in front hide them), and its own lights'
      // halos in front of it, but not over the walls in front of it (a flashlight behind a wall)
      const behind = lights.some((l) => l.owner === t.owner && l.glow > 0) ? hidden.get(t) : null;
      if (behind) {
        gc.save();
        gc.setTransform(1, 0, 0, 1, 0, 0);
        gc.beginPath();
        gc.rect(0, 0, gc.canvas.width, gc.canvas.height);
        for (const r of behind) {
          const rx = Math.round(((r.x0 - f.ox) * k) / cell);
          const ry = Math.round(((r.y0 - f.oy) * k) / cell);
          gc.rect(rx, ry, Math.round(((r.x1 - f.ox) * k) / cell) - rx, Math.round(((r.y1 - f.oy) * k) / cell) - ry);
        }
        gc.clip('evenodd');
      }
      for (const l of lights) {
        if (l.owner !== t.owner) continue;
        this.drawWindowView(ec, l, f, k);
        GlowMarks.markView(l, cell);
        GlowMarks.markHalo(l, cell);
        const halo = halos?.get(l);
        if (halo) {
          gc.setTransform(1, 0, 0, 1, 0, 0);
          gc.globalCompositeOperation = 'lighter';
          gc.drawImage(this.canvases.halos.canvas, halo.sx, halo.sy, halo.w, halo.h, halo.x * k, halo.y * k, halo.w * k, halo.h * k);
        } else if (!halos) {
          world(gc);
          gc.globalCompositeOperation = 'lighter';
          this.drawHalo(gc, l);
        }
      }
      if (behind) gc.restore();
    }
    plants(Infinity);
    paintLoose(Infinity);
    cutLoose(Infinity);
    shine(Infinity);
  },

  // a low sun on the tops of tall things (LIGHTING.lowSun): theirs is over the shade their feet are in, and it's
  // the last of the day to go. never darker than they were
  lightTops(lit, { tops, low }, ambient, cell) {
    const { up, full } = LIGHTING.lowSun;
    const tc = this.canvases.thing.ctx;
    tc.globalCompositeOperation = 'lighten';
    tc.fillStyle = this.stored(ambient.map((c, i) => c + tops[i]));
    for (const t of lit) {
      if (t.shadow !== 'sprite' || t.owner instanceof Character) continue;
      for (let r = 0; r < t.rows; r++) {
        const k = (t.foot.y - (t.box.y + (r + 0.5) * cell) - up) / (full - up);
        if (k <= 0) break;
        tc.globalAlpha = Math.min(1, k) * low;
        tc.fillRect(t.slot.x, t.slot.y + r, t.cols, 1);
      }
    }
    tc.globalAlpha = 1;
    tc.globalCompositeOperation = 'source-over';
  },

  // the shade inside pictures that have some (shadeImage, objects.js), for the sun and every lamp near enough, each by how
  // much of the light on it is that one's. what's lost of it is taken out, and the sky's put behind
  shadeInside(f, lit, lights, ambient) {
    const tc = this.canvases.thing.ctx;
    const sky = this.stored(ambient.map((c, i) => Math.max(LIGHTING.floor[i], c)));
    for (const t of lit) {
      if (!t.shades || !artLoaded(t.shades)) continue;
      const from = [];
      const add = (x, y, much, side = 1) => much > 0.02 && from.push({ angle: degrees(Math.atan2(y, x)), much, side });
      const sun = f.sun && f.settings.lightShadows > 0 ? Math.max(...f.sun.colour) : 0;
      if (sun) add(f.sun.toward.x, f.sun.toward.y, sun);
      // a lamp right overhead shades no side, and a flame swaying up there would flip which one that was
      for (const l of lights) {
        // from the part of it that's nearest, since a long wall's middle can be a way off
        const far = l.x - t.foot.x;
        const dx = Math.sign(far) * Math.max(0, Math.abs(far) - t.width / 2);
        const dy = l.y - t.foot.y;
        const ground = Math.hypot(dx, dy);
        const reach = l.radius + l.length / 2;
        if (l.cone !== null && Math.abs(((Math.atan2(-dy, -dx) - l.aim + Math.PI * 3) % (Math.PI * 2)) - Math.PI) > l.cone / 2) continue;
        if (l.owner !== t.owner && ground < reach) add(dx, dy, Math.max(...l.rgb) * lightFade(ground / reach), Math.min(1, (2 * ground) / Math.max(1, l.z)));
      }
      const all = from.reduce((sum, l) => sum + l.much, 0);
      if (!all) continue;
      tc.globalCompositeOperation = 'destination-out';
      for (const { angle, much, side } of from) {
        for (const [frame, share] of shadeFrames(angle)) {
          tc.globalAlpha = (much / all) * share * side;
          this.stampFrame(tc, t, t.shades, f.cell, frame);
        }
      }
      // lamps are all down below, so only the sun and moon reach what's on a roof
      if (sun > 0.02 && t.roofs && artLoaded(t.roofs)) {
        tc.globalAlpha = (sun / all) * f.sun.shade;
        this.stampFrame(tc, t, this.roofShade(t, f.sun.away, this.roofsUnder(t, lit, f.sun.away)), f.cell, 0, OBJECT_TYPES[t.owner.type].roofUp);
      }
      tc.globalAlpha = 1;
      tc.globalCompositeOperation = 'destination-over';
      tc.fillStyle = sky;
      tc.fillRect(t.slot.x, t.slot.y, t.cols, t.rows);
    }
    tc.globalCompositeOperation = 'source-over';
  },

  // the parts of building t's roof in the shadow of a taller one, as points on its roofImage. each stands on its own street
  // (Terraces, cliffs.js)
  // shortcut: one with roofs at a few heights (the Mint) doesn't shade others or get shaded. nothing's near enough to it
  roofsUnder(t, lit, away) {
    if (!t.deep || t.roofs.directions > 1) return [];
    const level = (o) => (Terraces.on(o.map) ? Terraces.level(o.map, o.foot.x, o.foot.y - 1) : 0);
    const own = level(t) + t.height;
    const { h, scale } = { ...frameSize(t.roofs), scale: t.roofs.scale };
    const x0 = t.foot.x - t.width / 2;
    const bottom = t.foot.y / scale - OBJECT_TYPES[t.owner.type].roofUp;
    const roof = { x0, x1: x0 + t.width, y0: t.foot.y - t.height - t.deep, y1: t.foot.y - t.height };
    const found = [];
    for (const o of lit) {
      if (o === t || !o.blocks || !o.deep || o.map !== t.map || o.roofs?.directions > 1) continue;
      const over = level(o) + o.height - own;
      if (over <= 0) continue;
      const y1 = o.foot.y + level(o) - own;
      const points = clipToBox(boxShadow({ x0: o.foot.x - o.width / 2, x1: o.foot.x + o.width / 2, y0: y1 - o.deep, y1, h: over }, null, away), roof);
      if (points.length > 2) found.push(points.map(([x, y]) => [Math.round((x - x0) / scale), Math.round(h - bottom + y / scale)]));
    }
    return found;
  },

  // the shadows of what's on building t's roofs (roofImage, objects.js), as a picture: each cut of it laid as far along as it's
  // high up, like laySlices() does on the ground, softened as much, and only on their floor. away is how far a px of height's
  // goes, under is what a taller building's shadow covers (roofsUnder()). kept until the sun's moved enough to see. the ones at
  // different heights are a row of the sheet each, so nothing falls from one on to another
  roofs: new WeakMap(),
  roofCanvases: null,
  roofShade(t, away, under = []) {
    const [ax, ay] = [away.x, away.y].map((v) => Math.round(v * 40) / 40);
    const key = `${ax} ${ay} ${under.join('|')}`;
    const kept = this.roofs.get(t.roofs);
    if (kept?.key === key) return kept;
    const { img, frames, scale } = t.roofs;
    const { w, h } = frameSize(t.roofs);
    const s = img.canvas.width / img.width;
    const [laid, soft] = (this.roofCanvases ??= [lightCanvas(), lightCanvas()]);
    const done = kept ? { canvas: kept.img.canvas, ctx: kept.img.canvas.getContext('2d') } : lightCanvas();
    for (const c of [laid, soft, done]) fitCanvas(c, w, h);
    done.canvas.stamp = (done.canvas.stamp ?? 0) + 1;
    done.ctx.clearRect(0, 0, w, h);
    // a copy for every px it goes, so something thin comes out as one line
    const tall = (frames - 1) * ROOF_EVERY;
    const n = Math.max(frames - 1, Math.ceil(Math.hypot(ax, ay) * tall));
    for (let row = 0; row < t.roofs.directions; row++) {
      const frame = (c, i, x, y) => c.ctx.drawImage(img.canvas, s * i * w, s * row * h, s * w, s * h, x, y, w, h);
      for (const c of [laid, soft]) {
        c.ctx.globalCompositeOperation = 'source-over';
        c.ctx.clearRect(0, 0, c.canvas.width, c.canvas.height);
      }
      for (let i = 0; i < n; i++) {
        const up = ((i + 0.5) / n) * tall;
        frame(laid, 1 + Math.floor(up / ROOF_EVERY), Math.round(ax * up), Math.round(ay * up));
      }
      soft.ctx.filter = `blur(${LIGHTING.softness}px)`;
      soft.ctx.drawImage(laid.canvas, 0, 0);
      soft.ctx.filter = 'none';
      soft.ctx.globalCompositeOperation = 'destination-in';
      frame(soft, 0, 0, 0);
      done.ctx.drawImage(soft.canvas, 0, 0, w, h, 0, 0, w, h);
    }
    for (const points of under) {
      done.ctx.beginPath();
      points.forEach(([x, y], i) => (i ? done.ctx.lineTo(x, y) : done.ctx.moveTo(x, y)));
      done.ctx.fill();
    }
    const made = { key, scale, frames: 1, directions: 1, img: { canvas: done.canvas, width: w, height: h } };
    this.roofs.set(t.roofs, made);
    return made;
  },

  // a low sun round the side of things it's on (LIGHTING.sunWrap), onto their light: more of the light they've got
  // already, so one in the shade stays there, the less of them there is between there and the sun. that's their
  // silhouette averaged along the way the light falls, so it fades across them like they're round
  wrapSun(f, lit, a, W, H) {
    const { reach, much } = LIGHTING.sunWrap;
    const amount = f.sun && f.sky.day && a.lightRim > 0 ? much * f.sky.low * Math.min(1, Math.max(...f.sun.colour) / LIGHTING.rays.sun) : 0;
    if (amount < 0.01) return;
    const { thing, core, wrap, wrapTo } = this.canvases;
    const way = this.sunFalls(f.sun);
    const round = lit.filter((t) => t.shadow === 'sprite');
    for (const { ctx } of [wrap, wrapTo].map((c) => fitCanvas(c, W, H) ?? c)) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingEnabled = false;
    }
    let from = core;
    let to = wrap;
    for (const part of [0.5, 0.25, 0.125, 0.0625]) {
      const c = to.ctx;
      c.globalCompositeOperation = 'copy';
      c.globalAlpha = 0.5;
      c.drawImage(from.canvas, 0, 0, W, H, 0, 0, W, H);
      c.globalCompositeOperation = 'lighter';
      for (const { slot: s, cols, rows } of round) {
        const d = Math.max(3, reach * Math.min(cols, rows)) * part;
        const dx = Math.round(way.x * d);
        const dy = Math.round(way.y * d);
        const w = cols - Math.abs(dx);
        const h = rows - Math.abs(dy);
        c.drawImage(from.canvas, s.x + Math.max(0, -dx), s.y + Math.max(0, -dy), w, h, s.x + Math.max(0, dx), s.y + Math.max(0, dy), w, h);
      }
      c.globalAlpha = 1;
      [from, to] = [to, to === wrap ? wrapTo : wrap];
    }
    const c = to.ctx;
    c.globalCompositeOperation = 'copy';
    c.drawImage(thing.canvas, 0, 0, W, H, 0, 0, W, H);
    c.globalCompositeOperation = 'destination-out';
    c.drawImage(from.canvas, 0, 0, W, H, 0, 0, W, H);
    const tc = thing.ctx;
    tc.globalCompositeOperation = 'lighter';
    tc.globalAlpha = amount;
    for (const { slot: s, cols, rows } of round) tc.drawImage(to.canvas, s.x, s.y, cols, rows, s.x, s.y, cols, rows);
    tc.globalAlpha = 1;
    tc.globalCompositeOperation = 'source-over';
  },

  // a bright edge on the side of a character, tree or post facing the strongest light behind or beside
  // it (its front's darker from it, facing()), one light pixel wide, inside its outline: which way the
  // light is { sx, sy } and its fill, or null for none (drawn in drawThings())
  rimOf(t, lights, f) {
    let best = null;
    let bestAmount = 0.08;
    for (const l of lights) {
      if (l.owner === t.owner) continue;
      const dx = l.x - t.foot.x;
      const dy = l.y - t.foot.y;
      const ground = Math.hypot(dx, dy);
      const reach = l.radius + l.length / 2;
      if (ground >= reach) continue;
      // (less near the side of a beam, as it is on the ground, or it all came on at once)
      let inside = 1;
      if (l.cone !== null) {
        const off = Math.abs(((Math.atan2(-dy, -dx) - l.aim + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        if (off > l.cone / 2) continue;
        inside = Math.min(1, (l.cone / 2 - off) / beamSoft(l)); // lighting.js
      }
      // (from up a hill, by how it is from the ground it's on, and how much of it's seen over the brink: cliffs.js. a beam
      // from there only crosses part of it, and its edge was lit all round)
      const low = Cliffs.below(this.on, l, t);
      if (low && l.cone !== null) continue;
      const { x, y, z } = low?.lamp ?? l;
      const behind = 1 - this.facing(t, x - t.foot.x, y - t.foot.y, Math.sin(Math.atan2(z, Math.hypot(x - t.foot.x, y - t.foot.y))));
      const amount = Math.max(...l.rgb) * lightFade(ground / reach) * behind * (low?.seen ?? 1) * inside;
      if (amount > bestAmount) {
        best = l;
        bestAmount = amount;
      }
    }
    const sun = f.sun;
    if (sun && f.settings.lightShadows > 0) {
      const amount = Math.max(...sun.colour) * (1 - this.facing(t, sun.toward.x, sun.toward.y, Math.sin(radians(sun.elevation)))) * 0.6;
      if (amount > bestAmount) {
        best = { x: t.foot.x + sun.toward.x * 1000, y: t.foot.y + sun.toward.y * 1000, z: 1000 * Math.tan(radians(sun.elevation)), rgb: sun.colour };
        bestAmount = amount;
      }
    }
    if (!best) return null;
    // which way the light is on screen from the thing's middle, to the nearest of 8
    const mx = t.foot.x;
    const my = t.foot.y - t.height / 2;
    const angle = Math.atan2(best.y - best.z - my, best.x - mx);
    const sx = Math.round(Math.cos(angle));
    const sy = Math.round(Math.sin(angle));
    const brightest = Math.max(...best.rgb, 0.001);
    return { sx, sy, fill: this.stored(best.rgb.map((c) => (c / brightest) * Math.min(1, bestAmount * 1.6)), Math.min(1, f.settings.lightRim / 100)) };
  },
});
