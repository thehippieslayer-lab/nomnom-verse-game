/**
 * The lessons (owner, 2026-12-04: how the owner teaches the game in person). Three, each on its rules stage:
 *   1 Basics: Move, Attack, Rest, Call, Level up and card text; no Sector effects, no Genetics.
 *   2 Sectors: the same, with every Sector's effect on.
 *   3 Full: Genetics too, the whole game.
 * Each lesson is a board made for it (a scenario, so it is a legal position) and a coach that walks one turn; each step
 * ticks when the board shows it done, in any order. Then the match goes on against the AI, and New game deals a whole
 * match at the lesson's stage.
 */
import { scenario } from "../../../engine/scenario.ts";
import type { GameAction, GameState, RulesStage } from "../../../engine/types.ts";

export type CoachStep = { text: string; done: (s: GameState, history: GameAction[]) => boolean };
export type Coach = { lesson?: number; title: string; intro: string; steps: CoachStep[]; outro: string };
export type Lesson = { n: 1 | 2 | 3 | 4 | 5 | 6; stage: RulesStage; name: string; about: string; state: () => GameState; coach: Coach };

const named = (s: GameState) => {
  s.players[0]!.name = "Ralph";
  s.players[1]!.name = "Amos";
  return s;
};
const by = (s: GameState, id: string) => s.inst.find((i) => i.id === id);
const gone = (s: GameState, id: string) => !s.inst.some((i) => i.id === id && (i.loc === "nomster" || i.loc === "party"));
const turnOver = (s: GameState) => s.turn > 1 || s.active === 1;

// ---- Lesson 1: the basics ----

export function tutorialState(): GameState {
  return named(
    scenario({
      name: "Lesson 1: the basics",
      about: "A first turn: Ralph Branch next to a Bugadon, Zoe Branch in hand, 1 XP. No Sector effects, no Genetics.",
      stage: 1,
      turn: "A",
      phase: "party",
      A: { xp: 1, hand: ["Zoe Branch", "Med-kit", "Canoppi"], party: [{ card: "Ralph Branch", id: "ralph", at: "A S1" }] },
      B: { party: [{ card: "Amos Saurus", id: "amos" }], nomsters: [{ card: "Bugadon", id: "bug", at: "B S1" }] },
    }),
  );
}

/** Where Ralph starts on his Lane. */
const START = by(tutorialState(), "ralph")!.space;
const zoe = (s: GameState) => s.inst.find((i) => i.owner === 0 && i.loc === "party" && i.cardId.startsWith("ks-bs-6"));

export const TUTORIAL: Coach = {
  lesson: 1,
  title: "LESSON 1 · BASICS",
  intro: "Your Party walks your Lane toward Amos's Boss at its far end. Amos's Nomsters stand in the way. You win by KOing his Boss or his whole Party. For now Sectors have no effects and cards have no Genetics: just Move, Attack, Rest and Call.",
  steps: [
    {
      text: "Tap Ralph Branch (he glows: he can act). The spaces he can Move to light up in their Sector's colour. Move him forward into Amos's first Sector.",
      done: (s) => (by(s, "ralph")?.space ?? -1) > START,
    },
    {
      text: "Tap Ralph again and Attack the Bugadon: what he can Attack glows green. Watch the damage, and the Bugadon's blast when it's KO'd (its card text: 'KO'd: Deal 2 AOE Damage to all Locals').",
      done: (_s, h) => h.some((a) => a.type === "attack" && a.instId === "ralph"),
    },
    {
      text: "Rest Ralph (in his pop-up). A Champion that Rests earns XP equal to its cost: watch your XP counter go up.",
      done: (s) => !!by(s, "ralph")?.resting,
    },
    {
      text: "Spend that XP: tap Zoe Branch in your hand and Call her into an empty Party slot.",
      done: (s) => !!zoe(s),
    },
    {
      text: "A Champion Called this turn waits on the Entrance: tap Zoe and Move her into the Dungeon.",
      done: (s) => (zoe(s)?.space ?? -1) >= 0,
    },
    {
      text: "End your turn: tap Next phase until it's Amos's turn, and watch him play.",
      done: turnOver,
    },
  ],
  outro: "That's a turn. Keep playing: tap any card to read it. Next lesson: Items, Events and Level-Up. (New game deals a whole match on the basics.)",
};

// ---- Lessons 2 to 4: more of the basics (owner, 2026-12-08: "expand the tutorial") ----

const played = (h: GameAction[], type: GameAction["type"], cardNo: number) => h.some((a) => a.type === type && "cardId" in a && a.cardId === `ks-bs-${cardNo}`);

function gearState(): GameState {
  return named(
    scenario({
      name: "Lesson 2: Items, Events and Level-Up",
      about: "Ralph Branch with 5 XP, a Med-kit and an Adrenaline Rush in hand, a Bugadon in Amos's first Sector. Basics.",
      stage: 1,
      turn: "A",
      phase: "party",
      A: { xp: 5, hand: ["Med-kit", "Adrenaline Rush"], party: [{ card: "Ralph Branch", id: "ralph", at: "A S1" }] },
      B: { party: [{ card: "Amos Saurus", id: "amos" }], nomsters: [{ card: "Bugadon", id: "bug", at: "B S1" }] },
    }),
  );
}

const GEAR: Coach = {
  lesson: 2,
  title: "LESSON 2 · ITEMS & LEVEL-UP",
  intro: "XP is what you spend: on Items, on Champions, and on Levelling up. Ralph has 5 XP to spend this turn, an Item and an Event in hand.",
  steps: [
    {
      text: "Tap the Med-kit in your hand and equip it to Ralph (2 XP). An Item stays on the card it is equipped to; read what it gives him.",
      done: (_s, h) => played(h, "attach", 88),
    },
    {
      text: "Level Ralph up (2 XP): tap him and choose Level up. Each Level opens the next line on his card; read his Lvl.1 line in the panel.",
      done: (s) => (by(s, "ralph")?.level ?? 0) >= 1,
    },
    {
      text: "Events are played once, then discarded. Play Adrenaline Rush on Ralph: +2 Power and +2 Move this turn, and 1 AP back.",
      done: (_s, h) => played(h, "call_event", 104),
    },
    {
      text: "Now use them: Move Ralph into Amos's first Sector and Attack the Bugadon.",
      done: (_s, h) => h.some((a) => a.type === "attack" && a.instId === "ralph"),
    },
    { text: "End your turn: tap Next phase until it's Amos's turn.", done: turnOver },
  ],
  outro: "Items stay, Events go, Levels last all game. Next lesson: your Nomsters.",
};

function nomsterState(): GameState {
  return named(
    scenario({
      name: "Lesson 3: your Nomsters",
      about: "The Nomster phase: 4 DP free, a Canoppi in hand, a Bugadon in your second Sector and Amos's Vincen walking into it. Basics.",
      stage: 1,
      turn: "A",
      phase: "nomster",
      A: { dp: 4, hand: ["Canoppi"], party: [{ card: "Ralph Branch", id: "ralph", at: "A S1" }], nomsters: [{ card: "Bugadon", id: "mybug", at: "A S2" }] },
      B: { party: [{ card: "Amos Saurus", id: "amos" }, { card: "Vincen", id: "vincen", at: "A S2" }] },
    }),
  );
}

const NOMSTERS: Coach = {
  lesson: 3,
  title: "LESSON 3 · NOMSTERS",
  intro: "After your Party phase comes your Nomster phase. Your Nomsters guard your own Sectors: Amos's Party has to walk through them to reach your Boss. DP (Dungeon Points) pay for them.",
  steps: [
    {
      text: "Call the Canoppi from your hand into one of your Sectors (2 DP). Your DP counter shows what you have left.",
      done: (_s, h) => played(h, "call", 58),
    },
    {
      text: "Vincen is walking through your second Sector. Attack him with a Nomster standing there.",
      done: (s, h) => h.some((a) => a.type === "attack" && s.inst.some((i) => i.id === a.instId && i.loc === "nomster" && i.owner === 0)),
    },
    { text: "End your turn and watch Amos's Party try to get past.", done: turnOver },
  ],
  outro: "Champions hunt along the other side's Sectors; Nomsters guard yours. Next lesson: how a game is won.",
};

function winState(): GameState {
  return named(
    scenario({
      name: "Lesson 4: winning",
      about: "Amos's last Champion, one heart from a KO, walking into your Bugadon's Sector in your Nomster phase. Basics.",
      stage: 1,
      turn: "A",
      phase: "nomster",
      A: { party: [{ card: "Ralph Branch", id: "ralph", at: "A S1" }], nomsters: [{ card: "Bugadon", id: "mybug", at: "A S2" }] },
      B: { party: [{ card: "Amos Saurus", id: "amos", at: "A S2", damage: 7 }] },
    }),
  );
}

const WIN: Coach = {
  lesson: 4,
  title: "LESSON 4 · WIN THE HUNT",
  intro: "There are two ways to win: KO the other explorer's Boss at the far end of their Sectors, or KO every Champion in their Party (a Party wipe). Amos has one Champion left, and it's hurt.",
  steps: [
    {
      text: "Amos Saurus has one heart left and stands in your Bugadon's Sector. Attack him with the Bugadon and finish the hunt.",
      done: (s) => s.winner === 0,
    },
  ],
  outro: "A Party wipe: you win. Next lesson: the Sectors' own effects.",
};

// ---- Lesson 2: Sector effects ----

function sectorsState(): GameState {
  return named(
    scenario({
      name: "Lesson 2: Sectors",
      about: "Ralph Branch in Rain Master's Canopy with two of Amos's Nomsters. Sector effects on, Genetics off.",
      stage: 2,
      turn: "A",
      phase: "party",
      A: { xp: 2, hand: ["Med-kit", "Zoe Branch"], party: [{ card: "Ralph Branch", id: "ralph", at: "B S4" }] },
      B: { party: [{ card: "Amos Saurus", id: "amos" }], nomsters: [{ card: "Nomkey", id: "nomkey", at: "B S4.1" }, { card: "Agobo", id: "agobo", at: "B S4.2" }] },
    }),
  );
}

const SECTORS: Coach = {
  lesson: 5,
  title: "LESSON 5 · SECTORS",
  intro: "Now every Sector has an effect: its Regional Effect works on the cards standing in it (its Locals). Tap a Sector to read it. Ralph stands in Rain Master's Canopy, with two of Amos's Nomsters.",
  steps: [
    {
      text: "Rain Master's Canopy: 'Once per game, Active Explorer may deal 3 damage to up to 2 Locals.' Tap the Sector under Ralph and Use it on both Nomsters.",
      done: (_s, h) => h.some((a) => a.type === "sector_activate"),
    },
    {
      text: "Finish one off: Attack the Nomkey or the Agobo with Ralph.",
      done: (_s, h) => h.some((a) => a.type === "attack" && a.instId === "ralph"),
    },
    {
      text: "Every Sector has its own effect, for both explorers. Rest Ralph, then end your turn and watch Amos use his.",
      done: turnOver,
    },
  ],
  outro: "Sectors change the fight: read where you stand before you Move. Next lesson: Genetics, and the whole game.",
};

// ---- Lesson 3: Genetics, the full game ----

function geneticsState(): GameState {
  return named(
    scenario({
      name: "Lesson 3: Genetics",
      about: "Ralph Branch (Reach, Hunter, Quick Reflex) facing a hurt Gamma Bat (Flying) and a Digging Bugadon beyond it.",
      turn: "A",
      phase: "party",
      A: { party: [{ card: "Ralph Branch", id: "ralph", at: "B S1" }] },
      B: { party: [{ card: "Amos Saurus", id: "amos" }], nomsters: [{ card: "Gamma Bat", id: "bat", at: "B S1", damage: 4 }, { card: "Bugadon", id: "bug", at: "B S2", digging: true }] },
    }),
  );
}

const GENETICS: Coach = {
  lesson: 6,
  title: "LESSON 6 · GENETICS",
  intro: "The full game: Genetics on. The icons on a card are its Genes; the GENES tab in the side panel says what each does. Tap a card to read its Genes.",
  steps: [
    {
      text: "The Gamma Bat has Flying: only cards with Flying, Reach or Long Range can Attack it, and it blocks your way. Ralph has Reach: Attack it.",
      done: (s) => gone(s, "bat"),
    },
    {
      text: "Ralph is a Hunter: a KO earned him 1 XP. The Bugadon beyond is Digging (Digger): it can't be Attacked, but it can be Passed. Move Ralph past it.",
      done: (s) => (by(s, "ralph")?.space ?? -1) > (by(s, "bug")?.space ?? 99),
    },
    {
      text: "End your turn. On Amos's turn, watch for Quick Reflex: when Ralph is Attacked, he may strike back first.",
      done: turnOver,
    },
  ],
  outro: "That's the whole game. Play it out, or start a full match from the title screen.",
};

export const LESSONS: Lesson[] = [
  { n: 1, stage: 1, name: "Basics", about: "Move, Attack, Rest, Call and Level up. No Sector effects, no Genetics.", state: tutorialState, coach: TUTORIAL },
  { n: 2, stage: 1, name: "Items & Level-Up", about: "Spend XP: equip an Item, Level up, play an Event.", state: gearState, coach: GEAR },
  { n: 3, stage: 1, name: "Nomsters", about: "Your Nomster phase: Call a Nomster with DP and guard your Sectors.", state: nomsterState, coach: NOMSTERS },
  { n: 4, stage: 1, name: "Win the hunt", about: "The two ways to win: the Boss, or a Party wipe.", state: winState, coach: WIN },
  { n: 5, stage: 2, name: "Sectors", about: "The same, with every Sector's effect on.", state: sectorsState, coach: SECTORS },
  { n: 6, stage: 3, name: "Genetics", about: "Genes on: the whole game.", state: geneticsState, coach: GENETICS },
];

/** The stages by name, for the title screen and the table. */
export const STAGE_NAME: Record<RulesStage, string> = { 1: "Basics", 2: "Sectors", 3: "Full game" };

// ---- Progress, kept on this device ----

const KEY = "nn-lessons";
export function lessonsDone(): number[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "number") : [];
  } catch {
    return [];
  }
}
export function markLesson(n: number) {
  try {
    const done = new Set(lessonsDone());
    done.add(n);
    localStorage.setItem(KEY, JSON.stringify([...done].sort()));
  } catch {
    /* kept for this visit only */
  }
}
