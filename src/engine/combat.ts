// Combat (rulebook p.16-17; ENGINE_BLUEPRINT §6.4): the steps of an Attack, damage and healing.
// Split out of engine.ts in K10 with no change in behaviour.
import { bump, count, endAttack } from "./effects.ts";
import { note } from "./journal.ts";
import { card } from "../data/cards.ts";
import { defenseMechanismDamage, focusPower, quickReflexTiming, siphonHeal, boostAp, hunterXp } from "./genes.ts";
import { damageTaken, evasiveApplies, healTaken, type DamageKind } from "./replace.ts";
import { IN_PLAY, hasKeyword, printsKeyword, carried, fits, inReach } from "./stats.ts";
import { discardGear, releaseBody, leaveBoard } from "./gear.ts";
import { MAX_XP, type GameState, type Inst, type Job } from "./types.ts";
import { askDefenseOrder } from "./choices.ts";
import { actionResolved, collect, emit, pushJobs } from "./events.ts";
import { ON_BOARD, currentHearts, genesOf, lines, log, powerOf, roll, sameName, defOf } from "./query.ts";
import { reflexInRange } from "./reach.ts";
import { local } from "./board.ts";

/**
 * "Heartlink: '[name]' (Healing or Damage that affects one will affect both instead)": the card of that name its
 * explorer controls in play.
 */
export function heartlinked(s: GameState, t: Inst): Inst | undefined {
  const named = lines(s, t, "heartlink")[0]?.a.named;
  if (!named) return undefined;
  return s.inst.find((x) => x !== t && x.owner === t.owner && IN_PLAY.has(x.loc) && sameName(card(x.cardId).name, named) && currentHearts(s, x) > 0);
}

export function heal(s: GameState, t: Inst, n: number, linked = false, aboveMax = false): void {
  const before = t.damage;
  t.damage -= healTaken(s, t, n, aboveMax);
  if (t.damage < 0) t.healedAbove = true;
  log(s, `${card(t.cardId).name} heals ${before - t.damage}.`);
  if (before > t.damage) note(s, { type: "heal", target: t.id, amount: before - t.damage });
  // Scorpion Cactus: "if that Enemy Heals, send this card to Discard."
  if (before > t.damage) {
    const off = t.gear.filter((g) => printsKeyword(g.cardId, "leaves-on-heal"));
    if (off.length) {
      t.gear = t.gear.filter((g) => !off.includes(g));
      discardGear(s, off);
      log(s, `${off.map((g) => card(g.cardId).name).join(", ")} goes to the Discard.`);
    }
  }
  const other = linked ? undefined : heartlinked(s, t);
  if (other && before > t.damage) {
    log(s, `Heartlink: ${card(other.cardId).name} heals too.`);
    heal(s, other, before - t.damage, true, aboveMax);
  }
}

export function applyDamage(
  s: GameState,
  t: Inst,
  raw: number,
  piercing: boolean,
  source: Inst | null,
  kind: DamageKind = "effect",
  linked = false,
): number {
  // "Other 'Horned Fly' deal +1 Damage to the target until the end of turn": raised before anything reduces it.
  if (source && raw > 0) {
    const names = [card(source.cardId).name, ...lines(s, source, "alias").map((l) => l.a.named)];
    for (const e of s.effects) if (e.target === t.id && e.bonusFrom && names.some((n) => sameName(n, e.bonusFrom!.named)) && e.bonusFrom.except !== source.id) raw += e.bonusFrom.amount;
  }
  const { amount: n, why } = damageTaken(s, t, Math.max(0, raw), { kind, piercing });
  if (!why && n < raw && !piercing && genesOf(s, t).includes("tough-skin")) note(s, { type: "gene", gene: "tough-skin", who: t.id });
  t.damage += n;
  note(s, { type: "damage", target: t.id, amount: n, kind, ...(source ? { source: source.id } : {}) });
  // Siphon heals only on Damage dealt to an Enemy (p.iv; owner ruling 2026-12-05). A Relic is not an Enemy.
  if (source && t.owner !== source.owner && t.loc !== "relic" && siphonHeal(genesOf(s, source), n) > 0) {
    note(s, { type: "gene", gene: "siphon", who: source.id });
    source.damage -= healTaken(s, source, 1);
  }
  log(s, why ? `${card(t.cardId).name} takes no damage (${why}).` : `${card(t.cardId).name} takes ${n} damage.`);
  // "The 1st time this card is damaged each turn" (The Dawn Tree).
  if (n > 0) {
    const jobs = collect(s, "DAMAGED", t);
    if (jobs.length && bump(s, `turn:damaged:${t.id}`) === 1) pushJobs(s, jobs);
  }
  // Heartlink: the same damage lands on the linked card (once: it does not bounce back). At 0 hearts it is KO'd.
  const other = n > 0 && !linked ? heartlinked(s, t) : undefined;
  if (other) {
    other.damage += n;
    log(s, `Heartlink: ${card(other.cardId).name} takes ${n} damage too.`);
    // Owner ruling 2026-12-02: a card KO'd through its Heartlink gives no XP Prize.
    if (currentHearts(s, other) <= 0) ko(s, other, null);
  }
  return n;
}

export function advanceCombat(s: GameState) {
  const cbt = s.combat;
  if (!cbt) return;
  const atk = s.inst.find((x) => x.id === cbt.attackerId);
  const def = s.inst.find((x) => x.id === cbt.targetId);
  if (atk && !def && cbt.step === "resolve") {
    // The hit KO'd the target. The Attack resolved, so its ATTACK triggers still happen;
    // a line that needs the target finds none and does nothing.
    cbt.step = "attack_trig";
    log(s, "ATTACK trigger window.");
    if (currentHearts(s, atk) > 0) actionResolved(s, atk, collect(s, "ATTACK", atk));
    return;
  }
  if (!atk || !def) {
    endCombat(s);
    return;
  }
  if (cbt.step === "response") {
    const quiet = hasKeyword(s, atk, "quiet-attack");
    if (!cbt.order) {
      const trig = [
        evasiveApplies(s, atk, def) ? "evasive" : null,
        genesOf(s, def).includes("defense-mechanism") ? "defense-mechanism" : null,
        !quiet && genesOf(s, def).includes("quick-reflexes") && reflexInRange(s, atk, def) ? "quick-reflexes" : null,
        hasKeyword(s, def, "reflect") ? "reflect" : null,
        hasKeyword(s, def, "defense-release-odds") ? "release-odds" : null,
      ].filter((x): x is string => x !== null);
      // More than one DEFENSE trigger: the attacking explorer orders them (rulebook p.13, Phases of Combat step 3; owner,
      // 2026-12-11, replacing 2026-11-29's "the defending explorer").
      if (trig.length > 1) {
        cbt.order = [];
        askDefenseOrder(s, atk.owner, trig);
        if (s.queue.length) return;
      } else cbt.order = trig;
    }
    s.active = atk.owner;
    cbt.step = "defense";
    log(s, "Defense trigger window.");
    for (const tr of cbt.order) {
      if (currentHearts(s, atk) <= 0) break;
      if (tr === "evasive") {
        const r = roll(s);
        log(s, `${card(def.cardId).name}: Evasive Maneuvers rolls ${r}.`);
        if (r % 2 === 0) {
          log(s, "The Attack is cancelled.");
          endCombat(s);
          return;
        }
      } else if (tr === "release-odds") {
        // Pöhm: "DEFENSE: Roll a d6, if odds, Release this card." The Attack then has no target.
        const r = roll(s);
        log(s, `${card(def.cardId).name} rolls ${r}.`);
        if (r % 2 === 1) {
          releaseBody(s, def);
          endCombat(s);
          log(s, "The Attack has no target.");
          return;
        }
      } else if (tr === "reflect") {
        // Smandergeist: "DEFENSE: Roll a d6; if evens, Reflect Attack Damage back to the Attacker."
        const r = roll(s);
        log(s, `${card(def.cardId).name}: Reflect rolls ${r}.`);
        if (r % 2 === 0) cbt.reflect = true;
      } else if (tr === "defense-mechanism") {
        // Serpent's Ruins: "Defense Mechanism will deal 2 Damage when triggered, while Local."
        note(s, { type: "gene", gene: "defense-mechanism", who: def.id });
        applyDamage(s, atk, hasKeyword(s, def, "dm-two") ? 2 : defenseMechanismDamage(genesOf(s, def)), false, def);
        // Owner ruling 2026-12-02: a Defense Mechanism kill gives its XP Prize but triggers no SLAYER.
        if (currentHearts(s, atk) <= 0) {
          ko(s, atk, def.owner, undefined, def);
          return;
        }
      } else if (tr === "quick-reflexes") {
        // Voltaraptor Amos: "If this card would roll for Quick Reflex, the roll is automatically evens."
        const evens = hasKeyword(s, def, "reflex-evens");
        const qr = evens ? 2 : roll(s);
        const reflex = quickReflexTiming(genesOf(s, def), qr, quiet);
        if (reflex) {
          note(s, { type: "gene", gene: "quick-reflexes", who: def.id });
          log(s, evens ? "Quick Reflex: automatically evens." : `Quick Reflex rolls ${qr}.`);
          if (reflex === "before") applyDamage(s, atk, powerOf(s, def), false, def);
          else cbt.qrAfter = true;
        }
      }
    }
    if (currentHearts(s, atk) <= 0) ko(s, atk, def.owner, def);
    return;
  }
  if (cbt.step === "defense") {
    cbt.step = "resolve";
    if (currentHearts(s, atk) <= 0) {
      log(s, "Attacker is gone; resolve skipped.");
      endCombat(s);
      return;
    }
    const focusRoll = genesOf(s, atk).includes("focus") ? roll(s) : 0;
    const pow = focusPower(powerOf(s, atk, def), genesOf(s, atk), focusRoll);
    atk.attacksDeclared += 1;
    if (focusRoll) log(s, `Focus rolls ${focusRoll}.`);
    if (focusRoll === 6) note(s, { type: "gene", gene: "focus", who: atk.id });
    const piercing = hasKeyword(s, atk, "piercing");
    // Volley from Above: the Attack Damage lands as AOE Damage on the target and the other cards in its Sector.
    const volley = hasKeyword(s, atk, "volley");
    const splash = volley ? s.inst.filter((x) => x !== atk && x !== def && ON_BOARD.has(x.loc) && currentHearts(s, x) > 0 && local(s, x, def)) : [];
    if (cbt.reflect) {
      // Reflect: the Attack Damage goes back to the Attacker instead of the target.
      log(s, `${card(def.cardId).name} Reflects the Attack Damage.`);
      applyDamage(s, atk, pow, piercing, def, "attack");
    } else {
      applyDamage(s, def, pow, piercing, atk, volley ? "aoe" : "attack");
      for (const x of splash) applyDamage(s, x, pow, piercing, atk, "aoe");
      // Pass needs a successful Attack (rulebook p.9; owner ruling 2026-12-05): the target is marked when the hit lands,
      // not when the Attack is declared, so a cancelled Attack lets nobody Pass.
      def.attackedThisTurn = true;
    }
    // Voltaraptor, Kangoroh: "If this card Attacks the same target 2X on your turn": the second Attack must hit
    // (owner ruling 2026-12-02); a Reflected Attack does not hit its target. Triggered after the hit's KO, so a line
    // that needs the target (Kangoroh's Destroy) finds none if it fell.
    const repeat = !cbt.reflect && count(s, `turn:attacks:${atk.id}:${def.id}`) === 2;
    endAttack(s);
    if (cbt.qrAfter && currentHearts(s, atk) > 0) {
      applyDamage(s, atk, powerOf(s, def), false, def);
    }
    if (currentHearts(s, def) <= 0) ko(s, def, atk.owner, atk);
    // The others K.O.'d by the Volley: an AOE Attack, so their XP Prizes are the Attacker's and SLAYER counts them
    // (owner ruling 2026-12-02; plain AOE Damage gives none).
    if (splash.length) koMany(s, splash.filter((x) => s.inst.includes(x) && currentHearts(s, x) <= 0), atk.owner, atk);
    if (currentHearts(s, atk) <= 0) ko(s, atk, def.owner, def);
    if (repeat && s.inst.includes(atk)) emit(s, "REPEAT_ATTACK", atk, def);
    return;
  }
  if (cbt.step === "resolve") {
    cbt.step = "attack_trig";
    log(s, "ATTACK trigger window.");
    if (currentHearts(s, atk) > 0) runAttackTrig(s, atk, def);
    return;
  }
  endCombat(s);
  log(s, "Combat ends.");
}

export function runAttackTrig(s: GameState, atk: Inst, def: Inst) {
  // The Attack has resolved: its ATTACK lines, and Imposing's damage, in one batch.
  actionResolved(s, atk, collect(s, "ATTACK", atk, def));
}

/**
 * `killer`: the explorer who gains the XP Prize, or null when nobody does. `by`: the card that did the KO, whose
 * SLAYER lines then trigger ("whenever this card K.O.'s another card", p.19); unset when no card did (an Event).
 */
/**
 * `by`: the card that made the KO, for SLAYER. `credit`: the card Hunter and Boost count it for (owner ruling 2026-12-05:
 * every Enemy KO the card makes, a Defense Mechanism kill included, which still triggers no SLAYER); `by` unless given.
 */
/** Combat is over: pay the XP Prizes it earned (rulebook p.14: "at the end of Combat"). */
export function endCombat(s: GameState) {
  const prizes = s.combat?.prizes ?? [];
  s.combat = null;
  for (const p of prizes) {
    const pl = s.players[p.who]!;
    pl.xp = Math.min(MAX_XP, pl.xp + p.xp);
  }
}

export function ko(s: GameState, t: Inst, killer: 0 | 1 | null, by?: Inst, credit: Inst | undefined = by) {
  koMany(s, [t], killer, by, credit);
}

/** Cards KO'd at the same moment: their KO'd triggers, and the SLAYER triggers of the card that did it, as one batch. */
export function koMany(s: GameState, ts: Inst[], killer: 0 | 1 | null, by?: Inst, credit: Inst | undefined = by) {
  const jobs: Job[] = [];
  // Heartlink (owner ruling 2026-12-02): when one of the pair is KO'd, the other is KO'd too, giving no XP Prize.
  const linked: Inst[] = [];
  for (const t of ts) {
    if (!s.inst.includes(t)) continue;
    const c = defOf(t);
    log(s, `${c.name} is KO'd.`);
    note(s, { type: "ko", target: t.id, cardId: t.cardId, killer });
    jobs.push(...collect(s, "KO", t));
    // Owner ruling 2026-12-02: SLAYER is only for KOs of Enemies (not an Ally, not a Relic, which is neither).
    if (by && by !== t && s.inst.includes(by) && t.owner !== by.owner && t.loc !== "relic") {
      const slay = collect(s, "SLAYER", by, t);
      if (slay.length) note(s, { type: "slayer", by: by.id, target: t.id });
      jobs.push(...slay);
    }
    if (t.loc === "boss") {
      s.winner = (t.owner ^ 1) as 0 | 1;
      s.phase = "game_over";
      return;
    }
    // Hunter and Boost (p.iii; owner ruling 2026-12-05): every Enemy KO the card makes. A Relic is not an Enemy.
    if (credit && credit !== t && s.inst.includes(credit) && t.owner !== credit.owner && t.loc !== "relic") {
      const g = genesOf(s, credit);
      const xp = hunterXp(g);
      if (xp) {
        note(s, { type: "gene", gene: "hunter", who: credit.id });
        const k = s.players[credit.owner]!;
        k.xp = Math.min(MAX_XP, k.xp + xp);
        log(s, "Hunter: +1 XP.");
      }
      if (boostAp(g)) note(s, { type: "gene", gene: "boost", who: credit.id });
      credit.ap += boostAp(g);
    }
    // Rulebook p.14: the XP Prize is only live in the Nomster Lane, and is given at the end of Combat (owner ruling
    // 2026-12-05); a KO outside Combat pays it at once.
    if (c.xpWhenKilled && t.loc === "nomster" && killer !== null && killer !== t.owner) {
      if (s.combat) (s.combat.prizes ??= []).push({ who: killer, xp: c.xpWhenKilled });
      else {
        const k = s.players[killer]!;
        k.xp = Math.min(MAX_XP, k.xp + c.xpWhenKilled);
      }
    }
    const toHand = koReturnsToHand(s, t);
    const partner = heartlinked(s, t);
    if (partner && !ts.includes(partner)) linked.push(partner);
    leaveBoard(s, t);
    if (toHand) {
      // Sword Head's Arena: "If a card named 'Swordhead' is KO'd while here, Return it to their owner's hand."
      const pl = s.players[t.owner]!;
      const ix = pl.discard.lastIndexOf(t.cardId);
      if (ix >= 0) pl.hand.push(...pl.discard.splice(ix, 1));
      log(s, `${c.name} returns to ${pl.name}'s hand (${toHand}).`);
    }
  }
  pushJobs(s, jobs);
  const fall = linked.filter((x) => s.inst.includes(x));
  if (fall.length) {
    for (const x of fall) log(s, `Heartlink: ${card(x.cardId).name} falls with its pair.`);
    koMany(s, fall, null);
  }
}

/** A card in play whose line returns `t` to its owner's hand when it is KO'd here; that card's name, or undefined. */
function koReturnsToHand(s: GameState, t: Inst): string | undefined {
  for (const x of s.inst) {
    if (x === t || !IN_PLAY.has(x.loc) || currentHearts(s, x) <= 0) continue;
    for (const l of carried(x, s)) {
      const a = l.a;
      if (a.kind === "keyword" && a.keyword === "ko-to-hand" && fits(a.scope, t, s) && inReach(s, x, t, a.scope.where)) return l.from.name;
    }
  }
  return undefined;
}
