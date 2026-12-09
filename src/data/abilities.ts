/**
 * Card text as data (docs/nomnom/ENGINE_BLUEPRINT.md §5), keyed by card number.
 * Every entry is written from the card face (docs/nomnom/FACE_READS.md), never from a Grok record.
 * Alt arts share their base card's entry through ALT_OF.
 *
 * For a Sector, `where: "local"` means the cards standing in that Sector (its Regional Effects).
 * For an Item, `who: "self"` means the card it is equipped to.
 */
import type { Ability, Keyword, Scope } from "@/engine/types";

const SELF: Scope = { who: "self" };
const immune: Ability = { kind: "keyword", scope: SELF, keyword: "immune-regional" };

// The first line of each Sector by synergy (faces 115–130).
const jungle: Ability = { kind: "static", scope: { who: "all", where: "local", type: "critter" }, mod: { power: 1 } };
const water: Ability = { kind: "static", scope: { who: "all", where: "local", notSynergy: "Water" }, mod: { move: -2 }, min: 1 };
const mountain: Ability = { kind: "static", scope: { who: "all", where: "local", notSynergy: "Mountain" }, mod: { power: -1 } };
const desert: Ability = { kind: "keyword", scope: { who: "all", where: "local", synergy: "Desert" }, keyword: "piercing" };
const tundra: Ability = { kind: "trigger", on: "ENTER", do: [{ do: "damage", who: "self", amount: 1, unlessSynergy: "Tundra" }] };
/** A Sector's line that reaches every card standing in it. */
const sectorKey = (keyword: Keyword): Ability => ({ kind: "keyword", scope: { who: "all", where: "local" }, keyword });
const restDamage: Ability = { kind: "trigger", on: "REST", do: [{ do: "damage", who: "self", amount: 1 }] };
const restHeal = (amount: number): Ability => ({ kind: "trigger", on: "REST", do: [{ do: "heal", who: "self", amount }] });

/** "Evasive Maneuvers (DEFENSE: Roll a d6; if evens, Cancel the Attack)." */
const evasive = (level?: number): Ability =>
  level == null
    ? { kind: "keyword", scope: SELF, keyword: "evasive-maneuvers" }
    : { kind: "keyword", scope: SELF, keyword: "evasive-maneuvers", level };
const piercing: Ability = { kind: "keyword", scope: SELF, keyword: "piercing" };
const key = (keyword: Keyword): Ability => ({ kind: "keyword", scope: SELF, keyword });

/** "(1 AP) If There's a Will!: Roll d6 heal on self." Ralph Branch Lvl.3, and Medkit while equipped. */
const ifTheresAWill = (level?: number): Ability => ({
  kind: "activate",
  cost: { ap: 1 },
  name: "If There's a Will!",
  do: [{ do: "heal", who: "self", amount: "roll" }],
  ...(level == null ? {} : { level }),
});
/** "Demolishing Strike": +2 Attack Power on the first Attack each turn. */
const demolishing: Ability = { kind: "static", scope: SELF, mod: { power: 2 }, attack: { first: true }, label: "Demolishing Strike" };
const wall: Ability[] = [key("cannot-be-passed"), key("must-be-targeted")];
/** "Lvl.3: Trained to the Bone (+1 heart / +1 move / +1 power)." Amos Saurus, Ziegler. */
const trainedToTheBone: Ability = { level: 3, kind: "static", scope: SELF, mod: { hearts: 1, move: 1, power: 1 }, label: "Trained to the Bone" };
/** "(1 AP) Chef's Kiss: Roll a d6 and heal a Local by the result." Chikinhead Lvl.2, Gordon Bleu Lvl.1. */
const chefsKiss = (level: number): Ability => ({
  level,
  kind: "activate",
  cost: { ap: 1 },
  name: "Chef's Kiss",
  do: [{ do: "pick", who: "local", then: [{ do: "heal", who: "target", amount: "roll" }] }],
});
/** "(1 AP) New Discovery: Reveal the top 3 cards of your deck, place up to 1 Item into your hand and the rest back in any order." */
const newDiscovery = (level: number): Ability => ({ level, kind: "activate", cost: { ap: 1 }, name: "New Discovery", do: [{ do: "reveal-take", n: 3, cardType: "item" }] });
/** "(1 AP) Raise Shields: Nullify the next Damage dealt to this card." Mugi Lvl.2, Kaya Lvl.1, Roland-1. */
const raiseShields = (level?: number): Ability => ({
  ...(level == null ? {} : { level }),
  kind: "activate",
  cost: { ap: 1 },
  name: "Raise Shields",
  do: [{ do: "restrict", who: "self", flag: "shield", until: "used" }],
});
/** "ATTACK: Roll a d6; if 5-6, Stun the target." Sand Turtle, Misthowler Pack. */
const STUN_5_6: Ability = { kind: "trigger", on: "ATTACK", do: [{ do: "roll", atLeast: 5, then: [{ do: "stun", who: "target" }], label: "stun roll" }] };
/** "Lvl.N: Draw 1": once, on reaching the level. */
const levelDraw = (level: number, n: number): Ability => ({ level, kind: "trigger", on: "LEVEL", do: [{ do: "draw", n }] });
const ghost: Ability = { kind: "limit", named: "Game Ghost" };

export const ABILITIES: Record<number, Ability[]> = {
  // ---- Wave 3c: the other Nomsters (Phase 3), and Items that need no new hook, from docs/nomnom/faces.jsonl
  // Grand Azura: "REST: If located in a Non-Tundra Sector, Warp this card to the nearest Tundra Sector." "Local Enemies
  // have -1AP (minimum 1)."
  29: [
    { kind: "trigger", on: "REST", do: [{ do: "warp-to-synergy", synergy: "Tundra" }] },
    { kind: "static", scope: { who: "enemies", where: "local" }, mod: { ap: -1 }, min: 1, label: "Grand Azura" },
  ],
  // Beta 3: ATTACK: Roll a d6... if 3-4, +1 Attack Power; if 5-6, +2 Attack Power. (Owner ruling 2026-12-02: rolled
  // when the Attack is declared; the bonus counts for that Attack.)
  31: [
    {
      kind: "trigger",
      on: "DECLARE",
      do: [
        {
          do: "roll",
          then: [],
          cases: [
            { faces: [3, 4], then: [{ do: "boost", who: "self", mod: { power: 1 }, thisAttack: true }] },
            { faces: [5, 6], then: [{ do: "boost", who: "self", mod: { power: 2 }, thisAttack: true }] },
          ],
        },
      ],
    },
  ],
  // Dino Wolf: ATTACK: Gain +1 Attack Power for each other Local Dino under your control. (Owner ruling 2026-12-02:
  // counted when the Attack is declared, for that Attack.)
  43: [{ kind: "trigger", on: "DECLARE", do: [{ do: "boost", who: "self", mod: { power: 1 }, thisAttack: true, perOtherLocal: "dino" }] }],
  // Tankylosaurus: Volley from Above (Attack Damage is now AOE Damage to other Locals).
  38: [key("volley")],
  // Rio: Pathfinder. START: Choose 1 Local Ally; that card has +1 power until the end of turn.
  135: [{ kind: "trigger", on: "START", do: [{ do: "pick", who: "local-ally", then: [{ do: "boost", who: "target", mod: { power: 1 } }] }] }],
  // Agobo: CALL: Reveal the top card of your deck, if an "Agobo" is revealed, you may Call it into Play.
  51: [{ kind: "trigger", on: "CALL", do: [{ do: "reveal-top", type: "", named: "Agobo", then: [{ do: "call-body", named: "Agobo", from: "top", may: true }] }] }],
  // Crocopossum: CALL: Search and Call a "Crocopossum" from your deck.
  59: [{ kind: "trigger", on: "CALL", do: [{ do: "call-body", named: "Crocopossum", from: "deck" }] }],
  // Molediga: CALL: Search your Deck for a "Molediga".
  32: [{ kind: "trigger", on: "CALL", do: [{ do: "search", named: "Molediga" }] }],
  // Scytheratops: Gain +2 move while in Jungle Sectors.
  39: [{ kind: "static", scope: SELF, mod: { move: 2 }, inSynergy: "Jungle", label: "Scytheratops (Jungle)" }],
  // Hammerdactyl: Artifacts and Mods equipped to your Allies cannot be Destroyed while Hammerdactyl is in the same Sector.
  41: [key("guards-artifacts-mods")],
  // Nomkey: -1 move (minimum 1) to Local Enemies.
  45: [{ kind: "static", scope: { who: "enemies", where: "local" }, mod: { move: -1 }, min: 1, label: "Nomkey" }],
  // Televine: (2 AP) Channel Surf: Reveal the top 5 cards of your deck, place 1 into your hand and the rest on the
  // bottom of your deck in any order.
  46: [{ kind: "activate", cost: { ap: 2 }, name: "Channel Surf", do: [{ do: "reveal-take", n: 5, must: true, rest: "bottom" }] }],
  // Sand Turtle: ATTACK: Roll a d6; if 5-6, Stun the target.
  48: [STUN_5_6],
  // Garden Sprites: (1 AP) Regen: Heal Local Allies by 4 hearts. REST: Heal 1 heart.
  57: [
    { kind: "activate", cost: { ap: 1 }, name: "Regen", do: [{ do: "heal", who: "local-allies", amount: 4 }] },
    { kind: "trigger", on: "REST", do: [{ do: "heal", who: "self", amount: 1 }] },
  ],
  // Misthowler Pack: REST: Release Misthowler Pack if you have no "Misthowler" under your control.
  // ATTACK: Roll a d6; if 5-6, Stun the target.
  61: [{ kind: "trigger", on: "REST", do: [{ do: "release-self", unlessControls: "Misthowler" }] }, STUN_5_6],
  // Catana: ATTACK: Destroy a Food equipped to the target to gain +1 power until the end of turn.
  66: [{ kind: "trigger", on: "ATTACK", do: [{ do: "destroy-item", who: "target", types: ["food"], then: [{ do: "boost", who: "self", mod: { power: 1 } }] }] }],
  // Kittersnat: ATTACK: Destroy a Food equipped to the target and resolve its RELEASE effects on this card.
  67: [{ kind: "trigger", on: "ATTACK", do: [{ do: "destroy-item", who: "target", types: ["food"], resolveRelease: true }] }],
  // Elecko: ATTACK: Destroy an Artifact or Mod on the target after this Attack resolves.
  68: [{ kind: "trigger", on: "ATTACK", do: [{ do: "destroy-item", who: "target", types: ["artifact", "mod"] }] }],
  // Purreocelium: If an Enemy Enters this Sector, reduce their move to 0 until the end of turn.
  69: [{ kind: "trigger", on: "ENEMY_ENTERS", do: [{ do: "restrict", who: "target", flag: "move-zero", until: "end-of-turn" }] }],
  // Grandpa Acorn: Gain Focus / +2 hearts / +1AP and generate +1XP at each Rest, while this card is equipped.
  95: [
    { kind: "genes", scope: SELF, grant: ["focus"] },
    { kind: "static", scope: SELF, mod: { hearts: 2, ap: 1 } },
    { kind: "trigger", on: "REST", do: [{ do: "gain-xp", n: 1 }] },
  ],
  // Zoe's Holo Ring: May be Called into Play for 1XP if the target is a card named "Zoe" (owner ruling 2026-12-02:
  // Zoe Branch). Gain Focus and generate +1XP at each Rest, while this card is equipped.
  97: [
    { kind: "call-cost", onto: { who: "self", named: "Zoe Branch" }, cost: 1 },
    { kind: "genes", scope: SELF, grant: ["focus"] },
    { kind: "trigger", on: "REST", do: [{ do: "gain-xp", n: 1 }] },
  ],
  // Chef's Knife: Gain +1 power while this card is Equipped. Gain an additional +1 power while Equipped to a Chef.
  // SLAYER: Search your deck for a Food.
  99: [
    { kind: "static", scope: SELF, mod: { power: 1 } },
    { kind: "static", scope: { who: "self", type: "chef" }, mod: { power: 1 }, label: "Chef's Knife (Chef)" },
    { kind: "trigger", on: "SLAYER", do: [{ do: "search", type: "food" }] },
  ],
  // Amplicat: (2 AP) Turn Up: Roll a d6; if 4 or higher, Stun target Local. (Its ATTACK line, disabling Local Items
  // until the end of turn, waits for a timed disable on Items.)
  134: [
    // "ATTACK: Disable Local Items until the end of this turn."
    { kind: "trigger", on: "ATTACK", do: [{ do: "restrict", who: "local", flag: "disabled-items", until: "end-of-turn" }] },
    { kind: "activate", cost: { ap: 2 }, name: "Turn Up", do: [{ do: "roll", atLeast: 4, then: [{ do: "pick", who: "local-other", then: [{ do: "stun", who: "target" }] }] }] },
  ],

  // ---- Wave 3b: the other Champions, Pathfinders and Bosses (Phase 3), from docs/nomnom/faces.jsonl
  // Belmonti: Lvl.1 Draw 1. Lvl.2 Draw 2. Lvl.3 (1 AP) New Discovery.
  8: [levelDraw(1, 1), levelDraw(2, 2), newDiscovery(3)],
  // Zara Deena: Lvl.1 Gain +1AP. Lvl.2 (1 AP) New Discovery. Lvl.3 Your Max DP is now 6 (owner ruling 2026-12-02:
  // while she is in play at Lvl.3).
  13: [{ level: 1, kind: "static", scope: SELF, mod: { ap: 1 } }, newDiscovery(2), { level: 3, ...key("max-dp-six") }],
  // Dawntree Guardian: Pathfinder. Piercing. Demolishing Strike.
  22: [piercing, demolishing],
  // Leo Draxis: SLAYER: Local Allies gain +3 power until the end of turn. KO'd: Local Allies Heal 3 hearts.
  132: [
    { kind: "trigger", on: "SLAYER", do: [{ do: "boost", who: "allies", where: "local", mod: { power: 3 } }] },
    { kind: "trigger", on: "KO", do: [{ do: "heal", who: "local-allies", amount: 3 }] },
  ],
  // Tamer T: (1 AP) Befriend: Target Local Enemy cannot declare Attacks until their next Rest. Roll a d6; if 1,
  // Release this card. Cards with the "Companion" Ability will Attach to this card for 1XP less.
  167: [
    {
      kind: "activate",
      cost: { ap: 1 },
      name: "Befriend",
      do: [
        { do: "pick", who: "local-enemy", then: [{ do: "restrict", who: "target", flag: "no-attack", until: "target-next-rest" }] },
        { do: "roll", then: [], cases: [{ faces: [1], then: [{ do: "release-self" }] }] },
      ],
    },
    key("companion-discount"),
  ],

  // ---- Wave 3a: the starter decks (Phase 3), from docs/nomnom/faces.jsonl
  // Amos Saurus: Lvl.1 Draw 1. Lvl.2 Gain +1AP. Lvl.3 Trained to the Bone.
  3: [levelDraw(1, 1), { level: 2, kind: "static", scope: SELF, mod: { ap: 1 } }, trainedToTheBone],
  // Zoe Branch: Lvl.1 Gain +1 power. Lvl.2 (1 AP) New Discovery: Reveal the top 3 cards of your deck, place up to
  // 1 Item into your hand and the rest back in any order. Lvl.3 Volley from Above (Attack Damage is now AOE Damage
  // to other Locals).
  6: [{ level: 1, kind: "static", scope: SELF, mod: { power: 1 } }, newDiscovery(2), { level: 3, ...key("volley") }],
  // Chikinhead: Lvl.1 Search your deck for a Food. Lvl.2 Chef's Kiss. Lvl.3 Heal your Party by 5 hearts.
  9: [
    { level: 1, kind: "trigger", on: "LEVEL", do: [{ do: "search", type: "food" }] },
    chefsKiss(2),
    { level: 3, kind: "trigger", on: "LEVEL", do: [{ do: "heal", who: "party", amount: 5 }] },
  ],
  // Gordon Bleu: Lvl.1 Chef's Kiss. Lvl.2 Draw 1. Lvl.3 Gain +1 power.
  10: [chefsKiss(1), levelDraw(2, 1), { level: 3, kind: "static", scope: SELF, mod: { power: 1 } }],
  // Voltaraptor: If this card Attacks the same target 2X on your turn, recover 1AP.
  37: [{ kind: "trigger", on: "REPEAT_ATTACK", do: [{ do: "gain-ap", n: 1 }] }],
  // Traccoon: ENTER: Deal 1 AOE Damage to other Locals.
  52: [{ kind: "trigger", on: "ENTER", do: [{ do: "damage", who: "other-locals", amount: 1, aoe: true }] }],
  // Canoppi: SLAYER: Draw 2.
  58: [{ kind: "trigger", on: "SLAYER", do: [{ do: "draw", n: 2 }] }],
  // Meowdew: (1 AP) Charge Up: Gain 3 power until the end of turn.
  44: [{ kind: "activate", cost: { ap: 1 }, name: "Charge Up", do: [{ do: "boost", who: "self", mod: { power: 3 } }] }],
  // Dino Blood: Gain +2 hearts / +2 move / +2 power while this card is equipped.
  90: [{ kind: "static", scope: SELF, mod: { hearts: 2, move: 2, power: 2 } }],
  // Snake Skin: Gain, "REST: Heal 2 hearts", while this card is equipped.
  92: [{ kind: "trigger", on: "REST", do: [{ do: "heal", who: "self", amount: 2 }] }],
  // Rocket Pack: Gain +1 move and Flying while this Item is equipped.
  96: [{ kind: "static", scope: SELF, mod: { move: 1 } }, { kind: "genes", scope: SELF, grant: ["flying"] }],
  // Chatterbox: RELEASE: Search your deck for a Champion.
  102: [{ kind: "trigger", on: "RELEASE", do: [{ do: "search", cardType: "champion" }] }],

  // ---- Triggers, activates and the rest of the printed text the engine ran by hand before K6
  1: [
    // Ralph Branch
    { level: 1, kind: "trigger", on: "LEVEL", do: [{ do: "search-call", named: "Ralph's Arm" }] },
    { level: 2, kind: "static", scope: SELF, mod: { hearts: 4 } },
    ifTheresAWill(3),
  ],
  // Big Daddy Battleship: Immune to Regional Effects. (2 AP) Inspiring Words: +1 power / +1 move to Kaiju Hunter
  // Allies until the end of the turn. Demolishing Strike.
  18: [
    immune,
    { kind: "activate", cost: { ap: 2 }, name: "Inspiring Words", do: [{ do: "boost", who: "allies", type: "kaiju hunter", mod: { power: 1, move: 1 } }] },
    demolishing,
  ],
  21: [
    // Owner ruling 2026-12-03: it counts as a "Horned Fly" for the Horned Fly's ATTACK mark.
    { kind: "alias", named: "Horned Fly" },
    // Alpha Horned Fly: "Horned Fly" have +1 power. If a Horned Fly Ally is located in an Adjacent Sector,
    // this card may Warp to that Sector for 1AP.
    immune,
    { kind: "static", scope: { who: "allies", where: "anywhere", named: "Horned Fly" }, mod: { power: 1 } },
    { kind: "warp", to: { who: "allies", where: "adjacent", named: "Horned Fly" }, cost: { ap: 1 } },
    // ATTACK: Search and Call a "Horned Fly" from your Discard.
    { kind: "trigger", on: "ATTACK", do: [{ do: "call-body", named: "Horned Fly", from: "discard" }] },
  ],
  // Peanut the Runt: Cannot equip Mutations. +1 Attack Power (vs) Kaiju.
  // ATTACK: Roll a d6; if evens, Destroy an Item equipped to the target.
  23: [
    key("cannot-equip-mutations"),
    { kind: "static", scope: SELF, mod: { power: 1 }, attack: { vsType: "kaiju" }, label: "Peanut (vs Kaiju)" },
    { kind: "trigger", on: "ATTACK", do: [{ do: "roll", parity: "even", then: [{ do: "destroy-item", who: "target" }] }] },
  ],
  // Sabregryph: This card will not trigger Evasive Maneuvers or Quick Reflex with Attacks. +2 Attack Power (vs) Jungle
  // and Water Types (owner ruling 2026-12-01: a "Water Type" is Water Synergy).
  24: [key("quiet-attack"), { kind: "static", scope: SELF, mod: { power: 2 }, attack: { vsSynergy: ["Jungle", "Water"] }, label: "Sabregryph (vs Jungle, Water)" }],
  // Rain Master: Evasive Maneuvers. (2 AP) Rainsong: Roll a d6... If 1-5: Deal 3 Damage to any Enemy in this Sector.
  // If 6: Deal 7 Piercing Damage to any Enemy in this Sector.
  28: [
    evasive(),
    {
      kind: "activate",
      cost: { ap: 2 },
      name: "Rainsong",
      do: [
        {
          do: "roll",
          atLeast: 6,
          then: [{ do: "pick", who: "local-enemy", then: [{ do: "damage", who: "target", amount: 7, piercing: true }] }],
          else: [{ do: "pick", who: "local-enemy", then: [{ do: "damage", who: "target", amount: 3 }] }],
        },
      ],
    },
  ],
  // Vox: Evasive Maneuvers. Piercing. ATTACK: Deal 1 Damage to up to 2 other Locals.
  63: [evasive(), piercing, { kind: "trigger", on: "ATTACK", do: [{ do: "pick", who: "local-other", upTo: 2, then: [{ do: "damage", who: "target", amount: 1 }] }] }],
  // Gamma Bat, ATTACK: Roll a d6; on 5-6 the target is Stunned.
  33: [{ kind: "trigger", on: "ATTACK", do: [{ do: "roll", atLeast: 5, then: [{ do: "stun", who: "target" }], label: "stun roll" }] }],
  // Power Porpoise: Piercing. "Gain +3 power while at 7 hearts or less."
  35: [piercing, { kind: "static", scope: SELF, mod: { power: 3 }, atMostHearts: 7, label: "Power Porpoise (7 hearts or less)" }],
  // Bugadon, KO'd: Deal 2 AOE Damage to all Locals.
  // Bugadon: CALL: You may Search and Call a "Bugadon" from your deck. KO'd: Deal 2 AOE Damage to all Locals.
  40: [
    { kind: "trigger", on: "CALL", do: [{ do: "call-body", named: "Bugadon", from: "deck", may: true }] },
    { kind: "trigger", on: "KO", do: [{ do: "damage", who: "other-locals", amount: 2, aoe: true }] },
  ],
  42: wall, // Cactuarnasaur
  // Bubble Crab, KO'd or Released: Heal 2 hearts on any Ally.
  47: [
    { kind: "trigger", on: "KO", do: [{ do: "heal", who: "any-ally", amount: 2 }] },
    { kind: "trigger", on: "RELEASE", do: [{ do: "heal", who: "any-ally", amount: 2 }] },
  ],
  // Yokey: "If an Enemy enters this Sector, you may Release this card and Attach it to that Enemy;
  // deal 1 Damage to that Enemy at each Rest. This card cannot be unattached."
  70: [
    { as: "body", kind: "trigger", on: "ENEMY_ENTERS", may: true, prompt: "Release Yokey and Attach it", do: [{ do: "attach-self", to: "target" }] },
    { as: "attached", kind: "trigger", on: "REST", do: [{ do: "damage", who: "self", amount: 1 }] },
    { as: "attached", ...key("cannot-unattach") },
    { as: "attached", ...key("attaches-to-enemy") },
  ],
  // Ralph's Arm: "May be Called into Play for 1XP if the target is a card named 'Ralph'" ('Ralph' is Ralph Branch:
  // owner ruling 2026-12-02; an alternate cost nothing reduces). "Gain +1 power and +1 Attack Power <vs> Kaiju while
  // this card is equipped."
  87: [
    { kind: "call-cost", onto: { who: "self", named: "Ralph Branch" }, cost: 1 },
    { kind: "static", scope: SELF, mod: { power: 1 } },
    { kind: "static", scope: SELF, mod: { power: 1 }, attack: { vsType: "kaiju" }, label: "Ralph's Arm (vs Kaiju)" },
  ],
  88: [ifTheresAWill()], // Medkit
  89: wall, // Megaphone: Gain "Cannot be Passed and must be the target of Local Enemy Attacks" while Equipped.
  // Dragon Scale: +2 hearts and Tough Skin.
  91: [{ kind: "static", scope: SELF, mod: { hearts: 2 } }, { kind: "genes", scope: SELF, grant: ["tough-skin"] }],
  // Feather Wings: +2 move and Flying.
  94: [{ kind: "static", scope: SELF, mod: { move: 2 } }, { kind: "genes", scope: SELF, grant: ["flying"] }],
  // Dino Gauntlets: +2 power and Demolishing Strike while equipped. "If Equipped to a card named 'Leroy', their 'Fire
  // with Fire' is always active, while equipped."
  98: [{ kind: "static", scope: SELF, mod: { power: 2 } }, demolishing, key("fire-with-fire-always")],
  // Saw Blade: +2 power; +1 additional power while located in Jungle Sectors.
  100: [
    { kind: "static", scope: SELF, mod: { power: 2 } },
    { kind: "static", scope: SELF, mod: { power: 1 }, inSynergy: "Jungle", label: "Saw Blade (Jungle)" },
  ],
  138: wall, // Rocksnout
  // Shrompy, Released or KO'd: you may Heal 3 hearts on any Ally and gain 1 XP.
  // "When this card leaves Play": Released, KO'd, or Returned to the hand (Tag Team, Sir Nameless).
  139: [
    { kind: "trigger", on: "RETURN", may: true, do: [{ do: "heal", who: "any-ally", amount: 3 }, { do: "gain-xp", n: 1 }] },
    { kind: "trigger", on: "RELEASE", may: true, do: [{ do: "heal", who: "any-ally", amount: 3 }, { do: "gain-xp", n: 1 }] },
    { kind: "trigger", on: "KO", may: true, do: [{ do: "heal", who: "any-ally", amount: 3 }, { do: "gain-xp", n: 1 }] },
  ],
  // Nomkey Lord: "Only for cards named 'Nomkey'." "Whenever an Enemy declares a Move into this Sector, Roll a d6; if 5-6,
  // Cancel that Move." "This card cannot be Passed."
  141: [{ kind: "transform", onto: { who: "self", named: "Nomkey" } }, key("guard-sector-moves"), key("cannot-be-passed")],
  // Sir Nameless: CALL: you may Return a Party Ally to your hand to Warp this card to their location. REST: Release this card.
  165: [key("call-return-ally"), { kind: "trigger", on: "REST", do: [{ do: "release-self" }] }],

  // ---- Attachments (K7)
  // Leroy: Lvl.2 Gain +1 move. Lvl.3 Search and Call "Lenny" from your deck and Attach.
  5: [
    // Lvl.1 Fire with Fire (+X Attack Power this turn, where X is the amount of Damage on this card). Owner ruling
    // 2026-12-02: only on the turn Lvl.1 is reached, gone at the end of it; Dino Gauntlets keep it on for every Attack.
    { level: 1, kind: "trigger", on: "LEVEL", do: [{ do: "flag-self", label: "Fire with Fire" }] },
    {
      level: 1,
      kind: "static",
      scope: SELF,
      mod: { power: 1 },
      per: "damage",
      attack: {},
      activeIf: { effect: "Fire with Fire", orGearKeyword: "fire-with-fire-always" },
      label: "Fire with Fire",
    },
    { level: 2, kind: "static", scope: SELF, mod: { move: 1 } },
    { level: 3, kind: "trigger", on: "LEVEL", do: [{ do: "search-call", named: "Lenny", from: "deck" }] },
  ],
  // Waggz: Piercing. Companion: Draw 1, Gain +1 power and Piercing.
  14: [
    { ...piercing, as: "body" },
    key("companion"),
    { as: "attached", kind: "trigger", on: "CALL", do: [{ do: "draw", n: 1 }] },
    { as: "attached", kind: "static", scope: SELF, mod: { power: 1 }, label: "Waggz (Companion)" },
    { ...piercing, as: "attached" },
  ],
  // Lenny: Demolishing Strike. Companion: +1 move / +2 power / + Tough Skin.
  15: [
    { ...demolishing, as: "body" },
    key("companion"),
    { as: "attached", kind: "static", scope: SELF, mod: { move: 1, power: 2 }, label: "Lenny (Companion)" },
    { as: "attached", kind: "genes", scope: SELF, grant: ["tough-skin"] },
  ],
  // Big Red: Only for cards named "Mugi". CALL: Release all Items and other attachments from the target.
  // Cards cannot be equipped or attached to this card. This card cannot be Stunned.
  79: [
    { kind: "transform", onto: { who: "self", named: "Mugi" } },
    { kind: "trigger", on: "CALL", do: [{ do: "release-gear" }] },
    key("no-attachments"),
    key("cannot-be-stunned"),
  ],
  // Foods resolve when Released (p.11); `self` is the card they were equipped to.
  // Kaiju Cookies, Bubble Crab Chips and Howler Bar: "May be Released as a Response."
  80: [{ kind: "trigger", on: "RELEASE", do: [{ do: "heal", who: "self", amount: 5 }] }, key("response")], // Kaiju Cookies
  // Bubble Crab Chips: Heal 2 hearts and gain Water Synergy until the end of turn.
  81: [{ kind: "trigger", on: "RELEASE", do: [{ do: "heal", who: "self", amount: 2 }, { do: "boost", who: "self", synergy: "Water" }] }, key("response")],
  // Howler Bar: Heal 2 hearts and Gain +2 move until the end of turn.
  82: [{ kind: "trigger", on: "RELEASE", do: [{ do: "heal", who: "self", amount: 2 }, { do: "boost", who: "self", mod: { move: 2 } }] }, key("response")],
  // Smoke Shell: "You may Release this card in Response to a Local Attack; if you do, Cancel that Attack."
  103: [key("response-local-attack"), { kind: "trigger", on: "RELEASE", do: [{ do: "cancel-attack" }] }],
  // Spicy Swoodlez: Target Local Heals 3 hearts and gains +1 power until the end of turn.
  83: [
    {
      kind: "trigger",
      on: "RELEASE",
      do: [{ do: "pick", who: "local", then: [{ do: "heal", who: "target", amount: 3 }, { do: "boost", who: "target", mod: { power: 1 } }] }],
    },
  ],
  // Shroom Burger: Heal 3 hearts and gain +3 power until the end of turn.
  84: [{ kind: "trigger", on: "RELEASE", do: [{ do: "heal", who: "self", amount: 3 }, { do: "boost", who: "self", mod: { power: 3 } }] }],
  // Clown Shark Taiyaki: Heal 3 hearts and gain +1AP until the end of turn.
  85: [{ kind: "trigger", on: "RELEASE", do: [{ do: "heal", who: "self", amount: 3 }, { do: "gain-ap", n: 1 }] }],
  // Fried Bubble Crab: Full Heal; Gain +2 power and +1 move until the end of turn.
  86: [{ kind: "trigger", on: "RELEASE", do: [{ do: "heal", who: "self", amount: "full" }, { do: "boost", who: "self", mod: { power: 2, move: 1 } }] }],

  // ---- Events (K9): they resolve when Called, then go to the Discard (p.11)
  // Adrenaline Rush: Target Ally recovers 1AP and Gains +2 power / +2 move until the end of turn.
  104: [
    {
      kind: "event",
      do: [{ do: "pick", who: "ally", then: [{ do: "gain-ap", n: 1, who: "target" }, { do: "boost", who: "target", mod: { power: 2, move: 2 } }] }],
    },
  ],
  // Rampant Research: You may Discard X to Draw X+1.
  105: [{ kind: "event", do: [{ do: "discard-draw" }] }],
  // Cosmic Banishment: Release an Ally you control to K.O. target Nomster with Calling Cost 3 or higher.
  // Owner ruling 2026-12-01: a Nomster KO'd this way gives no XP Prize.
  106: [
    {
      kind: "event",
      do: [
        { do: "pick", who: "own-body", then: [{ do: "release-target" }] },
        { do: "pick", who: "nomster", minCost: 3, then: [{ do: "ko", who: "target", noPrize: true }] },
      ],
    },
  ],
  // Tag Team: Return a Party Ally to your hand to Call a Champion or Pathfinder into the same location for free.
  107: [{ kind: "event", do: [{ do: "pick", who: "party-ally", then: [{ do: "tag-team" }] }] }],

  // ---- Relics (K9): Called under a Sector; "Local" is every card in that Sector, on both Lanes
  // Golden Fish: Water Type Allies have +1 power while Local or Adjacent. "ENTER: Local Sector loses all effects and is
  // now a Water Sector with Regional Effect, '-1 move (minimum 1) to Non-Water Locals'." (Calling counts as entering:
  // owner ruling 2026-12-02.)
  71: [
    { kind: "static", scope: { who: "allies", where: "local-or-adjacent", synergy: "Water" }, mod: { power: 1 } },
    { kind: "trigger", on: "ENTER", do: [{ do: "rewrite-sector", cardId: "rewrite-water-1" }] },
  ],
  // Golden Eagle: Party Allies have [Flying] while Local or Adjacent.
  72: [{ kind: "genes", scope: { who: "allies", where: "local-or-adjacent", loc: "party" }, grant: ["flying"] }],
  // Golden Boar: Local and Adjacent Foods will Heal 2X hearts.
  73: [{ kind: "keyword", scope: { who: "all", where: "local-or-adjacent" }, keyword: "foods-heal-double" }],
  // Golden Wolf: Party Allies have +2 power while Local.
  74: [{ kind: "static", scope: { who: "allies", where: "local", loc: "party" }, mod: { power: 2 } }],
  // Golden Turtle: Enemies have -1 move (minimum 0) while Local or Adjacent.
  75: [{ kind: "static", scope: { who: "enemies", where: "local-or-adjacent" }, mod: { move: -1 }, min: 0 }],
  // Sword Head's Arena (printed "Swordhead's Arena"): CALL: Search your deck for a card named "Swordhead".
  // "If a card named 'Swordhead' is KO'd while here, Return it to their owner's hand."
  76: [
    { kind: "trigger", on: "CALL", do: [{ do: "search", named: "Sword Head" }] },
    { kind: "keyword", scope: { who: "all", where: "local", named: "Sword Head" }, keyword: "ko-to-hand" },
  ],
  // Glaring Obelisk: Disable [Long Range] Genetics while Local or Adjacent.
  78: [{ kind: "genes", scope: { who: "all", where: "local-or-adjacent" }, disable: ["long-range"] }],
  // Game Ghosts: You may only have 1 card named "Game Ghost" under your control.
  // Blue: CALL: Draw 2. Champion Allies gain +1 move while this card is in Play.
  144: [ghost, { kind: "trigger", on: "CALL", do: [{ do: "draw", n: 2 }] }, { kind: "static", scope: { who: "allies", loc: "party" }, mod: { move: 1 } }],
  // Yellow: CALL: Return 1 card from Discard to your Hand. Champion Allies have +1 heart while this card is in Play.
  145: [ghost, { kind: "trigger", on: "CALL", do: [{ do: "recover" }] }, { kind: "static", scope: { who: "allies", loc: "party" }, mod: { hearts: 1 } }],
  // Red: CALL: Reveal target Explorer's hand, that Explorer must Discard 1. Champion Allies have +1 power.
  146: [ghost, { kind: "trigger", on: "CALL", do: [{ do: "reveal-discard" }] }, { kind: "static", scope: { who: "allies", loc: "party" }, mod: { power: 1 } }],
  // Game Ghost (147): "ATTACK: Roll a d6; if 1-2: Warp the target 3 Spaces backward. if 3-4: Destroy up to 1 Item on the
  // target if 5-6: Stun the target."
  147: [
    ghost,
    {
      kind: "trigger",
      on: "ATTACK",
      do: [
        {
          do: "roll",
          then: [],
          cases: [
            { faces: [1, 2], then: [{ do: "warp-back", spaces: 3 }] },
            { faces: [3, 4], then: [{ do: "destroy-item", who: "target", may: true }] },
            { faces: [5, 6], then: [{ do: "stun", who: "target" }] },
          ],
        },
      ],
    },
  ],
  // Game Ghost (BDB): only 1 "Game Ghost" under your control. SLAYER: Gain +1 move / +1 power / +1 heart.
  148: [ghost, { kind: "trigger", on: "SLAYER", do: [{ do: "boost", who: "self", mod: { move: 1, power: 1, hearts: 1 }, lasting: true }] }],

  // ---- Evasive Maneuvers and other replacements (K5)
  // Mugi: Lvl.1 Evasive Maneuvers. Lvl.3 Search your deck for "Big Red".
  // Mugi: Lvl.1 Evasive Maneuvers. Lvl.2 (1 AP) Raise Shields. Lvl.3 Search your deck for "Big Red".
  2: [evasive(1), raiseShields(2), { level: 3, kind: "trigger", on: "LEVEL", do: [{ do: "search", named: "Big Red" }] }],
  4: [levelDraw(1, 1), levelDraw(2, 1), evasive(3)], // Vincen: Lvl.1 Draw 1. Lvl.2 Draw 1. Lvl.3 Evasive Maneuvers.
  // Kaya: Lvl.1 (1 AP) Raise Shields. Lvl.2 Evasive Maneuvers. Lvl.3 Target Explorer Discards 2.
  7: [raiseShields(1), evasive(2), { level: 3, kind: "trigger", on: "LEVEL", do: [{ do: "discard", n: 2, who: "explorer" }] }],
  // Udoni: Lvl.1 Chef's Kiss. Lvl.2 I Need Backup: Search your deck for a Champion. Lvl.3 Evasive Maneuvers.
  11: [chefsKiss(1), { level: 2, kind: "trigger", on: "LEVEL", do: [{ do: "search", cardType: "champion" }] }, evasive(3)],
  // Ziegler: Lvl.1 Evasive Maneuvers. Lvl.2 Gain +4 hearts. Lvl.3 Trained to the Bone.
  12: [evasive(1), { level: 2, kind: "static", scope: SELF, mod: { hearts: 4 } }, trainedToTheBone],
  // Bell Dragon: Pathfinder. Evasive Maneuvers. +1 heart / +1 power / +1 move to Local and Adjacent Allies.
  25: [evasive(), { kind: "static", scope: { who: "allies", where: "local-or-adjacent" }, mod: { hearts: 1, power: 1, move: 1 }, label: "Bell Dragon" }],
  26: [key("truth-seeker")], // Truth Seeker
  // Kangoroh: "If this card Attacks the same Enemy 2X on your turn, you may Destroy an Artifact, Mod, or Food equipped to
  // the target." "Cannot be Healed."
  36: [{ kind: "trigger", on: "REPEAT_ATTACK", do: [{ do: "destroy-item", who: "target", types: ["artifact", "mod", "food"], may: true }] }, key("cannot-be-healed")],
  // Kuku Goblin: "Immune to AOE damage." "DIG: Deal 1 AOE damage to other Locals."
  50: [key("immune-aoe"), { kind: "trigger", on: "DIG", do: [{ do: "damage", who: "other-locals", amount: 1, aoe: true }] }],
  // Pohm: "-2 move (minimum 1) on Local Enemies." "DEFENSE: Roll a d6, if odds, Release this card." "Nullify Attack Damage
  // dealt to this card."
  53: [
    { kind: "static", scope: { who: "enemies", where: "local" }, mod: { move: -2 }, min: 1, label: "Pöhm" },
    key("defense-release-odds"),
    key("nullify-attack-damage"),
  ],
  // Prowlumbra: Piercing; "While in City Sectors, this card has Evasive Maneuvers."
  55: [piercing, { ...evasive(), inSynergy: "City" }],
  // Misthowler: Evasive Maneuvers. "If you Rest 3 or more 'Misthowler' in the same turn, you may Search and Call
  // 'Misthowler Pack' from your deck."
  60: [
    evasive(),
    { kind: "trigger", on: "REST", do: [{ do: "count", key: "rest:Misthowler", n: 3, then: [{ do: "call-body", named: "Misthowler Pack", from: "deck", may: true }] }] },
  ],
  65: [evasive()], // Blitzen
  // Roland-1: Cannot be Stunned. (1 AP) Raise Shields (the next damage dealt to this card is reduced to 0).
  // Gain +1 heart for each Item equipped to this card.
  136: [key("cannot-be-stunned"), raiseShields(), { kind: "static", scope: SELF, mod: { hearts: 1 }, per: "item", label: "Roland-1 (per Item)" }],
  // Voltaraptor Amos: "This card will not trigger Evasive Maneuvers with Attacks."
  // Voltaraptor Amos: "Only for cards named 'Amos'" (Amos Saurus, as 'Zoe' is Zoe Branch: owner ruling 2026-12-02).
  // "If this card would roll for Quick Reflex, the roll is automatically evens." "SLAYER: Draw 1."
  142: [
    { kind: "transform", onto: { who: "self", named: "Amos Saurus" } },
    key("reflex-evens"),
    key("no-evasive"),
    { kind: "trigger", on: "SLAYER", do: [{ do: "draw", n: 1 }] },
  ],

  // Bosses: "Immune to Regional Effects."
  // Lily: Immune to Regional Effects. REST: Roll a d6; Heal all Local and Adjacent Allies by the result.
  16: [immune, { kind: "trigger", on: "REST", do: [{ do: "heal", who: "near-allies", amount: "roll" }] }],
  // Asterex: Immune to Regional Effects. Other Dino Allies have +1 power. START: You may Warp 1 Adjacent Party Member
  // into this Sector (owner ruling 2026-12-02: an Enemy Party Member, pulled in).
  17: [
    immune,
    { kind: "static", scope: { who: "allies", where: "anywhere", type: "dino" }, mod: { power: 1 }, label: "Asterex" },
    { kind: "trigger", on: "START", may: true, prompt: "Warp an Adjacent Enemy Party Member into Asterex's Sector", do: [{ do: "pick", who: "adjacent-enemy-party", then: [{ do: "pull-here", who: "target" }] }] },
  ],
  // King Regulos: "[Quick Reflex] will trigger on Long Range Attacks targeting this card."
  19: [
    immune,
    // (1 AP) Primal Roar: +1 Attack Power to Kaiju Allies until the end of turn.
    { kind: "activate", cost: { ap: 1 }, name: "Primal Roar", do: [{ do: "boost", who: "allies", type: "kaiju", mod: { power: 1 } }] },
    key("reflex-any-range"),
  ],
  // The Dawn Tree: Immune to Regional Effects. (1 AP) Rejuvenate: Heal 1 heart on any Ally.
  // "The 1st time this card is damaged each turn, you may Search any Zone for 'Dawntree Guardian'."
  20: [
    immune,
    { kind: "activate", cost: { ap: 1 }, name: "Rejuvenate", do: [{ do: "heal", who: "any-ally", amount: 1 }] },
    { kind: "trigger", on: "DAMAGED", may: true, do: [{ do: "search", named: "Dawntree Guardian", from: "any" }] },
  ],
  // Mako: "Immune to Regional Effects." Lvl.2: Evasive Maneuvers.
  // Mako: Immune to Regional Effects. Lvl.1 I Need Backup! (Search your Deck for a Champion or Pathfinder).
  // Lvl.2 Evasive Maneuvers. Lvl.3 Draw 2 to Discard 1.
  137: [
    immune,
    { level: 1, kind: "trigger", on: "LEVEL", do: [{ do: "search", cardType: "champion", orPathfinder: true }] },
    evasive(2),
    { level: 3, kind: "trigger", on: "LEVEL", do: [{ do: "draw", n: 2 }, { do: "discard", n: 1, who: "self" }] },
  ],
  // Strong Heart: Gain "Ignore Regional Effects" while this card is equipped.
  93: [immune, { kind: "static", scope: SELF, mod: { hearts: 1, move: 1 } }],

  // Dino Mart: "Dinos have +1 heart while Local."
  // Dino Mart: Dinos have +1 heart while Local. START: Reveal the top card of your deck. If a Dino is revealed this
  // way, Draw 1. (Owner ruling 2026-12-02: at its owner's start of turn, from the owner's deck.)
  110: [
    { kind: "static", scope: { who: "all", where: "local", type: "dino" }, mod: { hearts: 1 } },
    { kind: "trigger", on: "START", do: [{ do: "reveal-top", type: "dino", then: [{ do: "draw", n: 1 }] }] },
  ],
  // Cliffview Labs: Artifacts and Mods cost 1 less to Call into this Sector.
  109: [{ kind: "keyword", scope: { who: "all", where: "local" }, keyword: "artifacts-mods-cost-less" }],
  // Hunger's Edge Lumber Co.: [Jungle]: Local Critters have +1 power. Equipped Locals generate 1 additional XP at each Rest.
  115: [jungle, { kind: "trigger", on: "REST", do: [{ do: "gain-xp", n: 1, ifEquipped: true }] }],
  // Rain Master's Canopy: [Jungle]: Local Critters have +1 power. Once per game, Active Explorer may deal 3 Damage to
  // up to 2 Locals.
  116: [
    jungle,
    { kind: "activate", cost: { ap: 0 }, once: "game", name: "Rain Master's Canopy", do: [{ do: "pick", who: "in-sector", upTo: 2, then: [{ do: "damage", who: "target", amount: 3 }] }] },
  ],
  // Whispering Swamplands: "ENTER: Roll a d6; if odds, that Local cannot Move further this turn. REST: Take 1 Damage."
  117: [
    jungle,
    { kind: "trigger", on: "ENTER", do: [{ do: "roll", parity: "odd", then: [{ do: "restrict", who: "self", flag: "no-move", until: "end-of-turn" }] }] },
    restDamage,
  ],
  // Tangleroot Ravine: "MOVE: Roll a d6, if odds; Cancel that Move."
  118: [jungle, { kind: "trigger", on: "MOVE", do: [{ do: "roll", parity: "odd", then: [{ do: "cancel-move" }] }] }],
  // Grove of Silence: "REST: Heal 1 heart. Disable Artifacts and Mods while Local."
  119: [jungle, restHeal(1), sectorKey("disable-artifacts-mods")],
  // Dock City Market: "Active Explorer may pay 2XP to Search a Food or Artifact from their Deck."
  120: [water, { kind: "activate", cost: { ap: 0, xp: 2 }, do: [{ do: "search", types: ["food", "artifact"] }] }],
  // Dark and Deep: "Disable [Quick Reflex] and [Digger] while Local."
  121: [water, { kind: "genes", scope: { who: "all", where: "local" }, disable: ["quick-reflexes", "digger"] }],
  // Dockside Kraken: "Local Foods will heal 2X hearts on their targets."
  122: [water, { kind: "keyword", scope: { who: "all", where: "local" }, keyword: "foods-heal-double" }],
  // Northstar Barrier: "Disable [Digger] while Local."
  // Slippery Caverns: "[Tundra]: ENTER: Take 1 Damage if Non-Tundra Local. MOVE: Roll a d6, if 1, Warp backwards 4 spaces;
  // if 6, Warp forwards 4 spaces." (A Warp takes the place of the Move: reading.)
  123: [
    tundra,
    {
      kind: "trigger",
      on: "MOVE",
      do: [
        {
          do: "roll",
          then: [],
          cases: [
            { faces: [1], then: [{ do: "warp-back", who: "self", spaces: 4 }, { do: "cancel-move" }] },
            { faces: [6], then: [{ do: "warp-back", who: "self", spaces: 4, forward: true }, { do: "cancel-move" }] },
          ],
        },
      ],
    },
  ],
  // Northstar Barrier: "[Tundra]: ENTER: Take 1 Damage if Non-Tundra Local. Locals cannot be targeted by Long Range
  // Attacks. Disable Digger while Local."
  124: [tundra, sectorKey("no-long-range-target"), { kind: "genes", scope: { who: "all", where: "local" }, disable: ["digger"] }],
  // Rockslide Pass: "MOVE: Roll a d6; if odds, Deal 2 AOE Damage to all Locals."
  125: [mountain, { kind: "trigger", on: "MOVE", do: [{ do: "roll", parity: "odd", then: [{ do: "damage", who: "sector-all", amount: 2, aoe: true }] }] }],
  // Lightning Jaw Chasm: [Mountain]: -1 power to all Non-Mountain Locals. ATTACK: Roll a d6... if 1, KO the
  // Attacker; if 6, KO the Attack Target. (A Sector's trigger: any Local resolving an Attack here sets it off.)
  126: [
    mountain,
    {
      kind: "trigger",
      on: "ATTACK",
      do: [{ do: "roll", then: [], cases: [{ faces: [1], then: [{ do: "ko", who: "self" }] }, { faces: [6], then: [{ do: "ko", who: "target" }] }], label: "rolls" }],
    },
  ],
  // Drakkenspear Peak: "Disable Genetics while Local."
  127: [mountain, restDamage, { kind: "genes", scope: { who: "all", where: "local" }, disable: "all" }],
  // Gemstone Oasis: "Whenever you Level-Up a Local Ally, Draw 1."
  128: [desert, sectorKey("level-draw")],
  // Spiny Gardens: "MOVE: Take 1 Damage unless that card is a Desert Local."
  129: [desert, { kind: "trigger", on: "MOVE", do: [{ do: "damage", who: "self", amount: 1, unlessSynergy: "Desert" }] }],
  // Serpent's Ruins: "Locals have [Defense Mechanism]." (its 2 damage comes with the trigger work)
  // Serpent's Ruins: "Locals have [Defense Mechanism]. [Defense Mechanism] will deal 2 Damage when triggered, while Local."
  130: [desert, { kind: "genes", scope: { who: "all", where: "local" }, grant: ["defense-mechanism"] }, sectorKey("dm-two")],

  // Belmonti's Arcanum: "Discard 1 at the end of your turn. Whenever you Discard an Artifact, Mod or Relic, Draw 1."
  108: [sectorKey("end-discard"), sectorKey("discard-amr-draw")],
  // Zoe's Garage: "Once per turn, Active Explorer may pay to Call an Artifact or Mod from Discard into play. When you Rest a
  // card named 'Zoe' here, you may Draw 1 and Discard 1." ('Zoe' is Zoe Branch: owner ruling 2026-12-02.)
  111: [
    { kind: "activate", cost: { ap: 0 }, once: "turn", do: [{ do: "call-from-discard", types: ["artifact", "mod"] }] },
    { kind: "trigger", on: "REST", do: [{ do: "loot", named: "Zoe Branch" }] },
  ],
  // Hush Street Alley: "Once per turn, Active Explorer may Discard 1 to deal X Damage to any Local, where X is the Calling
  // Cost of the discard."
  112: [{ kind: "activate", cost: { ap: 0 }, once: "turn", do: [{ do: "discard-damage" }] }],
  // Street Top Marketplace: "Once per turn, Active Explorer may pay 5XP to Search their Deck for any Item or Relic."
  113: [{ kind: "activate", cost: { ap: 0, xp: 5 }, once: "turn", do: [{ do: "search", cardTypes: ["item", "relic"] }] }],
  // Restful Bonfire: "REST: Heal 2 hearts. Local Enemies may be Passed without Combat."
  114: [restHeal(2), sectorKey("may-be-passed")],

  // ---- Phase 3i: the last cards (each line from its face) ----
  // Horned Fly: "ATTACK: Other 'Horned Fly' deal +1 Damage to the target until the end of turn."
  62: [{ kind: "trigger", on: "ATTACK", do: [{ do: "mark-target", named: "Horned Fly", amount: 1 }] }],
  // Light Marin: "ATTACK: Roll a d6; if evens, Disable Artifacts and Mods on the target until their next Rest;
  // if the result is a 6, you may additionally Destroy 1 Item on the target."
  131: [
    {
      kind: "trigger",
      on: "ATTACK",
      do: [
        {
          do: "roll",
          then: [],
          cases: [
            { faces: [2, 4], then: [{ do: "restrict", who: "target", flag: "disabled-items", types: ["artifact", "mod"], until: "target-next-rest" }] },
            {
              faces: [6],
              then: [
                { do: "restrict", who: "target", flag: "disabled-items", types: ["artifact", "mod"], until: "target-next-rest" },
                { do: "destroy-item", who: "target", may: true },
              ],
            },
          ],
        },
      ],
    },
  ],
  // Smandergeist (and 163): "DEFENSE: Roll a d6; if evens, Reflect Attack Damage back to the Attacker."
  // "KO'd: Respawn at the same location, Resting, with 4 hearts; this may only be done once per game."
  64: [key("reflect"), { kind: "trigger", on: "KO", do: [{ do: "respawn", hearts: 4 }] }],
  // Scorpion Cactus: "KO'd: Attach this card to a Local Enemy and deal 1 Damage each time they Rest. Once Attached,
  // this card cannot be Released; if that Enemy Heals, send this card to Discard."
  49: [
    { kind: "trigger", on: "KO", do: [{ do: "pick", who: "local-enemy", then: [{ do: "hex-from-discard" }] }] },
    { kind: "trigger", on: "REST", as: "attached", do: [{ do: "damage", who: "self", amount: 1 }] },
    key("cannot-unattach"),
    key("leaves-on-heal"),
  ],
  // Cathulhu: "(2 AP) Mastermind: Warp 1 Nomster Ally to the same Sector as another Nomster Ally."
  // "(2 AP) Null Field: Disable Local Mutations until the end of turn."
  133: [
    { kind: "activate", cost: { ap: 2 }, name: "Mastermind", do: [{ do: "mastermind" }] },
    { kind: "activate", cost: { ap: 2 }, name: "Null Field", do: [{ do: "restrict", who: "local", flag: "disabled-items", types: ["mutation"], until: "end-of-turn" }] },
  ],
  // Belmonti's Scepter: "While this card is Equipped, Gain: (1 AP) Tool-a-Port: Warp 1 Item from one Party Ally to
  // another and Equip it, if able. (2 AP) Teleport: Warp a Local 5 Spaces backward."
  101: [
    { kind: "activate", as: "attached", cost: { ap: 1 }, name: "Tool-a-Port", do: [{ do: "tool-a-port" }] },
    { kind: "activate", as: "attached", cost: { ap: 2 }, name: "Teleport", do: [{ do: "pick", who: "local", then: [{ do: "warp-back", spaces: 5 }] }] },
  ],
  // Alpha Bugadon: "Only for cards named 'Bugadon'." "Volley From Above (Attack Damage is now AOE Damage to other
  // Locals)." "KO'd: Deal 4 AOE Damage to All Local and Adjacent cards."
  140: [
    { kind: "transform", onto: { who: "self", named: "Bugadon" } },
    key("volley"),
    { kind: "trigger", on: "KO", do: [{ do: "damage", who: "near", amount: 4, aoe: true }] },
  ],
  // Molediga Ralph: "Only for cards named 'Ralph'" (Ralph Branch, as above). "Whenever this card passes an Enemy while
  // Digging, Deal 2 Damage to that Enemy." "Gain +2 move while Digging."
  143: [
    { kind: "transform", onto: { who: "self", named: "Ralph Branch" } },
    { kind: "trigger", on: "PASS", whileDigging: true, do: [{ do: "damage", who: "target", amount: 2 }] },
    { kind: "static", scope: SELF, mod: { move: 2 }, whileDigging: true, label: "Molediga Ralph (Digging)" },
  ],
  // Tsunomigator: "ENTER: Local Sector loses all effects and is now a Water Sector with Regional Effect, '-2 move
  // (minimum 1) to Non-Water Locals', until this card leaves."
  34: [{ kind: "trigger", on: "ENTER", do: [{ do: "rewrite-sector", cardId: "rewrite-water" }] }],
  // Döka the Wild: "Once per game during your Party Phase, you may pay XP equal to the Calling Cost of a Dino in this
  // Sector to attach them to this card as a Companion." "This card gains +X hearts, +X power; where X is the Calling
  // Cost of that Dino, while attached."
  149: [
    { kind: "tame", type: "dino" },
    { kind: "static", scope: SELF, mod: { hearts: 1, power: 1 }, per: "companion-cost", label: "Döka the Wild (its Dino)" },
  ],
  // The Last 3 Acorns: "If your final Party Ally is KO'd while this card is in Play, you do not lose the Game. Instead,
  // Release this card- Search and Call a Champion from your Deck into any Space in your Party Lane."
  160: [key("last-acorns")],
  // The Poji King: "(1 AP) Inspiration: Create a Poji Token Nomster with 1 heart/0 AP and place them on any space in
  // this Sector. Roll a d6; if 1, Release this card." "Poji Tokens have [Defense Mechanism]."
  166: [
    {
      kind: "activate",
      cost: { ap: 1 },
      name: "Inspiration",
      do: [{ do: "create-token", cardId: "poji-token" }, { do: "roll", then: [], cases: [{ faces: [1], then: [{ do: "release-self" }] }] }],
    },
    { kind: "genes", scope: { who: "allies", named: "Poji Token" }, grant: ["defense-mechanism"] },
  ],
  // Dragon of Aeons: "Can only be Called into Sectors containing 'Egg of Aeons'."
  // "Heartlink: 'Egg of Aeons' (Healing or Damage that affects one will affect both instead)."
  27: [{ kind: "call-into", contains: "Egg of Aeons" }, { kind: "heartlink", named: "Egg of Aeons" }],
  // Egg of Aeons: "Search and Call a card named 'Dragon of Aeons' from any zone." (when it is Called: reading)
  // "Heartlink: 'Dragon of Aeons'."
  77: [{ kind: "trigger", on: "CALL", do: [{ do: "call-body", named: "Dragon of Aeons", from: "any" }] }, { kind: "heartlink", named: "Dragon of Aeons" }],
  // Sword Head: "May only be Called into Sectors that contain 'Sword Head's Arena'."
  // "When a Local Enemy enters, this card may Attack them as a Response for 0 AP, even while resting."
  30: [
    { kind: "call-into", contains: "Sword Head's Arena" },
    { kind: "trigger", on: "ENEMY_ENTERS", may: true, prompt: "Sword Head: Attack them as a Response for 0 AP?", do: [{ do: "free-attack", who: "target" }] },
  ],
};

/** Alt art → base card number, where the face says "Same text as N". */
export const ALT_OF: Record<number, number> = {
  150: 40, 151: 31, 152: 33, 153: 3, 154: 36, 155: 23, 156: 37, 157: 18, 158: 26, 159: 45, 161: 28, 162: 1, 163: 64, 164: 42,
};

export function abilitiesFor(num: number): Ability[] {
  return ABILITIES[num] ?? ABILITIES[ALT_OF[num] ?? -1] ?? [];
}
