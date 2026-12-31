/** Pathfinder is yellow pips + reminder. It is not a CardType. */

export const MAX_XP = 5;
/** Champions print level lines up to Lvl.3. */
export const MAX_LEVEL = 3;
export const MAX_DP_IN_PLAY = 5;
export const PARTY_SLOTS = 3;
export const NOMSTER_SLOTS = 6;
export const STARTING_HAND = 8;

export type CardType =
  | "champion"
  | "nomster"
  | "item"
  | "event"
  | "relic"
  | "transformation"
  | "sector"
  | "boss";

export type GeneticId =
  | "flying"
  | "focus"
  | "hunter"
  | "quick-reflexes"
  | "nimble"
  | "siphon"
  | "defense-mechanism"
  | "boost"
  | "tough-skin"
  | "reach"
  | "long-range"
  | "digger"
  | "genius"
  | "imposing";

export type GemColor = "green" | "red" | "yellow";

/** Stats the layer stack in stats.ts computes (ENGINE_BLUEPRINT §7). */
export type StatKey = "hearts" | "ap" | "move" | "power" | "utility";

/**
 * Who an ability reaches. `local` is the source's Sector; for a Sector card it is the cards in it.
 * `type` matches a class-line type ("critter", "dino"); `synergy` / `notSynergy` the card's own synergy.
 */
export type Scope = {
  who: "self" | "all" | "allies" | "enemies";
  /** `adjacent`: one Sector away along the Lane. */
  where?: "local" | "adjacent" | "local-or-adjacent" | "anywhere";
  type?: string;
  synergy?: string;
  notSynergy?: string;
  /** A card name, exactly as printed in quotes ("Horned Fly"). */
  named?: string;
  other?: boolean;
  /** "Party Allies", "Champion Allies": only cards in the Party (or only Nomsters). */
  loc?: "party" | "nomster";
};

/** Conditions an ability can carry. */
export type AbilityGate = {
  /** A Champion level line: does nothing below this level. A LEVEL trigger fires on reaching it. */
  level?: number;
  /** "While in City Sectors": the Sector the card stands in has this synergy. */
  inSynergy?: string;
  /**
   * Where the card must be for the line to work. `body`: in play as a card of its own.
   * `attached`: equipped to another card (for which `who: "self"` then means the bearer).
   * Unset: either (an Item is only ever attached, a Nomster only ever a body).
   */
  as?: "body" | "attached";
  /** "While Digging": the line works only while the card is Digging. */
  whileDigging?: true;
  /**
   * The line works only while the card carries a timed effect with this label ("this turn"), or has an attached card
   * printing `orGearKeyword` (Leroy's Fire with Fire; Dino Gauntlets keep it on).
   */
  activeIf?: { effect: string; orGearKeyword?: Keyword };
  /** A static: "while at 7 hearts or less" (Power Porpoise): only while its hearts left are at most this. */
  atMostHearts?: number;
  /** Attack Power only: counts when the stat is asked for an Attack. */
  attack?: { first?: boolean; vsType?: string; /** "(vs) Jungle and Water Types": the target has one of these Synergies. */ vsSynergy?: string[] };
  /** The name the explain view and the log give this line. Defaults to the card's name. */
  label?: string;
};

/** The book's trigger words (ENGINE_BLUEPRINT §6.1). */
export type TriggerOn =
  /** Reaching the level the ability carries. */
  | "LEVEL"
  /** After this card's Attack resolves; `target` is the defender. */
  | "ATTACK"
  /** This card is KO'd. */
  | "KO"
  /** This card is Released. */
  | "RELEASE"
  /** This card (or, attached, its bearer) Rests. */
  | "REST"
  /** An Enemy enters this card's Sector; `target` is that Enemy. */
  | "ENEMY_ENTERS"
  /** This card is Called into play: as a card of its own, Attached (a Companion), or on top (a Transformation). */
  | "CALL"
  /** "Whenever this card Enters a Sector" (p.19): it Moves or Warps into a different Sector. */
  | "ENTER"
  /** "Whenever this card K.O.'s another card" (p.19); `target` is the card K.O.'d. Once per card. */
  | "SLAYER"
  /** "If this card Attacks the same target 2X on your turn": its second Attack on one target this turn hits (owner ruling 2026-12-02). */
  | "REPEAT_ATTACK"
  /**
   * This card declares an Attack; `target` is the defender. Owner ruling 2026-12-02: the ATTACK lines that add
   * Attack Power (Beta 3, Dino Wolf) trigger here, so the bonus counts for that Attack.
   */
  | "DECLARE"
  /** The start of its explorer's turn (rulebook p.08). On a Sector, its owner's (owner ruling 2026-12-02). */
  | "START"
  /** "Whenever this card Digs" (p.19). */
  | "DIG"
  /** "Whenever this card passes an Enemy": it Moves past an Enemy on its Lane; `target` is that Enemy. */
  | "PASS"
  /** A Sector's "MOVE: …": a Local there declares a Move (it triggers before the Move resolves). */
  | "MOVE"
  /** "The 1st time this card is damaged each turn" (The Dawn Tree): it takes damage for the first time this turn. */
  | "DAMAGED"
  /** This card is Returned from play to its owner's hand (part of "when this card leaves Play"). */
  | "RETURN";

/** Who a heal or a timed boost lands on. `target`: the card a `pick` chose, or the event's other card. */
export type EffectWho = "self" | "target";

/**
 * What a trigger or activate does (ENGINE_BLUEPRINT §5.3). `self` is the card, or its bearer when attached.
 * `target` is the other card of the event: the defender, the Enemy that entered.
 */
export type Effect =
  /**
   * `full`: "Full Heal", all damage. `party`: every card in the controller's Party ("Heal your Party by 5").
   * `local-allies`: every card the controller has in play in this card's Sector ("Local Allies Heal 3").
   * `near-allies`: the same, in this card's Sector or an Adjacent one ("all Local and Adjacent Allies"). One roll for all.
   */
  | {
      do: "heal";
      who: EffectWho | "any-ally" | "party" | "local-allies" | "near-allies";
      amount: number | "roll" | "full";
      /**
       * A Heal stops at the card's maximum hearts unless an effect says so (owner, 2026-12-10: "Healing can only restore
       * up to maximum heart, not give extra"; keep "unless an effect says so" for future cards). `aboveMax`: this Heal may
       * go above the maximum, as extra hearts. No Base Set card prints it.
       */
      aboveMax?: true;
    }
  /**
   * "Gain +2 power until the end of turn"; `synergy`: "gain Water Synergy until the end of turn".
   * `allies`: every card the controller has in play, this one included, of class `type` ("to Kaiju Hunter Allies").
   */
  | {
      do: "boost";
      who: EffectWho | "allies";
      type?: string;
      /** "Local Allies": only those in this card's Sector. */
      where?: "local";
      mod?: Partial<Record<StatKey, number>>;
      synergy?: string;
      /** "SLAYER: Gain +1 power" with no end given: it lasts while the card stays in play. */
      lasting?: true;
      /** For the Attack being declared only ("+1 Attack Power" on a DECLARE line). */
      thisAttack?: true;
      /** "+1 for each other Local [type] under your control": `mod` counts once per such card. */
      perOtherLocal?: string;
    }
  /** "+1AP until the end of turn", "recovers 1AP": AP to spend now. On the card itself unless `who` says the target. */
  | { do: "gain-ap"; n: number; who?: EffectWho }
  | { do: "draw"; n: number }
  /**
   * "Search your deck for …": a card by name, of a class type ("a Food"), or of a card type ("a Champion"),
   * into the hand. When more than one different card fits, the controller picks.
   */
  | {
      do: "search";
      named?: string;
      type?: string;
      cardType?: CardType;
      /** "a Champion or Pathfinder": any Pathfinder too. */
      orPathfinder?: true;
      /** "any Item or Relic": any of these card types. */
      cardTypes?: CardType[];
      /** "a Food or Artifact": any of these class types. */
      types?: string[];
      /** "Search any Zone": the Discard as well as the deck. */
      from?: "any";
    }
  /** "Warp this card to the nearest [synergy] Sector" (Grand Azura), unless it already stands in one. */
  | { do: "warp-to-synergy"; synergy: string }
  /** "If you Rest 3 or more 'Misthowler' in the same turn": counts this turn, for this explorer; `then` runs on the Nth. */
  | { do: "count"; key: string; n: number; then: Effect[] }
  /** Mark this card for the rest of the turn, for a line that works only "this turn" (`activeIf`). */
  | { do: "flag-self"; label: string }
  /** "Discards N": `self` the controller, `explorer` an explorer the controller picks. That explorer picks the cards. */
  | { do: "discard"; n: number; who: "self" | "explorer" }
  /**
   * "Target …": the controller picks a card, then `then` runs on it as `target`.
   * `local`: any card in this card's Sector. `ally`: any card they control in play. `own-body`: one of their
   * Party members or Nomsters. `party-ally`: one of their Party members. `nomster`: any Nomster in a Nomster
   * Lane, either side, with Calling Cost at least `minCost`.
   */
  | {
      do: "pick";
      /**
       * `in-sector`: any card in the Sector the line belongs to (a Sector's own line), either Lane.
       * `local-enemy`: an Enemy in this card's Sector. `local-other`: any other card in this card's Sector.
       * `local-ally`: one of the controller's cards in this card's Sector. `adjacent-enemy-party`: an Enemy Party
       * Member one Sector away on this card's Lane.
       */
      who: "local" | "in-sector" | "local-enemy" | "local-other" | "local-ally" | "adjacent-enemy-party" | "ally" | "own-body" | "party-ally" | "nomster";
      minCost?: number;
      /** "Up to N": pick one at a time, a different card each time, or stop ("Done" ends the line). */
      upTo?: number;
      then: Effect[];
    }
  /** Release the target (a card the controller controls). */
  | { do: "release-target" }
  /**
   * K.O. the target, or `self` (the card the line speaks for: on a Sector's trigger, the Local that met it).
   * The explorer whose effect it is counts as the killer; a Sector's K.O. gives nobody the XP Prize.
   */
  | { do: "ko"; who: "target" | "self"; /** Nobody gains the XP Prize. */ noPrize?: true }
  /** "Return 1 card from Discard to your Hand": the controller picks it. */
  | { do: "recover" }
  /** "Reveal target Explorer's hand, that Explorer must Discard 1": the controller picks the explorer, who picks the card. */
  | { do: "reveal-discard" }
  /** "You may Discard X to Draw X+1": the controller discards cards one at a time, then draws. */
  | { do: "discard-draw" }
  /** "Return [the target] to your hand to Call a Champion or Pathfinder into the same location for free." */
  | { do: "tag-team" }
  /** "Release all Items and other attachments from the target" (Big Red's CALL, on what it lands on). */
  | { do: "release-gear" }
  /** `other-locals`: every other card in play in this card's Sector, either side. `target`: the card picked. */
  /** `near`: every other card in this card's Sector or an Adjacent one ("All Local and Adjacent cards"), either side. */
  | {
      do: "damage";
      /** `sector-all`: every card in the Sector the line belongs to, either Lane (a Sector's "all Locals"). */
      who: "self" | "other-locals" | "near" | "sector-all" | "target";
      amount: number;
      aoe?: boolean;
      piercing?: boolean;
      /** "Take 1 Damage if Non-Tundra Local", "unless that card is a Desert Local": a card of this synergy takes none. */
      unlessSynergy?: string;
    }
  | { do: "stun"; who: "target" }
  /**
   * Destroy one Item equipped to the target; the effect's controller picks which. `types`: only Items of these
   * classes ("an Artifact or Mod", "a Food"). Hammerdactyl's guard keeps Artifacts and Mods from being Destroyed.
   */
  | {
      do: "destroy-item";
      who: "target";
      types?: string[];
      /** Runs once an Item is Destroyed ("to gain +1 power until the end of turn"). */
      then?: Effect[];
      /** "…and resolve its RELEASE effects on this card": the Destroyed Item's RELEASE lines, for this card. */
      resolveRelease?: true;
      /** "You may additionally Destroy": the controller may pick none. */
      may?: true;
    }
  /**
   * Search and Call a card by name, attached to self (an Item equipped, a Companion as one). Not an action (p.27).
   * From deck, hand or discard ("from any zone"), or only the deck.
   */
  | { do: "search-call"; named: string; from?: "deck" }
  /** `unlessControls`: only when its explorer controls no card with exactly this name ("if you have no 'Misthowler'"). */
  | { do: "release-self"; unlessControls?: string }
  /** Release this card and Attach it to the target. */
  | { do: "attach-self"; to: "target" }
  /** XP for the explorer of the card the line speaks for. `ifEquipped`: only if that card has an Item equipped. */
  | { do: "gain-xp"; n: number; ifEquipped?: true }
  /** "Cancel that Attack": the Attack whose Response window is open. Does nothing at any other time. */
  | { do: "cancel-attack" }
  /**
   * "Reveal the top N cards of your deck, place up to 1 [card type] into your hand and the rest back in any order":
   * the controller picks the card (or none), then the order the rest go back on top.
   */
  | {
      do: "reveal-take";
      n: number;
      /** Only cards of this type may be taken; unset: any card. */
      cardType?: CardType;
      /** "place 1": the explorer must take one (when any fits); unset: "up to 1". */
      must?: true;
      /** Where the rest go, in the order the explorer picks: back on top (default) or on the bottom. */
      rest?: "top" | "bottom";
    }
  /**
   * "Search and Call a '[name]' from your deck / Discard", or the top card of the deck: into play as a Nomster
   * (owner ruling 2026-12-02: it pays its DP, goes into the next available Nomster slot, and cannot take its explorer
   * over Maximum DP). `may`: the explorer is asked first.
   */
  | { do: "call-body"; named: string; from: "deck" | "discard" | "top" | "any"; may?: true }
  /**
   * "This card may Attack them as a Response for 0 AP, even while resting" (Sword Head): an Attack on the target,
   * no AP spent, Resting or not, if it could hit them. The turn goes back to the explorer whose turn it is after.
   */
  | { do: "free-attack"; who: "target" }
  /** "Warp [the target] into this Sector" (Asterex's START): to the space of this card's Sector nearest the target. */
  | { do: "pull-here"; who: "target" }
  /** "Reveal the top card of your deck. If a [type] is revealed this way, Draw 1." */
  | { do: "reveal-top"; type: string; /** Or a card with this exact name. */ named?: string; then: Effect[] }
  /** "Target … cannot declare Attacks until their next Rest": a flag on the target for that long. */
  | {
      do: "restrict";
      /** `local`: every card in this card's Sector, either side ("Disable Local Mutations"). */
      who: EffectWho | "local";
      flag: EffectFlag;
      until: TimedEffect["until"];
      /** With `disabled-items`: only Items of these classes. */
      types?: string[];
    }
  /** "Other '[named]' deal +N Damage to the target until the end of turn" (Horned Fly). */
  | { do: "mark-target"; named: string; amount: number }
  /**
   * "KO'd: Respawn at the same location, Resting, with N hearts; this may only be done once per game." The KO happens
   * (its XP Prize too); the card then comes back from the Discard onto the space it left, holding its DP again.
   */
  | { do: "respawn"; hearts: number }
  /**
   * "KO'd: Attach this card to a Local Enemy" (Scorpion Cactus): the card, now in its owner's Discard, Attaches to
   * the target as a hex (a hex takes a Utility slot: owner ruling 2026-11-29).
   */
  | { do: "hex-from-discard" }
  /** "Warp a Local N Spaces backward" (Teleport): away from where it walks, ignoring what stands in the way. */
  | { do: "warp-back"; spaces: number; /** "Warp forwards". */ forward?: true; /** The card the line speaks for (a Sector's MOVE: the mover). */ who?: "self" }
  /** "Cancel that Move" (a Sector's MOVE line): the Move being declared does not happen; its AP stays spent. */
  | { do: "cancel-move" }
  /**
   * The rest of a Move after it entered a Sector mid-walk (owner rulings 2026-12-06: steps are walked one at a time;
   * the first step in is entering, so that Sector's ENTER lines resolve there, then the walk goes on if it still can).
   */
  | { do: "walk-on"; dest: number; steps: number; start: number; /** The Move's move, fixed where it started. */ allow?: number }
  /** "Pay to Call an Artifact or Mod from Discard into play" (Zoe's Garage): the explorer picks the card and the Ally. */
  | { do: "call-from-discard"; types: string[] }
  /** "Discard 1 to deal X Damage to any Local, where X is the Calling Cost of the discard" (Hush Street Alley). */
  | { do: "discard-damage" }
  /** "When you Rest a card named '[named]' here, you may Draw 1 and Discard 1" (Zoe's Garage): that card's explorer. */
  | { do: "loot"; named: string }
  /** "Warp 1 Nomster Ally to the same Sector as another Nomster Ally" (Mastermind): the explorer picks both. */
  | { do: "mastermind" }
  /** "Warp 1 Item from one Party Ally to another and Equip it, if able" (Tool-a-Port): the explorer picks both. */
  | { do: "tool-a-port" }
  /** "Local Sector loses all effects and is now [cardId's rules] until this card leaves" (Tsunomigator). */
  | { do: "rewrite-sector"; cardId: string }
  /** "Create a [Token] … and place them on any space in this Sector" (The Poji King): the explorer picks the space. */
  | { do: "create-token"; cardId: string }
  /** Roll a d6; run `then` when it shows at least `atLeast`, or the named parity. */
  | {
      do: "roll";
      atLeast?: number;
      parity?: "even" | "odd";
      then: Effect[];
      /** Otherwise ("If 1-5: …"). */
      else?: Effect[];
      /** One roll, several outcomes ("if 1, …; if 6, …"): the first case whose faces show runs, instead of `then`. */
      cases?: { faces: number[]; then: Effect[] }[];
      label?: string;
    };

/**
 * A trigger or activate waiting to resolve (ENGINE_BLUEPRINT §6.2). `self` is the instance the text
 * speaks for (the card, or its bearer), `at` where it stood when the event happened (it may be gone).
 */
export type Job = {
  id: string;
  owner: 0 | 1;
  cardId: string;
  event: TriggerOn | "ACTIVATE" | "EVENT";
  self: string;
  at: Inst;
  target?: string;
  effects: Effect[];
  may?: boolean;
  prompt?: string;
  /** Triggers of one event share a batch; one explorer with two from different cards picks the order. */
  batch: number;
  /** Cards already picked by an "up to N" pick in this line. */
  picked?: string[];
  /** A Sector's own line: which Sector it is ("in-sector" picks from it). */
  sector?: { owner: 0 | 1; index: number };
  ordered?: boolean;
  /** Set once its first effect has run (the table hears it start). */
  started?: boolean;
  /** A gene's own job (Imposing), heard as the gene. */
  gene?: GeneticId;
};

export type Ability = AbilityGate &
  (
  | {
      kind: "static";
      scope: Scope;
      mod: Partial<Record<StatKey, number>>;
      /** "(minimum 1)": this modifier never takes the stat below `min`. */
      min?: number;
      /**
       * `mod` counts once per point of damage on this card ("+X, where X is the Damage on this card"), per Item
       * equipped to it, or per point of Calling Cost of the Dino attached to it as a Companion (Döka the Wild).
       */
      per?: "damage" | "item" | "companion-cost";
    }
  | { kind: "genes"; scope: Scope; grant?: GeneticId[]; disable?: GeneticId[] | "all" }
  | { kind: "keyword"; scope: Scope; keyword: Keyword }
  /** "KO'd: …", "ATTACK: …". `may`: the controller is asked and can decline. */
  | { kind: "trigger"; on: TriggerOn; may?: boolean; prompt?: string; do: Effect[] }
  /**
   * "(1 AP) Name: …": an Action the card (or its bearer) takes. On a Sector: "Once per game, Active Explorer may …",
   * taken by the explorer whose turn it is (`once`), with no AP to pay.
   */
  | {
      kind: "activate";
      /** `xp`: "Active Explorer may pay 5XP to …" (a Sector's line). */
      cost: { ap: number; xp?: number };
      name?: string;
      /** A Sector's line: "Once per game" or "Once per turn", for each explorer; unset on a Sector, any number of times. */
      once?: "game" | "turn";
      do: Effect[];
    }
  /** "May be Called into Play for 1XP if the target is a card named 'Zoe'": its cost when Attached to such a card. */
  | { kind: "call-cost"; onto: Scope; cost: number }
  /** "May Warp to a [scope] card's Sector for N AP." */
  | { kind: "warp"; to: Scope; cost: { ap: number } }
  /** "You may only have 1 card named 'Game Ghost' under your control": no Call while you control a card whose name has `named` in it. */
  | { kind: "limit"; named: string }
  /** An Event card's text: it resolves when the Event is Called (p.11), then the card is Discarded. */
  | { kind: "event"; do: Effect[] }
  /**
   * Döka the Wild: "Once per game during your Party Phase, you may pay XP equal to the Calling Cost of a [type] in
   * this Sector to attach them to this card as a Companion."
   */
  | { kind: "tame"; type: string }
  /** A Transformation: what it may be Called on top of ("Only for cards named 'Mugi'"). */
  | { kind: "transform"; onto: Scope }
  /**
   * "Can only be Called into Sectors containing 'Egg of Aeons'": the Sector holds a card of that name (the Sector
   * itself, a Relic under it, or a card standing in it). Names match ignoring spaces and apostrophes (owner ruling
   * 2026-11-20: "Sword Head" and "Swordhead" are one name).
   */
  | { kind: "call-into"; contains: string }
  /** "Heartlink: 'Egg of Aeons' (Healing or Damage that affects one will affect both instead)." */
  | { kind: "heartlink"; named: string }
  /** "Counts as a '[named]'" for lines that look for that name (owner ruling 2026-12-03: Alpha Horned Fly is a Horned Fly for the Horned Fly's mark). */
  | { kind: "alias"; named: string }
  );

export type Keyword =
  | "piercing"
  | "immune-regional"
  /** DEFENSE: Roll a d6; if evens, Cancel the Attack. */
  | "evasive-maneuvers"
  /** This card will not trigger Evasive Maneuvers with Attacks. */
  | "no-evasive"
  | "nullify-attack-damage"
  | "immune-aoe"
  | "cannot-be-healed"
  /** Heals on this card may go above its maximum hearts (owner, 2026-12-10: "unless an effect says so"; no Base Set card). */
  | "heal-above-max"
  | "cannot-be-stunned"
  /** Truth Seeker: Local Enemies roll a d6 whenever they declare an Action; if odds, Cancel it. */
  | "truth-seeker"
  /** "This card will not trigger Evasive Maneuvers or [Quick Reflex] with Attacks." */
  | "quiet-attack"
  | "cannot-be-passed"
  /** "Must be the target of Local Enemy Attacks." */
  | "must-be-targeted"
  /** On an attached card: Release cannot take it off ("This card cannot be unattached"). */
  | "cannot-unattach"
  /** On an attached card: it sits on an Enemy, so it leaves to the other explorer's Discard. */
  | "attaches-to-enemy"
  /** "CALL: You may Return a Party Ally to your hand to Warp this card to their location." */
  | "call-return-ally"
  /** "Companion: … (You may Call this card into play Attached to a Party Ally)." */
  | "companion"
  /** "Cards cannot be equipped or attached to this card." */
  | "no-attachments"
  /** "Cannot equip Mutations." */
  | "cannot-equip-mutations"
  /** "[Quick Reflex] will trigger on Long Range Attacks targeting this card" (owner ruling 2026-11-30: otherwise only within range). */
  | "reflex-any-range"
  /** "May be Released as a Response": to a declared Move, Attack or Activate, even off turn (p.16). */
  | "response"
  /** "You may Release this card in Response to a Local Attack" (Smoke Shell). */
  | "response-local-attack"
  /** "Foods will Heal 2X hearts": on a Relic or a Sector, for the Foods Released within its reach. */
  | "foods-heal-double"
  /** "Cards with the 'Companion' Ability will Attach to this card for 1XP less" (Tamer T). */
  | "companion-discount"
  /** "Artifacts and Mods equipped to your Allies cannot be Destroyed while [this card] is in the same Sector" (Hammerdactyl). */
  | "guards-artifacts-mods"
  /**
   * "Volley from Above (Attack Damage is now AOE Damage to other Locals)": the target and every other card in its
   * Sector, Allies too, take the Attack's damage as AOE Damage (owner ruling 2026-12-02).
   */
  | "volley"
  /** "Artifacts and Mods cost 1 less to Call into this Sector" (Cliffview Labs): for the cards standing in it. */
  | "artifacts-mods-cost-less"
  /** "Your Max DP is now 6" (Zara Deena Lvl.3): while this card is in play (owner ruling 2026-12-02). */
  | "max-dp-six"
  /** On an attached card: "if that Enemy Heals, send this card to Discard" (Scorpion Cactus). */
  | "leaves-on-heal"
  /** "If a card named 'Swordhead' is KO'd while here, Return it to their owner's hand" (on the line's scope). */
  | "ko-to-hand"
  /**
   * The Last 3 Acorns: "If your final Party Ally is KO'd while this card is in Play, you do not lose the Game. Instead,
   * Release this card- Search and Call a Champion from your Deck into any Space in your Party Lane."
   */
  | "last-acorns"
  /** A Sector's "Local Enemies may be Passed without Combat" (Restful Bonfire). */
  | "may-be-passed"
  /** A Sector's "Disable Artifacts and Mods while Local" (Grove of Silence). */
  | "disable-artifacts-mods"
  /** A Sector's "Locals cannot be targeted by Long Range Attacks" (Northstar Barrier). */
  | "no-long-range-target"
  /** A Sector's "Whenever you Level-Up a Local Ally, Draw 1" (Gemstone Oasis). */
  | "level-draw"
  /** A Sector's "Defense Mechanism will deal 2 Damage when triggered, while Local" (Serpent's Ruins). */
  | "dm-two"
  /** A Sector's "Discard 1 at the end of your turn" (Belmonti's Arcanum): its owner's End of Turn. */
  | "end-discard"
  /** A Sector's "Whenever you Discard an Artifact, Mod or Relic, Draw 1" (Belmonti's Arcanum): its owner. */
  | "discard-amr-draw"
  /** Dino Gauntlets: "If Equipped to a card named 'Leroy', their 'Fire with Fire' is always active, while equipped." */
  | "fire-with-fire-always"
  /** "DEFENSE: Roll a d6, if odds, Release this card" (Pöhm). */
  | "defense-release-odds"
  /** "Whenever an Enemy declares a Move into this Sector, Roll a d6; if 5-6, Cancel that Move" (Nomkey Lord). */
  | "guard-sector-moves"
  /** "If this card would roll for Quick Reflex, the roll is automatically evens" (Voltaraptor Amos). */
  | "reflex-evens"
  /** "DEFENSE: Roll a d6; if evens, Reflect Attack Damage back to the Attacker" (Smandergeist). */
  | "reflect";

/**
 * How a card sits on another (ENGINE_BLUEPRINT §4.2). `equipped`: an Item in use. `packed`: an Item
 * carried, giving nothing. `companion`: a card Called Attached to a Party Ally. `hex`: a card that
 * Attaches to an Enemy (Yokey). Only Items count against Utility.
 */
export type GearRole = "equipped" | "packed" | "companion" | "hex";

/** A card attached to an instance. `owner` is the explorer who controls it, and whose Discard it goes to. */
/** `home`: whose Discard it goes to when that is not its controller's (a Dino Döka the Wild took from the other side). */
export type Gear = { id: string; cardId: string; owner: 0 | 1; role: GearRole; home?: 0 | 1 };

export type CardDef = {
  id: string;
  setCode: string;
  /** Exactly as the face prints it (owner ruling 2026-12-01), with straight apostrophes. */
  name: string;
  /** Shown on screen where two faces share a name: alt arts ("Bugadon ALT") and the five Game Ghosts. */
  label?: string;
  type: CardType;
  classLine: string;
  classTypes: string[];
  unique: boolean;
  pathfinder: boolean;
  /** Unset until owner or a face lock. Do not invent 3. */
  perDeck?: number;
  art: string;
  /** Green XP / red DP / yellow pathfinder. */
  callingColor?: GemColor;
  callingCost?: number;
  hearts?: number;
  baseAP?: number;
  move?: number;
  power?: number;
  utility?: number;
  synergy?: string;
  /** Sectors only: the Region line on the face. */
  region?: string;
  /** Sectors only: spaces marked along each side. Unset until the face is read. */
  spaces?: number;
  genetics: GeneticId[];
  xpWhenKilled?: number;
  /** Stats printed "X": equal to the cards with this name under the owner's control in play, itself included (owner ruling 2026-11-29). */
  xStats?: ("hearts" | "power" | "move")[];
  dp?: number;
  /** Printed effect. Empty until FACE+encode. */
  text: string;
  /** Printed text as data, from src/data/abilities.ts (filled in when cards.ts loads). */
  abilities?: Ability[];
  ask: string[];
  source: "owner" | "face" | "ask";
  /** Not one of the 167 cards: a Token (it leaves play to nowhere) or a Sector's rewritten rules. */
  virtual?: "token" | "rewrite" | "hidden";
};


export type Phase =
  | "roll_order"
  | "choose_first"
  | "mulligan"
  | "starter"
  | "reveal"
  | "start"
  | "waking"
  | "party"
  | "nomster"
  | "last_call"
  | "end"
  | "game_over";

export type Inst = {
  id: string;
  cardId: string;
  owner: 0 | 1;
  loc: "party" | "nomster" | "boss" | "relic" | "attached" | "hand" | "deck" | "discard";
  /** A Relic only: the Sector it lies under (rulebook p.11). It stands on no Lane. */
  sector?: { owner: 0 | 1; index: number };
  slot: number;
  /** Spaces along this card's Lane in walking order (see board.ts). -1 is the Entrance. */
  space: number;
  hearts: number;
  /** Damage taken. Below 0 only for hearts healed above the maximum (`aboveMax`), which later damage takes first. */
  damage: number;
  /** Healed above its maximum hearts by an effect that allows it: its damage may then be below 0. */
  healedAbove?: true;
  ap: number;
  resting: boolean;
  level: number;
  stunned: boolean;
  /** Cards attached to this one, each with its role and controller. */
  gear: Gear[];
  /**
   * Cards under a Transformation, oldest first (rulebook p.11). `cardId` is then the form on top;
   * when it leaves play these follow it.
   */
  under?: string[];
  attackedThisTurn: boolean;
  /** Attacks this body has resolved this turn. Demolishing Strike reads 0. */
  attacksDeclared: number;
  /** It took a card Action this turn (Move, Attack, Activate, Swap Items, Warp): too late to Dig. */
  actedThisTurn?: boolean;
  /** It has Respawned once ("this may only be done once per game"). */
  respawned?: boolean;
  /** Digging (Digger, p.23): cannot be Attacked or declare Attacks, Passes and is Passed, ignores Regional Effects. */
  digging?: boolean;
  /** Called champion still on Entrance (-1). Must Move into play this turn. */
  enteredThisTurn: boolean;
};

export type Player = {
  id: 0 | 1;
  name: string;
  deck: string[];
  hand: string[];
  discard: string[];
  sectors: string[];
  bossId: string;
  xp: number;
  dpFree: number;
  /** Maximum DP: 5, or 6 while Zara Deena is in play at Lvl.3. `dpFree` follows it when it changes. */
  dpMax?: number;
  mulligans: number;
  kept: boolean;
  starter?: string;
};

export type GameState = {
  seed: number;
  turn: number;
  active: 0 | 1;
  first: 0 | 1 | null;
  rolls: [number, number];
  phase: Phase;
  players: [Player, Player];
  inst: Inst[];
  nextInst: number;
  /** Ally you must Rest before acting with another. */
  activeAlly: string | null;
  /** The last 80 lines (query.ts `log`). To find what an action added, use `logCount` (view.ts `logSince`), never its length. */
  log: string[];
  /** Every line ever logged, counted: it keeps rising when `log` is full. Unset in a state saved before 2026-12-21. */
  logCount?: number;
  winner: 0 | 1 | null;
  revealed: boolean;
  firstTurnDrawSkip: [boolean, boolean];
  combat: Combat | null;
  /** The open Response window on a Move or Activate, if any. An Attack's window is the combat's first step. */
  window: Respond | null;
  /**
   * Decisions waiting on an explorer (ENGINE_BLUEPRINT §6.2): every "may", "choose" and "any Ally".
   * While it is not empty, `legal()` offers only the front one's options, to its explorer.
   */
  queue: Pending[];
  /** Whose turn it was when the queue started; play returns to them when it empties. */
  queueResume: 0 | 1 | null;
  /** Triggers and activates waiting to resolve, front first. */
  stack: Job[];
  /** Dice rolled so far this match. Keeps two rolls in one turn from repeating. */
  dice: number;
  /** Rulebook p.9: one Nomster Call per turn. */
  nomsterCalled: boolean;
  /** Timed modifiers and flags (effects.ts). */
  effects: TimedEffect[];
  /** Once-per-turn ("turn:…") and once-per-game ("game:…") counters. */
  counters: Record<string, number>;
  /**
   * Sectors whose rules are rewritten for a while (Tsunomigator: "Local Sector loses all effects and is now a Water
   * Sector … until this card leaves"): read `cardId`'s rules there instead of the Sector card's. Its spaces stay.
   */
  rewrites?: { owner: 0 | 1; index: number; cardId: string; source: string }[];
  /** A declared Move whose Sector MOVE line has yet to resolve: it does when the Move resolves (rulebook p.15). */
  moveLinePending?: string;
  /** Set for a moment by a MOVE line that cancels the Move being declared. */
  cancelMove?: boolean;
  /**
   * A card that has declared a Move (and paid for it) and now spends its move points (owner, 2026-12-09: a Move is a
   * pool of points; each step of one space costs one, turning back allowed, stopping early allowed). `moveSteps`: steps
   * taken in this Move before the current walk; `moveFrom`: where the current walk began. Points left are the card's
   * move where it stands less all the steps taken (`movePointsLeft`, legal.ts).
   */
  moving?: string;
  moveSteps?: number;
  moveFrom?: number;
  /**
   * The move a declared Move has, fixed where it started (owner ruling 2026-12-11: "Move bonuses apply when moving from
   * the sector in one long move"): the Sector it leaves sets it for the whole Move.
   */
  moveAllow?: number;
  /** K13: what the last action did, as data (journal.ts). Replaced by each action. */
  events?: import("./journal.ts").GameEvent[];
  /** How much of the game is on (RulesStage). Unset: 3, the full game. */
  stage?: RulesStage;
};

/** Flags a timed effect can put on a card. */
/** `move-zero`: "reduce their move to 0": move is 0 and no bonus raises it while it lasts (owner ruling 2026-12-02). */
export type EffectFlag = "no-attack" | "no-move" | "move-zero" | "shield" | "disabled-items" | "disabled-genes";

/** A modifier or flag with a lifetime (ENGINE_BLUEPRINT §4.3). */
export type TimedEffect = {
  id: string;
  /** The instance or card that made it. */
  source?: string;
  /** The instance it applies to. */
  target: string;
  label?: string;
  mod?: Partial<Record<StatKey, number>>;
  /** "Gain Water Synergy": the card has this synergy as well as its printed one. */
  synergy?: string;
  flag?: EffectFlag;
  /** With flag `disabled-items`: only Items of these classes are Disabled ("Disable Artifacts and Mods"). Unset: every Item. */
  types?: string[];
  /** "Other 'Horned Fly' deal +1 Damage to the target": damage dealt to this card by a card of that name, other than `except`, is raised. */
  bonusFrom?: { named: string; except?: string; amount: number };
  /** `this-attack`: only for the Attack being made (swept when its damage is dealt, and at End of Turn). */
  until: "end-of-turn" | "target-next-rest" | "source-leaves" | "used" | "permanent" | "this-attack";
};

/** One option of a decision. `value` is what the handler gets: an instance id, a card id, "yes", or null. */
export type ChoiceOption = { label: string; value: string | null };

/** A decision waiting on an explorer, and what to do with the answer (by handler name, so state stays data). */
export type Pending = {
  who: 0 | 1;
  prompt: string;
  options: ChoiceOption[];
  then: { do: string; ctx: Record<string, string | number | null> };
};

export type CombatStep = "response" | "defense" | "resolve" | "attack_trig";

export type Combat = {
  attackerId: string;
  targetId: string;
  step: CombatStep;
  qrAfter: boolean;
  /** DEFENSE triggers in the order the defending explorer chose (owner ruling 2026-11-29). */
  order?: string[];
  /** Response window (p.16): who has the chance to respond now, and whether it has closed. */
  priority?: 0 | 1;
  /** Passes in a row since the last Response: the window closes at 2 (rulebook p.16, owner ruling 2026-12-11). */
  passes?: number;
  closed?: boolean;
  /** An Attack made off turn by a trigger (Sword Head): play goes back to this explorer when it ends. */
  resume?: 0 | 1;
  /** Reflect came up: the Attack's damage goes to the Attacker instead (Smandergeist). */
  reflect?: boolean;
  /** Responses made in this window, oldest first. They resolve last in, first out, all in one go (owner rulings 2026-12-01). */
  pending?: Job[][];
  /** XP Prizes earned in this Combat, paid when it ends (rulebook p.14; owner ruling 2026-12-05). */
  prizes?: { who: 0 | 1; xp: number }[];
};

/**
 * A Response window on a declared Move or Activate (rulebook p.16). The action has been paid for and
 * waits here; it resolves once both explorers have passed in a row (rulebook p.16, owner ruling 2026-12-11).
 */
export type Respond = {
  /** A Call too (owner ruling 2026-12-05: a Call can be responded to); it is paid for, and placed when the window closes.
   *  A Level-Up too (owner, 2026-12-11, rulebook p.11 and p.vi): paid for, and it and its effects resolve when the window closes. */
  action: Extract<GameAction, { type: "move" | "activate" | "call" | "level_up" }>;
  /** Whose action it is; play returns to them. */
  actor: 0 | 1;
  priority: 0 | 1;
  /** Passes in a row since the last Response: the window closes at 2. */
  passes?: number;
  /** Responses made in this window, oldest first. They resolve last in, first out, all in one go. */
  pending?: Job[][];
};

export type GameAction =
  | { type: "roll_order" }
  | { type: "choose_first"; player: 0 | 1 }
  | { type: "mulligan" }
  | { type: "keep_hand" }
  | { type: "choose_starter"; cardId: string }
  | { type: "ack_reveal" }
  | { type: "pass_phase" }
  | {
      type: "call";
      cardId: string;
      dest: "party" | "nomster";
      slot: number;
      returnAlly?: string;
      /** Nomster Calls only: the space of your Nomster Lane the marker is placed on (rulebook p.5). */
      space?: number;
    }
  /** An Item equipped, or a Companion Called Attached, to a Party Ally. */
  | { type: "attach"; cardId: string; targetId: string }
  /** A Transformation Called on top of a card in play. */
  | { type: "transform"; cardId: string; targetId: string }
  | { type: "call_event"; cardId: string }
  /** A Relic Called under Sector `index` of explorer `sectorOwner` (any of the ten, owner ruling 2026-11-30). */
  | { type: "call_relic"; cardId: string; sectorOwner: 0 | 1; index: number }
  | { type: "move"; instId: string; space: number }
  | { type: "warp"; instId: string; space: number }
  | { type: "attack"; instId: string; targetId: string }
  | { type: "pass_combat" }
  /** Pass in the Response window of a Move or Activate. */
  | { type: "pass_response" }
  /** `name`: which Activate, where one card prints two (Cathulhu's Mastermind and Null Field). */
  | { type: "activate"; instId: string; cardId: string; name?: string }
  /**
   * Declare a Move without its spaces yet (owner ruling 2026-12-02: "you must declare a Move, then decide how to spend
   * your movement"). Then `move`s spend the points (each to a space; one space is one step) until `end_move`. Where no
   * Sector's MOVE line applies a lone `move` also stands for a whole Move: declared, walked straight, stopped.
   */
  | { type: "declare_move"; instId: string }
  /** End a declared Move where the card stands; any points left are lost (owner ruling 2026-12-09). */
  | { type: "end_move"; instId: string }
  /** Döka the Wild takes a Dino in its Sector as a Companion. */
  | { type: "tame"; instId: string; targetId: string }
  /** A Sector's "Active Explorer may …" line, used by the explorer whose turn it is. */
  | { type: "sector_activate"; sectorOwner: 0 | 1; index: number }
  | { type: "rest"; instId: string }
  /** Digger (p.23): Dig, before the card's first Action of the turn; free, not an Action (owner rulings 2026-12-02). */
  | { type: "dig"; instId: string }
  | { type: "level_up"; instId: string }
  /** Swap Items (rulebook p.14; owner ruling 2026-12-05): an Equipped Item (`cardId`) trades places with a Packed one (`with`). */
  | { type: "swap"; instId: string; cardId: string; with: string }
  | { type: "release"; instId: string; cardId?: string }
  /** Answer the decision at the front of the queue with option `index`. */
  | { type: "choose"; index: number };

/**
 * How much of the game is switched on (owner, 2026-12-04: how the owner teaches it in person, and how the AI learns).
 * 1, Basics: Moving, Attacking, Leveling up, and card text that does not use Genetics (activated abilities, Events and
 * Items included); no Sector effects, no Genetics. 2, Sectors: Basics plus every Sector effect. 3, Full: everything.
 */
export type RulesStage = 1 | 2 | 3;

export type MatchSetup = {
  /** Unset: 3, the full game. */
  stage?: RulesStage;
  seed: number;
  names: [string, string];
  decks: [string[], string[]];
  sectors: [string[], string[]];
  bosses: [string, string];
};
