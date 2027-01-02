// colour grading: a map's own finish over the whole world once it's drawn and lit, like a film's. a map
// picks one of MAP_GRADES in its file ("grade"), with Map > Colour grading in the editor (gradeeditor.js),
// which makes and changes them too. maps that pick the same one share it.
//
// mapcolours.js repaints a map's art before it's lit, and only the place. this is everything in the world,
// people too, with the light on it, and it can treat light and dark apart. outlines, health bars, words
// and the ui go on afterwards, so they never change (drawScene() in sketch.js).
//
// how: what every colour turns into is worked out once, for a cube of GRADE_CUBE a side, and the graphics
// card looks each px up in it. without a graphics card a coarser one's looked up in javascript (drawPlain()), as long
// as the world's drawn small enough (GRADE_MOST).
//
// a grade works in oklch, like MAP_COLOURS:
//   hues    [hue, the hue it becomes, times how strong], blended in between and round the circle. this
//           is most of a grade: greens can go fresher without the reds shouting
//   most    the strongest colours ease up to this, so what's already bright (lava, flowers) doesn't burn out
//   lift    how much lighter the middle gets. black and white stay put, so it never goes milky
//   darks   how much lighter only the dark half gets, for art painted dark. lift does it to faces and pale stone too, and
//           they bleach
//   brightest  how light white gets. the brightest ease down to it, so pale things in full sun don't glare
//   contrast  how much further apart light and dark get, black and white staying put too
//   shade   [colour, how much] is added to the dark half, on top of what's there, so nothing's greyed
//   light   the same for the light half
//   dusk, night  how much of it's left at sunrise and sunset, and at night, which have colours of their
//           own (LIGHT_SKIES in lightkinds.js). in between it fades from one to the other
//   byDay   { lift, contrast... }, any of these that are different by day, fading over as the lamps come on. for
//           somewhere painted dark for its nights
//   amount  how much of it there is all the time, 1 for all of it. dusk and night are out of this
//   warmth  -1 (cool) to 1 (warm)
//   strength  how strong every colour is, 1 as it was
//   colours { reds: [turn, strength, lighter] }, for any of GRADE_COLOURS: how many degrees it moves round the
//           colour wheel, how strong it is (1 as it was) and how much lighter (-1 to 1). on top of hues, and
//           what the sliders change (gradeeditor.js), so a grade tuned by hand keeps its hues
//
// each one's a file in assets/squimble-quest/grades/ (datafiles.js), with only what isn't in here
const GRADE_DEFAULTS = {
  // as they were. three, since it blends the short way round between two
  hues: [[0, 0, 1], [120, 120, 1], [240, 240, 1]],
  most: 1,
  lift: 0,
  contrast: 0,
  darks: 0,
  brightest: 1,
  warmth: 0,
  strength: 1,
  shade: ['#1f5a6e', 0],
  light: ['#ffe9c0', 0],
  colours: {},
  amount: 1,
  dusk: 0.6,
  night: 0.3,
  byDay: null,
};

// where each colour in a grade's `colours` is round the wheel. in between they're blended
const GRADE_COLOURS = { reds: 25, oranges: 60, yellows: 100, greens: 140, teals: 190, blues: 250, purples: 300, pinks: 350 };

// the most px graded without a graphics card
const GRADE_MOST = 600000;

const MAP_GRADES = {};

DataFiles.register('grade', {
  define: (name, settings) => defineType(MAP_GRADES, GRADE_DEFAULTS, 'grade', name, settings), // utils.js
  names: () => Object.keys(MAP_GRADES),
  toData: (name) => gradeSettings(MAP_GRADES[name]),
});

// a grade's settings that aren't the normal ones, for its file, and to tell if one's been changed
function gradeSettings(g) {
  const plain = { ...g, colours: Object.fromEntries(Object.entries(g.colours).filter(([, set]) => String(set) !== '0,1,0')) };
  return Object.fromEntries(Object.keys(GRADE_DEFAULTS)
    .filter((key) => JSON.stringify(plain[key]) !== JSON.stringify(GRADE_DEFAULTS[key]))
    .map((key) => [key, plain[key]]));
}

// 32 takes about 75 ms to work out, so it's done over GRADE_TIME ms a frame, with a rough cube of GRADE_ROUGH till
// then, which is about 10. one that's being dragged about only has the rough one (its `cube`, gradeeditor.js)
const GRADE_CUBE = 32;
const GRADE_ROUGH = 16;
const GRADE_TIME = 3;

// works out `cube` ({ g, n, bytes, done }) up to `until` (performance.now()). gives back whether that's all of it
function fillCube(cube, until = Infinity) {
  const { g, n, bytes } = cube;
  const at = (i) => (i * 255) / (n - 1);
  while (cube.done < n * n * n) {
    const i = cube.done++;
    bytes.set(gradeColour([at(i % n), at(Math.floor(i / n) % n), at(Math.floor(i / n / n))], g), i * 4);
    if (i % 64 === 63 && performance.now() > until) break;
  }
  return cube.done === n * n * n;
}

const emptyCube = (g, n) => ({ g, n, bytes: new Uint8Array(n * n * n * 4).fill(255), done: 0 });

// makeGrade() of each grade, worked out once. changing one makes a new object (gradeeditor.js)
const gradeParts = new WeakMap();

// the colour [r, g, b] (0 to 255) in grade g
function gradeColour(rgb, g) {
  let [L, A, B] = toOklab(rgb); // mapcolours.js
  const strength = Math.hypot(A, B);
  const from = ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360;
  if (!gradeParts.has(g)) gradeParts.set(g, makeGrade(g));
  const made = gradeParts.get(g);
  let [hue, times] = hueBecomes(g.hues, from);
  times *= g.strength;
  let lighter = g.lift;
  if (made.turns) {
    const [turn, stronger] = hueBecomes(made.turns, from);
    hue += turn;
    times *= stronger;
    // greys have no colour to go by, so they stay put
    lighter += hueBecomes(made.lights, from)[0] * 0.15 * Math.min(1, strength / 0.06);
  }
  // as it was up to half the most, then eased towards it
  const knee = g.most / 2;
  const much = strength * times;
  const kept = much <= knee ? much : knee + knee * Math.tanh((much - knee) / knee);
  const angle = (hue * Math.PI) / 180;
  // none at black or white
  const dark = made.shade.map((v) => v * Math.max(0, 1 - L / 0.6) * Math.min(1, L / 0.2));
  const light = made.light.map((v) => v * Math.max(0, (L - 0.5) / 0.5) * Math.min(1, (1 - L) / 0.1));
  L = Math.min(1, L);
  const middle = 4 * L * (1 - L);
  L += lighter * middle + g.contrast * Math.sin(2 * Math.PI * (L - 0.5)) * 0.25 * middle;
  const low = Math.min(1, L / 0.8);
  L += g.darks * 6.75 * low * (1 - low) ** 2; // all of it at a third of the way up, none at either end
  const high = Math.max(0, (L - 0.55) / 0.45);
  L -= (1 - g.brightest) * high * high * (3 - 2 * high);
  return fromOklab([L, Math.cos(angle) * kept + dark[0] + light[0] + made.warm[0] * middle, Math.sin(angle) * kept + dark[1] + light[1] + made.warm[1] * middle]);
}

// the parts of grade g that are the same for every colour: what the shade, light and warmth add, and its
// colours as tables for hueBecomes() (null if there aren't any)
function makeGrade(g) {
  const [shade, light] = [g.shade, g.light].map(([colour, far]) => toOklab(hexToRgb(colour)).slice(1).map((v) => v * far)); // particles.js
  const colours = Object.keys(g.colours).length > 0 ? Object.entries(GRADE_COLOURS).map(([name, hue]) => [hue, ...(g.colours[name] ?? [0, 1, 0])]) : null;
  return {
    shade, light,
    // towards orange, since yellow looks sickly
    warm: [0.02 * g.warmth, 0.035 * g.warmth],
    turns: colours?.map(([hue, turn, strength]) => [hue, turn, strength]),
    lights: colours?.map(([hue, , , lighter]) => [hue, lighter, 1]),
  };
}

// what grade g is by day, if that's different (byDay), or null. the same object every time
const dayGrades = new WeakMap();
function dayGrade(g) {
  if (!g.byDay) return null;
  if (!dayGrades.has(g)) dayGrades.set(g, { ...g, ...g.byDay, byDay: null });
  return dayGrades.get(g);
}

// how much of grade g shows under a sky (skyAt() in lighting.js), 0 to 1
function gradeAmount(g, { low = 0, dark }) {
  const day = 1 + (g.dusk - 1) * low;
  return day + (g.night - day) * dark;
}

// a map's grade, or null: what an open box is trying (map.gradeDraft, a name or a whole grade), or its own
function gradeOf(map) {
  const grade = map.gradeDraft ?? map.grade;
  if (typeof grade === 'object') return grade;
  return grade ? MAP_GRADES[grade] ?? null : null;
}

// a Picker for a map's grade (gradeeditor.js, atmosphere.js)
function gradePicker(value) {
  return new Picker({
    w: 180,
    choices: [...new Set(['', ...Object.keys(MAP_GRADES), value])],
    value,
    label: (name) => (!name ? 'none' : MAP_GRADES[name] ? name : `${name} (missing)`),
  });
}

const GRADE_VERTEX = `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3 : -1, gl_VertexID == 2 ? 3 : -1, 0, 1); }`;
const GRADE_FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler3D;
uniform sampler2D u_scene;
uniform sampler3D u_cube;
uniform sampler3D u_day;
uniform vec2 u_amount;
out vec4 px;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  vec3 c = texelFetch(u_scene, ivec2(at.x, textureSize(u_scene, 0).y - 1 - at.y), 0).rgb;
  // (one can be rough while the other isn't)
  float n = float(textureSize(u_cube, 0).x);
  float d = float(textureSize(u_day, 0).x);
  vec3 graded = texture(u_cube, (c * (n - 1.0) + 0.5) / n).rgb;
  vec3 day = texture(u_day, (c * (d - 1.0) + 0.5) / d).rgb;
  px = vec4(c + (graded - c) * u_amount.x + (day - c) * u_amount.y, 1);
}`;

const Grading = {
  // { gl, canvas, amount (the uniform: the grade's, and what it is by day's), scene (its texture), cubes (a texture for each grade used), rough (the
  // cubes still to be worked out finely) }, null till it's needed, and false if it can't be made
  card: null,

  start() {
    this.card = false;
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false });
    if (!gl) return;
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, GRADE_VERTEX], [gl.FRAGMENT_SHADER, GRADE_FRAGMENT]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, source);
      gl.compileShader(s);
      gl.attachShader(program, s);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn(`The colour grade's shader didn't work, so there isn't one: ${gl.getProgramInfoLog(program)}`);
      return;
    }
    gl.useProgram(program);
    gl.uniform1i(gl.getUniformLocation(program, 'u_cube'), 1);
    gl.uniform1i(gl.getUniformLocation(program, 'u_day'), 2);
    // the graphics card reset: it's all made again
    canvas.addEventListener('webglcontextlost', () => { this.card = null; }, { once: true });
    const scene = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, scene);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    this.card = { gl, canvas, amount: gl.getUniformLocation(program, 'u_amount'), scene, cubes: new Map(), rough: [] };
  },

  // puts grade g's cube where the shader reads it (texture 1, or 2 by day), working it out the first time. `others`
  // are wanted too
  useCube(g, texture = 1, others = []) {
    const { gl, cubes } = this.card;
    gl.activeTexture(gl.TEXTURE0 + texture);
    if (cubes.has(g)) gl.bindTexture(gl.TEXTURE_3D, cubes.get(g));
    else {
      // ones that have been changed since (gradeeditor.js) aren't needed any more
      for (const [old, cube] of cubes) {
        if (others.includes(old) || Object.values(MAP_GRADES).some((kept) => kept === old || dayGrade(kept) === old)) continue;
        gl.deleteTexture(cube);
        cubes.delete(old);
      }
      const cube = emptyCube(g, GRADE_ROUGH);
      fillCube(cube);
      cubes.set(g, gl.createTexture());
      this.sendCube(cube);
      if (!g.cube) this.card.rough.push(emptyCube(g, GRADE_CUBE));
      for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, wrap, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    }
    gl.activeTexture(gl.TEXTURE0);
  },

  // to the graphics card, where its grade's texture is
  sendCube({ g, n, bytes }) {
    const { gl, cubes } = this.card;
    gl.bindTexture(gl.TEXTURE_3D, cubes.get(g));
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, n, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
  },

  // a bit more of the next fine cube
  refine() {
    const { rough, cubes } = this.card;
    const [cube] = rough;
    if (!cube) return;
    // (changed since, in gradeeditor.js)
    const wanted = cubes.has(cube.g);
    if (wanted && !fillCube(cube, performance.now() + GRADE_TIME)) return;
    rough.shift();
    if (wanted) this.sendCube(cube);
  },

  // whether grades can be seen on the canvas being drawn on: there's a graphics card or it's small enough, and the
  // atmosphere isn't hidden (Atmosphere.hidden())
  shows() {
    const { width, height } = drawingContext.canvas;
    return !Atmosphere.hidden() && (this.onCard() || width * height <= GRADE_MOST);
  },

  onCard() {
    return LIGHTING.gpu && GLCanvas.on() && this.card !== false;
  },

  // how much grade g changes each of 32 x 32 x 32 colours, 3 numbers each, red first. kept per grade
  changes: new WeakMap(),
  changesOf(g) {
    if (!this.changes.has(g)) {
      const all = new Float32Array(32 * 32 * 32 * 3);
      for (let i = 0; i < 32768; i++) {
        const from = [(i & 31) << 3, ((i >> 5) & 31) << 3, (i >> 10) << 3];
        gradeColour(from, g).forEach((v, k) => { all[i * 3 + k] = v - from[k]; });
      }
      this.changes.set(g, all);
    }
    return this.changes.get(g);
  },

  // draw() without a graphics card: `amount` of grade g and `light` of what it is by day
  drawPlain(g, amount, day, light) {
    // worked out again as the hour changes, in steps too small to see
    const [a, b] = [amount, light].map((v) => Math.round(v * 50) / 50);
    const was = this.table;
    if (was?.g !== g || was.a !== a || was.b !== b) {
      const by = this.changesOf(g);
      const byDay = this.changesOf(day || g);
      const to = was?.to ?? new Uint32Array(32768);
      // (up to 248, as the bits left over are added on)
      const at = (i, k, from) => Math.max(0, Math.min(248, Math.round(from + by[i * 3 + k] * a + byDay[i * 3 + k] * b)));
      for (let i = 0; i < 32768; i++) to[i] = (at(i, 0, (i & 31) << 3) | (at(i, 1, ((i >> 5) & 31) << 3) << 8) | (at(i, 2, (i >> 10) << 3) << 16)) >>> 0;
      this.table = { g, a, b, to };
    }
    const { to } = this.table;
    const ctx = drawingContext;
    const image = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
    const px = new Uint32Array(image.data.buffer);
    for (let i = 0; i < px.length; i++) {
      const v = px[i];
      px[i] = (to[((v >> 3) & 31) | ((v >> 6) & 992) | ((v >> 9) & 31744)] + (v & 0x070707)) | 0xff000000;
    }
    ctx.putImageData(image, 0, 0);
  },

  // grades what's been drawn so far on the canvas being drawn on (sketch.js).
  draw(map) {
    const g = gradeOf(map);
    if (!g || !this.shows()) return;
    const look = lookOf(map); // atmosphere.js
    // under a roof there's no hour to go by
    const sky = look?.lightSun > 0 && PLACES[placeOf(map)].sky ? skyAt(look, Lighting.hourOn(map)) : null;
    const amount = g.amount * (sky ? gradeAmount(g, sky) : 1);
    if (amount <= 0) return;
    const day = sky && dayGrade(g);
    const light = day ? 1 - sky.dark : 0;
    if (!this.onCard()) return this.drawPlain(g, amount * (1 - light), day, amount * light);
    if (this.card === null) this.start();
    if (!this.card) return;
    const { gl, canvas, scene } = this.card;
    const ctx = drawingContext;
    const from = ctx.canvas;
    const { width, height } = from;
    // it only grows, and uses its bottom left corner: a new size every frame of a zoom took 5 ms each
    if (canvas.width < width || canvas.height < height) {
      canvas.width = Math.max(canvas.width, width);
      canvas.height = Math.max(canvas.height, height);
    }
    gl.viewport(0, 0, width, height);
    this.refine();
    this.useCube(g, 1, [day]);
    this.useCube(day || g, 2, [g]);
    gl.bindTexture(gl.TEXTURE_2D, scene);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, from);
    gl.uniform2f(this.card.amount, amount * (1 - light), amount * light);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // lost while drawing, it'd be a black screen
    if (gl.isContextLost()) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(canvas, 0, canvas.height - height, width, height, 0, 0, width, height);
    ctx.restore();
  },
};
