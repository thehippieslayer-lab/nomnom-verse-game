/**
 * Derived stats: one layer stack for every stat question (docs/nomnom/ENGINE_BLUEPRINT.md §7).
 *
 *   1 printed face (hearts start from the instance)
 *   1 the printed face is the top card: a Transformation replaces the card under it (p.11)
 *   3-4 self statics: the card's own lines and its attached cards' (scope "self"), level lines included
 *   5 auras: statics other cards in play print for their Allies or Enemies
 *   6 Regional Effects of the Sector the card stands in, unless it is immune
 *   7 timed effects ("+3 power until the end of turn", effects.ts)
 *   8 attack-only lines (`attack` gate), when the stat is asked for an Attack
 *   9 clamps: a modifier with `min` never takes the stat below it; nothing goes below 0
 */
import { CARDS, card } from "../data/cards.ts";
import { sectorOf, sectorRules, sectorsApart } from "./board.ts";
import { effectsOn, timedMod } from "./effects.ts";
import { activeGenes, nimbleExtra } from "./genes.ts";
import type { Ability, CardDef, GameState, Gear, GeneticId, Inst, Keyword, Scope, StatKey } from "./types.ts";

export type Part = { source: string; amount: number; min?: number };

export const IN_PLAY = new Set<Inst["loc"]>(["party", "nomster", "boss", "relic"]);

function defOf(i: Inst): CardDef {
  return card(i.cardId);
}

/** One printed line and where it sits: on the card itself, or on a card attached to it. */
export type Carried = { from: CardDef; a: Ability; attached: boolean; gear?: Gear };

/** Attached cards that are in use: everything but packed Items. */
export function inUse(i: Inst): Gear[] {
  return i.gear.filter((g) => g.role !== "packed");
}

/**
 * Is this attached card Disabled ("Disable Artifacts and Mods on the target until their next Rest", "Disable Local
 * Mutations")? It stays attached and still counts as an Item; its text does nothing.
 */
export function gearDisabled(s: GameState | null, i: Inst, g: Gear): boolean {
  if (!s) return false;
  const c = card(g.cardId);
  // Grove of Silence: "Disable Artifacts and Mods while Local" (a Regional Effect: Digging or Immune cards ignore it).
  if (c.type === "item" && (isType(c, "artifact") || isType(c, "mod")) && IN_PLAY.has(i.loc) && i.loc !== "relic" && !i.digging) {
    const sec = sectorOf(s, i);
    const printedImmune = (defOf(i).abilities ?? []).some((a) => a.kind === "keyword" && a.keyword === "immune-regional");
    if (sec && !printedImmune && (card(sectorRules(s, sec.owner, sec.index)).abilities ?? []).some((a) => a.kind === "keyword" && a.keyword === "disable-artifacts-mods")) return true;
  }
  return s.effects.some((e) => e.target === i.id && e.flag === "disabled-items" && c.type === "item" && (!e.types || e.types.some((t) => isType(c, t))));
}

/** Abilities printed on the card and on what is attached to it (packed Items give nothing, Disabled ones neither). */
export function carried(i: Inst, s: GameState | null = null): Carried[] {
  // K14: remembered while the state is only read (`readOnly`).
  // Asked without a state (no Disabled check) is a list of its own.
  if (carriedMemo) {
    const k = s ? i.id : `${i.id}|-`;
    const hit = carriedMemo.get(k);
    if (hit) return hit;
    const v = carriedNow(i, s);
    carriedMemo.set(k, v);
    return v;
  }
  return carriedNow(i, s);
}

function carriedNow(i: Inst, s: GameState | null): Carried[] {
  const out: Carried[] = [];
  for (const a of defOf(i).abilities ?? []) out.push({ from: defOf(i), a, attached: false });
  for (const g of inUse(i)) {
    if (gearDisabled(s, i, g)) continue;
    for (const a of card(g.cardId).abilities ?? []) out.push({ from: card(g.cardId), a, attached: true, gear: g });
  }
  return out;
}

/** The card's synergies: printed, plus any it gained for a while ("gain Water Synergy until the end of turn"). */
export function synergies(s: GameState | null, i: Inst): string[] {
  const out = defOf(i).synergy ? [defOf(i).synergy!] : [];
  if (s) for (const e of effectsOn(s, i.id)) if (e.synergy && !out.includes(e.synergy)) out.push(e.synergy);
  return out;
}

/** Does the card itself print this keyword (whatever it is attached to)? */
export function printsKeyword(cardId: string, k: Keyword): boolean {
  return faceIndex(cardId).keywords.has(k);
}

/**
 * What a face prints, read once per card and kept: its keywords, and which kinds of aura (lines for other cards) it
 * has (1: static, 2: genes). One table for the cheap questions every stat asks of every card, so the layers below can
 * skip a card from its face before listing its lines (owner, 2026-12-09: "broad handlers, not a bunch of constant
 * small checks").
 */
type Face = { keywords: Set<Keyword>; auraBits: number; kinds: Set<Ability["kind"]>; ons: Set<string> };
const faces = new Map<string, Face>();
function faceIndex(cardId: string): Face {
  let f = faces.get(cardId);
  if (!f) {
    f = { keywords: new Set(), auraBits: 0, kinds: new Set(), ons: new Set() };
    for (const a of card(cardId).abilities ?? []) {
      f.kinds.add(a.kind);
      if (a.kind === "trigger") f.ons.add(a.on);
      if (a.kind === "keyword") f.keywords.add(a.keyword);
      const sc = scoped(a);
      if (!sc || sc.who === "self") continue;
      if (a.kind === "static") f.auraBits |= 1;
      if (a.kind === "genes") f.auraBits |= 2;
    }
    faces.set(cardId, f);
  }
  return f;
}

/**
 * Can anything lower a card's maximum hearts? Read once from every card's lines (a static with a negative hearts
 * change); none in the Base Set. While none can and no timed effect does, a card's hearts total falls only when it
 * is an "X" total, so the after-action KO sweep (actions.ts shrinkKO) need only look at cards that have taken damage,
 * have no printed hearts left, or count X (trigger audit, 2026-12-15: it worked out every card's hearts after every
 * action, 22% of the engine's time).
 */
export const PRINTED_HEART_LOSS = CARDS.some((c) => (c.abilities ?? []).some((a) => a.kind === "static" && (a.mod.hearts ?? 0) < 0));
export function heartsMayFall(s: GameState, i: Inst): boolean {
  if (i.damage > 0 || !(i.hearts > 0) || defOf(i).xStats?.includes("hearts")) return true;
  return PRINTED_HEART_LOSS || s.effects.some((e) => (e.mod?.hearts ?? 0) < 0);
}

/** A card and what is attached to it in use: does any face print this keyword, or this kind of aura? */
function wornKeyword(i: Inst, k: Keyword): boolean {
  return printsKeyword(i.cardId, k) || i.gear.some((g) => g.role !== "packed" && printsKeyword(g.cardId, k));
}
/**
 * Does the card or anything it has in use print a trigger line for this event? Asked before its lines are listed, so
 * an event skips the many cards that never answer it (trigger audit, 2026-12-15).
 */
export function wornTrigger(i: Inst, on: string): boolean {
  return faceIndex(i.cardId).ons.has(on) || i.gear.some((g) => g.role !== "packed" && faceIndex(g.cardId).ons.has(on));
}
/** Does a card's face print any line of this kind (a Sector's rules: any static, keyword or genes line)? */
export function printsKind(cardId: string, kind: Ability["kind"]): boolean {
  return faceIndex(cardId).kinds.has(kind);
}
/** The rules card of the Sector a card stands in, if it stands in one. */
function rulesAt(s: GameState, i: Inst): string | undefined {
  const sec = sectorOf(s, i);
  return sec ? sectorRules(s, sec.owner, sec.index) : undefined;
}
function auraBits(i: Inst): number {
  let b = faceIndex(i.cardId).auraBits;
  for (const g of i.gear) if (g.role !== "packed") b |= faceIndex(g.cardId).auraBits;
  return b;
}

/**
 * Class-line type match, on the card's types as the owner split them (Grok chat #367): "Kaiju Hunter",
 * "Dino Tamer" and "Local Legend" are each one type, so a Kaiju Hunter is not a Kaiju.
 */
export function isType(c: CardDef, type: string): boolean {
  return c.classTypes.includes(type.toLowerCase());
}

const plainName = (x: string) => x.toLowerCase().replace(/[\s'’”"]/g, "");

export function fits(scope: Scope, i: Inst, s: GameState | null = null): boolean {
  const c = defOf(i);
  const syn = synergies(s, i);
  if (scope.type && !isType(c, scope.type)) return false;
  if (scope.synergy && !syn.includes(scope.synergy)) return false;
  if (scope.notSynergy && syn.includes(scope.notSynergy)) return false;
  // Names match ignoring spaces and apostrophes (owner ruling 2026-11-20: "Sword Head" and "Swordhead" are one name).
  if (scope.named && plainName(c.name) !== plainName(scope.named)) return false;
  if (scope.loc && i.loc !== scope.loc) return false;
  return true;
}

/** Level lines, "while in X Sectors", body-or-attached, and Attack-only lines (open only when `vs` is given). */
export function gateOpen(s: GameState | null, i: Inst, x: { a: Ability; attached: boolean }, vs?: Inst): boolean {
  const a = x.a;
  if (a.level != null && i.level < a.level) return false;
  if (a.whileDigging && !i.digging) return false;
  if (a.activeIf) {
    const marked = !!s && s.effects.some((e) => e.target === i.id && e.label === a.activeIf!.effect);
    const kw = a.activeIf.orGearKeyword;
    const kept = !!kw && inUse(i).some((g) => printsKeyword(g.cardId, kw) && !gearDisabled(s, i, g));
    if (!marked && !kept) return false;
  }
  if (a.as === "body" && x.attached) return false;
  if (a.as === "attached" && !x.attached) return false;
  if (a.inSynergy != null && (!s || sectorSynergy(s, i) !== a.inSynergy)) return false;
  if (a.attack) {
    if (!vs) return false;
    if (a.attack.first && i.attacksDeclared !== 0) return false;
    if (a.attack.vsType && !isType(defOf(vs), a.attack.vsType)) return false;
    if (a.attack.vsSynergy && !a.attack.vsSynergy.some((x) => synergies(s, vs).includes(x))) return false;
  }
  return true;
}

function scoped(a: Ability): Scope | null {
  return "scope" in a ? a.scope : null;
}

function selfAbilities(i: Inst, s: GameState | null = null, vs?: Inst): Carried[] {
  return carried(i, s).filter((x) => {
    const sc = scoped(x.a);
    return sc?.who === "self" && fits({ ...sc, who: "self" }, i, s) && gateOpen(s, i, x, vs);
  });
}

export function immuneRegional(i: Inst): boolean {
  // Digger (p.23): "Ignore Regional Effects while Digging."
  if (i.digging) return true;
  // Nearly no card prints it: look at the faces before listing the card's lines.
  if (!wornKeyword(i, "immune-regional")) return false;
  return selfAbilities(i).some(({ a }) => a.kind === "keyword" && a.keyword === "immune-regional");
}

/** Untouched by a Sector's text: Immune to Regional Effects, or Digging. */
export function ignoresRegional(s: GameState, i: Inst): boolean {
  return !!i.digging || hasKeyword(s, i, "immune-regional");
}

/** The Regional Effects that reach this card where it stands. */
export function regional(s: GameState, i: Inst): Carried[] {
  if (!IN_PLAY.has(i.loc) || immuneRegional(i)) return [];
  const sec = sectorOf(s, i);
  if (!sec) return [];
  const sector = card(sectorRules(s, sec.owner, sec.index));
  return (sector.abilities ?? [])
    .filter((a) => {
      const sc = scoped(a);
      return sc?.where === "local" && sc.who === "all" && fits(sc, i, s);
    })
    .map((a) => ({ from: sector, a, attached: false }));
}

export function sectorSynergy(s: GameState, i: Inst): string | undefined {
  const sec = sectorOf(s, i);
  return sec ? card(sectorRules(s, sec.owner, sec.index)).synergy : undefined;
}

/** Genes in force: printed, plus granted, minus disabled. Stun turns them all off. */
export function genes(s: GameState, i: Inst): string[] {
  // A Relic has no Genetics of its own: a gene icon on its face is in the text it gives to others.
  if (i.loc === "relic") return [];
  // Basics and Sectors (stages 1-2): no Genetics, printed or granted; text that uses them finds none.
  if (s.stage && s.stage < 3) return [];
  // Remembered while the state is only read, like the stats (trigger audit, 2026-12-15).
  if (genesMemo) {
    const hit = genesMemo.get(i.id);
    if (hit) return hit;
    const v = genesNow(s, i);
    genesMemo.set(i.id, v);
    return v;
  }
  return genesNow(s, i);
}

function genesNow(s: GameState, i: Inst): string[] {
  const granted: string[] = [];
  const r = IN_PLAY.has(i.loc) ? rulesAt(s, i) : undefined;
  const all = [...selfAbilities(i, s), ...(r && printsKind(r, "genes") ? regional(s, i) : []), ...auras(s, i, "genes")].map((x) => x.a);
  for (const a of all) if (a.kind === "genes") granted.push(...(a.grant ?? []));
  let out = activeGenes(i.stunned, defOf(i).genetics, granted);
  for (const a of all) {
    if (a.kind !== "genes" || !a.disable) continue;
    const off = a.disable;
    out = off === "all" ? [] : out.filter((g) => !off.includes(g as GeneticId));
  }
  return [...new Set(out)];
}

export function hasKeyword(s: GameState, i: Inst, k: Keyword): boolean {
  const has = (x: Carried) => x.a.kind === "keyword" && x.a.keyword === k;
  // Its own lines only when a face it wears prints the keyword; a Sector's Regional Effect can give it to anyone.
  if (wornKeyword(i, k) && selfAbilities(i, s).some(has)) return true;
  // A Sector's Regional Effect, only when its face prints this keyword (most print none).
  const r = IN_PLAY.has(i.loc) ? rulesAt(s, i) : undefined;
  return !!r && printsKeyword(r, k) && regional(s, i).some(has);
}

/** Is `i` where `where` reaches from `src`? */
export function inReach(s: GameState, src: Inst, i: Inst, where: Scope["where"]): boolean {
  if (!where || where === "anywhere") return true;
  const apart = sectorsApart(s, src, i);
  if (apart == null) return false;
  if (where === "local") return apart === 0;
  if (where === "adjacent") return apart === 1;
  return apart <= 1;
}

/** Statics other cards in play print for their Allies or Enemies ("Horned Fly" have +1 power). */
function auras(s: GameState, i: Inst, kind: "static" | "genes" = "static"): Carried[] {
  const out: Carried[] = [];
  for (const other of s.inst) {
    if (other.id === i.id || !IN_PLAY.has(other.loc)) continue;
    // Most cards print no aura, and neither does anything attached to them: skip those from their faces alone, before
    // listing their lines or working out whether they are alive.
    if (!(auraBits(other) & (kind === "static" ? 1 : 2))) continue;
    const lines = carried(other, s).filter((x) => {
      const sc = scoped(x.a);
      return !!sc && sc.who !== "self" && x.a.kind === kind;
    });
    if (!lines.length) continue;
    // Alive without counting auras, so two aura cards never ask each other forever.
    if (heartsMayFall(s, other) && total(explain(s, other, "hearts", undefined, false)) <= other.damage) continue;
    for (const x of lines) {
      const sc = scoped(x.a);
      if (!sc || sc.who === "self" || x.a.kind !== kind) continue;
      // Owner ruling 2026-12-06: a Relic is neither Ally nor Enemy, so 'Allies' and 'Enemies' auras skip it.
      if ((sc.who === "allies" || sc.who === "enemies") && i.loc === "relic") continue;
      if (sc.who === "allies" && other.owner !== i.owner) continue;
      if (sc.who === "enemies" && other.owner === i.owner) continue;
      if (!fits(sc, i, s) || !inReach(s, other, i, sc.where) || !gateOpen(s, other, x)) continue;
      out.push(x);
    }
  }
  return out;
}

/** Every layer that touched one stat, in order. `vs` makes it an Attack on that card. */
/** "X": the cards with this name under the owner's control in play, itself included (owner ruling 2026-11-29). */
export function xCount(s: GameState, i: Inst): number {
  const name = defOf(i).name;
  return s.inst.filter((o) => o.owner === i.owner && (o.loc === "party" || o.loc === "nomster" || o.loc === "boss") && defOf(o).name === name).length;
}

export function explain(s: GameState, i: Inst, key: StatKey, vs?: Inst, withAuras = true): Part[] {
  const c = defOf(i);
  const parts: Part[] = [];
  const add = (source: string, amount: number | undefined, min?: number) => {
    if (amount) parts.push(min === undefined ? { source, amount } : { source, amount, min });
  };
  const line = ({ from, a }: Carried) => {
    if (a.kind !== "static") return;
    // "+X, where X is …": the line counts once per point of damage, or per Item equipped, on this card.
    const n =
      a.per === "damage"
        ? i.damage
        : a.per === "item"
          ? i.gear.filter((g) => g.role === "equipped" && card(g.cardId).type === "item").length
          : a.per === "companion-cost"
            ? i.gear.filter((g) => g.role === "companion" && isType(card(g.cardId), "dino")).reduce((t, g) => t + (card(g.cardId).callingCost ?? 0), 0)
            : 1;
    const v = a.mod[key];
    // "While at 7 hearts or less": asked only for the stat it changes, so working out hearts here never loops.
    if (v !== undefined && a.atMostHearts != null && hearts(s, i) > a.atMostHearts) return;
    add(a.label ?? from.name, v === undefined ? undefined : v * n, a.min);
  };

  const x = key === "hearts" || key === "power" || key === "move" ? c.xStats?.includes(key) : false;
  if (x) parts.push({ source: "X", amount: xCount(s, i) });
  else if (key === "hearts") parts.push({ source: "printed", amount: i.hearts });
  else if (key === "ap") parts.push({ source: "printed", amount: c.baseAP ?? 0 });
  else if (key === "utility") parts.push({ source: "printed", amount: c.utility ?? 0 });
  else parts.push({ source: "printed", amount: c[key] ?? 0 });

  for (const x of selfAbilities(i, s, key === "power" ? vs : undefined)) line(x);
  if (key === "move") add("Nimble", nimbleExtra(genes(s, i), sectorSynergy(s, i)));
  if (withAuras) for (const x of auras(s, i)) line(x);
  const r = IN_PLAY.has(i.loc) ? rulesAt(s, i) : undefined;
  if (r && printsKind(r, "static")) for (const x of regional(s, i)) line(x);
  for (const t of timedMod(s, i, key)) add(t.source, t.amount);
  return parts;
}

/** Sum the parts. A modifier with `min` stops at that floor (and does nothing if already below it). */
export function total(parts: Part[]): number {
  let v = 0;
  for (const p of parts) if (p.min === undefined) v += p.amount;
  for (const p of parts) {
    if (p.min === undefined || v <= p.min) continue;
    v = Math.max(p.min, v + p.amount);
  }
  return Math.max(0, v);
}

/**
 * K14: while the legal actions are worked out the state is only read, so a stat asked twice has one answer. Set by
 * `readOnly`; null whenever the state may change.
 */
let memo: Map<string, number> | null = null;
let carriedMemo: Map<string, Carried[]> | null = null;
let genesMemo: Map<string, string[]> | null = null;

/** Run `fn`, which must not change the state, with stats remembered for its length. */
export function readOnly<T>(fn: () => T): T {
  if (memo) return fn();
  memo = new Map();
  carriedMemo = new Map();
  genesMemo = new Map();
  try {
    return fn();
  } finally {
    memo = null;
    carriedMemo = null;
    genesMemo = null;
  }
}

export function stat(s: GameState, i: Inst, key: StatKey, vs?: Inst): number {
  if (memo) {
    const k = `${i.id}|${key}|${vs?.id ?? ""}`;
    const hit = memo.get(k);
    if (hit !== undefined) return hit;
    const v = statNow(s, i, key, vs);
    memo.set(k, v);
    return v;
  }
  return statNow(s, i, key, vs);
}

function statNow(s: GameState, i: Inst, key: StatKey, vs?: Inst): number {
  // Purreocelium: "reduce their move to 0 until the end of turn": no bonus raises it meanwhile.
  if (key === "move" && s.effects.some((e) => e.target === i.id && e.flag === "move-zero")) return 0;
  return total(explain(s, i, key, vs));
}

/**
 * A card's move as it would be standing on `space` of its Lane (owner ruling 2026-12-06: a Move is walked one space at
 * a time, and a Sector's move change applies the moment the card enters it). Read fresh, not from the K14 memo.
 */
export function moveAt(s: GameState, i: Inst, space: number): number {
  if (space === i.space) return stat(s, i, "move");
  const was = i.space;
  const saved = memo;
  memo = null;
  i.space = space;
  try {
    return statNow(s, i, "move");
  } finally {
    i.space = was;
    memo = saved;
  }
}

/** Hearts left: the hearts stat less damage taken. */
export function hearts(s: GameState, i: Inst): number {
  return Math.max(0, stat(s, i, "hearts") - i.damage);
}
