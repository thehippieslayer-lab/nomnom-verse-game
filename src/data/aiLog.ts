/**
 * The AI log, kept all the time (owner, 2026-12-04: "We need a full log of what the AI player does and why, all the
 * time, so we know what it's getting hung up on"). One log a match: every move in order, the AI's with what it was
 * thinking (its reasons, its plan, what it passed over and by how much), the person's, and the game's own lines (dice,
 * damage, KOs) under each. Saved as the match goes: in the desktop app as a file a match (Help > Open the AI logs
 * folder), in a browser on this device (the last few matches, at /ai-logs).
 */
import type { AiNote } from "@/engine/ai";

import { DEV_TOOLS } from "../edition.ts";

export type StoredLog = { id: string; title: string; savedAt: string; text: string };

const KEY = "nn-ai-logs";
/** Matches kept in a browser (a long match's log is a few hundred KB). */
const KEEP = 8;

type Desktop = { saveAiLog?: (name: string, text: string) => Promise<boolean>; openAiLogs?: () => Promise<string>; aiLogsFolder?: () => Promise<string> };
export const desktop = (): Desktop | undefined => (typeof window === "undefined" ? undefined : (window as unknown as { nnDesktop?: Desktop }).nnDesktop);

export function storedLogs(): StoredLog[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => x && typeof x.text === "string") : [];
  } catch {
    return [];
  }
}

export function removeLog(id: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify(storedLogs().filter((l) => l.id !== id)));
  } catch {
    /* nothing kept */
  }
}

function keep(log: StoredLog) {
  let list = [log, ...storedLogs().filter((l) => l.id !== log.id)].slice(0, KEEP);
  // Full: drop the oldest until it fits.
  while (list.length) {
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
      return;
    } catch {
      if (list.length === 1) return;
      list = list.slice(0, -1);
    }
  }
}

/** One match's log, written as it goes. */
export class MatchLog {
  readonly id: string;
  readonly title: string;
  private lines: string[];
  private turn = -1;
  private unsaved = 0;
  private moves = 0;

  constructor(header: { players: [string, string]; ai: string; stage: string; started?: Date }) {
    const at = header.started ?? new Date();
    const stamp = at.toISOString().slice(0, 16).replace("T", " ").replace(":", "-");
    this.id = `${at.getTime()}-${Math.floor(Math.random() * 1e6)}`;
    this.title = `${stamp} ${header.players[0]} v ${header.players[1]}`;
    this.lines = [
      `# AI log: ${header.players[0]} v ${header.players[1]}`,
      ``,
      `Started ${at.toISOString().replace("T", " ").slice(0, 19)} UTC · ${header.stage} · AI: ${header.ai}`,
      ``,
      `Each AI move gives its reasons (what it expects the move to change, biggest first, with the change in its score), the move it plans next, and the best moves it passed over with how much lower it scored them. "Pass combat" and other steps with nothing to choose are one line. The game's own lines (dice, damage, KOs) follow each move.`,
      ``,
    ];
  }

  /** A move: the AI's (with its note) or the person's; then the game lines it caused. */
  add(entry: { turn: number; who: string; did: string; note?: AiNote | null; events: string[] }) {
    if (entry.turn !== this.turn) {
      this.turn = entry.turn;
      this.lines.push(``, `## Turn ${entry.turn}`, ``);
    }
    const n = entry.note;
    if (n && !n.routine) {
      this.lines.push(`- **${entry.who} (AI, ${n.level}${n.phase ? `, ${n.phase.replace(/_/g, " ")}` : ""}): ${entry.did}.** ${n.options ? `${n.options} options. ` : ""}Why: ${n.why.join("; ")}.${n.next ? ` Then: ${n.next}.` : ""}`);
      if (n.passed.length) this.lines.push(`  - Passed over: ${n.passed.map((p) => `${p.did} (${p.by > 0.05 ? `−${p.by}` : "as good"})`).join("; ")}`);
    } else if (n) this.lines.push(`- ${entry.who} (AI): ${entry.did} (${n.why[0]?.toLowerCase() ?? "routine"})`);
    else this.lines.push(`- **${entry.who}: ${entry.did}.**`);
    for (const e of entry.events) this.lines.push(`  - · ${e}`);
    this.moves++;
    if (++this.unsaved >= 8) this.save();
  }

  end(result: string) {
    this.lines.push(``, `## End`, ``, result, ``);
    this.save();
  }

  text(): string {
    return this.lines.join("\n") + "\n";
  }

  /** Keep it: a file in the desktop app, this device's storage in a browser. */
  save() {
    this.unsaved = 0;
    // Kept only where there is an AI logs page to read it (the dev edition, src/edition.ts).
    if (!DEV_TOOLS || !this.moves) return;
    const text = this.text();
    const d = desktop();
    if (d?.saveAiLog) void d.saveAiLog(`${this.title}.md`, text).catch(() => undefined);
    keep({ id: this.id, title: this.title, savedAt: new Date().toISOString(), text });
  }
}

export function downloadText(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
