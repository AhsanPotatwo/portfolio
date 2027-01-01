// checks what keeps the art's px all one size (camera.js): zooming only ever stops where an art px is a whole
// number of the screen's. and that what's far behind a map never shakes as you walk: on the screen it only goes the
// way the camera leaves it (backgrounds.js). run it with
// node js/squimble-quest/tests/pixel-grid-check.js
// no output means it all passed
const assert = require('assert');
const { load } = require('./load');

let density = 2;
const { Camera, ART_SCALE } = load(['config.js', 'utils.js', 'camera.js'], { GAME_W: 960, GAME_H: 540, pixelDensity: () => density, constrain: (v, lo, hi) => Math.min(hi, Math.max(lo, v)) });

for (density of [1, 1.5, 2, 3, 4]) {
  const camera = new Camera();
  camera.follow({ x: 0, y: 0 });
  for (const zoom of [1, 1.35, 0.5, 2.2, 0.8, 0.25]) {
    camera.zoomTo(zoom);
    for (let i = 0; i < 300; i++) camera.update(1 / 60);
    const px = camera.zoom * ART_SCALE * density;
    // zoomed out past that, it's wherever you asked
    if (zoom * ART_SCALE * density < 1) {
      assert.strictEqual(camera.zoom, zoom);
      continue;
    }
    assert(Math.abs(px - Math.round(px)) < 1e-9 && px >= 1, `zoom ${zoom} at ${density} stopped on ${px} real px an art px`);
    if (zoom === 1) assert.strictEqual(camera.zoom, 1);
  }
}

{
  density = 1 / ART_SCALE;
  const drawn = [];
  const gameCamera = new Camera();
  const none = () => {};
  const { Backgrounds } = load(['config.js', 'datafiles.js', 'backgrounds.js'], {
    gameCamera, TILE: 40, noStroke: none, fill: none, rect: none, getArt: (art) => ({ ...art, img: { canvas: art } }), artLoaded: () => true,
    artDrawnSize: ({ image }) => (image.includes('sky') ? { w: 1000, h: 1000 } : { w: 100, h: 100 }), drawingContext: { drawImage: (image, x) => drawn.push(x) },
  });
  Backgrounds.sheet = {};
  const map = { left: 0, top: 0, cols: 20, rows: 20 };
  const was = [];
  for (let x = 300; x < 500; x += 3.07) {
    const view = { left: x - 480, right: x + 480, top: 130, bottom: 670 };
    drawn.length = 0;
    const back = { image: 'sky', follow: 0.9, repeat: 'both' };
    Backgrounds.drawPicture(back, map, view, {});
    const sky = drawn[0];
    drawn.length = 0;
    Backgrounds.drawLayer({ image: 'far', follow: 0.7, every: 1000 }, map, view, {});
    [sky, drawn[0]].forEach((at, i) => {
      // round again once one's off the side
      const on = at + Backgrounds.off.x - x;
      const step = was[i] === undefined ? 0 : on - was[i];
      assert(step < 1e-9 || step > 900, `${i ? 'a layer' : 'the sky'} went back ${step} px at ${x}`);
      was[i] = on;
    });
  }
}
