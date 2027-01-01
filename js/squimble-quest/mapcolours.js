// a map's own colours: the same art on every map, with its colours pulled towards a few that go together,
// so an area has a look of its own (the marketplace's honey and rose). nothing's changed in the pngs, so
// the hub's grass stays the hub's. a map's look picks one (Colours on the atmosphere box's Colour tab).
//
// it's the place that's recoloured, not who's in it: tiles, objects, plants, lily pads and liquids.
// characters, items and particles keep theirs, so people stand out from it.
//
// wear() runs every frame (sketch.js) and only does anything when the look's colours change: it paints the
// tiles' pictures again and forgets what was drawn in the old colours. objects' pictures are painted as
// getArt() (art.js) hands them out, the first time each is drawn. anything drawn from a colour setting
// asks hex() for it.
//
// a set of colours works in oklch, a way of writing colours where lightness (0 to 1), strength and hue
// (degrees: 25 red, 55 orange, 90 yellow, 140 green, 195 teal, 255 blue, 300 purple, 350 pink) are each as
// the eye sees them:
//   hues    [hue, the hue it becomes, how much of its strength it keeps], blended in between and round
//           the circle. hues sent to nearly the same place turn into one family
//   most    the strongest any colour gets, so nothing shouts
//   leaves  how many degrees greens turn from shade to light: teal in the shade, gold in the sun
//   shade   [colour, how far] dark colours lean this way, more the darker they are
//   light   the same for pale ones
//   greys   the same for greys in between
const MAP_COLOURS = {
  '': { say: 'as drawn' },
  // cream stone, rose and terracotta, honey, olive leaves, and one cool colour, a dusty teal
  'honey-and-rose': {
    say: 'honey and rose',
    hues: [[5, 12, 0.92], [27, 28, 0.9], [55, 54, 0.95], [80, 74, 0.98], [100, 84, 0.95], [112, 104, 0.82], [125, 118, 0.76], [145, 130, 0.68], [165, 172, 0.62], [195, 200, 0.7], [255, 220, 0.56], [285, 320, 0.52], [310, 345, 0.62], [350, 4, 0.9]],
    most: 0.16,
    leaves: 34,
    shade: ['#4a2440', 0.42],
    light: ['#ffeccb', 0.5],
    greys: ['#b08c70', 0.36],
  },
  // the magic room's: grass and leaves go to dusky teal and everything else is as it was, so each door keeps the
  // colours of where it goes
  'moonlit-grass': {
    say: 'moonlit grass',
    hues: [[25, 25, 1], [60, 60, 1], [92, 92, 1], [112, 175, 0.6], [130, 208, 0.58], [150, 222, 0.58], [190, 225, 0.8], [230, 235, 1], [300, 300, 1], [350, 350, 1]],
    most: 2,
    leaves: 0,
    shade: ['#2a2050', 0.15],
    light: ['#ffffff', 0],
    greys: ['#8a80a8', 0],
  },
};

function linearChannel(c) {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

// [r, g, b] 0 to 255 as oklab's [lightness, green to red, blue to yellow]
function toOklab(rgb) {
  const [r, g, b] = rgb.map((c) => linearChannel(c / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function fromOklab([L, A, B]) {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((c) => {
    const v = Math.max(0, Math.min(1, c));
    return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
  });
}

// where hue h (degrees) goes in a set's hues: [its new hue, how much strength it keeps]
function hueBecomes(hues, h) {
  const next = hues.findIndex(([from]) => from > h);
  const to = hues[next < 0 ? 0 : next];
  const from = hues.at(next < 0 ? -1 : next - 1);
  const round = (v) => ((v % 360) + 360) % 360;
  const t = round(h - from[0]) / round(to[0] - from[0]);
  // the short way round between the two it's blending
  const turn = round(to[1] - from[1] + 180) - 180;
  return [from[1] + turn * t, from[2] + (to[2] - from[2]) * t];
}

// the colour [r, g, b] (0 to 255) in set c (a MAP_COLOURS one)
function mapColour(rgb, c) {
  const [L, A, B] = toOklab(rgb);
  const strength = Math.hypot(A, B);
  const [hue, keeps] = hueBecomes(c.hues, ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360);
  // only greens turn with the light, easing in either side of them
  const green = Math.max(0, 1 - Math.abs(hue - 125) / 45);
  const angle = ((hue - green * c.leaves * (L - 0.58)) * Math.PI) / 180;
  // eased up to the most, so two strong colours don't end up the same
  const kept = c.most * Math.tanh((strength * keeps) / c.most);
  let a = Math.cos(angle) * kept;
  let b = Math.sin(angle) * kept;
  const lean = ([colour, far], by) => {
    const [, toA, toB] = toOklab(hexToRgb(colour)); // particles.js
    a += (toA - a) * far * by;
    b += (toB - b) * far * by;
  };
  lean(c.shade, Math.max(0, Math.min(1, (0.5 - L) / 0.35)));
  // a strong pale colour (a petal, a lantern) stays itself
  lean(c.light, Math.max(0, Math.min(1, (L - 0.75) / 0.25)) * Math.max(0, 1 - strength / 0.12));
  lean(c.greys, Math.max(0, 1 - strength / 0.05));
  return fromOklab([L, a, b]);
}

// a copy of a picture (an image or a canvas) that's quick to read pixels from
function copyCanvas(picture) {
  const canvas = document.createElement('canvas');
  canvas.width = picture.width;
  canvas.height = picture.height;
  canvas.getContext('2d', { willReadFrequently: true }).drawImage(picture, 0, 0);
  return canvas;
}

const MapColours = {
  // the MAP_COLOURS one being worn, '' for none, and the map it's on
  name: '',
  map: null,
  // what each colour turns into in it, by rgb in one number, as they're asked for
  found: new Map(),
  // the colours each picture's painted in now, and the files painted in the ones being worn (coloured())
  wearing: new WeakMap(),
  colouredFiles: new WeakMap(),

  wear(name, map) {
    const sameMap = this.map === map;
    this.map = map;
    if (name === this.name) return;
    this.name = name;
    this.found = new Map();
    this.colouredFiles = new WeakMap();
    for (const type of Object.values(TILE_TYPES)) this.dressTile(type); // tiles.js
    Plants.forgetColours(sameMap); // plants.js
    LilyPads.forgetColours(); // lilypads.js
    Surface.shoreKey = null; // so the bottom is painted again, surface.js
  },

  // a colour as one number, r g b, in the colours being worn, the same way
  number(n) {
    let to = this.found.get(n);
    if (to === undefined) {
      const [r, g, b] = mapColour([n >> 16, (n >> 8) & 255, n & 255], MAP_COLOURS[this.name]);
      this.found.set(n, to = (r << 16) | (g << 8) | b);
    }
    return to;
  },

  // '#rrggbb' in the colours being worn
  hex(colour) {
    if (!this.name) return colour;
    return `#${this.number(parseInt(colour.slice(1), 16)).toString(16).padStart(6, '0')}`;
  },

  // paints p5 image img in the colours being worn, or as it was with none. does nothing if it already is,
  // or until it's loaded. it's always from its file (loadPicture() in art.js), or for a tileset's piece,
  // its part of the sheet's (cutDualTileset() in dualgrid.js): reading pixels back off a canvas on the
  // graphics card took seconds for a whole map
  dress(img) {
    if (!img || img.width <= 1 || (this.wearing.get(img) ?? '') === this.name) return;
    this.wearing.set(img, this.name);
    this.paint(img);
  },

  // paints img again after its canvas has been wiped (repaintIfWiped() in art.js), in the colours being worn
  // if it's one that wears them
  repaint(img) {
    if (this.wearing.has(img)) this.wearing.set(img, this.name);
    this.paint(img);
  },

  paint(img) {
    const { width, height } = img.canvas;
    const { sheet, x, y } = img.cutFrom ?? { sheet: img, x: 0, y: 0 };
    // one with no file is kept as it was
    sheet.file ??= copyCanvas(sheet.canvas);
    const ctx = img.canvas.getContext('2d');
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'copy';
    ctx.drawImage(this.wearing.get(img) ? this.coloured(sheet.file) : sheet.file, x, y, width, height, 0, 0, width, height);
    ctx.restore();
    img.canvas.stamp = (img.canvas.stamp ?? 0) + 1; // (glcanvas.js)
    img.setModified?.(true);
  },

  // what img was painted from, in the colours it's in, to read px from: reading its own canvas back waits for the
  // graphics card
  painted(img) {
    if (!img.file) return img.canvas;
    return this.wearing.get(img) ? this.coloured(img.file) : img.file;
  },

  // a canvas of a picture file in the colours being worn
  coloured(file) {
    const kept = this.colouredFiles.get(file);
    if (kept) return kept;
    const canvas = copyCanvas(file);
    const ctx = canvas.getContext('2d');
    const picture = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const px = new Uint32Array(picture.data.buffer);
    // neighbours are often the same colour
    let last = 0;
    let lastTo = 0;
    for (let i = 0; i < px.length; i++) {
      const v = px[i];
      if (v >>> 24 === 0) continue;
      if (v !== last) {
        // px have their bytes the other way round, blue first
        const to = this.number(((v & 255) << 16) | (v & 0xff00) | ((v >> 16) & 255));
        last = v;
        lastTo = ((v & 0xff000000) | ((to & 255) << 16) | (to & 0xff00) | (to >> 16)) >>> 0;
      }
      px[i] = lastTo;
    }
    ctx.putImageData(picture, 0, 0);
    this.colouredFiles.set(file, canvas);
    return canvas;
  },

  // an object's picture from getArt() (art.js), and its still, which is cut from it again
  dressArt(art) {
    if (!art?.img || art.wears === this.name || art.img.width <= 1) return;
    art.wears = this.name;
    art.still = null;
    this.dress(art.img);
  },

  // everything tile kind `type` is drawn with. its tileset (textureImg) is left alone, as the tile editor
  // shows that. a new fill also tells TileCache to paint its chunks again (tilemap.js)
  dressTile(type) {
    type.fill = color(this.hex(type.colour));
    const pieces = type.dualTiles ?? [];
    const pictures = [type.img, ...pieces, ...(pieces.whole ?? []), type.fieldArt?.img, ...(type.variantImgs ?? []), ...(type.frameImgs ?? []), type.cliffImg, type.pitImg];
    for (const img of pictures) if (img) this.dress(img);
  },
};
