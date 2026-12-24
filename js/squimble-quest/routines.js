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
//   roams    how many tiles round x, y a "stroll" goes, or "lamps" and "post" do every one of (ROUNDS in townsfolk.js).
//            without it those two are at just the one place
//   who      who a "trail" follows, by name
//
// the clock's the map's world's (Lighting.hourOn()), so it all goes with the light. they walk everywhere, by routes
// round what's in the way, and nobody appears out of nowhere: arriving on a map, or the clock being moved on, puts
// everyone where they'd be by then, part way there if they'd still be walking.
//
// buildings with a "door" (objects.js) can be gone into. while they're indoors they're off the game's list of npcs
// (only on map.npcs), so nothing draws, lights or talks to them. a building somebody goes into has its windows lit
// only while there's someone in and awake, and a stall somebody keeps is shut up (closedImage) while they're away.
// buildings and stalls nobody has in their day are always lit and open, like on any other map. on one with somebody
// going round the lamps, those (an object's "lamp") are dark till they get to them, and burn out in the morning

const ROUTINE = {
  // hours the clock can be moved on before everyone's put where they'd be by then, instead of walking it
  jump: 0.4,
  // seconds it takes to go through a door, and px up into it they get
  door: 0.6,
  step: 12,
  // px from a door, a bench or behind a stall that still counts as being at it
  near: 16,
  // the hour the night's lamps burn out, and how many after that the last of them does
  dawn: [6.2, 0.6],
  // px from a lamp somebody stands to light it, and seconds each takes them with the walk to it, for how many they'd
  // have done by an hour the clock's moved to
  lamp: 32,
  perLamp: 9,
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
const roamsAt = (stop) => ROAMING.has(stop.does) || isRound(stop); // townsfolk.js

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
  // in is ({ level, awake }), whether each kept stall's open, and how open each door is, 0 to 1. lamps are the ones
  // somebody goes round, each { obj, x, y, faces (where they stand to light it), wick (from there, art px), out (the hour
  // it burns out), on, level (0 to 1), by }, and rounds the hours they go
  doors: [],
  homes: new Map(),
  stalls: new Map(),
  opening: new Map(),
  lamps: new Map(),
  rounds: [],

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
    Object.assign(this, { map, npcs: map.npcs, homes: new Map(), stalls: new Map(), opening: new Map() });
    this.doors = this.doorsOf(map);
    this.learnLamps(map);
    for (const c of map.npcs) {
      for (const stop of c.day ?? []) {
        const { x, y } = this.placeOf(c, stop);
        const door = INDOORS.has(stop.does) && this.doorAt(x, y);
        if (door) this.homes.set(door.obj, { level: null, awake: false });
        const post = stop.does === 'vend' && Townsfolk.spotAt(x, y);
        if (post?.obj) this.stalls.set(post.obj, false);
      }
    }
  },

  doorsOf: (map) => map.builtObjects().flatMap((obj) => {
    const { door, width, height } = OBJECT_TYPES[obj.type];
    return door ? [{ obj, x: (obj.col + width / 2) * TILE + door.x, y: (obj.row + height) * TILE + 10, faces: 'up' }] : [];
  }),

  // the lamps on it, if it's anybody's job to light them, as they'd be by now
  learnLamps(map) {
    this.lamps = new Map();
    this.rounds = map.npcs.flatMap((c) => (c.day ?? []).flatMap((stop, i, day) => (stop.does === 'lamps' && isRound(stop) ? [{ ...this.placeOf(c, stop), far: stop.roams * TILE, from: stop.at, to: day[(i + 1) % day.length].at }] : [])));
    if (!this.rounds.length) return;
    for (const obj of map.builtObjects()) {
      const type = OBJECT_TYPES[obj.type];
      if (!type.lamp) continue;
      const foot = { x: (obj.col + type.width / 2) * TILE, y: (obj.row + type.height) * TILE - 6 };
      // stood on whichever side of it is clear, the side its lamp hangs out if it can be
      const spot = lightSpots(type.light)[0] ?? {}; // lightkinds.js
      const hangs = spot.x ?? 0;
      const sides = hangs > 0 ? [1, -1] : [-1, 1];
      const side = sides.find((way) => !Townsfolk.blocked(map, foot.x + way * ROUTINE.lamp, foot.y));
      if (!side || !this.rounds.some((r) => Math.hypot(foot.x - r.x, foot.y - r.y) < r.far)) continue;
      const wick = { x: (ROUTINE.lamp - side * hangs) / ART_SCALE, y: -((spot.height ?? 96) - 28) / ART_SCALE };
      const out = ROUTINE.dawn[0] + lightHash(obj.col, obj.row) * ROUTINE.dawn[1];
      this.lamps.set(obj, { obj, x: foot.x + side * ROUTINE.lamp, y: foot.y, faces: side > 0 ? 'left' : 'right', wick, out, on: false, level: 0, by: null });
    }
    this.setLamps(map);
  },

  // every lamp as it'd be at this hour: out all day, and by a round's hours as many as they'd have got to
  setLamps(map) {
    const lamps = [...this.lamps.values()];
    const near = (lamp, r) => Math.hypot(lamp.x - r.x, lamp.y - r.y);
    for (const lamp of lamps) Object.assign(lamp, { by: null, on: this.allLit(lamp) });
    for (const round of this.rounds) {
      if (!this.within(round.from, round.to)) continue;
      const mine = lamps.filter((lamp) => near(lamp, round) < round.far).sort((a, b) => near(a, round) - near(b, round));
      for (const lamp of mine.slice(0, Math.floor(this.since(map, round.from) / ROUTINE.perLamp))) lamp.on = true;
    }
    for (const lamp of lamps) lamp.level = lamp.on ? 1 : 0;
  },

  within(from, to) {
    return (this.hour - from + 24) % 24 < (to - from + 24) % 24;
  },

  // is it the time of night they're all lit, whether anyone's been or not: from the last round's end till it burns out
  allLit(lamp) {
    const last = Math.max(...this.rounds.map((r) => r.to));
    return this.within(last, lamp.out);
  },

  // somebody's light has touched it
  light(lamp) {
    lamp.on = true;
    const { x, y } = lamp.wick;
    Particles.burst('fire-sparks', lamp.x + (lamp.faces === 'left' ? -x : x) * ART_SCALE, lamp.y, { height: 28 - y * ART_SCALE }); // particles.js
  },

  // everywhere there is to go on a round (Townsfolk.round())
  jobsOf(does) {
    return does === 'lamps' ? [...this.lamps.values()] : this.doors;
  },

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
    for (const place of [...Townsfolk.spots, ...this.doors]) place.by = null;
    this.setLamps(map);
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
    if (left < ROUTINE.walk && !roamsAt(f.stop) && !roamsAt(before)) {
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
          Object.assign(f, { route, heading: true, holding: this.brings(f, f.stop, before) });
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
    f.holding = this.brings(f, f.stop, before);
    // nor somebody on a round, who's off to the next of them
    if (isRound(f.stop)) return;
    this.settle(c, f);
    if (INDOORS.has(f.stop.does)) this.goIn(c, f);
  },

  // the way from one place to another by its via points, as points to walk to (Townsfolk.route()). any there's no way to
  // are missed out, and with no way there at all they're just there, never through things (the map check says so,
  // mapcheck.js)
  wayTo(map, from, to, via = []) {
    let at = from;
    return [...via.map(([x, y]) => ({ x, y })), to].flatMap((point) => {
      const way = Townsfolk.route(map, at.x, at.y, point.x, point.y);
      if (way) at = point;
      return way ?? [];
    });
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

  // what's in their paws on the way from one stop to the next: what it says, or what they need for it, or what they've
  // been at it with if that's them off home
  brings(f, stop, before) {
    const tool = WORK_TOOLS[stop.does] ?? (INDOORS.has(stop.does) ? WORK_TOOLS[before.does] : null);
    const look = stop.carries ?? tool;
    return look ? { look, since: f.t, tool: !stop.carries } : null;
  },

  setOff(c, f, at) {
    Townsfolk.leave(c, f);
    const before = f.stop;
    const stop = f.stops[at];
    const place = this.placeOf(c, stop);
    const roams = roamsAt(stop);
    const heading = !roams && Math.hypot(place.x - c.x, place.y - c.y - c.h / 2) > 4;
    Object.assign(f, { at, stop, heading, placed: !heading && !roams, route: null, spot: null, post: null, sat: false, act: null, line: null, hop: 0, it: false, path: null, pose: null, done: null, began: null, looks: 0 });
    f.holding = this.brings(f, stop, before) ?? (f.holding?.tool ? null : f.holding);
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
    // what they've brought is put down, unless it's their lunch or they're only stood there
    if (f.holding && !(FOLK_FOOD.has(f.holding.look) && EATING_DOINGS.has(f.stop.does)) && !(f.stop.carries && HOLDING_DOINGS.has(f.stop.does))) f.holding = null;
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
    for (const c of map.npcs) {
      const f = c.folk;
      if (!f) continue;
      if (c.indoors && f.stop.does !== 'sleep' && this.homes.has(f.house)) this.homes.get(f.house).awake = true;
      if (f.placed && f.post && this.stalls.has(f.post)) this.stalls.set(f.post, true);
    }
    for (const lamp of this.lamps.values()) {
      if (this.allLit(lamp)) lamp.on = true;
      else if (!this.rounds.some((r) => this.within(r.from, r.to))) lamp.on = false;
      lamp.level = constrain(lamp.level + (lamp.on ? 1 : -1) * (dt / ROUTINE.light), 0, 1);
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
    return this.homes.get(obj)?.level ?? this.lamps.get(obj)?.level ?? (this.stalls.get(obj) === false ? 0 : 1);
  },

  // is it a lamp somebody goes round and lights?
  byHand(obj) {
    return this.lamps.has(obj) && !(Editor.active && !DayPlanner.showing());
  },

  // is stall obj shut up?
  shut(obj) {
    return this.stalls.get(obj) === false && !(Editor.active && !DayPlanner.showing());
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
