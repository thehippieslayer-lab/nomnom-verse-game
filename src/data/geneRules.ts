/**
 * The fourteen Genetics, as the table reminds players of them: each in a line or two, from the rulebook (pp.23–24)
 * and the owner's rulings where they change play (`node scripts/kg.mjs <gene>` has the full text and sources).
 */
import type { GeneticId } from "@/engine/types";

export type GeneRule = { id: GeneticId; name: string; text: string };

export const GENE_RULES: GeneRule[] = [
  { id: "flying", name: "Flying", text: "Can only be Attacked by cards with Flying, Reach or Long Range." },
  { id: "reach", name: "Reach", text: "May Attack cards with Flying. It does not add range." },
  { id: "long-range", name: "Long Range", text: "May Attack targets in the adjacent Sector of its Lane." },
  { id: "focus", name: "Focus", text: "On a resolved Attack, roll a d6: on a 6 its Attack Power is doubled." },
  { id: "quick-reflexes", name: "Quick Reflex", text: "Attacked from within its range: roll a d6. Evens, it hits the Attacker first; odds, after, if able." },
  { id: "defense-mechanism", name: "Defense Mechanism", text: "Deals 1 damage to the Attacker each time it is Attacked. A KO by it gives no SLAYER." },
  { id: "tough-skin", name: "Tough Skin", text: "Each instance of Damage to it is reduced by 1. Piercing ignores it." },
  { id: "hunter", name: "Hunter", text: "Generate 1 XP whenever it KOs an Enemy." },
  { id: "boost", name: "Boost", text: "Recover 1 AP whenever it KOs an Enemy." },
  { id: "siphon", name: "Siphon", text: "Heal 1 each time it deals Damage to an Enemy." },
  { id: "imposing", name: "Imposing", text: "Each Action it resolves deals 1 AOE damage to the other Locals in its Lane." },
  { id: "nimble", name: "Nimble", text: "+2 Move in Jungle, City and Mountain Sectors." },
  { id: "digger", name: "Digger", text: "May Dig before its first Action (free). While Digging: cannot be Attacked or Attack, may Pass and be Passed, ignores Regional Effects. Until your next turn." },
  { id: "genius", name: "Genius", text: "Items Called onto it cost 1 XP less (never below 0)." },
];

export const GENE_RULE = new Map(GENE_RULES.map((g) => [g.id as string, g]));
