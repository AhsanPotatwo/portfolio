// helpers that get used all over the place: maths, text, catalogues and files

// do two boxes ({ x, y, w, h }) overlap? edges just touching doesn't count
function boxesOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x &&
         a.y < b.y + b.h && a.y + a.h > b.y;
}

// the smallest turn from angle b to angle a, in radians from -PI to PI (so 350 degrees to 10 degrees
// is a 20 degree turn, not 340). used for checking if something's inside an arc
function angleDifference(a, b) {
  let diff = (a - b) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

// eases t (0 to 1) in and out, for movements with a fixed length like camera glides
function easeInOut(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

// moves current towards target by part of the gap each frame, so it slows down as it gets there.
// higher speed is snappier and Infinity is instant. the Math.exp makes it work the same at any
// frame rate
function approach(current, target, speed, dt) {
  if (speed === Infinity) return target;
  return current + (target - current) * (1 - Math.exp(-speed * dt));
}

// a random number from min up to (but not including) max. all the game's randomness goes through
// here, so in multiplayer it could be swapped for a seeded random that every player shares (README.md)
//
// multiplayer: most callers are only for show (particles, lightning in atmosphere.js, sound wobble,
// damage numbers), and they'd use up a shared seeded random differently on each computer, since each
// one draws different things on screen. so it'd split in two first: this for the rules (drop spots in
// inventory.js, replan timing in pathfinding.js) and a plain Math.random() one for everything for show
function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

// turns an angle (radians, going clockwise from right because y goes down) into the nearest of 8
// directions, with x and y each -1, 0 or 1 like Input.direction(). so 0 gives {x:1,y:0} and PI/2
// gives {x:0,y:1}
function directionFromAngle(angle) {
  // snap to the nearest 45 degrees
  const snapped = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
  // cos and sin come out as 0, 0.707 or 1 (or minus those), and rounding turns them into 0 or 1
  return {
    x: Math.round(Math.cos(snapped)),
    y: Math.round(Math.sin(snapped)),
  };
}

// sets all of p5's text settings in one go. style is NORMAL/BOLD/ITALIC, alignX is LEFT/CENTER/RIGHT
// and alignY is TOP/CENTER/BOTTOM. font defaults to GAME_FONT, or EDITOR_FONT while the editor's open
// (config.js). like setText(14, BOLD, CENTER, BOTTOM) or setText(13, NORMAL, LEFT, TOP, 'Courier Prime').
// GAME_FONT is 10 pixels to its size and blurs in between, so it only comes in sizes that keep them
// even: under 15 is 15 (1.5 game px each, 3 real ones on a 1080p screen), and the rest is the nearest of
// 20 (a ui pixel each), 40, 60... it only has one weight
function setText(size, style = BOLD, alignX = CENTER, alignY = CENTER, font = null) {
  const family = font ?? (Editor.active ? EDITOR_FONT : GAME_FONT);
  textFont(family);
  textStyle(family === GAME_FONT ? NORMAL : style);
  textSize(family !== GAME_FONT ? size : size < 15 ? 15 : Math.max(20, Math.round(size / 20) * 20));
  textAlign(alignX, alignY);
}

// puts value in obj[key], or takes the key out if it's '' or undefined (an editor picker's "its kind's
// own"), so saved files only have what was picked. null stays, since it means "none" on purpose
function setOrDelete(obj, key, value) {
  if (value === '' || value === undefined) delete obj[key];
  else obj[key] = value;
}

// ---------- catalogues ----------
// objects.js, enemies.js, npcs.js and items.js each keep a catalogue of their kinds by name (like
// ENEMY_TYPES.grunt), filled in from their data files (datafiles.js) by defineObject(), defineEnemy()
// and so on, which all use these

// the defaults with `settings` on top, plus its name. if a setting isn't in the defaults it's probably
// a typo (like maxHelth) that would just get ignored, so it warns about it. a setting that's actually
// new needs a default adding. a number or true/false setting that's something else (a typo in a file,
// like "height": "50") keeps its default with a warning, since a word where a number should be makes
// positions NaN and breaks everything that character touches. null is let through, since it means
// "none" on purpose for some (doorOpenTime: null can't open doors). kind is only for the warning
function withDefaults(defaults, kind, name, settings) {
  const checked = { ...settings };
  for (const key of Object.keys(settings)) {
    if (!(key in defaults)) console.warn(`The ${kind} "${name}" has a setting "${key}" that isn't in the ${kind} defaults. A typo, or a new setting that needs its normal value adding there?`);
    const want = typeof defaults[key];
    if ((want === 'number' || want === 'boolean') && settings[key] !== null && typeof settings[key] !== want) {
      console.warn(`The ${kind} "${name}" has ${key}: ${JSON.stringify(settings[key])}, which should be a ${want === 'number' ? 'number' : 'true or false'}, so it's ${defaults[key]}`);
      checked[key] = defaults[key];
    }
  }
  return { ...defaults, ...checked, name };
}

// adds `name` to the catalogue `types` (withDefaults())
function defineType(types, defaults, kind, name, settings) {
  types[name] = withDefaults(defaults, kind, name, settings);
}

// a catalogue entry turned back into the settings for its data file: only the ones that aren't the
// default (the file's name is its name, so that's left out). colour always goes in so you can see
// what every one looks like
function typeToData(type, defaults) {
  const entry = {};
  for (const [key, value] of Object.entries(defaults)) {
    if (key === 'colour' || type[key] !== value) entry[key] = type[key];
  }
  return entry;
}

// `words` cut short with … so it fits in maxWidth px, using whatever text settings are on now
function fitText(words, maxWidth) {
  if (textWidth(words) <= maxWidth) return words;
  while (words.length > 0 && textWidth(`${words}…`) > maxWidth) words = words.slice(0, -1);
  return `${words}…`;
}

// words split into lines that each fit in maxWidth px, in the text settings now (setText())
function wrapText(words, maxWidth) {
  const lines = [];
  let line = '';
  for (const word of words.split(' ')) {
    const longer = line ? `${line} ${word}` : word;
    if (line && textWidth(longer) > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = longer;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// pictures that didn't load or are the wrong size, each { kind, name, file, problem }, for the map
// editor's Art report (Map menu, mapcheck.js). artProblem() adds one, with a console warning too, as
// the pictures load, and checkArtSizes() (mapcheck.js) adds the wrong sizes once they all have
const ART_PROBLEMS = [];

function artProblem(kind, name, file, problem) {
  ART_PROBLEMS.push({ kind, name, file, problem });
  console.warn(`The ${kind} "${name}": ${file} ${problem}`);
}

// makes the p5 colours once, instead of on every draw, and starts loading every picture setting
// (PICTURE_SETTINGS in art.js), its weapon's too, so they're there by the time they're drawn. objects,
// enemies, npcs and items run it once their files have loaded (their DataFiles.register() calls), and
// setup() (sketch.js) runs it for the rarities and the player. tiles do their own thing in setTile()
// (tiles.js). kind is only for the warnings.
//
// type.img is its image's first frame facing down (artStill()), for things that show a still picture:
// icons, the editor's palette, particles cut from it (a plant's is drawn, plants.js). drawing it in the world goes through getArt()
function prepareArt(types, kind, load = true) {
  for (const type of Object.values(types)) {
    type.fill = color(type.colour);
    if (load) loadArtOf(type, kind);
    Object.defineProperty(type, 'img', { get: () => (type.plant ? Plants.still(type) : artStill(getArt(type.image, kind, type.name))), configurable: true });
  }
}

function loadArtOf(type, kind) {
  for (const holder of [type, type.weapon, ...(type.weapon?.combo ?? [])]) {
    for (const key of PICTURE_SETTINGS) {
      if (holder?.[key]) getArt(holder[key], kind, type.name);
    }
  }
}

// ---------- files ----------
// the game loads its files from the site's folders. the editors can also open files from your
// computer, and download files for you to put in those folders

// gives a promise of a json file's data from the site. if it fails, the error says why, plus a hint
// about running a local server if the page was opened as file://. its `hopeless` is true when asking again
// won't help: the file isn't there, or nothing can load
function fetchJson(path, options) {
  let missing = false;
  return fetch(path, options)
    .then((response) => {
      missing = response.status === 404 || response.status === 410;
      if (missing) throw new Error(`the file wasn't found (${response.status})`);
      if (!response.ok) throw new Error(`the server couldn't send it (${response.status})`);
      return response.json();
    })
    .catch((err) => {
      const hint = location.protocol === 'file:'
        ? '. Files only load when the site is run through a local server, see the README in assets/squimble-quest/maps'
        : '';
      throw Object.assign(new Error(err.message + hint), { hopeless: missing || hint !== '', broken: err instanceof SyntaxError });
    });
}

// fetchJson(), asking again after a moment if it fails, a bit longer each time. gives up after `tries`, or
// straight away if it's hopeless. onRetry() gets called before each wait
async function fetchJsonAgain(path, tries, onRetry) {
  for (let tried = 1; ; tried++) {
    try {
      // the browser might have kept a bad copy, so it checks with the site after the first
      return await fetchJson(path, tried > 1 ? { cache: 'no-cache' } : undefined);
    } catch (err) {
      if (err.hopeless || tried >= tries) throw err;
      onRetry?.();
      await new Promise((done) => setTimeout(done, 300 * 2 ** (tried - 1)));
    }
  }
}

// opens the browser's file picker (the only way a web page is allowed to read your files), then calls
// onPick(File). accept is something like '.json' or 'image/*'. closing it without choosing does nothing
function pickFile(accept, onPick) {
  const picker = document.createElement('input');
  picker.type = 'file';
  picker.accept = accept;
  picker.addEventListener('change', () => {
    if (picker.files[0]) onPick(picker.files[0]);
  });
  picker.click();
}

function downloadTextFile(fileName, text) {
  downloadData(fileName, new Blob([text], { type: 'application/json' }));
}

// downloads a Blob, like a picture chosen in tileeditor.js. it's not called downloadFile() because
// p5 already has a global with that name and would replace it
function downloadData(fileName, data) {
  const url = URL.createObjectURL(data);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  // give the download a second to start before tidying up
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
