// the view out of a window on space, like the big one at the end of the training deck: the planet going by
// underneath, the sun coming up over its edge, cities and northern lights on its night side, the moon, the stars,
// a turning space station and what flies between. it's an object with "outlook": true (objects.js), and
// everything in its glowImage that's exactly SPACE_WINDOW.glass is glass. the view's painted onto that picture
// a few times a second while it's on screen, so the lighting shows it like any glowing paint and whoever stands
// in front of it hides it.
//
// it's one trip round the planet, SPACE_WINDOW.orbit seconds, and it stops while nobody's looking, so
// you always walk in just before a sunrise. what's further away keeps up with the camera more as you walk
// past (`follow`), like the moon out of a car window. the window's lights go by it too: `sunrise` and `planetshine`
// in LIGHT_FLICKERS (lightkinds.js) are SpaceWindow.sunlight and SpaceWindow.planetlight.
//
// screen positions here are px of the window's picture. directions are x right, y up and z towards you
//
// shortcut: it all goes by the first window on the map, so two would show the same view

const SPACE_WINDOW = {
  glass: '#0a0f1e',
  planet: 'assets/squimble-quest/objects/training/planet.png',
  // times a second it's painted, and on graphics levels that save on light (graphics.js)
  fps: 10,
  slowFps: 5,
  // seconds to go round, and how far round it starts. 0 is the sun coming up
  orbit: 300,
  start: -0.09,
  // how much slower than the rest of it the sunrise goes, 0 to 1
  linger: 0.6,
  // the planet: the middle of its top edge, its radius, how far north that edge is and its tilt, degrees
  top: { x: 160, y: 43 },
  radius: 170,
  north: 58,
  tilt: 9,
  // where it's over at the start, degrees east, and how much quicker clouds go by than the ground
  over: -20,
  cloudDrift: 1.04,
  // how far away the sun's drawn, its radius and the moon's
  far: 240,
  sun: 8,
  moon: 11,
  // px a second the stars go by, and round in how many px
  drift: 1,
  sky: 512,
  // how much of the camera's way each keeps up with
  follow: { stars: 0.34, moon: 0.3, planet: 0.18, station: 0.08 },
  station: { x: 52, y: 58 },
  // where the glass ends at the bottom
  floor: 97,
  // seconds between ships, shooting stars and lightning, each from, to
  ships: [14, 26],
  meteors: [5, 13],
  storms: [0.8, 3.5],
};

// what each kind of ground in planet.png is by day: deep sea, sea, shallows, forest, woods, grass, savanna, dry,
// desert, rock, tundra, ice
const PLANET_COLOURS = ['#11457f', '#176a9c', '#45b3bd', '#1c6655', '#2c8a63', '#62a860', '#b3a656', '#d98a62', '#efb48a', '#86597c', '#7d8a86', '#eef6ff'];
// how light it is from night to noon: where each step starts (how squarely the sun's on it), how much red, green and
// blue is left, and its tint. the night's lit by the moon, so it's blue
const PLANET_LIGHT = [
  { from: -2, by: [0.07, 0.12, 0.17], tint: [5, 9, 27] },
  { from: -0.12, by: [0.2, 0.2, 0.26], tint: [22, 14, 42] },
  { from: -0.03, by: [0.44, 0.44, 0.44], tint: [52, 22, 30] },
  { from: 0.06, by: [0.68, 0.68, 0.68], tint: [34, 14, 4] },
  { from: 0.18, by: [0.87, 0.87, 0.87], tint: [8, 6, 2] },
  { from: 0.36, by: [1, 1, 1], tint: [0, 0, 0] },
];
// how much light and dark px are mixed where one step meets the next, 4 px by 4
const WEAVE = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v / 15 - 0.5) * 0.07);
const CLOUD_COVER = [0, 0.3, 0.66, 0.95];
const CITY_LIGHTS = [null, [150, 92, 44], [236, 168, 84], [255, 232, 168]];

const packPx = (r, g, b) => (0xff000000 | (Math.min(255, b) << 16) | (Math.min(255, g) << 8) | Math.min(255, r)) >>> 0;
const unitVector = (v) => { const n = Math.hypot(...v); return v.map((c) => c / n); };
const dotVectors = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const zeroToOne = (v) => Math.max(0, Math.min(1, v));

const SpaceWindow = {
  // seconds round, and since it was last painted
  time: 0,
  wait: 0,
  // how bright the sun through the glass and the planet's own light are, 0 to 1 (LIGHT_FLICKERS)
  sunlight: 0,
  planetlight: 0,
  // the picture being painted: { img, w, h, px, glass, sheen, image }
  pane: null,
  // planet.png's px, { w, h, px } with ground, cloud and city in a byte each, and what's worked out from it (chart())
  ground: null,
  disc: null,
  shifts: null,
  ship: null,
  meteor: null,
  storm: null,
  turned: false,
  nextShip: 6,
  nextMeteor: 3,
  nextStorm: 1,

  update(dt, map, view, camera) {
    const obj = map.builtObjects().find((o) => OBJECT_TYPES[o.type]?.outlook);
    if (!obj) return;
    this.loadGround();
    const type = OBJECT_TYPES[obj.type];
    const art = getArt(type.glowImage, 'object', type.name);
    if (!this.ground || !artLoaded(art) || !map.objectOnScreen(obj, view)) return;
    if (this.pane?.img !== art.img) this.pane = this.paneOf(art.img);
    this.move(dt);
    const off = (camera.x - (obj.col + type.width / 2) * TILE) / ART_SCALE;
    const shifts = Object.fromEntries(Object.entries(SPACE_WINDOW.follow).map(([what, by]) => [what, Math.round(off * by)]));
    this.wait -= dt;
    const moved = !this.shifts || Object.keys(shifts).some((what) => shifts[what] !== this.shifts[what]);
    // the planet's worked out on one frame and painted on the next, so neither's a long one
    if (this.wait <= 0) {
      this.wait = 1 / (Graphics.now.lightEvery > 1 ? SPACE_WINDOW.slowFps : SPACE_WINDOW.fps);
      this.turn();
      this.turned = true;
      if (!moved) return;
    } else if (!moved && !this.turned) return;
    this.turned = false;
    this.shifts = shifts;
    this.paint(this.pane, shifts);
    const { canvas } = art.img;
    canvas.getContext('2d').putImageData(this.pane.image, 0, 0);
    canvas.stamp = (canvas.stamp ?? 0) + 1; // send it to the graphics card again (glcanvas.js)
  },

  // the numbers in planet.png, once
  loadGround() {
    if (this.loading) return;
    this.loading = true;
    const file = new Image();
    file.onload = () => {
      const c = document.createElement('canvas');
      c.width = file.width;
      c.height = file.height;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(file, 0, 0);
      this.readGround(ctx.getImageData(0, 0, c.width, c.height));
    };
    file.onerror = () => console.warn(`${SPACE_WINDOW.planet} couldn't load, so the window on space stays dark`);
    file.src = SPACE_WINDOW.planet;
  },

  readGround({ width: w, height: h, data }) {
    const px = new Uint8Array(w * h);
    for (let i = 0; i < px.length; i++) px[i] = Math.round(data[i * 4] / 16) | (Math.round(data[i * 4 + 1] / 80) << 4) | (Math.round(data[i * 4 + 2] / 80) << 6);
    this.ground = { w, h, px };
    this.chart();
  },

  // the glass in p5 image img, read from its file, as it may have been painted on already
  paneOf(img) {
    const { width: w, height: h } = img.canvas;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img.file ?? img.canvas, 0, 0);
    return { img, ...this.glassIn(ctx.getImageData(0, 0, w, h)) };
  },

  glassIn(image) {
    const { width: w, height: h } = image;
    const px = new Uint32Array(image.data.buffer);
    const colour = packPx(...hexToRgb(SPACE_WINDOW.glass));
    const glass = [];
    px.forEach((c, i) => { if (c === colour) glass.push(i); });
    // the room's light caught across the glass in two slanting bands, which stay with the glass
    const sheen = Uint8Array.from(glass, (i) => {
      const across = ((i % w) + Math.floor(i / w)) % 107;
      return across < 13 || (across > 17 && across < 21) ? 9 : 0;
    });
    return { w, h, px, glass: Uint32Array.from(glass), sheen, image, view: new Uint32Array(w * h) };
  },

  // ---------- once: the stars, and where each px of the planet is ----------

  chart() {
    const { radius: R, top, north, tilt, sky } = SPACE_WINDOW;
    // the way north is, the way east is where you're looking, and the way that's over the middle
    const n = unitVector([Math.sin(radians(tilt)), Math.sin(radians(north)), -Math.cos(radians(north))]);
    const e = unitVector([n[1], -n[0], 0]);
    const m = [e[1] * n[2] - e[2] * n[1], e[2] * n[0] - e[0] * n[2], e[0] * n[1] - e[1] * n[0]];
    // wide enough for how far it can move across (follow)
    const w = 520;
    const h = 72;
    const y0 = top.y - 14;
    const { w: gw, h: gh } = this.ground;
    const land = [];
    const air = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = x + 0.5 - w / 2;
        const dy = top.y + R - (y0 + y + 0.5);
        const r = Math.hypot(dx, dy);
        const i = y * w + x;
        if (r > R) {
          if (r < R + 12) air.push([i, dx / r, dy / r, r - R, dx]);
          continue;
        }
        const p = [dx / R, dy / R, Math.sqrt(1 - (r / R) ** 2)];
        const lat = Math.asin(dotVectors(p, n));
        const lon = Math.atan2(dotVectors(p, e), dotVectors(p, m));
        land.push([i, ...p, Math.min(gh - 1, Math.floor((0.5 - lat / Math.PI) * gh)) * gw, (lon / Math.PI / 2 + 1.5) * gw, R - r]);
      }
    }
    this.disc = {
      w, h, y0, px: new Uint32Array(w * h), land: Float32Array.from(land.flat()), air: Float32Array.from(air.flat()), glow: new Uint8Array(w * h * 3),
    };
    // each kind of ground, under each cloud, in each light
    this.shades = new Uint32Array(PLANET_LIGHT.length * 64);
    PLANET_LIGHT.forEach(({ by, tint }, l) => CLOUD_COVER.forEach((cover, c) => PLANET_COLOURS.forEach((hex, k) => {
      const rgb = hexToRgb(hex).map((v, j) => Math.round((v + ([246, 249, 255][j] - v) * cover) * by[j] + tint[j]));
      this.shades[l * 64 + c * 16 + k] = packPx(...rgb);
    })));
    this.skies = [1, 0.8, 0.6].map((by) => this.starfield(sky, 112, by));
    this.turn();
  },

  // the milky way slanting across, and the stars, thicker along it. they don't twinkle: that's air
  starfield(w, h, by) {
    const px = new Uint32Array(w * h);
    // smooth noise that joins up with itself round the sky, cells px a lump
    const noise = (x, y, cell, seed) => {
      const across = w / cell;
      const [gx, gy] = [x / cell, y / cell];
      const [ix, iy] = [Math.floor(gx), Math.floor(gy)];
      const s = (v) => v * v * (3 - 2 * v);
      const at = (a, b) => lightHash((((a % across) + across) % across) + b * 57, seed);
      const [u, v] = [s(gx - ix), s(gy - iy)];
      return (at(ix, iy) * (1 - u) + at(ix + 1, iy) * u) * (1 - v) + (at(ix, iy + 1) * (1 - u) + at(ix + 1, iy + 1) * u) * v;
    };
    const TONES = [[7, 9, 24], [11, 13, 36], [19, 18, 54], [33, 25, 76], [55, 35, 100], [88, 52, 122], [130, 82, 140]];
    const band = (x, y) => {
      const middle = 50 + 34 * Math.sin((x / w) * Math.PI * 2 + 0.6);
      return Math.exp(-(((y - middle) / 30) ** 2));
    };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const cloud = 0.55 * noise(x, y, 32, 3) + 0.3 * noise(x, y, 16, 5) + 0.15 * noise(x, y, 8, 7);
        const dust = noise(x, y * 1.6, 32, 11) * 0.6 + noise(x, y * 1.6, 16, 13) * 0.4;
        const v = band(x, y) * (0.35 + cloud * 1.1) - Math.max(0, dust - 0.55) * 1.6 * band(x, y) + 0.12 * cloud;
        px[y * w + x] = packPx(...TONES[Math.max(0, Math.min(TONES.length - 1, Math.floor(v * 7)))].map((c) => c * by));
      }
    }
    const COLOURS = [[255, 255, 255], [190, 214, 255], [255, 226, 190], [255, 196, 168]];
    for (let i = 0; i < 620; i++) {
      const x = Math.floor(lightHash(i, 21) * w);
      const y = Math.floor(lightHash(i, 22) * h);
      if (lightHash(i, 23) > 0.5 + band(x, y)) continue;
      const bright = lightHash(i, 24) ** 3;
      const rgb = COLOURS[Math.floor(lightHash(i, 25) ** 1.6 * 4)].map((c) => c * (0.32 + 0.68 * bright) * by);
      px[y * w + x] = packPx(...rgb);
      // a few near ones are big enough to see
      if (bright > 0.86 && y < h - 1) for (const j of [y * w + ((x + 1) % w), (y + 1) * w + x, (y + 1) * w + ((x + 1) % w)]) px[j] = packPx(...rgb);
    }
    return px;
  },

  // ---------- going round ----------

  move(dt) {
    this.time += dt;
    const t = this.time;
    const s = SPACE_WINDOW;
    const between = ([a, b]) => a + (b - a) * Math.random();
    // where the sun is: it comes up over the middle of the planet's edge, goes off up to the left, and round behind you
    const round = (s.start + t / s.orbit) * Math.PI * 2;
    const a = round - s.linger * Math.sin(round);
    // (steeply while it's behind the planet, so it isn't seen round the right of it first)
    const steep = 0.31 + 0.59 * zeroToOne((0.1 - Math.atan2(Math.sin(a), Math.cos(a))) / 0.35);
    this.sun = unitVector([0.0155 - Math.sin(a) * 0.95, 0.0475 + Math.sin(a) * (Math.cos(a) > 0 ? steep : 0.31), -Math.cos(a)]);
    const [sx, sy, sz] = this.sun;
    this.sunAt = sz < -0.2 ? { x: s.top.x + (s.far * sx) / -sz, y: s.top.y + 9 - (s.far * sy) / -sz } : null;
    // how much of it is clear of the planet, and still in the window
    this.sunUp = 0;
    let inside = 0;
    if (this.sunAt && this.sunAt.y < 112 && this.sunAt.x < 330) {
      const clear = Math.hypot(this.sunAt.x - s.top.x, this.sunAt.y - s.top.y - s.radius) - s.radius;
      this.sunUp = zeroToOne((clear / s.sun + 1) / 2);
      inside = zeroToOne((this.sunAt.y + 14) / 24) * zeroToOne((this.sunAt.x + 10) / 40);
    }
    this.sunlight = this.sunUp * inside;
    this.planetlight = zeroToOne(0.5 + sz * 0.7 + (sz < 0 ? sy * 0.3 : 0));

    if (this.ship && (this.ship.t += dt) > this.ship.takes) this.ship = null;
    if (!this.ship && (this.nextShip -= dt) <= 0) {
      this.nextShip = between(s.ships);
      // off to somewhere, or home from it. it builds up speed as it leaves and brakes as it comes in
      const to = Math.random() < 0.5 ? { x: 350, y: 20 + Math.random() * 60 } : { x: -40, y: 20 + Math.random() * 40 };
      this.ship = { t: 0, takes: to.x > 0 ? 15 : 8, to, home: Math.random() < 0.5 };
    }
    if (this.meteor && (this.meteor.t += dt) > 0.6) this.meteor = null;
    if (!this.meteor && (this.nextMeteor -= dt) <= 0) {
      this.nextMeteor = between(s.meteors);
      this.meteor = { t: 0, x: (Math.random() - 0.5) * 200, y: 10 + Math.random() * 30, way: Math.random() < 0.5 ? -1 : 1 };
    }
    if (this.storm && (this.storm.t += dt) > this.storm.takes) this.storm = null;
    if (!this.storm && (this.nextStorm -= dt) <= 0) {
      this.nextStorm = between(s.storms);
      this.storm = { t: 0, takes: 0.25 + Math.random() * 0.5, pick: Math.random(), seed: Math.random() * 99 };
    }
  },

  // the planet as it's turned and lit now, and the air round its edge
  turn() {
    if (!this.sun) this.move(0);
    const s = SPACE_WINDOW;
    const { w, land, air, px, glow } = this.disc;
    const { w: gw, px: ground } = this.ground;
    const [sx, sy, sz] = this.sun;
    const { shades } = this;
    const gone = (this.time / s.orbit + s.over / 360) * gw;
    const cloudsGone = (this.time / s.orbit) * s.cloudDrift * gw + (s.over / 360) * gw;
    const wrap = (v) => ((Math.floor(v) % gw) + gw) % gw;
    // the sun off the sea: where it'd bounce straight to you
    const half = unitVector([sx, sy, sz + 1.0001]);
    const [l1, l2, l3, l4, l5] = PLANET_LIGHT.slice(1).map((l) => l.from);
    const storms = [];
    for (let k = 0; k < land.length; k += 7) {
      const nx = land[k + 1];
      const ny = land[k + 2];
      const nz = land[k + 3];
      const row = land[k + 4];
      // each step is broken up a px at a time, or its edge is a ruled line when the sun's off to the side
      const i = land[k];
      const lit = nx * sx + ny * sy + nz * sz + WEAVE[(i % w & 3) + ((Math.floor(i / w) & 3) << 2)];
      const here = ground[row + wrap(land[k + 5] + gone)];
      const cloud = (ground[row + wrap(land[k + 5] + cloudsGone)] >> 4) & 3;
      const light = lit < l1 ? 0 : lit < l2 ? 1 : lit < l3 ? 2 : lit < l4 ? 3 : lit < l5 ? 4 : 5;
      let c = shades[light * 64 + cloud * 16 + (here & 15)];
      if (light < 2) {
        const city = here >> 6;
        if (city && cloud < 2) c = packPx(...CITY_LIGHTS[city]);
        else if (cloud > 1 && light === 0) storms.push(k);
      } else if ((here & 15) < 3 && cloud < 2 && sz > -0.4) {
        const glint = nx * half[0] + ny * half[1] + nz * half[2];
        if (glint > 0.975) c = glint > 0.992 ? 0xffe4f4ff : 0xffdcb878;
      }
      // the air's thicker to look through towards the edge
      const deep = land[k + 6];
      if (deep < 7 && light > 0) {
        const haze = (deep < 1.5 ? 0.62 : deep < 3.5 ? 0.4 : 0.2) * (light / 5);
        c = packPx((c & 255) * (1 - haze) + 150 * haze, ((c >> 8) & 255) * (1 - haze) + 208 * haze, ((c >> 16) & 255) * (1 - haze) + 255 * haze);
      }
      px[i] = c;
    }
    // a flash inside a cloud on the night side, a few uneven blinks
    if (this.storm && storms.length) {
      const st = this.storm;
      if (st.at === undefined) st.at = land[storms[Math.floor(st.pick * storms.length)]];
      if (lightHash(Math.floor(st.t * 14), st.seed) > 0.4) {
        for (const k of storms) {
          const i = land[k];
          const d = Math.hypot((i % w) - (st.at % w), (Math.floor(i / w) - Math.floor(st.at / w)) * 1.6);
          if (d < 5) px[i] = d < 2 ? 0xffffeef0 : d < 3.5 ? 0xffe0a8b8 : 0xff8c5a68;
        }
      }
    }
    // the air: blue where the sun's on it, gold round where it's about to come up, and a faint green all night
    const at = this.sunAt;
    for (let k = 0; k < air.length; k += 5) {
      const up = air[k + 3];
      const lit = zeroToOne((air[k + 1] * sx + air[k + 2] * sy + 0.2) / 0.32);
      const thin = up < 1.2 ? 1 : up < 2.4 ? 0.74 : up < 4 ? 0.46 : up < 6 ? 0.25 : up < 8.5 ? 0.12 : 0.05;
      let warm = 0;
      let near = 0;
      if (at) {
        near = zeroToOne(1 - Math.abs(air[k + 4] - (at.x - s.top.x)) / 135);
        warm = near * zeroToOne(1.5 - this.sunUp * 0.5 - zeroToOne((this.sun[1] - 0.05) * 9));
      }
      // (the blue's lost on the long way through it)
      const day = thin * lit * (1 - warm * 0.85);
      const gold = thin * warm;
      let r = 120 * day * thin + 265 * gold;
      let g = 196 * day * (0.5 + thin / 2) + 175 * gold * (0.35 + near * 0.65) * (0.5 + thin / 2);
      let b = 255 * day + 95 * gold * near * thin;
      if (up > 2.4 && up < 6) {
        g += 26 * (1 - lit);
        b += 22 * (1 - lit);
      }
      const j = air[k] * 3;
      glow[j] = Math.min(255, r);
      glow[j + 1] = Math.min(255, g);
      glow[j + 2] = Math.min(255, b);
    }
  },

  // ---------- painting it, from the back ----------

  paint(pane, shifts) {
    const { w, h, view, px, glass, sheen } = pane;
    const s = SPACE_WINDOW;
    const day = this.sunUp > 0.5 || this.sun[2] > 0 ? 2 : this.sunUp > 0.05 || this.sun[2] > -0.3 ? 1 : 0;
    const put = (x, y, c) => { if (x >= 0 && x < w && y >= 0 && y < h) view[y * w + x] = c; };
    const add = (x, y, r, g, b) => {
      if (x < 0 || x >= w || y < 0 || y >= h) return;
      const c = view[y * w + x];
      view[y * w + x] = packPx((c & 255) + r, ((c >> 8) & 255) + g, ((c >> 16) & 255) + b);
    };
    const sky = this.skies[day];
    const from = Math.floor(this.time * s.drift) - shifts.stars;
    const at = ((from % s.sky) + s.sky) % s.sky;
    const first = Math.min(w, s.sky - at);
    for (let y = 0; y < h; y++) {
      view.set(sky.subarray(y * s.sky + at, y * s.sky + at + first), y * w);
      if (first < w) view.set(sky.subarray(y * s.sky, y * s.sky + w - first), y * w + first);
    }
    const sun = this.sunAt && { x: Math.round(this.sunAt.x) + shifts.planet, y: Math.round(this.sunAt.y) };
    if (sun) this.paintSun(sun, add);
    this.paintMoon(shifts.moon, put);

    // the planet over them
    const { disc } = this;
    const left = Math.round(disc.w / 2 - s.top.x) - shifts.planet;
    const aurora = zeroToOne(-this.sun[2] * 2 - 0.1) * (1 - this.sunUp * 0.85);
    if (aurora > 0.02) this.paintAurora(shifts.planet, aurora, add);
    for (let y = 0; y < disc.h && y + disc.y0 < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * disc.w + x + left;
        if (x + left < 0 || x + left >= disc.w) continue;
        if (disc.px[i]) view[(y + disc.y0) * w + x] = disc.px[i];
        else if (disc.glow[i * 3 + 2] || disc.glow[i * 3]) add(x, y + disc.y0, disc.glow[i * 3], disc.glow[i * 3 + 1], disc.glow[i * 3 + 2]);
      }
    }
    this.paintMeteor(shifts.planet, add);
    if (this.ship) this.paintShip(shifts.station, put, add);
    this.paintStation(shifts.station, put, add);
    // the sun's too bright for what's round it
    if (sun && this.sunUp > 0) this.bloom(sun, 30, 0.62 * this.sunUp, [255, 206, 140], add);

    for (let k = 0; k < glass.length; k++) {
      const c = view[glass[k]];
      const more = sheen[k];
      px[glass[k]] = more ? packPx((c & 255) + more, ((c >> 8) & 255) + more + 3, ((c >> 16) & 255) + more + 7) : c;
    }
  },

  // light round x, y out to r px
  bloom({ x, y }, r, level, [cr, cg, cb], add) {
    // how bright it is by how far out, squared, as that's quicker to find
    this.falls ??= Float32Array.from({ length: 257 }, (_, i) => (1 - Math.sqrt(i / 256)) ** 2.4);
    for (let dy = Math.max(-r, -y); dy <= r && y + dy < SPACE_WINDOW.floor; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const d = (dx * dx + dy * dy) / r / r;
        const v = d < 1 ? this.falls[Math.floor(d * 256)] * level : 0;
        if (v < 0.004) continue;
        add(x + dx, y + dy, cr * v, cg * v, cb * v);
      }
    }
  },

  paintSun(at, add) {
    this.bloom(at, 96, 0.2 + 0.5 * this.sunUp, [255, 160, 88], add);
    const r = SPACE_WINDOW.sun;
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      const d = Math.hypot(x, y);
      if (d < r + 0.4) add(x + at.x, y + at.y, 255, d < r - 1.5 ? 255 : 226, d < r - 1.5 ? 236 : 130);
    }
  },

  // lit from where the sun is, so it goes through its phases, with a little of the planet's light on its dark side
  paintMoon(shift, put) {
    const s = SPACE_WINDOW;
    const R = s.moon;
    const cx = ((((262 - this.time * s.drift * 0.8 + 90) % s.sky) + s.sky) % s.sky) - 90 + shift;
    const cy = 25 + ((cx - 160) / 160) ** 2 * 5;
    const [x0, y0] = [Math.round(cx), Math.round(cy)];
    if (x0 < -R || x0 > 320 + R) return;
    // seas and craters: x, y, how big
    const SEAS = [[-4, -4, 4.2], [1, -5, 3], [-5, 2, 3.4], [4, -1, 2.6]];
    const CRATERS = [[3, 6, 1.6], [-2, 7, 1.1], [7, 3, 1.1]];
    const light = unitVector([this.sun[0] - (cx - 160) / s.far, this.sun[1], this.sun[2] + 0.75]);
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
      if (x * x + y * y > R * R + 4) continue;
      const lit = (x * light[0] - y * light[1]) / R + Math.sqrt(Math.max(0, 1 - (x * x + y * y) / R / R)) * light[2];
      const dark = SEAS.some(([a, b, r]) => Math.hypot(x - a, y - b) < r) ? 1 : CRATERS.some(([a, b, r]) => Math.hypot(x - a, y - b) < r) ? 2 : 0;
      const tone = lit < 0 ? 0 : lit < 0.16 ? 1 : lit < 0.42 ? 2 : 3;
      const TONES = [[[34, 38, 62], [28, 32, 54], [30, 34, 57]], [[104, 104, 124], [82, 84, 106], [90, 92, 112]], [[176, 174, 180], [138, 138, 152], [150, 148, 158]], [[236, 232, 220], [190, 188, 188], [206, 202, 196]]];
      put(x0 + x, y0 + y, packPx(...TONES[tone][dark]));
    }
  },

  // curtains of it standing on the night side's northern edge, folding over slowly
  paintAurora(shift, level, add) {
    const { top, radius: R } = SPACE_WINDOW;
    const t = this.time;
    for (let dx = -112; dx <= 84; dx++) {
      const fold = lightNoise(dx * 0.045 + t * 0.05, 31);
      const ends = Math.min(1, (dx + 112) / 40, (84 - dx) / 50);
      const strong = zeroToOne((fold - 0.3) * 2.2) * ends * level;
      if (strong < 0.05) continue;
      const ray = 0.55 + 0.45 * lightNoise(dx * 0.5 + t * 0.35, 37);
      const tall = Math.round(6 + 17 * strong * ray);
      const foot = Math.round(top.y + R - Math.sqrt(R * R - dx * dx)) - 1;
      for (let up = 0; up < tall; up++) {
        const v = up / tall;
        const by = Math.ceil((1 - v) * 4) / 4 * strong * ray;
        const [r, g, b] = v < 0.45 ? [40, 235, 130] : v < 0.72 ? [48, 150, 170] : [130, 60, 190];
        add(top.x + dx + shift, foot - up, r * by * 0.8, g * by * 0.8, b * by * 0.8);
      }
    }
  },

  // burning up in the air under you, so only seen where it's night
  paintMeteor(shift, add) {
    const m = this.meteor;
    if (!m || this.sun[2] > -0.2) return;
    const { top } = SPACE_WINDOW;
    const gone = m.t * 55;
    const fade = m.t < 0.35 ? 1 : 1 - (m.t - 0.35) / 0.25;
    for (let k = 0; k < Math.min(13, gone); k++) {
      const v = fade * (1 - k / 13);
      const along = gone - k;
      add(Math.round(top.x + m.x + shift + m.way * along), Math.round(top.y + 8 + m.y + (m.x / 190) ** 2 * 60 + along * 0.4), 255 * v, 240 * v, 200 * v);
    }
  },

  // a wheel turning for its gravity, on a hub that ships dock at
  paintStation(shift, put, add) {
    const { x, y } = SPACE_WINDOW.station;
    const cx = x + shift;
    const lit = this.sunUp > 0.2 || this.sun[2] > -0.1;
    const [bright, mid, dark] = lit ? [0xffeee6e0, 0xffb8a498, 0xff705c54] : [0xff80685c, 0xff58463c, 0xff382a24];
    const RX = 22;
    const RY = 7;
    const spin = this.time * 0.32;
    const around = (a, r = 1) => [Math.round(cx + Math.cos(a) * RX * r), Math.round(y + Math.sin(a) * RY * r)];
    // the half of the wheel behind the hub shows its inside, and the half in front its lit rim, three decks deep
    const rim = (behind) => {
      for (let k = 0; k < 200; k++) {
        const a = (k / 200) * Math.PI * 2;
        if (Math.sin(a) < 0 !== behind) continue;
        const [px, py] = around(a);
        const tones = behind ? [mid, dark, dark] : [bright, bright, mid, mid, dark];
        tones.forEach((c, j) => put(px, py + j, c));
      }
      // its windows, going round with it
      if (!behind) for (let k = 0; k < 18; k++) {
        const a = spin + (k / 18) * Math.PI * 2;
        if (Math.sin(a) < 0.05) continue;
        const [px, py] = around(a);
        put(px, py + 2, 0xff9ce0ff);
        if (k % 3) put(px + 1, py + 2, 0xff9ce0ff);
      }
    };
    const spokes = (behind) => {
      for (let k = 0; k < 4; k++) {
        const a = spin + (k / 4) * Math.PI * 2;
        if (Math.sin(a) < 0 !== behind) continue;
        for (let r = 3; r < RX; r++) {
          const [px, py] = around(a, r / RX);
          put(px, py, behind ? dark : bright);
          put(px, py + 1, behind ? dark : mid);
        }
      }
    };
    rim(true);
    spokes(true);
    // the hub: a mast, a dome, the drum the spokes meet and the dock
    const HUB = [[-14, 4, 0], [-10, 2, 1], [-8, 3, 2], [-5, 7, 3], [2, 2, 4], [4, 5, 2], [9, 2, 3]];
    for (const [from, rows, wide] of HUB) for (let dy = from; dy < from + rows; dy++) {
      for (let dx = -wide; dx <= wide; dx++) put(cx + dx, y + dy, !wide || dx < -wide / 3 ? bright : dx > wide / 3 ? dark : mid);
    }
    for (const dx of [-1, 1]) put(cx + dx, y - 3, 0xff9ce0ff);
    spokes(false);
    rim(false);
    // its beacon, a blink every couple of seconds
    if (this.time % 2.1 < 0.22) {
      put(cx, y - 15, 0xff6060ff);
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) add(cx + dx, y - 15 + dy, 120, 24, 24);
    }
  },

  paintShip(shift, put, add) {
    const { t, takes, to, home } = this.ship;
    const { x, y } = SPACE_WINDOW.station;
    const v = (home ? 1 - t / takes : t / takes) ** 2;
    const px = Math.round(x + shift + (to.x - x) * v);
    const py = Math.round(y + 10 + (to.y - y - 10) * v);
    const way = Math.sign(to.x - x) * (home ? -1 : 1);
    const lit = this.sunUp > 0.2 || this.sun[2] > -0.1;
    const SHAPE = ['..bbb..', 'mbbbbcb', 'dmmmmmm', '..dd...'];
    const COLOURS = { b: lit ? 0xffeee6e0 : 0xff947c70, m: lit ? 0xffb8a498 : 0xff64524a, d: lit ? 0xff705c54 : 0xff3c2e28, c: 0xfff0d080 };
    SHAPE.forEach((line, j) => [...line].forEach((c, k) => { if (c !== '.') put(px + (k - 3) * way, py + j - 1, COLOURS[c]); }));
    // its engine burns behind it while it speeds up, and it turns nothing round to brake: it's a small ship
    const burn = 3 + Math.floor(lightHash(Math.floor(this.time * 10), 41) * 3);
    if (!home) for (let k = 0; k < burn; k++) add(px - (4 + k) * way, py, 90 * (1 - k / burn), 190 * (1 - k / burn), 255 * (1 - k / burn));
  },
};
