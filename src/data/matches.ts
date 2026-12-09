/**
 * P2: a match saved as where it began and every action taken. The kernel is deterministic, so replaying the actions
 * from the start rebuilds every moment of the match exactly; the same file is the bug-report format.
 * Saved as a file the player keeps, and the last ten on this device.
 */
import type { GameAction, GameState } from "@/engine/types";

export type MatchRecord = {
  format: "nomnom-match/1";
  savedAt: string;
  /** Who played whom, for the list. */
  title: string;
  start: GameState;
  actions: GameAction[];
};

const KEY = "nn-matches";

export function matchRecord(start: GameState, actions: GameAction[], title: string): MatchRecord {
  return { format: "nomnom-match/1", savedAt: new Date().toISOString(), title, start, actions };
}

export function isMatchRecord(x: unknown): x is MatchRecord {
  const r = x as MatchRecord;
  return !!r && r.format === "nomnom-match/1" && typeof r.start === "object" && Array.isArray(r.actions);
}

/** Hand the player the match as a file to keep or send. */
export function downloadMatch(r: MatchRecord): void {
  const blob = new Blob([JSON.stringify(r)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `nomnom-match-${r.savedAt.slice(0, 19).replace(/[:T]/g, "-")}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function recentMatches(): MatchRecord[] {
  try {
    const raw = localStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as unknown[]) : [];
    return list.filter(isMatchRecord);
  } catch {
    return [];
  }
}

/** Keep the last ten on this device. False when the browser will not keep it (a private window, or full). */
export function keepMatch(r: MatchRecord): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify([r, ...recentMatches()].slice(0, 10)));
    return true;
  } catch {
    return false;
  }
}
