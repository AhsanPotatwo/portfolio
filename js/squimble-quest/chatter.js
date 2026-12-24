// chatter: words floating over npcs' heads as they talk to themselves and each other, with nothing to press. the
// text box when you talk to one yourself is dialogue.js. what they say is in their files (npcs.js):
//   "mutters"  lines they say to themselves. a list in there is said one after another
//   "chats"    talks with somebody else, who has to be close by. { "with": an npc's file name, "lines": [...] } takes
//              turns, a line each, and whoever's file it's in goes first
//
// chats can have a "when", what the first one has to be doing (npcs.js), and a stop in somebody's day its own mutters
// (routines.js). every few seconds somebody on screen with something to say says it, not on top of anyone else talking, and not the
// same thing again for a while. strollers stop and turn to each other for a chat (Townsfolk.think()), and near enough
// you hear their voice too. it all waits while you're in a conversation of your own

const CHATTER = {
  // the most going on at once, and seconds between one starting and the next, from and to
  most: 3,
  every: [1, 3],
  // how often it's a chat if there's one to be had, rather than whoever comes up first
  chatty: 0.7,
  // how close two have to be for a chat, px: when one's out strolling, and when they're both staying put
  near: 110,
  far: 240,
  // px between one lot talking and the next, so their words don't overlap
  apart: 170,
  // seconds before somebody talks again, from and to, and before the same thing's said again
  rest: [6, 16],
  again: 100,
  // how long a line stays up, seconds: to begin with, and for each letter. then the gap before the next
  seconds: 1.5,
  letter: 0.05,
  gap: 0.3,
  fade: 0.15,
  // how near you have to be to hear it, px, how loud, and how many letters they murmur of it. a voice takes longer to
  // make the more it says (renderSpeech() in sound.js), and a whole line was a hitch as you walked
  heard: 230,
  volume: 0.3,
  murmur: 16,
  // the most letters in something said on the way somewhere (Npc.murmurs()) that's floated too
  long: 64,
  // the words: text size, px between rows, the widest a row gets, and the first and second one's colours
  size: 14,
  row: 16,
  width: 190,
  colours: ['#fff8ec', '#ffe0a0'],
  outline: '#2b1d1a',
};

const Chatter = {
  // what's being said: { who (one npc, or two taking turns), lines, at (which line), t (seconds into it), rows (it
  // wrapped, once it's been drawn), voice }
  talks: [],
  // seconds it's been going, when the next can start, and when there's room for another voice
  now: 0,
  next: 0,
  hush: 0,
  // when each thing was last said (by its chat, or "npc/line"), and when each npc's ready to talk again
  said: new Map(),
  rested: new WeakMap(),

  // every frame the game runs (sketch.js), before the npcs
  update(dt, map, npcs, you) {
    this.now += dt;
    this.talks = this.talks.filter((talk) => this.carryOn(talk, dt, map, npcs, you));
    if (this.now < this.next || this.talks.length >= CHATTER.most || Dialogue.active) return;
    this.next = this.now + randomBetween(...CHATTER.every);
    const view = gameCamera.view();
    // in any order, but nobody up on a stage (townsfolk.js)
    npcs = npcs.filter((c) => !Townsfolk.onStage(c, map));
    const ready = npcs.filter((c) => this.ready(c, view)).map((c) => [Math.random(), c]).sort((a, b) => a[0] - b[0]);
    const talks = ready.map(([, c]) => this.pick(c, npcs, view)).filter(Boolean);
    const talk = (Math.random() < CHATTER.chatty && talks.find((t) => t.who[1])) || talks[0];
    if (!talk) return;
    this.said.set(talk.key, this.now);
    this.talks.push(talk);
    this.speak(talk, map, you);
  },

  // on screen with room over their head, and nobody talking near them
  ready(c, view) {
    if (c.folk?.door) return false;
    if (c.x < view.left + 20 || c.x > view.right - 20 || c.y < view.top + 80 || c.y > view.bottom) return false;
    if ((this.rested.get(c) ?? 0) > this.now) return false;
    return !this.talks.some((talk) => talk.who.some((o) => o === c || Math.hypot(o.x - c.x, o.y - c.y) < CHATTER.apart));
  },

  // what c says next: a chat if who it's with is about, or else a mutter, whichever was longest ago. null for nothing new
  pick(c, npcs, view) {
    const { name } = c.type;
    const fresh = (list) => list
      .filter(({ key }) => this.now - (this.said.get(key) ?? -Infinity) > CHATTER.again)
      .sort((a, b) => (this.said.get(a.key) ?? 0) - (this.said.get(b.key) ?? 0))[0];
    const talk = fresh(c.chats.flatMap((chat) => {
      if (chat.when && (chat.when !== c.folk?.stop?.does || !c.folk.placed)) return [];
      const other = npcs.find((o) => o !== c && [o.type.name, o.label].includes(chat.with) && this.inReach(c, o) && this.ready(o, view));
      return other ? [{ key: chat, who: [c, other], lines: chat.lines }] : [];
    })) ?? fresh(c.murmurs().map((line) => ({ key: `${name}/${line}`, who: [c], lines: [line].flat() })));
    return talk && { ...talk, at: 0, t: 0, rows: null, voice: null };
  },

  // give is how much further than usual still counts
  inReach(a, b, give = 1) {
    const strolling = [a, b].some((c) => Townsfolk.wandering(c));
    return Math.hypot(a.x - b.x, a.y - b.y) < (strolling ? CHATTER.near : CHATTER.far) * give;
  },

  // on to the next line when it's time. false once it's over: said, or one's gone (another map), up on a stage, wandered off or
  // you're talking to them
  carryOn(talk, dt, map, npcs, you) {
    const { who, lines } = talk;
    const over = who.some((c) => !npcs.includes(c) || Townsfolk.onStage(c, map) || (Dialogue.active && Dialogue.npc === c)) || (who[1] && !this.inReach(...who, 1.5));
    if (over) Sound.stop(talk.voice);
    talk.t += dt;
    if (!over && talk.t < this.lasts(talk) + CHATTER.gap) return true;
    if (!over && talk.at + 1 < lines.length) {
      Object.assign(talk, { at: talk.at + 1, t: 0, rows: null });
      this.speak(talk, map, you);
      return true;
    }
    for (const c of who) this.rested.set(c, this.now + randomBetween(...CHATTER.rest));
    return false;
  },

  // the line in their voice if you're near, one voice at a time
  speak(talk, map, you) {
    const c = this.speaker(talk);
    const voice = VOICES[c.voice];
    if (!voice || !you || this.now < this.hush || Dialogue.active || Math.hypot(you.x - c.x, you.y - c.y) > CHATTER.heard) return;
    const say = talk.lines[talk.at].slice(0, CHATTER.murmur);
    this.hush = this.now + say.length / voice.talkSpeed + 0.2;
    talk.voice = playSound(voice, { x: c.x, y: c.y, map }, null, { say, volume: CHATTER.volume, range: CHATTER.heard / TILE + 2, doppler: 0 }); // sound.js
  },

  lasts: (talk) => CHATTER.seconds + talk.lines[talk.at].length * CHATTER.letter,

  speaker: (talk) => talk.who[talk.at % talk.who.length],

  // the talk c's in, or undefined
  talkOf(c) {
    return this.talks.find((talk) => talk.who.includes(c));
  },

  // is c's mouth going? as long as the words would take to say
  mouthing(c) {
    const talk = this.talkOf(c);
    return !!talk && this.speaker(talk) === c && talk.t < talk.lines[talk.at].length / (VOICES[c.voice]?.talkSpeed ?? DIALOGUE_TYPE_SPEED);
  },

  // rows about as long as each other, so there's never one word left over. in the text settings now (setText())
  wrap(line) {
    const long = textWidth(line);
    const rows = Math.ceil(long / CHATTER.width);
    return wrapText(line, rows > 1 ? Math.min(CHATTER.width, (long / rows) * 1.25) : CHATTER.width); // utils.js
  },

  // over the light and fog so it can be read at night. world positions (before camera.end())
  draw() {
    const view = gameCamera.view();
    // whoever's got the E over them (interact.js)
    const asked = !Dialogue.active && Interact.target?.thing instanceof Npc ? Interact.target.thing : null;
    for (const talk of this.talks) {
      const c = this.speaker(talk);
      const lasts = this.lasts(talk);
      if (talk.t >= lasts || c.x < view.left || c.x > view.right) continue;
      setText(CHATTER.size, BOLD, CENTER, BOTTOM);
      talk.rows ??= this.wrap(talk.lines[talk.at]);
      const half = Math.max(...talk.rows.map((row) => textWidth(row))) / 2 + 6;
      // all of it on the screen, and above the E if that's in the way
      const x = Math.round(constrain(c.x, view.left + half, view.right - half));
      let bottom = Math.round(c.y - c.h / 2) - 10;
      const e = asked && { x: asked.x, top: asked.y - asked.h / 2 - 34, bottom: asked.y - asked.h / 2 - 8 };
      if (e && Math.abs(e.x - x) < half + 12 && bottom > e.top && bottom - talk.rows.length * CHATTER.row < e.bottom) bottom = Math.round(e.top) - 4;
      push();
      drawingContext.globalAlpha *= constrain(Math.min(talk.t, lasts - talk.t) / CHATTER.fade, 0, 1);
      stroke(CHATTER.outline);
      strokeWeight(3);
      fill(CHATTER.colours[talk.at % talk.who.length]);
      talk.rows.forEach((row, i) => text(row, x, bottom - (talk.rows.length - 1 - i) * CHATTER.row));
      pop();
    }
  },
};
