// looks: what a character looks like, built from parts (a body, eyes, a mouth, a shirt...) stacked on
// top of each other, each recoloured to the colours picked. this is what the character creator will be
// built on. for now npcs use it (npcs/squimble.json, and right click one in the editor's NPCs tab to
// change it), and anything else with a picture can too (withLook() below).
//
// ============================== how to make a part ==============================
//
// a part is a picture plus a json file in assets/squimble-quest/parts/, named after it, with its name in
// parts/index.json (like every other data folder, datafiles.js). parts/round-eyes.json could be:
//   { "slot": "eyes", "image": "assets/squimble-quest/parts/round-eyes.png", "recolour": { "eyes": "#4f1e03" } }
//
//   slot      which LOOK_SLOTS it goes in (below). a look has one part per slot
//   image     its picture
//   frames, directions  optional, for a sheet like a character's (art.js): how many frames across,
//             and how many rows of directions (1, 4: down, left, right, up, or 8). 1 and 1 is a still
//   recolour  optional. the exact colours in its picture that change with the picked colours, by name.
//             the first one is the main colour, which you pick, and the rest follow it the way they
//             do in the picture (recolourSwaps() below): a shading that's warmer and darker than the
//             skin stays warmer and darker on any skin. any colour not listed is left alone, so eye
//             whites or a gold buckle never change. leave it out and the part never changes colour
//   armless   EXPERIMENT(attack-poses): take it out, here and in the functions below.
//             optional, for a body: what it needs to hold things in its paws (poses.js):
//               { "image": the same sheet with its arms taken off, "frames": how many across (the image's
//                 own, then one more stood with its feet apart),
//                 "shoulders": [[-6, 6], ...] for each direction, how far right of its middle the shoulder of
//                 its main arm is (its right, or the nearer side on) and then its other, art px,
//                 "shoulderHeight": how far up from its feet they are,
//                 "bob": [0, 2, ...] how much higher it stands in each frame }
//               its recolour needs a skin, a shading and an outline, which its arms are drawn in
//   roll      optional, for a body: its dodge roll (ROLL in config.js), without it, it's squashed down instead:
//               { "image": the spinning blur, in the same colours and directions, "frames": how many across,
//                 "streaks": its recolour colours that turn the colours of what it's wearing, in ROLL_CLOTHES order,
//                 "cuts": for each direction, the rows to leave out of its standing picture to crouch it, in
//                 px up from its feet, the first to go first,
//                 "crouches": [rows left out, px its head's forward side on] for the one going into the
//                 blur, then each one getting up out of it }
//   colours   optional. which colour group it takes its colours from, normally its slot. parts that
//             should match each other share one: ears, a nose and the body all use "skin", so picking a
//             skin colour does all of them. parts in the same group need the same recolour list (copy
//             it from the body), even if they only use some of its colours
//
// ---------- drawing them ----------
// - draw every part on a picture the same size as the body, lined up with it, and leave everything
//   that isn't that part see-through. that way they always line up and there are no numbers to set.
//   pictures of different sizes still work: each one is lined up by its bottom middle (lookSheet()), so
//   a tall hat can be drawn on a taller picture
// - sheets stack frame by frame and direction by direction, so draw a part's sheet to match the body's.
//   a still part goes on every frame the same. how fast a look plays is the character's own picture
//   settings' (fps and loop of its image, walkImage... lookArt()), so the player stands still and walks
//   the way PLAYER's sheets say
// - to recolour bits of one colour on their own (the squimble's horns are its belly colour), give them
//   a colour one step off (#fff0e1 for #fff0e2): it looks the same, but it's a different exact colour
// - the recolour colours have to be exact, with no soft edges or in-between shades of them, or those
//   pixels won't change. different parts can reuse the same colours, since each part is only
//   recoloured with its own group
// - pictures are drawn at their own size (times ART_SCALE, so 16 x 32 for a one tile squimble), with
//   their bottom middle on the character's feet
//   (drawCharacter() in character.js), so any size works and the hitbox (width and height in its
//   npc/enemy file, or PLAYER) is separate. to change the art's size, redraw it. nothing in the code
//   needs to change
//
// ---------- slots ----------
// LOOK_SLOTS is every slot, in the order they're drawn, back to front. to add a slot (hair, a hat,
// wings), put its name in the list where it should be layered. something that goes behind the body
// (a cape, back hair) goes before 'body'
//
// ---------- a look ----------
// a look is plain data, so it can go in data files, map files and saves:
//   { "parts": { "body": "squimble-body", "eyes": "squimble-eyes" },
//     "colours": { "skin": { "skin": "#c68a5a" }, "eyes": { "eyes": "#223355" } } }
//   parts    a part's name for each slot it has. slots left out are empty
//   colours  for each colour group, the colours picked by their recolour name. ones left out keep the
//            picture's own, or follow the main one. so { "skin": "#c68a5a", "outline": "#000000" }
//            picks the skin and the outline, and the shading follows the skin
//
// npcs get one from "look" in their file, and each one on a map can have its own (the editor's NPC box,
// saved in the map). the player's is PLAYER.look (config.js), picked with dev mode's Player look
// (player.js) and remembered by this browser, which is where the character creator would go. enemies
// would work like npcs (giveLooks() and its call at the bottom of npcs.js)
//
// ====================================================================================

// every slot, back to front (see above)
const LOOK_SLOTS = [
  'body',
  'shoes',
  'pants',
  'shirt',
  'belt',
  'necklace',
  'ring',
  'ears',
  'eyes',
  'nose',
  'mouth',
  'glasses',
  'horns',
  'hat',
];

// what counts as clothes on a roll's blur (lookRollArt()), most noticeable first
const ROLL_CLOTHES = ['shirt', 'hat', 'pants', 'necklace', 'belt', 'shoes', 'glasses'];

const PART_DEFAULTS = {
  slot: null,
  image: null,
  frames: 1,
  directions: 1,
  recolour: null,
  armless: null, // EXPERIMENT(attack-poses): take it out
  roll: null,
  // null means its slot
  colours: null,
};

// filled in from the part files (bottom of this file)
const PART_TYPES = {};

function definePart(name, settings) {
  defineType(PART_TYPES, PART_DEFAULTS, 'part', name, settings); // utils.js
  const part = PART_TYPES[name];
  if (!LOOK_SLOTS.includes(part.slot)) console.warn(`The part "${name}" goes in the slot "${part.slot}", which isn't in LOOK_SLOTS (looks.js), so it can't be worn`);
}

// the colour group a part takes its colours from
function partColours(part) {
  return part.colours ?? part.slot;
}

// every colour group the parts use, and its recolour colours (from the first part in it), like
// { skin: { skin: '#fff8c8', shading: '#e8c083', outline: '#4f1e03' }, eyes: { eyes: '#4f1e03' } }
function lookColourGroups() {
  const groups = {};
  for (const part of Object.values(PART_TYPES)) {
    if (part.recolour) groups[partColours(part)] ??= part.recolour;
  }
  return groups;
}

// ---------- picking one ----------

// form box tabs (formbox.js) for picking a look, starting from look: a Look tab with a picker for every
// slot that has parts, and a Colours tab with a colour box for every colour in every group. a group's
// main colour starts as the one in the picture, and the rest start empty, which means they follow it.
// gives back { tabs, read }, where read() is the look as it's picked now. the editor's NPC box uses it
// (Editor.editNpc()), and the character creator could too
function lookFields(look) {
  const capital = (words) => words[0].toUpperCase() + words.slice(1);
  const slots = LOOK_SLOTS.filter((slot) => Object.values(PART_TYPES).some((part) => part.slot === slot));
  const pickers = slots.map((slot) => {
    const names = Object.keys(PART_TYPES).filter((name) => PART_TYPES[name].slot === slot);
    const value = look.parts?.[slot] ?? null;
    return new Picker({
      w: 180,
      // a missing part stays in the list so opening the box doesn't quietly take it off
      choices: [null, ...names, ...(value !== null && !names.includes(value) ? [value] : [])],
      value,
      label: (name) => (name === null ? 'none' : PART_TYPES[name] ? name : `${name} (missing)`),
    });
  });
  // the colour groups its parts use. picking other parts on the
  // Look tab shows their colours next time the box opens
  const used = Object.values(look.parts ?? {}).map((name) => PART_TYPES[name]).filter((part) => part?.recolour).map(partColours);
  const groups = Object.entries(lookColourGroups()).filter(([group]) => used.includes(group));
  const colours = groups.flatMap(([group, recolour]) => Object.keys(recolour).map((name, i) => ({
    group,
    name,
    // just "Shading" with one group, "Skin shading" (or "Skin" for its main one) with more
    label: groups.length === 1 ? capital(name) : name === group ? capital(group) : `${capital(group)} ${name}`,
    tip: i === 0 ? `The ${name} colour. The rest of the ${group} colours follow it unless you pick them` : `Leave empty to follow the ${Object.keys(recolour)[0]} colour`,
    field: new ColourField({ w: 180, value: look.colours?.[group]?.[name] ?? (i === 0 ? recolour[name] : '') }), // textfield.js
  })));

  const read = () => {
    const parts = { ...look.parts };
    slots.forEach((slot, i) => {
      if (pickers[i].value === null) delete parts[slot];
      else parts[slot] = pickers[i].value;
    });
    // copied so the look it started from isn't changed
    const picked = Object.fromEntries(Object.entries(look.colours ?? {}).map(([group, names]) => [group, { ...names }]));
    for (const { group, name, field } of colours) {
      picked[group] ??= {};
      if (HEX_COLOUR.test(field.value)) picked[group][name] = field.value.toLowerCase();
      else delete picked[group][name];
      if (Object.keys(picked[group]).length === 0) delete picked[group];
    }
    return { parts, colours: picked };
  };

  return {
    tabs: [
      { label: 'Look', rows: slots.map((slot, i) => ({ label: capital(slot), field: pickers[i] })) },
      ...(colours.length ? [{ label: 'Colours', rows: colours.map(({ label, tip, field }) => ({ label, field, tip })) }] : []),
    ],
    read,
  };
}

// ---------- colours ----------

// a colour as [hue 0 to 360, saturation 0 to 1, lightness 0 to 1]. hex is #rrggbb
function hexToHsl(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l];
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d / (1 - Math.abs(2 * l - 1)), l];
}

// back to #rrggbb, keeping saturation and lightness between 0 and 1 and the hue going round
function hslToHex(h, s, l) {
  h = ((h % 360) + 360) % 360;
  s = Math.min(1, Math.max(0, s));
  l = Math.min(1, Math.max(0, l));
  const a = s * Math.min(l, 1 - l);
  const channel = (n) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return `#${[channel(0), channel(8), channel(4)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

// what each of a part's recolour colours becomes, as { '#fff8c8': '#c68a5a', ... }. picked is its
// colour group's picks ({ skin: '#c68a5a' }, a look's colours). the first recolour colour is the main
// one, and each of the others follows it: turned round the colour wheel by the same amount, the same
// amount more or less vivid, and the same share as bright, as in the picture. a picked one is used as
// it is
function recolourSwaps(recolour, picked) {
  const [[mainName, mainHex]] = Object.entries(recolour);
  const base = hexToHsl(mainHex);
  const main = hexToHsl(picked[mainName] ?? mainHex);
  const swaps = {};
  for (const [name, hex] of Object.entries(recolour)) {
    const [h, s, l] = hexToHsl(hex);
    // base[2] is 0 for a black main colour, which can't be a share of anything, so it stays as drawn
    swaps[hex] = picked[name] ?? (base[2] === 0 ? hex : hslToHex(main[0] + h - base[0], main[1] + s - base[1], (main[2] * l) / base[2]));
  }
  return swaps;
}

// ---------- pictures ----------

// made pictures, by what they were made from, so each is only worked out once
const RECOLOURED = new Map();
const LOOK_IMAGES = new Map();
// the sheets found for each look (lookSheet())
let LOOKS_FOUND = new WeakMap();

// dragging round the colour picker makes a new picture every frame, so past `most` (a busy market has a
// couple of hundred looks) the one that's gone longest without being asked for goes
function cached(cache, key, make, most = 600) {
  let made = cache.get(key);
  if (made === undefined) {
    if (cache.size > most) cache.delete(cache.keys().next().value);
    made = make();
  } else cache.delete(key);
  // back in at the end
  cache.set(key, made);
  return made;
}

// a picture's px, read once since that's slow: { px (a number each, see-through ones 0), w, h }
const PART_PX = new WeakMap();
function partPx(img) {
  if (!PART_PX.has(img)) {
    const { width: w, height: h } = img;
    // from its file, as reading a canvas back off the graphics card is slower still (copyCanvas() in mapcolours.js)
    const canvas = img.file ? copyCanvas(img.file) : img.canvas;
    const px = new Uint32Array(canvas.getContext('2d').getImageData(0, 0, w, h).data.buffer);
    for (let i = 0; i < px.length; i++) if (px[i] >>> 24 === 0) px[i] = 0;
    PART_PX.set(img, { px, w, h });
  }
  return PART_PX.get(img);
}

// a #rrggbb colour as a px's number
const pxNumber = (hex) => parseInt(`ff${hex.slice(1).match(/../g).reverse().join('')}`, 16);

// a part's px (partPx()) recoloured with its colour group's picks (recolourSwaps()). picture is which of its
// pictures: img, armlessImg or rollImg
function recolouredPx(part, picked, picture = 'img') {
  const source = partPx(part[picture]);
  if (!part.recolour) return source;
  return cached(RECOLOURED, `${part.name} ${picture} ${JSON.stringify(picked)}`, () => {
    const swaps = new Map(Object.entries(recolourSwaps(part.recolour, picked)).map(([from, to]) => [pxNumber(from), pxNumber(to)]));
    return { ...source, px: source.px.map((colour) => swaps.get(colour) ?? colour) };
  });
}

// a look's parts recoloured and stacked into one sheet, in LOOK_SLOTS order: { img, frames,
// directions }, as many frames and directions as its part with the most. each part goes in every
// frame lined up by its bottom middle, a still part the same in all of them. null until they've all
// loaded, or if it has no parts (so it's drawn as the placeholder). a part that's missing or whose
// picture couldn't load is left out. armless is the same with its body's arms taken off (a part's armless),
// or null if it can't be, with what poses.js needs: part (the armless settings), px (its colours, a number
// each), full (the sheet with its arms on), fw and fh (a frame's size), colours (what to draw its arms in) and poses (made ones)
// EXPERIMENT(attack-poses): take out armless and posed, here and in recolouredPx()
function lookSheet(look, armless = false) {
  // asked for a few times a frame by everyone about, and finding one by what's in it takes a moment. a look's
  // never changed, only swapped for another (lookFields()), so once its parts have loaded it's got its sheet
  let kept = LOOKS_FOUND.get(look);
  if (!kept) LOOKS_FOUND.set(look, (kept = { sheet: null, armless: null }));
  return (kept[armless ? 'armless' : 'sheet'] ??= findLookSheet(look, armless));
}

function findLookSheet(look, armless) {
  const parts = LOOK_SLOTS.map((slot) => PART_TYPES[look.parts?.[slot]]).filter((part) => part?.img);
  // loadPicture() (art.js) gives back a 1 x 1 picture until it's loaded
  if (parts.length === 0 || parts.some((part) => part.img.width <= 1)) return null;
  const posed = armless ? parts.find((part) => part.armless) : null;
  if (armless && !(posed?.armlessImg?.width > 1)) return null;
  return cached(LOOK_IMAGES, `${armless} ${JSON.stringify(look)}`, () => {
    const layers = parts.map((part) => {
      const source = recolouredPx(part, look.colours?.[partColours(part)] ?? {}, part === posed ? 'armlessImg' : 'img');
      const { frames, directions } = part === posed ? { frames: part.armless.frames, directions: part.directions } : part;
      return { ...source, frames, directions, w: source.w / frames, h: source.h / directions, across: source.w };
    });
    const frames = posed?.armless.frames ?? Math.max(...parts.map((part) => part.frames));
    const directions = Math.max(...parts.map((part) => part.directions));
    const fw = Math.max(...layers.map((layer) => layer.w));
    const fh = Math.max(...layers.map((layer) => layer.h));
    // a px at a time, since drawing them on each other and reading that back took longer than a frame for a few people
    const wide = fw * frames;
    const px = new Uint32Array(wide * fh * directions);
    for (const layer of layers) {
      const left = Math.floor((fw - layer.w) / 2);
      for (let d = 0; d < directions; d++) {
        for (let f = 0; f < frames; f++) {
          const from = (d % layer.directions) * layer.h * layer.across + (f % layer.frames) * layer.w;
          const to = ((d + 1) * fh - layer.h) * wide + f * fw + left;
          for (let y = 0; y < layer.h; y++) {
            for (let x = 0; x < layer.w; x++) {
              const colour = layer.px[from + y * layer.across + x];
              if (colour) px[to + y * wide + x] = colour;
            }
          }
        }
      }
    }
    const img = createImage(wide, fh * directions);
    img.canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px.buffer), wide, fh * directions), 0, 0);
    const sheet = { img, px, frames, directions, arts: {} };
    if (!posed) return sheet;
    const swaps = recolourSwaps(posed.recolour, look.colours?.[partColours(posed)] ?? {});
    const number = (name) => pxNumber(swaps[posed.recolour[name]]);
    const colours = { skin: number('skin'), shading: number('shading'), outline: number('outline'), belly: posed.recolour.belly ? number('belly') : null, soles: posed.recolour.soles ? number('soles') : null };
    return { ...sheet, part: posed.armless, full: lookSheet(look), fw, fh, colours, poses: new Map() };
  });
}

// a look's sheet as a picture (art.js) to draw, playing with the fps and loop of timing, a picture
// setting (the character's own for what it's doing, characterArt() in character.js). null until its
// parts have loaded
function lookArt(look, timing = null) {
  const sheet = lookSheet(look);
  if (!sheet) return null;
  const { fps, loop } = { ...PICTURE_DEFAULTS, ...(typeof timing === 'object' ? timing : {}) };
  sheet.arts[`${fps} ${loop}`] ??= { ...PICTURE_DEFAULTS, fps, loop, img: sheet.img, frames: sheet.frames, directions: sheet.directions, scale: ART_SCALE, still: null, kind: 'look', name: '' };
  return sheet.arts[`${fps} ${loop}`];
}

// the colour there's most of in a part, as it's recoloured in look
function mainColour(part, look) {
  const counts = new Map();
  for (const px of recolouredPx(part, look.colours?.[partColours(part)] ?? {}).px) if (px) counts.set(px, (counts.get(px) ?? 0) + 1);
  const [[most]] = [...counts].sort((a, b) => b[1] - a[1]);
  return `#${[0, 8, 16].map((shift) => ((most >>> shift) & 255).toString(16).padStart(2, '0')).join('')}`;
}

// px times by for its red, green and blue
const shaded = (px, by) => ((px & 0xff000000) | by.reduce((sum, much, i) => sum | (Math.min(255, Math.round(((px >>> (i * 8)) & 255) * much)) << (i * 8)), 0)) >>> 0;

// makes the roll's blur round, whatever colours are on it: each column of every ball lit along its top px and
// darker towards its bottom ones, warmer too so cream doesn't go grey. h is one ball's height
const BLUR_SHADES = { lit: [1.1, 1.1, 1.1], low: [0.9, 0.83, 0.76], under: [0.76, 0.65, 0.56] };
function shadeBlur({ px, w: across, h: tall }, h) {
  const out = px.slice();
  for (let top = 0; top < tall; top += h) {
    for (let x = 0; x < across; x++) {
      const column = [];
      for (let y = top; y < top + h; y++) if (px[y * across + x]) column.push(y * across + x);
      column.forEach((i, down) => {
        const up = column.length - 1 - down;
        const shade = up < 2 ? 'under' : up < 5 ? 'low' : down < 2 ? 'lit' : null;
        if (shade) out[i] = shaded(px[i], BLUR_SHADES[shade]);
      });
    }
  }
  return out;
}

// a look's body rolling (a part's roll) as a picture to draw, or null if it hasn't got one or it's loading. it
// lasts the roll and getting up after (ROLL in config.js). it's a spinning blur, so what it's wearing only
// shows as the colour of its streaks
function lookRollArt(look) {
  const part = PART_TYPES[look.parts?.body];
  if (!(part?.rollImg?.width > 1)) return null;
  const sheet = lookSheet(look);
  if (!sheet) return null;
  return cached(LOOK_IMAGES, `roll ${JSON.stringify(look)}`, () => {
    const { streaks, cuts, crouches } = part.roll;
    const picked = { ...look.colours?.[partColours(part)] };
    const clothes = ROLL_CLOTHES.map((slot) => PART_TYPES[look.parts[slot]]).filter((worn) => worn?.img);
    streaks.forEach((name, i) => { if (clothes[i]) picked[name] = mainColour(clothes[i], look); });
    const { directions } = part;
    const blur = recolouredPx(part, picked, 'rollImg');
    const ballPx = shadeBlur(blur, blur.h / directions);
    const frames = part.roll.frames + crouches.length;
    const [fw, bh, sw, h] = [blur.w / part.roll.frames, blur.h / directions, sheet.img.width / sheet.frames, sheet.img.height / directions];
    const across = fw * frames;
    const px = new Uint32Array(across * h * directions);
    for (let d = 0; d < directions; d++) {
      // the blur after the first crouch, a row at a time
      for (let y = 0; y < bh; y++) px.set(ballPx.subarray((d * bh + y) * blur.w, (d * bh + y + 1) * blur.w), ((d + 1) * h - bh + y) * across + fw);
      // and the crouches from how it stands, clothes and all. left and right (1 and 2) lean from the feet up
      crouches.forEach(([cut, lean], i) => {
        const gone = new Set(cuts[d].slice(0, cut));
        const to = i === 0 ? 0 : part.roll.frames + i;
        let up = 0;
        for (let row = 0; row < h; row++) {
          if (gone.has(row)) continue;
          const over = Math.round(lean * Math.min(1, Math.max(0, up - 5) / (24 - cut))) * [0, -1, 1, 0][d];
          for (let x = 0; x < sw; x++) {
            const colour = sheet.px[((d + 1) * h - 1 - row) * sheet.img.width + x];
            const at = (fw - sw) / 2 + x + over;
            if (colour && at >= 0 && at < fw) px[((d + 1) * h - 1 - up) * across + to * fw + at] = colour;
          }
          up++;
        }
      });
    }
    const img = createImage(across, h * directions);
    img.canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px.buffer), across, h * directions), 0, 0);
    return { ...PICTURE_DEFAULTS, img, frames, fps: frames / (ROLL.time + ROLL.getUp), loop: false, directions, scale: ART_SCALE, still: null, kind: 'look', name: '' };
  });
}

// settings (PLAYER, or an npc or enemy type) with look instead of its picture, for a Character or
// drawCharacter() (character.js). the same settings back if there's no look. hasLook makes it win over
// the kind's own pictures (characterArt()), and img is its still, for icons and particles (artStill())
function withLook(settings, look) {
  if (!look) return settings;
  return Object.defineProperty({ ...settings, hasLook: true, look }, 'img', { get: () => artStill(lookArt(look)), configurable: true });
}

// gives every type with a "look" setting its picture from it, so the editor's palette and previews
// show it too. a kind's loaded() runs it after prepareArt() (utils.js), like npcs.js does, and
// sketch.js for PLAYER. it reads type.look each time, so changing it changes the picture
function giveLooks(types) {
  for (const type of Object.values(types)) {
    if (!type.look) continue;
    type.hasLook = true;
    Object.defineProperty(type, 'img', { get: () => artStill(lookArt(type.look)), configurable: true });
  }
}

// ---------- the part files ----------

DataFiles.register('part', {
  define: definePart,
  // the pictures start loading now, and lookSheet() waits for them
  loaded: () => {
    for (const part of Object.values(PART_TYPES)) {
      part.img = part.image ? loadPicture(part.image, undefined, () => {
        artProblem('part', part.name, part.image, "couldn't load, so it's left out"); // utils.js
        part.img = null;
      }) : null;
      // EXPERIMENT(attack-poses): take it out
      part.armlessImg = part.armless ? loadPicture(part.armless.image, undefined, () => {
        artProblem('part', part.name, part.armless.image, "couldn't load, so its arms hang by its sides"); // utils.js
        part.armlessImg = null;
      }) : null;
      part.rollImg = part.roll ? loadPicture(part.roll.image, undefined, () => {
        artProblem('part', part.name, part.roll.image, "couldn't load, so it's squashed down while it rolls"); // utils.js
        part.rollImg = null;
      }) : null;
    }
  },
});
