/**
 * Boards for testing interactions between cards, one conflict each. `interactions.test.ts` plays them;
 * the sandbox (/sandbox) loads them from its Scenario list. Add one per new card or new conflict:
 * put the cards where they meet, give the test the actions, and assert what the face or ruling says.
 */
import type { Scenario } from "./scenario.ts";
import { AI_BOARDS } from "./aiboards.ts";

export const SCENARIOS: Scenario[] = [
  {
    name: "One blow from the end",
    about: "B's last Party member, Amos Saurus, has pushed into A S1 at 1 heart, where A's Nomkey stands in its own Sector: on A's Nomster phase one Attack wipes B's Party and ends the match (to see the game over screen). The two Parties walk separate lanes, so the blow is a Nomster's (rulebook p.9: A's Nomsters stand in A's Sectors on the lane B's Party walks).",
    turn: "A",
    phase: "nomster",
    A: { party: [{ card: "Zoe Branch", id: "zoe" }], nomsters: [{ card: "Nomkey", id: "nomkey", at: "A S1" }] },
    B: { party: [{ card: "Amos Saurus", id: "amos", at: "A S1", damage: 7 }] },
  },
  {
    name: "Volley from Above against a raised shield",
    about: "Zoe Branch Lvl.3 (6): Attack Damage is AOE to other Locals, Allies too (ruling 2026-12-02). Raise Shields pops on any damage (ruling 2026-12-02).",
    A: {
      party: [
        { card: "Zoe Branch", id: "zoe", level: 3, at: "B S1" },
        { card: "Mugi", id: "mugi", at: "B S1", shield: true },
        { card: "Ralph Branch", id: "ralph", at: "B S1" },
      ],
    },
    B: { party: [{ card: "Amos Saurus", id: "amos" }], nomsters: [{ card: "Peanut the Runt", id: "peanut", at: "B S1" }] },
  },
  {
    name: "Cosmic Banishment with one Champion left",
    about: "Cosmic Banishment (106): Release an Ally you control to K.O. target Nomster with Calling Cost 3 or higher. Ralph is A's last Party member and A has no Nomster: releasing the last Party member is not allowed (ruling 2026-12-05), so the Event cannot be played. Found by the keyboard playtest, 2026-12-10.",
    A: { party: [{ card: "Ralph Branch", id: "ralph", at: "A S2" }], hand: ["Cosmic Banishment"] },
    B: { party: [{ card: "Amos Saurus", id: "amos" }], nomsters: [{ card: "Grand Azura", id: "azura", at: "B S2" }] },
  },
  {
    name: "Peanut destroys the Item holding Roland-1 up",
    about: "Peanut the Runt (23) ATTACK: d6 evens destroys an Item on the target. Roland-1 (136): +1 Heart per Item. A heart bonus ending at or under the damage KOs, no XP (ruling 2026-12-01).",
    turn: "B",
    phase: "nomster",
    dice: [2],
    A: { party: [{ card: "Roland-1", id: "roland", at: "B S1", damage: 7, shield: true, gear: ["Med-kit"] }, { card: "Ralph Branch", id: "ralph" }] },
    B: { party: [{ card: "Amos Saurus", id: "amos" }], nomsters: [{ card: "Peanut the Runt", id: "peanut", at: "B S1" }] },
  },
  {
    name: "Bugadon digs in Dino Mart while hurt",
    about: "Dino Mart (110): Dinos have +1 Heart while Local. Digger: ignores Regional Effects while Digging. Bugadon (40) is a Dino Digger with 2 Hearts. Dino Mart is Regional (ruling 2026-12-02).",
    turn: "B",
    phase: "nomster",
    A: { party: [{ card: "Ralph Branch", id: "ralph" }] },
    B: { party: [{ card: "Amos Saurus", id: "amos" }], nomsters: [{ card: "Bugadon", id: "bug", at: "B S2", damage: 2 }] },
  },
  {
    name: "Zara Deena leaves at Lvl.3 while 6 DP is held",
    about: "Zara Deena (13) Lvl.3: Your Max DP is now 6, only while she is in play at Lvl.3; DP held over the Maximum must be Released down to it (rulings 2026-12-02).",
    turn: "B",
    phase: "nomster",
    A: {
      party: [{ card: "Zara Deena", id: "zara", level: 3, at: "B S1", damage: 5 }, { card: "Ralph Branch", id: "ralph" }],
      nomsters: [{ card: "Cactuarnasaur", id: "cactus", at: "A S1" }, { card: "Molediga", id: "mole", at: "A S2" }, { card: "Bugadon", id: "bug", at: "A S3" }],
    },
    B: { party: [{ card: "Amos Saurus", id: "amos" }], nomsters: [{ card: "Peanut the Runt", id: "peanut", at: "B S1" }] },
  },
  {
    name: "Smoke Shell against a Nomster's Attack",
    about: "Smoke Shell (103): Release in Response to a Local Attack to Cancel it. Local is same Lane and Sector, so a Party's Smoke Shell answers enemy Nomsters (ruling 2026-12-01).",
    turn: "B",
    phase: "nomster",
    A: { party: [{ card: "Ralph Branch", id: "ralph", at: "B S1", gear: ["Smoke Shell"] }] },
    B: { party: [{ card: "Amos Saurus", id: "amos" }], nomsters: [{ card: "Peanut the Runt", id: "peanut", at: "B S1" }] },
  },
  // ---- Phase 3i: the last cards ----
  {
    name: "Two Horned Flies on one target",
    about: "Horned Fly (62) ATTACK: Other 'Horned Fly' deal +1 Damage to the target until the end of turn.",
    turn: "B",
    phase: "nomster",
    A: { party: [{ card: "Zoe Branch", id: "zoe", at: "B S1" }] },
    B: { party: [{ card: "Amos Saurus", id: "amos" }], nomsters: [{ card: "Horned Fly", id: "fly1", at: "B S1.1" }, { card: "Horned Fly", id: "fly2", at: "B S1.2" }] },
  },
  {
    name: "Light Marin rolls a 6 on a geared Champion",
    about: "Light Marin (131) ATTACK: evens Disable Artifacts and Mods on the target until their next Rest; a 6 may also Destroy 1 Item.",
    turn: "B",
    phase: "nomster",
    dice: [6],
    A: { party: [{ card: "Zoe Branch", id: "zoe", at: "B S1", gear: ["Ralph's Arm", "Chef's Knife", "Med-kit"] }] },
    B: { party: [{ card: "Amos Saurus", id: "amos" }], nomsters: [{ card: "Light Marin", id: "marin", at: "B S1" }] },
  },
  {
    name: "Zoe geared in the Grove of Silence",
    about: "Grove of Silence (119): Disable Artifacts and Mods while Local. A Sector rule, not a timed effect: it holds while the card stands there.",
    A: { party: [{ card: "Zoe Branch", id: "zoe", at: "B S1", damage: 1, gear: ["Ralph's Arm", "Chef's Knife"] }, { card: "Vincen", id: "vincen", at: "B S2", gear: ["Chef's Knife"] }] },
    B: { party: [{ card: "Amos Saurus", id: "amos" }], sectors: ["Grove of Silence", "Hunger's Edge Lumber Co.", "Lightning Jaw Chasm", "Rain Master's Canopy", "Hush Street Alley"] },
  },
  {
    name: "Smandergeist Reflects and Respawns",
    about: "Smandergeist (64, 163) DEFENSE: evens Reflect Attack Damage back to the Attacker. KO'd: Respawn at the same location, Resting, with 4 hearts, once per game.",
    A: { party: [{ card: "Zoe Branch", id: "zoe", at: "B S1" }] },
    B: { party: [{ card: "Amos Saurus", id: "amos" }], nomsters: [{ card: "Smandergeist", id: "smander", at: "B S1", damage: 7 }] },
  },
  {
    name: "Egg of Aeons Called with the Dragon in the deck",
    about: "Egg of Aeons (77): Search and Call 'Dragon of Aeons' from any zone. Dragon of Aeons (27): only into Sectors containing the Egg.",
    A: { party: [{ card: "Zoe Branch", id: "zoe" }], hand: ["Egg of Aeons"], deck: ["Ralph Branch", "Dragon of Aeons", "Mugi"], xp: 4 },
    B: { party: [{ card: "Amos Saurus", id: "amos" }] },
  },
  {
    name: "Dragon and Egg of Aeons, Heartlinked",
    about: "Heartlink (27, 77): Healing or Damage that affects one will affect both instead.",
    turn: "B",
    A: { party: [{ card: "Zoe Branch", id: "zoe" }], nomsters: [{ card: "Dragon of Aeons", id: "dragon", at: "A S2" }], relics: [{ card: "Egg of Aeons", id: "egg", under: "A S2" }] },
    B: { party: [{ card: "Amos Saurus", id: "amos", at: "A S2" }] },
  },
  {
    name: "Sword Head waits in its Arena",
    about: "Sword Head (30): only into Sectors with Sword Head's Arena (76); when a Local Enemy enters, it may Attack them as a Response for 0 AP, even while resting. Arena: a Sword Head KO'd here returns to its owner's hand.",
    A: { party: [{ card: "Zoe Branch", id: "zoe", at: "A S1" }] },
    B: { party: [{ card: "Amos Saurus", id: "amos" }], nomsters: [{ card: "Sword Head", id: "sword", at: "B S1", resting: true, ap: 0 }], relics: [{ card: "Swordhead's Arena", id: "arena", under: "B S1" }] },
  },
  {
    name: "Scorpion Cactus, one heart from its KO",
    about: "Scorpion Cactus (49) KO'd: Attach to a Local Enemy, 1 Damage each time they Rest; cannot be Released; Discarded if that Enemy Heals.",
    A: { party: [{ card: "Zoe Branch", id: "zoe", at: "B S1", gear: ["Med-kit"] }] },
    B: { party: [{ card: "Amos Saurus", id: "amos" }], nomsters: [{ card: "Scorpion Cactus", id: "cactus", at: "B S1", damage: 1 }] },
  },
  {
    name: "Cathulhu's Mastermind and Null Field",
    about: "Cathulhu (133): (2 AP) Mastermind: Warp 1 Nomster Ally to another's Sector. (2 AP) Null Field: Disable Local Mutations until the end of turn.",
    turn: "A",
    phase: "nomster",
    A: {
      party: [{ card: "Zoe Branch", id: "zoe" }],
      nomsters: [{ card: "Cathulhu", id: "cathulhu", at: "A S1" }, { card: "Bugadon", id: "bug", at: "A S3" }, { card: "Molediga", id: "mole", at: "A S5" }],
    },
    B: { party: [{ card: "Amos Saurus", id: "amos", at: "A S1", gear: ["Dino Blood"] }] },
  },
  {
    name: "Belmonti's Scepter: Tool-a-Port and Teleport",
    about: "Belmonti's Scepter (101), while Equipped: (1 AP) Tool-a-Port: Warp 1 Item from one Party Ally to another and Equip it, if able. (2 AP) Teleport: Warp a Local 5 Spaces backward.",
    A: { party: [{ card: "Zoe Branch", id: "zoe", at: "B S2", gear: ["Belmonti's Scepter", "Med-kit"] }, { card: "Ralph Branch", id: "ralph" }] },
    B: { party: [{ card: "Amos Saurus", id: "amos" }], nomsters: [{ card: "Peanut the Runt", id: "peanut", at: "B S2" }] },
  },
  {
    name: "Bugadon ready to become Alpha Bugadon",
    about: "Alpha Bugadon (140): Only for cards named 'Bugadon'; a Nomster Transformation spends the Nomster action (p.11).",
    turn: "B",
    phase: "nomster",
    A: { party: [{ card: "Zoe Branch", id: "zoe" }] },
    B: { party: [{ card: "Amos Saurus", id: "amos" }], nomsters: [{ card: "Bugadon", id: "bug", at: "B S2", damage: 1 }], hand: ["Alpha Bugadon"] },
  },
  {
    name: "Tough Skin takes the edge off",
    about: "Tankylosaurus has Tough Skin (p.24): each instance of Damage to it is reduced by 1. The table shows the gene at work (owner, 2026-12-05).",
    A: { party: [{ card: "Ralph Branch", id: "ralph", at: "B S2" }] },
    B: { party: [{ card: "Amos Saurus", id: "amos" }], nomsters: [{ card: "Tankylosaurus", id: "tank", at: "B S2" }] },
  },
  {
    name: "Leo Draxis slays a Bugadon",
    about: "Leo Draxis (132) SLAYER: Local Allies gain +3 power. A Bugadon KO'd goes off like a bomb in its Sector (owner, 2026-12-05: the table's SLAYER slashes and the Bugadon bomb).",
    A: { party: [{ card: "Leo Draxis", id: "leo", at: "B S2" }, { card: "Ralph Branch", id: "ralph", at: "B S2" }] },
    B: { party: [{ card: "Amos Saurus", id: "amos" }], nomsters: [{ card: "Bugadon", id: "bug", at: "B S2", damage: 2 }] },
  },
  {
    name: "Alpha Bugadon about to fall",
    about: "Alpha Bugadon (140) KO'd: Deal 4 AOE Damage to All Local and Adjacent cards. (B S2 is Dino Mart: +1 Heart for a Dino.)",
    A: { party: [{ card: "Zoe Branch", id: "zoe", at: "B S2", level: 1 }, { card: "Ralph Branch", id: "ralph", at: "B S1" }, { card: "Mugi", id: "mugi", at: "B S4" }] },
    B: {
      party: [{ card: "Amos Saurus", id: "amos" }],
      nomsters: [{ card: "Alpha Bugadon", id: "alpha", at: "B S2", damage: 5 }, { card: "Light Marin", id: "marin", at: "B S3" }],
    },
  },
  {
    name: "Ralph ready to become Molediga Ralph",
    about: "Molediga Ralph (143): Only for cards named 'Ralph'. Passing an Enemy while Digging deals 2 Damage to it; +2 move while Digging.",
    A: { party: [{ card: "Ralph Branch", id: "ralph", at: "A S1.2" }], hand: ["Molediga Ralph"], xp: 3 },
    B: { party: [{ card: "Amos Saurus", id: "amos" }], nomsters: [{ card: "Peanut the Runt", id: "peanut", at: "B S1.1" }] },
  },
  {
    name: "Tsunomigator walks into Dino Mart",
    about: "Tsunomigator (34) ENTER: the Local Sector loses all effects and is a Water Sector, -2 move (minimum 1) to Non-Water Locals, until it leaves.",
    turn: "B",
    phase: "nomster",
    A: { party: [{ card: "Ralph Branch", id: "ralph", at: "B S2.1" }] },
    B: { party: [{ card: "Amos Saurus", id: "amos" }], nomsters: [{ card: "Tsunomigator", id: "tsuno", at: "B S3.1" }, { card: "Bugadon", id: "bug", at: "B S2.3" }] },
  },
  {
    name: "Döka the Wild meets a Dino",
    about: "Döka the Wild (149): once per game in the Party phase, pay XP equal to a Dino's Calling Cost in its Sector to take it as a Companion; +X hearts and power, X its Calling Cost.",
    A: { party: [{ card: "Döka the Wild", id: "doka", at: "B S1" }, { card: "Mugi", id: "mugi" }], xp: 4 },
    B: { party: [{ card: "Amos Saurus", id: "amos" }], nomsters: [{ card: "Cactuarnasaur", id: "cactus", at: "B S1" }] },
  },
  {
    name: "The Last 3 Acorns and a last Champion",
    about: "The Last 3 Acorns (160): if your final Party Ally is KO'd while it is in play, you do not lose: Release it and Search and Call a Champion from your deck into any space of your Party Lane.",
    turn: "B",
    phase: "nomster",
    A: { party: [{ card: "Zoe Branch", id: "zoe", at: "B S1", damage: 6 }], relics: [{ card: "The Last 3 Acorns", id: "acorns", under: "A S3" }], deck: ["Med-kit", "Mugi", "Ralph Branch"] },
    B: { party: [{ card: "Amos Saurus", id: "amos" }], nomsters: [{ card: "Peanut the Runt", id: "peanut", at: "B S1" }] },
  },
  {
    name: "The Poji King's Inspiration",
    about: "The Poji King (166): (1 AP) Create a Poji Token Nomster (1 heart, 0 AP) on any space in this Sector; roll a d6, on a 1 Release the King. Poji Tokens have Defense Mechanism.",
    dice: [4],
    A: { party: [{ card: "The Poji King", id: "king", at: "A S2.1" }, { card: "Zoe Branch", id: "zoe" }] },
    B: { party: [{ card: "Amos Saurus", id: "amos" }] },
  },
  {
    name: "A Digging Bugadon in the way",
    about: "Digger (p.23): a Digging Bugadon cannot be Attacked, and it can be Passed (owner ruling 2026-12-03). Ralph Branch stands in its Sector: no Attack on it, but he may walk past; the table says why it is not a target.",
    turn: "A",
    phase: "party",
    A: { party: [{ card: "Ralph Branch", id: "ralph", at: "B S1" }] },
    B: { party: [{ card: "Amos Saurus", id: "amos" }], nomsters: [{ card: "Bugadon", id: "bug", at: "B S1", digging: true }, { card: "Bugadon", id: "bug2", at: "B S2" }] },
  },
  {
    name: "A Move onto a shared space",
    about: "Ralph Branch can Move onto the space where Zoe Branch stands (Party members may share a space, rulebook p.9). Tapping Zoe's marker with Ralph selected Moves him there (owner, 2026-12-04: it used to select Zoe).",
    turn: "A",
    phase: "party",
    A: { party: [{ card: "Ralph Branch", id: "ralph", at: "A S3" }, { card: "Zoe Branch", id: "zoe", at: "A S2", acted: true, ap: 0, resting: true }] },
    B: { party: [{ card: "Amos Saurus", id: "amos" }] },
  },
  {
    name: "Tamer T must Move off the Entrance",
    about: "Owner ruling 2026-12-06: a just-Called Champion on the Entrance must Move first; it cannot Activate (Befriend) there at all.",
    A: { party: [{ card: "Tamer T", id: "tamer", at: "entrance", entered: true }, { card: "Ralph Branch", id: "ralph", at: "A S5" }] },
    B: { party: [{ card: "Amos Saurus", id: "amos" }] },
  },
  {
    name: "Roland-1 must Move off the Entrance",
    about: "Owner ruling 2026-12-06: a just-Called Champion on the Entrance must Move first; it cannot Activate (Raise Shields) there at all.",
    A: { party: [{ card: "Roland-1", id: "roland", at: "entrance", entered: true }, { card: "Ralph Branch", id: "ralph", at: "A S5" }] },
    B: { party: [{ card: "Amos Saurus", id: "amos" }] },
  },
  {
    name: "Molediga Ralph cannot Dig on the Entrance",
    about: "Owner ruling 2026-12-07: no Dig on the Entrance. Molediga Ralph (a Digger) stands on the Entrance after Transforming; Dig is not offered until it Moves into play. A S5 is Hush Street Alley so The Dark and Deep does not disable Digger after it enters.",
    A: {
      sectors: ["Cliffview Labs", "Hunger's Edge Lumber Co.", "Lightning Jaw Chasm", "Rain Master's Canopy", "Hush Street Alley"],
      party: [{ card: "Molediga Ralph", id: "ralph", at: "entrance", entered: true, under: ["Ralph Branch"] }, { card: "Mugi", id: "mugi", at: "A S4" }],
    },
    B: { party: [{ card: "Amos Saurus", id: "amos" }] },
  },
  {
    name: "Molediga Ralph can Dig after leaving the Entrance",
    about: "Owner ruling 2026-12-07: Molediga Ralph, already in play off the Entrance and not yet acted this turn, may Dig. (Dig is still only before its first Action of the turn.)",
    A: {
      sectors: ["Cliffview Labs", "Hunger's Edge Lumber Co.", "Lightning Jaw Chasm", "Rain Master's Canopy", "Hush Street Alley"],
      party: [{ card: "Molediga Ralph", id: "ralph", at: "A S1", under: ["Ralph Branch"] }, { card: "Mugi", id: "mugi", at: "A S4" }],
    },
    B: { party: [{ card: "Amos Saurus", id: "amos" }] },
  },
  {
    name: "Ralph on the Entrance ready to become Molediga Ralph",
    about: "Owner ruling 2026-12-07: Transforming Ralph Branch into Molediga Ralph on the Entrance does not allow a Dig there.",
    A: { party: [{ card: "Ralph Branch", id: "ralph", at: "entrance", entered: true }, { card: "Mugi", id: "mugi", at: "A S5" }], hand: ["Molediga Ralph"], xp: 3 },
    B: { party: [{ card: "Amos Saurus", id: "amos" }] },
  },
  {
    name: "Bell Dragon does not buff a Relic",
    about: "Owner ruling 2026-12-06: Allies auras do not apply to Relics (a Relic is neither Ally nor Enemy). Bell Dragon is Local to The Golden Wolf; the Wolf keeps its printed 3 hearts. A Wolf at 3 damage leaves play when shrinkKO runs.",
    turn: "A",
    phase: "nomster",
    A: {
      party: [{ card: "Ralph Branch", id: "ralph", at: "A S2" }],
      nomsters: [{ card: "Bell Dragon", id: "bell", at: "A S1" }],
      relics: [{ card: "The Golden Wolf", under: "A S1", id: "wolf" }],
    },
    B: { party: [{ card: "Amos Saurus", id: "amos" }] },
  },
  // The boards that judge the AI (aiboards.ts), loadable in the sandbox too.
  ...AI_BOARDS.map((b) => b.scenario),
];

export const scenarioNamed = (name: string): Scenario => {
  const sc = SCENARIOS.find((x) => x.name === name);
  if (!sc) throw new Error(`no scenario "${name}"`);
  return sc;
};
