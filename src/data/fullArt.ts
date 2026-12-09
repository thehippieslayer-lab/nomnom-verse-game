/**
 * Full art (owner, 2026-12-05: "credit the artists; use the full art in play; use them here and there as visual
 * assets"): the textless full art of 41 cards from the NomNomicon's Full Art Alley, by card number, with its artist as
 * the gallery credits it. The pictures are public/fullart/<card file>.webp (scripts/full-art.py, from
 * docs/nomnom/full-art.json).
 */
import type { CardDef } from "@/engine/types";

export const FULL_ART_ARTIST: Record<number, string> = {
  1: "Victor Larson",
  2: "Victor Larson",
  3: "Victor Larson",
  6: "Victor Larson",
  8: "Victor Larson",
  9: "Victor Larson",
  13: "Victor Larson",
  17: "Victor Larson",
  23: "Victor Larson",
  25: "Victor Larson",
  28: "Victor Larson",
  30: "Victor Larson",
  31: "Victor Larson",
  33: "Victor Larson",
  34: "Victor Larson",
  36: "Victor Larson",
  37: "Victor Larson",
  40: "Victor Larson",
  41: "Tessa Jones",
  42: "Emily Nancy",
  50: "Victor Larson",
  53: "Victor Larson",
  59: "Emily Nancy",
  66: "Kevin Campos",
  71: "Victor Larson",
  75: "Victor Larson",
  79: "Victor Larson",
  82: "Victor Larson",
  83: "Victor Larson",
  84: "Victor Larson",
  85: "Victor Larson",
  144: "Victor Larson",
  145: "Victor Larson",
  146: "Victor Larson",
  147: "Victor Larson",
  148: "Victor Larson",
  149: "Victor Larson",
  154: "Sebastian Botello",
  155: "Isaac Sky Lee",
  158: "Wafalo",
  163: "AJ Uchoa",
};

const num = (c: Pick<CardDef, "art">) => Number(/KS-BS-(\d+)-/.exec(c.art)?.[1] ?? 0);

/** The card's full art, if the gallery has it. */
export function fullArt(c: Pick<CardDef, "art"> | undefined): { src: string; artist: string } | null {
  if (!c?.art) return null;
  const artist = FULL_ART_ARTIST[num(c)];
  if (!artist) return null;
  const base = c.art.split("/").pop()!.replace(/\.[a-z]+$/i, "");
  return { src: `/fullart/${base}.webp`, artist };
}

/** Every card with full art, by number. */
export const FULL_ART_NUMBERS = Object.keys(FULL_ART_ARTIST).map(Number);
