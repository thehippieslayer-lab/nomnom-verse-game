// When the title screen's opening moves, by the real main theme's clock (TitleIntro.tsx).

/**
 * When things happen, in seconds of the recording (measured 2026-12-12; the first line from the owner: "'The World of
 * NomNom is Waiting' starts at 17 seconds"). The other cues keep the same distance from it as in the recording; nudge
 * one number here to move a moment.
 */
export const CUES = {
  /** The music starts after four seconds of silence: the sky opens. */
  sky: 4.0,
  /** The cliffs rise under the quiet chords. */
  cliffs: 7.5,
  /** "The world of NomNom is waiting." */
  line1: 17.0,
  /** "Are you ..." */
  are: 19.0,
  /** The build: the ground shakes, a light grows where the logo will land. */
  build: 21.7,
  /** "... ready?" */
  ready: 23.9,
  /** The band hits: the logo slams in. */
  hit: 24.3,
  /** The menu. */
  done: 27.0,
  /** "Are you ready?" again later in the song: the logo on the menu answers each with a jolt. */
  again: [79.0, 108.8, 133.3],
} as const;

export const SEEN = "nn-title-intro";
export const LINE1 = ["THE", "WORLD", "OF", "NOMNOM", "IS", "WAITING..."];

/** True once this visit has had its opening. */
export function introSeen(): boolean {
  try {
    return sessionStorage.getItem(SEEN) === "1";
  } catch {
    return false;
  }
}
