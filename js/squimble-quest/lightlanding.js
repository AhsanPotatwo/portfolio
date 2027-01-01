// the sun, moon or lightning through windows landing on the things in a room (step 4 of lighting.js): the glass's
// shape on a sofa's seat, up a table's front and across whoever walks through it, where it falls on
// each. the floor's own patch is drawWindows() in lightwindows.js
//
// a thing's picture is sorted into parts (partsOf()): the ones that face up, all of it one height, and
// the ones standing up, all of it as far back. light comes straight in, so on each part the glass is the same
// shape moved, and one drawImage() with the right transform puts it there (partOnScreen()). then it's
// cut to that part, less the shadows of whatever's nearer the window. what stands with the window behind it
// is dimmer and lit softly (softGobo()), with its edge on that side lit right up where the light passes it.
// only on the graphics card, on levels that aren't plain. otherwise a thing's lit all over by what's at its
// feet (sample())

const LANDING = {
  // parts this close together (art px) are one, ones smaller than this much of the picture go in with
  // the nearest, and there's this many at most
  apart: 8,
  least: 0.03,
  most: 6,
  // something facing up for fewer art px than this is a step up a rounded side, so it stands
  flat: 5,
  // how far (art px) a front goes in or out in one px down and it's still the same front
  edge: 2,
  // a light going along the screen this straight (px down it per px of height) only skims what stands
  skims: 0.05,
  // how much of the light on the floor at its feet comes back up onto it
  bounce: 0.75,
  // and it only gets this far up (px): something taller has that much less of it, or a pillar's top
  // lights up with the floor under it
  bounceUp: 72,
  // light from behind wraps all the way round something this wide (px), less and less till twice that
  wraps: 96,
  // and it's this blurred (share of the glass's width), or the bars between the panes show on the side of
  // you that's turned away from the window
  soft: 0.25,
};

// gobo g blurred, with `pad` of its px more on every side for that to spread into
function softGobo(g) {
  return (g.soft ??= (() => {
    const blur = Math.max(1, g.w * LANDING.soft);
    const pad = Math.ceil(blur * 2);
    const canvas = document.createElement('canvas');
    canvas.width = g.w + pad * 2;
    canvas.height = g.h + pad * 2;
    const ctx = canvas.getContext('2d');
    ctx.filter = `blur(${blur}px)`;
    ctx.drawImage(g.canvas, pad, pad);
    // it never changes, like goboFrom()'s
    canvas.stamp = 0;
    return { canvas, w: canvas.width, h: canvas.height, pad };
  })());
}

// which part each px of a w x h picture is (0 on, a row at a time from the top), and the parts, each { up (faces up),
// under (stands right under one that does, which shades it from anything behind), at (art px off the floor if it
// faces up, or behind its front line) }. solid(i, back, up) is whether it's
// there, i across the picture, looking from `front` (art px behind its front line, below 0 in front of it)
function sortParts(w, h, solid, front = 0) {
  const kinds = new Int8Array(w * h).fill(-1);
  const ats = new Int16Array(w * h);
  for (let i = 0; i < w; i++) {
    for (let s = 0; s < h; s++) {
      // down and away from us till it meets something
      for (let back = front; back <= s; back++) {
        const up = s - back;
        if (!solid(i, back, up)) continue;
        const n = (h - 1 - s) * w + i;
        kinds[n] = solid(i, back - 1, up) ? 1 : 0;
        ats[n] = kinds[n] ? up : back;
        break;
      }
    }
    for (let s = 0; s < h; ) {
      const at = (r) => (h - 1 - r) * w + i;
      let end = s + 1;
      while (end < h && kinds[at(end)] === 1 && kinds[at(s)] === 1 && ats[at(end)] === ats[at(s)]) end++;
      if (kinds[at(s)] === 1 && end - s < LANDING.flat) {
        for (let r = s; r < end; r++) {
          kinds[at(r)] = 0;
          ats[at(r)] = r - ats[at(r)];
        }
      }
      s = end;
    }
    // what stands under an edge, down to where it goes in or out
    for (let s = h - 2; s >= 0; s--) {
      const [n, over] = [(h - 1 - s) * w + i, (h - 2 - s) * w + i];
      if (kinds[n] === 0 && (kinds[over] === 1 || (kinds[over] === 2 && Math.abs(ats[n] - ats[over]) <= LANDING.edge))) kinds[n] = 2;
    }
  }
  // the px at each height or depth, near ones together
  let parts = [];
  let all = 0;
  for (const kind of [0, 1, 2]) {
    const counts = new Map();
    kinds.forEach((k, n) => k === kind && counts.set(ats[n], (counts.get(ats[n]) ?? 0) + 1));
    let part = null;
    for (const [at, count] of [...counts].sort((p, q) => p[0] - q[0])) {
      if (!part || at - part.from > LANDING.apart) parts.push((part = { kind, from: at, sum: 0, count: 0 }));
      part.sum += at * count;
      part.count += count;
      all += count;
    }
  }
  const big = parts.filter((p) => p.count >= all * LANDING.least).sort((p, q) => q.count - p.count).slice(0, LANDING.most);
  parts = (big.length ? big : [{ kind: 0, sum: 0, count: 1 }]).map((p) => ({ up: p.kind === 1, under: p.kind === 2, at: p.sum / p.count }));
  const which = new Int8Array(w * h).fill(-1);
  for (let n = 0; n < which.length; n++) {
    if (kinds[n] < 0) continue;
    let near = Infinity;
    parts.forEach((p, j) => {
      const off = Math.abs(p.at - ats[n]);
      if (p.up !== (kinds[n] === 1) || p.under !== (kinds[n] === 2) || off >= near) return;
      near = off;
      which[n] = j;
    });
  }
  // px of the picture that's not in its cross-sections (a fringe, a leaf's tip) go with what's under
  // them, then over them, then beside them
  const spread = (from, step, count) => {
    for (let c = 1, n = from + step; c < count; c++, n += step) if (which[n] < 0) which[n] = which[n - step];
  };
  for (let i = 0; i < w; i++) {
    spread((h - 1) * w + i, -w, h);
    spread(i, w, h);
  }
  for (let r = 0; r < h; r++) {
    spread(r * w, 1, w);
    spread(r * w + w - 1, -1, w);
  }
  return { parts, which };
}

// thing t's parts, as { parts, sheet (a frame each, solid where that part is, or null if it's all the one) }.
// from its cross-sections (shadowImage), or if it hasn't got any, a block as deep as its base
const ONE_PART = { parts: [{ up: false, under: false, at: 0 }], sheet: null };

function partsOf(t) {
  if (!t.map) return ONE_PART;
  const type = OBJECT_TYPES[t.owner.type];
  const art = getArt(type.image, 'object', type.name); // art.js
  if (!artLoaded(art)) return ONE_PART;
  const cut = t.slices && artLoaded(t.slices) ? t.slices : null;
  const at = cut ? sliceRow(t) : null; // lightshadows.js
  const key = `${at?.row} ${t.height} ${t.depth}`;
  const kept = Lighting.parts.get(cut ?? art) ?? new Map();
  Lighting.parts.set(cut ?? art, kept);
  if (kept.has(key)) return kept.get(key);
  const { w, h } = frameSize(art);
  let made;
  if (cut) {
    const { canvas, width, height } = cut.img;
    const read = document.createElement('canvas');
    read.width = width;
    read.height = height;
    const rc = read.getContext('2d', { willReadFrequently: true });
    rc.drawImage(canvas, 0, 0, width, height);
    const px = rc.getImageData(0, 0, width, height).data;
    const across = Math.floor((at.w - w) / 2);
    const middle = Math.floor(at.h / 2);
    made = sortParts(w, h, (i, back, up) => {
      const slice = Math.floor(up / type.shadowEvery);
      const x = i + across;
      const y = middle + GROUND_UNDER - 1 - back;
      return slice < cut.frames && x >= 0 && x < at.w && y >= 0 && y < at.h && px[((at.row * at.h + y) * width + slice * at.w + x) * 4 + 3] > 127;
    }, GROUND_UNDER - Math.ceil(at.h / 2));
  } else {
    const deep = (t.blocks ? type.height * TILE : t.depth) / art.scale;
    const tall = t.blocks ? objectHeight(type) / art.scale : h - deep;
    made = sortParts(w, h, (i, back, up) => back >= 0 && back < Math.max(1, deep) && up < tall);
  }
  const { parts, which } = made;
  const canvas = document.createElement('canvas');
  canvas.width = w * parts.length;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(canvas.width, h);
  for (let n = 0; n < which.length; n++) image.data[(Math.floor(n / w) * canvas.width + Math.max(0, which[n]) * w + (n % w)) * 4 + 3] = 255;
  ctx.putImageData(image, 0, 0);
  const got = { parts, sheet: parts.length > 1 ? { img: { canvas, width: canvas.width, height: h }, frames: parts.length, directions: 1, scale: art.scale } : null };
  kept.set(key, got);
  return got;
}

// a transform (canvas's) from where light through a window lands on the floor to where it's on screen when part `part`
// of a thing whose front line's at footY stops it on the way, or null if it only skims it. p is windowPatch()
function partOnScreen(part, footY, p) {
  const x = p.D.x * p.k;
  const y = p.D.y * p.k;
  const at = part.at * ART_SCALE;
  if (part.up) return [1, 0, 0, 1, -x * at, -y * at - at];
  if (Math.abs(y) < LANDING.skims) return null;
  const line = footY - at;
  return [1, 0, -x / y, -1 / y, (x / y) * line, line + line / y];
}

// does light going way D (along the ground) pass footprint q before footprint t? each { x0, y0, x1, y1 }. on
// every side they're apart, q has to be on the side it comes from. if they overlap, it's whose middle's first
function shadesFirst(q, t, D) {
  let apart = false;
  for (const [d, q0, q1, t0, t1] of [[D.x, q.x0, q.x1, t.x0, t.x1], [D.y, q.y0, q.y1, t.y0, t.y1]]) {
    if (q1 > t0 && t1 > q0) continue;
    apart = true;
    if (q1 <= t0 ? d <= 0 : d >= 0) return false;
  }
  return apart || (q.x0 + q.x1 - t.x0 - t.x1) * D.x + (q.y0 + q.y1 - t.y0 - t.y1) * D.y < 0;
}

// where thing t stands, world px
function standsOn(t) {
  const deep = t.blocks ? OBJECT_TYPES[t.owner.type].height * TILE : t.depth || t.thick;
  return { x0: t.foot.x - t.width / 2, y0: t.foot.y - deep, x1: t.foot.x + t.width / 2, y1: t.foot.y };
}

Object.assign(Lighting, {
  // partsOf()'s, by the picture they're cut from
  parts: new WeakMap(),

  // is the light through windows put on thing t here, not taken from its feet?
  landsOn(f, t) {
    return this.onGpu && !f.plain && Boolean(t.slot) && t.seen && !t.held && (t.shadow === 'sprite' || t.shadow === 'box');
  },

  // puts every window's light on the things in its way, each in its slot of the atlas on f.landed, for
  // drawThings(). boxes and things are build()'s
  landWindows(f, lights, boxes, things) {
    const { cell } = f;
    const falls = [];
    for (const l of lights) {
      const p = l.window && windowPatch(l); // lightwindows.js
      if (!p) continue;
      const g = lightGobo(l);
      const m = goboAt(l, g, p, 1);
      const bounds = (xs, ys) => ({ x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) });
      const { pad } = softGobo(g);
      const corners = [[-pad, -pad], [g.w + pad, -pad], [-pad, g.h + pad], [g.w + pad, g.h + pad]];
      const patch = bounds(corners.map(([i, j]) => m[0] * i + m[2] * j + m[4]), corners.map(([i, j]) => m[1] * i + m[3] * j + m[5]));
      const room = this.roomOf(l);
      const inRoom = (x, y) => !room || room.some((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
      for (const t of things) {
        if (t.owner === l.owner || !this.landsOn(f, t)) continue;
        // where the light it could stop would have landed
        const x = t.box.x + t.shift.x;
        const deep = t.blocks ? OBJECT_TYPES[t.owner.type].height * TILE : t.depth || 0;
        const [ax, ay] = [p.D.x * p.k * t.height, p.D.y * p.k * t.height];
        const b = bounds([x, x + t.box.w, x + ax, x + t.box.w + ax], [t.foot.y, t.foot.y - deep, t.foot.y + ay, t.foot.y - deep + ay]);
        const to = { x0: Math.max(b.x0, patch.x0), y0: Math.max(b.y0, patch.y0), x1: Math.min(b.x1, patch.x1), y1: Math.min(b.y1, patch.y1) };
        if (to.x0 >= to.x1 || to.y0 >= to.y1 || !inRoom(t.foot.x, t.foot.y - 2)) continue;
        falls.push({ l, p, g, m, t, to });
      }
    }
    if (!falls.length) return;
    this.landShadows(f, falls, boxes, things);

    // the glass in each one's colour, sharp and soft, then on every part of every thing, a slot each
    const windows = new Map(falls.map((s) => [s.l, s]));
    fitCanvas(this.canvases.tints, [...windows.values()].reduce((sum, s) => sum + s.g.w + softGobo(s.g).w, 0), Math.max(...falls.map((s) => softGobo(s.g).h)));
    let along = 0;
    for (const s of windows.values()) {
      s.at = along;
      this.tinted(s.g, [this.stored(s.l.sun)], s.at);
      this.tinted(softGobo(s.g), [this.stored(s.l.sun)], s.at + s.g.w);
      along += s.g.w + softGobo(s.g).w;
    }
    const tints = this.canvases.tints.canvas;
    const rects = falls.flatMap((s) => {
      const { parts, sheet } = partsOf(s.t);
      const up = Math.sin(radians(s.p.elevation));
      // what stands is lit from behind by a window over it, so less, but never not at all (facing())
      const side = (1 - s.p.D.y) / 2;
      const under = Math.max(side, LIGHTING.behind * Math.min(1, Math.max(0, 2 - s.t.width / LANDING.wraps)));
      const front = LIGHTING.behind + (1 - LIGHTING.behind) * Math.max(up, side);
      return parts.map((part, i) => ({ s, i, sheet, up: part.up, on: partOnScreen(part, s.t.foot.y, s.p), much: part.up ? 1 : part.under ? under : front, w: s.t.cols, h: s.t.rows })).filter((r) => r.on);
    });
    f.landed = (this.canvases.landed ??= this.sheet());
    fitCanvas(f.landed, this.atlas.width, this.atlasRows);
    f.landed.ctx.setTransform(1, 0, 0, 1, 0, 0);
    f.landed.ctx.clearRect(0, 0, f.landed.canvas.width, f.landed.canvas.height);
    f.landed.ctx.globalCompositeOperation = 'lighter';
    const light = (this.canvases.landing ??= this.sheet());
    const only = (this.canvases.landingParts ??= this.sheet());
    const edges = (this.canvases.landingEdges ??= this.sheet());
    const rim = Math.min(1, f.settings.lightRim / 100);
    const shaded = this.canvases.landingShade;
    packSlots(rects, 2, (batch) => {
      const w = Math.max(...batch.map((r) => r.sx + r.w));
      const h = Math.max(...batch.map((r) => r.sy + r.h));
      for (const c of [light, only, edges]) {
        fitCanvas(c, w, h);
        c.ctx.setTransform(1, 0, 0, 1, 0, 0);
        c.ctx.globalCompositeOperation = 'source-over';
        c.ctx.globalAlpha = 1;
        c.ctx.imageSmoothingEnabled = false;
        c.ctx.clearRect(0, 0, w, h);
      }
      const lc = light.ctx;
      // lc kept to r's slot, in floor positions as they're seen on its part. restore() after
      const into = (r) => {
        const { box, shift } = r.s.t;
        lc.save();
        lc.beginPath();
        lc.rect(r.sx, r.sy, r.w, r.h);
        lc.clip();
        lc.setTransform(1 / cell, 0, 0, 1 / cell, r.sx - (box.x + shift.x) / cell, r.sy - (box.y + shift.y) / cell);
        lc.transform(...r.on);
      };
      for (const r of batch) {
        const { g, m, l, p } = r.s;
        const { at } = windows.get(l);
        into(r);
        lc.transform(...m);
        // what stands, with the light coming from behind it, only gets what wraps round
        if (!r.up && p.D.y > 0) {
          const { w: sw, h: sh, pad } = softGobo(g);
          lc.drawImage(tints, at + g.w, 0, sw, sh, -pad, -pad, sw, sh);
        } else lc.drawImage(tints, at, 0, g.w, g.h, 0, 0, g.w, g.h);
        lc.restore();
      }
      for (const r of batch) {
        const { shade: a } = r.s;
        if (!a) continue;
        into(r);
        lc.globalCompositeOperation = 'destination-out';
        lc.drawImage(shaded.canvas, a.sx, a.sy, a.w, a.h, f.ox + a.x * cell, f.oy + a.y * cell, a.w * cell, a.h * cell);
        lc.restore();
      }
      for (const r of batch) {
        const slot = { x: r.sx, y: r.sy };
        if (r.sheet) this.stampFrame(only.ctx, { ...r.s.t, slot }, r.sheet, cell, r.i);
        else only.ctx.fillRect(r.sx, r.sy, r.w, r.h);
      }
      lc.globalCompositeOperation = 'destination-in';
      lc.drawImage(only.canvas, 0, 0, w, h, 0, 0, w, h);
      lc.globalCompositeOperation = 'source-over';
      // the same light on just the edges towards the window (it's kept to the thing's shape in drawThings(), like rims)
      const core = this.canvases.core.canvas;
      const rims = rim > 0 ? batch.filter((r) => r.much < 1) : [];
      const ec = edges.ctx;
      if (rims.length) ec.drawImage(light.canvas, 0, 0, w, h, 0, 0, w, h);
      ec.globalCompositeOperation = 'destination-out';
      for (const r of rims) {
        const falls = this.sunFalls({ toward: { x: -r.s.p.D.x, y: -r.s.p.D.y }, elevation: r.s.p.elevation }); // lightshadows.js
        ec.drawImage(core, r.s.t.slot.x, r.s.t.slot.y, r.w, r.h, r.sx + Math.round(falls.x), r.sy + Math.round(falls.y), r.w, r.h);
      }
      ec.globalCompositeOperation = 'source-over';
      const add = (from, r, much) => {
        f.landed.ctx.globalAlpha = much;
        if (much > 0.02) f.landed.ctx.drawImage(from.canvas, r.sx, r.sy, r.w, r.h, r.s.t.slot.x, r.s.t.slot.y, r.w, r.h);
      };
      for (const r of batch) add(light, r, r.much);
      for (const r of rims) add(edges, r, (1 - r.much) * rim);
      f.landed.ctx.globalAlpha = 1;
    });
  },

  // the shadows on each of falls' things, of only what's nearer the window than it is, softened, laid on the floor where
  // the light would have landed. each gets shade: { x, y, w, h (light px of the light map), sx, sy (on the
  // landingShade canvas) }, or none if nothing's in the way
  landShadows(f, falls, boxes, things) {
    const { cell } = f;
    const pad = Math.ceil(LIGHTING.softness * 4) + 1;
    const slots = [];
    for (const s of falls) {
      const { l, p, t, to } = s;
      if (!l.window.shadows) continue;
      const feet = standsOn(t);
      const casts = things.filter((q) => q.owner !== t.owner && q.owner !== l.owner && q.slot && q.body && q.shadow !== 'none' && shadesFirst(standsOn(q), feet, p.D));
      // walls between it and the window, not the one the window's in
      const inside = (b) => Math.min(...[b.x0, b.x1].flatMap((x) => [b.y0, b.y1].map((y) => (x - l.x) * Math.cos(l.aim) + (y - l.y) * Math.sin(l.aim)))) > -1;
      const walls = boxes.filter((b) => b.owner !== t.owner && inside(b) && shadesFirst(b, feet, p.D));
      if (!casts.length && !walls.length) continue;
      const x = Math.floor((to.x0 - f.ox) / cell) - pad;
      const y = Math.floor((to.y0 - f.oy) / cell) - pad;
      slots.push({ s, casts, walls, x, y, w: Math.ceil((to.x1 - f.ox) / cell) + pad - x, h: Math.ceil((to.y1 - f.oy) / cell) + pad - y });
    }
    if (!slots.length) return;
    const mask = (this.canvases.landingMask ??= this.sheet());
    const shaded = (this.canvases.landingShade ??= this.sheet());
    // all on one canvas, stacked, as it's read all at once
    let sy = 0;
    for (const a of slots) {
      Object.assign(a, { sx: 0, sy });
      sy += a.h + pad;
    }
    const w = Math.max(...slots.map((a) => a.w));
    for (const c of [mask, shaded]) {
      fitCanvas(c, w, sy);
      c.ctx.setTransform(1, 0, 0, 1, 0, 0);
      c.ctx.clearRect(0, 0, w, sy);
    }
    const mc = mask.ctx;
    for (const a of slots) {
      const { p, l } = a.s;
      mc.save();
      mc.beginPath();
      mc.rect(a.sx, a.sy, a.w, a.h);
      mc.clip();
      mc.setTransform(1 / cell, 0, 0, 1 / cell, a.sx - a.x - f.ox / cell, a.sy - a.y - f.oy / cell);
      const clip = { x0: f.ox + a.x * cell, y0: f.oy + a.y * cell, x1: f.ox + (a.x + a.w) * cell, y1: f.oy + (a.y + a.h) * cell };
      let any = a.walls.length > 0 && this.fillBoxShadows(mc, a.walls, l, { x: p.D.x * p.k, y: p.D.y * p.k });
      for (const q of a.casts) {
        const k = shadowLength(p.k, q.height); // lightshadows.js
        any = this.layShadow(mc, q, { x: p.D.x * k, y: p.D.y * k }, cell, clip) || any;
      }
      mc.restore();
      if (any) a.s.shade = a;
    }
    shaded.ctx.filter = `blur(${LIGHTING.softness}px)`;
    shaded.ctx.drawImage(mask.canvas, 0, 0, w, sy, 0, 0, w, sy);
    shaded.ctx.filter = 'none';
  },
});
