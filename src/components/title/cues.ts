// When the title screen's opening moves, by the real main theme's clock (TitleIntro.tsx).

/**
 * When things happen, in seconds of the recording. Measured from the recording itself on 2027-01-01 (owner: "the words
 * aren't timed with song right"): a speech recogniser gave each word's time, and the rise in the voice's band (400 to
 * 3,400 Hz) and in the bass gave the moments to a few hundredths. The first cues, of 2026-12-12, took the owner's
 * "starts at 17 seconds" for the start of the line; 17 is where "NomNom" is sung. The line starts nearly a second
 * earlier, and "Are you" is sung at 23, not 19. Nudge one number here to move a moment.
 */
export const CUES = {
  /** The music starts after four seconds of silence: the sky opens. */
  sky: 4.0,
  /** The cliffs rise under the quiet chords. */
  cliffs: 7.5,
  /** "The world of Nom Nom is waiting": each word as it is sung (LINE1, one time a word). */
  words: [16.1, 16.44, 16.79, 17.06, 17.4, 17.66, 17.92],
  /** The line is over (the voice falls away at 18.4) and the instruments take it: the words lift off. */
  lineOut: 19.0,
  /** The build: the ground shakes, a light grows where the logo will land. */
  build: 21.8,
  /** "Are ..." */
  are: 23.0,
  /** "... you ..." */
  you: 23.35,
  /** "... ready?" */
  ready: 23.7,
  /** The band hits (the bass comes in at once): the logo slams in. */
  hit: 24.24,
  /** The menu. */
  done: 27.0,
  /** "Are you ready?" again later in the song: the logo on the menu answers each with a jolt. (Not re-measured: the
   *  recogniser does not pick the later ones out from under the band.) */
  again: [79.0, 108.8, 133.3],
} as const;

export const SEEN = "nn-title-intro";
/** The first line, a piece for each sung beat: NOM and NOM are drawn as one word, each landing on its own. */
export const LINE1 = ["THE", "WORLD", "OF", "NOM", "NOM", "IS", "WAITING..."];

/** True once this visit has had its opening. */
export function introSeen(): boolean {
  try {
    return sessionStorage.getItem(SEEN) === "1";
  } catch {
    return false;
  }
}
