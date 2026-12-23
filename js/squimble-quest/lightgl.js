// lighting's WebGL helpers: beams in the air (ShaftGL) and hundreds of small drawImage()s in one call
// (quadGL(): ShadowGL for shadows, StripGL for things' light). each falls back to 2D canvas without WebGL

// beams' slices drawn with WebGL (drawShafts()). its blend can take the brighter of two colours (MAX)
// on the GPU itself, as 'lighten' does, with nothing copied, so hundreds of slices cost next to
// nothing. they go on its canvas a light px a px, the frame in its top left, and the glow takes them
// from there. a window's beam is kept to its room by the stencil. draw() gives null where there's no
// WebGL, or it's been lost, and then drawShafts() works them out in js
const ShaftGL = {
  // the context (false once it's failed), its blend, program, attribute and uniform places, buffer,
  // the floats going into it, and each gobo's texture
  gl: null,
  max: 0,
  program: null,
  at: null,
  buffer: null,
  floats: new Float32Array(4096),
  textures: new WeakMap(),
  // floats a corner: x, y, u, v, r, g, b, the gobo px a light px moves (u across, u down, v
  // across, v down), and how far its slice is from where the light leaves (0) to the floor (1)
  floatsEach: 12,
  // a texture where nothing's stopped (shaftBlocks() null)
  open: null,

  start() {
    if (this.gl !== null) return this.gl;
    this.gl = false;
    const canvas = document.createElement('canvas');
    const options = { alpha: false, antialias: false, depth: false, stencil: true, preserveDrawingBuffer: true, premultipliedAlpha: false };
    const gl = canvas.getContext('webgl2', options) ?? canvas.getContext('webgl', options);
    const max = gl && (gl.MAX ?? gl.getExtension('EXT_blend_minmax')?.MAX_EXT);
    if (!max || softwareGL(gl)) return false; // glcanvas.js
    const shader = (type, source) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, source);
      gl.compileShader(s);
      return s;
    };
    const program = gl.createProgram();
    // a slice's corner in light px, its spot on the gobo (gobo px, a px past its edges all round), its
    // tint (0 to 1) and the gobo px a light px moves across and down (u then v)
    gl.attachShader(program, shader(gl.VERTEX_SHADER, `
      attribute vec2 a_pos; attribute vec2 a_uv; attribute vec3 a_tint; attribute vec4 a_step; attribute float a_along;
      uniform vec2 u_size;
      varying vec2 v_uv; varying vec3 v_tint; varying vec4 v_step; varying float v_along;
      void main() {
        v_uv = a_uv; v_tint = a_tint; v_step = a_step; v_along = a_along;
        gl_Position = vec4(a_pos.x / u_size.x * 2.0 - 1.0, 1.0 - a_pos.y / u_size.y * 2.0, 0.0, 1.0);
      }`));
    // the gobo px under the light px's middle times the tint (like tinted() makes it), faded by its
    // alpha and by how many of 4 x 4 spots in the light px the slice covers, as shaftSlice() does in
    // js. a GPU's MAX can't fade towards what's there, so a part covered px goes on dimmer instead,
    // which is the same over black. u_plain is for the room's rects going into the stencil. past where
    // its ray's stopped (u_blocks, shaftBlocks()) there's none
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, `
      precision highp float;
      uniform sampler2D u_gobo; uniform sampler2D u_blocks; uniform float u_plain; uniform vec2 u_tex; uniform vec2 u_blocksSize;
      varying vec2 v_uv; varying vec3 v_tint; varying vec4 v_step; varying float v_along;
      void main() {
        if (u_plain > 0.5) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
        vec2 b = clamp(floor(v_uv / u_tex * u_blocksSize), vec2(0.0), u_blocksSize - 1.0);
        if (v_along > texture2D(u_blocks, (b + 0.5) / u_blocksSize).a + 0.5 / 255.0) discard;
        float inside = 0.0;
        for (int j = 0; j < 4; j++) {
          for (int i = 0; i < 4; i++) {
            vec2 o = (vec2(float(i), float(j)) + 0.5) / 4.0 - 0.5;
            vec2 p = v_uv + vec2(v_step.x * o.x + v_step.y * o.y, v_step.z * o.x + v_step.w * o.y);
            if (p.x >= 0.0 && p.y >= 0.0 && p.x < u_tex.x && p.y < u_tex.y) inside += 1.0;
          }
        }
        if (inside == 0.0) discard;
        vec4 t = texture2D(u_gobo, (clamp(floor(v_uv), vec2(0.0), u_tex - 1.0) + 0.5) / u_tex);
        if (t.a == 0.0) discard;
        gl_FragColor = vec4(v_tint * (1.0 - t.a + t.a * t.rgb) * t.a * inside / 16.0, 1.0);
      }`));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.gl = false;
    });
    // start() makes everything again
    canvas.addEventListener('webglcontextrestored', () => {
      this.gl = null;
      this.textures = new WeakMap();
    });
    const at = {
      pos: gl.getAttribLocation(program, 'a_pos'),
      uv: gl.getAttribLocation(program, 'a_uv'),
      tint: gl.getAttribLocation(program, 'a_tint'),
      size: gl.getUniformLocation(program, 'u_size'),
      plain: gl.getUniformLocation(program, 'u_plain'),
      gobo: gl.getUniformLocation(program, 'u_gobo'),
      tex: gl.getUniformLocation(program, 'u_tex'),
      step: gl.getAttribLocation(program, 'a_step'),
      along: gl.getAttribLocation(program, 'a_along'),
      blocks: gl.getUniformLocation(program, 'u_blocks'),
      blocksSize: gl.getUniformLocation(program, 'u_blocksSize'),
    };
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    const stride = ShaftGL.floatsEach * 4;
    gl.enableVertexAttribArray(at.pos);
    gl.vertexAttribPointer(at.pos, 2, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(at.uv);
    gl.vertexAttribPointer(at.uv, 2, gl.FLOAT, false, stride, 8);
    gl.enableVertexAttribArray(at.tint);
    gl.vertexAttribPointer(at.tint, 3, gl.FLOAT, false, stride, 16);
    gl.enableVertexAttribArray(at.step);
    gl.vertexAttribPointer(at.step, 4, gl.FLOAT, false, stride, 28);
    gl.enableVertexAttribArray(at.along);
    gl.vertexAttribPointer(at.along, 1, gl.FLOAT, false, stride, 44);
    gl.useProgram(program);
    gl.uniform1i(at.gobo, 0);
    gl.uniform1i(at.blocks, 1);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    const open = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, open);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.ALPHA, 1, 1, 0, gl.ALPHA, gl.UNSIGNED_BYTE, new Uint8Array([255]));
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.open = open;
    this.blocks = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.blocks);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.enable(gl.BLEND);
    gl.blendEquation(max);
    Object.assign(this, { gl, max, program, at, buffer });
    return gl;
  },

  // gobo g's texture, made the first time
  texture(g) {
    const gl = this.gl;
    let t = this.textures.get(g);
    if (t) return t;
    t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, g.canvas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.textures.set(g, t);
    return t;
  },

  // draws drawShafts()'s beams over frame f and gives back the canvas they're on, or null
  draw(beams, f) {
    const gl = this.start();
    if (!gl || gl.isContextLost()) return null;
    const { cols, rows, cell, ox, oy } = f;
    const canvas = gl.canvas;
    // it only grows, so a preview's smaller frame doesn't make it start again
    if (canvas.width < cols || canvas.height < rows) {
      canvas.width = Math.max(canvas.width, cols);
      canvas.height = Math.max(canvas.height, rows);
    }
    // every beam's room rects then slices, 6 corners each
    const each = this.floatsEach;
    const quads = beams.reduce((n, b) => n + (b.room?.length ?? 0) + b.slices.length, 0);
    if (this.floats.length < quads * 6 * each) this.floats = new Float32Array(quads * 6 * each * 2);
    const v = this.floats;
    let n = 0;
    const flat = [0, 0, 0, 0];
    const corner = (x, y, u, w, tint, step = flat, along = 0) => {
      v[n++] = x;
      v[n++] = y;
      v[n++] = u;
      v[n++] = w;
      v[n++] = tint[0] / 255;
      v[n++] = tint[1] / 255;
      v[n++] = tint[2] / 255;
      v[n++] = step[0];
      v[n++] = step[1];
      v[n++] = step[2];
      v[n++] = step[3];
      v[n++] = along;
    };
    const none = [0, 0, 0];
    const runs = beams.map((b) => {
      const start = n / each;
      for (const r of b.room ?? []) {
        const x0 = (r.x - ox) / cell;
        const y0 = (r.y - oy) / cell;
        const x1 = x0 + r.w / cell;
        const y1 = y0 + r.h / cell;
        corner(x0, y0, 0, 0, none);
        corner(x1, y0, 0, 0, none);
        corner(x1, y1, 0, 0, none);
        corner(x0, y0, 0, 0, none);
        corner(x1, y1, 0, 0, none);
        corner(x0, y1, 0, 0, none);
      }
      const roomEnd = n / each;
      const { w: gw, h: gh } = b.g;
      for (const { m, tint, s: along } of b.slices) {
        const s = sliceInFrame(m, f);
        if (!s) continue;
        // a px past each edge, for the smoothed edges
        const u0 = -s.gu;
        const u1 = gw + s.gu;
        const v0 = -s.gv;
        const v1 = gh + s.gv;
        const step = [s.d / s.det, -s.c / s.det, -s.b / s.det, s.a / s.det];
        const at = (u, w) => corner(s.a * u + s.c * w + s.e, s.b * u + s.d * w + s.h, u, w, tint, step, along);
        at(u0, v0);
        at(u1, v0);
        at(u1, v1);
        at(u0, v0);
        at(u1, v1);
        at(u0, v1);
      }
      return { b, start, roomEnd, end: n / each };
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, v.subarray(0, n), gl.DYNAMIC_DRAW);
    // the frame in the top left of the canvas (its y goes up)
    gl.viewport(0, canvas.height - rows, cols, rows);
    gl.uniform2f(this.at.size, cols, rows);
    gl.disable(gl.STENCIL_TEST);
    gl.colorMask(true, true, true, true);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0);
    for (const { b, start, roomEnd, end } of runs) {
      if (b.room) {
        // the room into the stencil, then only there
        gl.enable(gl.STENCIL_TEST);
        gl.clear(gl.STENCIL_BUFFER_BIT);
        gl.stencilFunc(gl.ALWAYS, 1, 0xff);
        gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
        gl.colorMask(false, false, false, false);
        gl.uniform1f(this.at.plain, 1);
        gl.drawArrays(gl.TRIANGLES, start, roomEnd - start);
        gl.colorMask(true, true, true, true);
        gl.stencilFunc(gl.EQUAL, 1, 0xff);
        gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
      } else gl.disable(gl.STENCIL_TEST);
      gl.uniform1f(this.at.plain, 0);
      gl.uniform2f(this.at.tex, b.g.w, b.g.h);
      gl.activeTexture(gl.TEXTURE1);
      if (b.blocks) {
        gl.bindTexture(gl.TEXTURE_2D, this.blocks);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.ALPHA, b.blocks.w, b.blocks.h, 0, gl.ALPHA, gl.UNSIGNED_BYTE, b.blocks.data);
        gl.uniform2f(this.at.blocksSize, b.blocks.w, b.blocks.h);
      } else {
        gl.bindTexture(gl.TEXTURE_2D, this.open);
        gl.uniform2f(this.at.blocksSize, 1, 1);
      }
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.texture(b.g));
      gl.drawArrays(gl.TRIANGLES, roomEnd, end - roomEnd);
    }
    return canvas;
  },
};

// lots of little drawImage()s done on the GPU in one go: standing things' shadows (layShadow(), a
// copy of a silhouette each, hundreds a frame, thousands with a crowd of npcs) and their light
// sampled at their feet (sample()). each call cost more than its drawing, and they were most of what
// shadows cost. recorder() gives a stand in for a 2D context that those draw into as they always have:
// it keeps each drawImage() as a quad (its source canvas, transform, alpha and clip), and render()
// draws them all onto its own canvas, which a 2D canvas then reads (cutShadows(), drawThings()). each
// px is worked out the way Chrome's 2D canvas draws a picture, found by trying it: turned or skewed,
// the picture's sampled smoothly at the px's middle, kept inside the part asked for, times how much of
// the px the quad covers (its edges faded over a px); straight, its box's edges are rounded to whole px
// and it's sampled as it is. null without WebGL, and they go on the 2D canvas as before
function quadGL() {
  return {
    // the context (false once it's failed), program, attribute and uniform places, buffer, the floats
    // going into it, a texture per source canvas and what it was last sent for (stamp)
    gl: null,
    program: null,
    at: null,
    buffer: null,
    floats: new Float32Array(16384),
    textures: new Map(),
    sent: new Map(),
    stamp: 0,
    // floats a quad (one instance of the 6 corners in corners): its box (4, canvas px), the inverse
    // transform (9: a picture in perspective, a shadow from a lamp, has a third row, 0 0 1 otherwise),
    // the source rect (4), alpha (negative for a straight one), clip (4), sweep (4, drawProjected()).
    // written once a quad rather than once a corner, which was most of what a frame's thousands cost
    floatsEach: 26,
    quads: [],
    size: { w: 0, h: 0 },

    start() {
      if (this.gl !== null) return this.gl;
      this.gl = false;
      const canvas = document.createElement('canvas');
      const options = { alpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true, premultipliedAlpha: true };
      const gl = canvas.getContext('webgl2', options) ?? canvas.getContext('webgl', options);
      if (!gl || softwareGL(gl)) return false;
      // instances: WebGL 2 has them, WebGL 1 nearly always through this
      const ext = gl.drawArraysInstanced ? null : gl.getExtension('ANGLE_instanced_arrays');
      if (!gl.drawArraysInstanced && !ext) return false;
      const divisor = (i, n) => (ext ? ext.vertexAttribDivisorANGLE(i, n) : gl.vertexAttribDivisor(i, n));
      const shader = (type, source) => {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, source);
        gl.compileShader(sh);
        return sh;
      };
      const program = gl.createProgram();
      // a corner picks its box's edges (not mixed between them, which could land a hair off)
      gl.attachShader(program, shader(gl.VERTEX_SHADER, `
        attribute vec2 a_corner; attribute vec4 a_box; attribute vec3 a_inv0; attribute vec3 a_inv1; attribute vec3 a_inv2; attribute vec4 a_src; attribute float a_alpha; attribute vec4 a_clip; attribute vec4 a_sweep;
        uniform vec2 u_size;
        varying vec3 v_inv0; varying vec3 v_inv1; varying vec3 v_inv2; varying vec4 v_src; varying float v_alpha; varying vec4 v_clip; varying vec4 v_sweep;
        void main() {
          v_inv0 = a_inv0; v_inv1 = a_inv1; v_inv2 = a_inv2; v_src = a_src; v_alpha = a_alpha; v_clip = a_clip; v_sweep = a_sweep;
          vec2 pos = vec2(a_corner.x > 0.5 ? a_box.z : a_box.x, a_corner.y > 0.5 ? a_box.w : a_box.y);
          gl_Position = vec4(pos.x / u_size.x * 2.0 - 1.0, 1.0 - pos.y / u_size.y * 2.0, 0.0, 1.0);
        }`));
      // p: the px's middle in canvas px (gl_FragCoord counts up from the bottom). (x, y) where it is in
      // the source rect (0 to its w and h, before the transform), over q in perspective. its distance
      // to each edge in canvas px, over a px either side, is how much it covers
      // a swept one (v_sweep: the way it's swept, canvas px at its own size) is every copy of it moved
      // up to that way times how much bigger it's drawn there (1 / q), as a solid's depth is (layShadow())
      gl.attachShader(program, shader(gl.FRAGMENT_SHADER, `
        precision highp float;
        uniform sampler2D u_src; uniform vec2 u_tex; uniform float u_height;
        varying vec3 v_inv0; varying vec3 v_inv1; varying vec3 v_inv2; varying vec4 v_src; varying float v_alpha; varying vec4 v_clip; varying vec4 v_sweep;
        // (lo, hi) kept to where a + b v is within min to max
        vec2 within(vec2 r, float a, float b, float lo, float hi) {
          if (abs(b) < 1e-9) return a >= lo && a <= hi ? r : vec2(1.0, 0.0);
          float v0 = (lo - a) / b;
          float v1 = (hi - a) / b;
          return vec2(max(r.x, min(v0, v1)), min(r.y, max(v0, v1)));
        }
        // the most of the picture any copy puts at p. the transform the other way (f) is the inverse's
        // inverse; a copy s of the way along puts the picture's (x, y) at (f01 (x, y, 1) + s way) / w,
        // w = f2 (x, y, 1). for p that's two straight lines in x, s and y, so the px of the picture that
        // land on p lie on a line through it: kept to the picture and 0 <= s <= 1, it's stepped along
        // half a px of the picture at a time. stepping along the canvas instead, lit side on (the
        // picture squashed flat) a step crossed several of its px, and stepped over they left stripes
        // a round one's as if it was turned on a lathe about its middle (lathe() in glcanvas.js)
        float lathe(float x, float s, float mid, float half_) {
          float back = (2.0 * s - 1.0) * half_;
          return mid + (x < mid ? -1.0 : 1.0) * length(vec2(x - mid, back));
        }
        vec4 swept(vec2 p) {
          vec3 c0 = cross(v_inv1, v_inv2);
          vec3 c1 = cross(v_inv2, v_inv0);
          vec3 c2 = cross(v_inv0, v_inv1);
          float det = dot(v_inv0, c0);
          if (abs(det) < 1e-12) return vec4(0.0);
          vec3 f0 = vec3(c0.x, c1.x, c2.x) / det;
          vec3 f1 = vec3(c0.y, c1.y, c2.y) / det;
          vec3 f2 = vec3(c0.z, c1.z, c2.z) / det;
          float a11 = f0.x - p.x * f2.x;
          float a21 = f1.x - p.y * f2.x;
          float d = a11 * v_sweep.y - v_sweep.x * a21;
          if (abs(d) < 1e-9) return vec4(0.0);
          vec2 b1 = vec2(p.x * f2.z - f0.z, p.x * f2.y - f0.y);
          vec2 b2 = vec2(p.y * f2.z - f1.z, p.y * f2.y - f1.y);
          // x = X.x + X.y y, s = S.x + S.y y, w = W.x + W.y y
          vec2 X = (v_sweep.y * b1 - v_sweep.x * b2) / d;
          vec2 S = (a11 * b2 - a21 * b1) / d;
          vec2 W = vec2(f2.x * X.x + f2.z, f2.x * X.y + f2.y);
          vec2 r = vec2(0.0, v_src.w);
          r = within(r, X.x, X.y, 0.0, v_src.z);
          r = within(r, S.x, S.y, 0.0, 1.0);
          r = within(r, W.x, W.y, 1e-6, 1e9);
          if (r.x > r.y) return vec4(0.0);
          float steps = min(256.0, ceil(2.0 * (r.y - r.x) * max(1.0, max(abs(X.y), 2.0 * v_sweep.w * abs(S.y)))));
          vec4 c = vec4(0.0);
          for (int i = 0; i <= 256; i++) {
            if (float(i) > steps) break;
            float y = mix(r.x, r.y, steps > 0.0 ? float(i) / steps : 0.0);
            float x = X.x + X.y * y;
            if (v_sweep.w > 0.0) {
              x = lathe(x, S.x + S.y * y, v_sweep.z, v_sweep.w);
              if (x < 0.0 || x > v_src.z) continue;
            }
            vec2 uv = clamp(v_src.xy + vec2(x, y), v_src.xy + 0.5, v_src.xy + max(vec2(0.5), v_src.zw - 0.5));
            c = max(c, texture2D(u_src, uv / u_tex));
          }
          return c;
        }
        void main() {
          vec2 p = vec2(gl_FragCoord.x, u_height - gl_FragCoord.y);
          if (p.x < v_clip.x || p.y < v_clip.y || p.x >= v_clip.z || p.y >= v_clip.w) discard;
          vec4 c = vec4(0.0);
          float q = dot(v_inv2, vec3(p, 1.0));
          if (q > 0.0 && v_sweep.w <= 0.0) {
            float x = dot(v_inv0, vec3(p, 1.0)) / q;
            float y = dot(v_inv1, vec3(p, 1.0)) / q;
            vec2 uv = vec2(v_src.x + x, v_src.y + y);
            float cover = 1.0;
            // straight ones are cut to their rounded box (the clip) and sampled as they are
            if (v_alpha > 0.0) {
              float lx = length((v_inv0.xy - x * v_inv2.xy) / q);
              float ly = length((v_inv1.xy - y * v_inv2.xy) / q);
              cover = clamp(x / lx + 0.5, 0.0, 1.0) * clamp((v_src.z - x) / lx + 0.5, 0.0, 1.0)
                * clamp(y / ly + 0.5, 0.0, 1.0) * clamp((v_src.w - y) / ly + 0.5, 0.0, 1.0);
              uv = clamp(uv, v_src.xy + 0.5, v_src.xy + max(vec2(0.5), v_src.zw - 0.5));
            }
            if (cover > 0.0) c = texture2D(u_src, uv / u_tex) * cover;
          }
          if (v_sweep.xy != vec2(0.0)) c = max(c, swept(p));
          if (c.a <= 0.0) discard;
          gl_FragColor = c * abs(v_alpha);
        }`));
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
      canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        this.gl = false;
      });
      canvas.addEventListener('webglcontextrestored', () => {
        this.gl = null;
        this.textures.clear();
        this.sent.clear();
      });
      const at = {};
      for (const n of ['corner', 'box', 'inv0', 'inv1', 'inv2', 'src', 'alpha', 'clip', 'sweep']) at[n] = gl.getAttribLocation(program, 'a_' + n);
      for (const u of ['size', 'src', 'tex', 'height']) at['u_' + u] = gl.getUniformLocation(program, 'u_' + u);
      // two triangles, corners in the order they always were: top left, top right, bottom right, top
      // left, bottom right, bottom left
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(at.corner);
      gl.vertexAttribPointer(at.corner, 2, gl.FLOAT, false, 0, 0);
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      // the rest a quad each, pointed at each run's first in render()
      this.fields = [['box', 4], ['inv0', 3], ['inv1', 3], ['inv2', 3], ['src', 4], ['alpha', 1], ['clip', 4], ['sweep', 4]];
      for (const [n] of this.fields) {
        gl.enableVertexAttribArray(at[n]);
        divisor(at[n], 1);
      }
      this.instances = (n) => (ext ? ext.drawArraysInstancedANGLE(gl.TRIANGLES, 0, 6, n) : gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, n));
      gl.useProgram(program);
      gl.uniform1i(at.u_src, 0);
      gl.enable(gl.BLEND);
      // 'lighter': added, already premultiplied
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      Object.assign(this, { gl, program, at, buffer });
      return gl;
    },

    // a stand in for a w x h canvas's 2D context, or null without WebGL. stamp: sources are sent to
    // the GPU once for each stamp (a number that changes when they might have)
    recorder(w, h, stamp) {
      const gl = this.start();
      if (!gl || gl.isContextLost()) return null;
      this.stamp = stamp;
      this.quads = [];
      this.size = { w, h };
      const self = this;
      const stack = [];
      // what a 2D context keeps that the draws use, as plain numbers: DOMMatrix objects made on every
      // call cost more than the drawing did
      let a = 1, b = 0, c = 0, d = 1, e = 0, f = 0;
      let clip = null;
      let path = null;
      const ctx = {
        globalAlpha: 1,
        globalCompositeOperation: 'source-over',
        imageSmoothingEnabled: true,
        getTransform: () => ({ a, b, c, d, e, f }),
        setTransform: (na, nb, nc, nd, ne, nf) => {
          // (swapping them round with an array made thousands of arrays a frame)
          if (typeof na === 'object') ({ a, b, c, d, e, f } = na);
          else {
            a = na;
            b = nb;
            c = nc;
            d = nd;
            e = ne;
            f = nf;
          }
        },
        transform: (na, nb, nc, nd, ne, nf) => {
          [a, b, c, d, e, f] = [a * na + c * nb, b * na + d * nb, a * nc + c * nd, b * nc + d * nd, a * ne + c * nf + e, b * ne + d * nf + f];
        },
        save: () => stack.push({ a, b, c, d, e, f, clip, alpha: ctx.globalAlpha, op: ctx.globalCompositeOperation }),
        restore: () => {
          const st = stack.pop();
          if (!st) return;
          ({ a, b, c, d, e, f, clip } = st);
          ctx.globalAlpha = st.alpha;
          ctx.globalCompositeOperation = st.op;
        },
        beginPath: () => {
          path = null;
        },
        // only a rect with no turn, which is all the slots are
        rect: (x, y, rw, rh) => {
          const x0 = a * x + c * y + e;
          const y0 = b * x + d * y + f;
          path = { x0, y0, x1: x0 + rw * a, y1: y0 + rh * d };
        },
        clip: () => {
          if (!path) return;
          clip = clip ? { x0: Math.max(clip.x0, path.x0), y0: Math.max(clip.y0, path.y0), x1: Math.min(clip.x1, path.x1), y1: Math.min(clip.y1, path.y1) } : path;
        },
        clearRect: () => {},
        // only 'lighter', which is all these are
        drawImage: (img, sx, sy, sw, sh, dx, dy) => {
          self.quads.push({ img, a, b, c, d, e, f, sx, sy, sw, sh, dx, dy, alpha: ctx.globalAlpha, clip });
        },
        // drawImage() with the picture in perspective: px (u, v) of where it'd go (dx, dy and on, w by
        // h as it is) goes to (x, y) / w for [x, y, w] = m (9, by rows) times [u, v, 1], through the
        // transform. a 2D context can't, so only this has it. sweep ({ x, y }, optional) draws it as every
        // copy with m's [x, y] moved up to that far (a solid's depth, layShadow()) in one go
        drawProjected: (img, sx, sy, sw, sh, dx, dy, m, sweep) => {
          const p = [a * m[0] + c * m[3] + e * m[6], a * m[1] + c * m[4] + e * m[7], a * m[2] + c * m[5] + e * m[8], b * m[0] + d * m[3] + f * m[6], b * m[1] + d * m[4] + f * m[7], b * m[2] + d * m[5] + f * m[8], m[6], m[7], m[8]];
          const way = sweep && { x: a * sweep.x + c * sweep.y, y: b * sweep.x + d * sweep.y, mid: sweep.mid ?? 0, half: sweep.half ?? 0 };
          self.quads.push({ img, p, sx, sy, sw, sh, dx, dy, alpha: ctx.globalAlpha, clip, sweep: way });
        },
      };
      return { canvas: gl.canvas, ctx };
    },

    // the quads recorded since the last render() onto the canvas (its top left w x h), cleared first
    // unless keep. gives back the canvas
    render(keep = false) {
      const gl = this.gl;
      const { w, h } = this.size;
      const canvas = gl.canvas;
      if (canvas.width < w || canvas.height < h) {
        canvas.width = Math.max(canvas.width, w);
        canvas.height = Math.max(canvas.height, h);
        keep = false;
      }
      gl.viewport(0, canvas.height - h, w, h);
      if (!keep) {
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
      const quads = this.quads;
      this.quads = [];
      if (quads.length === 0) return canvas;
      const each = this.floatsEach;
      const need = quads.length * each;
      if (this.floats.length < need) this.floats = new Float32Array(need * 2);
      const v = this.floats;
      let n = 0;
      // runs of quads from the same source, each { img, from, to } in quads
      const runs = [];
      for (const q of quads) {
        // the transform as 3 rows of 3 (affine ones' last 0 0 1)
        const p = q.p;
        const m0 = p ? p[0] : q.a;
        const m1 = p ? p[1] : q.c;
        const m2 = p ? p[2] : q.e;
        const m3 = p ? p[3] : q.b;
        const m4 = p ? p[4] : q.d;
        const m5 = p ? p[5] : q.f;
        const m6 = p ? p[6] : 0;
        const m7 = p ? p[7] : 0;
        const m8 = p ? p[8] : 1;
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        let behind = false;
        // swept, its far copy's corners count too
        const way = q.sweep;
        for (let k = 0; k < 4; k++) {
          const u = q.dx + (k & 1 ? q.sw : 0);
          const t = q.dy + (k & 2 ? q.sh : 0);
          const z = m6 * u + m7 * t + m8;
          if (z <= 0) behind = true;
          const x = (m0 * u + m1 * t + m2) / z;
          const y = (m3 * u + m4 * t + m5) / z;
          for (let s = 0; s <= (way ? 1 : 0); s++) {
            const sx = s ? x + way.x / z : x;
            const sy = s ? y + way.y / z : y;
            if (sx < x0) x0 = sx;
            if (sx > x1) x1 = sx;
            if (sy < y0) y0 = sy;
            if (sy > y1) y1 = sy;
          }
        }
        let cx0 = q.clip ? q.clip.x0 : 0;
        let cy0 = q.clip ? q.clip.y0 : 0;
        let cx1 = q.clip ? q.clip.x1 : w;
        let cy1 = q.clip ? q.clip.y1 : h;
        // drawn neither turned nor skewed and at least a px each way, Chrome rounds its box's edges
        // to whole px rather than smoothing them, and samples the picture without keeping inside the
        // part asked for
        if (behind) continue;
        const straight = !q.p && ((Math.abs(q.b) < 1e-9 && Math.abs(q.c) < 1e-9) || (Math.abs(q.a) < 1e-9 && Math.abs(q.d) < 1e-9));
        const hard = straight && x1 - x0 >= 1 && y1 - y0 >= 1;
        if (hard) {
          cx0 = Math.max(cx0, Math.floor(x0 + 0.5));
          cy0 = Math.max(cy0, Math.floor(y0 + 0.5));
          cx1 = Math.min(cx1, Math.floor(x1 + 0.5));
          cy1 = Math.min(cy1, Math.floor(y1 + 0.5));
        }
        x0 = Math.max(Math.floor(x0) - 1, cx0, 0);
        y0 = Math.max(Math.floor(y0) - 1, cy0, 0);
        x1 = Math.min(Math.ceil(x1) + 1, cx1, w);
        y1 = Math.min(Math.ceil(y1) + 1, cy1, h);
        if (x1 <= x0 || y1 <= y0) continue;
        // its inverse, by rows. an affine one's worked out as it always was, so it draws the same
        let i0, i1, i2, i3, i4, i5, i6 = 0, i7 = 0, i8 = 1;
        if (!p) {
          const det = q.a * q.d - q.b * q.c;
          if (Math.abs(det) < 1e-12) continue;
          i0 = q.d / det;
          i1 = -q.c / det;
          i2 = (q.c * q.f - q.d * q.e) / det;
          i3 = -q.b / det;
          i4 = q.a / det;
          i5 = (q.b * q.e - q.a * q.f) / det;
        } else {
          const c0 = m4 * m8 - m5 * m7;
          const c1 = m5 * m6 - m3 * m8;
          const c2 = m3 * m7 - m4 * m6;
          const det = m0 * c0 + m1 * c1 + m2 * c2;
          if (Math.abs(det) < 1e-12) continue;
          i0 = c0 / det;
          i1 = (m2 * m7 - m1 * m8) / det;
          i2 = (m1 * m5 - m2 * m4) / det;
          i3 = c1 / det;
          i4 = (m0 * m8 - m2 * m6) / det;
          i5 = (m2 * m3 - m0 * m5) / det;
          i6 = c2 / det;
          i7 = (m1 * m6 - m0 * m7) / det;
          i8 = (m0 * m4 - m1 * m3) / det;
        }
        const alpha = hard ? -Math.max(q.alpha, 1e-6) : q.alpha;
        if (runs.length === 0 || runs[runs.length - 1].img !== q.img) runs.push({ img: q.img, from: n / each, to: n / each });
        v[n++] = x0;
        v[n++] = y0;
        v[n++] = x1;
        v[n++] = y1;
        // (x, y) of the source rect is a row over the last, less dx, dy (times the last, the same)
        v[n++] = i0 - q.dx * i6;
        v[n++] = i1 - q.dx * i7;
        v[n++] = i2 - q.dx * i8;
        v[n++] = i3 - q.dy * i6;
        v[n++] = i4 - q.dy * i7;
        v[n++] = i5 - q.dy * i8;
        v[n++] = i6;
        v[n++] = i7;
        v[n++] = i8;
        v[n++] = q.sx;
        v[n++] = q.sy;
        v[n++] = q.sw;
        v[n++] = q.sh;
        v[n++] = alpha;
        v[n++] = cx0;
        v[n++] = cy0;
        v[n++] = cx1;
        v[n++] = cy1;
        v[n++] = way ? way.x : 0;
        v[n++] = way ? way.y : 0;
        v[n++] = way ? way.mid : 0;
        v[n++] = way ? way.half : 0;
        runs[runs.length - 1].to = n / each;
      }
      if (n === 0) return canvas;
      gl.useProgram(this.program);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, v.subarray(0, n), gl.DYNAMIC_DRAW);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform2f(this.at.u_size, w, h);
      gl.uniform1f(this.at.u_height, canvas.height);
      const stride = each * 4;
      for (const run of runs) {
        gl.bindTexture(gl.TEXTURE_2D, this.texture(run.img));
        gl.uniform2f(this.at.u_tex, run.img.width, run.img.height);
        let offset = run.from * stride;
        for (const [name, size] of this.fields) {
          gl.vertexAttribPointer(this.at[name], size, gl.FLOAT, false, stride, offset);
          offset += size * 4;
        }
        this.instances(run.to - run.from);
      }
      return canvas;
    },

    // source canvas img's texture, sent to the GPU if it hasn't been for this stamp
    texture(img) {
      const gl = this.gl;
      let t = this.textures.get(img);
      if (!t) {
        // canvases come and go (the atlas grows), so past a few the old ones go
        if (this.textures.size > 32) {
          for (const old of this.textures.values()) gl.deleteTexture(old);
          this.textures.clear();
          this.sent.clear();
        }
        t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        this.textures.set(img, t);
      }
      gl.bindTexture(gl.TEXTURE_2D, t);
      if (this.sent.get(img) !== this.stamp) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        this.sent.set(img, this.stamp);
      }
      return t;
    },
  };
}

// standing things' shadows on their masks (Lighting.shadowsInto()), and their light at their feet on
// the strips (Lighting.sample())
const ShadowGL = quadGL();
const StripGL = quadGL();
