// colour grading: a map's own finish over the whole world once it's drawn and lit, like a film's. a map
// picks one of MAP_GRADES in its file ("grade", Map > Atmosphere's Map tab in the editor). it's just that
// map's, unlike its look, which other maps can share (atmosphere.js).
//
// mapcolours.js repaints a map's art before it's lit, and only the place. this is everything in the world,
// people too, with the light on it, and it can treat light and dark apart. outlines, health bars, words
// and the ui go on afterwards, so they never change (drawScene() in sketch.js).
//
// how: what every colour turns into is worked out once, for a cube of GRADE_CUBE a side, and the graphics
// card looks each px up in it. without a graphics card there's no grade, since every px would cost.
//
// a grade works in oklch, like MAP_COLOURS:
//   hues    [hue, the hue it becomes, times how strong], blended in between and round the circle. this
//           is most of a grade: greens can go fresher without the reds shouting
//   most    the strongest colours ease up to this, so what's already bright (lava, flowers) doesn't burn out
//   lift    how much lighter the middle gets. black and white stay put, so it never goes milky
//   contrast  how much further apart light and dark get, black and white staying put too
//   shade   [colour, how much] is added to the dark half, on top of what's there, so nothing's greyed
//   light   the same for the light half
//   dusk, night  how much of it's left at sunrise and sunset, and at night, which have colours of their
//           own (LIGHT_SKIES in lightkinds.js). in between it fades from one to the other
const MAP_GRADES = {
  '': { say: 'none' },
  // the hub: rich spring green, turning emerald in the shade, with peach paths
  'fresh-meadow': {
    say: 'fresh meadow',
    hues: [[25, 27, 1.05], [45, 44, 1.08], [60, 55, 1.08], [85, 84, 1.1], [105, 110, 1.1], [125, 129, 1.14], [140, 143, 1.2], [160, 158, 1.25], [230, 230, 1.15], [290, 295, 1.25], [350, 352, 1.15]],
    most: 0.26,
    lift: 0.035,
    contrast: 0.16,
    shade: ['#007a6a', 0.45],
    light: ['#ffefb8', 0.2],
    dusk: 0.6,
    night: 0.3,
  },
  // the marketplace: rose and cream stone, leaves in a softer spring green, turquoise water and bright awnings
  'market-day': {
    say: 'market day',
    hues: [[10, 8, 1.3], [30, 28, 1.25], [55, 50, 1.12], [80, 68, 1.05], [98, 96, 1.1], [112, 124, 1.35], [130, 137, 1.4], [165, 172, 1.4], [205, 207, 1.18], [235, 224, 1.18], [300, 312, 1.35], [350, 354, 1.25]],
    most: 0.25,
    lift: 0.045,
    contrast: 0.18,
    shade: ['#5a2080', 0.25],
    light: ['#ffd9c8', 0.3],
    dusk: 0.5,
    night: 0.35,
  },
};

const GRADE_CUBE = 32;

// the colour [r, g, b] (0 to 255) in grade g
function gradeColour(rgb, g) {
  let [L, A, B] = toOklab(rgb); // mapcolours.js
  const strength = Math.hypot(A, B);
  const [hue, times] = hueBecomes(g.hues, ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360);
  // as it was up to half the most, then eased towards it
  const knee = g.most / 2;
  const much = strength * times;
  const kept = much <= knee ? much : knee + knee * Math.tanh((much - knee) / knee);
  const angle = (hue * Math.PI) / 180;
  // the shade and light it adds, worked out once
  g.adds ??= [g.shade, g.light].map(([colour, far]) => toOklab(hexToRgb(colour)).slice(1).map((v) => v * far)); // particles.js
  // none at black or white
  const dark = g.adds[0].map((v) => v * Math.max(0, 1 - L / 0.6) * Math.min(1, L / 0.2));
  const light = g.adds[1].map((v) => v * Math.max(0, (L - 0.5) / 0.5) * Math.min(1, (1 - L) / 0.1));
  L = Math.min(1, L);
  L += g.lift * 4 * L * (1 - L) + g.contrast * Math.sin(2 * Math.PI * (L - 0.5)) * 0.25 * 4 * L * (1 - L);
  return fromOklab([L, Math.cos(angle) * kept + dark[0] + light[0], Math.sin(angle) * kept + dark[1] + light[1]]);
}

// how much of grade g shows under a sky (skyAt() in lighting.js), 0 to 1
function gradeAmount(g, { low = 0, dark }) {
  const day = 1 + (g.dusk - 1) * low;
  return day + (g.night - day) * dark;
}

// a map's grade, or null: the atmosphere box's pick while that's open (map.gradeDraft), or its own
function gradeOf(map) {
  const name = map.gradeDraft ?? map.grade;
  return name ? MAP_GRADES[name] ?? null : null;
}

// a Picker for a map's grade (atmosphere.js)
function gradePicker(value) {
  return new Picker({
    w: 180,
    choices: [...new Set([...Object.keys(MAP_GRADES), value])],
    value,
    label: (name) => MAP_GRADES[name]?.say ?? `${name} (missing)`,
  });
}

const GRADE_VERTEX = `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3 : -1, gl_VertexID == 2 ? 3 : -1, 0, 1); }`;
const GRADE_FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler3D;
uniform sampler2D u_scene;
uniform sampler3D u_cube;
uniform float u_amount;
out vec4 px;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  vec3 c = texelFetch(u_scene, ivec2(at.x, textureSize(u_scene, 0).y - 1 - at.y), 0).rgb;
  float n = float(textureSize(u_cube, 0).x);
  px = vec4(mix(c, texture(u_cube, (c * (n - 1.0) + 0.5) / n).rgb, u_amount), 1);
}`;

const Grading = {
  // { gl, canvas, amount (the uniform), scene (its texture), cubes (a texture for each grade used) }, null till
  // it's needed, and false if it can't be made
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
    // the graphics card reset: it's all made again
    canvas.addEventListener('webglcontextlost', () => { this.card = null; }, { once: true });
    const scene = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, scene);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    this.card = { gl, canvas, amount: gl.getUniformLocation(program, 'u_amount'), scene, cubes: new Map() };
  },

  // puts grade g's cube where the shader reads it, working it out the first time
  useCube(g) {
    const { gl, cubes } = this.card;
    gl.activeTexture(gl.TEXTURE1);
    if (cubes.has(g)) gl.bindTexture(gl.TEXTURE_3D, cubes.get(g));
    else {
      const n = GRADE_CUBE;
      const bytes = new Uint8Array(n * n * n * 4).fill(255);
      const at = (i) => (i * 255) / (n - 1);
      for (let i = 0; i < n * n * n; i++) bytes.set(gradeColour([at(i % n), at(Math.floor(i / n) % n), at(Math.floor(i / n / n))], g), i * 4);
      cubes.set(g, gl.createTexture());
      gl.bindTexture(gl.TEXTURE_3D, cubes.get(g));
      gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, n, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
      for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, wrap, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    }
    gl.activeTexture(gl.TEXTURE0);
  },

  // grades what's been drawn so far on the canvas being drawn on (sketch.js). hidden with the atmosphere
  // (Atmosphere.hidden())
  draw(map) {
    const g = gradeOf(map);
    if (!g || Atmosphere.hidden() || !LIGHTING.gpu || !GLCanvas.on()) return;
    const look = lookOf(map); // atmosphere.js
    // under a roof there's no hour to go by
    const amount = look?.lightSun > 0 && PLACES[placeOf(map)].sky ? gradeAmount(g, skyAt(look, Lighting.hourOn(map))) : 1;
    if (amount <= 0) return;
    if (this.card === null) this.start();
    if (!this.card) return;
    const { gl, canvas, scene } = this.card;
    const ctx = drawingContext;
    const from = ctx.canvas;
    if (canvas.width !== from.width || canvas.height !== from.height) {
      canvas.width = from.width;
      canvas.height = from.height;
      gl.viewport(0, 0, canvas.width, canvas.height);
    }
    this.useCube(g);
    gl.bindTexture(gl.TEXTURE_2D, scene);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, from);
    gl.uniform1f(this.card.amount, amount);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // lost while drawing, it'd be a black screen
    if (gl.isContextLost()) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(canvas, 0, 0);
    ctx.restore();
  },
};
