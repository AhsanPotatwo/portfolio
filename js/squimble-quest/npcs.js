// the npc catalogue: friendly characters and what they say. each kind is a file in
// assets/squimble-quest/npcs/, like npcs/villager.json, listed in npcs/index.json (datafiles.js).
// works like enemies.js. you place them in the editor's NPCs tab, and press E to talk to them
// (dialogue.js).
//
// ============================== how to make an npc ==============================
//
// make a file named after it in npcs/ (copying one that's close is easiest), with only the settings
// that are different from NPC_DEFAULTS, and add its name to npcs/index.json. npcs/baker.json could be:
//   { "label": "Baker", "dialogue": ["Fresh bread!", "Want some?"], "colour": "#e8c07d" }
//
//   label                  their name in the text box
//   folder                 the folder they're in on the editor's NPCs tab, like "Market/Band" (editor.js)
//   dialogue               lines shown one after another, E goes to the next one. one on a map with an empty list of
//                          its own can't be talked to
//   mutters                lines they say to themselves now and then, floating over their head (chatter.js).
//                          ["Too hot.", "Too cold."] in the list is one after the other
//   chats                  talks they have with somebody else when they're close by, floating too, each
//                          { "with": "chat-inn-right", "lines": [...] }, taking turns with them, this one first. with
//                          a "when", like "vend", only while this one's doing that
//   voice                  the voice (VOICES in sound.js, from voices/) they say their lines
//                          with, babbling a syllable at a time as the words type out. make one in
//                          the editor's Voices tab. each one on a map can have its own instead: right
//                          click it in the editor, or pick a voice and click it. null is silent
//   sound                  a sound's name (SOUNDS) it loops wherever it goes while you're in range,
//                          like a jingling cart. each spawn can pick its own. null is silent
//   width, height          body size in px
//   feetWidth, feetHeight  the bit at the bottom that bumps into walls
//   printSize              how big its footprints are, times the squimble's, 0 for none, or null to go by feetWidth
//   speed                  px/s, if their ai walks
//   colour, outline        placeholder colours
//   image                  their picture standing still (art.js: a file, or a sheet of frames and
//                          directions), instead of the placeholder. drawn at its own size on their feet
//   walkImage, attackImage, hurtImage, rollImage  what they show while doing that, each falling back
//                          to image (characterArt() in character.js)
//   look                   what they look like, built from parts, instead of image, like
//                          { "parts": { "body": "squimble-body", "eyes": "squimble-eyes" } }. each one
//                          on a map can have its own: right click it in the editor (looks.js)
//   portrait               the picture in the text box, like "assets/squimble-quest/npcs/baker.png",
//                          stretched to a square. a sheet of frames plays while the box is open (a
//                          face talking). without one they get a placeholder face
//   does                   something to get on with (townsfolk.js): a job or hobby out of FOLK_DOINGS, like "sweep",
//                          or "stroll", "tag" or "trail". faces is the way it faces while it's at it ("down", "up",
//                          "left" or "right"), stands how far off the middle of its tile it is, [x, y] px, sells
//                          what it holds up to show (a FOLK_TOOLS name), trails the npc it tags along behind, and seat how
//                          high what it's sat on is, art px
//   lantern                true to carry a lantern about after dark
//   passes                 true if nobody bumps into it, so it's never in the way
//   talkRange              how close you have to be to talk to it, px, or null for the usual (TALK_RANGE)
//   ai                     an ENEMY_AIS name, same as an enemy's (enemies.js). null just stands
//                          still. something like wandering around would be a new one there
//
// each one on a map can have its own of most of that, picked in the editor (NPC_OWN), and a whole day of where it goes
// and what it does there (routines.js, planned with dayplanner.js), so one kind can be as many people as you like.
//
// npcs are Characters (character.js), so walking, walls and facing already work. the player's attacks
// only hit enemies. later on: choices, quests or shops, which would be new settings here that
// dialogue.js deals with
//
// ====================================================================================

const NPC_DEFAULTS = {
  folder: null,
  label: '???',
  dialogue: ['...'],
  mutters: [],
  chats: [],
  voice: null,
  sound: null,
  width: 28,
  height: 56,
  feetWidth: 24,
  feetHeight: 14,
  printSize: null,
  speed: 80,
  // how much of a shove it takes, same as an enemy's (enemies.js). 0 so you can't hose them around the map
  knockbackTaken: 0,
  // Character needs these, even though nothing hurts npcs yet
  maxHealth: 100,
  weapon: null,
  colour: '#7bd88f',
  outline: '#2f6b3c',
  hurtColour: '#ffffff',
  hurtFlashTime: 0.15,
  image: null,
  walkImage: null,
  attackImage: null,
  hurtImage: null,
  rollImage: null,
  portrait: null,
  does: null,
  faces: 'down',
  stands: null,
  sells: null,
  trails: null,
  seat: 0,
  lantern: false,
  passes: false,
  talkRange: null,
  ai: null,
  // what it looks like, from parts (looks.js), or null to use image
  look: null,
};

// filled in from the npc files (bottom of this file)
const NPC_TYPES = {};

// what one on a map can have instead of its kind's, kept with it in the map file (its voice, sound and look too). each
// says whether a value's any good, and gives it back tidied or undefined
const NPC_OWN = {
  name: (v) => (typeof v === 'string' && v.trim() ? v : undefined),
  dialogue: (v) => (Array.isArray(v) ? v.map(String) : undefined),
  mutters: (v) => (Array.isArray(v) ? v : undefined),
  chats: (v) => (Array.isArray(v) ? v.filter((chat) => typeof chat?.with === 'string' && Array.isArray(chat.lines) && chat.lines.length) : undefined),
  lantern: (v) => (typeof v === 'boolean' ? v : undefined),
  pace: (v) => (Number.isFinite(v) ? Math.min(2, Math.max(0.3, v)) : undefined),
  day: (v, who) => (v === undefined ? undefined : tidyDay(v, who)), // routines.js
};

// just those settings out of a spawn, for the map file (mapfile.js)
const npcOwn = (spawn) => Object.fromEntries(Object.keys(NPC_OWN).filter((key) => spawn[key] !== undefined).map((key) => [key, spawn[key]]));

// defineType() and checkAi() are in utils.js and enemies.js
function defineNpc(name, settings) {
  defineType(NPC_TYPES, NPC_DEFAULTS, 'npc', name, settings);
  NPC_TYPES[name].ai = checkAi(NPC_TYPES[name].ai, `the npc "${name}"`);
}

// ---------- the npc files ----------

// every kind of npc loads once at the start, before the maps (datafiles.js)
DataFiles.register('npc', {
  define: defineNpc,
  // colours, pictures and portraits (utils.js), then pictures from looks (looks.js)
  loaded: () => {
    prepareArt(NPC_TYPES, 'npc');
    giveLooks(NPC_TYPES);
  },
});
