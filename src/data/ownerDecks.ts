/**
 * The owner's own decks (owner, 2026-12-05: "I'm giving you some more decks now"), as the owner listed them, built in
 * beside the two starters. Names in the list that are not printed exactly were read as (owner's answers, 2026-12-05):
 * "Cathulu" Cathulhu, "Electo" Elecko, "Tsnumigator" Tsunomigator, "Voltoraptor Amos" Voltaraptor Amos, "Astrex"
 * Asterex, "Zoe's Halo Ring" Zoe's Holo Ring, "Belmonti's Septer" Belmonti's Scepter, "Game Ghost (Predator Dino)" Game
 * Ghost Volta (the Game Ghost whose class is Dino Predator), "Chattervine" Televine. The King Regulos deck listed 39
 * cards: its 40th is a second Chatterbox (Kangoroh is 1 per deck). The Asterex deck listed no Sectors: it takes the Amos starter's five.
 */
import type { Deck } from "./deckbook.ts";

export const OWNER_DECKS: (Omit<Deck, "builtIn"> & { about: string })[] = [
  {
    id: "owner-alpha-horned-fly",
    name: "Alpha Horned Fly",
    about: "Horned Flies swarm with Televine and Elecko; Zara, Leroy, Zoe and Lenny lead.",
    style: "nomsters",
    boss: "ks-bs-21",
    sectors: ["ks-bs-111", "ks-bs-119", "ks-bs-115", "ks-bs-116", "ks-bs-118"],
    cards: [
    "ks-bs-13", "ks-bs-13", "ks-bs-5", "ks-bs-5", "ks-bs-6", "ks-bs-6", "ks-bs-15", "ks-bs-15", "ks-bs-25",
    "ks-bs-25", "ks-bs-62", "ks-bs-62", "ks-bs-62", "ks-bs-62", "ks-bs-62", "ks-bs-62", "ks-bs-46", "ks-bs-46",
    "ks-bs-46", "ks-bs-46", "ks-bs-68", "ks-bs-68", "ks-bs-68", "ks-bs-133", "ks-bs-133", "ks-bs-102", "ks-bs-102",
    "ks-bs-102", "ks-bs-98", "ks-bs-97", "ks-bs-90", "ks-bs-90", "ks-bs-90", "ks-bs-92", "ks-bs-92", "ks-bs-92",
    "ks-bs-105", "ks-bs-105", "ks-bs-107", "ks-bs-107",
    ],
  },
  {
    id: "owner-king-regulos",
    name: "King Regulos",
    about: "A wide Nomster pack (Televine, KuKu Goblin, Cathulhu and Elecko) with Mugi and Big Red, Zoe, Zara and Udoni.",
    style: "nomsters",
    boss: "ks-bs-19",
    sectors: ["ks-bs-111", "ks-bs-120", "ks-bs-130", "ks-bs-119", "ks-bs-115"],
    cards: [
    "ks-bs-13", "ks-bs-13", "ks-bs-6", "ks-bs-6", "ks-bs-11", "ks-bs-11", "ks-bs-2", "ks-bs-2", "ks-bs-165",
    "ks-bs-79", "ks-bs-97", "ks-bs-90", "ks-bs-90", "ks-bs-90", "ks-bs-100", "ks-bs-100", "ks-bs-96", "ks-bs-96",
    "ks-bs-102", "ks-bs-80", "ks-bs-80", "ks-bs-80", "ks-bs-80", "ks-bs-46", "ks-bs-46", "ks-bs-46", "ks-bs-46",
    "ks-bs-36", "ks-bs-102", "ks-bs-31", "ks-bs-134", "ks-bs-34", "ks-bs-35", "ks-bs-133", "ks-bs-133", "ks-bs-50",
    "ks-bs-50", "ks-bs-50", "ks-bs-68", "ks-bs-68",
    ],
  },
  {
    id: "owner-big-daddy-battleship",
    name: "Big Daddy Battleship",
    about: "Ralph, Amos, Mugi and Belmonti push, with Big Red and Voltaraptor Amos to transform into.",
    style: "champions",
    boss: "ks-bs-18",
    sectors: ["ks-bs-116", "ks-bs-115", "ks-bs-127", "ks-bs-109", "ks-bs-118"],
    cards: [
    "ks-bs-1", "ks-bs-1", "ks-bs-3", "ks-bs-3", "ks-bs-2", "ks-bs-2", "ks-bs-8", "ks-bs-8", "ks-bs-23", "ks-bs-23",
    "ks-bs-26", "ks-bs-46", "ks-bs-46", "ks-bs-46", "ks-bs-57", "ks-bs-57", "ks-bs-49", "ks-bs-49", "ks-bs-49",
    "ks-bs-49", "ks-bs-87", "ks-bs-90", "ks-bs-90", "ks-bs-90", "ks-bs-92", "ks-bs-92", "ks-bs-81", "ks-bs-81",
    "ks-bs-102", "ks-bs-102", "ks-bs-88", "ks-bs-88", "ks-bs-79", "ks-bs-142", "ks-bs-104", "ks-bs-104", "ks-bs-107",
    "ks-bs-107", "ks-bs-105", "ks-bs-105",
    ],
  },
  {
    id: "owner-asterex",
    name: "Asterex",
    about: "Eight Bugadons and an Alpha to go off in the Sectors, with Waggz and Belmonti; the Amos starter's Sectors.",
    style: "nomsters",
    boss: "ks-bs-17",
    sectors: ["ks-bs-109", "ks-bs-110", "ks-bs-126", "ks-bs-116", "ks-bs-122"],
    cards: [
    "ks-bs-13", "ks-bs-13", "ks-bs-6", "ks-bs-6", "ks-bs-14", "ks-bs-14", "ks-bs-14", "ks-bs-8", "ks-bs-8",
    "ks-bs-8", "ks-bs-40", "ks-bs-40", "ks-bs-40", "ks-bs-40", "ks-bs-40", "ks-bs-40", "ks-bs-40", "ks-bs-40",
    "ks-bs-38", "ks-bs-38", "ks-bs-37", "ks-bs-37", "ks-bs-147", "ks-bs-42", "ks-bs-46", "ks-bs-46", "ks-bs-46",
    "ks-bs-90", "ks-bs-90", "ks-bs-90", "ks-bs-92", "ks-bs-92", "ks-bs-93", "ks-bs-93", "ks-bs-102", "ks-bs-102",
    "ks-bs-88", "ks-bs-88", "ks-bs-81", "ks-bs-81", "ks-bs-97", "ks-bs-101", "ks-bs-105", "ks-bs-105", "ks-bs-107",
    "ks-bs-107", "ks-bs-104", "ks-bs-104", "ks-bs-106", "ks-bs-140",
    ],
  },
];
