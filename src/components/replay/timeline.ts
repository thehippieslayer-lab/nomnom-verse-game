/**
 * A replay's timing, shared by the replay page (on the wall clock) and the video export (on a clock of its own, frame by
 * frame, so a slow computer makes the export take longer but never drops or rushes a frame).
 */
import { changes } from "../../engine/changes.ts";
import { Kernel } from "../../engine/kernel.ts";
import type { GameAction, GameState } from "../../engine/types.ts";

/** Every state of the match, from the start; it stops at the first action that does not apply, and says which. */
export function replayStates(start: GameState, actions: GameAction[]): { states: GameState[]; failed: { index: number; message: string } | null } {
  const states: GameState[] = [start];
  let s = start;
  for (let k = 0; k < actions.length; k++) {
    try {
      const next = Kernel.apply(s, actions[k]!);
      if (next === s) throw new Error("it changed nothing");
      states.push(next);
      s = next;
    } catch (e) {
      return { states, failed: { index: k, message: String((e as Error)?.message ?? e) } };
    }
  }
  return { states, failed: null };
}

/**
 * How long step `step` stays up before the next, in ms. On the map a step with a fight in it holds longer (the wind-up,
 * the attack flying, the impact, a KO), as does one where an Item is equipped, a stat changes or a card levels up.
 */
export function stepMs(states: GameState[], step: number, speed: number, map = true): number {
  if (!map) return 450;
  const ev = states[step]?.events ?? [];
  const busy = ev.some((e) => e.type === "damage" && e.kind === "attack") ? 1.9 : ev.some((e) => e.type === "ko") || (step > 0 && changes(states[step - 1]!, states[step]!).length) ? 1.5 : ev.some((e) => e.type === "attack") ? 1.2 : 1;
  return Math.round(speed * busy);
}

/** The title card at the start of a video, then a moment on the first step before the match starts moving. */
export const TITLE_MS = 3500;
export const LEAD_MS = 600;
/** After the last step: the last blow lands, then the result card. */
export const endHoldMs = (speed: number) => speed * 2.5 + 1200;
export const END_CARD_MS = 4000;

export type Timeline = { starts: number[]; endCardAt: number; total: number };

/** When each step starts in a video of the match (ms from the start), when the result card comes, and the whole length. */
export function videoTimeline(states: GameState[], speed: number): Timeline {
  const starts: number[] = [TITLE_MS];
  let t = TITLE_MS + LEAD_MS;
  for (let k = 0; k + 1 < states.length; k++) {
    t += stepMs(states, k, speed);
    starts.push(t);
  }
  const endCardAt = starts[starts.length - 1]! + (states.length > 1 ? endHoldMs(speed) : LEAD_MS);
  return { starts, endCardAt, total: endCardAt + END_CARD_MS };
}

export type Shot = { kind: "title" } | { kind: "step"; step: number } | { kind: "end" };

/** What a video shows at `t` ms. */
export function shotAt(tl: Timeline, t: number): Shot {
  if (t < tl.starts[0]!) return { kind: "title" };
  if (t >= tl.endCardAt) return { kind: "end" };
  // The last step whose start is at or before t.
  let lo = 0;
  let hi = tl.starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (tl.starts[mid]! <= t) lo = mid;
    else hi = mid - 1;
  }
  return { kind: "step", step: lo };
}

/** The file name a match's video is saved under. */
export function videoName(title: string, players: string, savedAt: string, ext: string): string {
  const base = (title || players).replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "") || "match";
  return `NomNom-Verse_${base}_${savedAt.slice(0, 10)}.${ext}`;
}
