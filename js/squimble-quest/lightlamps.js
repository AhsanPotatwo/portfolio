// step 4 of lighting.js: lights with shadows or soft sided beams, each worked out on a slot of one
// canvas, and walls' faces lit by them (faceLight(), climbedLight())

Object.assign(Lighting, {
  // step 4: the lights with shadows or soft sided beams, each on its own square the size of its reach:
  // its glow cut to its beam, minus walls and buildings (all the light), then the things near it sample
  // it, then their own shadows go down (Shadows % of the light), then it's added to the light map.
  // the squares are slots of one canvas (one, and its shadows the same slots of mask), packed in rows,
  // and each step's done for every light before the next: worked out a light at a time on one small
  // canvas, the browser flushed and copied canvases between every light, most of what they cost
  drawOwnLights(f, own, boxes, things, shade) {
    const { cell } = f;
    const squares = own.map((l) => {
      const reach = l.radius + l.length / 2;
      return { l, reach, x0: Math.floor((l.x - reach) / cell) * cell, y0: Math.floor((l.y - reach) / cell) * cell, size: Math.ceil((reach * 2) / cell) + 2 };
    });
    // a window's sky comes in from all of its glass, so its shadows are softer (soft, light px).
    // worked out with the rest: a canvasful of their own cost a sixth of the castle's frame
    for (const s of squares) {
      s.w = s.h = s.size;
      s.soft = s.l.window && s.l.shadows ? LIGHTING.windowSoftness : null;
    }
    // apart by more than a softened shadow's blur reaches (cutShadows()), so none runs into the next
    const gap = Math.ceil(Math.max(LIGHTING.softness, ...squares.map((s) => s.soft ?? 0)) * 4) + 2;
    packSlots(squares, gap, (batch) => this.drawOwnBatch(f, batch, boxes, things, shade));
  },

  // light l onto ctx (in world positions) without its shadows, as drawLight() does, but still stopped by hills and lighting
  // their faces (cliffs.js): for lights past what the graphics level shadows, and ones drawn live (lightlive.js).
  // made on canvases named for `name`, from sheet()
  drawUnshadowed(ctx, l, map, cell, name, sheet) {
    if (!l.shadows || l.pool || l.window || l.length > 0 || !Cliffs.meets(map, l)) {
      this.drawLight(ctx, l, false);
      return;
    }
    const [one, mask, spare] = ['One', 'Mask', 'Spare'].map((part) => (this.canvases[name + part] ??= sheet()));
    const size = Math.ceil((l.radius * 2) / cell) + 2;
    const s = { l, x0: Math.floor((l.x - l.radius) / cell) * cell, y0: Math.floor((l.y - l.radius) / cell) * cell, size, sx: 0, sy: 0 };
    for (const on of [one, mask]) {
      fitCanvas(on, size, size);
      const { canvas, ctx: c } = on;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = 1;
      c.clearRect(0, 0, canvas.width, canvas.height);
      c.setTransform(1 / cell, 0, 0, 1 / cell, -s.x0 / cell, -s.y0 / cell);
    }
    this.drawLight(one.ctx, l, true);
    if (l.cone !== null) this.cutBeam(one.ctx, l, null);
    Cliffs.lampFaces(one.ctx, spare, [s], cell, map);
    Cliffs.lampShade(mask.ctx, map, l);
    one.ctx.setTransform(1, 0, 0, 1, 0, 0);
    one.ctx.globalCompositeOperation = 'destination-out';
    one.ctx.drawImage(mask.canvas, 0, 0, size, size, 0, 0, size, size);
    // drawn live it's over whoever's holding it too, so what it lights behind them was on their back
    if (l.live && l.cone !== null && l.owner instanceof Character) {
      const c = l.owner;
      const wide = TILE * 4;
      const body = (this.canvases.liveBody ??= { g: lightGraphics(wide, wide) });
      if (body.g.canvas.width < wide) body.g = lightGraphics(wide, wide);
      drawingInto(body.g, () => {
        drawingContext.setTransform(1, 0, 0, 1, 0, 0);
        drawingContext.clearRect(0, 0, wide, wide);
        drawingContext.setTransform(1, 0, 0, 1, wide / 2 - c.x, wide / 2 - c.y);
        c.drawBody();
      });
      one.ctx.drawImage(body.g.canvas, 0, 0, wide, wide, (c.x - wide / 2 - s.x0) / cell, (c.y - wide / 2 - s.y0) / cell, wide / cell, wide / cell);
    }
    one.ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(one.canvas, 0, 0, size, size, s.x0, s.y0, size * cell, size * cell);
  },

  // light px rect { x, y, w, h } of a canvas whose (sx, sy) is world (x0, y0), of world box x0..x1,
  // y0..y1 cut to world box `within`, or null if none of it's in it
  lightRect(within, x0, y0, sx, sy, cell, left, top, right, bottom) {
    const l = Math.max(left, within.x0);
    const r = Math.min(right, within.x1);
    const t = Math.max(top, within.y0);
    const b = Math.min(bottom, within.y1);
    return l < r && t < b ? { x: sx + (l - x0) / cell, y: sy + (t - y0) / cell, w: (r - l) / cell, h: (b - t) / cell } : null;
  },

  // the faces of walls in boxes inside world box `within`, as light px rects like wallTops()
  faceRects(boxes, within, x0, y0, sx, sy, cell) {
    return boxes.filter((b) => b.tile && b.face < shownTo(b)).map((b) => this.lightRect(within, x0, y0, sx, sy, cell, b.x0, b.face, b.x1, shownTo(b))).filter(Boolean);
  },

  // a divider's top where it climbs a back wall (box.climbs, y0 to back) is lit as the rest of its top:
  // the light on its first row standing on the floor (back), straight up, in drawOwnBatch()'s squares
  // on ctx. the floor worked out there was behind the back wall, in its shadow
  climbedLight(ctx, squares, boxes, cell) {
    const climbed = boxes.filter((b) => b.climbs && b.back > b.y0);
    if (!climbed.length) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'copy';
    ctx.globalAlpha = 1;
    const smooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    // each { x, y (the row stretched up), w, top (where it goes from, to y) }
    const jobs = [];
    for (const s of squares) {
      if (!s.l.shadows) continue;
      for (const b of climbed) {
        const x0 = Math.max(b.x0, s.x0);
        const x1 = Math.min(b.x1, s.x0 + s.size * cell);
        const y0 = Math.max(b.y0, s.y0);
        if (x0 >= x1 || y0 >= b.back || b.back + cell > s.y0 + s.size * cell) continue;
        const px = (x) => s.sx + Math.round((x - s.x0) / cell);
        const py = (y) => s.sy + Math.round((y - s.y0) / cell);
        jobs.push({ x: px(x0), y: py(b.back), w: px(x1) - px(x0), top: py(y0) });
      }
    }
    if (!jobs.length) {
      ctx.imageSmoothingEnabled = smooth;
      return;
    }
    // the rows copied out first, a row each: drawing a canvas onto itself copies all of it, every time.
    // one whose row an earlier one's already drawn over reads it off the canvas itself, as it changed
    const rows = (this.canvases.climbed ??= this.sheet());
    fitCanvas(rows, Math.max(...jobs.map((j) => j.w)), jobs.length);
    const rc = rows.ctx;
    rc.setTransform(1, 0, 0, 1, 0, 0);
    rc.globalCompositeOperation = 'source-over';
    rc.globalAlpha = 1;
    rc.clearRect(0, 0, rows.canvas.width, rows.canvas.height);
    jobs.forEach((j, i) => {
      j.direct = jobs.slice(0, i).some((o) => j.y >= o.top && j.y < o.y && j.x < o.x + o.w && j.x + j.w > o.x);
      if (!j.direct) rc.drawImage(ctx.canvas, j.x, j.y, j.w, 1, 0, i, j.w, 1);
    });
    jobs.forEach((j, i) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(j.x, j.top, j.w, j.y - j.top);
      ctx.clip();
      if (j.direct) ctx.drawImage(ctx.canvas, j.x, j.y, j.w, 1, j.x, j.top, j.w, j.y - j.top);
      else ctx.drawImage(rows.canvas, 0, i, j.w, 1, j.x, j.top, j.w, j.y - j.top);
      ctx.restore();
    });
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = smooth;
  },

  // walls' faces in drawOwnBatch()'s squares on ctx (one) get the light that reached the floor at their
  // foot before any shadows (unlit, a copy of ctx then), straight up them, as a face stands there, and
  // then their own shadows (faceShadow()). what was worked out on a face itself was the floor further
  // back, so a flashlight shining past a pillar's side lit its front. a light on a face (a torch) still
  // lights the face round it, and lights without shadows go through walls anyway.
  // shortcut: a building's silhouette (layShadow()) doesn't reach a face under a lamp; give faceShadow()
  // its block if one ever stands in front of a wall
  faceLight(ctx, squares, boxes, cell, unlit) {
    const faces = boxes.filter((b) => b.tile && b.face < shownTo(b));
    const lit = squares.filter((s) => s.l.shadows);
    if (!faces.length || !lit.length) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    const smooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    // which faces of which squares got their foot's light, to have their shadows cut, and then the
    // light round a pillar's side
    const done = [];
    for (const s of lit) {
      const right = s.x0 + s.size * cell;
      const bottom = s.y0 + s.size * cell;
      for (const b of faces) {
        const x0 = Math.max(b.x0, s.x0);
        const x1 = Math.min(b.x1, right);
        const y0 = Math.max(b.face, s.y0);
        const y1 = Math.min(shownTo(b), bottom);
        if (x0 >= x1 || y0 >= y1) continue;
        if (!s.l.pool && !b.raised && s.l.x >= b.x0 && s.l.x <= b.x1 && s.l.y >= solidFrom(b, b.face) && s.l.y <= b.y1) continue;
        const px = (x) => s.sx + Math.round((x - s.x0) / cell);
        const py = (y) => s.sy + Math.round((y - s.y0) / cell);
        ctx.clearRect(px(x0), py(y0), px(x1) - px(x0), py(y1) - py(y0));
        // past the square, the floor at its foot is past the light's reach
        if (s.l.pool) this.poolUpFace(ctx, s, b, { x0, x1, y0, y1, px, py }, cell, unlit);
        else if (b.y1 + cell <= bottom) ctx.drawImage(unlit.canvas, px(x0), py(b.y1), px(x1) - px(x0), 1, px(x0), py(y0), px(x1) - px(x0), py(y1) - py(y0));
        done.push({ s, b, x0, x1, y0, y1, px, py });
      }
    }
    if (!done.length) {
      ctx.imageSmoothingEnabled = smooth;
      return;
    }
    // then their shadows cut straight out, each face's kept to itself, and crisp: softened, a face's
    // edges paled unless drawn past it, and cutting them only into the faces then cost a tenth of the
    // frame in the cave
    const near = new Map();
    const rects = done.map((d) => ({ x: d.px(d.x0), y: d.py(d.y0), w: d.px(d.x1) - d.px(d.x0), h: d.py(d.y1) - d.py(d.y0) }));
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000';
    ctx.beginPath();
    done.forEach((d, i) => {
      if (!near.has(d.s)) {
        const list = this.nearBoxes(boxes, d.s.l, null);
        near.set(d.s, { list, hulls: list.map((box) => boxShadow(box, d.s.l, null)) });
      }
      // the light px it took its foot's light into, as world px
      const r = rects[i];
      const at = (x, y) => [d.s.x0 + (x - d.s.sx) * cell, d.s.y0 + (y - d.s.sy) * cell];
      const [x0, y0] = at(r.x, r.y);
      const [x1, y1] = at(r.x + r.w, r.y + r.h);
      // points go on the path through the transform set when they're added, so it's set for each
      ctx.setTransform(1 / cell, 0, 0, 1 / cell, d.s.sx - d.s.x0 / cell, d.s.sy - d.s.y0 / cell);
      const n = near.get(d.s);
      faceShadow(ctx, n.list, n.hulls, d.b, d.s.l, null, { x0, y0, x1, y1 });
    });
    ctx.fill();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    // the side light reads the floor with its shadows from a copy, so drawing it doesn't read what
    // it's drawing on. made only once one needs it, as it's rare and the whole canvas
    let copy = null;
    const copied = () => {
      if (copy) return copy;
      copy = this.canvases.faces ??= this.sheet();
      fitCanvas(copy, ctx.canvas.width, ctx.canvas.height);
      copy.ctx.setTransform(1, 0, 0, 1, 0, 0);
      copy.ctx.globalCompositeOperation = 'copy';
      copy.ctx.drawImage(ctx.canvas, 0, 0);
      return copy;
    };
    for (const { s, b, x0, x1, y0, y1, px, py } of done) {
      const right = s.x0 + s.size * cell;
      const bottom = s.y0 + s.size * cell;
      // a light beside a tall wall (a pillar), behind its front, lights its side and so the corner of
      // its front, as it does an object side on (facing()): the floor beside its side (back to foot)
      // level with the light, where a beam at it lands, fading off along it, a pillar lit round from
      // that side. less the more it's behind rather than beside, and low walls are as they were. not
      // a side with a wall beside its front (a divider meeting a wall across), which has no corner.
      // only the last tile of its side counts, as deep as a pillar stands: a lamp far back along a
      // long side wall lit the end of its front as brightly as the wall right beside the lamp
      const back = Math.max(b.back ?? b.y0, b.y1 - TILE);
      ctx.globalCompositeOperation = 'lighter';
      for (const side of b.h >= WALL_HEIGHT ? [-1, 1] : []) {
        const edge = side < 0 ? b.x0 : b.x1;
        const beside = edge + (side * cell);
        if (boxes.some((o) => o.tile && o !== b && beside >= o.x0 && beside < o.x1 && b.y1 - cell >= o.face && b.y1 - cell < o.y1)) continue;
        const dx = (s.l.x - edge) * side;
        const dy = b.y1 - s.l.y;
        const behind = Math.min(1, Math.max(0, dy / TILE)) * (dx / Math.hypot(dx, Math.max(0, dy - (b.y1 - back))));
        if (dx <= 0 || !(behind > 0)) continue;
        const sx = edge + side * 2 * cell;
        const sy = Math.max(back + cell, Math.min(b.y1 - cell, s.l.y));
        if (Math.hypot(sx - s.l.x, sy - s.l.y) > s.l.radius || sx < s.x0 || sx >= right || sy < s.y0 || sy >= bottom || boxes.some((o) => o.tile && sx >= o.x0 && sx < o.x1 && sy >= o.y0 && sy < o.y1)) continue;
        const fade = LIGHTING.faceSideFade / cell;
        for (let j = 0; j < fade; j++) {
          const col = side < 0 ? px(b.x0) + j : px(b.x1) - 1 - j;
          if (col < px(x0) || col >= px(x1)) continue;
          ctx.globalAlpha = LIGHTING.faceSide * behind * (1 - j / fade);
          ctx.drawImage(copied().canvas, px(sx), py(sy), 1, 1, col, py(y0), 1, py(y1) - py(y0));
        }
        ctx.globalAlpha = 1;
      }
    }
    this.beamsUpFaces(ctx, done, cell);
    this.lampsUpFaces(ctx, done, cell);
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = smooth;
  },

  // a spotlight's pool up face b (its part x0 to x1, y0 to y1, drawn at px(), py()), as its beam lands on it: each
  // row gets the floor the light through it would have gone on to behind the wall, which is nearer the lamp's width
  // and further back the higher it is. its foot's light stretched up like a lamp's was a lit block to the ceiling.
  // a pool kept from stretching (LIGHTING.poolStretch) is one from a higher lamp, so it goes up the wall as that
  // one's would, as round as it is on the floor: from its real height it only got to your knees
  poolUpFace(ctx, s, b, { x0, x1, y0, y1, px, py }, cell, unlit) {
    const { l } = s;
    const back = Math.max(0, l.y - b.y1);
    const top = s.sy;
    const { stretch } = l.pool;
    const high = Math.max(l.z, Math.hypot(l.pool.x - l.x, l.pool.y - l.y) / Math.sqrt(Math.max(1e-6, stretch ** 2 - 1)));
    for (let y = py(y1) - 1; y >= py(y0); y--) {
      const z = b.y1 - (s.y0 + (y - s.sy + 0.5) * cell);
      if (z >= high) break;
      const on = high / (high - z);
      const from = py(b.y1 - back * (on - 1));
      if (from < top) break;
      if (from >= s.sy + s.size) continue;
      // the part of that row in the square, and where it lands on the face
      const left = Math.max(s.sx, px(l.x + (x0 - l.x) * on));
      const right = Math.min(s.sx + s.size, px(l.x + (x1 - l.x) * on));
      if (left >= right) continue;
      const at = (p) => px(l.x + (s.x0 + (p - s.sx) * cell - l.x) / on);
      const to = Math.max(px(x0), at(left));
      const end = Math.min(px(x1), at(right));
      if (to < end) ctx.drawImage(unlit.canvas, left, from, right - left, 1, to, y, end - to, 1);
    }
  },

  // a beam spreads up a face as it spreads across the floor: from the foot up to the light's height,
  // and above that as far as it's widened sideways getting there (its cone), fading off over
  // LIGHTING.faceBeamSoft. a face's light is its foot's stretched up it, so a flashlight held along a
  // wall lit its face to the top with the brightest of its light, right by it: a lit block in a corner.
  // lamps (no cone) are lampsUpFaces()'s. done: faceLight()'s faces of each square
  beamsUpFaces(ctx, done, cell) {
    const beams = done.filter((d) => d.s.l.cone !== null && !d.s.l.pool && !(d.s.l.length > 0));
    if (!beams.length) return;
    // alpha 1 above the line (0) to none at it, moved down to each column's line
    const soft = LIGHTING.faceBeamSoft / cell;
    const fade = ctx.createLinearGradient(0, -soft, 0, 0);
    fade.addColorStop(0, '#000');
    fade.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = fade;
    for (const { s, b, x0, x1, y0, y1, px, py } of beams) {
      const { l } = s;
      const spread = Math.tan(Math.min(l.cone, radians(170)) / 2);
      for (let c = px(x0); c < px(x1); c++) {
        const x = s.x0 + (c - s.sx + 0.5) * cell;
        const line = s.sy + (b.y1 - l.z - Math.hypot(x - l.x, b.y1 - l.y) * spread - s.y0) / cell;
        if (line <= py(y0)) continue;
        ctx.setTransform(1, 0, 0, 1, 0, line);
        ctx.fillRect(c, py(y0) - line, 1, Math.min(line, py(y1)) - py(y0));
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  },

  // a lamp's light fades off up a tall face, from LIGHTING.faceFade of the way up its reach to none at the end of
  // it. its foot's light went up at full strength to the edge of the lamp's square, and stopped there in a hard line
  lampsUpFaces(ctx, done, cell) {
    ctx.globalCompositeOperation = 'destination-out';
    for (const { s, b, x0, x1, y0, y1, px, py } of done) {
      if (s.l.cone !== null || s.l.pool) continue;
      const from = b.y1 - (b.y1 - s.y0) * LIGHTING.faceFade;
      if (y0 >= from) continue;
      const fade = ctx.createLinearGradient(0, py(s.y0), 0, py(s.y0) + (from - s.y0) / cell);
      for (const [at, a] of [[0, 1], [0.25, 0.84], [0.5, 0.5], [0.75, 0.16], [1, 0]]) fade.addColorStop(at, `rgba(0, 0, 0, ${a})`);
      ctx.fillStyle = fade;
      ctx.fillRect(px(x0), py(y0), px(x1) - px(x0), py(Math.min(from, y1)) - py(y0));
    }
  },

  // drawOwnLights()'s squares, each { l, reach, x0, y0 (world px of its top left), size, sx, sy (its
  // slot), soft (light px its shadows are softened over, or null for LIGHTING's softness and
  // wallSoftness) }
  drawOwnBatch(f, squares, boxes, things, shade) {
    const { cell } = f;
    // each square's own softness, as cutShadows()'s areas, if any has one (or null: all the same)
    const softAreas = (normal, list = squares) => (squares.some((s) => s.soft) ? list.map((s) => ({ x: s.sx, y: s.sy, w: s.size, h: s.size, soft: s.soft ?? normal })) : null);
    // how much of light l lights thing t's front (facing())
    const facingLamp = (light, t) => {
      const l = Cliffs.below(this.on, light, t)?.lamp ?? light;
      const dx = l.x - t.foot.x;
      const dy = l.y - t.foot.y;
      const up = l.owner === t.owner ? 1 : Math.sin(Math.atan2(l.z, Math.hypot(dx, dy)));
      return this.facing(t, dx, dy, up);
    };
    const one = this.canvases.one;
    const mask = this.canvases.mask;
    const w = Math.max(...squares.map((s) => s.sx + s.size)) + 1;
    const h = Math.max(...squares.map((s) => s.sy + s.size)) + 1;
    for (const c of [one, mask]) {
      fitCanvas(c, w, h);
      c.ctx.setTransform(1, 0, 0, 1, 0, 0);
      c.ctx.globalCompositeOperation = 'source-over';
      c.ctx.globalAlpha = 1;
      c.ctx.clearRect(0, 0, w, h);
    }
    const oc = one.ctx;
    const mc = mask.ctx;
    // ctx kept to square s's slot, in world positions there. restore() after
    const into = (ctx, s) => {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.beginPath();
      ctx.rect(s.sx, s.sy, s.size, s.size);
      ctx.clip();
      ctx.setTransform(1 / cell, 0, 0, 1 / cell, s.sx - s.x0 / cell, s.sy - s.y0 / cell);
    };
    // spotlights' gobos in their colours first, side by side, so the tints canvas is done before it's read
    const pools = squares.filter((s) => s.l.pool);
    let along = 0;
    for (const s of pools) {
      s.at = along;
      along += lightGobo(s.l).w;
    }
    if (pools.length) {
      fitCanvas(this.canvases.tints, along, Math.max(...pools.map((s) => lightGobo(s.l).h)));
      for (const s of pools) this.tinted(lightGobo(s.l), [this.stored(s.l.rgb)], s.at);
    }
    const all = { w, h };
    let walls = false;
    for (const s of squares) {
      into(oc, s);
      oc.globalCompositeOperation = 'lighter';
      if (s.l.pool) this.drawPool(oc, s.l, s.at);
      else this.drawLight(oc, s.l, true);
      oc.restore();
      if (!s.l.shadows) continue;
      into(mc, s);
      walls = this.fillBoxShadows(mc, boxes, s.l, null) || walls;
      walls = Cliffs.lampShade(mc, this.on, s.l) || walls; // cliffs.js
      mc.restore();
    }
    // buildings' silhouettes block all of it too
    walls = this.buildingsInto(mask, w, h, (ctx) => {
      let any = false;
      for (const s of squares) {
        if (!s.l.shadows) continue;
        into(ctx, s);
        // its square's all that's used of it (into())
        const square = { x0: s.x0, y0: s.y0, x1: s.x0 + s.size * cell, y1: s.y0 + s.size * cell };
        for (const t of things) {
          if (!t.blocks || t.owner === s.l.owner || Math.hypot(t.foot.x - s.l.x, t.foot.y - s.l.y) >= s.reach + t.box.w / 2) continue;
          any = this.layShadow(ctx, t, this.awayFrom(s.l, t), cell, square) || any;
        }
        ctx.restore();
      }
      return any;
    }) || walls;
    // beams cut to their soft sides. bars' masks are all drawn first, in the same slots of a canvas of
    // their own, so it's only read once it's done
    const beams = squares.filter((s) => s.l.cone !== null && !s.l.pool);
    const bars = oc.createConicGradient ? beams.filter((s) => beamEnds(s.l).length > 1) : [];
    if (bars.length) {
      const sides = (this.canvases.beams ??= this.sheet());
      fitCanvas(sides, w, h);
      const bc = sides.ctx;
      bc.setTransform(1, 0, 0, 1, 0, 0);
      bc.globalCompositeOperation = 'source-over';
      bc.globalAlpha = 1;
      bc.clearRect(0, 0, w, h);
      for (const s of bars) {
        into(bc, s);
        this.barMask(bc, s.l);
        bc.restore();
      }
    }
    for (const s of beams) {
      into(oc, s);
      this.cutBeam(oc, s.l, { canvas: this.canvases.beams?.canvas, x: s.sx, y: s.sy, w: s.size, h: s.size });
      oc.restore();
    }
    // the light before hills are in its way, for things down below them
    let open = null;
    if (Cliffs.on(this.on) && squares.some((s) => s.l.shadows && Cliffs.meets(this.on, s.l))) {
      open = this.canvases.open ??= this.sheet();
      fitCanvas(open, w, h);
      open.ctx.setTransform(1, 0, 0, 1, 0, 0);
      open.ctx.globalCompositeOperation = 'copy';
      open.ctx.drawImage(one.canvas, 0, 0, w, h, 0, 0, w, h);
    }
    if (Cliffs.on(this.on)) Cliffs.lampFaces(oc, (this.canvases.cliffs ??= this.sheet()), squares, cell, this.on); // cliffs.js
    // faces start from the light at their foot before any shadows (faceLight())
    const unlit = this.canvases.unlit;
    if (boxes.some((b) => b.tile && b.face < b.y1)) {
      fitCanvas(unlit, w, h);
      unlit.ctx.setTransform(1, 0, 0, 1, 0, 0);
      unlit.ctx.globalCompositeOperation = 'copy';
      unlit.ctx.drawImage(one.canvas, 0, 0, w, h, 0, 0, w, h);
    }
    if (walls) this.cutShadows(oc, mask, all, 1, 0, 0, cell, softAreas(LIGHTING.wallSoftness), LIGHTING.wallSoftness);
    this.faceLight(oc, squares, boxes, cell, unlit);
    oc.setTransform(1, 0, 0, 1, 0, 0);
    for (const s of pools) {
      const square = { x0: s.x0, y0: s.y0, x1: s.x0 + s.size * cell, y1: s.y0 + s.size * cell };
      for (const b of this.tallTops) {
        const r = this.lightRect(square, s.x0, s.y0, s.sx, s.sy, cell, b.x0, b.y0, b.x1, b.face);
        if (r) oc.clearRect(r.x, r.y, r.w, r.h);
      }
    }
    this.climbedLight(oc, squares, boxes, cell);
    const sc = this.stripsCtx;
    // the fronts their shadows climb and beams shine on get their light from here on (frontsLit())
    const none = { x: 0, y: 0 };
    // is there a building between light s and thing t? then it's in its shadow as it's always been
    const shut = (s, t) => things.some((b) => b.blocks && b !== t && b.owner !== s.l.owner && Cliffs.hides({ x: s.l.x, deep: s.l.y, see: 0, from: 0 }, t.foot.x, t.foot.y, [{ x0: b.foot.x - b.width / 2, x1: b.foot.x + b.width / 2, y0: b.foot.y - b.deep, y1: b.foot.y, h: 1 }]) > -Infinity);
    const groups = squares.map((s) => {
      const { l } = s;
      s.near = things.filter((t) => Math.hypot(t.foot.x - l.x, t.foot.y - l.y) < s.reach + t.box.w / 2);
      return {
        ox: s.x0 - s.sx * cell, oy: s.y0 - s.sy * cell, area: { x: s.sx, y: s.sy, w: s.size, h: s.size }, owner: l.owner, near: s.near, casters: shade > 0 && l.shadows ? s.near : [],
        beam: l.cone !== null && !l.pool && !l.window && !(l.length > 0) ? l : null,
        along: (t) => this.awayFrom(l, t), amount: (t) => facingLamp(l, t), nudge: () => none, soft: s.soft ?? LIGHTING.softness,
        open: open?.canvas, below: (t) => {
          const down = open && Cliffs.below(this.on, l, t);
          return down && !shut(s, t) ? down : null;
        },
      };
    });
    const fronts = this.frontsLit(one.canvas, groups, cell);
    const order = new Map(things.map((t, i) => [t, i]));
    for (const [n, s] of squares.entries()) {
      const l = s.l;
      const area = { x: s.sx, y: s.sy, w: s.size, h: s.size };
      for (const t of s.near) {
        if (groups[n].got.has(t)) continue;
        // a building's own lights (windows, signs) shine out of it, not onto its wall
        if (t.shadow === 'box' && t.owner === l.owner) continue;
        // (one below the hill by the light on its middle, as much as it's seen over the brink)
        const down = groups[n].below(t);
        const up = down?.up ?? 0;
        if (down) this.sample(sc, open.canvas, s.x0 - s.sx * cell, s.y0 - s.sy * cell, cell, t, order.get(t), 0, -Math.round(t.height / 2 / cell), facingLamp(l, t) * down.seen * up, area);
        this.sample(sc, one.canvas, s.x0 - s.sx * cell, s.y0 - s.sy * cell, cell, t, order.get(t), 0, 0, facingLamp(l, t) * (1 - up), area);
      }
    }
    this.flushSamples();
    if (shade > 0) {
      const lit = squares.filter((s) => s.l.shadows);
      let any = false;
      const sprites = this.shadowsInto(mask, w, h);
      for (const s of squares) {
        const l = s.l;
        if (!l.shadows) continue;
        into(sprites.ctx, s);
        // its square's all that's used of it (into())
        const square = { x0: s.x0, y0: s.y0, x1: s.x0 + s.size * cell, y1: s.y0 + s.size * cell };
        for (const t of s.near) {
          if (t.owner === l.owner || t.shadow !== 'sprite') continue;
          any = this.layShadow(sprites.ctx, t, this.awayFrom(l, t), cell, square) || any;
        }
        any = this.layShots(sprites.ctx, f.shots, (height) => this.awayFrom(l, { height: Math.max(1, height) }), cell, square, l.owner) || any;
        sprites.ctx.restore();
      }
      const box = (s) => ({ x0: s.x0, y0: s.y0, x1: s.x0 + s.size * cell, y1: s.y0 + s.size * cell });
      // (and cliffs' faces, cliffs.js)
      const standing = new Map(lit.map((s) => [s, [...boxes, ...Cliffs.faces(this.on, s.l)]]));
      const faces = new Map(lit.map((s) => [s, this.faceRects(standing.get(s), box(s), s.x0, s.y0, s.sx, s.sy, cell)]));
      const tops = lit.flatMap((s) => this.wallTops(boxes, box(s), s.x0, s.y0, s.sx, s.sy, cell));
      if (any) this.cutShadows(oc, sprites.done(), all, shade, 0, 0, cell, softAreas(LIGHTING.softness), LIGHTING.softness, [...tops, ...[...faces.values()].flat()]);
      // and up the faces they reach, cut into each light's faces that got any. on the mask itself: a few
      // copies, where a second go on the GPU cost more than they did
      const onWalls = { ctx: mask.ctx, done: () => mask };
      const up = [];
      for (const s of lit) {
        if (!faces.get(s).length) continue;
        const b = box(s);
        const walls = standing.get(s).filter((o) => o.tile && o.face < o.y1 && o.x1 > b.x0 && o.x0 < b.x1 && o.y1 > b.y0 && o.face < b.y1);
        let got = false;
        const margin = Math.ceil((s.soft ?? LIGHTING.softness) * 4 + 1) * cell;
        into(onWalls.ctx, s);
        for (const t of s.near) {
          if (t.owner !== s.l.owner && t.shadow === 'sprite') got = this.layWallShadow(onWalls.ctx, t, this.awayFrom(s.l, t), cell, walls, margin) || got;
        }
        onWalls.ctx.restore();
        if (got) up.push({ rects: faces.get(s), soft: s.soft });
      }
      if (up.length) this.cutShadows(oc, onWalls.done(), all, shade, 0, 0, cell, up.map((u) => ({ ...boundsOf(u.rects), soft: u.soft ?? undefined })), LIGHTING.softness, null, up.flatMap((u) => u.rects));
    }
    this.frontsShaded(fronts, shade, cell, f);
    Pits.lampsIn(this.on, squares, one, this.canvases.unlit, this.canvases.drop, w, h, cell, into); // pits.js
    const lc = this.canvases.light.ctx;
    lc.setTransform(1, 0, 0, 1, 0, 0);
    lc.globalCompositeOperation = 'lighter';
    for (const s of squares) lc.drawImage(one.canvas, s.sx, s.sy, s.size, s.size, (s.x0 - f.ox) / cell, (s.y0 - f.oy) / cell, s.size, s.size);
    this.castShrubs(f, squares, boxes, shade, all, into); // lightplants.js
  },

  // the halos of the lights on things that are drawn (drawThings()), each worked out on the light map's
  // own pixels in a slot of the halos canvas, packed in rows 2 px apart. a Map of light to { sx, sy (its
  // slot), x, y (where it goes, light px), w, h }
  haloSlots(f, things, lights) {
    const { cell } = f;
    const owners = new Set(things.filter((t) => t.slot).map((t) => t.owner));
    const slots = new Map();
    const W = 1024;
    let sx = 1;
    let sy = 1;
    let rowH = 0;
    for (const l of lights) {
      if (!owners.has(l.owner) || l.glow <= 0 || l.glowSize <= 0) continue;
      const r = l.glowSize + l.length / 2;
      const lx = l.glowX ?? l.x;
      const x = Math.max(0, Math.floor((lx - r - f.ox) / cell) - 1);
      const up = l.up ?? l.z;
      const y = Math.max(0, Math.floor((l.y - up - r - f.oy) / cell) - 1);
      const w = Math.min(f.cols, Math.ceil((lx + r - f.ox) / cell) + 1) - x;
      const h = Math.min(f.rows, Math.ceil((l.y - up + r - f.oy) / cell) + 1) - y;
      if (w <= 0 || h <= 0 || w + 2 > W) continue;
      if (sx + w + 1 > W) {
        sx = 1;
        sy += rowH + 2;
        rowH = 0;
      }
      slots.set(l, { sx, sy, x, y, w, h });
      sx += w + 2;
      rowH = Math.max(rowH, h);
    }
    const c = this.canvases.halos;
    fitCanvas(c, W, sy + rowH + 2);
    const hc = c.ctx;
    hc.setTransform(1, 0, 0, 1, 0, 0);
    hc.globalAlpha = 1;
    hc.globalCompositeOperation = 'source-over';
    hc.clearRect(0, 0, W, sy + rowH + 2);
    for (const [l, s] of slots) {
      hc.save();
      hc.beginPath();
      hc.rect(s.sx, s.sy, s.w, s.h);
      hc.clip();
      // the world moved so the light px at s.x, s.y lands on the slot's corner
      hc.setTransform(1 / cell, 0, 0, 1 / cell, s.sx - s.x - f.ox / cell, s.sy - s.y - f.oy / cell);
      hc.globalCompositeOperation = 'lighter';
      this.drawHalo(hc, l);
      hc.restore();
    }
    return slots;
  },
});
