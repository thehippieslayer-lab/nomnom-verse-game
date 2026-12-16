import { CARD_BY_ID } from "../../../data/cards.ts";

/**
 * How each character attacks and falls (owner, 2026-12-05: "attack and death animations based on each card, give each
 * card a unique attack animation based on the character; Bosses should have a special attack sound, e.g. Big Daddy
 * Battleship a monster roaring and a fog horn"). Chosen from each card's art, name and kind: a style of attack (what is
 * drawn between the attacker and its target, and the sound), its colour, and how it goes down when KO'd. A card's number
 * also shifts the pitch a little, so no two sound quite alike.
 */
export type AttackKind =
  | "slash" // claws or a blade: three streaks across the target
  | "bite" // jaws snap shut on the target
  | "zap" // a lightning bolt
  | "beam" // a glowing beam
  | "shot" // shots fly across
  | "punch" // a fist: a star of impact
  | "tackle" // the attacker throws itself at the target
  | "flame" // a burst of fire
  | "wave" // a splash of water
  | "frost" // ice shards
  | "magic" // sparkles spiral in
  | "sting" // a needle-fast jab
  | "quake" // the ground shakes
  | "sonic" // rings of sound
  | "wail" // a ghostly wave
  | "rocket" // a rocket flies across trailing smoke (Zoe's launcher)
  | "chainsaw" // a toothed blade grinds across the target, sparks flying (Ralph's chainsaw sword)
  | "notes"; // music notes fly in on the rain (Rain Master's banjo)

export type DeathKind = "shatter" | "poof" | "ghost" | "wilt" | "explode" | "splash" | "bomb";

export type BossSound = "battleship" | "rex" | "kaiju" | "plant" | "tree" | "swarm";

/** `blast`: the Attack ends in an explosion on the target (owner, 2026-12-05: Zoe, Alpha Bugadon). */
/** `ranged`: the card's face gives it range (the Long Range gene), so its Attack may fly across the board; set from the
 * card's genes in `attackStyle`, never by hand. */
export type AttackStyle = { kind: AttackKind; color: string; death: DeathKind; boss?: BossSound; blast?: boolean; token?: string; hue?: number; ranged?: boolean };

const S = (kind: AttackKind, color: string, death: DeathKind = "shatter", boss?: BossSound): AttackStyle => ({ kind, color, death, ...(boss ? { boss } : {}) });

/** By card number (an alt art shares its card's). */
const BY_NUMBER: Record<number, AttackStyle> = {
  1: S("chainsaw", "#7aff4a"), // Ralph Branch: his chainsaw sword (green blades, art)
  2: S("punch", "#ff3b3b"), // Mugi: the armoured suit's fists
  3: S("zap", "#c6ff3a"), // Amos Saurus: crackling energy
  4: S("sting", "#e0e6ff"), // Vincen: a blade jab, up close (no range on his face)
  5: S("punch", "#ffd34a"), // Leroy: a brawler's blow
  6: { ...S("rocket", "#ff9a3c"), blast: true }, // Zoe Branch: her rocket launcher, and the target blows up
  7: S("shot", "#d77bff"), // Kaya: thrown rock crystals
  8: S("magic", "#b04aff"), // Belmonti: a conjurer's tricks
  9: S("tackle", "#ff9a3c"), // Chikinhead: a flying kick
  10: S("bite", "#ff6a9a", "splash"), // Gordon Bleu: a fishdon's jaws
  11: S("slash", "#ffffff"), // Udoni: a chef's cleaver, up close (no range on her face)
  12: S("punch", "#c08a4a", "explode"), // Ziegler: robot arms
  13: S("magic", "#ff6ad5", "splash"), // Zara Deena: the crystal ball's glow, up close
  14: S("bite", "#9fd0ff"), // Waggz
  15: S("bite", "#ffe9f0"), // Lenny: the snake strikes
  16: S("bite", "#ff4a6a", "wilt", "plant"), // Lily, a Boss: the flower's jaws
  17: S("bite", "#ffb38a", "explode", "rex"), // Asterex, a Boss: the king dino
  18: S("shot", "#ff3b3b", "explode", "battleship"), // Big Daddy Battleship, a Boss: its guns, its roar, its fog horn
  19: S("zap", "#4aa8ff", "explode", "kaiju"), // King Regulos, a Boss: blue lightning
  20: S("quake", "#ffe68a", "wilt", "tree"), // The Dawn Tree, a Boss: roots bursting up under the target
  21: S("sting", "#ff3b3b", "shatter", "swarm"), // Alpha Horned Fly, a Boss: the swarm
  22: S("slash", "#ffd34a"), // Dawntree Guardian: the little knight's sword
  23: S("quake", "#6a8aff"), // Peanut the Runt: his club
  24: S("slash", "#c9d6ff"), // Sabregryph: talons
  25: S("sonic", "#ffd34a"), // Bell Dragon: its bell
  26: S("magic", "#ff8ad5"), // Truth Seeker
  27: S("flame", "#8affea"), // Dragon of Aeons
  28: S("notes", "#5ad1ff", "splash"), // Rain Master: banjo music on the rain
  29: S("frost", "#e0f6ff"), // Grand Azura
  30: S("slash", "#f2c47a"), // Sword Head
  31: S("beam", "#ff3b3b", "explode"), // Beta 3: mecha laser
  32: S("quake", "#d6a64a"), // Molediga: the drill
  33: S("sonic", "#ff3b6a"), // Gamma Bat: a sonic screech
  34: S("wave", "#3ab0ff", "splash"), // Tsunomigator: a tidal wave
  35: S("tackle", "#aef0ff", "splash"), // Power Porpoise
  36: S("punch", "#ff2b2b"), // Kangoroh: a boxer
  37: S("zap", "#dfff3a"), // Voltaraptor: an electric dinosaur (owner, 2026-12-05), its lightning up close
  38: { ...S("shot", "#ff4a4a"), blast: true }, // Tankylosaurus: Long Range and Volley from Above, its shells burst on the target
  39: S("slash", "#c0c0c0"), // Scytheratops: the scythe horn
  40: S("bite", "#b9a6ff", "bomb"), // Bugadon: they "detonate when threatened" (lore); a KO is a bomb in the Sector
  41: S("quake", "#c0d8ff"), // Hammerdactyl: the hammer head
  42: S("sting", "#ffb02e"), // Cactuarnasaur: spines
  43: S("bite", "#ff6a3c"), // Dino Wolf
  44: S("magic", "#8ad8ff"), // Meowdew
  45: S("tackle", "#ffd34a"), // Nomkey
  46: S("zap", "#c8ffb0", "wilt"), // Televine: static
  47: S("bite", "#ff4a6a", "splash"), // Bubble Crab: its claws
  48: S("quake", "#e0a060", "wilt"), // Sand Turtle
  49: S("sting", "#9ad94a", "wilt"), // Scorpion Cactus
  50: S("slash", "#ffffff"), // KuKu Goblin
  51: S("punch", "#a0a8b8"), // Agobo
  52: S("slash", "#ff7a4a"), // Traccoon
  53: S("wail", "#d0f0ff", "ghost"), // Pöhm
  54: S("tackle", "#ffcf8a"), // Pitterpat
  55: S("bite", "#9a9ab0"), // Prowlumbra
  56: S("bite", "#ff5a3c"), // Acorn Hydra: many heads
  57: S("magic", "#ff9ad5", "wilt"), // Garden Sprites
  58: S("slash", "#7aff4a"), // Canoppi
  59: S("bite", "#d8a8a0"), // Crocopossum
  60: S("frost", "#ffffff", "ghost"), // Misthowler
  61: S("frost", "#ffd34a", "ghost"), // Misthowler Pack
  62: S("sting", "#ffcf8a"), // Horned Fly
  63: S("zap", "#c0e8ff"), // Vox
  64: S("wail", "#ff6ab0", "ghost"), // Smandergeist
  65: S("tackle", "#8ac8ff"), // Blitzen: a reindeer's antler charge
  66: S("slash", "#ffe68a"), // Catana
  67: S("bite", "#ffb03a"), // Kittersnat
  68: S("zap", "#6ad0ff"), // Elecko
  69: S("magic", "#ff4ab0", "wilt"), // Purreocelium: spores
  70: S("tackle", "#fff04a", "poof"), // Yokey
  79: S("punch", "#ff3b3b", "explode"), // Big Red
  131: S("zap", "#ffd34a"), // Light Marin
  132: S("slash", "#4affd5"), // Leo Draxis
  133: S("magic", "#b08aff", "splash"), // Cathulhu
  134: S("sonic", "#4ad8ff"), // Amplicat: its speaker
  135: S("bite", "#ffd34a"), // Rio
  136: S("punch", "#9a6aff", "explode"), // Roland-1: his robot arm (no range on his face)
  137: S("bite", "#6ad8ff", "splash"), // Mako: a shark's jaws
  138: S("tackle", "#d8b8a0"), // Rocksnout
  139: S("magic", "#ff4a4a", "wilt"), // Shrompy
  140: { ...S("quake", "#b9a6ff", "bomb"), blast: true }, // Alpha Bugadon: its Attack explodes; its KO is a bomb
  141: S("tackle", "#ffd34a"), // Nomkey Lord
  142: S("zap", "#dfff3a"), // Voltaraptor Amos
  143: S("quake", "#d6a64a"), // Molediga Ralph
  144: S("wail", "#ff4a4a", "ghost"),
  145: S("wail", "#4aa8ff", "ghost"),
  146: S("wail", "#ff4a4a", "ghost"),
  147: S("zap", "#8affd5", "ghost"), // Game Ghost Volta
  148: S("shot", "#8affd5", "ghost"), // Game Ghost BDB
  149: S("bite", "#4ad8ff"), // Döka the Wild
  150: S("bite", "#b9a6ff", "bomb"), // Bugadon ALT
  151: S("beam", "#ff3b3b", "explode"),
  152: S("sonic", "#9aff3a"),
  153: S("zap", "#f2ff3a"),
  154: S("punch", "#ff2b2b"),
  155: S("quake", "#6a8aff"),
  156: S("zap", "#dfff3a"),
  157: S("shot", "#ff3b3b", "explode", "battleship"),
  158: S("magic", "#6ad8ff"),
  159: S("tackle", "#ffd34a"),
  161: S("notes", "#9aff9a", "splash"), // Rain Master ALT
  162: S("chainsaw", "#ff3b3b"), // Ralph Branch ALT: the chainsaw on his shoulder
  163: S("wail", "#ff6ab0", "ghost"),
  164: S("sting", "#ff7a2e"),
  165: S("slash", "#ff3b3b"), // Sir Nameless
  166: S("magic", "#9aff6a", "poof"), // The Poji King
  167: S("tackle", "#ff9a3c"), // Tamer T
};

/**
 * Each character's emblem, drawn into its Attack (owner, 2026-12-05: "new attack drawings, did you do this for all
 * cards?"): what its art shows it wielding or being, flying at the target or landing on it. Zoe, Ralph and Rain Master
 * have whole drawings of their own (a rocket, a chainsaw, banjo music) and need none. `hue` turns an emblem's colour
 * (King Regulos's flame is blue).
 */
const TOKENS: Record<number, string | [string, number]> = {
  2: "✊", // Mugi: the exo suit's glowing fists
  3: "🦖", // Amos Saurus: "Dino's in my blood"
  4: "🕸️", // Vincen: the spider web
  5: "💀", // Leroy: Triceratops skulls
  7: "💎", // Kaya: rock crystals
  8: "🌀", // Belmonti: the vortex
  9: "🥄", // Chikinhead: the wooden spoon
  10: "🍳", // Gordon Bleu: a chef's pan
  11: "🍴", // Udoni: kitchen tools
  12: "🔍", // Ziegler: a detective
  13: "🔮", // Zara Deena: the crystal ball
  14: "🐕", // Waggz: a dino dog
  15: "🐍", // Lenny
  16: "🌺", // Lily: the flytrap's bloom
  17: "☄️", // Asterex: an asteroid
  18: "⚓", // Big Daddy Battleship
  19: ["🔥", 190], // King Regulos: blue flame
  20: "🌳", // The Dawn Tree
  21: "🐞", // Alpha Horned Fly: a red beetle
  22: "🌰", // Dawntree Guardian: acorn sprites
  23: "🦴", // Peanut the Runt: the bone club
  24: "🦅", // Sabregryph
  25: "🔔", // Bell Dragon
  26: "👁️", // Truth Seeker: its gaze
  27: "🐉", // Dragon of Aeons
  29: "❄️", // Grand Azura
  30: "🗡️", // Sword Head
  31: "🤖", // Beta 3: a mecha
  32: "🔩", // Molediga: the drill horns
  33: "🦇", // Gamma Bat
  34: "🐊", // Tsunomigator
  35: "💪", // Power Porpoise: FLEX!
  36: "🥊", // Kangoroh
  37: "⚡", // Voltaraptor
  38: "🛡️", // Tankylosaurus: its armour
  39: "🪓", // Scytheratops: the lumberyards
  40: "💡", // Bugadon: its glowing bulb
  41: "🔨", // Hammerdactyl
  42: "🌵", // Cactuarnasaur
  43: "🐺", // Dino Wolf
  44: "💧", // Meowdew
  45: "🔑", // Nomkey: the keyhole
  46: "📺", // Televine
  47: "🦀", // Bubble Crab
  48: "🐢", // Sand Turtle
  49: "🦂", // Scorpion Cactus
  50: "🕳️", // KuKu Goblin: its pits
  51: "🗿", // Agobo
  52: "🦝", // Traccoon
  53: "👻", // Pöhm
  54: "🐾", // Pitterpat
  55: "🌑", // Prowlumbra: the shadow
  56: "🐲", // Acorn Hydra
  57: "🌸", // Garden Sprites
  58: "🍃", // Canoppi
  59: "🍼", // Crocopossum: its young
  60: "🌙", // Misthowler
  61: "🌕", // Misthowler Pack
  62: "🦟", // Horned Fly
  63: "🦊", // Vox
  64: "💗", // Smandergeist
  65: "🦌", // Blitzen
  66: "🥝", // Catana: sliced fruit
  67: "🍖", // Kittersnat: the target's Food
  68: "🔌", // Elecko: devices
  69: "🦠", // Purreocelium: spores
  70: "🥚", // Yokey
  79: "👊", // Big Red: a rocket punch
  131: "📏", // Light Marin: "taking measurements is impossible"
  132: "🗺️", // Leo Draxis: treasure maps
  133: "🐙", // Cathulhu
  134: "🔊", // Amplicat
  135: "🐶", // Rio
  136: "🦾", // Roland-1
  137: "🦈", // Mako
  138: "🐗", // Rocksnout
  139: "🍄", // Shrompy
  140: "💣", // Alpha Bugadon
  141: "🗝️", // Nomkey Lord
  142: "🌩️", // Voltaraptor Amos
  143: "⛏️", // Molediga Ralph
  147: "🎮", // Game Ghost
  148: "👾", // Game Ghost (Kaiju Hunter)
  149: "🦕", // Döka the Wild
  165: "🦸", // Sir Nameless
  166: "👑", // The Poji King
  167: "🤝", // Tamer T: Befriend
};
/** An alternate art attacks with its card's emblem. */
const ALT_OF: Record<number, number> = { 150: 40, 151: 31, 152: 33, 153: 3, 154: 36, 155: 23, 156: 37, 157: 18, 158: 26, 159: 45, 161: 28, 162: 1, 163: 64, 164: 42 };

const num = (cardId: string) => Number(/ks-bs-(\d+)/.exec(cardId)?.[1] ?? 0);

/** The attack style of a card (a plain one for a card without its own). */
export function attackStyle(cardId: string): AttackStyle {
  const n = num(cardId);
  const st = { ...(BY_NUMBER[n] ?? S("tackle", "#ffffff")), ranged: RANGED.has(n) };
  const t = TOKENS[ALT_OF[n] ?? n];
  return t ? { ...st, ...(typeof t === "string" ? { token: t } : { token: t[0], hue: t[1] }) } : st;
}

/** The cards whose face gives them range (the Long Range gene), worked out once from the card data. */
const RANGED = new Set(
  Object.values(CARD_BY_ID)
    .filter((c) => c.genetics?.includes("long-range"))
    .map((c) => num(c.id)),
);

/** A small, steady pitch shift for each card (0.85 to 1.2), so no two sound quite alike. */
export function pitchOf(cardId: string): number {
  const n = num(cardId);
  return 0.85 + ((n * 37) % 36) / 100;
}
