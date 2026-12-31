/**
 * The game's own music and sound effects (owner, 2026-12-05: "make our own"), made by a small chiptune synth in the
 * browser (Web Audio): square, triangle and noise voices like an 80s/90s console. Nothing is downloaded and there is no
 * outside licence to track: every note is written here.
 *
 * - Music: an upbeat tribal loop for each Sector (where the fighting is, as the backdrop follows it), on its region's
 *   groove, and a theme for the title screen; changing at the end of a bar.
 * - Effects: a Move, an Attack, a hit (bigger for more damage), a blocked hit, a KO, the dice, a heal, a Level-up, a
 *   Call, an Event, a Boss hit, a win and a loss, and a soft click.
 * - Volumes for each, kept on this device; nothing plays until the person has touched the page (browsers require it).
 */
import type { RegionId } from "@/data/regions";
import { attackStyle, pitchOf, type AttackKind, type BossSound, type DeathKind } from "./attackFx";
import { REGION_SONG, SONGS, TITLE_SONG, arrangement, barPlan, chordTones, degreeToMidi, parseLine, type Body, type CallVoice, type BandTone, type DrumKey, type GearVoice, type Section, type Song, type WallSound, type Wave } from "./songs";
import { FOLEY, voiceOf, type FoleyKey, type Kit } from "./voices";

type Settings = { music: number; sfx: number };
const KEY = "nn-audio";
let settings: Settings = { music: 0.35, sfx: 0.6 };
try {
  const v = typeof localStorage === "undefined" ? null : JSON.parse(localStorage.getItem(KEY) ?? "null");
  if (v && typeof v.music === "number" && typeof v.sfx === "number") settings = v;
} catch {
  /* defaults */
}
const listeners = new Set<(s: Settings) => void>();

export function audioSettings(): Settings {
  return settings;
}
export function onAudioSettings(fn: (s: Settings) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export function setAudio(next: Partial<Settings>) {
  settings = { ...settings, ...next };
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* this visit only */
  }
  if (musicGain && ctx) musicGain.gain.setTargetAtTime(settings.music * MUSIC_UNDER, ctx.currentTime, 0.1);
  if (sfxGain && ctx) sfxGain.gain.setTargetAtTime(settings.sfx, ctx.currentTime, 0.05);
  if (themeGain && ctx) themeGain.gain.setTargetAtTime(settings.music * THEME_LEVEL, ctx.currentTime, 0.1);
  for (const fn of listeners) fn(settings);
}

let ctx: AudioContext | null = null;
let musicGain: GainNode | null = null;
let musicFade: GainNode | null = null;
/**
 * One sound for the whole soundtrack (owner, 2026-12-07: "with all the sample songs I've given you, lets update all the
 * songs so they feel more cohesive with each other production wise"). What every reference shares, applied to every
 * song: the melodic parts pump under the kick (`pumpBus`, ducked on each kick; the drums go to `beatBus`, not ducked);
 * one room for all of them; one tone (a little more low end, a softer top); a limiter at the end; and each song
 * trimmed to the same loudness (`songTrim`, from `Song.gain`).
 */
let pumpBus: GainNode | null = null;
let beatBus: GainNode | null = null;
let songTrim: GainNode | null = null;
let musicOut: AudioNode | null = null;
/**
 * The resonant bodies (owner, 2026-12-12, after the shapes-from-sound study; songs.ts `Body`): each rings the song's
 * key at these partials (ratios of the key's root, `oct` octaves up), as sharply as `q` (higher rings longer and purer),
 * as loud as `level`. Wood a warm box on the harmonics; glass high and pure; bell the hum, prime, minor-third tierce,
 * fifth and octave of a bell; stone low and dull; metal a struck bar's inharmonic partials; water soft and wide; air
 * open fifths, faint. One table, worked out once.
 */
const BODIES: Record<Body, { partials: number[]; oct: number; q: number; level: number }> = {
  wood: { partials: [1, 2, 3, 4], oct: 1, q: 22, level: 1.6 },
  glass: { partials: [4, 6, 8, 12], oct: 1, q: 90, level: 2.4 },
  bell: { partials: [1, 2, 2.4, 3, 4], oct: 2, q: 120, level: 2.6 },
  stone: { partials: [1, 1.5, 2], oct: 0, q: 14, level: 1.3 },
  metal: { partials: [1, 2.76, 5.4], oct: 2, q: 70, level: 2 },
  water: { partials: [1, 2, 3], oct: 1, q: 9, level: 1.1 },
  air: { partials: [1, 1.5, 3], oct: 1, q: 7, level: 0.8 },
};
const BODY_VOICES = 5;
let bodyFilters: [BiquadFilterNode, GainNode][] = [];
let bodyTuned = "";
/** Tunes the body bank to a song's body and key (with its key change, songs.ts PartTurn `lift`). */
function tuneBody(song: Song, lift: number, at: number) {
  const key = `${song.name}|${lift}`;
  if (key === bodyTuned || !bodyFilters.length) return;
  bodyTuned = key;
  const B = song.body ? BODIES[song.body] : null;
  const root = midi(song.root + lift) * Math.pow(2, B?.oct ?? 0);
  bodyFilters.forEach(([f, g], i) => {
    const r = B?.partials[i];
    g.gain.setTargetAtTime(B && r ? B.level : 0, at, 0.05);
    if (B && r) {
      f.frequency.setValueAtTime(Math.min(16000, root * r), at);
      f.Q.setValueAtTime(B.q, at);
    }
  });
}
/** How deep the current song ducks under its kick (0: not at all). */
let pumpDepth = 0;
/** The playing song's hand (songs.ts `Song.hand`) and its seeded variation, set back at the song's first step. */
let handNow: Song["hand"] | undefined;
let handSeed = 1;
const handRand = () => ((handSeed = (handSeed * 16807) % 2147483647) / 2147483647) * 2 - 1;
/** The song's top shelf (songs.ts `Song.air`). */
let airShelf: BiquadFilterNode | null = null;
/**
 * Each part's level (owner, 2026-12-14: "when I say even out the loudness I don't mean make it all the same level, I
 * mean bring the loudest parts down to better match the rest of the song, a lot of the time there will be one part
 * that is a lot louder than the others, it stands out too much"): a part that stands out is cut by the song's measured
 * trim (songs.ts `levels`, cuts only); the quiet parts keep their quiet. Set at each bar.
 */
let partLevel: GainNode | null = null;
/** The last node before the speakers: a recording taps the whole mix here. */
let finalOut: AudioNode | null = null;
/** The playing song's drum tuning (songs.ts `kitTune`). */
let drumTune = 1;
/** The song's drums trimmed (songs.ts `drums`, in dB), as a gain. */
let drumLevel = 1;
let recordTap: MediaStreamAudioDestinationNode | null = null;

/**
 * The game's whole sound (music and effects) as a stream, for recording a replay as a video (owner, 2026-12-07: "save
 * replays as videos that can be uploaded to YouTube"). Taken from the mix itself, not the computer's speakers, so
 * nothing else on the computer is heard in it.
 */
export function soundStream(): MediaStream | null {
  unlockAudio();
  if (!ctx || !finalOut) return null;
  if (!recordTap) {
    recordTap = ctx.createMediaStreamDestination();
    finalOut.connect(recordTap);
  }
  return recordTap.stream;
}
let leadBus: GainNode | null = null;
/** The rock band's guitar: distorted, through a speaker cabinet (owner, 2026-12-06, videos of NomNom's own music). */
let guitarBus: GainNode | null = null;
/**
 * The chords and arpeggios (songs.ts layers), spread left and right; and each drum's place in the stereo field
 * (owner, 2026-12-11: make our songs better from the CC0 references; every reference measured 0.3 to 0.6 side to mid,
 * ours 0.02 to 0.24: everything sat in the middle). The melody, kick, snare and bass stay in the middle.
 */
let keysBus: GainNode | null = null;
/** The solo guitar's own amp (guitarNote): harder drive, the honk scooped out, a lead's bite, a speaker's soft top. */
let soloBus: GainNode | null = null;
let drumPan: Partial<Record<DrumKey, StereoPannerNode>> = {};
/** Where each drum sits: hats and cowbell right, shaker and block left, the toms spread low to high. */
const DRUM_PLACE: Partial<Record<DrumKey, number>> = { hat: 0.3, shaker: -0.35, block: -0.25, cowbell: 0.25, metal: 0.35, high: -0.3, mid: 0.1, low: 0.3, clap: -0.08 };
let echoL: DelayNode | null = null;
let echoR: DelayNode | null = null;
/** The echo's time: three sixteenths of the song playing, each side. */
/** The echo's delay, from `at` (a song's start, which is queued ahead of time). */
function setEcho(sec: number, at?: number) {
  if (!ctx || !echoL || !echoR) return;
  const t = Math.max(at ?? ctx.currentTime, ctx.currentTime);
  echoL.delayTime.setTargetAtTime(sec, t, 0.05);
  echoR.delayTime.setTargetAtTime(sec, t, 0.05);
}
let sfxGain: GainNode | null = null;
/** Where every effect is played: through the effects' mix (saturation, punch, room) into `sfxGain`. */
let sfxBus: GainNode | null = null;
/**
 * The polish on each effect as it plays (owner, 2026-12-06: "the sound effects need to be polished"): `sfxLevel`
 * scales it to its place in the mix (everyday actions level with each other, big moments above them, measured), and
 * `sfxPitch` shifts it a few percent each time, so a sound heard again and again (a hit, the dice) never repeats exactly.
 */
/**
 * The music under the game (owner, 2026-12-13, with Risk of Rain 2's soundtrack to learn from: "A lot of our songs are
 * good, but they are too in your face and loud, they need to be background music while the game is happening, not the
 * main focus"): the music setting's level times this. Was 0.6.
 */
const MUSIC_UNDER = 0.45;
let sfxLevel = 1;
let sfxPitch = 1;
const LEVEL: Partial<Record<string, number>> = { roll: 3.2, attack: 1.8, click: 1.8, call: 0.72, boss: 0.85, slayer: 0.85, ko: 0.95 };
function polish(kind: string, run: () => void) {
  sfxLevel = LEVEL[kind] ?? 1;
  sfxPitch = 0.965 + Math.random() * 0.07;
  try {
    run();
  } finally {
    sfxLevel = 1;
    sfxPitch = 1;
  }
}
let noiseBuf: AudioBuffer | null = null;

/** A soft-clipping curve: `drive` 1 is gentle, 4 is a growl's grit. */
function driveCurve(drive: number): Float32Array<ArrayBuffer> {
  const n = 1024;
  const c = new Float32Array(new ArrayBuffer(n * 4));
  for (let k = 0; k < n; k++) {
    const x = (k / (n - 1)) * 2 - 1;
    c[k] = Math.tanh(drive * x) / Math.tanh(drive);
  }
  return c;
}
const curves = new Map<number, Float32Array<ArrayBuffer>>();
const curveOf = (d: number) => curves.get(d) ?? (curves.set(d, driveCurve(d)), curves.get(d)!);

/** A small room: stereo noise falling away over `sec`, darker as it fades. */
function roomImpulse(c: AudioContext, sec: number): AudioBuffer {
  const len = Math.floor(c.sampleRate * sec);
  const b = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    let lp = 0;
    for (let k = 0; k < len; k++) {
      const f = k / len;
      const a = 0.15 + 0.8 * f;
      lp = lp * a + (Math.random() * 2 - 1) * (1 - a);
      d[k] = lp * Math.pow(1 - f, 2.6) * (k < 40 ? k / 40 : 1);
    }
  }
  return b;
}

/** Start the sound on the first touch of the page. */
export function unlockAudio() {
  if (typeof window === "undefined") return;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    // A larger output buffer, made for steady playback: the music and effects keep playing smoothly while the computer
    // is busy with other work (owner, 2026-12-07: "the game and music start to stutter if there are other tasks happening
    // on my computer"), at the cost of a few hundredths of a second more delay on an effect.
    try {
      ctx = new AC({ latencyHint: "playback" });
    } catch {
      ctx = new AC();
    }
    buildMix();
  }
  if (ctx.state === "suspended") void ctx.resume();
  if (wanted && !timer) startScheduler();
}

/** The whole mix, built once on the sound context (the live one, or a video's offline one): buses, room, tone, limiter. */
function buildMix() {
  if (!ctx) return;
  const master = ctx.createGain();
  master.gain.value = 0.8;
  // A light low-pass over everything (owner, 2026-12-05: the music was "a little bland and flat": brighter now, like
  // the keygen and cracktro music of old trackers).
  const tone = ctx.createBiquadFilter();
  tone.type = "lowpass";
  tone.frequency.value = 12000;
  master.connect(tone).connect(ctx.destination);
  finalOut = tone;
  // The music glued by a compressor, gently (2026-12-13, background music; owner: "too in your face and loud"): it was
  // -20 dB at 4:1 grabbing in 4 ms, which packed every song into a dense, always-loud block and pulled back any level
  // taken off it; the Risk of Rain references breathe, their hits standing 4-7 dB over the bed, ours 3-4.
  const glue = ctx.createDynamicsCompressor();
  glue.threshold.value = -14;
  glue.knee.value = 10;
  glue.ratio.value = 2;
  glue.attack.value = 0.025;
  glue.release.value = 0.3;
  glue.connect(master);
  musicGain = ctx.createGain();
  musicGain.gain.value = settings.music * MUSIC_UNDER;
  // The fade that lets the music stop at once, though a second of it is already queued.
  musicFade = ctx.createGain();
  // The soundtrack's one tone: a little more weight under 90 Hz, the top above 9 kHz eased off (every reference sits
  // bass-heavy with a tamed top); then the glue, then a limiter so every song peaks the same.
  const lows = ctx.createBiquadFilter();
  lows.type = "lowshelf";
  lows.frequency.value = 90;
  // Eased from 2.5 dB (2026-12-12): the references' weight is in their bass line, ours was piling onto the drums.
  lows.gain.value = 1.5;
  const tops = ctx.createBiquadFilter();
  tops.type = "highshelf";
  tops.frequency.value = 9000;
  tops.gain.value = -0.5;
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -4;
  limit.knee.value = 0;
  limit.ratio.value = 20;
  limit.attack.value = 0.002;
  limit.release.value = 0.12;
  glue.disconnect();
  glue.connect(limit).connect(master);
  musicGain.connect(musicFade).connect(lows).connect(tops).connect(glue);
  // The finished music, for the song scope's live trace (musicTap).
  musicOut = tops;
  // Each song's loudness trim; then the drums (straight) and everything else (pumping under the kick).
  songTrim = ctx.createGain();
  // The song's top (songs.ts `Song.air`), set as each song starts.
  airShelf = ctx.createBiquadFilter();
  airShelf.type = "highshelf";
  airShelf.frequency.value = 3000;
  airShelf.gain.value = 0;
  partLevel = ctx.createGain();
  // The leveler: a slow compressor (it acts over most of a second), so a chorus running hot comes down toward the rest
  // of the song without the beat's punch being touched (the meter read choruses 8-15 LU over their verses).
  const leveler = ctx.createDynamicsCompressor();
  leveler.threshold.value = -28;
  leveler.knee.value = 12;
  leveler.ratio.value = 1.8;
  leveler.attack.value = 0.8;
  leveler.release.value = 1;
  const levelUp = ctx.createGain();
  levelUp.gain.value = 0.85;
  songTrim.connect(partLevel).connect(leveler).connect(levelUp).connect(airShelf).connect(musicGain);
  // The drums 3 dB down (2026-12-12, the breakdown of the owner's references: our drums took 46-67% of the loudness,
  // the band references 16-44%; owner: "give the rest of the songs two passes updated with the music I gave you").
  // And 1.6 dB more (2026-12-13, background music: the owner's Risk of Rain references place 1-2 hits a second in
  // front of the listener, ours about 3).
  beatBus = ctx.createGain();
  beatBus.gain.value = 0.6;
  beatBus.connect(songTrim);
  pumpBus = ctx.createGain();
  pumpBus.connect(songTrim);
  // One room for every song, the band and the drums in it too (owner, 2026-12-13: "make the changes"): every part in
  // the same space blends into one shape instead of each drawing its own; its lows cut so it never muddies the bass.
  // Was a 1.5 s plate under the melodic parts alone.
  const plate = ctx.createConvolver();
  plate.buffer = roomImpulse(ctx, 2.4);
  const plateIn = ctx.createGain();
  // More of the room (2026-12-13, background music): everything a step further back.
  plateIn.gain.value = 0.3;
  const plateHp = ctx.createBiquadFilter();
  plateHp.type = "highpass";
  plateHp.frequency.value = 220;
  pumpBus.connect(plateIn).connect(plateHp).connect(plate).connect(songTrim);
  const drumRoom = ctx.createGain();
  drumRoom.gain.value = 0.07;
  beatBus.connect(drumRoom).connect(plateHp);
  // The chorus: the melodic parts doubled a few milliseconds late, the delay drifting slowly and differently left and
  // right, so every note sounds as two or three slightly detuned copies spread wide (the references' saws and guitars
  // are doubled and detuned; ours were single, centred and drew thin, hard lines). One pair of delays for the whole
  // music, not a copy per note.
  // Its lows cut (2026-12-13): a doubled, detuned bass beats against itself and turns to mud (the scope read Are You
  // Ready?'s verses at roughness 89 with the bass in the chorus); the bass stays single and centred.
  const chorusHp = ctx.createBiquadFilter();
  chorusHp.type = "highpass";
  chorusHp.frequency.value = 280;
  pumpBus.connect(chorusHp);
  for (const [side, rate, base] of [[-1, 0.31, 0.011], [1, 0.43, 0.014]] as const) {
    const d = ctx.createDelay(0.05);
    d.delayTime.value = base;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = rate;
    const depth = ctx.createGain();
    depth.gain.value = 0.0025;
    lfo.connect(depth).connect(d.delayTime);
    lfo.start();
    const g = ctx.createGain();
    g.gain.value = 0.38;
    const pan = ctx.createStereoPanner();
    pan.pan.value = side * 0.85;
    chorusHp.connect(d).connect(g).connect(pan).connect(songTrim);
  }
  // The place's resonant body (songs.ts `Body`): the melodic parts ring a bank of tuned filters, retuned per song.
  bodyFilters = [];
  bodyTuned = "";
  for (let i = 0; i < BODY_VOICES; i++) {
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    const g = ctx.createGain();
    g.gain.value = 0;
    pumpBus.connect(f).connect(g).connect(songTrim);
    bodyFilters.push([f, g]);
  }
  // The lead bus: the melody and the arpeggios, straight into the mix and through a stereo ping-pong echo.
  leadBus = ctx.createGain();
  // The tune 2.3 dB up and brighter (2026-12-12, the breakdown: the references' tune instruments take 38-54% of the
  // loudness, half of it at 1-4 kHz; ours 7-32%).
  // Back to level (2026-12-13; owner: "they are too in your face and loud, they need to be background music while the
  // game is happening, not the main focus"; the Risk of Rain references keep the tune inside the music, not on top).
  leadBus.gain.value = 1.0;
  // The melody's presence: a lift around 2.8 kHz so it reads over the band (the references hold 8 to 10% of their
  // energy between 1 and 4 kHz, ours 2%).
  const presence = ctx.createBiquadFilter();
  presence.type = "peaking";
  presence.frequency.value = 2800;
  presence.Q.value = 0.9;
  // Eased from 4.5 to 1.5 dB with the lead (2026-12-13, background music).
  presence.gain.value = 1.5;
  leadBus.connect(presence).connect(pumpBus);
  const send = ctx.createGain();
  send.gain.value = 0.42;
  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 350;
  echoL = ctx.createDelay(2);
  echoR = ctx.createDelay(2);
  const fbL = ctx.createGain();
  const fbR = ctx.createGain();
  fbL.gain.value = 0.42;
  fbR.gain.value = 0.42;
  const damp = ctx.createBiquadFilter();
  damp.type = "lowpass";
  damp.frequency.value = 4500;
  const panL = ctx.createStereoPanner();
  const panR = ctx.createStereoPanner();
  panL.pan.value = -0.75;
  panR.pan.value = 0.75;
  leadBus.connect(send).connect(hp).connect(echoL);
  echoL.connect(panL).connect(pumpBus);
  echoL.connect(fbL).connect(damp).connect(echoR);
  echoR.connect(panR).connect(pumpBus);
  echoR.connect(fbR).connect(echoL);
  setEcho(0.3);
  // The chords and arpeggios: a little left, and a copy 13 ms later a little right (a double), and into the echo.
  keysBus = ctx.createGain();
  keysBus.gain.value = 1.12;
  const keysL = ctx.createStereoPanner();
  keysL.pan.value = -0.45;
  const keysLate = ctx.createDelay(0.05);
  keysLate.delayTime.value = 0.013;
  const keysR = ctx.createStereoPanner();
  keysR.pan.value = 0.45;
  const keysHalf = ctx.createGain();
  keysHalf.gain.value = 0.72;
  keysBus.connect(keysHalf);
  keysHalf.connect(keysL).connect(pumpBus);
  keysHalf.connect(keysLate).connect(keysR).connect(pumpBus);
  keysBus.connect(send);
  // Each drum in its place.
  drumPan = {};
  for (const [k, v] of Object.entries(DRUM_PLACE)) {
    const pn = ctx.createStereoPanner();
    pn.pan.value = v!;
    pn.connect(beatBus);
    drumPan[k as DrumKey] = pn;
  }
  // The guitar: heavy drive, the low mud cut, a cabinet's top roll-off and a little mid bite, a short slap of room.
  guitarBus = ctx.createGain();
  const drive = ctx.createWaveShaper();
  drive.curve = driveCurve(9);
  drive.oversample = "4x";
  const gHp = ctx.createBiquadFilter();
  gHp.type = "highpass";
  gHp.frequency.value = 95;
  const cab = ctx.createBiquadFilter();
  cab.type = "lowpass";
  cab.frequency.value = 3600;
  cab.Q.value = 0.9;
  const bite = ctx.createBiquadFilter();
  bite.type = "peaking";
  bite.frequency.value = 1400;
  bite.gain.value = 4;
  bite.Q.value = 1.2;
  const gOut = ctx.createGain();
  gOut.gain.value = 0.32;
  guitarBus.connect(drive).connect(gHp).connect(cab).connect(bite).connect(gOut);
  // Double-tracked, as a rock record is: one take left, one 17 ms later right.
  const gL = ctx.createStereoPanner();
  gL.pan.value = -0.7;
  const gLate = ctx.createDelay(0.05);
  gLate.delayTime.value = 0.017;
  const gR = ctx.createStereoPanner();
  gR.pan.value = 0.7;
  gOut.connect(gL).connect(pumpBus);
  gOut.connect(gLate).connect(gR).connect(pumpBus);
  // The solo guitar (owner, 2026-12-12: the solo "sounds more like a brass horn"): its own amp. The rhythm guitar's
  // chain (a peak at 1.4 kHz, closed at 3.6 kHz) made a held saw honk like brass; a lead tone scoops the mids, bites
  // near 2.7 kHz and rolls off like a speaker near 6 kHz, after a harder drive. Into the echo too.
  soloBus = ctx.createGain();
  const sHp = ctx.createBiquadFilter();
  sHp.type = "highpass";
  sHp.frequency.value = 240;
  const sDrive = ctx.createWaveShaper();
  sDrive.curve = driveCurve(9);
  sDrive.oversample = "4x";
  const sScoop = ctx.createBiquadFilter();
  sScoop.type = "peaking";
  sScoop.frequency.value = 900;
  sScoop.Q.value = 0.8;
  sScoop.gain.value = -4;
  const sBite = ctx.createBiquadFilter();
  sBite.type = "peaking";
  // The bite eased out (owner, 2026-12-14: the solos "piecing loud"; the chorus on this guitar read 19-22% of its
  // sound at 1-4 kHz, the rest of the song 1-6%): a warmer amp, its speaker rolling off near 3.6 kHz.
  sBite.frequency.value = 2000;
  sBite.Q.value = 1;
  sBite.gain.value = 0;
  const sCab = ctx.createBiquadFilter();
  sCab.type = "lowpass";
  sCab.frequency.value = 3600;
  sCab.Q.value = 0.7;
  const sOut = ctx.createGain();
  // 4 dB down (owner, 2026-12-14: "the solos are also too loud compared to the rest of the song"); was 0.28.
  sOut.gain.value = 0.15;
  const sPan = ctx.createStereoPanner();
  sPan.pan.value = 0.12;
  // Dry, as a rock solo is (owner, 2026-12-14: the solos "more of an ethereal synth vibe than getting ready to go on a
  // hunt"): straight into the song, past the long echo, the chorus doubling and the big room it used to ring in; only a
  // short slap back off the garage wall.
  soloBus.connect(sHp).connect(sDrive).connect(sScoop).connect(sBite).connect(sCab).connect(sOut).connect(sPan).connect(songTrim);
  const slap = ctx.createDelay(0.2);
  slap.delayTime.value = 0.095;
  const slapLevel = ctx.createGain();
  slapLevel.gain.value = 0.22;
  sOut.connect(slap).connect(slapLevel).connect(sPan);
  sfxGain = ctx.createGain();
  sfxGain.gain.value = settings.sfx;
  // The effects' own mix (owner, 2026-12-06: "they sound like farts"; asked for "modern retro, punchy"): rumble below
  // 45 Hz cut, a touch of tape saturation, a fast compressor for punch, and a short room so they sit in a space.
  const sfxIn = ctx.createGain();
  sfxBus = sfxIn;
  const cut = ctx.createBiquadFilter();
  cut.type = "highpass";
  cut.frequency.value = 45;
  const sat = ctx.createWaveShaper();
  sat.curve = driveCurve(1.8);
  sat.oversample = "2x";
  const punch = ctx.createDynamicsCompressor();
  punch.threshold.value = -16;
  punch.knee.value = 6;
  punch.ratio.value = 5;
  punch.attack.value = 0.002;
  punch.release.value = 0.12;
  const room = ctx.createConvolver();
  room.buffer = roomImpulse(ctx, 0.9);
  const wet = ctx.createGain();
  wet.gain.value = 0.22;
  sfxIn.connect(cut).connect(sat).connect(punch);
  punch.connect(sfxGain);
  punch.connect(room).connect(wet).connect(sfxGain);
  sfxGain.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let k = 0; k < d.length; k++) d[k] = Math.random() * 2 - 1;
}

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

/** One note: a wave from `at` for `dur` seconds, with a short attack and a decay, optionally sliding in pitch. */
function voice(out: AudioNode, at: number, freq: number, dur: number, wave: OscillatorType, vol: number, slideTo?: number) {
  if (!ctx) return;
  if (out === sfxBus && (sfxLevel !== 1 || sfxPitch !== 1)) {
    const [l, p] = [sfxLevel, sfxPitch];
    sfxLevel = 1;
    sfxPitch = 1;
    try {
      voice(out, at, freq * p, dur, wave, vol * l, slideTo ? slideTo * p : slideTo);
    } finally {
      sfxLevel = l;
      sfxPitch = p;
    }
    return;
  }
  // In the effects, a buzzy wave (square, sawtooth) sliding down into the bass is what sounded like a fart (owner,
  // 2026-12-06). There it becomes a punch: a short bright click of the wave, then a clean sine body for the low end.
  if (out === sfxBus && (wave === "square" || wave === "sawtooth") && Math.min(freq, slideTo ?? freq) < 220) {
    const click = Math.min(0.03, dur * 0.4);
    voice(out, at, Math.max(freq, 600), click, wave, vol * 0.45, Math.max(slideTo ?? freq, 300));
    voice(out, at, freq, dur, "sine", Math.min(0.9, vol * 1.6), slideTo);
    return;
  }
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = wave;
  o.frequency.setValueAtTime(freq, at);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(out);
  started(o).start(at);
  o.stop(at + dur + 0.02);
}

/** A burst of noise through a filter: hits, dice, wind and rain. */
function hiss(out: AudioNode, at: number, dur: number, vol: number, freq = 2000, type: BiquadFilterType = "bandpass", q = 0.8) {
  if (!ctx || !noiseBuf) return;
  if (out === sfxBus) {
    vol *= sfxLevel;
    freq *= sfxPitch;
  }
  const n = ctx.createBufferSource();
  n.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  n.connect(f).connect(g).connect(out);
  started(n).start(at, Math.random() * 0.5);
  n.stop(at + dur + 0.02);
}

/**
 * A note of the solo guitar (soloBus): two voices of the song's lead wave a few cents apart, a pick's click, a fast decay from the attack to the
 * sustain as a plucked string does, a bend up from `bendFrom` on a held note, and a vibrato that starts once the note
 * has settled. No glide between notes: a fast run is hammered on, each note at its own pitch at once.
 */
function guitarNote(at: number, freq: number, dur: number, vol: number, bendFrom: number | undefined, vib: number, wave: Wave) {
  if (!ctx || !soloBus) return;
  const bendEnd = at + 0.09;
  for (const det of [-7, 6]) {
    const o = ctx.createOscillator();
    // The song's own wave, never a saw (owner, 2026-12-16: "don't use any saw for leads or solo or rhythm").
    setWave(o, wave === "saw" ? "sq" : wave, true);
    o.detune.value = det;
    if (bendFrom) {
      o.frequency.setValueAtTime(bendFrom, at);
      o.frequency.exponentialRampToValueAtTime(freq, bendEnd);
    } else o.frequency.setValueAtTime(freq, at);
    if (dur > 0.3 && vib > 0) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 5.6;
      const depth = ctx.createGain();
      const from = at + (bendFrom ? 0.16 : 0.12);
      depth.gain.setValueAtTime(0, at);
      depth.gain.setValueAtTime(0, from);
      depth.gain.linearRampToValueAtTime(freq * (Math.pow(2, vib / 12) - 1), Math.min(at + dur, from + 0.25));
      lfo.connect(depth).connect(o.frequency);
      started(lfo).start(at);
      lfo.stop(at + dur + 0.06);
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.003);
    g.gain.exponentialRampToValueAtTime(vol * 0.55, at + Math.min(0.12, dur * 0.6));
    g.gain.setValueAtTime(vol * 0.55, Math.max(at + 0.12, at + dur - 0.03));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur + 0.04);
    o.connect(g).connect(soloBus);
    started(o).start(at);
    o.stop(at + dur + 0.06);
  }
  // The pick.
  hiss(soloBus, at, 0.012, vol * 0.7, 3200, "highpass");
}

/**
 * A horn section's shout (songs.ts CallVoice `brass`): three saws a few cents apart and one an octave under, scooped up
 * into the note, a filter that blares open on the attack and settles, a vibrato once a held note has settled.
 */
function brassNote(out: AudioNode, at: number, freq: number, dur: number, vol: number) {
  if (!ctx) return;
  const f = ctx.createBiquadFilter();
  f.type = "lowpass";
  f.Q.value = 1.4;
  f.frequency.setValueAtTime(500, at);
  f.frequency.exponentialRampToValueAtTime(4200, at + 0.05);
  f.frequency.exponentialRampToValueAtTime(2200, at + Math.min(dur, 0.3));
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.025);
  g.gain.setValueAtTime(vol * 0.8, Math.max(at + 0.03, at + dur - 0.05));
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur + 0.09);
  f.connect(g).connect(out);
  for (const [det, mul, lvl] of [[-9, 1, 1], [8, 1, 1], [0, 0.5, 0.6]] as const) {
    const o = ctx.createOscillator();
    o.type = "sawtooth";
    o.detune.value = det;
    o.frequency.setValueAtTime(freq * mul * Math.pow(2, -1 / 12), at);
    o.frequency.exponentialRampToValueAtTime(freq * mul, at + 0.045);
    if (dur > 0.35) {
      const lfo = ctx.createOscillator(), depth = ctx.createGain();
      lfo.frequency.value = 5.2;
      depth.gain.setValueAtTime(0, at);
      depth.gain.linearRampToValueAtTime(freq * mul * 0.009, at + Math.min(dur, 0.45));
      lfo.connect(depth).connect(o.frequency);
      started(lfo).start(at);
      lfo.stop(at + dur + 0.1);
    }
    const lv = ctx.createGain();
    lv.gain.value = lvl / 2.6;
    o.connect(lv).connect(f);
    started(o).start(at);
    o.stop(at + dur + 0.1);
  }
}

/**
 * A squeezebox (songs.ts CallVoice `squeeze`): two reedy pulse voices beating a few cents apart and a fifth above, with
 * the bellows' tremolo, its reeds speaking quickly and breathing out at the end.
 */
function squeezeNote(out: AudioNode, at: number, freq: number, dur: number, vol: number) {
  if (!ctx) return;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.04);
  g.gain.setValueAtTime(vol * 0.9, Math.max(at + 0.05, at + dur - 0.06));
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur + 0.12);
  // The bellows: a slow tremolo.
  const trem = ctx.createOscillator(), tdepth = ctx.createGain(), tgain = ctx.createGain();
  trem.frequency.value = 6.2;
  tdepth.gain.value = 0.22;
  tgain.gain.value = 0.78;
  trem.connect(tdepth).connect(tgain.gain);
  started(trem).start(at);
  trem.stop(at + dur + 0.14);
  const tone2 = ctx.createBiquadFilter();
  tone2.type = "peaking";
  tone2.frequency.value = 1800;
  tone2.gain.value = 4;
  tgain.connect(tone2).connect(g).connect(out);
  const reed = pulse(0.3);
  for (const [det, mul, lvl] of [[-6, 1, 1], [7, 1, 1], [0, 1.5, 0.45]] as const) {
    const o = ctx.createOscillator();
    if (reed) o.setPeriodicWave(reed);
    else o.type = "square";
    o.detune.value = det;
    o.frequency.setValueAtTime(freq * mul, at);
    const lv = ctx.createGain();
    lv.gain.value = lvl / 3;
    o.connect(lv).connect(tgain);
    started(o).start(at);
    o.stop(at + dur + 0.14);
  }
}

/**
 * A saxophone (songs.ts CallVoice `sax`): a reedy saw and its growl a few cents off, through the horn's body (a lift
 * near 1.2 kHz, the top rolled off), breath on the attack, a scoop up into the note, a slow vibrato once it settles.
 */
function saxNote(out: AudioNode, at: number, freq: number, dur: number, vol: number) {
  if (!ctx) return;
  const body = ctx.createBiquadFilter();
  body.type = "peaking";
  body.frequency.value = 1200;
  body.Q.value = 1.1;
  body.gain.value = 7;
  const top = ctx.createBiquadFilter();
  top.type = "lowpass";
  top.frequency.value = 3200;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.05);
  g.gain.setValueAtTime(vol * 0.85, Math.max(at + 0.06, at + dur - 0.05));
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur + 0.1);
  body.connect(top).connect(g).connect(out);
  for (const [det, lvl] of [[0, 1], [11, 0.35]] as const) {
    const o = ctx.createOscillator();
    o.type = "sawtooth";
    o.detune.value = det;
    o.frequency.setValueAtTime(freq * Math.pow(2, -1.5 / 12), at);
    o.frequency.exponentialRampToValueAtTime(freq, at + 0.07);
    if (dur > 0.3) {
      const lfo = ctx.createOscillator(), depth = ctx.createGain();
      lfo.frequency.value = 5.3;
      depth.gain.setValueAtTime(0, at);
      depth.gain.setValueAtTime(0, at + 0.15);
      depth.gain.linearRampToValueAtTime(freq * 0.012, at + Math.min(dur, 0.5));
      lfo.connect(depth).connect(o.frequency);
      started(lfo).start(at);
      lfo.stop(at + dur + 0.12);
    }
    const lv = ctx.createGain();
    lv.gain.value = lvl / 2.2;
    o.connect(lv).connect(body);
    started(o).start(at);
    o.stop(at + dur + 0.12);
  }
  hiss(out, at, 0.06, vol * 0.35, 2600, "bandpass");
}

/** A wooden flute (songs.ts CallVoice `flute`): a pure tone with a soft octave over it, breath through it, a gentle
 * vibrato and a soft attack, as a traveller's flute heard across a fire. */
function fluteNote(out: AudioNode, at: number, freq: number, dur: number, vol: number) {
  if (!ctx) return;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.07);
  g.gain.setValueAtTime(vol * 0.9, Math.max(at + 0.08, at + dur - 0.06));
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur + 0.15);
  g.connect(out);
  for (const [mul, type, lvl] of [[1, "sine", 1], [2, "triangle", 0.18]] as const) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq * mul, at);
    const lfo = ctx.createOscillator(), depth = ctx.createGain();
    lfo.frequency.value = 4.8;
    depth.gain.setValueAtTime(0, at);
    depth.gain.linearRampToValueAtTime(freq * mul * 0.006, at + Math.min(dur, 0.4));
    lfo.connect(depth).connect(o.frequency);
    started(lfo).start(at);
    lfo.stop(at + dur + 0.16);
    const lv = ctx.createGain();
    lv.gain.value = lvl / 1.4;
    o.connect(lv).connect(g);
    started(o).start(at);
    o.stop(at + dur + 0.16);
  }
  // The breath, tuned near the note.
  hiss(out, at, Math.min(dur, 0.4), vol * 0.18, Math.min(9000, freq * 2), "bandpass");
}

/** A theremin (songs.ts CallVoice `theremin`): a pure tone gliding up into each note from below, a wide, wobbling
 * vibrato, a slow swell, into the echo: an eerie, voice-like wail with no voice in it. */
function thereminNote(out: AudioNode, at: number, freq: number, dur: number, vol: number) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  o.type = "sine";
  o.frequency.setValueAtTime(freq * Math.pow(2, -3 / 12), at);
  o.frequency.exponentialRampToValueAtTime(freq, at + Math.min(0.14, dur * 0.5));
  const lfo = ctx.createOscillator(), depth = ctx.createGain();
  lfo.frequency.value = 6.4;
  depth.gain.setValueAtTime(freq * 0.004, at);
  depth.gain.linearRampToValueAtTime(freq * 0.022, at + Math.min(dur, 0.6));
  lfo.connect(depth).connect(o.frequency);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + Math.min(0.09, dur * 0.4));
  g.gain.setValueAtTime(vol * 0.85, Math.max(at + 0.1, at + dur - 0.05));
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur + 0.18);
  o.connect(g).connect(out);
  // A soft second voice an octave up gives it the theremin's glassy edge.
  const o2 = ctx.createOscillator(), g2 = ctx.createGain();
  o2.type = "triangle";
  o2.frequency.setValueAtTime(freq * 2 * Math.pow(2, -3 / 12), at);
  o2.frequency.exponentialRampToValueAtTime(freq * 2, at + Math.min(0.14, dur * 0.5));
  g2.gain.value = 0.12;
  depth.connect(o2.frequency);
  o2.connect(g2).connect(g);
  for (const x of [o, o2, lfo]) {
    started(x).start(at);
    x.stop(at + dur + 0.2);
  }
}

/** The instruments that sing voice lines (songs.ts `CallVoice`), one table. */
const CALL_VOICES: Record<CallVoice, (out: AudioNode, at: number, freq: number, dur: number, vol: number) => void> = {
  brass: brassNote,
  squeeze: squeezeNote,
  sax: saxNote,
  flute: fluteNote,
  theremin: thereminNote,
};

/** The melodic parts dip under a kick and swell back (the sidechain pump every reference has). */
function pumpAt(at: number) {
  if (!pumpBus || pumpDepth <= 0) return;
  const g = pumpBus.gain;
  g.setValueAtTime(1, at);
  g.linearRampToValueAtTime(1 - pumpDepth, at + 0.012);
  g.setTargetAtTime(1, at + 0.03, 0.075);
}

// ---- Drums (shared by the music and the effects) ----

type Drum = DrumKey;
/** One hit of the tribal kit: `hard` for an accent. */
function drum(out: AudioNode, kind: Drum, at: number, hard = true) {
  let v = hard ? 1 : 0.55;
  // The players' hand (songs.ts `Song.hand`): each drum's lean, each hit's strength a little different.
  if (out === beatBus) v *= drumLevel;
  if (out === beatBus && handNow) {
    at = Math.max(0, at + (handNow[kind] ?? 0) / 1000);
    if (handNow.vary) v *= 1 + handNow.vary * handRand();
  }
  // A song's drums are tuned to it (songs.ts `kitTune`), so no two songs' kits sound exactly alike.
  const p = out === beatBus ? drumTune : 1;
  if (out === beatBus && (kind === "kick" || kind === "k808")) pumpAt(at);
  const music = out === beatBus;
  if (out === beatBus) out = drumPan[kind] ?? out;
  switch (kind) {
    case "kick":
      voice(out, at, 190 * p, 0.18, "sine", 0.75 * v, 40 * p);
      // The beater's click: in the music a rounded wave, so it does not draw a corner (owner, 2026-12-13: "jagged
      // shapes"; the effects keep their square).
      voice(out, at, 1400 * p, 0.012, music ? "triangle" : "square", (music ? 0.14 : 0.1) * v, 300 * p);
      break;
    case "low":
      voice(out, at, 115 * p, 0.3, "sine", 0.42 * v, 62 * p);
      voice(out, at, 230 * p, 0.05, "triangle", 0.08 * v, 120 * p);
      break;
    case "mid":
      voice(out, at, 175 * p, 0.22, "sine", 0.36 * v, 105 * p);
      voice(out, at, 350 * p, 0.04, "triangle", 0.07 * v, 200 * p);
      break;
    case "high":
      // A conga: a high skin, quick.
      voice(out, at, 290 * p, 0.12, "sine", 0.3 * v, 215 * p);
      hiss(out, at, 0.02, 0.06 * v, 3000 * p, "bandpass", 1);
      break;
    case "shaker":
      hiss(out, at, 0.04, 0.07 * v, 8500 * p, "highpass");
      break;
    case "clap":
      hiss(out, at, 0.08, 0.2 * v, 1400 * p, "bandpass", 0.8);
      hiss(out, at + 0.013, 0.1, 0.16 * v, 1100 * p, "bandpass", 0.8);
      break;
    case "block":
      voice(out, at, 1250 * p, 0.035, "triangle", 0.18 * v, 1100 * p);
      break;
    case "snare":
      hiss(out, at, 0.12, 0.22 * v, 1800 * p, "bandpass", 0.7);
      voice(out, at, 190 * p, 0.07, "triangle", 0.18 * v, 120 * p);
      break;
    case "hat":
      hiss(out, at, 0.03, 0.08 * v, 9500 * p, "highpass");
      break;
    case "metal":
      voice(out, at, 1580 * p, 0.12, "square", 0.05 * v, 1500 * p);
      voice(out, at, 2370 * p, 0.09, "square", 0.04 * v, 2300 * p);
      hiss(out, at, 0.06, 0.08 * v, 5000 * p, "bandpass", 3);
      break;
    case "timp":
      voice(out, at, 98 * p, 0.6, "sine", 0.5 * v, 78 * p);
      hiss(out, at, 0.05, 0.08 * v, 400 * p, "lowpass");
      break;
    case "cowbell":
      // The 808 cowbell: two square tones a little out of tune with each other, through a band.
      voice(out, at, 540 * p, 0.12, "square", 0.05 * v);
      voice(out, at, 800 * p, 0.12, "square", 0.04 * v);
      break;
    case "k808":
      // A long 808 kick: a boom falling in pitch.
      voice(out, at, 120 * p, 0.5, "sine", 0.8 * v, 38 * p);
      break;
  }
}

// ---- Effects ----

export type Sfx = "move" | "attack" | "hit" | "block" | "ko" | "roll" | "heal" | "level" | "call" | "event" | "boss" | "win" | "lose" | "click";

const lastAt: Partial<Record<Sfx, number>> = {};

/**
 * Play an effect. `amount`: damage or heal size, for a bigger sound. Repeats within 60 ms are dropped. In NomNom's own
 * voice (owner, 2026-12-05: "sound effects should match the overall NomNom vibe"): an 80s arcade cabinet in a jungle,
 * skins and wood for the drums, a horn for a Call, a chomp for a KO, a munch for a heal.
 */
export function sfx(kind: Sfx, amount = 1) {
  polish(kind, () => sfxRaw(kind, amount));
}
function sfxRaw(kind: Sfx, amount = 1) {
  if (!ctx || !sfxGain || settings.sfx <= 0 || ctx.state !== "running") return;
  const now = ctx.currentTime;
  if ((lastAt[kind] ?? -1) > now - 0.06) return;
  lastAt[kind] = now;
  const o = sfxBus!;
  const t = now + 0.01;
  switch (kind) {
    case "click":
      drum(o, "block", t, false);
      break;
    case "move":
      // Two bongo steps and a shake.
      drum(o, "high", t);
      drum(o, "mid", t + 0.1, false);
      drum(o, "shaker", t + 0.05, false);
      break;
    case "attack":
      voice(o, t, 900, 0.16, "square", 0.12, 180);
      hiss(o, t, 0.12, 0.18, 3000, "highpass");
      break;
    case "hit": {
      const big = Math.min(1, 0.4 + amount / 8);
      drum(o, "kick", t);
      if (amount >= 3) drum(o, "low", t + 0.04);
      hiss(o, t, 0.18 + 0.03 * Math.min(amount, 6), 0.5 * big, 900, "lowpass");
      voice(o, t, 180, 0.14, "square", 0.16 * big, 60);
      break;
    }
    case "block":
      voice(o, t, midi(88), 0.05, "square", 0.12);
      voice(o, t + 0.05, midi(93), 0.3, "triangle", 0.16);
      drum(o, "block", t);
      break;
    case "ko":
      // NOM: two chomps, the arcade fall, a thud.
      voice(o, t, 320, 0.05, "square", 0.3, 90);
      voice(o, t + 0.11, 280, 0.07, "square", 0.32, 60);
      hiss(o, t + 0.11, 0.08, 0.3, 1200, "lowpass");
      [76, 72, 67, 60, 48].forEach((n, k) => voice(o, t + 0.22 + k * 0.06, midi(n), 0.09, "square", 0.12));
      drum(o, "low", t + 0.55);
      break;
    case "roll":
      // A gourd of dice: rattles and wooden clacks.
      for (let k = 0; k < 7; k++) hiss(o, t + k * 0.035 + Math.random() * 0.01, 0.03, 0.12, 6000 + Math.random() * 2000, "highpass");
      for (let k = 0; k < 3; k++) voice(o, t + 0.05 + k * 0.08, 700 + Math.random() * 500, 0.03, "triangle", 0.14, 500);
      break;
    case "heal":
      // A munch, then a sparkle up.
      hiss(o, t, 0.05, 0.25, 900, "lowpass");
      hiss(o, t + 0.08, 0.05, 0.22, 800, "lowpass");
      [67, 71, 74, 79, 83].forEach((n, k) => voice(o, t + 0.16 + k * 0.05, midi(n), 0.14, "triangle", 0.24));
      break;
    case "level":
      // A drum roll into a fanfare.
      for (let k = 0; k < 6; k++) drum(o, k < 3 ? "high" : "mid", t + k * 0.05, k % 2 === 0);
      [60, 64, 67, 72, 76, 79].forEach((n, k) => voice(o, t + 0.3 + k * 0.05, midi(n), 0.1, "square", 0.1));
      voice(o, t + 0.6, midi(84), 0.45, "square", 0.1);
      voice(o, t + 0.6, midi(48), 0.45, "triangle", 0.3);
      drum(o, "low", t + 0.6);
      break;
    case "call":
      // A war horn and a drum: someone joins the hunt.
      growl(o, t, 0.32, 196, 220, 0.22, 5, 1600);
      growl(o, t + 0.28, 0.4, 294, 294, 0.2, 5, 1800);
      drum(o, "low", t);
      drum(o, "mid", t + 0.28);
      break;
    case "event":
      for (let k = 0; k < 4; k++) drum(o, "mid", t + k * 0.06, k === 3);
      [67, 72, 76].forEach((n) => voice(o, t + 0.26, midi(n), 0.5, "square", 0.08));
      voice(o, t + 0.26, midi(48), 0.5, "triangle", 0.3);
      drum(o, "clap", t + 0.26);
      break;
    case "boss":
      drum(o, "kick", t);
      drum(o, "low", t + 0.02);
      growl(o, t, 0.45, 120, 55, 0.35, 8, 700);
      hiss(o, t, 0.35, 0.35, 300, "lowpass");
      break;
    case "win": {
      // A victory dance: toms under a fanfare.
      [0, 0.15, 0.3, 0.38, 0.45, 0.6, 0.75, 0.83, 0.9].forEach((d, k) => drum(o, k % 3 === 2 ? "mid" : "low", t + d, k % 3 === 0));
      [60, 64, 67, 72, 67, 72, 76, 79, 84].forEach((n, k) => voice(o, t + k * 0.11, midi(n), 0.16, "square", 0.12));
      [48, 52, 55, 60].forEach((n, k) => voice(o, t + k * 0.22, midi(n), 0.3, "triangle", 0.25));
      growl(o, t + 1.0, 0.8, 262, 262, 0.18, 5, 2000);
      break;
    }
    case "lose":
      [67, 66, 65, 64, 60, 55].forEach((n, k) => voice(o, t + k * 0.18, midi(n), 0.26, "square", 0.1));
      voice(o, t + 1.1, midi(43), 0.8, "triangle", 0.3);
      drum(o, "low", t + 1.1);
      drum(o, "low", t + 1.5, false);
      break;
  }
}

// ---- Music ----

/**
 * The music: a song for every Sector, written in `songs.ts` (owner, 2026-12-05: "a chiptune song that matches the vibe
 * of each sector and its art"), each 2:30 to 3:00, and the title theme. In a match the songs play one after
 * another from the playlist, shuffled or in the person's own order (owner, 2026-12-05: "songs play randomly during the
 * match; a playlist in the menu to toggle songs on and off or make a custom order"); the table's backdrop shows the
 * Sector of the song playing.
 */
export type Track = "title" | "match" | RegionId | `sector:${number}:${RegionId}`;

/** The playlist: every song in the person's order, the ones switched off, and whether to shuffle. Kept on this device. */
/** `title`: what the title screen plays, its own theme or the playlist (owner, 2026-12-06: "a playlist menu on the title screen"). */
export type Playlist = { order: number[]; off: number[]; shuffle: boolean; title: "theme" | "playlist" };
const PKEY = "nn-playlist";
const ALL_SONGS = Object.keys(SONGS).map(Number).sort((x, y) => x - y);
let list: Playlist = { order: ALL_SONGS, off: [], shuffle: true, title: "theme" };
try {
  const v = typeof localStorage === "undefined" ? null : JSON.parse(localStorage.getItem(PKEY) ?? "null");
  if (v && Array.isArray(v.order) && Array.isArray(v.off)) {
    const order = (v.order as number[]).filter((n) => SONGS[n]);
    list = { order: [...order, ...ALL_SONGS.filter((n) => !order.includes(n))], off: (v.off as number[]).filter((n) => SONGS[n]), shuffle: v.shuffle !== false, title: v.title === "playlist" ? "playlist" : "theme" };
  }
} catch {
  /* the whole set, shuffled */
}
const listListeners = new Set<(p: Playlist) => void>();
export function playlist(): Playlist {
  return list;
}
export function onPlaylist(fn: (p: Playlist) => void): () => void {
  listListeners.add(fn);
  return () => listListeners.delete(fn);
}
export function setPlaylist(next: Partial<Playlist>) {
  const was = list.title;
  list = { ...list, ...next };
  // On the title screen, switching between its theme and the playlist takes effect at once.
  if (list.title !== was && (wanted === "title" || (wanted === "match" && onTitle))) {
    setMusic(titleTrack());
    cutOver();
  }
  try {
    localStorage.setItem(PKEY, JSON.stringify(list));
  } catch {
    /* this visit only */
  }
  for (const fn of listListeners) fn(list);
}

/** The song playing in a match (its Sector's card number), and listeners for when it changes. */
let current: number | null = null;
let queued: number | null = null;
const nowListeners = new Set<(n: number | null) => void>();
export function nowPlaying(): number | null {
  return wanted === "match" ? current : null;
}
export function onNowPlaying(fn: (n: number | null) => void): () => void {
  nowListeners.add(fn);
  return () => nowListeners.delete(fn);
}
function announce() {
  for (const fn of nowListeners) fn(nowPlaying());
}
/** The next song from the playlist: a random one of those switched on (not the one just played), or the next in order. */
function nextSong(): number {
  let on = list.order.filter((n) => !list.off.includes(n) && SONGS[n]);
  if (!on.length) on = list.order.filter((n) => SONGS[n]);
  if (list.shuffle) {
    const pool = on.length > 1 ? on.filter((n) => n !== current) : on;
    return pool[Math.floor(Math.random() * pool.length)]!;
  }
  const at = current === null ? -1 : on.indexOf(current);
  return on[(at + 1) % on.length]!;
}
/** Skip to the next song, at once (what is queued of this one fades out). */
export function skipSong() {
  queued = nextSong();
  cutOver();
}
/** Play this song now; on the title screen, from its theme over to the playlist. */
export function playSong(n: number) {
  if (!SONGS[n]) return;
  queued = n;
  if (wanted === "title") {
    current = n;
    queued = null;
    setPlaylist({ title: "playlist" });
  }
  cutOver();
}
/** A song picked by hand starts now: the second already queued fades out, and the queue starts again. */
function cutOver() {
  if (!timer) return;
  stopScheduler();
  startScheduler();
}
/** Play the title theme again (on the title screen). */
export function playTitleTheme() {
  setPlaylist({ title: "theme" });
  if (onTitle) playMainTheme();
}

// ---- The real main theme (owner, 2026-12-12: "Use the real theme for the title screen, credit Can1Live as the artist") ----

/** The recording, and how it is credited (the credits page and the title screen name it). */
export const MAIN_THEME = { src: "/music/nomnom-main-theme.mp3", title: "NomNom Verse (main theme)", artist: "Can1Live", seconds: 161.4 } as const;
/** Its level against the songs made in code (measured 2026-12-12: the recording sits about 6 dB under them before this). */
const THEME_LEVEL = 0.95;
let themeEl: HTMLAudioElement | null = null;
let themeGain: GainNode | null = null;
/** While the title screen shows PRESS ANY BUTTON, the songs made in code hold off (the press starts the real theme). */
let titleHold = false;
export function holdTitleMusic(on: boolean) {
  titleHold = on;
  if (!on && wanted === "title" && mainTheme !== "playing") startScheduler();
}
/** "idle" before the first press, "playing", then "done": after it the title screen plays the follow-up, "Are You Ready?". */
let mainTheme: "idle" | "playing" | "done" = "idle";
const themeListeners = new Set<(s: typeof mainTheme) => void>();
export function mainThemeState(): typeof mainTheme {
  return mainTheme;
}
export function onMainTheme(fn: (s: typeof mainTheme) => void): () => void {
  themeListeners.add(fn);
  return () => themeListeners.delete(fn);
}
function setMainTheme(s: typeof mainTheme) {
  mainTheme = s;
  for (const fn of themeListeners) fn(s);
}
/** Where the recording is, in seconds from its start (the title animation keeps time by it), or null when it is not playing. */
export function mainThemeTime(): number | null {
  return mainTheme === "playing" && themeEl ? themeEl.currentTime : null;
}
/** The recording's element, for the title animation to follow its play, pause and seek events. */
export function mainThemeElement(): HTMLAudioElement | null {
  return themeEl;
}
/** Play the real main theme from its start (the title screen's first press: a browser plays sound only after one). */
export function playMainTheme() {
  if (typeof Audio === "undefined" || offline) return;
  unlockAudio();
  if (!ctx || !finalOut) return;
  if (!themeEl) {
    themeEl = new Audio(MAIN_THEME.src);
    themeEl.preload = "auto";
    themeGain = ctx.createGain();
    ctx.createMediaElementSource(themeEl).connect(themeGain).connect(finalOut);
    themeEl.addEventListener("ended", () => {
      setMainTheme("done");
      // Then the follow-up, on the title screen.
      if (wanted === "title") startScheduler();
    });
  }
  themeGain!.gain.value = settings.music * THEME_LEVEL;
  stopScheduler();
  titleHold = false;
  setMainTheme("playing");
  themeEl.currentTime = 0;
  void themeEl.play().catch(() => {
    setMainTheme("done");
    if (wanted === "title") startScheduler();
  });
}
/** Stop the recording (leaving the menus): it fades out, and the menus play the follow-up from then on. */
function stopMainTheme() {
  const el = themeEl;
  setMainTheme("done");
  if (!el || !ctx || !themeGain) return;
  const now = ctx.currentTime;
  themeGain.gain.cancelScheduledValues(now);
  themeGain.gain.setValueAtTime(themeGain.gain.value, now);
  themeGain.gain.linearRampToValueAtTime(0, now + 0.4);
  setTimeout(() => el.pause(), 450);
}
/** Whether the title screen is showing (it chooses between its theme and the playlist). */
let onTitle = false;
/** What the title screen plays: its own theme, or the playlist. */
export function titleTrack(): Track {
  return list.title === "playlist" ? "match" : "title";
}
/** The title screen opens or closes. */
export function setTitleMusic(on: boolean) {
  onTitle = on;
  setMusic(on ? titleTrack() : null);
}

function songOf(track: Track): Song {
  if (track === "title") return TITLE_SONG;
  if (track === "match") return SONGS[current ?? ALL_SONGS[0]!]!;
  if (track.startsWith("sector:")) {
    const [, n, region] = track.split(":");
    return SONGS[Number(n)] ?? SONGS[REGION_SONG[region!] ?? 116]!;
  }
  return SONGS[REGION_SONG[track] ?? 116]!;
}

/** NES-style pulse waves, 12.5% and 25%, made once. */
const pulses = new Map<number, PeriodicWave>();
function pulse(duty: number): PeriodicWave | null {
  if (!ctx) return null;
  const hit = pulses.get(duty);
  if (hit) return hit;
  const n = 48;
  const real = new Float32Array(n);
  const imag = new Float32Array(n);
  for (let k = 1; k < n; k++) real[k] = ((2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty));
  const w = ctx.createPeriodicWave(real, imag);
  pulses.set(duty, w);
  return w;
}

/**
 * A note of a song's voice: its wave, an envelope, a vibrato, a slide up from the note before; with `uni`, two voices
 * detuned that many cents apart and spread left and right (a tracker's fat lead).
 */
/**
 * The music's waves, rounded (owner, 2026-12-13: "they're mostly jagged shapes that don't hold cohesion. Think about
 * how the sounds you choose structure these shapes"; "yes, make the changes"). A raw square or saw jumps in one sample,
 * and every jump draws a corner in the sound's shape: in controlled renders the square bass made two thirds of a song's
 * corners and the raw saw lead the rest (CYMATICS.md §7). The references use the same waves filtered. Here each wave is
 * built with its overtones rolled off past the `K`th, counted from the note's own pitch, so the filter follows the
 * pitch at no cost per note: a saw is still a saw, a square still hollow, but they draw curves.
 */
const ROUND_K = 9;
const rounded = new Map<string, PeriodicWave>();
function musicWave(wave: Wave): PeriodicWave | null {
  if (!ctx || wave === "sine" || wave === "tri") return null;
  const hit = rounded.get(wave);
  if (hit) return hit;
  const n = 64;
  const real = new Float32Array(n), imag = new Float32Array(n);
  for (let k = 1; k < n; k++) {
    const roll = 1 / (1 + (k / ROUND_K) ** 2);
    if (wave === "saw") imag[k] = ((2 / (k * Math.PI)) * (k % 2 ? 1 : -1)) * roll;
    else if (wave === "sq") imag[k] = k % 2 ? (4 / (k * Math.PI)) * roll : 0;
    else real[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * (wave === "p25" ? 0.25 : 0.125)) * roll;
  }
  const w = ctx.createPeriodicWave(real, imag);
  rounded.set(wave, w);
  return w;
}
/** Set an oscillator's wave: rounded for the music, as made for the effects. */
function setWave(osc: OscillatorNode, wave: Wave, music: boolean) {
  const r = music ? musicWave(wave) : null;
  if (r) return osc.setPeriodicWave(r);
  if (wave === "p25" || wave === "p12") {
    const w = pulse(wave === "p25" ? 0.25 : 0.125);
    if (w) osc.setPeriodicWave(w);
  } else osc.type = wave === "sq" ? "square" : wave === "tri" ? "triangle" : wave === "saw" ? "sawtooth" : "sine";
}

function tone(out: AudioNode, at: number, freq: number, dur: number, wave: Wave, vol: number, o: { vib?: number; from?: number; pluck?: boolean; uni?: number; rise?: number } = {}) {
  if (!ctx) return;
  if (out === sfxBus) {
    vol *= sfxLevel;
    freq *= sfxPitch;
    if (o.from) o = { ...o, from: o.from * sfxPitch };
  }
  // In the effects, a buzzy wave held in the bass is lifted out of it by octaves (it buzzed like a fart).
  if (out === sfxBus && wave !== "sine" && wave !== "tri" && Math.min(freq, o.from ?? freq) < 160) {
    let lift = 1;
    while (Math.min(freq, o.from ?? freq) * lift < 160) lift *= 2;
    freq *= lift;
    o = { ...o, ...(o.from ? { from: o.from * lift } : {}) };
  }
  const voices = o.uni ? [-1, 1] : [0];
  for (const side of voices) {
    const osc = ctx.createOscillator();
    setWave(osc, wave, out !== sfxBus);
    if (side) osc.detune.value = side * (o.uni ?? 0);
    if (o.from) {
      osc.frequency.setValueAtTime(o.from, at);
      osc.frequency.exponentialRampToValueAtTime(freq, at + 0.06);
    } else osc.frequency.setValueAtTime(freq, at);
    if (o.vib && dur > 0.18) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 5.5;
      const depth = ctx.createGain();
      depth.gain.setValueAtTime(0, at);
      depth.gain.linearRampToValueAtTime(freq * (Math.pow(2, o.vib / 12) - 1), at + Math.min(0.25, dur * 0.6));
      lfo.connect(depth).connect(osc.frequency);
      started(lfo).start(at);
      lfo.stop(at + dur + 0.05);
    }
    const g = ctx.createGain();
    const v = side ? vol * 0.7 : vol;
    g.gain.setValueAtTime(0.0001, at);
    // A note eased in over `rise` seconds (a bowed, blown or sung voice), else struck at once.
    g.gain.exponentialRampToValueAtTime(v, at + Math.max(0.006, Math.min(o.rise ?? 0, dur * 0.5)));
    if (o.pluck) g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    else {
      g.gain.setValueAtTime(v * 0.8, at + dur * 0.6);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    }
    let node: AudioNode = osc.connect(g);
    if (side) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = side * 0.8;
      node = node.connect(pan);
    }
    node.connect(out);
    started(osc).start(at);
    osc.stop(at + dur + 0.05);
  }
}

/** A chord as a tracker plays it: one voice racing through its notes fifty times a second. */
function chipChord(out: AudioNode, at: number, dur: number, freqs: number[], wave: Wave, vol: number) {
  if (!ctx) return;
  // In the music the chord is held, every note at once (a tracker's arpeggio flicks the pitch fifty times a second,
  // and the sound's shape jumped with it: owner, 2026-12-13, "jagged shapes that don't hold cohesion"); in the effects
  // it is still the chip arpeggio.
  const music = out !== sfxBus;
  const g = ctx.createGain();
  const v = music ? vol / Math.sqrt(freqs.length) : vol;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(v, at + (music ? 0.08 : 0.01));
  g.gain.setValueAtTime(v * 0.75, at + dur * 0.5);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  g.connect(out);
  const oscs = music ? freqs.map((f) => [f]) : [freqs];
  for (const fs of oscs) {
    const osc = ctx.createOscillator();
    setWave(osc, wave, music);
    const tick = 1 / 50;
    if (fs.length === 1) osc.frequency.setValueAtTime(fs[0]!, at);
    else for (let t = 0, k = 0; t < dur; t += tick, k++) osc.frequency.setValueAtTime(fs[k % fs.length]!, at + t);
    osc.connect(g);
    started(osc).start(at);
    osc.stop(at + dur + 0.05);
  }
}

/** The key change of the bar now playing (songs.ts PartTurn `lift`): every pitched part moves with it. */
let keyLift = 0;
function degreeMidi(song: Song, deg: number, acc: number, octave: number): number {
  return degreeToMidi(song, deg, acc, octave, keyLift);
}

/** A chord's held voices by the song's `voicing` (ratios as mood): open root, fifth, octave, twelfth; tense, the
 * triad with a half step rubbing above the root; else the triad and octave. As frequencies. */
function voiced(song: Song, tones: number[], oct: number): number[] {
  const f = (deg: number, o: number, acc = 0) => midi(degreeMidi(song, deg, acc, o));
  if (song.voicing === "open") return [f(tones[0]!, oct), f(tones[2]!, oct), f(tones[3]!, oct), f(tones[2]!, oct + 1)];
  if (song.voicing === "tense") return [f(tones[0]!, oct), f(tones[1]!, oct), f(tones[2]!, oct), f(tones[0]!, oct + 1, 1)];
  return [0, 1, 2, 3].map((k) => f(tones[k]!, oct));
}

/**
 * The wall's sounds (songs.ts `Song.wall`): the waves, how far each copy is detuned (cents) and spread (pan), how the
 * filter opens with the part, how fast it swells in, and whether it plays the third (a power chord leaves it out).
 * `drone`: it holds the key's root and fifth whatever the chord, as a hurdy-gurdy's drones, a ritual chant or an engine
 * do (the references sit on one harmony far longer than ours: the scope reads a change of harmony in 6% of their bars
 * at the median, in 39% of ours); else it plays each bar's chord. `lope`: the level throbbing at that many beats a bar (a diesel's firing), `buzz`: a fast flutter (a reed, a drone's
 * rasp), in Hz.
 */
const WALLS: Record<WallSound, { waves: OscillatorType[]; detune: number; spread: number; shut: number; open: number; swell: number; third: boolean; q: number; drone: boolean; lope?: number; buzz?: number }> = {
  saws: { waves: ["sawtooth", "sawtooth"], detune: 14, spread: 0.7, shut: 700, open: 2600, swell: 0.12, third: true, q: 0.9, drone: false },
  organ: { waves: ["square", "sawtooth"], detune: 6, spread: 0.5, shut: 900, open: 2200, swell: 0.06, third: false, q: 1.4, drone: true, buzz: 6.5 },
  horde: { waves: ["sawtooth", "triangle"], detune: 18, spread: 0.85, shut: 600, open: 1800, swell: 0.4, third: false, q: 2.2, drone: true },
  engine: { waves: ["sawtooth", "square"], detune: 25, spread: 0.35, shut: 260, open: 520, swell: 0.03, third: false, q: 3, drone: true, lope: 8 },
};

/** How full the wall stands in each part (0-1) and how far its filter opens (0 shut, 1 open). */
function wallShape(section: Section, bar: number, chorus: boolean, solo = false): [number, number] {
  if (section === "intro") return [Math.min(1, bar / 3) * 0.55, 0.1];
  // A guitar solo stands on the whole band, as Dethklok's do (owner, 2026-12-12, on Are You Ready?'s solos: "they feel
  // like their own seperate track that happens to play on top of the song"; the scope read the wall thinning under them).
  if (section === "break") return solo ? [0.95, 0.85] : [0.4, 0];
  if (section === "outro") return [[0.9, 0.7, 0.5, 0.35][bar] ?? 0.3, 0.3];
  if (chorus) return [1, 1];
  return section === "A2" ? [0.85, 0.55] : section === "B" ? [0.8, 0.6] : [0.7, 0.35];
}

/**
 * One bar of the wall: the bar's chord held across it, each note two detuned copies spread left and right, through a
 * filter set by the part; it swells in and overlaps the next bar so it never drops out between them, and dies away
 * through the outro's last bar.
 */
function wallBar(song: Song, tones: number[], at: number, barLen: number, section: Section, bar: number, chorus: boolean, lastBar: boolean) {
  const w = song.wall;
  if (!ctx || !w || !pumpBus) return;
  const kind = WALLS[w.sound];
  const [full, open] = wallShape(section, bar, chorus, !!song.leadBy?.break?.guitar);
  if (full <= 0) return;
  const oct = w.oct ?? 0;
  const f = (deg: number, o: number) => midi(degreeMidi(song, deg, 0, o));
  const notes = kind.drone ? [f(0, oct), f(4, oct), f(0, oct + 1)] : [f(tones[0]!, oct), f(tones[2]!, oct), f(tones[0]!, oct + 1)];
  if (kind.third && !kind.drone) notes.push(f(tones[1]!, oct + 1));
  // The outro's last bar dies away inside the bar (a tail past it would land on the song starting again).
  const ring = section === "outro" && lastBar;
  const end = at + barLen;
  const tail = 0.25;
  const vol = (w.vol * full) / Math.sqrt(notes.length);
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.Q.value = kind.q;
  const cut = kind.shut + (kind.open - kind.shut) * open;
  filter.frequency.setValueAtTime(cut * 0.8, at);
  filter.frequency.linearRampToValueAtTime(cut, at + barLen * 0.5);
  if (ring) filter.frequency.exponentialRampToValueAtTime(Math.max(120, kind.shut * 0.5), end);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(vol, at + kind.swell);
  if (ring) g.gain.linearRampToValueAtTime(0.0001, end);
  else {
    g.gain.setValueAtTime(vol, end);
    g.gain.linearRampToValueAtTime(0.0001, end + tail);
  }
  filter.connect(g).connect(pumpBus);
  // The diesel's firing: the level throbs on the beat, deep, never to silence.
  if (kind.lope || kind.buzz) {
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.type = kind.lope ? "sawtooth" : "sine";
    lfo.frequency.value = kind.lope ? (kind.lope * song.bpm) / 60 / 4 : kind.buzz!;
    depth.gain.value = vol * (kind.lope ? 0.45 : 0.15);
    lfo.connect(depth).connect(g.gain);
    lfo.start(at);
    lfo.stop(end + tail);
  }
  notes.forEach((hz, i) => {
    kind.waves.forEach((type, j) => {
      const osc = ctx!.createOscillator();
      osc.type = type;
      osc.frequency.value = hz;
      osc.detune.value = (j ? 1 : -1) * kind.detune + (i % 2 ? 3 : -3);
      const pan = ctx!.createStereoPanner();
      pan.pan.value = (j ? 1 : -1) * kind.spread * (i % 2 ? 0.7 : 1);
      osc.connect(pan).connect(filter);
      osc.start(at);
      osc.stop(end + tail);
    });
  });
}

/**
 * A song with only its heart left, for a part pulled back (songs.ts PartTurn `down`; owner, 2026-12-13): a heartbeat
 * kick on the one, the wall a little lower, the bass softer, the lead as it is; no band, no other drums, no fill, no
 * place sounds but those marked `down`, no voice lines, no style grooves, only held layers and those marked `down`.
 * `bare` (PartTurn `down: "bare"`, the machine stalled): no kick, no bass, no lead either, the wall lower. One copy
 * per song each.
 */
/** A song's stride (songs.ts `Song.stride`) with its reading marks taken out, worked out once per song. */
const strides = new Map<Song, string>();
function strideOf(song: Song): string {
  let w = strides.get(song);
  if (w === undefined) strides.set(song, (w = (song.stride ?? "").replace(/[\s|]/g, "")));
  return w;
}

const quiet = new Map<Song, Song>();
const stalled = new Map<Song, Song>();
function quieted(song: Song, bare = false): Song {
  const cache = bare ? stalled : quiet;
  let q = cache.get(song);
  if (!q) {
    const per = song.steps ?? 16;
    q = {
      ...song,
      kit: bare ? {} : { kick: "x" + ".".repeat(per - 1) },
      kitB: undefined,
      band: undefined,
      style: undefined,
      groove: undefined,
      fill: undefined,
      foley: song.foley?.filter((f) => f.down),
      calls: undefined,
      // Stalled, what still turns turns softly (the Marble Machine's stall sits 13 dB under its run; owner, 2026-12-13,
      // on Cliffview Labs: "even out the loudness so there aren't parts that are way louder than others").
      layers: song.layers?.filter((L) => L.kind === "pad" || L.kind === "drone" || L.down).map((L) => (bare ? { ...L, vol: L.vol * 0.75 } : L)),
      bass: { ...song.bass, vol: song.bass.vol * 0.7 },
      wall: song.wall ? { ...song.wall, vol: song.wall.vol * (bare ? 0.55 : 0.7) } : undefined,
    };
    cache.set(song, q);
  }
  return q;
}

/**
 * Layer voices (songs.ts `GearVoice`), each made of the engine's own notes and noise: a music box's comb tooth (the
 * tone, its inharmonic tine at 2.76 and a faint fourth ringing off fast, a tiny pluck of noise); a cog (a short pitched
 * tick, a tooth's click above it); a crystal struck (long, an octave and a twelfth a breath out of tune, shimmering);
 * a lab's readout blip (a short square chirping down onto its note); an ice bar struck with a mallet (its fourth
 * partial ringing off fast).
 */
const GEAR_VOICES: Record<GearVoice, (out: AudioNode, at: number, f: number, vol: number, six: number) => void> = {
  musicbox: (out, at, f, vol, six) => {
    tone(out, at, f, Math.max(0.6, six * 6), "sine", vol, { pluck: true });
    tone(out, at, f * 2.76, 0.18, "sine", vol * 0.35, { pluck: true });
    tone(out, at, f * 4, 0.09, "sine", vol * 0.18, { pluck: true });
    hiss(out, at, 0.004, vol * 0.5, 6000, "highpass");
  },
  cog: (out, at, f, vol) => {
    tone(out, at, f, 0.07, "tri", vol, { pluck: true });
    hiss(out, at, 0.008, vol * 0.9, 4200, "bandpass", 3);
  },
  mallet: (out, at, f, vol) => {
    tone(out, at, f, 0.5, "sine", vol, { pluck: true });
    tone(out, at, f * 4, 0.12, "sine", vol * 0.3, { pluck: true });
    hiss(out, at, 0.005, vol * 0.4, 7000, "highpass");
  },
  blip: (out, at, f, vol) => {
    tone(out, at, f, 0.07, "sq", vol, { from: f * 1.5, pluck: true });
    tone(out, at, f * 2, 0.04, "sine", vol * 0.3, { pluck: true });
  },
  glass: (out, at, f, vol, six) => {
    tone(out, at, f, Math.max(1.2, six * 10), "sine", vol, { pluck: true });
    tone(out, at, f * 2.003, Math.max(0.9, six * 8), "sine", vol * 0.4, { pluck: true });
    tone(out, at, f * 3.01, 0.5, "sine", vol * 0.2, { pluck: true });
  },
};

/**
 * One note of a song's lead (songs.ts `Song.lead`), as the song plays it and as the sound editor plays it alone: a guitar
 * solo picked and bent into its held notes; else the lead fat and wide (two voices detuned, spread), with a little
 * vibrato on held notes, into the echo.
 */
/**
 * How loud each lead wave sounds against its setting (owner, 2026-12-14, for all the songs: "the saw leads still come
 * across too loud and the solos are also too loud compared to the rest of the song"): a saw, a square or a thin pulse
 * puts much of its energy at 1-4 kHz, where the ear is most sensitive, so at the same setting it stands far over a
 * triangle or a sine. Each lead is weighted by its wave so a setting means the same loudness whatever the wave.
 */
const LEAD_WEIGHT: Record<Wave, number> = { saw: 0.6, sq: 0.7, p25: 0.7, p12: 0.65, tri: 1, sine: 1 };
function leadNote(L: Song["lead"], wave: Wave, at: number, f: number, len: number, vol: number, six: number, from: number | undefined, held: boolean, out: AudioNode) {
  // (A guitar solo has its own amp and level: the solo bus.)
  if (!L.guitar) vol *= LEAD_WEIGHT[wave];
  if (L.guitar && soloBus) {
    guitarNote(at, f, Math.max(len, six * 0.9), vol, held ? f * Math.pow(2, -2 / 12) : undefined, L.vib ?? 0.45, wave);
    return;
  }
  const fat = wave === "sq" || wave === "saw" || wave === "p25" || wave === "p12";
  tone(leadBus ?? out, at, f, L.pluck ? Math.max(len, six * 3) : len, wave, vol * (fat ? 0.85 : 1), { vib: L.pluck ? 0 : (L.vib ?? 0.12), from, uni: L.uni ?? (fat && !L.pluck ? 9 : undefined), pluck: L.pluck, rise: L.rise });
}

/**
 * One sound alone, for the sound editor (owner, 2026-12-13: "make a better music editor so you can run each sound
 * through the scope to see it's shape"): a song's lead or bass note, a layer voice, a voice line's instrument, a drum, a
 * place sound, or a song's wall, played through the same mix as the music, so its shape is the shape it has in a song.
 * The scope's SOUNDS panel plays these live; scripts/sound-scope.ts renders them offline and reads them.
 */
export type SoundSpec =
  | { kind: "lead"; song: number | "title"; midi: number; len?: number; lead?: Partial<Song["lead"]> }
  | { kind: "bass"; song: number | "title"; midi: number; len?: number }
  | { kind: "layer"; voice: GearVoice | Wave; midi: number; vol?: number }
  | { kind: "call"; voice: CallVoice; midi: number; len?: number; vol?: number }
  | { kind: "drum"; drum: DrumKey; song?: number | "title"; hard?: boolean }
  | { kind: "foley"; sound: FoleyKey; vol?: number }
  | { kind: "wall"; song: number | "title"; len?: number };
const songFor = (n: number | "title") => (n === "title" ? TITLE_SONG : SONGS[n]!);
export function playSound(spec: SoundSpec, at?: number) {
  if (!offline) unlockAudio();
  if (!ctx || !pumpBus || !beatBus) return;
  const t = at ?? ctx.currentTime + 0.05;
  const out: AudioNode = pumpBus;
  if (spec.kind === "lead") {
    const song = songFor(spec.song);
    const L = { ...song.lead, ...spec.lead };
    songTrim?.gain.setValueAtTime(song.gain ?? 1, t);
    leadNote(L, L.wave, t, midi(spec.midi), spec.len ?? 0.6, L.vol, 0.12, undefined, (spec.len ?? 0.6) >= 0.5, out);
  } else if (spec.kind === "bass") {
    const song = songFor(spec.song);
    songTrim?.gain.setValueAtTime(song.gain ?? 1, t);
    tone(out, t, midi(spec.midi), spec.len ?? 0.4, song.bass.wave, song.bass.vol, { pluck: true });
  } else if (spec.kind === "layer") {
    const v = spec.voice;
    if (v in GEAR_VOICES) GEAR_VOICES[v as GearVoice](keysBus ?? out, t, midi(spec.midi), spec.vol ?? 0.05, 0.12);
    else tone(keysBus ?? out, t, midi(spec.midi), 0.3, v as Wave, spec.vol ?? 0.04, { pluck: true });
  } else if (spec.kind === "call") {
    CALL_VOICES[spec.voice](leadBus ?? out, t, midi(spec.midi), spec.len ?? 0.8, spec.vol ?? 0.08);
  } else if (spec.kind === "drum") {
    drumTune = spec.song !== undefined ? (songFor(spec.song).kitTune ?? 1) : 1;
    drumLevel = spec.song !== undefined && songFor(spec.song).drums ? Math.pow(10, songFor(spec.song).drums! / 20) : 1;
    drum(beatBus, spec.drum as Drum, t, spec.hard ?? true);
  } else if (spec.kind === "foley") {
    const g = ctx.createGain();
    g.gain.value = 2.2 * (spec.vol ?? 1);
    g.connect(beatBus);
    FOLEY[spec.sound](kitFor(g), t);
  } else if (spec.kind === "wall") {
    const song = songFor(spec.song);
    songTrim?.gain.setValueAtTime(song.gain ?? 1, t);
    wallBar(song, chordTones(song.chords[0]!), t, spec.len ?? 2, "A2", 3, false, false);
  }
}

let wanted: Track | null = null;
let playing: Track | null = null;
let timer: { stop: () => void } | null = null;
let step = 0;
let nextAt = 0;

/**
 * How far ahead the music is queued (owner, 2026-12-07: "the game and music start to stutter if there are other tasks
 * happening on my computer"). The notes are handed to the audio thread this far ahead of their time, so a page busy for
 * up to this long (another program, a heavy frame, the browser tidying memory) does not delay a single note. It was
 * 0.2 s, and a busy computer made the notes late.
 */
const AHEAD = 1.0;
/** How often the queue is topped up, in ms: from a worker's timer, which a busy page or a hidden window slows least. */
const TICK = 100;

/** The music's sound sources queued and not yet ended, so a stop can silence what is already queued. */
const queuedSources = new Set<AudioScheduledSourceNode>();
let collecting = false;
/** Every sound source is started through this: while the music is being queued, it is remembered until it ends. */
function started<T extends AudioScheduledSourceNode>(n: T): T {
  if (collecting) {
    queuedSources.add(n);
    n.onended = () => queuedSources.delete(n);
  }
  return n;
}

/** A steady tick from a worker (its timers are not held up by the page's work, nor slowed as much in a hidden window). */
function ticker(fn: () => void): { stop: () => void } {
  try {
    const code = `let t=null;onmessage=(e)=>{clearInterval(t);if(e.data>0)t=setInterval(()=>postMessage(0),e.data)}`;
    const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
    const w = new Worker(url);
    URL.revokeObjectURL(url);
    w.onmessage = fn;
    w.postMessage(TICK);
    return { stop: () => w.terminate() };
  } catch {
    const t = setInterval(fn, TICK);
    return { stop: () => clearInterval(t) };
  }
}

/**
 * A replay's sound for a video, rendered offline (owner, 2026-12-07: "turn the replay recording into a video that runs in
 * the background without having to do screen recording"): the same mix, music and effects, built on an
 * OfflineAudioContext. `now` is the video's own clock in seconds: every sound asks the context for the time, so the
 * context answers with it, and the notes land where the frames are. Only for the export's own page (it replaces the live
 * sound there; the game's window keeps its own).
 */
let offline: OfflineAudioContext | null = null;
/** How an effect waits before its next part: the wall clock, or (in a video) the video's own clock. */
let soundTimer: (fn: () => void, ms: number) => void = (fn, ms) => void setTimeout(fn, ms);
export function setSoundTimer(fn: ((fn: () => void, ms: number) => void) | null) {
  soundTimer = fn ?? ((f, ms) => void setTimeout(f, ms));
}
export function beginOfflineSound(seconds: number, now: () => number, sampleRate = 48000) {
  stopScheduler();
  offline = new OfflineAudioContext({ numberOfChannels: 2, length: Math.max(1, Math.ceil(seconds * sampleRate)), sampleRate });
  const real = offline;
  ctx = new Proxy(real, {
    get(target, key) {
      if (key === "currentTime") return now();
      // It renders all at once at the end; until then it counts as playing, so nothing waits for it to start.
      if (key === "state") return "running";
      const v = Reflect.get(target, key, target);
      return typeof v === "function" ? v.bind(target) : v;
    },
  }) as unknown as AudioContext;
  buildMix();
  if (wanted && !timer) startScheduler();
}
/** Queue the music up to a second past the video's clock. */
/** The bar an offline render starts on (the song render tool's `--bars`); 0 for the game. */
let offlineFromBar = 0;
let firstStep = 0;
export function setOfflineFromBar(bar: number) {
  offlineFromBar = Math.max(0, Math.floor(bar));
}
export function queueOfflineMusic() {
  if (offline) schedule();
}
/** The offline sound's own context, to render (a piece at a time, as the export queues it). */
export function offlineSoundContext(): OfflineAudioContext | null {
  return offline;
}

/**
 * The song scope's hooks (a dev tool at /scope; owner, 2026-12-13: "scope needs to be able to play the songs in real
 * time for me so I can see the shape of it's movements"). `playSongFrom` starts a song now at a bar, the game's own
 * engine playing it; `musicNow` says which step is sounding; `musicTap` gives the finished music's left and right
 * channels for a live trace.
 */
export function playSongFrom(track: Track, bar: number) {
  unlockAudio();
  if (!ctx) return;
  if (timer) stopScheduler();
  offlineFromBar = Math.max(0, Math.floor(bar));
  wanted = track;
  playing = null;
  announce();
  startScheduler();
}
export function musicNow(): { step: number; bar: number; per: number } | null {
  if (!ctx || !timer || !playing) return null;
  const song = songOf(playing);
  const per = song.steps ?? 16;
  const cur = step - (nextAt - ctx.currentTime) / (60 / song.bpm / 4);
  if (cur < firstStep) return { step: firstStep, bar: Math.floor(firstStep / per), per };
  return { step: cur, bar: Math.floor(cur / per), per };
}
let tap: { owner: BaseAudioContext; l: AnalyserNode; r: AnalyserNode } | null = null;
export function musicTap(): { l: AnalyserNode; r: AnalyserNode } | null {
  if (!ctx || !musicOut) return null;
  if (tap?.owner === ctx) return tap;
  const split = ctx.createChannelSplitter(2);
  const l = ctx.createAnalyser(), r = ctx.createAnalyser();
  l.fftSize = r.fftSize = 2048;
  musicOut.connect(split);
  split.connect(l, 0);
  split.connect(r, 1);
  tap = { owner: ctx, l, r };
  return tap;
}

/** The sound editor's tap (scope SOUNDS): the finished music's spectrum (8192 points) and its left and right channels. */
let stap: { owner: AudioContext; fa: AnalyserNode; l: AnalyserNode; r: AnalyserNode } | null = null;
export function soundTap(): { sampleRate: number; fa: AnalyserNode; l: AnalyserNode; r: AnalyserNode } | null {
  if (!ctx || !musicOut) return null;
  if (stap?.owner !== ctx) {
    const split = ctx.createChannelSplitter(2);
    const fa = ctx.createAnalyser(), l = ctx.createAnalyser(), r = ctx.createAnalyser();
    fa.fftSize = 8192;
    fa.smoothingTimeConstant = 0.55;
    l.fftSize = r.fftSize = 2048;
    musicOut.connect(fa);
    musicOut.connect(split);
    split.connect(l, 0);
    split.connect(r, 1);
    stap = { owner: ctx, fa, l, r };
  }
  return { sampleRate: ctx.sampleRate, fa: stap.fa, l: stap.l, r: stap.r };
}

/** Play this track (null: silence): "title", "match" (the playlist), or one Sector's song. It changes at the next bar. */
export function setMusic(track: Track | null) {
  if (track !== "title" && mainTheme === "playing") stopMainTheme();
  wanted = track;
  if (track === "match" && current === null) current = nextSong();
  announce();
  if (!ctx) return;
  if (track && !timer) startScheduler();
  if (!track && timer) stopScheduler();
}

function startScheduler() {
  if (!ctx || timer) return;
  // The real main theme is playing, or the title screen waits for its first press to play it: the follow-up waits.
  if (wanted === "title" && (mainTheme === "playing" || titleHold)) return;
  step = 0;
  // After a stop, past its fade.
  nextAt = Math.max(ctx.currentTime + 0.1, fadeUntil);
  // A video's offline sound is queued by the export as its own clock moves, not by a timer.
  timer = offline ? { stop: () => undefined } : ticker(schedule);
  schedule();
}

let fadeUntil = 0;
function stopScheduler() {
  timer?.stop();
  timer = null;
  playing = null;
  // What is already queued fades out quickly and stops, rather than playing on for up to a second.
  if (ctx && musicFade) {
    const now = ctx.currentTime;
    musicFade.gain.cancelScheduledValues(now);
    musicFade.gain.setValueAtTime(musicFade.gain.value, now);
    musicFade.gain.linearRampToValueAtTime(0, now + 0.08);
    for (const n of queuedSources) {
      try {
        n.stop(now + 0.09);
      } catch {
        // Not started yet in some engines: nothing to stop.
      }
    }
    queuedSources.clear();
    musicFade.gain.setValueAtTime(1, now + 0.12);
    fadeUntil = now + 0.13;
  }
}

/** Queue the steps of the next second. */
function schedule() {
  if (!ctx || !musicGain || !wanted) return;
  if (ctx.state !== "running") return;
  // Fallen behind by more than the whole queue (the page or the computer stalled): skip to now in time, keeping the
  // beat, rather than playing every missed note at once.
  if (nextAt < ctx.currentTime - 0.05) {
    while (nextAt < ctx.currentTime + 0.05) {
      nextAt += 60 / songOf(playing ?? wanted).bpm / 4;
      step++;
    }
  }
  collecting = true;
  try {
    while (nextAt < ctx.currentTime + AHEAD) {
      const per = songOf(playing ?? wanted).steps ?? 16;
      if (step % per === 0) {
        if (playing !== wanted) {
          playing = wanted;
          // An offline render may start part-way into the song (scripts/songs-render.mjs `--bars`).
          step = offlineFromBar * per;
          firstStep = step;
          // Used once: the next song starts at its beginning again.
          offlineFromBar = 0;
        }
        // In a match: the next song when this one ends, or the one asked for.
        const len = arrangement(songOf(playing)).length * per;
        if (playing === "match" && (queued !== null || step >= len)) {
          // A breath between two songs when one ends on its own (not when one is picked to play now).
          if (queued === null) nextAt += 1.1;
          current = queued ?? nextSong();
          queued = null;
          step = 0;
          announce();
        } else if (step >= len) step = 0;
      }
      const song = songOf(playing ?? wanted);
      if (step === 0 || step === firstStep) {
        setEcho((60 / song.bpm / 4) * 3, nextAt);
        songTrim?.gain.setValueAtTime(song.gain ?? 1, nextAt);
        airShelf?.gain.setValueAtTime(song.air ?? 0, nextAt);
      }
      playStep(song, step, nextAt);
      nextAt += 60 / song.bpm / 4;
      step++;
    }
  } finally {
    collecting = false;
  }
}

/** The drums a song's `fill` names: snare, mid, low and high toms, block, clap, kick (a capital hits harder). */
const FILL_DRUM: Record<string, Drum> = { s: "snare", m: "mid", l: "low", h: "high", b: "block", x: "clap", k: "kick" };

function playStep(song: Song, k: number, at0: number) {
  // Melodic parts pump under the kick; the drums do not.
  const out: AudioNode = pumpBus ?? musicGain!;
  const beat: AudioNode = beatBus ?? out;
  const per = song.steps ?? 16;
  const arr = arrangement(song);
  // What this bar plays, worked out once for the sound and the song scope (songs.ts `barPlan`).
  const plan = barPlan(song, Math.floor(k / per));
  // A part pulled back to its heart (songs.ts PartTurn `down`) plays the song with only its heart left in it.
  if (plan.down) song = quieted(song, plan.down === "bare");
  const { section, bar, lift, hotIntro, chorus, shift, amp, chords, chord, tones } = plan;
  const cbar = hotIntro ? bar + 6 : bar;
  keyLift = lift;
  tuneBody(song, keyLift, at0);
  const next = arr[(Math.floor(k / per) + 1) % arr.length]!;
  // Each song's own way in (owner, 2026-12-08: "a lot of the song intros start the same way"): only the place's sounds,
  // the drums alone, or the bass alone, before the song starts; none set keeps the shared build-up.
  const introMode = section === "intro" && !hotIntro && !song.rise ? song.intro : undefined;
  drumTune = song.kitTune ?? 1;
  drumLevel = song.drums ? Math.pow(10, song.drums / 20) : 1;
  bandToneNow = song.bandTone ?? "fuzz";
  handNow = song.hand;
  if (k === 0) handSeed = 1 + (song.bpm * 7919) % 100000;
  const s = k % per;
  const six = 60 / song.bpm / 4;
  // Swing: the off eighths come late.
  const at = song.swing && s % 4 === 2 ? at0 + six * song.swing * 2 : at0;
  const pitch = (deg: number, octave: number) => midi(degreeMidi(song, deg, 0, octave));
  // How hard this song pumps under its kick: hard for the club styles, gently for the rest.
  const st = song.style ?? [];
  pumpDepth = st.some((x) => x === "techno" || x === "psy" || x === "deep" || x === "acid" || x === "drill" || x === "phonk") ? 0.42 : st.includes("tribal") ? 0.3 : song.band ? 0.22 : 0.14;
  // A song that rises into its hook: its intro is the build-up alone.
  if (song.rise && section === "intro") {
    buildUp(song, bar, s, at, six, out, beat, (d) => pitch(chords[0]! + d, 0));
    return;
  }
  const lead = plan.down !== "bare" && (section === "A" || section === "A2" || section === "B" || section === "outro" || hotIntro || introMode === "lead" || (section === "break" && !!song.bridge));
  // The break keeps its drums and bass, and its layers come back for its last two bars to build into the theme.
  // A bare part (a machine stalled) keeps what still turns from its first bar.
  const layers = (section !== "break" || bar >= 2 || plan.down === "bare") && !(section === "intro" && bar < 2 && !hotIntro);
  const light = (section === "intro" && !hotIntro) || (section === "B" && !chorus) || section === "outro";
  // The feet (songs.ts `Song.stride`): the drums, the bass and the style's groove step where the walk steps, miss
  // where it misses, and land early or late where it stumbles; the rest of the band (the arms) plays on.
  const walk = song.stride && section !== "intro" && section !== "outro" ? strideOf(song)[(bar % 8) * per + s] ?? "x" : "x";
  const feet = walk !== ".";
  const fat = at + (walk === "<" ? -six / 3 : walk === ">" ? six / 3 : 0);

  // Drums: all of them in the theme and the break; only the accents in the intro, middle part and outro.
  // The chorus has its own beat where the song gives one (songs.ts `kitB`).
  for (const [name, pat] of Object.entries(chorus && song.kitB ? song.kitB : song.kit) as [Drum, string][]) {
    if (introMode && introMode !== "drums") break;
    const ch = pat[s];
    if (feet && (ch === "x" || (ch === "o" && !light))) {
      if (section === "outro" && (bar === 3 ? s > 0 : bar === 2 && name !== "kick")) continue;
      drum(beat, name, fat, ch === "x");
    }
  }
  // A fill into each new part; a snare roll building into a chorus; a crash on the first beat of each part, so the parts
  // run into each other instead of just starting (owner, 2026-12-06: "they do not flow together very well").
  const lastBar = next.section !== section || next.bar === 0;
  // A song that fades out (songs.ts `Song.ending`): the whole song dies away across its outro; the trim is set back at
  // the song's first step.
  if (s === 0 && section === "outro" && bar === 0 && song.ending === "fade" && songTrim) {
    const g = song.gain ?? 1;
    songTrim.gain.setValueAtTime(g, at0);
    songTrim.gain.linearRampToValueAtTime(g * 0.7, at0 + six * per * 2);
    songTrim.gain.exponentialRampToValueAtTime(g * 0.04, at0 + six * per * 4);
  }
  // The wall under the bar (songs.ts `Song.wall`).
  // A part that stands out, brought down by the song's measured trim for that kind of part (songs.ts `levels`).
  if (s === 0 && partLevel) {
    const trim = song.levels?.[plan.down ? `${section}:${plan.down === "bare" ? "bare" : "down"}` : section] ?? 0;
    partLevel.gain.setTargetAtTime(Math.pow(10, Math.min(0, trim) / 20), at0, 0.3);
  }
  if (s === 0 && song.wall) wallBar(song, tones, at0, six * per, section, bar, chorus, lastBar);
  // The deep song keeps its top dark: no crashes, and its fills are low toms only.
  const deep = !!song.style?.includes("deep");
  // Each song's own fill (owner, 2026-12-08: no song repeats another's parts), on the last steps of a part's last bar.
  if (lastBar && section !== "outro" && song.fill) {
    const i = s - (per - song.fill.length);
    const c = i >= 0 ? song.fill[i] : undefined;
    const kind = c ? FILL_DRUM[c.toLowerCase()] : undefined;
    if (c && kind) drum(beat, kind, at, c !== c.toLowerCase());
  }
  if (s === 0 && bar === 0 && section !== "intro" && section !== "outro" && !deep && !plan.down) rockDrum(beat, "crash", at);
  // The sounds of the place, on the beat (songs.ts `foley`), each through its own level into the drums' bus.
  if (song.foley && ctx) {
    const abs = Math.floor(k / per);
    for (const f of song.foley) {
      if (f.at[s] !== "x") continue;
      if (introMode === "place" ? false : f.parts ? !f.parts.includes(section) : section === "intro" || section === "outro") continue;
      if (f.every && (abs - (f.offset ?? 0)) % f.every !== 0) continue;
      if (f.bar !== undefined && bar !== f.bar) continue;
      const g = ctx.createGain();
      // Level with the music (measured: at 0.7 they sat about 18 dB under it, too quiet to notice).
      g.gain.value = 2.2 * (f.vol ?? 1) * amp;
      g.connect(beat);
      FOLEY[f.sound](kitFor(g), at);
    }
  }

  // Bass (from the intro's second bar).
  // The chorus has its own bass line where the song gives one (songs.ts `bassB`).
  const bp = chorus && song.bassB ? song.bassB : song.bass.pattern;
  const b = bp[s];
  if (b && b !== "." && feet && plan.down !== "bare" && (!introMode || introMode === "bass") && !(section === "intro" && bar === 0 && !hotIntro && introMode !== "bass") && !(section === "outro" && bar === 3 && s > 0)) {
    let next = 1;
    while (next < 8 && bp[(s + next) % per] === ".") next++;
    // In a phonk song the 808 is the bass (the owner's phonk mix, measured: the low end sits at 33-55 Hz, under the
    // cowbell): the line drops an octave, softer, and does not roll.
    const phonk = !!song.style?.includes("phonk") && section !== "outro";
    // A psy or acid song plays its own bass (the roll, the 303) and skips the written line.
    const ownBass = !!song.style?.some((x) => x === "psy" || x === "acid" || x === "techno" || x === "deep") && section !== "outro" && !(section === "intro" && bar < 2);
    const f = (b === "o" ? pitch(chord, 1) : pitch(chord + Number(b), 0)) / (phonk ? 2 : 1);
    const last = section === "outro" && bar === 3;
    // A rolling octave bass, as the trackers played it: a long bass note bounces between its octaves every sixteenth
    // (not in the calm songs, which keep their held bass).
    if (ownBass) {
      // (the style plays the bass)
    } else if (!last && !phonk && song.bpm >= 96 && next >= 4 && section !== "intro") {
      for (let r = 0; r < next; r++) tone(out, fat + r * six, r % 2 ? f * 2 : f, six * 0.85, song.bass.wave, song.bass.vol * amp * (r % 2 ? 0.75 : 1), { pluck: true });
    } else tone(out, fat, f, last ? six * per : six * next * 0.9, song.bass.wave, song.bass.vol * amp * (phonk ? 0.6 : 1), { pluck: !last && next <= 2 });
  }

  // A song's own intro is that part alone: the place, the drums or the bass; a swelling chord; or the lead alone.
  if (introMode === "place" || introMode === "drums" || introMode === "bass") return;
  if (introMode === "pad") {
    // In the song's own pad (or lead) sound, so no two songs swell in alike.
    const w = song.layers?.find((L) => L.kind === "pad")?.wave ?? song.lead.wave;
    if (s === 0) chipChord(keysBus ?? leadBus ?? out, at, six * per * 0.98, [0, 1, 2, 3].map((k) => pitch(tones[k]!, 1)), w === "saw" || w === "sq" ? "p25" : w, 0.05 * (0.4 + bar * 0.2));
    return;
  }
  // Layers: arpeggios, picked rolls, chord stabs, held pads.
  if (layers && !introMode) {
    for (const L of song.layers ?? []) {
      if (L.parts && !L.parts.includes(section)) continue;
      const oct = L.oct ?? 1;
      // The drone strings: the key's root and fifth through every bar, whatever the chord; the buzz chopped on `x`.
      if (L.kind === "drone") {
        if (s === 0) for (const d of [0, 4]) {
          tone(keysBus ?? out, at, pitch(d, oct), six * per * 0.98, L.wave, L.vol * amp, {});
          // Faraday's two-frequency shimmer: a copy a fraction of a hertz off, the two beating slowly.
          if (L.shimmer) tone(keysBus ?? out, at, pitch(d, oct) + L.shimmer, six * per * 0.98, L.wave, L.vol * amp, {});
        }
        if (L.pattern?.[s] === "x") tone(keysBus ?? out, at, pitch(0, oct + 1), six * 0.5, "p12", L.vol * amp * 0.8, { pluck: true });
        continue;
      }
      if (L.kind === "pad") {
        // The held chord as a tracker's arpeggio chord; soft voices stay soft.
        if (s === 0) chipChord(keysBus ?? leadBus ?? out, at, six * per * 0.95, voiced(song, tones, oct), L.wave === "saw" || L.wave === "sq" ? "p25" : L.wave, L.vol * amp * 1.6);
        continue;
      }
      const ch = L.cycle && L.pattern ? L.pattern[k % L.pattern.length] : L.pattern?.[s];
      if (!ch || ch === ".") continue;
      // A layer with its own voice (songs.ts `GearVoice`): a music box, a cog, a crystal.
      if (L.voice) {
        const t = tones[Number(ch)] ?? chord;
        GEAR_VOICES[L.voice](keysBus ?? leadBus ?? out, at, pitch(t, oct), L.vol * amp, six);
        continue;
      }
      if (L.kind === "stab") {
        const v = (ch === "o" ? L.vol * 0.6 : L.vol) * amp;
        for (const f of voiced(song, tones, oct).slice(0, 3)) tone(out, at, f, six * 0.8, L.wave, v, { pluck: true });
      } else {
        const t = tones[Number(ch)] ?? chord;
        tone(keysBus ?? leadBus ?? out, at, pitch(t, oct), six * (L.kind === "arp" ? 0.9 : 1.6), L.wave, L.vol * amp, { pluck: true });
      }
    }
  }

  // Voice lines, each sung by an instrument (songs.ts `calls`; owner, 2026-12-13: "instrumental voices are ok as long
  // as they sound good"): the line read from each of its start bars, in the song's key, in the middle register.
  for (const c of song.calls ?? []) {
    if (introMode || !c.parts.includes(section)) continue;
    const lineBars = Math.max(1, c.line.split("|").length);
    for (const start of c.bars ?? [0]) {
      const local = plan.n - start;
      if (local < 0 || local >= lineBars) continue;
      const notes = parseLine(c.line);
      for (let i = 0; i < notes.length; i++) {
        const n = notes[i]!;
        if (Math.floor(n.step) !== local * per + s) continue;
        const startAt = at + (n.step - Math.floor(n.step)) * six;
        CALL_VOICES[c.voice](leadBus ?? out, startAt, midi(degreeMidi(song, n.deg, n.acc, c.oct ?? 1)), six * n.len * 0.95, (c.vol ?? 0.08) * amp);
      }
    }
  }

  // The band (owner, 2026-12-06: two videos of NomNom's own music: a chip lead that drops into a heavy band of
  // distorted guitars and rock drums): in the second theme and the chorus of every song but the calm ones, power-chord
  // guitar chugging under the theme and ringing out in the chorus, a rock beat with a crash at each part's top.
  const band = !introMode && ((song.band === "always" && section !== "break" && section !== "outro") || (song.band === "drop" && (section === "A2" || chorus)) || (song.band === "chorus" && chorus));
  if (band && guitarBus) {
    // Each song's own riff (owner, 2026-12-08: "the riff you use here is in way too many other songs. Needs to only be
    // in one song"): its hits for the second theme and for the chorus (songs.ts `riff`), a bar or two long. A capital is
    // a ringing chord, held to the next hit; a small letter a palm-muted chug; the letter is the chord's step up from the
    // bar's chord (a the chord itself, b one scale step up, …). The kick follows the riff's ringing chords.
    const riff = song.riff ? (chorus ? song.riff.chorus : song.riff.verse) : "";
    const span = riff.length > per ? Math.floor(riff.length / per) : 1;
    const at2 = (bar % span) * per;
    const c = riff[at2 + s] ?? ".";
    if (c !== ".") {
      const ring = c >= "A" && c <= "H";
      const deg = c.toLowerCase().charCodeAt(0) - 97;
      let gap = 1;
      while (gap < per && (riff[at2 + s + gap] ?? ".") === ".") gap++;
      powerChord(at, pitch(chord + deg, 0), six * (ring ? Math.min(gap, per / 2) * 0.95 : 0.75), (ring ? 0.095 : 0.062) * amp, !ring);
      if (ring || s === 0) rockDrum(beat, "kick", at);
    }
    const half = per / 2;
    if (s === (per === 12 ? 6 : 4) || (per === 16 && s === 12)) {
      rockDrum(beat, "snare", at);
      // The 80s gated snare: a burst of room, cut short.
      if (song.style?.includes("glam")) hiss(out, at, 0.22, 0.3, 1600, "bandpass", 0.5);
    }
    if (s % 2 === 0) drum(beat, "hat", at, s % 4 === 0 || s === half);
    if (s === 0 && bar % 4 === 0 && bar !== 0) rockDrum(beat, "crash", at);
  }

  // The styles laid over a song (owner, 2026-12-06: "a little phonky, a little 80's hair metal, a little thrash").
  const styles = introMode ? [] : song.style ?? [];
  const big = section === "A2" || chorus;
  if (styles.includes("phonk") && section !== "outro" && !(section === "intro" && bar < 2)) {
    // The cowbell riff, on the chord's tones (phonk's hook), an octave and a half up. Measured from the owner's phonk
    // mix ("Most Viral Phonk/Funk 2026"): most tracks at 96-110 bpm, the bell and snare on the funk rhythm (steps 0, 3,
    // 6 and 10), the second bar running in eighths; the bell loud and bright, nearly level with the 808.
    const two = bar % 2 === 1;
    // The song's own bell riff (songs.ts `groove.bell`, two bars) and the order it walks the chord's tones.
    const bell = song.groove?.bell ?? "x..x..x...x....xx...x.x.x.x.x.x.";
    const cow = per === 12 ? "x..x.x..x.x." : bell.slice(two ? per : 0, two ? per * 2 : per);
    if (cow[s] === "x") {
      const order = song.groove?.bellTones ?? [0, 2, 1, 3, 2, 1];
      const t = tones[order[s % order.length]!]!;
      const f = pitch(t, 2);
      voice(out, at, f, six * 1.4, "square", 0.11 * amp);
      voice(out, at, f * 1.48, six * 1.1, "square", 0.065 * amp);
      drum(beat, "cowbell", at, s === 0);
    }
    // The funk clap on the rhythm's last two hits, a rim on its second.
    if (per === 16 && !two && (song.groove?.clap ?? "......x...x.....")[s] === "x") drum(beat, "clap", at, true);
    if (per === 16 && !two && s === 3) drum(beat, "block", at, false);
    // The 808: a long sub on the root, gliding into each new chord, and driven hard (Brazilian phonk) through the guitar's
    // distortion; a hard kick under the cowbell.
    if (s === 0) {
      const prev = chords[(cbar + chords.length - 1) % chords.length]! + shift;
      tone(out, at, pitch(chord, 0) / 2, six * per * 0.9, "sine", 0.2 * amp, { from: pitch(prev, 0) / 2 });
      if (guitarBus) tone(guitarBus, at, pitch(chord, 0), six * per * 0.6, "sine", 0.2 * amp, { from: pitch(prev, 0), pluck: true });
    }
    // The kick: once in the first bar; on 1 and the third beat's "and" in the second (as measured).
    if (per === 16 ? s === 0 || (two && s === 10) : s === 0 || s === 7) drum(beat, "k808", at, s === 0);
    // Off-beat hats, bright (the mix's top end is loud).
    if (per === 16 && s % 4 === 2) drum(beat, "hat", at, true);
    // Hi-hat rolls: a triplet run into the bar's last beat.
    if (s === per - 3) for (let r = 0; r < 3; r++) drum(beat, "hat", at + (r * six * 3) / 3, r === 2);
  }
  if (styles.includes("tribal") && section !== "outro") {
    // The groove of the owner's Desert Dwellers reference ("Utterly Intertwined", measured: about 99 bpm, a syncopated
    // kick on 1 and the "and" of 2, the snare and clap on 2 and 4, hats on the off-beats), darbuka hand drums (doum and
    // tek) between. It comes in over the intro's first two bars.
    const base = per === 16 ? { kick: "x.....x...x.....", clap: "....x.......x...", hat: "..x...x...x...x.", doum: "x..x......x.....", tek: "..x.xx.x.x..x.xx" } : { kick: "x.....x.....", clap: "...x.....x..", hat: "..x..x..x..x", doum: "x.....x.....", tek: "..x.x...x.x." };
    // Each desert song's own groove (songs.ts `groove`), over the measured one.
    const g = song.groove ?? {};
    const crunk = { kick: g.kick ?? base.kick, clap: g.clap ?? base.clap, hat: g.hat ?? base.hat, doum: g.doum ?? base.doum, tek: g.tek ?? base.tek };
    const on = !(section === "intro" && bar < 2);
    if (crunk.kick[s] === "x" && on) drum(beat, "k808", at, s === 0);
    if (crunk.clap[s] === "x" && on) {
      drum(beat, "clap", at, big);
      drum(beat, "snare", at, false);
    }
    if (crunk.hat[s] === "x" && on) drum(beat, "hat", at, false);
    if (crunk.doum[s] === "x") drum(beat, "low", at, true);
    if (crunk.tek[s] === "x") drum(beat, "high", at, s % 4 === 2);
    // The didgeridoo: a low drone held on the song's root (the reference sits on one note for minutes), breathing
    // through a slow wobble, every two bars.
    const home = midi(degreeMidi(song, 0, 0, 1));
    if (g.drone && s === 0 && bar % 2 === 0) growl(out, at, six * per * 2 * 0.98, home, home, 0.12 * amp, 5, 420);
    // The deep sub, loud (the reference is dark and bass-heavy: its sub and bass carry most of the energy), wobbling.
    if (s === 0) tone(out, at, pitch(chord, 0) / 2, six * per * 0.97, "sine", 0.3 * amp, { vib: 0.6 });
  }
  const groove = section !== "outro" && !(section === "intro" && bar < 2);
  if (styles.includes("psy") && groove && per === 16 && feet) {
    // Psytrance, after Astrix's "Deep Jungle Walk" (measured: 138 bpm): a tight kick on every beat, the bass rolling on
    // the three sixteenths between (the gallop), a closed hat on each sixteenth and an open hat on the off-beat.
    const q = s % 4;
    if (q === 0) drum(beat, "kick", fat, true);
    else {
      // The roll deep (the reference's bass sits at 44-55 Hz): a sine for the weight, a square an octave up for the bite
      // (no saw in the rhythm: owner, 2026-12-16).
      tone(out, fat, pitch(chord, 0) / 2, six * 0.8, "sine", 0.2 * amp, { pluck: true });
      tone(out, fat, pitch(chord, 0), six * 0.6, "sq", (q === 1 ? 0.045 : 0.036) * amp, { pluck: true });
    }
    if (q === 2) drum(beat, "hat", fat, true);
    else drum(beat, "hat", fat, false);
    if (q === 2) drum(beat, "shaker", fat, true);
    // A squelch every other bar, rising through the section.
    if (bar % 2 === 1 && s >= 8 && (s === 8 || s === 11 || s === 14)) acid(out, at, pitch(chord, 1) * (s === 14 ? 2 : 1), six * 1.6, 0.05 * amp, 900 + 500 * (bar % 4), s === 14);
  }
  // Shanty techno, after the owner's reference for the Sunken Harbor ("The Pirate Child: Epic Pirate Shanty x Hard Techno
  // x Drill Bass Drop", measured: 138 bpm, a kick on every beat, the bass pumping on the beat and rolling on the off-beats,
  // C dorian on C and F). `drill` turns the big parts into the drop: half time, a gliding 808, a snare on the third beat,
  // hi-hat triplet rolls.
  const drop = styles.includes("drill") && big;
  if (styles.includes("techno") && groove && per === 16 && !drop) {
    const q = s % 4;
    const brk = section === "break";
    if (q === 0 && !brk && !band) {
      // A hard kick: a click, a punch falling into the sub.
      drum(beat, "kick", at, true);
      tone(beat, at, 50, six * 2.6, "sine", 0.38 * amp, { from: 170, pluck: true });
      pumpAt(at);
    }
    // The rolling bass: dark, filtered, on the off-beats (all three between the kicks in the big parts).
    const roll = (big ? song.groove?.rollBig : song.groove?.roll) ?? (big ? ".xxx.xxx.xxx.xxx" : "..x...x...x...x.");
    if (roll[s] === "x") acid(out, at, pitch(chord, 0) / 2, six * 0.8, (q === 2 ? 0.075 : 0.05) * amp, 380 + (big ? 260 : 0), false);
    if (q === 2) drum(beat, "hat", at, true);
    else if (q !== 0) drum(beat, "shaker", at, false);
    if ((song.groove?.clap ?? "....x.......x...")[s] === "x" && !brk && !band) drum(beat, "clap", at, true);
    // A riser into the next part: the snare in sixteenths over the last bar of a section.
    if (lastBar && s >= 8) drum(beat, "snare", at, s >= 12);
  }
  if (drop && groove && per === 16) {
    // The drill drop: half time; kick on 1 and the "and" of 2, the snare on 3; hi-hats in eighths with triplet rolls;
    // a gliding 808 under it all, driven through the guitar's distortion for grit.
    if (s === 0 || s === 6 || (bar % 2 === 1 && s === 11)) drum(beat, "k808", at, s === 0);
    if (s === 8) {
      drum(beat, "snare", at, true);
      drum(beat, "clap", at, true);
    }
    if (s % 2 === 0 && s !== 14) drum(beat, "hat", at, s % 4 === 0);
    if (s === 14 || (bar % 2 === 1 && s === 6)) for (let r = 0; r < 3; r++) drum(beat, "hat", at + (r * six * 2) / 3, r === 0);
    if (s === 0 || s === 10) {
      const prev = chords[(cbar + chords.length - 1) % chords.length]! + shift;
      const f = pitch(s === 0 ? chord : chord + 4, 0) / 2;
      tone(out, at, f, six * (s === 0 ? 9.5 : 5.5), "sine", 0.3 * amp, { from: s === 0 ? pitch(prev, 0) / 2 : pitch(chord, 0) / 2 });
      if (guitarBus) tone(guitarBus, at, f * 2, six * 4, "sine", 0.14 * amp, { pluck: true });
    }
  }
  if (styles.includes("deep") && per === 16 && section !== "outro") {
    // Deep techno under the sea, after the owner's reference for The Dark and Deep ("Deep Techno with Underwater Ambient
    // Sounds of Whales and Bubbles", measured: 127 bpm, a soft kick on every beat, the bass rolling on every sixteenth
    // between, a drone on C, the top all but gone, whales and bubbles over it).
    const q = s % 4;
    const brk = section === "break";
    if (groove) {
      // A soft kick, all body and no click (the reference is dark: its top is 40 dB down).
      if (q === 0 && !brk) {
        tone(beat, at, 44, six * 3.2, "sine", 0.5 * amp, { from: 140, pluck: true });
        pumpAt(at);
      }
      // The rolling bass, muffled: every sixteenth but the kick's, the first after it strongest.
      if (q !== 0) acid(out, at, pitch(chord, 0) / 2, six * 0.85, (q === 1 ? 0.07 : 0.05) * amp, big ? 330 : 240, false);
      // Hats far away: soft, on the off-beats only.
      if (q === 2) hiss(out, at, 0.04, 0.05 * amp, 2600, "bandpass", 1.2);
      if ((s === 4 || s === 12) && big) drum(beat, "block", at, false);
    }
    // Bubbles rising, a few a bar, at their own times.
    const seed = (bar * 16 + s) * 2654435761;
    const rnd = ((seed >>> 0) % 1000) / 1000;
    if (rnd < (big ? 0.22 : 0.14)) bubble(out, at + rnd * six, 380 + rnd * 500, 0.05 * amp);
    // A whale calling through the water, every four bars, into the echo.
    if (s === 0 && bar % 4 === 2) whale(leadBus ?? out, at, six * 16 * 1.8, bar % 8 === 2 ? 1 : 0.8, 0.07 * amp);
  }
  if (styles.includes("acid") && groove && per === 16) {
    // Acid jungle, after the owner's breakbeat reference (measured: 160 bpm): a broken beat (kick on 1 and the "and"
    // of 3, snare on 2 and 4, ghost snares between, busy hats) under a 303 line whose filter opens across the section.
    const brk = { kick: "x.........x.....", snare: "....x.......x...", ghost: ".......x.x....x.", hat: "x.x.x.xxx.x.x.x." };
    if (brk.kick[s] === "x") {
      drum(beat, "kick", at, true);
      tone(out, at, pitch(chord, 0) / 2, six * 3, "sine", 0.25 * amp, { pluck: true });
    }
    if (brk.snare[s] === "x") drum(beat, "snare", at, true);
    if (brk.ghost[s] === "x") drum(beat, "snare", at, false);
    if (brk.hat[s] === "x") drum(beat, "hat", at, true);
    if (s % 2 === 1) drum(beat, "shaker", at, false);
    // The 303: root, octave and fifth in a syncopated sixteenth line, accents and slides.
    const line = "0.0o.05.0.o0.5o.";
    const n = line[s]!;
    if (n !== ".") {
      const f = n === "o" ? pitch(chord, 0) : n === "5" ? pitch(chord, 0) * 1.5 : pitch(chord, 0) / 2;
      const open = 500 + 260 * bar + (big ? 600 : 0);
      acid(out, at, f, six * (line[s + 1] === "." ? 1.7 : 0.9), 0.07 * amp, open, n === "o");
    }
  }
  if (styles.includes("thrash") && band && big) {
    // A double kick under the big parts (the chugs themselves are in each song's own riff).
    const dk = song.groove?.dkick ?? "xxxxxxxxxxxxxxxx";
    if (dk[s] === "x") drum(beat, "kick", at, s % 4 === 0);
  }

  // The lead: the theme; again with a voice an octave under it; a fourth up on another voice in the middle; its last
  // four bars in the outro.
  if (lead) {
    // The break plays the song's bridge (songs.ts `bridge`, owner, 2026-12-09: "build and polish" each song).
    const notes = parseLine(song[plan.line] ?? "");
    const mbar = plan.mbar;
    const local = mbar * per + s;
    // A song may hand its tune to a different instrument in each part (songs.ts `leadBy`).
    const L = song.leadBy?.[section] ?? song.lead;
    const oct = L.oct ?? 2;
    const wave: Wave = section === "B" && !chorus ? (L.wave === "tri" || L.wave === "sine" ? "p25" : "tri") : L.wave;
    const vol = (section === "B" && (wave === "tri") ? L.vol * 1.8 : L.vol) * amp;
    for (let i = 0; i < notes.length; i++) {
      const n = notes[i]!;
      if (Math.floor(n.step) !== local) continue;
      // The lead's own lean (songs.ts `Song.hand.lead`): a storyteller a little behind the beat, never on the grid.
      const startAt = at + (n.step - Math.floor(n.step)) * six + (handNow?.lead ?? 0) / 1000;
      const f = midi(degreeMidi(song, n.deg + shift, n.acc, oct));
      const prev = notes[i - 1];
      const len = six * n.len * (L.staccato ? 0.55 : 0.92);
      const from = L.slide && prev && prev.step + prev.len >= n.step - 0.01 ? midi(degreeMidi(song, prev.deg + shift, prev.acc, oct)) : undefined;
      leadNote(L, wave, startAt, f, len, vol, six, from, n.len >= 4, out);
      if (L.guitar && soloBus) continue;
      // The tune doubled an octave under in the second theme and the chorus, so the chorus is as full as the verse before it.
      if (section === "A2" || chorus) tone(out, startAt, f / 2, len, "tri", Math.min(0.12, L.vol * 1.6), {});
      // Hair metal: the tune doubled on a screaming lead guitar in the big parts, wide vibrato on held notes.
      // 4 dB down (owner, 2026-12-14: the leads and solos "too loud compared to the rest of the song"); was 0.07.
      if (styles.includes("glam") && big && guitarBus) tone(guitarBus, startAt, f / 2, len, BAND_TONES[bandToneNow].wave, 0.044 * amp, { vib: 0.5, from });
    }
  }


}

/**
 * The build into the title theme's hook (owner, 2026-12-07: "lead up to it a little"), four bars: a kick on every beat
 * from the first, the rolling bass from the second, a snare in eighths in the third and sixteenths in the fourth,
 * hats, and a sweep of noise and a rising tone across all four, so the hook lands as a drop.
 */
function buildUp(song: Song, bar: number, s: number, at: number, six: number, out: AudioNode, beat: AudioNode, root: (deg: number) => number) {
  const q = s % 4;
  const rise = (bar * 16 + s) / 64;
  if (q === 0) {
    drum(beat, "kick", at, true);
    tone(beat, at, 50, six * 2.6, "sine", 0.32 + 0.1 * rise, { from: 170, pluck: true });
    pumpAt(at);
  }
  if (bar >= 1 && q !== 0) acid(out, at, root(0) / 2, six * 0.8, 0.05 + 0.03 * rise, 260 + 900 * rise, q === 2);
  if (bar >= 1 && q === 2) drum(beat, "hat", at, bar >= 2);
  if ((bar === 2 && s % 2 === 0) || bar === 3) drum(beat, "snare", at, bar === 3 && s >= 8);
  if (bar === 0 && s === 0) riser(out, at, six * 64, 0.09, root(0));
  void song;
}

/** A sweep: noise opening from dull to bright and a tone climbing an octave and a fifth, both swelling to the drop. */
function riser(out: AudioNode, at: number, dur: number, vol: number, f: number) {
  if (!ctx || !noiseBuf) return;
  const n = ctx.createBufferSource();
  n.buffer = noiseBuf;
  n.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.Q.value = 1.4;
  bp.frequency.setValueAtTime(300, at);
  bp.frequency.exponentialRampToValueAtTime(7000, at + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + dur * 0.97);
  g.gain.linearRampToValueAtTime(0, at + dur);
  n.connect(bp).connect(g).connect(out);
  started(n).start(at);
  n.stop(at + dur + 0.05);
  const o = ctx.createOscillator();
  o.type = "sawtooth";
  o.frequency.setValueAtTime(f, at);
  o.frequency.exponentialRampToValueAtTime(f * 3, at + dur);
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.setValueAtTime(400, at);
  lp.frequency.exponentialRampToValueAtTime(4000, at + dur);
  const og = ctx.createGain();
  og.gain.setValueAtTime(0.0001, at);
  og.gain.exponentialRampToValueAtTime(vol * 0.5, at + dur * 0.97);
  og.gain.linearRampToValueAtTime(0, at + dur);
  o.connect(lp).connect(og).connect(out);
  started(o).start(at);
  o.stop(at + dur + 0.05);
}

/** A bubble: a short sine blip gliding up, as air rising through water. */
function bubble(out: AudioNode, at: number, f: number, vol: number) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  o.type = "sine";
  o.frequency.setValueAtTime(f, at);
  o.frequency.exponentialRampToValueAtTime(f * 2.6, at + 0.05);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.06);
  o.connect(g).connect(out);
  started(o).start(at);
  o.stop(at + 0.08);
}

/** A whale's call: a slow sine sliding up and falling away, a slow wobble on it, a second voice a fifth under. */
function whale(out: AudioNode, at: number, dur: number, shape: number, vol: number) {
  if (!ctx) return;
  for (const [mult, v] of [[1, 1], [0.667, 0.45]] as const) {
    const o = ctx.createOscillator();
    o.type = "sine";
    const f = 260 * mult;
    o.frequency.setValueAtTime(f, at);
    o.frequency.exponentialRampToValueAtTime(f * (1.5 + 0.4 * shape), at + dur * 0.35);
    o.frequency.exponentialRampToValueAtTime(f * 1.1, at + dur * 0.7);
    o.frequency.exponentialRampToValueAtTime(f * 0.75, at + dur);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 4.2;
    const depth = ctx.createGain();
    depth.gain.value = f * 0.02;
    lfo.connect(depth).connect(o.frequency);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 900;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol * v, at + dur * 0.25);
    g.gain.setValueAtTime(vol * v, at + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(lp).connect(g).connect(out);
    started(o).start(at);
    started(lfo).start(at);
    o.stop(at + dur + 0.05);
    lfo.stop(at + dur + 0.05);
  }
}

/**
 * A 303-style acid note: the 303's square (its other wave; no saw in the rhythm: owner, 2026-12-16) through a resonant
 * low-pass whose cutoff snaps open and falls; `accent` opens it wider.
 */
function acid(out: AudioNode, at: number, f: number, dur: number, vol: number, open: number, accent: boolean) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  o.type = "square";
  o.frequency.setValueAtTime(f, at);
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.Q.value = accent ? 16 : 11;
  const top = Math.min(6000, open * (accent ? 2.2 : 1.4));
  lp.frequency.setValueAtTime(top, at);
  lp.frequency.exponentialRampToValueAtTime(Math.max(140, f * 1.2), at + dur * 0.9);
  const g = ctx.createGain();
  const v = accent ? vol * 1.35 : vol;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(v, at + 0.004);
  g.gain.setValueAtTime(v * 0.85, at + dur * 0.7);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(lp).connect(g).connect(out);
  started(o).start(at);
  o.stop(at + dur + 0.05);
}

/**
 * The band's guitar tones (songs.ts `Song.bandTone`), one table: no saws (owner, 2026-12-16: "don't use any saw for
 * leads or solo or rhythm"; four songs' bands had sounded the same: every band was the same five sawtooths). Each a wave
 * for the strings, the strings of the chord (multiples of the root, each with its detune in cents), and how far the
 * tone opens (a palm mute, then rung). `fuzz` a square through the drive, the classic box; `crunch` a nasal quarter
 * pulse, mid-heavy; `twang` a triangle, round and clean-edged, the drive barely biting; `jangle` a thin pulse with a
 * high octave, bright and chiming; `growl` a square with a low octave under, thick and dark.
 */
const BAND_TONES: Record<BandTone, { wave: Wave; strings: readonly (readonly [number, number])[]; mute: number; open: number }> = {
  fuzz: { wave: "sq", strings: [[1, -6], [1, 6], [1.5, -4], [1.5, 5], [2, 0]], mute: 900, open: 4600 },
  crunch: { wave: "p25", strings: [[1, -5], [1.5, 4], [2, -3], [2, 4]], mute: 800, open: 3600 },
  twang: { wave: "tri", strings: [[1, 0], [1.5, -3], [2, 3], [3, 0]], mute: 1400, open: 7000 },
  jangle: { wave: "p12", strings: [[1, -4], [1.5, 0], [2, 4], [4, 0]], mute: 1200, open: 6500 },
  growl: { wave: "sq", strings: [[0.5, 0], [1, -7], [1, 7], [1.5, 0]], mute: 600, open: 2600 },
};
/** The playing song's band tone. */
let bandToneNow: BandTone = "fuzz";
/** A power chord on the guitar in the song's band tone (`BAND_TONES`); `mute` a short palm-muted chug. */
function powerChord(at: number, root: number, dur: number, vol: number, mute: boolean) {
  if (!ctx || !guitarBus) return;
  if (handNow) {
    at = Math.max(0, at + (handNow.band ?? 0) / 1000);
    if (handNow.vary) vol *= 1 + handNow.vary * 0.6 * handRand();
  }
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.004);
  g.gain.setValueAtTime(vol * (mute ? 0.6 : 0.85), at + Math.min(dur * 0.5, 0.06));
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  // A palm mute darkens the strings before the drive.
  const tone = BAND_TONES[bandToneNow];
  const f = ctx.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = mute ? tone.mute : tone.open;
  f.connect(g).connect(guitarBus);
  for (const [mult, det] of tone.strings) {
    const o = ctx.createOscillator();
    setWave(o, tone.wave, true);
    o.frequency.value = root * mult;
    o.detune.value = det;
    o.connect(f);
    started(o).start(at);
    o.stop(at + dur + 0.05);
  }
}

/** The rock kit under the band: a punchy kick, a fat snare with a crack, a crash cymbal. */
function rockDrum(out: AudioNode, kind: "kick" | "snare" | "crash", at: number) {
  if (out === beatBus && handNow && kind !== "crash") at = Math.max(0, at + (handNow[kind] ?? 0) / 1000);
  if (kind === "kick" && out === beatBus) pumpAt(at);
  if (kind === "kick") {
    voice(out, at, 150, 0.22, "sine", 0.85, 42);
    hiss(out, at, 0.012, 0.25, 3500, "bandpass", 1);
  } else if (kind === "snare") {
    voice(out, at, 220, 0.09, "triangle", 0.3, 160);
    hiss(out, at, 0.2, 0.42, 2200, "bandpass", 0.6);
    hiss(out, at, 0.06, 0.25, 6000, "highpass");
  } else {
    hiss(out, at, 1.4, 0.14, 7000, "highpass");
    hiss(out, at, 0.5, 0.08, 4200, "bandpass", 3);
  }
}


/**
 * The sounds of one applied action, from its events as `viewer` saw them: Moves, Calls, Level-ups and Events by their
 * action; Attacks, hits, blocks, heals, KOs and dice by what happened; the end of the match.
 */
export function soundsFor(action: { type: string; cardId?: string } | null, events: { type: string; amount?: number; target?: string; attacker?: string; cardId?: string; gene?: string }[], bossIds: Set<string>, winner: 0 | 1 | null, viewer: 0 | 1, wasOver: boolean, cardOf: (instId: string) => string | undefined = () => undefined) {
  // A card's own sound once per action, and the genes, lines and SLAYER spaced out so they do not land on each other.
  const heard = new Set<string>();
  let later = 0;
  const after = (fn: () => void) => {
    later += 1;
    if (later === 1) fn();
    else soundTimer(fn, (later - 1) * 260);
  };
  if (action) {
    if (action.type === "move" || action.type === "warp") sfx("move");
    else if (action.type === "call" || action.type === "attach" || action.type === "transform" || action.type === "call_relic") {
      if (action.cardId) {
        heard.add(action.cardId);
        after(() => cardSound(action.cardId!));
      } else sfx("call");
    } else if (action.type === "level_up") sfx("level");
  }
  for (const e of events) {
    if (e.type === "attack") {
      const c = e.attacker ? cardOf(e.attacker) : undefined;
      if (c) {
        attackSound(c);
        if (attackStyle(c).blast) blastSound();
      } else sfx("attack");
    } else if (e.type === "roll") sfx("roll");
    else if (e.type === "heal") sfx("heal");
    else if (e.type === "ko") {
      if (e.cardId) deathSound(e.cardId);
      else sfx("ko");
    }
    else if (e.type === "damage") sfx(!e.amount ? "block" : e.target && bossIds.has(e.target) ? "boss" : "hit", e.amount ?? 1);
    else if (e.type === "gene" && e.gene) after(() => geneSound(e.gene!));
    else if (e.type === "slayer") after(slayerSound);
    else if (e.type === "ability" && e.cardId && !heard.has(e.cardId)) {
      heard.add(e.cardId);
      after(() => cardSound(e.cardId!));
    }
  }
  if (!wasOver && winner !== null) sfx(winner === viewer ? "win" : "lose");
}

// ---- Each card's own attack and fall ----

/**
 * A horn, for the effects: two detuned sawtooths, pitched up out of the bass, with a filter that opens like a breath and
 * settles (a war horn, the fog horn), a little vibrato late in the note.
 */
function horn(out: AudioNode, at: number, dur: number, f0: number, f1: number, vol: number, cutoff: number) {
  if (!ctx) return;
  let lift = 1;
  while (f0 * lift < 140) lift *= 2;
  const f = ctx.createBiquadFilter();
  f.type = "lowpass";
  f.Q.value = 2.5;
  const top = Math.max(1200, cutoff * 1.6);
  f.frequency.setValueAtTime(300, at);
  f.frequency.exponentialRampToValueAtTime(top, at + Math.min(0.12, dur * 0.3));
  f.frequency.exponentialRampToValueAtTime(top * 0.55, at + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol * 0.9, at + 0.04);
  g.gain.setValueAtTime(vol * 0.75, at + dur * 0.7);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  f.connect(g).connect(out);
  for (const det of [-7, 7]) {
    const o = ctx.createOscillator();
    o.type = "sawtooth";
    o.detune.value = det;
    o.frequency.setValueAtTime(f0 * lift, at);
    o.frequency.exponentialRampToValueAtTime(Math.max(40, f1 * lift), at + dur);
    o.connect(f);
    started(o).start(at);
    o.stop(at + dur + 0.05);
  }
  // Its low end, clean.
  voice(out, at, f0 * lift * 0.5, dur, "sine", vol * 0.5);
}

/**
 * A roar, for the effects: a throat of filtered noise sweeping through two vowel formants, a distorted voice an octave
 * up with a rough flutter (not a slow wobble), and a clean sub thump under the attack.
 */
function roarFx(out: AudioNode, at: number, dur: number, f0: number, f1: number, vol: number, wobble: number) {
  if (!ctx || !noiseBuf) return;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + Math.min(0.06, dur * 0.2));
  g.gain.setValueAtTime(vol * 0.85, at + dur * 0.55);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  const shaper = ctx.createWaveShaper();
  shaper.curve = curveOf(4);
  shaper.connect(g).connect(out);
  // The throat: noise through two formants, opening then closing.
  const n = ctx.createBufferSource();
  n.buffer = noiseBuf;
  n.loop = true;
  const rise = f1 > f0;
  for (const [a, b, q, lvl] of [
    [rise ? 500 : 900, rise ? 1000 : 450, 5, 0.9],
    [rise ? 1300 : 2200, rise ? 2400 : 1100, 7, 0.55],
  ] as const) {
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = q;
    bp.frequency.setValueAtTime(a, at);
    bp.frequency.exponentialRampToValueAtTime(b, at + dur);
    const lg = ctx.createGain();
    lg.gain.value = lvl * 2.2;
    n.connect(bp).connect(lg).connect(shaper);
  }
  started(n).start(at, Math.random() * 0.5);
  n.stop(at + dur + 0.05);
  // The voice: a sawtooth an octave up, roughened by a fast flutter.
  let lift = 2;
  while (f0 * lift < 160) lift *= 2;
  const o = ctx.createOscillator();
  o.type = "sawtooth";
  o.frequency.setValueAtTime(f0 * lift, at);
  o.frequency.exponentialRampToValueAtTime(Math.max(60, f1 * lift), at + dur);
  const flutter = ctx.createOscillator();
  flutter.type = "square";
  flutter.frequency.value = 28 + Math.min(20, wobble);
  const fd = ctx.createGain();
  fd.gain.value = 0.35;
  const ov = ctx.createGain();
  ov.gain.value = 0.55;
  flutter.connect(fd).connect(ov.gain);
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 900;
  bp.Q.value = 0.9;
  o.connect(ov).connect(bp).connect(shaper);
  started(o).start(at);
  started(flutter).start(at);
  o.stop(at + dur + 0.05);
  flutter.stop(at + dur + 0.05);
  // The chest: a sub thump at the start.
  voice(out, at, Math.max(60, f0 * 0.7), Math.min(0.35, dur * 0.6), "sine", vol * 1.2, Math.max(40, f1 * 0.5));
}

/** A sawtooth through a low-pass with a wobble: a roar, a growl, a horn. */
function growl(out: AudioNode, at: number, dur: number, f0: number, f1: number, vol: number, wobble = 6, cutoff = 900) {
  if (!ctx) return;
  if (out === sfxBus && (sfxLevel !== 1 || sfxPitch !== 1)) {
    const [l, p] = [sfxLevel, sfxPitch];
    sfxLevel = 1;
    sfxPitch = 1;
    try {
      growl(out, at, dur, f0 * p, f1 * p, vol * l, wobble, cutoff);
    } finally {
      sfxLevel = l;
      sfxPitch = p;
    }
    return;
  }
  if (out === sfxBus) {
    // A held pitch with little wobble is a horn; anything else, a beast's roar.
    if (Math.abs(f1 - f0) / f0 < 0.25 && wobble <= 6) horn(out, at, dur, f0, f1, vol, cutoff);
    else roarFx(out, at, dur, f0, f1, vol, wobble);
    return;
  }
  const o = ctx.createOscillator();
  o.type = "sawtooth";
  o.frequency.setValueAtTime(f0, at);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + dur);
  const lfo = ctx.createOscillator();
  lfo.frequency.value = wobble;
  const lg = ctx.createGain();
  lg.gain.value = f0 * 0.06;
  lfo.connect(lg).connect(o.frequency);
  const f = ctx.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = cutoff;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + Math.min(0.25, dur / 4));
  g.gain.setValueAtTime(vol, at + dur * 0.6);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(f).connect(g).connect(out);
  started(o).start(at);
  started(lfo).start(at);
  o.stop(at + dur + 0.05);
  lfo.stop(at + dur + 0.05);
}

function bossSound(o: AudioNode, t: number, b: BossSound) {
  switch (b) {
    case "battleship":
      // A monster's roar, then the fog horn: two low tones, long.
      growl(o, t, 1.1, 260, 90, 0.5, 9, 1400);
      hiss(o, t, 1.0, 0.25, 700, "bandpass", 1.5);
      growl(o, t + 0.9, 1.6, 73, 70, 0.45, 0.8, 500);
      growl(o, t + 0.9, 1.6, 110, 106, 0.3, 0.8, 600);
      break;
    case "rex":
      // The king dino: a rising then falling roar and a stomp.
      growl(o, t, 0.5, 180, 320, 0.45, 12, 1600);
      growl(o, t + 0.45, 0.8, 320, 70, 0.5, 8, 1200);
      voice(o, t + 1.1, 60, 0.4, "sine", 0.7, 30);
      hiss(o, t + 1.1, 0.3, 0.3, 200, "lowpass");
      break;
    case "kaiju":
      // A thunderous roar with crackling electricity.
      growl(o, t, 1.2, 140, 60, 0.55, 5, 1000);
      for (let k = 0; k < 8; k++) hiss(o, t + 0.1 + k * 0.09, 0.05, 0.25, 4000 + Math.random() * 3000, "highpass");
      voice(o, t + 0.2, 50, 0.9, "sine", 0.4, 30);
      break;
    case "plant":
      // A hiss and snapping jaws.
      hiss(o, t, 0.6, 0.35, 3000, "highpass");
      for (let k = 0; k < 3; k++) voice(o, t + 0.5 + k * 0.12, 220, 0.06, "square", 0.25, 80);
      growl(o, t + 0.4, 0.5, 200, 120, 0.3, 14, 900);
      break;
    case "tree":
      // Creaking wood and a deep choir chord.
      growl(o, t, 0.7, 90, 60, 0.25, 22, 500);
      [48, 55, 60, 64].forEach((n) => voice(o, t + 0.3, midi(n), 1.6, "sine", 0.18));
      voice(o, t + 0.3, midi(72), 1.6, "triangle", 0.08);
      break;
    case "swarm":
      // A swarm's buzz rising.
      for (let k = 0; k < 4; k++) growl(o, t + k * 0.05, 1.0, 180 + k * 23, 260 + k * 30, 0.12, 40 + k * 7, 2500);
      break;
  }
}

function kindSound(o: AudioNode, t: number, kind: AttackKind, p: number) {
  switch (kind) {
    case "slash":
      for (let k = 0; k < 3; k++) hiss(o, t + k * 0.06, 0.09, 0.3, 3500 * p, "highpass");
      break;
    case "bite":
      voice(o, t, 300 * p, 0.05, "square", 0.25, 90);
      voice(o, t + 0.12, 260 * p, 0.07, "square", 0.3, 60);
      hiss(o, t + 0.12, 0.08, 0.3, 1200, "lowpass");
      break;
    case "zap":
      for (let k = 0; k < 6; k++) voice(o, t + k * 0.03, (600 + Math.random() * 900) * p, 0.03, "square", 0.12);
      hiss(o, t, 0.25, 0.2, 5000, "highpass");
      break;
    case "beam":
      voice(o, t, 300 * p, 0.45, "sawtooth", 0.12, 1400 * p);
      voice(o, t, 302 * p, 0.45, "square", 0.06, 1410 * p);
      break;
    case "shot":
      for (let k = 0; k < 3; k++) voice(o, t + k * 0.09, 1300 * p, 0.08, "square", 0.12, 250);
      break;
    case "punch":
      voice(o, t, 150 * p, 0.18, "sine", 0.6, 50);
      hiss(o, t, 0.1, 0.35, 900, "lowpass");
      break;
    case "tackle":
      hiss(o, t, 0.2, 0.2, 1200, "bandpass", 0.6);
      voice(o, t + 0.18, 110 * p, 0.2, "sine", 0.55, 45);
      break;
    case "flame":
      hiss(o, t, 0.55, 0.4, 700, "lowpass");
      growl(o, t, 0.5, 90 * p, 60, 0.2, 18, 700);
      break;
    case "wave":
      hiss(o, t, 0.5, 0.3, 900, "lowpass");
      for (let k = 0; k < 5; k++) voice(o, t + 0.1 + k * 0.06, (500 + k * 90) * p, 0.05, "sine", 0.18, 900 * p);
      break;
    case "frost":
      [88, 91, 95, 100].forEach((n, k) => voice(o, t + k * 0.05, midi(n) * p, 0.25, "triangle", 0.12));
      hiss(o, t, 0.2, 0.15, 6000, "highpass");
      break;
    case "magic":
      [72, 76, 79, 84, 88].forEach((n, k) => voice(o, t + k * 0.05, midi(n) * p, 0.18, "sine", 0.14));
      break;
    case "sting":
      voice(o, t, 2400 * p, 0.07, "square", 0.12, 800);
      voice(o, t + 0.08, 180, 0.08, "sine", 0.3, 80);
      break;
    case "quake":
      voice(o, t, 55, 0.6, "sine", 0.7, 35);
      hiss(o, t, 0.5, 0.35, 220, "lowpass");
      break;
    case "sonic":
      for (let k = 0; k < 3; k++) voice(o, t + k * 0.1, 900 * p, 0.12, "square", 0.1, 1800 * p);
      break;
    case "wail":
      growl(o, t, 0.7, 500 * p, 300 * p, 0.12, 5, 2200);
      voice(o, t, 700 * p, 0.7, "sine", 0.12, 420 * p);
      break;
  }
}

/** The attacking card's own sound; a Boss adds its signature (a roar, a fog horn…). */
export function attackSound(cardId: string) {
  polish("attack-card", () => attackSoundRaw(cardId));
}
function attackSoundRaw(cardId: string) {
  if (!ctx || !sfxGain || settings.sfx <= 0 || ctx.state !== "running") return;
  const st = attackStyle(cardId);
  const t = ctx.currentTime + 0.01;
  if (st.boss) bossSound(sfxBus!, t, st.boss);
  const v = voiceOf(cardId);
  if (v) v.attack(kitFor(sfxBus!), t + (st.boss ? 0.15 : 0));
  else kindSound(sfxBus!, t + (st.boss ? 0.15 : 0), st.kind, pitchOf(cardId));
}

/** A sawtooth gated `rate` times a second through a low-pass: an engine, a chainsaw, a drill, wings. */
function chop(out: AudioNode, at: number, dur: number, f0: number, f1: number, rate: number, vol: number, cutoff = 2000) {
  if (!ctx) return;
  if (out === sfxBus) {
    vol *= sfxLevel;
    f0 *= sfxPitch;
    f1 *= sfxPitch;
  }
  // In the effects: lifted out of the bass, gritty, and through a band instead of a low-pass (an engine's rasp, a
  // drill's whine, wings' buzz), never a low gated sawtooth.
  if (out === sfxBus) {
    let lift = 1;
    while (Math.min(f0, f1) * lift < 160) lift *= 2;
    f0 *= lift;
    f1 *= lift;
    cutoff = Math.max(cutoff, 2400);
  }
  const o = ctx.createOscillator();
  o.type = "sawtooth";
  o.frequency.setValueAtTime(f0, at);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + dur);
  const gate = ctx.createOscillator();
  gate.type = "square";
  gate.frequency.value = rate;
  const depth = ctx.createGain();
  depth.gain.value = 0.5;
  const g = ctx.createGain();
  g.gain.value = 0.5;
  gate.connect(depth).connect(g.gain);
  const f = ctx.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = cutoff;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(vol, at + 0.02);
  env.gain.setValueAtTime(vol, at + dur * 0.75);
  env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  if (out === sfxBus) {
    const grit = ctx.createWaveShaper();
    grit.curve = curveOf(3);
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 150;
    o.connect(g).connect(grit).connect(hp).connect(f).connect(env).connect(out);
  } else o.connect(g).connect(f).connect(env).connect(out);
  started(o).start(at);
  started(gate).start(at);
  o.stop(at + dur + 0.05);
  gate.stop(at + dur + 0.05);
}

/** The synth kit the characters' voices are played on (voices.ts), bound to an output. */
function kitFor(o: AudioNode): Kit {
  return {
    m: midi,
    v: (at, f, dur, wave, vol, to) => voice(o, at, f, dur, wave, vol, to),
    n: (at, dur, vol, freq, type, q) => hiss(o, at, dur, vol, freq, type, q),
    g: (at, dur, f0, f1, vol, wobble, cutoff) => growl(o, at, dur, f0, f1, vol, wobble, cutoff),
    t: (at, f, dur, wave, vol, opt) => tone(o, at, f, dur, wave, vol, opt),
    d: (kind, at, hard) => drum(o, kind, at, hard),
    chop: (at, dur, f0, f1, rate, vol, cutoff) => chop(o, at, dur, f0, f1, rate, vol, cutoff),
  };
}

/** A card KO'd, by how it falls. */
export function deathSound(cardId: string) {
  polish("death", () => deathSoundRaw(cardId));
}
function deathSoundRaw(cardId: string) {
  if (!ctx || !sfxGain || settings.sfx <= 0 || ctx.state !== "running") return;
  const o = sfxBus!;
  const t = ctx.currentTime + 0.01;
  const d: DeathKind = attackStyle(cardId).death;
  const p = pitchOf(cardId);
  if (d === "bomb") {
    bombSound();
  } else if (d === "explode") {
    hiss(o, t, 0.9, 0.55, 400, "lowpass");
    voice(o, t, 70, 0.8, "sine", 0.6, 30);
  } else if (d === "ghost") {
    voice(o, t, 900 * p, 0.8, "sine", 0.15, 200);
    voice(o, t, 905 * p, 0.8, "triangle", 0.08, 210);
  } else if (d === "wilt") {
    [72, 70, 67, 63, 60].forEach((n, k) => voice(o, t + k * 0.09, midi(n) * p, 0.14, "triangle", 0.15));
  } else if (d === "splash") {
    hiss(o, t, 0.4, 0.35, 900, "lowpass");
    for (let k = 0; k < 4; k++) voice(o, t + k * 0.07, (800 - k * 120) * p, 0.06, "sine", 0.15);
  } else if (d === "poof") {
    hiss(o, t, 0.35, 0.3, 1500, "bandpass", 0.5);
    voice(o, t, 600 * p, 0.12, "triangle", 0.15, 1200);
  } else {
    sfx("ko");
  }
}

// In development only: play any track from the console (and record samples), e.g. __nnMusic("sector:116:jungle").
if (import.meta.env?.DEV && typeof window !== "undefined") {
  const w = window as unknown as Record<string, unknown>;
  w.__nnMusic = setMusic;
  // The real main theme's clock, for checking the title animation against it: __nnTheme() is seconds, or null.
  w.__nnThemeSeek = (s: number) => themeEl && (themeEl.currentTime = s);
  w.__nnTheme = () => (themeEl ? { t: themeEl.currentTime, paused: themeEl.paused, state: mainTheme, songs: !!timer, wanted } : null);
  // And the sounds: __nnSfx.gene("tough-skin"), __nnSfx.card("ks-bs-80"), __nnSfx.slayer(), __nnSfx.bomb().
  queueMicrotask(() => (w.__nnSfx = { ui: sfx, gene: geneSound, card: cardSound, attack: attackSound, death: deathSound, slayer: slayerSound, bomb: bombSound, blast: blastSound }));
}

// ---- Genes, card abilities, SLAYER, the Bugadon bomb ----

/**
 * Each gene's own sound when it takes effect (owner, 2026-12-05: "read what they do, think about what they would sound
 * like"):
 * - Tough Skin: the blow glances off armour, a metal tink and a dull clank.
 * - Siphon: life drawn back in, a slurp rising into a heal chime.
 * - Defense Mechanism: spikes spring out, two quick shings and a zap back at the Attacker.
 * - Quick Reflex: a blur, a fast whoosh and a snapping counter.
 * - Focus: charging up, a rising tone and a critical "ding!".
 * - Hunter: the hunter's horn, and a coin of XP.
 * - Boost: a quick power-up arpeggio, AP back.
 * - Imposing: a low, menacing growl and a stomp that shakes the Lane.
 * - Digger: claws scraping, the earth swallowing them, a falling rumble.
 * - Genius: a light bulb, ding, and a computer's bleep.
 * - Flying: wings beating, a whoosh from above.
 * - Reach: a long stretch, a twang.
 * - Long Range: a sniper's ping and its echo down the Lane.
 * - Nimble: light quick footsteps.
 */
export function geneSound(gene: string) {
  polish("gene", () => geneSoundRaw(gene));
}
function geneSoundRaw(gene: string) {
  if (!ctx || !sfxGain || settings.sfx <= 0 || ctx.state !== "running") return;
  const o = sfxBus!;
  const t = ctx.currentTime + 0.01;
  switch (gene) {
    case "tough-skin":
      voice(o, t, 2200, 0.08, "square", 0.08, 1800);
      voice(o, t, 3300, 0.25, "triangle", 0.08);
      drum(o, "metal", t + 0.02);
      voice(o, t + 0.05, 140, 0.15, "square", 0.12, 90);
      break;
    case "siphon":
      tone(o, t, 300, 0.45, "saw", 0.06, { from: 900 });
      hiss(o, t, 0.4, 0.08, 1200, "bandpass", 3);
      [72, 76, 79].forEach((n, k) => voice(o, t + 0.4 + k * 0.05, midi(n), 0.16, "triangle", 0.18));
      break;
    case "defense-mechanism":
      for (let k = 0; k < 2; k++) {
        hiss(o, t + k * 0.08, 0.07, 0.25, 6500, "highpass");
        voice(o, t + k * 0.08, 2600, 0.06, "square", 0.08, 1400);
      }
      for (let k = 0; k < 5; k++) voice(o, t + 0.2 + k * 0.025, 900 + Math.random() * 1200, 0.03, "square", 0.08);
      break;
    case "quick-reflexes":
      hiss(o, t, 0.12, 0.25, 2500, "bandpass", 1.2);
      voice(o, t, 400, 0.12, "triangle", 0.15, 1600);
      voice(o, t + 0.14, 1800, 0.04, "square", 0.12);
      drum(o, "block", t + 0.15);
      break;
    case "focus":
      tone(o, t, midi(88), 0.4, "p25", 0.08, { from: midi(60) });
      voice(o, t + 0.42, midi(96), 0.5, "square", 0.1);
      voice(o, t + 0.42, midi(91), 0.5, "triangle", 0.15);
      hiss(o, t + 0.42, 0.1, 0.15, 7000, "highpass");
      break;
    case "hunter":
      growl(o, t, 0.25, 233, 247, 0.16, 5, 1800);
      growl(o, t + 0.24, 0.4, 311, 311, 0.16, 5, 2000);
      voice(o, t + 0.62, midi(88), 0.06, "square", 0.08);
      voice(o, t + 0.68, midi(95), 0.25, "square", 0.08);
      break;
    case "boost":
      [60, 64, 67, 72, 76].forEach((n, k) => voice(o, t + k * 0.035, midi(n + 12), 0.08, "square", 0.07));
      voice(o, t + 0.2, midi(91), 0.3, "triangle", 0.18);
      break;
    case "imposing":
      growl(o, t, 0.7, 90, 70, 0.3, 6, 700);
      drum(o, "kick", t + 0.35);
      drum(o, "low", t + 0.37);
      break;
    case "digger":
      for (let k = 0; k < 5; k++) hiss(o, t + k * 0.07, 0.06, 0.2, 1800 + k * 200, "bandpass", 1.5);
      voice(o, t + 0.3, 200, 0.45, "triangle", 0.25, 50);
      hiss(o, t + 0.3, 0.45, 0.2, 300, "lowpass");
      break;
    case "genius":
      voice(o, t, midi(84), 0.06, "square", 0.08);
      voice(o, t + 0.07, midi(96), 0.35, "triangle", 0.18);
      for (let k = 0; k < 4; k++) voice(o, t + 0.2 + k * 0.05, midi(84 + ((k * 5) % 12)), 0.04, "square", 0.05);
      break;
    case "flying":
      for (let k = 0; k < 3; k++) hiss(o, t + k * 0.12, 0.1, 0.25, 900, "bandpass", 0.8);
      voice(o, t + 0.35, 700, 0.3, "sine", 0.1, 300);
      break;
    case "reach":
      tone(o, t, 180, 0.3, "tri", 0.2, { from: 90 });
      voice(o, t + 0.3, 520, 0.2, "square", 0.08, 260);
      break;
    case "long-range":
      voice(o, t, 2400, 0.05, "square", 0.1, 800);
      voice(o, t + 0.25, 2400, 0.05, "square", 0.04, 800);
      voice(o, t + 0.5, 2400, 0.05, "square", 0.015, 800);
      break;
    case "nimble":
      for (let k = 0; k < 4; k++) drum(o, "high", t + k * 0.06, k % 2 === 0);
      break;
  }
}

/** SLAYER: a blade drawn three times through the air, a heavy blow, and a wet splat. */
export function slayerSound() {
  polish("slayer", () => slayerSoundRaw());
}
function slayerSoundRaw() {
  if (!ctx || !sfxGain || settings.sfx <= 0 || ctx.state !== "running") return;
  const o = sfxBus!;
  const t = ctx.currentTime + 0.01;
  for (let k = 0; k < 3; k++) {
    hiss(o, t + k * 0.11, 0.12, 0.35, 5000 - k * 800, "highpass");
    voice(o, t + k * 0.11, 3200 - k * 300, 0.1, "sawtooth", 0.05, 1200);
  }
  drum(o, "kick", t + 0.36);
  voice(o, t + 0.36, 70, 0.6, "sine", 0.6, 35);
  hiss(o, t + 0.4, 0.3, 0.35, 500, "lowpass");
  for (let k = 0; k < 4; k++) hiss(o, t + 0.45 + k * 0.05, 0.05, 0.15, 900 + Math.random() * 400, "bandpass", 2);
  [55, 52, 48].forEach((n, k) => voice(o, t + 0.5 + k * 0.12, midi(n), 0.3, "square", 0.08));
}

/** A Bugadon going off like a bomb in its Sector. */
export function bombSound() {
  polish("bomb", () => bombSoundRaw());
}
function bombSoundRaw() {
  if (!ctx || !sfxGain || settings.sfx <= 0 || ctx.state !== "running") return;
  const o = sfxBus!;
  const t = ctx.currentTime + 0.01;
  // The fuse, then the blast.
  hiss(o, t, 0.25, 0.08, 6000, "highpass");
  voice(o, t + 0.25, 1200, 0.05, "square", 0.15, 400);
  hiss(o, t + 0.28, 1.8, 0.7, 300, "lowpass");
  hiss(o, t + 0.28, 0.35, 0.5, 2500, "bandpass", 0.5);
  voice(o, t + 0.28, 90, 1.3, "sine", 0.8, 25);
  voice(o, t + 0.28, 60, 1.5, "square", 0.2, 25);
  for (let k = 0; k < 8; k++) hiss(o, t + 0.5 + Math.random() * 0.9, 0.05, 0.12, 2000 + Math.random() * 3000, "bandpass", 2);
}

/** An explosion at the end of an Attack (Zoe's ray gun, Alpha Bugadon). */
export function blastSound() {
  polish("blast", () => blastSoundRaw());
}
function blastSoundRaw() {
  if (!ctx || !sfxGain || settings.sfx <= 0 || ctx.state !== "running") return;
  const o = sfxBus!;
  const t = ctx.currentTime + 0.35;
  hiss(o, t, 0.9, 0.5, 450, "lowpass");
  voice(o, t, 110, 0.7, "sine", 0.55, 35);
  hiss(o, t, 0.15, 0.3, 3000, "bandpass", 0.6);
}

/** A quick bite of food: crunches and a swallow. */
function munch(o: AudioNode, t: number, crunches: number, freq = 900) {
  for (let k = 0; k < crunches; k++) hiss(o, t + k * 0.09, 0.05, 0.25, freq + Math.random() * 300, "lowpass");
  voice(o, t + crunches * 0.09 + 0.02, 300, 0.12, "triangle", 0.18, 160);
}
const chime = (o: AudioNode, t: number, notes: number[], gap = 0.06, wave: OscillatorType = "triangle", vol = 0.14) =>
  notes.forEach((n, k) => voice(o, t + k * gap, midi(n), 0.2, wave, vol));

/**
 * Each card's own sound, when it is Called or Played or one of its lines resolves (owner, 2026-12-05: "read every card
 * and make custom chiptune sound effects for each one"). Items, Foods, Events, Relics, the Transformation and the
 * Sectors each have theirs, from what the card is and does; the characters cry in their own voice (voices.ts).
 */
export function cardSound(cardId: string) {
  polish("card", () => cardSoundRaw(cardId));
}
function cardSoundRaw(cardId: string) {
  if (!ctx || !sfxGain || settings.sfx <= 0 || ctx.state !== "running") return;
  const o = sfxBus!;
  const t = ctx.currentTime + 0.01;
  const n = Number(/ks-bs-(\d+)/.exec(cardId)?.[1] ?? 0);
  switch (n) {
    // The Golden relics: a golden shimmer and the animal's voice.
    case 71: chime(o, t, [79, 84, 88, 91]); for (let k = 0; k < 3; k++) voice(o, t + 0.3 + k * 0.08, 500 + k * 150, 0.06, "sine", 0.1, 1100); return; // Fish: bubbles
    case 72: chime(o, t, [79, 84, 88, 91]); voice(o, t + 0.3, 2200, 0.35, "sawtooth", 0.05, 1400); for (let k = 0; k < 2; k++) hiss(o, t + 0.4 + k * 0.12, 0.1, 0.2, 900, "bandpass", 0.8); return; // Eagle: a screech, wings
    case 73: chime(o, t, [79, 84, 88, 91]); growl(o, t + 0.3, 0.25, 180, 140, 0.15, 14, 900); return; // Boar: a grunt
    case 74: chime(o, t, [79, 84, 88, 91]); tone(o, t + 0.3, midi(69), 0.9, "sine", 0.1, { from: midi(62), vib: 0.4 }); return; // Wolf: a howl
    case 75: chime(o, t, [79, 84, 88, 91]); voice(o, t + 0.3, 110, 1.2, "triangle", 0.3); voice(o, t + 0.3, 165, 1.2, "sine", 0.12); return; // Turtle: a slow gong
    case 76: hiss(o, t, 1.0, 0.12, 1500, "bandpass", 0.4); voice(o, t + 0.1, 98, 1.4, "triangle", 0.35); voice(o, t + 0.1, 147, 1.4, "sine", 0.15); return; // Swordhead's Arena: the crowd, a gong
    case 77: hiss(o, t, 0.06, 0.3, 3000, "highpass"); hiss(o, t + 0.1, 0.06, 0.3, 2600, "highpass"); [60, 67, 72, 79].forEach((m) => voice(o, t + 0.25, midi(m), 1.2, "sine", 0.1)); return; // Egg of Aeons: a crack, an ancient chord
    case 78: voice(o, t, 60, 1.0, "sawtooth", 0.06); voice(o, t + 0.5, 2000, 0.4, "square", 0.04, 4000); return; // Glaring Obelisk: a hum, a glare
    case 160: for (let k = 0; k < 3; k++) drum(o, "block", t + k * 0.14); chime(o, t + 0.45, [84, 88, 91, 96]); return; // The Last 3 Acorns: knock, knock, knock
    // Foods: crunches and swallows, then each one's flavour.
    case 80: munch(o, t, 4, 1100); chime(o, t + 0.45, [72, 76, 79, 84, 88]); return; // Kaiju Cookies: a big happy heal
    case 81: munch(o, t, 3, 1500); for (let k = 0; k < 3; k++) voice(o, t + 0.35 + k * 0.07, 600 + k * 120, 0.05, "sine", 0.08, 1200); return; // Bubble Crab Chips: crisp, and bubbles
    case 82: munch(o, t, 3, 700); tone(o, t + 0.35, midi(76), 0.5, "sine", 0.07, { from: midi(70), vib: 0.4 }); return; // Howler Bar: a little howl
    case 83: hiss(o, t, 0.4, 0.15, 2500, "bandpass", 1); munch(o, t + 0.3, 2); hiss(o, t + 0.55, 0.5, 0.15, 3500, "highpass"); return; // Spicy Swoodlez: a slurp, the sizzle of spice
    case 84: munch(o, t, 3, 600); [60, 64, 67, 72].forEach((m, k) => voice(o, t + 0.35 + k * 0.05, midi(m), 0.12, "square", 0.07)); return; // Shroom Burger: a power-up
    case 85: munch(o, t, 2); hiss(o, t + 0.25, 0.3, 0.2, 900, "lowpass"); voice(o, t + 0.5, midi(84), 0.2, "triangle", 0.15); return; // Clown Shark Taiyaki: a splash
    case 86: hiss(o, t, 0.5, 0.12, 4000, "highpass"); munch(o, t + 0.3, 4, 1000); chime(o, t + 0.75, [67, 72, 76, 79, 84], 0.07, "square", 0.07); return; // Fried Bubble Crab: the fryer, a fanfare
    // Items.
    case 87: tone(o, t, 300, 0.35, "saw", 0.05, { from: 120 }); drum(o, "metal", t + 0.35); voice(o, t + 0.36, 120, 0.2, "square", 0.15, 70); return; // Ralph's Arm: servos and a clank
    case 88: for (let k = 0; k < 2; k++) voice(o, t + k * 0.2, 1000, 0.08, "square", 0.08); hiss(o, t + 0.45, 0.15, 0.15, 3000, "bandpass", 1); return; // Med-kit: monitor beeps, a zip
    case 89: growl(o, t, 0.5, 330, 330, 0.18, 30, 3000); return; // Megaphone: a blare
    case 90: voice(o, t, 200, 0.3, "sine", 0.25, 90); growl(o, t + 0.3, 0.5, 220, 130, 0.2, 10, 1400); return; // Dino Blood: a gulp, a roar
    case 91: chime(o, t, [91, 95, 98, 103], 0.04, "square", 0.04); drum(o, "metal", t + 0.2); return; // Dragon Scale: scales clink
    case 92: hiss(o, t, 0.5, 0.2, 5500, "highpass"); return; // Snake Skin: a hiss
    case 93: drum(o, "kick", t); drum(o, "kick", t + 0.16); drum(o, "kick", t + 0.6); drum(o, "kick", t + 0.76); return; // Strong Heart: a heartbeat
    case 94: for (let k = 0; k < 4; k++) hiss(o, t + k * 0.1, 0.08, 0.2, 1000, "bandpass", 0.8); return; // Feather Wings: wingbeats
    case 95: drum(o, "block", t); drum(o, "block", t + 0.12); chime(o, t + 0.3, [67, 71, 74], 0.1, "triangle", 0.12); return; // Grandpa Acorn: knocks and an old tune
    case 96: hiss(o, t, 0.9, 0.3, 700, "lowpass"); tone(o, t, 600, 0.9, "saw", 0.04, { from: 100 }); return; // Rocket Pack: ignition
    case 97: tone(o, t, midi(84), 0.6, "sine", 0.08, { from: midi(72), vib: 0.6 }); voice(o, t + 0.2, midi(91), 0.3, "triangle", 0.06); return; // Zoe's Holo Ring: a hologram
    case 98: drum(o, "metal", t); drum(o, "kick", t); voice(o, t, 150, 0.3, "sine", 0.4, 60); drum(o, "metal", t + 0.2); return; // Dino Gauntlets: clang
    case 99: hiss(o, t, 0.15, 0.25, 6000, "highpass"); hiss(o, t + 0.18, 0.2, 0.25, 7000, "highpass"); voice(o, t + 0.2, 3000, 0.2, "triangle", 0.05); return; // Chef's Knife: sharpened, shing
    case 100: voice(o, t, 700, 0.7, "sawtooth", 0.06, 1100); hiss(o, t, 0.7, 0.1, 3500, "bandpass", 2); return; // Saw Blade: a buzzing saw
    case 101: tone(o, t, midi(84), 0.4, "p25", 0.07, { from: midi(60) }); chime(o, t + 0.4, [96, 91, 88, 84], 0.04, "sine", 0.1); return; // Belmonti's Scepter: a warp
    case 102: hiss(o, t, 0.5, 0.12, 2500, "bandpass", 0.5); for (let k = 0; k < 5; k++) voice(o, t + 0.1 + k * 0.07, 400 + Math.random() * 600, 0.05, "square", 0.04); return; // Chatterbox: radio chatter
    case 103: voice(o, t, 300, 0.05, "square", 0.2, 100); hiss(o, t + 0.05, 1.0, 0.25, 1200, "lowpass"); return; // Smoke Shell: a pop, smoke
    // Events.
    case 104: [0, 0.4, 0.7, 0.9, 1.05, 1.17].forEach((d) => drum(o, "kick", t + d)); tone(o, t + 0.5, midi(84), 0.7, "p25", 0.06, { from: midi(60) }); return; // Adrenaline Rush: the heart races
    case 105: for (let k = 0; k < 3; k++) hiss(o, t + k * 0.12, 0.08, 0.15, 3000, "bandpass", 1); for (let k = 0; k < 6; k++) voice(o, t + 0.4 + k * 0.05, midi(84 + ((k * 7) % 12)), 0.04, "square", 0.04); return; // Rampant Research: pages, typing
    case 106: tone(o, t, 80, 1.0, "saw", 0.06, { from: 1200 }); chime(o, t, [96, 91, 86, 79, 74], 0.15, "sine", 0.06); drum(o, "kick", t + 1.0); hiss(o, t + 1.0, 0.6, 0.3, 300, "lowpass"); return; // Cosmic Banishment: a portal swallows
    case 107: hiss(o, t, 0.06, 0.4, 2000, "bandpass", 0.8); hiss(o, t + 0.2, 0.3, 0.2, 1500, "bandpass", 1); chime(o, t + 0.35, [72, 79], 0.1, "square", 0.08); return; // Tag Team: a high five, a swap
    // Sectors: the place's own sound when its line fires.
    case 108: chime(o, t, [81, 84, 88, 93], 0.08, "sine", 0.1); return;
    case 109: for (let k = 0; k < 4; k++) voice(o, t + k * 0.06, midi(84 + ((k * 5) % 12)), 0.05, "square", 0.05); return;
    case 110: hiss(o, t, 0.05, 0.15, 4000, "bandpass", 2); voice(o, t + 0.06, midi(96), 0.6, "triangle", 0.12); return;
    case 111: drum(o, "metal", t); drum(o, "metal", t + 0.15); return;
    case 112: hiss(o, t, 0.25, 0.2, 2000, "bandpass", 2); hiss(o, t + 0.25, 0.1, 0.3, 6000, "highpass"); return;
    case 113: for (let k = 0; k < 5; k++) voice(o, t + k * 0.05, 2500 + Math.random() * 1500, 0.05, "triangle", 0.05); return;
    case 114: hiss(o, t, 0.8, 0.08, 1200, "bandpass", 0.6); chime(o, t + 0.2, [65, 69, 72], 0.12, "triangle", 0.12); return;
    case 115: voice(o, t, 700, 0.5, "sawtooth", 0.05, 1000); drum(o, "block", t + 0.5); return;
    case 116: hiss(o, t, 0.08, 0.35, 4000, "highpass"); hiss(o, t + 0.05, 1.2, 0.3, 180, "lowpass"); voice(o, t + 0.05, 55, 0.9, "sine", 0.25, 32); return;
    case 117: voice(o, t, 140, 0.09, "square", 0.08, 110); voice(o, t + 0.13, 150, 0.09, "square", 0.08, 115); hiss(o, t + 0.25, 0.3, 0.1, 600, "lowpass"); return;
    case 118: growl(o, t, 0.6, 70, 60, 0.12, 28, 400); hiss(o, t + 0.4, 0.1, 0.2, 5000, "highpass"); return;
    case 119: chime(o, t, [84, 91, 88, 96], 0.12, "sine", 0.08); return;
    case 120: for (let k = 0; k < 4; k++) voice(o, t + k * 0.05, 2600 + Math.random() * 1200, 0.05, "triangle", 0.05); for (let k = 0; k < 2; k++) voice(o, t + 0.3 + k * 0.18, 1900, 0.14, "triangle", 0.05, 1300); return;
    case 121: voice(o, t, midi(88), 1.2, "sine", 0.08); for (let k = 0; k < 3; k++) voice(o, t + 0.2 + k * 0.1, 500, 0.06, "sine", 0.06, 1100); return;
    case 122: hiss(o, t, 0.1, 0.4, 1200, "bandpass", 0.6); hiss(o, t + 0.1, 0.5, 0.25, 800, "lowpass"); return;
    case 123: tone(o, t, midi(84), 0.4, "tri", 0.12, { from: midi(96) }); voice(o, t + 0.4, 3000, 0.1, "square", 0.04); return;
    case 124: hiss(o, t, 0.1, 0.4, 5000, "highpass"); voice(o, t, 2600, 0.4, "triangle", 0.06, 1800); return;
    case 125: hiss(o, t, 1.0, 0.3, 200, "lowpass"); for (let k = 0; k < 4; k++) voice(o, t + k * 0.13, 90 - k * 10, 0.2, "sine", 0.3, 50); return;
    case 126: hiss(o, t, 0.08, 0.4, 4500, "highpass"); for (let k = 0; k < 6; k++) voice(o, t + k * 0.03, 800 + Math.random() * 1600, 0.03, "square", 0.06); hiss(o, t + 0.1, 1.0, 0.3, 160, "lowpass"); return;
    case 127: hiss(o, t, 1.0, 0.1, 600, "bandpass", 4); for (let k = 0; k < 4; k++) drum(o, "block", t + 0.2 + k * 0.08, k % 2 === 0); return;
    case 128: chime(o, t, [88, 95, 100, 107], 0.05, "sine", 0.08); return;
    case 129: voice(o, t, 2400, 0.06, "square", 0.08, 1200); voice(o, t + 0.1, 220, 0.35, "square", 0.06, 800); return;
    case 130: for (let k = 0; k < 14; k++) hiss(o, t + k * 0.022, 0.015, 0.12, 7000, "highpass"); hiss(o, t + 0.35, 0.4, 0.15, 5500, "highpass"); return;
  }
  // The characters: a cry in their own voice (voices.ts).
  const cry = voiceOf(cardId);
  if (cry) {
    cry.cry(kitFor(o), t);
    return;
  }
  const st = attackStyle(cardId);
  const p = pitchOf(cardId);
  switch (st.kind) {
    case "bite": case "slash": case "tackle": case "punch":
      growl(o, t, 0.3, 260 * p, 180 * p, 0.14, 10, 1500);
      break;
    case "zap": case "beam": case "shot":
      [0, 4, 7, 12].forEach((d, k) => voice(o, t + k * 0.04, midi(72 + d) * p, 0.06, "square", 0.06));
      break;
    case "flame":
      hiss(o, t, 0.35, 0.2, 800, "lowpass");
      growl(o, t, 0.3, 150 * p, 110 * p, 0.12, 16, 900);
      break;
    case "wave":
      for (let k = 0; k < 3; k++) voice(o, t + k * 0.07, (500 + k * 160) * p, 0.06, "sine", 0.12, 1000 * p);
      break;
    case "frost":
      chime(o, t, [88, 93, 98].map((m) => m + Math.round(12 * Math.log2(p))), 0.05, "triangle", 0.08);
      break;
    case "magic":
      chime(o, t, [76, 81, 84, 88].map((m) => m + Math.round(12 * Math.log2(p))), 0.05, "sine", 0.1);
      break;
    case "sting":
      growl(o, t, 0.35, 220 * p, 260 * p, 0.06, 45, 2500);
      break;
    case "quake":
      voice(o, t, 80 * p, 0.4, "sine", 0.4, 45);
      hiss(o, t, 0.3, 0.2, 220, "lowpass");
      break;
    case "sonic":
      voice(o, t, 1400 * p, 0.12, "square", 0.06, 2600 * p);
      break;
    case "wail":
      tone(o, t, 600 * p, 0.5, "sine", 0.09, { from: 800 * p, vib: 0.6 });
      break;
  }
  if (st.boss) growl(o, t + 0.2, 0.6, 140, 70, 0.2, 7, 900);
}
