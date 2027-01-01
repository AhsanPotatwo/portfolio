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
// shadow of its own, on the ground and the grass but not on itself.
// shortcut: shrubs' shadows are only from the sun and moon. from lamps, each light's square would need the ground
// twice, with them and without

const PLANT_LIGHT = {
  // how high up (art px) all of a shrub takes its light from with the sun behind it
  solid: 20,
  // how much brighter a shrub's sunny side is, and how much darker its other one
  relief: 0.22,
  // a shrub's shadow: how far back its base goes, how much of its picture is its base seen from above rather than
  // height, and half how wide it is, art px
  base: { deep: 10, top: 5, half: 8 },
  // how much of the light it blocks, times what anything else does: some gets through its leaves
  leafy: 0.6,
  // how much of it has to have grown back for it to have one
  grown: 0.4,
};

Object.assign(Lighting, {
  // are map's plants lit this way now? levels that leave people out of the light have nothing to sort them in with
  plantsLit(map) {
    return Boolean(this.onGpu && Graphics.now.people && map === worldMap && Plants.ups.bytes); // graphics.js
  },

  // the sunlight (the sun canvas) shrubs' shadows take off the ground, onto f.shrubs. away is how far along the ground
  // a px of height's shadow goes, and shade how much of the light it blocks
  castShrubs(f, away, shade, world) {
    const beds = shade > 0 && this.plantsLit(f.map) ? Plants.shown.filter((bed) => bed.plant.grows === 'shrub' && Plants.grown(bed) > PLANT_LIGHT.grown) : [];
    if (!beds.length) return;
    const { sun, mask } = this.canvases;
    const size = { w: f.cols, h: f.rows };
    const m = mask.ctx;
    world(m);
    m.globalAlpha = 1;
    m.globalCompositeOperation = 'lighter';
    const { deep, top, half } = PLANT_LIGHT.base;
    // never quite along its own line, where it'd have no width
    const ay = Math.abs(away.y) < 0.05 ? 0.05 : away.y;
    for (const bed of beds) {
      const img = Plants.still(bed.type);
      const { canvas } = img;
      canvas.stamp ??= 0; // it stays the same, so it's only sent over once
      const each = canvas.width / img.width;
      const px = ART_SCALE / each;
      const left = ((bed.x0 + bed.x1 - img.width) / 2) * ART_SCALE;
      const up = (img.height - SHRUB_FRONT - top) * ART_SCALE;
      const foot = (bed.y1 - SHRUB_FRONT) * ART_SCALE;
      m.drawProjected(canvas, 0, 0, canvas.width, up / px, 0, 0, [px, -away.x * px, left + away.x * up, 0, -ay * px, foot + ay * up, 0, 0, 1], { x: 0, y: -deep * ART_SCALE, mid: canvas.width / 2, half: half * each });
    }
    const left = (this.canvases.shrubsLeft ??= this.sheet());
    f.shrubs = (this.canvases.shrubs ??= this.sheet());
    for (const c of [left, f.shrubs]) this.copyLight(c, sun, size);
    this.cutShadows(left.ctx, mask, size, shade * PLANT_LIGHT.leafy, f.ox, f.oy, f.cell);
    f.shrubs.ctx.globalCompositeOperation = 'difference';
    f.shrubs.ctx.drawImage(left.canvas, 0, 0, size.w, size.h, 0, 0, size.w, size.h);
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
          lc.drawImage(f.lain.canvas, x / f.cell, top / f.cell, w / f.cell, h / f.cell, x * k, top * k, w * k, h * k);
        }
      }
    };
  },
});
