// the day planner: an npc's day (routines.js) made on the map itself, from "Plan their day" in its box in the map editor
// (Editor.editNpc()). each stop in it is a numbered pin where it happens, joined up by the way they'll really walk, and
// the whole day's along the bottom:
//   click the map       somewhere new to go, at the time the yellow line's at. it lands on whatever's there to be used:
//                       a door, a bench, behind a stall, in front of one
//   drag a pin          moves it (with Shift, without landing on anything)
//   right click a pin   what they do there, say and carry, or take it out (editStop())
//   drag the way there  bends it round by there. right click a bend to take it out
//   click someone else  plans theirs instead
//   drag along the day  a stop to change when they set off, or the hours to see where everyone is at one, in its light
//   Space               lets it run, as fast as the button says
// it's all kept in the spawn as you go, so undo works and Save keeps it. while it's open the clock's its own, and
// it's put back after

const DAY_PLANNER = {
  // the strip along the bottom: how tall, how far in from the sides, and the hour it starts at, so a night's in one piece
  height: 106,
  pad: 12,
  starts: 4,
  // minutes times go by, and the shortest a stop can be, hours
  snap: 5,
  least: 1 / 12,
  // how many times faster than the game it can run
  speeds: [1, 8, 30],
  // screen px that still count as on a pin, a bend or the way between, and world px from a door or a bench that lands on it
  reach: 11,
  lands: 22,
};

// what kind of thing each doing is, for its colour. anything else is work
const DAY_KINDS = {
  indoors: { colour: '#6477ab', does: ['inside'] },
  asleep: { colour: '#3b4875', does: ['sleep'] },
  about: { colour: '#5d9a5a', does: ['stroll', 'trail', 'patrol', 'wait'] },
  resting: { colour: '#b8893f', does: ['sit', 'bench', 'eat', 'drink', 'read', 'doze', 'knit', 'warm', 'listen', 'idle', 'stretch', 'watch', 'browse', 'look', 'smell', 'snack', 'tell'] },
  fun: { colour: '#b95f8f', does: ['tag', 'cheer', 'catch', 'dance', 'clap', 'sing', 'chat', 'juggle', 'paint', 'feed', 'drums', 'xylophone', 'vibraphone', 'sax', 'organ', 'cello'] },
  working: { colour: '#b5654a', does: [] },
};
const dayColour = (does) => (Object.values(DAY_KINDS).find((kind) => kind.does.includes(does)) ?? DAY_KINDS.working).colour;

// names for the ones that don't say it well enough themselves
const DAY_NAMES = { stroll: 'Wander', inside: 'Indoors', sleep: 'In bed', vend: 'Keep the stall', browse: 'Have a look', idle: 'Stand about', bench: 'Sit on a bench', sit: 'Sit', haul: 'Haul up water', mend: 'Mend something', lamps: 'Light the lamps', post: 'Deliver the post', look: 'Look at something', tell: 'Tell it something', cheer: 'Cheer on a game', search: 'Look for something', direct: 'Direct the traffic', wait: 'Wait for someone', smell: 'Smell the flowers', snack: 'Eat stood up', patch: 'Mend a kite', watch: 'Sway to the music', feed: 'Feed the ducks', warm: 'Warm their paws', tag: 'Play tag', catch: 'Play catch', trail: 'Tag along', patrol: 'Do the rounds', wash: 'Do the washing', stir: 'Stir the pot', hoe: 'Dig', pick: 'Pick flowers' };
// what it's worth saying about some of them, under the picker
const DAY_NOTES = { vend: 'Stands behind a stall. It shuts while nobody is', post: 'A letter through every door this near. 0 is just this one', lamps: 'Lights every lamp this near. 0 is just this one', listen: 'Sat down, with a paw up now and then', cheer: 'In time with Play catch close by', tell: 'Bees, ducks, a tree. Anything that won\'t interrupt' };
const doingName = (does) => DAY_NAMES[does] ?? does[0].toUpperCase() + does.slice(1);

// "7:30", "7.30", "19" or "7:30pm" as an hour, or null if it isn't a time
function readHour(words) {
  const found = /^\s*(\d{1,2})(?:[:.](\d{1,2}))?\s*(am|pm)?\s*$/i.exec(words);
  if (!found) return null;
  const [, hours, minutes = '0', half] = found;
  if (Number(minutes) > 59) return null;
  const hour = half ? (Number(hours) % 12) + (half.toLowerCase() === 'pm' ? 12 : 0) : Number(hours);
  return hour > 24 ? null : (hour + Number(minutes) / 60) % 24;
}

// an hour to the nearest few minutes
const snapHour = (hour) => {
  const steps = 60 / DAY_PLANNER.snap;
  return Math.round(((Math.round(hour * steps) / steps + 24) % 24) * 1000) / 1000;
};

// lines as they're typed in a TextArea (textfield.js): one a row, with " / " between ones said straight after each other
const linesToRows = (lines) => (lines ?? []).map((line) => [].concat(line).join(' / '));
const rowsToLines = (rows) => rows.map((row) => {
  const said = row.split(/\s+\/\s+/).filter(Boolean);
  return said.length > 1 ? said : said[0];
});
// chats the same way, with who it's with first, and what this one has to be doing in brackets: "Clover (chat): Have you
// heard? / No." with can be a name or a kind of npc
const chatsToRows = (chats) => (chats ?? []).map((chat) => `${chat.with}${chat.when ? ` (${chat.when})` : ''}: ${chat.lines.join(' / ')}`);
const rowsToChats = (rows) => rows.flatMap((row) => {
  const found = /^([^:(]+?)\s*(?:\((\w+)\))?\s*:\s*(.+)$/.exec(row);
  return found ? [{ with: found[1], ...(found[2] ? { when: found[2] } : {}), lines: found[3].split(/\s+\/\s+/).filter(Boolean) }] : [];
});

const DayPlanner = {
  active: false,
  // whose day it is, the stop that's picked, and whether they had no day before
  spawn: null,
  stop: null,
  fresh: false,
  // the time it's showing, whether it's running, how fast, and whether the view's going along with them
  hour: 0,
  playing: false,
  speed: 1,
  following: false,
  // what's being dragged: { kind: 'pin' | 'bend' | 'time' | 'hour', ... }
  drag: null,
  // the game's own clock, for after, and a copied day
  was: null,
  copied: null,
  // the way to each stop, worked out once for where it's from, by and to
  ways: new Map(),

  // is it showing the map at its own time? (Routines.lit())
  showing() {
    return this.active;
  },

  open(spawn) {
    this.hour = snapHour(Lighting.hourOn(worldMap));
    this.was = { time: Lighting.time, devHour: Lighting.devHour };
    Object.assign(this, { active: true, playing: false, speed: DAY_PLANNER.speeds[1], drag: null, ways: new Map() });
    Editor.menuBar.close();
    Editor.search.blur();
    EditTools.drag = null;
    // whatever's been painted since it last looked is in the way now, or isn't
    Townsfolk.forget();
    UI.showGroup('editor', false);
    const top = GAME_H - DAY_PLANNER.height;
    const add = (element) => UI.add(Object.assign(element, { group: 'day-planner' }));
    this.strip = add(new DayStrip({ x: 0, y: top, w: GAME_W, h: DAY_PLANNER.height }));
    let right = GAME_W - DAY_PLANNER.pad;
    const button = (label, w, onClick, style = 'editor') => {
      right -= w;
      const made = add(new Button({ x: right, y: top + 8, w, h: 22, label, style, onClick }));
      right -= 5;
      return made;
    };
    button('Done', 56, () => this.close(), 'editorPrimary');
    right -= 8;
    button('Paste day', 72, () => this.paste());
    button('Copy day', 72, () => this.copy());
    right -= 8;
    this.removeButton = button('Remove', 64, () => this.remove());
    this.editButton = button('Change stop', 86, () => this.editStop(this.stop));
    right -= 8;
    this.speedButton = button('', 40, () => { this.speed = DAY_PLANNER.speeds[(DAY_PLANNER.speeds.indexOf(this.speed) + 1) % DAY_PLANNER.speeds.length]; });
    this.playButton = button('', 58, () => this.play());
    right -= 8;
    button('>', 24, () => this.step(1));
    button('<', 24, () => this.step(-1));
    this.plan(spawn);
    this.setHour(this.hour);
  },

  // on to spawn's day
  plan(spawn) {
    this.tidyUp();
    this.spawn = spawn;
    this.fresh = !spawn.day;
    // somewhere to start from: what they do anyway, where they are
    const { does, faces } = NPC_TYPES[spawn.type];
    spawn.day ??= [{ at: 7, does: isDoing(does) ? does : 'idle', ...(faces ? { faces } : {}) }];
    this.stop = spawn.day[stopAt(spawn.day, this.hour)];
    this.following = false;
    const c = this.who();
    if (c) c.day = spawn.day;
  },

  // a day that was only looked at isn't kept
  tidyUp() {
    if (this.spawn && this.fresh && this.spawn.day?.length === 1 && this.spawn.day[0].x === undefined && !this.changed) delete this.spawn.day;
    this.changed = false;
  },

  close() {
    this.tidyUp();
    Object.assign(this, { active: false, spawn: null, stop: null, drag: null, playing: false });
    Object.assign(Lighting, this.was);
    UI.removeGroup('day-planner');
    if (!Editor.active) return;
    spawnCharacters();
    UI.showGroup('editor', true);
    Editor.showTab(Editor.tab);
    EditHistory.check(worldMap);
  },

  // the one on the map whose day it is, and what they're called
  who() {
    return worldMap.npcs[worldMap.npcSpawns.indexOf(this.spawn)];
  },
  nameOf: (spawn) => spawn.name ?? NPC_TYPES[spawn.type].label,

  step(by) {
    const all = worldMap.npcSpawns;
    this.plan(all[(all.indexOf(this.spawn) + by + all.length) % all.length]);
    this.refresh();
    this.lookAt(this.who());
  },

  lookAt(place) {
    if (place) Object.assign(Editor.view, { x: place.x, y: place.y });
  },

  // ---------- the time it's showing ----------

  setHour(hour) {
    this.hour = hour;
    this.setClock();
    this.placeEveryone();
  },

  // on a world whose clock goes round, that's moved, so people can be part way somewhere. any other's held
  setClock() {
    const world = worldOf(worldMap);
    if (world.dayLength > 0) Object.assign(Lighting, { devHour: null, time: ((dayPart(this.hour).through - dayPart(world.time).through + 1) % 1) * world.dayLength * 60 });
    else Lighting.devHour = this.hour;
  },

  // where they'd all be by now
  placeEveryone() {
    for (const spot of Townsfolk.spots) spot.by = null;
    for (const c of worldMap.npcs) {
      Object.assign(c, { folk: null, indoors: false, x: c.home.x, y: c.home.y - c.h / 2 });
    }
    worldMap.folkHour = undefined;
    Routines.map = null;
    this.run(0.001);
  },

  // a moment of the game, for just them
  run(dt) {
    Townsfolk.update(dt, worldMap);
    const world = { map: worldMap, players: [], npcs, enemies: [] };
    for (const c of npcs) c.update(dt, world);
  },

  play() {
    this.playing = !this.playing;
    this.following = this.playing;
  },

  // after something in the day's changed
  refresh() {
    this.spawn.day.sort((a, b) => a.at - b.at);
    this.changed = true;
    this.placeEveryone();
  },

  // ---------- every frame ----------

  update(map, camera, aim, dt) {
    Editor.uiAlpha = 1;
    const { day } = this.spawn;
    Object.assign(this.playButton, { label: this.playing ? 'Pause' : 'Play' });
    this.speedButton.label = `x${this.speed}`;
    this.editButton.enabled = Boolean(this.stop);
    this.removeButton.enabled = Boolean(this.stop) && day.length > 1;

    if (Input.wasPressed('escape')) return this.close();
    if (Input.wasPressed('editorPlayHere')) this.play();
    if (Input.wasPressed('editorDelete')) this.remove();
    if (Input.wasPressed('editorCopy')) this.copy();
    if (Input.wasPressed('editorPaste')) this.paste();
    if (Input.wasPressed('editorUndo')) return this.undo(Input.wasPressedWithShift('editorUndo') ? 'redo' : 'undo');
    if (Input.wasPressed('editorRedo')) return this.undo('redo');

    // getting about the map
    const dir = Input.direction();
    const bounds = map.bounds();
    if (dir.x || dir.y) this.following = false;
    const speed = EDITOR_PAN_SPEED / camera.zoom;
    Editor.view.x = constrain(Editor.view.x + dir.x * speed * dt, bounds.left, bounds.right);
    Editor.view.y = constrain(Editor.view.y + dir.y * speed * dt, bounds.top, bounds.bottom);
    if (Input.wheel !== 0 && !UI.hovered) camera.zoomTo(camera.targetZoom * (Input.wheel > 0 ? 0.85 : 1.18));

    if (this.playing) {
      // in the game's own steps, so they walk like they do in it
      const steps = Math.ceil(this.speed * Math.max(1, dt * 60));
      for (let i = 0; i < steps; i++) {
        const each = (dt * this.speed) / steps;
        if (worldOf(map).dayLength > 0) Lighting.time += each;
        this.run(each);
      }
      this.hour = Lighting.hourOn(map);
      this.stop = day[stopAt(day, this.hour)];
      if (this.following) this.lookAt(this.who());
    } else this.setClock();

    this.dragging(map, camera, aim);
    if (!this.active || FormBox.active || !aim) return;
    if (!this.drag && Input.mouse.inside) {
      if (Input.mousePressed('left')) this.press(camera, aim);
      else if (Input.mousePressed('right')) this.pressRight(camera, aim);
    }
    if (Input.buttonsHeld.size === 0 && !FormBox.active) EditHistory.update(map, dt, Input.buttonsReleased.size > 0 || Editor.boxWasOpen);
    if (!FormBox.active) Editor.boxWasOpen = false;
  },

  // undoing puts the map's spawns back as new ones, so theirs has to be found again
  undo(way) {
    const { id } = this.spawn;
    const at = worldMap.npcSpawns.indexOf(this.spawn);
    if (!EditHistory[way](worldMap)) return showMessage(`Nothing to ${way}`);
    const spawn = worldMap.npcSpawns.find((s) => s.id === id && id !== undefined) ?? worldMap.npcSpawns[at];
    this.spawn = null;
    if (!spawn) return this.close();
    spawnCharacters();
    this.plan(spawn);
    this.setHour(this.hour);
  },

  // ---------- on the map ----------

  // where a stop is, or null if it goes with someone
  placeOf(stop) {
    const c = this.who();
    return stop.does === 'trail' || !c ? null : Routines.placeOf(c, stop);
  },

  // every pin as { stop, n (its number), x, y (its place), side (how many are there already, to stand beside them) }
  pins() {
    const pins = [];
    this.spawn.day.forEach((stop, i) => {
      const at = this.placeOf(stop);
      if (at) pins.push({ stop, n: i + 1, ...at, side: pins.filter((pin) => Math.hypot(pin.x - at.x, pin.y - at.y) < 10).length });
    });
    return pins;
  },

  // a pin's middle in world px, at a zoom
  headOf: (pin, zoom) => ({ x: pin.x + (pin.side * 20) / zoom, y: pin.y - 24 / zoom }),

  // the way to a stop from the one before, a stretch between each bend: [{ from, to, points, lost }]. lost is no way there
  wayOf(stop) {
    const { day } = this.spawn;
    const to = this.placeOf(stop);
    const from = this.placeOf(day.at(day.indexOf(stop) - 1));
    if (!to || !from || day.length < 2) return [];
    const bends = (stop.via ?? []).map(([x, y]) => ({ x, y }));
    // a round starts and ends where they stand
    const points = stop.does === 'patrol' ? [to, ...bends, to] : [from, ...bends, to];
    const before = stop.does === 'patrol' ? [this.stretch(from, to)] : [];
    const way = [...before, ...points.slice(1).map((point, i) => this.stretch(points[i], point, i))];
    // someone wandering isn't stood on their pin, so it can be in the middle of a fountain
    return roamsAt(stop) || roamsAt(day.at(day.indexOf(stop) - 1)) ? way.map((part) => ({ ...part, lost: false })) : way;
  },

  stretch(from, to, bend = null) {
    const key = [from.x, from.y, to.x, to.y].map(Math.round).join();
    if (!this.ways.has(key)) {
      const near = Math.hypot(from.x - to.x, from.y - to.y) < ROUTINE.near;
      const route = near ? [] : Townsfolk.route(worldMap, from.x, from.y, to.x, to.y);
      this.ways.set(key, { points: [from, ...(route ?? [to])], lost: !route });
    }
    return { from, to, bend, ...this.ways.get(key) };
  },

  // what's under a point on the map: { kind, ... }, the picked stop's things first
  under(camera, { x, y }) {
    const reach = DAY_PLANNER.reach / camera.zoom;
    const near = (p, r = reach) => Math.hypot(p.x - x, p.y - y) < r;
    const pins = this.pins().sort((a, b) => (b.stop === this.stop) - (a.stop === this.stop));
    const pin = pins.find((p) => near(this.headOf(p, camera.zoom)) || near(p, reach * 0.7));
    if (pin) return { kind: 'pin', stop: pin.stop };
    if (!this.stop) return null;
    const bend = (this.stop.via ?? []).findIndex(([bx, by]) => near({ x: bx, y: by }));
    if (bend >= 0) return { kind: 'bend', stop: this.stop, i: bend };
    for (const part of this.wayOf(this.stop)) {
      if (part.bend === null) continue;
      for (let i = 1; i < part.points.length; i++) {
        const [a, b] = [part.points[i - 1], part.points[i]];
        const long = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
        const t = constrain(((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / long, 0, 1);
        if (near({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) }, reach * 0.7)) return { kind: 'way', stop: this.stop, i: part.bend };
      }
    }
    return null;
  },

  // somebody else stood at a point on the map
  personAt({ x, y }) {
    return npcs.find((c) => c !== this.who() && Math.abs(c.x - x) < c.w / 2 && Math.abs(c.y - y) < c.h / 2);
  },

  // where a click at a point means: the door, seat or spot by it, or just there. free (Shift) is just there
  landing({ x, y }, free = Input.shift) {
    const just = { x: Math.round(x), y: Math.round(y) };
    if (free) return just;
    const off = (p) => Math.hypot(p.x - x, p.y - y);
    const near = [...Routines.doors.map((door) => ({ ...door, door: true })), ...Townsfolk.spots].filter((p) => off(p) < DAY_PLANNER.lands).sort((a, b) => off(a) - off(b))[0];
    return near ? { x: Math.round(near.x), y: Math.round(near.y), on: near } : just;
  },

  press(camera, aim) {
    this.playing = false;
    const found = this.under(camera, aim);
    if (found) {
      this.pick(found.stop, false);
      this.drag = { ...found, from: { ...aim }, moved: false };
      return;
    }
    const other = this.personAt(aim);
    if (other) {
      this.plan(worldMap.npcSpawns[worldMap.npcs.indexOf(other)]);
      this.refresh();
      this.changed = false;
      return;
    }
    this.add(aim);
  },

  pressRight(camera, aim) {
    const found = this.under(camera, aim);
    if (found?.kind === 'pin') {
      this.pick(found.stop, false);
      this.editStop(found.stop);
    } else if (found?.kind === 'bend') {
      found.stop.via.splice(found.i, 1);
      if (!found.stop.via.length) delete found.stop.via;
      this.refresh();
    }
  },

  // whatever's being dragged follows the mouse
  dragging(map, camera, aim) {
    const { drag } = this;
    if (!drag) return;
    const held = Input.buttonsHeld.has('left');
    if (drag.kind === 'hour') {
      const hour = snapHour(this.strip.hourAt(Input.mouse.x));
      if (hour !== this.hour) {
        this.setHour(hour);
        this.stop = this.spawn.day[stopAt(this.spawn.day, hour)];
      }
    } else if (drag.kind === 'time') {
      const at = this.fit(drag.stop, this.strip.hourAt(Input.mouse.x) - drag.off);
      if (at !== drag.stop.at && (drag.moved || Math.abs(Input.mouse.x - drag.x) > 3)) Object.assign(drag, { moved: true }, void (drag.stop.at = at));
    } else if (aim) {
      drag.moved ||= Math.hypot(aim.x - drag.from.x, aim.y - drag.from.y) * camera.zoom > 4;
      // pulling on the way there makes a bend in it
      if (drag.moved && drag.kind === 'way') {
        drag.kind = 'bend';
        drag.stop.via = [...(drag.stop.via ?? [])];
        drag.stop.via.splice(drag.i, 0, [0, 0]);
      }
      if (drag.moved && drag.kind === 'pin') {
        const { x, y } = this.landing(aim, drag.stop.does === 'stroll' || undefined);
        Object.assign(drag.stop, { x, y });
      } else if (drag.moved) drag.stop.via[drag.i] = [Math.round(aim.x), Math.round(aim.y)];
    }
    if (held) return;
    this.drag = null;
    // a click on it is somewhere new to go, like anywhere else
    if (drag.kind === 'way') this.add(drag.from);
    else if (drag.moved) this.refresh();
    if (drag.kind === 'time') this.setHour(this.middleOf(drag.stop));
  },

  // an hour a stop could start at, kept between the ones either side of it
  fit(stop, hour) {
    const { day } = this.spawn;
    if (day.length < 2) return snapHour(hour);
    const i = day.indexOf(stop);
    const [before, after] = [day.at(i - 1), day[(i + 1) % day.length]];
    const room = (after.at - before.at + 24) % 24 || 24;
    // the nearer end, if it's outside them
    const into = (hour - before.at + 48) % 24;
    const { least } = DAY_PLANNER;
    return snapHour(before.at + (into > (room + 24) / 2 ? least : constrain(into, least, Math.max(least, room - least))));
  },

  // how long a stop lasts, and a time they'd have got to it by
  lasts(stop) {
    const { day } = this.spawn;
    return (day[(day.indexOf(stop) + 1) % day.length].at - stop.at + 24) % 24 || 24;
  },
  middleOf(stop) {
    return snapHour(stop.at + Math.min(1, this.lasts(stop) / 2));
  },

  // ---------- its stops ----------

  // picks a stop, and with go shows the map there and then
  pick(stop, go = true) {
    this.stop = stop;
    if (!go) return;
    this.setHour(this.middleOf(stop));
    this.lookAt(this.placeOf(stop) ?? this.who());
  },

  // somewhere new to go, from the time it's showing
  add(aim) {
    const { day } = this.spawn;
    let at = snapHour(this.hour);
    while (day.some((stop) => Math.abs(stop.at - at) < 0.01)) at = snapHour(at + 0.5);
    const { x, y, on } = this.landing(aim);
    const does = !on ? 'idle' : on.door ? 'inside' : on.does;
    const stop = { at, does, x, y };
    const before = { stop: this.stop, changed: this.changed };
    day.push(stop);
    this.stop = stop;
    this.refresh();
    this.editStop(stop, () => {
      day.splice(day.indexOf(stop), 1);
      this.stop = before.stop;
      this.refresh();
      this.changed = before.changed;
    });
  },

  remove() {
    const { day } = this.spawn;
    if (!this.stop || day.length < 2) return;
    const i = day.indexOf(this.stop);
    day.splice(i, 1);
    this.stop = day[Math.max(0, i - 1)];
    this.refresh();
  },

  copy() {
    this.copied = JSON.stringify(this.spawn.day);
    showMessage(`Copied ${this.nameOf(this.spawn)}'s day`);
  },

  paste() {
    if (!this.copied) return showMessage('Copy a day first');
    this.spawn.day.splice(0, Infinity, ...JSON.parse(this.copied));
    this.stop = this.spawn.day[stopAt(this.spawn.day, this.hour)];
    this.refresh();
    showMessage(`${this.nameOf(this.spawn)} has that day too now. Move any stops they'd both be stood on`);
  },

  // what's wrong with a stop, or ''
  problem(stop) {
    const wrong = Routines.problem(stop, this.placeOf(stop) ?? { x: 0, y: 0 }, Routines.doors, Townsfolk.spots);
    if (wrong) return wrong;
    return this.wayOf(stop).some((part) => part.lost) ? 'No way there' : '';
  },

  // the box for a stop. onCancel is for one that's only just been put down
  editStop(stop, onCancel) {
    if (!stop) return;
    const w = 330;
    const does = new Picker({ w, choices: [...Object.keys(ROUTINE_DOINGS), ...Object.keys(FOLK_DOINGS).filter((name) => name !== 'wave').sort()], value: stop.does, label: doingName });
    const at = new TextField({ w: 80, value: formatHour(stop.at + 0.001), maxLength: 7, allowed: /^[0-9:.apmAPM ]$/ });
    const spot = stop.x !== undefined && Townsfolk.spotAt(stop.x, stop.y);
    const faces = new Picker({ w, choices: ['', 'down', 'up', 'left', 'right'], value: stop.faces ?? '', label: (way) => (way ? { down: 'Down, at you', up: 'Up, away from you', left: 'Left', right: 'Right' }[way] : `Whichever suits it (${spot?.faces ?? 'down'})`) });
    const carries = new Picker({ w, choices: ['', ...Object.keys(FOLK_TOOLS).sort()], value: stop.carries ?? '', label: (name) => name || 'Nothing' });
    const others = [...new Set(worldMap.npcs.filter((c) => c !== this.who()).map((c) => c.label))].sort();
    const who = new Picker({ w, choices: ['', ...others, ...(stop.who && !others.includes(stop.who) ? [stop.who] : [])], value: stop.who ?? '', label: (name) => name || 'Nobody yet' });
    // a round's can be nothing, for only the place it's at, so it's kept whatever it is
    const roams = new Slider({ w, min: 0, max: 80, step: 1, value: stop.roams ?? (stop.does in ROUNDS ? 0 : FOLK.roams) });
    const roaming = () => ROAMING.has(does.value) || (does.value in ROUNDS && roams.value > 0);
    const area = (lines, empty) => new TextArea({ w: 340, value: linesToRows(lines), empty });
    const [says, mutters, going] = [area(stop.says, 'Their usual'), area(stop.mutters, 'Their usual'), area(stop.going, 'Their usual')];
    const about = () => ROUTINE_DOINGS[does.value] ?? DAY_NOTES[does.value] ?? '';
    FormBox.open({
      title: `${this.nameOf(this.spawn)}: stop ${this.spawn.day.indexOf(stop) + 1}`,
      memory: 'day-stop',
      width: 460,
      confirmLabel: 'Save',
      cancelLabel: onCancel ? 'Never mind' : 'Cancel',
      tabs: [
        { label: 'What they do', rows: [
          { label: 'From', field: at, after: 'when they set off, like 7:30 or 19:15' },
          { label: 'They', field: does, tip: 'What they do once they get there, till the next stop' },
          { label: '', field: new FormNote({ w: 420, words: about }), wide: true, shown: () => Boolean(about()) },
          { label: 'Facing', field: faces, shown: () => !INDOORS.has(does.value) && !roaming() && !['tag', 'patrol'].includes(does.value) },
          { label: 'Follows', field: who, shown: () => does.value === 'trail', tip: 'Who they tag along behind, indoors and all' },
          { label: 'Goes', field: roams, shown: () => does.value === 'stroll' || does.value in ROUNDS, tip: 'How many tiles from the pin they go' },
          { label: 'Carries', field: carries, tip: 'Something in their paws on the way there. With nothing picked they bring what the job needs, like a broom' },
        ] },
        { label: 'What they say', rows: [
          { label: 'Talked to', field: says, tall: 3, tip: 'What they say if you talk to them here. A line for each time you press on' },
          { label: 'Mutters', field: mutters, tall: 3, tip: 'What floats over them while they are at it. " / " goes straight on to the next' },
          { label: 'On the way', field: going, tall: 3, tip: 'If you stop them on their way here' },
        ] },
      ],
      hint: 'One line each. Leave a box empty for what they usually say',
      canConfirm: () => readHour(at.value) !== null,
      onCancel,
      onConfirm: () => {
        const put = (key, value) => setOrDelete(stop, key, Array.isArray(value) && !value.length ? undefined : value);
        const when = snapHour(readHour(at.value));
        // two can't start at once
        if (!this.spawn.day.some((other) => other !== stop && Math.abs(other.at - when) < 0.01)) stop.at = when;
        else if (when !== stop.at) showMessage('They already have a stop then');
        stop.does = does.value;
        put('faces', faces.value);
        put('carries', carries.value);
        put('who', does.value === 'trail' ? who.value : '');
        put('roams', does.value === 'stroll' ? (roams.value !== FOLK.roams ? Math.max(2, roams.value) : undefined) : does.value in ROUNDS && roams.value > 0 ? roams.value : undefined);
        put('says', says.value);
        put('mutters', rowsToLines(mutters.value));
        put('going', going.value);
        this.refresh();
      },
    });
  },

  // ---------- drawing ----------

  // over the map (Editor.drawCursor()), in world px. px is one screen px
  drawOnMap(px) {
    const { day } = this.spawn;
    const others = day.filter((stop) => stop !== this.stop);
    for (const stop of [...others, ...(this.stop ? [this.stop] : [])]) this.drawWay(stop, stop === this.stop, px);
    const me = this.who();
    // where they are now
    if (me && !me.indoors) {
      noFill();
      stroke(EDITOR_COLOURS.picked);
      strokeWeight(2 * px);
      ellipse(me.x, me.y + me.h / 2, 34, 14);
    }
    const pins = this.pins();
    for (const pin of pins.filter((p) => p.stop !== this.stop)) this.drawPin(pin, false, px);
    for (const pin of pins.filter((p) => p.stop === this.stop)) this.drawPin(pin, true, px);
  },

  drawWay(stop, picked, px) {
    const ctx = drawingContext;
    const at = this.placeOf(stop);
    push();
    ctx.globalAlpha *= picked ? 1 : 0.4;
    noFill();
    // how far they go from it
    if ((stop.does === 'stroll' || isRound(stop)) && picked) {
      stroke(dayColour(stop.does));
      strokeWeight(1.5 * px);
      ctx.setLineDash([6 * px, 6 * px]);
      ellipse(at.x, at.y, (stop.roams ?? FOLK.roams) * TILE * 2);
      ctx.setLineDash([]);
    }
    for (const { points, lost } of this.wayOf(stop)) {
      noFill();
      for (const [colour, wide] of [['rgba(20, 23, 28, 0.55)', 5], [lost ? EDITOR_COLOURS.erase : dayColour(stop.does), 2.5]]) {
        stroke(colour);
        strokeWeight(wide * px);
        if (lost) ctx.setLineDash([5 * px, 5 * px]);
        beginShape();
        for (const p of points) vertex(p.x, p.y);
        endShape();
        ctx.setLineDash([]);
      }
      if (picked) this.drawArrows(points, px);
    }
    if (picked) {
      for (const [x, y] of stop.via ?? []) {
        fill(EDITOR_COLOURS.text);
        stroke(EDITOR_COLOURS.well);
        strokeWeight(1.5 * px);
        rect(x - 4 * px, y - 4 * px, 8 * px, 8 * px);
      }
    }
    pop();
  },

  // which way they're going, every so often
  drawArrows(points, px) {
    fill(EDITOR_COLOURS.text);
    noStroke();
    let next = 40 * px;
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      const long = Math.hypot(b.x - a.x, b.y - a.y);
      while (next < long) {
        push();
        translate(lerp(a.x, b.x, next / long), lerp(a.y, b.y, next / long));
        rotate(Math.atan2(b.y - a.y, b.x - a.x));
        triangle(-3 * px, -4 * px, -3 * px, 4 * px, 4 * px, 0);
        pop();
        next += 90 * px;
      }
      next -= long;
    }
  },

  drawPin(pin, picked, px) {
    const { x, y } = this.headOf(pin, 1 / px);
    const problem = this.problem(pin.stop);
    stroke(EDITOR_COLOURS.well);
    strokeWeight(3 * px);
    line(pin.x, pin.y, x, y);
    fill(dayColour(pin.stop.does));
    stroke(problem ? EDITOR_COLOURS.erase : picked ? EDITOR_COLOURS.picked : EDITOR_COLOURS.well);
    strokeWeight((picked || problem ? 2.5 : 1.5) * px);
    circle(x, y, 20 * px);
    noStroke();
    fill('#ffffff');
    setText(11 * px, BOLD);
    text(pin.n, x, y + 0.5 * px);
    if (!picked && !problem) return;
    // what it is, beside it
    const words = `${formatHour(pin.stop.at + 0.001)}  ${doingName(pin.stop.does)}${problem ? `. ${problem}` : ''}`;
    setText(11 * px, BOLD, LEFT, CENTER);
    const w = textWidth(words) + 12 * px;
    const beside = pin.side ? 14 : 14 + 20 * (this.pins().filter((p) => Math.hypot(p.x - pin.x, p.y - pin.y) < 10).length - 1);
    fill(problem ? '#7c2a30' : EDITOR_COLOURS.header);
    rect(x + beside * px, y - 9 * px, w, 18 * px, 3 * px);
    fill(EDITOR_COLOURS.text);
    text(words, x + (beside + 6) * px, y + 0.5 * px);
  },
};

// the whole day along the bottom of the screen: whose it is, each stop from when they set off for it, and the hours, with
// how light it is under them
class DayStrip extends UIElement {
  // how wide an hour is, and between an hour and its px across
  get hourWidth() {
    return (this.w - DAY_PLANNER.pad * 2) / 24;
  }

  xOf(hour) {
    return this.x + DAY_PLANNER.pad + ((hour - DAY_PLANNER.starts + 24) % 24) * this.hourWidth;
  }

  hourAt(x) {
    return (constrain((x - this.x - DAY_PLANNER.pad) / this.hourWidth, 0, 23.99) + DAY_PLANNER.starts) % 24;
  }

  // the rows down it: the stops, then the hours
  get stopsTop() {
    return this.y + 38;
  }

  // a stop's blocks along it as [x, w]: two if it goes on past the end
  blocks(stop) {
    const x = this.xOf(stop.at);
    const w = DayPlanner.lasts(stop) * this.hourWidth;
    const end = this.x + this.w - DAY_PLANNER.pad;
    return x + w <= end + 0.5 ? [[x, w]] : [[x, end - x], [this.x + DAY_PLANNER.pad, x + w - end]];
  }

  stopUnder(mx, my) {
    if (my < this.stopsTop || my >= this.stopsTop + 30) return null;
    return DayPlanner.spawn.day.find((stop) => this.blocks(stop).some(([x, w]) => mx >= x && mx < x + w)) ?? null;
  }

  update(hovered) {
    this.hovered = hovered;
    if (FormBox.active || DayPlanner.drag) return;
    const { x, y } = Input.mouse;
    this.over = hovered ? this.stopUnder(x, y) : null;
    if (!hovered) return;
    if (Input.buttonsPressed.has('right') && this.over) {
      DayPlanner.pick(this.over);
      DayPlanner.editStop(this.over);
      return;
    }
    if (!Input.buttonsPressed.has('left')) return;
    if (this.over) {
      DayPlanner.playing = false;
      DayPlanner.pick(this.over);
      // held wherever it was picked up
      DayPlanner.drag = { kind: 'time', stop: this.over, x, off: ((this.hourAt(x) - this.over.at + 36) % 24) - 12, moved: false };
    } else if (y >= this.stopsTop + 30) {
      DayPlanner.playing = false;
      DayPlanner.drag = { kind: 'hour' };
    }
  }

  draw() {
    const C = EDITOR_COLOURS;
    const { x, y, w, h } = this;
    const { spawn, hour } = DayPlanner;
    noStroke();
    fill(C.bar);
    rect(x, y, w, h);
    fill(C.edge);
    rect(x, y, w, 1);
    fill(C.text);
    setText(15, BOLD, LEFT, CENTER);
    const name = DayPlanner.nameOf(spawn);
    text(name, x + DAY_PLANNER.pad, y + 19);
    const after = x + DAY_PLANNER.pad + textWidth(name) + 12;
    setText(12, NORMAL, LEFT, CENTER);
    fill(C.picked);
    text(`${formatHour(hour + 0.001)}  ${dayPart(hour).name}`, after, y + 19);
    // what you can do, on a flap over the corner
    const help = 'Click the map to add a stop. Drag a pin or the way to it to move it. Right click a pin to change it';
    setText(11, NORMAL, LEFT, CENTER);
    fill(C.bar);
    rect(x, y - 20, textWidth(help) + DAY_PLANNER.pad * 2, 20, 0, 4, 0, 0);
    fill(C.dimText);
    text(help, x + DAY_PLANNER.pad, y - 9);
    const top = this.stopsTop;
    const left = x + DAY_PLANNER.pad;
    // the light through the day
    for (let i = 0; i < 24 * 4; i++) {
      const at = (DAY_PLANNER.starts + i / 4) % 24;
      const { horizon } = skyView(worldOf(worldMap), at);
      fill(...horizon.map((v) => v * 255));
      rect(left + (i / 4) * this.hourWidth, top + 34, this.hourWidth / 4 + 0.5, 6);
    }
    setText(10, NORMAL, CENTER, CENTER);
    for (let i = 0; i <= 24; i++) {
      const at = left + i * this.hourWidth;
      fill(C.edge);
      rect(at, top + 42, 1, i % 3 === 2 ? 6 : 4);
      fill(C.dimText);
      if (i < 24) text((DAY_PLANNER.starts + i) % 24, constrain(at, left + 5, x + w - 8), top + 55);
    }
    spawn.day.forEach((stop, i) => this.drawStop(stop, i + 1));
    // the time it's showing
    const now = this.xOf(hour);
    fill(C.picked);
    rect(now - 1, top - 4, 2, 48);
    triangle(now - 5, top - 6, now + 5, top - 6, now, top);
    if (this.over && !DayPlanner.drag) UI.drawOnTop(() => this.drawTip(this.over));
  }

  drawStop(stop, n) {
    const top = this.stopsTop;
    const picked = stop === DayPlanner.stop;
    for (const [x, w] of this.blocks(stop)) {
      fill(dayColour(stop.does));
      stroke(picked ? EDITOR_COLOURS.picked : EDITOR_COLOURS.bar);
      strokeWeight(picked ? 2 : 1);
      rect(x + 1, top + 1, Math.max(2, w - 2), 28, 3);
      noStroke();
      if (DayPlanner.problem(stop)) {
        fill(EDITOR_COLOURS.erase);
        rect(x + 2, top + 26, Math.max(1, w - 4), 3);
      }
      fill('#ffffff');
      setText(11, BOLD, LEFT, CENTER);
      if (w > 16) text(n, x + 6, top + 15);
      setText(11, NORMAL, LEFT, CENTER);
      const name = doingName(stop.does);
      if (textWidth(name) < w - 26) text(name, x + 20, top + 15);
    }
  }

  // what the one under the mouse is, since most are too short to say
  drawTip(stop) {
    const words = `${formatHour(stop.at + 0.001)}  ${doingName(stop.does)}${stop.who ? ` behind ${stop.who}` : ''}`;
    setText(12, NORMAL, LEFT, CENTER);
    const w = textWidth(words) + 16;
    const x = constrain(this.xOf(stop.at), 4, GAME_W - w - 4);
    fill(EDITOR_COLOURS.header);
    stroke(EDITOR_COLOURS.edge);
    strokeWeight(1);
    rect(x, this.stopsTop + 44, w, 22, 3);
    noStroke();
    fill(EDITOR_COLOURS.text);
    text(words, x + 8, this.stopsTop + 55);
  }
}

// ---------- Help > People and their days ----------

// in a GuideWindow (ui.js) like Help > Lights and buildings. change the words here
function openPeopleGuide() {
  const blocks = [
    { text: 'Anyone on the map can have a day: where they go, when, what they do there and what they say. It goes by the clock of the map\'s world. Everyone in the marketplace was made like this.' },
    { heading: 'Someone new' },
    { text: 'Pick a kind of NPC on the NPCs tab and click the map. Right click them for their box. NPC is their name, how fast they walk, their voice and whether they carry a lantern after dark. Talk is what they say to you, mutter to themselves and chat about. Look and Colours are what they\'re made of.' },
    { heading: 'Their day' },
    { text: 'Day > Plan their day shows the map with a numbered pin for each stop, the way they\'ll really walk between them, and the whole day along the bottom. Click the map to add a stop at the time the yellow line\'s at. It lands on whatever\'s there to be used: a door, a bench, behind a stall. Hold Shift to put it exactly where you click.' },
    { text: 'Drag a pin to move it. Drag the line to a pin and they\'ll go round by there, and right click the bend to take it out. Right click a pin to change when they set off for it, what they do, which way they face, what they carry on the way and what they say while they\'re there.' },
    { text: 'Drag a stop along the bottom to change when it starts. Drag along the hours to see where everyone is by then, in that light. Space plays it, and the x button is how fast. A pin with a red edge says what\'s wrong with it. Click someone else to plan theirs.' },
    { heading: 'Homes' },
    { text: 'Send someone to a door and pick Indoors or In bed. It opens for them, and the windows are only lit while somebody\'s in and up. For your own building, right click it and tick Door on the People tab, then line it up with the door in its picture.' },
    { heading: 'Stalls, seats and stages' },
    { text: 'Places on that tab are where people use a thing, a row each: how far across and down from the middle of its front, the way they face, and what they do. "vend" is behind a stall, which is only open while somebody\'s there and shows its Shut picture when they aren\'t. Walk on lets people up onto something solid, like a stage.' },
    { heading: 'Moving about' },
    { text: 'Wander goes from one thing with Places to another, near the pin. Tag along follows somebody everywhere, like a child does. Play tag and Play catch need somebody else doing it close by. Do the rounds walks from the pin through each bend and back, over and over, with a look about at each.' },
    { text: 'Light the lamps and Deliver the post go to every lamp or door as near as Goes says, always the nearest that\'s left. Give two people the lamps and they share them. Once somebody does them, lamps they can get to stay dark till they\'ve been, and burn out in the morning. Any missed light themselves when the round\'s over. Tick Lamp on the People tab for a lamp of your own.' },
    { text: 'People bring what they need for a job, like a broom or a rod, and take it home after. Carries is for anything else.' },
    { heading: 'Checking it' },
    { text: 'Map > Check for problems lists stops nobody can get to, ones that aren\'t at a door or behind a stall, and two people stood on the same spot. Days are kept in the map, so Ctrl + S saves them.' },
  ];
  UI.add(new GuideWindow({ title: 'People and their days', w: 440, h: 480, group: 'editor', blocks }));
}
