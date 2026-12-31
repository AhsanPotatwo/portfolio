// the bottom of liquids you can see into: what's down there, seen through the surface. surface.js draws it under
// everything else on the water, and paints it again only when the shore changes, or to waver it (Surface.bottom()).
// two kinds (Bottom on a liquid's tile, in its Bottom colour):
//   - sand: shelves stepping down from the shore to the deep, with stones and weeds on them
//   - tiles: a built pool, straight walls and a flat tiled floor
//
// it's worked out as a real floor under the water, seen from the game's angle (front and a little above): a bit of
// floor so many px down shows that many px further down the screen. so you see the drop on the far side of a pond, and
// the near bank hides its own. it's as deep as people sink in it (Sink in), so it's where their feet are.
//
// the deeper it is the more it goes to the liquid's own colour, by See through. all flat tones, never see-through

const WATERBED = {
  // the shelves of a sandy one: how far out from the shore each next one starts, picture px, and how deep they are, as
  // a part of the whole depth. their edges wander, each of these this many px in or out over about this many px
  shelves: [4, 9, 16, 30],
  depths: [0.2, 0.45, 0.7, 0.85, 1],
  wander: [[4, 27], [1.5, 10]],
  // the most picture px deep it's drawn. findBottom() needs the shore this far and the last shelf away (WATERBED.reach)
  deepest: 12,
  // tiles round a box that go into working out what's in it
  reach: 3,
  // how much of its lightness shows is See through times clear at the top, and it halves about every `half` px down.
  // its tones and what's on it stay clearer, halving every tonesHalf px. only this much of its own hue shows, or sand
  // under blue goes grey. the water itself goes this much darker for each px down
  clear: 1.3,
  half: 3.5,
  tonesHalf: 10,
  hue: 0.45,
  darker: 0.006,
  // its tones, as parts of its colour: the drop from one shelf to the next, the shade at the foot of it, the lip along
  // the top, what's under a boardwalk, and a built one's checks, the lines between its tiles, and its walls
  tones: { top: 1, drop: 0.74, foot: 0.84, lip: 1.1, under: 0.55, other: 0.95, line: 0.88, wall: 0.8, wallLine: 0.68 },
  // a built one's tiles, picture px across, and its walls' rows
  tile: 16,
  course: 4,
  // stones and weeds: at most one lot to every cell px across and down, in this much of them
  cell: [23, 17],
  some: 0.6,
  colours: { t: '#fffaf0', m: '#ddd0b8', d: '#8c8478', l: '#a9cc6c', g: '#55853f', b: '#35603a' },
  // s is the shade they stand in
  things: [
    ['..ttt...', '.tttmmm.', 'ttmmmmdd', 'mmmmdddd', '.sssssss'],
    ['.tt......', 'ttmm.....', 'mmddsttm.', '.sssmmmdd', '....sssss'],
    ['.ttm.', 'tmmdd', '.ssss'],
    ['l...l..', 'gl.gl.l', '.g.g.gl', '.bgbgb.', '..sbsss'],
    ['...l.', 'l..g.', 'gl.gl', '.gbg.', '.sbss'],
  ],
  // px it wavers sideways through the moving surface, in runs this many px long, painted again every frameTime seconds
  waver: { run: 24, speed: 1.5, frameTime: 0.15 },
  // where the shade of what floats lands, picture px across for each px down
  sun: 0.4,
  // that shade: its tones from its edge in, as parts of what's under it, and how many px further out (and in) its edge
  // spreads for each px down, as light scatters in water. so small or deep ones never get to the darkest
  shade: { tones: [0.96, 0.92, 0.88], soft: 0.25 },
};

// how many picture px down a liquid's bottom is, 0 with none
function bottomDepth(type) {
  if (!type.bottom) return 0;
  return Math.max(2, Math.min(WATERBED.deepest, Math.round(type.sink * (PLAYER.height / ART_SCALE) * LIQUID.refract))); // config.js
}

// how deep each shelf of a liquid's is, picture px. a built one only has its floor
function bottomShelves(type) {
  const deep = bottomDepth(type);
  return type.bottom === 'tiles' ? [deep] : WATERBED.depths.map((part) => Math.max(1, Math.round(deep * part)));
}

// [r, g, b] of something down px under a liquid, whose bottom's bed (both [r, g, b])
function seenThrough(type, rgb, bed, down) {
  const [wl, wa, wb] = toOklab(hexToRgb(MapColours.hex(type.colour))); // particles.js, mapcolours.js
  const [l, a, b] = toOklab(rgb);
  const [bedL] = toOklab(bed);
  const clear = Math.min(1, type.clarity * WATERBED.clear);
  const shows = clear * 0.5 ** (down / WATERBED.half);
  const hue = shows * WATERBED.hue;
  const light = wl - WATERBED.darker * down + (bedL - wl) * shows + (l - bedL) * clear * 0.5 ** (down / WATERBED.tonesHalf);
  return fromOklab([Math.max(0, light), wa + (a - wa) * hue, wb + (b - wb) * hue]).map((v) => Math.max(0, Math.min(255, v)));
}

// the colour of a liquid on each shelf, [r, g, b], for what's drawn over it (waveTones()). just its own with no bottom
function bottomSteps(type) {
  if (!type.bottom) return [hexToRgb(MapColours.hex(type.colour))];
  const rgb = hexToRgb(MapColours.hex(type.bottomColour));
  return bottomShelves(type).map((down) => seenThrough(type, rgb, rgb, down));
}

// the bottom of the liquid in surface s's box (findShore(), before what's past the map is taken off its water), from
// col0, row0: { px (packed colours, 0 where there's none), steps (which shelf each px is) }, or null with none. the edge
// px round the box only go into working out the rest, and needn't be right themselves
function findBottom(s, map, col0, row0, edge = 0) {
  const first = s.kinds.find((type) => type.bottom);
  if (!first) return null;
  const { w, h, water, ox, oy } = s;

  // what's over the floor at each px: 0 ground, 1 nothing, 2 a boardwalk, which it carries on under
  const over = new Uint8Array(w * h);
  for (let i = 0; i < over.length; i++) over[i] = water[i] ? 1 : 0;
  for (let row = 0; row * SURFACE_ART < h; row++) {
    for (let col = 0; col * SURFACE_ART < w; col++) {
      if (!map.get(col0 + col, row0 + row)?.overWater) continue;
      for (let y = 0; y < SURFACE_ART; y++) {
        const at = (row * SURFACE_ART + y) * w + col * SURFACE_ART;
        for (let i = at; i < at + SURFACE_ART; i++) if (!over[i]) over[i] = 2;
      }
    }
  }

  const px = new Uint32Array(w * h);
  const steps = new Uint8Array(w * h);
  const looks = new Map(s.kinds.filter((type) => type.bottom).map((type) => [type, bottomLook(type)]));
  // a built one's floor is all the one depth
  const shelf = [...looks.values()].every((look) => look.built) ? new Uint8Array(w * h) : bottomShelf(over, w, h, ox, oy);
  const only = s.kinds.length === 1 ? looks.get(first) : null;
  const lookAt = (x, y) => only ?? looks.get(s.liquidAt(x, y) ?? first);
  // a px of the picture, in the liquid that's there
  const put = (x, y, tone, step, down) => {
    const i = y * w + x;
    if (y < 0 || y >= h || !water[i]) return;
    const look = lookAt(x, y);
    if (!look) return;
    px[i] = look.colour(tone, down);
    steps[i] = Math.min(step, look.downs.length - 1);
  };

  // each column from the back to the front, so what's nearer lies over what's behind it
  const spare = Math.max(0, edge - 10); // the widest thing on it
  for (let x = spare; x < w - spare; x++) {
    // how far down the floor was a px further back
    let was = 0;
    let wasStep = 0;
    for (let y = Math.max(0, spare - WATERBED.deepest - 1); y < h - spare; y++) {
      const i = y * w + x;
      if (!over[i]) {
        was = 0;
        wasStep = 0;
        continue;
      }
      const look = lookAt(x, y);
      if (!look) continue;
      const step = Math.min(shelf[i], look.downs.length - 1);
      const down = look.downs[step];
      const drops = y > 0 && down > was;
      // the drop, facing us
      if (drops) {
        for (let d = was; d < down; d++) {
          const line = look.built && (d % WATERBED.course === WATERBED.course - 1 || (x + ox + (Math.floor(d / WATERBED.course) % 2) * 4) % WATERBED.tile === 0);
          put(x, y + d, look.built ? (line ? 'wallLine' : 'wall') : 'drop', was ? wasStep : step, d);
        }
        if (was) put(x, y - 1 + was, 'lip', wasStep, was);
      }
      // in shade under a boardwalk, and at the foot of a drop behind it or on its left, where the light's from
      const left = x > 0 && (!over[i - 1] || (!look.built && shelf[i - 1] < shelf[i]));
      let tone = over[i] === 2 ? 'under' : drops || left ? 'foot' : 'top';
      if (look.built && tone === 'top') {
        const ax = x + ox;
        const ay = y + oy;
        const n = WATERBED.tile;
        if (ax % n === 0 || ay % n === 0) tone = 'line';
        else if ((Math.floor(ax / n) + Math.floor(ay / n)) % 2) tone = 'other';
      }
      put(x, y + down, tone, step, down);
      was = down;
      wasStep = step;
    }
  }

  // stones and weeds, wherever there's room for one on a shelf
  const [cw, ch] = WATERBED.cell;
  for (let row = Math.floor(oy / ch); row * ch < oy + h; row++) {
    for (let col = Math.floor(ox / cw); col * cw < ox + w; col++) {
      if (surfaceHash(col, row, 301) > WATERBED.some) continue;
      const rows = WATERBED.things[Math.floor(surfaceHash(col, row, 302) * WATERBED.things.length)];
      const wide = rows[0].length;
      const x = Math.floor((col + surfaceHash(col, row, 303)) * cw) - ox;
      const y = Math.floor((row + surfaceHash(col, row, 304)) * ch) - oy;
      if (x < 0 || y < 2 || x + wide > w || y >= h) continue;
      const type = s.liquidAt(x, y);
      const look = looks.get(type);
      if (!look || look.built) continue;
      const step = shelf[y * w + x];
      // clear of the water's edge, and its foot all on the one shelf
      const fits = (i) => over[i] === 1 && shelf[i] === step;
      if (!step || ![0, wide - 1].every((dx) => fits(y * w + x + dx) && fits((y - 2) * w + x + dx))) continue;
      const down = look.downs[step];
      rows.forEach((line, r) => [...line].forEach((c, dx) => {
        const at = y + down - rows.length + 1 + r;
        // nearer ground or a higher shelf hides it
        if (c !== '.' && steps[at * w + x + dx] >= step) put(x + dx, at, c, step, down);
      }));
    }
  }
  return { px, steps };
}

// a liquid's tones on its bottom: { downs (bottomShelves()), built, colour(tone, px down) packed }
function bottomLook(type) {
  const rgb = hexToRgb(MapColours.hex(type.bottomColour));
  const tones = Object.fromEntries(Object.entries(WATERBED.tones).map(([name, k]) => [name, rgb.map((v) => Math.min(255, v * k))]));
  for (const [name, colour] of Object.entries(WATERBED.colours)) tones[name] = hexToRgb(MapColours.hex(colour));
  tones.s = tones.drop;
  const made = {};
  const colour = (tone, down) => ((made[tone] ??= [])[down] ??= packColour(seenThrough(type, tones[tone], rgb, down))); // surface.js
  return { downs: bottomShelves(type), built: type.bottom === 'tiles', colour };
}

// which shelf each px of the floor is on by how far it is from the ground, for over (findBottom()), w x h px from ox, oy
function bottomShelf(over, w, h, ox, oy) {
  // three to a px, so slanted steps can be four and it comes out round
  const most = 3 * (WATERBED.shelves.at(-1) + 6);
  const off = new Uint8Array(w * h);
  for (let i = 0; i < off.length; i++) off[i] = over[i] ? most : 0;
  // there and back over it, from its neighbours
  const pass = (from, to, way) => {
    for (let y = from; y !== to; y += way) {
      for (let n = 0, i = y * w + (way > 0 ? 0 : w - 1); n < w; n++, i += way) {
        let v = off[i];
        if (!v) continue;
        if (n > 0) v = Math.min(v, off[i - way] + 3);
        if (y !== from) {
          v = Math.min(v, off[i - w * way] + 3);
          if (n > 0) v = Math.min(v, off[i - w * way - way] + 4);
          if (n < w - 1) v = Math.min(v, off[i - w * way + way] + 4);
        }
        off[i] = v;
      }
    }
  };
  pass(0, h, 1);
  pass(h - 1, -1, -1);

  const waves = WATERBED.wander.map(([far, n]) => wanders(w, h, ox, oy, far, n));
  const shelf = new Uint8Array(w * h);
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      if (!off[i]) continue;
      if (off[i] === most) {
        shelf[i] = WATERBED.shelves.length;
        continue;
      }
      let far = off[i] / 3;
      for (const wave of waves) far += wave(x, y);
      while (shelf[i] < WATERBED.shelves.length && far >= WATERBED.shelves[shelf[i]]) shelf[i]++;
    }
  }
  return shelf;
}

// a number for each px (x, y in a box w x h px from ox, oy), up to far either way, smooth between points n px apart
function wanders(w, h, ox, oy, far, n) {
  const c0 = Math.floor(ox / n);
  const r0 = Math.floor(oy / n);
  const across = Math.ceil(w / n) + 2;
  const points = Float32Array.from({ length: across * (Math.ceil(h / n) + 2) }, (_, i) => (surfaceHash(c0 + (i % across), r0 + Math.floor(i / across), 300 + n) - 0.5) * 2 * far); // surface.js
  const ease = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const c = Math.floor((x + ox) / n);
    const r = Math.floor((y + oy) / n);
    const u = ease((x + ox) / n - c);
    const v = ease((y + oy) / n - r);
    const p = (r - r0) * across + c - c0;
    return (points[p] * (1 - u) + points[p + 1] * u) * (1 - v) + (points[p + across] * (1 - u) + points[p + across + 1] * u) * v;
  };
}

// a packed colour (packColour()) in shade, part (0 to 1) as bright
function inShade(colour, part = 0.81) {
  const m = Math.round(part * 256);
  return (0xff000000 | ((((colour & 0xff00ff) * m) >>> 8) & 0xff00ff) | ((((colour & 0xff00) * m) >>> 8) & 0xff00)) >>> 0;
}

// px as it's seen at now (seconds) through the moving surface, onto out: runs of it a px to one side or the other, and
// the shade of what floats over it (shades: x, y, rx, ry, picture px from the box's corner, and how far down it lands).
// only where there's water
function waverBottom(px, out, w, h, ox, oy, water, now, shades) {
  const { run, speed } = WATERBED.waver;
  const dark = shadeSteps(w, h, shades);
  const { tones } = WATERBED.shade;
  for (let y = 0; y < h; y++) {
    const ay = y + oy;
    for (let c = Math.floor(ox / run); c * run < ox + w; c++) {
      const shift = Math.round(0.95 * Math.sin(ay * 0.7 + c * 1.9 - now * speed) * Math.sin(ay * 0.13 - c * 0.8 + now * speed * 0.4));
      const from = Math.max(0, c * run - ox);
      const to = Math.min(w, (c + 1) * run - ox);
      for (let i = y * w + from, x = from; x < to; x++, i++) {
        if (!water[i]) out[i] = 0;
        else {
          const at = x + shift >= 0 && x + shift < w && px[i + shift] ? i + shift : i;
          out[i] = dark?.[at] ? inShade(px[at], tones[dark[at] - 1]) : px[at];
        }
      }
    }
  }
}

// how far into the shade each px of a box w x h is: 0 out of it, then 1 and up for each of WATERBED.shade's tones. where
// two meet it's the darker, never both. null with no shades
function shadeSteps(w, h, shades) {
  if (!shades.length) return null;
  const { tones, soft } = WATERBED.shade;
  const dark = new Uint8Array(w * h);
  for (const { x, y, rx, ry, down } of shades) {
    for (let step = 0; step < tones.length; step++) {
      // from its edge spread out to its edge spread in, half as much up and down as it's lying flat
      const out = down * soft * (1 - (2 * step) / (tones.length - 1));
      const a = rx + out;
      const b = ry + out / 2;
      if (a <= 0 || b <= 0) break;
      for (let sy = Math.max(0, Math.ceil(y - b)); sy <= Math.min(h - 1, y + b); sy++) {
        const half = a * Math.sqrt(Math.max(0, 1 - ((sy - y) / b) ** 2));
        for (let sx = Math.max(0, Math.ceil(x - half)); sx <= Math.min(w - 1, x + half); sx++) {
          const i = sy * w + sx;
          if (dark[i] <= step) dark[i] = step + 1;
        }
      }
    }
  }
  return dark;
}
