// The states the board writes on a card and its sprite (Playmat.tsx): what it is doing and the timed flags on it.
import { card } from "../../../data/cards.ts";
import { sectorOf } from "../../../engine/board.ts";
import { gearDisabled, inUse } from "../../../engine/stats.ts";
import type { EffectFlag, GameState, Inst } from "../../../engine/types.ts";

/** A timed flag on a card (effects.ts) as the board writes it: the tag, the sprite tag's compact code, the words. */
const FLAG_WORDS: Record<EffectFlag, [string, string, string]> = {
  shield: ["SHIELD", "SHLD", "Shield raised: the next damage is nullified"],
  "no-attack": ["NO ATK", "-ATK", "Cannot Attack"],
  "no-move": ["NO MOVE", "-MOVE", "Cannot Move"],
  "move-zero": ["NO MOVE", "-MOVE", "Move reduced to 0"],
  "disabled-items": ["ITEMS OFF", "-ITEM", "Items Disabled"],
  "disabled-genes": ["GENES OFF", "-GENE", "Genetics Disabled"],
};

export type States = {
  /** One short tag per state, what it is doing first: ["REST", "SHIELD"]. */
  short: string[];
  /** The same in words, for the card's hover title. */
  long: string[];
  /** The timed flags only, as compact codes for the sprite's tag: ["SHLD"]. */
  compact: string[];
};

/**
 * A card's states as the board shows them: what it is doing (Resting, Stunned, Digging) and the timed flags on it (audit
 * 2026-12-21: a raised shield and the other timed states were drawn nowhere). One list for the card's corner tags, its
 * plate and its sprite's tag. Two flags that read the same are one tag with both reasons; an Item disable for some
 * classes only ("Disable Artifacts and Mods", Light Marin) is marked ITEMS* and named in words.
 */
export function statesOf(state: GameState, inst: Inst): States {
  const doing: [string, string][] = [];
  if (inst.resting) doing.push(["REST", "Resting"]);
  if (inst.stunned) doing.push(["STUN", "Stunned"]);
  if (inst.digging) doing.push(["DIG", "Digging"]);
  const flags = new Map<string, { compact: string; why: string[] }>();
  for (const e of state.effects) {
    if (e.target !== inst.id || !e.flag) continue;
    let [tag, compact, why] = FLAG_WORDS[e.flag];
    if (e.flag === "disabled-items" && e.types?.length) [tag, compact, why] = ["ITEMS*", "-ITEM*", `${e.types.map((t) => t[0]!.toUpperCase() + t.slice(1)).join(" and ")} Items Disabled`];
    const have = flags.get(tag);
    if (!have) flags.set(tag, { compact, why: [why] });
    else if (!have.why.includes(why)) have.why.push(why);
  }
  // A Sector's own disable (Grove of Silence, "Disable Artifacts and Mods while Local") is no timed effect: the engine
  // answers it per attached card (stats.ts gearDisabled). Asked here the same way, so whatever the engine silences is
  // marked, and only while the card carries something it silences. Named with the Sector, the reason it will lift.
  if (!flags.has("ITEMS OFF") && inUse(inst).some((g) => gearDisabled(state, inst, g) && !state.effects.some((e) => e.target === inst.id && e.flag === "disabled-items"))) {
    const sec = sectorOf(state, inst);
    const why = `Artifact and Mod Items Disabled while here${sec ? ` (${card(sec.cardId).name})` : ""}`;
    const have = flags.get("ITEMS*");
    if (!have) flags.set("ITEMS*", { compact: "-ITEM*", why: [why] });
    else have.why.push(why);
  }
  return {
    short: [...doing.map((d) => d[0]), ...flags.keys()],
    long: [...doing.map((d) => d[1]), ...[...flags.values()].map((f) => f.why.join(" / "))],
    compact: [...flags.values()].map((f) => f.compact),
  };
}

/** Several states where there is room for one: the first, and how many more ("REST +2"). */
export function firstAndMore(tags: string[]): string {
  return tags.length > 1 ? `${tags[0]} +${tags.length - 1}` : (tags[0] ?? "");
}
