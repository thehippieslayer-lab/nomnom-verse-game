// Effect primitives (ENGINE_BLUEPRINT §5.3): what each line of card text does when it resolves.
// Split out of engine.ts in K10 with no change in behaviour.
import { card } from "../data/cards.ts";
import { describeSpace, laneLength, laneOf, laneSectors, local, sameSector, sectorOf, sectorRules, sectorsApart } from "./board.ts";
import { shuffle } from "./rng.ts";
import { addEffect } from "./effects.ts";
import { canBeStunned } from "./replace.ts";
import { carried, fits, hasKeyword, ignoresRegional, inReach, isType, printsKeyword, sectorSynergy, synergies, moveAt } from "./stats.ts";
import { MAX_XP, NOMSTER_SLOTS, type ChoiceOption, type Effect, type GearRole, type GameState, type Inst, type Job, type Player } from "./types.ts";
import { ask, askDiscard, askResearch, askReturnOrder } from "./choices.ts";
import { applyDamage, heal, endCombat, ko, koMany } from "./combat.ts";
import { calledInto, changedSector, emit, noticeEnter, entering, collect, pushJobs, drain, actionResolved } from "./events.ts";
import { addGear, attachCost, mayEquip, releaseBody, releaseGear, returnToHand, roomForCompanion, roomToEquip, roomToPack } from "./gear.ts";
import { ON_BOARD, callSpaces, clone, currentHearts, defOf, freeNomsterSpaces, hasBody, isPathfinder, keyTaken, log, otherLocals, rival, roll, sameName, unique, pickPool } from "./query.ts";
import { note } from "./journal.ts";
import { targets, nomsterOn } from "./reach.ts";
import { bump, count, hasFlag } from "./effects.ts";
import { draw, spawn } from "./setup.ts";

/**
 * "Foods will Heal 2X hearts": 2 for the Sector that says so, times 2 for each Relic within reach that does.
 * Owner ruling 2026-12-01: the effects multiply (Golden Boar with Dockside Kraken heals 4X).
 */
export function foodMultiple(s: GameState, at: Inst): number {
  const relics = s.inst.filter(
    (o) =>
      o.loc === "relic" &&
      currentHearts(s, o) > 0 &&
      carried(o, s).some((x) => x.a.kind === "keyword" && x.a.keyword === "foods-heal-double" && inReach(s, o, at, x.a.scope.where)),
  ).length;
  return 2 ** (relics + (hasKeyword(s, at, "foods-heal-double") ? 1 : 0));
}

export function searchCall(s: GameState, p: Player, bearer: Inst, named: string, from?: "deck"): void {
  const zones: string[][] = from === "deck" ? [p.deck] : [p.deck, p.hand, p.discard];
  for (const zone of zones) {
    const ix = zone.findIndex((id) => card(id).name === named);
    if (ix < 0) continue;
    // Owner ruling 2026-11-30: with no free slot for it, the card is not Called.
    const found = card(zone[ix]!);
    const room = printsKeyword(found.id, "companion") ? roomForCompanion(s, bearer) : mayEquip(s, bearer, found);
    if (!room) {
      log(s, `${card(bearer.cardId).name} has no room for ${found.name}; it is not Called.`);
      return;
    }
    const [cardId] = zone.splice(ix, 1);
    // Rulebook p.viii: a deck that was searched is shuffled after.
    if (zone === p.deck) p.deck = shuffle(p.deck, s.seed + 700 + s.dice);
    const role: GearRole = printsKeyword(cardId!, "companion") ? "companion" : "equipped";
    const g = addGear(s, bearer, cardId!, p.id, role);
    log(s, `${card(bearer.cardId).name} searches ${card(cardId!).name}.`);
    // A Search and Call: no CALL line of the card it brings (owner ruling 2026-12-02).
    void g;
    return;
  }
}

/** The effect primitives (ENGINE_BLUEPRINT §5.3): the only code that changes the game for a card. */
export function runEffect(s: GameState, j: Job, e: Effect): void {
  const self = s.inst.find((x) => x.id === j.self);
  const target = j.target ? s.inst.find((x) => x.id === j.target) : undefined;
  const name = card(j.cardId).name;
  const pl = s.players[j.owner]!;
  switch (e.do) {
    case "walk-on": {
      // The rest of a Move after the Sector it walked into had its say (owner rulings 2026-12-06).
      if (self && ON_BOARD.has(self.loc) && currentHearts(s, self) > 0) walk(s, self, e.dest, e.steps, e.start, e.allow);
      return;
    }
    case "heal": {
      if (e.who === "party" || e.who === "local-allies" || e.who === "near-allies") {
        const n = e.amount === "roll" ? roll(s) : e.amount === "full" ? 99 : e.amount;
        if (e.amount === "roll") log(s, `${name} rolls ${n}.`);
        const near = (x: Inst) => {
          if (local(s, x, j.at)) return true;
          return e.who === "near-allies" && sectorsApart(s, x, j.at) === 1;
        };
        const group = s.inst.filter(
          (x) => x.owner === j.owner && currentHearts(s, x) > 0 && (e.who === "party" ? x.loc === "party" : ON_BOARD.has(x.loc) && near(x)),
        );
        for (const i of group) heal(s, i, n, false, !!e.aboveMax);
        return;
      }
      if (e.who !== "any-ally") {
        const t = e.who === "self" ? self : target;
        if (!t) return;
        let n = 0;
        if (e.amount === "roll") {
          n = roll(s);
          log(s, `${name} rolls ${n}.`);
        } else n = e.amount === "full" ? t.damage : e.amount;
        const times = j.event === "RELEASE" && isType(card(j.cardId), "food") ? foodMultiple(s, j.at) : 1;
        if (times > 1) {
          n *= times;
          log(s, `${name} heals ${times}X here.`);
        }
        heal(s, t, n, false, !!e.aboveMax);
        return;
      }
      // "Heal N hearts on any Ally": the controller picks one of their other cards in play.
      // "Any Ally" includes the card itself (owner ruling 2026-12-03); a card that has left play is not there to pick.
      const allies = s.inst.filter((i) => i.owner === j.owner && currentHearts(s, i) > 0 && ON_BOARD.has(i.loc));
      const n = e.amount === "roll" ? roll(s) : e.amount === "full" ? 99 : e.amount;
      if (!allies.length) {
        if (j.may) s.stack = s.stack.filter((x) => x !== j);
        return;
      }
      const options: ChoiceOption[] = allies.map((i) => ({ label: `Heal ${card(i.cardId).name} by ${n}`, value: i.id }));
      if (j.may) options.push({ label: "Decline", value: null });
      ask(s, j.owner, `${name}: heal any Ally by ${n}`, options, { do: "heal-ally", ctx: { n, job: j.id, ...(e.aboveMax ? { aboveMax: 1 } : {}) } });
      return;
    }
    case "damage": {
      if (e.who === "target") {
        if (!target || !s.inst.includes(target)) return;
        // A Sector's own line is Regional Effects (p.27): Immune cards take none of it, and its K.O. gives no XP Prize.
        const fromSector = card(j.cardId).type === "sector";
        if (fromSector && ignoresRegional(s, target)) {
          log(s, `${card(target.cardId).name} is Immune to Regional Effects.`);
          return;
        }
        applyDamage(s, target, e.amount, !!e.piercing, fromSector ? null : (self ?? null), e.aoe ? "aoe" : "effect");
        if (currentHearts(s, target) <= 0) ko(s, target, e.aoe || fromSector ? null : j.owner, fromSector ? undefined : self);
        return;
      }
      if (e.who === "self") {
        if (!self || !s.inst.includes(self)) return;
        // A Sector's own line is Regional Effects (p.27): Immune and Digging cards take none, and its K.O. gives no XP.
        const fromSector = card(j.cardId).type === "sector";
        if (fromSector && ignoresRegional(s, self)) return;
        if (e.unlessSynergy && synergies(s, self).includes(e.unlessSynergy)) return;
        applyDamage(s, self, e.amount, false, null, e.aoe ? "aoe" : "effect");
        if (currentHearts(s, self) <= 0) ko(s, self, fromSector ? null : j.owner);
        return;
      }
      if (e.who === "sector-all") {
        // "Deal 2 AOE Damage to all Locals": every card in this Sector on the Lane of the card the line speaks for, the
        // mover too (owner ruling 2026-12-02: AOE damage hits only the Lane it is in), and a Relic under it.
        const sec = j.sector ?? (sectorOf(s, j.at) && { owner: sectorOf(s, j.at)!.owner, index: sectorOf(s, j.at)!.index });
        if (!sec) return;
        const hit = s.inst.filter((x) => {
          if (!(x.loc === "party" || x.loc === "nomster" || x.loc === "boss" || x.loc === "relic") || currentHearts(s, x) <= 0) return false;
          if (x.loc === "relic") return x.sector?.owner === sec.owner && x.sector.index === sec.index;
          const at = sectorOf(s, x);
          return !!at && at.owner === sec.owner && at.index === sec.index && laneOf(x) === laneOf(j.at) && !ignoresRegional(s, x);
        });
        for (const t of hit) applyDamage(s, t, e.amount, false, null, e.aoe ? "aoe" : "effect");
        koMany(s, hit.filter((t) => s.inst.includes(t) && currentHearts(s, t) <= 0), null, undefined, card(j.cardId).type === "sector" ? undefined : (self ?? undefined));
        return;
      }
      // "All Local and Adjacent cards": the Sector it stood in and the next one along its Lane, either way.
      const hit =
        e.who === "near"
          ? s.inst.filter(
              (x) =>
                x.id !== j.self &&
                (x.loc === "party" || x.loc === "nomster" || x.loc === "boss" || x.loc === "relic") &&
                currentHearts(s, x) > 0 &&
                (local(s, x, j.at) || ((x.loc === "relic" || laneOf(x) === laneOf(j.at)) && sectorsApart(s, x, j.at) === 1)),
            )
          : otherLocals(s, j.at, j.self);
      for (const t of hit) applyDamage(s, t, e.amount, false, null, e.aoe ? "aoe" : "effect");
      // Owner ruling 2026-11-27: nobody gains the XP Prize of a Nomster KO'd by Bugadon's explosion.
      koMany(s, hit.filter((t) => s.inst.includes(t) && currentHearts(s, t) <= 0), e.aoe ? null : j.owner, self);
      return;
    }
    case "stun": {
      if (!target) return;
      if (canBeStunned(s, target)) {
        target.stunned = true;
        log(s, `${card(target.cardId).name} is stunned.`);
      }
      return;
    }
    case "destroy-item": {
      const guarded = (g: { cardId: string }) =>
        !!target &&
        ["artifact", "mod"].some((t) => isType(card(g.cardId), t)) &&
        s.inst.some((x) => x.owner === target.owner && ON_BOARD.has(x.loc) && sameSector(s, x, target) && hasKeyword(s, x, "guards-artifacts-mods"));
      const items = target
        ? target.gear.filter((g) => g.role === "equipped" && card(g.cardId).type === "item" && (!e.types || e.types.some((t) => isType(card(g.cardId), t))) && !guarded(g))
        : [];
      if (!target || !items.length) return;
      ask(
        s,
        j.owner,
        `${name}: destroy which Item on ${card(target.cardId).name}?`,
        [...items.map((g): ChoiceOption => ({ label: `Destroy ${card(g.cardId).name}`, value: g.id })), ...(e.may ? [{ label: "Destroy none", value: null }] : [])],
        {
          do: "destroy-item",
          ctx: { targetId: target.id, by: j.cardId, job: j.id, self: j.self, then: e.then ? JSON.stringify(e.then) : null, release: e.resolveRelease ? 1 : 0 },
        },
      );
      return;
    }
    case "search-call": {
      if (self) searchCall(s, pl, self, e.named, e.from);
      return;
    }
    case "search": {
      const fitsSearch = (id: string) =>
        e.named
          ? card(id).name === e.named
          : e.cardTypes
            ? e.cardTypes.includes(card(id).type)
            : e.types
              ? e.types.some((t) => isType(card(id), t))
              : e.cardType
            ? card(id).type === e.cardType || (!!e.orPathfinder && isPathfinder(card(id)))
            : !!e.type && isType(card(id), e.type);
      const found = unique([...pl.deck, ...(e.from === "any" ? pl.discard : [])].filter(fitsSearch));
      if (!found.length) {
        log(s, `${name}: nothing found.`);
        return;
      }
      // Every decision goes to the player: with more than one different card to take, they pick.
      const opts: ChoiceOption[] = found.map((id) => ({ label: `Take ${card(id).name}`, value: id }));
      // A Search a line says "may" make: the explorer can take nothing.
      if (j.may) opts.push({ label: "Take none", value: null });
      ask(s, j.owner, `${name}: take which card${e.from === "any" ? "" : " from your deck"}?`, opts, {
        do: "search-take",
        ctx: { who: j.owner },
      });
      return;
    }
    case "discard": {
      if (e.who === "self") {
        askDiscard(s, j.owner, name, e.n);
        return;
      }
      ask(s, j.owner, `${name}: which Explorer Discards ${e.n}?`, ([rival(j.owner), j.owner] as const).map((w) => ({ label: s.players[w]!.name, value: String(w) })), {
        do: "discard-who",
        ctx: { name, n: e.n },
      });
      return;
    }
    case "call-body": {
      const id = findToCall(s, j.owner, e.named, e.from);
      if (!id) {
        log(s, `${name}: no "${e.named}" to Call.`);
        return;
      }
      if (!canCallBody(s, j.owner, id)) return;
      if (e.may) {
        ask(s, j.owner, `${name}: Call ${card(id).name}?`, [{ label: `Call ${card(id).name}`, value: id }, { label: "Decline", value: null }], {
          do: "call-body",
          ctx: { who: j.owner, from: e.from },
        });
        return;
      }
      callBody(s, j.owner, id, e.from);
      return;
    }
    case "pull-here": {
      if (!self || !target || !s.inst.includes(target)) return;
      const sec = sectorOf(s, self);
      if (!sec) return;
      const spaces = Array.from({ length: sec.spaces }, (_, k) => sec.first + k);
      const to = spaces.reduce((a, b) => (Math.abs(b - target.space) < Math.abs(a - target.space) ? b : a));
      target.space = to;
      log(s, `${name}: ${card(target.cardId).name} is Warped into ${card(sec.cardId).name}.`);
      noticeEnter(s, target);
      return;
    }
    case "reveal-top": {
      const top = pl.deck[0];
      if (!top) return;
      log(s, `${pl.name} reveals ${card(top).name}.`);
      if (e.named ? card(top).name === e.named : isType(card(top), e.type)) j.effects.unshift(...clone(e.then));
      return;
    }
    case "restrict": {
      const group = e.who === "local" ? s.inst.filter((x) => ON_BOARD.has(x.loc) && currentHearts(s, x) > 0 && local(s, x, j.at)) : [e.who === "self" ? self : target];
      const what = e.flag === "no-attack" ? "cannot declare Attacks" : e.flag === "disabled-items" ? `${e.types ? e.types.join(" and ") : "Item"}s Disabled` : e.flag;
      for (const t of group) {
        if (!t || !s.inst.includes(t)) continue;
        addEffect(s, { source: j.self, target: t.id, label: name, flag: e.flag, until: e.until, ...(e.types ? { types: e.types } : {}) });
        log(s, `${card(t.cardId).name}: ${what} (${name}).`);
      }
      return;
    }
    case "hex-from-discard": {
      if (!target || !s.inst.includes(target)) return;
      const ix = pl.discard.lastIndexOf(j.cardId);
      if (ix < 0) return;
      if (!roomToEquip(s, target)) {
        log(s, `${name} cannot attach: ${defOf(target).name} has no free Utility slot.`);
        return;
      }
      pl.discard.splice(ix, 1);
      addGear(s, target, j.cardId, j.owner, "hex");
      log(s, `${name} Attaches to ${defOf(target).name}.`);
      return;
    }
    case "warp-back": {
      const target = e.who === "self" ? self : j.target ? s.inst.find((x) => x.id === j.target) : undefined;
      if (!target || !s.inst.includes(target) || !(target.loc === "party" || target.loc === "nomster")) return;
      // A Party walks its Lane upward from its Entrance; Nomsters advance the other way, onto the enemy Party.
      const dir = (target.loc === "party" ? -1 : 1) * (e.forward ? -1 : 1);
      const lane = laneOf(target);
      const last = laneLength(s, lane) - 1;
      const from = target.space < 0 ? 0 : target.space;
      let to = Math.max(0, Math.min(last, from + dir * e.spaces));
      // A Nomster never shares a space with another of its explorer's: it stops at the nearest free one short of it.
      while (target.loc === "nomster" && to !== from && s.inst.some((x) => x !== target && x.loc === "nomster" && x.owner === target.owner && x.space === to)) to -= dir;
      if (to === from) return;
      const was = sectorOf(s, target);
      target.space = to;
      log(s, `${name}: ${defOf(target).name} is Warped ${e.forward ? "forward" : "back"} to ${describeSpace(s, lane, to)}.`);
      changedSector(s, target, was);
      return;
    }
    case "mastermind": {
      const mine = s.inst.filter((x) => x.owner === j.owner && x.loc === "nomster" && currentHearts(s, x) > 0);
      if (mine.length < 2) return;
      ask(s, j.owner, `${name}: Warp which Nomster Ally?`, mine.map((x) => ({ label: `Warp ${defOf(x).name}`, value: x.id })), { do: "mastermind-from", ctx: { by: name } });
      return;
    }
    case "tool-a-port": {
      const party = s.inst.filter((x) => x.owner === j.owner && x.loc === "party");
      const options: ChoiceOption[] = [];
      for (const b of party)
        for (const g of b.gear)
          if (card(g.cardId).type === "item" && g.owner === j.owner && party.some((o) => o !== b && (roomToEquip(s, o) || roomToPack(o))))
            options.push({ label: `${card(g.cardId).name} from ${defOf(b).name}`, value: `${b.id}|${g.id}` });
      if (!options.length) return;
      ask(s, j.owner, `${name}: Warp which Item?`, options, { do: "toolaport-from", ctx: { by: name } });
      return;
    }
    case "loot": {
      if (!self || !fits({ who: "self", named: e.named }, self, s)) return;
      ask(s, self.owner, `${name}: Draw 1 and Discard 1?`, [{ label: "Draw 1 and Discard 1", value: "yes" }, { label: "Decline", value: null }], { do: "loot", ctx: { who: self.owner, by: name } });
      return;
    }
    case "warp-to-synergy": {
      if (!self || !(self.loc === "nomster" || self.loc === "party")) return;
      if (sectorSynergy(s, self) === e.synergy) return;
      const lane = laneOf(self);
      const here = sectorOf(s, self);
      if (!here) return;
      // The nearest Sector of that Synergy along its Lane with a free space for it; the nearest space in it.
      const free = (sp: number) => self.loc !== "nomster" || !s.inst.some((x) => x !== self && x.loc === "nomster" && x.owner === self.owner && x.space === sp);
      const cands = laneSectors(s, lane)
        .filter((x) => card(sectorRules(s, x.owner, x.index)).synergy === e.synergy)
        .map((x) => ({ x, spaces: Array.from({ length: x.spaces }, (_, k) => x.first + k).filter(free) }))
        .filter((c) => c.spaces.length);
      if (!cands.length) return;
      const dist = (c: (typeof cands)[number]) => Math.abs(c.x.k - here.k);
      const best = cands.reduce((a, b) => (dist(b) < dist(a) ? b : a));
      const to = best.spaces.reduce((a, b) => (Math.abs(b - self.space) < Math.abs(a - self.space) ? b : a));
      self.space = to;
      log(s, `${name}: Warps to ${describeSpace(s, lane, to)}.`);
      noticeEnter(s, self);
      return;
    }
    case "flag-self": {
      if (!self) return;
      addEffect(s, { source: j.self, target: self.id, label: e.label, until: "end-of-turn" });
      log(s, `${defOf(self).name}: ${e.label} this turn.`);
      return;
    }
    case "count": {
      const n = bump(s, `turn:count:${j.owner}:${e.key}`);
      if (n === e.n) j.effects.unshift(...clone(e.then));
      return;
    }
    case "cancel-move": {
      s.cancelMove = true;
      log(s, `${name} cancels the Move.`);
      return;
    }
    case "call-from-discard": {
      // Zoe's Garage: an Artifact or Mod from the Discard, paid for, onto a Party Ally with room (as a Call).
      const options = unique(pl.discard)
        .filter((id) => card(id).type === "item" && e.types.some((t) => isType(card(id), t)))
        .filter((id) => s.inst.some((x) => x.owner === j.owner && x.loc === "party" && mayEquip(s, x, card(id)) && attachCost(s, card(id), x) <= pl.xp))
        .map((id) => ({ label: `Call ${card(id).name}`, value: id }));
      if (!options.length) {
        log(s, `${name}: no ${e.types.join(" or ")} in the Discard can be Called.`);
        return;
      }
      ask(s, j.owner, `${name}: Call which card from your Discard?`, [...options, { label: "None", value: null }], { do: "garage-card", ctx: { who: j.owner, by: name } });
      return;
    }
    case "discard-damage": {
      // Hush Street Alley: the card to Discard, then the Local that takes X.
      if (!pl.hand.length) return;
      ask(s, j.owner, `${name}: Discard which card (X = its Calling Cost)?`, unique(pl.hand).map((id) => ({ label: `Discard ${card(id).name} (X = ${card(id).callingCost ?? 0})`, value: id })), {
        do: "alley-discard",
        ctx: { who: j.owner, job: j.id },
      });
      return;
    }
    case "rewrite-sector": {
      // A Relic lies under its Sector; a card on the board stands in one.
      const spot = self?.loc === "relic" ? self.sector : self ? sectorOf(s, self) : undefined;
      const sec = spot && laneSectors(s, 0).find((x) => x.owner === spot.owner && x.index === spot.index);
      if (!self || !sec) return;
      s.rewrites = [...(s.rewrites ?? []).filter((r) => !(r.owner === sec.owner && r.index === sec.index)), { owner: sec.owner, index: sec.index, cardId: e.cardId, source: self.id }];
      log(s, `${name}: ${card(sec.cardId).name} loses all effects and is now ${card(e.cardId).name}.`);
      return;
    }
    case "create-token": {
      // The Poji King: a Token Nomster of its explorer's, on a free space of this Sector's Nomster side. Not a Call: no
      // DP, no Nomster action; it needs a free Nomster slot.
      if (!self) return;
      const sec = sectorOf(s, self);
      if (!sec) return;
      const lane = (j.owner ^ 1) as 0 | 1;
      const here = laneSectors(s, lane).find((x) => x.owner === sec.owner && x.index === sec.index)!;
      const spaces = Array.from({ length: here.spaces }, (_, k) => here.first + k).filter((sp) => freeNomsterSpaces(s, j.owner).includes(sp));
      const slots = s.inst.filter((x) => x.owner === j.owner && x.loc === "nomster").map((x) => x.slot);
      if (!spaces.length || slots.length >= NOMSTER_SLOTS) {
        log(s, `${name}: no free Nomster space in this Sector for a ${card(e.cardId).name}.`);
        return;
      }
      ask(s, j.owner, `${name}: place the ${card(e.cardId).name} on which space?`, spaces.map((sp) => ({ label: `On ${describeSpace(s, lane, sp)}`, value: String(sp) })), {
        do: "create-token",
        ctx: { who: j.owner, cardId: e.cardId, by: name },
      });
      return;
    }
    case "free-attack": {
      // Sword Head: "may Attack them as a Response for 0 AP, even while resting". Stunned, it cannot (no card actions).
      if (!self || !target || s.combat || self.stunned || hasFlag(s, self, "no-attack")) return;
      if (!targets(s, self).includes(target)) return;
      const resume = s.queueResume ?? s.active;
      s.combat = { attackerId: self.id, targetId: target.id, step: "response", qrAfter: false, priority: target.owner, resume };
      note(s, { type: "attack", attacker: self.id, target: target.id });
      emit(s, "DECLARE", self, target);
      s.active = target.owner;
      log(s, `${name} declares Attack on ${card(target.cardId).name} as a Response, for 0 AP.`);
      return;
    }
    case "mark-target": {
      if (!target || !s.inst.includes(target)) return;
      // One card's mark does not stack with itself: a second Attack by the same Fly leaves it at +1 (reading).
      if (s.effects.some((x) => x.source === j.self && x.target === target.id && x.bonusFrom)) return;
      addEffect(s, { source: j.self, target: target.id, label: name, bonusFrom: { named: e.named, except: j.self, amount: e.amount }, until: "end-of-turn" });
      log(s, `${name}: other "${e.named}" deal +${e.amount} Damage to ${card(target.cardId).name} until the end of turn.`);
      return;
    }
    case "respawn": {
      // Once per game: a card that has Respawned does not do it again.
      const was = j.at;
      if (was.respawned || s.inst.some((x) => x.id === was.id)) return;
      const owner = s.players[was.owner]!;
      // Owner ruling 2026-12-03: once per game per card. Copies cannot be told apart once in a pile, so the explorer has
      // as many Respawns of this card as copies of it they own.
      const copies =
        [...owner.deck, ...owner.hand, ...owner.discard].filter((id) => id === was.cardId).length +
        s.inst.filter((x) => x.owner === was.owner && (x.cardId === was.cardId || (x.under ?? []).includes(was.cardId))).length;
      const key = `game:respawn:${was.owner}:${was.cardId}`;
      if (count(s, key) >= copies) return;
      bump(s, key);
      const ix = owner.discard.lastIndexOf(was.cardId);
      if (ix < 0 || was.loc !== "nomster") return;
      if (s.inst.some((x) => x.owner === was.owner && x.loc === "nomster" && x.space === was.space)) return;
      owner.discard.splice(ix, 1);
      const c = card(was.cardId);
      owner.dpFree -= c.dp ?? c.callingCost ?? 0;
      const body = spawn(s, was.cardId, was.owner, "nomster", was.slot, { space: was.space, resting: true, ap: 0, respawned: true });
      body.damage = Math.max(0, (c.hearts ?? 0) - e.hearts);
      log(s, `${c.name} Respawns, Resting, with ${e.hearts} hearts.`);
      return;
    }
    case "reveal-take": {
      const top = pl.deck.splice(0, e.n);
      if (!top.length) return;
      log(s, `${pl.name} reveals ${top.map((id) => card(id).name).join(", ")}.`);
      const takeable = unique(top.filter((id) => !e.cardType || card(id).type === e.cardType));
      const where = e.rest ?? "top";
      if (!takeable.length) {
        askReturnOrder(s, j.owner, name, top, [], where);
        return;
      }
      const options: ChoiceOption[] = takeable.map((id) => ({ label: `Take ${card(id).name}`, value: id }));
      if (!e.must) options.push({ label: "Take none", value: null });
      ask(s, j.owner, `${name}: place ${e.must ? "" : "up to "}1 ${e.cardType ?? "card"} into your hand?`, options, {
        do: "reveal-take",
        ctx: { who: j.owner, name, cards: top.join(","), where },
      });
      return;
    }
    case "draw": {
      draw(pl, e.n);
      log(s, `${pl.name} draws ${e.n}.`);
      return;
    }
    case "boost": {
      if (e.who === "allies") {
        const group = s.inst.filter(
          (i) => i.owner === j.owner && ON_BOARD.has(i.loc) && currentHearts(s, i) > 0 && (!e.type || isType(defOf(i), e.type)) && (e.where !== "local" || local(s, i, j.at)),
        );
        for (const t of group) addEffect(s, { source: j.self, target: t.id, label: name, ...(e.mod ? { mod: e.mod } : {}), until: e.lasting ? "permanent" : "end-of-turn" });
        log(s, `${name}: ${group.map((t) => card(t.cardId).name).join(", ") || "no Ally"} gain${group.length === 1 ? "s" : ""} it until the end of turn.`);
        return;
      }
      const t = e.who === "self" ? self : target;
      if (!t) return;
      // "+1 for each other Local Dino under your control": the bonus counts once per such card.
      const times = e.perOtherLocal
        ? s.inst.filter((x) => x.owner === j.owner && x.id !== t.id && ON_BOARD.has(x.loc) && currentHearts(s, x) > 0 && local(s, x, t) && isType(defOf(x), e.perOtherLocal!)).length
        : 1;
      const mod = e.mod && times !== 1 ? Object.fromEntries(Object.entries(e.mod).map(([k, v]) => [k, (v ?? 0) * times])) : e.mod;
      if (e.perOtherLocal && !times) return;
      addEffect(s, {
        source: j.self,
        target: t.id,
        label: name,
        ...(mod ? { mod } : {}),
        ...(e.synergy ? { synergy: e.synergy } : {}),
        until: e.lasting ? "permanent" : e.thisAttack ? "this-attack" : "end-of-turn",
      });
      const what = [
        ...Object.entries(e.mod ?? {}).map(([k, v]) => `+${v} ${k}`),
        ...(e.synergy ? [`${e.synergy} Synergy`] : []),
      ].join(" and ");
      log(s, `${card(t.cardId).name} gains ${what} until the end of turn.`);
      return;
    }
    case "gain-ap": {
      const t = e.who === "target" ? target : self;
      if (t) t.ap += e.n;
      return;
    }
    case "release-target": {
      if (target && target.owner === j.owner && target.loc !== "boss") releaseBody(s, target);
      return;
    }
    case "ko": {
      const t = e.who === "self" ? self : target;
      if (!t || !s.inst.includes(t)) return;
      // A Sector's text is its Regional Effects (p.27): a card Immune to them is not K.O.'d by it.
      const fromSector = card(j.cardId).type === "sector";
      if (fromSector && ignoresRegional(s, t)) {
        log(s, `${card(t.cardId).name} is Immune to Regional Effects.`);
        return;
      }
      ko(s, t, e.noPrize || fromSector ? null : j.owner, undefined, fromSector ? undefined : (self ?? undefined));
      return;
    }
    case "recover": {
      if (!pl.discard.length) return;
      ask(
        s,
        j.owner,
        `${name}: return which card from your Discard to your hand?`,
        unique(pl.discard).map((id) => ({ label: `Return ${card(id).name}`, value: id })),
        { do: "recover", ctx: { who: j.owner } },
      );
      return;
    }
    case "reveal-discard": {
      ask(
        s,
        j.owner,
        `${name}: which Explorer reveals their hand and Discards 1?`,
        ([rival(j.owner), j.owner] as const).map((w) => ({ label: s.players[w]!.name, value: String(w) })),
        { do: "reveal-who", ctx: {} },
      );
      return;
    }
    case "discard-draw": {
      askResearch(s, j.owner, 0);
      return;
    }
    case "tag-team": {
      if (!target || target.owner !== j.owner || target.loc !== "party") return;
      const was = card(target.cardId).name;
      // Owner ruling 2026-12-01: the card Called is a different physical card; another copy of the same name will do.
      const back = target.cardId;
      const spare = pl.hand.includes(back);
      const { slot, space } = returnToHand(s, target);
      log(s, `${was} returns to ${pl.name}'s hand.`);
      const options = unique(pl.hand)
        .filter((id) => id !== back || spare)
        .filter((id) => (card(id).type === "champion" || isPathfinder(card(id))) && hasBody(card(id)) && !keyTaken(s, j.owner, card(id)))
        .map((id) => ({ label: `Call ${card(id).name}`, value: id }));
      ask(s, j.owner, `${name}: Call which Champion or Pathfinder there?`, options, { do: "tag-call", ctx: { who: j.owner, slot, space } });
      return;
    }
    case "pick": {
      const pool = pickPool(s, j.owner, e, j.at, j.sector).filter((i) => e.upTo == null || !(j.picked ?? []).includes(i.id));
      if (!pool.length) return;
      // "Up to N": after this pick and its line, the next pick (one fewer), until N or "Done".
      const more = e.upTo != null && e.upTo > 1 ? [{ ...clone(e), upTo: e.upTo - 1 }] : [];
      j.effects.unshift(...clone(e.then), ...more);
      const what =
        e.who === "local-enemy" ? "Enemy in this Sector" : e.who.startsWith("local") || e.who === "in-sector" ? "Local" : e.who === "nomster" ? "Nomster" : "Ally";
      const options: ChoiceOption[] = pool.map((i) => ({ label: `${card(i.cardId).name}${i.owner !== j.owner ? " (Enemy)" : ""}`, value: i.id }));
      if (e.upTo != null) options.push({ label: "Done", value: null });
      ask(s, j.owner, `${name}: target which ${what}?`, options, { do: "pick", ctx: { job: j.id } });
      return;
    }
    case "release-gear": {
      // "Release all Items and other attachments": what cannot be unattached stays (see ROADMAP open rulings).
      if (!self) return;
      for (const g of [...self.gear]) if (!printsKeyword(g.cardId, "cannot-unattach")) releaseGear(s, self, g);
      return;
    }
    case "release-self": {
      if (e.unlessControls && s.inst.some((x) => x.owner === j.owner && ON_BOARD.has(x.loc) && card(x.cardId).name === e.unlessControls)) return;
      if (self) releaseBody(s, self);
      return;
    }
    case "attach-self": {
      if (!self || !target) return;
      // Owner ruling 2026-11-29: a hex uses a Utility slot and cannot attach to a card with none free.
      if (target.owner !== self.owner && !roomToEquip(s, target)) {
        log(s, `${defOf(self).name} cannot attach: ${defOf(target).name} has no free Utility slot.`);
        return;
      }
      releaseBody(s, self, target);
      return;
    }
    case "gain-xp": {
      // The XP goes to the explorer of the card the line speaks for (a Sector's REST line: the card that Rested).
      if (e.ifEquipped && !(self && self.gear.some((g) => g.role === "equipped" && card(g.cardId).type === "item"))) return;
      const to = s.players[self?.owner ?? j.owner]!;
      to.xp = Math.min(MAX_XP, to.xp + e.n);
      if (e.ifEquipped) log(s, `${name}: ${to.name} generates ${e.n} more XP.`);
      return;
    }
    case "cancel-attack": {
      // Only the Attack whose Response window is open (p.17: later steps do not happen, the AP is not returned).
      const cbt = s.combat;
      if (!cbt || cbt.step !== "response") return;
      const atk = s.inst.find((x) => x.id === cbt.attackerId);
      endCombat(s);
      log(s, `${name} cancels the Attack.`);
      handTo(s, atk?.owner ?? rival(j.owner));
      return;
    }
    case "roll": {
      const r = roll(s);
      log(s, `${name} ${e.label ?? "rolls"} ${r}.`);
      if (e.cases) {
        const hit = e.cases.find((c) => c.faces.includes(r));
        if (hit) j.effects.unshift(...clone(hit.then));
        return;
      }
      const pass = (e.atLeast == null || r >= e.atLeast) && (e.parity == null || (r % 2 === 0) === (e.parity === "even"));
      if (pass) j.effects.unshift(...clone(e.then));
      else if (e.else) j.effects.unshift(...clone(e.else));
      return;
    }
  }
}

/** The card a "Search and Call" would take: by name from the deck or the Discard, or the top card of the deck. */
function findToCall(s: GameState, who: 0 | 1, named: string, from: "deck" | "discard" | "top" | "any"): string | undefined {
  const pl = s.players[who]!;
  if (from === "any") return [pl.deck, pl.hand, pl.discard].flatMap((z) => z.filter((id) => sameName(card(id).name, named)))[0];
  if (from === "top") return pl.deck[0] && card(pl.deck[0]).name === named ? pl.deck[0] : undefined;
  return (from === "deck" ? pl.deck : pl.discard).find((id) => card(id).name === named);
}

/** Room to Call a Nomster: DP to pay within Maximum DP, a free slot and a free space (owner ruling 2026-12-02). */
export function canCallBody(s: GameState, who: 0 | 1, id: string): boolean {
  const c = card(id);
  const cost = c.dp ?? c.callingCost ?? 0;
  if (cost > s.players[who]!.dpFree) {
    log(s, `${c.name} cannot be Called: it would take ${s.players[who]!.name} over their Maximum DP.`);
    return false;
  }
  const used = s.inst.filter((x) => x.owner === who && x.loc === "nomster").map((x) => x.slot);
  if (used.length >= NOMSTER_SLOTS || !callSpaces(s, who, id).length || keyTaken(s, who, c)) {
    log(s, `${c.name} cannot be Called: no Nomster slot is free.`);
    return false;
  }
  return true;
}

/** Search and Call `id` into play: it pays its DP and takes the next available Nomster slot and the first free space. */
export function callBody(s: GameState, who: 0 | 1, id: string, from: "deck" | "discard" | "top" | "any"): void {
  if (!canCallBody(s, who, id)) return;
  const pl = s.players[who]!;
  // "From any zone": the deck first, then the hand, then the Discard.
  const zone = from === "any" ? [pl.deck, pl.hand, pl.discard].find((z) => z.includes(id))! : from === "discard" ? pl.discard : pl.deck;
  if (!zone) return;
  const ix = from === "top" ? 0 : zone.indexOf(id);
  if (ix < 0 || zone[ix] !== id) return;
  zone.splice(ix, 1);
  if (zone === pl.deck && from !== "top") pl.deck = shuffle(pl.deck, s.seed + 700 + s.dice);
  const c = card(id);
  pl.dpFree -= c.dp ?? c.callingCost ?? 0;
  const used = new Set(s.inst.filter((x) => x.owner === who && x.loc === "nomster").map((x) => x.slot));
  let slot = 0;
  while (used.has(slot)) slot++;
  const body = spawn(s, id, who, "nomster", slot, { resting: false, ap: c.baseAP ?? 0, space: callSpaces(s, who, id)[0]! });
  log(s, `${pl.name} Searches and Calls ${c.name}.`);
  // Owner ruling 2026-12-02: a card a Search and Call brings does not trigger its own CALL line (Bugadon does not
  // chain); it does enter its Sector.
  calledInto(s, body);
}

/** Give the turn to `who`, now or once the waiting decisions are answered. */
export function handTo(s: GameState, who: 0 | 1): void {
  if (s.queue.length) s.queueResume = who;
  else s.active = who;
}

/**
 * A Move, walked one space at a time (owner rulings 2026-12-06: "steps happen one at a time like walking"; "the first
 * step in is considered entering"). Before each step the card's move is read where it stands (a Sector's move change
 * holds from the step that enters it); each Enemy walked past is Passed. On the first step into a new Sector the walk
 * stops there while that Sector's ENTER lines resolve (Traccoon's AOE, an Enemy Purreocelium or Yokey), then a
 * `walk-on` job carries it on toward `dest`, if it is still in play and has move left. `steps`: spent so far.
 */
export function walk(s: GameState, i: Inst, dest: number, steps: number, start = i.space < 0 ? -1 : i.space, given?: number): void {
  const dir = dest > (i.space < 0 ? -1 : i.space) ? 1 : -1;
  let moved = false;
  // The move this Move has, fixed where it started (owner ruling 2026-12-11: a Sector's move bonus applies from the
  // Sector the Move leaves, for one long Move; entering another Sector on the way does not change it).
  const allow = given ?? (s.moving === i.id && s.moveAllow !== undefined ? s.moveAllow : moveAt(s, i, i.space));
  let last: Job[] = [];
  // A move held at 0 by an effect (Purreocelium: "reduce their move to 0 until the end of turn", an ENTER line that a
  // card passing through sets off) still stops the walk: that is not a Sector's move bonus.
  while (i.space !== dest && steps < allow && !hasFlag(s, i, "move-zero") && currentHearts(s, i) > 0) {
    const from = sectorOf(s, i)?.k;
    const was = i.space < 0 ? -1 : i.space;
    const next = was + dir;
    // "Whenever this card passes an Enemy": an Enemy on the space it steps off and past.
    const passed = s.inst.filter((b) => b.owner !== i.owner && (b.loc === "nomster" || b.loc === "party") && laneOf(b) === laneOf(i) && currentHearts(s, b) > 0 && b.space === was && was !== start);
    i.space = next;
    steps++;
    moved = true;
    // What this step sets off, at one moment, in one batch (owner, 2026-12-15: "Order them together"): the PASS lines
    // for every Enemy stepped past, and the ENTER lines of a Sector stepped into.
    const now = sectorOf(s, i)?.k;
    const entered = now !== undefined && now !== from;
    const enters = entered ? entering(s, i) : [];
    const stepJobs = [...passed.flatMap((b) => collect(s, "PASS", i, b)), ...enters];
    if (enters.length && i.space !== dest) {
      log(s, `${card(i.cardId).name} walks into ${describeSpace(s, laneOf(i), i.space)}.`);
      pushJobs(s, stepJobs);
      const on: Job = { id: `j${s.nextInst++}`, owner: i.owner, cardId: i.cardId, event: "MOVE", self: i.id, at: { ...i }, effects: [{ do: "walk-on", dest, steps, start, allow }], batch: s.nextInst++, ordered: true, started: true };
      s.stack.push(on);
      drain(s);
      return;
    }
    // The last step's lines come with the Move's own resolving (Imposing) below; any other step's resolve now, before
    // the next step (a PASS line may stop the walk).
    if (i.space === dest || steps >= allow) last = stepJobs;
    else pushJobs(s, stepJobs);
  }
  // Cut short on a space another of its explorer's Nomsters holds (Nomsters never share a space): it stops on the last
  // free space it walked through instead (a reading, 2026-12-06).
  if (i.loc === "nomster" && i.space !== dest) {
    while (i.space !== start && nomsterOn(s, i.owner, i.space, i.id)) i.space -= dir;
  }
  if (moved) log(s, `${card(i.cardId).name} moves to ${describeSpace(s, laneOf(i), i.space)}${i.space !== dest ? " and can go no further" : ""}.`);
  actionResolved(s, i, last);
}
