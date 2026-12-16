/**
 * The face sheet (docs/nomnom/faces.jsonl, Phase F): everything printed on each card face, read twice from the
 * images. The table draws a card's printed text from here, with the symbols from the legend crops.
 */
import raw from "../../docs/nomnom/faces.jsonl?raw";

export type FaceLine = {
  label: string | null;
  kind: "plain" | "level" | "trigger" | "synergy";
  /** A black trigger label printed after a synergy label on a Sector ("ENTER:"). */
  trigger?: string;
  /** Small blue pills printed before the ability. */
  ap?: number;
  name?: string;
  text: string;
};

export type Face = {
  n: number;
  name: string;
  type: string;
  text: FaceLine[];
  badges?: { value: string; symbol: string }[];
  flavor: string | null;
  /** As printed in the footer: C, U, R, SR, SDR, AR, PR. */
  rarity?: string;
  /** The footer: "© SENPAI STUDIO 2024 <artist>", the set and the number. */
  footer?: { credit?: string; set?: string; number?: string };
  /** The printed class line and stats, as transcribed (null where the card prints none). */
  class?: string | null;
  genes?: string[];
  hearts?: string | null;
  ap?: number | null;
  move?: string | null;
  power?: string | null;
  utility?: string | null;
  /** A Sector's synergy (its region's symbol), its number of spaces and the colour of its pins. */
  synergy?: string | null;
  spaces?: number | null;
  pin?: string | null;
};

const FACES: Record<number, Face> = Object.fromEntries(
  raw
    .split("\n")
    .filter((l) => l.trim())
    .map((l) => {
      const f = JSON.parse(l) as Face;
      return [f.n, f];
    }),
);

/** The face of a card record ("ks-bs-3", or an alt art "ks-bs-153-alt"). */
export function faceOf(cardId: string): Face | undefined {
  return FACES[Number(cardId.split("-")[2])];
}

/** A symbol token in the sheet ("hearts", "gene:reach", "syn:water") as its icon id. Hearts, move and power use the
 * text-sized crops from scripts/kg-text-icons.mjs; the rest use the legend crops. */
export function iconId(token: string): string | undefined {
  const [k, v] = token.split(":");
  if (k === "gene") return `gene-${v}`;
  if (k === "syn") return `syn-${v}`;
  return { hearts: "text-hearts", move: "text-move", power: "text-power", utility: "stat-utility", xp: "stat-xp", ap: "ap-activate", key: "mark-key", local: "sector-space" }[k];
}

/** What a symbol is called, for alt text and screen readers. */
export function iconName(token: string): string {
  const [k, v] = token.split(":");
  const words = (s: string) => s.replace(/-/g, " ");
  if (k === "gene") return v === "quick-reflexes" ? "Quick Reflex" : words(v);
  if (k === "syn") return `${v} synergy`;
  return k === "ap" ? "AP" : k === "xp" ? "XP" : k === "local" ? "Local (in this Sector)" : k;
}

/** Every face, in card-number order (for the credits). */
export function allFaces(): Face[] {
  return Object.values(FACES).sort((a, b) => a.n - b.n);
}
