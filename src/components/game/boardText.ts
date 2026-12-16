/**
 * Card text shortened for the board (owner, 2026-12-14: "Make icons and short hand for things like Rest, Enter, and
 * Local effects so the text doesn't get to cluttered"). One table, applied to every line the board draws; the card
 * panel keeps the full printed words. New tokens: {local} (the Sector-space pin: Local, Locals) and the trigger tags in
 * TRIGGERS. Pure, so `boardText.test.ts` proves it.
 */

/** A face's trigger labels as small tags: a glyph and the word it stands for (the title on the tag). */
export const TRIGGERS: Record<string, { glyph: string; word: string }> = {
  "REST:": { glyph: "☾", word: "Rest: when a card Rests here" },
  "ENTER:": { glyph: "⇥", word: "Enter: when a card enters this Sector" },
  "MOVE:": { glyph: "»", word: "Move: when a card Moves here" },
  "START:": { glyph: "⚑", word: "Start: at the start of the turn" },
  "ATTACK:": { glyph: "⚔", word: "Attack: when an Attack is made here" },
};

const REGIONS = "Water|Mountain|Tundra|Desert|Jungle|City";
/** In order: longer phrases before the words inside them. */
const SHORT: [RegExp, string | ((...m: string[]) => string)][] = [
  [/Once per turn, /g, "1/turn: "],
  [/Once per game, /g, "1/game: "],
  [/Active Explorer/g, "Active Expl."],
  [/Piercing \(Piercing Damage ignores (\{gene:tough-skin\})\)/g, "Piercing (ignores $1)"],
  [new RegExp(`\\bNon-(${REGIONS}) Locals?\\b`, "g"), (_m, r) => `Non-{syn:${r!.toLowerCase()}} {local}`],
  [new RegExp(`\\b(${REGIONS}) Locals?\\b`, "g"), (_m, r) => `{syn:${r!.toLowerCase()}} {local}`],
  [/\bLocals?\b/g, "{local}"],
  [/\bAOE Damage\b/g, "AOE Dmg"],
  [/\bDamage\b/g, "Dmg"],
  [/\bRoll a d6(\.\.\.|;|,)?/g, "d6$1"],
  [/\(minimum 1\)/g, "(min 1)"],
  [/ to Call into this Sector/g, " to Call here"],
  [/Artifacts and Mods/g, "Artifacts & Mods"],
  [/\bto all /g, "to "],
];

/** A line of card text in the board's shorthand. */
export function shorten(text: string): string {
  let t = text;
  for (const [re, to] of SHORT) t = t.replace(re, to as string);
  return t;
}
