// sound blocks: tiles that play a sound from the library (SOUNDS, sound.js) when you step on them,
// when you press E next to them, or constantly while you're close enough to hear them (loop, for a
// humming machine or a waterfall). you place them from the editor's Sounds tab, which shows every
// sound, and right click one on the map to pick its sound, how it plays and how it moves. the sounds
// themselves are made in the sound editor (soundeditor.js). like warps they don't show while playing,
// unless they're set to be seen (a little sound marker), or put an object on the tile.
//
// a block can move its sound around (SOUND_BLOCK_MOVES): side to side, up and down, past (one way,
// then starting again) or round in a circle, centred on its tile. moving sounds get the doppler
// effect (sound.js), so a loop block going past is a car, a train or a bee flying by. it's only the
// sound that moves: stepping on it and pressing E still go by its tile, so moving is mostly for loops.
// a moving block can carry an object along with its sound (carries), so you see the car going by:
// drawn, lit and shadowed like a standing object (its lights go with it, a car's headlights), but
// never solid and never saved as one. its base sits on the bottom of the block's row, its middle on
// the sound (carried()). an object that faces one way wants a block going that way.
// one going past (the past moves) drives instead of following the clock (drive()): it brakes for the
// car ahead in its lane and for red lights (an object with stopsCars, a traffic light, whose picture
// is on one of those frames) next to a crossing it's coming up to (a tile with "crossing" in its
// name), if it can still stop in time, the way an amber light works. it doesn't stop for people: it
// honks at anyone in its lane ahead (not from the air: only solid ones honk), and one that's solid blocks the way and runs over the player and
// enemies it drives into (runOver()). its sound idles low and quiet when it's stopped.
// everyone's clock is the same (millis()), so a moving block is in the same place in the editor and
// the game.
//
// this file also plays sounds that follow characters: an enemy or npc with a sound (its kind's in
// enemies.js or npcs.js, or its own picked by right clicking it in the editor) loops it from where
// it is while you're in range (updateCharacters()), so something chasing you gets higher as it comes.
//
// and sounds that tiles make: a tile kind with sounds (like lava's bubbling, its "sounds" in tiles.js,
// or its Sounds tab in the tile editor) loops each one from only the closest few tiles of that kind
// you can hear (soundSpots), so a big lake of lava is a few loops, not hundreds (updateTiles()).
//
// each block on a map (map.sounds, saved in the map file):
//   col, row  its tile. one per tile, and it can share the tile with anything else
//   activate  how it plays, a SOUND_BLOCK_ACTIVATE key
//   sound     the name of its sound in SOUNDS. a name that doesn't exist (its file was renamed) is
//             kept, but it's silent and its marker shows red
//   move      how it moves, a SOUND_BLOCK_MOVES key, left out when it's still
//   distance  how far it goes in tiles: the length of its path, or a circle's radius
//   speed     how fast it goes in tiles a second (on average, side to side slows down at the ends)
//   show      true to see its marker while playing
//   carries   an object's name (objects.js) it takes along, left out for none
//
// step blocks share the warps' "only when your tile changes onto it" check (player.stepTile,
// warps.js), so arriving on one or standing still on it doesn't keep setting it off. E blocks use the
// same reach as E warps (closestInReach(), warps.js), and a warp wins if both are in reach
// (INTERACTABLES, interact.js). loop blocks
// play their sound as a loop (seamless, see renderSound()) from when you come into range until you
// leave it (Sound.update() stops it)
//
// where it hooks into the rest of the game:
//   sketch.js    every frame while playing: SoundBlocks.update() (loops), updateTiles(), and checkStep()
//                before Warps.checkStep()
//   interact.js  inReach(), play() on E and drawPrompt()
//   tilemap.js   map.sounds, soundAt(), removeSoundAt(), and resize() dropping blocks cut off
//   mapfile.js   saving and loading "sounds" in map files ({ sound, col, row, activate })
//   editor.js    the Sounds tab places them (Editor.placeSoundBlock()), right click opens edit(),
//                Erase removes them, and drawCursor() draws drawSoundMarker() and drawSoundRange()
//
// known problems:
//   - only the player sets them off. enemies and npcs walking over a step block don't
//   - a step block plays every time you step onto it, with no cooldown, so walking back and forth
//     over it plays it over and over (on top of itself if it's long)
//   - two loop blocks with the same sound near each other play it twice, louder, and they can drift
//     in and out of step. for a big area of sound, one block with a bigger range is better
//   - a loop block's sound has to be loopable to sound good. one with a long fade out will pulse,
//     which is right for some things but not a steady hum (see "loops" atop sound.js)
//   - they're design, so Export saves them in the map file, but a new sound has to be exported too
//     (and added to index.json) or it won't be there after a reload (the block goes red and silent)
//   - a "past" block jumps back to the start of its path when it gets to the end, which you hear as
//     the sound jumping, so give it a distance past where it can be heard (its Heard from) to hide it
//   - a moving one-shot (step or E) plays from wherever it is on its path at the time
//   - a character's sound loops the whole time it's in range, standing still or not, and stops when
//     it's defeated
//   - a tile sound comes from the middle of its closest tiles, so a long thin river of them sounds a
//     little louder off its end than off its side (fewer of them close by), and big patches sound
//     louder than small ones (more spots close by). raise or lower soundSpots to taste
//
// ideas for later:
//   - paths you draw (a list of tiles to go along), for a train on a track
//   - sounds that follow objects or thrown items the same way as characters
//   - a cooldown, or "only once" blocks (a sound the first time you walk somewhere)
//   - letting enemies set off step blocks (a creaky floor that gives them away)
//   - sounds tied to objects (a fire object that crackles), which could reuse this, just placed with
//     the object
//   - blocks bigger than one tile, for an area like a river that's loudest anywhere along it (a tile
//     with sounds does most of this already, see updateTiles())

// how a block plays, and the words for it in the settings box
const SOUND_BLOCK_ACTIVATE = {
  step: 'stepping on it',
  interact: 'pressing E',
  loop: 'constantly nearby',
};

// how a block can move its sound, and the words for it in the settings box
const SOUND_BLOCK_MOVES = {
  still: 'stays still',
  side: 'side to side',
  upDown: 'up and down',
  past: 'past, left to right',
  pastBack: 'past, right to left',
  pastDown: 'past, top to bottom',
  pastUp: 'past, bottom to top',
  circle: 'round in a circle',
};

// what a block that's just been set moving starts with, in tiles and tiles a second
const SOUND_BLOCK_MOVE_DEFAULTS = { distance: 10, speed: 8 };

// the moves a carried object drives along (drive()): which way, axis and +-1
const SOUND_BLOCK_WAYS = {
  past: { axis: 'x', dir: 1 },
  pastBack: { axis: 'x', dir: -1 },
  pastDown: { axis: 'y', dir: 1 },
  pastUp: { axis: 'y', dir: -1 },
};

// how cars drive (drive()), in px, px/s and seconds. accel is speeding up, brake slowing down (it can
// brake twice that hard, which is what "can still stop in time" means). gap is how close it pulls up
// behind the car ahead, lineGap before a red light's crossing, and lightReach how many tiles to the
// side of its lane a light can be. it honks at someone up to honkReach tiles ahead, every honkEvery.
// stopped, its sound plays at idleVolume and idleRate (2 is an octave up), going up to its own as it
// gets to its speed. it runs people over going over hitFrom of its speed, with hit (a weapon's
// settings, weapons.js), whose damage goes down the slower it's going, and its knockback to half
const TRAFFIC = {
  accel: 130,
  brake: 220,
  gap: 10,
  lineGap: 3,
  lightReach: 3,
  horn: 'horn',
  honkReach: 6,
  honkEvery: 2.5,
  idleVolume: 0.2,
  idleRate: 0.5,
  hitFrom: 0.2,
  hit: { damage: 25, knockback: 700, stagger: 0.4, hitStop: 0.08, shake: 7, shakeTime: 0.35, hitSound: 'thwack', killSound: 'kill' },
};

// where a block's sound is at a time (seconds), in world px. it's centred on the block's tile: side
// to side and up and down swing like a pendulum (slowing at the ends, so the pitch glides round
// instead of flipping), past goes one way at a steady speed and starts again, and a circle goes
// round the tile at distance tiles. a still block (or one with no speed or distance) is the middle of
// its tile
function soundBlockPosition(block, time) {
  const x = (block.col + 0.5) * TILE;
  const y = (block.row + 0.5) * TILE;
  const move = block.move ?? 'still';
  const distance = (block.distance ?? 0) * TILE;
  const speed = (block.speed ?? 0) * TILE;
  if (move === 'still' || distance <= 0 || speed <= 0) return { x, y };
  if (move === 'circle') {
    const angle = (speed / distance) * time;
    return { x: x + Math.cos(angle) * distance, y: y + Math.sin(angle) * distance };
  }
  // how far along its path it is, from -distance / 2 to distance / 2. a swing there and back takes
  // as long as going 2 x distance at speed
  // a car (SoundBlocks.drive()) is as far along as it's driven instead
  const swings = move === 'side' || move === 'upDown';
  const driven = swings ? undefined : SoundBlocks.driving.get(block)?.along;
  const along = (swings
    ? -Math.cos((Math.PI * speed * time) / distance) * (distance / 2)
    : ((driven ?? speed * time) % distance) - distance / 2) * (move === 'pastBack' || move === 'pastUp' ? -1 : 1);
  return move === 'side' || move === 'past' || move === 'pastBack' ? { x: x + along, y } : { x, y: y + along };
}

// where a block's carried object is now (SoundBlocks.carried()), its top left tile as fractions: its
// base on the bottom of the block's row, its middle on the sound
function carriedPlace(block, type) {
  const at = soundBlockPosition(block, millis() / 1000);
  return { col: at.x / TILE - type.width / 2, row: block.row + 1 - type.height + (at.y - (block.row + 0.5) * TILE) / TILE };
}

// the tiles it covers there, as a box in world px
function carriedBox(block, type) {
  const { col, row } = carriedPlace(block, type);
  return { x: col * TILE, y: row * TILE, w: type.width * TILE, h: type.height * TILE };
}

// only used in the editor (and for blocks set to be seen)
const SOUND_COLOURS = {
  fill: 'rgba(80, 200, 170, 0.3)', // see-through so the tile shows
  edge: '#50c8aa',
  // the circle showing how far away it can be heard
  range: 'rgba(80, 200, 170, 0.6)',
};

const SoundBlocks = {
  // plays a block's sound from its tile. the block itself is the key, so a loop block can tell whether
  // it's still playing. a missing sound just doesn't play (playSound() gives back null)
  play(block, map) {
    playSound(block.sound, this.where(block, map), block, { loop: block.activate === 'loop' });
  },

  // where a block is, as playSound() wants it. a moving one gives back a place that works out where
  // it is whenever it's read, so Sound.update() hears it move (and bends it with the doppler effect)
  where(block, map) {
    if ((block.move ?? 'still') === 'still') return { x: (block.col + 0.5) * TILE, y: (block.row + 0.5) * TILE, map };
    return {
      get x() { return soundBlockPosition(block, millis() / 1000).x; },
      get y() { return soundBlockPosition(block, millis() / 1000).y; },
      map,
    };
  },

  // the objects moving blocks carry (carries), block => { type, col, row, carried, frame }. kept per
  // block so each is the same thing every frame (lightthings.js keeps things by who they are)
  carrying: new WeakMap(),

  // the objects map's moving blocks carry now, where they are this frame (TileMap.standingObjects())
  carried(map) {
    const list = [];
    for (const block of map.sounds) {
      const type = OBJECT_TYPES[block.carries];
      if (!type || (block.move ?? 'still') === 'still') continue;
      let obj = this.carrying.get(block);
      if (obj?.type !== block.carries) this.carrying.set(block, (obj = { type: block.carries, col: 0, row: 0, carried: true, frame: -1 }));
      if (obj.frame !== frameCount) {
        Object.assign(obj, carriedPlace(block, type));
        obj.frame = frameCount;
      }
      list.push(obj);
    }
    return list;
  },

  // cars: blocks driving what they carry (drive()), block => { along, speed, honk }: px along its path,
  // px/s, and seconds till it can honk again
  driving: new WeakMap(),

  // every frame unless paused, in the editor too (sketch.js): each block going past with an object
  // drives it on (see the top of this file). they all look at where the others are before any move.
  // characters are who it honks at (none in the editor)
  drive(map, dt, characters = []) {
    const now = millis() / 1000;
    const cars = [];
    for (const block of map.sounds) {
      const way = SOUND_BLOCK_WAYS[block.move];
      const type = OBJECT_TYPES[block.carries];
      if (!way || !type || !(block.distance > 0) || !(block.speed > 0)) {
        this.driving.delete(block);
        continue;
      }
      let car = this.driving.get(block);
      // it starts where the clock would have it, full speed
      if (!car) this.driving.set(block, (car = { along: (block.speed * TILE * now) % (block.distance * TILE), speed: block.speed * TILE, honk: 0 }));
      cars.push({ block, type, car, way, box: carriedBox(block, type) });
    }
    // the red lights on the map
    const lights = map.objects.filter((obj) => {
      const type = OBJECT_TYPES[obj.type];
      if (!type?.stopsCars) return false;
      const frame = artFrame(getArt(type.image, 'object', type.name), now) + 1; // art.js
      return frame >= type.stopsCars[0] && frame <= type.stopsCars[1];
    });
    for (const { block, type, car, way, box } of cars) {
      const { axis, dir } = way;
      const [size, cross, crossSize] = axis === 'x' ? ['w', 'y', 'h'] : ['h', 'x', 'w'];
      const front = dir > 0 ? box[axis] + box[size] : box[axis];
      // px from its front to an edge, going its way, and the near edge of something in front
      const ahead = (edge) => (edge - front) * dir;
      const back = (other) => (dir > 0 ? other[axis] : other[axis] + other[size]);
      const inLane = (other, slack = 0) => other[cross] < box[cross] + box[crossSize] + slack && other[cross] + other[crossSize] > box[cross] - slack;
      // how far it can go before it has to have stopped
      let room = Infinity;
      for (const other of cars) {
        if (other.block === block || other.way !== way || !inLane(other.box)) continue;
        const away = ahead(back(other.box));
        if (away >= 0) room = Math.min(room, away - TRAFFIC.gap);
      }
      for (const obj of lights) {
        const type = OBJECT_TYPES[obj.type];
        const light = { x: obj.col * TILE, y: obj.row * TILE, w: type.width * TILE, h: type.height * TILE };
        if (!inLane(light, TRAFFIC.lightReach * TILE)) continue;
        // its far side, if the tile there in this lane is a crossing
        const line = dir > 0 ? light[axis] + light[size] : light[axis];
        const past = Math.floor((line + (dir * TILE) / 2) / TILE);
        const crossing = axis === 'x' ? map.get(past, block.row) : map.get(block.col, past);
        if (!crossing?.name.includes('crossing')) continue;
        // lineGap's slack too, or creeping the last px up to it (frame by frame) it'd give up and go
        const away = ahead(line) - TRAFFIC.lineGap;
        if (away >= car.speed ** 2 / (4 * TRAFFIC.brake) - TRAFFIC.lineGap) room = Math.min(room, away);
      }
      // speeds up to its own, slowing down in time to stop with room to spare, and never past it
      const top = block.speed * TILE;
      const braking = Math.max(Math.sqrt(2 * TRAFFIC.brake * Math.max(0, room)), car.speed - 2 * TRAFFIC.brake * dt);
      car.speed = Math.max(0, Math.min(car.speed + TRAFFIC.accel * dt, top, braking));
      const move = Math.min(car.speed * dt, Math.max(0, room));
      if (dt > 0 && move < car.speed * dt) car.speed = move / dt;
      car.along = (car.along + move) % (block.distance * TILE);

      // its engine's quieter and lower the slower it goes (Sound.update() reads both every frame)
      const voice = Sound.voices.find((v) => v.key === block);
      if (voice) {
        const going = car.speed / top;
        voice.volume = TRAFFIC.idleVolume + (1 - TRAFFIC.idleVolume) * going;
        voice.rate = TRAFFIC.idleRate + (1 - TRAFFIC.idleRate) * going;
      }
      car.honk = Math.max(0, car.honk - dt);
      const inTheWay = type.solid && characters.some((who) => {
        if (who.dead) return false;
        const feet = who.feetBox();
        const away = ahead(back(feet));
        // not someone past what it's stopping for anyway, like people on the crossing at a red light
        return inLane(feet) && away >= 0 && away < Math.min(room, TRAFFIC.honkReach * TILE);
      });
      if (inTheWay && car.honk === 0) {
        playSound(TRAFFIC.horn, this.where(block, map));
        car.honk = TRAFFIC.honkEvery;
      }
    }
  },

  // while playing, after drive(): a solid car going fast enough (TRAFFIC.hitFrom) hits whoever's feet
  // it's on (hitWith() in weapons.js), throwing them forwards and off to whichever side they're on.
  // not again while they're still flying from it (pushedHard(), character.js): enemies have no
  // hitInvincible, so it used to hit them every frame they were under it
  runOver(characters, map) {
    for (const block of map.sounds) {
      const car = this.driving.get(block);
      const type = OBJECT_TYPES[block.carries];
      const going = car && car.speed / (block.speed * TILE);
      if (!type?.solid || !(going > TRAFFIC.hitFrom)) continue;
      const box = carriedBox(block, type);
      const { axis, dir } = SOUND_BLOCK_WAYS[block.move];
      for (const who of characters) {
        const feet = who.feetBox();
        if (!who.hittable() || who.pushedHard() || !boxesOverlap(box, feet)) continue;
        const side = axis === 'x'
          ? Math.sign(feet.y + feet.h / 2 - (box.y + box.h / 2)) || 1
          : Math.sign(feet.x + feet.w / 2 - (box.x + box.w / 2)) || 1;
        this.carHit ??= makeWeapon(TRAFFIC.hit, 'car'); // weapons.js
        const hit = { ...this.carHit, damage: Math.round(this.carHit.damage * going), knockback: this.carHit.knockback * Math.max(0.5, going) };
        hitWith({}, who, hit, axis === 'x' ? Math.atan2(side, dir) : Math.atan2(dir, side));
      }
    }
  },

  // sounds playing from characters, character => its voice (Sound.play()'s), for updateCharacters()
  following: new Map(),

  // every frame while playing: characters (enemies and npcs on this map) with a sound loop it from
  // where they are while you can hear them, like loop blocks. it starts when you come into range
  // (Sound.update() stops it when you leave), and stops when they're gone (defeated, or you've left
  // the map). their feet are where it comes from
  updateCharacters(characters, map) {
    for (const [character, voice] of this.following) {
      if (character.dead || !characters.includes(character) || voice.ended || !Sound.voices.includes(voice)) {
        Sound.stop(voice);
        this.following.delete(character);
      }
    }
    for (const character of characters) {
      if (!character.sound || character.dead || this.following.has(character) || !SOUNDS[character.sound]) continue;
      const at = { get x() { return character.x; }, get y() { return character.y + character.h / 2; }, map };
      if (Sound.volumeAt(at, SOUNDS[character.sound].range) === 0) continue;
      const voice = playSound(character.sound, at, character, { loop: true });
      if (voice) this.following.set(character, voice);
    }
  },

  // tile sounds that are playing, `${tile name} ${sound}` => its spots, each { at, tile, voice }: where
  // it plays from (Sound.update() reads it every frame), which tile that is ('col,row'), and
  // Sound.play()'s voice
  tileSpots: new Map(),

  // every frame while playing: each tile sound (a tile's sounds, tiles.js) loops from the closest few
  // tiles of its kind you can hear (its soundSpots), however many there are. a spot whose tile isn't
  // one of the closest any more moves onto one that is, instead of stopping and starting again, so
  // walking along a lava river is one steady sound. volume and pan glide there (Sound.update()), so
  // the jump doesn't click, and doppler is off because the jump would bend the pitch. spots start as
  // tiles come into range and stop when there aren't enough close ones left
  updateTiles(map) {
    const groups = tileSoundSpots(map, Sound.listener);
    for (const key of new Set([...this.tileSpots.keys(), ...groups.keys()])) {
      const group = groups.get(key);
      const wanted = group?.tiles ?? [];
      // ones that were stopped (you left their range, or the editor opened) start again below if
      // they're still wanted
      const spots = (this.tileSpots.get(key) ?? []).filter((spot) => Sound.voices.includes(spot.voice));
      const free = wanted.filter((tile) => !spots.some((spot) => spot.tile === tile.key));
      const kept = [];
      for (const spot of spots) {
        if (!wanted.some((tile) => tile.key === spot.tile)) {
          const tile = free.shift();
          if (!tile) {
            Sound.stop(spot.voice);
            continue;
          }
          Object.assign(spot.at, { x: tile.x, y: tile.y, map });
          spot.tile = tile.key;
        }
        kept.push(spot);
      }
      for (const tile of free) {
        const at = { x: tile.x, y: tile.y, map };
        const vary = group.type.soundPitchVariety;
        const voice = playSound(group.sound, at, 'tile', {
          loop: true, range: group.range, doppler: 0, volume: group.type.soundVolume, rate: 1 + randomBetween(-vary, vary),
        });
        if (voice) kept.push({ at, tile: tile.key, voice });
      }
      if (kept.length) this.tileSpots.set(key, kept);
      else this.tileSpots.delete(key);
    }
  },

  // while playing: a little marker for each block set to be seen (show), where its sound is. world
  // positions (before camera.end())
  draw(map) {
    for (const block of map.sounds) {
      if (!block.show) continue;
      const { x, y } = this.where(block, map);
      drawSoundSource(x, y, 1);
    }
  },

  // every frame while playing, before Warps.checkStep() (which updates player.stepTile, so this has
  // to look first). plays a step block if the player just stepped onto one.
  // careful: it only reads player.stepTile and never changes it. if Warps.checkStep() ever stops
  // being called (or gets called first) step blocks would play every frame or never
  // multiplayer: only this computer's player sets them off, so you'd never hear another player
  // stepping on one. it'd run for every player on the map, and play wherever the block is
  checkStep(player, map) {
    const [col, row] = feetTile(player, map); // warps.js
    const [lastCol, lastRow] = player.stepTile ?? [];
    if (col === lastCol && row === lastRow) return;
    const block = map.soundAt(col, row);
    if (block?.activate === 'step') this.play(block, map);
  },

  // the closest E block within reach of the feet, or null
  inReach(player, map) {
    return closestInReach(player, map.sounds.filter((block) => block.activate === 'interact'));
  },

  // every frame while playing: starts loop blocks you've just come close enough to hear. a loop never
  // ends by itself, so it only gets started again after Sound.update() has stopped it (you walked out
  // of range, or went to another map). it doesn't run in the editor, so loops stay quiet there
  update(map) {
    for (const block of map.sounds) {
      if (block.activate !== 'loop' || !SOUNDS[block.sound] || Sound.isPlaying(block)) continue;
      if (Sound.volumeAt(this.where(block, map), SOUNDS[block.sound].range) > 0) this.play(block, map);
    }
  },

  // the E over a block you can reach (interact.js). world positions (before camera.end())
  drawPrompt(block) {
    drawKeyPrompt((block.col + 0.5) * TILE, block.row * TILE - 4); // npc.js
  },

  // the settings box for a block (right click it in the editor), in two tabs. Sound: which sound and
  // how it plays. Play tries the picked sound (full volume, not as it'd sound from where the player
  // is), and Edit sound saves the box and opens the sound editor on it. the sound editor then changes
  // the sound itself, so every block using it changes too. Moving: how its sound moves, how far and
  // how fast, and whether it's seen in the game
  edit(block) {
    const soundPicker = pickSound(block.sound);
    const activatePicker = new Picker({
      w: 180,
      choices: Object.keys(SOUND_BLOCK_ACTIVATE),
      value: block.activate,
      label: (how) => SOUND_BLOCK_ACTIVATE[how],
    });
    const movePicker = new Picker({ w: 180, choices: Object.keys(SOUND_BLOCK_MOVES), value: block.move ?? 'still', label: (move) => SOUND_BLOCK_MOVES[move] });
    const distanceField = new NumberField({ w: 60, value: block.distance ?? SOUND_BLOCK_MOVE_DEFAULTS.distance, min: 1, max: 99 });
    const speedField = new NumberField({ w: 60, value: block.speed ?? SOUND_BLOCK_MOVE_DEFAULTS.speed, min: 1, max: 99 });
    const showBox = new Checkbox({ w: 180, value: Boolean(block.show), label: 'see it while playing' });
    const objects = Object.keys(OBJECT_TYPES).filter((name) => !OBJECT_TYPES[name].lightMarker);
    const carriesPicker = new Picker({ w: 180, choices: ['', ...objects], value: block.carries ?? '', label: (name) => name || 'nothing' });
    FormBox.open({
      title: 'Sound block',
      hint: 'Click a choice for the full list, or its arrows to step',
      confirmLabel: 'Save',
      tabs: [
        {
          label: 'Sound',
          rows: [
            { label: 'Sound', field: soundPicker },
            { label: 'Plays by', field: activatePicker },
            { label: '', field: new Button({ w: 180, label: '▶  Play', style: 'editor', onClick: () => SOUNDS[soundPicker.value] && Sound.preview(SOUNDS[soundPicker.value]) }) },
            {
              label: '',
              field: new Button({
                w: 180, label: 'Edit sound', style: 'editor',
                onClick: () => {
                  // confirm first, so the block keeps the sound picked here, then open that sound
                  FormBox.confirm();
                  if (SOUNDS[block.sound]) SoundEditor.open(block.sound); // soundeditor.js
                },
              }),
            },
          ],
        },
        {
          label: 'Moving',
          rows: [
            { label: 'Moves', field: movePicker },
            { label: 'Distance', field: distanceField, after: 'tiles' },
            { label: 'Speed', field: speedField, after: 'tiles a second' },
            { label: 'Seen', field: showBox },
            { label: 'Carries', field: carriesPicker, tip: 'An object that goes along with the sound, like a car going by. It moves with it and its lights go too. Going past, it drives: it stops for the one ahead and red traffic lights, and if it\'s solid it blocks the way and runs people over' },
          ],
        },
      ],
      // read from the fields themselves, since the buttons' (undefined) values are in the list too
      onConfirm: () => {
        Object.assign(block, { sound: soundPicker.value, activate: activatePicker.value });
        // a still block doesn't keep a distance or speed, so its line in the map file stays short
        if (movePicker.value === 'still') {
          delete block.move;
          delete block.distance;
          delete block.speed;
        } else {
          Object.assign(block, { move: movePicker.value, distance: distanceField.value, speed: speedField.value });
        }
        if (showBox.value) block.show = true;
        else delete block.show;
        if (carriesPicker.value && movePicker.value !== 'still') block.carries = carriesPicker.value;
        else delete block.carries;
      },
    });
  },
};

// the closest tiles for each tile sound to play from (updateTiles()), as `${tile name} ${sound}` =>
// { type, sound, range, tiles }. range is in tiles (the tile's soundRange, or the sound's own), and
// tiles are the type's soundSpots closest ones in range of the listener, closest first, each
// { key: 'col,row', x, y, away } (its middle, and how far that is, in world px). it only looks at
// tiles close enough to hear.
// shortcut: scans a square as wide as the longest range every frame, 101 x 101 tiles at the most
// (50). fine for a few tile sounds, keep a list of each kind's tiles per map if it ever shows up
function tileSoundSpots(map, listener) {
  const groups = new Map();
  if (!listener || listener.map !== map) return groups;
  // a silent tile would be stopped by Sound.update() and started again every frame
  const heard = (type, sound) => SOUNDS[sound] && type.soundVolume > 0;
  let reach = 0;
  for (const type of Object.values(TILE_TYPES)) {
    for (const sound of type.sounds ?? []) {
      if (heard(type, sound)) reach = Math.max(reach, type.soundRange || SOUNDS[sound].range);
    }
  }
  if (reach === 0) return groups;
  const firstCol = Math.max(map.left, map.colAt(listener.x - reach * TILE));
  const lastCol = Math.min(map.left + map.cols - 1, map.colAt(listener.x + reach * TILE));
  const firstRow = Math.max(map.top, map.rowAt(listener.y - reach * TILE));
  const lastRow = Math.min(map.top + map.rows - 1, map.rowAt(listener.y + reach * TILE));
  for (let row = firstRow; row <= lastRow; row++) {
    for (let col = firstCol; col <= lastCol; col++) {
      const type = map.get(col, row);
      if (!type?.sounds) continue;
      const x = (col + 0.5) * TILE;
      const y = (row + 0.5) * TILE;
      const away = Math.hypot(x - listener.x, y - listener.y);
      for (const sound of type.sounds) {
        if (!heard(type, sound)) continue;
        const range = type.soundRange || SOUNDS[sound].range;
        if (away >= range * TILE) continue;
        const key = `${type.name} ${sound}`;
        if (!groups.has(key)) groups.set(key, { type, sound, range, tiles: [] });
        groups.get(key).tiles.push({ key: `${col},${row}`, x, y, away });
      }
    }
  }
  for (const group of groups.values()) {
    group.tiles = group.tiles.sort((a, b) => a.away - b.away).slice(0, group.type.soundSpots);
  }
  return groups;
}

// a Picker (formbox.js) of every sound in SOUNDS with its shape, starting on `value`. none adds null
// at the start, shown as "none". a missing sound stays in the list so opening a box doesn't quietly
// change it. sound blocks and the weapon editor's Sound tab use it (weaponeditor.js)
function pickSound(value, none = false) {
  const names = Object.keys(SOUNDS);
  if (value && !SOUNDS[value]) names.push(value);
  return new Picker({
    w: 180,
    choices: none ? [null, ...names] : names,
    value,
    label: (name) => (name === null ? 'none' : SOUNDS[name] ? name : `${name} (missing)`),
    art: drawSoundChoice,
  });
}

// the same for a tile's sounds (tileeditor.js): tick any number of them in a list that drops down
// (MultiPicker in formbox.js)
function soundMultiPicker(value) {
  return new MultiPicker({
    w: 180,
    choices: [...new Set([...Object.keys(SOUNDS), ...(value ?? [])])],
    value,
    empty: null,
    label: (name) => (SOUNDS[name] ? name : `${name} (missing)`),
    art: drawSoundChoice,
  });
}

// a sound's shape in a picker or its list (size px square at x, y). nothing for none or a missing one
function drawSoundChoice(name, x, y, size) {
  if (!SOUNDS[name]) return;
  stroke(SOUND_COLOURS.edge);
  strokeWeight(1);
  drawSoundShape(SOUNDS[name], x, y, size, size);
}

// a little sound marker: a dot with two sound waves coming off it, at x, y in world px, size 1 is
// about half a tile. for blocks set to be seen, and moving blocks in the editor
function drawSoundSource(x, y, size) {
  noStroke();
  fill(SOUND_COLOURS.edge);
  circle(x, y, 7 * size);
  noFill();
  stroke(SOUND_COLOURS.edge);
  strokeWeight(1.5 * size);
  for (const r of [10, 16]) {
    arc(x, y, r * size, r * size, -0.7, 0.7);
    arc(x, y, r * size, r * size, Math.PI - 0.7, Math.PI + 0.7);
  }
}

// the editor's marker for a block: a see-through green tile (red if its sound is missing) with its
// wave on it, an E if it plays with E, or "loop" if it loops. a moving block also shows its path
// and where its sound is right now. px is one screen pixel (Editor.drawCursor() in editor.js)
function drawSoundMarker(block, px) {
  if ((block.move ?? 'still') !== 'still') drawSoundPath(block, px);
  const x = block.col * TILE;
  const y = block.row * TILE;
  const sound = SOUNDS[block.sound];
  fill(SOUND_COLOURS.fill);
  stroke(sound ? SOUND_COLOURS.edge : WARP_COLOURS.broken);
  strokeWeight(2 * px);
  rect(x + px, y + px, TILE - 2 * px, TILE - 2 * px, 3);
  if (sound) {
    noFill();
    stroke(255);
    strokeWeight(1.5 * px);
    drawWaveShape(sound.wave, x + 6, y + 6, TILE - 12, TILE - 12);
  }
  if (block.activate === 'step') return;
  noStroke();
  fill(255);
  setText(block.activate === 'interact' ? 10 : 7, BOLD, RIGHT, TOP);
  text(block.activate === 'interact' ? 'E' : 'loop', x + TILE - 3, y + 2);
}

// a moving block's path (a line or a circle round its tile, see-through) and its sound where it is
// now, moving along it
function drawSoundPath(block, px) {
  const x = (block.col + 0.5) * TILE;
  const y = (block.row + 0.5) * TILE;
  const distance = (block.distance ?? 0) * TILE;
  noFill();
  stroke(SOUND_COLOURS.range);
  strokeWeight(2 * px);
  if (block.move === 'circle') circle(x, y, distance * 2);
  else if (block.move === 'side' || block.move === 'past') line(x - distance / 2, y, x + distance / 2, y);
  else line(x, y - distance / 2, x, y + distance / 2);
  const now = soundBlockPosition(block, millis() / 1000);
  drawSoundSource(now.x, now.y, 1);
}

// a circle showing how far away a block can be heard, for the one under the mouse in the editor. it's
// where the sound fades to nothing, measured from where the sound is (the tile's middle, or along
// its path) to the player's feet. the sound's already pretty quiet well before the edge, since the
// fade is squared (Sound.volumeAt())
function drawSoundRange(block, px) {
  const sound = SOUNDS[block.sound];
  if (!sound) return;
  const at = soundBlockPosition(block, millis() / 1000);
  noFill();
  stroke(SOUND_COLOURS.range);
  strokeWeight(1.5 * px);
  circle(at.x, at.y, sound.range * TILE * 2);
}
