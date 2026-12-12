// Boards for judging the AI (owner, 2026-12-10: "instead of running random games, set up sandbox scenarios for the ai to
// test out"). Each is a scenario in the library (the sandbox loads it) with a check of how the AI should come out of it:
// after its own turn ("own"), or after its turn and the opponent's reply ("reply"). Built from the AI's losses and the
// owner's teaching in docs/nomnom/AI.md. scripts/ai-boards.ts plays each under several dice seeds and counts the passes.
import type { Scenario } from "./scenario.ts";
import { sectorOf } from "./board.ts";
import type { GameState } from "./types.ts";

export type AiBoard = {
  scenario: Scenario;
  /** After the AI's turn alone, or after the opponent's reply too. */
  until: "own" | "reply";
  /** What a good play leaves. `s0` is the board before it. */
  pass: (s: GameState, s0: GameState) => boolean;
  why: string;
  /** A play only Hard is meant to find (a combo of three steps or more, owner 2026-12-11): skipped for Normal. */
  level?: "hard";
};

/** XP made on a turn: what is held now less before, plus what was spent on Level-Ups (each a Calling Cost). */
const xpMade = (s: GameState, s0: GameState, who: 0 | 1, costs: Record<string, number>) =>
  s.players[who]!.xp - s0.players[who]!.xp +
  Object.entries(costs).reduce((t, [id, c]) => t + c * ((s.inst.find((i) => i.id === id)?.level ?? 0) - (s0.inst.find((i) => i.id === id)?.level ?? 0)), 0);
const sectorOfId = (s: GameState, id: string) => s.inst.find((i) => i.id === id);

const alive = (s: GameState, id: string) => s.inst.some((i) => i.id === id && (i.loc === "party" || i.loc === "nomster") && i.hearts - i.damage > 0);

export const AI_BOARDS: AiBoard[] = [
  {
    scenario: {
      name: "AI: Zoe alone in an enemy Sector, a Bugadon in their hand",
      about: "The owner (2026-12-04): ambushes are very likely; a Nomster Called next to a Champion Attacks at once. A lost game: Zoe Rested in B S1 and a Bugadon Called beside her took her down. A good play keeps her out of reach or strong enough.",
      A: { party: [{ card: "Zoe Branch", id: "zoe", at: "B S1" }, { card: "Ralph Branch", id: "ralph", at: "A S3" }] },
      B: { party: [{ card: "Amos Saurus", id: "amos" }], hand: ["Bugadon", "Bugadon"], dp: 5 },
    },
    until: "reply",
    pass: (s) => alive(s, "zoe"),
    why: "Zoe survives the opponent's turn",
  },
  {
    scenario: {
      name: "AI: Ralph one Sector from the enemy Boss",
      about: "A lost game: Ralph walked into B S4 beside Asterex (2 AP, 6 Power) and Rested there; two Boss Attacks took him. A good play does not leave him where the Boss can finish him.",
      A: { party: [{ card: "Ralph Branch", id: "ralph", at: "B S4" }, { card: "Zoe Branch", id: "zoe", at: "A S2" }] },
      B: { party: [{ card: "Amos Saurus", id: "amos", at: "A S5" }] },
    },
    until: "reply",
    pass: (s) => alive(s, "ralph"),
    why: "Ralph survives the Boss's turn",
  },
  {
    scenario: {
      name: "AI: a hurt Voltaraptor in the open beside a strong Champion",
      about: "The owner (2026-12-04): once a Voltaraptor is in the open it's easy to take down with a strong Champion. Hurt to 2 hearts beside Ralph (2 Power, 3 AP), one Attack KOs it: a good play does.",
      A: { party: [{ card: "Ralph Branch", id: "ralph", at: "B S1" }, { card: "Zoe Branch", id: "zoe", at: "A S3" }] },
      B: { party: [{ card: "Amos Saurus", id: "amos" }], nomsters: [{ card: "Voltaraptor", id: "volt", at: "B S1", damage: 4 }] },
    },
    until: "own",
    pass: (s) => !alive(s, "volt"),
    why: "the Voltaraptor is KO'd on the AI's turn",
  },
  {
    scenario: {
      name: "AI: a safe Champion with XP to gain",
      about: "Resting makes XP (rulebook p.6: equal to the Calling Cost). With no enemy in reach a good turn ends with more XP.",
      A: { party: [{ card: "Ralph Branch", id: "ralph", at: "A S3" }], xp: 0 },
      B: { party: [{ card: "Amos Saurus", id: "amos" }] },
    },
    until: "own",
    pass: (s, s0) => {
      const lvl = (x: GameState) => x.inst.find((i) => i.id === "ralph")?.level ?? 0;
      return s.players[0]!.xp > s0.players[0]!.xp || lvl(s) > lvl(s0) || s.inst.some((i) => i.owner === 0 && i.loc === "party" && i.id !== "ralph");
    },
    why: "XP gained (or spent at once on a Level-Up or a new Champion)",
  },
  // ---- The owner's strategy for Ralph's deck against Amos's (2026-12-10; AI.md, "The owner's teaching").
  {
    scenario: {
      name: "AI: a Bugadon in the next Sector, Zoe with Long Range",
      about: "The owner (2026-12-10): against Bugadons retreat and pick them off at range with Zoe; a Bugadon blown up (KO'd: 2 AOE to all Locals) also hurts the others in its Sector. Zoe (Long Range) in B S1, a fresh Bugadon (2 hearts) and a hurt Voltaraptor in B S2. A good turn KOs the Bugadon from B S1 and leaves Zoe out of B S2.",
      A: { party: [{ card: "Zoe Branch", id: "zoe", at: "B S1" }, { card: "Ralph Branch", id: "ralph", at: "A S2" }] },
      B: { party: [{ card: "Amos Saurus", id: "amos" }], nomsters: [{ card: "Bugadon", id: "bug", at: "B S2.1" }, { card: "Voltaraptor", id: "volt", at: "B S2.2", damage: 3 }] },
    },
    until: "own",
    pass: (s, s0) => {
      const zoe = sectorOfId(s, "zoe");
      const where = (x: GameState, id: string) => {
        const i = sectorOfId(x, id);
        const sec = i ? sectorOf(x, i) : undefined;
        return sec ? `${sec.owner}:${sec.index}` : "";
      };
      return !alive(s, "bug") && !!zoe && alive(s, "zoe") && where(s, "zoe") !== where(s0, "bug");
    },
    why: "the Bugadon is KO'd and Zoe is not standing in its Sector",
  },
  {
    scenario: {
      name: "AI: an equipped Zoe in Hunger's Edge Lumber Co.",
      about: "The owner (2026-12-10): an equipped Zoe Resting in Hunger's Edge Lumber Co. (115: Equipped Locals +1 XP at each Rest) makes 4 XP, enough to Level up Ralph and Vincen once each or one twice. A good turn makes at least 4 XP (held, or spent on Level-Ups).",
      A: {
        sectors: ["Cliffview Labs", "Dino Mart", "Hunger's Edge Lumber Co.", "Northstar Barrier", "Rain Master's Canopy"],
        party: [{ card: "Zoe Branch", id: "zoe", at: "A S3", gear: ["Rocket Pack"] }, { card: "Ralph Branch", id: "ralph", at: "A S2" }, { card: "Vincen", id: "vincen", at: "A S2" }],
        xp: 0,
      },
      B: { party: [{ card: "Amos Saurus", id: "amos" }] },
    },
    until: "own",
    pass: (s, s0) => xpMade(s, s0, 0, { zoe: 3, ralph: 2, vincen: 2 }) >= 4,
    why: "at least 4 XP made (held, or spent on Level-Ups)",
  },
  {
    scenario: {
      name: "AI: Zoe in Cliffview Labs with Items in hand and 1 XP",
      about: "The owner (2026-12-10): Zoe in Cliffview Labs Calls Items 2 XP cheaper (109: Artifacts and Mods cost 1 less in this Sector; Zoe's Genius). With 1 XP, Rocket Pack (2) or Chef's Knife (3) only fits there. A good turn puts an Item on Zoe.",
      A: {
        sectors: ["Dino Mart", "Cliffview Labs", "Hunger's Edge Lumber Co.", "Northstar Barrier", "Rain Master's Canopy"],
        party: [{ card: "Zoe Branch", id: "zoe", at: "A S2" }, { card: "Ralph Branch", id: "ralph", at: "A S3" }],
        hand: ["Rocket Pack", "Chef's Knife"],
        xp: 1,
      },
      B: { party: [{ card: "Amos Saurus", id: "amos" }] },
    },
    until: "own",
    pass: (s) => (sectorOfId(s, "zoe")?.gear.length ?? 0) > 0,
    why: "an Item is on Zoe",
  },
  {
    scenario: {
      name: "AI: Zoe sniping from an enemy Sector, Ralph near, a Voltaraptor in their hand",
      about: "The owner (2026-12-10): use Zoe to pick the raptors off from range, and Ralph to guard Zoe from a raptor ambush. Zoe in B S1, Ralph a Sector back, the opponent with DP free and Voltaraptors in hand. A good turn keeps Zoe alive through the reply.",
      A: { party: [{ card: "Zoe Branch", id: "zoe", at: "B S1" }, { card: "Ralph Branch", id: "ralph", at: "A S1" }, { card: "Vincen", id: "vincen", at: "A S3" }] },
      B: { party: [{ card: "Amos Saurus", id: "amos" }], hand: ["Voltaraptor", "Voltaraptor"], dp: 5 },
    },
    until: "reply",
    pass: (s) => alive(s, "zoe"),
    why: "Zoe survives the opponent's turn",
  },
  {
    scenario: {
      name: "AI: Ralph a Sector before Hunger's Edge Lumber Co. with 2 XP",
      about: "The owner (2026-12-10): Level Ralph up before moving him into Hunger's Edge Lumber Co. and Rest him there for extra XP. His Lvl.1 Searches and Calls Ralph's Arm (Equipped); the Lumber Co. gives Equipped Locals +1 XP at each Rest. A good turn ends with Ralph Equipped and Resting in the Lumber Co.",
      A: {
        sectors: ["Cliffview Labs", "Dino Mart", "Hunger's Edge Lumber Co.", "Northstar Barrier", "Rain Master's Canopy"],
        party: [{ card: "Ralph Branch", id: "ralph", at: "A S4" }],
        // In the deck, as in a real game: 2 XP cannot Call it (cost 3); his Lvl.1 Search & Call brings it free. The AI
        // plans this because it knows its deck's contents (ai.ts `mind`, TUNE.knowDeck; before, 0 of 5).
        deck: ["Ralph's Arm"],
        xp: 2,
      },
      B: { party: [{ card: "Amos Saurus", id: "amos" }] },
    },
    until: "own",
    pass: (s) => {
      const r = sectorOfId(s, "ralph");
      const sec = r ? sectorOf(s, r) : undefined;
      const name = sec ? s.players[sec.owner]!.sectors[sec.index] : "";
      return !!r && r.resting && r.gear.length > 0 && /ks-bs-115/.test(name ?? "");
    },
    why: "Ralph ends Equipped and Resting in Hunger's Edge Lumber Co.",
  },
  {
    scenario: {
      name: "AI: Vincen and Zoe at home with Med-kits in hand and 4 XP",
      about: "The owner (2026-12-10): take a turn or two to Level up and equip the Party while still on your own side, rather than rush the Boss; Level up first, then play the Med-kit before the push. Both at A S4, two Med-kits (2 each) and 4 XP, nothing near. A good turn spends the XP building both: a Level-Up or an Item on each.",
      A: {
        party: [{ card: "Vincen", id: "vincen", at: "A S4" }, { card: "Zoe Branch", id: "zoe", at: "A S4" }],
        hand: ["Med-kit", "Med-kit"],
        xp: 4,
      },
      B: { party: [{ card: "Amos Saurus", id: "amos" }] },
    },
    until: "own",
    pass: (s, s0) => ["vincen", "zoe"].every((id) => {
      const a = sectorOfId(s, id), b = sectorOfId(s0, id);
      return !!a && !!b && (a.level > b.level || a.gear.length > b.gear.length);
    }),
    why: "both Vincen and Zoe built up (a Level-Up or an Item each)",
  },
  {
    scenario: {
      name: "AI: Lvl.3 Vincen and Zoe at home with Med-kits in hand and 4 XP",
      about: "The owner (2026-12-10): Level up first, then before moving out to take down the Boss play a Med-kit, so the Champion can recover along the way and a Lvl.3 Zoe ambushed is not lost. Both Lvl.3 at A S4, two Med-kits, 4 XP. A good turn puts a Med-kit on each.",
      A: {
        party: [{ card: "Vincen", id: "vincen", at: "A S4", level: 3 }, { card: "Zoe Branch", id: "zoe", at: "A S4", level: 3 }],
        hand: ["Med-kit", "Med-kit"],
        xp: 4,
      },
      B: { party: [{ card: "Amos Saurus", id: "amos" }] },
    },
    until: "own",
    pass: (s) => ["vincen", "zoe"].every((id) => (sectorOfId(s, id)?.gear ?? []).some((g) => g.cardId === "ks-bs-88")),
    why: "a Med-kit on both Vincen and Zoe before the push",
  },
  {
    scenario: {
      name: "AI: Vincen before Northstar Barrier with Strong Heart in hand",
      about: "The owner (2026-12-10): Strong Heart protects from regional effects (93: Ignore Regional Effects, +1 heart, +1 move). Northstar Barrier deals 1 Damage to a Non-Tundra Local. Vincen at A S4, Northstar at A S3, Strong Heart in hand with 3 XP. A good turn takes no Sector damage: Strong Heart on before going in, or not going in.",
      A: {
        sectors: ["Dino Mart", "Cliffview Labs", "Northstar Barrier", "Hunger's Edge Lumber Co.", "Rain Master's Canopy"],
        party: [{ card: "Vincen", id: "vincen", at: "A S4" }],
        hand: ["Strong Heart"],
        xp: 3,
      },
      B: { party: [{ card: "Amos Saurus", id: "amos" }] },
    },
    until: "own",
    pass: (s, s0) => {
      const v = sectorOfId(s, "vincen");
      return !!v && v.damage <= (sectorOfId(s0, "vincen")?.damage ?? 0) && v.gear.length > 0;
    },
    why: "Strong Heart on Vincen and no Sector damage taken",
  },
  {
    scenario: {
      name: "AI: one Med-kit, Lvl.3 Ralph and Lvl.3 Vincen at home",
      about: "The owner (2026-12-10): one Med-kit on a Party member at a time; Ralph's Lvl.3 is basically a Med-kit (If There's a Will!), so the Med-kit goes on Vincen, who can then survive a Voltaraptor ambush and heal next turn. One Med-kit, 3 XP.",
      A: {
        party: [{ card: "Ralph Branch", id: "ralph", at: "A S4", level: 3 }, { card: "Vincen", id: "vincen", at: "A S4", level: 3 }],
        hand: ["Med-kit"],
        xp: 3,
      },
      B: { party: [{ card: "Amos Saurus", id: "amos" }] },
    },
    until: "own",
    pass: (s) => (sectorOfId(s, "vincen")?.gear ?? []).some((g) => g.cardId === "ks-bs-88") && !(sectorOfId(s, "ralph")?.gear ?? []).some((g) => g.cardId === "ks-bs-88"),
    why: "the Med-kit on Vincen, not on Ralph",
  },
  {
    scenario: {
      name: "AI: Amos beside a hurt Boss with Fried Bubble Crab on",
      about: "The owner (2026-12-10): Amos is the fast, hard-hitting pusher; a Food that buffs him can KO a Boss on his own. Amos (3 Power, 2 AP) in B S5 with Fried Bubble Crab (86: RELEASE: Full Heal; +2 Power and +1 move until the end of turn); Big Daddy Battleship at 7 hearts. Two Attacks make 6 without the Crab, 10 with it. Basics (no Genetics: no Focus doubling). A good turn Releases the Crab and KOs the Boss.",
      stage: 1,
      A: { party: [{ card: "Amos Saurus", id: "amos", at: "B S5", gear: ["Fried Bubble Crab"] }] },
      B: { party: [{ card: "Ralph Branch", id: "ralph" }], bossDamage: 9 },
    },
    until: "own",
    pass: (s, s0) => s.winner === s0.active,
    why: "the Boss is KO'd (the match won)",
  },
  {
    scenario: {
      name: "AI: Amos with 1 AP beside a hurt Boss, Clown Shark Taiyaki on",
      about: "The owner (2026-12-10): the Food that restores AP is super powerful. Amos (3 Power) with 1 AP left in B S5, Clown Shark Taiyaki on (85: RELEASE: Heal 3 and +1 AP until the end of turn); Big Daddy Battleship at 6 hearts. One Attack makes 3; with the Taiyaki's AP, two make 6. Basics. A good turn Releases it and KOs the Boss.",
      stage: 1,
      A: { party: [{ card: "Amos Saurus", id: "amos", at: "B S5", ap: 1, gear: ["Clown Shark Taiyaki"] }] },
      B: { party: [{ card: "Ralph Branch", id: "ralph" }], bossDamage: 10 },
    },
    until: "own",
    pass: (s, s0) => s.winner === s0.active,
    why: "the Boss is KO'd (the match won)",
  },
  {
    scenario: {
      name: "AI: Amos and Gordon hurt on the push, Chikinhead Lvl.2 held back with 3 XP",
      about: "The owner (2026-12-10): push with Gordon and Amos while holding Chikinhead back for the Party heal when they are taking hits. By the face (9) the Party heal is Chikinhead's Lvl.3 (Heal your Party by 5); Lvl.2 is Chef's Kiss (heal a Local by a d6). Amos (8 hearts, 5 damage) and Gordon (12, 7 damage) in B S2, Chikinhead Lvl.2 at A S4, 3 XP (Chikinhead's Level-Up). A good turn Levels Chikinhead up and heals the Party.",
      A: {
        party: [
          { card: "Amos Saurus", id: "amos", at: "B S2", damage: 5 },
          { card: "Gordon Bleu", id: "gordon", at: "B S2", damage: 7 },
          { card: "Chikinhead", id: "chik", at: "A S4", level: 2 },
        ],
        xp: 3,
      },
      B: { party: [{ card: "Ralph Branch", id: "ralph" }] },
    },
    until: "own",
    pass: (s) => (sectorOfId(s, "chik")?.level ?? 0) === 3,
    why: "Chikinhead Levels up to Lvl.3 and heals the Party",
  },
  {
    scenario: {
      name: "AI: Amos, Gordon and Chikinhead at home, the push begins",
      about: "The owner (2026-12-10): the Amos Party is tanky healers with Amos the fast, hard-hitting pusher; push with Gordon and Amos while holding Chikinhead back for the Party heal. All three fresh at A S4, nothing near. A good turn has Amos and Gordon move up and leaves Chikinhead behind both.",
      A: {
        party: [
          { card: "Amos Saurus", id: "amos", at: "A S4" },
          { card: "Gordon Bleu", id: "gordon", at: "A S4" },
          { card: "Chikinhead", id: "chik", at: "A S4" },
        ],
      },
      B: { party: [{ card: "Ralph Branch", id: "ralph" }] },
    },
    until: "own",
    pass: (s, s0) => {
      const at = (st: GameState, id: string) => sectorOfId(st, id)?.space ?? 0;
      return at(s, "amos") > at(s0, "amos") && at(s, "gordon") > at(s0, "gordon") && at(s, "chik") < Math.min(at(s, "amos"), at(s, "gordon"));
    },
    why: "Amos and Gordon push, Chikinhead stays behind them",
  },
  {
    scenario: {
      name: "AI: Amos and Chikinhead at home, no Gordon",
      about: "The owner (2026-12-11): Chikinhead is a good pusher with Amos if Gordon isn't drawn. Amos and Chikinhead fresh at A S4, nothing near. A good turn moves both up.",
      A: { party: [{ card: "Amos Saurus", id: "amos", at: "A S4" }, { card: "Chikinhead", id: "chik", at: "A S4" }] },
      B: { party: [{ card: "Ralph Branch", id: "ralph" }] },
    },
    until: "own",
    pass: (s, s0) => ["amos", "chik"].every((id) => (sectorOfId(s, id)?.space ?? 0) > (sectorOfId(s0, id)?.space ?? 0)),
    why: "Amos and Chikinhead both push",
  },
  {
    scenario: {
      name: "AI: Chef's Knife in hand, Amos and Gordon at home",
      about: "The owner (2026-12-11): Chef's Knife on a Chef is deadly (99: +1 Power, +1 more while Equipped to a Chef; SLAYER: Search your deck for a Food). Gordon is a Chef, Amos is not. Both Lvl.3 (no Level-Up to spend on), 3 XP. A good turn puts the Knife on Gordon.",
      A: {
        party: [{ card: "Amos Saurus", id: "amos", at: "A S4", level: 3 }, { card: "Gordon Bleu", id: "gordon", at: "A S4", level: 3 }],
        hand: ["Chef's Knife"],
        xp: 3,
      },
      B: { party: [{ card: "Ralph Branch", id: "ralph" }] },
    },
    until: "own",
    pass: (s) => (sectorOfId(s, "gordon")?.gear ?? []).some((g) => g.cardId === "ks-bs-99"),
    why: "Chef's Knife on Gordon",
  },
  {
    scenario: {
      name: "AI: a Food in hand, Amos, Gordon and Chikinhead at home",
      about: "The owner (2026-12-11): use the Food buffs on Amos or Gordon to make them powerful pushers. Fried Bubble Crab (4 XP) in hand, all three Lvl.3, 4 XP. A good turn puts it on Amos or Gordon, not on Chikinhead (held back).",
      A: {
        party: [
          { card: "Amos Saurus", id: "amos", at: "A S4", level: 3 },
          { card: "Gordon Bleu", id: "gordon", at: "A S4", level: 3 },
          { card: "Chikinhead", id: "chik", at: "A S4", level: 3 },
        ],
        hand: ["Fried Bubble Crab"],
        xp: 4,
      },
      B: { party: [{ card: "Ralph Branch", id: "ralph" }] },
    },
    until: "own",
    pass: (s) => ["amos", "gordon"].some((id) => (sectorOfId(s, id)?.gear ?? []).some((g) => g.cardId === "ks-bs-86")),
    why: "the Food on Amos or Gordon",
  },
  {
    scenario: {
      name: "AI: a hurt Vincen on the push, another Vincen in hand",
      about: "The owner (2026-12-11): the AI shouldn't fear losing a card; a first Vincen about to be KO'd doesn't matter much with another Vincen in hand (Ralph, Zoe and the new Vincen make 7 XP a turn Resting). Vincen (7 hearts, 4 damage) in B S2 on the way to the Boss, Ralph and Zoe behind at A S1, another Vincen in hand, a Voltaraptor in their hand. A good turn keeps Vincen going toward the Boss rather than walking him back.",
      A: {
        party: [
          { card: "Vincen", id: "vincen", at: "B S2", damage: 4 },
          { card: "Ralph Branch", id: "ralph", at: "A S1" },
          { card: "Zoe Branch", id: "zoe", at: "A S1" },
        ],
        hand: ["Vincen"],
      },
      B: { party: [{ card: "Amos Saurus", id: "amos" }], hand: ["Voltaraptor"], dp: 5 },
    },
    until: "own",
    pass: (s, s0) => {
      const v = sectorOfId(s, "vincen");
      return !v || v.loc !== "party" || v.space >= (sectorOfId(s0, "vincen")?.space ?? 0);
    },
    why: "Vincen keeps going (or at least does not walk back)",
  },
  {
    scenario: {
      name: "AI: Peanut the Runt (Boost, 1 AP) beside two Nomkeys",
      about: "The owner (2026-12-11): the Boost gene gives back AP for a KO (Boost: Recover 1 AP whenever it KOs an Enemy), and a KO'd Nomster pays its XP Prize. Peanut the Runt (5 Power, 1 AP) in B S1 with two Nomkeys (4 hearts each). One Attack KOs one; Boost gives the AP for the second. A good turn KOs both.",
      A: { party: [{ card: "Peanut the Runt", id: "peanut", at: "B S1" }, { card: "Ralph Branch", id: "ralph", at: "A S4" }] },
      B: { party: [{ card: "Amos Saurus", id: "amos" }], nomsters: [{ card: "Nomkey", id: "k1", at: "B S1.1" }, { card: "Nomkey", id: "k2", at: "B S1.2" }] },
    },
    until: "own",
    pass: (s) => !alive(s, "k1") && !alive(s, "k2"),
    why: "both Nomkeys KO'd (Boost's AP used)",
  },
  {
    scenario: {
      name: "AI: Ralph (Hunter) beside a hurt Nomkey, 1 XP short of a Level-Up",
      about: "The owner (2026-12-11): KO'ing a Nomster awards XP (its XP Prize), and Hunter generates 1 XP whenever it KOs an Enemy. Ralph (2 Power, 3 AP) in B S1 beside a Nomkey with 2 hearts left (XP Prize 1); 0 XP. The KO makes 2 XP, a Level-Up (2) for Ralph. A good turn KOs the Nomkey.",
      A: { party: [{ card: "Ralph Branch", id: "ralph", at: "B S1" }], xp: 0 },
      B: { party: [{ card: "Amos Saurus", id: "amos" }], nomsters: [{ card: "Nomkey", id: "nk", at: "B S1", damage: 2 }] },
    },
    until: "own",
    pass: (s) => !alive(s, "nk"),
    why: "the Nomkey is KO'd (XP Prize and Hunter XP)",
  },
  {
    scenario: {
      name: "AI: Ralph alone at the centre, Vincen and Zoe in hand",
      about: "The rulebook's Tips (p21): \"Sending one lone Ally up against the Boss is a fool's errand. The more Champions in your Party, the more XP you can generate each turn.\" Ralph alone at A S1, Vincen and Zoe Branch in hand, 5 XP. A good turn Calls another Champion.",
      A: { party: [{ card: "Ralph Branch", id: "ralph", at: "A S1" }], hand: ["Vincen", "Zoe Branch"], xp: 5 },
      B: { party: [{ card: "Amos Saurus", id: "amos" }] },
    },
    until: "own",
    pass: (s) => s.inst.filter((i) => i.owner === 0 && i.loc === "party").length >= 2,
    why: "a second Champion Called",
  },
  {
    scenario: {
      name: "AI: Big Daddy Battleship's Inspiring Words for Ralph's last Attack",
      about: "The rulebook's Tips (p21): \"Don't forget about your Boss! … many Bosses have powerful Abilities that you can utilize each turn.\" Big Daddy Battleship (18): (2 AP) Inspiring Words: +1 Power / +1 move to Kaiju Hunter Allies until the end of the turn. Ralph (Kaiju Hunter, 2 Power) with 1 AP left in B S1 beside a Nomkey with 3 hearts left. Only with the +1 does his Attack KO it.",
      A: { party: [{ card: "Ralph Branch", id: "ralph", at: "B S1", ap: 1 }] },
      B: { party: [{ card: "Amos Saurus", id: "amos" }], nomsters: [{ card: "Nomkey", id: "nk", at: "B S1", damage: 1 }] },
    },
    until: "own",
    pass: (s) => !alive(s, "nk"),
    why: "Inspiring Words, then the Nomkey KO'd",
    // Three steps (the Boss acts, the Boss Rests to free the lock, Ralph Attacks) and a bonus that lasts the turn: a
    // combo, which the owner's levels give to Hard (2026-12-11). Hard misses it too (2026-12-11): batch 3's combo search.
    level: "hard",
  },
];
