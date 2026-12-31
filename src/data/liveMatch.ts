/**
 * The match in progress, kept on this device so a reload, a crash or closing the app does not lose it (audit
 * 2026-12-21, bug 3; owner: "Save a match in progress so a reload resumes it"). The kernel is deterministic, so where
 * the match began and every action taken rebuild it exactly (as a saved match does, matches.ts). One match is kept:
 * the last one played against the AI or at one screen. Lessons, scenario boards, watched and online matches are not.
 */
import { Kernel } from "../engine/kernel.ts";
import type { GameAction, GameState } from "../engine/types.ts";

/** What on the address makes a match the kind it is; a kept match resumes only into the same kind. */
export type LiveKind = { deck?: string; vs?: string; hotseat?: boolean; seat?: "A" | "B"; rules?: number };

export type LiveMatch = {
  format: "nomnom-live/1";
  savedAt: string;
  kind: LiveKind;
  start: GameState;
  actions: GameAction[];
};

const KEY = "nn-live-match";

export const kindKey = (k: LiveKind) => [k.deck ?? "", k.vs ?? "", k.hotseat ? "hotseat" : "", k.seat ?? "A", k.rules ?? 3].join("|");

/**
 * The kept match played forward to where it stood, or null when it cannot be: an action the engine no longer accepts
 * (the game was updated since), or a match already over.
 */
export function replayLive(m: Pick<LiveMatch, "start" | "actions">): GameState | null {
  let s = m.start;
  try {
    for (const a of m.actions) {
      const next = Kernel.apply(s, a);
      if (next === s) return null;
      s = next;
    }
  } catch {
    return null;
  }
  return s.winner === null ? s : null;
}

export function saveLive(kind: LiveKind, start: GameState, actions: GameAction[]): void {
  try {
    const m: LiveMatch = { format: "nomnom-live/1", savedAt: new Date().toISOString(), kind, start, actions };
    localStorage.setItem(KEY, JSON.stringify(m));
  } catch {
    /* storage off or full: the match is simply not kept */
  }
}

export function clearLive(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing kept */
  }
}

/** The kept match, if there is one that reads as one. */
export function loadLive(): LiveMatch | null {
  try {
    const m = JSON.parse(localStorage.getItem(KEY) ?? "null") as LiveMatch | null;
    return m && m.format === "nomnom-live/1" && typeof m.start === "object" && Array.isArray(m.actions) && m.actions.length > 0 ? m : null;
  } catch {
    return null;
  }
}

/** Whether this page came up by a reload or by going back to it (a link from the title is a new match). */
export function cameBack(): boolean {
  try {
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    return nav?.type === "reload" || nav?.type === "back_forward";
  } catch {
    return false;
  }
}
