# Sounds

One file per sound (`splash.json` is the splash), listed in `index.json`. NPC voices work the same way in `voices/`, and a name can only be used once across both. Audio files (mp3, wav, ogg) go in `files/`.

Sounds are made in the sound editor, a little synthesiser, so you shouldn't need to edit these files by hand.

## The sound editor

Map editor (**B**), then the Sounds or Voices tab: **New**, or right click one to edit it. Hover over anything for a tip.

- **Make one** buttons make a random sound of a kind (arcade, tunes, drums, choir, combat, magic, sci-fi, things, motors, squishy, birds, beasts, breath, nature, voices). Press until you like one, then adjust it on the **Character** tab.
- The other tabs (Pitch, Volume, Tone & effects, Voice) are the raw synth settings. Right click a slider to reset it.
- **Loop** replays it on every change so you can hear sliders as you drag. The piano plays it at other notes.
- **file** plays an audio file instead, and all the effects still work on it (only the first 20 seconds are used).

## Voices

Any sound can talk: it's played once per syllable, like the babble in old games. Pick one from the Voices make-one buttons, type in the **Say** box to hear it, then give it to an NPC by clicking them with the voice picked, or by right clicking the NPC. NPCs use voices by name, so changing a voice changes every NPC using it.

## Keeping sounds

**Export** downloads every new or changed sound and any new audio files. Put sounds here, voices in `voices/`, audio in `files/`, and add new names to `index.json`.

Renaming or deleting is by hand (the file and `index.json`). Sound blocks using a missing sound show red in the editor.

## Footsteps

The `step-*` sounds are real footsteps, a few takes per surface, picked for each tile on the tile editor's Footsteps tab. They're cut, softened and mixed from recordings released into the public domain (CC0): Fantozzi's Footsteps (qubodup), Sound Effects Pack (OwlishMedia), Different steps on wood, stone, leaves, gravel and mud (TinyWorlds), Water Splash and sand footsteps (Peludo), 100 CC0 SFX #2 and 25 CC0 mud sfx (rubberduck), all on OpenGameArt, and Impact Sounds (Kenney).

## Recorded effects

The frying pan, the bag and menus, birds, crickets and drips are recordings too. Fights, the bow, dubloons, the teleporter and the magic door are designed: synth layers mixed with recordings, and saved as audio files. All the recordings are public domain (CC0) ones: RPG Audio and Impact Sounds (Kenney), 33 metal clang sounds from cast iron pans, 31 pings and metal filing sounds and Steam release sounds (bart), 40 wet towel sounds, 37 hits/punches, 35 wooden cracks/hits/destructions and Liquid Bottle Drink Set (qubodup), 80 CC0 RPG SFX and 100 CC0 metal and wood SFX (rubberduck), 10 Clicks and Switches and 12 Coin Sound Effects (StarNinjas), Fantasy Sound Effects (Vehicle), Door Lock Sounds (Cough-E), Forest bird sounds (pauliuw), Bird chirping sounds and cricket sounds (syncopika), Coin Drop (Vinrax), Pop sounds (EZduzziteh) and Car Sound Effects Pack (GGBotNet), all on OpenGameArt, FX swanee whistle down (v0idation) on Freesound, the Versilian Community Sample Library, VSCO 2 Community Edition and Virtuosity Drums (Versilian Studios) and Body Percussion (sfzinstruments).

`thwack`, `hurt`, `kill` and `swing` have a few takes each (`thwack-2`), and `SOUND_TAKES` in `sound.js` says how many. One is picked each time.

## Enemy cries

The `sqwomp-*` sounds are the noises sqwomps make: `yelp` when hit, `wail` when batted through the air, `growl` when they're after you and `mutter` when they're not. They were made for this game. An enemy's file lists its takes under `cries` (`enemies.js`), and `CRIES` in `enemy.js` sets how often they're heard.

## Things to know

- Browsers block sound until the page is clicked.
- Names are saved lowercase with dashes ("My Sound" becomes `my-sound`).
- Long sounds can stutter in the editor while dragging, since the picture is redrawn from the real sound.
- Loops repeat their random parts exactly, so a longer **Hold** hides the repeat.
- Files only store non-default settings, so changing a default in `SOUND_SETTINGS` (sound.js) changes every sound that left it out.

## File format

```json
{ "pitch": 988, "jump": 5, "jumpAt": 60, "attack": 0, "sustain": 60, "punch": 50, "decay": 220 }
```

Keys are from `SOUND_SETTINGS` in `js/squimble-quest/sound.js` (`attack`, `sustain`, `decay` are fade in, hold, fade out). An audio file one looks like `{ "wave": "file", "file": "door.mp3", "sustain": 900 }`.
