import "@/components/game/table/retro.css";
import { MAIN_THEME } from "@/components/game/table/audio";
import { RegionBackdrop } from "@/components/game/table/RegionBackdrop";
import { CARD_BY_ID } from "@/data/cards";
import { FULL_ART_NUMBERS, fullArt } from "@/data/fullArt";
import { allFaces } from "@/data/faces";
import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/credits")({ component: Credits });

/**
 * S4: who made NomNom Verse. The artists come from the footers printed on the 167 cards ("© SENPAI STUDIO 2024 …");
 * a name printed with an initial ("V. Larson") joins the same artist's full name where a card prints it.
 */
function artists(): { name: string; cards: number }[] {
  const credits = allFaces().map((f) => (f.footer?.credit ?? "").replace(/^©\s*SENPAI STUDIO \d{4}\s*/i, "").trim()).filter(Boolean);
  const names = credits.flatMap((c) => c.split(/\s*&\s*/));
  const full = names.filter((n) => !/^[A-Z]\.\s/.test(n));
  const expand = (n: string) => {
    const m = /^([A-Z])\.\s+(.+)$/.exec(n);
    return (m && full.find((f) => f.startsWith(m[1]!) && f.endsWith(` ${m[2]}`))) || n;
  };
  const count = new Map<string, number>();
  for (const c of credits) for (const n of new Set(c.split(/\s*&\s*/).map(expand))) count.set(n, (count.get(n) ?? 0) + 1);
  return [...count].map(([name, cards]) => ({ name, cards })).sort((a, b) => b.cards - a.cards || a.name.localeCompare(b.name));
}

/** The NomNom team, with their roles as the NomNomicon's news posts give them (read 2026-12-12). */
const TEAM: [string, string][] = [
  ["Victor Larson (@SenpaiSlik)", "Creator, art director and world builder; co-founder of NomNom Verse"],
  ["Tessa Jones (@tyranitessa)", "The official Art Team"],
  ["Donovan Diaz", "The official Art Team: concept work, the Sector illustrations"],
  ["Johnny (@moldypotions)", "R&D specialist and writer"],
  ["Benjamin (@Senpai | Benjamin)", "Team member"],
  ["Donny (@grimbytez)", "Finances and Sector artwork"],
  ["Brian", "Production manager"],
  ["Hunter George (Can1Live)", "The official theme song"],
  ["Bryce Pepenbrook", "Voice actor"],
];
const GUESTS = ["Emily Nancy", "PONCHO", "Isaac Sky Lee", "Sebastian Botello", "Kris Kampmann", "Wafalo", "AJUCHOA", "Levitzo"];

function Credits() {
  const list = artists();
  return (
    <div className="nn-retro flex min-h-dvh flex-col">
      <RegionBackdrop region="jungle" />
      <header className="nn-layer flex items-center gap-3 border-b-[3px] border-[#3a4a86] bg-[#0f1730]/90 px-3 py-2">
        <p className="nn-chrome text-[14px] leading-none">CREDITS</p>
        <nav className="nn-pixel ml-auto flex gap-3 !text-[9px] text-[#f2c47a]">
          <Link to="/play">PLAY</Link>
          <Link to="/decks">DECKS</Link>
        </nav>
      </header>
      <main className="nn-layer mx-auto flex w-full max-w-3xl flex-col gap-3 p-4">
        <section className="nn-panel p-4">
          <p className="nn-pixel nn-neon-acid !text-[12px]">NOMNOM VERSE</p>
          <p className="mt-2 text-lg">
            NomNom Verse is a trading card RPG by <b>Senpai Studio</b>, created by <b>Victor Larson</b> and made by <b>the Senpai Team</b>, with thanks from the rulebook to <b>the NomNom Verse Research Squad</b>. The cards, their art, names and text are © Senpai Studio 2024.
          </p>
          <p className="mt-2">
            Official site:{" "}
            <a className="text-[#8bd448] underline" href="https://worldofnomnom.com" target="_blank" rel="noreferrer">
              worldofnomnom.com
            </a>
            . Community news, rules and decklists:{" "}
            <a className="text-[#8bd448] underline" href="https://thenomnomicon.com" target="_blank" rel="noreferrer">
              The NomNomicon
            </a>
            .
          </p>
          <p className="mt-2 text-sm text-muted">
            This digital table is an unofficial fan project. Publishing it needs Senpai Studio's agreement; until then it is played privately.
          </p>
        </section>
        <section className="nn-panel p-4">
          <p className="nn-plate nn-pixel nn-neon-acid !text-[10px]">THE NOMNOM TEAM</p>
          {/* Owner, 2026-12-12: "credit the artists also and game devs"; "the nomnomicon.com has all the info in the news sections". */}
          <p className="mt-1 text-sm text-muted">As the NomNomicon's news posts name them.</p>
          <ul className="mt-2 flex flex-col gap-0.5 text-base">
            {TEAM.map(([who, role]) => (
              <li key={who} className="flex justify-between gap-3 border-b border-white/5">
                <span>{who}</span>
                <span className="text-right text-muted">{role}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm">
            Guest artists of the Kickstarter: {GUESTS.join(", ")}.
          </p>
        </section>
        <section className="nn-panel p-4">
          <p className="nn-plate nn-pixel nn-neon-acid !text-[10px]">THE NOMNOMICON</p>
          {/* Owner, 2026-12-12: "Credit CutThroat for creating and maintaining the NomNomicon". */}
          <p className="mt-2 text-lg">
            <a className="text-[#8bd448] underline" href="https://thenomnomicon.com" target="_blank" rel="noreferrer">
              The NomNomicon
            </a>
            , created and maintained by <b>CutThroat</b>: the community's home for NomNom news, rules, decklists, lore and the artist gallery, and the source of much of what this table knows.
          </p>
        </section>
        <section className="nn-panel p-4">
          <p className="nn-plate nn-pixel nn-neon-acid !text-[10px]">MAIN THEME</p>
          {/* Owner, 2026-12-12: "Use the real theme for the titlescreen, Credit Can1Live as the artist." */}
          <p className="mt-2 text-lg">
            "{MAIN_THEME.title}", the NomNom official theme song, by <b>{MAIN_THEME.artist}</b> (Hunter George), on the title screen. The songs of the Sectors, and the title screen's follow-up, "Are You Ready?", are made for this table.
          </p>
        </section>
        <section className="nn-panel p-4">
          <p className="nn-plate nn-pixel nn-neon-acid !text-[10px]">CARD ARTISTS</p>
          <p className="mt-1 text-sm text-muted">From the credit printed on each of the 167 cards (a card two artists share counts for both).</p>
          <ul className="mt-2 grid grid-cols-1 gap-x-6 gap-y-0.5 sm:grid-cols-2">
            {list.map((a) => (
              <li key={a.name} className="flex justify-between gap-2 border-b border-white/5 text-base">
                <span>{a.name}</span>
                <span className="tabular-nums text-muted">
                  {a.cards} card{a.cards === 1 ? "" : "s"}
                </span>
              </li>
            ))}
          </ul>
        </section>
        <section className="nn-panel p-4">
          <p className="nn-plate nn-pixel nn-neon-acid !text-[10px]">FULL ART ALLEY</p>
          <p className="mt-1 text-sm text-muted">
            Textless full art of 41 cards, from{" "}
            <a href="https://thenomnomicon.com/artist-gallery/" className="underline hover:text-[#f3973a]">
              the NomNomicon's Full Art Alley
            </a>
            , credited as the gallery credits it. The table shows it in the card slots, beside a card's face and on the title screen.
          </p>
          <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
            {FULL_ART_NUMBERS.slice()
              .sort((x, y) => x - y)
              .map((n) => {
                const c = CARD_BY_ID[`ks-bs-${n}`];
                const fa = c && fullArt(c);
                if (!c || !fa) return null;
                return (
                  <li key={n} className="flex flex-col gap-1">
                    <img src={fa.src} alt={c.label ?? c.name} loading="lazy" className="aspect-[5/7] w-full rounded-[6px] object-cover" />
                    <span className="truncate text-[11px] leading-tight">{c.label ?? c.name}</span>
                    <span className="truncate text-[10px] leading-tight text-muted">{fa.artist}</span>
                  </li>
                );
              })}
          </ul>
        </section>
        <section className="nn-panel p-4 text-sm">
          <p className="nn-plate nn-pixel nn-neon-acid !text-[10px]">LORE</p>
          <p className="mt-1">
            The <Link to="/lore" search={{ e: undefined }} className="underline hover:text-[#f3973a]">lore codex</Link> is the 29 lore posts of{" "}
            <a href="https://thenomnomicon.com/category/lore/" className="underline hover:text-[#f3973a]">
              the NomNomicon
            </a>
            , with their pictures: lore the NomNom team shared on Discord and social media, art by the artists credited there (among them @SenpaiSlik and
            @tyranitessa).
          </p>
        </section>
        <section className="nn-panel p-4 text-sm">
          <p className="nn-plate nn-pixel nn-neon-acid !text-[10px]">THIS TABLE</p>
          <p className="mt-1">Rules engine, table and AI built from the rulebook (v1.1), the card faces and the owner's rulings.</p>
          <p className="mt-1 text-muted">Pixel fonts: Press Start 2P (CodeMan38) and VT323 (Peter Hull), both under the SIL Open Font License.</p>
        </section>
      </main>
    </div>
  );
}
