// the light on plants (plants.js), part of Lighting (lighting.js has the overview). only on the graphics card.
//
// the light map's what reaches the ground, and plants stand up off it: multiplied by what was behind them on the
// screen, a shadow lay across grass and bushes as if they were painted on the floor. so each of their px takes the
// light from where its stem's rooted instead (Plants.ups is how far up it each one is), and moved along the way the
// sun's going by its height, as the light that gets to it would have landed that much further on. a shadow goes up
// the blades it reaches, their tips come out of the far end of it, and it has the grass's edge, not a straight one.
// they're put on in their bands, in among the people and things by where they stand, so the light on someone's
// legs never shows on the bush in front of them.
//
// a shrub's solid, so what's seen of it is its front: with the sun behind it, the shadow of whoever's behind it is
// on its far side, out of sight (solid). it's brighter on the side the sun's on and darker on the other, and has a
// shadow of its own, on the ground and the grass but not on itself: what it takes off the light is kept apart
// (f.shrubs), and shrubs are lit from the light map without it.
// (grass and flowers had them too for a day, and it looked a mess)
// shortcut: shrubs' shadows stop at walls rather than going up them

const PLANT_LIGHT = {
  // how high up (art px) all of a shrub takes its light from with the sun behind it
  solid: 20,
  // how much brighter a shrub's sunny side is, and how much darker its other one
  relief: 0.22,
  // a shrub's shadow: how far back its base goes, how much of its picture is its base seen from above rather than
  // height, half how wide it is, how much at the top is left out (narrower leaves, which poked out of the end of
  // its shadow as a point), and how tall the rest is stretched to stand, art px
  base: { deep: 10, top: 5, half: 10.5, skip: 13, tall: 18 },
  // how much of the light it blocks, times what anything else does: some gets through its leaves
  leafy: 0.85,
  // how much of it has to have grown back for it to have one
  grown: 0.4,
};

Object.assign(Lighting, {
  // are map's plants lit this way now? levels that leave people out of the light have nothing to sort them in with
  plantsLit(map) {
    return Boolean(this.onGpu && Graphics.now.people && map === worldMap && Plants.ups.bytes); // graphics.js
  },

  castingShrubs: () => Plants.shown.filter((bed) => bed.plant.grows === 'shrub' && Plants.grown(bed) > PLANT_LIGHT.grown),

  // lays shrub bed's shadow on m (in world positions): away is how far along the ground a px of its height goes, if
  // it's the sun's, and l the light if it's a lamp's
  layShrub(m, bed, away, l = null) {
    const img = Plants.still(bed.type);
    const { canvas } = img;
    canvas.stamp ??= 0; // it stays the same, so it's only sent over once
    const { deep, top, half, skip, tall } = PLANT_LIGHT.base;
    const each = canvas.width / img.width;
    const px = ART_SCALE / each;
    const left = ((bed.x0 + bed.x1 - img.width) / 2) * ART_SCALE;
    const up = (img.height - SHRUB_FRONT - top) * ART_SCALE;
    const foot = (bed.y1 - SHRUB_FRONT) * ART_SCALE;
    // as much of one of things()'s as where its shadow goes is worked out from
    const box = { x: bed.x0 * ART_SCALE, y: foot - img.height * ART_SCALE, w: (bed.x1 - bed.x0) * ART_SCALE, h: img.height * ART_SCALE };
    const thing = { height: tall * ART_SCALE, box, foot: { x: box.x + box.w / 2, y: foot - (deep * ART_SCALE) / 2 } };
    const { x, y } = thing.foot;
    const lamp = l && this.awayFrom(l, thing); // lightshadows.js
    let a = lamp ? lamp(x, y) : away;
    if (!a) return false;
    const from = lamp ? this.shadowFrom(lamp.light, thing, a, x, y) : null;
    // never quite along its own line, where it'd have no width and go out (drawProjected() sees to that with a lamp)
    if (!from) a = { x: a.x, y: a.y < 0 ? Math.min(a.y, -0.02) : Math.max(a.y, 0.02) };
    // as layShadow()'s, in perspective from there
    const taller = (tall * ART_SCALE) / (up - skip * ART_SCALE);
    const k = from ? taller / from.z : 0;
    const wx = from ? from.x * k : -a.x * taller;
    const wy = from ? from.y * k : -a.y * taller;
    m.drawProjected(canvas, 0, skip * each, canvas.width, up / px - skip * each, 0, skip * each, [px, wx * px, left - wx * up, 0, wy * px, foot - wy * up, 0, k * px, 1 - k * up], { x: 0, y: -deep * ART_SCALE, mid: canvas.width / 2, half: half * each });
    return true;
  },

  // c ({ canvas, ctx }) is made the light on `from` that the shadows on mask keep off, and the mask's cleared
  keptOff(c, from, mask, size, amount) {
    this.copyLight(c, from, size);
    const { ctx } = c;
    ctx.globalCompositeOperation = 'destination-in';
    ctx.globalAlpha = amount;
    ctx.filter = `blur(${LIGHTING.softness}px)`;
    ctx.drawImage(mask.canvas, 0, 0, size.w, size.h, 0, 0, size.w, size.h);
    ctx.filter = 'none';
    ctx.globalAlpha = 1;
    const m = mask.ctx;
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.clearRect(0, 0, size.w, size.h);
  },

  // the sunlight (the sun canvas) shrubs' shadows take off the ground. away is how far along the ground a px of
  // height's shadow goes, and shade how much of the light it blocks
  castShrubsSun(f, away, shade, world) {
    if (!(shade > 0) || !this.plantsLit(f.map)) return;
    const { sun, mask } = this.canvases;
    const size = { w: f.cols, h: f.rows };
    const beds = this.castingShrubs();
    if (!beds.length) return;
    const m = mask.ctx;
    world(m);
    m.globalAlpha = 1;
    m.globalCompositeOperation = 'lighter';
    for (const bed of beds) this.layShrub(m, bed, away);
    f.shrubs = (this.canvases.shrubs ??= this.sheet());
    this.keptOff(f.shrubs, sun, mask, size, shade * PLANT_LIGHT.leafy);
  },

  // and what they take off the lamps' light, each in its own square of the `one` canvas (size), from
  // drawOwnBatch(), which has into()
  castShrubs(f, squares, boxes, shade, size, into) {
    if (!(shade > 0) || !this.plantsLit(f.map)) return;
    const { one, mask } = this.canvases;
    const { cell } = f;
    const shrubs = this.castingShrubs();
    if (!shrubs.length) return;
    const m = mask.ctx;
    const got = [];
    for (const s of squares) {
      const { l } = s;
      if (!l.shadows) continue;
      const near = shrubs.filter((bed) => Math.hypot(((bed.x0 + bed.x1) / 2) * ART_SCALE - l.x, bed.y1 * ART_SCALE - l.y) < s.reach);
      if (!near.length) continue;
      into(m, s);
      m.globalAlpha = 1;
      m.globalCompositeOperation = 'lighter';
      let any = false;
      for (const bed of near) any = this.layShrub(m, bed, null, l) || any;
      m.restore();
      if (!any) continue;
      got.push(s);
      // they're too low to get far up a wall
      m.setTransform(1, 0, 0, 1, 0, 0);
      const square = { x0: s.x0, y0: s.y0, x1: s.x0 + s.size * cell, y1: s.y0 + s.size * cell };
      for (const r of [...this.faceRects(boxes, square, s.x0, s.y0, s.sx, s.sy, cell), ...this.wallTops(boxes, square, s.x0, s.y0, s.sx, s.sy, cell)]) m.clearRect(r.x, r.y, r.w, r.h);
    }
    if (!got.length) return;
    const kept = (this.canvases.lampShrubs ??= this.sheet());
    this.keptOff(kept, one, mask, size, shade * PLANT_LIGHT.leafy);
    const to = (this.canvases.shrubs ??= this.sheet());
    const { ctx } = to;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    // (the first to, with no sun)
    if (!f.shrubs) {
      fitCanvas(to, f.cols, f.rows);
      ctx.clearRect(0, 0, f.cols, f.rows);
      f.shrubs = to;
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const s of got) ctx.drawImage(kept.canvas, s.sx, s.sy, s.size, s.size, (s.x0 - f.ox) / cell, (s.y0 - f.oy) / cell, s.size, s.size);
  },

  copyLight(to, from, { w, h }) {
    fitCanvas(to, w, h);
    const { ctx } = to;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'copy';
    ctx.drawImage(from.canvas, 0, 0, w, h, 0, 0, w, h);
  },

  // the light map with shrubs' shadows on it, or as it is with none. shrubs are lit from the one without
  shrubbed(f) {
    const { light } = this.canvases;
    if (!f.shrubs) return light;
    const to = (this.canvases.shrubbed ??= this.sheet());
    const size = { w: f.cols, h: f.rows };
    this.copyLight(to, light, size);
    const { ctx } = to;
    ctx.globalCompositeOperation = 'difference';
    ctx.drawImage(f.shrubs.canvas, 0, 0, size.w, size.h, 0, 0, size.w, size.h);
    ctx.globalCompositeOperation = 'lighten';
    ctx.fillStyle = this.stored(LIGHTING.floor);
    ctx.fillRect(0, 0, size.w, size.h);
    ctx.globalCompositeOperation = 'source-over';
    return to;
  },

  // lays the light on the plants onto the sharp light map (lc), for drawThings(): gives a function that does the
  // bands standing further up the screen than y that aren't down yet
  plantLayer(f, lc) {
    const bands = f.walls && this.plantsLit(f.map) ? Plants.bands.filter((b) => b.h) : [];
    const k = f.sharp / f.cell;
    // the sun's way counts for less the darker it is, as by lamps the light's from all over
    const day = f.sun ? 1 - this.darkness : 0;
    const { away, toward } = f.sun ?? { away: { x: 0, y: 0 }, toward: { x: 0, y: 0 } };
    const long = Math.hypot(away.x, away.y) || 1;
    const how = {
      // art px to light px
      each: ART_SCALE / f.cell,
      size: { w: f.cols, h: f.rows },
      shift: { x: away.x * day, y: away.y * day },
      // how much the sun's behind them
      behind: Math.max(0, Math.min(1, (2 * away.y) / long)),
      solid: PLANT_LIGHT.solid,
      relief: { x: toward.x * PLANT_LIGHT.relief * day, y: toward.y * PLANT_LIGHT.relief * day },
      dark: 1 - day,
    };
    let laid = 0;
    return (y) => {
      for (; laid < bands.length && bands[laid].y < y; laid++) {
        const b = bands[laid];
        const at = { x: (b.x * ART_SCALE - f.ox) * k, y: (b.top * ART_SCALE - f.oy) * k, w: b.w * ART_SCALE * k, h: b.h * ART_SCALE * k };
        lc.setTransform(1, 0, 0, 1, 0, 0);
        lc.globalAlpha = 1;
        lc.globalCompositeOperation = 'source-over';
        lc.drawRooted(f.lain.canvas, Plants.ups, b, at, how, f.shrubs ? 1 : 0);
        if (f.shrubs) lc.drawRooted(this.canvases.light.canvas, Plants.ups, b, at, how, 2);
        // and the walls in front of them have theirs back, as they're drawn back over them (Plants.things())
        const box = { x0: b.x * ART_SCALE, y0: b.top * ART_SCALE, x1: (b.x + b.w) * ART_SCALE, y1: b.end };
        for (const r of f.map.wallsInFront(box, b.end - 1)) { // tilemap.js
          const [x, top, w, h] = [r.x0 - f.ox, r.y0 - f.oy, r.x1 - r.x0, r.y1 - r.y0];
          lc.drawImage(f.shone.canvas, x / f.cell, top / f.cell, w / f.cell, h / f.cell, x * k, top * k, w * k, h * k);
        }
      }
    };
  },
});
