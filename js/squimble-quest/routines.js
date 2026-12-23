// routines: what each of the townsfolk (townsfolk.js) does with their day. an npc on a map can have a "day", a list
// of stops kept with it in the map file, made on the map itself with the editor's day planner (dayplanner.js):
//   at       the hour they set off for it, 0 to 24 (7.5 is half past seven). they're at it till the next one, and the
//            last one goes on through the night till the first
//   does     what they do there: any of FOLK_DOINGS, or one of ROUTINE_DOINGS below
//   x, y     where, world px (their feet). left out it's where they were put, or for a "stroll" anywhere
//   faces    the way they face at it: "down", "up", "left" or "right"
//   via      [x, y] points they go by on the way there, or for a "patrol" the round they do
//   says     what they say if you talk to them there, instead of their usual, and mutters what they say to themselves
//   going    what they say on the way there
//   carries  something they carry there (FOLK_TOOLS)
//   roams    how many tiles round x, y a "stroll" goes
//   who      who a "trail" follows, by name
//
// the clock's the map's world's (Lighting.hourOn()), so it all goes with the light. they walk everywhere, by routes
// round what's in the way, and nobody appears out of nowhere: arriving on a map, or the clock being moved on, puts
// everyone where they'd be by then, part way there if they'd still be walking.
//
// buildings with a "door" (objects.js) can be gone into. while they're indoors they're off the game's list of npcs
// (only on map.npcs), so nothing draws, lights or talks to them. a building somebody goes into has its windows lit
// only while there's someone in and awake, and a stall somebody keeps is shut up (closedImage) while they're away.
// buildings and stalls nobody has in their day are always lit and open, like on any other map

const ROUTINE = {
  // hours the clock can be moved on before everyone's put where they'd be by then, instead of walking it
  jump: 0.4,
  // seconds it takes to go through a door, and px up into it they get
  door: 0.6,
  step: 12,
  // px from a door, a bench or behind a stall that still counts as being at it
  near: 16,
  // seconds a window takes to light up or go dark
  light: 1.2,
  // seconds ago they can have set off and still be on the way when you arrive
  walk: 180,
};

// what a stop can be besides a job or hobby (FOLK_DOINGS)
const ROUTINE_DOINGS = {
  inside: 'Goes indoors, with the lights on',
  sleep: 'Goes indoors to bed, lights out',
  stroll: 'Wanders between stalls, benches and things to look at',
  tag: 'Chases the other little ones about',
  trail: 'Tags along behind someone',
  patrol: 'Walks round and round its points',
};
const INDOORS = new Set(['inside', 'sleep']);
// the ones that are never stood still at a place
const ROAMING = new Set(['stroll', 'trail']);
const BAND = new Set(['drums', 'xylophone', 'vibraphone', 'sax', 'organ', 'cello']);

const isDoing = (does) => does in ROUTINE_DOINGS || does in FOLK_DOINGS;

// a day out of a map file with anything it can't use left out, in order, or undefined for none. who is for the warnings
function tidyDay(day, who) {
  if (!Array.isArray(day)) return undefined;
  const list = (value) => (Array.isArray(value) && value.length ? value : undefined);
  const stops = day.flatMap((stop) => {
    if (!Number.isFinite(stop?.at) || !isDoing(stop.does)) {
      console.warn(`${who} has a stop in their day at ${stop?.at} doing "${stop?.does}", which isn't a time or isn't in FOLK_DOINGS (townsfolk.js), so it's left out`);
      return [];
    }
    if (stop.carries && !FOLK_TOOLS[stop.carries]) console.warn(`${who} carries "${stop.carries}", which isn't in FOLK_TOOLS (townsfolk.js), so it doesn't show`);
    const kept = {
      at: Math.round((((stop.at % 24) + 24) % 24) * 1000) / 1000, does: stop.does,
      ...(Number.isFinite(stop.x) && Number.isFinite(stop.y) ? { x: stop.x, y: stop.y } : {}),
      faces: ['up', 'down', 'left', 'right'].includes(stop.faces) ? stop.faces : undefined,
      via: list(stop.via)?.filter((p) => Number.isFinite(p?.[0]) && Number.isFinite(p?.[1])),
      says: list(stop.says), mutters: list(stop.mutters), going: list(stop.going),
      carries: FOLK_TOOLS[stop.carries] ? stop.carries : undefined,
      roams: Number.isFinite(stop.roams) ? stop.roams : undefined,
      who: typeof stop.who === 'string' ? stop.who : undefined,
    };
    // only what's set, so the file stays short
    return [Object.fromEntries(Object.entries(kept).filter(([, value]) => value !== undefined))];
  });
  return stops.length ? stops.sort((a, b) => a.at - b.at) : undefined;
}

// a spawn's day with everywhere in it moved by dx, dy px
function shiftDay(spawn, dx, dy) {
  for (const stop of spawn.day ?? []) {
    if (stop.x !== undefined) Object.assign(stop, { x: stop.x + dx, y: stop.y + dy });
    if (stop.via) stop.via = stop.via.map(([x, y]) => [x + dx, y + dy]);
  }
  return spawn;
}

// which of stops (in order) it is at an hour: the last one that's begun, or before the first, yesterday's last
function stopAt(stops, hour) {
  for (let i = stops.length - 1; i >= 0; i--) if (stops[i].at <= hour) return i;
  return stops.length - 1;
}

const Routines = {
  // the map it's for, its npcs (map.npcs) and the hour there
  map: null,
  npcs: null,
  hour: 0,
  // how far the clock's been moved on (scatter())
  wound: 0,
  // the doors that can be gone into, each { obj, x, y (where to stand to go in) }, how lit each building somebody lives
  // in is ({ level, awake }), whether each kept stall's open, and how open each door is, 0 to 1
  doors: [],
  homes: new Map(),
  stalls: new Map(),
  opening: new Map(),
  // is there a band on this map with a day of its own, and is it playing?
  band: false,
  playing: false,

  // every frame, before the npcs (Townsfolk.update()). makes the game's list of npcs everyone who's out and about
  update(dt, map) {
    const hour = Lighting.hourOn(map);
    const moved = Math.abs(((hour - (map.folkHour ?? hour) + 36) % 24) - 12);
    const fresh = this.map !== map || this.npcs !== map.npcs;
    map.folkHour = hour;
    this.hour = hour;
    if (fresh) this.learn(map);
    // once it's stopped being wound on
    if (moved > 0.01) this.wound += moved;
    if (this.wound > ROUTINE.jump && (fresh || moved <= 0.01)) this.scatter(map);
    if (fresh || moved <= 0.01) this.wound = 0;
    for (const c of map.npcs) {
      if (!Townsfolk.busy(c)) continue;
      if (!c.folk) this.place(c, map);
      else if (c.indoors) this.waitIn(c);
    }
    this.lights(dt, map);
    npcs = map.npcs.filter((c) => !c.indoors);
  },

  // what's on the map: called again when it's a different one, or its npcs or objects change
  learn(map) {
    Object.assign(this, { map, npcs: map.npcs, homes: new Map(), stalls: new Map(), opening: new Map(), band: false });
    this.doors = this.doorsOf(map);
    for (const c of map.npcs) {
      for (const stop of c.day ?? []) {
        const { x, y } = this.placeOf(c, stop);
        const door = INDOORS.has(stop.does) && this.doorAt(x, y);
        if (door) this.homes.set(door.obj, { level: null, awake: false });
        const post = stop.does === 'vend' && Townsfolk.spotAt(x, y);
        if (post?.obj) this.stalls.set(post.obj, false);
        if (BAND.has(stop.does)) this.band = true;
      }
    }
  },

  doorsOf: (map) => map.builtObjects().flatMap((obj) => {
    const { door, width, height } = OBJECT_TYPES[obj.type];
    return door ? [{ obj, x: (obj.col + width / 2) * TILE + door.x, y: (obj.row + height) * TILE + 10 }] : [];
  }),

  // what's wrong with a stop at x, y, or '', for the editor (dayplanner.js, mapcheck.js)
  problem(stop, { x, y }, doors, spots) {
    const by = (list) => list.find((p) => Math.hypot(p.x - x, p.y - y) < ROUTINE.near);
    if (stop.does === 'trail') return stop.who ? '' : 'Nobody to follow';
    if (INDOORS.has(stop.does)) return by(doors) ? '' : 'Not at a door';
    if (stop.does === 'vend') return by(spots)?.obj ? '' : 'Not behind a stall';
    return '';
  },

  // everyone put where they'd be by now, for a clock that's been moved on
  scatter(map) {
    for (const spot of Townsfolk.spots) spot.by = null;
    for (const c of map.npcs) if (c.day) Object.assign(c, { folk: null, indoors: false });
  },

  // ---------- where they should be ----------

  placeOf: (c, stop) => ({ x: stop.x ?? c.home.x, y: stop.y ?? c.home.y }),

  doorAt(x, y) {
    return this.doors.find((door) => Math.hypot(door.x - x, door.y - y) < ROUTINE.near);
  },

  // seconds since it was an hour on map, going by its world's day (worlds.js)
  since(map, at) {
    const { dayLength } = worldOf(map);
    if (!(dayLength > 0) || Lighting.devHour !== null) return Infinity;
    return ((dayPart(this.hour).through - dayPart(at).through + 1) % 1) * dayLength * 60;
  },

  // a newcomer, where it'd be by now: at its stop, indoors, or still on the way from the one before
  place(c, map) {
    const f = (c.folk = Townsfolk.meet(c));
    f.at = stopAt(f.stops, this.hour);
    f.stop = f.stops[f.at];
    const put = (x, y) => Object.assign(c, { x, y: y - c.h / 2 });
    const before = f.stops.at(f.at - 1);
    const at = this.placeOf(c, f.stop);
    const left = c.day && f.stops.length > 1 ? this.since(map, f.stop.at) : Infinity;
    if (left < ROUTINE.walk && !ROAMING.has(f.stop.does) && !ROAMING.has(before.does)) {
      const from = this.placeOf(c, before);
      put(from.x, from.y);
      if (Math.hypot(at.x - from.x, at.y - from.y) > ROUTINE.near) {
        const route = this.wayTo(map, from, at, f.stop.via);
        let walked = left * FOLK.speed * c.pace;
        let was = from;
        while (route.length && walked > 0) {
          const long = Math.hypot(route[0].x - was.x, route[0].y - was.y);
          if (long > walked) was = { x: lerp(was.x, route[0].x, walked / long), y: lerp(was.y, route[0].y, walked / long) };
          else was = route.shift();
          walked -= long;
        }
        put(was.x, was.y);
        if (route.length) {
          Object.assign(f, { route, heading: true, holding: f.stop.carries ? { look: f.stop.carries, since: f.t } : null });
          return;
        }
      }
    }
    // a wanderer's wherever there's something to do
    if (f.stop.does === 'stroll' && c.day) {
      const spot = Townsfolk.somewhere(c, f, at);
      if (spot) {
        spot.by = c;
        Object.assign(f, { spot, last: spot, leaves: f.t + randomBetween(2, FOLK.stays[1]) });
        put(spot.x, spot.y);
      } else put(at.x, at.y);
      return;
    }
    // and a little one's with whoever it's following (Townsfolk.trail() brings it the rest of the way)
    if (f.stop.does === 'trail') return;
    if (c.day) put(at.x, at.y);
    this.settle(c, f);
    if (INDOORS.has(f.stop.does)) this.goIn(c, f);
  },

  // the way from one place to another by its via points, as points to walk to (Townsfolk.route()). with no way there,
  // straight there through everything, which looks as wrong as it is (the map check says so too, mapcheck.js)
  wayTo(map, from, to, via = []) {
    const points = [from, ...via.map(([x, y]) => ({ x, y })), to];
    return points.slice(1).flatMap((point, i) => Townsfolk.route(map, points[i].x, points[i].y, point.x, point.y) ?? [{ ...point }]);
  },

  // ---------- getting there ----------

  // c's controls while it's on its way to its stop, or null once it's at it. sets it off when it's time for the next
  go(c, f, world) {
    const at = stopAt(f.stops, this.hour);
    if (at !== f.at && !f.door) this.setOff(c, f, at);
    if (f.door) return this.throughDoor(c, f);
    if (!f.heading) return null;
    f.placed = false;
    f.free = true;
    if (!f.route) {
      if (Townsfolk.routed === frameCount) return STAND_STILL;
      Townsfolk.routed = frameCount;
      f.route = this.wayTo(world.map, { x: c.x, y: c.y + c.h / 2 }, this.placeOf(c, f.stop), f.stop.via);
    }
    const move = Townsfolk.follow(c, f, world);
    f.pose = f.holding ? folkCarry(c, f.holding.look) : null;
    if (move) return move;
    this.settle(c, f);
    if (INDOORS.has(f.stop.does)) f.door = { obj: this.doorAt(f.stop.x ?? c.home.x, f.stop.y ?? c.home.y)?.obj ?? null, out: false, t: 0 };
    return f.door ? STAND_STILL : null;
  },

  setOff(c, f, at) {
    Townsfolk.leave(c, f);
    const stop = f.stops[at];
    const place = this.placeOf(c, stop);
    const roams = ROAMING.has(stop.does);
    const heading = !roams && Math.hypot(place.x - c.x, place.y - c.y - c.h / 2) > 4;
    Object.assign(f, { at, stop, heading, placed: !heading && !roams, route: null, spot: null, post: null, sat: false, act: null, line: null, hop: 0, it: false, path: null, pose: null });
    if (stop.carries) f.holding = { look: stop.carries, since: f.t };
    if (!heading && !roams) this.settle(c, f);
  },

  // at its stop now, on the bench or behind the stall that's there. a stroller already on it moves along
  settle(c, f) {
    const { x, y } = this.placeOf(c, f.stop);
    if (c.day && !f.stop.fixed) Object.assign(c, { x, y: y - c.h / 2 });
    const spot = Townsfolk.spotAt(x, y);
    if (spot?.by?.folk && spot.by !== c) spot.by.folk.leaves = 0;
    if (spot) spot.by = c;
    Object.assign(f, {
      route: null, heading: false, placed: true, spot, faces: f.stop.faces ?? spot?.faces ?? 'down',
      seat: f.stop.seat ?? spot?.seat ?? 0, sells: spot?.sells, post: f.stop.does === 'vend' ? spot?.obj : null, home: { x: c.x, y: c.y }, groupAt: 0,
    });
    // what they've brought is put down, unless it's their lunch
    if (f.holding && !(FOLK_FOOD.has(f.holding.look) && ['sit', 'bench', 'eat'].includes(f.stop.does))) f.holding = null;
  },

  // ---------- indoors ----------

  // up into the doorway or down out of it (Townsfolk.draw() goes by f.door)
  throughDoor(c, f) {
    const { door } = f;
    door.t += f.dt;
    f.pose = null;
    if (door.obj) this.opening.set(door.obj, folkHold(Math.min(1, door.t / ROUTINE.door), 3));
    if (door.t >= ROUTINE.door) {
      if (door.obj) this.opening.delete(door.obj);
      f.door = null;
      if (!door.out) this.goIn(c, f);
    }
    return { ...STAND_STILL, aim: Townsfolk.ahead(c, door.out ? 'down' : 'up') };
  },

  goIn(c, f) {
    Townsfolk.leave(c, f);
    const feet = c.y + c.h / 2;
    Object.assign(f, { house: this.doorAt(c.x, feet)?.obj ?? null, spot: null, holding: null, pose: null });
    c.indoors = true;
  },

  // indoors: out again when it's time for a stop that's somewhere else. a little one waits for whoever it's with
  waitIn(c) {
    const f = c.folk;
    const at = stopAt(f.stops, this.hour);
    if (at === f.at) {
      if (f.stop.does !== 'trail') return;
      const who = Townsfolk.followed(c, f, this.map.npcs);
      if (who?.indoors || who?.folk?.door) return;
    } else {
      const next = f.stops[at];
      const place = this.placeOf(c, next);
      if (INDOORS.has(next.does) && Math.hypot(place.x - c.x, place.y - c.y - c.h / 2) < ROUTINE.near) {
        Object.assign(f, { at, stop: next });
        return;
      }
    }
    c.indoors = false;
    f.door = { obj: f.house, out: true, t: 0 };
    f.pose = null;
  },

  // who's in, who's awake and which stalls are kept, once a frame
  lights(dt, map) {
    for (const home of this.homes.values()) home.awake = false;
    for (const stall of this.stalls.keys()) this.stalls.set(stall, false);
    this.playing = false;
    for (const c of map.npcs) {
      const f = c.folk;
      if (!f) continue;
      if (c.indoors && f.stop.does !== 'sleep' && this.homes.has(f.house)) this.homes.get(f.house).awake = true;
      if (f.placed && f.post && this.stalls.has(f.post)) this.stalls.set(f.post, true);
      if (f.placed && BAND.has(f.stop.does)) this.playing = true;
    }
    for (const home of this.homes.values()) {
      const to = home.awake ? 1 : 0;
      home.level = home.level === null ? to : constrain(home.level + Math.sign(to - home.level) * (dt / ROUTINE.light), 0, 1);
    }
  },

  // how lit up object obj is, 0 to 1 (LIGHT_SOURCES in lightkinds.js): somebody's home with nobody up is dark, and
  // so's a stall that's shut. the editor shows it all lit, except the planner's look at an hour
  lit(obj) {
    if (Editor.active && !DayPlanner.showing()) return 1;
    return this.homes.get(obj)?.level ?? (this.stalls.get(obj) === false ? 0 : 1);
  },

  // is stall obj shut up?
  shut(obj) {
    return this.stalls.get(obj) === false && !(Editor.active && !DayPlanner.showing());
  },

  // is there a song for the band to play that it isn't playing? (Music.update() in sketch.js)
  quiet(map) {
    return this.map === map && this.band && !this.playing;
  },

  // object obj's doorway while it's open, over its picture (TileMap.drawObject()): the dark inside, or the glow of
  // whoever's up, and the edge of the door swung in. x, y is its picture's bottom middle
  drawDoor(obj, x, y) {
    const open = this.opening.get(obj);
    const { door } = OBJECT_TYPES[obj.type];
    if (!open || !door) return;
    const ctx = drawingContext;
    const k = ART_SCALE;
    const w = door.w * k;
    const h = door.h * k;
    const left = onArtGrid(x + door.x - w / 2);
    const top = onArtGrid(y - h - (door.up ?? 0) * k);
    const wide = Math.round((w / k) * open) * k;
    // its own arch, where it has one
    ctx.save();
    if (door.round) {
      ctx.beginPath();
      [4, 2, 1, 1].forEach((cut, i) => ctx.rect(left + cut * k, top + i * k, w - 2 * cut * k, k));
      ctx.rect(left, top + 4 * k, w, h - 4 * k);
      ctx.clip();
    }
    ctx.fillStyle = this.homes.get(obj)?.awake ? '#a8683a' : '#33211f';
    ctx.fillRect(left, top, wide, h);
    ctx.fillStyle = this.homes.get(obj)?.awake ? '#c98a4c' : '#46302a';
    ctx.fillRect(left, top + h - 3 * k, wide, 3 * k);
    ctx.fillStyle = '#8a5a3a';
    ctx.fillRect(left + wide - 2 * k, top, Math.min(wide, 2 * k), h);
    ctx.restore();
  },
};
