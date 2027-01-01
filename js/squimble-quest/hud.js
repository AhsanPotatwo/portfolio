// things drawn over the game that aren't ui elements: the hud, messages (showMessage()) and the
// crosshair (dev mode's panels are in debug.js). they're in screen positions, so draw them after
// camera.end()

// ---------- the hud ----------
// pieces that stay on screen while playing, each a block in HUD (config.js) saying where it sits and
// how it looks, and a function here that draws it. to move or restyle one, change its block. to add
// one (stamina, quest text, a minimap), add a block to HUD and its function to HUD_PIECES, and it's
// placed and hidden like the rest

// draws each piece in its box. piece is its HUD block, p the player
const HUD_PIECES = {
  health: drawHealthPiece,
  dubloons: drawDubloonsPiece,
  pickups: drawPickupsPiece,
};

// every piece that's shown, from sketch.js while playing
function drawHud(p) {
  for (const [name, piece] of Object.entries(HUD)) {
    if (piece.show) HUD_PIECES[name](hudBox(piece), piece, p);
  }
}

// a piece drawn by draw() in box (screen positions, and whatever sticks out `over` px round it), kept as a
// picture and only drawn again when `key` (everything it looks different for) changes. a hundred little
// rects a frame is more than a whole map's tiles cost
const HUD_KEPT = new Map();
function keptPiece(name, { x, y, w, h }, over, key, draw) {
  const density = pixelDensity();
  // from an even px, so it's on whole real px however the canvas is scaled (fitResolution(), sketch.js)
  const left = Math.floor((x - over) / 2) * 2;
  const top = Math.floor((y - over) / 2) * 2;
  const wide = Math.ceil((x + w + over - left) * density);
  const high = Math.ceil((y + h + over - top) * density);
  let kept = HUD_KEPT.get(name);
  if (!kept || kept.g.width !== wide || kept.g.height !== high) {
    kept?.g.remove();
    HUD_KEPT.set(name, kept = { g: lightGraphics(wide, high), key: null }); // lighting.js
  }
  const full = `${density} ${x} ${y} ${key}`;
  if (kept.key !== full) {
    kept.key = full;
    const ctx = kept.g.drawingContext;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, wide, high);
    ctx.setTransform(density, 0, 0, density, -left * density, -top * density);
    ctx.imageSmoothingEnabled = drawingContext.imageSmoothingEnabled;
    drawingInto(kept.g, draw); // lighting.js
  }
  drawingContext.drawImage(kept.g.canvas, left, top, wide / density, high / density);
}

// where a HUD block sits on screen, { x, y, w, h }, from its anchor (config.js)
function hudBox({ anchor, x, y, w, h }) {
  const across = anchor.includes('left') ? x : anchor.includes('right') ? GAME_W - w - x : (GAME_W - w) / 2 + x;
  const down = anchor.includes('top') ? y : anchor.includes('bottom') ? GAME_H - h - y : (GAME_H - h) / 2 + y;
  return { x: Math.round(across), y: Math.round(down), w, h };
}

// the player's health: a gold locket with the heart in it, clasped onto the left end of a corked glass
// vial of health, marked along its bottom every piece.segment like a measuring glass, the health just
// lost draining away (trailHealth, character.js) and the health a potion just gave filling up (healthShown, player.js), and the numbers in the ui's pixel digits (UI_LETTERS,
// uilook.js). below piece.low the heart beats. it's kept as a
// picture till something about it changes (keptPiece()). h is odd in ui pixels, so the heart sits in the middle
// of the locket and the vial has as much room above it as below. UI_ART's playerHealth (the locket, vial
// and cork), playerHealthBack and playerHealthFill replace the drawn ones
function drawHealthPiece(box, piece, p) {
  // lit up as it fills too
  const filling = p.healthShown < p.health;
  const beat = filling || (p.health > 0 && p.health <= p.maxHealth * piece.low && (millis() / 1000) % piece.beat < 0.12);
  const draw = () => drawHealth(box, piece, p, beat);
  // its own art can move, so that's drawn every frame
  if (['playerHealth', 'playerHealthBack', 'playerHealthFill'].some((name) => uiArt(name))) return draw();
  // the bar's filled to whole ui px (share() in drawHealth()), so it's the same picture between two
  const px = (health) => Math.round(((box.w - box.h - UI_PX * 8) * Math.max(0, health / p.maxHealth)) / UI_PX);
  keptPiece('health', box, UI_PX * 2, [GAME_SETTINGS.uiColours, p.maxHealth, Math.ceil(p.health), p.health > 0, px(p.healthShown), Math.ceil(p.healthShown), px(p.trailHealth), p.trailHealth > 0, beat].join(), draw);
}

function drawHealth({ x, y, w, h }, piece, p, beat) {
  const c = uiLook(); // uilook.js
  const u = UI_PX;
  const snap = (v) => Math.round(v / u) * u;
  // the vial from under the locket, its narrower neck, and the cork in that, standing out round it
  const tube = { x: x + u * 8, y: y + u * 4, w: w - u * 16, h: h - u * 8 };
  const neck = { x: tube.x + tube.w - u, y: tube.y + u * 2, w: u * 4, h: tube.h - u * 4 };
  const cork = { x: neck.x + neck.w - u * 2, y: y + u * 5, w: u * 7, h: h - u * 10 };
  const inner = { x: tube.x + u, y: tube.y + u, w: tube.w - u * 2, h: tube.h - u * 2 };
  // where the health shows from, right of the locket
  const from = x + h - u;
  const bar = { x: from, w: inner.x + inner.w - from };
  const share = (health) => snap(bar.w * Math.max(0, health / p.maxHealth));
  const deep = (colour, by) => lerpColor(color(colour), color(c.outline), by);
  const framed = drawArtBox(uiArt('playerHealth'), x, y, w, h);
  noStroke();
  if (!framed) {
    pxBox(neck.x, neck.y, neck.w, neck.h, c.outline, c.healthBack);
    // the cork: lit on top, a band round it, its far end in shade
    pxBox(cork.x, cork.y, cork.w, cork.h, c.outline, c.detail);
    fill(deep(c.detail, 0.3));
    rect(cork.x + u, cork.y + cork.h - u * 2, cork.w - u * 2, u);
    rect(cork.x + cork.w - u * 2, cork.y + u, u, cork.h - u * 2);
    rect(cork.x + u * 3, cork.y + u, u, cork.h - u * 2);
    pxBox(tube.x, tube.y, tube.w, tube.h, c.outline);
  }
  if (!drawArtBox(uiArt('playerHealthBack'), inner.x, inner.y, inner.w, inner.h)) {
    fill(c.healthBack);
    rect(inner.x, inner.y, inner.w, inner.h);
  }
  fill(p.healthShown < p.health ? c.healthLight : piece.trailColour);
  if (p.trailHealth > 0) rect(inner.x, inner.y, from - inner.x + share(p.trailHealth), inner.h);
  const left = p.health > 0 ? from - inner.x + share(p.healthShown) : 0;
  if (!drawArtBox(uiArt('playerHealthFill'), inner.x, inner.y, left, inner.h)) {
    // lit along its top, deeper along its bottom, with a couple of bubbles near its end
    fill(c.health);
    rect(inner.x, inner.y, left, inner.h);
    fill(c.healthLight);
    rect(inner.x, inner.y, left, u);
    const end = inner.x + left;
    if (end - from > u * 10) {
      rect(end - u * 4, inner.y + u * 6, u, u);
      rect(end - u * 7, inner.y + u * 3, u * 2, u * 2);
    }
    fill(deep(c.health, 0.3));
    rect(inner.x, inner.y + inner.h - u, left, u);
  }
  // a mark up from the bottom every segment, every fifth one longer, when they're far enough apart to
  // tell. they stay under the numbers
  const gap = (bar.w * piece.segment) / p.maxHealth;
  fill(c.outline);
  if (gap >= u * 4) {
    for (let n = 1; n * piece.segment < p.maxHealth; n++) rect(bar.x + snap(gap * n), inner.y + inner.h - u * (n % 5 ? 1 : 2), u, u * (n % 5 ? 1 : 2));
  }
  // the glass catching the light near the cork
  fill(255, 255, 255, 90);
  rect(inner.x + inner.w - u * 13, inner.y + u, u * 8, u);
  rect(inner.x + inner.w - u * 4, inner.y + u, u * 2, u);

  if (!framed) drawBits(locketBits(h / u), x, y, { o: c.outline, l: c.accentLight, a: c.accent, e: c.accentEdge, w: c.well });
  // in the locket's middle with as much room above as below (its tip a half pixel low, since its lobes
  // carry its weight). a beat lights it up for a moment
  const heart = beat ? { o: c.outline, f: c.healthLight, l: c.key, d: c.health } : { o: c.outline, f: c.health, l: c.healthLight, d: deep(c.health, 0.3) };
  const size = bitsSize(UI_BITS.heart);
  drawBits(UI_BITS.heart, x + snap((h - size.w) / 2), y + Math.ceil((h - size.h) / 2 / u) * u, heart);

  if (!piece.numbers) return;
  // the health out of the most, a ui pixel between letters, in the middle of the vial's height
  const words = `${Math.ceil(Math.max(0, p.healthShown))}/${p.maxHealth}`;
  const top = inner.y + snap((inner.h - bitsSize(UI_LETTERS[0]).h) / 2);
  let at = bar.x + u * 3;
  for (const letter of words) {
    drawBits(UI_LETTERS[letter], at, top, c.key);
    at += bitsSize(UI_LETTERS[letter]).w + u;
  }
}

// how far out of the top of the screen the purse is, 0 to 1
let purseOut = 0;

// how many dubloons you've got (Player.takeDubloons()): a coin hung on the end of a leather tag. it drops in when
// you pick one up, the coin spinning round once for each, and goes away again after piece.stay seconds. the
// inventory shows it too
function drawDubloonsPiece({ x, y, w, h }, piece, p) {
  const since = p.sinceDubloon;
  const wanted = since < piece.stay || InventoryScreen.active; // inventory.js
  purseOut = constrain(purseOut + ((wanted ? 1 : -1) * deltaTime) / 1000 / piece.slide, 0, 1);
  if (purseOut === 0) return;
  const c = uiLook(); // uilook.js
  const u = UI_PX;
  // quick at first and easing into place, whole ui px so it stays sharp
  const top = y - Math.round(((1 - purseOut) ** 2 * (y + h)) / u) * u;
  const digits = [...`${p.dubloons}`].map((digit) => UI_LETTERS[digit]);
  const words = digits.reduce((sum, rows) => sum + bitsSize(rows).w + u, -u);
  // the tag goes from under the coin's middle to the right of the box, as long as the number needs
  const coin = h;
  const tag = { w: coin / 2 + u * 3 + words + u * 5, h: u * 11 };
  const left = x + w - tag.w;
  const tagTop = top + u * 2;
  drawDubloonGain(x + w - u * 2, tagTop, tag.h, piece, p);
  pxBox(left, tagTop, tag.w, tag.h, c.outline, c.face);
  fill(c.light);
  rect(left + u, tagTop + u, tag.w - u * 2, u);
  fill(c.shade);
  rect(left + u, tagTop + tag.h - u * 2, tag.w - u * 2, u);
  // lit up for each coin, and again as the "+10" goes in behind it
  const paidIn = since - piece.gain - piece.slide;
  const lit = since < 0.15 || (paidIn > 0 && paidIn < 0.15);
  let at = left + coin / 2 + u * 3;
  for (const rows of digits) {
    drawBits(rows, at, tagTop + u * 3, lit ? c.accentLight : c.text);
    at += bitsSize(rows).w + u;
  }
  // twice as fast as one on the ground, and still, face on, the rest of the time
  const type = ITEM_TYPES.dubloon;
  const art = type && getArt(type.image, 'item', 'dubloon');
  if (art) drawArtBox(art, left - coin / 2, top, coin, coin, since < 0.5 ? since * 2 : 0);
}

// how far out from behind the purse's tag the "+10" is, 0 to 1, the dubloons there were last frame, and the
// glints knocked off it, { x, y, vx, vy, age } from the middle of its bottom edge
let gainOut = 0;
let dubloonsSeen = 0;
let gainGlints = [];

// how many dubloons you've got this go (Player.dubloonGain): a gold tab that drops out from behind the purse's
// tag (its right end at right, its top at tagTop, tagH tall). each coin knocks it down, it springs back and
// glints fly off, then it goes back in after piece.gain seconds. draw it before the tag
function drawDubloonGain(right, tagTop, tagH, piece, p) {
  const c = uiLook(); // uilook.js
  const u = UI_PX;
  const since = p.sinceDubloon;
  const dt = deltaTime / 1000;
  gainOut = constrain(gainOut + ((since < piece.gain ? 1 : -1) * dt) / piece.slide, 0, 1);
  if (p.dubloons > dubloonsSeen) {
    for (let i = 0; i < 4; i++) gainGlints.push({ x: randomBetween(-12, 12), y: 0, vx: randomBetween(-70, 70), vy: randomBetween(-90, -20), age: 0 });
  }
  dubloonsSeen = p.dubloons;
  if (gainOut === 0) {
    gainGlints = [];
    return;
  }
  const letters = [...`+${p.dubloonGain}`].map((letter) => UI_LETTERS[letter]);
  const w = letters.reduce((sum, rows) => sum + bitsSize(rows).w + u, -u) + u * 6;
  // knocked 3 ui px down and springing back, in whole ui px so it stays sharp
  const knock = 3 * Math.exp(-since * 9) * Math.cos(since * 28);
  const bottom = tagTop + tagH + Math.round(-1 + 10 * (1 - (1 - gainOut) ** 2) + knock * gainOut) * u;
  const left = right - w;
  pxBox(left, tagTop + u, w, bottom - tagTop - u, c.outline, since < 0.1 ? c.accentLight : c.accent);
  fill(c.accentEdge);
  rect(left + u, bottom - u * 2, w - u * 2, u);
  let at = left + u * 3;
  for (const rows of letters) {
    drawBits(rows, at, bottom - u * 8, c.accentText);
    at += bitsSize(rows).w + u;
  }
  gainGlints = gainGlints.filter((glint) => (glint.age += dt) < 0.45);
  for (const glint of gainGlints) {
    glint.vy += 420 * dt;
    glint.x += glint.vx * dt;
    glint.y += glint.vy * dt;
    fill(glint.age < 0.2 ? c.accentLight : c.accent);
    rect(left + Math.round((w / 2 + glint.x) / u) * u, bottom + Math.round(glint.y / u) * u, u, u);
  }
}

// how far onto the screen a pickup's tag is, 0 to 1
function pickupOut({ since }) {
  const { stay, slide } = HUD.pickups;
  return constrain(Math.min(since, stay + slide - since) / slide, 0, 1);
}

// what you've just picked up (Player.noticePickup()): a leather tag each, with its name, how many if it's more
// than one, and its picture in a slot on the right end, so the pictures line up however long the names are.
// they slide in from the right
function drawPickupsPiece({ x, y, w, h }, piece, p) {
  const c = uiLook(); // uilook.js
  const u = UI_PX;
  const { size, cap } = ITEM_CARD; // inventory.js
  const icon = 16 * ART_SCALE;
  const pad = u * 6;
  // the slot, and the leather showing all the way round it
  const slot = icon + u * 2;
  const rim = (h - slot) / 2;
  for (const tag of p.pickups) {
    setText(size, NORMAL, LEFT, BASELINE, GAME_FONT);
    const count = tag.count > 1 ? `x${tag.count}` : '';
    const countW = count ? textWidth(count) + u * 4 : 0;
    const name = fitText(tag.type.label, w - slot - rim - pad * 2 - countW); // utils.js
    const wide = Math.ceil((slot + rim + pad * 2 + textWidth(name) + countW) / u) * u;
    // quick at first and easing into place, whole ui px so it stays sharp
    const left = x + w - wide + Math.round(((1 - pickupOut(tag)) ** 2 * (wide + piece.x)) / u) * u;
    const top = y + tag.row * (h + piece.gap);
    drawLookBox(left, top, wide, h, false);
    const slotX = left + wide - rim - slot;
    drawWell(slotX, top + rim, slot, slot);
    const baseline = top + Math.round((h + cap) / 2 / u) * u;
    fill(c.text);
    text(name, left + pad, baseline);
    // lit up for a moment each time it goes up
    fill(tag.lit < 0.3 ? c.accentLight : c.accent);
    if (count) text(count, slotX - pad - textWidth(count), baseline);
    drawItemIcon({ type: tag.type }, slotX + u, top + rim + u, icon);
  }
}

// the locket round the heart, a gold ring (the ui's accent) lit from the top left round a dark middle,
// as drawBits() rows: o outline, l, a and e the ring's shine, face and shaded edge, w the middle. n ui
// pixels across, made once for each size
const LOCKETS = {};
function locketBits(n) {
  const r = n / 2;
  return LOCKETS[n] ??= Array.from({ length: n }, (_, j) => Array.from({ length: n }, (_, i) => {
    const dx = i + 0.5 - r;
    const dy = j + 0.5 - r;
    const d = Math.hypot(dx, dy);
    if (d > r) return '.';
    if (d > r - 1) return 'o';
    if (d <= r - 3) return 'w';
    const lit = -(dx + dy) / (d * Math.SQRT2);
    return lit > 0.55 ? 'l' : lit < -0.35 ? 'e' : 'a';
  }).join(''));
}

// how many seconds a showMessage() stays up
const MESSAGE_TIME = 4;

// { text, until } (until is a millis() time) or null
let hudMessage = null;

// shows a line along the top for a few seconds, like when a warp's broken (warps.js). it replaces any
// message that's already showing
function showMessage(text) {
  hudMessage = { text, until: millis() + MESSAGE_TIME * 1000 };
}

// every frame (sketch.js)
function drawMessage() {
  if (!hudMessage || millis() > hudMessage.until) return;
  setText(15);
  // fitText() is in utils.js
  const shown = fitText(hudMessage.text, GAME_W - 64);
  const w = textWidth(shown) + 32;
  noStroke();
  // UI_ART.message (config.js, art.js), or the drawn box (uilook.js)
  if (!drawArtBox(uiArt('message'), (GAME_W - w) / 2, 48, w, 34)) drawLookBox((GAME_W - w) / 2, 48, w, 34, false);
  fill(uiLook().text);
  text(shown, GAME_W / 2, 65);
}

// a red glow round the edges of the screen that fades fast after the player's hit, through the start of
// their hitInvincible (config.js). the middle stays clear so you can still see the fight
function drawHurtFlash(player) {
  const hit = { ...HARM.kinds.stab.glow, left: player.invincible / (player.settings.hitInvincible || 1) };
  // something that isn't an attack glows its own colour (HARM in config.js)
  const harm = { ...player.harmed?.glow, left: player.harmed ? player.glowFor / player.harmed.glow.time : 0 };
  const { rgb, strong, left } = harm.left > hit.left ? harm : hit;
  if (left <= 0) return;
  const glow = drawingContext.createRadialGradient(GAME_W / 2, GAME_H / 2, GAME_H * 0.3, GAME_W / 2, GAME_H / 2, GAME_W * 0.6);
  glow.addColorStop(0, `rgba(${rgb}, 0)`);
  // dimmer or none with the pause menu's Flashes turned down
  glow.addColorStop(1, `rgba(${rgb}, ${strong * left ** 3 * GAME_SETTINGS.flashes})`);
  drawingContext.fillStyle = glow;
  drawingContext.fillRect(0, 0, GAME_W, GAME_H);
}

// shown along the bottom on the blank stand-in map, when none of the map files loaded
function drawNoMapsMessage() {
  const lines = [
    "Couldn't load any map files.",
    'If the page was opened by double clicking it, run it through a local server instead',
    '(see the README in assets/squimble-quest/maps). The browser console (F12) has details.',
  ];
  noStroke();
  fill(0, 0, 0, 180);
  rect(0, GAME_H - 76, GAME_W, 76);
  fill(255);
  setText(15);
  text(lines[0], GAME_W / 2, GAME_H - 56);
  setText(13, NORMAL);
  text(lines[1], GAME_W / 2, GAME_H - 36);
  text(lines[2], GAME_W / 2, GAME_H - 18);
}

// shown until the game gets clicked, since it doesn't get any input before then (input.js), and again
// after leaving full screen (setup() in sketch.js)
function drawClickToPlay() {
  // darken the game
  noStroke();
  fill(0, 0, 0, 120);
  rect(0, 0, GAME_W, GAME_H);

  fill(255);
  setText(32);
  text('Click to play', GAME_W / 2, GAME_H / 2 - 14);

  setText(18, NORMAL);
  text('Move with WASD or the arrow keys, aim with the mouse, click to attack', GAME_W / 2, GAME_H / 2 + 24);
  setText(14, NORMAL);
  text('Plays in full screen', GAME_W / 2, GAME_H / 2 + 54);
}

// takes the place of the mouse cursor while playing (the real one is hidden in squimble-quest.css).
// mouse is Input.mouse, held is whether left click is down, and overUI is whether it's over a button
// (then it turns into a ring to show you can click it)
function drawCrosshair(mouse, held, overUI) {
  if (!mouse.inside) return;

  const x = Math.round(mouse.x);
  const y = Math.round(mouse.y);
  // bigger with the pause menu's Crosshair turned up
  const scale = GAME_SETTINGS.crosshairSize;
  // from its middle to its edge, in ui pixels
  const r = Math.max(1, Math.round((CROSSHAIR.size * scale) / 2 / UI_PX));

  // UI_ART's crosshair pictures (config.js, art.js), middle on the mouse. over the ui without its own
  // picture it's the drawn ring
  const art = overUI ? uiArt('crosshairOverUI') : uiArt('crosshair');
  if (drawArtZoomed(art, x, y, scale, { anchor: 'centre', time: millis() / 1000 })) return;

  if (overUI) {
    // a thin white ring on a thicker dark one, so it shows up on any button
    pxDisc(x, y, r + 3, r + 3, CROSSHAIR.colour, r); // uilook.js
    pxDisc(x, y, r + 2, r + 2, CROSSHAIR.outline, r + 1);
    return;
  }

  // a dot with an outline
  pxDisc(x, y, r + 1, r + 1, CROSSHAIR.outline);
  pxDisc(x, y, r, r, held ? CROSSHAIR.heldColour : CROSSHAIR.colour);
}
