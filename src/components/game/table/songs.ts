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
 *   `pad` holds the chord through each bar; a `drone` holds the key's root and fifth (`shimmer`: a copy that many Hz off, so
 *   the two beat slowly, Faraday's two-frequency shimmer, for the mystical places).
 * - `kit`: a drum's hits, one character a step (`x` hard, `o` soft).
 */
import type { FoleyKey } from "./voices";

export type Wave = "sq" | "p25" | "p12" | "tri" | "saw" | "sine";
export type DrumKey = "kick" | "low" | "mid" | "high" | "shaker" | "clap" | "block" | "snare" | "hat" | "metal" | "timp" | "cowbell" | "k808";
/** `drone`: the key's root and fifth held under every chord (a hurdy-gurdy's drone strings), the buzz chopped on `x`.
 * `parts`: only in those sections, so a part can grow through the song (the Kraken's coils). */
/**
 * A layer's own voice, in place of its wave (audio.ts `GEAR_VOICES`): `musicbox` a struck comb tooth, its metallic
 * overtone ringing off fast; `cog` a gear tooth, a pitched tick with a click; `glass` a crystal struck, long and
 * shimmering (owner, 2026-12-12, on Belmonti's Arcanum: "the saw arpeggio sound lacks definition, it still a generic
 * sound"); `blip` a lab readout, a short square chirping down onto its note (Cliffview Labs); `mallet` an ice bar
 * struck with a mallet, bright and short, its fourth partial ringing off (Slippery Caverns).
 */
export type GearVoice = "musicbox" | "cog" | "glass" | "blip" | "mallet";
/**
 * `cycle`: the pattern turns on its own length across the bar lines, not once a bar (a 9-step gear against a 12-step
 * bar meets the downbeat the same way only every third bar), so gears of different lengths never line up the same way
 * twice in a row (CYMATICS.md §3: Belmonti's clockwork as a 3-against-4). `down`: it keeps playing in a part pulled
 * back to its heart (PartTurn `down`), as held pads and drones do.
 */
export type Layer = { kind: "arp" | "roll" | "stab" | "pad" | "drone"; wave: Wave; vol: number; pattern?: string; oct?: number; parts?: Section[]; shimmer?: number; voice?: GearVoice; cycle?: boolean; down?: boolean };
/**
 * The resonant body a place's song rings in (owner, 2026-12-12, after the shapes-from-sound study: "everything has a
 * resonate frequency"; build "each place a resonant body"): the melodic parts excite the place's own frequencies, tuned
 * to the song's key. The body types are one table in audio.ts (`BODIES`).
 */
export type Body = "wood" | "glass" | "bell" | "stone" | "metal" | "water" | "air";
/**
 * The instrument that sings a song's voice line (owner, 2026-12-13: "the voice doesn't need to sound like real voice,
 * instrumental voices are ok as long as they sound good. making them flat and generic can ruin a songs vibe"): `brass`
 * a horn section's shout, `squeeze` a squeezebox (accordion, concertina), `sax` a saxophone, `flute` a wooden flute,
 * `theremin` an eerie gliding wail. The voices are one table in audio.ts (`CALL_VOICES`).
 */
export type CallVoice = "brass" | "squeeze" | "sax" | "flute" | "theremin";
/** The band guitar's tone (`Song.bandTone`; the tones are one table in audio.ts, `BAND_TONES`). */
export type BandTone = "fuzz" | "crunch" | "twang" | "jangle" | "growl";
/** The sound of a song's wall (`Song.wall`). */
export type WallSound = "saws" | "organ" | "horde" | "engine";
/** A voice line: `line` (melody notation, one or more bars) sung by `voice` in the listed parts, starting on each of
 * `bars` (bars of the part, 0 the first; default 0). */
export type Call = { line: string; voice: CallVoice; parts: Section[]; bars?: number[]; vol?: number; oct?: number };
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
  /** `guitar`: the tune on a lead guitar (the band's drive and cabinet, wide vibrato, sliding), for a solo (owner, 2026-12-12: "synths and guitar solos"). */
  /** `uni`: the lead as two voices that many cents apart, whatever its wave (a soft triangle made wide and smooth: owner,
   * 2026-12-13, on Slippery Caverns: "the saw lead sounds squeaky like a tiny horn, it needs to be smoother"); else the
   * buzzy waves get 9 and the soft ones one voice. */
  /** `rise`: each note eased in over that many seconds, as a bow, a breath or a voice does (the research: soft attacks
   * for bowed, blown and sung voices, MUSIC_KNOWLEDGE.md §1); else struck. */
  lead: { wave: Wave; vol: number; oct?: number; vib?: number; slide?: boolean; echo?: boolean; staccato?: boolean; pluck?: boolean; guitar?: boolean; rise?: number; uni?: number };
  /** The tune on another instrument in some parts (Dock City Market's world tour: a different one every eight bars). */
  leadBy?: Partial<Record<Section, Song["lead"]>>;
  melody: string;
  /** The verse's second tune, for a verse part with `{ alt: true }` (Dock City Market: the shanty squared onto the
   * city's grid, owner, 2026-12-12: "keep the chorus and rhythm update with new vibes"). */
  melody2?: string;
  /** The chorus: a second melody, over its own eight chords, for the middle part (else the theme a fourth up). */
  melodyB?: string;
  /** A second chorus tune for a repeat, so a chorus heard again is not the same (a form part with `{ alt: true }`;
   * owner, 2026-12-12, on Are You Ready?: "The main chorus is a little to repetitive"). */
  melodyB2?: string;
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
  /** Voice lines, each sung by an instrument (crew shouts, chants, calls), never a flat placeholder voice. */
  calls?: Call[];
  /** The place's resonant body (audio.ts `BODIES`); none rings when not set. */
  body?: Body;
  /**
   * Ratios as mood (the shapes-from-sound study: simple ratios close into calm, symmetrical figures, complex ones
   * tangle): `open` voices the pads and stabs in root, fifth and octave (safe places); `tense` adds a half step rubbing
   * above the root (dangerous ones). Else the plain triad.
   */
  voicing?: "open" | "tense";
  /**
   * The wall: a sound held under every bar, the bar's chord swelling with the part (owner, 2026-12-13: "the note is
   * only 20% of the equation, the other 80% is the force behind it"). The recording scope (scope/listen.ts) read every
   * reference the owner gave: between their hits the sound stays 6-11 dB under the hits; ours fell 18-21 dB, hits in
   * silence. The wall is what the hits push through. `saws` detuned synth saws (synthwave), `organ` a reedy organ and
   * drone (folk, hurdy-gurdy), `horde` a low ritual drone that thickens part by part (the Vikings theme), `engine` a
   * diesel idling under the song, its firing loping on the beat (Zoe's shop). The sounds are one table in audio.ts
   * (`WALLS`). It opens up in the chorus, sinks in the break, and rings out through the outro.
   */
  wall?: { sound: WallSound; vol: number; oct?: number };
  /**
   * `fade`: the song dies away across its outro, all of it, instead of stopping on its last hit (the scope read the
   * references' last bar 17 dB under their usual loudness at the median, ours 6; owner, 2026-12-12, on the Kraken:
   * "ends abruptly, needs a smooth outro").
   */
  ending?: "fade";
  /**
   * The song's top, in dB, a shelf from 3 kHz up (the owner's Danger Days, read by the scope, keeps 14-22% of its sound
   * over 2 kHz; our songs kept 1-2%). 0 when not set.
   */
  air?: number;
  /**
   * The players' hand (owner, 2026-12-13, after Miles Davis: "the note is only 20% of music, the other is the
   * motherfucker playing the music"; the scope read the owner's band references 4-35 ms loose, ours 1-4): each drum's
   * steady lean off the grid in ms (a snare laid back, a hat pushed ahead), `band` the guitars' lean against the kick,
   * and `vary`, how much each hit's strength changes from one to the next (0.18 = up to 18%). A pocket, not random
   * timing: random looseness does not swing (the research in MUSIC_KNOWLEDGE.md §5); the strengths vary, seeded, the
   * same each time the song plays.
   */
  hand?: Partial<Record<DrumKey | "band" | "lead", number>> & { vary?: number };
  /**
   * The walk (owner, 2026-12-12, on Tangleroot Ravine: "Rhythm should match the trip and stumble, some parts are still
   * trying to catch their balance as the feet, some parts are arms swinging trying to find a hold point"): eight bars
   * of steps, one character a step ("|" and spaces for reading), for the feet, the drums, the bass and the style's
   * groove: `x` a step, `.` a missed step (the foot caught), `<` landing early (a third of a step, rushing to catch
   * yourself), `>` landing late (a stagger). The tune, the layers and the place play on as written: the arms.
   */
  stride?: string;
  /**
   * Cuts, in dB, for the kinds of part that stand out (owner, 2026-12-14: "bring the loudest parts down to better
   * match the rest of the song ... one part that is a lot louder than the others, it stands out too much"), keyed by
   * section and its pull-back (`A`, `B`, `break`, `intro`, `outro`, `A:down`, `break:bare`, ...): written by the
   * loudness meter (`npm run songs:loudness -- --level <songs>`), which measures each kind of part (EBU R128) and brings
   * the loudest kind of part down when it stands more than 2 LU over the next loudest. Never a lift: the quiet parts keep their quiet.
   */
  levels?: Record<string, number>;
  /**
   * The song's drums, in dB (a cut): background music for a card game (owner, 2026-12-15: "it can't be overwhelmingly
   * loud or distracting"), so where a song's hits stand far out of the sound around them (the scope's `punch`), the
   * kit comes down under the rest. 0 when not set.
   */
  drums?: number;
  /** The song's loudness trim, so every song plays as loud as the others (measured; 1 when not set). */
  gain?: number;
  /**
   * The rock band (owner, 2026-12-06, after NomNom's own videos), chosen per song from its Sector's vibe sheet
   * (docs/nomnom/SECTOR_VIBES.md): `always` from the first bar, `drop` for the second theme and the chorus, none for
   * the quiet, eerie and gentle places.
   */
  band?: "always" | "drop" | "chorus";
  /**
   * The band guitar's tone (owner, 2026-12-16: "don't use any saw for leads or solo or rhythm"; four songs' bands had
   * sounded the same): `fuzz` a square through the drive, `crunch` a nasal pulse, `twang` a round triangle, `jangle` a
   * thin bright pulse, `growl` a square with a low octave. `fuzz` when not set.
   */
  bandTone?: BandTone;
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
  form?: ([Section, number] | [Section, number, PartTurn])[];
  /** `bar`: only on that bar of each of its sections (0 = the first), for a sound that happens once, like an ending. */
  /** `down`: it also plays in a part pulled back to its heart (PartTurn `down`), where the other sounds rest. */
  foley?: { sound: FoleyKey; at: string; every?: number; offset?: number; parts?: Section[]; vol?: number; bar?: number; down?: boolean }[];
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
  // void, teleporting, building with magic, aether punk"; 2026-12-12: "I like the clock, the saw is pretty repetitive",
  // "the saw arpeggio sound lacks definition, it still a generic sound". Rewritten 2026-12-13 as one night in the
  // study (SONG_PLAN.md), after Wintergatan's Marble Machine (a build from almost nothing, a stall, a restart): the
  // clock and the crystal humming; the first gear, a music box alone; more gears engaging at their own ratios (a
  // 9-tooth cog and a 16-tooth crystal wheel against the 12-step bar, never meeting the same way twice in a row); the
  // machine running and the band with it; the secret in the chorus, the crystal ringing; a teleport misfiring and the
  // machine stalling to the music box and the clock; cranked back up, the key lifting; then winding down.
  108: {
    // The wall (detuned synth saws), low: the machine's hum under it all.
    wall: { sound: "saws", vol: 0.065 },
    name: "Secrets of the Deep Past", body: "metal", gain: 0.906, air: 4, bpm: 100, steps: 12, root: 45, scale: HARMONIC, chords: [0, 0, 3, 3, 5, 5, 4, 4], band: "drop", bandTone: "twang", riff: { verse: "A.ab.aA.ab.c", chorus: "A..eA.A..dA." }, intro: "place", fill: "..h.ml", ending: "fade", kitTune: 1.14,
    // The first gear alone; then the tune over a heartbeat; then the machine. The stall: the music box and the clock.
    form: [["A", 4, { down: "bare" }], ["A", 8, { down: true }], ["A2", 8], ["B", 8], ["break", 4], ["A2", 8], ["B", 8, { alt: true }], ["break", 4, { down: "bare" }], ["break", 4, { down: true }], ["A", 4, { down: true }], ["A2", 8], ["B", 8], ["B", 8, { lift: 2 }]],
    lead: { wave: "p12", vol: 0.06, vib: 0.25, echo: true },
    // A tinkerer's hands: the cogs' metal a hair ahead, the snare laid back, every strike a little different.
    hand: { metal: -5, hat: -3, snare: 9, band: 6, vary: 0.22 },
    // The tunes, new (owner, 2026-12-15: "the lead/chorus has been used in other songs before, wright a new one. A lot
    // of your leads and chorus's are very predictable and repetitive"; its second chorus shared two bars with the
    // Bonfire's, and every line turned the same down-and-back figure, each bar the last one a step up). The verse: the
    // tinkerer's motif coming in off the beat (an octave leap and a turn on the raised seventh), never repeated a step
    // up; harmonic minor's augmented second (F to G#) as the arcane colour; a sudden leap to the top in the fourth bar;
    // a quick run in the sixth; phrases of 2, 2, 2 and 2 bars that never end in the same place; it stops on the
    // leading tone, unresolved. The chorus, the secret: hemiola, three even beats across the 6/8 bar (the crystal's
    // wheel against the machine's), wide leaps, a long gap of breath, the high G# once; it too ends unresolved. The
    // second chorus turns the first inside out: starting off the beat, falling where the first rose, the hemiola
    // climbing to the only top note at the end. The break: the misfire, notes stuttering like a teleport that will not
    // fire.
    melody: ". . 4 _ 7:6 4 | 2 _ _ . 1 2 | 5 _ 6 _ 5 3 | _ . . 10 _ 9 | 9 _ 8 _ . 5 | 4:5 6:7 9 _ _ . | 8 _ 6 _ 3 _ | 4 _ _ 6 _ .",
    melodyB: "12 _ 9 _ 7 _ | _ _ 13 _ _ . | 12 _ _ 10 _ _ | . 8 9 10 _ . | 11 _ 9 _ 7 _ | 4 _ _ . . . | . . 13 _ 11 _ | 8 _ _ _ 6 _",
    melodyB2: ". 9 _ 12 _ 9 | 13 _ _ 12 _ . | 10 _ 7 _ 5 _ | _ _ . 6 7 _ | 9 _ _ 11 _ 9 | 7 _ . . 4:5 6 | 8 _ 11 _ 13 _ | _ _ _ 11 _ .",
    bridge: "4:4 4 . 5:4 . . | 6 _ _ _ . . | 1:1 1 . 2:1 . . | 8 _ _ 6 _ .",
    chordsB: [5, 5, 3, 3, 0, 0, 4, 4],
    bass: { wave: "sq", vol: 0.2, pattern: "0..0..4..0.." },
    bassB: "0..4.20..4.2",
    layers: [
      // The crystal humming under its glass, two tones beating slowly.
      { kind: "drone", wave: "sine", vol: 0.02, oct: 0, shimmer: 0.6 },
      // The first gear: a music box turning, alone at first, still turning when the machine stalls.
      { kind: "roll", wave: "sine", voice: "musicbox", vol: 0.05, oct: 3, pattern: "0.1.2.3.2.1.", parts: ["A", "A2", "B", "break"], down: true },
      // A 9-tooth cog engaging with the second verse, meeting the downbeat the same way only every third bar.
      { kind: "arp", wave: "tri", voice: "cog", vol: 0.05, oct: 2, pattern: "0..2.1..4", cycle: true, parts: ["A2", "B"] },
      // The crystal wheel, 16 teeth, turning with the machine: it rings out the secret in the chorus.
      { kind: "arp", wave: "sine", voice: "glass", vol: 0.035, oct: 2, pattern: "3.....2...4.....", cycle: true, parts: ["A2", "B"] },
    ],
    kit: { kick: "x.....x.....", snare: "...x.....x..", metal: "..o..o..o..o", hat: ".o...o...o.." },
    kitB: { kick: "x..x..x..x..", snare: "...x.....xxx", metal: "x.o.o.x.o.o.", hat: ".x.x.x.x.x.x" },
    calls: [
      // The void answering through the glass in the first break: a theremin's glide.
      { line: "7 _ _ 6 _ _ | 4 _ _ _ _ _ | 5 _ _ 3 _ _ | 2 _ _ _ _ _", voice: "theremin", parts: ["break"], vol: 0.04 },
    ],
    foley: [
      // The clock the owner likes, through everything, the stall too.
      { sound: "tick", at: "x.....x.....", parts: ["intro", "A", "A2", "B", "break", "outro"], vol: 0.5, down: true },
      { sound: "tock", at: "...x.....x..", parts: ["intro", "A", "A2", "B", "break", "outro"], vol: 0.5, down: true },
      // The void humming as the parts are gathered, and under the stall (each on its moment, 2026-12-15: they were on
      // timers).
      { sound: "voidHum", at: "x...........", parts: ["intro"], bar: 0, vol: 0.4 },
      { sound: "voidHum", at: "x...........", parts: ["A"], bar: 4, vol: 0.4, down: true },
      { sound: "voidHum", at: "x...........", parts: ["outro"], bar: 0, vol: 0.4 },
      // Tinkering: a part fitted as the machine is built, a gear engaging as each chorus turns.
      { sound: "tinker", at: "x...........", parts: ["intro"], bar: 2 },
      { sound: "tinker", at: "x...........", parts: ["A2"], bar: 3 },
      { sound: "tinker", at: "......x.....", parts: ["B"], bar: 4 },
      // A test teleport as the machine first runs.
      { sound: "teleport", at: "......x.....", parts: ["A2"], bar: 6, vol: 0.6 },
      // The misfire: teleports stuttering and the aether venting while the machine stalls.
      { sound: "teleport", at: "x.....x.....", parts: ["break"], bar: 0, vol: 0.55, down: true },
      { sound: "aetherVent", at: ".........x..", parts: ["break"], bar: 1, vol: 0.7, down: true },
      { sound: "teleport", at: "x...........", parts: ["break"], bar: 2, vol: 0.5, down: true },
      { sound: "aetherVent", at: ".........x..", parts: ["break"], bar: 3, vol: 0.6, down: true },
    ],
  },
  // Cliffview Labs: a great device on a snowy sea cliff at night (the card: a cannon-like machine in ice and blue);
  // "premiere device research facility… a VERY thorough resumé"; Artifacts and Mods cheaper. Owner, 2026-12-12: "this
  // will need a full rework to match the vibe of nomnom, it's a little to bland and generic. Sounds like elevator music
  // or grocery store music". Rewritten 2026-12-13 as one experiment (SONG_PLAN.md), after the Synth Wars' wall and
  // Astrix's build: the lab at night (sea wind, sonar); the sequencer's readout alone; the tune over a heartbeat;
  // the machine and the band, a rolling bass under it; the first test (the chorus), its charge rising and fizzling
  // out to the readout; adjustments over a heartbeat; a second test; a held breath while it charges; the
  // breakthrough a key up, the beam firing; the lab lit up. The second take rounder and softer (owner,
  // 2026-12-13: "it's a little loud and abrasive"): a round bass, soft stabs, no screaming guitar, a lower wall.
  109: {
    // The wall (detuned synth saws): the Synth Wars' wall, held softer (owner, 2026-12-13: "a little loud and abrasive").
    wall: { sound: "saws", vol: 0.06 },
    name: "Premiere Research", body: "glass", gain: 1.31, bpm: 120, root: 41, scale: LYDIAN, chords: [0, 0, 1, 1, 5, 5, 4, 1], band: "drop", bandTone: "jangle", riff: { verse: "A..aA..aA.aaB.a.", chorus: "A..A....A..A.B.." }, intro: "place", fill: "..s.SsSS", kitTune: 1.22, ending: "fade",
    form: [["A", 4, { down: "bare" }], ["A", 8, { down: true }], ["A2", 8], ["B", 8], ["break", 4, { down: "bare" }], ["A", 4, { down: true }], ["A2", 8], ["B", 8, { alt: true }], ["break", 2, { down: "bare" }], ["B", 8, { lift: 2 }], ["A2", 8, { lift: 2 }]],
    // The experimenter: a thin pulse sliding between notes, a little vibrato; tight on the grid but by hand.
    lead: { wave: "p25", vol: 0.05, vib: 0.15, slide: true, echo: true },
    hand: { snare: 6, clap: 8, hat: -4, band: 4, lead: -3, vary: 0.16 },
    // Each bar asks and checks: repeated notes like a reading, leaps to the raised fourth (the lydian wonder).
    melody: ". 4 _ 3 4 _ . 7 | _ _ 6 _ 4 _ . . | 5 _ _ 3 _ _ 1 _ | 2:3 5 _ . . . 8 _ | _ . 9 _ _ 7 5 _ | 4 _ 3 _ _ . . . | . . 6:8 11 _ _ 10 _ | 8 _ _ _ 3 _ . .",
    // The test: a hook held and hammered over the machine.
    melodyB: "11 _ _ 8 _ _ 13 _ | _ _ _ _ 11 _ . . | . . 12 _ _ 9 _ 7 | _ _ . 9:10 12 _ . . | 9 _ 10 _ 11 _ _ . | . 7 _ 9 _ . 4 _ | 12 _ _ 15 _ _ . . | _ _ 12 _ 10 _ . .",
    melodyB2: ". . 8 _ 11 _ . 13 | _ _ 12:11 8 _ . . . | 9 _ . 9 _ . 12 _ | 10 _ 9 _ _ . . . | . 11 _ _ 13 _ _ . | 11 _ 9 _ 7 _ _ . | 8 _ _ 10 _ _ 12 _ | _ _ 14 _ _ _ . .",
    chordsB: [4, 4, 5, 5, 0, 0, 1, 1],
    // A rolling bass between the kicks (Astrix), round.
    bass: { wave: "tri", vol: 0.21, pattern: ".000.000.000.040" },
    bassB: ".0o0.0o0.4o4.2o2",
    layers: [
      // The device humming on the cliff, under everything, so the quiet parts are not empty (owner, 2026-12-13: "even
      // out the loudness so there aren't parts that are way louder than others").
      { kind: "drone", wave: "sine", vol: 0.055, oct: 0 },
      // The readout: the sequencer switching cells on, alone at first, still reading when a test fizzles.
      { kind: "arp", wave: "sq", voice: "blip", vol: 0.07, oct: 2, pattern: "0.2.1.4.0.2.3.1.", down: true },
      // The machine's stabs in the tests.
      { kind: "stab", wave: "p25", vol: 0.02, oct: 1, pattern: "x.....x.....x...", parts: ["B"] },
    ],
    kit: { kick: "x...x...x...x...", clap: "....x.......x...", hat: "..x...x...x...x." },
    kitB: { kick: "x...x...x...x.x.", snare: "....x.......x...", clap: "....x.......x...", hat: "..x.x.x...x.x.x." },
    foley: [
      // The lab at night.
      // The sea wind blowing steadily, so no ping lands on silence.
      { sound: "seaWind", at: "x.......x.......", parts: ["intro", "A", "A2", "break", "outro"], vol: 0.4, down: true },
      // The sonar pinging out over the dark sea, and the readout printing results after each test (each on its moment,
      // 2026-12-15: they were on timers).
      { sound: "sonar", at: "x...............", parts: ["intro"], bar: 0, vol: 0.35 },
      { sound: "sonar", at: "x...............", parts: ["intro"], bar: 2, vol: 0.35 },
      { sound: "sonar", at: "x...............", parts: ["A"], bar: 2, vol: 0.35, down: true },
      { sound: "sonar", at: "x...............", parts: ["A"], bar: 6, vol: 0.3, down: true },
      { sound: "sonar", at: "........x.......", parts: ["break"], bar: 1, vol: 0.35, down: true },
      { sound: "printer", at: "........x.......", parts: ["A2"], bar: 2 },
      { sound: "printer", at: "........x.......", parts: ["B"], bar: 6 },
      // Each test charging up in its last bar; the first fizzling out; the beam firing on the chorus's downbeat.
      { sound: "charge", at: "x...............", parts: ["B"], bar: 7, vol: 0.7 },
      { sound: "fizzle", at: "x...............", parts: ["break"], bar: 0, vol: 0.5, down: true },
      { sound: "charge", at: "x...............", parts: ["break"], bar: 2, vol: 0.55, down: true },
      { sound: "beam", at: "x...............", parts: ["B"], bar: 0, vol: 0.55 },
    ],
  },
  // Dino Mart: an overgrown storefront, neon OPEN and DINO MART signs, warm orange through the vines; "Mt. City's
  // one-stop-shop for all things DINO!"; Dinos +1 heart. Owner, 2026-12-08: go with the pitch: a shop jingle you can't
  // get out of your head, bright city pop, the glam guitar only on the big chorus. Owner, 2026-12-12: "the sound
  // effects are happening in nonsensically" (they rang on timers). Rewritten 2026-12-13 as a day at the shop
  // (SONG_PLAN.md), every sound on the story: the doors open (the chime, once) on the jingle over a heartbeat; the shop
  // busy; a sale rung up after each chorus line; the jungle creeping through the shop's grid (a figure turning in
  // threes against the fours); a dino breaking loose in the aisles (its roar, the band crashing); the jungle and the
  // shop at once; calm again; the last rush a key up; closing time (the till, the chime, the doors shut).
  110: {
    // The wall (detuned synth saws): owner, 2026-12-13, a held body under every song so its shape flows.
    wall: { sound: "saws", vol: 0.09 },
    name: "All Things Dino", body: "wood", gain: 1.266, bpm: 128, root: 43, scale: MAJOR, chords: [0, 4, 5, 3, 0, 4, 3, 4], band: "drop", bandTone: "crunch", riff: { verse: "A.a.a.A.a.A.a.a.", chorus: "A.a...a.A.a...a." }, intro: "lead", fill: "S..S.mlL", kitTune: 1.06, drums: -4, ending: "fade",
    form: [["A", 8, { down: true }], ["A", 8], ["B", 8], ["A2", 8], ["break", 4], ["B", 8, { alt: true }], ["A2", 8], ["break", 4], ["A", 8, { down: true }], ["B", 8, { lift: 2 }]],
    lead: { wave: "sq", vol: 0.05, vib: 0.1 },
    hand: { snare: 6, block: -4, band: 5, vary: 0.15 },
    melody: ". 2 4 . 9 _ 7 . | 8 _ 6 _ . . . . | . . 7 9 _ . 11 _ | 10 _ _ . 7 _ 5 _ | . 2 4 . 11 _ 9 . | 8 _ . 6 _ 4 . . | 3:5 7 _ 5 3 _ . . | 1 _ _ 6 _ . . .",
    melodyB: "10 _ _ 7 _ _ 12 _ | _ _ _ . 10 _ 9 _ | . . 11 _ 9 _ _ 7 | _ _ 4:5 6:7 9 _ . . | 12 _ _ 10 _ _ 7 _ | _ _ 8 _ 7 _ . . | . 8 _ 11 _ _ 13 _ | _ _ 11 _ . . 8 .",
    // The second chorus's own tune (owner, 2026-12-12: two passes after the references).
    melodyB2: ". 12 _ 10 . 12 _ . | 10 _ _ _ . . 9 7 | 9 _ . 7 _ . 4 _ | _ _ _ . 2:4 7 _ . | . 10 _ 12 . 10 _ . | 7 _ 5 _ 3 _ . . | 6 _ 8 _ 11 _ 14 _ | _ _ 13 _ _ . . .",
    bridge: "7 . 7 . 6:5 4 . . | 9 _ . . . . 2:1 0 | . 4 . 4 . 8 _ _ | 6 _ _ _ . . . .",
    chordsB: [3, 3, 0, 0, 3, 3, 4, 4],
    bass: { wave: "tri", vol: 0.34, pattern: "0.0.4.0.0.0.4.o." },
    bassB: "0.4.0.4.5.4.3.o.",
    layers: [
      { kind: "stab", wave: "sq", vol: 0.03, oct: 1, pattern: "..x...x...x...x." },
      // The jungle growing through the shop: a figure turning every twelve steps against the sixteen of the bar
      // (three against four), only once the jungle creeps in.
      { kind: "arp", wave: "tri", vol: 0.03, oct: 2, pattern: "0..2..1..3..", cycle: true, parts: ["A2", "break"] },
    ],
    kit: { kick: "x.......x.x.....", snare: "....x.......x...", low: "x...............", block: "..x.......x....." },
    kitB: { kick: "x...x...x...x...", snare: "....x..x....x...", low: "x.......x.......", block: "..x...x...x...x." },
    foley: [
      // The doors open (the intro's first bar) and shut at closing time (the outro's last).
      { sound: "doorChime", at: "x...............", parts: ["intro"], bar: 0 },
      { sound: "doorChime", at: "........x.......", parts: ["outro"], bar: 3 },
      // A sale rung up in the rest after each chorus line; the last sale of the day at closing.
      { sound: "register", at: "............x...", parts: ["B"], bar: 3 },
      { sound: "register", at: "........x.......", parts: ["B"], bar: 7 },
      { sound: "register", at: "x...............", parts: ["outro"], bar: 1, vol: 0.8 },
      // The dino breaking loose: once as each break begins, the band crashing in after it.
      { sound: "dinoRoar", at: "x...............", parts: ["break"], bar: 0, vol: 1.1 },
    ],
  },
  111: {
    name: "You Break It, I Remake It", body: "metal", gain: 1.182, air: 8, bpm: 148, root: 38, scale: MIXO, chords: [0, 0, 0, 0, 6, 6, 3, 3], band: "drop", bandTone: "fuzz", riff: { verse: "aaAa.aaAa.aaAa.A", chorus: "A...A...E.E.A..." }, intro: "place", fill: "s.sSsSSS", kitTune: 0.78, drums: -3,
    // Its life (pass 2, 2026-12-13): each part grows from the last (the verse the shop and the voice, the second verse
    // the guitars, the chorus the wall); a breath after the first chorus; the pull-back to its heart, the radio crackling
    // in; and two bars held still before the last chorus.
    form: [["A", 8], ["A2", 8], ["B", 8], ["break", 4], ["A", 8], ["A2", 8], ["B", 8, { alt: true }], ["break", 8, { down: true }], ["A", 8], ["A2", 8], ["B", 8], ["break", 2, { down: true }], ["B", 8, { lift: 2 }]],
    // The shop runs under it all: the big diesel idling on the root, firing on the eighths; in the pull-back it is the
    // heartbeat that is left.
    wall: { sound: "engine", vol: 0.1, oct: -1 },
    // Played by hand (pass 1, 2026-12-13): the snare and claps laid back, the hats leaning ahead, the guitars a breath
    // behind the kick, every hit a little different (the album reads 4-12 ms loose; ours read 1-2).
    hand: { snare: 9, clap: 10, hat: -4, metal: -3, band: 7, vary: 0.18 },
    // The record's voice: a bright square in the verses, a lead guitar for the second verse and the choruses.
    lead: { wave: "sq", vol: 0.05, guitar: true, vib: 0.15, slide: true },
    leadBy: { A: { wave: "p25", vol: 0.055, vib: 0.1 } },
    // Shouted more than sung: repeated notes, a chant you could yell over the shop.
    melody: ". 7 _ 4 . 4 6 _ | 4 _ . . . 2 4 2 | 0 _ _ . 7 _ 6 _ | 4 _ . . . . . . | 6 6 . 8 _ . 10 _ | 9 _ 8 _ 6 _ . 4 | 5 _ 3 _ . 5 7 _ | _ _ . . 6 _ 3 _",
    // The chorus: long notes high up, the anthem.
    melodyB: "10 _ _ 7 _ _ 9 _ | . . . . 12 _ 10 _ | 11 _ . 11 9 _ . . | . . . . 7 _ 4 _ | 13 _ _ _ 12 _ 10 _ | . . . . 8 _ 6 _ | 5:7 10 _ 12 _ _ 10 _ | 11 _ _ _ . . . .",
    melodyB2: "7 _ 10 _ 12 _ . . | . . . . 12 12 10 _ | 9 _ _ 7 _ _ 4 _ | . . . . 4 7 9 _ | 10 _ 8 _ _ . 6 _ | . . . . 13 _ 12 _ | 10 _ . 9 _ . 7 _ | 8 _ _ _ 11 _ . .",
    // The pull-back: one guitar, slow and honest.
    bridge: "7 _ _ _ _ . 6 _ | 4 _ _ _ . . . . | 2 _ _ 3 _ _ 4 _ | 6 _ _ _ _ _ . . | 9 _ _ _ . 7 _ _ | 6 _ _ _ _ _ . . | 3 _ . 4 _ . 5 _ | 7 _ _ _ _ _ . .",
    chordsB: [3, 3, 0, 0, 6, 6, 3, 4],
    bass: { wave: "sq", vol: 0.22, pattern: "0.0.0.0.0.0.0.0." },
    bassB: "0.0.0.0.0.2.4.2.",
    // Punk drive in the verses; the chorus four on the floor with the crowd's claps.
    kit: { kick: "x.....x.x.......", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", metal: "......x.......x." },
    kitB: { kick: "x...x...x...x...", snare: "....x.......x...", clap: "....x.......x...", hat: "xxxxxxxxxxxxxxxx" },
    // The crowd: a horn section shouting after each chorus line.
    calls: [
      { line: "7 _ 7 _ . . . .", voice: "brass", parts: ["B"], bars: [1, 3, 5], vol: 0.09 },
    ],
    foley: [
      { sound: "diesel", at: "x...............", parts: ["intro"], bar: 0 },
      { sound: "radioTune", at: "x...............", parts: ["intro"], bar: 2, vol: 0.9 },
      { sound: "radioTune", at: "x...............", parts: ["break"], bar: 0, vol: 0.7, down: true },
      { sound: "stick", at: "x...x...x...x...", parts: ["intro"], bar: 3, vol: 1.4 },
      // The machines lock into the record: the press on its backbeat, the tools in its gaps.
      { sound: "press", at: "....x.......x...", parts: ["A", "A2", "B"], vol: 0.55 },
      // Each tool on its moment in the work (2026-12-15: they were on timers): a wrench turned at the end of each verse
      // line, the grinder on a part, the impact gun as the second verse's guitars come in, the anvil struck as each
      // chorus line lands.
      { sound: "wrench", at: "..............x.", parts: ["A"], bar: 3 },
      { sound: "wrench", at: "..............x.", parts: ["A"], bar: 7 },
      { sound: "grinder", at: "........x.......", parts: ["A"], bar: 5, vol: 0.7 },
      { sound: "impactGun", at: "..........x.....", parts: ["A2"], bar: 0 },
      { sound: "grinder", at: "........x.......", parts: ["A2"], bar: 4, vol: 0.7 },
      { sound: "anvil", at: "x...............", parts: ["A2"], bar: 7, vol: 0.6 },
      { sound: "anvil", at: "x...............", parts: ["B"], bar: 3, vol: 0.6 },
      // Zoe's rocket launcher into each chorus, and to end it.
      { sound: "explosion", at: "x...............", parts: ["B"], bar: 0 },
      { sound: "rocket", at: "x...............", parts: ["outro"], bar: 3, vol: 1.2 },
    ],
  },
  // Hush Street Alley: a purple alley at night, red neon spilling from a doorway, the shadows deep; "Watch yourself,
  // the shadows bite back that way"; Discard to strike any Local. Owner, 2026-12-08: "sneaky crime, contraband, drug
  // deals, exotic animal sounds underground"; the first rewrite "nothing was updated" (its street sounds were too quiet
  // to hear). Noir phonk, low and sneaky. Rewritten 2026-12-14 as one walk down the alley (SONG_PLAN.md; owner:
  // "move on to the next song"), every sound on its moment: the walking bass and footsteps alone in the dark; the tune
  // in fragments over a heartbeat; the lookout's whistle (a muted sax) as the walk goes on; the deal in a doorway (a
  // lighter flicked as each chorus begins); stopping dead while something calls from under the street (pulled back:
  // a heartbeat, the drip, the critters; 2026-12-15, a bare part sat 11.6 LU under the last chorus); walking on; getting out a key up, the steps fading. The low end eased (the
  // render read 91% of it under 150 Hz) and the stabs lifted into the middle, where the alley's neon is.
  112: {
    // The wall (a low ritual drone), low: the street's dark (eased from 0.09: the low end drowned the alley).
    wall: { sound: "horde", vol: 0.05 },
    name: "The Shadows Bite Back", body: "stone", voicing: "tense", gain: 1.017, bpm: 88, swing: 0.25, root: 40, scale: DORIAN, chords: [0, 0, 3, 3, 0, 0, 4, 4], style: ["phonk"], intro: "bass", fill: "......s.", groove: { bell: "x.....x...x.....x..x....x.x.....", bellTones: [0, 1, 3, 2], clap: "..........x....." }, kitTune: 0.9,
    form: [["A", 8, { down: true }], ["A2", 8], ["B", 8], ["break", 4, { down: true }], ["A", 8], ["B", 8, { alt: true }], ["A2", 8], ["B", 8, { lift: 2 }]],
    // The steps fading as the walker gets out (2026-12-15).
    ending: "fade",
    lead: { wave: "p12", vol: 0.05, staccato: true },
    // A walker's hand: the hat a hair ahead, the snare laid back, each step a little different.
    hand: { hat: -4, snare: 10, lead: 6, vary: 0.2 },
    melody: "7 . 4 . . 2 _ . | . . 3 4 . 2 . 0 | 5 _ . . 3 . 5:6 7 | _ _ . 5 . . . . | . 4 . 2 _ . -1 _ | 0 _ . . 4 4# 5 . | 8 _ . 6 _ . 4 _ | _ _ 3 _ . . . .",
    melodyB: ". . 9 _ 10 . 7 _ | _ . 12 _ . 10 . . | 13 _ _ . 10 _ 8 _ | 6 _ . . . . . . | . 11 . 11 9 _ . 7 | _ _ 4 _ 5 . 7 . | 12 _ _ 11 _ . 10 _ | 8 _ _ _ . . . .",
    // The second chorus's own tune (owner, 2026-12-12: two passes after the references).
    melodyB2: "14 _ . 12 _ . 10 . | . 9 10 . 12 _ _ . | . . 13 _ . 15 _ . | 13 _ 10 _ _ . . . | 11 _ . 9 . 7 _ . | . 4 . 7 . 9 . 11 | _ _ 10 _ 8 _ . . | 11 _ _ _ . . . .",
    bridge: "7 _ _ . 5b _ 4 _ | . . . . 2 _ . . | 3 _ . 4 _ . 6 _ | 4 _ _ _ . . . .",
    chordsB: [3, 3, 6, 6, 0, 0, 4, 4],
    bass: { wave: "tri", vol: 0.3, pattern: "0...2...4...5..." },
    bassB: "0.2.4.5.4.2.1.0.",
    // The neon's flicker: stabs up in the middle of the sound (they sat in the low end, unheard).
    layers: [{ kind: "stab", wave: "p25", vol: 0.028, oct: 2, pattern: "......x.......x." }],
    kit: { kick: "x.......x.......", snare: "....o.......o...", hat: "x.o.x.o.x.o.x.o." },
    kitB: { kick: "x.......x..x....", snare: "....x.......x...", hat: "x.oxx.o.x.oxx.o." },
    calls: [
      // A muted sax's sneaky two-note whistle in the gaps, noir (the placeholder wolf whistle replaced; owner,
      // 2026-12-13: "replace the other placeholder voices too").
      { line: ". . . . . . 12:10 _", voice: "sax", parts: ["A", "A2"], bars: [3], vol: 0.07 },
      { line: ". . . . . . 13:8 _", voice: "sax", parts: ["B"], bars: [3], vol: 0.07 },
      { line: ". . . . 15 _ 11 _", voice: "sax", parts: ["A", "A2", "B"], bars: [7], vol: 0.07 },
    ],
    foley: [
      // Footsteps: the walk, from the dark to the way out; they stop when the walker stops (the bare part).
      { sound: "steps", at: "x.......x.......", parts: ["intro", "A", "A2", "outro"], down: true },
      // The drip under everything, the stillness too.
      { sound: "drip", at: "......x.......x.", parts: ["intro", "A", "A2", "B", "break", "outro"], vol: 0.8, down: true },
      // The deal: a lighter flicked in a doorway as each chorus begins.
      { sound: "lighter", at: "....x...........", parts: ["B"], bar: 0 },
      // Something under the street: calling when the walker stops dead, once as the walk goes on, once on the way out.
      { sound: "critter", at: "..x.......x.....", parts: ["break"], down: true },
      { sound: "critter", at: "..........x.....", parts: ["A2"], bar: 5, vol: 0.7 },
      { sound: "critter", at: "x...............", parts: ["outro"], bar: 2, vol: 0.6 },
    ],
  },
  // Street Top Marketplace: sunny rooftops, teal and peach, cables strung between, a BAR sign, someone in the shade with
  // a deal; "Mutations? Of course my friend-- this way please..."; buy an Item or Relic. Owner, 2026-12-08: the
  // street-funk rework "was bad"; the sly, swung dorian groove kept, a lead that slides like a sales pitch, claps and a
  // shaker. Rewritten 2026-12-15 as one market day (SONG_PLAN.md: *a party at a funeral*, without the funeral, after
  // Streetlight's band; owner: "Let's get back to the songs"): the stalls going up at dawn (awnings snapping open,
  // crates set down, the breeze in the cables, nothing else); the first seller's pitch over a heartbeat, a buyer's sax
  // answering in the gaps; the haggling, seller and buyer trading lines; the crowd at its peak in the chorus, a horn
  // section shouting back at the seller and a stall bell ringing as each chorus opens; the midday lull in the shade (a
  // bare part: the breeze in the cables, an awning stirring, the crowd far off); the last rush a key up; packing up, a
  // toast at the BAR, the crates stacked, the day fading. The horns and a fuller wall for the busy body the plan asked
  // for (the purest song, roughness 31); the hits by hand. Its place sounds are its own (voices.ts).
  113: {
    // The wall (detuned synth saws): owner, 2026-12-13, a held body under every song so its shape flows; fuller here,
    // a busy market.
    wall: { sound: "saws", vol: 0.14 },
    name: "This Way, Please", body: "air", gain: 1.162, bpm: 122, swing: 0.18, root: 43, scale: DORIAN, chords: [0, 0, 3, 3, 0, 0, 6, 4], style: ["phonk"], intro: "place", fill: "...x..xx", groove: { bell: "x..x..x...x....xx...x.x.x.x.x.x.", bellTones: [0, 2, 1, 3, 2, 1], clap: "......x...x....." }, kitTune: 1.0,
    // The day: the first pitch, the haggling, the crowd; a deal in the shade; the haggling again, the crowd again; the
    // midday lull; the last rush, twice, a key up.
    form: [["A", 8, { down: true }], ["A2", 8], ["B", 8], ["break", 4], ["A", 8], ["A2", 8], ["B", 8, { alt: true }], ["break", 4, { down: "bare" }], ["B", 8, { lift: 2 }], ["B", 8, { lift: 2, alt: true }]],
    ending: "fade",
    // Sunlight on the rooftops: the top lifted (the render read nothing over 3 kHz).
    air: 3,
    // The seller's voice a little wide and rough, two voices apart (the render read it pure, roughness 5).
    lead: { wave: "p25", vol: 0.05, slide: true, uni: 16 },
    // A street band's pocket: the shaker pushed, the clap laid back, the seller a hair behind, no two hits alike.
    hand: { shaker: -5, clap: 12, lead: 8, vary: 0.2 },
    melody: "4 _ _ 2 _ _ 6:5 4 | 2 _ . 0 _ . . . | . 5 _ 7 _ 5 3 _ | _ _ 1 2 _ . . . | 7 _ . . 9 _ 7 _ | 6:7 9 _ 11 _ . 9 . | 10 _ 8 _ _ 6 . . | . . 4 _ 5 _ . .",
    melodyB: "10 _ _ 12 _ _ 9 _ | 10 _ . . . . . . | . 8 _ 10 . 13 _ _ | 12 _ 10 _ . . . . | 11 _ 9 _ _ . 6 _ | _ . 9:11 13 _ 11 _ . | 11 _ _ . 8 _ _ 6 | _ _ 4 _ . . . .",
    // The second chorus's own tune (owner, 2026-12-12: two passes after the references).
    melodyB2: ". 7 10 _ . 12 _ . | 14 _ _ _ . . . . | 13 _ 12 . 10 _ 8 . | _ . 6 _ . . . . | 9 _ _ 11 _ _ 13 _ | _ _ 11 _ 9 _ 6:7 8 | 8 _ . 6 _ . 4:3 2 | _ _ 1 2 . . . .",
    // The deal in the shade: "Mutations? Of course my friend-- this way please...", low and sly.
    bridge: "2 _ . 3 4 _ 6:5 4 | 3 _ _ _ . . . . | 0 _ . 1 2 _ _ . | -1 _ _ 0 _ _ . .",
    chordsB: [3, 3, 6, 6, 2, 2, 4, 4],
    bass: { wave: "tri", vol: 0.24, pattern: "0..0..4.0..0..4." },
    bassB: "0..0..4.0.0.4.5.",
    // The stalls' awnings: off-beat stabs, between the bass's hits, so the bar's sixteenths fill between the players.
    layers: [
      { kind: "stab", wave: "p12", vol: 0.03, oct: 1, pattern: "..x..x....x..x.." },
      // The crowd's body as the market fills: a held, buzzing chord under the haggling and the chorus.
      { kind: "pad", wave: "saw", vol: 0.018, parts: ["A2", "B"] },
    ],
    kit: { kick: "x.....x...x.....", clap: "....x.......x...", shaker: "o.o.o.o.o.o.o.o." },
    kitB: { kick: "x.....x.x.x.....", clap: "....x.......x..x", shaker: "oooooooooooooooo" },
    calls: [
      // The buyer: a sly sax answering the seller's pitch in its gaps ("This way, please!" turned back on him).
      { line: ". . . . . . 11:9 7", voice: "sax", parts: ["A", "A2"], bars: [1], vol: 0.09 },
      { line: ". . . . . . 12:10 7", voice: "sax", parts: ["A", "A2"], bars: [3], vol: 0.09 },
      // The buyer leaning in to the dealer in the shade.
      { line: ". . . . . . 9:7 4", voice: "sax", parts: ["break"], bars: [1, 3], vol: 0.08 },
      // The haggling: the buyer's last offer as the seller's line ends.
      { line: ". . . . . . 9:7 4", voice: "sax", parts: ["A2"], bars: [7], vol: 0.085 },
      // The crowd at its peak: a horn section shouting back at the seller in the chorus's gaps, short and punched.
      { line: ". . . . . 12 . 14", voice: "brass", parts: ["B"], bars: [1], vol: 0.07 },
      { line: ". . . . . 13 . 15", voice: "brass", parts: ["B"], bars: [3], vol: 0.07 },
      { line: ". . . . 11 13 15 _", voice: "brass", parts: ["B"], bars: [7], vol: 0.07 },
      // The section's lower horns, a third under, as a street band voices its shouts.
      { line: ". . . . . 10 . 12", voice: "brass", parts: ["B"], bars: [1], vol: 0.06 },
      { line: ". . . . . 11 . 13", voice: "brass", parts: ["B"], bars: [3], vol: 0.06 },
      { line: ". . . . 9 11 13 _", voice: "brass", parts: ["B"], bars: [7], vol: 0.06 },
    ],
    foley: [
      // Dawn: the stalls going up, awnings snapping open, crates set down, the breeze in the cables.
      { sound: "cables", at: "x...............", parts: ["intro"], bar: 0 },
      { sound: "crateDrop", at: "........x.......", parts: ["intro"], bar: 1 },
      { sound: "crateDrop", at: "....x.......x...", parts: ["intro"], bar: 2, vol: 0.8 },
      { sound: "awning", at: "........x.......", parts: ["intro"], bar: 3 },
      // The first sale of the day, and a stall bell as each chorus opens.
      { sound: "stallBell", at: "........x.......", parts: ["A2"], bar: 0, vol: 0.8 },
      { sound: "stallBell", at: "x...............", parts: ["B"], bar: 0 },
      // Coins changing hands as a deal is struck: after the buyer's answers, and in the chorus's rush.
      { sound: "coins", at: "........x.......", parts: ["A2"], bar: 2, vol: 0.8 },
      { sound: "coins", at: "x...............", parts: ["A2", "B"], bar: 4, vol: 0.8 },
      // The crowd haggling, as the market fills.
      { sound: "haggle", at: "x...............", parts: ["A2"], bar: 4, vol: 0.7 },
      // The midday lull in the shade: the breeze in the cables, an awning stirring, the crowd far off.
      { sound: "cables", at: "x...............", parts: ["break"], bar: 0, down: true, vol: 1.1 },
      { sound: "awning", at: "........x.......", parts: ["break"], bar: 1, down: true, vol: 0.7 },
      { sound: "haggle", at: "x...............", parts: ["break"], bar: 2, down: true, vol: 0.6 },
      // The BAR sign at the end of the day: a toast, and the crates stacked.
      { sound: "toast", at: "....x...........", parts: ["outro"], bar: 0 },
      { sound: "crateDrop", at: "x.......x.......", parts: ["outro"], bar: 1, vol: 0.7 },
    ],
  },
  // Restful Bonfire: a campfire in a dark violet wood, a sword in a log, a pack and a bedroll; "Everyone needs a break
  // every now and then..."; Rest to heal, Enemies pass in peace. The owner's notes: "campfire crackling, woodland
  // animals, frogs, friends and foes coming and going, distant sounds of battle"; "a little too boring", twice (2026-12-08).
  // Reworked (owner, 2026-12-13: "rework the Restful Bonfire song with what you learned"): told the way the second
  // recording of Streetlight Manifesto's "Somewhere in the Between" tells its life, a story by a fire
  // (docs/nomnom/STREETLIGHT_MANIFESTO.md): the voice leads, the sound dark and warm, every note eased in, the beats
  // strong and the rest left open, a gentle swell at each chorus, no fall and no explosion. One night at the fire, dusk to
  // sleep: the night alone (the fire, crickets, frogs); the storyteller's fiddle alone; footsteps, friends arriving, the
  // strum joining and a traveller's flute answering the fiddle line by line; the chorus everyone sings; a foe passing in
  // peace, a battle far off; the story again; the fire burning low, only the fiddle and the drone; the last chorus; and
  // the night fading to sleep.
  114: {
    // The wall (a reedy drone): the warmth at the centre, root and fifth.
    wall: { sound: "organ", vol: 0.07 },
    name: "A Break Now and Then", body: "wood", voicing: "open", gain: 0.99, air: -2, bpm: 92, steps: 12, root: 41, scale: MAJOR, chords: [0, 0, 3, 3, 5, 5, 1, 4], intro: "place", fill: "m.....", ending: "fade", kitTune: 0.84,
    form: [["A", 8], ["A2", 8], ["B", 8], ["break", 4], ["A", 8], ["A2", 8], ["B", 8, { alt: true }], ["A", 4, { down: true }], ["A2", 8], ["B", 8]],
    // The storyteller: a fiddle, every note eased in, its vibrato growing into the held ones, sitting a little behind
    // the beat as a voice telling a story does; the hand drum and the friends' claps loose and uneven.
    lead: { wave: "tri", vol: 0.05, vib: 0.35, slide: true, rise: 0.07, uni: 12 },
    hand: { lead: 18, low: 6, mid: 12, clap: 14, shaker: -6, vary: 0.26 },
    melody: "4 _ _ 2 _ 4 | 7 _ 6 . . . | 5 _ 3 _ _ 1 | 3 _ _ . . . | . . 9 7 _ 5 | . 4 _ . . . | 5 _ 4 _ 1 _ | 6:5 6 _ . . .",
    melodyB: "7 _ 11 _ 12 _ | _ _ _ 10 _ . | 11 _ _ 9 _ 7 | _ _ . 6 7 _ | 9 _ _ . 12 _ | 11:12 11 9 _ _ . | 13 _ 10 _ 8 _ | _ _ _ 6 _ .",
    melodyB2: ". . 12 _ 10 _ | 7 _ _ 5 _ . | 4 _ 6 _ 9 _ | 11 _ _ _ _ . | . 12 _ 11 9 _ | _ . 7 _ 5 _ | 6 _ _ 8 _ _ | 11 _ _ _ _ .",
    bridge: "9 _ 8 _ 4 _ | 5 _ _ 2 _ . | 3 _ _ 5 _ 7 | 6 _ _ _ _ .",
    chordsB: [3, 3, 0, 0, 5, 5, 4, 4],
    bass: { wave: "tri", vol: 0.26, pattern: "0.....4....." },
    bassB: "0..4..5..4..",
    // The friends' strum, from the second verse; nothing else between the beats.
    layers: [
      { kind: "roll", wave: "p12", vol: 0.022, oct: 1, pattern: "0.1.2.0.1.2.", parts: ["A2", "B"] },
    ],
    // The beats strong and the rest left open: a hand drum on the one and the four; the chorus with the friends' claps.
    kit: { low: "x.....x.....", mid: "........o...", shaker: "o..o..o..o.." },
    kitB: { low: "x..x..x..x..", mid: "...x.....x..", clap: "...x.....x..", shaker: "o..o..o..o.." },
    calls: [
      // The traveller's flute answering the fiddle, line by line (point and counterpoint), once the friends are there.
      { line: ". . . 9 7 5", voice: "flute", parts: ["A2"], bars: [1, 5], vol: 0.055 },
      { line: ". . . 8 6 4", voice: "flute", parts: ["A2"], bars: [3], vol: 0.055 },
      { line: ". . . 7 9 11", voice: "flute", parts: ["A2"], bars: [7], vol: 0.055 },
      // The friends singing along: a squeezebox holding the harmony under the chorus, its reeds beating softly (pass 2:
      // the first take read too pure, roughness 26 against the story-by-a-fire recording's 54).
      { line: "5 _ _ _ _ _ | _ _ _ _ _ _ | 4 _ _ _ _ _ | _ _ _ _ _ _ | 5 _ _ _ _ _ | _ _ _ _ _ _ | 4 _ _ _ _ _ | 6 _ _ _ _ _", voice: "squeeze", parts: ["B"], vol: 0.05 },
    ],
    foley: [
      { sound: "fireCrackle", at: "x.....x.....", parts: ["intro", "A", "A2", "B", "break", "outro"], down: true },
      { sound: "crickets", at: "...x........", parts: ["intro", "A", "A2", "break", "outro"], down: true },
      // A frog and an owl, each on its moment in the night (2026-12-15: they were on timers).
      { sound: "frog", at: "........x...", parts: ["intro"], bar: 1 },
      { sound: "frog", at: "........x...", parts: ["A"], bar: 3 },
      { sound: "owl", at: "x...........", parts: ["A"], bar: 6 },
      { sound: "owl", at: "x...........", parts: ["A2"], bar: 3 },
      { sound: "frog", at: "........x...", parts: ["A2"], bar: 6 },
      { sound: "frog", at: "........x...", parts: ["break"], bar: 2 },
      { sound: "owl", at: "x...........", parts: ["outro"], bar: 1 },
      { sound: "frog", at: "........x...", parts: ["outro"], bar: 2 },
      // Friends arriving at the fire; a foe walking past in peace while a battle sounds far off.
      { sound: "leafSteps", at: "x.....x.....", parts: ["A2"], bar: 0, vol: 1.4 },
      { sound: "leafSteps", at: "x.....x.....", parts: ["break"], bar: 1, vol: 1.2 },
      { sound: "farBattle", at: "x.....x.....", parts: ["break"] },
    ],
  },
  // ---- The Hunger ----
  // Hunger's Edge Lumber Co.: a red timber frame, logs stacked high, a chainsaw hanging, the jungle pressing in, all
  // gold light; "The jungle consumes all in its path... 'til it meets me saw!"; equipped Locals earn XP at each Rest.
  // Owner, 2026-12-08: "hand saw rhythm, chain build up, heavy log drops, OH!"; 2026-12-12: the OH!s as horns, "Add a
  // Tiiiimber with a tree crashing down". Rewritten 2026-12-15 as one day felling the jungle (SONG_PLAN.md: *a hero's
  // anthem*, the crew's horns; owner: "give every song the same level of attention"): the axes notching the first trunk
  // before any music; the hand saw's push and pull over a heartbeat; the crew joining, a wedge knocked into the cut, the
  // trunk groaning; the chorus as the tree hits the ground, the band, the crew's "OH!" on the horns; the chainsaw
  // pulled and revving through the break; the work again; the held breath before the biggest tree (a bare part: the
  // wedge, the trunk groaning, nothing else); the last choruses a key up; "Tiiiimber!" and the crash. The thrash chugs
  // gone and the wall fuller (it read harsh, roughness 86, its hits standing alone); the crew's hand on every hit.
  115: {
    // The wall (detuned synth saws): owner, 2026-12-13, a held body under every song so its shape flows; fuller, so
    // the hits push through a body instead of standing alone.
    wall: { sound: "saws", vol: 0.1 },
    name: "'Til It Meets Me Saw", body: "wood", gain: 1.186, bpm: 124, root: 40, scale: MIXO, chords: [0, 0, 6, 6, 3, 3, 0, 0], band: "drop", bandTone: "growl", riff: { verse: "a.a.A...a.a.A...", chorus: "A.....a.D.....c." }, intro: "place", fill: "L...L.LL", kitTune: 0.86,
    // The day: the first tree by hand; the crew; down it comes; the chainsaw; the work; down again; the held breath;
    // the biggest tree, a key up.
    form: [["A", 8, { down: true }], ["A2", 8], ["B", 8], ["break", 4], ["A", 8], ["A2", 8], ["B", 8, { alt: true }], ["break", 4, { down: "bare" }], ["B", 8, { lift: 2 }], ["B", 8, { lift: 2, alt: true }]],
    // A crew's hand: the stomp square, the clap and the guitars laid back, the lead a hair behind, no two hits alike.
    hand: { kick: 0, clap: 10, band: 7, lead: 5, vary: 0.2 },
    lead: { wave: "p12", vol: 0.042, vib: 0.15 },
    melody: "4 _ _ 2 _ . 7 _ | _ _ 6 _ 4 . . . | 6 _ . 8 _ _ 5 _ | 3 _ _ . . 1 3 4 | 5 _ _ 7 _ _ 3 _ | _ . 2:3 5 _ . . . | 9:7 4 _ . 2 _ 0 _ | _ _ _ _ 1 _ 2 .",
    melodyB: "10 _ _ 9 _ . 12 _ | _ _ _ 10 _ . . . | . 11 _ _ 9 . 7 _ | 4 _ 5 _ 7 _ . . | 13 _ _ . 11 _ 8 _ | _ _ . 6:8 10 _ . . | 11 _ 13 _ _ 15 _ . | _ _ 11 _ . . . .",
    // The second chorus's own tune (owner, 2026-12-12: two passes after the references).
    melodyB2: ". . 14 _ 12 _ _ 10 | _ _ 9 _ . . . . | 11 _ . 11 _ 9 7 _ | _ . 4 _ 2 _ . . | 8 _ _ 10 _ _ 13 _ | _ _ _ 12 _ . . . | 11 _ . 8 _ . 6 _ | 8:10 11 _ _ . . . .",
    bridge: "0 _ . 0 4 _ . . | 2 _ . 2 6 _ . 3 | 4 _ . 7 _ 9 . 10 | 11 _ _ _ 12 _ _ _",
    chordsB: [3, 3, 0, 0, 6, 6, 4, 4],
    bass: { wave: "tri", vol: 0.3, pattern: "0...0.0.0...0.4." },
    bassB: "0.00.0.04.44.4.6",
    // The yard's stillness held under everything, the held breath too: a soft chord, so the shape holds between the
    // hits.
    layers: [{ kind: "pad", wave: "tri", vol: 0.022 }],
    kit: { kick: "x.......x.......", clap: "....x.......x..." },
    kitB: { kick: "x..x..x.x..x..x.", clap: "....x.......x..." },
    // The crew's "OH!" sung by a horn section on each chord's note, in the gap after each chorus line; "Tiiiimber!" on
    // the horns, high and falling, as the song ends (owner, 2026-12-12: "the OH!s sound funny, like a muted buzzing
    // sound"; 2026-12-13: "instrumental voices are ok as long as they sound good").
    calls: [
      { line: ". . . . . . 10 _", voice: "brass", parts: ["B"], bars: [1] },
      { line: ". . . . . . 7 _", voice: "brass", parts: ["B"], bars: [3] },
      { line: ". . . . . . 13 _", voice: "brass", parts: ["B"], bars: [5] },
      { line: ". . . . . . 11 _", voice: "brass", parts: ["B"], bars: [7] },
      { line: "14 _ _ _ _ _ 10 _", voice: "brass", parts: ["outro"], bars: [0], vol: 0.1 },
    ],
    foley: [
      // Dawn: axes notching the first trunk, then the hand saw takes over.
      { sound: "axeBite", at: "x.......x.......", parts: ["intro"], bar: 0, vol: 1.2 },
      { sound: "axeBite", at: "x...x.......x...", parts: ["intro"], bar: 1, vol: 1.2 },
      // The hand saw's push and pull, the work's own rhythm (a heartbeat under it in the first verse).
      { sound: "handSaw", at: "x...x...x...x...", parts: ["intro"], bar: 2, vol: 1.4 },
      { sound: "handSaw", at: "x...x...x...x...", parts: ["intro"], bar: 3, vol: 1.4 },
      { sound: "handSaw", at: "x...x...x...x...", parts: ["A", "A2"], down: true, vol: 1.4 },
      // The cut closing: a wedge knocked in, the trunk groaning, and the chorus drops as the tree hits the ground.
      { sound: "wedge", at: "x.......x.......", parts: ["A2"], bar: 6 },
      { sound: "trunkCreak", at: "x...............", parts: ["A2"], bar: 7, vol: 1.2 },
      { sound: "logDrop", at: "x...............", parts: ["B"], bar: 0, vol: 1.4 },
      // Limbing the fallen trunk with the chainsaw in the chorus.
      { sound: "chainRev", at: "........x.......", parts: ["B"], bar: 4, vol: 0.9 },
      // The chainsaw pulled and revving up through the break.
      { sound: "chainBuild", at: "x...............", parts: ["break"], bar: 0, vol: 1.2 },
      // The held breath before the biggest tree: the wedge, the trunk groaning, nothing else.
      { sound: "wedge", at: "x.......x.......", parts: ["break"], bar: 0, down: true, vol: 0.9 },
      { sound: "trunkCreak", at: "x...............", parts: ["break"], bar: 2, down: true },
      // The tree comes down at the end (owner, 2026-12-12: "Add a Tiiiimber with a tree crashing down").
      { sound: "treeFall", at: "x...............", parts: ["outro"], bar: 1, vol: 1.3 },
    ],
  },

  // Rain Master's Canopy: a waterfall through a deep blue rain-soaked jungle; "His banjo licks may lead you to safety
  // or call the storms..."; once a game, the storm strikes two Locals.
  // Owner, 2026-12-08: "killer banjo licks, storms, water falls, wind, lightning"; 2026-12-09: "it could be calm and
  // welcoming, could destroy you, home of the banjo playing Rain God". Rewritten 2026-12-15 as one visit to the Rain
  // God (SONG_PLAN.md: *a story by a fire* breaking into *a party at a funeral*; owner: "give every song the same level
  // of attention"): the rain beginning and the waterfall before any music; his banjo at home over a heartbeat, calm and
  // welcoming; the hand drum, thunder far off over the canopy; the storm he calls (the band, a thunderclap as it breaks
  // and again at its height, the wind); his lick turning dark as the wind rises; welcoming again, uneasy now; the storm
  // again; the eye of the storm (a bare part: only the rain and the wind); the storm at its worst, a key up; the calm
  // after (his banjo alone again, the canopy dripping); the rain easing away. The wall fuller so the storm holds
  // together (it read a shape that broke, worst 0.39, and pumped 13 dB); the players' hand.
  116: {
    // The wall (detuned synth saws): owner, 2026-12-13, a held body under every song so its shape flows; fuller, the
    // storm's body.
    wall: { sound: "saws", vol: 0.09 },
    levels: { B: -1.8 }, name: "Banjo Licks and Storms", body: "water", gain: 1.528, bpm: 132, root: 43, scale: MAJOR, chords: [0, 0, 3, 3, 5, 5, 3, 4], band: "chorus", bandTone: "twang", riff: { verse: "A.aaA.aaA.aaB.bb", chorus: "A...E...D...C..." }, intro: "place", style: ["glam"], fill: "ssssSSSS", kitTune: 1.04, drums: -3,
    // The visit: welcome; the storm; welcome again; the storm; its eye; its worst, a key up; the calm after.
    form: [["A", 8, { down: true }], ["A2", 8], ["B", 8], ["break", 4], ["A", 8], ["A2", 8], ["B", 8, { alt: true }], ["break", 4, { down: "bare" }], ["B", 8, { lift: 2 }], ["B", 8, { lift: 2, alt: true }], ["A", 8, { down: true }]],
    ending: "fade",
    // A picker's hand: the hand drum square, the snare laid back in the storm, the banjo a hair behind, each hit its own.
    hand: { low: 0, snare: 9, band: 6, lead: 4, vary: 0.2 },
    lead: { wave: "p25", vol: 0.06, oct: 1, pluck: true },
    melody: ". 4 2 _ 0 _ . 4 | 7 _ _ . 6 _ 4 _ | _ . 5 _ 3 . 2 3 | 7:5 3 _ _ . . . . | . . 9 _ 7 . 4 _ | 5 _ _ 7 _ _ 9 _ | 10 _ 9 _ . 7 . 5 | 6 _ _ _ . . 4:3 1",
    melodyB: "14:12 11:9 7 _ . 12:11 9 _ | . . 7:9 11:12 14 _ _ . | 12:10 8 _ 12:10 8 _ 5:3 1 | _ _ . . 8:10 12 _ . | 14 _ 12:10 7 _ . 10:12 14 | _ . 17:16 14 _ 12 _ . | 15:13 11:8 6 . 11:13 15 _ . | 13 _ _ _ . . . .",
    // The second chorus's own tune (owner, 2026-12-12: two passes after the references).
    melodyB2: "9 _ . 9:11 12 . 9:7 5 | 4 _ _ . . . 7:9 11 | 12 _ 10:8 6b _ 5 . . | . 8:10 12:13 15 _ _ . . | 14:12 10 _ 14:12 10 _ . 7 | _ _ 9:10 12 _ 10 _ . | 11 _ 8 _ 6:4 1 _ . | 4 _ _ _ . . . .",
    bridge: "7:6b 4 _ 2:1 0 _ . . | . -1:0 2 _ 6b _ 4 . | 5:4 2 _ . 0 _ -3 _ | -1 _ _ _ . . . .",
    chordsB: [5, 5, 1, 1, 3, 3, 4, 4],
    bass: { wave: "tri", vol: 0.3, pattern: "0.....4.0......." },
    bassB: "0.4.0.4.0.4.5.4.",
    layers: [{ kind: "roll", wave: "p12", vol: 0.03, oct: 2, pattern: "0240240240240242" }],
    kit: { low: "x.......x.......", shaker: "o...o...o...o..." },
    kitB: { kick: "x...x...x...x...", snare: "..x...x...x.x.x.", shaker: "oooooooooooooooo" },
    foley: [
      // Before any music: the rain beginning, the waterfall through the trees.
      { sound: "rainfall", at: "x...............", parts: ["intro"], bar: 0, vol: 0.5 },
      { sound: "waterfall", at: "x...............", parts: ["intro"], bar: 2 },
      // At home: the rain and the waterfall under his banjo, even in the heartbeat verse and the calm after.
      { sound: "rainfall", at: "x...............", parts: ["A", "A2"], bar: 0, down: true, vol: 0.6 },
      { sound: "waterfall", at: "x...............", parts: ["A", "A2"], bar: 4, down: true },
      // Thunder far off over the canopy: the storm coming.
      { sound: "farThunder", at: "x...............", parts: ["A2"], bar: 6 },
      // The storm: a thunderclap as it breaks and at its height, the rain hard, the wind tearing through.
      { sound: "thunderclap", at: "x...............", parts: ["B"], bar: 0, vol: 1.3 },
      { sound: "rainfall", at: "........x.......", parts: ["B"], bar: 1, vol: 1.2 },
      { sound: "wind", at: "x...............", parts: ["B"], bar: 3 },
      { sound: "thunderclap", at: "x...............", parts: ["B"], bar: 4, vol: 1.1 },
      // The wind rising as his lick turns dark, and the eye of the storm: only the rain and the wind.
      { sound: "wind", at: "x...............", parts: ["break"], bar: 0, down: true },
      { sound: "rainfall", at: "x...............", parts: ["break"], bar: 2, down: true, vol: 0.8 },
      // The calm after: the canopy dripping, the rain easing away.
      { sound: "leafDrip", at: "x.......x.......", parts: ["A"], bar: 2, down: true },
      { sound: "leafDrip", at: "....x...........", parts: ["outro"], bar: 0 },
      { sound: "leafDrip", at: "x...............", parts: ["outro"], bar: 2, vol: 0.7 },
    ],
  },


  // Whispering Swamplands: a murky green swamp, reeds, lily pads, fog; no flavour text, only its grip (ENTER: you may
  // be stuck; REST: take 1 Damage). Acid jungle (the owner's reference, an acid-jungle breakbeat, measured: 160 bpm, a
  // broken beat, a squelching 303 on F, C and A), in D minor. Owner, 2026-12-08: "creepy, ethereal, calls from the dark
  // echo"; 2026-12-09: "add deep bull frogs, raven caws, spooky laughing". Rewritten 2026-12-15 as one walk lost in the
  // fog (SONG_PLAN.md: *a ritual*, acid jungle; owner: "give every song the same level of attention"): the swamp before
  // any music (reeds, a glug, a mosquito, a bullfrog); lost, a call into the fog over a heartbeat and something
  // answering out of the dark on the theremin; it answers nearer, the bullfrogs and a raven; the acid break as it
  // circles closer, the bog heaving, the cackle; still lost, deeper; the fog thickest (a bare part: the glug and a
  // mosquito, nothing else) as it is right beside you; the chase a step up; the fog lifting, a raven flying off. Every
  // sound on its moment (they were on timers); the top opened a little (the render read none over 3 kHz).
  117: {
    // The wall (a low ritual drone): owner, 2026-12-13, a held body under every song so its shape flows.
    wall: { sound: "horde", vol: 0.08 },
    name: "Whispers in the Reeds", body: "water", voicing: "tense", gain: 1.335, bpm: 160, root: 38, scale: MINOR, chords: [0, 0, 2, 2, 0, 0, 4, 6], style: ["acid"], intro: "place", fill: ".b.b.bbb", kitTune: 0.8, drums: -3,
    // The walk: lost; answered; circled; lost again, deeper; answered nearer; circled; the fog thickest; the chase.
    form: [["A", 8, { down: true }], ["A2", 8], ["B", 8], ["break", 4], ["A", 8], ["A2", 8], ["B", 8, { alt: true }], ["break", 4], ["A2", 8], ["B", 8], ["break", 4, { down: "bare" }], ["B", 8, { lift: 1 }], ["B", 8, { lift: 1, alt: true }]],
    ending: "fade",
    air: 2,
    // The swamp's own hand: the block pushed, the shaker dragging, the voice behind the beat, nothing even.
    hand: { block: -4, shaker: 7, lead: 10, vary: 0.2 },
    lead: { wave: "sine", vol: 0.1, vib: 0.6, slide: true, echo: true },
    melody: ". . 7 _ _ 6 4b _ | _ _ _ . . . . . | 2 _ . . 5 _ 4 _ | . . . . . . . . | 9 _ _ 7 _ . . 4b | _ _ 3 _ 2 _ . . | 1 _ _ 4 _ _ 6 _ | 7:6 4 _ _ . . . .",
    melodyB: "11 _ _ 9 _ . 13 _ | _ _ 12 _ . . . . | . 11 _ 8 _ . 7 . | 8 _ _ _ 11b _ . . | 10 _ _ 13 _ _ 15 _ | _ _ _ . 13:12 10 _ . | 9 _ . 7 _ . 5:4 2 | 1 _ _ _ . . . .",
    // The second chorus's own tune (owner, 2026-12-12: two passes after the references).
    melodyB2: ". 13 _ 12 . 9 _ . | 11 _ _ _ . . 9:11 12 | _ _ 11 _ 8 _ . . | . . 4 _ 5 . 8 _ | 6 _ _ 10 _ _ 8 _ | _ . 13 _ 11b _ 10 . | 9 _ _ . 7 _ _ . | 4b _ _ _ . . . .",
    bridge: "11 _ . . 10 _ 7 _ | 4b _ _ _ . . . . | . 8 _ _ 6 _ 3 _ | . . . . 0 _ _ _",
    chordsB: [2, 2, 4, 4, 6, 6, 0, 0],
    bass: { wave: "tri", vol: 0.3, pattern: "0.......0.....1." },
    bassB: "0...0...1...0.1.",
    layers: [{ kind: "pad", wave: "sine", vol: 0.03, oct: 1 }, { kind: "pad", wave: "sine", vol: 0.012, oct: 3, parts: ["A2", "B", "break"] }],
    kit: { block: "......o.......o.", shaker: "...o.......o...." },
    // The chorus shaker on the off-beats only (background music, 2026-12-15: it ran eight a bar at 160).
    kitB: { block: "..o...o...o...o.", shaker: "...o...o...o...o", low: "x.......x......." },
    calls: [
      // Something answering out of the dark on a theremin (owner, 2026-12-08: "calls from the dark echo"), in the gaps
      // the call leaves; nearer (louder) once the swamp has heard you; the cackle (2026-12-09) a run tumbling down.
      { line: ". . . . 11 _ _ _", voice: "theremin", parts: ["A"], bars: [1], vol: 0.045 },
      { line: "13 _ _ _ 11 _ _ _", voice: "theremin", parts: ["A"], bars: [3], vol: 0.045 },
      { line: ". . . . 11 _ _ _", voice: "theremin", parts: ["A2"], bars: [1], vol: 0.065 },
      { line: ". . . . 9 _ 8 _", voice: "theremin", parts: ["A2"], bars: [7], vol: 0.065 },
      { line: "14:13 12:11 10:9 8:7 . . . .", voice: "theremin", parts: ["A2", "break"], bars: [3], vol: 0.06 },
    ],
    foley: [
      // The swamp before any music.
      { sound: "reeds", at: "x...............", parts: ["intro"], bar: 0 },
      { sound: "swampGlug", at: "........x.......", parts: ["intro"], bar: 1 },
      { sound: "mosquito", at: "....x...........", parts: ["intro"], bar: 2 },
      { sound: "bullfrog", at: "x...............", parts: ["intro"], bar: 3, vol: 1.2 },
      // Lost: the glug and the reeds under the call, even over the heartbeat.
      { sound: "swampGlug", at: "..x.............", parts: ["A"], bar: 2, down: true },
      { sound: "reeds", at: "........x.......", parts: ["A"], bar: 5, down: true },
      // Answered: the bullfrogs and a raven in the dead trees.
      { sound: "bullfrog", at: "x...............", parts: ["A2"], bar: 0, vol: 1.2 },
      { sound: "ravenCaw", at: "..........x.....", parts: ["A2"], bar: 2 },
      { sound: "bullfrog", at: "x...............", parts: ["A2"], bar: 4, vol: 1.2 },
      // Circled: the bog heaving as the break drops, a raven scattering.
      { sound: "bogBelch", at: "x...............", parts: ["B"], bar: 0 },
      { sound: "ravenCaw", at: "........x.......", parts: ["B"], bar: 4 },
      // The fog thickest: the glug and a mosquito, nothing else.
      { sound: "mosquito", at: "....x...........", parts: ["break"], bar: 0, down: true },
      { sound: "swampGlug", at: "..........x.....", parts: ["break"], bar: 2, down: true },
      // The fog lifting, a raven flying off.
      { sound: "fogLift", at: "x...............", parts: ["outro"], bar: 0 },
      { sound: "ravenCaw", at: "........x.......", parts: ["outro"], bar: 1, vol: 0.8 },
    ],
  },

  // Tangleroot Ravine: a dark blue ravine choked with thorny roots; "Hey boss, I uh, -I think we may have lost the
  // trail..."; a MOVE may be cancelled. Psytrance (the owner's reference, Astrix's "Deep Jungle Walk", measured: 138
  // bpm, a kick on every beat, a rolling bass between, the bass on F, A and C), in F lydian. Owner, 2026-12-09: "1 to 3
  // steps after a trip, though it often takes 3 or more steps to smooth out your stride"; 2026-12-12: "Rhythm should
  // match the trip and stumble, some parts are still trying to catch their balance as the feet, some parts are arms
  // swinging trying to find a hold point, then the big crash into the bushes at the end. Every step might stop you for
  // a turn". Rewritten 2026-12-13 (SONG_PLAN.md): the feet walk the song's `stride`, tripping in the third bar of every
  // eight, staggering, rushing, missing a beat, three bars to find the walk again, and a smaller stumble later; the arms
  // (the tune) fly up and grab at notes in those bars until they find a hold. Halfway the trail is lost: everything
  // stops but the roots and a bird, then the walk picks up over a heartbeat. The last chorus a key up, the dash, the
  // crash into the bushes.
  118: {
    // The wall (detuned synth saws), low: the ravine's dark under the walk.
    wall: { sound: "saws", vol: 0.08 },
    name: "Lost the Trail", body: "stone", voicing: "tense", gain: 2.261, bpm: 138, root: 41, scale: LYDIAN, chords: [0, 0, 0, 0, 0, 0, 2, 4], style: ["psy"], intro: "drums", fill: "h.mh.mlL", kitTune: 1.1, drums: -4,
    form: [["A", 8], ["A2", 8], ["B", 8], ["break", 4, { down: "bare" }], ["A", 4, { down: true }], ["A", 8], ["A2", 8], ["B", 8, { alt: true }], ["break", 4], ["A", 4, { down: true }], ["A2", 8], ["B", 8, { lift: 2 }]],
    // The feet: a walk; the trip in the third bar (the last beat caught); rushing, a missed beat, a stagger; three
    // bars evening out; a smaller stumble in the seventh, and one more step to settle.
    stride:
      "xxxx xxxx xxxx xxxx | xxxx xxxx xxxx xxxx | xxxx xxxx xxxx x... | <x.. .... >x.x <xxx |" +
      "xx.x xxxx >xxx xxxx | xxxx xxxx xxxx xxxx | xxxx xx.. <xxx xxxx | xxxx >xxx xxxx xxxx",
    // The arms: a step behind the feet, flying up at each trip and grabbing at notes until one holds.
    lead: { wave: "p25", vol: 0.05, vib: 0.12 },
    hand: { lead: 8, mid: 5, high: -4, vary: 0.2 },
    melody: "0 . 3:4 7 _ . 4 _ | . 2 _ . 9:7 4 _ . | 3 _ _ 0 _ . . 11:10 | 7 _ . . 3:4 2 _ . | _ . 7 _ 8 9 _ . | 10:9 7 _ . . 3 _ _ | 4 _ 2 . 6 _ . . | 8:10 11 _ _ 6 _ 3 .",
    melodyB: "7 _ _ 11 _ _ 9 _ | _ _ 10 _ 9:7 4 . . | . . 13 _ 11 . 9 _ | 8 _ _ _ . 6:8 9 _ | 11 _ . 14 _ _ 12 _ | _ . 10 _ 7 _ . . | 8 _ 6 _ _ 4 . 3 | 4 _ _ _ . . . .",
    // The second chorus's own tune (owner, 2026-12-12: two passes after the references).
    melodyB2: ". 9 _ 7 . 9 11 _ | _ _ . 12:11 10 _ 9 . | 11 _ . . 13 _ _ . | 11:9 8 _ 6 _ . . . | 4 _ 7 _ _ . 11 _ | _ _ 10 _ _ . 14 _ | 13 _ _ 11 _ . 8 _ | _ _ 10 _ . . . .",
    // The break: scrabbling up a root, hand over hand.
    bridge: "0 _ . 4 _ . 3 _ | . . 7 _ 6:4 2 _ . | 9 _ _ . . 5 _ 3 | 4 _ _ _ . . . .",
    chordsB: [0, 0, 2, 2, 0, 0, 4, 4],
    // The written bass plays where the groove rests (the intro, the heartbeat, the ending): under the groove's level.
    bass: { wave: "tri", vol: 0.2, pattern: "0..0...1.0.0..6." },
    bassB: "0.00.0.00.00.0.0",
    // A nervous figure, round now (the first take read harsh, roughness 89).
    layers: [{ kind: "arp", wave: "tri", vol: 0.028, oct: 2, pattern: "0.2.1.3.0.2.1.4." }],
    kit: { mid: "x.....x...x.....", high: "...x.....x....x." },
    kitB: { mid: "x...x...x...x...", high: "..x...x...x...x." },
    foley: [
      // Twigs snapping underfoot as the walk finds its stride.
      { sound: "twigSnap", at: "......x.........", parts: ["A"], bar: 1, down: true },
      { sound: "twigSnap", at: "..........x.....", parts: ["A2"], bar: 5 },
      // The roots creaking and a bird far off: all that is left when the trail is lost (each on its moment, 2026-12-15).
      { sound: "rootCreak", at: "x...............", parts: ["A"], bar: 4, down: true },
      { sound: "rootCreak", at: "x...............", parts: ["break"], bar: 0, down: true },
      { sound: "birdcall", at: "..........x.....", parts: ["break"], bar: 2, vol: 0.7, down: true },
      { sound: "birdcall", at: "..........x.....", parts: ["A2"], bar: 6, vol: 0.6 },
      // The trip on the caught step; the arms grabbing at the vines the bar after; the smaller stumble.
      { sound: "trip", at: "............x...", parts: ["A", "A2", "B"], bar: 2, vol: 1.1 },
      { sound: "vineRustle", at: "x.......x.......", parts: ["A", "A2", "B"], bar: 3 },
      { sound: "trip", at: "......x.........", parts: ["A", "A2", "B"], bar: 6, vol: 0.6 },
      { sound: "dashCrash", at: "x...............", parts: ["outro"], bar: 0, vol: 1.4 },
    ],
  },

  // Grove of Silence: a glowing yellow-green grove, a twisted magenta tree, gold motes drifting; "My compass is
  // spinning, yet I feel so at peace..."; Rest to heal; machines fall silent here. Lydian stillness: long bell notes,
  // a held pad, almost no beat. No band. Owner, 2026-12-08: "clean up some"; 2026-12-09: "go with your idea".
  // Rewritten 2026-12-15 as one rest in the grove (SONG_PLAN.md: *a story by a fire* at its quietest; owner: "give
  // every song the same level of attention"): walking in on a swelling chord, the compass spinning and the machines
  // falling silent, a chime; a single bell over a resting heartbeat; the motes rising as the grove swells; the grove
  // breathing; stillness (pulled back to the heartbeat: the bridge's long bells and a mote); the last swell; stillness
  // again, fading. Silence is its material: the space kept, each bell eased in, every sound on its moment (they were on
  // timers).
  119: {
    // The wall (detuned synth saws): owner, 2026-12-13, a held body under every song so its shape flows.
    wall: { sound: "saws", vol: 0.05 },
    name: "So at Peace", body: "bell", voicing: "open", gain: 0.98, bpm: 70, root: 41, scale: LYDIAN, chords: [0, 0, 1, 1, 0, 0, 4, 4], intro: "pad", fill: ".....b.b", kitTune: 1.18,
    form: [["A", 8, { down: true }], ["B", 8], ["A2", 8], ["break", 4, { down: true }], ["B", 8, { alt: true }]],
    ending: "fade",
    // A still hand: the bells unhurried behind the beat, no two alike.
    hand: { lead: 12, vary: 0.15 },
    // Each bell eased in, never struck (SONG_PLAN.md: its shape barely held, 0.49).
    lead: { wave: "sine", vol: 0.1, vib: 0.3, echo: true, rise: 0.07 },
    melody: "4 _ _ _ _ _ 3 _ | _ _ . . 7 _ _ _ | 5 _ _ 6 _ _ _ . | . . 3 _ _ _ _ _ | 2 _ . 4 _ _ _ . | 9 _ _ _ _ . 8 _ | _ _ _ _ 6 _ . . | . . . . 3 _ _ _",
    melodyB: "9 _ _ _ . 7 _ _ | _ _ 5 _ _ _ . . | . . 8 _ 10 _ _ _ | _ _ _ _ 12 _ _ . | 11 _ _ _ _ _ 10 _ | 8 _ _ _ . . . . | . 7 _ _ 9 _ _ . | 4 _ _ _ _ _ . .",
    // The second chorus's own tune (owner, 2026-12-12: two passes after the references).
    melodyB2: ". . 12 _ _ _ 9 _ | _ _ _ . 7 _ _ _ | 10 _ _ . 8 _ _ . | 5 _ _ _ _ _ 6 _ | _ _ 8 _ _ _ 11 _ | _ _ _ . 13 _ _ _ | 11 _ _ _ 9 _ . . | 7 _ _ _ _ _ . .",
    bridge: "11 _ _ _ _ _ _ _ | . . 10 _ _ _ 7 _ | _ _ . . 8 _ _ _ | 3 _ _ _ _ _ . .",
    chordsB: [5, 5, 1, 1, 4, 4, 0, 0],
    bass: { wave: "sine", vol: 0.24, pattern: "0.......4......." },
    bassB: "0.......3.......",
    layers: [{ kind: "drone", wave: "sine", vol: 0.022, oct: 1, shimmer: 0.4 }, { kind: "pad", wave: "sine", vol: 0.035, oct: 1 }],
    kit: { shaker: "........o......." },
    kitB: { shaker: "....o.......o...", low: "x..............." },
    foley: [
      // Walking in: the compass spinning, then the machines falling silent; a chime in the stillness.
      { sound: "compassSpin", at: "x...............", parts: ["intro"], bar: 0 },
      { sound: "windChime", at: "........x.......", parts: ["intro"], bar: 2, vol: 0.8 },
      // A mote drifting past the first bell, even over the heartbeat.
      { sound: "motes", at: "........x.......", parts: ["A"], bar: 3, down: true },
      // The motes rising as the grove swells.
      { sound: "motes", at: "x...............", parts: ["B"], bar: 0 },
      { sound: "motes", at: "........x.......", parts: ["B"], bar: 2 },
      { sound: "windChime", at: "x...............", parts: ["B"], bar: 4, vol: 0.7 },
      // The grove breathing: a chime as it breathes out.
      { sound: "windChime", at: "........x.......", parts: ["A2"], bar: 3, vol: 0.6 },
      // Stillness: one mote.
      { sound: "motes", at: "x...............", parts: ["break"], bar: 1, down: true },
      // Stillness again; the compass, once, settling.
      { sound: "compassSpin", at: "x...............", parts: ["outro"], bar: 1, vol: 0.5 },
    ],
  },

  // ---- Sunken Harbor ----
  // Dock City Market: red-and-teal docks, barrels, chains, a neon fish-bone sign under striped awnings; "A bustling
  // market where the city meets the sea..."; Water slows; buy Food or an Artifact. Shanty techno (the owner's reference,
  // "The Pirate Child", measured: 138 bpm, C dorian on C and F): a sea shanty on an accordion-ish lead over a hard
  // techno beat, where the city meets the sea. No band.
  // Owner, 2026-12-08: "fast paced market, things from around the world"; 2026-12-09: "go with your idea" and "clean up
  // the random sound effects, they are distracting and kill the vibe": the market noises went; gulls and the ship's
  // bell set the docks in the intro and outro only. 2026-12-12 (song sheet): "go with the shape"; "keep the chorus and
  // rhythm update with new vibes". Kept: the chorus (its tune, chords and accordion), the techno beat, roll and fill,
  // the bass, the tempo. New, after its shape (CYMATICS.md: the interference of two systems, the city's square 4/4 grid
  // and the sea's swell, meeting; the motif a shanty that turns into a city beat): the world tour is gone. The verse is
  // a shanty on a concertina, phrased in the sea's 3-3-2 swell against the kick; the second verse is the same tune
  // squared onto the city's grid in straight eighths on a bright saw (`melody2`); under both, a slow roll on the swell
  // (3-3-2) against the city's off-beat stabs, so the two systems interfere all through; the break is a bosun's call
  // and answer on a thin whistle. Four passes (2026-12-15; owner: "go over every song with 4 passes ... this is
  // background music for a card game, it can't be overwhelmingly loud or distracting"): one day at the docks, morning
  // (gulls, the bell, the tide) before any music, the shanty first over a heartbeat, the tide turning (a bare part: the
  // sea and a gull) before the last chorus a key up, a ship leaving; the city's stabs thinned to the off-beats.
  120: {
    // The wall (a reedy drone): owner, 2026-12-13, a held body under every song so its shape flows.
    wall: { sound: "organ", vol: 0.06 },
    name: "Where the City Meets the Sea", body: "water", gain: 1.788, bpm: 140, root: 36, scale: DORIAN, chords: [0, 3, 0, 4, 0, 3, 6, 0], style: ["techno"], intro: "place", fill: "x.x.S.SS", groove: { roll: "..x...x...x...x.", rollBig: ".xxx.xxx.xxx.xxx", clap: "....x.......x..." }, kitTune: 0.96,
    // The day at the docks: the shanty, the city squaring it, both locked together; the bosun's call; again; the tide
    // turning; the last chorus a key up, twice.
    form: [["A", 8, { down: true }], ["A2", 8, { alt: true }], ["B", 8], ["break", 4], ["A", 8], ["A2", 8, { alt: true }], ["B", 8], ["A2", 8, { alt: true }], ["break", 4, { down: "bare" }], ["B", 8, { lift: 2 }], ["B", 8, { lift: 2 }]],
    ending: "fade",
    // A dock band's hand on a machine's grid: the clap laid back, the sea's voice behind the city's, hits uneven.
    hand: { clap: 8, lead: 7, vary: 0.18 },
    lead: { wave: "sq", vol: 0.075, vib: 0.3 },
    leadBy: { A: { wave: "p25", vol: 0.07, vib: 0.35, slide: true }, A2: { wave: "tri", vol: 0.055, vib: 0.1, uni: 12 }, break: { wave: "p12", vol: 0.11, vib: 0.25, slide: true } },
    // The shanty in the sea's swell: each bar 3 + 3 + 2 eighths.
    melody: "7 _ _ 4 _ _ 2 3 | 5 _ _ 7 _ _ . 5:3 | 2 _ _ 9:7 _ _ 6 4 | 6 _ _ 4 _ _ . . | 4 _ _ 2 _ _ 0 . | 3:5 _ _ 8 _ _ 7 . | 10 _ _ 8 _ _ 6:5 4 | 1 _ _ 2 _ _ 0 .",
    // The same shanty on the city's grid: straight eighths, pushed up at its end.
    melody2: "7 _ 4 _ 2 _ 3 _ | 3 _ 5 _ 7 _ . . | 9 _ 7 _ . 4 _ . | 6:5 4 _ . 1 2 . . | 4 _ 2 _ 0 _ . 3 | 5 _ 8 _ _ . . . | 10 _ 8 _ 6:5 4 _ . | 1 _ _ _ 0 _ _ _",
    melodyB: "7 _ 7 _ 9 _ 7 6 | 4 _ _ _ 4 5 6 _ | 7 _ 7 _ 9 _ 10 9 | 7 _ _ _ . . 6 7 | 9 _ 7 _ 6 _ 4 _ | 6 _ 4 _ 3 _ 2 _ | 3 _ 4 _ 6 _ 4 2 | 0 _ _ _ _ _ . .",
    // The bosun's call and the crew's answer.
    bridge: "11 _ . 11 10 _ . . | 4:5 4 2 _ . . . . | 12 _ . 12 _ 10 . 9 | 7 _ _ _ . . . .",
    chordsB: [3, 3, 2, 2, 6, 6, 4, 4],
    bass: { wave: "tri", vol: 0.3, pattern: "0.......0......." },
    // The city's off-beat stabs, and the sea's slow roll on the swell (root, third, fifth on 3 + 3 + 2).
    layers: [{ kind: "stab", wave: "tri", vol: 0.04, oct: 1, pattern: "..x...x...x...x." }, { kind: "arp", wave: "tri", vol: 0.03, oct: 1, pattern: "0.....1.....2..." }],
    kit: {},
    foley: [
      // Morning on the docks before any music: gulls, the ship's bell, the tide under the pilings (owner, 2026-12-09:
      // "clean up the random sound effects": only these, each on its moment).
      { sound: "gull", at: "....x...........", parts: ["intro"], bar: 0 },
      { sound: "tide", at: "x...............", parts: ["intro"], bar: 1 },
      { sound: "shipBell", at: "x...............", parts: ["intro"], bar: 3 },
      // The tide turning: the music stops but the sea.
      { sound: "tide", at: "x...............", parts: ["break"], bar: 0, down: true },
      { sound: "gull", at: "........x.......", parts: ["break"], bar: 2, down: true, vol: 0.7 },
      // A ship leaving as the day ends.
      { sound: "shipBell", at: "x...............", parts: ["outro"], bar: 0 },
      { sound: "gull", at: "....x...........", parts: ["outro"], bar: 2, vol: 0.7 },
    ],
  },

  // The Dark and Deep: the abyss, kelp in silhouette, shapes in the blue far below; "And then it had me; pulling me
  // down into the dark."; Water slows; reflexes and digging fail. Deep techno under the sea (the owner's reference,
  // "Deep Techno with Underwater Ambient Sounds of Whales and Bubbles", measured: 127 bpm, a drone on C, very dark): a
  // soft kick on every beat, a muffled rolling bass, bubbles and a whale's call, a lone sonar lead sinking. No band.
  // Owner, 2026-12-08: "crashing ships over head sinking, monsters eating monsters, always a bigger fish"; 2026-12-09:
  // "go with your idea": built in sizes. Each part brings a bigger, lower fish, its call an octave down (a small one in
  // the first verse, a middling one in the second, a big one with a growl in the chorus) until the huge one at the
  // end; a ship breaking up far overhead, muffled by the water, in the breaks. Four passes (2026-12-15; owner: "go
  // over every song with 4 passes ... background music for a card game"): one fall to the bottom, going under before
  // any music, the surface over a heartbeat, each part deeper with its bigger fish on its moment (they were on timers),
  // the ship breaking overhead, the bottom's silence (a bare part), deeper still.
  121: {
    // The wall (a low ritual drone): owner, 2026-12-13, a held body under every song so its shape flows.
    wall: { sound: "horde", vol: 0.09 },
    name: "Down into the Dark", body: "water", voicing: "tense", gain: 1.753, bpm: 127, root: 36, scale: PHRYGIAN, chords: [0, 0, 0, 0, 0, 0, 1, 1], style: ["deep"], intro: "place", fill: "....l.lL", kitTune: 0.74,
    // The fall: the surface; deeper, a bigger fish each part; the ship breaking overhead; deeper; the bottom's silence;
    // deeper still, a step down.
    form: [["A", 8, { down: true }], ["A2", 8], ["B", 8], ["break", 4], ["A2", 8], ["B", 8, { alt: true }], ["break", 4, { down: "bare" }], ["A2", 8], ["B", 8], ["B", 8, { lift: -2 }]],
    ending: "fade",
    // Slow water: the voice drifting behind the beat, nothing struck the same twice.
    hand: { lead: 14, vary: 0.15 },
    lead: { wave: "sine", vol: 0.045, vib: 0.5, echo: true, slide: true },
    melody: "7 _ _ _ _ . 5 _ | _ . . . 8:7 5 _ . | 4 _ _ . . . . . | . . 1 _ 2 _ _ . | 0 _ _ _ _ _ _ . | . . . -1 _ 0:1 0 . | 1 _ _ . -2 _ _ _ | _ _ . . -3 _ _ .",
    melodyB: "11 _ _ . 9 _ _ _ | . . 7 _ _ _ . . | 12 _ _ _ . 10:9 7 _ | _ _ _ . . . 5 _ | 4 _ _ 2 _ _ . . | _ . 7:6 4 _ . . . | 8 _ _ _ . 5 _ _ | 3 _ _ _ _ . . .",
    // The second chorus's own tune (owner, 2026-12-12: two passes after the references).
    melodyB2: ". . 9 _ _ 7 _ _ | 4 _ _ _ . . 2:1 0 | _ _ _ . 5 _ _ _ | 3 _ . . 2 _ _ . | 0 _ _ _ . . -3 _ | _ _ . . -2 _ -3 _ | -6 _ _ _ _ . -4 _ | -7 _ _ _ _ _ . .",
    chordsB: [0, 0, 5, 5, 0, 0, 1, 1],
    bass: { wave: "tri", vol: 0.34, pattern: "0..............." },
    layers: [{ kind: "drone", wave: "sine", vol: 0.022, oct: 0, shimmer: 0.3 }, { kind: "pad", wave: "sine", vol: 0.02, oct: 0 }],
    kit: {},
    foley: [
      // Going under before any music, the hull groaning overhead.
      { sound: "goingUnder", at: "x...............", parts: ["intro"], bar: 0 },
      { sound: "hullGroan", at: "x...............", parts: ["intro"], bar: 2 },
      // The surface fading: a small fish darting past the heartbeat.
      { sound: "smallFish", at: "....x...........", parts: ["A"], bar: 2, down: true },
      { sound: "smallFish", at: "........x.......", parts: ["A"], bar: 5, down: true, vol: 0.8 },
      // Deeper: a middling fish, and something eating it.
      { sound: "midFish", at: "....x...........", parts: ["A2"], bar: 1 },
      { sound: "chomp", at: "........x.......", parts: ["A2"], bar: 6 },
      // Always a bigger fish (owner, 2026-12-08), as each chorus sinks in.
      { sound: "bigFish", at: "....x...........", parts: ["B"], bar: 1 },
      { sound: "biggerChomp", at: "x...............", parts: ["B"], bar: 4 },
      // A ship breaking up far overhead (owner: "crashing ships over head sinking").
      { sound: "shipwreckFar", at: "x...............", parts: ["break"], bar: 0 },
      { sound: "sinking", at: "x...............", parts: ["break"], bar: 2 },
      // The bottom's silence: only the hull groaning far above.
      { sound: "hullGroan", at: "x...............", parts: ["break"], bar: 1, down: true, vol: 0.8 },
      // The huge one at the very bottom.
      { sound: "hugeFish", at: "x...............", parts: ["outro"], bar: 0, vol: 1.1 },
    ],
  },

  // The Dockside Kraken: a red ship turned restaurant, warm windows, a kraken's tentacle rising behind it; "The chef's
  // special tonight is 'Fried Bubblecrab'!"; Foods heal double. Owner, 2026-12-08: "more pirate shanty, fighting the
  // Kraken while drinking rum and singing"; 2026-12-09: "go with your idea", the reference a hurdy-gurdy. A real shanty
  // now: a 6/8 drinking song, stomps and mugs on the beat, the crowd shouting along; the chorus is the Kraken fight,
  // toms and a pounding stomp, cannons and the tentacle; then back to singing. It starts straight in, mid-song.
  // 2026-12-12 (song sheet): "go with the shape"; the hurdy-gurdy again. Its shape (CYMATICS.md: a spiral of many arms,
  // one centre and tentacles circling it; a tavern 6/8 with a menacing figure that coils under it; a warm wooden room;
  // it grows as the tentacle rises; the drinking song, then wrapped in the coils). The tune is a real hurdy-gurdy now:
  // a nasal bowed melody string sliding between notes, over drone strings on the key's root and fifth that never move,
  // their buzz chopped on the beat. The coils: a low figure winding up and back round the chord, from the second verse
  // on; in the chorus a second coil turning the other way above it, so the song is wrapped as the Kraken rises. Four
  // passes (2026-12-15; owner: "go over every song with 4 passes ... background music for a card game"): the crew's
  // night, each sound on its moment (they were on timers): mugs raised as the singing starts, the Kraken rising as each
  // chorus breaks and the cannons answering, the crew shouting back at the singer, the coils closing round the ship (a
  // bare part: the tentacle in the silence) before the victory a key up, the feast singing out.
  122: {
    name: "Fried Bubblecrab Tonight", body: "wood",
    // The hurdy-gurdy's drones held under the whole shanty, and ringing on after the last sung note as the crew's song
    // dies away (owner, 2026-12-12: "ends abruptly, needs a smooth outro").
    wall: { sound: "organ", vol: 0.07, oct: 0 },
    ending: "fade", gain: 0.917, bpm: 116, steps: 12, root: 41, scale: DORIAN, chords: [0, 0, 6, 6, 0, 0, 4, 4], intro: "cold", fill: "kk..SS", kitTune: 0.92,
    // The crew's night: drinking and singing; the Kraken rising; their chant; drinking again; the fight; the coils
    // closing round the ship; the victory a key up; the feast, singing out.
    form: [["A", 8], ["A2", 8], ["B", 8], ["break", 4], ["A", 8], ["A2", 8], ["B", 8], ["B", 8], ["break", 4, { down: "bare" }], ["B", 8, { lift: 2 }], ["B", 8, { lift: 2 }], ["A", 8], ["A2", 8]],
    // A tavern crew's hand: the stomp square, the claps late and ragged, the singer behind, no two alike.
    hand: { low: 0, clap: 14, snare: 8, lead: 9, vary: 0.22 },
    lead: { wave: "p25", vol: 0.085, vib: 0.22, slide: true },
    melody: ". 4 4 _ 7 _ | 6 _ 4 . . . | 3 _ 1 _ 6 _ | _ . 8:6 5 . . | 4 _ _ 1 _ 0 | . 2 3 4 _ 7 | 6 _ _ 4 _ . | 1:2 1 _ _ _ .",
    melodyB: "7 _ _ 11 _ _ | 9 _ 8 _ 6 _ | . 12 _ 12 9 _ | 7 _ 5 _ _ . | 10 _ _ 8 . 6 | _ _ . 13 _ _ | 11 _ 9 _ 4 _ | 4:6 8 _ _ _ .",
    chordsB: [0, 0, 5, 5, 6, 6, 4, 4],
    bass: { wave: "tri", vol: 0.32, pattern: "0..0.04..4.." },
    bassB: "0.0..04..6..",
    layers: [
      { kind: "pad", wave: "saw", vol: 0.018, oct: 0 },
      { kind: "drone", wave: "saw", vol: 0.036, oct: 0, pattern: "x.....x....." },
      { kind: "arp", wave: "tri", vol: 0.05, oct: 0, pattern: "0.1.2.3.2.1.", parts: ["A2", "B", "break"] },
      { kind: "arp", wave: "sq", vol: 0.026, oct: 1, pattern: "3.2.1.0.1.2.", parts: ["B"] },
    ],
    kit: { low: "x.....x..x..", clap: "...x.....x..", shaker: "oo.oo.oo.oo." },
    kitB: { kick: "x...x.x..x..", snare: "...x.....x.x", low: "x.x...x.x...", clap: "......x....x" },
    // The crew sings "There will be Fried Bubble Crab tonight!" on a squeezebox, the break theirs: twice, the horns
    // doubling it an octave down the second time; at the end they sing it once more and the squeezebox holds home while
    // the song rings out (owner, 2026-12-12: "ends abruptly"; "Singing There Will Be Fried Bubble Crab Tonight!",
    // corrected 2026-12-13; "instrumental voices are ok as long as they sound good").
    calls: [
      { line: "4 4 5 7 _ 7 | 5 4 _ 2 0 _", voice: "squeeze", parts: ["break"], bars: [0, 2], vol: 0.11 },
      { line: "4 4 5 7 _ 7 | 5 4 _ 2 0 _", voice: "brass", parts: ["break"], bars: [2], oct: 0, vol: 0.06 },
      { line: "4 4 5 7 _ 7 | 5 4 _ 2 0 _", voice: "squeeze", parts: ["outro"], bars: [0], vol: 0.12 },
      { line: "0 _ _ _ _ _ | _ _ _ _ _ _", voice: "squeeze", parts: ["outro"], bars: [2], vol: 0.12 },
      // The crew shouting back at the singer as the shanty goes round (SONG_PLAN.md: gang shouts answering).
      { line: ". . . . 4 .", voice: "brass", parts: ["A2"], bars: [1], vol: 0.06 },
      { line: ". . . . 7 .", voice: "brass", parts: ["A2"], bars: [3], vol: 0.06 },
    ],
    foley: [
      // Mugs raised as the singing starts and as each verse turns round.
      { sound: "mugs", at: "x.....x.....", parts: ["A"], bar: 0 },
      { sound: "mugs", at: "x...........", parts: ["A2"], bar: 6 },
      // The Kraken rising as each chorus breaks, and the cannons answering.
      { sound: "tentacle", at: "x...........", parts: ["B"], bar: 0 },
      { sound: "cannon", at: "......x.....", parts: ["B"], bar: 2 },
      { sound: "cannon", at: "x...........", parts: ["B"], bar: 6, vol: 0.8 },
      // The coils closing round the ship: the tentacle in the silence.
      { sound: "tentacle", at: "x...........", parts: ["break"], bar: 1, down: true },
      { sound: "tentacle", at: "......x.....", parts: ["break"], bar: 3, down: true, vol: 0.7 },
      // The feast: mugs raised to the singing out.
      { sound: "mugs", at: "x.....x.....", parts: ["outro"], bar: 0 },
    ],
  },


  // ---- Northern Frost ----
  // Slippery Caverns: an ice-blue cave of icicles, a treasure chest on a frozen ledge; "Slippery when frozen; frozen
  // 90% of the year."; a MOVE may slide you 4 spaces either way. Owner, 2026-12-09: "might go forward, might misstep
  // and slide down past where you started". The tune climbs a step at a time, then misses its footing and slides down
  // past where it began (the slide sound on the slip), and climbs again; the chorus gets higher before it slips; the
  // break climbs to the top and slides all the way down. Owner, 2026-12-12: "The lead sounds like a horn around 22
  // seconds in, that's need work. more like the synth music" (there the glam guitar began doubling the tune an octave
  // down over a thin pulse lead). Rewritten 2026-12-13 (SONG_PLAN.md) after the Synth Wars: a detuned saw lead gliding
  // between its notes, so every slip is a real fall in pitch (then a triangle, the saw "squeaky like a tiny horn");
  // ice mallets ringing the lattice; an octave-bouncing
  // synth bass; the climb starting over a heartbeat, the summit a key up.
  123: {
    // The wall (detuned synth saws): owner, 2026-12-13, a held body under every song so its shape flows.
    wall: { sound: "saws", vol: 0.08 },
    // The cave's cold air, the gentlest body: its glass body whistled at 1-2 kHz under the smooth lead, worst a key
    // up (the last chorus read 38% of its sound at 1-4 kHz against 18% for the others); stone boomed.
    name: "Frozen Ninety Percent", body: "air", gain: 2.231, bpm: 126, root: 40, scale: MINOR, chords: [0, 0, 5, 5, 2, 2, 6, 6], intro: "place", fill: "..hhmmll", kitTune: 1.26, drums: -4, ending: "fade",
    // The slip: the second break pulled back to a heartbeat, slid back down before the last climb (2026-12-15).
    form: [["A", 8, { down: true }], ["A2", 8], ["B", 8], ["break", 4], ["A", 8], ["A2", 8], ["B", 8, { alt: true }], ["break", 4, { down: true }], ["A2", 8], ["B", 8, { lift: 2 }]],
    // The synth lead, smooth: a triangle as two voices detuned wide, gliding from note to note (the slips fall in
    // pitch), a little vibrato (owner, 2026-12-13: the saw "sounds squeaky like a tiny horn, it needs to be smoother").
    lead: { wave: "tri", vol: 0.05, vib: 0.18, echo: true, slide: true, uni: 12 },
    hand: { snare: 5, metal: -3, lead: -4, vary: 0.14 },
    melody: "0 _ . 2 . . 4 _ | _ _ 3 _ 4:5 7 _ . | 9 _ _ . 2 _ _ . | . . 4 _ 5 _ _ . | 6 _ . 4 _ 6 9 _ | _ _ . . 8:7 6 _ . | 10 _ _ 3 _ _ . . | 6 _ _ _ 8 _ . .",
    melodyB: "12 _ _ 9 _ _ 14 _ | _ _ _ . 12 _ 11 _ | . 10 _ 13 _ . 8 _ | _ _ 6:8 10 _ _ . . | 11 _ _ _ 9 . 7 _ | _ . 4 _ _ . 9:10 11 | 13 _ _ 11 _ . 15 _ | _ _ _ _ 13 _ . .",
    // The second chorus's own tune (owner, 2026-12-12: two passes after the references), set a fifth lower in the
    // rework so the synth lead does not shrill at the top.
    melodyB2: ". 9 _ 12 . 14 _ . | 12 _ 9 _ _ . . . | 8 _ _ 13 _ _ 10 _ | _ _ . 12:10 8 _ 6 . | 7 _ _ . 11 _ _ . | 9:7 4 _ . . 7 _ _ | 8 _ . 11 _ . 13 _ | _ _ 11 _ _ . . .",
    bridge: "11 _ _ . . 4 _ _ | 9 _ . . 2 _ _ . | 7 _ _ _ -1 _ _ _ | 0 _ _ _ . . . .",
    chordsB: [5, 5, 6, 6, 0, 0, 4, 4],
    // A synth bass bouncing between its octaves on the eighths.
    bass: { wave: "tri", vol: 0.2, pattern: "0.o.0.o.0.o.4.o." },
    layers: [
      // The ice lattice, struck with mallets (on the eighths: background music, 2026-12-15).
      { kind: "arp", wave: "sine", voice: "mallet", vol: 0.034, oct: 3, pattern: "0.1.2.3.2.1.0.2.", parts: ["A2", "B", "break"] },
    ],
    kit: { kick: "x.......x.......", snare: "....x.......x...", metal: "..o...o...o...o.", shaker: "o.o.o.o.o.o.o.o." },
    foley: [
      // The cave before the climb: its cold air, an icicle ringing.
      { sound: "caveWind", at: "x...............", parts: ["intro"], bar: 0 },
      { sound: "icicle", at: "..x.......x.....", parts: ["intro"], bar: 2 },
      // Icicles ringing as the climb goes up (each on its moment, 2026-12-15; they were on timers).
      { sound: "icicle", at: "..x.......x.....", parts: ["A"], bar: 2, down: true },
      { sound: "icicle", at: "..........x.....", parts: ["A2"], bar: 5 },
      { sound: "slide", at: "x...............", parts: ["A", "A2", "B"], bar: 3, down: true },
      // The ice cracking under the climb at its height.
      { sound: "iceCrack", at: "......x.........", parts: ["B"], bar: 5 },
      // Slipped back down: the cold air and one icicle in the silence.
      { sound: "caveWind", at: "x...............", parts: ["break"], bar: 0, down: true },
      { sound: "icicle", at: "..x.............", parts: ["break"], bar: 2, down: true, vol: 0.8 },
      // The top: the wind through the cave mouth.
      { sound: "caveWind", at: "x...............", parts: ["outro"], bar: 1 },
    ],
  },

  // Northstar Barrier: the great wall at night, a star-beacon blazing on its pillar, cold mountains behind; "The great
  // wall separating the city and the Tundra..."; no Long Range Attacks here. Owner, 2026-12-09: "imposing wall at the
  // end of the world, nothing is allowed to reach the top". Slow and immense: deep timpani, a low brass-like lead over
  // a choir pad; every line climbs toward the top and is pushed back before it gets there; the chorus is the wall
  // itself, low and heavy, the snare marching, war horns and gusts off the ice. No band. Four passes (2026-12-15;
  // owner: "go over every song with 4 passes ... background music for a card game"): one night's climb, every sound on
  // its moment (they were on timers): the beacon and a gust before the first climb over a heartbeat, the war horn as
  // the wall rises each chorus and the climbers' chant on low horns, the beacon flaring as they nearly reach it, pushed
  // back into the wind (pulled back to a heartbeat) before the last climb a step up; the verse's march thinned.
  124: {
    name: "The Great Wall", body: "stone",
    // A ritual drone under it all, thickening part by part (owner, 2026-12-12: "more like the viking music"; the
    // scope's reading of the Vikings theme: wide, never silent between the drums, grows by layering not loudness).
    wall: { sound: "horde", vol: 0.16, oct: 1 },
    ending: "fade", voicing: "tense", gain: 0.595, bpm: 88, root: 38, scale: MINOR, chords: [0, 0, 5, 5, 3, 3, 4, 4], intro: "pad", fill: "S.ssS.ss", kitTune: 0.82,
    // The climb: the first, by heartbeat; again, the drums gathering; the wall; nearly at the top; again; pushed back
    // into the wind; the last climb a step up, the beacon still out of reach.
    form: [["A", 8, { down: true }], ["A2", 8], ["B", 8], ["break", 4], ["A2", 8], ["B", 8, { alt: true }], ["break", 4, { down: true }], ["B", 8, { lift: 1 }]],
    // A war band's hand: the timpani square, the snare dragging, every stroke its own.
    hand: { timp: 0, snare: 9, kick: 3, lead: 6, vary: 0.2 },
    lead: { wave: "sq", vol: 0.055, vib: 0.2, oct: 1 },
    melody: "0 _ _ . 2 _ 4 _ | 5 _ . 4 _ _ 2 _ | 5 _ _ 7 _ . 8 _ | _ _ 7:5 4 _ . . . | 3 _ . 5 _ 7 _ 9:10 | 10 _ _ . 8 _ 5 _ | 4 _ _ _ 6 . 8 _ | _ _ _ . 6 _ 4 _",
    melodyB: "9 _ _ _ _ _ 12 _ | _ _ . . 10:9 7 _ . | 8 _ . 10 _ _ 12 _ | _ _ 12 _ 11 _ . . | 9 _ _ _ _ . 11 _ | _ _ _ 13 _ . 11 _ | 10 _ . 12 _ . 10 _ | 8 _ _ _ 11 _ . 8",
    // The second chorus's own tune (owner, 2026-12-12: two passes after the references).
    melodyB2: ". . 9 _ _ _ 12 _ | _ _ 11 _ 9 . 7 _ | 10 _ . 13 _ _ . . | 12:10 8 _ 6 _ . . . | 7 _ _ 9 _ _ 11 _ | 12 _ . 13 _ _ . . | _ . 10 _ 9:7 5 _ . | 4 _ _ _ . . . .",
    bridge: "4 _ . 8 _ . 9 _ | 11 _ _ . 12 _ _ . | 13 _ _ _ . . 9 _ | 6 _ _ _ . . . .",
    chordsB: [5, 5, 6, 6, 0, 0, 3, 4],
    bass: { wave: "tri", vol: 0.34, pattern: "0...0...0...0..." },
    bassB: "0.......0...4...",
    layers: [{ kind: "pad", wave: "sq", vol: 0.022, oct: 1 }],
    // The verse's march thinned (background music: fewer hits that catch the ear); the chorus marches in full.
    kit: { timp: "x.......x.......", snare: "x.x...x.x.x...x.", kick: "x...x...x...x..." },
    kitB: { timp: "x...x...x...x...", snare: "x.xx..x.x.xx.xxx", kick: "x.......x......." },
    // The climbers' chant, low horns joining the wall in the chorus (owner, 2026-12-12: "more like the viking music";
    // SONG_PLAN.md: the voices layering in).
    calls: [
      { line: "7 _ _ _ _ _ 5 _ | 7 _ _ _ _ _ . .", voice: "brass", parts: ["B"], bars: [0, 4], oct: 0, vol: 0.05 },
    ],
    foley: [
      // Night at the wall before the climb: the beacon blazing on its pillar, a gust off the ice.
      { sound: "beacon", at: "x...............", parts: ["intro"], bar: 1 },
      { sound: "gust", at: "........x.......", parts: ["intro"], bar: 3 },
      // A gust as the first climb falters, even over the heartbeat.
      { sound: "gust", at: "x...............", parts: ["A"], bar: 4, down: true, vol: 0.8 },
      // The war horn as the wall itself rises in each chorus.
      { sound: "warHorn", at: "x...............", parts: ["B"], bar: 0 },
      // Nearly at the top: the beacon flaring above.
      { sound: "beacon", at: "x...............", parts: ["break"], bar: 2 },
      // Pushed back into the wind.
      { sound: "gust", at: "x...............", parts: ["break"], bar: 0, down: true },
      { sound: "gust", at: "........x.......", parts: ["break"], bar: 2, down: true, vol: 0.7 },
      // The beacon, still out of reach, as it fades.
      { sound: "beacon", at: "x...............", parts: ["outro"], bar: 1, vol: 0.8 },
    ],
  },


  // ---- The Spine ----
  // Rockslide Pass: a purple mountain pass under the moon, cliffs leaning in; "If Luck could be saved, this would be
  // the place to spend it."; a MOVE may bring the rocks down on everyone. A galloping ride: the band from the first
  // bar, a gallop in the bass and kick, toms tumbling down at the end of each bar.
  // Owner, 2026-12-08: "too much like Zoe's and Thunder in the Jaws": no thrash now. A galloping ride on a square lead,
  // the band only in the big parts; it opens on hooves and loose stones; the rocks come down in the chorus; dice for luck.
  // Four passes (2026-12-15; owner: "go over every song with 4 passes ... background music for a card game"; 2026-12-12:
  // "more guitar solos"): one ride down the pass, each sound on its moment (they were on timers): hooves over the pass
  // before any music, the stones loosening, the slide as each chorus breaks, a guitar solo riding it out in each break,
  // the dice rolled in the silence (a bare part), through a key up, the hooves fading. The glam doubling out (the solos
  // are the guitar now), the bass rounded and the drums tuned to the key (the kick sat between E and F, the toms
  // between F# and G); it reads harsh still (roughness 98: the gallop's drums and bass hitting together ten times a bar).
  125: {
    // The wall (detuned synth saws): owner, 2026-12-13, a held body under every song so its shape flows.
    wall: { sound: "saws", vol: 0.08 },
    name: "Spend Your Luck", body: "stone", gain: 1.371, bpm: 144, root: 40, scale: DORIAN, chords: [0, 0, 6, 6, 3, 3, 4, 4], band: "drop", bandTone: "crunch", riff: { verse: "A.aa.aa.a.aa.aa.", chorus: "A..a..a.F..f..f." }, intro: "place", fill: "lL.lL.lL", kitTune: 1.01, drums: -5,
    // The ride: down the pass; the stones loosening; the slide gathering; a solo riding it out; again; a second solo;
    // the dice rolled in the silence; through, a key up.
    form: [["A", 8, { down: true }], ["A2", 8], ["B", 8], ["break", 8], ["A", 8], ["A2", 8], ["B", 8, { alt: true }], ["break", 8], ["break", 4, { down: "bare" }], ["B", 8, { lift: 2 }], ["B", 8, { lift: 2, alt: true }]],
    ending: "fade",
    // A rider's hand: the hooves' kick square, the snare laid back, the hats pushed, the solo leaning behind.
    hand: { kick: 0, snare: 8, hat: -3, band: 6, lead: 7, vary: 0.2 },
    // The guitar solos in the breaks, on the band's lead guitar (owner, 2026-12-12: "more guitar solos").
    leadBy: { break: { wave: "p25", vol: 0.034, vib: 0.4, slide: true, guitar: true } },
    // The solo: a lick off the beat, answered higher, run down, then the same climb an octave of the mode up.
    bridge: ". . 7 9 10 _ 9 7 | 9 _ _ . 10 12 _ . | 11 _ 10 9 7 _ . 7 | 9 _ _ _ 6 _ 4 _ | . 14 _ 12 11 _ . 9 | 11:12 14 _ . . 16 _ . | 14 _ 12 11 9 _ 11 _ | 7 _ _ _ . . . .",
    lead: { wave: "tri", vol: 0.05, vib: 0.2, uni: 14 },
    melody: "4 _ 4:4 7 _ . 4 _ | 2 _ . . 0 _ 2:3 4 | 6 _ _ 8 _ . 10 _ | _ _ 8:6 5 _ . . . | 3 _ 3:3 5 . 7 _ . | 9 _ _ . 8 _ 7 . | . 6 _ 4 _ . 8 _ | _ _ 11 _ . . . .",
    melodyB: "12 _ _ 10 _ _ 14 _ | _ _ _ . 13:12 11 _ . | . 11 _ 13 _ . 11 9 | 8 _ _ _ . . 6 8 | 9 _ 7 _ _ . 4 _ | _ . 7:9 11 _ 14 _ . | 13 _ _ 10 _ _ 8 _ | _ _ . 11 _ . . .",
    // The second chorus's own tune (owner, 2026-12-12: two passes after the references).
    melodyB2: ". 10 10:10 12 _ . 10 _ | 7 _ _ . . . 9:10 12 | _ _ 11 _ 8 . 6 _ | 4 _ _ . 6 _ 8 . | 11 _ . 11:11 14 _ . . | 12 _ 11 _ 9 _ _ . | 8 _ . . 10 _ 13 _ | _ _ _ 15 _ _ . .",
    chordsB: [3, 3, 4, 4, 0, 0, 6, 4],
    // The gallop's bass rounded (a triangle: the square read the harshest song, roughness 98).
    bass: { wave: "tri", vol: 0.3, pattern: "0.00.00.0.00.00." },
    kit: { kick: "x.xx.xx.x.xx.xx.", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", low: "............xxxx" },
    foley: [
      // The rider coming over the pass before any music, stones skittering.
      { sound: "hooves", at: "x...x...x...x...", parts: ["intro"], vol: 2.2 },
      { sound: "pebbles", at: "......x.........", parts: ["intro"], bar: 2, vol: 1.6 },
      // The gallop: hooves under the verses, even over the heartbeat.
      { sound: "hooves", at: "x...x...x...x...", parts: ["A", "A2"], down: true, vol: 0.9 },
      // The stones loosening.
      { sound: "pebbles", at: "......x.........", parts: ["A2"], bar: 2, vol: 1.8 },
      { sound: "pebbles", at: "..........x.....", parts: ["A2"], bar: 6, vol: 1.8 },
      // The slide coming down as each chorus breaks.
      { sound: "rockslide", at: "x...............", parts: ["B"], bar: 0 },
      // The dice rolled in the silence: spend your luck.
      { sound: "dice", at: "x...............", parts: ["break"], bar: 1, down: true },
      { sound: "pebbles", at: "........x.......", parts: ["break"], bar: 2, down: true, vol: 1.2 },
      // Through: the hooves fading down the far side.
      { sound: "hooves", at: "x...x...x...x...", parts: ["outro"], vol: 1.6 },
    ],
  },

  // Lightning Jaw Chasm: a chasm shaped like open jaws, lightning striking down the middle, a sword left in the rock;
  // the same luck line; ATTACK: a 1 KOs the attacker, a 6 the target. All-or-nothing: fast phrygian metal, the band
  // throughout, a crackling arpeggio, the lead striking like lightning.
  // Owner, 2026-12-08: "last lightning strikes, sudden drops, falls into oblivion" (reference: "Ride the Lightning"):
  // the storm alone first, then the riff; a long fall in the chorus. Four passes (2026-12-15; owner: "go over every song
  // with 4 passes ... background music for a card game"; 2026-12-12: "add some synth and sweep picking guitar solos"):
  // one storm in the chasm, each sound on its moment (they were on timers): the storm alone, the silence over a
  // heartbeat, the strike as the riff comes in, a sudden drop as each chorus turns, a sweep-picked guitar solo in each
  // break with the synth arpeggio answering, into oblivion (a bare part: the fall, the thunder in the dark), the last
  // strikes a step up; the drums down and the bass rounded (it read harsh, roughness 96).
  126: {
    // The wall (a low ritual drone): owner, 2026-12-13, a held body under every song so its shape flows.
    wall: { sound: "horde", vol: 0.12 },
    name: "Thunder in the Jaws", body: "air", voicing: "tense", gain: 0.904, bpm: 160, root: 40, scale: PHRYGIAN, chords: [0, 0, 1, 1, 0, 0, 5, 6], band: "always", bandTone: "fuzz", riff: { verse: "aaaaaaaB.aaaaaaC", chorus: "A...B..CA...B..C" }, style: ["thrash"], intro: "place", fill: "SS.SkkkK", groove: { dkick: "xxxxxxxxxxxxxxxx" }, kitTune: 1.02, drums: -4,
    // The storm: silence; the strike; the fall; a solo echoing down the chasm; the next strike; the fall again; a
    // second solo; into oblivion; the last strikes, a step up.
    form: [["A", 8, { down: true }], ["A2", 8], ["B", 8], ["break", 8], ["A", 8], ["A2", 8], ["B", 8, { alt: true }], ["break", 8], ["A2", 8], ["break", 4, { down: "bare" }], ["B", 8, { lift: 1 }], ["B", 8, { lift: 1, alt: true }]],
    ending: "fade",
    // A thrash band's hand: the kick square, the snare a hair late, the guitars behind, each hit its own.
    hand: { kick: 0, snare: 6, band: 5, lead: 4, vary: 0.18 },
    // The sweep-picked solos in the breaks, on the band's lead guitar, the synth arpeggio answering under them (owner,
    // 2026-12-12: "add some synth and sweep picking guitar solos").
    leadBy: { break: { wave: "p12", vol: 0.03, vib: 0.3, slide: true, oct: 1, guitar: true } },
    // Sweeps: each chord's notes raked up in sixteenths to the top and back down; a run into the dark at the middle.
    bridge: "0:2 4:7 9:11 14 _ 11:9 7:4 2 | 3:5 8:10 12 _ 10:8 5:3 1 _ | 4:7 9:11 14:11 9 _ . 7:4 0 | 1:3 5:8 10 _ 8:5 3 _ . | 0:2 4:7 9:11 14:16 18 _ 16:14 11 | 9:7 4:2 0:-1 -3 _ . . . | 5:7 9:12 14 _ 12:9 7 _ . | 6 _ _ _ . . . .",
    lead: { wave: "sq", vol: 0.045 },
    melody: "0 _ . 0 1 . . . | . . 7 _ 11 _ . . | 1 _ . 3 5 _ 3 1 | _ . . . 8 _ _ . | 4:3 1 0 _ . . 4 _ | 7 _ _ 9:8 7 _ . . | 5 _ . 9 _ . 12 _ | 10 _ 8 . 6:5 4 . .",
    melodyB: "14 _ _ _ 12 _ . 9 | _ _ 7 _ . . 5:7 9 | 13 _ . 13 10 _ . . | 8 _ _ 6 _ _ 3 _ | 10 _ . . 12 _ 10 . | 7 _ 5 _ _ . 3:4 5 | 8 _ _ . 15 _ _ . | 12 _ 10 _ 8 _ _ .",
    // The second chorus's own tune (owner, 2026-12-12: two passes after the references).
    melodyB2: ". . 12 _ 14 _ . . | 14:12 9 _ . 7 _ . . | 6 _ 8 _ . 10 _ _ | 13 _ . . 10:8 6 _ . | 5 _ _ 7 _ _ 10 _ | _ _ 12 _ . . . 10 | 15 _ _ _ . 12 _ . | _ _ 8 _ 5 _ . .",
    chordsB: [5, 5, 6, 6, 3, 3, 1, 1],
    // The bass rounded (a triangle: the song read harsh, roughness 96).
    bass: { wave: "tri", vol: 0.3, pattern: "0.0.0.0.0.0.0.1." },
    layers: [{ kind: "arp", wave: "sq", vol: 0.02, oct: 2, pattern: "0101010101010101" }],
    kit: { kick: "x.x.x.x.x.x.x.x.", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", metal: "...x.......x...." },
    foley: [
      // The storm alone first (owner, 2026-12-08, after "Ride the Lightning"): thunder rolling, then the strike.
      { sound: "rumble", at: "x...............", parts: ["intro"], bar: 0 },
      { sound: "lightning", at: "x...............", parts: ["intro"], bar: 2 },
      // The silence before the strike: thunder far off over the heartbeat.
      { sound: "rumble", at: "x...............", parts: ["A"], bar: 4, down: true, vol: 0.8 },
      // The strike as the riff comes in, and a sudden drop as each chorus turns.
      { sound: "lightning", at: "x...............", parts: ["A2"], bar: 0 },
      { sound: "fall", at: "........x.......", parts: ["B"], bar: 6 },
      // A strike lighting the chasm as each solo starts.
      { sound: "lightning", at: "x...............", parts: ["break"], bar: 0 },
      // Into oblivion: the long fall, then the thunder in the dark.
      { sound: "fall", at: "x...............", parts: ["break"], bar: 0, down: true },
      { sound: "rumble", at: "x...............", parts: ["break"], bar: 2, down: true },
      // The storm passing on.
      { sound: "rumble", at: "x...............", parts: ["outro"], bar: 1, vol: 0.8 },
    ],
  },

  // Drakkenspear Peak: snow peaks under a pink sky, a great dragon's skeleton lying in the mountain; "One part Mountain,
  // one part ancient skeleton."; Rest hurts; Genetics fail. Epic and ancient: slow, heavy harmonic minor, the band like
  // falling stone, timpani, a choir pad and a horn lead.
  // Owner, 2026-12-08: "epic march up the mountain side", "speed it up, not really power metal": a march at 120,
  // the marching snare alone first, the band only in the big parts, no thrash; boots in snow, old bones, an eagle.
  // Four passes (2026-12-15; owner: "go over every song with 4 passes ... background music for a card game"): one
  // march to the peak, each sound on its moment (they were on timers): setting out over a heartbeat, boots in the snow,
  // past the dragon's bones, the eagle overhead and at each view, the avalanche and the wait after it (pulled back to a
  // heartbeat: SONG_PLAN.md, the avalanche as the valley before the peak), the peak a key up and the song ending on it;
  // the glam doubling out and the drums down (it read harsh, roughness 83, its hits standing out).
  127: {
    // The wall (a low ritual drone): owner, 2026-12-13, a held body under every song so its shape flows.
    wall: { sound: "horde", vol: 0.09 },
    name: "One Part Skeleton", body: "air", voicing: "open", gain: 1.34, bpm: 120, root: 36, scale: HARMONIC, chords: [0, 0, 5, 5, 3, 3, 6, 4], band: "drop", bandTone: "jangle", riff: { verse: "A..aA..aA..aB.b.", chorus: "A.......E...D..." }, intro: "drums", fill: "S..sS..s", kitTune: 0.76, drums: -5,
    // The march: setting out; climbing past the bones; the view; on; higher; the avalanche and the wait after it;
    // on again; the peak, a key up, the song ending on it.
    form: [["A", 8, { down: true }], ["A2", 8], ["B", 8], ["break", 4], ["A", 8], ["A2", 8], ["B", 8, { alt: true }], ["break", 4, { down: true }], ["A2", 8], ["B", 8, { lift: 2 }], ["B", 8, { lift: 2, alt: true }]],
    // A marching band's hand: the timpani square, the snare dragging a little, every stroke its own.
    hand: { timp: 0, kick: 0, snare: 7, band: 6, lead: 5, vary: 0.2 },
    lead: { wave: "p25", vol: 0.055, vib: 0.35 },
    melody: "0 _ _ 4 . 4 7 _ | _ _ 6:7 9 _ . . . | 9 _ _ 7 _ . 5 _ | _ . 2 _ 4 . . . | 3 _ _ 5 . 5 7 _ | 10 _ _ . 8 _ 7 . | 6 _ . 8 _ . 10 _ | 11 _ _ _ . . 6 _",
    melodyB: "12 _ _ _ 14 . 12 9 | _ _ . . 7 _ 9 . | 10 _ _ 12 _ . 14 _ | _ _ 13:14 12 _ . . . | 11 _ . 9 _ 7 _ . | . . 4 _ 7 _ 9:10 11 | 13 _ _ _ 15 _ _ . | _ . 13 _ 11 _ . .",
    // The second chorus's own tune (owner, 2026-12-12: two passes after the references).
    melodyB2: ". 9 _ 12 . 12 14 _ | _ _ _ 16 _ . . . | 14 _ 12 _ . 10 _ . | 8:9 10 _ . 12 _ _ . | 11 _ _ 14 _ . 11 _ | 9 _ . 7 _ . 3 _ | 6 _ 8 _ 10 _ 13 _ | _ _ _ 11 _ _ . .",
    chordsB: [5, 5, 3, 3, 0, 0, 6, 4],
    bass: { wave: "tri", vol: 0.36, pattern: "0.......0...0..." },
    layers: [{ kind: "pad", wave: "saw", vol: 0.02, oct: 1, parts: ["A2", "B", "break"] }],
    kit: { timp: "x.......x.......", kick: "x.......x.......", snare: "x..xx.x.x..xx.xx", metal: "x..............." },
    foley: [
      // Boots in the snow under the march, even as it sets out over a heartbeat.
      { sound: "snowCrunch", at: "x...x...x...x...", parts: ["A", "A2"], down: true, vol: 0.7 },
      // Climbing past the old bones; the eagle overhead.
      { sound: "boneRattle", at: "......x.........", parts: ["A2"], bar: 3 },
      { sound: "eagle", at: "x...............", parts: ["A2"], bar: 6 },
      // The view as each chorus opens: the eagle again.
      { sound: "eagle", at: "........x.......", parts: ["B"], bar: 0, vol: 0.8 },
      // The avalanche, and the wait in the silence after it.
      { sound: "avalanche", at: "x...............", parts: ["break"], bar: 0, down: true },
      { sound: "snowCrunch", at: "x.......x.......", parts: ["break"], bar: 3, down: true, vol: 0.5 },
      // At the peak: the eagle once more.
      { sound: "eagle", at: "x...............", parts: ["outro"], bar: 0 },
    ],
  },

  // ---- Lost Sands ----
  // Gemstone Oasis (vibe sheet, and the owner's desert references, measured from Desert Dwellers' "Utterly Intertwined":
  // about 99 bpm, D minor with a flat seventh, the bass held on D for minutes, dark and bass-heavy): a mirage at the
  // oasis. Downtempo at 99 in D dorian over a D drone (A only at the turn): a didgeridoo, a deep wobbling sub, hand
  // drums, a breathy flute with vibrato over a shimmering arpeggio. No band. Four passes (2026-12-15; owner: "go over
  // every song with 4 passes ... background music for a card game"; 2026-12-08: "fortune tellers, merchants, glistening
  // water and glistening gems bring travelers from far and wide, some friend some foe"): one day at the oasis, each sound
  // on its moment (they were on timers): a caravan coming in before any music, the mirage over a heartbeat (the flute as
  // the storyteller), arriving, the market of fortune tellers as each chorus opens, travellers friend and foe, night
  // falling (pulled back to a heartbeat and the water), the night by the water; shorter (3:35 to about 2:55).
  128: {
    // The wall (a reedy drone): owner, 2026-12-13, a held body under every song so its shape flows.
    wall: { sound: "organ", vol: 0.05 },
    name: "Myth of the Caravans", body: "water", voicing: "open", gain: 1.073, bpm: 99, root: 38, scale: DORIAN, chords: [0, 0, 0, 0, 0, 0, 4, 4], style: ["tribal"], intro: "place", fill: ".l..m.h.", groove: { kick: "x.....x...x.....", clap: "....x.......x...", doum: "x..x......x.....", tek: "..x...x...x..x..", drone: true }, kitTune: 0.94,
    // The day: the mirage; arriving; the market; travellers, friend and foe; the market again; night falling; the
    // last of the market; the night by the water.
    form: [["A", 8, { down: true }], ["A2", 8], ["B", 8], ["break", 4], ["A2", 8], ["B", 8, { alt: true }], ["break", 4, { down: true }], ["B", 8], ["A", 8, { down: true }]],
    ending: "fade",
    // A storyteller's hand: the drums loose, the flute well behind the beat, nothing struck the same twice.
    hand: { high: 6, mid: 4, shaker: -4, lead: 14, vary: 0.2 },
    lead: { wave: "sine", vol: 0.1, vib: 0.5, echo: true, slide: true },
    melody: "7 _ _ 6:7 5 _ _ . | . . 4 _ _ 2:3 4 _ | _ _ . . 9 _ 7 _ | 8:7 5 _ _ _ . . . | 2 _ . 4 _ 5:6 7 _ | _ _ _ . 10 _ . 9 | 8 _ _ _ 6:5 4 . . | . . 1 _ 2 _ _ .",
    melodyB: "11 _ _ 9 _ . 12 _ | _ _ 12:13 12 _ . . . | . . 8 _ 11 _ _ . | 10:11 13 _ _ . . 11 _ | 9 _ _ . 7 _ 5 _ | _ . 6:5 4 _ . . . | 11 _ _ _ . 14 _ . | 12 _ _ _ 11 _ . .",
    // The second chorus's own tune (owner, 2026-12-12: two passes after the references).
    melodyB2: ". 13 _ 11 . 9 _ _ | 8 _ _ . . . 9:11 13 | _ _ 11 _ . 8 _ . | 6 _ _ _ 8:9 10 _ . | 11 _ . . 14:13 11 _ . | 9 _ _ _ _ . 7 _ | _ . 5:6 7 _ 9 _ . | 4 _ _ _ _ . . .",
    chordsB: [2, 2, 4, 4, 0, 0, 0, 0],
    bass: { wave: "sine", vol: 0.34, pattern: "0.......0.4....." },
    layers: [{ kind: "arp", wave: "sine", vol: 0.028, oct: 3, pattern: "0.1.2.3.4.3.2.1.", parts: ["A2", "B", "break"] }],
    kit: { shaker: "o.o.o.o.o.o.o.o." },
    foley: [
      // A caravan coming in over the sand before any music, the water ahead.
      { sound: "camelBells", at: "x.......x.......", parts: ["intro"], bar: 0 },
      { sound: "ripple", at: "x...............", parts: ["intro"], bar: 2, vol: 1.6 },
      // The mirage: gems glinting on the water, over the heartbeat (and again in the night).
      { sound: "gemGlint", at: "......x.........", parts: ["A"], bar: 3, down: true, vol: 1.4 },
      { sound: "ripple", at: "x...............", parts: ["A"], bar: 6, down: true, vol: 1.4 },
      // Arriving: the caravan's bells, the water's edge.
      { sound: "camelBells", at: "........x.......", parts: ["A2"], bar: 0 },
      { sound: "ripple", at: "x...............", parts: ["A2"], bar: 4, vol: 1.6 },
      // The market of fortune tellers: a crystal ball as each chorus opens, gems for sale.
      { sound: "crystalBall", at: "x...............", parts: ["B"], bar: 0 },
      { sound: "gemGlint", at: "......x.......x.", parts: ["B"], bar: 4, vol: 1.4 },
      // Travellers from far and wide, some friend, some foe: another caravan in; at nightfall only the water.
      { sound: "camelBells", at: "x...............", parts: ["break"], bar: 1 },
      { sound: "ripple", at: "x...............", parts: ["break"], bar: 0, down: true, vol: 1.4 },
      // The night by the water.
      { sound: "gemGlint", at: "x...............", parts: ["outro"], bar: 1, vol: 1.2 },
    ],
  },

  // Spiny Gardens (vibe sheet, and the owner's references, Beats Antique's "Dope Crunk" and Desert Dwellers' groove):
  // a prickly tribal strut at 100 in D phrygian dominant (the reference's harmonic C#), held on D: the slow crunk beat, darbuka, a brass-like stab on the off-beats, and a
  // staccato lead that still goes "ouch". No band. Four passes (2026-12-15; owner: "go over every song with 4 passes
  // ... background music for a card game"): one way through the cacti, each sound on its moment (they were on timers):
  // careful steps over a heartbeat (voices.ts `sandStep`, its own), a prick and the horns' yelp, a rattlesnake in the
  // thick of it, frozen still while it rattles close by (pulled back), out a key up; a body under the spines (the wall
  // fuller, a low held chord), the hats thinned to the beat, shorter (3:33 to about 2:35).
  129: {
    // The wall (a reedy drone): owner, 2026-12-13, a held body under every song so its shape flows.
    wall: { sound: "organ", vol: 0.08 },
    name: "I Hate Cactuses", body: "air", gain: 1.062, bpm: 100, root: 38, scale: PHRYG_DOM, chords: [0, 0, 0, 0, 1, 1, 0, 0], style: ["tribal"], intro: "bass", fill: "..x.x.xx", groove: { kick: "x..x......x.x...", clap: "....x..x....x...", hat: "x...x...x...x...", doum: "x.....x.x.......", tek: ".x.x..x...x.x..x" }, kitTune: 1.12,
    // The way through: careful steps; a prick; the strut through the thick of it; stopping to look; on; a rattle close
    // by, frozen still; out, a key up.
    form: [["A", 8, { down: true }], ["A2", 8], ["B", 8], ["break", 4], ["A2", 8], ["B", 8, { alt: true }], ["break", 4, { down: true }], ["B", 8, { lift: 2 }]],
    ending: "fade",
    // A wary hand: the claps a hair late, the hand drums loose, the lead picking its way just behind, no two alike.
    hand: { clap: 8, high: 5, mid: 3, lead: 8, vary: 0.2 },
    lead: { wave: "tri", vol: 0.07, staccato: true },
    melody: "0 . 2 . . 4 1 0 | . . 5 _ 4 . . 2 | 3 . . 3 4 . 6 . | 5 _ 4 . 1 . . . | 1 . 5 . 3 . . 8 | _ . 6 5 _ . 3 . | . 2 4 . 7 . 6:5 4 | 1 _ 0 . . . . .",
    melodyB: "7 . . 11 _ . 9 . | . 8 7 . . 4 . . | 11 _ . 8 . 6 . . | 4 . 6 . 8 _ . . | . 12 . 10 _ . 8 . | 15 _ . . 13 . 12 . | . . 11 . 9 . 7 . | 8 . 7 . . . . .",
    // The second chorus's own tune (owner, 2026-12-12: two passes after the references).
    melodyB2: ". 9 . 11 . 14 _ . | 12 . 11 . . 7 . . | 8 . . 4 . 6 _ . | . 8 . 11 _ . . . | 10 . 8 . . 12 . 10 | . . 8 . 7 _ 5 . | 4 . 7 . 11 . 9 . | 7 _ 8 . . . . .",
    chordsB: [0, 0, 4, 4, 1, 1, 0, 0],
    bass: { wave: "sine", vol: 0.36, pattern: "0.......0..0...." },
    layers: [
      { kind: "stab", wave: "p25", vol: 0.03, oct: 1, pattern: "......x...x...x." },
      // A body under the spines: a low held chord, so the shape holds between the plucked notes (SONG_PLAN.md: the
      // narrowest song, its shape barely held).
      { kind: "pad", wave: "tri", vol: 0.024 },
    ],
    kit: { shaker: "o.o.o.o.o.o.o.o." },
    calls: [
      // The cactus's "ouch" as a horn stab that yelps and falls, in the gaps (the placeholder ouch replaced).
      { line: ". . . . . . 14:11 _", voice: "brass", parts: ["A", "A2", "B"], bars: [3], vol: 0.06 },
      { line: ". . . . 14:11 . . .", voice: "brass", parts: ["A", "A2", "B"], bars: [7], vol: 0.06 },
    ],
    foley: [
      // Careful steps on the sand, from the first bass notes and on under the heartbeat.
      { sound: "sandStep", at: "x.......x.......", parts: ["intro"], bar: 1 },
      { sound: "sandStep", at: "x.......x.......", parts: ["intro"], bar: 3 },
      { sound: "sandStep", at: "x.......x.......", parts: ["A"], down: true },
      // A prick, and the yelp the horns already answer with.
      { sound: "prick", at: "..........x.....", parts: ["A2"], bar: 2 },
      { sound: "prick", at: "......x.........", parts: ["B"], bar: 6 },
      // A rattlesnake somewhere in the thick of it.
      { sound: "rattle", at: "x...............", parts: ["B"], bar: 3, vol: 0.8 },
      // Close by: frozen still while it rattles.
      { sound: "rattle", at: "x...............", parts: ["break"], bar: 0, down: true },
      { sound: "rattle", at: "........x.......", parts: ["break"], bar: 2, down: true, vol: 0.8 },
      // Out the far side.
      { sound: "sandStep", at: "x.......x.......", parts: ["outro"], bar: 0 },
    ],
  },

  // Serpent's Ruins (vibe sheet, and the owner's references: Beats Antique's tribal crunk, Desert Dwellers' world
  // bass): the snake charmer among the ruins, at 102 in D minor on the reference's D drone: a winding lead with deep
  // vibrato and echo, the groove, darbuka, the didgeridoo drone and the deep sub; the band rising in the chorus.
  // Owner, 2026-12-08: "sounds too much like the other songs": the snake charmer's pungi alone first, then faster
  // (116) and in harmonic minor, unlike the other Sands songs' slow D groove; a hiss, a stone door, scarabs. Four
  // passes (2026-12-15; owner: "go over every song with 4 passes ... background music for a card game"): one way into
  // the ruins and out, each sound on its moment (they were on timers): the charmer's pipe alone, the snake stirring
  // under a heartbeat, uncoiling (the build), rising as each chorus breaks, the stone door grinding shut (pulled back:
  // the valley), the chase out a key up (SONG_PLAN.md: the flattest song).
  130: {
    // The wall (a low ritual drone): owner, 2026-12-13, a held body under every song so its shape flows.
    wall: { sound: "horde", vol: 0.08 },
    name: "Get Some Boots", body: "stone", voicing: "tense", gain: 0.757, bpm: 116, root: 38, scale: HARMONIC, chords: [0, 0, 0, 0, 5, 5, 4, 4], band: "drop", bandTone: "growl", riff: { verse: "A..b...aA..b.a..", chorus: "A.....b.A...a.b." }, style: ["tribal"], intro: "lead", fill: ".m.l..ml", groove: { kick: "x.......x..x....", clap: "........x.......", doum: "x...x.....x...x.", tek: "...x..x.xx...x.." }, kitTune: 0.98,
    // Into the ruins: the charmer over a sleeping snake; the snake uncoiling; it rises; deeper in; uncoiling again;
    // risen; the stone door grinding shut; the chase out, a key up.
    form: [["A", 8, { down: true }], ["A2", 8], ["B", 8], ["break", 4], ["A", 8], ["A2", 8], ["B", 8, { alt: true }], ["break", 4, { down: true }], ["B", 8, { lift: 2 }], ["B", 8, { lift: 2, alt: true }]],
    ending: "fade",
    // A charmer's hand: the drums loose, the pipe behind the beat, swaying, each hit its own.
    hand: { high: 5, mid: 3, clap: 7, lead: 10, vary: 0.2 },
    lead: { wave: "p12", vol: 0.05, vib: 0.7, slide: true, echo: true },
    melody: "0 _ . 1 2 _ 1:0 -1 | 0 _ _ . . 4 _ . | 5 _ 6 _ 5 . 4:2 1 | 2 _ _ _ _ . . . | . . 7 _ 9:7 5 _ 6 | _ _ 5 . 4 _ . . | 4 . 6 _ 8 _ . 6 | 5:6 4 _ _ . . . .",
    melodyB: "9 _ _ 11 _ . 13 _ | _ . 12:13 12 _ 11 . . | 8 _ . 11 _ . 12 _ | _ _ _ . 12 _ 11 . | 9 _ 6 _ _ . 4 _ | _ . 5 6 7 _ . . | 10 _ _ 12 _ _ 14 _ | _ _ 12 . 10 _ . .",
    // The second chorus's own tune (owner, 2026-12-12: two passes after the references).
    melodyB2: ". 13 _ 12 . 11 _ . | 9 _ 11:12 13 _ _ . . | 15 _ . 13 _ 11 . 8 | _ _ . . 11:12 13 _ . | 14 _ . . 11 _ 9 . | 7 _ 6 _ 5 . . . | 3 _ . 5 _ 7 _ 10 | _ _ 12 _ _ . . .",
    chordsB: [2, 2, 4, 4, 0, 0, 3, 3],
    bass: { wave: "sine", vol: 0.34, pattern: "0.....0.0..1...." },
    kit: { shaker: "o.o.o.o.o.o.o.o." },
    foley: [
      // The ruins before the charmer's first notes: a gust of sand.
      { sound: "sandGust", at: "x...............", parts: ["intro"], bar: 0, vol: 1.4 },
      // The snake stirring under the heartbeat.
      { sound: "hiss", at: "........x.......", parts: ["A"], bar: 5, down: true, vol: 1.6 },
      // Uncoiling: a hiss, scarabs scattering from the stones.
      { sound: "hiss", at: "x...............", parts: ["A2"], bar: 1, vol: 1.8 },
      { sound: "scarabs", at: "....x...........", parts: ["A2"], bar: 4 },
      // It rises as each chorus breaks.
      { sound: "hiss", at: "x...............", parts: ["B"], bar: 0, vol: 2 },
      { sound: "scarabs", at: "....x...........", parts: ["B"], bar: 6 },
      // Deeper into the ruins, the sand blowing through; then the stone door grinding shut behind you.
      { sound: "sandGust", at: "x...............", parts: ["break"], bar: 0, vol: 1.4 },
      { sound: "stoneDoor", at: "x...............", parts: ["break"], bar: 0, down: true, vol: 1.5 },
      { sound: "scarabs", at: "........x.......", parts: ["break"], bar: 2, down: true },
      // Out into the open sand.
      { sound: "sandGust", at: "x...............", parts: ["outro"], bar: 1, vol: 1.2 },
    ],
  },

};

/** The title screen: a heroic hunt in mixolydian with big toms (owner, 2026-12-05: "the main menu needs music"). */
export const TITLE_SONG: Song = {
  // "Are You Ready?", the follow-up to the real NomNom main theme by Can1Live (owner, 2026-12-12: "make a new title
  // screen version in the same style as the songs we've been making with the actual version as its base, like a follow
  // up"; the real theme: C minor / E-flat major at about 96 bpm, quiet keys first). Its history is in
  // docs/nomnom/ARE_YOU_READY.md. Rebuilt from the ground up 2026-12-14 (owner: "scrap the whole lead and rewrite it.
  // It's left over from the very beginning and hold the song back now, it's too simple in structure and too easy to
  // predict it's progression"; then "most of the song is still based around the old lead, it will all need to be
  // restructured"; and earlier that day: "This is the kind of music Ralph, Zoe and Amos blast on their way out of the
  // city", the solos "more of an ethereal synth vibe than getting ready to go on a hunt", the chorus "to slow an
  // repetitive", with Danger Days as the example). Road music at 136: the verses walk down C minor, B-flat, A-flat to
  // G; the chorus lifts into E-flat major, the real theme's other key, and turns back on G; a 16-bar verse of two
  // different halves; rock-lick solos dry on the band; a punk beat and an eighth-note bass; the horn section shouting
  // the hook. Its life: the keys wake it as they wake the real theme; the verse, the call, the first run; the verse
  // again, the call answered differently, the second run; the heart alone, a held breath, and the last call a key up.
  wall: { sound: "saws", vol: 0.1 },
  name: "Are You Ready?", gain: 2.18, air: 5, bpm: 136, root: 36, scale: MINOR,
  chords: [0, 0, 6, 6, 5, 5, 4, 4],
  chordsB: [2, 6, 0, 5, 2, 6, 3, 4],
  intro: "pad",
  form: [["A", 8], ["A2", 8, { alt: true }], ["B", 8], ["break", 8], ["A", 8], ["A2", 8, { alt: true }], ["B", 8, { alt: true }], ["break", 8], ["A", 4, { down: true }], ["break", 2, { down: "bare" }], ["B", 8, { lift: 2 }]],
  fill: "SS.sMmL.",
  lead: { wave: "sq", vol: 0.045, vib: 0.15, slide: true, oct: 1 },
  // The chorus and the solos on the lead guitar (dry, on the band).
  leadBy: { break: { wave: "p12", vol: 0.03, vib: 0.4, slide: true, oct: 1, guitar: true }, B: { wave: "p25", vol: 0.042, vib: 0.3, slide: true, guitar: true } },
  // The verse's first half: starting off the beat, climbing C minor, stepping down through B-flat and A-flat, turning
  // on B natural over G and left open.
  melody: ". 11 _ 9 _ 12 _ 11 | 10 _ 9 7 _ . 4 6 | 8 _ _ 6 _ 8 10 _ | 9 8 _ _ 6 _ . . | . 12 _ 11 _ 9 _ 7 | 9 _ _ 10 _ _ 12 _ | 11 _ 13# _ 14 _ 15 _ | 13# _ _ _ . . . .",
  // Its second half: higher, answering, ending on the high G that throws the song into the chorus.
  melody2: "14 _ . 14 _ 11 _ 9 | 10 _ 11 12 _ 11 _ . | 13 _ _ _ 10 _ 8 _ | 6 _ 8 10 _ _ 13 _ | 12 _ 11 _ . 12 14 _ | 16 _ _ 15 _ 14 _ 12 | 13# _ 14 _ 15 _ 16 _ | 18 _ _ _ _ _ . .",
  // The chorus in E-flat major: "are you rea-dy" on E-flat, answered on B-flat, climbing through C minor to the top C,
  // the hook again higher, down through F minor to G.
  melodyB: "16 16 _ 18 _ 16 _ 13 | 15 _ _ _ 13 _ 15 _ | 14 14 _ 18 _ 16 _ 21 | 19 _ _ _ 18 _ 16 _ | 16 16 _ 18 _ 20 _ 18 | 17 _ 15 _ 13 _ 15 17 | 17 _ 19 _ 17 _ 14 _ | 15 _ 13# _ 11 _ . .",
  melodyB2: "18 _ 16 18 _ 20 _ . | 20 _ 18 _ 17 _ 15 _ | 16 _ 14 21 _ 18 _ 16 | 21 _ _ 19 _ _ 18 _ | 18 _ 16 18 _ 20 _ 23 | 22 _ _ 20 _ _ 17 _ | 19 _ 17 14 _ _ 17 _ | 18 _ _ _ 15 _ 13# _",
  // The solos (2026-12-14, pass 2: "the solo progression is easy to predict"): a three-note motif off the beat, the
  // same motif an eighth later leaping up, answered by a fall and wide leaps over A-flat, then a chromatic climb to B
  // natural over G; rests where the ear does not expect them; bent into the held notes.
  bridge: ". . 11 13 14 _ _ . | . 11 13 14 _ . 18 _ | 17 _ 15:13 10 _ . . 13 | 15 _ _ _ 17 _ 15 13 | 12 _ . 12 14 _ 16 _ | 19 _ _ 16 _ _ 14 12 | 11 _ 12 _ 13# _ 14 15 | 18 _ _ 17 15 _ 13# _",
  // A punk bass: driving eighths on the root, the fifth leaning in at the end of the bar.
  bass: { wave: "sq", vol: 0.16, pattern: "0.0.0.0.0.0.4.0." },
  // The chorus bass bouncing to the octave on the off-beats, driving it (2026-12-14: "it needs higher energy").
  bassB: "0.0o0.0o4.4o2.0o",
  layers: [
    // The keys, as the real theme opens: held chords in the verses, resting under the solos.
    { kind: "pad", wave: "saw", vol: 0.02, parts: ["intro", "A", "A2", "outro"] },
    // The chorus's synth stabs pushing against the beat.
    { kind: "stab", wave: "p25", vol: 0.03, oct: 1, pattern: "x.x.x.x.x.x...x.", parts: ["B"] },
    // A synth running under the chorus, its energy.
    { kind: "arp", wave: "p25", vol: 0.02, oct: 2, pattern: "0.2.1.4.0.2.3.4.", parts: ["B"] },
  ],
  // A punk beat: the kick pushing, the snare on two and four, the boom only on the one.
  kit: { kick: "x.....x.x.....x.", k808: "x...............", snare: "....x.......x...", hat: "x.xxx.x.x.xxx.x." },
  // The chorus driving harder: hats in sixteenths, the kick pushing, a snare pickup into the next bar.
  kitB: { kick: "x...x.x.x...xx..", k808: "x.......x.......", snare: "....x.......x.xx", clap: "....x.......x...", hat: "xoxoxoxoxoxoxoxo", metal: "..x...x...x...x." },
  hand: { snare: 4, clap: 5, hat: -3, vary: 0.12 },
  kitTune: 0.85,
  // Its drums a little down (2026-12-15, background music: the hits stood out, punch 11), the chorus's drive kept.
  drums: -2,
  // The hook shouted like a crowd, a horn section on the beat (Danger Days).
  calls: [
    { line: "16 16 _ 18 _ 16 _ 13 | 15 _ _ _ 13 _ 15 _", voice: "brass", parts: ["B"], bars: [0, 4], vol: 0.05, oct: 1 },
  ],
  // No place sounds (owner, 2026-12-12: "the new song is good, just take out the game sound effects").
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
/** How a form part turns from the last time it played: `alt` the part's second tune (`melodyB2` in a chorus,
 * `melody2` in a verse); `lift` a key
 * change in semitones, the whole band moving up (the owner's Suno songs step up a key for the finale, measured
 * 2026-12-12). */
/**
 * `down`: a part pulled back to its heart (owner, 2026-12-13, Danger Days: the music pulls back where the words get
 * honest, then comes back stronger): only a heartbeat kick, the wall, the bass and the lead; the band, the rest of the
 * drums, the place's sounds and the voice lines rest. `"bare"`: further still, the machine stalled (owner, 2026-12-13,
 * on Belmonti's Arcanum, after Wintergatan's Marble Machine, which stops 13 dB under its full run and starts from
 * almost nothing): no kick, no bass, no lead, only the layers and place sounds marked `down`, and the wall low.
 */
export type PartTurn = { alt?: boolean; lift?: number; down?: boolean | "bare" };
/** `bar`: the bar of the eight-bar line it plays (0-7); `n`: its place in its section, counting on past eight (a 16-bar
 * solo); `alt` and `lift` from its form part. */
export type ArrangedBar = { section: Section; bar: number; n: number; alt?: boolean; lift?: number; down?: boolean | "bare" };

const arranged = new Map<Song, ArrangedBar[]>();
export function arrangement(song: Song): ArrangedBar[] {
  const hit = arranged.get(song);
  if (hit) return hit;
  const barSec = ((song.steps ?? 16) * 60) / song.bpm / 4;
  const target = Math.round(160 / barSec);
  const cycle: [Section, number][] = [["A", 8], ["B", 8], ["A2", 8], ["break", 4], ["A", 8], ["A2", 8], ["B", 8], ["A2", 8]];
  const out: ArrangedBar[] = [];
  const add = (section: Section, n: number, turn?: PartTurn) => {
    for (let b = 0; b < n; b++) out.push({ section, bar: b % 8, n: b, ...turn });
  };
  add("intro", song.hot ? 2 : song.intro === "cold" ? 0 : 4);
  // A song that rises into its hook starts its cycle at the chorus.
  const from = song.rise ? 1 : 0;
  // A song with its own form plays it once, as written (owner, 2026-12-09: each song built as its own).
  if (song.form) {
    for (const [sec, n, turn] of song.form) add(sec, n, turn);
    // A key change at the end holds through the outro.
    add("outro", 4, { lift: song.form[song.form.length - 1]![2]?.lift });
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

/** A melody's note: start step in the line, length in steps, scale degree and accidental. */
export type Note = { step: number; len: number; deg: number; acc: number };
const parsed = new Map<string, Note[]>();
/** A melody line read once into notes (one token an eighth, `a:b` two sixteenths, `_` holds, `.` rests). */
export function parseLine(line: string): Note[] {
  const hit = parsed.get(line);
  if (hit) return hit;
  const notes: Note[] = [];
  let step = 0;
  for (const tok of line.split(/\s+/).filter((t) => t && t !== "|")) {
    const parts = tok.split(":");
    const each = 2 / parts.length;
    for (const p of parts) {
      if (p === "_") {
        const last = notes[notes.length - 1];
        if (last) last.len += each;
      } else if (p !== ".") {
        const m = /^(-?\d+)([#b]?)$/.exec(p);
        if (m) notes.push({ step, len: each, deg: Number(m[1]), acc: m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0 });
      }
      step += each;
    }
  }
  parsed.set(line, notes);
  return notes;
}

/** The chord of a bar: scale degrees of its root, third, fifth, octave and tenth. */
export const chordTones = (c: number) => [c, c + 2, c + 4, c + 7, c + 9];

/** A scale degree as a MIDI note in a song's key, with a key change (`lift`) and an octave. */
export function degreeToMidi(song: Song, deg: number, acc: number, octave: number, lift = 0): number {
  const n = song.scale.length;
  const d = ((deg % n) + n) % n;
  return song.root + lift + 12 * (octave + Math.floor(deg / n)) + song.scale[d]! + acc;
}

/**
 * What one bar of a song plays: its section, chord, melody line and the notes of that line in the bar. Worked out
 * here once, for the sound (audio.ts) and the song scope (/scope) alike, so the two never disagree.
 */
export type BarPlan = {
  section: Section; bar: number; n: number; alt?: boolean; lift: number; down?: boolean | "bare";
  hotIntro: boolean; chorus: boolean; shift: number; amp: number;
  chords: number[]; chord: number; tones: number[];
  /** The melody line the lead reads in this bar, and the bar of it. */
  line: "melody" | "melody2" | "melodyB" | "melodyB2" | "bridge"; mbar: number;
};
export function barPlan(song: Song, i: number): BarPlan {
  const arr = arrangement(song);
  const { section, bar, n, alt, lift, down } = arr[((i % arr.length) + arr.length) % arr.length]!;
  const hotIntro = !!song.hot && section === "intro";
  // The chorus: the song's own, or else the theme a fourth up.
  const chorus = (section === "B" || hotIntro) && !!song.melodyB;
  const shift = section === "B" && !chorus ? 3 : 0;
  // The song's shape (owner, 2026-12-09, polish pass 6): the first verse a little back, the chorus above, the outro fading.
  const amp = section === "outro" ? [0.85, 0.62, 0.42, 0.24][bar]! : chorus ? 1.2 : section === "B" ? 0.9 : section === "A" ? 0.92 : 1;
  const chords = chorus && song.chordsB ? song.chordsB : song.chords;
  const chord = chords[(hotIntro ? bar + 6 : bar) % chords.length]! + shift;
  const bridge = section === "break" && !!song.bridge;
  const line = bridge ? "bridge" : alt ? (chorus ? (song.melodyB2 ? "melodyB2" : "melodyB") : song.melody2 ? "melody2" : "melody") : chorus ? "melodyB" : "melody";
  const bridgeBars = bridge ? Math.max(1, song.bridge!.split("|").length) : 1;
  // A solo longer than eight bars reads on through its section (ArrangedBar `n`).
  const mbar = bridge ? n % bridgeBars : section === "outro" ? bar + 4 : hotIntro ? bar + 6 : bar;
  return { section, bar, n, alt, lift: lift ?? 0, down, hotIntro, chorus, shift, amp, chords, chord, tones: chordTones(chord), line, mbar };
}

/** A song's length in seconds. */
export function songSeconds(song: Song): number {
  return (arrangement(song).length * (song.steps ?? 16) * 60) / song.bpm / 4;
}
