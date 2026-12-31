/**
 * Each character's own voice (owner, 2026-12-05: "Does each card have its own unique sound effects that match the vibe
 * of the card? Look at what each card's art is and what it does. Zoe has a rocket launcher, Ralph has a chainsaw sword,
 * Rain Master plays a banjo, Voltaraptor is an electric dinosaur"). Two sounds a card: `attack`, when it Attacks, and
 * `cry`, when it is Called or one of its lines resolves. Each is written from the card's face: what the art shows it
 * holding or being, and what its printed lines do. An alternate art speaks with its card's voice.
 *
 * The sounds are put together from a small synth kit that audio.ts hands in (so this file holds no audio graph of its
 * own): notes, noise, growls, drums, and a gated "chop" for engines, drills and buzzing wings.
 */
import type { DrumKey, Wave } from "./songs";

export type Kit = {
  /** A MIDI note's frequency. */
  m: (n: number) => number;
  /** A note: from `f`, optionally sliding to `to`. */
  v: (at: number, f: number, dur: number, wave: OscillatorType, vol: number, to?: number) => void;
  /** Noise through a filter. */
  n: (at: number, dur: number, vol: number, freq?: number, type?: BiquadFilterType, q?: number) => void;
  /** A growl: a wobbling sawtooth through a low-pass (roars, horns, grunts). */
  g: (at: number, dur: number, f0: number, f1: number, vol: number, wobble?: number, cutoff?: number) => void;
  /** A chip note: pulse waves, vibrato, a slide in, a pluck. */
  t: (at: number, f: number, dur: number, wave: Wave, vol: number, o?: { vib?: number; from?: number; pluck?: boolean; uni?: number }) => void;
  d: (kind: DrumKey, at: number, hard?: boolean) => void;
  /** A sawtooth gated `rate` times a second, through a low-pass: engines, chainsaws, drills, wings. */
  chop: (at: number, dur: number, f0: number, f1: number, rate: number, vol: number, cutoff?: number) => void;
};
export type Voice = { attack: (k: Kit, t: number) => void; cry: (k: Kit, t: number) => void };

// ---- The instruments the voices are made of ----

const rnd = Math.random;
/** A chainsaw: the pull cord, then the engine revving up and the chain biting. */
function chainsaw(k: Kit, t: number, dur: number, vol = 0.32) {
  k.chop(t, dur, 62, 130, 30, vol, 2400);
  k.n(t, dur, vol * 0.45, 3200, "bandpass", 2.5);
  k.v(t, 420, dur, "sawtooth", vol * 0.12, 980);
}
/** A rocket: the thump of the tube, the fizz of the motor, its whistle across the table. */
function rocket(k: Kit, t: number) {
  k.d("kick", t);
  k.v(t, 900, 0.05, "square", 0.15, 200);
  k.n(t + 0.02, 0.5, 0.28, 1600, "bandpass", 0.5);
  k.n(t + 0.05, 0.45, 0.12, 6000, "highpass");
  k.v(t + 0.06, 2200, 0.42, "sine", 0.09, 900);
}
/** A banjo string plucked: bright, short, a little twang. */
function pluck(k: Kit, t: number, note: number, vol = 0.14) {
  k.t(t, k.m(note), 0.32, "saw", vol, { pluck: true });
  k.t(t, k.m(note + 12), 0.12, "p12", vol * 0.5, { pluck: true });
  k.n(t, 0.015, vol * 0.6, 4500, "highpass");
}
/** A run of banjo notes, `gap` apart. */
const banjo = (k: Kit, t: number, notes: number[], gap = 0.07, vol = 0.14) => notes.forEach((n, i) => pluck(k, t + i * gap, n, vol));
/** Electric crackle: `n` sparks and a hiss. */
function crackle(k: Kit, t: number, n: number, lo: number, hi: number, vol = 0.1) {
  for (let i = 0; i < n; i++) k.v(t + i * 0.028 + rnd() * 0.01, lo + rnd() * (hi - lo), 0.03, "square", vol);
  k.n(t, n * 0.03, vol * 1.6, 5500, "highpass");
}
/** A charge building: a rising hum. */
const charge = (k: Kit, t: number, from: number, to: number, dur: number, vol = 0.08, wave: Wave = "p25") => k.t(t, to, dur, wave, vol, { from, vib: 0.2 });
/** A roar from `f0` falling to `f1`. */
const roar = (k: Kit, t: number, dur: number, f0: number, f1: number, vol = 0.3, cutoff = 1300) => k.g(t, dur, f0, f1, vol, 8, cutoff);
/** Jaws snapping shut. */
function snap(k: Kit, t: number, f = 260, vol = 0.3) {
  k.v(t, f, 0.05, "square", vol * 0.8, f * 0.3);
  k.n(t, 0.06, vol, 1400, "lowpass");
}
/** A heavy blow landing. */
function thud(k: Kit, t: number, f = 140, vol = 0.55) {
  k.v(t, f, 0.2, "sine", vol, 45);
  k.n(t, 0.1, vol * 0.6, 900, "lowpass");
}
/** Air cut by something swung. */
const swish = (k: Kit, t: number, f = 2200, dur = 0.14, vol = 0.25) => k.n(t, dur, vol, f, "bandpass", 1.2);
/** A blade drawn or ringing. */
function shing(k: Kit, t: number, f = 3200, vol = 0.08) {
  k.n(t, 0.12, 0.25, 6500, "highpass");
  k.v(t + 0.02, f, 0.35, "triangle", vol, f * 0.97);
  k.v(t + 0.02, f * 1.5, 0.25, "sine", vol * 0.5);
}
/** Metal struck. */
function clang(k: Kit, t: number, f = 520, vol = 0.12) {
  k.v(t, f, 0.4, "square", vol, f * 0.98);
  k.v(t, f * 2.76, 0.3, "triangle", vol * 0.7);
  k.d("metal", t);
}
/** Bubbles rising. */
function bubbles(k: Kit, t: number, n: number, lo = 450, vol = 0.12) {
  for (let i = 0; i < n; i++) k.v(t + i * 0.06 + rnd() * 0.02, lo + rnd() * 300, 0.06, "sine", vol, lo * 2.2 + rnd() * 400);
}
/** Water thrown or crashing. */
function splash(k: Kit, t: number, vol = 0.3) {
  k.n(t, 0.45, vol, 900, "lowpass");
  k.n(t, 0.25, vol * 0.5, 3500, "bandpass", 0.6);
  bubbles(k, t + 0.1, 3, 600, vol * 0.4);
}
/** Wings beating. */
const wings = (k: Kit, t: number, n = 3, gap = 0.1, f = 900, vol = 0.22) => {
  for (let i = 0; i < n; i++) k.n(t + i * gap, gap * 0.9, vol, f, "bandpass", 0.8);
};
/** An insect's buzz. */
const buzz = (k: Kit, t: number, dur: number, f: number, vol = 0.12) => k.chop(t, dur, f, f * 1.08, 90, vol, 3500);
/** A bird or beast's screech. */
/** A fish's call: three notes, up and back down below where it began. */
function fishCall(k: Kit, t: number, f: number, vol: number, wave: OscillatorType) {
  k.v(t, f, 0.18, wave, vol, f * 1.05);
  k.v(t + 0.22, f * 1.19, 0.18, wave, vol);
  k.v(t + 0.44, f * 0.89, 0.42, wave, vol, f * 0.8);
}
function screech(k: Kit, t: number, f = 2000, dur = 0.35, vol = 0.07) {
  k.v(t, f, dur, "sawtooth", vol, f * 0.6);
  k.v(t, f * 1.01, dur, "square", vol * 0.5, f * 0.62);
}
/** A happy chip arpeggio. */
const arp = (k: Kit, t: number, notes: number[], gap = 0.05, wave: Wave = "p25", vol = 0.07, len = 0.1) => notes.forEach((n, i) => k.t(t + i * gap, k.m(n), len, wave, vol));
/** Crystal or glass ringing. */
const glass = (k: Kit, t: number, notes: number[], gap = 0.05, vol = 0.07) => notes.forEach((n, i) => k.v(t + i * gap, k.m(n), 0.5, "sine", vol));
/** A chirp or squeak, up then down. */
function chirp(k: Kit, t: number, f = 1200, vol = 0.08, wave: OscillatorType = "square") {
  k.v(t, f, 0.05, wave, vol, f * 1.6);
  k.v(t + 0.05, f * 1.6, 0.06, wave, vol * 0.8, f * 1.1);
}
/** A howl, musical. */
const howl = (k: Kit, t: number, note: number, dur = 1.0, vol = 0.1) => k.t(t, k.m(note), dur, "sine", vol, { from: k.m(note - 7), vib: 0.5 });
/** A bark. */
function bark(k: Kit, t: number, f = 420, vol = 0.18) {
  k.g(t, 0.12, f, f * 0.65, vol, 20, 2200);
  k.n(t, 0.06, vol * 0.6, 1500, "bandpass", 1);
}
/** A meow. */
function meow(k: Kit, t: number, f = 700, dur = 0.4, vol = 0.07) {
  k.t(t, f * 1.3, dur * 0.5, "tri", vol, { from: f });
  k.v(t + dur * 0.45, f * 1.3, dur * 0.55, "triangle", vol, f * 0.8);
}
/** A ghost's woo. */
const woo = (k: Kit, t: number, f = 600, dur = 0.8, vol = 0.09) => k.t(t, f * 0.7, dur, "sine", vol, { from: f * 1.2, vib: 0.8 });
/** Servo motors whirring. */
const servo = (k: Kit, t: number, dur = 0.25, f = 300, vol = 0.05) => k.v(t, f, dur, "sawtooth", vol, f * 2);
/** Slime: a wet, wobbling squelch. */
function squelch(k: Kit, t: number, f = 220, vol = 0.18) {
  k.t(t, f * 0.6, 0.25, "sine", vol, { from: f * 1.6, vib: 2 });
  k.n(t, 0.12, vol * 0.6, 700, "bandpass", 3);
}
/** Spines or darts flying. */
function spines(k: Kit, t: number, n: number, vol = 0.1) {
  for (let i = 0; i < n; i++) {
    k.n(t + i * 0.045, 0.04, vol * 1.5, 7000, "highpass");
    k.v(t + i * 0.045, 2600 + rnd() * 600, 0.04, "square", vol * 0.5, 900);
  }
}
/** Earth or stone breaking. */
function rubble(k: Kit, t: number, vol = 0.35) {
  k.n(t, 0.5, vol, 260, "lowpass");
  for (let i = 0; i < 5; i++) k.n(t + 0.05 + rnd() * 0.3, 0.04, vol * 0.5, 600 + rnd() * 800, "bandpass", 2);
}
/** A drill boring in. */
function drill(k: Kit, t: number, dur: number, vol = 0.18) {
  k.chop(t, dur, 180, 320, 55, vol, 3000);
  k.n(t, dur, vol * 0.5, 2400, "bandpass", 3);
}
/** Thunder: a crack and a long rumble. */
function thunder(k: Kit, t: number, vol = 0.3) {
  k.n(t, 0.08, vol, 4500, "highpass");
  k.n(t + 0.04, 1.1, vol, 170, "lowpass");
  k.v(t + 0.04, 58, 0.9, "sine", vol * 0.7, 32);
}
/** Rain on leaves. */
function rain(k: Kit, t: number, dur: number, vol = 0.06) {
  k.n(t, dur, vol, 5200, "highpass");
  for (let i = 0; i < 8; i++) k.v(t + rnd() * dur, 2200 + rnd() * 1800, 0.02, "sine", vol * 0.6);
}
/** Ice forming. */
function ice(k: Kit, t: number, vol = 0.1) {
  [91, 96, 98, 103].forEach((n, i) => k.v(t + i * 0.04, k.m(n), 0.3, "triangle", vol));
  k.n(t, 0.3, vol * 1.5, 7500, "highpass");
}
/** Fire whooshing. */
function fire(k: Kit, t: number, dur: number, vol = 0.35) {
  k.n(t, dur, vol, 650, "lowpass");
  k.g(t, dur, 85, 60, vol * 0.5, 18, 650);
  for (let i = 0; i < 4; i++) k.n(t + rnd() * dur, 0.02, vol * 0.4, 4000, "highpass");
}
/** A laser. */
const laser = (k: Kit, t: number, f = 1800, vol = 0.1) => {
  k.v(t, f, 0.22, "square", vol, f * 0.2);
  k.v(t, f * 1.01, 0.22, "sawtooth", vol * 0.6, f * 0.21);
};
/** A small explosion. */
function pop(k: Kit, t: number, vol = 0.4) {
  k.n(t, 0.5, vol, 450, "lowpass");
  k.v(t, 110, 0.4, "sine", vol, 35);
  k.n(t, 0.1, vol * 0.6, 2500, "bandpass", 0.6);
}
/** Static, a TV between channels. */
const staticNoise = (k: Kit, t: number, dur: number, vol = 0.1) => k.n(t, dur, vol, 3000, "bandpass", 0.3);
/** Wood knocked. */
const knock = (k: Kit, t: number, n = 1, gap = 0.12) => {
  for (let i = 0; i < n; i++) k.d("block", t + i * gap);
};
/** A fanfare on pulse waves. */
const fanfare = (k: Kit, t: number, notes: number[], gap = 0.1, vol = 0.08) => notes.forEach((n, i) => k.t(t + i * gap, k.m(n), i === notes.length - 1 ? 0.45 : gap * 0.9, "p25", vol, { uni: 12, vib: i === notes.length - 1 ? 0.3 : 0 }));

// ---- The sounds of each Sector, laid into its song (songs.ts `foley`) ----
// Owner, 2026-12-08, the Sector vibe chart: the songs should carry the place itself ("campfire crackling, woodland
// animals", "power tools, machines stuttering to life, explosions", "hand saw rhythm, chain build up, heavy log drops,
// OH!"). Each is short, made of the same kit, and played on the song's beat.
export const FOLEY = {
  // Belmonti's Arcanum: clockwork, the void, magic building things.
  tick: (k: Kit, t: number) => (k.v(t, 3200, 0.02, "square", 0.05), k.d("block", t, false)),
  tock: (k: Kit, t: number) => (k.v(t, 1900, 0.025, "square", 0.05), k.d("block", t, true)),
  tinker: (k: Kit, t: number) => (clang(k, t, 880, 0.05), servo(k, t + 0.12, 0.18, 420, 0.035), clang(k, t + 0.32, 1180, 0.04)),
  teleport: (k: Kit, t: number) => (k.n(t, 0.35, 0.12, 1800, "bandpass", 0.4), glass(k, t + 0.05, [84, 88, 91, 96, 100], 0.04, 0.05), k.v(t + 0.28, 260, 0.25, "sine", 0.12, 1400)),
  // An aether vent letting off: a hiss with a glassy whistle in it (its own, not Zoe's steam).
  aetherVent: (k: Kit, t: number) => (k.n(t, 0.45, 0.06, 4200, "bandpass", 1.5), k.v(t + 0.05, 2600, 0.4, "sine", 0.02, 3400)),
  voidHum: (k: Kit, t: number) => (k.v(t, 55, 1.6, "sine", 0.14, 52), k.v(t, 110.6, 1.6, "triangle", 0.05, 104)),
  // Cliffview Labs: the lab and the sea cliff.
  sonar: (k: Kit, t: number) => (k.v(t, 1320, 0.5, "sine", 0.07), k.v(t + 0.38, 1320, 0.4, "sine", 0.03)),
  printer: (k: Kit, t: number) => (k.chop(t, 0.45, 900, 1100, 38, 0.05, 4000), k.n(t, 0.45, 0.03, 3000, "bandpass", 2)),
  seaWind: (k: Kit, t: number) => (k.n(t, 2.2, 0.06, 700, "bandpass", 0.6), k.n(t + 0.6, 1.4, 0.04, 1300, "bandpass", 0.7)),
  // Cliffview Labs' experiment (owner, 2026-12-13: "move on to Cliffview Labs"; SONG_PLAN.md): the device charging, a
  // rising whine under a hum; and a test fizzling out, the charge sputtering and falling away.
  charge: (k: Kit, t: number) => (k.v(t, 180, 1.7, "sawtooth", 0.025, 1900), k.v(t, 90, 1.7, "sine", 0.06, 360), k.n(t + 1.2, 0.5, 0.04, 5000, "highpass")),
  fizzle: (k: Kit, t: number) => (k.chop(t, 0.9, 1400, 160, 22, 0.05, 2600), k.n(t, 1.1, 0.05, 1800, "bandpass", 0.8), k.v(t, 360, 1.2, "sine", 0.05, 60)),
  // The device firing: a beam tearing down from high, a crack of air, a thud through the cliff.
  beam: (k: Kit, t: number) => (k.v(t, 2400, 0.6, "sawtooth", 0.035, 300), k.n(t, 0.25, 0.08, 3500, "bandpass", 1.2), k.v(t, 70, 0.7, "sine", 0.14, 38)),
  // Dino Mart: the shop.
  doorChime: (k: Kit, t: number) => (k.v(t, k.m(88), 0.6, "sine", 0.08), k.v(t + 0.22, k.m(84), 0.8, "sine", 0.08)),
  register: (k: Kit, t: number) => (k.n(t, 0.12, 0.12, 2400, "bandpass", 1.5), k.v(t + 0.1, k.m(96), 0.5, "triangle", 0.07), k.v(t + 0.1, k.m(103), 0.4, "sine", 0.04)),
  dinoRoar: (k: Kit, t: number) => roar(k, t, 0.6, 240, 110, 0.2, 1400),
  // Zoe's Garage: power tools, machines coming to life, explosions.
  powerDrill: (k: Kit, t: number) => drill(k, t, 0.42, 0.13),
  engineStart: (k: Kit, t: number) => (k.chop(t, 0.18, 50, 70, 18, 0.16, 1200), k.chop(t + 0.3, 0.16, 52, 72, 20, 0.16, 1200), k.chop(t + 0.58, 0.7, 58, 120, 32, 0.18, 1800)),
  // An old diesel turning over for the first time in years (owner, 2026-12-08): the starter grinding, the engine
  // coughing and dying twice, then catching with a bang of black smoke and settling into a rough, lumpy idle.
  diesel: (k: Kit, t: number) => {
    // Deeper (owner, 2026-12-12: "The diesel in the beginning needs to be deeper, more like a real industrial engine"):
    // the starter grinds an octave lower, each turn thumps the block, and it catches into a big, lumpy idle.
    const crank = (at: number, n: number) => {
      for (let i = 0; i < n; i++) {
        k.chop(at + i * 0.24, 0.2, 24, 29, 8, 0.26, 600);
        k.v(at + i * 0.24, 55, 0.12, "sine", 0.12, 38);
        k.n(at + i * 0.24, 0.1, 0.05, 1100, "bandpass", 1.5);
      }
      k.v(at, 260, n * 0.24, "sawtooth", 0.025, 220);
    };
    crank(t, 4);
    k.chop(t + 1, 0.3, 22, 17, 9, 0.22, 500);
    crank(t + 1.45, 5);
    k.chop(t + 2.7, 0.35, 23, 18, 10, 0.24, 500);
    crank(t + 3.2, 3);
    pop(k, t + 3.95, 0.34);
    k.v(t + 3.95, 70, 0.5, "sine", 0.2, 32);
    k.chop(t + 4, 2.6, 19, 22, 11, 0.3, 700);
    k.n(t + 4, 2.4, 0.04, 600, "bandpass", 0.8);
  },
  // Zoe's shop at work (owner, 2026-12-12: "more shop tools"): an angle grinder biting and showering sparks, an impact
  // gun rattling a nut off, a hammer ringing on an anvil.
  grinder: (k: Kit, t: number) => {
    k.v(t, 2400, 1.1, "sawtooth", 0.018, 3100);
    k.chop(t, 1.1, 1200, 1500, 60, 0.05, 6000);
    for (let i = 0; i < 9; i++) k.n(t + 0.1 + i * 0.1, 0.06, 0.05, 7000, "highpass");
  },
  impactGun: (k: Kit, t: number) => (k.chop(t, 0.45, 70, 60, 28, 0.2, 3000), k.n(t, 0.45, 0.05, 2200, "bandpass", 2), k.chop(t + 0.6, 0.25, 70, 64, 30, 0.18, 3000)),
  anvil: (k: Kit, t: number) => (k.v(t, 1760, 0.6, "triangle", 0.06, 1740), k.v(t, 2637, 0.45, "sine", 0.04), k.n(t, 0.03, 0.18, 4000, "highpass"), k.d("metal", t, true)),
  // A machine press stamping, an industrial hit.
  press: (k: Kit, t: number) => (k.d("metal", t), k.v(t, 90, 0.18, "square", 0.12, 50), k.n(t, 0.08, 0.16, 5000, "highpass"), k.n(t + 0.06, 0.2, 0.06, 2500, "bandpass", 3)),
  steam: (k: Kit, t: number) => k.n(t, 0.5, 0.1, 6000, "highpass"),
  explosion: (k: Kit, t: number) => (pop(k, t, 0.42), rubble(k, t + 0.08, 0.2)),
  // Someone walking up to the fire, or past it, through dry leaves and twigs (the Restful Bonfire: friends and foes coming
  // and going).
  leafSteps: (k: Kit, t: number) => {
    for (let i = 0; i < 2; i++) {
      k.n(t + i * 0.34, 0.09, 0.07, 1700, "bandpass", 1.1);
      k.n(t + i * 0.34, 0.05, 0.06, 300, "lowpass");
      k.n(t + i * 0.34 + 0.05, 0.03, 0.03, 4200, "bandpass", 3);
    }
  },
  // Zoe's shop radio and her record (owner, 2026-12-13: Danger Days is what Zoe plays in the garage): the dial swept
  // through static until the station locks on; four sticks counting the band in; her rocket launcher, the whoosh and
  // the blast.
  radioTune: (k: Kit, t: number) => {
    for (let i = 0; i < 6; i++) k.n(t + i * 0.12, 0.1, 0.05, 900 + i * 500, "bandpass", 4);
    k.v(t, 600, 0.7, "sine", 0.02, 2600);
    k.v(t + 0.75, 1000, 0.05, "square", 0.02);
  },
  stick: (k: Kit, t: number) => (k.d("block", t, true), k.n(t, 0.02, 0.08, 3500, "highpass")),
  rocket: (k: Kit, t: number) => (k.n(t, 0.5, 0.12, 2400, "bandpass", 1.2), k.v(t, 300, 0.5, "sawtooth", 0.03, 1400), pop(k, t + 0.52, 0.45), rubble(k, t + 0.6, 0.22)),
  wrench: (k: Kit, t: number) => (k.chop(t, 0.22, 140, 140, 70, 0.1, 2600), k.chop(t + 0.28, 0.12, 140, 140, 70, 0.1, 2600)),
  // Hush Street Alley: crime in the shadows, things moving underground.
  steps: (k: Kit, t: number) => (k.n(t, 0.05, 0.12, 380, "lowpass"), k.n(t + 0.24, 0.05, 0.1, 340, "lowpass")),
  critter: (k: Kit, t: number) => (rnd() < 0.5 ? screech(k, t, 1700 + rnd() * 900, 0.3, 0.035) : (chirp(k, t, 1500, 0.04), chirp(k, t + 0.14, 1800, 0.035))),
  drip: (k: Kit, t: number) => k.v(t, 900 + rnd() * 300, 0.08, "sine", 0.05, 2100),
  // Street Top Marketplace: the market in the sun.
  coins: (k: Kit, t: number) => {
    for (let i = 0; i < 4; i++) k.v(t + i * 0.05 + rnd() * 0.02, 3800 + rnd() * 1400, 0.12, "triangle", 0.03);
  },
  // Restful Bonfire: the fire, the wood at night, people passing, a fight far off.
  fireCrackle: (k: Kit, t: number) => {
    k.n(t, 0.5, 0.025, 600, "lowpass");
    for (let i = 0; i < 5; i++) k.n(t + rnd() * 0.45, 0.012, 0.09, 3500 + rnd() * 2500, "highpass");
  },
  crickets: (k: Kit, t: number) => (k.chop(t, 0.22, 4300, 4300, 42, 0.022, 6000), k.chop(t + 0.36, 0.22, 4400, 4400, 42, 0.02, 6000)),
  frog: (k: Kit, t: number) => (k.chop(t, 0.16, 140, 120, 34, 0.12, 900), k.chop(t + 0.3, 0.12, 150, 130, 36, 0.1, 900)),
  owl: (k: Kit, t: number) => (k.v(t, 420, 0.28, "sine", 0.07, 380), k.v(t + 0.42, 430, 0.22, "sine", 0.06, 400), k.v(t + 0.7, 400, 0.5, "sine", 0.06, 360)),
  farBattle: (k: Kit, t: number) => (clang(k, t, 600, 0.025), clang(k, t + 0.3, 760, 0.02), k.v(t + 0.55, 70, 0.6, "sine", 0.1, 40)),
  // Hush Street Alley: a lighter flicked in the dark (its own sound, not Zoe's steam).
  lighter: (k: Kit, t: number) => (k.n(t, 0.04, 0.12, 5000, "bandpass", 2), k.n(t + 0.06, 0.6, 0.02, 1200, "bandpass", 1)),
  // Hunger's Edge Lumber Co. (owner, 2026-12-08: "hand saw rhythm, chain build up, heavy log drops, OH!").
  handSaw: (k: Kit, t: number) => (k.n(t, 0.22, 0.09, 2200, "bandpass", 3), k.n(t + 0.26, 0.2, 0.08, 1700, "bandpass", 3)),
  chainRev: (k: Kit, t: number) => (k.n(t, 0.08, 0.1, 1200, "bandpass", 2), chainsaw(k, t + 0.08, 1.1, 0.16)),
  // The chain build-up: a chainsaw pulled, catching and revving higher and harder over the break's four bars, cut dead
  // before the chorus drops.
  chainBuild: (k: Kit, t: number) => {
    k.n(t, 0.1, 0.12, 1200, "bandpass", 2);
    for (let i = 0; i < 6; i++) k.chop(t + 0.3 + i * 1.15, 1.1, 70 + i * 22, 90 + i * 26, 18 + i * 9, 0.06 + i * 0.022, 1400 + i * 500);
  },
  // An axe biting into a trunk to notch it: the bite, the wood's knock.
  axeBite: (k: Kit, t: number) => (k.n(t, 0.04, 0.14, 2600, "bandpass", 1.5), k.v(t, 330, 0.12, "triangle", 0.09, 240), k.n(t + 0.01, 0.1, 0.06, 500, "lowpass")),
  // A sledge knocking a steel wedge into the cut: a ringing tink over a dull knock.
  wedge: (k: Kit, t: number) => (k.v(t, 2350, 0.25, "triangle", 0.035), k.v(t, 3700, 0.15, "sine", 0.015), k.n(t, 0.05, 0.08, 700, "lowpass")),
  // The trunk groaning as the cut closes, slow and low, the fibres giving one by one.
  trunkCreak: (k: Kit, t: number) => (k.chop(t, 1.3, 70, 52, 14, 0.06, 600), k.n(t + 0.9, 0.15, 0.05, 1200, "bandpass", 3)),
  logDrop: (k: Kit, t: number) => (thud(k, t, 70, 0.5), rubble(k, t + 0.05, 0.12), k.n(t, 0.4, 0.06, 300, "lowpass")),
  // A tree coming down (owner, 2026-12-12: "Add a Tiiiimber with a tree crashing down"): the trunk creaking as it goes,
  // the rush of the fall, the ground-shaking thud and the branches settling.
  treeFall: (k: Kit, t: number) => {
    k.chop(t, 0.9, 95, 60, 22, 0.08, 700);
    k.n(t + 0.5, 0.9, 0.09, 1800, "bandpass", 0.6);
    k.n(t + 0.9, 0.5, 0.07, 700, "bandpass", 0.8);
    thud(k, t + 1.35, 52, 0.7);
    rubble(k, t + 1.4, 0.16);
    for (let i = 0; i < 6; i++) k.n(t + 1.5 + i * 0.09 + rnd() * 0.05, 0.08, 0.04, 2600 + rnd() * 1500, "bandpass", 2);
  },
  // Rain Master's Canopy ("killer banjo licks, storms, water falls, wind, lightning").
  rainfall: (k: Kit, t: number) => rain(k, t, 1.8, 0.05),
  waterfall: (k: Kit, t: number) => (k.n(t, 2.4, 0.05, 500, "lowpass"), k.n(t, 2.4, 0.025, 2400, "bandpass", 0.5)),
  wind: (k: Kit, t: number) => {
    for (let i = 0; i < 4; i++) k.n(t + i * 0.35, 0.7, 0.025, 400 + i * 220, "bandpass", 5);
  },
  thunderclap: (k: Kit, t: number) => (crackle(k, t, 6, 1500, 4000, 0.08), thunder(k, t + 0.05, 0.28)),
  // The storm's first warning: thunder rolling far off over the canopy, low and long, no crack.
  farThunder: (k: Kit, t: number) => (k.n(t, 2.2, 0.07, 160, "lowpass"), k.v(t, 48, 1.8, "sine", 0.06, 36)),
  // After the storm: the canopy shedding its water, big drops off the leaves onto the ones below.
  leafDrip: (k: Kit, t: number) => {
    for (let i = 0; i < 4; i++) k.v(t + i * 0.23 + rnd() * 0.08, 900 + rnd() * 700, 0.06, "sine", 0.03, 500 + rnd() * 300);
  },
  // Whispering Swamplands ("creepy, ethereal, calls from the dark echo").
  // The fog lifting at the end: a breath of air rising and opening, the swamp let go.
  fogLift: (k: Kit, t: number) => {
    for (let i = 0; i < 5; i++) k.n(t + i * 0.3, 0.9, 0.018, 500 * Math.pow(1.6, i), "bandpass", 3);
  },
  swampGlug: (k: Kit, t: number) => (bubbles(k, t, 3, 180, 0.08), k.v(t, 70, 0.3, "sine", 0.08, 50)),
  reeds: (k: Kit, t: number) => {
    for (let i = 0; i < 5; i++) k.n(t + i * 0.09 + rnd() * 0.04, 0.18, 0.025, 2600 + rnd() * 1500, "bandpass", 2);
  },
  mosquito: (k: Kit, t: number) => buzz(k, t, 0.8, 620, 0.02),
  // Owner, 2026-12-09: "add deep bull frogs, raven caws, spooky laughing". A bullfrog's slow, deep "jug-o-rum" (much
  // lower and slower than the Bonfire's frog).
  bullfrog: (k: Kit, t: number) => (k.chop(t, 0.45, 72, 58, 18, 0.15, 380), k.chop(t + 0.55, 0.38, 66, 52, 16, 0.13, 360), k.v(t, 52, 0.9, "sine", 0.05, 46)),
  // A raven's harsh "kraa", twice, from the dead trees.
  ravenCaw: (k: Kit, t: number) => (screech(k, t, 720, 0.26, 0.05), k.n(t, 0.24, 0.03, 900, "bandpass", 3), screech(k, t + 0.42, 660, 0.3, 0.045), k.n(t + 0.42, 0.28, 0.025, 850, "bandpass", 3)),
  // Laughter out in the fog: a cackle falling away, then its echo, quieter.
  // The Dark and Deep (owner, 2026-12-09: "always a bigger fish"): one fish call, three notes, an octave lower for each
  // bigger fish; the big one growls, the huge one shakes the deep.
  // Going under: the splash overhead, the rush of water closing, the sound of the air gone.
  goingUnder: (k: Kit, t: number) => (k.n(t, 0.25, 0.08, 1800, "bandpass", 0.7), k.n(t + 0.15, 1.4, 0.06, 380, "lowpass"), bubbles(k, t + 0.3, 5, 260, 0.04)),
  smallFish: (k: Kit, t: number) => fishCall(k, t, 880, 0.03, "sine"),
  midFish: (k: Kit, t: number) => fishCall(k, t, 440, 0.04, "triangle"),
  bigFish: (k: Kit, t: number) => (fishCall(k, t, 220, 0.05, "triangle"), k.g(t, 0.7, 110, 90, 0.05, 6, 500)),
  hugeFish: (k: Kit, t: number) => (fishCall(k, t, 110, 0.07, "sine"), k.g(t, 1.4, 55, 42, 0.09, 4, 300), k.v(t + 0.3, 40, 1.6, "sine", 0.14, 28), bubbles(k, t + 0.6, 6, 160, 0.06)),
  // A ship breaking up far overhead, muffled by the water.
  shipwreckFar: (k: Kit, t: number) => (k.n(t, 1.6, 0.08, 260, "lowpass"), k.chop(t + 0.2, 0.9, 90, 70, 20, 0.05, 500), bubbles(k, t + 0.7, 4, 200, 0.05)),
  // Swamp gas rising through the mud and breaking the surface (its own, not the Bonfire's frog).
  bogBelch: (k: Kit, t: number) => (k.chop(t, 0.35, 60, 45, 18, 0.1, 300), bubbles(k, t + 0.2, 2, 120, 0.05)),
  // Tangleroot Ravine: lost in the roots.
  twigSnap: (k: Kit, t: number) => (k.n(t, 0.02, 0.2, 3500, "highpass"), k.n(t + 0.03, 0.015, 0.12, 2500, "highpass")),
  rootCreak: (k: Kit, t: number) => k.chop(t, 0.6, 95, 80, 24, 0.06, 700),
  birdcall: (k: Kit, t: number) => (chirp(k, t, 2200, 0.04, "sine"), chirp(k, t + 0.12, 2600, 0.04, "sine"), chirp(k, t + 0.3, 1900, 0.035, "sine")),
  // Owner, 2026-12-09: "1 to 3 steps after a trip, though it often takes 3 or more steps to smooth out your stride and
  // return to a normal walking rhythm. A big dash with a trip and a big crash at the end". A trip: a scuff and a gasp,
  // two quick stumbling steps, then four steps whose gaps even out back to a walk.
  trip: (k: Kit, t: number) => {
    k.n(t, 0.09, 0.1, 700, "lowpass");
    k.n(t + 0.02, 0.06, 0.05, 2400, "bandpass", 2);
    k.v(t + 0.03, 260, 0.12, "triangle", 0.03, 380);
    for (const d of [0.12, 0.2, 0.46, 0.72, 1.0, 1.29]) {
      k.n(t + d, 0.05, 0.11, 360, "lowpass");
      k.n(t + d + 0.01, 0.02, 0.04, 3000, "highpass");
    }
  },
  // The ending: a dash, the steps coming faster and faster, a trip, and a crash into the roots.
  dashCrash: (k: Kit, t: number) => {
    let d = 0;
    for (let i = 0, gap = 0.3; i < 16; i++, gap = Math.max(0.11, gap * 0.9)) {
      k.n(t + d, 0.05, 0.1 + i * 0.004, 380, "lowpass");
      k.n(t + d + 0.01, 0.02, 0.04, 3000, "highpass");
      d += gap;
    }
    k.n(t + d, 0.1, 0.12, 700, "lowpass");
    k.v(t + d + 0.02, 300, 0.14, "triangle", 0.04, 520);
    const hit = t + d + 0.28;
    pop(k, hit, 0.5);
    rubble(k, hit + 0.05, 0.4);
    k.n(hit, 1.6, 0.08, 4500, "highpass");
    for (let i = 0; i < 6; i++) k.n(hit + 0.15 + rnd() * 0.6, 0.03, 0.12, 2500 + rnd() * 2500, "highpass");
  },
  // Something moving through the vines just off the trail.
  vineRustle: (k: Kit, t: number) => {
    for (let i = 0; i < 4; i++) k.n(t + i * 0.07 + rnd() * 0.03, 0.1, 0.03, 1800 + i * 400, "bandpass", 1.5);
  },
  // Grove of Silence: a compass spinning, gold motes, a chime in the still air.
  windChime: (k: Kit, t: number) => glass(k, t, [89, 93, 96, 100].sort(() => rnd() - 0.5), 0.14, 0.025),
  motes: (k: Kit, t: number) => {
    for (let i = 0; i < 4; i++) k.v(t + i * 0.11, 5200 + rnd() * 2000, 0.25, "sine", 0.01);
  },
  compassSpin: (k: Kit, t: number) => k.chop(t, 0.9, 1800, 2000, 30, 0.012, 5000),
  // Dock City Market ("fast paced market, things from around the world").
  // The tide slapping the pilings under the docks: a swell rising and washing back, twice.
  tide: (k: Kit, t: number) => (k.n(t, 1.6, 0.05, 450, "lowpass"), k.n(t + 0.5, 0.7, 0.025, 1800, "bandpass", 0.8), k.n(t + 1.9, 1.4, 0.04, 420, "lowpass")),
  gull: (k: Kit, t: number) => (k.v(t, 1500, 0.18, "triangle", 0.05, 1900), k.v(t + 0.2, 1600, 0.14, "triangle", 0.045, 2000), k.v(t + 0.36, 1700, 0.3, "triangle", 0.04, 1300)),
  shipBell: (k: Kit, t: number) => (clang(k, t, 1046, 0.05), clang(k, t + 0.5, 1046, 0.04)),
  haggle: (k: Kit, t: number) => {
    for (let i = 0; i < 4; i++) k.g(t + i * 0.17 + rnd() * 0.05, 0.13, 180 + rnd() * 160, 160 + rnd() * 160, 0.05, 6, 1500);
  },
  crateDrop: (k: Kit, t: number) => (thud(k, t, 110, 0.3), k.n(t, 0.06, 0.08, 1400, "bandpass", 2)),
  // Street Top Marketplace (one market day on the rooftops, 2026-12-15).
  // A canvas awning snapping open as a stall goes up.
  awning: (k: Kit, t: number) => (k.n(t, 0.08, 0.09, 850, "bandpass", 1.2), k.n(t + 0.1, 0.06, 0.06, 1150, "bandpass", 1.5)),
  // The breeze singing in the cables strung between the roofs: two thin, wavering tones in the air.
  cables: (k: Kit, t: number) => (k.v(t, 1320, 1.4, "sine", 0.012, 1390), k.v(t + 0.3, 1975, 1.1, "sine", 0.008, 1930), k.n(t, 1.4, 0.02, 1600, "bandpass", 6)),
  // A stall's hand bell rung on a sale, a bright ring and its overtone, then the cash box shut.
  stallBell: (k: Kit, t: number) => (k.v(t, 1760, 0.6, "sine", 0.05), k.v(t, 4224, 0.3, "sine", 0.015), k.n(t + 0.2, 0.07, 0.06, 1800, "bandpass", 2)),
  // A toast at the BAR sign: two bottles knocked together, low and hollow.
  toast: (k: Kit, t: number) => (k.v(t, 980, 0.25, "sine", 0.05), k.v(t + 0.02, 1240, 0.22, "sine", 0.04), k.n(t, 0.04, 0.04, 1500, "bandpass", 3)),
  // The Dark and Deep ("crashing ships over head sinking, monsters eating monsters, always a bigger fish").
  hullGroan: (k: Kit, t: number) => k.g(t, 1.8, 60, 48, 0.1, 3, 320),
  sinking: (k: Kit, t: number) => (k.n(t, 0.9, 0.12, 260, "lowpass"), k.v(t, 55, 1.2, "sine", 0.12, 35), bubbles(k, t + 0.3, 6, 200, 0.05)),
  chomp: (k: Kit, t: number) => (snap(k, t, 140, 0.22), squelch(k, t + 0.08, 120, 0.1)),
  biggerChomp: (k: Kit, t: number) => (k.v(t, 45, 0.6, "sine", 0.18, 30), snap(k, t, 90, 0.3), k.n(t, 0.5, 0.1, 200, "lowpass")),
  // The Dockside Kraken ("fighting the Kraken while drinking rum and singing").
  mugs: (k: Kit, t: number) => (k.v(t, 2300, 0.15, "triangle", 0.04), k.v(t + 0.03, 2650, 0.15, "triangle", 0.035), k.n(t, 0.05, 0.05, 3000, "bandpass", 2)),
  cannon: (k: Kit, t: number) => (pop(k, t, 0.3), k.v(t, 60, 0.5, "sine", 0.15, 35)),
  tentacle: (k: Kit, t: number) => (k.n(t, 0.12, 0.2, 900, "lowpass"), squelch(k, t + 0.04, 180, 0.12)),
  // Slippery Caverns: icicles, the cave breathing, something sliding past.
  icicle: (k: Kit, t: number) => ice(k, t, 0.03),
  caveWind: (k: Kit, t: number) => (k.n(t, 2, 0.04, 350, "bandpass", 6), k.v(t, 180, 2, "sine", 0.015, 200)),
  slide: (k: Kit, t: number) => (k.n(t, 0.5, 0.06, 1500, "bandpass", 1), k.v(t, 900, 0.5, "triangle", 0.025, 300)),
  iceCrack: (k: Kit, t: number) => (k.n(t, 0.03, 0.18, 4000, "highpass"), k.v(t, 2400, 0.25, "sine", 0.03, 800)),
  // Northstar Barrier: the wall's horn, its banners, the beacon, the gale off the Tundra.
  warHorn: (k: Kit, t: number) => k.g(t, 1.2, 110, 110, 0.12, 2, 900),
  flagFlap: (k: Kit, t: number) => {
    for (let i = 0; i < 5; i++) k.n(t + i * 0.13, 0.08, 0.05, 900, "bandpass", 1);
  },
  gust: (k: Kit, t: number) => {
    for (let i = 0; i < 3; i++) k.n(t + i * 0.4, 1.0, 0.035, 250 + i * 150, "bandpass", 2);
  },
  beacon: (k: Kit, t: number) => (k.v(t, k.m(79), 1.4, "sine", 0.03), k.v(t, k.m(86), 1.4, "sine", 0.02)),
  // Rockslide Pass: a ride through, stones loosening, the luck of the dice.
  hooves: (k: Kit, t: number) => {
    for (const d of [0, 0.09, 0.2, 0.29]) {
      k.n(t + d, 0.05, 0.2, 700, "lowpass");
      k.v(t + d, 130, 0.06, "sine", 0.14, 70);
    }
  },
  pebbles: (k: Kit, t: number) => {
    for (let i = 0; i < 6; i++) k.n(t + i * 0.06 + rnd() * 0.04, 0.02, 0.05, 2000 + rnd() * 1500, "bandpass", 3);
  },
  rockslide: (k: Kit, t: number) => (rubble(k, t, 0.3), rubble(k, t + 0.25, 0.25), k.v(t, 45, 1.2, "sine", 0.12, 30)),
  dice: (k: Kit, t: number) => {
    for (let i = 0; i < 5; i++) k.n(t + i * 0.07, 0.015, 0.12, 2800, "bandpass", 4);
    k.d("block", t + 0.4, true);
  },
  // Lightning Jaw Chasm ("last lightning strikes, sudden drops, falls into oblivion").
  lightning: (k: Kit, t: number) => (k.n(t, 0.06, 0.25, 5000, "highpass"), crackle(k, t + 0.03, 8, 1200, 5000, 0.07), thunder(k, t + 0.15, 0.22)),
  rumble: (k: Kit, t: number) => (k.v(t, 40, 1.6, "sine", 0.12, 32), k.n(t, 1.6, 0.05, 150, "lowpass")),
  fall: (k: Kit, t: number) => k.v(t, 1800, 1.4, "sine", 0.04, 120),
  // Drakkenspear Peak ("epic march up the mountain side"): boots in the snow, old bones, an eagle, snow coming down.
  snowCrunch: (k: Kit, t: number) => (k.n(t, 0.09, 0.08, 1600, "bandpass", 1), k.n(t + 0.3, 0.09, 0.07, 1500, "bandpass", 1)),
  boneRattle: (k: Kit, t: number) => {
    for (let i = 0; i < 5; i++) k.v(t + i * 0.05, 700 + rnd() * 300, 0.04, "triangle", 0.05);
  },
  eagle: (k: Kit, t: number) => screech(k, t, 2400, 0.6, 0.04),
  avalanche: (k: Kit, t: number) => (k.n(t, 2.5, 0.08, 300, "lowpass"), rubble(k, t + 0.5, 0.15), k.v(t, 38, 2.5, "sine", 0.1, 30)),
  // Gemstone Oasis ("fortune tellers, merchants, glistening water and glistening gems bring travelers").
  gemGlint: (k: Kit, t: number) => (k.v(t, k.m(100), 0.3, "sine", 0.025), k.v(t + 0.06, k.m(107), 0.4, "sine", 0.02)),
  ripple: (k: Kit, t: number) => {
    for (let i = 0; i < 3; i++) k.v(t + i * 0.15, 500 + i * 90, 0.12, "sine", 0.04, 800 + i * 90);
  },
  camelBells: (k: Kit, t: number) => {
    for (let i = 0; i < 3; i++) clang(k, t + i * 0.23, 1500 + i * 130, 0.02);
  },
  crystalBall: (k: Kit, t: number) => (k.t(t, k.m(84), 1.2, "sine", 0.03, { vib: 0.8 }), k.n(t, 1, 0.02, 2500, "bandpass", 8)),
  // Spiny Gardens: cactus spines, an "ouch", a rattlesnake.
  // A careful step on hot sand and grit, the weight set down slowly.
  sandStep: (k: Kit, t: number) => (k.n(t, 0.12, 0.05, 2600, "bandpass", 1.2), k.n(t + 0.04, 0.1, 0.04, 500, "lowpass")),
  prick: (k: Kit, t: number) => spines(k, t, 3, 0.05),
  rattle: (k: Kit, t: number) => {
    for (let i = 0; i < 18; i++) k.n(t + i * 0.05, 0.03, 0.04, 6000, "highpass");
  },
  // Serpent's Ruins: the snake, the stone door, the sand, the scarabs.
  hiss: (k: Kit, t: number) => k.n(t, 0.9, 0.06, 7000, "highpass"),
  stoneDoor: (k: Kit, t: number) => (k.chop(t, 1.2, 60, 55, 16, 0.08, 500), k.n(t, 1.2, 0.04, 400, "lowpass")),
  sandGust: (k: Kit, t: number) => k.n(t, 1.6, 0.04, 3500, "bandpass", 0.8),
  scarabs: (k: Kit, t: number) => {
    for (let i = 0; i < 8; i++) k.n(t + i * 0.04 + rnd() * 0.03, 0.01, 0.06, 4500, "bandpass", 6);
  },
} satisfies Record<string, (k: Kit, t: number) => void>;
export type FoleyKey = keyof typeof FOLEY;

// ---- The characters, by card number ----

const V: Record<number, Voice> = {
  // Ralph Branch: a chainsaw sword (art). The cord pulled, the saw revving, the chain biting.
  1: {
    attack: (k, t) => {
      k.n(t, 0.12, 0.15, 1200, "bandpass", 2);
      chainsaw(k, t + 0.1, 0.55);
      shing(k, t + 0.6, 2600, 0.05);
    },
    cry: (k, t) => {
      k.chop(t, 0.5, 55, 60, 14, 0.2, 1400);
      fanfare(k, t + 0.35, [67, 72], 0.1, 0.06);
    },
  },
  // Mugi: a slime in an armoured exo suit with glowing fists. Servos, a charged fist, the slime inside sloshing.
  2: {
    attack: (k, t) => {
      servo(k, t, 0.18, 260);
      charge(k, t, 300, 900, 0.18, 0.06);
      thud(k, t + 0.2, 160, 0.6);
      squelch(k, t + 0.3, 200, 0.1);
    },
    cry: (k, t) => {
      squelch(k, t, 240, 0.16);
      servo(k, t + 0.2, 0.2, 350);
    },
  },
  // Amos Saurus: green lightning energy, "Dino's in my blood". Lightning gathered, a dino's shout, a crack.
  3: {
    attack: (k, t) => {
      charge(k, t, 200, 1200, 0.2, 0.06, "saw");
      crackle(k, t + 0.15, 8, 700, 2000, 0.1);
      roar(k, t + 0.2, 0.35, 340, 200, 0.18, 2000);
      thunder(k, t + 0.35, 0.15);
    },
    cry: (k, t) => {
      crackle(k, t, 4, 900, 1800, 0.06);
      arp(k, t + 0.1, [64, 67, 71, 76], 0.05);
    },
  },
  // Vincen: a long coat, a spider's web, spiked knuckles. A web shot, then a spiked fist.
  4: {
    attack: (k, t) => {
      k.n(t, 0.08, 0.2, 5000, "highpass");
      k.v(t, 600, 0.1, "triangle", 0.1, 1800);
      thud(k, t + 0.15, 170, 0.45);
      k.d("metal", t + 0.15, false);
    },
    cry: (k, t) => {
      for (let i = 0; i < 2; i++) {
        k.n(t + i * 0.12, 0.06, 0.15, 5000, "highpass");
        k.v(t + i * 0.12, 700, 0.07, "triangle", 0.08, 1900);
      }
    },
  },
  // Leroy: a brawler wearing Triceratops skulls; Fire with Fire. Bones clack, a haymaker, flames on it.
  5: {
    attack: (k, t) => {
      knock(k, t, 2, 0.06);
      thud(k, t + 0.14, 120, 0.65);
      fire(k, t + 0.14, 0.4, 0.2);
    },
    cry: (k, t) => {
      k.g(t, 0.25, 160, 120, 0.2, 10, 1100);
      knock(k, t + 0.2, 2, 0.08);
    },
  },
  // Zoe Branch: a rocket launcher (art). Fired, the rocket whistles across; the explosion is drawn and heard on the target.
  6: {
    attack: (k, t) => rocket(k, t),
    cry: (k, t) => {
      k.v(t, 400, 0.04, "square", 0.15, 200);
      k.d("metal", t + 0.08, false);
      k.v(t + 0.2, 1500, 0.06, "square", 0.06);
      k.v(t + 0.3, 1500, 0.06, "square", 0.06);
      k.v(t + 0.4, 2000, 0.15, "square", 0.06);
    },
  },
  // Kaya: hurls purple rock crystals. A crystal shimmer and stone smashing.
  7: {
    attack: (k, t) => {
      glass(k, t, [86, 90, 93], 0.04, 0.06);
      swish(k, t + 0.1, 1200, 0.15, 0.2);
      rubble(k, t + 0.25, 0.35);
    },
    cry: (k, t) => glass(k, t, [81, 86, 90, 93, 98], 0.05, 0.06),
  },
  // Belmonti: a magic scepter and a green vortex. The vortex spun up, and it swallows.
  8: {
    attack: (k, t) => {
      k.t(t, 1400, 0.45, "p12", 0.06, { from: 200, vib: 1.5 });
      k.n(t, 0.5, 0.15, 900, "bandpass", 4);
      k.v(t + 0.45, 90, 0.4, "sine", 0.4, 40);
    },
    cry: (k, t) => {
      arp(k, t, [72, 79, 84, 91, 96], 0.045, "p12", 0.06);
      k.n(t, 0.3, 0.08, 1500, "bandpass", 5);
    },
  },
  // Chikinhead: a chicken chef leaping with a wooden spoon. A squawk, a flying kick, the spoon bonks.
  9: {
    attack: (k, t) => {
      k.v(t, 900, 0.08, "square", 0.08, 1400);
      k.v(t + 0.08, 1300, 0.12, "square", 0.07, 800);
      swish(k, t + 0.1, 1800, 0.15);
      knock(k, t + 0.28, 2, 0.07);
    },
    cry: (k, t) => {
      for (let i = 0; i < 3; i++) k.v(t + i * 0.1, 800 + i * 60, 0.07, "square", 0.07, 1300);
      k.v(t + 0.32, 1400, 0.2, "square", 0.07, 700);
    },
  },
  // Gordon Bleu: a Fishdon chef with tentacles. A wet tentacle slap and the frying pan.
  10: {
    attack: (k, t) => {
      k.n(t, 0.1, 0.35, 1100, "lowpass");
      squelch(k, t, 300, 0.12);
      clang(k, t + 0.15, 380, 0.12);
    },
    cry: (k, t) => {
      bubbles(k, t, 5, 300, 0.1);
      k.g(t, 0.3, 120, 140, 0.1, 22, 600);
    },
  },
  // Udoni: a slime chef in a mech suit, kitchen tools in every hand. Servos and a clatter of cutlery.
  11: {
    attack: (k, t) => {
      servo(k, t, 0.15, 400);
      for (let i = 0; i < 4; i++) k.v(t + 0.15 + i * 0.05, 2500 + rnd() * 1500, 0.08, "triangle", 0.07);
      k.d("metal", t + 0.18);
      k.d("metal", t + 0.3, false);
    },
    cry: (k, t) => {
      squelch(k, t, 300, 0.12);
      k.v(t + 0.25, 3000, 0.4, "triangle", 0.07);
    },
  },
  // Ziegler: a robot detective with a glowing cube. It computes, and the cube fires.
  12: {
    attack: (k, t) => {
      arp(k, t, [84, 79, 88], 0.04, "sq", 0.04, 0.04);
      laser(k, t + 0.14, 1500, 0.09);
      servo(k, t + 0.14, 0.2, 220, 0.05);
    },
    cry: (k, t) => {
      arp(k, t, [84, 72, 88, 76, 91], 0.06, "sq", 0.05, 0.05);
    },
  },
  // Zara Deena: a biologist with a crystal ball and bubbles. Bubbles stream out and pop on the target.
  13: {
    attack: (k, t) => {
      bubbles(k, t, 6, 500, 0.12);
      for (let i = 0; i < 3; i++) k.n(t + 0.35 + i * 0.05, 0.03, 0.2, 3000, "bandpass", 2);
    },
    cry: (k, t) => {
      k.t(t, k.m(84), 0.6, "sine", 0.07, { vib: 0.6 });
      bubbles(k, t + 0.1, 3, 600, 0.08);
    },
  },
  // Waggz: a dino dog; Piercing. Two barks and a bite that goes through.
  14: {
    attack: (k, t) => {
      bark(k, t, 480);
      bark(k, t + 0.14, 520);
      snap(k, t + 0.3, 320);
    },
    cry: (k, t) => {
      bark(k, t, 520, 0.14);
      k.t(t + 0.18, 900, 0.3, "tri", 0.05, { from: 1300 });
    },
  },
  // Lenny: a white snake; Demolishing Strike. A hiss, then a lightning-fast strike.
  15: {
    attack: (k, t) => {
      k.n(t, 0.3, 0.15, 6000, "highpass");
      swish(k, t + 0.28, 3000, 0.06, 0.3);
      snap(k, t + 0.33, 300, 0.35);
    },
    cry: (k, t) => {
      for (let i = 0; i < 10; i++) k.n(t + i * 0.025, 0.018, 0.07, 7000, "highpass");
      k.n(t + 0.25, 0.35, 0.1, 6000, "highpass");
    },
  },
  // Lily (Boss): a Venus flytrap. Jaws snap three times.
  16: {
    attack: (k, t) => {
      for (let i = 0; i < 3; i++) snap(k, t + i * 0.12, 220 - i * 20, 0.3);
      squelch(k, t + 0.35, 160, 0.12);
    },
    cry: (k, t) => {
      k.n(t, 0.4, 0.15, 3000, "highpass");
      snap(k, t + 0.35, 200, 0.25);
    },
  },
  // Asterex (Boss): a dino with an asteroid for a shell. A meteor's whistle and its impact.
  17: {
    attack: (k, t) => {
      k.v(t, 2400, 0.4, "sine", 0.08, 300);
      k.n(t, 0.4, 0.15, 2000, "bandpass", 1);
      pop(k, t + 0.4, 0.5);
      rubble(k, t + 0.45, 0.3);
    },
    cry: (k, t) => roar(k, t, 0.6, 220, 90, 0.3, 1200),
  },
  // Big Daddy Battleship (Boss): a shark Modder with a cigar. Its guns: three cannon blasts.
  18: {
    attack: (k, t) => {
      for (let i = 0; i < 3; i++) pop(k, t + i * 0.15, 0.35);
    },
    cry: (k, t) => {
      k.g(t, 1.0, 73, 70, 0.35, 0.8, 500);
      k.g(t, 1.0, 110, 106, 0.22, 0.8, 600);
    },
  },
  // King Regulos (Boss): a kaiju of blue flame; Primal Roar. Its breath charges, then blue fire pours out.
  19: {
    attack: (k, t) => {
      charge(k, t, 100, 1600, 0.35, 0.06, "saw");
      crackle(k, t + 0.1, 6, 1000, 2500, 0.06);
      fire(k, t + 0.35, 0.6, 0.35);
    },
    cry: (k, t) => roar(k, t, 0.9, 160, 70, 0.4, 1100),
  },
  // The Dawn Tree (Boss): Rejuvenate. The light of the tree swells; its roots crack the ground.
  20: {
    attack: (k, t) => {
      [60, 67, 72, 76].forEach((n) => k.t(t, k.m(n), 0.6, "tri", 0.06, { vib: 0.2 }));
      k.g(t + 0.3, 0.4, 70, 55, 0.15, 25, 400);
      rubble(k, t + 0.5, 0.25);
    },
    cry: (k, t) => {
      k.g(t, 0.5, 80, 60, 0.12, 22, 450);
      glass(k, t + 0.2, [79, 84, 88], 0.08, 0.06);
    },
  },
  // Alpha Horned Fly (Boss): a red stag beetle. A diving buzz, its pincers clamp.
  21: {
    attack: (k, t) => {
      buzz(k, t, 0.35, 160, 0.14);
      k.v(t, 600, 0.35, "sawtooth", 0.04, 300);
      clang(k, t + 0.35, 700, 0.06);
      knock(k, t + 0.42);
    },
    cry: (k, t) => buzz(k, t, 0.6, 140, 0.15),
  },
  // Dawntree Guardian: a little knight with acorn sprites; Piercing. A tiny sword thrust, acorns knocking.
  22: {
    attack: (k, t) => {
      shing(k, t, 3800, 0.06);
      k.v(t + 0.12, 2000, 0.05, "square", 0.08, 600);
      knock(k, t + 0.2, 3, 0.06);
    },
    cry: (k, t) => fanfare(k, t, [72, 76, 79, 84], 0.08, 0.06),
  },
  // Peanut the Runt: a bone club, an egg-shell helmet, lightning. The club swung down, thunder with it.
  23: {
    attack: (k, t) => {
      swish(k, t, 900, 0.2, 0.25);
      thud(k, t + 0.18, 110, 0.6);
      knock(k, t + 0.18);
      thunder(k, t + 0.22, 0.14);
    },
    cry: (k, t) => roar(k, t, 0.3, 520, 380, 0.14, 2600),
  },
  // Sabregryph: a white griffin with a mace on its tail. A screech, wings, the mace.
  24: {
    attack: (k, t) => {
      screech(k, t, 2200, 0.3);
      wings(k, t + 0.1, 2, 0.1);
      thud(k, t + 0.32, 150, 0.5);
      k.d("metal", t + 0.32, false);
    },
    cry: (k, t) => screech(k, t, 2400, 0.45, 0.08),
  },
  // Bell Dragon: a dragon with a scarf and a great bell. The bell is rung.
  25: {
    attack: (k, t) => {
      swish(k, t, 1500, 0.12);
      [67, 79, 86].forEach((n, i) => k.v(t + 0.1, k.m(n), 1.2 - i * 0.3, i ? "sine" : "triangle", 0.12 - i * 0.03));
      k.v(t + 0.1, k.m(79) * 2.76, 0.5, "sine", 0.03);
    },
    cry: (k, t) => {
      for (let i = 0; i < 3; i++) k.v(t + i * 0.09, k.m(91 + i * 2), 0.35, "triangle", 0.06);
    },
  },
  // Truth Seeker: a jungle god with a gear for an eye, and lightning. The gear turns, the eye hums, lightning falls.
  26: {
    attack: (k, t) => {
      for (let i = 0; i < 5; i++) k.v(t + i * 0.05, 1500, 0.02, "square", 0.05);
      k.t(t + 0.1, 110, 0.4, "saw", 0.05, { vib: 0.3 });
      thunder(k, t + 0.35, 0.25);
    },
    cry: (k, t) => {
      [43, 50, 55].forEach((n) => k.t(t, k.m(n), 0.9, "tri", 0.1, { vib: 0.2 }));
      for (let i = 0; i < 4; i++) k.v(t + 0.1 + i * 0.12, 1500, 0.02, "square", 0.04);
    },
  },
  // Dragon of Aeons: an ancient dragon of white cloud. A wind gust and a chord older than the world.
  27: {
    attack: (k, t) => {
      k.n(t, 0.7, 0.2, 600, "bandpass", 1.5);
      [36, 43, 48, 55, 60].forEach((n) => k.t(t + 0.15, k.m(n), 0.8, "saw", 0.04, { vib: 0.15 }));
      roar(k, t + 0.2, 0.6, 200, 90, 0.2, 900);
    },
    cry: (k, t) => [48, 55, 60, 67].forEach((n, i) => k.t(t + i * 0.08, k.m(n), 1.0, "tri", 0.07, { vib: 0.3 })),
  },
  // Rain Master: a frog-like god playing a banjo in the rain clouds; Rainsong. A banjo lick, rain, thunder.
  28: {
    attack: (k, t) => {
      banjo(k, t, [67, 71, 74, 79, 76, 74], 0.065);
      rain(k, t + 0.1, 0.6);
      thunder(k, t + 0.45, 0.2);
    },
    cry: (k, t) => {
      banjo(k, t, [62, 67, 71, 74], 0.08, 0.12);
      k.v(t + 0.4, 140, 0.09, "square", 0.08, 110);
      k.v(t + 0.52, 150, 0.09, "square", 0.08, 115);
    },
  },
  // Grand Azura: a white serpent of ice. A freezing breath, ice cracking over the target.
  29: {
    attack: (k, t) => {
      k.n(t, 0.5, 0.2, 7000, "highpass");
      k.n(t, 0.5, 0.12, 1200, "bandpass", 2);
      ice(k, t + 0.3, 0.1);
      for (let i = 0; i < 3; i++) k.n(t + 0.5 + i * 0.06, 0.03, 0.2, 5000, "highpass");
    },
    cry: (k, t) => {
      k.n(t, 0.4, 0.1, 6500, "highpass");
      glass(k, t + 0.1, [93, 98, 103], 0.06, 0.05);
    },
  },
  // Sword Head: a rock golem with a sword through its head. Stone grinding, a huge blade.
  30: {
    attack: (k, t) => {
      k.g(t, 0.3, 65, 55, 0.15, 30, 400);
      swish(k, t + 0.2, 1000, 0.22, 0.3);
      shing(k, t + 0.35, 2000, 0.07);
      thud(k, t + 0.35, 90, 0.5);
    },
    cry: (k, t) => {
      rubble(k, t, 0.2);
      k.v(t + 0.1, 1800, 0.5, "triangle", 0.04);
    },
  },
  // Beta 3: a mecha hydra with fire and lightning heads; the roll decides how hard. Each head fires in turn.
  31: {
    attack: (k, t) => {
      laser(k, t, 1600, 0.09);
      fire(k, t + 0.15, 0.3, 0.25);
      crackle(k, t + 0.35, 6, 800, 2200, 0.08);
    },
    cry: (k, t) => {
      k.g(t, 0.45, 200, 120, 0.18, 40, 1800);
      arp(k, t + 0.1, [60, 59, 60, 59], 0.05, "sq", 0.04, 0.04);
    },
  },
  // Molediga: a purple mole with drill horns. The drill bores in.
  32: {
    attack: (k, t) => {
      drill(k, t, 0.5);
      rubble(k, t + 0.4, 0.25);
    },
    cry: (k, t) => {
      chirp(k, t, 1100, 0.06);
      drill(k, t + 0.15, 0.25, 0.1);
    },
  },
  // Gamma Bat: "deadly high-frequency shockwaves" (flavour), a Stun on 5 or 6. Screeching rings.
  33: {
    attack: (k, t) => {
      for (let i = 0; i < 4; i++) k.v(t + i * 0.08, 2600, 0.1, "square", 0.08, 3600);
      k.v(t, 4200, 0.4, "sine", 0.05, 3000);
      k.n(t + 0.3, 0.15, 0.15, 6000, "highpass");
    },
    cry: (k, t) => {
      for (let i = 0; i < 3; i++) k.v(t + i * 0.14, 3800, 0.03, "square", 0.06 - i * 0.015);
    },
  },
  // Tsunomigator: an alligator riding an icy wave; its ENTER turns the Sector to Water. The wave crashes, the jaws.
  34: {
    attack: (k, t) => {
      k.n(t, 0.6, 0.35, 700, "lowpass");
      k.n(t + 0.1, 0.4, 0.15, 3000, "bandpass", 0.5);
      snap(k, t + 0.45, 200, 0.35);
    },
    cry: (k, t) => {
      k.n(t, 0.3, 0.12, 4000, "highpass");
      bubbles(k, t + 0.15, 3, 250, 0.1);
    },
  },
  // Power Porpoise: a flexing muscle dolphin ("FLEX!"). Dolphin clicks, a body slam, a splash.
  35: {
    attack: (k, t) => {
      for (let i = 0; i < 4; i++) k.v(t + i * 0.035, 2800, 0.02, "square", 0.06);
      thud(k, t + 0.2, 130, 0.55);
      splash(k, t + 0.22, 0.25);
    },
    cry: (k, t) => {
      k.t(t, 2400, 0.25, "sine", 0.07, { from: 1600, vib: 1 });
      k.g(t + 0.3, 0.15, 220, 200, 0.15, 4, 1500);
    },
  },
  // Kangoroh: a red boxing kangaroo; "LET'S GET READY TO CRUMBLE!". A one-two and the ring bell.
  36: {
    attack: (k, t) => {
      thud(k, t, 170, 0.45);
      thud(k, t + 0.12, 140, 0.6);
      k.v(t + 0.3, k.m(88), 0.6, "triangle", 0.08);
      k.v(t + 0.3, k.m(88) * 2.4, 0.4, "sine", 0.03);
    },
    cry: (k, t) => {
      for (let i = 0; i < 3; i++) k.v(t + i * 0.12, k.m(88), 0.25, "triangle", 0.07);
    },
  },
  // Voltaraptor: an electric dinosaur ("Shockingly clever"). Charged jaws: crackle, a bite, the arc.
  37: {
    attack: (k, t) => {
      crackle(k, t, 7, 900, 2600, 0.1);
      snap(k, t + 0.2, 340, 0.3);
      k.chop(t + 0.2, 0.3, 120, 90, 60, 0.12, 4000);
    },
    cry: (k, t) => {
      chirp(k, t, 1500, 0.06);
      crackle(k, t + 0.1, 4, 1200, 2400, 0.06);
    },
  },
  // Tankylosaurus: an armoured shell with a club; Volley from Above. A shell lobbed high, landing on everyone.
  38: {
    attack: (k, t) => {
      k.v(t, 600, 0.45, "sine", 0.08, 2000);
      k.v(t + 0.45, 2000, 0.25, "sine", 0.06, 500);
      pop(k, t + 0.7, 0.45);
    },
    cry: (k, t) => {
      clang(k, t, 180, 0.1);
      k.g(t + 0.1, 0.4, 110, 90, 0.15, 6, 800);
    },
  },
  // Scytheratops: a Worker Dino from the lumberyards with a scythe horn. A swing and wood split.
  39: {
    attack: (k, t) => {
      swish(k, t, 1800, 0.2, 0.3);
      shing(k, t + 0.15, 2800, 0.05);
      knock(k, t + 0.2, 2, 0.05);
    },
    cry: (k, t) => k.g(t, 0.5, 130, 110, 0.18, 4, 900),
  },
  // Bugadon: a bug dino with a glowing bulb, known to blow (its fall is a bomb). Chittering, a bite, the bulb hums.
  40: {
    attack: (k, t) => {
      for (let i = 0; i < 5; i++) k.v(t + i * 0.035, 1600 + rnd() * 400, 0.025, "square", 0.05);
      snap(k, t + 0.2, 280, 0.25);
      k.t(t + 0.2, 110, 0.4, "sine", 0.08, { vib: 1 });
    },
    cry: (k, t) => {
      for (let i = 0; i < 6; i++) k.v(t + i * 0.04, 1700 + rnd() * 500, 0.025, "square", 0.05);
      k.n(t + 0.25, 0.3, 0.06, 6000, "highpass");
    },
  },
  // Hammerdactyl: a pterosaur with a hammer for a head, kept at the Repair Shop. Wings and an anvil's clang.
  41: {
    attack: (k, t) => {
      wings(k, t, 2, 0.1);
      clang(k, t + 0.22, 440, 0.12);
      thud(k, t + 0.22, 160, 0.4);
    },
    cry: (k, t) => {
      screech(k, t, 1700, 0.3, 0.06);
      clang(k, t + 0.3, 660, 0.06);
    },
  },
  // Cactuarnasaur: a cactus dino that cannot be Passed. Spines fired, a roar.
  42: {
    attack: (k, t) => {
      spines(k, t, 6);
      roar(k, t + 0.2, 0.4, 260, 150, 0.2, 1500);
    },
    cry: (k, t) => {
      for (let i = 0; i < 8; i++) k.n(t + i * 0.03, 0.02, 0.08, 6000, "highpass");
      k.g(t + 0.2, 0.35, 180, 140, 0.16, 8, 1100);
    },
  },
  // Dino Wolf: a pack hunter that grows stronger with other Dinos. A howl to the pack, then the bite.
  43: {
    attack: (k, t) => {
      howl(k, t, 69, 0.35, 0.08);
      k.g(t + 0.3, 0.15, 300, 200, 0.18, 14, 1800);
      snap(k, t + 0.4, 280, 0.32);
    },
    cry: (k, t) => howl(k, t, 67, 1.0, 0.1),
  },
  // Meowdew: a blue-spotted cat; Charge Up gains 3 power. Charging, then a splash-pounce.
  44: {
    attack: (k, t) => {
      charge(k, t, 400, 1600, 0.25, 0.06);
      swish(k, t + 0.25, 2000, 0.1);
      splash(k, t + 0.3, 0.2);
    },
    cry: (k, t) => meow(k, t, 800, 0.45, 0.08),
  },
  // Nomkey: an ape with a keyhole on its belly, a bait-robber. "Ook ook", and keys jangling.
  45: {
    attack: (k, t) => {
      for (let i = 0; i < 2; i++) k.g(t + i * 0.12, 0.1, 330, 420, 0.13, 20, 1800);
      thud(k, t + 0.25, 180, 0.4);
      for (let i = 0; i < 4; i++) k.v(t + 0.3 + i * 0.04, 4200 + rnd() * 800, 0.06, "triangle", 0.04);
    },
    cry: (k, t) => {
      for (let i = 0; i < 2; i++) k.g(t + i * 0.12, 0.1, 330, 420, 0.13, 20, 1800);
      k.g(t + 0.26, 0.3, 400, 600, 0.12, 10, 2000);
    },
  },
  // Televine: a vine with a TV for a head; Channel Surf. Static, the click of channels, a jingle.
  46: {
    attack: (k, t) => {
      staticNoise(k, t, 0.3, 0.15);
      k.v(t + 0.3, 1960, 0.15, "square", 0.05);
      crackle(k, t + 0.3, 4, 600, 1500, 0.06);
      k.n(t + 0.45, 0.06, 0.2, 2000, "bandpass", 1);
    },
    cry: (k, t) => {
      for (let i = 0; i < 3; i++) {
        k.d("block", t + i * 0.1, false);
        staticNoise(k, t + i * 0.1 + 0.02, 0.06, 0.08);
      }
      arp(k, t + 0.35, [76, 81, 85], 0.06, "p12", 0.06);
    },
  },
  // Bubble Crab: claws snapping, bubbles; it heals when it falls or is Released.
  47: {
    attack: (k, t) => {
      knock(k, t, 2, 0.08);
      snap(k, t + 0.18, 400, 0.25);
      bubbles(k, t + 0.2, 4, 600, 0.1);
    },
    cry: (k, t) => {
      bubbles(k, t, 5, 500, 0.1);
      knock(k, t + 0.3);
    },
  },
  // Sand Turtle: a cactus on a sandy shell; Stun on 5-6. Sand thrown and a heavy shell.
  48: {
    attack: (k, t) => {
      k.n(t, 0.35, 0.2, 3500, "bandpass", 0.4);
      thud(k, t + 0.3, 100, 0.55);
    },
    cry: (k, t) => k.t(t, 110, 0.7, "tri", 0.15, { vib: 0.3 }),
  },
  // Scorpion Cactus: a cactus with a stinger ("AGHH!! GET IT OFF OF ME!!"). The tail rattles and stings.
  49: {
    attack: (k, t) => {
      for (let i = 0; i < 6; i++) k.n(t + i * 0.03, 0.02, 0.1, 6500, "highpass");
      k.v(t + 0.2, 2800, 0.06, "square", 0.1, 700);
      k.v(t + 0.26, 180, 0.08, "sine", 0.3, 80);
    },
    cry: (k, t) => {
      k.n(t, 0.35, 0.1, 6000, "highpass");
      k.v(t + 0.1, 1800, 0.25, "square", 0.04, 2600);
    },
  },
  // KuKu Goblin: digs pits as traps; DIG deals AOE Damage. Scraping, then a trap snaps.
  50: {
    attack: (k, t) => {
      for (let i = 0; i < 4; i++) k.n(t + i * 0.06, 0.05, 0.2, 1700 + i * 200, "bandpass", 1.5);
      k.v(t + 0.28, 800, 0.05, "square", 0.15, 200);
      knock(k, t + 0.3);
      k.n(t + 0.3, 0.25, 0.2, 300, "lowpass");
    },
    cry: (k, t) => {
      for (let i = 0; i < 5; i++) k.v(t + i * 0.06, 900 + (i % 2) * 400, 0.05, "square", 0.05);
    },
  },
  // Agobo: a little grey sprite on the brink of a social structure. A headbutt, a gurgle.
  51: {
    attack: (k, t) => {
      swish(k, t, 1200, 0.1, 0.15);
      thud(k, t + 0.1, 200, 0.4);
      chirp(k, t + 0.2, 500, 0.06, "triangle");
    },
    cry: (k, t) => {
      k.v(t, 300, 0.1, "triangle", 0.12, 450);
      k.v(t + 0.12, 450, 0.15, "triangle", 0.12, 280);
    },
  },
  // Traccoon: rolls into a ball at speed; ENTER deals AOE Damage. Rolling, then the crash.
  52: {
    attack: (k, t) => {
      k.chop(t, 0.35, 70, 120, 18, 0.15, 900);
      thud(k, t + 0.35, 120, 0.5);
      rubble(k, t + 0.37, 0.15);
    },
    cry: (k, t) => {
      for (let i = 0; i < 4; i++) k.v(t + i * 0.05, 1100 + rnd() * 400, 0.04, "triangle", 0.06);
    },
  },
  // Pöhm: a little ghost under a jar ("Spooky"). A wail, and the jar rattles.
  53: {
    attack: (k, t) => {
      woo(k, t, 600, 0.6);
      knock(k, t + 0.4, 2, 0.05);
    },
    cry: (k, t) => woo(k, t, 700, 0.7, 0.08),
  },
  // Pitterpat: "deadly by the dozen", a paw-shaped critter. A patter of tiny feet, scratch.
  54: {
    attack: (k, t) => {
      for (let i = 0; i < 6; i++) k.d("high", t + i * 0.04, i % 2 === 0);
      k.n(t + 0.25, 0.1, 0.2, 3000, "highpass");
    },
    cry: (k, t) => chirp(k, t, 1600, 0.05, "triangle"),
  },
  // Prowlumbra: a shadowy predator; Piercing, evasive in City Sectors. It slips out of the dark and slashes.
  55: {
    attack: (k, t) => {
      k.n(t, 0.3, 0.12, 400, "bandpass", 3);
      for (let i = 0; i < 2; i++) swish(k, t + 0.25 + i * 0.07, 3500, 0.08, 0.3);
    },
    cry: (k, t) => k.g(t, 0.5, 90, 85, 0.15, 25, 500),
  },
  // Acorn Hydra: many heads in an acorn shell, stronger for each Acorn Hydra. Bite after bite.
  56: {
    attack: (k, t) => {
      for (let i = 0; i < 3; i++) snap(k, t + i * 0.09, 380 - i * 40, 0.22);
      knock(k, t + 0.3);
    },
    cry: (k, t) => {
      for (let i = 0; i < 3; i++) chirp(k, t + i * 0.07, 900 + i * 200, 0.05);
    },
  },
  // Garden Sprites: little flower sprites; Regen heals. Petals flurry, a sweet chime.
  57: {
    attack: (k, t) => {
      k.n(t, 0.3, 0.1, 2500, "bandpass", 1);
      glass(k, t + 0.1, [84, 88, 91, 96], 0.04, 0.06);
    },
    cry: (k, t) => {
      for (let i = 0; i < 4; i++) k.v(t + i * 0.06, k.m(88 + (i % 2) * 4), 0.08, "triangle", 0.07);
    },
  },
  // Canoppi: a leafy beast with a fruit on its tail; SLAYER draws 2. Leaves rustle, a chomp.
  58: {
    attack: (k, t) => {
      k.n(t, 0.25, 0.15, 3500, "bandpass", 0.6);
      swish(k, t + 0.2, 2600, 0.08);
      snap(k, t + 0.28, 300, 0.25);
    },
    cry: (k, t) => {
      chirp(k, t, 1000, 0.06);
      k.n(t + 0.1, 0.2, 0.1, 3500, "bandpass", 0.6);
    },
  },
  // Crocopossum: a marsupial monster carrying its young ("if you've seen one…"). A hiss, little squeaks, a bite.
  59: {
    attack: (k, t) => {
      k.n(t, 0.25, 0.15, 5000, "highpass");
      for (let i = 0; i < 3; i++) k.v(t + 0.1 + i * 0.05, 2000 + i * 200, 0.04, "square", 0.04);
      snap(k, t + 0.3, 240, 0.3);
    },
    cry: (k, t) => {
      for (let i = 0; i < 4; i++) k.v(t + i * 0.06, 1800 + rnd() * 600, 0.05, "square", 0.05, 2400);
    },
  },
  // Misthowler: "glassy howls haunting on a cold night". A musical howl and cold mist.
  60: {
    attack: (k, t) => {
      howl(k, t, 76, 0.5, 0.09);
      k.n(t + 0.2, 0.4, 0.12, 6500, "highpass");
      ice(k, t + 0.4, 0.07);
    },
    cry: (k, t) => howl(k, t, 76, 0.9, 0.1),
  },
  // Misthowler Pack: the whole pack howls together; Stun on 5-6.
  61: {
    attack: (k, t) => {
      [72, 76, 79].forEach((n, i) => howl(k, t + i * 0.06, n, 0.6, 0.07));
      k.n(t + 0.3, 0.4, 0.15, 6500, "highpass");
      thud(k, t + 0.5, 120, 0.35);
    },
    cry: (k, t) => [69, 72, 76, 79].forEach((n, i) => howl(k, t + i * 0.1, n, 1.0, 0.06)),
  },
  // Horned Fly: a dragonfly with a horn; the others deal +1. A darting buzz and a jab.
  62: {
    attack: (k, t) => {
      buzz(k, t, 0.25, 320, 0.1);
      k.v(t + 0.25, 2600, 0.05, "square", 0.1, 900);
    },
    cry: (k, t) => buzz(k, t, 0.4, 300, 0.1),
  },
  // Vox: a fox-like spirit of ice and lightning; Piercing, hits two others. Crackling frost and a yip.
  63: {
    attack: (k, t) => {
      chirp(k, t, 1400, 0.06);
      crackle(k, t + 0.1, 5, 1500, 3500, 0.08);
      ice(k, t + 0.25, 0.07);
    },
    cry: (k, t) => {
      chirp(k, t, 1500, 0.06);
      chirp(k, t + 0.12, 1700, 0.05);
    },
  },
  // Smandergeist: a pink ghost that Reflects Attacks and Respawns. A mirror shimmer and a cheeky "boo".
  64: {
    attack: (k, t) => {
      k.t(t, k.m(91), 0.4, "sine", 0.06, { from: k.m(79), vib: 1 });
      woo(k, t + 0.2, 500, 0.5, 0.1);
    },
    cry: (k, t) => {
      for (let i = 0; i < 3; i++) k.t(t + i * 0.1, k.m(84 - i * 2), 0.12, "tri", 0.07, { vib: 1 });
    },
  },
  // Blitzen: a deer of snow and ice; Evasive. Sleigh-bell jingle and a charge.
  65: {
    attack: (k, t) => {
      for (let i = 0; i < 6; i++) k.v(t + i * 0.03, 5000 + rnd() * 2000, 0.05, "triangle", 0.04);
      k.n(t + 0.1, 0.25, 0.15, 1200, "bandpass", 0.6);
      thud(k, t + 0.33, 150, 0.45);
    },
    cry: (k, t) => {
      for (let i = 0; i < 8; i++) k.v(t + i * 0.04, 5000 + rnd() * 2000, 0.05, "triangle", 0.035);
    },
  },
  // Catana: a cat that slices any Food in sight, with a blade tail. A katana draw and a clean cut.
  66: {
    attack: (k, t) => {
      shing(k, t, 3600, 0.07);
      swish(k, t + 0.15, 4500, 0.07, 0.35);
      k.n(t + 0.22, 0.08, 0.15, 900, "lowpass");
    },
    cry: (k, t) => {
      meow(k, t, 900, 0.3, 0.07);
      shing(k, t + 0.3, 4000, 0.03);
    },
  },
  // Kittersnat: a cat in a sack hood that eats the target's Food. Pounce, munch.
  67: {
    attack: (k, t) => {
      swish(k, t, 1500, 0.1);
      for (let i = 0; i < 3; i++) k.n(t + 0.15 + i * 0.08, 0.05, 0.22, 1000 + rnd() * 300, "lowpass");
      k.v(t + 0.42, 300, 0.12, "triangle", 0.15, 160);
    },
    cry: (k, t) => meow(k, t, 500, 0.4, 0.06),
  },
  // Elecko: a gecko with a strange effect on devices; it Destroys an Artifact or Mod. A zap and a short circuit.
  68: {
    attack: (k, t) => {
      crackle(k, t, 6, 1000, 2600, 0.09);
      k.v(t + 0.2, 1200, 0.25, "square", 0.06, 60);
      k.n(t + 0.3, 0.2, 0.1, 2500, "bandpass", 1);
    },
    cry: (k, t) => {
      k.v(t, 1600, 0.06, "square", 0.06, 2600);
      crackle(k, t + 0.06, 3, 1800, 3000, 0.05);
    },
  },
  // Purreocelium: a fungus cat; an Enemy that enters is held at 0 move. Spores puffed, a purr.
  69: {
    attack: (k, t) => {
      for (let i = 0; i < 3; i++) k.n(t + i * 0.1, 0.12, 0.18, 1200, "bandpass", 0.5);
      k.g(t + 0.3, 0.35, 60, 55, 0.12, 25, 400);
    },
    cry: (k, t) => k.g(t, 0.6, 55, 52, 0.14, 24, 380),
  },
  // Yokey: an egg critter that latches on ("did I just step in it?"). The shell cracks and it bounces on.
  70: {
    attack: (k, t) => {
      k.n(t, 0.04, 0.3, 3000, "highpass");
      k.v(t + 0.08, 220, 0.3, "square", 0.06, 900);
      squelch(k, t + 0.3, 300, 0.1);
    },
    cry: (k, t) => {
      k.n(t, 0.04, 0.25, 3000, "highpass");
      chirp(k, t + 0.06, 1300, 0.06, "triangle");
    },
  },
  // Big Red: Mugi's mech form. A rocket punch: the jet, the steel fist landing.
  79: {
    attack: (k, t) => {
      k.n(t, 0.3, 0.25, 1200, "bandpass", 0.5);
      k.v(t, 300, 0.3, "sawtooth", 0.06, 900);
      thud(k, t + 0.3, 120, 0.65);
      clang(k, t + 0.3, 300, 0.1);
    },
    cry: (k, t) => {
      k.t(t, 600, 0.6, "saw", 0.06, { from: 80 });
      k.d("metal", t + 0.6);
      k.d("kick", t + 0.62);
      k.g(t + 0.65, 0.5, 160, 120, 0.2, 10, 1000);
    },
  },
  // Light Marin: an ape of light that shorts out every device; Disables Artifacts and Mods. Electric chatter.
  131: {
    attack: (k, t) => {
      for (let i = 0; i < 3; i++) k.g(t + i * 0.08, 0.07, 500, 650, 0.1, 30, 2500);
      crackle(k, t + 0.2, 6, 1200, 3000, 0.08);
      k.v(t + 0.4, 900, 0.2, "square", 0.05, 80);
    },
    cry: (k, t) => crackle(k, t, 5, 1500, 3000, 0.07),
  },
  // Leo Draxis: an adventurer of the streets of Mt. City with a staff; SLAYER rallies the Allies. A staff blow and a war cry.
  132: {
    attack: (k, t) => {
      swish(k, t, 1400, 0.16);
      knock(k, t + 0.14);
      thud(k, t + 0.14, 160, 0.45);
      k.g(t + 0.2, 0.3, 240, 300, 0.12, 6, 1800);
    },
    cry: (k, t) => fanfare(k, t, [62, 67, 71, 74], 0.09),
  },
  // Cathulhu: a Critter God of tentacles and eyes, warping Nomsters. A drone from beyond, tentacles slapping.
  133: {
    attack: (k, t) => {
      k.t(t, 55, 0.6, "saw", 0.08, { vib: 0.8 });
      k.t(t, 82, 0.6, "saw", 0.05, { vib: 0.7 });
      for (let i = 0; i < 3; i++) k.n(t + 0.2 + i * 0.1, 0.08, 0.25, 1000, "lowpass");
    },
    cry: (k, t) => {
      meow(k, t, 300, 0.6, 0.07);
      k.t(t, 55, 0.7, "saw", 0.05, { vib: 1 });
    },
  },
  // Amplicat: a cat with a speaker for a belly; Turn Up stuns. A bass drop and the speaker blasting.
  134: {
    attack: (k, t) => {
      k.v(t, 500, 0.15, "sawtooth", 0.08, 1500);
      k.chop(t + 0.15, 0.4, 55, 50, 8, 0.4, 500);
      k.d("kick", t + 0.15);
    },
    cry: (k, t) => {
      k.n(t, 0.15, 0.15, 2000, "bandpass", 3);
      k.v(t, 400, 0.15, "sawtooth", 0.05, 1200);
      meow(k, t + 0.2, 750, 0.35, 0.07);
    },
  },
  // Rio: a friendly golden dog ("Who's a good boy?"). Bark, a playful tackle.
  135: {
    attack: (k, t) => {
      bark(k, t, 440);
      swish(k, t + 0.1, 1200, 0.12);
      thud(k, t + 0.25, 170, 0.4);
    },
    cry: (k, t) => {
      bark(k, t, 480, 0.15);
      bark(k, t + 0.14, 520, 0.12);
    },
  },
  // Roland-1: a purple mecha that cannot be Stunned; Raise Shields. Heavy servos and its arm cannon.
  136: {
    attack: (k, t) => {
      servo(k, t, 0.25, 180, 0.07);
      k.d("metal", t + 0.2, false);
      laser(k, t + 0.3, 1200, 0.1);
      k.v(t + 0.3, 80, 0.3, "sine", 0.4, 40);
    },
    cry: (k, t) => {
      arp(k, t, [48, 55, 60, 67], 0.08, "sq", 0.06, 0.08);
      servo(k, t + 0.3, 0.2, 200, 0.05);
    },
  },
  // Mako: a little shark in a space helmet ("Greetings, please move aside"). A water blaster, a splash.
  137: {
    attack: (k, t) => {
      k.v(t, 1500, 0.1, "square", 0.06, 400);
      k.n(t + 0.05, 0.3, 0.2, 2500, "bandpass", 0.6);
      splash(k, t + 0.3, 0.2);
    },
    cry: (k, t) => {
      k.v(t, 1200, 0.06, "square", 0.05);
      k.v(t + 0.08, 1600, 0.1, "square", 0.05);
      bubbles(k, t + 0.2, 3, 600, 0.07);
    },
  },
  // Rocksnout: a boar of rock that must be Attacked. A charging rumble, rocks, a grunt.
  138: {
    attack: (k, t) => {
      for (let i = 0; i < 4; i++) k.d("low", t + i * 0.07, i % 2 === 0);
      rubble(k, t + 0.3, 0.3);
      k.g(t + 0.3, 0.18, 180, 130, 0.15, 14, 900);
    },
    cry: (k, t) => {
      k.g(t, 0.15, 170, 140, 0.15, 16, 900);
      k.g(t + 0.18, 0.2, 180, 120, 0.15, 16, 900);
    },
  },
  // Shrompy: a mushroom wanderer with a crook; it heals as it leaves. A puff of spores, a staff tap, a little tune.
  139: {
    attack: (k, t) => {
      k.n(t, 0.2, 0.18, 1400, "bandpass", 0.5);
      knock(k, t + 0.2);
      glass(k, t + 0.25, [79, 83], 0.06, 0.05);
    },
    cry: (k, t) => arp(k, t, [67, 71, 74, 71], 0.12, "tri", 0.09, 0.14),
  },
  // Alpha Bugadon: a huge Bugadon; Volley from Above, and "the blast is known to turn nearby stones to glass".
  // Its bulb charges, it launches; the explosion lands on the target.
  140: {
    attack: (k, t) => {
      k.t(t, 400, 0.3, "saw", 0.06, { from: 60, vib: 1 });
      for (let i = 0; i < 5; i++) k.v(t + i * 0.04, 1300 + rnd() * 300, 0.03, "square", 0.05);
      k.d("kick", t + 0.3);
      k.v(t + 0.3, 1600, 0.3, "sine", 0.07, 500);
    },
    cry: (k, t) => {
      k.g(t, 0.4, 220, 200, 0.1, 40, 2500);
      k.n(t + 0.3, 0.4, 0.07, 6000, "highpass");
    },
  },
  // Nomkey Lord: an old Nomkey with a great key ring; Enemy Moves into its Sector may be cancelled. Keys and a gong.
  141: {
    attack: (k, t) => {
      for (let i = 0; i < 6; i++) k.v(t + i * 0.035, 3800 + rnd() * 1200, 0.08, "triangle", 0.04);
      k.v(t + 0.25, 98, 1.0, "triangle", 0.3);
      k.v(t + 0.25, 147, 0.8, "sine", 0.1);
    },
    cry: (k, t) => k.g(t, 0.6, 180, 150, 0.15, 5, 1100),
  },
  // Voltaraptor Amos: Amos fused with a Voltaraptor. A crackling roar and a lightning strike.
  142: {
    attack: (k, t) => {
      crackle(k, t, 8, 800, 2800, 0.1);
      roar(k, t + 0.1, 0.4, 380, 220, 0.2, 2200);
      thunder(k, t + 0.35, 0.2);
    },
    cry: (k, t) => {
      charge(k, t, 150, 1500, 0.35, 0.06, "saw");
      crackle(k, t + 0.3, 5, 1200, 2600, 0.07);
    },
  },
  // Molediga Ralph: Ralph as a drill-armed mole ("You think I can't dig a hole too?!"). The drill, the earth bursting.
  143: {
    attack: (k, t) => {
      drill(k, t, 0.45, 0.2);
      chainsaw(k, t + 0.1, 0.25, 0.15);
      rubble(k, t + 0.4, 0.3);
    },
    cry: (k, t) => drill(k, t, 0.35, 0.12),
  },
  // Game Ghost (Dino Predator): a ghost from a handheld console; the roll Warps, Destroys or Stuns. Game sounds.
  147: {
    attack: (k, t) => {
      k.v(t, 1000, 0.25, "square", 0.08, 200);
      arp(k, t + 0.2, [72, 67, 64, 60], 0.04, "sq", 0.06, 0.05);
      k.n(t + 0.35, 0.1, 0.15, 2000, "bandpass", 0.5);
    },
    cry: (k, t) => {
      arp(k, t, [72, 76, 79, 84], 0.07, "sq", 0.06, 0.08);
      woo(k, t + 0.3, 700, 0.4, 0.05);
    },
  },
  // Game Ghost (Kaiju Hunter): "here to kick Nomsters and chew bubblegum"; SLAYER powers it up. A combo and a 1-up.
  148: {
    attack: (k, t) => {
      for (let i = 0; i < 3; i++) {
        k.v(t + i * 0.09, 300, 0.06, "square", 0.12, 80);
        k.n(t + i * 0.09, 0.05, 0.2, 1500, "bandpass", 0.6);
      }
      k.v(t + 0.3, 600, 0.15, "square", 0.08, 1800);
    },
    cry: (k, t) => arp(k, t, [76, 79, 88, 84, 86, 91], 0.07, "sq", 0.06, 0.07),
  },
  // Döka the Wild: a Dino Tamer in a skull mask. A tribal drum call, her whistle, the Dino answering.
  149: {
    attack: (k, t) => {
      k.d("low", t);
      k.d("mid", t + 0.1);
      k.d("low", t + 0.2);
      k.v(t + 0.2, 2600, 0.12, "sine", 0.08, 3200);
      roar(k, t + 0.3, 0.4, 300, 160, 0.2, 1400);
    },
    cry: (k, t) => {
      k.g(t, 0.25, 330, 392, 0.12, 6, 2200);
      k.d("low", t + 0.25);
      k.d("low", t + 0.4);
    },
  },
  // Sir Nameless: a caped Local Legend ("Who am I to decide the fate of NomNom?"). A cape snaps, a sword clash, a fanfare.
  165: {
    attack: (k, t) => {
      k.n(t, 0.12, 0.2, 800, "bandpass", 1);
      shing(k, t + 0.12, 3000, 0.08);
      clang(k, t + 0.25, 800, 0.08);
      fanfare(k, t + 0.35, [72, 79], 0.08, 0.05);
    },
    cry: (k, t) => fanfare(k, t, [60, 64, 67, 72, 76, 79], 0.08, 0.07),
  },
  // The Poji King: a king surrounded by little Pojis; Inspiration makes Poji Tokens. Squishy pojis bouncing in.
  166: {
    attack: (k, t) => {
      for (let i = 0; i < 4; i++) k.v(t + i * 0.08, 250 + i * 60, 0.12, "square", 0.08, 700 + i * 80);
      squelch(k, t + 0.35, 260, 0.12);
    },
    cry: (k, t) => {
      for (let i = 0; i < 5; i++) k.v(t + i * 0.06, 1200 + rnd() * 600, 0.05, "triangle", 0.06, 1800);
    },
  },
  // Tamer T: a tamer with a staff and a critter companion; Befriend stops an Enemy's Attacks. A whistle, a staff whack.
  167: {
    attack: (k, t) => {
      k.v(t, 2200, 0.15, "sine", 0.08, 2800);
      swish(k, t + 0.12, 1500, 0.12);
      knock(k, t + 0.25);
      thud(k, t + 0.25, 180, 0.35);
    },
    cry: (k, t) => {
      k.v(t, 2000, 0.12, "sine", 0.08, 2600);
      k.v(t + 0.15, 2600, 0.2, "sine", 0.08, 2000);
    },
  },
};

/** An alternate art speaks with its card's voice. */
const ALT_OF: Record<number, number> = { 150: 40, 151: 31, 152: 33, 153: 3, 154: 36, 155: 23, 156: 37, 157: 18, 158: 26, 159: 45, 161: 28, 162: 1, 163: 64, 164: 42 };

/** The voice of a character card, or null for any other card. */
export function voiceOf(cardId: string): Voice | null {
  const n = Number(/ks-bs-(\d+)/.exec(cardId)?.[1] ?? 0);
  return V[ALT_OF[n] ?? n] ?? null;
}

/** The card numbers with a voice of their own (for the test). */
export const VOICED = Object.keys(V).map(Number);
