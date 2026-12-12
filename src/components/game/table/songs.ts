/**
 * A chiptune song for every Sector, and the title theme (owner, 2026-12-05: "make a chiptune song that matches the vibe
 * of each sector and its art"). Each is written by hand from its Sector's illustration and flavor text, and from the
 * lore where it says something (thenomnomicon.com, Lore): its tempo, mode, instruments, beat, melody and the sounds of
 * the place. `audio.ts` plays them.
 *
 * Notation:
 * - `melody`: one token an eighth note (two steps), bars split by `|` for reading. A number is a degree of `scale` from
 *   the key (0 the tonic; 7 an octave up in a seven-note scale; -1 the note under the tonic), `#`/`b` raise or lower it a
 *   semitone, `_` holds the note before, `.` is a rest, `a:b` two sixteenths.
 * - `bass` and layer patterns: one character a step (16 a bar, or 12 in 6/8). In the bass, a digit is scale steps above
 *   the bar's chord root (0 root, 2 third, 4 fifth), `o` its octave, `.` nothing. In an `arp`/`roll` layer a digit picks
 *   a chord tone (0 root, 1 third, 2 fifth, 3 octave, 4 the tenth); a `stab` plays the chord on `x` (softer on `o`); a
 *   `pad` holds the chord through each bar.
 * - `kit`: a drum's hits, one character a step (`x` hard, `o` soft).
 */
import type { FoleyKey } from "./voices";

export type Wave = "sq" | "p25" | "p12" | "tri" | "saw" | "sine";
export type DrumKey = "kick" | "low" | "mid" | "high" | "shaker" | "clap" | "block" | "snare" | "hat" | "metal" | "timp" | "cowbell" | "k808";
export type Layer = { kind: "arp" | "roll" | "stab" | "pad"; wave: Wave; vol: number; pattern?: string; oct?: number };
export type Song = {
  name: string;
  bpm: number;
  /** Steps a bar: 16 (4/4) or 12 (6/8). */
  steps?: 12 | 16;
  /** The bass's key note (MIDI); the lead plays two octaves up unless `lead.oct` says otherwise. */
  root: number;
  scale: number[];
  /** Eight bars, a chord a bar, as scale degrees. */
  chords: number[];
  swing?: number;
  /** `pluck`: each note struck and let ring (Rain Master's banjo). */
  lead: { wave: Wave; vol: number; oct?: number; vib?: number; slide?: boolean; echo?: boolean; staccato?: boolean; pluck?: boolean };
  /** The tune on another instrument in some parts (Dock City Market's world tour: a different one every eight bars). */
  leadBy?: Partial<Record<Section, Song["lead"]>>;
  melody: string;
  /** The chorus: a second melody, over its own eight chords, for the middle part (else the theme a fourth up). */
  melodyB?: string;
  chordsB?: number[];
  bass: { wave: Wave; vol: number; pattern: string };
  layers?: Layer[];
  kit: Partial<Record<DrumKey, string>>;
  /**
   * `hot`: no slow build: two bars of the whole band playing the chorus's hook, then the theme (the title theme;
   * owner, 2026-12-06: "it starts out way too slow and lacks main character energy").
   */
  hot?: boolean;
  /**
   * `rise`: four bars building up (a kick, then the rolling bass, a snare roll quickening, a sweep rising) and then the
   * hook, the chorus, with everything (the title theme; owner, 2026-12-07: "the main theme comes in a little hot in the
   * menu, lead up to it a little").
   */
  rise?: boolean;
  /** The song's loudness trim, so every song plays as loud as the others (measured; 1 when not set). */
  gain?: number;
  /**
   * The rock band (owner, 2026-12-06, after NomNom's own videos), chosen per song from its Sector's vibe sheet
   * (docs/nomnom/SECTOR_VIBES.md): `always` from the first bar, `drop` for the second theme and the chorus, none for
   * the quiet, eerie and gentle places.
   */
  band?: "always" | "drop" | "chorus";
  /**
   * A touch of other styles (owner, 2026-12-06: "make the music a little phonky, a little 80's hair metal, a little
   * 80's/90's thrash metal"), each added on top of the song: `phonk` an 808 cowbell riff, a gliding 808 sub bass and
   * hi-hat rolls; `glam` a screaming lead guitar doubling the tune in the big parts and a gated snare; `thrash`
   * palm-muted sixteenth chugs and double kick wherever the band plays. The phonk leans Brazilian (the owner's
   * reference, "Most Viral Phonk/Funk 2026"): a distorted 808 and a hard kick under the cowbell. `tribal`, for the Lost
   * Sands (the owner's references: Beats Antique's "Dope Crunk", and Desert Dwellers, "psychedelic downtempo and world
   * bass"): a slow crunk beat (kick and a big clap on the half), darbuka hand drums, a didgeridoo drone and a deep
   * wobbling sub bass. For The Hunger's jungle (the owner's references, measured 2026-12-06): `psy`, after Astrix's
   * "Deep Jungle Walk" (138 bpm, a kick on every beat and a rolling bass on the three sixteenths between, the bass on
   * F, A and C, open hats on the off-beats); `acid`, after an acid-jungle breakbeat (160 bpm, a broken beat, kick on
   * 1 and the "and" of 3, snare on 2 and 4 with ghost notes, and a squelching 303 line on F, C and A). For the Sunken
   * Harbor's docks (the owner's reference, "The Pirate Child: Epic Pirate Shanty x Hard Techno x Drill Bass Drop",
   * measured 2026-12-07: 138 bpm, C dorian on C and F): `techno`, a hard kick on every beat, a dark rolling bass on the
   * off-beats, open hats between, claps on 2 and 4; `drill`, the drop in the big parts: half time, a gliding 808, a
   * snare on the third beat, hi-hat triplet rolls. `deep`, for The Dark and Deep (the owner's reference, "Deep Techno
   * with Underwater Ambient Sounds of Whales and Bubbles", measured 2026-12-07: 127 bpm, very dark): a soft kick on every
   * beat, a muffled bass rolling on the sixteenths between, far-off hats, bubbles rising, a whale calling.
   */
  style?: ("phonk" | "glam" | "thrash" | "tribal" | "psy" | "acid" | "techno" | "drill" | "deep")[];
  /**
   * The sounds of the place (owner, 2026-12-08, the vibe chart): each a sound from voices.ts `FOLEY`, on the steps of a
   * bar marked `x` in `at`, every `every` bars (from bar `offset`), in the parts listed (all but the intro and outro
   * when not given), at `vol` (1 = as made).
   */
  /**
   * How the song starts (owner, 2026-12-08: "none of the songs should start the same or have exactly the same sounds,
   * similar to a degree, but all distinct and unique to that sector"): four bars of only the place's `foley`, the
   * `drums` alone, the `bass` alone, a swelling chord (`pad`), or the `lead` alone; or `cold`, straight into the theme.
   */
  intro?: "place" | "drums" | "bass" | "pad" | "lead" | "cold";
  /**
   * The band's riff, the song's own (owner, 2026-12-08: a riff "needs to only be in one song"): its hits in the second
   * theme (`verse`) and in the chorus, one or two bars of steps. A capital letter rings (held to the next hit), a small
   * one is a palm-muted chug, "." is a rest; the letter is the chord's step up from the bar's chord (a/A: the chord).
   */
  riff?: { verse: string; chorus: string };
  /**
   * The song's own drum fill into each new part (owner, 2026-12-08: no song repeats another's parts): the last steps of
   * a part's last bar, s snare, m/l/h toms, b block, x clap, k kick, "." rest; a capital hits harder.
   */
  fill?: string;
  /**
   * The song's own groove for its style, so no two songs of a style play the same pattern: `bell` the phonk cowbell
   * riff (two bars) and `bellTones` the order it walks the chord; `kick`, `clap`, `hat`, `doum`, `tek` the desert
   * groove, `drone` its didgeridoo; `roll` and `rollBig` the techno bass roll; `dkick` the thrash double kick.
   */
  groove?: { bell?: string; bellTones?: number[]; kick?: string; clap?: string; hat?: string; doum?: string; tek?: string; drone?: boolean; roll?: string; rollBig?: string; dkick?: string };
  /** The bridge: the lead's tune in the break (a few bars, cycled), so the break is a part of its own, not a gap. */
  bridge?: string;
  /** The chorus's own bass line (a bar of steps, as `bass.pattern`); else the verse's. */
  bassB?: string;
  /** The chorus's own beat (as `kit`); else the verse's. */
  kitB?: Partial<Record<DrumKey, string>>;
  /** The song's own drum tuning (1 = as made): no two songs' kits sound exactly alike. */
  kitTune?: number;
  /** The song's own order of parts after its intro, played once as written, then the outro (else the shared cycle). */
  form?: [Section, number][];
  /** `bar`: only on that bar of each of its sections (0 = the first), for a sound that happens once, like an ending. */
  foley?: { sound: FoleyKey; at: string; every?: number; offset?: number; parts?: Section[]; vol?: number; bar?: number }[];
};

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const MIXO = [0, 2, 4, 5, 7, 9, 10];
const LYDIAN = [0, 2, 4, 6, 7, 9, 11];
const PHRYGIAN = [0, 1, 3, 5, 7, 8, 10];
const HARMONIC = [0, 2, 3, 5, 7, 8, 11];
const PHRYG_DOM = [0, 1, 4, 5, 7, 8, 10];

export const SONGS: Record<number, Song> = {
  // ---- Mt. City ----
  // Belmonti's Arcanum (vibe sheet: SECTOR_VIBES.md): a hidden study at night, a crystal glowing under glass, an arcane
  // ring, spellbooks; "secrets of the deep past"; discard to draw. Owner, 2026-12-08: "artificer tinkering with the
  // void, teleporting, building with magic, aether punk"; the first rewrite "not much changed". Aether punk: the music
  // box waltz is the machine's heart, and the machine runs. It starts with the workshop alone (the clock, the void
  // humming, something teleporting in); then a clanking 6/8 engine of a beat, a gritty saw arpeggio turning like gears,
  // and the band crashing in for the chorus.
  108: {
    name: "Secrets of the Deep Past", gain: 1.1, bpm: 100, steps: 12, root: 45, scale: HARMONIC, chords: [0, 0, 3, 3, 5, 5, 4, 4], band: "drop", riff: { verse: "A.ab.aA.ab.c", chorus: "A..eA.A..dA." }, intro: "place", fill: "..h.ml", form: [["A", 8], ["A2", 8], ["B", 8], ["break", 4], ["A", 8], ["A2", 8], ["B", 8], ["break", 4], ["A2", 8], ["B", 8], ["B", 8]], kitTune: 1.14,
    lead: { wave: "p12", vol: 0.06, vib: 0.25, echo: true },
    melody: "4 _ 2 0 2 4 | 6 _ _ 5 4 _ | 5 _ 3 1 3 5 | 7 _ _ _ . . | 7 _ 5 2 5 7 | 9 _ 7 5 4 _ | 4 6 8 _ 6 _ | 6 _ 4 2 0 _",
    melodyB: "9 _ 8 7 8 9 | 7 _ _ _ . . | 9 _ 7 5 7 9 | 12 _ _ _ . . | 7 _ 4 2 4 7 | 9 _ 7 _ 4 _ | 6 _ 8 _ 11 _ | 13 _ _ _ . .",
    bridge: "0 _ 1 2 3 4 | 5 _ _ 4 _ _ | 3 _ 5 7 10 _ | 8 _ _ 6 _ _",
    chordsB: [5, 5, 3, 3, 0, 0, 4, 4],
    bass: { wave: "saw", vol: 0.2, pattern: "0..0..4..0.." },
    bassB: "0..4.20..4.2",
    layers: [
      { kind: "roll", wave: "sine", vol: 0.05, oct: 3, pattern: "0.1.2.3.2.1." },
      { kind: "arp", wave: "saw", vol: 0.02, oct: 1, pattern: "012102012102" },
    ],
    kit: { kick: "x.....x.....", snare: "...x.....x..", metal: "..o..o..o..o", hat: ".o.o.o.o.o.o" },
    kitB: { kick: "x..x..x..x..", snare: "...x.....xxx", metal: "x.o.o.x.o.o.", hat: ".x.x.x.x.x.x" },
    foley: [
      { sound: "tick", at: "x.....x.....", parts: ["intro", "A", "A2", "B", "break", "outro"], vol: 0.6 },
      { sound: "tock", at: "...x.....x..", parts: ["intro", "A", "A2", "B", "break", "outro"], vol: 0.6 },
      { sound: "voidHum", at: "x...........", every: 2 },
      { sound: "teleport", at: "......x.....", every: 4, offset: 1, parts: ["intro", "A", "A2", "B", "break"] },
      { sound: "tinker", at: "x...........", every: 4, offset: 3 },
      { sound: "aetherVent", at: ".........x..", every: 8, offset: 6 },
    ],
  },
  // Cliffview Labs: a white research tower on a sea cliff, cold blue and clean; "premiere device research facility…
  // a VERY thorough resumé"; Artifacts and Mods cheaper. Owner, 2026-12-08: go with the pitch, clean lab synthwave, no
  // phonk. A running arpeggiator and a square lead that climbs like an experiment working; sonar pinging, a printer
  // chattering out results, the sea wind on the cliff. No band.
  109: {
    name: "Premiere Research", gain: 2.5, bpm: 118, root: 41, scale: LYDIAN, chords: [0, 0, 1, 1, 5, 5, 4, 1], intro: "pad", fill: "....SsSs", form: [["A", 8], ["B", 8], ["A2", 8], ["break", 4], ["A", 8], ["B", 8], ["A2", 8], ["B", 8], ["A2", 8]], kitTune: 1.22,
    lead: { wave: "sq", vol: 0.045, echo: true },
    melody: "0 2 4 6 7 _ 6 4 | 5 _ 4 _ 1 _ . . | 1 3 5 7 8 _ 7 5 | 6 _ 5 _ 3 _ . . | 5 _ 7 _ 9 _ 7 5 | 7 _ 5 _ 2 _ . . | 4 _ 6 _ 8 _ 6 _ | 8 _ 9 _ 10 _ 7 _",
    melodyB: "8 _ 6 _ 4 _ 6 8 | 9 _ 8 _ 6 _ . . | 9 _ 7 _ 5 _ 7 9 | 11 _ 9 _ 7 _ . . | 7 _ 9 _ 11 _ 9 7 | 8 _ 7 _ 4 _ . . | 8 _ 10 _ 12 _ 10 8 | 7 _ _ _ . . . .",
    bridge: "0:2 4:6 7 _ 6:4 2:0 1 _ | 2:4 6:7 9 _ 7 _ . . | 1:3 5:7 8 _ 7:5 3:1 2 _ | 3:5 7:8 10 _ 9 _ 8 _",
    chordsB: [4, 4, 5, 5, 0, 0, 1, 1],
    bass: { wave: "tri", vol: 0.32, pattern: "0...0...0.4.0..." },
    bassB: "0...4...0.0.4.2.",
    layers: [{ kind: "arp", wave: "p25", vol: 0.03, oct: 2, pattern: "0124012401240124" }],
    kit: { kick: "x...x...x...x...", hat: "..x...x...x...x.", block: "...........x..x." },
    kitB: { kick: "x...x...x..xx...", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", block: "...x.......x..x." },
    foley: [
      { sound: "sonar", at: "x...............", every: 2, parts: ["intro", "A", "A2", "B", "break"] },
      { sound: "printer", at: "........x.......", every: 4, offset: 2 },
      { sound: "seaWind", at: "x...............", every: 8, offset: 5, parts: ["intro", "A", "A2", "B", "break", "outro"] },
    ],
  },
  // Dino Mart: an overgrown storefront, neon OPEN and DINO MART signs, warm orange through the vines; "Mt. City's
  // one-stop-shop for all things DINO!"; Dinos +1 heart. Owner, 2026-12-08: go with the pitch: a shop jingle you can't
  // get out of your head, bright city pop, the glam guitar only on the big chorus. The shop door chimes, the register
  // rings, a dino roars in the aisles.
  110: {
    name: "All Things Dino", gain: 1.7, bpm: 128, root: 43, scale: MAJOR, chords: [0, 4, 5, 3, 0, 4, 3, 4], band: "drop", riff: { verse: "A.a.a.A.a.A.a.a.", chorus: "A.a...a.A.a...a." }, intro: "lead", fill: "S..S.mlL", form: [["A", 8], ["B", 8], ["break", 4], ["A2", 8], ["B", 8], ["A", 8], ["B", 8], ["break", 4], ["A2", 8], ["A", 8], ["B", 8]], kitTune: 1.06,
    lead: { wave: "sq", vol: 0.05, vib: 0.1 },
    melody: "4 4 2 _ 7 _ . . | 6 6 4 _ 8 _ . . | 7 _ 5 _ 4 _ 2 _ | 3 _ 4 _ 5 _ . . | 4 4 2 _ 7 _ . . | 6 6 4 _ 9 _ 8 _ | 7 _ 6 _ 5 _ 4 3 | 4 _ 0 _ . . . .",
    melodyB: "7 _ 7 _ 8 _ 9 _ | 10 _ _ _ 9 _ 7 _ | 7 _ 7 _ 8 _ 9 _ | 7 _ _ _ 4 _ . . | 10 _ 10 _ 9 _ 8 _ | 7 _ _ _ 5 _ 3 _ | 4 _ 5 _ 6 _ 8 _ | 7 _ _ _ . . . .",
    bridge: "4 _ 3 _ 4 _ 7 _ | 6 5 _ _ 4 _ . . | 2 3 4 _ 5 _ 4 _ | 6 _ _ _ . . 4:5 6:7",
    chordsB: [3, 3, 0, 0, 3, 3, 4, 4],
    bass: { wave: "tri", vol: 0.34, pattern: "0.0.4.0.0.0.4.o." },
    bassB: "0.4.0.4.5.4.3.o.",
    layers: [{ kind: "stab", wave: "sq", vol: 0.03, oct: 1, pattern: "..x...x...x...x." }],
    kit: { kick: "x.......x.x.....", snare: "....x.......x...", low: "x...............", block: "..x.......x....." },
    kitB: { kick: "x...x...x...x...", snare: "....x..x....x...", low: "x.......x.......", block: "..x...x...x...x." },
    foley: [
      { sound: "doorChime", at: "x...............", every: 8, parts: ["intro", "A", "A2"] },
      { sound: "register", at: "............x...", every: 4, offset: 3 },
      { sound: "dinoRoar", at: "x...............", every: 8, offset: 7, parts: ["A", "A2", "B"] },
    ],
  },
  // Zoe's Garage: a blue workshop, a neon ZOE'S sign, a satellite dish, machines on the bench; "You break it, I remake
  // it; for a couple Nomicrons"; Artifacts back from the Discard. Owner, 2026-12-08: "power tools, machines stuttering
  // to life, explosions"; the first rewrite "not enough changed, sounds too much like other songs ... the engine needs
  // to sound like an old diesel starting for the first time in years", after Nine Inch Nails, industrial. Rewritten as
  // industrial: it opens on the garage alone, an old diesel grinding, dying twice and catching rough; then a machine
  // beat, presses stamping, a distorted saw bass hammering the root, a cold phrygian riff, the drill and the wrench in
  // the gaps, and something blowing up into each chorus.
  111: {
    name: "You Break It, I Remake It", gain: 1.35, bpm: 112, root: 38, scale: PHRYGIAN, chords: [0, 0, 1, 1, 0, 0, 6, 5], band: "always", riff: { verse: "aaa.aa.aaa.aB.b.", chorus: "A.......a.aB...." }, style: ["thrash"], intro: "place", fill: "kkS.kSSS", groove: { dkick: "x.xx.xx.x.xx.xx." }, form: [["A", 8], ["A2", 8], ["B", 8], ["break", 4], ["B", 8], ["A2", 8], ["A", 8], ["break", 4], ["B", 8]], kitTune: 0.78,
    lead: { wave: "saw", vol: 0.04, slide: true },
    melody: "0 _ 1 _ 0 _ . . | 0 _ 1 _ 3 _ 1 _ | 0 _ 1 _ 0 _ . . | 4 _ 3 _ 1 _ 0 _ | 0 _ 1 _ 0 _ . . | 0 _ 1 _ 3 _ 4 _ | 6 _ 5 _ 4 _ 3 _ | 1 _ _ _ 0 _ . .",
    melodyB: "7 _ _ _ 8 _ 7 _ | 6 _ _ _ 4 _ . . | 7 _ _ _ 8 _ 10 _ | 8 _ _ _ 7 _ . . | 11 _ 10 _ 8 _ 7 _ | 8 _ 7 _ 6 _ 4 _ | 5 _ 6 _ 7 _ 8 _ | 7 _ _ _ . . . .",
    bridge: "0 0 0 _ 1 _ 0 _ | . . 0 0 1 _ . . | 3 _ 1 _ 0 _ -1 _ | 0 _ _ _ . . . .",
    chordsB: [5, 5, 6, 6, 0, 0, 1, 1],
    bass: { wave: "saw", vol: 0.26, pattern: "0.00.0.00.0.0.00" },
    bassB: "0.0.0.00.0.1.0.0",
    kit: { kick: "x...x...x...x...", clap: "....x.......x...", metal: "..x...x...x...x.", hat: "x.xxx.xxx.xxx.xx" },
    kitB: { kick: "x.....x...x.....", clap: "........x.......", metal: "x...x...x...x...", hat: "x.x.x.x.x.x.x.x." },
    foley: [
      { sound: "diesel", at: "x...............", every: 4, parts: ["intro"] },
      { sound: "press", at: "......x.......x.", parts: ["A", "A2", "B"], vol: 0.7 },
      { sound: "powerDrill", at: "........x.......", every: 4, offset: 1 },
      { sound: "wrench", at: "............x...", every: 4, offset: 3 },
      { sound: "steam", at: "..........x.....", every: 2, offset: 1 },
      { sound: "explosion", at: "x...............", every: 8, parts: ["B"] },
    ],
  },
  // Hush Street Alley: a purple alley at night, red neon spilling from a doorway, the shadows deep; "Watch yourself,
  // the shadows bite back that way"; Discard to strike any Local. Owner, 2026-12-08: "sneaky crime, contraband, drug
  // deals, exotic animal sounds underground"; the first rewrite "nothing was updated" (its street sounds were too quiet
  // to hear). Noir phonk, low and sneaky: it starts with the walking bass alone in the dark, then footsteps coming and
  // going, the lookout's whistle, deals done in a hiss, strange animals calling from under the street, water dripping.
  112: {
    name: "The Shadows Bite Back", gain: 1.02, bpm: 88, swing: 0.25, root: 40, scale: DORIAN, chords: [0, 0, 3, 3, 0, 0, 4, 4], style: ["phonk"], intro: "bass", fill: "......s.", groove: { bell: "x.....x...x.....x..x....x.x.....", bellTones: [0, 1, 3, 2], clap: "..........x....." }, form: [["A", 8], ["B", 8], ["A2", 8], ["break", 4], ["B", 8], ["A2", 8], ["B", 8]], kitTune: 0.9,
    lead: { wave: "p12", vol: 0.05, staccato: true },
    melody: "0 _ . 2 3 _ . . | 4 _ 3 2 1 _ . . | 0 _ . 2 3 _ 4 _ | 5 _ 4 _ 3 _ . . | 7 _ . 6 5 _ . . | 4 _ 3 _ 2 _ . . | 4 _ 4# _ 5 _ 6 _ | 7 _ _ _ . . . .",
    melodyB: "7 _ . 9 10 _ . . | 9 _ 8 7 6 _ . . | 8 _ . 9 10 _ 11 _ | 10 _ 8 _ 6 _ . . | 7 _ 8 _ 9 _ 10 _ | 11 _ 10 _ 9 _ 7 _ | 8 _ . 7 6 _ 4 _ | 7 _ _ _ . . . .",
    bridge: "7 _ . 6 5 _ 4b _ | 3 _ . . 2 _ . . | 4 _ . 5 6 _ 7 _ | 6 _ 4 _ . . . .",
    chordsB: [3, 3, 6, 6, 0, 0, 4, 4],
    bass: { wave: "tri", vol: 0.3, pattern: "0...2...4...5..." },
    bassB: "0.2.4.5.4.2.1.0.",
    layers: [{ kind: "stab", wave: "p25", vol: 0.022, oct: 1, pattern: "......x.......x." }],
    kit: { kick: "x.......x.......", snare: "....o.......o...", hat: "x.o.x.o.x.o.x.o." },
    kitB: { kick: "x.......x..x....", snare: "....x.......x...", hat: "x.oxx.o.x.oxx.o." },
    foley: [
      { sound: "steps", at: "x.......x.......", every: 2, parts: ["intro", "A", "A2", "B", "break"] },
      { sound: "wolfWhistle", at: "....x...........", every: 4, offset: 3 },
      { sound: "critter", at: "..........x.....", every: 2, offset: 1 },
      { sound: "lighter", at: "............x...", every: 4, offset: 2 },
      { sound: "drip", at: "......x.......x.", parts: ["intro", "A", "A2", "B", "break", "outro"] },
    ],
  },
  // Street Top Marketplace: sunny rooftops, teal and peach, cables strung between, a BAR sign, someone in the shade with
  // a deal; "Mutations? Of course my friend-- this way please..."; buy an Item or Relic. Owner, 2026-12-08: the
  // street-funk rework "was bad"; back to the sly, swung dorian groove it was, a lead that slides like a sales pitch,
  // claps and a shaker, while a new direction is chosen. It starts on the drums alone. No band.
  113: {
    name: "This Way, Please", gain: 0.99, bpm: 122, swing: 0.18, root: 43, scale: DORIAN, chords: [0, 0, 3, 3, 0, 0, 6, 4], style: ["phonk"], intro: "drums", fill: "...x..xx", groove: { bell: "x..x..x...x....xx...x.x.x.x.x.x.", bellTones: [0, 2, 1, 3, 2, 1], clap: "......x...x....." }, form: [["A", 8], ["A2", 8], ["B", 8], ["A", 8], ["break", 4], ["B", 8], ["A2", 8], ["break", 4], ["B", 8], ["B", 8]], kitTune: 1.0,
    lead: { wave: "p25", vol: 0.05, slide: true },
    melody: "4 _ 2 4 5 _ 4 _ | 2 _ 0 _ 2 _ . . | 5 _ 3 5 7 _ 5 _ | 3 _ 2 _ 3 _ . . | 4 _ 2 4 5 _ 7 _ | 9 _ 7 _ 5 _ 4 _ | 6 5 _ _ 4 _ 3 _ | 2 _ _ _ 0 _ . .",
    melodyB: "7 _ 9 _ 10 _ 9 7 | 9 _ _ _ 7 _ . . | 6 _ 8 _ 9 _ 8 6 | 8 _ _ _ 6 _ . . | 7 _ 9 _ 11 _ 9 _ | 7 _ 4 _ 2 _ 4 _ | 4 5 _ _ 6 _ 8 _ | 7 _ _ _ . . . .",
    bridge: "4 _ 5 _ 4 3 2 _ | 0 _ _ _ . . 4 5 | 7 _ 5 _ 4 3 2 _ | 4 _ _ _ . . . .",
    chordsB: [3, 3, 6, 6, 2, 2, 4, 4],
    bass: { wave: "tri", vol: 0.3, pattern: "0..0..4.0..0..4." },
    bassB: "0..0..4.0.0.4.5.",
    layers: [{ kind: "stab", wave: "p12", vol: 0.03, oct: 1, pattern: "..x..x....x..x.." }],
    kit: { kick: "x.....x...x.....", clap: "....x.......x...", shaker: "o.o.o.o.o.o.o.o." },
    kitB: { kick: "x.....x.x.x.....", clap: "....x.......x..x", shaker: "oooooooooooooooo" },
    foley: [
      { sound: "crowd", at: "x...............", every: 2, parts: ["A", "A2", "break"] },
      { sound: "coins", at: "........x.......", every: 4, offset: 1 },
    ],
  },
  // Restful Bonfire: a campfire in a dark violet wood, a sword in a log, a pack and a bedroll; "Everyone needs a break
  // every now and then..."; Rest to heal, Enemies pass in peace. Owner, 2026-12-08: "a little too boring", twice;
  // "campfire crackling, woodland animals, frogs, friends and foes coming and going, distant sounds of battle". A song
  // round the fire now, not a lullaby: it starts with the night alone (the fire, crickets, frogs); then a fiddle-ish
  // lead on a lilting 6/8 jig, a strummed roll, a hand drum and a shaker; an owl, someone walking past humming; the
  // fight far off in the middle part.
  114: {
    name: "A Break Now and Then", gain: 0.95, bpm: 100, steps: 12, root: 41, scale: MAJOR, chords: [0, 0, 3, 3, 5, 5, 1, 4], intro: "place", fill: "m.ml.L", form: [["A", 8], ["B", 8], ["A2", 8], ["break", 4], ["A", 8], ["B", 8], ["A2", 8], ["break", 4], ["B", 8], ["B", 8], ["A2", 8]], kitTune: 0.84,
    lead: { wave: "saw", vol: 0.05, vib: 0.35, slide: true },
    melody: "4 _ 5 4 2 _ | 0 _ _ 2 _ _ | 3 _ 4 3 1 _ | 4 _ _ _ _ _ | 5 _ 4 2 4 _ | 5 _ _ 7 _ _ | 4 _ 2 1 2 _ | 0 _ _ _ _ _",
    melodyB: "7 _ 8 7 5 _ | 3 _ _ 5 _ _ | 9 _ 11 9 7 _ | 9 _ _ _ _ _ | 5 _ 7 5 2 _ | 4 _ _ 5 _ _ | 6 _ 5 4 1 _ | 4 _ _ _ _ _",
    bridge: "5 _ 4 3 2 _ | 1 _ _ 0 _ _ | 2 _ 3 4 5 _ | 7 _ _ _ _ _",
    chordsB: [3, 3, 0, 0, 5, 5, 4, 4],
    bass: { wave: "tri", vol: 0.28, pattern: "0..4..0..4.." },
    bassB: "0..4..5..4..",
    layers: [
      { kind: "roll", wave: "saw", vol: 0.025, oct: 1, pattern: "0.1.2.0.1.2." },
      { kind: "stab", wave: "tri", vol: 0.03, oct: 1, pattern: "...x.....x.." },
    ],
    kit: { low: "x..o..x..o..", mid: ".....o.....o", shaker: "o.oo.oo.oo.o" },
    kitB: { low: "x..x..x..x..", mid: "...x.....x..", clap: "...x.....x..", shaker: "oooooooooooo" },
    foley: [
      { sound: "fireCrackle", at: "x.....x.....", parts: ["intro", "A", "A2", "B", "break", "outro"] },
      { sound: "crickets", at: "...x........", parts: ["intro", "A", "A2", "break", "outro"] },
      { sound: "frog", at: "........x...", every: 2, parts: ["intro", "A", "A2", "break", "outro"] },
      { sound: "owl", at: "x...........", every: 4, offset: 2 },
      { sound: "passerby", at: "......x.....", every: 4, offset: 1 },
      { sound: "farBattle", at: "x.....x.....", every: 2, parts: ["B"] },
    ],
  },
  // ---- The Hunger ----
  // Hunger's Edge Lumber Co.: a red timber frame, logs stacked high, a chainsaw hanging, the jungle pressing in, all
  // gold light; "The jungle consumes all in its path... 'til it meets me saw!"; equipped Locals earn XP at each Rest.
  // Owner, 2026-12-08: "hand saw rhythm, chain build up, heavy log drops, OH!". The verses are the hand saw's push and
  // pull with the bass and the lead, a light stomp under them, no band; in the break a chainsaw is pulled and revs up over
  // four bars; the chorus drops with the band, a heavy log on its downbeat, and the crew shouting "OH!".
  115: {
    name: "'Til It Meets Me Saw", gain: 1.06, bpm: 124, root: 40, scale: MIXO, chords: [0, 0, 6, 6, 3, 3, 0, 0], band: "drop", riff: { verse: "a.a.A...a.a.A...", chorus: "A.....a.D.....c." }, style: ["thrash"], intro: "place", fill: "L...L.LL", groove: { dkick: "xx..xx..xx..xx.." }, form: [["A", 8], ["A2", 8], ["B", 8], ["break", 4], ["A", 8], ["B", 8], ["A2", 8], ["break", 4], ["B", 8], ["B", 8]], kitTune: 0.86,
    lead: { wave: "saw", vol: 0.042 },
    melody: "4 _ 4 _ 2 _ 4 _ | 6 _ _ _ 4 _ . . | 6 _ 6 _ 5 _ 6 _ | 8 _ _ _ 6 _ . . | 7 _ 7 _ 6 _ 4 _ | 5 _ 4 _ 3 _ 2 _ | 0 _ 2 _ 4 _ 6 _ | 7 _ _ _ . . . .",
    melodyB: "10 _ . 10 _ . 9 _ | 7 _ _ _ . . . . | 7 _ . 7 _ . 6 _ | 4 _ _ _ . . . . | 8 _ . 8 _ . 9 _ | 10 _ 9 _ 8 _ . . | 11 _ _ _ 10 _ 9 _ | 7 _ _ _ . . . .",
    bridge: "0 _ 0 _ 2 _ 2 _ | 4 _ 4 _ 6 _ 6 _ | 7 _ 7 _ 9 _ 9 _ | 10 _ _ _ 11 _ _ _",
    chordsB: [3, 3, 0, 0, 6, 6, 4, 4],
    bass: { wave: "sq", vol: 0.28, pattern: "0...0.0.0...0.4." },
    bassB: "0.00.0.04.44.4.6",
    kit: { kick: "x.......x.......", clap: "....x.......x..." },
    kitB: { kick: "x..x..x.x..x..x.", clap: "....x.......x..." },
    foley: [
      { sound: "handSaw", at: "x...x...x...x...", parts: ["intro", "A", "A2"], vol: 1.4 },
      { sound: "chainBuild", at: "x...............", every: 4, parts: ["break"], vol: 1.2 },
      { sound: "logDrop", at: "x...............", every: 4, parts: ["B"], vol: 1.4 },
      { sound: "shoutOh", at: "....x.......x...", every: 2, offset: 1, parts: ["B"], vol: 1.3 },
      { sound: "chainRev", at: "........x.......", every: 2, parts: ["B"], vol: 0.9 },
    ],
  },

  // Rain Master's Canopy: a waterfall through a deep blue rain-soaked jungle; "His banjo licks may lead you to safety
  // or call the storms..."; once a game, the storm strikes two Locals.
  // Owner, 2026-12-08: "killer banjo licks, storms, water falls, wind, lightning"; 2026-12-09: "it could be calm and
  // welcoming, could destroy you, home of the banjo playing Rain God". Two faces: the verses are the Rain God at
  // home, his banjo alone and unhurried over a soft roll, gentle rain and the waterfall, a hand drum and a shaker,
  // no band; the chorus is the storm he calls, the band crashing in, thunder every other bar, his licks falling fast
  // over a minor turn; the break is his lick turning dark between the two.
  116: {
    name: "Banjo Licks and Storms", gain: 1.35, bpm: 132, root: 43, scale: MAJOR, chords: [0, 0, 3, 3, 5, 5, 3, 4], band: "chorus", riff: { verse: "A.aaA.aaA.aaB.bb", chorus: "A...E...D...C..." }, style: ["glam"], intro: "lead", fill: "ssssSSSS", form: [["A", 8], ["A2", 8], ["B", 8], ["break", 4], ["A", 8], ["A2", 8], ["B", 8], ["break", 4], ["A", 8], ["B", 8], ["B", 8]], kitTune: 1.04,
    lead: { wave: "saw", vol: 0.06, oct: 1, pluck: true },
    melody: "0 _ 2 4 _ 4 5 _ | 4 _ 2 _ 0 _ . . | 2 _ 4 5 _ 5 7 _ | 5 _ _ 4 2 _ . . | 4 _ 5 7 _ 7 9 _ | 7 _ _ 5 4 _ 2 _ | 4 _ 2 _ 1 _ 2 _ | 0 _ _ _ . . . .",
    melodyB: "14:12 11:9 7:9 11:12 14 _ 12 _ | 11:9 7:5 4:5 7:9 7 _ . . | 12:11 9:7 5:7 9:11 12 _ 11 _ | 9:7 5:4 2:4 5:7 5 _ . . | 14:12 11:9 7:9 11:12 14 _ 16 _ | 14:12 11:12 14:12 11:9 7 _ . . | 9:7 6b:7 9:7 6b:4 2:4 6b:7 9 _ | 7 _ _ _ . . . .",
    bridge: "7:9 7:5 4:5 4:2 0 _ . . | 2:4 2:0 -1:0 -1:-3 -1 _ . . | 4:5 7:9 11:12 14:12 14 _ 12 _ | 11 _ _ _ . . . .",
    chordsB: [5, 5, 1, 1, 3, 3, 4, 4],
    bass: { wave: "tri", vol: 0.3, pattern: "0.....4.0......." },
    bassB: "0.4.0.4.0.4.5.4.",
    layers: [{ kind: "roll", wave: "p12", vol: 0.03, oct: 2, pattern: "0240240240240242" }],
    kit: { low: "x.......x.......", shaker: "o...o...o...o..." },
    kitB: { kick: "x...x...x...x...", snare: "..x...x...x.x.x.", shaker: "oooooooooooooooo" },
    foley: [
      { sound: "rainfall", at: "x...............", every: 2, parts: ["intro", "A", "A2", "break"], vol: 0.6 },
      { sound: "waterfall", at: "x...............", every: 2, offset: 1, parts: ["A", "A2", "outro"] },
      { sound: "wind", at: "........x.......", every: 2, offset: 1, parts: ["break", "B"] },
      { sound: "thunderclap", at: "x...............", every: 2, parts: ["B"], vol: 1.3 },
      { sound: "rainfall", at: "........x.......", parts: ["B"], vol: 1.2 },
    ],
  },


  // Whispering Swamplands: a murky green swamp, reeds, lily pads, fog; no flavour text, only its grip (ENTER: you may
  // be stuck; REST: take 1 Damage). Acid jungle (the owner's reference, an acid-jungle breakbeat, measured: 160 bpm, a
  // broken beat, a squelching 303 on F, C and A): the swamp bubbling and sucking at your boots, in D minor (which holds
  // those three notes). A bending sine lead like a whisper and a low drone pad float over the fast break. No band.
  // Owner, 2026-12-08: "creepy, ethereal, calls from the dark echo". The verse is single calls with empty bars after
  // them, so each call comes back out of the dark; a flattened fifth in them; a high ghostly pad over the low drone; the
  // acid break underneath as before.
  117: {
    name: "Whispers in the Reeds", gain: 1.5, bpm: 160, root: 38, scale: MINOR, chords: [0, 0, 2, 2, 0, 0, 4, 6], style: ["acid"], intro: "place", fill: ".b.b.bbb", form: [["A", 8], ["B", 8], ["A2", 8], ["B", 8], ["break", 4], ["A", 8], ["A2", 8], ["B", 8], ["break", 4], ["A", 8], ["A2", 8], ["B", 8], ["B", 8]], kitTune: 0.8,
    lead: { wave: "sine", vol: 0.1, vib: 0.6, slide: true, echo: true },
    melody: "7 _ _ 8 7 _ 4b _ | _ _ _ _ . . . . | 5 _ _ 4 3 _ _ _ | . . . . . . . . | 7 _ _ 8 10 _ 8 _ | 7 _ 4b _ _ _ . . | 4 _ 3 _ 1 _ _ _ | 0 _ _ _ . . . .",
    melodyB: "9 _ _ 10 9 _ 7 _ | 8 _ _ _ . . . . | 10 _ _ 9 8 _ 7 _ | 5 _ _ _ . . . . | 6 _ _ 7 8 _ 9 _ | 10 _ 9 _ 8 _ 7 _ | 6 5 _ _ 4 _ 2 _ | 7 _ _ _ . . . .",
    bridge: "11 _ _ 10 _ _ 7 _ | 4b _ _ _ . . . . | 8 _ _ 7 _ _ 3 _ | 0 _ _ _ . . . .",
    chordsB: [2, 2, 4, 4, 6, 6, 0, 0],
    bass: { wave: "tri", vol: 0.3, pattern: "0.......0.....1." },
    bassB: "0...0...1...0.1.",
    layers: [{ kind: "pad", wave: "sine", vol: 0.03, oct: 1 }, { kind: "pad", wave: "sine", vol: 0.012, oct: 3 }],
    kit: { block: "......o.......o.", shaker: "...o.......o...." },
    kitB: { block: "..o...o...o...o.", shaker: ".o.o.o.o.o.o.o.o", low: "x.......x......." },
    foley: [
      { sound: "swampGlug", at: "..x.......x.....", every: 2 },
      { sound: "darkCall", at: "x...............", every: 4, offset: 1 },
      { sound: "reeds", at: "........x.......", every: 2, offset: 1 },
      { sound: "mosquito", at: "....x...........", every: 4, offset: 3, parts: ["A", "A2", "break"] },
      { sound: "bogBelch", at: "......x.........", every: 4, offset: 2 },
      { sound: "bullfrog", at: "x...............", every: 4, offset: 3, vol: 1.2 },
      { sound: "ravenCaw", at: "..........x.....", every: 4, offset: 1, parts: ["A", "A2", "B", "break"] },
      { sound: "spookyLaugh", at: "x...............", every: 8, offset: 5, parts: ["A2", "B", "break"] },
    ],
  },

  // Tangleroot Ravine: a dark blue ravine choked with thorny roots; "Hey boss, I uh, -I think we may have lost the
  // trail..."; a MOVE may be cancelled. Psytrance (the owner's reference, Astrix's "Deep Jungle Walk", measured: 138
  // bpm, a kick on every beat, a rolling bass between, the bass on F, A and C): a deep jungle walk going in circles, in
  // F lydian (the reference's notes): a phrase that keeps coming back to where it started, skittering toms, a nervous
  // arpeggio, acid squelches. No band.
  118: {
    name: "Lost the Trail", gain: 2.0, bpm: 138, root: 41, scale: LYDIAN, chords: [0, 0, 0, 0, 0, 0, 2, 4], style: ["psy"], intro: "drums", fill: "h.mh.mlL", form: [["A", 8], ["A2", 8], ["B", 8], ["break", 4], ["A", 8], ["A2", 8], ["B", 8], ["break", 4], ["A2", 8], ["B", 8], ["B", 8]], kitTune: 1.1,
    lead: { wave: "p25", vol: 0.05 },
    melody: "0 2 1 0 3 _ 2 _ | 1 _ 0 _ . . . . | 0 2 1 0 3 _ 4 _ | 3 _ 1 _ . . . . | 4 5 4 3 6 _ 4 _ | 3 _ 1 _ 0 _ . . | 1 _ 0 _ -1 _ 1 _ | 0 _ _ _ . . . .",
    melodyB: "7 _ 8 _ 7 _ 5 _ | 3 _ 5 _ 7 _ . . | 8 _ 9 _ 8 _ 6 _ | 5 4 _ _ 1 _ . . | 5 _ 6 _ 7 _ 9 _ | 8 _ 7 _ 5 _ . . | 6 _ 5 _ 3 _ 1 _ | 0 _ _ _ . . . .",
    bridge: "0 2 4 2 0 2 4 2 | 1 3 5 3 1 3 5 3 | 2 4 6 4 2 4 6 4 | 7 _ _ _ . . . .",
    chordsB: [0, 0, 2, 2, 0, 0, 4, 4],
    bass: { wave: "tri", vol: 0.3, pattern: "0..0...1.0.0..6." },
    bassB: "0.00.0.00.00.0.0",
    layers: [{ kind: "arp", wave: "p12", vol: 0.025, oct: 2, pattern: "0.2.1.3.0.2.1.4." }],
    kit: { mid: "x.....x...x.....", high: "...x.....x....x." },
    kitB: { mid: "x...x...x...x...", high: "..x...x...x...x." },
    foley: [
      { sound: "twigSnap", at: "......x.........", every: 2, offset: 1 },
      { sound: "rootCreak", at: "x...............", every: 4, offset: 2 },
      { sound: "birdcall", at: "..........x.....", every: 4, offset: 3, vol: 0.8 },
      { sound: "vineRustle", at: "....x...........", every: 4, offset: 1, parts: ["B"] },
      { sound: "trip", at: "x...............", every: 4, offset: 3, parts: ["A", "A2", "B"], vol: 1.2 },
      { sound: "dashCrash", at: "x...............", parts: ["outro"], bar: 0, vol: 1.4 },
    ],
  },

  // Grove of Silence: a glowing yellow-green grove, a twisted magenta tree, gold motes drifting; "My compass is
  // spinning, yet I feel so at peace..."; Rest to heal; machines fall silent here. Lydian stillness: long bell notes,
  // a held pad, almost no beat. No band.
  // Owner, 2026-12-08: "clean up some": the rolling bells are gone, leaving the bell lead over the pad; it opens on the
  // pad swelling, and the place stays sparse (a chime, gold motes, a compass spinning now and then).
  119: {
    name: "So at Peace", gain: 0.66, bpm: 70, root: 41, scale: LYDIAN, chords: [0, 0, 1, 1, 0, 0, 4, 4], intro: "pad", fill: ".....b.b", form: [["A", 8], ["B", 8], ["A2", 8], ["break", 4], ["B", 8]], kitTune: 1.18,
    lead: { wave: "sine", vol: 0.1, vib: 0.3, echo: true },
    melody: "4 _ _ _ 6 _ _ _ | 7 _ _ _ _ _ . . | 8 _ _ _ 6 _ 5 _ | 4 _ _ _ _ _ . . | 2 _ _ _ 4 _ _ _ | 6 _ _ _ 5 _ 4 _ | 3 _ _ _ 1 _ _ _ | 0 _ _ _ _ _ . .",
    melodyB: "9 _ _ _ 7 _ _ _ | 5 _ _ _ _ _ . . | 8 _ _ _ 10 _ _ _ | 8 _ _ _ _ _ . . | 6 _ _ _ 8 _ _ _ | 11 _ _ _ 9 _ _ _ | 7 _ _ _ 6 _ 4 _ | 7 _ _ _ _ _ . .",
    bridge: "11 _ _ _ _ _ _ _ | 9 _ _ _ 7 _ _ _ | 8 _ _ _ 6 _ _ _ | 4 _ _ _ _ _ . .",
    chordsB: [5, 5, 1, 1, 4, 4, 0, 0],
    bass: { wave: "sine", vol: 0.24, pattern: "0.......4......." },
    bassB: "0.......3.......",
    layers: [{ kind: "pad", wave: "sine", vol: 0.035, oct: 1 }],
    kit: { shaker: "........o......." },
    kitB: { shaker: "....o.......o...", low: "x..............." },
    foley: [
      { sound: "windChime", at: "x...............", every: 4, offset: 1, vol: 0.8 },
      { sound: "motes", at: "........x.......", every: 2 },
      { sound: "compassSpin", at: "x...............", every: 8, offset: 3, vol: 0.7 },
    ],
  },

  // ---- Sunken Harbor ----
  // Dock City Market: red-and-teal docks, barrels, chains, a neon fish-bone sign under striped awnings; "A bustling
  // market where the city meets the sea..."; Water slows; buy Food or an Artifact. Shanty techno (the owner's reference,
  // "The Pirate Child", measured: 138 bpm, C dorian on C and F): a sea shanty on an accordion-ish lead over a hard
  // techno beat, where the city meets the sea. No band.
  // Owner, 2026-12-08: "fast paced market, things from around the world"; 2026-12-09: "go with your idea" and "clean up
  // the random sound effects, they are distracting and kill the vibe". Kept the hype and made it a world tour at 140:
  // every eight bars a different instrument takes the tune (a steel drum, then a sitar, the accordion in the chorus, a
  // pan flute in the break). The market noises are gone; gulls and the ship's bell set the docks in the intro and
  // outro only.
  120: {
    name: "Where the City Meets the Sea", gain: 2.07, bpm: 140, root: 36, scale: DORIAN, chords: [0, 3, 0, 4, 0, 3, 6, 0], style: ["techno"], intro: "place", fill: "x.x.S.SS", groove: { roll: "..x...x...x...x.", rollBig: ".xxx.xxx.xxx.xxx", clap: "....x.......x..." }, form: [["A", 8], ["A2", 8], ["B", 8], ["break", 4], ["A", 8], ["A2", 8], ["B", 8], ["break", 4], ["A", 8], ["A2", 8], ["B", 8], ["B", 8]], kitTune: 0.96,
    lead: { wave: "sq", vol: 0.075, vib: 0.3 },
    leadBy: { A: { wave: "tri", vol: 0.11, pluck: true }, A2: { wave: "saw", vol: 0.05, vib: 0.45, slide: true }, break: { wave: "sine", vol: 0.065, vib: 0.35, slide: true } },
    melody: "0 _ 2 4 _ 4 3 2 | 3 _ 5 4 _ 2 0 _ | 4 _ 6 7 _ 6 4 2 | 3 _ _ _ 3 4 5 _ | 4 _ 2 4 _ 4 3 2 | 3 _ 5 7 _ 5 6 _ | 7 _ 6 4 _ 3 2 1 | 0 _ _ _ . . . .",
    melodyB: "7 _ 7 _ 9 _ 7 6 | 4 _ _ _ 4 5 6 _ | 7 _ 7 _ 9 _ 10 9 | 7 _ _ _ . . 6 7 | 9 _ 7 _ 6 _ 4 _ | 6 _ 4 _ 3 _ 2 _ | 3 _ 4 _ 6 _ 4 2 | 0 _ _ _ _ _ . .",
    bridge: "7 _ _ 6 4 _ 2 _ | 4 _ _ _ . . 2 3 | 6 _ _ 5 4 _ 3 _ | 0 _ _ _ . . . .",
    chordsB: [3, 3, 2, 2, 6, 6, 4, 4],
    bass: { wave: "tri", vol: 0.3, pattern: "0.......0......." },
    layers: [{ kind: "stab", wave: "p25", vol: 0.035, oct: 1, pattern: "..x.x.x...x.x.x." }],
    kit: {},
    foley: [
      { sound: "gull", at: "....x...........", every: 2, offset: 1, parts: ["intro", "outro"] },
      { sound: "shipBell", at: "x...............", every: 4, parts: ["intro", "outro"] },
    ],
  },

  // The Dark and Deep: the abyss, kelp in silhouette, shapes in the blue far below; "And then it had me; pulling me
  // down into the dark."; Water slows; reflexes and digging fail. Deep techno under the sea (the owner's reference,
  // "Deep Techno with Underwater Ambient Sounds of Whales and Bubbles", measured: 127 bpm, a drone on C, very dark): a
  // soft kick on every beat, a muffled rolling bass, bubbles and a whale's call, a lone sonar lead sinking. No band.
  // Owner, 2026-12-08: "crashing ships over head sinking, monsters eating monsters, always a bigger fish"; 2026-12-09:
  // "go with your idea": built in sizes. Each part brings a bigger, lower fish, its call an octave down (a small one in
  // the first verse, a middling one in the second, a big one with a growl in the chorus) until the huge one at the
  // end; a ship breaking up far overhead, muffled by the water, in the breaks.
  121: {
    name: "Down into the Dark", gain: 1.64, bpm: 127, root: 36, scale: PHRYGIAN, chords: [0, 0, 0, 0, 0, 0, 1, 1], style: ["deep"], intro: "bass", fill: "....l.lL", form: [["A", 8], ["A2", 8], ["B", 8], ["break", 4], ["A2", 8], ["B", 8], ["break", 4], ["A2", 8], ["B", 8], ["B", 8]], kitTune: 0.74,
    lead: { wave: "sine", vol: 0.045, vib: 0.5, echo: true, slide: true },
    melody: "7 _ _ _ . . . . | 8 _ _ _ 7 _ . . | 5 _ _ _ . . . . | 4 _ _ _ 3 _ 1 _ | 0 _ _ _ . . . . | 1 _ _ _ 0 _ . . | -1 _ _ _ -2 _ _ _ | 0 _ _ _ _ _ . .",
    melodyB: "10 _ _ _ 9 _ _ _ | 8 _ _ _ . . . . | 8 _ _ _ 7 _ _ _ | 5 _ _ _ . . . . | 6 _ _ _ 5 _ _ _ | 3 _ _ _ 1 _ _ _ | 1 _ _ _ 0 _ _ _ | 0 _ _ _ _ _ . .",
    chordsB: [0, 0, 5, 5, 0, 0, 1, 1],
    bass: { wave: "tri", vol: 0.34, pattern: "0..............." },
    layers: [{ kind: "pad", wave: "sine", vol: 0.02, oct: 0 }],
    kit: {},
    foley: [
      { sound: "hullGroan", at: "x...............", every: 4, offset: 1 },
      { sound: "sinking", at: "x...............", every: 8, offset: 3 },
      { sound: "chomp", at: "........x.......", every: 4, offset: 2 },
      { sound: "biggerChomp", at: "x...............", every: 4, offset: 2, parts: ["B"] },
      { sound: "smallFish", at: "....x...........", every: 2, parts: ["A"] },
      { sound: "midFish", at: "....x...........", every: 2, parts: ["A2"] },
      { sound: "bigFish", at: "....x...........", every: 2, offset: 1, parts: ["B"] },
      { sound: "shipwreckFar", at: "x...............", every: 4, parts: ["break"] },
      { sound: "hugeFish", at: "x...............", parts: ["outro"], bar: 0, vol: 1.3 },
    ],
  },

  // The Dockside Kraken: a red ship turned restaurant, warm windows, a kraken's tentacle rising behind it; "The chef's
  // special tonight is 'Fried Bubblecrab'!"; Foods heal double. Owner, 2026-12-08: "more pirate shanty, fighting the
  // Kraken while drinking rum and singing"; 2026-12-09: "go with your idea", the reference a hurdy-gurdy. A real shanty
  // now: a 6/8 drinking song led by a hurdy-gurdy (a buzzing bowed tune over its own drone), stomps and mugs on the
  // beat, the crowd shouting along; the chorus is the Kraken fight, toms and a pounding stomp, cannons and the
  // tentacle; then back to singing. It starts straight in, mid-song.
  122: {
    name: "Fried Bubblecrab Tonight", gain: 0.97, bpm: 116, steps: 12, root: 41, scale: DORIAN, chords: [0, 0, 6, 6, 0, 0, 4, 4], intro: "cold", fill: "kk..SS", form: [["A", 8], ["A2", 8], ["B", 8], ["break", 4], ["A", 8], ["A2", 8], ["B", 8], ["B", 8], ["break", 4], ["A", 8], ["A2", 8], ["B", 8], ["B", 8]], kitTune: 0.92,
    lead: { wave: "saw", vol: 0.055, vib: 0.25 },
    melody: "0 _ 0 0 2 _ | 4 _ 2 0 _ _ | 3 _ 3 3 4 _ | 5 _ 4 2 _ _ | 0 _ 0 0 2 _ | 4 _ 5 7 _ 5 | 4 _ 2 1 _ 2 | 0 _ _ _ _ _",
    melodyB: "7 _ 7 9 _ 7 | 6 _ 4 2 _ _ | 6 _ 6 7 _ 6 | 4 _ 2 1 _ _ | 7 _ 7 9 _ 10 | 9 _ 7 6 _ 4 | 6 _ 4 2 _ 1 | 7 _ _ _ _ _",
    bridge: "4 _ 3 2 _ 1 | 0 _ _ -1 _ _ | 2 _ 3 4 _ 5 | 7 _ _ _ _ _",
    chordsB: [0, 0, 5, 5, 6, 6, 4, 4],
    bass: { wave: "tri", vol: 0.32, pattern: "0..0.04..4.." },
    bassB: "0.0..04..6..",
    layers: [{ kind: "pad", wave: "saw", vol: 0.018, oct: 0 }],
    kit: { low: "x.....x..x..", clap: "...x.....x..", shaker: "oo.oo.oo.oo." },
    kitB: { kick: "x...x.x..x..", snare: "...x.....x.x", low: "x.x...x.x...", clap: "......x....x" },
    foley: [
      { sound: "hey", at: ".........x..", every: 2, offset: 1, parts: ["A", "A2"] },
      { sound: "mugs", at: "x.....x.....", every: 2, parts: ["A", "A2", "break"] },
      { sound: "cannon", at: "x...........", every: 4, offset: 2, parts: ["B"] },
      { sound: "tentacle", at: "......x.....", every: 4, offset: 3, parts: ["B", "break"] },
    ],
  },


  // ---- Northern Frost ----
  // Slippery Caverns: an ice-blue cave of icicles, a treasure chest on a frozen ledge; "Slippery when frozen; frozen
  // 90% of the year."; a MOVE may slide you 4 spaces either way. Playful and glittering: a glassy lead sliding down and
  // up whole scales, sleigh-bell metal, a skating beat. No band.
  // Owner, 2026-12-09: "might go forward, might misstep and slide down past where you started". The tune climbs a step
  // at a time, then misses its footing and slides down past where it began (the slide sound on the slip), and climbs
  // again; the chorus gets higher before it slips; the break climbs to the top and slides all the way down.
  123: {
    name: "Frozen Ninety Percent", gain: 1.89, bpm: 126, root: 40, scale: MINOR, chords: [0, 0, 5, 5, 2, 2, 6, 6], style: ["glam"], intro: "place", fill: "..hhmmll", form: [["A", 8], ["A2", 8], ["B", 8], ["break", 4], ["A", 8], ["A2", 8], ["B", 8], ["break", 4], ["A2", 8], ["B", 8], ["B", 8]], kitTune: 1.26,
    lead: { wave: "p12", vol: 0.055, echo: true, slide: true },
    melody: "0 _ 1 _ 2 _ 3 _ | 4 _ _ _ 5 _ . . | 4 _ 5 _ 6 _ 7 _ | 8 7 6 5 4 3 2 1 | 0 -1 -2 -3 -2 _ . . | -2 _ 0 _ 2 _ 4 _ | 5 _ 6 _ 7 _ 6 _ | 7 _ _ _ . . . .",
    melodyB: "7 _ 8 9 _ _ 10 _ | 11 _ _ _ 12 _ . . | 11 _ 12 _ 13 _ 14 _ | 13 12 11 10 9 8 7 6 | 5 4 3 2 1 _ . . | 2 _ 4 _ 6 _ 8 _ | 9 _ 10 _ 11 _ 9 _ | 7 _ _ _ . . . .",
    bridge: "0 _ 2 _ 4 _ 6 7 | 7 _ 9 11 _ _ 12 _ | 11 10 9 8 7 6 5 4 | 3 2 1 0 -1 _ _ _",
    chordsB: [5, 5, 6, 6, 0, 0, 4, 4],
    bass: { wave: "tri", vol: 0.3, pattern: "0...0...0...4..." },
    layers: [{ kind: "arp", wave: "p12", vol: 0.025, oct: 3, pattern: "0123012321012321" }],
    kit: { kick: "x.......x.......", snare: "....x.......x...", metal: "..o...o...o...o.", shaker: "o.o.o.o.o.o.o.o." },
    foley: [
      { sound: "icicle", at: "..x.......x.....", every: 2 },
      { sound: "caveWind", at: "x...............", every: 4, offset: 1 },
      { sound: "slide", at: "x...............", parts: ["A", "A2", "B"], bar: 3 },
      { sound: "iceCrack", at: "......x.........", every: 8, offset: 5 },
    ],
  },

  // Northstar Barrier: the great wall at night, a star-beacon blazing on its pillar, cold mountains behind; "The great
  // wall separating the city and the Tundra..."; no Long Range Attacks here. Owner, 2026-12-09: "imposing wall at the
  // end of the world, nothing is allowed to reach the top". Slow and immense: deep timpani, a low brass-like lead over
  // a choir pad; every line climbs toward the top and is pushed back before it gets there; the chorus is the wall
  // itself, low and heavy, the snare marching, war horns and gusts off the ice. No band.
  124: {
    name: "The Great Wall", gain: 0.75, bpm: 88, root: 38, scale: MINOR, chords: [0, 0, 5, 5, 3, 3, 4, 4], intro: "pad", fill: "S.ssS.ss", form: [["A", 8], ["A2", 8], ["B", 8], ["break", 4], ["A2", 8], ["B", 8], ["B", 8]], kitTune: 0.82,
    lead: { wave: "sq", vol: 0.055, vib: 0.2, oct: 1 },
    melody: "0 _ _ _ 2 _ _ _ | 3 _ _ _ 4 _ _ _ | 5 _ _ _ 4 _ 3 _ | 2 _ _ _ . . . . | 0 _ 2 _ 3 _ 4 _ | 5 _ 6 _ 5 _ 4 _ | 3 _ _ _ 2 _ 1 _ | 0 _ _ _ _ _ . .",
    melodyB: "7 _ _ _ _ _ _ _ | 6 _ _ _ 5 _ _ _ | 7 _ _ _ 8 _ _ _ | 9 _ _ _ _ _ . . | 9 _ _ _ 10 _ _ _ | 9 _ 8 _ 7 _ 6 _ | 5 _ _ _ 6 _ _ _ | 7 _ _ _ _ _ . .",
    bridge: "0 _ _ _ 4 _ _ _ | 7 _ _ _ 9 _ _ _ | 10 _ _ 9 _ _ 7 _ | 4 _ _ _ . . . .",
    chordsB: [5, 5, 6, 6, 0, 0, 3, 4],
    bass: { wave: "tri", vol: 0.34, pattern: "0...0...0...0..." },
    bassB: "0.......0...4...",
    layers: [{ kind: "pad", wave: "sq", vol: 0.022, oct: 1 }],
    kit: { timp: "x.......x.......", snare: "x.xx..x.x.xx..x.", kick: "x...x...x...x..." },
    kitB: { timp: "x...x...x...x...", snare: "x.xx..x.x.xx.xxx", kick: "x.......x......." },
    foley: [
      { sound: "warHorn", at: "x...............", every: 4, offset: 2, parts: ["B"] },
      { sound: "gust", at: "x...............", every: 4, offset: 2 },
      { sound: "beacon", at: "x...............", every: 8 },
    ],
  },


  // ---- The Spine ----
  // Rockslide Pass: a purple mountain pass under the moon, cliffs leaning in; "If Luck could be saved, this would be
  // the place to spend it."; a MOVE may bring the rocks down on everyone. A galloping ride: the band from the first
  // bar, a gallop in the bass and kick, toms tumbling down at the end of each bar.
  // Owner, 2026-12-08: "too much like Zoe's and Thunder in the Jaws": no thrash now. A galloping ride on a square lead,
  // the band only in the big parts; it opens on hooves and loose stones; the rocks come down in the chorus; dice for luck.
  125: {
    name: "Spend Your Luck", gain: 0.71, bpm: 144, root: 40, scale: DORIAN, chords: [0, 0, 6, 6, 3, 3, 4, 4], band: "drop", riff: { verse: "A.aa.aa.a.aa.aa.", chorus: "A..a..a.F..f..f." }, style: ["glam"], intro: "place", fill: "lL.lL.lL", kitTune: 0.88,
    lead: { wave: "p25", vol: 0.05, vib: 0.2 },
    melody: "0 _ 0:0 2 4 _ 4:4 6 | 7 _ 6 4 _ _ . . | 6 _ 6:6 7 8 _ 8:8 9 | 10 9 _ _ 8 _ . . | 7 _ 7:7 8 9 _ 9:9 10 | 11 _ 10 9 _ _ 7 _ | 8 7 _ 6 _ _ 4 _ | 4 _ _ _ . . . .",
    melodyB: "10 _ _ _ 11 _ 10 _ | 9 _ _ _ 7 _ . . | 11 _ _ _ 12 _ 11 _ | 10 _ _ _ 8 _ . . | 9 _ 10 11 _ _ 12 _ | 14 _ _ _ 11 _ . . | 13 _ 12 _ 11 _ 10 _ | 11 _ _ _ . . . .",
    chordsB: [3, 3, 4, 4, 0, 0, 6, 4],
    bass: { wave: "sq", vol: 0.28, pattern: "0.00.00.0.00.00." },
    kit: { kick: "x.xx.xx.x.xx.xx.", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", low: "............xxxx" },
    foley: [
      { sound: "hooves", at: "x...x...x...x...", parts: ["intro", "A", "A2", "break"], vol: 2.4 },
      { sound: "pebbles", at: "......x.........", every: 2, offset: 1, vol: 1.8 },
      { sound: "rockslide", at: "x...............", every: 8, offset: 4, parts: ["B"] },
      { sound: "dice", at: "..........x.....", every: 4, offset: 3 },
    ],
  },

  // Lightning Jaw Chasm: a chasm shaped like open jaws, lightning striking down the middle, a sword left in the rock;
  // the same luck line; ATTACK: a 1 KOs the attacker, a 6 the target. All-or-nothing: fast phrygian metal, the band
  // throughout, a crackling arpeggio, the lead striking like lightning.
  // Owner, 2026-12-08: "last lightning strikes, sudden drops, falls into oblivion" (reference: "Ride the Lightning"):
  // the storm alone first, then the riff; a long fall in the chorus.
  126: {
    name: "Thunder in the Jaws", gain: 0.83, bpm: 160, root: 40, scale: PHRYGIAN, chords: [0, 0, 1, 1, 0, 0, 5, 6], band: "always", riff: { verse: "aaaaaaaB.aaaaaaC", chorus: "A...B..CA...B..C" }, style: ["thrash"], intro: "place", fill: "SS.SkkkK", groove: { dkick: "xxxxxxxxxxxxxxxx" }, kitTune: 1.02,
    lead: { wave: "saw", vol: 0.045 },
    melody: "0 _ 1 0 3 _ 1 0 | 4 _ 3 1 _ _ 0 _ | 0 _ 1 0 3 _ 5 4 | 3 1 _ _ 0 _ . . | 7 _ 8 7 10 _ 8 7 | 11 10 _ _ 8 _ 7 _ | 6 _ 5 4 _ _ 3 _ | 1 _ _ _ 0 _ . .",
    melodyB: "12 _ 12:12 13 12 _ 10 _ | 11 _ 10 _ 8 _ . . | 12 _ 12:12 13 14 _ 13 _ | 12 _ _ _ . . . 10:11 | 12 _ 12:12 13 12 _ 10 _ | 11 _ 10 8 _ _ 7 _ | 8:9 10:11 12 _ 13:12 11:10 9 _ | 12 _ _ _ . . . .",
    chordsB: [5, 5, 6, 6, 3, 3, 1, 1],
    bass: { wave: "sq", vol: 0.28, pattern: "0.0.0.0.0.0.0.1." },
    layers: [{ kind: "arp", wave: "sq", vol: 0.02, oct: 2, pattern: "0101010101010101" }],
    kit: { kick: "x.x.x.x.x.x.x.x.", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", metal: "...x.......x...." },
    foley: [
      { sound: "lightning", at: "x...............", every: 4, offset: 1 },
      { sound: "rumble", at: "x...............", every: 4, offset: 3 },
      { sound: "fall", at: "........x.......", every: 8, offset: 6, parts: ["B", "break"] },
    ],
  },

  // Drakkenspear Peak: snow peaks under a pink sky, a great dragon's skeleton lying in the mountain; "One part Mountain,
  // one part ancient skeleton."; Rest hurts; Genetics fail. Epic and ancient: slow, heavy harmonic minor, the band like
  // falling stone, timpani, a choir pad and a horn lead.
  // Owner, 2026-12-08: "epic march up the mountain side", "speed it up, not really power metal": a march at 120,
  // the marching snare alone first, the band only in the big parts, no thrash; boots in snow, old bones, an eagle.
  127: {
    name: "One Part Skeleton", gain: 1.1, bpm: 120, root: 36, scale: HARMONIC, chords: [0, 0, 5, 5, 3, 3, 6, 4], band: "drop", riff: { verse: "A..aA..aA..aB.b.", chorus: "A.......E...D..." }, style: ["glam"], intro: "drums", fill: "S..sS..s", kitTune: 0.76,
    lead: { wave: "p25", vol: 0.055, vib: 0.35 },
    melody: "0 _ _ _ 2 _ 4 _ | 7 _ _ _ 6 _ . . | 5 _ _ _ 4 _ 2 _ | 4 _ _ _ . . . . | 3 _ _ _ 5 _ 7 _ | 9 _ _ _ 8 _ 7 _ | 6 _ _ _ 4 _ 6 _ | 7 _ _ _ . . . .",
    melodyB: "9 _ _ _ 8 _ 7 _ | 5 _ _ _ 7 _ . . | 10 _ _ _ 9 _ 8 _ | 7 _ _ _ . . . . | 7 _ 9 _ 11 _ 12 _ | 14 _ _ 11 _ _ . . | 13 _ _ _ 11 _ 9 _ | 11 _ _ _ . . . .",
    chordsB: [5, 5, 3, 3, 0, 0, 6, 4],
    bass: { wave: "tri", vol: 0.36, pattern: "0.......0...0..." },
    layers: [{ kind: "pad", wave: "saw", vol: 0.02, oct: 1 }],
    kit: { timp: "x.......x.......", kick: "x.......x.......", snare: "x..xx.x.x..xx.xx", metal: "x..............." },
    foley: [
      { sound: "snowCrunch", at: "x...x...x...x...", parts: ["A", "A2", "break"], vol: 0.7 },
      { sound: "boneRattle", at: "......x.........", every: 4, offset: 1 },
      { sound: "eagle", at: "x...............", every: 8, offset: 2 },
      { sound: "avalanche", at: "x...............", every: 8, offset: 4, parts: ["B"] },
    ],
  },

  // ---- Lost Sands ----
  // Gemstone Oasis (vibe sheet, and the owner's desert references, measured from Desert Dwellers' "Utterly Intertwined":
  // about 99 bpm, D minor with a flat seventh, the bass held on D for minutes, dark and bass-heavy): a mirage at the
  // oasis. Downtempo at 99 in D dorian over a D drone (A only at the turn): a didgeridoo, a deep wobbling sub, hand
  // drums, a breathy flute with vibrato over a shimmering arpeggio. No band.
  128: {
    name: "Myth of the Caravans", gain: 0.88, bpm: 99, root: 38, scale: DORIAN, chords: [0, 0, 0, 0, 0, 0, 4, 4], style: ["tribal"], intro: "place", fill: ".l..m.h.", groove: { kick: "x.....x...x.....", clap: "....x.......x...", doum: "x..x......x.....", tek: "..x.xx.x.x..x.xx", drone: true }, kitTune: 0.94,
    lead: { wave: "sine", vol: 0.1, vib: 0.5, echo: true, slide: true },
    melody: "4 _ 5 4 2 _ 1 _ | 0 _ _ _ 1 _ . . | 2 _ 4 5 6 _ 5 4 | 5 _ _ _ . . . . | 7 _ 8 7 6 _ 5 _ | 4 _ 5 _ 4 _ 2 _ | 1 _ 2 _ 1 _ 0 _ | 0 _ _ _ . . . .",
    melodyB: "9 _ 8 _ 7 _ 8 _ | 9 _ _ _ . . . . | 11 _ 9 _ 8 _ 9 _ | 7 _ _ _ . . . . | 8 _ 9 _ 8 _ 7 _ | 6 _ 5 _ 4 _ . . | 5 _ 4 _ 2 _ 1 _ | 0 _ _ _ . . . .",
    chordsB: [2, 2, 4, 4, 0, 0, 0, 0],
    bass: { wave: "sine", vol: 0.34, pattern: "0.......0.4....." },
    layers: [{ kind: "arp", wave: "sine", vol: 0.028, oct: 3, pattern: "0123432101234321" }],
    kit: { shaker: "o.o.o.o.o.o.o.o." },
    foley: [
      { sound: "gemGlint", at: "......x.......x.", every: 2, vol: 1.6 },
      { sound: "ripple", at: "x...............", every: 2, offset: 1, vol: 1.8 },
      { sound: "camelBells", at: "........x.......", every: 4, offset: 2 },
      { sound: "crystalBall", at: "x...............", every: 8, offset: 3 },
    ],
  },

  // Spiny Gardens (vibe sheet, and the owner's references, Beats Antique's "Dope Crunk" and Desert Dwellers' groove):
  // a prickly tribal strut at 100 in D phrygian dominant (the reference's harmonic C#), held on D: the slow crunk beat, darbuka, a brass-like stab on the off-beats, and a
  // staccato lead that still goes "ouch". No band.
  129: {
    name: "I Hate Cactuses", gain: 0.87, bpm: 100, root: 38, scale: PHRYG_DOM, chords: [0, 0, 0, 0, 1, 1, 0, 0], style: ["tribal"], intro: "bass", fill: "..x.x.xx", groove: { kick: "x..x......x.x...", clap: "....x..x....x...", hat: "x.x.x.x.x.x.x.x.", doum: "x.....x.x.......", tek: ".x.x..x...x.x..x" }, kitTune: 1.12,
    lead: { wave: "tri", vol: 0.07, staccato: true },
    melody: "0 _ 0 _ 4 _ 4 _ | 5 _ 4 _ 2 _ . . | 1 _ 1 _ 4 _ 4 _ | 5 _ 4 1 _ _ . . | 7 _ 7 _ 6 _ 5 _ | 4 _ 5 _ 4 _ . . | 2 _ 1 _ 0 _ -1 _ | 0 _ _ _ . . . .",
    melodyB: "7 . 7 . 8 _ 7 _ | 5 _ 4 _ 2 _ . . | 8 . 8 . 9 _ 8 _ | 7 _ 5 _ 4 _ . . | 7 . 7 . 8 _ 9 _ | 8 7 _ _ 5 _ . . | 4 _ 5 _ 4 _ 1 _ | 0 _ _ _ . . . .",
    chordsB: [0, 0, 4, 4, 1, 1, 0, 0],
    bass: { wave: "sine", vol: 0.36, pattern: "0.......0..0...." },
    layers: [{ kind: "stab", wave: "saw", vol: 0.03, oct: 1, pattern: "......x...x...x." }],
    kit: { shaker: "o.o.o.o.o.o.o.o." },
    foley: [
      { sound: "prick", at: "..........x.....", every: 2, offset: 1 },
      { sound: "ouch", at: "...........x....", every: 4, offset: 3 },
      { sound: "rattle", at: "x...............", every: 4, offset: 2 },
    ],
  },

  // Serpent's Ruins (vibe sheet, and the owner's references: Beats Antique's tribal crunk, Desert Dwellers' world
  // bass): the snake charmer among the ruins, at 102 in D minor on the reference's D drone: a winding lead with deep
  // vibrato and echo, the groove, darbuka, the didgeridoo drone and the deep sub; the band rising in the chorus.
  // Owner, 2026-12-08: "sounds too much like the other songs": the snake charmer's pungi alone first, then faster
  // (116) and in harmonic minor, unlike the other Sands songs' slow D groove; a hiss, a stone door, scarabs.
  130: {
    name: "Get Some Boots", gain: 0.65, bpm: 116, root: 38, scale: HARMONIC, chords: [0, 0, 0, 0, 5, 5, 4, 4], band: "drop", riff: { verse: "A..b...aA..b.a..", chorus: "A.....b.A...a.b." }, style: ["tribal"], intro: "lead", fill: ".m.l..ml", groove: { kick: "x.......x..x....", clap: "........x.......", doum: "x...x.....x...x.", tek: "...x..x.xx...x.." }, kitTune: 0.98,
    lead: { wave: "p12", vol: 0.05, vib: 0.7, slide: true, echo: true },
    melody: "0 _ 1 _ 2 _ 1 _ | 0 _ _ _ . . . . | 4 5 _ _ 4 _ 2 _ | 1 _ _ _ . . . . | 4 _ 5 6 7 _ 6 5 | 4 _ 2 _ 1 _ 0 _ | 1 2 _ 1 _ _ -1 _ | 0 _ _ _ . . . .",
    melodyB: "7 _ 8 _ 9 _ 8 _ | 7 _ _ _ 5 _ . . | 8 9 _ _ 8 _ 7 _ | 8 _ _ _ . . . . | 6 _ 7 _ 8 _ 7 _ | 6 _ 5 _ 4 _ 2 _ | 4 _ 2 1 _ _ 2 _ | 0 _ _ _ . . . .",
    chordsB: [2, 2, 4, 4, 0, 0, 3, 3],
    bass: { wave: "sine", vol: 0.34, pattern: "0.....0.0..1...." },
    kit: { shaker: "o.o.o.o.o.o.o.o." },
    foley: [
      { sound: "hiss", at: "........x.......", every: 2, offset: 1, parts: ["intro", "A", "A2", "B", "break"], vol: 2 },
      { sound: "stoneDoor", at: "x...............", every: 8, offset: 1, parts: ["intro", "B", "break"], vol: 1.5 },
      { sound: "sandGust", at: "x...............", every: 2, parts: ["intro", "A", "A2", "break"], vol: 1.4 },
      { sound: "scarabs", at: "....x...........", every: 4, offset: 2 },
    ],
  },

};

/** The title screen: a heroic hunt in mixolydian with big toms (owner, 2026-12-05: "the main menu needs music"). */
export const TITLE_SONG: Song = {
  // "Are You Ready?", the follow-up to the real NomNom main theme by Can1Live (owner, 2026-12-12: "make a new title
  // screen version in the same style as the songs we've been making with the actual version as its base, like a follow
  // up"). The real theme (artifacts/music-reference, measured 2026-12-12): C minor / E-flat major at about 96 bpm, quiet
  // keys first, a build under "The world of NomNom is waiting ... Are you ready?", then the band on A-flat and C minor,
  // turning through F minor, E-flat and B-flat. This one keeps its key, tempo and chords and starts the same way, on the
  // keys alone; its tune is its own, an answer to the real one, and its chorus hook calls in the rhythm of "Are you
  // ... ready?". It plays on the title screen once the real theme has ended. The battle anthem it replaces (G minor,
  // 138, owner 2026-12-06/07) is in the history.
  name: "Are You Ready?", gain: 1, bpm: 96, root: 36, scale: MINOR, chords: [5, 0, 5, 0, 5, 2, 5, 0],
  intro: "pad", band: "drop", style: ["glam"],
  // Pass 1, structure (owner, 2026-12-12: "do 5 more passes on that follow up song"): its own shape, the real theme's
  // build kept: the keys alone, a verse with the beat, the band in the second verse, the chorus; a break that calls
  // "Are you ... ready?" on its own between the choruses; 64 bars, 2:40.
  form: [["A", 8], ["A2", 8], ["B", 8], ["break", 4], ["A2", 8], ["B", 8], ["break", 4], ["B", 8]],
  bridge: "5 _ _ _ 7 _ _ _ | . . . . . . . . | 9 _ 7 _ 7 _ _ _ | . . . . . . . .",
  fill: "SS.sMmL.", riff: { verse: "A..aA.a.A..aA.aa", chorus: "A...A...E...C.c." },
  lead: { wave: "p25", vol: 0.055, vib: 0.18 },
  // Pass 2, melody: the verse steps down through G to land on C; the chorus lifts above it, the hook "Are - you -"
  // on A-flat and C, "rea-dy?" up to E-flat, then a climb to the top A-flat and home to C.
  melody: "9 _ 8 7 5 _ 7 _ | 9 _ 11 _ 9 _ _ _ | 9 _ 8 7 5 _ 7 _ | 11 _ 12 11 9 _ _ _ | 12 _ 11 _ 9 _ 7 _ | 8 _ 9 _ 11 _ 9 _ | 8 _ 7 _ 5 _ 4 _ | 7 _ _ _ _ _ . .",
  melodyB: "12 _ _ _ 14 _ _ _ | 16 _ 14 _ 14 _ _ _ | 12 _ _ _ 14 _ _ _ | 18 _ 16 _ 14 _ _ _ | 17 _ _ _ 14 _ 12 _ | 16 _ 15 _ 13 _ 11 _ | 12 _ 14 _ 16 _ 19 _ | 18 _ _ _ 14 _ . .",
  // Pass 3, harmony and bass: the chorus moves on its third bar (B-flat under the hook's second call) rather than sitting
  // on A-flat three bars; its own bass line drives in pushed eighths and octaves under the hook.
  chordsB: [5, 5, 6, 0, 3, 2, 5, 0],
  bass: { wave: "tri", vol: 0.34, pattern: "0.00.0o.0.0.4.o." },
  bassB: "00.0o.0.00.0o.4.",
  layers: [{ kind: "pad", wave: "tri", vol: 0.028 }, { kind: "arp", wave: "p12", vol: 0.018, oct: 2, pattern: "0120312003120213" }],
  // Pass 4, drums: the verse keeps a plain backbeat under the keys; the chorus doubles the snare with a clap, with
  // an extra clap before the second, a low tom answering the hook; its own tuning, a little low and heavy.
  kit: { kick: "x.....x...x.....", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x." },
  kitB: { kick: "x.x...x.x.x...x.", snare: "....x.......x...", clap: "....x.....x.x...", hat: "xxx.xxx.xxx.xxx.", low: "..............x." },
  kitTune: 0.92,
  // Pass 5, mix (recorded whole and measured, 2026-12-12): intro -32 dB, the keys' verse -23, the band's verses -19,
  // the choruses -18.2 (above every verse, level with the Sector songs: Zoe's Garage -18.2 whole), the breaks -23 (the
  // call alone), the outro -24; peaks -3 dBFS.
  // Pass 5, texture: a crowd shouting back on the hook's last beat in the chorus, and a war horn on the chorus's first
  // bar: the explorers answering "Are you ready?" and heading out.
  foley: [
    { sound: "hey", at: "............x...", every: 2, offset: 1, parts: ["B"], vol: 0.8 },
    { sound: "warHorn", at: "x...............", every: 8, parts: ["B"], vol: 0.6, bar: 0 },
  ],
};


/** When no Sector is known: a song of the region. */
export const REGION_SONG: Record<string, number> = { city: 110, jungle: 116, water: 122, tundra: 124, mountain: 127, desert: 130 };

/**
 * How a song runs from start to end, 2:30 to 3:00 (owner, 2026-12-06: "extend all songs to around 2:30-3 minutes";
 * before, 2026-12-05, 90 to 120 seconds), made from its eight bars: an intro (the beat and the bass), the theme, the
 * theme again in harmony, a middle part (the theme a fourth up, other chords and a lighter beat), now and then a drum
 * break, the theme again, and an outro that winds down; the cycle comes round again as a song needs the length.
 */
export type Section = "intro" | "A" | "A2" | "B" | "break" | "outro";
export type ArrangedBar = { section: Section; bar: number };

const arranged = new Map<Song, ArrangedBar[]>();
export function arrangement(song: Song): ArrangedBar[] {
  const hit = arranged.get(song);
  if (hit) return hit;
  const barSec = ((song.steps ?? 16) * 60) / song.bpm / 4;
  const target = Math.round(160 / barSec);
  const cycle: [Section, number][] = [["A", 8], ["B", 8], ["A2", 8], ["break", 4], ["A", 8], ["A2", 8], ["B", 8], ["A2", 8]];
  const out: ArrangedBar[] = [];
  const add = (section: Section, n: number) => {
    for (let b = 0; b < n; b++) out.push({ section, bar: b % 8 });
  };
  add("intro", song.hot ? 2 : song.intro === "cold" ? 0 : 4);
  // A song that rises into its hook starts its cycle at the chorus.
  const from = song.rise ? 1 : 0;
  // A song with its own form plays it once, as written (owner, 2026-12-09: each song built as its own).
  if (song.form) {
    for (const [sec, n] of song.form) add(sec, n);
    add("outro", 4);
    arranged.set(song, out);
    return out;
  }
  for (let k = 0; out.length + 4 < target || k === 0; k++) {
    const form = song.form ?? cycle;
    const [sec, n] = form[(k + from) % form.length]!;
    // Never end on a break or a middle part: the theme comes back before the outro.
    if (out.length + n + 4 >= target && (sec === "break" || sec === "B")) {
      add("A2", 8);
      break;
    }
    add(sec, n);
  }
  add("outro", 4);
  arranged.set(song, out);
  return out;
}

/** A song's length in seconds. */
export function songSeconds(song: Song): number {
  return (arrangement(song).length * (song.steps ?? 16) * 60) / song.bpm / 4;
}
