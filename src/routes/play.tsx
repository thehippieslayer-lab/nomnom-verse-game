import { Table } from "@/components/game/table/Table";
import { AMOS_BOSS, AMOS_DECK, AMOS_SECTORS, RALPH_BOSS, RALPH_DECK, RALPH_SECTORS } from "@/data/decks";
import { Kernel } from "@/engine/kernel";
import { pickAi } from "@/engine/ai";
import type { GameState, RulesStage } from "@/engine/types";
import { scenario } from "@/engine/scenario";
import { SCENARIOS } from "@/engine/scenarios";
import { REGION, type RegionId } from "@/data/regions";
import { STARTER_DECKS, checkDeck, findDeck, type Deck } from "@/data/deckbook";
import { useEffect, useMemo } from "react";
import { cameBack, kindKey, loadLive, replayLive, type LiveKind } from "@/data/liveMatch";
import { LESSONS } from "@/components/game/table/tutorial";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

/**
 * `/play?scenario=<name>` starts from a board in the scenario library instead of a new match; `stage=<region>` keeps
 * one region's backdrop (city, jungle, water, tundra, mountain, desert) instead of following the fighting; `seat=B` plays
 * the second seat (Amos in a new match), the AI the first; `paused=1` starts with the AI paused; `deck=<id>` plays one
 * of your decks (from /decks) and `vs=<id>` gives the AI one (a starter by default); `hotseat=1` is two people at one
 * screen, no AI (`vs` is then the second player's deck); `tutorial=1..6` is a lesson (1-4 the basics, 5 Sectors, 6 Genetics),
 * whose New game deals a whole match at that lesson's rules; `rules=1|2|3` plays a match with that much of the game on
 * (1 Basics: no Sector effects, no Genetics; 2 Sectors; 3, the default, Full);
 * `seed=<n>` deals the first match from that seed (to see one deal again; otherwise every match is shuffled anew);
 * `skip=<n>` lets the AI play the first n actions for both seats (to look at a match under way); `watch=1` lets the AI
 * play both seats throughout (watch the bots). A match against the AI or at one screen is kept on the device as it is
 * played (data/liveMatch.ts): a reload, or coming back to the page, takes it up where it was, and `resume=1` (the title's
 * RESUME MATCH) does so from a link; lessons, scenario boards, `skip` and `watch` matches are not kept.
 */
export const Route = createFileRoute("/play")({
  component: Play,
  validateSearch: (search: Record<string, unknown>): { scenario?: string; stage?: RegionId; seat?: "A" | "B"; paused?: boolean; deck?: string; vs?: string; hotseat?: boolean; watch?: boolean; tutorial?: 1 | 2 | 3 | 4 | 5 | 6; resume?: boolean; rules?: RulesStage; skip?: number; seed?: number } => ({
    ...(Number.isInteger(Number(search.seed)) && search.seed !== undefined && search.seed !== "" ? { seed: Number(search.seed) } : {}),
    ...([1, 2, 3].includes(Number(search.rules)) ? { rules: Number(search.rules) as RulesStage } : {}),
    ...(Number(search.skip) > 0 ? { skip: Math.min(3000, Math.floor(Number(search.skip))) } : {}),
    ...(search.seat === "A" || search.seat === "B" ? { seat: search.seat } : {}),
    ...(typeof search.deck === "string" ? { deck: search.deck } : {}),
    ...(search.hotseat === "1" || search.hotseat === 1 ? { hotseat: true } : {}),
    ...(search.watch === "1" || search.watch === 1 ? { watch: true } : {}),
    ...([1, 2, 3, 4, 5, 6].includes(Number(search.tutorial)) ? { tutorial: Number(search.tutorial) as 1 | 2 | 3 | 4 | 5 | 6 } : {}),
    ...(typeof search.vs === "string" ? { vs: search.vs } : {}),
    ...(search.paused === "1" || search.paused === 1 ? { paused: true } : {}),
    ...(typeof search.scenario === "string" ? { scenario: search.scenario } : {}),
    ...(search.resume === "1" || search.resume === 1 ? { resume: true } : {}),
    ...(typeof search.stage === "string" && REGION.has(search.stage as RegionId) ? { stage: search.stage as RegionId } : {}),
  }),
});

/** A short name for a deck at the table: the starters by their Champion, others by their own name. */
function seatName(d: Deck): string {
  return d.id === "starter-ralph" ? "Ralph" : d.id === "starter-amos" ? "Amos" : d.name.slice(0, 18);
}

/** A match: you play Ralph and the AI Amos, unless decks are chosen. Each new game shuffles with a new seed. */
function newMatch(seed: number, decks?: [Deck, Deck], stage?: RulesStage) {
  if (decks) {
    return Kernel.create({
      stage,
      seed,
      names: [seatName(decks[0]), seatName(decks[1])],
      decks: [[...decks[0].cards], [...decks[1].cards]],
      sectors: [[...decks[0].sectors], [...decks[1].sectors]],
      bosses: [decks[0].boss, decks[1].boss],
    });
  }
  return Kernel.create({
    stage,
    seed,
    names: ["Ralph", "Amos"],
    decks: [[...RALPH_DECK], [...AMOS_DECK]],
    sectors: [[...RALPH_SECTORS], [...AMOS_SECTORS]],
    bosses: [RALPH_BOSS, AMOS_BOSS],
  });
}

/** The match after the AI has played `n` actions for whoever decides (stops at a win). */
function played(s: GameState, n: number): GameState {
  for (let k = 0; k < n && s.winner === null; k++) {
    const a = pickAi(s);
    if (!a) break;
    s = Kernel.apply(s, a);
  }
  return s;
}

function Play() {
  // The page is pre-built without options: the first render matches it, and the address's options apply once the page
  // is live in the browser (otherwise React reports a hydration mismatch).
  const search = Route.useSearch();
  const [live, setLive] = useState(false);
  useEffect(() => setLive(true), []);
  const { scenario: named, stage, seat, paused, deck, vs, hotseat, watch, tutorial, rules, skip, seed: dealt } = live ? search : ({} as typeof search);
  // Decks live on this device: read them once the page is in the browser. Yours, and the AI's (a starter by default).
  const [chosen, setChosen] = useState<[Deck, Deck] | null>(null);
  useEffect(() => {
    if (!deck && !vs) return;
    const mine = findDeck(deck) ?? STARTER_DECKS[0]!;
    const theirs = findDeck(vs) ?? (mine.id === "starter-amos" ? STARTER_DECKS[0]! : STARTER_DECKS[1]!);
    if (checkDeck(mine).ok && checkDeck(theirs).ok) setChosen([mine, theirs]);
  }, [deck, vs]);
  // The first match takes the address's scenario or tutorial; New game deals a fresh one with a new seed. Every match
  // is shuffled anew (owner, 2026-12-05: "the decks don't shuffle, I draw the same opening hand every time"): the
  // pre-built page deals from a fixed seed, and the live page from a random one, or the address's `seed`.
  const [round, setRound] = useState(0);
  const [seed, setSeed] = useState<number>(20260917);
  useEffect(() => {
    if (live) setSeed(dealt ?? Math.floor(Math.random() * 2 ** 31));
  }, [live, dealt]);
  const first = round === 0;
  // The match in progress, kept on this device: taken up again after a reload or from the title's RESUME MATCH, when
  // it is the same kind of match as the address asks for. Read once, when the page is live.
  const keepable = !named && !tutorial && !skip && !watch;
  const kind = useMemo<LiveKind>(() => ({ deck, vs, hotseat, seat, rules }), [deck, vs, hotseat, seat, rules]);
  const resumed = useMemo(() => {
    if (!live || !keepable || !(search.resume || cameBack())) return null;
    const kept = loadLive();
    if (!kept || kindKey(kept.kind) !== kindKey(kind)) return null;
    const state = replayLive(kept);
    return state ? { state, start: kept.start, actions: kept.actions } : null;
    // Once, when the page comes alive: a later change of the address is a new match.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live]);
  const taken = first && resumed ? resumed : null;
  const sc = first && named ? SCENARIOS.find((x) => x.name === named) : undefined;
  // A lesson's first match is its board and coach; its New game is a whole match at the lesson's rules.
  const course = tutorial ? LESSONS[tutorial - 1] : undefined;
  const lesson = first ? course : undefined;
  const rulesStage: RulesStage | undefined = rules ?? course?.stage;
  return (
    <Table
      key={taken ? "resumed" : [live, skip, seed, sc?.name ?? "", lesson?.n ?? "", rulesStage ?? "", hotseat, watch, seat, paused, chosen ? chosen[0].id + chosen[1].id : ""].join("|")}
      initial={() => (taken ? taken.state : played(lesson ? lesson.state() : sc ? scenario(sc) : newMatch(seed, chosen ?? undefined, rulesStage), first ? (skip ?? 0) : 0))}
      live={keepable && live ? { kind, ...(taken ? { resumed: { start: taken.start, actions: taken.actions } } : {}) } : undefined}
      coach={lesson?.coach}
      onNewGame={() => {
        setRound((r) => r + 1);
        setSeed(Math.floor(Math.random() * 2 ** 31));
      }}
      stage={stage}
      seat={seat === "B" ? 1 : 0}
      paused={paused}
      hotseat={hotseat}
      watch={watch}
    />
  );
}
