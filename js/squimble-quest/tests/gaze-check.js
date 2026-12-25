// checks the view climbing something tall once you've stood still (Camera.updateGaze() in camera.js): not
// till you have, all the way up after that, and back down when you move. run it with
// node js/squimble-quest/tests/gaze-check.js
// no output means it all passed
const assert = require('assert');
const { load } = require('./load');

const { Camera, CAMERA } = load(['config.js', 'utils.js', 'camera.js'], { GAME_W: 960, GAME_H: 540 });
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
