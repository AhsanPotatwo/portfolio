// what's drawn into the light every frame on the levels that use a light map again (lightEvery and lightParts in
// graphics.js): lights that move about (a car's headlights, what people hold), and on levels where people aren't in
// the light map, everything's glowing paint. worked into a light map a few frames old, they trailed after what they're on

// the glowing part of a picture, ready to draw: { bloom (its glow round it, a px wider all round, null if it can't be
// read), box (where anything glows in any frame, art px of a frame) }. kept per picture
const LIVE_GLOWS = new WeakMap();

function liveGlow(art) {
  const { canvas } = art.img;
  const was = LIVE_GLOWS.get(art);
  if (was && was.from === canvas && was.stamp === canvas.stamp) return was;
  const { w, h } = frameSize(art);
  const s = canvas.width / art.img.width;
  const make = (wide, tall) => {
    const c = document.createElement('canvas');
    c.width = wide;
    c.height = tall;
    return c.getContext('2d', { willReadFrequently: true });
  };
  const plain = make((w + 2) * art.frames, h + 2);
  plain.imageSmoothingEnabled = false;
  for (let i = 0; i < art.frames; i++) plain.drawImage(canvas, s * i * w, 0, s * w, s * h, i * (w + 2) + 1, 1, w, h);
  const { data } = plain.getImageData(0, 0, plain.canvas.width, h + 2);
  const box = { x0: w, y0: h, x1: 0, y1: 0 };
  for (let i = 3; i < data.length; i += 4) {
    if (!data[i]) continue;
    const at = (i - 3) / 4;
    const x = (at % plain.canvas.width) % (w + 2) - 1;
    const y = Math.floor(at / plain.canvas.width) - 1;
    box.x0 = Math.min(box.x0, x);
    box.x1 = Math.max(box.x1, x + 1);
    box.y0 = Math.min(box.y0, y);
    box.y1 = Math.max(box.y1, y + 1);
  }
  // the same bloom drawThings() gives it, only round it
  const bloom = make(plain.canvas.width, h + 2);
  bloom.globalCompositeOperation = 'lighter';
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    bloom.globalAlpha = dx && dy ? 0.15 : 0.3;
    bloom.drawImage(plain.canvas, dx, dy);
  }
  bloom.globalAlpha = 1;
  bloom.globalCompositeOperation = 'destination-out';
  bloom.drawImage(plain.canvas, 0, 0);
  const glow = { from: canvas, stamp: canvas.stamp, bloom: bloom.canvas, box };
  LIVE_GLOWS.set(art, glow);
  return glow;
}

Object.assign(Lighting, {
  // the LIGHT_SOURCES drawn live on level
  liveSources(level) {
    return !level.people ? ['carried', 'held', 'poles', 'burning'] : level.lightEvery > 1 ? ['carried'] : [];
  },

  // the lights that are live on map now, frame f's own swapped for them (rain.js and surface.js mirror those)
  freshLights(f, map, level, view) {
    f.live = this.liveSources(level).flatMap((name) => LIGHT_SOURCES[name](map, view)).filter((l) => {
      const reach = l.radius + l.length / 2;
      return (l.glow > 0 || l.rgb.some((c) => c > 0)) && l.x + reach > view.left && l.x - reach < view.right && l.y + reach > view.top && l.y - reach < view.bottom + l.z;
    });
    for (const l of f.live) l.live = true;
    if (f.live.length || f.lights.some((l) => l.live)) f.lights = f.lights.filter((l) => !l.live).concat(f.live);
  },

  // f's light map with the live lights over it, for compose(): { canvas, x, y }
  lightNow(f) {
    if (!f.live?.length) return { canvas: f.lightCanvas };
    const w = f.cols * f.sharp;
    const h = f.rows * f.sharp;
    const now = (this.canvases.live ??= lightCanvas());
    fitCanvas(now, w, h);
    const c = now.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'copy';
    c.imageSmoothingEnabled = false;
    c.drawImage(f.lightCanvas, 0, 0, w, h, 0, 0, w, h);
    const k = f.sharp / f.cell;
    c.setTransform(k, 0, 0, k, -f.ox * k, -f.oy * k);
    // it's rolled off towards white already, which adding with 'screen' carries on doing
    c.globalCompositeOperation = 'screen';
    const { headroom } = this;
    this.headroom = 1;
    try {
      for (const l of f.live) this.drawUnshadowed(c, l, f.map, f.cell, 'live', lightCanvas);
    } finally {
      this.headroom = headroom;
    }
    return now;
  },

  // their halos, straight onto the game, on its art's px
  drawLiveHalos(ctx, f) {
    const lights = (f.live ?? []).filter((l) => l.glow > 0 && l.glowSize > 0);
    if (!lights.length) return;
    const now = (this.canvases.liveHalos ??= lightCanvas());
    const px = ART_SCALE;
    let along = 0;
    const slots = lights.map((l) => {
      const r = Math.ceil((l.glowSize + l.length / 2) / px) + 1;
      const slot = { l, r, at: along, x: Math.round((l.glowX ?? l.x) / px), y: Math.round((l.y - (l.up ?? l.z)) / px) };
      along += r * 2;
      return slot;
    });
    const tall = Math.max(...slots.map((s) => s.r * 2));
    fitCanvas(now, along, tall);
    const c = now.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, along, tall);
    for (const s of slots) {
      c.setTransform(1 / px, 0, 0, 1 / px, s.at + s.r - s.x, s.r - s.y);
      this.drawHalo(c, s.l);
    }
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(1, f.settings.lightGlow / 100);
    for (const s of slots) ctx.drawImage(now.canvas, s.at, 0, s.r * 2, s.r * 2, (s.x - s.r) * px, (s.y - s.r) * px, s.r * 2 * px, s.r * 2 * px);
    ctx.restore();
  },

  // glowing paint, what windows show and fire straight onto the game, on levels where people aren't in the light map.
  // whatever stands in front of it is taken out of it
  drawPaint(ctx, f) {
    const view = gameCamera.view();
    const inView = (b) => b.x < view.right && b.x + b.w > view.left && b.y < view.bottom && b.y + b.h > view.top;
    const meets = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    const map = f.map;
    const everything = { left: -Infinity, right: Infinity, top: -Infinity, bottom: Infinity };
    const cars = SoundBlocks.carried(map).filter((o) => OBJECT_TYPES[o.type].standing).map((obj) => {
      const type = OBJECT_TYPES[obj.type];
      const size = artDrawnSize(getArt(type.image, 'object', type.name)) ?? { w: 0, h: 0 };
      const foot = { x: (obj.col + type.width / 2) * TILE, y: (obj.row + type.height) * TILE };
      return { owner: obj, foot, feet: foot.y, box: { x: foot.x - size.w / 2, y: foot.y - size.h, w: size.w, h: size.h }, draw: () => map.drawObject(obj, everything) };
    }).filter((o) => inView(o.box));
    // who and what's moving, in front of things or not
    const movers = [player, ...enemies, ...npcs].filter((c) => !c.dead).map((c) => {
      const { w, h } = characterDrawnSize(c.settings) ?? c;
      const feet = c.y + c.h / 2;
      return { feet, box: { x: c.x - w / 2, y: feet - h, w, h }, draw: () => c.drawBody() };
    }).filter((p) => inView(p.box)).concat(cars);
    const solid = (f.fronts ??= f.things.filter((t) => t.seen && !t.held && t.shadow !== 'none' && t.shadow !== 'plant').map((t) => ({ feet: t.foot.y, box: t.box, draw: t.drawBody, owner: t.owner })));
    const lift = Math.min(1, f.settings.lightGlow / 100);

    // everything to paint: { feet, box, draw(c) (in world positions), alpha, owner }
    const paints = [];
    const paint = (feet, box, draw, alpha = 1, owner = null) => {
      if (inView(box)) paints.push({ feet, box, draw, alpha, owner });
    };
    // a car's glow is as bright as its lights
    const levels = glowLevels(f.live ?? []);
    const moving = cars.filter(({ owner }) => OBJECT_TYPES[owner.type].glowImage).map((o) => {
      const type = OBJECT_TYPES[o.owner.type];
      return { ...o, glowArt: getArt(type.glowImage, 'object', type.name), flicker: (levels.get(o.owner) ?? 1) * (type.glowNight ? this.outside.dark : 1) };
    });
    for (const t of [...f.paint, ...moving]) {
      if (!(t.flicker > 0.01)) continue;
      const type = OBJECT_TYPES[t.owner.type];
      const alpha = Math.min(1, t.flicker);
      // one with more to it than its picture is drawn its own way, with no bloom
      if (type.tree || type.ringImage || !this.stamps(t.glowArt)) {
        if (t.paint) paint(t.foot.y, t.box, () => t.paint(), alpha, t.owner);
        continue;
      }
      const art = t.glowArt;
      const { bloom, box } = liveGlow(art);
      if (box.x1 <= box.x0) continue;
      const { w, h } = frameSize(art);
      const px = art.scale;
      const x = onArtGrid(t.foot.x) - Math.round((w * px) / 2);
      const y = onArtGrid(t.foot.y) - h * px;
      const frame = objectFrame(t.owner, art, map) ?? artFrame(art, millis() / 1000);
      const s = art.img.canvas.width / art.img.width;
      const at = { x: x + (box.x0 - 1) * px, y: y + (box.y0 - 1) * px, w: (box.x1 - box.x0 + 2) * px, h: (box.y1 - box.y0 + 2) * px };
      paint(t.foot.y, at, (c) => c.drawImage(art.img.canvas, s * frame * w, 0, s * w, s * h, x, y, w * px, h * px), alpha, t.owner);
      if (lift > 0) paint(t.foot.y, at, (c) => c.drawImage(bloom, frame * (w + 2), 0, w + 2, h + 2, x - px, y - px, (w + 2) * px, (h + 2) * px), alpha * lift, t.owner);
    }
    for (const l of f.lights) if (l.window) paint(l.y, { x: l.x - l.length / 2, y: l.y - l.z, w: l.length, h: l.z }, (c) => this.drawWindowView(c, l, f, 0), 1, l.owner);
    for (const l of Fires.loose(view)) paint(l.y, l.box, (c) => l.draw(c));
    if (!paints.length) return;

    // all of it on one small canvas from the back to the front, each thing standing in front rubbing out what's
    // behind it. a sign goes on with what it's on
    const stands = [...movers, ...solid];
    for (const p of paints) if (p.owner) for (const o of stands) if (o.owner === p.owner) p.feet = Math.max(p.feet, o.feet);
    const fronts = stands.filter((o) => paints.some((p) => o.feet > p.feet && meets(o.box, p.box)));
    const px = ART_SCALE;
    const edge = (side, most) => most(...paints.map((p) => p.box[side] + (side === 'x' || side === 'y' ? 0 : p.box[side === 'w' ? 'x' : 'y'])));
    const x0 = Math.floor(Math.max(edge('x', Math.min), view.left) / px);
    const y0 = Math.floor(Math.max(edge('y', Math.min), view.top) / px);
    const w = Math.ceil(Math.min(edge('w', Math.max), view.right) / px) - x0;
    const h = Math.ceil(Math.min(edge('h', Math.max), view.bottom) / px) - y0;
    if (!(this.livePaint?.width >= w && this.livePaint.height >= h)) {
      const was = this.livePaint;
      this.livePaint = lightGraphics(Math.max(w, was?.width ?? 0), Math.max(h, was?.height ?? 0));
      was?.remove();
    }
    const c = this.livePaint.drawingContext;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
    c.imageSmoothingEnabled = false;
    c.clearRect(0, 0, w, h);
    c.setTransform(1 / px, 0, 0, 1 / px, -x0, -y0);
    // what stands there first, or it'd rub out the paint on it
    const order = [...fronts, ...paints].sort((a, b) => a.feet - b.feet);
    drawingInto(this.livePaint, () => {
      for (const o of order) {
        push();
        c.globalCompositeOperation = o.alpha === undefined ? 'destination-out' : 'source-over';
        c.globalAlpha = o.alpha ?? 1;
        o.draw(c);
        pop();
      }
    });
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.livePaint.canvas, 0, 0, w, h, x0 * px, y0 * px, w * px, h * px);
    ctx.restore();
  },
});
