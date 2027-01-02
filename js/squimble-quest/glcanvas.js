// canvases on the graphics card, for lighting.js. sheet() gives { canvas, ctx } like lightCanvas(), with
// the parts of a 2D context the lighting draws with, so its code is the same on either. what it saves:
// - a 2D canvas costs a couple of microseconds a call here and as much again in the browser's GPU
//   process, and drawing one canvas onto another makes the browser finish the first. a frame of light
//   is hundreds of calls between two dozen canvases
// - these are all textures of the one WebGL 2 context. a call only writes down a quad (24 floats), and
//   a sheet's quads are drawn together once something reads it (or what they read is about to change)
// without WebGL 2, or on a software one, start() is false and the lighting uses 2D canvases, as it did.
//
// what's different from a 2D canvas (tests/glcanvas.html draws both ways and compares them):
// - only what the lighting uses: fillRect, clearRect, drawImage, paths of rects and convex shapes,
//   linear, radial (from its middle) and conic gradients, blur() and the light tone filter, and the
//   blends in GL_BLENDS. no text, strokes, patterns or reading back (GLCanvas.pixels() is for tests)
// - fill('evenodd') and clip('evenodd') are the first rect less the others
// - 'copy' and 'destination-in' clear what's outside what's drawn, as a 2D canvas does
// - a real canvas drawn on one (the atlas) is sent over once a frame, or when its `stamp` changes if
//   it has one. draw on it again in the same frame and GLCanvas.changed(canvas) sends it again. px with no
//   canvas can be drawn from too: { width, height, bytes, stamp, from, to }, to send the rows from to to, with
//   alpha set if they're only how solid each px is, a byte each (rain.js)

// is a WebGL context worked out by the processor, with no graphics card? a browser can give one without
// saying (failIfMajorPerformanceCaveat), and it's several times slower than 2D canvases are
function softwareGL(gl) {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return /swiftshader|llvmpipe|softpipe|basic render|software/i.test(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
}

const GLCanvas = {
  // the context (false once it's failed) and its canvas
  gl: null,
  canvas: null,
  // goes up every frame (frame()), for sending real canvases over
  stamp: 0,
  // the texture on each unit, for those that change
  bound: [],
  // quads to draw (putQuads()), written round and round a texture this many rows of 1024 texels, and what
  // was flushed but not drawn yet (drawWaiting()), which round of those it is
  quads: null,
  quadRows: 256,
  quadsAt: 0,
  quadsSent: 0,
  flushed: [],
  round: 1,
  // real canvases' textures
  sent: new Map(),
  // floats a quad: its box (4, px), the way back from px to the picture or fill (3 and 3) with its kind
  // and alpha after each, the part of the picture or fill it's kept to (4), its colour, gradient or
  // perspective row (4), and its rounded box or sweep (4)
  floatsEach: 24,
  // shapes' edges and gradients' colours, 4 floats a texel, written round and round (put())
  data: new Float32Array(1024 * 64 * 4),
  dataAt: 0,
  dataSent: 0,
  dataAge: 1,
  // where on the canvas each one that present()s goes, side by side. what's there stays for later frames, till the
  // canvas has to grow, which wipes it (grown goes up)
  places: { light: { x: 0, w: 0, h: 0 }, rain: { x: 0, w: 0, h: 0 } },
  grown: 0,
  colours: new Map(),

  // the context and its programs while the graphics card makes them, or false without one (begin())
  making: null,

  // asks for the programs without waiting for them, as waiting stops the whole page for about half a second
  begin() {
    if (typeof document === 'undefined' || !document.createElement) return false;
    // off the page where it can be, so what's on it is handed over rather than copied (present())
    const handed = typeof OffscreenCanvas !== 'undefined';
    const canvas = handed ? new OffscreenCanvas(1, 1) : document.createElement('canvas');
    const gl = canvas.getContext?.('webgl2', { alpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: !handed, premultipliedAlpha: true, failIfMajorPerformanceCaveat: true });
    if (!gl || softwareGL(gl)) return false;
    // on before the programs are asked for, or asking if they're done waits for them (made())
    const parallel = gl.getExtension('KHR_parallel_shader_compile');
    const programs = {};
    for (const [name, main] of Object.entries(GL_CANVAS_SHADERS)) {
      const program = gl.createProgram();
      for (const [type, source] of [[gl.VERTEX_SHADER, GL_CANVAS_VERTEX], [gl.FRAGMENT_SHADER, GL_CANVAS_FRAGMENT.replaceAll('GL_PICTURES', GL_PICTURES) + main]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, source);
        gl.compileShader(s);
        gl.attachShader(program, s);
      }
      gl.linkProgram(program);
      programs[name] = { program };
    }
    return { canvas, gl, programs, parallel };
  },

  // a promise for when start() won't have to wait
  async made() {
    if (this.gl !== null) return;
    this.making ??= this.begin();
    const { gl, programs, parallel } = this.making;
    if (!parallel) return;
    const busy = ({ program }) => !gl.isContextLost() && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR);
    while (Object.values(programs).some(busy)) await new Promise((done) => setTimeout(done, 20));
  },

  start() {
    if (this.gl !== null) return this.gl;
    this.gl = false;
    const making = this.making ?? this.begin();
    this.making = null;
    if (!making) return false;
    const { canvas, gl, programs } = making;
    for (const p of Object.values(programs)) {
      if (!gl.getProgramParameter(p.program, gl.LINK_STATUS)) {
        console.warn(`Lighting's shaders didn't work, so it's on 2D canvases: ${gl.getProgramInfoLog(p.program)}`);
        return false;
      }
      gl.useProgram(p.program);
      for (const u of ['size', 'tex', 'mask', 'masked', 'data', 'quads', 'base', 'way', 'sigma', 'tone']) p[u] = gl.getUniformLocation(p.program, `u_${u}`);
      gl.uniform1iv(p.tex, Array.from({ length: GL_PICTURES }, (_, i) => 4 + i));
      gl.uniform1i(p.mask, 1);
      gl.uniform1i(p.data, 2);
      gl.uniform1i(p.quads, 3);
    }
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.gl = false;
    });
    // the computer's been asleep, or its driver updated. start() makes everything again
    canvas.addEventListener('webglcontextrestored', () => {
      this.gl = null;
      this.sent.clear();
      GLSheet.waiting.clear();
      this.flushed = [];
      this.round++;
    });
    this.gl = gl;
    for (const [unit, rows] of [[gl.TEXTURE2, 64], [gl.TEXTURE3, this.quadRows]]) {
      gl.activeTexture(unit);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 1024, rows, 0, gl.RGBA, gl.FLOAT, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    }
    gl.activeTexture(gl.TEXTURE0);
    // what's bound when there's no picture or cut to read: never a sheet, which might be the one being
    // drawn on
    this.blank = this.texture();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    this.bound = Array(4 + GL_PICTURES).fill(null);
    for (const unit of [1, ...Array.from({ length: GL_PICTURES }, (_, i) => 4 + i)]) this.bind(unit, this.blank);
    gl.activeTexture(gl.TEXTURE0);
    gl.enable(gl.BLEND);
    this.most = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    Object.assign(this, { canvas, programs, blend: null, program: null, target: null });
    for (const place of Object.values(this.places)) Object.assign(place, { x: 0, w: 0, h: 0 });
    // cut down shapes for clip(), and a blur's two steps
    this.clipSheet = new GLSheet();
    this.blurSheets = [new GLSheet(), new GLSheet(), new GLSheet()];
    return gl;
  },

  // the context, or false for 2D canvases. sheets only work with the one they were made on
  on() {
    return this.start() && !this.gl.isContextLost() ? this.gl : false;
  },

  // { canvas, ctx } drawn on the graphics card
  sheet() {
    const canvas = new GLSheet();
    return { canvas, ctx: canvas.ctx };
  },

  // a new frame: real canvases have changed
  frame() {
    this.drawWaiting();
    this.stamp++;
    for (const [canvas, node] of this.sent) {
      if (this.stamp - node.used < 600) continue;
      // sheets with something of it still to draw do that first, or it would come out blank
      for (const r of node.readers) r.flush();
      this.drawWaiting();
      this.bound.forEach((tex, unit) => tex === node.tex && this.bind(unit, this.blank));
      this.gl.activeTexture(this.gl.TEXTURE0);
      this.gl.deleteTexture(node.tex);
      this.sent.delete(canvas);
    }
  },

  bind(unit, tex) {
    if (this.bound[unit] === tex) return;
    this.gl.activeTexture(this.gl.TEXTURE0 + unit);
    this.gl.bindTexture(this.gl.TEXTURE_2D, tex);
    this.bound[unit] = tex;
  },

  changed(canvas) {
    const node = this.sent.get(canvas);
    if (node) node.stamp = null;
  },

  texture() {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  },

  // what picture img (a sheet or a real canvas) is read from: { tex, w, h, readers }, up to date
  source(img) {
    if (img instanceof GLSheet) {
      img.flush();
      return img.ready();
    }
    let node = this.sent.get(img);
    if (!node) this.sent.set(img, (node = { tex: this.texture(), w: 0, h: 0, stamp: null, readers: new Set(), used: 0 }));
    const stamp = img.stamp ?? this.stamp;
    node.used = this.stamp;
    if (node.stamp !== stamp) {
      for (const r of node.readers) r.flush();
      node.readers.clear();
      if (this.inUse(node)) this.drawWaiting();
      const gl = this.gl;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, node.tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      if (img.bytes) {
        const [format, each] = img.alpha ? [gl.ALPHA, 1] : [gl.RGBA, 4];
        if (node.w !== img.width || node.h !== img.height) gl.texImage2D(gl.TEXTURE_2D, 0, format, img.width, img.height, 0, format, gl.UNSIGNED_BYTE, img.bytes);
        else if (img.from < img.to) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, img.from, img.width, img.to - img.from, format, gl.UNSIGNED_BYTE, img.bytes, img.from * img.width * each);
        img.from = Infinity;
        img.to = 0;
      } else if (node.w === img.width && node.h === img.height) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, img);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      // (not for data: a place or an edge times its alpha, 0, would be nothing)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      Object.assign(node, { stamp, w: img.width, h: img.height });
    }
    return node;
  },

  // room for n texels of data, and where they start. they stay good till dataAge changes
  room(n) {
    const most = this.data.length / 4;
    if (this.dataAt + n > most) {
      // round again: everything still to be drawn is drawn first, as it reads what's written over
      for (const s of GLSheet.waiting) s.flush();
      this.drawWaiting();
      this.dataAt = this.dataSent = 0;
      this.dataAge++;
    }
    const at = this.dataAt;
    this.dataAt += n;
    return at;
  },

  sendData() {
    if (this.dataSent === this.dataAt) return;
    const gl = this.gl;
    const from = Math.floor(this.dataSent / 1024);
    const to = Math.ceil(this.dataAt / 1024);
    gl.activeTexture(gl.TEXTURE2);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, from, 1024, to - from, gl.RGBA, gl.FLOAT, this.data, from * 4096);
    this.dataSent = this.dataAt;
  },

  // n quads' floats put with the ones to send, and the texel they start at
  putQuads(floats, n) {
    const texels = n * 6;
    this.quads ??= new Float32Array(this.quadRows * 4096);
    // round again, over ones that have been drawn
    if (this.quadsAt + texels > this.quadRows * 1024) {
      this.drawWaiting();
      this.quadsAt = this.quadsSent = 0;
    }
    const at = this.quadsAt;
    this.quads.set(floats.subarray(0, texels * 4), at * 4);
    this.quadsAt += texels;
    return at;
  },

  // draws the flushed sheets' runs, in the order they were flushed. they wait for each other so all their
  // quads can be sent over at once, as sending costs about the same however much it is. anything that
  // changes a texture one of them reads or draws on calls this first (inUse())
  drawWaiting() {
    const { flushed } = this;
    if (!flushed.length) return;
    this.flushed = [];
    this.round++;
    const gl = this.gl;
    this.sendData();
    const from = this.quadsSent >> 10;
    const to = Math.ceil(this.quadsAt / 1024);
    gl.activeTexture(gl.TEXTURE3);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, from, 1024, to - from, gl.RGBA, gl.FLOAT, this.quads, from * 4096);
    this.quadsSent = this.quadsAt;
    for (const f of flushed) this.drawRuns(f);
  },

  // does anything waiting to be drawn use sheet or picture node?
  inUse(node) {
    return node.round === this.round;
  },

  drawRuns({ sheet, w, h, base, runs }) {
    const gl = this.gl;
    if (this.target !== sheet) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, sheet.buffer);
      gl.viewport(0, 0, w, h);
      this.target = sheet;
    }
    // nothing can be reading what's being drawn on, even if no quad does
    for (let i = 1; i < this.bound.length; i++) if (this.bound[i] === sheet.tex) this.bind(i, this.blank);
    for (const run of runs) {
      const p = this.programs[run.program];
      if (this.program !== p) {
        gl.useProgram(p.program);
        this.program = p;
      }
      if (p.w !== w || p.h !== h) gl.uniform2f(p.size, (p.w = w), (p.h = h));
      if (p.from !== base) gl.uniform1i(p.base, (p.from = base));
      const masked = run.mask ? 1 : 0;
      if (p.cuts !== masked) gl.uniform1i(p.masked, (p.cuts = masked));
      if (run.way) {
        gl.uniform2f(p.way, run.way[0], run.way[1]);
        gl.uniform1f(p.sigma, run.sigma);
      }
      if (run.program === 'tone' && !p.set) {
        gl.uniform1fv(p.tone, Float32Array.from({ length: 33 }, (_, i) => lightTone((i / 32) * LIGHTING.headroom)));
        p.set = true;
      }
      if (this.blend !== run.blend) {
        const [equation, ...how] = GL_BLENDS[run.blend];
        gl.blendEquation(gl[equation]);
        gl.blendFuncSeparate(...how.map((k) => gl[k]));
        this.blend = run.blend;
      }
      if (run.mask) this.bind(1, run.mask.tex);
      for (let i = 0; i < run.nodes.length; i++) this.bind(4 + i, run.nodes[i].tex);
      gl.drawArrays(gl.TRIANGLES, run.from * 6, (run.to - run.from) * 6);
    }
  },

  // css colour as [r, g, b, a], 0 to 1, a not multiplied in. '#000', '#fff', rgb() and rgba()
  colour(css) {
    let c = this.colours.get(css);
    if (c) return c;
    if (this.colours.size > 5000) this.colours.clear();
    if (css[0] === '#') {
      const wide = css.length > 5 ? 2 : 1;
      c = [0, 1, 2].map((i) => parseInt(css.slice(1 + i * wide, 1 + (i + 1) * wide).repeat(3 - wide), 16) / 255);
      c.push(1);
    } else {
      const n = css.match(/[\d.]+/g).map(Number);
      c = [n[0] / 255, n[1] / 255, n[2] / 255, n[3] ?? 1];
    }
    this.colours.set(css, c);
    return c;
  },

  // sheets one above the other on the real canvas, the top left w x h of each, for the game's canvas
  // to draw. gives back the canvas, or its picture: sheet i's at y = i * h, and x = places[who].x. it lasts till who's next
  present(sheets, w, h, who = 'light') {
    const gl = this.gl;
    const { light, rain } = this.places;
    const place = this.places[who];
    if (place.w < w || place.h < h * sheets.length) {
      // (the rain's are made for where the zoom's going already)
      const grow = who === 'light' ? grownTo : (v) => v;
      if (place.w < w) place.w = grow(w);
      if (place.h < h * sheets.length) place.h = grow(h) * sheets.length;
      rain.x = light.w;
      this.canvas.width = light.w + rain.w;
      this.canvas.height = Math.max(light.h, rain.h);
      this.grown++;
    }
    const H = this.canvas.height;
    // (ready() first, as making a sheet's buffer changes what's being drawn on)
    for (const s of sheets) {
      s.flush();
      s.ready();
    }
    this.drawWaiting();
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    sheets.forEach((s, i) => {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, s.ready().buffer);
      gl.blitFramebuffer(0, 0, w, h, place.x, H - i * h, place.x + w, H - (i + 1) * h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    });
    this.target = null;
    if (!this.canvas.transferToImageBitmap) return this.canvas;
    // the game's canvas had to copy all of it to draw it, waiting for the graphics card to be done
    place.shown?.close();
    return (place.shown = this.canvas.transferToImageBitmap());
  },

  // a sheet's px as a canvas gives them (tests)
  pixels(sheet, x, y, w, h) {
    sheet.flush();
    sheet.ready();
    this.drawWaiting();
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, sheet.buffer);
    this.target = null;
    const px = new Uint8Array(w * h * 4);
    gl.readPixels(x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    for (let i = 0; i < px.length; i += 4) {
      const a = px[i + 3];
      if (a && a < 255) for (let c = 0; c < 3; c++) px[i + c] = Math.min(255, Math.round((px[i + c] * 255) / a));
    }
    return px;
  },
};

// how many pictures a run of quads can read, on texture units from 4 up (0 is for sending things over)
const GL_PICTURES = 8;

// kinds of quad (GL_CANVAS_SHADERS.draw)
const GL_KIND = { solid: 0, image: 1, smooth: 2, skewed: 3, skewedSmooth: 4, radial: 5, linear: 6, conic: 7, shape: 8, average: 9, core: 10 };

// a quad's 6 texels (floatsEach) are read by which one it is, so there are no attributes to point
// anywhere for each run
const GL_CANVAS_VERTEX = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform vec2 u_size;
uniform sampler2D u_quads;
uniform int u_base;
flat out vec4 v_x, v_y, v_rect, v_paint, v_extra;
vec4 part(int i) {
  return texelFetch(u_quads, ivec2(i & 1023, i >> 10), 0);
}
void main() {
  int k = gl_VertexID % 6;
  int at = u_base + gl_VertexID / 6 * 6;
  vec4 box = part(at);
  v_x = part(at + 1); v_y = part(at + 2); v_rect = part(at + 3); v_paint = part(at + 4); v_extra = part(at + 5);
  vec2 corner = vec2(k == 1 || k == 2 || k == 4 ? 1.0 : 0.0, k > 1 && k != 3 ? 1.0 : 0.0);
  gl_Position = vec4(mix(box.xy, box.zw, corner) / u_size * 2.0 - 1.0, 0.0, 1.0);
}`;

const GL_CANVAS_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D u_tex[GL_PICTURES], u_mask, u_data;
#define PIC u_tex[0]
uniform bool u_masked;
flat in vec4 v_x, v_y, v_rect, v_paint, v_extra;
out vec4 o_colour;
// how much of a px from t - h to t + h is within lo to hi
float covered(float t, float h, float lo, float hi) {
  return clamp((min(t + h, hi) - max(t - h, lo)) / (2.0 * h), 0.0, 1.0);
}
vec4 datum(float at) {
  int i = int(at);
  return texelFetch(u_data, ivec2(i & 1023, i >> 10), 0);
}
`;

const GL_CANVAS_SHADERS = {
  // everything but the ones below. a run of quads can read up to GL_PICTURES pictures, and each one's
  // v_x.w is its kind + 16 times its picture
  draw: `
vec4 texel(ivec2 p) {
  switch ((int(v_x.w) >> 4) & 7) {
    case 0: return texelFetch(u_tex[0], p, 0);
    case 1: return texelFetch(u_tex[1], p, 0);
    case 2: return texelFetch(u_tex[2], p, 0);
    case 3: return texelFetch(u_tex[3], p, 0);
    case 4: return texelFetch(u_tex[4], p, 0);
    case 5: return texelFetch(u_tex[5], p, 0);
    case 6: return texelFetch(u_tex[6], p, 0);
    default: return texelFetch(u_tex[7], p, 0);
  }
}
vec4 smoothly(vec2 p) {
  switch ((int(v_x.w) >> 4) & 7) {
    case 0: return textureLod(u_tex[0], p / vec2(textureSize(u_tex[0], 0)), 0.0);
    case 1: return textureLod(u_tex[1], p / vec2(textureSize(u_tex[1], 0)), 0.0);
    case 2: return textureLod(u_tex[2], p / vec2(textureSize(u_tex[2], 0)), 0.0);
    case 3: return textureLod(u_tex[3], p / vec2(textureSize(u_tex[3], 0)), 0.0);
    case 4: return textureLod(u_tex[4], p / vec2(textureSize(u_tex[4], 0)), 0.0);
    case 5: return textureLod(u_tex[5], p / vec2(textureSize(u_tex[5], 0)), 0.0);
    case 6: return textureLod(u_tex[6], p / vec2(textureSize(u_tex[6], 0)), 0.0);
    default: return textureLod(u_tex[7], p / vec2(textureSize(u_tex[7], 0)), 0.0);
  }
}
// the gradient's colour t of the way along: v_extra.y colours from texel v_extra.x, each with its place after them
vec4 gradient(float t) {
  int n = int(v_extra.y);
  float at = v_extra.x;
  t = clamp(t, 0.0, 1.0);
  vec4 c = datum(at);
  if (v_extra.z > 0.5) {
    float k = t * float(n - 1);
    float i = min(floor(k), float(n - 2));
    c = mix(datum(at + i), datum(at + i + 1.0), k - i);
  } else {
    float before = datum(at + float(n)).r;
    for (int i = 1; i < n; i++) {
      float here = datum(at + float(n + i)).r;
      if (t >= before) c = here > before ? mix(datum(at + float(i - 1)), datum(at + float(i)), min(1.0, (t - before) / (here - before))) : datum(at + float(i));
      before = here;
    }
  }
  c.rgb *= c.a;
  // the browser's own dither, so a smooth falloff has no steps
  int x = int(gl_FragCoord.x);
  int y = int(gl_FragCoord.y) ^ x;
  int m = (y & 1) << 5 | (x & 1) << 4 | (y & 2) << 2 | (x & 2) << 1 | (y & 4) >> 1 | (x & 4) >> 2;
  c.rgb = clamp(c.rgb + (float(m) / 64.0 - 63.0 / 128.0) / 255.0, 0.0, c.a);
  return c;
}
void main() {
  vec2 p = gl_FragCoord.xy;
  int kind = int(v_x.w) & 15;
  float x = dot(v_x.xy, p) + v_x.z;
  float y = dot(v_y.xy, p) + v_y.z;
  float cover = 1.0;
  vec4 c;
  if (kind == 1 || kind == 2 || kind >= 9) {
    if (p.x < v_extra.x || p.y < v_extra.y || p.x > v_extra.z || p.y > v_extra.w) cover = 0.0;
  } else if (kind != 8) {
    cover = covered(x, length(v_x.xy) * 0.5, v_rect.x, v_rect.z) * covered(y, length(v_y.xy) * 0.5, v_rect.y, v_rect.w);
  }
  // (the bit more settles a middle that's right between two of the picture's px, as a 2D canvas does)
  if (kind == 0) c = v_paint;
  else if (kind == 10) {
    c = texel(ivec2(floor(vec2(x, y))));
    c *= pow(c.a, 7.0);
  } else if (kind == 1 || kind == 3) c = texel(ivec2(clamp(floor(vec2(x, y) - 0.001), floor(v_rect.xy), max(floor(v_rect.xy), ceil(v_rect.zw) - 1.0))));
  else if (kind == 2 || kind == 4) c = smoothly(clamp(vec2(x, y), v_rect.xy + 0.5, max(v_rect.xy + 0.5, v_rect.zw - 0.5)));
  else if (kind == 5) c = gradient(length(vec2(x, y) - v_paint.xy) / v_paint.z);
  else if (kind == 6) {
    vec2 way = v_paint.zw - v_paint.xy;
    c = gradient(dot(vec2(x, y) - v_paint.xy, way) / dot(way, way));
  } else if (kind == 7) {
    vec2 d = vec2(x, y) - v_paint.xy;
    c = gradient(fract((atan(d.y, d.x) - v_paint.z) / 6.28318530718));
  } else if (kind == 8) {
    // a convex shape: v_paint.y edges from texel v_paint.x, each (a, b, c), a x + b y + c px inside it
    int n = int(v_paint.y);
    for (int i = 0; i < n; i++) cover *= clamp(dot(datum(v_paint.x + float(i)).xyz, vec3(p, 1.0)) + 0.5, 0.0, 1.0);
    c = vec4(0.0, 0.0, 0.0, 1.0);
  } else {
    // the average of all the px that go into this one
    vec2 h = max(vec2(0.5), vec2(abs(v_x.x), abs(v_y.y)) * 0.5);
    vec2 from = max(vec2(x, y) - h, v_rect.xy);
    vec2 to = min(vec2(x, y) + h, v_rect.zw);
    c = vec4(0.0);
    float all = 0.0;
    for (float j = floor(from.y); j < to.y; j += 1.0) {
      for (float i = floor(from.x); i < to.x; i += 1.0) {
        float w = (min(i + 1.0, to.x) - max(i, from.x)) * (min(j + 1.0, to.y) - max(j, from.y));
        c += texel(ivec2(int(i), int(j))) * w;
        all += w;
      }
    }
    c /= max(1e-6, all);
  }
  if (u_masked) cover *= texelFetch(u_mask, ivec2(p), 0).a;
  o_colour = c * (v_y.w * cover);
  if ((int(v_x.w) & 128) != 0) o_colour.rgb = vec3(0.0);
}`,
  // drawProjected(): a picture in perspective, and swept (Lighting.layShadow()). (x, y) where a px is in the
  // source rect (v_rect: its x, y, w and h) over q. its distance to each edge, over a px either side, is
  // how much it covers. a swept one (v_extra.xy: the way, canvas px at its own size) is every copy of
  // it moved up to that way times how much bigger it's drawn there (1 / q), as a solid's depth is
  projected: `
// (lo, hi) kept to where a + b v is within min to max
vec2 within(vec2 r, float a, float b, float lo, float hi) {
  if (abs(b) < 1e-9) return a >= lo && a <= hi ? r : vec2(1.0, 0.0);
  float v0 = (lo - a) / b;
  float v1 = (hi - a) / b;
  return vec2(max(r.x, min(v0, v1)), min(r.y, max(v0, v1)));
}
// where the picture (its middle mid across, half wide) shows how a round thing's shape goes at x, s of the way
// back through its base: as if it was turned on a lathe, so it's as far from the middle all the way round
float lathe(float x, float s, float mid, float half_) {
  float back = (2.0 * s - 1.0) * half_;
  return mid + (x < mid ? -1.0 : 1.0) * length(vec2(x - mid, back));
}
vec4 picture(vec2 at) {
  return textureLod(PIC, clamp(v_rect.xy + at, v_rect.xy + 0.5, v_rect.xy + max(vec2(0.5), v_rect.zw - 0.5)) / vec2(textureSize(PIC, 0)), 0.0);
}
// the most of the picture any copy puts at p. the transform the other way (f) is the inverse's inverse;
// a copy s of the way along puts the picture's (x, y) at (f01 (x, y, 1) + s way) / w, w = f2 (x, y, 1).
// for p that's two straight lines in x, s and y, so the px of the picture that land on p lie on a line
// through it: kept to the picture and 0 <= s <= 1, it's stepped along half a px of the picture at a
// time. stepping along the canvas instead, lit side on (the picture squashed flat) a step crossed
// several of its px, and stepped over they left stripes
vec4 swept(vec2 p) {
  vec2 way = v_extra.xy;
  vec3 c0 = cross(v_y.xyz, v_paint.xyz);
  vec3 c1 = cross(v_paint.xyz, v_x.xyz);
  vec3 c2 = cross(v_x.xyz, v_y.xyz);
  float det = dot(v_x.xyz, c0);
  if (abs(det) < 1e-12) return vec4(0.0);
  vec3 f0 = vec3(c0.x, c1.x, c2.x) / det;
  vec3 f1 = vec3(c0.y, c1.y, c2.y) / det;
  vec3 f2 = vec3(c0.z, c1.z, c2.z) / det;
  float a11 = f0.x - p.x * f2.x;
  float a21 = f1.x - p.y * f2.x;
  float d = a11 * way.y - way.x * a21;
  if (abs(d) < 1e-9) return vec4(0.0);
  vec2 b1 = vec2(p.x * f2.z - f0.z, p.x * f2.y - f0.y);
  vec2 b2 = vec2(p.y * f2.z - f1.z, p.y * f2.y - f1.y);
  // x = X.x + X.y y, s = S.x + S.y y, w = W.x + W.y y
  vec2 X = (way.y * b1 - way.x * b2) / d;
  vec2 S = (a11 * b2 - a21 * b1) / d;
  vec2 W = vec2(f2.x * X.x + f2.z, f2.x * X.y + f2.y);
  vec2 r = vec2(0.0, v_rect.w);
  r = within(r, X.x, X.y, 0.0, v_rect.z);
  r = within(r, S.x, S.y, 0.0, 1.0);
  r = within(r, W.x, W.y, 1e-6, 1e9);
  if (r.x > r.y) return vec4(0.0);
  float steps = min(256.0, ceil(2.0 * (r.y - r.x) * max(1.0, max(abs(X.y), 2.0 * v_extra.w * abs(S.y)))));
  vec4 c = vec4(0.0);
  for (int i = 0; i <= 256; i++) {
    if (float(i) > steps) break;
    float y = mix(r.x, r.y, steps > 0.0 ? float(i) / steps : 0.0);
    float x = X.x + X.y * y;
    if (v_extra.w > 0.0) {
      x = lathe(x, S.x + S.y * y, v_extra.z, v_extra.w);
      if (x < 0.0 || x > v_rect.z) continue;
    }
    c = max(c, picture(vec2(x, y)));
  }
  return c;
}
void main() {
  vec3 p = vec3(gl_FragCoord.xy, 1.0);
  vec4 c = vec4(0.0);
  float q = dot(v_paint.xyz, p);
  // a round one's front is only a point, which swept() has
  if (q > 0.0 && v_extra.w <= 0.0) {
    float x = dot(v_x.xyz, p) / q;
    float y = dot(v_y.xyz, p) / q;
    float lx = length((v_x.xy - x * v_paint.xy) / q);
    float ly = length((v_y.xy - y * v_paint.xy) / q);
    float cover = clamp(x / lx + 0.5, 0.0, 1.0) * clamp((v_rect.z - x) / lx + 0.5, 0.0, 1.0)
      * clamp(y / ly + 0.5, 0.0, 1.0) * clamp((v_rect.w - y) / ly + 0.5, 0.0, 1.0);
    if (cover > 0.0) c = picture(vec2(x, y)) * cover;
  }
  if (v_extra.xy != vec2(0.0)) c = max(c, swept(p.xy));
  if (u_masked) c *= texelFetch(u_mask, ivec2(p.xy), 0).a;
  o_colour = c * v_y.w;
  if ((int(v_x.w) & 128) != 0) o_colour.rgb = vec3(0.0);
}`,
  // a blur one way (u_way), nothing outside v_rect counting
  blur: `
uniform vec2 u_way;
uniform float u_sigma;
void main() {
  vec2 p = gl_FragCoord.xy;
  vec2 at = vec2(dot(v_x.xy, p) + v_x.z, dot(v_y.xy, p) + v_y.z);
  int far = int(ceil(3.0 * u_sigma));
  vec4 c = vec4(0.0);
  float all = 0.0;
  for (int i = -far; i <= far; i++) {
    float w = exp(-float(i * i) / (2.0 * u_sigma * u_sigma));
    all += w;
    vec2 t = floor(at + u_way * float(i));
    if (t.x < v_rect.x || t.y < v_rect.y || t.x >= v_rect.z || t.y >= v_rect.w) continue;
    c += texelFetch(PIC, ivec2(t), 0) * w;
  }
  float cover = u_masked ? texelFetch(u_mask, ivec2(p), 0).a : 1.0;
  o_colour = c * (v_y.w * cover / all);
}`,
  // drawRooted(): the light on plants (lightplants.js). u_mask is how far up each of their px is (Plants.ups), v_rect the
  // part of it this is, v_x.y art px to light px, and v_y.x which to do: 0 all, 1 all but shrubs, 2 only shrubs
  rooted: `
int upAt(ivec2 at) {
  if (at.x < int(v_rect.x) || at.y < int(v_rect.y) || at.x >= int(v_rect.z) || at.y >= int(v_rect.w)) return 0;
  return int(texelFetch(u_mask, at, 0).a * 255.0 + 0.5);
}
float bright(vec3 c) {
  return max(c.r, max(c.g, c.b));
}
vec3 lightAt(vec2 at) {
  return texelFetch(PIC, ivec2(clamp(at, vec2(0.0), v_extra.zw - 1.0)), 0).rgb;
}
void main() {
  vec2 p = gl_FragCoord.xy;
  ivec2 at = ivec2(floor(vec2(v_x.x * p.x + v_x.z, v_y.y * p.y + v_y.z)));
  int v = upAt(at);
  bool shrub = v >= 128;
  if (v == 0 || (v_y.x == 1.0 && shrub) || (v_y.x == 2.0 && !shrub)) discard;
  float up = float(shrub ? v - 128 : v - 1);
  float from = shrub ? mix(up, max(up, v_paint.x), v_y.w) : up;
  vec2 root = vec2(v_x.x, v_y.y) * p * v_x.y + vec2(0.0, up) * v_x.y;
  // nothing that misses its foot shades it further up. what's past it can be in the way there (the foot of a rock)
  vec3 c = max(lightAt(root), lightAt(root + v_extra.xy * from * v_x.y));
  if (shrub) {
    // by lamps, whatever's thin and behind it isn't on its front either: it's as light as it is to each side
    vec2 side = vec2(12.0 * v_x.y, 0.0);
    vec3 left = lightAt(root - side);
    vec3 right = lightAt(root + side);
    c = mix(c, max(c, min(left, right)), v_paint.y);
    // round: its edges towards the sun brighter, and away from it darker
    vec2 way = v_paint.zw;
    // lamps are whichever way the light on the ground gets brighter
    vec2 fall = vec2(bright(right) - bright(left), bright(lightAt(root + side.yx)) - bright(lightAt(root - side.yx * 2.0)));
    way += v_paint.y * clamp(fall / max(0.02, bright(left) + bright(right)), -0.35, 0.35);
    float most = length(way);
    if (most > 0.001) {
      way /= most;
      float open = 0.0;
      for (int i = 1; i <= 4; i++) {
        vec2 d = way * float(i) * 2.0;
        open += (upAt(at + ivec2(round(d))) < 128 ? 1.0 : 0.0) - (upAt(at - ivec2(round(d))) < 128 ? 1.0 : 0.0);
      }
      c *= 1.0 + most * open * 0.25;
    }
  }
  o_colour = vec4(c, 1.0);
}`,
  // the light map rolled off towards white (toneFilter() in lighting.js): the table between its 33 places
  tone: `
uniform float u_tone[33];
float toned(float v) {
  float k = v * 32.0;
  int i = min(int(k), 31);
  return mix(u_tone[i], u_tone[i + 1], k - float(i));
}
void main() {
  vec2 p = gl_FragCoord.xy;
  vec2 at = vec2(dot(v_x.xy, p) + v_x.z, dot(v_y.xy, p) + v_y.z);
  if (at.x < v_rect.x || at.y < v_rect.y || at.x >= v_rect.z || at.y >= v_rect.w) { o_colour = vec4(0.0); return; }
  vec4 c = texelFetch(PIC, ivec2(floor(at)), 0);
  o_colour = vec4(toned(c.r), toned(c.g), toned(c.b), c.a);
}`,
};

// how each globalCompositeOperation blends: [equation, colour from, colour onto, alpha from, alpha onto].
// 'multiply' is right where either's solid: 'under' first puts white behind what's see-through
const GL_BLENDS = {
  'source-over': ['FUNC_ADD', 'ONE', 'ONE_MINUS_SRC_ALPHA', 'ONE', 'ONE_MINUS_SRC_ALPHA'],
  lighter: ['FUNC_ADD', 'ONE', 'ONE', 'ONE', 'ONE'],
  'destination-out': ['FUNC_ADD', 'ZERO', 'ONE_MINUS_SRC_ALPHA', 'ZERO', 'ONE_MINUS_SRC_ALPHA'],
  'destination-in': ['FUNC_ADD', 'ZERO', 'SRC_ALPHA', 'ZERO', 'SRC_ALPHA'],
  'destination-over': ['FUNC_ADD', 'ONE_MINUS_DST_ALPHA', 'ONE', 'ONE_MINUS_DST_ALPHA', 'ONE'],
  copy: ['FUNC_ADD', 'ONE', 'ZERO', 'ONE', 'ZERO'],
  // right where what's under is at least as bright, as it takes the one from the other
  difference: ['FUNC_REVERSE_SUBTRACT', 'ONE', 'ONE', 'ZERO', 'ONE'],
  lighten: ['MAX', 'ONE', 'ONE', 'ONE', 'ONE'],
  under: ['FUNC_ADD', 'ONE_MINUS_DST_ALPHA', 'ONE', 'ZERO', 'ONE'],
  multiply: ['FUNC_ADD', 'DST_COLOR', 'ONE_MINUS_SRC_ALPHA', 'ONE', 'ONE_MINUS_SRC_ALPHA'],
};

// how big to make something that has to grow to v px: all it'll need once the camera's zoomed out as far as it's ready
// for (CAMERA.readyZoom, only with a graphics card, as it's slow without) or further if it's going there, and a bit over. growing a little every frame wiped the light and the wet ground each time, and any
// one of those could wait half a second for the graphics card
function grownTo(v) {
  const camera = typeof gameCamera === 'undefined' ? null : gameCamera;
  const room = camera ? Math.max(1, camera.zoom / Math.min(camera.widest, GLCanvas.on() ? CAMERA.readyZoom : 1)) : 1;
  return Math.ceil((v * room) / 64) * 64;
}

// adds box b to list, less what's in there already: what's in two of them gets drawn on once
function addBox(list, b) {
  let parts = [b];
  for (const o of list) {
    // (most don't touch, and there's a list of them for everyone moving on screen)
    if (b[0] >= o[2] || b[2] <= o[0] || b[1] >= o[3] || b[3] <= o[1]) continue;
    parts = parts.flatMap((p) => {
      if (p[0] >= o[2] || p[2] <= o[0] || p[1] >= o[3] || p[3] <= o[1]) return [p];
      const y0 = Math.max(p[1], o[1]);
      const y1 = Math.min(p[3], o[3]);
      return [[p[0], p[1], p[2], y0], [p[0], y1, p[2], p[3]], [p[0], y0, o[0], y1], [o[2], y0, p[2], y1]].filter((q) => q[0] < q[2] && q[1] < q[3]);
    });
  }
  list.push(...parts);
}

// a gradient: its kind, place (GL_KIND's paint) and colours, written into GLCanvas.data as it's used
class GLGradient {
  constructor(kind, paint) {
    this.kind = kind;
    this.paint = paint;
    this.stops = [];
    this.age = 0;
  }

  addColorStop(t, css) {
    this.stops.push([t, css]);
    this.age = 0;
  }

  // where its colours are in GLCanvas.data
  place() {
    if (this.age === GLCanvas.dataAge) return this.at;
    const n = this.stops.length;
    this.at = GLCanvas.room(n * 2);
    this.age = GLCanvas.dataAge;
    this.even = this.stops.every(([t], i) => Math.abs(t - i / (n - 1)) < 1e-6);
    const d = GLCanvas.data;
    this.stops.forEach(([t, css], i) => {
      d.set(GLCanvas.colour(css), (this.at + i) * 4);
      d[(this.at + n + i) * 4] = t;
    });
    return this.at;
  }
}

// one of the canvases: a texture that only gets made (and cleared) once it's drawn on or read, and the
// quads waiting to go on it
class GLSheet {
  // every sheet with quads waiting
  static waiting = new Set();

  constructor() {
    this.w = 1;
    this.h = 1;
    this.tex = null;
    this.stale = true;
    // the part with anything on it, px
    this.used = { x0: 0, y0: 0, x1: 0, y1: 0 };
    // sheets with quads waiting that read this one
    this.readers = new Set();
    this.floats = new Float32Array(GLCanvas.floatsEach * 32);
    this.count = 0;
    // quads in a row drawn the same way: { program, blend, nodes, mask, way, sigma, from, to }
    this.runs = [];
    this.ctx = new GLContext(this);
  }

  get width() {
    return this.w;
  }

  set width(w) {
    this.resize(w, this.h);
  }

  get height() {
    return this.h;
  }

  set height(h) {
    this.resize(this.w, h);
  }

  resize(w, h) {
    this.flush();
    this.unread();
    this.w = Math.max(1, Math.min(GLCanvas.most, Math.ceil(w)));
    this.h = Math.max(1, Math.min(GLCanvas.most, Math.ceil(h)));
    this.stale = true;
    this.used = { x0: 0, y0: 0, x1: 0, y1: 0 };
  }

  // draws whatever's waiting to read this, before it changes
  unread() {
    if (!this.readers.size) return;
    for (const r of this.readers) r.flush();
    this.readers.clear();
  }

  // its texture made, at its size
  ready() {
    if (!this.stale) return this;
    if (GLCanvas.inUse(this)) GLCanvas.drawWaiting();
    const gl = GLCanvas.gl;
    this.tex ??= GLCanvas.texture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, this.w, this.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    this.buffer ??= gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.buffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
    GLCanvas.target = null;
    this.stale = false;
    return this;
  }

  // the floats of a new quad, drawn like the last (or starting a new run), and where they start.
  // sheet.unit is which of the run's pictures node is
  add(program, blend, node, mask, way = null, sigma = 0) {
    this.unread();
    const each = GLCanvas.floatsEach;
    if ((this.count + 1) * each > this.floats.length) {
      const more = new Float32Array(this.floats.length * 2);
      more.set(this.floats);
      this.floats = more;
    }
    let run = this.runs[this.runs.length - 1];
    this.unit = node && run ? run.nodes.indexOf(node) : 0;
    if (!run || run.program !== program || run.blend !== blend || run.mask !== mask || run.sigma !== sigma || run.way !== way || (this.unit < 0 && run.nodes.length === (program === 'draw' ? GL_PICTURES : 1))) {
      run = { program, blend, nodes: [], mask, way, sigma, from: this.count, to: this.count };
      this.runs.push(run);
      this.unit = node ? -1 : 0;
    }
    if (this.unit < 0) {
      this.unit = run.nodes.push(node) - 1;
      node.readers.add(this);
    }
    mask?.readers.add(this);
    if (this.count === 0) GLSheet.waiting.add(this);
    run.to = ++this.count;
    return (this.count - 1) * each;
  }

  // puts quads drawn the same way in one run, when nothing between them that one would swap places with
  // touches it, so it comes out the same. a new run costs the graphics card far more than a quad: each
  // thing on the light map is cut out of it then added to it, which was two runs a thing
  gather() {
    const each = GLCanvas.floatsEach;
    const v = this.floats;
    const runs = [];
    for (const run of this.runs) {
      const adds = run.blend === 'lighter';
      for (let q = run.from; q < run.to; q++) {
        const i = q * each;
        const kind = v[i + 7] & 15;
        // (a colour, a gradient or a shape reads no picture)
        const node = run.program !== 'draw' || (kind > 0 && kind < 5) || kind > 8 ? run.nodes[v[i + 7] >> 4] : null;
        let into = null;
        for (let r = runs.length - 1; r >= 0; r--) {
          const g = runs[r];
          if (g.program === run.program && g.blend === run.blend && g.mask === run.mask && g.way === run.way && g.sigma === run.sigma && (!node || g.nodes.includes(node) || g.nodes.length < (run.program === 'draw' ? GL_PICTURES : 1))) {
            into = g;
            break;
          }
          // adding comes to the same in any order
          if (adds && g.blend === 'lighter') continue;
          if (g.quads.some((p) => v[i] < v[p + 2] && v[i + 2] > v[p] && v[i + 1] < v[p + 3] && v[i + 3] > v[p + 1])) break;
        }
        if (!into) runs.push((into = { ...run, nodes: [], quads: [] }));
        into.quads.push(i);
        if (!node) continue;
        let unit = into.nodes.indexOf(node);
        if (unit < 0) unit = into.nodes.push(node) - 1;
        v[i + 7] = kind + 16 * unit;
      }
    }
    const moved = this.spare?.length === v.length ? this.spare : new Float32Array(v.length);
    let at = 0;
    for (const g of runs) {
      g.from = at;
      for (const i of g.quads) moved.set(v.subarray(i, i + each), at++ * each);
      g.to = at;
    }
    this.spare = v;
    this.floats = moved;
    this.runs = runs;
  }

  flush() {
    if (!this.count) return;
    GLSheet.waiting.delete(this);
    if (this.runs.length > 3) this.gather();
    this.ready();
    const G = GLCanvas;
    // (first, as it can draw what's waiting and start a new list)
    const base = G.putQuads(this.floats, this.count);
    G.flushed.push({ sheet: this, w: this.w, h: this.h, base, runs: this.runs });
    this.round = G.round;
    for (const run of this.runs) {
      if (run.mask) run.mask.round = G.round;
      for (const node of run.nodes) node.round = G.round;
    }
    this.runs = [];
    this.count = 0;
  }
}

// blurs wider than this are done on a smaller picture, as the browser does
const GL_BLUR_MOST = 4;

// a sheet's 2D context
class GLContext {
  constructor(sheet) {
    this.canvas = sheet;
    this.globalAlpha = 1;
    this.globalCompositeOperation = 'source-over';
    this.imageSmoothingEnabled = true;
    this.imageSmoothingQuality = 'low';
    this.fillStyle = '#000';
    this.filter = 'none';
    this.a = 1;
    this.b = 0;
    this.c = 0;
    this.d = 1;
    this.e = 0;
    this.f = 0;
    // where it can draw: boxes that don't overlap (null for everywhere), and a shape cut out of them
    // (cutter()), or null
    this.clips = null;
    this.cut = null;
    this.path = [];
    this.stack = [];
  }

  save() {
    this.stack.push([this.a, this.b, this.c, this.d, this.e, this.f, this.clips, this.cut, this.globalAlpha, this.globalCompositeOperation, this.imageSmoothingEnabled, this.imageSmoothingQuality, this.fillStyle, this.filter]);
  }

  restore() {
    const s = this.stack.pop();
    if (s) [this.a, this.b, this.c, this.d, this.e, this.f, this.clips, this.cut, this.globalAlpha, this.globalCompositeOperation, this.imageSmoothingEnabled, this.imageSmoothingQuality, this.fillStyle, this.filter] = s;
  }

  getTransform() {
    return { a: this.a, b: this.b, c: this.c, d: this.d, e: this.e, f: this.f };
  }

  setTransform(a, b, c, d, e, f) {
    if (typeof a === 'object') ({ a, b, c, d, e, f } = a);
    this.a = a;
    this.b = b;
    this.c = c;
    this.d = d;
    this.e = e;
    this.f = f;
  }

  transform(a, b, c, d, e, f) {
    this.setTransform(this.a * a + this.c * b, this.b * a + this.d * b, this.a * c + this.c * d, this.b * c + this.d * d, this.a * e + this.c * f + this.e, this.b * e + this.d * f + this.f);
  }

  translate(x, y) {
    this.transform(1, 0, 0, 1, x, y);
  }

  rotate(r) {
    this.transform(Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0);
  }

  createLinearGradient(x0, y0, x1, y1) {
    return new GLGradient(GL_KIND.linear, [x0, y0, x1, y1]);
  }

  // only ones that start at a point in the middle
  createRadialGradient(x0, y0, r0, x1, y1, r1) {
    return new GLGradient(GL_KIND.radial, [x1, y1, r1, 0]);
  }

  createConicGradient(angle, x, y) {
    return new GLGradient(GL_KIND.conic, [x, y, angle, 0]);
  }

  // ---------- paths ----------
  // each shape is its points, px, flat: [x, y, x, y, ...], a rect with no turn marked .rect

  beginPath() {
    this.path = [];
  }

  moveTo(x, y) {
    this.path.push([this.a * x + this.c * y + this.e, this.b * x + this.d * y + this.f]);
  }

  lineTo(x, y) {
    this.path[this.path.length - 1].push(this.a * x + this.c * y + this.e, this.b * x + this.d * y + this.f);
  }

  closePath() {}

  rect(x, y, w, h) {
    this.moveTo(x, y);
    this.lineTo(x + w, y);
    this.lineTo(x + w, y + h);
    this.lineTo(x, y + h);
    this.path[this.path.length - 1].rect = this.b === 0 && this.c === 0;
  }

  // a wedge, from the moveTo() before it at its middle, in pieces no wider than a quarter turn so each
  // is convex
  arc(x, y, r, from, to) {
    this.path.pop();
    const pieces = Math.max(1, Math.ceil((to - from) / (Math.PI / 2)));
    for (let i = 0; i < pieces; i++) {
      this.moveTo(x, y);
      for (let k = 0; k <= 8; k++) {
        const t = from + ((to - from) * (i + k / 8)) / pieces;
        this.lineTo(x + Math.cos(t) * r, y + Math.sin(t) * r);
      }
    }
  }

  // path onto sheet's context as black, its shapes added up so ones side by side leave no seam. the first
  // less the others for 'evenodd'
  shapes(path, onto, evenodd) {
    path.forEach((points, i) => this.shape(points, onto, evenodd && i > 0 ? 'destination-out' : 'lighter'));
  }

  shape(points, onto, blend) {
    const n = points.length / 2;
    if (n < 3) return;
    let area = 0;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < n; i++) {
      const x = points[i * 2];
      const y = points[i * 2 + 1];
      const j = ((i + 1) % n) * 2;
      area += x * points[j + 1] - points[j] * y;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    if (Math.abs(area) < 1e-6) return;
    const boxes = onto.boxes(Math.floor(x0 - 0.5), Math.floor(y0 - 0.5), Math.ceil(x1 + 0.5), Math.ceil(y1 + 0.5), false);
    if (!boxes.length) return;
    // (before room(), as it puts shapes there too, and can start it round again)
    const mask = onto.mask();
    const way = area > 0 ? 1 : -1;
    const at = GLCanvas.room(n);
    const d = GLCanvas.data;
    let edges = 0;
    for (let i = 0; i < n; i++) {
      const x = points[i * 2];
      const y = points[i * 2 + 1];
      const j = ((i + 1) % n) * 2;
      const dx = points[j] - x;
      const dy = points[j + 1] - y;
      const len = Math.hypot(dx, dy);
      if (len < 1e-6) continue;
      const k = (at + edges++) * 4;
      d[k] = (-dy / len) * way;
      d[k + 1] = (dx / len) * way;
      d[k + 2] = ((dy * x - dx * y) / len) * way;
    }
    for (const b of boxes) onto.quad('draw', blend, null, mask, b, 0, 0, 0, 0, 0, 0, GL_KIND.shape, 1, 0, 0, 0, 0, at, edges, 0, 0, 0, 0, 0, 0);
  }

  // black (or anything added up) goes straight on, and the rest through a cut out of the path
  fill(rule) {
    const { path } = this;
    if (!path.length) return;
    const op = this.globalCompositeOperation;
    if (rule !== 'evenodd' && this.fillStyle === '#000' && this.globalAlpha === 1 && (op === 'source-over' || op === 'lighter')) {
      this.shapes(path, this, false);
      return;
    }
    // everywhere outside a rect that's all of it (the space past the map's edges) is nothing
    if (rule === 'evenodd' && path.length === 2 && path[1].rect && path[0].rect) {
      const [o, h] = path;
      if (h[0] <= o[0] && h[1] <= o[1] && h[4] >= o[4] && h[5] >= o[5]) return;
    }
    const was = [this.clips, this.cut, this.a, this.b, this.c, this.d, this.e, this.f];
    this.cutter(path, rule);
    this.setTransform(1, 0, 0, 1, 0, 0);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of rule === 'evenodd' ? path.slice(0, 1) : path) {
      for (let i = 0; i < p.length; i += 2) {
        x0 = Math.min(x0, p[i]);
        x1 = Math.max(x1, p[i]);
        y0 = Math.min(y0, p[i + 1]);
        y1 = Math.max(y1, p[i + 1]);
      }
    }
    x0 = Math.floor(x0) - 1;
    y0 = Math.floor(y0) - 1;
    this.fillRect(x0, y0, Math.ceil(x1) + 1 - x0, Math.ceil(y1) + 1 - y0);
    [this.clips, this.cut, this.a, this.b, this.c, this.d, this.e, this.f] = was;
  }

  // rects with no turn are kept as boxes, and anything else is drawn on the clip sheet when it's needed (mask())
  clip(rule) {
    const { path } = this;
    if (rule === 'evenodd' || !path.length || !path.every((p) => p.rect)) return this.cutter(path, rule);
    const own = this.clips;
    // the light map's layers are each cut to the same boxes, one after another
    const { w, h } = this.canvas;
    const last = GLCanvas.lastClip;
    const again = !own && last?.w === w && last.h === h && last.path.length === path.length && path.every((p, i) => [0, 1, 4, 5].every((k) => p[k] === last.path[i][k]));
    if (again) {
      this.clips = last.clips;
      return;
    }
    const next = [];
    for (const p of path) {
      const x0 = Math.max(0, Math.floor(Math.min(p[0], p[4]) + 0.5));
      const x1 = Math.min(this.canvas.w, Math.floor(Math.max(p[0], p[4]) + 0.5));
      const y0 = Math.max(0, Math.floor(Math.min(p[1], p[5]) + 0.5));
      const y1 = Math.min(this.canvas.h, Math.floor(Math.max(p[1], p[5]) + 0.5));
      if (!own) {
        if (x0 < x1 && y0 < y1) addBox(next, [x0, y0, x1, y1]);
        continue;
      }
      for (const c of own) {
        const b = [Math.max(x0, c[0]), Math.max(y0, c[1]), Math.min(x1, c[2]), Math.min(y1, c[3])];
        if (b[0] < b[2] && b[1] < b[3]) addBox(next, b);
      }
    }
    this.clips = next;
    if (!own) GLCanvas.lastClip = { w, h, path: path.slice(), clips: next };
  }

  cutter(path, rule) {
    // (one inside another isn't needed: only one's ever a shape)
    this.cut = { path: path.slice(), evenodd: rule === 'evenodd' };
  }

  // the sheet this one's drawing is cut by, or null
  mask() {
    if (!this.cut) return null;
    const sheet = GLCanvas.clipSheet;
    if (sheet.holds !== this.cut) {
      sheet.holds = this.cut;
      if (sheet.w < this.canvas.w || sheet.h < this.canvas.h) sheet.resize(Math.max(sheet.w, this.canvas.w), Math.max(sheet.h, this.canvas.h));
      const c = sheet.ctx;
      c.clearRect(0, 0, sheet.w, sheet.h);
      this.shapes(this.cut.path, c, this.cut.evenodd);
    }
    sheet.flush();
    return sheet.ready();
  }

  // ---------- drawing ----------

  // the parts of box x0, y0 to x1, y1 (whole px) it can draw on. all of it that's ever had anything on
  // too, when clearing what's outside (all)
  boxes(x0, y0, x1, y1, all) {
    const { used, w, h } = this.canvas;
    x0 = Math.max(0, x0);
    y0 = Math.max(0, y0);
    x1 = Math.min(w, x1);
    y1 = Math.min(h, y1);
    const empty = used.x0 >= used.x1;
    if (all && !empty) {
      x0 = Math.min(x0, used.x0);
      y0 = Math.min(y0, used.y0);
      x1 = Math.max(x1, used.x1);
      y1 = Math.max(y1, used.y1);
    }
    if (x0 >= x1 || y0 >= y1) return [];
    if (!this.clips) return [[x0, y0, x1, y1]];
    const list = [];
    for (const c of this.clips) {
      const b = [Math.max(x0, c[0]), Math.max(y0, c[1]), Math.min(x1, c[2]), Math.min(y1, c[3])];
      if (b[0] < b[2] && b[1] < b[3]) list.push(b);
    }
    return list;
  }

  quad(program, blend, node, mask, b, x0, x1, x2, y0, y1, y2, kind, alpha, r0, r1, r2, r3, p0, p1, p2, p3, e0, e1, e2, e3, way = null, sigma = 0) {
    const sheet = this.canvas;
    let i = sheet.add(program, blend, node, mask, way, sigma);
    kind += 16 * sheet.unit;
    const v = sheet.floats;
    v[i] = b[0];
    v[++i] = b[1];
    v[++i] = b[2];
    v[++i] = b[3];
    v[++i] = x0;
    v[++i] = x1;
    v[++i] = x2;
    v[++i] = kind;
    v[++i] = y0;
    v[++i] = y1;
    v[++i] = y2;
    v[++i] = alpha;
    v[++i] = r0;
    v[++i] = r1;
    v[++i] = r2;
    v[++i] = r3;
    v[++i] = p0;
    v[++i] = p1;
    v[++i] = p2;
    v[++i] = p3;
    v[++i] = e0;
    v[++i] = e1;
    v[++i] = e2;
    v[++i] = e3;
    const u = sheet.used;
    if (u.x0 >= u.x1) {
      u.x0 = b[0];
      u.y0 = b[1];
      u.x1 = b[2];
      u.y1 = b[3];
    } else {
      if (b[0] < u.x0) u.x0 = b[0];
      if (b[1] < u.y0) u.y0 = b[1];
      if (b[2] > u.x1) u.x1 = b[2];
      if (b[3] > u.y1) u.y1 = b[3];
    }
  }

  clearRect(x, y, w, h) {
    const { used } = this.canvas;
    if (used.x0 >= used.x1) return;
    const { a, b, c, d, e, f } = this;
    const q0 = Math.floor(a * x + c * y + e + 0.5);
    const p0 = Math.floor(b * x + d * y + f + 0.5);
    const q1 = Math.floor(a * (x + w) + c * (y + h) + e + 0.5);
    const p1 = Math.floor(b * (x + w) + d * (y + h) + f + 0.5);
    const x0 = Math.max(used.x0, Math.min(q0, q1));
    const y0 = Math.max(used.y0, Math.min(p0, p1));
    const x1 = Math.min(used.x1, Math.max(q0, q1));
    const y1 = Math.min(used.y1, Math.max(p0, p1));
    const all = !this.clips && !this.cut && x0 === used.x0 && y0 === used.y0 && x1 === used.x1 && y1 === used.y1;
    for (const box of this.boxes(x0, y0, x1, y1, false)) this.quad('draw', 'destination-out', null, this.mask(), box, 0, 0, 0, 0, 0, 0, GL_KIND.shape, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
    if (all) used.x0 = used.y0 = used.x1 = used.y1 = 0;
  }

  // the box round x, y, w, h through the transform, px: [x0, y0, x1, y1]
  round(x, y, w, h) {
    const { a, b, c, d } = this;
    const px = a * x + c * y + this.e;
    const py = b * x + d * y + this.f;
    const aw = a * w;
    const ch = c * h;
    const bw = b * w;
    const dh = d * h;
    return [px + Math.min(0, aw) + Math.min(0, ch), py + Math.min(0, bw) + Math.min(0, dh), px + Math.max(0, aw) + Math.max(0, ch), py + Math.max(0, bw) + Math.max(0, dh)];
  }

  // blends that change what's outside what's drawn
  all(op) {
    return op === 'copy' || op === 'destination-in';
  }

  fillRect(x, y, w, h) {
    const op = this.globalCompositeOperation;
    const { a, b, c, d, e, f, fillStyle } = this;
    const det = a * d - b * c;
    if (Math.abs(det) < 1e-12) return;
    if (w < 0) {
      x += w;
      w = -w;
    }
    if (h < 0) {
      y += h;
      h = -h;
    }
    const r = this.round(x, y, w, h);
    const boxes = this.boxes(Math.floor(r[0]), Math.floor(r[1]), Math.ceil(r[2]), Math.ceil(r[3]), this.all(op));
    if (!boxes.length) return;
    const mask = this.mask();
    const gradient = fillStyle instanceof GLGradient ? fillStyle : null;
    let p, kind;
    let g0 = 0, g1 = 0, g2 = 0;
    if (gradient) {
      g0 = gradient.place();
      g1 = gradient.stops.length;
      g2 = gradient.even ? 1 : 0;
      p = gradient.paint;
      kind = gradient.kind;
    } else {
      const col = GLCanvas.colour(fillStyle);
      p = col[3] === 1 ? col : [col[0] * col[3], col[1] * col[3], col[2] * col[3], col[3]];
      kind = GL_KIND.solid;
    }
    const i0 = d / det, i1 = -c / det, i2 = (c * f - d * e) / det, i3 = -b / det, i4 = a / det, i5 = (b * e - a * f) / det;
    for (const box of boxes) {
      if (op === 'multiply') this.quad('draw', 'under', null, mask, box, i0, i1, i2, i3, i4, i5, GL_KIND.solid, 1, x, y, x + w, y + h, 1, 1, 1, 1, 0, 0, 0, 0);
      this.quad('draw', op, null, mask, box, i0, i1, i2, i3, i4, i5, kind, this.globalAlpha, x, y, x + w, y + h, p[0], p[1], p[2], p[3], g0, g1, g2, 0);
    }
  }

  drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh) {
    if (dw === undefined) {
      [dx, dy, dw, dh] = [sx, sy, sw ?? img.width, sh ?? img.height];
      sx = sy = 0;
      sw = img.width;
      sh = img.height;
    }
    if (!(sw > 0 && sh > 0) || !dw || !dh) return;
    // only the part of it that's on the picture
    const W = img.width;
    const H = img.height;
    if (sx < 0 || sy < 0 || sx + sw > W || sy + sh > H) {
      const kx = dw / sw;
      const ky = dh / sh;
      const x0 = Math.max(0, sx);
      const y0 = Math.max(0, sy);
      sw = Math.min(W, sx + sw) - x0;
      sh = Math.min(H, sy + sh) - y0;
      if (sw <= 0 || sh <= 0) return;
      dx += (x0 - sx) * kx;
      dy += (y0 - sy) * ky;
      sx = x0;
      sy = y0;
      dw = sw * kx;
      dh = sh * ky;
    }
    const { filter } = this;
    if (filter !== 'none') {
      if (filter[0] === 'b') return this.blurred(img, sx, sy, sw, sh, dx, dy, dw, dh, parseFloat(filter.slice(5)));
      return this.image('tone', img, sx, sy, sw, sh, dx, dy, dw, dh);
    }
    this.image('draw', img, sx, sy, sw, sh, dx, dy, dw, dh);
  }

  image(program, img, sx, sy, sw, sh, dx, dy, dw, dh, way = null, sigma = 0) {
    const op = this.globalCompositeOperation;
    const { a, b, c, d, e, f } = this;
    const det = a * d - b * c;
    if (Math.abs(det) < 1e-12) return;
    // itself: from a copy, as it can't read what it's drawing on
    if (img === this.canvas) {
      const copy = GLCanvas.blurSheets[2];
      if (copy.w < img.w || copy.h < img.h) copy.resize(Math.max(copy.w, img.w), Math.max(copy.h, img.h));
      const cc = copy.ctx;
      cc.globalCompositeOperation = 'copy';
      cc.imageSmoothingEnabled = false;
      cc.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
      return this.image(program, copy, 0, 0, sw, sh, dx, dy, dw, dh, way, sigma);
    }
    const r = this.round(dx, dy, dw, dh);
    const straight = (b === 0 && c === 0) || (a === 0 && d === 0);
    // drawn neither turned nor skewed and at least a px each way, Chrome rounds its box's edges to
    // whole px rather than smoothing them
    const hard = program !== 'draw' || (straight && r[2] - r[0] >= 1 && r[3] - r[1] >= 1);
    if (hard) for (let i = 0; i < 4; i++) r[i] = Math.floor(r[i] + 0.5);
    const reach = way ? Math.ceil(3 * sigma) : 0;
    const boxes = this.boxes(Math.floor(r[0]) - (hard ? 0 : 1) - reach * (way?.[0] ?? 0), Math.floor(r[1]) - (hard ? 0 : 1) - reach * (way?.[1] ?? 0), Math.ceil(r[2]) + (hard ? 0 : 1) + reach * (way?.[0] ?? 0), Math.ceil(r[3]) + (hard ? 0 : 1) + reach * (way?.[1] ?? 0), this.all(op));
    if (!boxes.length) return;
    const node = GLCanvas.source(img);
    const mask = this.mask();
    // px to the picture's px
    const kx = sw / dw;
    const ky = sh / dh;
    const i0 = (d / det) * kx;
    const i1 = (-c / det) * kx;
    const i2 = ((c * f - d * e) / det - dx) * kx + sx;
    const i3 = (-b / det) * ky;
    const i4 = (a / det) * ky;
    const i5 = ((b * e - a * f) / det - dy) * ky + sy;
    const smooth = this.imageSmoothingEnabled;
    let kind = hard ? (smooth ? GL_KIND.smooth : GL_KIND.image) : smooth ? GL_KIND.skewedSmooth : GL_KIND.skewed;
    if (hard && smooth && this.imageSmoothingQuality === 'high' && b === 0 && (Math.abs(i0) > 1 || Math.abs(i4) > 1)) kind = GL_KIND.average;
    for (const box of boxes) {
      if (op === 'multiply') this.quad('draw', 'under', null, mask, box, 1, 0, 0, 0, 1, 0, GL_KIND.solid, 1, r[0], r[1], r[2], r[3], 1, 1, 1, 1, 0, 0, 0, 0);
      this.quad(program, op, node, mask, box, i0, i1, i2, i3, i4, i5, kind, this.globalAlpha, sx, sy, sx + sw, sy + sh, 0, 0, 0, 0, r[0], r[1], r[2], r[3], way, sigma);
    }
  }

  // the top left w x h of picture img in the same place, each px times its own alpha 7 times over: only
  // what's fully covered stays (Lighting.drawSilhouettes()). a 2D canvas takes 8 drawImage()s
  drawCore(img, w, h) {
    this.quad('draw', 'source-over', GLCanvas.source(img), null, [0, 0, w, h], 1, 0, 0, 0, 1, 0, GL_KIND.core, 1, 0, 0, w, h, 0, 0, 0, 0, 0, 0, w, h);
  }

  // drawImage() blurred by sigma px: across onto one sheet, then down onto this. a wide blur's worked
  // out on a smaller copy and stretched back
  blurred(img, sx, sy, sw, sh, dx, dy, dw, dh, sigma) {
    const [one, two, three] = GLCanvas.blurSheets;
    const r = this.round(dx, dy, dw, dh);
    const x0 = Math.floor(r[0]);
    const y0 = Math.floor(r[1]);
    const w = Math.ceil(r[2]) - x0;
    const h = Math.ceil(r[3]) - y0;
    let shrink = 1;
    while (sigma / shrink > GL_BLUR_MOST) shrink *= 2;
    const s = sigma / shrink;
    const pad = Math.ceil(3 * s);
    const fit = (sheet, fw, fh) => {
      if (sheet.w < fw || sheet.h < fh) sheet.resize(Math.max(sheet.w, fw), Math.max(sheet.h, fh));
      const c = sheet.ctx;
      // what's left on it outside this isn't read, so it needn't be cleared
      sheet.used.x0 = sheet.used.x1 = 0;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = 'copy';
      c.globalAlpha = 1;
      return c;
    };
    const { a, b, c, d, e, f } = this;
    const plain = shrink === 1 && a === 1 && b === 0 && c === 0 && d === 1 && sw === dw && sh === dh && Number.isInteger(e + dx) && Number.isInteger(f + dy) && Number.isInteger(sx) && Number.isInteger(sy);
    let from = img;
    let [fx, fy, fw, fh] = [sx, sy, w, h];
    if (!plain) {
      // as it lands, then halved and halved again
      let sheet = one;
      const lay = fit(sheet, w, h);
      lay.setTransform(a, b, c, d, e - x0, f - y0);
      lay.imageSmoothingEnabled = this.imageSmoothingEnabled;
      lay.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
      let cw = w;
      let ch = h;
      for (let k = 1; k < shrink; k *= 2) {
        const next = sheet === one ? two : one;
        const nw = Math.ceil(cw / 2);
        const nh = Math.ceil(ch / 2);
        const nc = fit(next, nw, nh);
        nc.imageSmoothingEnabled = true;
        nc.drawImage(sheet, 0, 0, cw, ch, 0, 0, cw / 2, ch / 2);
        [sheet, cw, ch] = [next, nw, nh];
      }
      [from, fx, fy, fw, fh] = [sheet, 0, 0, cw, ch];
    }
    const across = from === two ? one : two;
    // (three is also what drawing a sheet on itself copies to, which is done with by then)
    fit(across, fw + pad * 2, fh).image('blur', from, fx, fy, fw, fh, pad, 0, fw, fh, [1, 0], s);
    const was = [a, b, c, d, e, f, this.imageSmoothingEnabled, this.imageSmoothingQuality];
    if (shrink === 1) {
      this.setTransform(1, 0, 0, 1, 0, 0);
      this.image('blur', across, 0, 0, fw + pad * 2, fh, x0 - pad, y0, fw + pad * 2, fh, [0, 1], s);
    } else {
      fit(three, fw + pad * 2, fh + pad * 2).image('blur', across, 0, 0, fw + pad * 2, fh, 0, pad, fw + pad * 2, fh, [0, 1], s);
      this.setTransform(1, 0, 0, 1, 0, 0);
      this.imageSmoothingEnabled = true;
      this.imageSmoothingQuality = 'low';
      this.image('draw', three, 0, 0, fw + pad * 2, fh + pad * 2, x0 - pad * shrink, y0 - pad * shrink, (fw + pad * 2) * shrink, (fh + pad * 2) * shrink);
    }
    [this.a, this.b, this.c, this.d, this.e, this.f, this.imageSmoothingEnabled, this.imageSmoothingQuality] = was;
  }

  // the light on a band of plants (b, one of Plants.bands), from light map img, onto box at. ups, how and only are
  // Lighting.plantLayer()'s
  drawRooted(img, ups, b, at, { each, size, shift, behind, solid, relief, dark }, only) {
    const boxes = this.boxes(Math.floor(at.x), Math.floor(at.y), Math.ceil(at.x + at.w), Math.ceil(at.y + at.h), false);
    if (!boxes.length) return;
    const node = GLCanvas.source(img);
    const mask = GLCanvas.source(ups);
    const px = b.w / at.w;
    for (const box of boxes) this.quad('rooted', this.globalCompositeOperation, node, mask, box, px, each, -at.x * px, only, px, b.sy - at.y * px, 0, behind, 0, b.sy, b.w, b.sy + b.h, solid, dark, relief.x, relief.y, shift.x, shift.y, size.w, size.h);
  }

  // drawImage() with the picture in perspective: px (u, v) of where it'd go (dx, dy and on, w by h as it
  // is) goes to (x, y) / w for [x, y, w] = m (9, by rows) times [u, v, 1], through the transform. a 2D
  // context can't, so only these have it. sweep ({ x, y, mid, half }, optional) draws it as every copy with m's
  // [x, y] moved up to that far (a solid's depth, Lighting.layShadow()) in one go. with half, a round
  // one: turned about its middle (mid), half wide, px of the picture
  drawProjected(img, sx, sy, sw, sh, dx, dy, m, sweep) {
    const { a, b, c, d, e, f } = this;
    const m0 = a * m[0] + c * m[3] + e * m[6];
    const m1 = a * m[1] + c * m[4] + e * m[7];
    const m2 = a * m[2] + c * m[5] + e * m[8];
    const m3 = b * m[0] + d * m[3] + f * m[6];
    const m4 = b * m[1] + d * m[4] + f * m[7];
    let m5 = b * m[2] + d * m[5] + f * m[8];
    const m6 = m[6];
    const m7 = m[7];
    const m8 = m[8];
    // seen exactly edge on it's nothing at all, and its shadow went out whenever a lamp was level with something's foot:
    // always a hair to one side of that
    const edge = m1 * m6 - m0 * m7;
    if (edge) {
      const off = (m0 * (m4 * m8 - m5 * m7) + m1 * (m5 * m6 - m3 * m8) + m2 * (m3 * m7 - m4 * m6)) / edge;
      if (Math.abs(off) < 0.02) m5 += (off < 0 ? -0.02 : 0.02) - off;
    }
    const wx = sweep ? a * sweep.x + c * sweep.y : 0;
    const wy = sweep ? b * sweep.x + d * sweep.y : 0;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let k = 0; k < 4; k++) {
      const u = dx + (k & 1 ? sw : 0);
      const v = dy + (k & 2 ? sh : 0);
      const z = m6 * u + m7 * v + m8;
      // behind where it's seen from
      if (z <= 0) return;
      const x = (m0 * u + m1 * v + m2) / z;
      const y = (m3 * u + m4 * v + m5) / z;
      // swept, its far copy's corners count too
      const fx = x + wx / z;
      const fy = y + wy / z;
      x0 = Math.min(x0, x, fx);
      x1 = Math.max(x1, x, fx);
      y0 = Math.min(y0, y, fy);
      y1 = Math.max(y1, y, fy);
    }
    const c0 = m4 * m8 - m5 * m7;
    const c1 = m5 * m6 - m3 * m8;
    const c2 = m3 * m7 - m4 * m6;
    const det = m0 * c0 + m1 * c1 + m2 * c2;
    if (Math.abs(det) < 1e-12) return;
    const boxes = this.boxes(Math.floor(x0) - 1, Math.floor(y0) - 1, Math.ceil(x1) + 1, Math.ceil(y1) + 1, false);
    if (!boxes.length) return;
    const node = GLCanvas.source(img);
    const mask = this.mask();
    const i6 = c2 / det;
    const i7 = (m1 * m6 - m0 * m7) / det;
    const i8 = (m0 * m4 - m1 * m3) / det;
    // (x, y) of the source rect is a row over the last, less dx, dy (times the last, the same)
    for (const box of boxes) {
      this.quad('projected', this.globalCompositeOperation, node, mask, box, c0 / det - dx * i6, (m2 * m7 - m1 * m8) / det - dx * i7, (m1 * m5 - m2 * m4) / det - dx * i8, c1 / det - dy * i6, (m0 * m8 - m2 * m6) / det - dy * i7, (m2 * m3 - m0 * m5) / det - dy * i8, 0, this.globalAlpha, sx, sy, sw, sh, i6, i7, i8, 0, wx, wy, sweep?.mid ?? 0, sweep?.half ?? 0);
    }
  }
}
