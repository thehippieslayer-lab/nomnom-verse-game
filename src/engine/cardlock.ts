/**
 * Card text bound to its encoding (owner, 2026-12-21; the idea from the Riftbound Chronicle comparison,
 * RIFTBOUND_COMPARE.md §3). For each card, a hash of what its face prints (the text lines and the Genetics, from
 * docs/nomnom/faces.jsonl) and a hash of its abilities as data (src/data/abilities.ts). `src/data/cardlock.json` records
 * both as they were when the encoding was last checked against the face. If a face's text changes (a correction, a new
 * printing) the lock no longer matches and cardlock.test.ts fails, saying whether the encoding was touched since; after
 * the encoding is checked against the new face, `npm run card-lock` records it again. Node only (tests and scripts).
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { abilitiesFor } from "../data/abilities.ts";

export type LockEntry = { face: string; code: string };
export type Lock = Record<string, LockEntry>;

const hash = (x: unknown) => createHash("sha256").update(JSON.stringify(x)).digest("hex").slice(0, 16);
const root = new URL("../../", import.meta.url);
export const LOCK_FILE = new URL("src/data/cardlock.json", root);

type FaceRow = { n: number; name: string; text?: unknown[]; genes?: string[] };
export function faces(): FaceRow[] {
  return readFileSync(new URL("docs/nomnom/faces.jsonl", root), "utf8")
    .split("\n")
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l) as FaceRow);
}

/** What a face prints that its abilities encode: its text lines (label, name, AP, words) and its Genetics. */
export const faceHash = (f: FaceRow) => hash({ text: f.text ?? [], genes: [...(f.genes ?? [])].sort() });
/** The card's abilities as data. */
export const codeHash = (n: number) => hash(abilitiesFor(n));

export function currentLock(): Lock {
  return Object.fromEntries(faces().map((f) => [String(f.n), { face: faceHash(f), code: codeHash(f.n) }]));
}
export function readLock(): Lock {
  return JSON.parse(readFileSync(LOCK_FILE, "utf8")) as Lock;
}

/** Each card whose face no longer matches its lock, with what to do about it. */
export function stale(lock: Lock = readLock()): string[] {
  const out: string[] = [];
  for (const f of faces()) {
    const was = lock[String(f.n)];
    const now = { face: faceHash(f), code: codeHash(f.n) };
    if (!was) out.push(`${f.n} ${f.name}: not in the lock; check its abilities against its face, then npm run card-lock`);
    else if (was.face !== now.face)
      out.push(
        was.code === now.code
          ? `${f.n} ${f.name}: its face text changed but its abilities did not: the encoding is stale (re-read the face, fix src/data/abilities.ts, then npm run card-lock)`
          : `${f.n} ${f.name}: its face text and its abilities both changed: confirm the abilities read the new face, then npm run card-lock`,
      );
  }
  return out;
}
