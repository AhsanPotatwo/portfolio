// draws the world: the tile map, plus the dev mode lines
const WORLD_COLOURS = {
  outside: '#2b2b30',          // past the edge of the map, you see it when zoomed right out
  grid:    'rgba(0, 0, 0, 0.12)', // see-through so it works on any tile
  axis:    'rgba(0, 0, 0, 0.45)', // the x = 0 and y = 0 lines, only in dev mode
};

// world positions (inside camera.begin/end). devLines turns on the tile grid and the x = 0 / y = 0
// lines (dev mode)
function drawWorld(camera, map, devLines) {
  // this ignores the camera and fills the whole canvas
  background(WORLD_COLOURS.outside);

  Backgrounds.draw(map, camera.view()); // backgrounds.js
  map.draw(camera);

  if (devLines) {
    drawGrid(camera, map);
    drawAxes(camera, map);
  }
}

// the lines are drawn as thin rects because they come out sharper than line(). the camera scales
// everything by the zoom, so 1 / zoom world pixels is always 1 pixel on screen. they're never thinner than a pixel of
// what's being drawn into, which is an art px for the world (worldCanvas() in sketch.js)
function linePx(camera, px) {
  return Math.max(px, 1 / pixelDensity()) / camera.zoom;
}

function drawGrid(camera, map) {
  const edges = map.bounds();
  const width = edges.right - edges.left;
  const height = edges.bottom - edges.top;
  const px = linePx(camera, 1);

  // only the lines that are on screen, starting from the tile edge just off screen
  const view = camera.view();
  const firstX = Math.max(edges.left, Math.floor(view.left / TILE) * TILE);
  const lastX = Math.min(edges.right, view.right);
  const firstY = Math.max(edges.top, Math.floor(view.top / TILE) * TILE);
  const lastY = Math.min(edges.bottom, view.bottom);

  noStroke();
  fill(WORLD_COLOURS.grid);
  for (let x = firstX; x <= lastX; x += TILE) rect(x, edges.top, px, height);
  for (let y = firstY; y <= lastY; y += TILE) rect(edges.left, y, width, px);
}

// the x = 0 and y = 0 lines, 2px wide, from 0 so they're on whole px
function drawAxes(camera, map) {
  const edges = map.bounds();
  const width = edges.right - edges.left;
  const height = edges.bottom - edges.top;
  const px = linePx(camera, 2);

  noStroke();
  fill(WORLD_COLOURS.axis);
  rect(0, edges.top, px, height);
  rect(edges.left, 0, width, px);
}
