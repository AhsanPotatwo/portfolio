// music: a song playing over a whole map, looping without a gap, faded out and the next one in as you go from
// map to map. which one is the map's look's (Music on the Air tab of Map > Atmosphere, atmosphere.js), so a look
// shared by a few maps carries on playing between them.
//
// songs are recordings that live in the game, so nothing's fetched from anywhere else or made up as it plays. each
// is a json file in assets/squimble-quest/music/ and an mp3 beside it, saved out of the music maker:
//   label     what it's called
//   file      its mp3
//   volume    how loud, 1 is as it was saved
//   bpm       beats a minute
//   from      seconds into the mp3 it starts, and how many seconds (seconds) it goes round in. an mp3 has a bit
//             of silence put on each end, so it can't just loop: the file has half a second of the song's end
//             before its start, and of its start after its end, and any `seconds` of that joins up exactly
//   notes     optional, when each instrument plays, in ms from its start: { "drums": [[0, 2], ...] }, each [when,
//             which (its drum, or its midi note), how long (ms, only where it matters)]. a band on the map plays
//             along with it (townsfolk.js)
//
// to add one: both files in the folder, its name in index.json, and pick it for a look

const MUSIC = {
  // how loud next to the rest of the game's sounds, and seconds to fade in and out
  volume: 1.25,
  fadeIn: 1.4,
  fadeOut: 1.6,
  // how much of that's left while someone's talking, and while it's paused
  talking: 0.55,
  paused: 0.4,
};

const SONG_DEFAULTS = { label: '', file: '', volume: 1, bpm: 120, from: 0, seconds: 0, notes: null };
const SONGS = {};

DataFiles.register('music', {
  define: (name, settings) => defineType(SONGS, SONG_DEFAULTS, 'song', name, settings), // utils.js
});

const Music = {
  // what's playing: { name, song, source, out, started (the audio clock when it was at `at`), at (seconds into it) },
  // or null, and the name of the one that's loading
  now: null,
  loading: null,
  // songs' audio by name, only the last couple since they're big (a minute is 20 mb)
  buffers: new Map(),
  // seconds into each song it was when it last stopped, so coming back carries on
  left: {},

  // every frame (sketch.js): name is the song that should be playing, or ''. quiet (0 to 1) turns it down
  update(name, quiet = 1) {
    if (!SONGS[name]) name = '';
    if (this.now && this.now.name !== name) this.stop();
    if (name && !this.now) this.start(name);
    if (!this.now) return;
    const { song, out } = this.now;
    const loud = SOUND_MASTER_VOLUME * MUSIC.volume * song.volume * Sound.volumes.all * Sound.volumes.music * quiet; // sound.js
    out.gain.setTargetAtTime(loud, Sound.ctx.currentTime, MUSIC.fadeIn / 4);
  },

  start(name) {
    const ctx = Sound.context();
    // not till the page has been clicked, so it starts at the start
    if (!ctx || ctx.state !== 'running') return;
    const buffer = this.buffers.get(name);
    if (!buffer) return this.load(name, ctx);
    const song = SONGS[name];
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = song.from;
    source.loopEnd = song.from + song.seconds;
    const out = ctx.createGain();
    out.gain.value = 0;
    source.connect(out).connect(ctx.destination);
    const at = this.left[name] ?? 0;
    source.start(0, song.from + at);
    this.now = { name, song, source, out, started: ctx.currentTime, at };
  },

  // fades out what's playing
  stop() {
    const { name, source, out } = this.now;
    this.left[name] = this.seconds();
    const t = Sound.ctx.currentTime;
    out.gain.cancelScheduledValues(t);
    out.gain.setTargetAtTime(0, t, MUSIC.fadeOut / 4);
    source.stop(t + MUSIC.fadeOut);
    this.now = null;
  },

  // fetched the first time it's wanted. one that won't load is never tried again
  load(name, ctx) {
    if (this.loading === name || SONGS[name].missing) return;
    this.loading = name;
    fetch(`${DATA_FOLDER}${DATA_KINDS.music}${SONGS[name].file}`)
      .then((response) => {
        if (!response.ok) throw new Error(`the file wasn't found (${response.status})`);
        return response.arrayBuffer();
      })
      .then((bytes) => ctx.decodeAudioData(bytes))
      .then((buffer) => {
        if (this.buffers.size >= 2) this.buffers.delete(this.buffers.keys().next().value);
        this.buffers.set(name, buffer);
      })
      .catch((err) => {
        SONGS[name].missing = true;
        console.warn(`Couldn't load the song "${name}": ${err.message}`);
      })
      .finally(() => { if (this.loading === name) this.loading = null; });
  },

  // seconds into what's playing, as you hear it now, or null for silence
  seconds() {
    if (!this.now) return null;
    const ctx = Sound.ctx;
    const t = this.now.at + ctx.currentTime - this.now.started - (ctx.outputLatency || 0);
    return Math.max(0, t) % this.now.song.seconds;
  },

  // what instrument `part` of song `name` is up to: { since (seconds since its last note), which, long (seconds), until
  // (seconds to its next), next (that one's which), count (how many it's played) }, or null if it hasn't got that part. with the sound off it goes by the
  // page's clock, so the band never just stops
  note(name, part) {
    const song = SONGS[name];
    const notes = song?.notes?.[part];
    if (!notes?.length) return null;
    const t = (this.now?.name === name ? this.seconds() : (millis() / 1000) % song.seconds) * 1000;
    // the last one that's started, and before the first that's the last of the song before
    let low = 0;
    let high = notes.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (notes[middle][0] <= t) low = middle + 1;
      else high = middle;
    }
    const round = song.seconds * 1000;
    const last = notes[(low - 1 + notes.length) % notes.length];
    const next = notes[low % notes.length];
    return {
      since: (t - last[0] + (low === 0 ? round : 0)) / 1000,
      which: last[1],
      long: (last[2] ?? 0) / 1000,
      until: (next[0] - t + (low === notes.length ? round : 0)) / 1000,
      next: next[1],
      count: low,
    };
  },

  // beats into the song, for dancing to
  beats(name) {
    const song = SONGS[name];
    const t = this.now?.name === name ? this.seconds() : millis() / 1000;
    return (t * (song?.bpm ?? MUSIC_TEMPO)) / 60;
  },
};

// beats a minute to dance to where there's no song
const MUSIC_TEMPO = 96;
