// checks the view climbing something tall once you've stood still (Camera.updateGaze() in camera.js): not
// till you have, all the way up after that, and back down when you move. run it with
// node js/squimble-quest/tests/gaze-check.js
// no output means it all passed
const assert = require('assert');
const { load } = require('./load');

const { Camera, CAMERA } = load(['config.js', 'utils.js', 'camera.js'], { GAME_W: 960, GAME_H: 540, pixelDensity: () => 2, constrain: (v, lo, hi) => Math.min(hi, Math.max(lo, v)) });
const camera = new Camera();
const target = { x: 0, y: 0 };
camera.follow(target);
camera.snap();
camera.gaze = 800;
const run = (seconds, walk = 0) => {
  for (let t = 0; t < seconds; t += 0.02) {
    target.x += walk * 0.02;
    camera.update(0.02);
  }
};
run(CAMERA.gazeWait * 0.8);
assert(Math.abs(camera.y) < 1, 'not before you have stood still a while');
run(CAMERA.gazeTime + 2);
assert(Math.abs(camera.y + 800) < 5, `all the way up: ${camera.y}`);
run(CAMERA.gazeBack + 1, 200);
assert(Math.abs(camera.y) < 5, `back once you walk: ${camera.y}`);

// zooming out, what's kept in pictures as big as the view is made as big as it's going to be from the start, and stays
// that big till it's back (Camera.wideView())
const wide = ({ left, right }) => Math.round(right - left);
camera.snap();
assert.strictEqual(wide(camera.wideView()), 960, 'just the view while nothing zooms');
camera.zoomTo(0.5);
camera.update(0.02);
assert(camera.zoom > 0.5 && wide(camera.wideView()) === 1920, 'all of where it is going on the first frame');
run(5);
assert.strictEqual(wide(camera.wideView()), 1920);
camera.zoomTo(1);
camera.update(0.02);
assert(wide(camera.view()) < 1920 && wide(camera.wideView()) === 1920, 'and still on the way back');
run(5);
assert(Math.abs(wide(camera.wideView()) - 960) < 2, `then just the view again: ${wide(camera.wideView())}`);
