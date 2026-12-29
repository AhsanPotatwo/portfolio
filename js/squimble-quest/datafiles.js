// the game's data files. every kind of thing (tiles, sounds, items, enemies...) has its own folder in
// assets/squimble-quest/, with a json file for each one named after it (enemies/grunt.json is the
// grunt) and an index.json listing their names in order:
//   ["grunt", "dummy"]
// a file is just the thing's settings, only the ones that aren't normal (each kind's defaults explain
// them), like enemies/grunt.json:
//   { "width": 28, "height": 50, "speed": 95, "ai": "smart" }
// maps work the same way, but their files have their own format (top of mapfile.js).
//
// to add one to the game: put its file in the folder and its name in that folder's index.json. that's
// all, whether it's a file you wrote, one someone sent you, or one the editor exported. the order in
// index.json is the order they load in and show in the editor's palette (and for tiles, which dual
// grid tile goes on top where two meet). `node js/squimble-quest/tests/data-check.js` lists any file
// that's missing from its index.json, or named there but missing.
//
// the live site gets them all in one file, all.json, which tests/bundle.js makes, and this computer (localhost) the files
// themselves, so what you've just changed is always what you see.
//
// a file that doesn't come gets asked for again, then taken from the other of those two, and with no connection at
// all the loading screen waits for one (getFile()), so the game never starts with everything missing.
//
// the editor's Export buttons download every file of their kinds that's new or changed since the page
// loaded (DataFiles.export()), and say which folder each one goes in and which names to add to
// index.json.
//
// to add a new kind of data: a folder name in DATA_KINDS, then DataFiles.register() in the file that
// owns it (see the bottom of enemies.js for a short one), and DataFiles.load() for it gets called when
// the game starts (loadGame() in sketch.js)

const DATA_FOLDER = 'assets/squimble-quest/';

// each kind's folder in DATA_FOLDER. tests/data-check.js reads this too
const DATA_KINDS = {
  tile:   'tiles/',
  sound:  'sounds/',
  voice:  'voices/',
  music:  'music/',
  item:   'items/',
  object: 'objects/',
  enemy:  'enemies/',
  npc:    'npcs/',
  part:   'parts/',
  particle: 'particles/',
  atmosphere: 'atmospheres/',
  light:  'lights/',
  world:  'worlds/',
  background: 'backgrounds/',
  grade:  'grades/',
  map:    'maps/',
};

// how many times a file's asked for before trying somewhere else, about 2 seconds
const FILE_TRIES = 4;
// how many files are on their way at once. there are over a thousand, and asked for all together chrome refuses
// some of them, which is how the maps' index used to go missing
const FILES_AT_ONCE = 60;

// every file in one, by its path in DATA_FOLDER, or null to get them one by one (tests/bundle.js)
const ALL_DATA = typeof location === 'undefined' || ['localhost', '127.0.0.1', '[::1]', ''].includes(location.hostname) ? null
  : fetchJsonAgain(`${DATA_FOLDER}all.json`, FILE_TRIES).catch(() => null); // utils.js

const DataFiles = {
  // what each kind does with its files, from register()
  kinds: {},
  // the names in each kind's index.json, plus any the editor has exported since, by kind
  listed: {},
  // the text each thing's file would have had when it loaded (or was last exported), by kind and name,
  // so Export can tell what's changed
  saved: {},

  // each kind's files on their way, as { names, results }, and how many files that is (fetch())
  fetched: {},
  files: { asked: 0, done: 0 },
  // how many of those can't be reached at the moment, which the loading screen says (loadGame() in sketch.js)
  stuck: 0,
  // how many are on their way, the ones waiting for a turn (ask()), and the last one that came
  asking: 0,
  queue: [],
  came: null,

  // how a kind's files get used:
  //   define(name, settings)  adds one to the game from its file. it can give back a promise, like a
  //                           tile waiting for its picture, and loading waits for those
  //   loaded()                optional, runs once they've all been defined (making colours, say)
  //   names()                 optional, every one there is now, in order. needed for Export
  //   toData(name)            optional, one's settings to save, only the ones that aren't normal
  register(kind, handlers) {
    this.kinds[kind] = handlers;
  },

  // starts downloading a kind's index.json and every file in it, once. load() does it too, but the game
  // asks for them all while its scripts are still coming in (squimble-quest.html), so they're mostly here by then
  fetch(kind) {
    const folder = DATA_FOLDER + DATA_KINDS[kind];
    const get = (file) => {
      this.files.asked++;
      return this.getFile(DATA_KINDS[kind] + file).finally(() => this.files.done++);
    };
    return this.fetched[kind] ??= get('index.json').then((names) => {
      if (!Array.isArray(names) || names.some((name) => typeof name !== 'string')) {
        throw new Error('it should be a list of names, like ["grunt", "dummy"]');
      }
      return Promise.all(names.map((name) => get(`${name}.json`).catch((err) => {
        console.warn(`Couldn't load "${folder}${name}.json": ${err.message}.`);
        return null;
      }))).then((results) => ({ names, results }));
    });
  },

  // downloads one file once there's room (FILES_AT_ONCE)
  async ask(path) {
    if (this.asking < FILES_AT_ONCE) this.asking++;
    else await new Promise((turn) => this.queue.push(turn));
    try {
      const data = await fetchJsonAgain(DATA_FOLDER + path, FILE_TRIES); // utils.js
      this.came = path;
      return data;
    } finally {
      // the next one takes its place
      if (this.queue.length > 0) this.queue.shift()();
      else this.asking--;
    }
  },

  // one file's data, by its path in DATA_FOLDER, from wherever it can be had. it gives up on one that's missing or
  // broken, or that still won't come when one that did before would (an ad blocker, say). while nothing comes it keeps asking
  async getFile(path) {
    const all = await ALL_DATA;
    if (all?.[path]) return all[path];
    let stuck = false;
    let refused = 0;
    try {
      for (;;) {
        try {
          return await this.ask(path);
        } catch (err) {
          const spare = await this.spareFile(path);
          if (spare) {
            console.warn(`Couldn't load "${DATA_FOLDER}${path}": ${err.message}. Used its copy in all.json, which might be older.`);
            return spare;
          }
          if (err.hopeless || err.broken || (await this.reachable() && ++refused > 1)) throw err;
          if (!stuck) this.stuck++;
          stuck = true;
        }
      }
    } finally {
      if (stuck) this.stuck--;
    }
  },

  // whether the site can be reached right now: one that's come already is asked for again
  reachable() {
    return this.came ? fetchJson(DATA_FOLDER + this.came, { cache: 'no-store' }).then(() => true, () => false) : false;
  },

  // a file's copy in all.json, or null. it's only downloaded once something needs it, and again if that failed
  async spareFile(path) {
    this.spare ??= fetchJson(`${DATA_FOLDER}all.json`).catch(() => (this.spare = null));
    return (await this.spare)?.[path] ?? null;
  },

  // loads every file listed in a kind's index.json, all at once, and defines them in the index's order.
  // gives back a promise that finishes when it's done. problems (a missing file, a bad index) are just
  // console warnings and never stop the game, like they always have been
  load(kind) {
    const folder = DATA_FOLDER + DATA_KINDS[kind];
    const { define, loaded, toData } = this.kinds[kind];
    this.listed[kind] = new Set();
    this.saved[kind] = {};
    return this.fetch(kind)
      .then(({ names, results }) => Promise.all(results.map((settings, i) => {
        const name = names[i];
        this.listed[kind].add(name);
        if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
          if (settings) console.warn(`"${folder}${name}.json" should be { } with settings in, so it's been left out.`);
          return null;
        }
        // one that can't be used doesn't take the rest with it
        try {
          const done = define(name, settings);
          if (toData) this.saved[kind][name] = this.text(toData(name));
          return done;
        } catch (err) {
          console.warn(`Couldn't use "${folder}${name}.json", so it's been left out: ${err.message}.`);
          return null;
        }
      })))
      .catch((err) => console.warn(`Couldn't load "${folder}index.json": ${err.message}.`))
      .then(() => loaded?.());
  },

  // a file's text: 2 space indents, so each setting is on its own line
  text(data) {
    return `${JSON.stringify(data, null, 2)}\n`;
  },

  // downloads every file of these kinds that's new or changed since it loaded or was last exported,
  // plus `extras` ([{ name, data, folder }], like a new tile picture, data being a Blob and folder a
  // path inside DATA_FOLDER), then says where they all go. the browser might ask whether the page can
  // download several files the first time
  export(kinds, extras = []) {
    // folder => { files, add (names for its index.json), remove (files it doesn't need any more) }
    const folders = {};
    const folderFor = (folder) => (folders[folder] ??= { files: [], add: [], remove: [] });
    for (const kind of kinds) {
      const { names, toData } = this.kinds[kind];
      const folder = folderFor(DATA_KINDS[kind]);
      const saved = this.saved[kind] ??= {};
      const listed = this.listed[kind] ??= new Set();
      const now = names();
      for (const name of now) {
        const text = this.text(toData(name));
        if (text === saved[name]) continue;
        downloadTextFile(`${name}.json`, text); // utils.js
        saved[name] = text;
        folder.files.push(`${name}.json`);
        if (!listed.has(name)) folder.add.push(name);
        listed.add(name);
      }
      // ones that have gone (a sound that's turned into a voice moves folder)
      for (const name of Object.keys(saved)) {
        if (now.includes(name)) continue;
        delete saved[name];
        listed.delete(name);
        folder.remove.push(name);
      }
    }
    for (const extra of extras) {
      downloadData(extra.name, extra.data); // utils.js
      folderFor(extra.folder).files.push(extra.name);
    }
    this.tellWhere(folders);
  },

  // the message after an export, saying what to do with the files. `folders` is { folder: { files,
  // add, remove } }, where add and remove are names for that folder's index.json. map exports use it
  // too (exportMap() in mapfile.js). the screen gets the steps if they fit, the console always gets
  // them all
  tellWhere(folders) {
    const steps = [];
    for (const [folder, { files, add = [], remove = [] }] of Object.entries(folders)) {
      const quoted = (names) => names.map((name) => `"${name}"`).join(', ');
      const json = (names) => names.map((name) => `${name}.json`).join(', ');
      if (files.length > 0) steps.push(`put ${files.join(', ')} in ${folder}`);
      if (add.length > 0) steps.push(`add ${quoted(add)} to ${folder}index.json`);
      if (remove.length > 0) steps.push(`delete ${folder}${json(remove)} and take ${quoted(remove)} out of ${folder}index.json`);
    }
    if (steps.length === 0) {
      showMessage("Nothing's changed since it loaded or was last exported"); // hud.js
      return;
    }
    console.info(`Exported! In ${DATA_FOLDER}:\n  - ${steps.join('\n  - ')}`);
    const all = steps.join(", then ");
    const short = `Exported! ${all[0].toUpperCase()}${all.slice(1)}`;
    // showMessage() cuts off anything too long for the screen, so a long one points at the console
    // instead (90 letters is about what fits)
    showMessage(short.length <= 90 ? short : 'Exported! The console (F12) says where each file goes');
  },
};
