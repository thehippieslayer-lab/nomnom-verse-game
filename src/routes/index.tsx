import "@/components/game/table/retro.css";
import { RegionBackdrop } from "@/components/game/table/RegionBackdrop";
import { STARTER_DECKS, checkDeck, loadDecks, type Deck } from "@/data/deckbook";
import { REGIONS, regionOfSynergy, type RegionId } from "@/data/regions";
import { CARD_BY_ID } from "@/data/cards";
import { FULL_ART_NUMBERS, fullArt } from "@/data/fullArt";
import { loreLines } from "@/components/lore/LoreBook";
import { unlockAudio } from "@/components/game/table/audio";
import { TitleIntro, TitleLogo } from "@/components/title/TitleIntro";
import { introSeen } from "@/components/title/cues";
import { PlaylistPanel, useNowPlaying } from "@/components/game/table/Playlist";
import { ControlsPanel } from "@/components/game/table/Controls";
import { LESSONS, STAGE_NAME, lessonsDone } from "@/components/game/table/tutorial";
import type { RulesStage } from "@/engine/types";
import { createFileRoute } from "@tanstack/react-router";
import { DEV_TOOLS } from "@/edition";
import { useEffect, useMemo, useState } from "react";
import { loadLive, replayLive, type LiveMatch } from "@/data/liveMatch";

export const Route = createFileRoute("/")({ component: Title });

type Level = "easy" | "normal" | "hard";
const LEVELS: { id: Level; label: string; about: string }[] = [
  { id: "easy", label: "EASY", about: "Plays like a new player: reads its cards, one play at a time, no plan." },
  { id: "normal", label: "NORMAL", about: "Weighs every move it could make." },
  { id: "hard", label: "HARD", about: "Looks ahead to your next turn." },
];

/**
 * The title screen: the six lessons (Basics, Items & Level-Up, Nomsters, Win the hunt, then Sectors and Genetics: the
 * owner's three rules stages), a match against the
 * AI (your deck, its deck, how well it plays, how much of the game is on), two players
 * at one screen, online, and the rest of the game's pages. The backdrop tours the six regions. (All 167 card faces,
 * which this page used to list, are browsed at /decks.)
 */
/**
 * Full art from the NomNomicon's Full Art Alley either side of the menu on a wide screen (owner, 2026-12-05: "use them
 * here and there as visual assets"), changing every few seconds, each with its card and artist.
 */
function Showcase() {
  const [k, setK] = useState(0);
  useEffect(() => {
    setK(Math.floor(Math.random() * FULL_ART_NUMBERS.length));
    const t = setInterval(() => setK((x) => x + 1), 7000);
    return () => clearInterval(t);
  }, []);
  const at = (i: number) => {
    const n = FULL_ART_NUMBERS[(((k * 2 + i) % FULL_ART_NUMBERS.length) + FULL_ART_NUMBERS.length) % FULL_ART_NUMBERS.length]!;
    const c = Object.values(CARD_BY_ID).find((x) => x.id === `ks-bs-${n}`);
    return c ? { c, fa: fullArt(c)! } : null;
  };
  return (
    <>
      {[0, 1].map((side) => {
        const a = at(side);
        if (!a) return null;
        return (
          <figure key={side} style={{ position: "fixed", zIndex: 1 }} className={`pointer-events-none top-1/2 hidden w-[clamp(180px,18vw,300px)] -translate-y-1/2 flex-col items-center gap-2 xl:flex ${side ? "right-[4vw] rotate-[3deg]" : "left-[4vw] -rotate-[3deg]"}`}>
            <img key={a.fa.src} src={a.fa.src} alt={a.c.label ?? a.c.name} className="w-full animate-[nn-pop_0.7s_ease-out] rounded-[14px] border-4 border-[#f3973a] shadow-[0_0_40px_rgba(243,151,58,0.45),8px_8px_0_#000]" />
            <figcaption className="nn-pixel text-center !text-[9px] leading-relaxed text-[#f4ead2] [text-shadow:2px_2px_0_#000]">
              {(a.c.label ?? a.c.name).toUpperCase()}
              <br />
              <span className="text-[#f2c47a]">ART BY {a.fa.artist.toUpperCase()}</span>
            </figcaption>
          </figure>
        );
      })}
    </>
  );
}

/** A line of the world's lore under the title, changing now and then, opening its entry (owner, 2026-12-05). */
function LoreWhisper() {
  const lines = useMemo(() => loreLines(), []);
  const [k, setK] = useState(-1);
  useEffect(() => {
    setK(Math.floor(Math.random() * lines.length));
    const t = setInterval(() => setK((x) => (x + 1 + Math.floor(Math.random() * 7)) % lines.length), 9000);
    return () => clearInterval(t);
  }, [lines.length]);
  const l = k >= 0 ? lines[k] : null;
  if (!l) return <p className="h-10" />;
  return (
    <a key={k} href={`/lore?e=${l.slug}`} className="block max-w-xl animate-[nn-pop_0.6s_ease-out] text-center text-[13px] italic leading-snug text-[#f4ead2] [text-shadow:1px_1px_0_#000] hover:text-[#f3973a]">
      “{l.line}” <span className="not-italic text-[#f2c47a]">— {l.title}</span>
    </a>
  );
}

function regionOf(n: number): RegionId {
  const c = CARD_BY_ID[`ks-bs-${n}`];
  return (c && regionOfSynergy(c.synergy)) || "jungle";
}

function Title() {
  // Decks and the level are kept on this device: read once the page is live (the pre-built page has the starters).
  const [decks, setDecks] = useState<Deck[]>(STARTER_DECKS);
  const [mine, setMine] = useState(STARTER_DECKS[0]!.id);
  const [theirs, setTheirs] = useState(STARTER_DECKS[1]!.id);
  const [level, setLevel] = useState<Level>("normal");
  const [rules, setRules] = useState<RulesStage>(3);
  const [done, setDone] = useState<number[]>([]);
  // A match left in progress on this device (data/liveMatch.ts): the title offers to take it up again.
  const [kept, setKept] = useState<LiveMatch | null>(null);
  useEffect(() => {
    const m = loadLive();
    setKept(m && replayLive(m) ? m : null);
  }, []);
  // The backdrop walks through every Sector of the set (owner, 2026-12-05: "use every sector as the vibe").
  const [sector, setSector] = useState(116);
  // The playlist on the title screen (owner, 2026-12-06): the backdrop follows the song while one plays.
  const [music, setMusicOpen] = useState(false);
  const [controls, setControls] = useState(false);
  // The opening, once a visit (owner, 2026-12-12): the real theme and the title picture.
  const [intro, setIntro] = useState(false);
  useEffect(() => setIntro(!introSeen()), []);
  const song = useNowPlaying();
  const shown = song ?? sector;
  useEffect(() => {
    setDecks(loadDecks().filter((d) => checkDeck(d).ok));
    setDone(lessonsDone());
    try {
      const v = localStorage.getItem("nn-level");
      if (v === "easy" || v === "hard") setLevel(v);
    } catch {
      /* Normal */
    }
    const t = setInterval(() => setSector((n) => (n >= 130 ? 108 : n + 1)), 9000);
    // The title screen's own theme (owner, 2026-12-05: "the main menu needs music") is played by the root (MenuMusic in
    // __root.tsx) on every menu page, so it carries on across them; the first touch of the page unlocks the sound.
    const go = () => unlockAudio();
    window.addEventListener("pointerdown", go);
    window.addEventListener("keydown", go);
    return () => {
      clearInterval(t);
      window.removeEventListener("pointerdown", go);
      window.removeEventListener("keydown", go);
    };
  }, []);
  const chooseLevel = (v: Level) => {
    setLevel(v);
    try {
      localStorage.setItem("nn-level", v);
    } catch {
      /* kept for this visit */
    }
  };
  const q = (o: Record<string, string>) => new URLSearchParams(o).toString();
  const select = "nn-select min-w-0 flex-1 px-2 py-1.5 text-sm";
  const item = "nn-btn flex w-full items-center justify-center !py-3 text-center";
  return (
    <div className="nn-retro flex min-h-dvh flex-col overflow-clip">
      {intro && <TitleIntro onDone={() => setIntro(false)} />}
      <RegionBackdrop region={regionOf(shown)} sector={shown} />
      {music && <PlaylistPanel onClose={() => setMusicOpen(false)} title />}
      <button type="button" onClick={() => (unlockAudio(), setMusicOpen(true))} className="nn-btn !px-3 !py-2 !text-[10px]" style={{ position: "fixed", right: 12, top: 12, left: "auto", width: "auto", zIndex: 60 }} title="Choose the music">
        ♪ MUSIC
      </button>
      {controls && <ControlsPanel onClose={() => setControls(false)} />}
      <button type="button" onClick={() => setControls(true)} className="nn-btn !px-3 !py-2 !text-[10px]" style={{ position: "fixed", right: 112, top: 12, left: "auto", width: "auto", zIndex: 60 }} title="Keyboard and controller mappings">
        CONTROLS
      </button>
      <Showcase />
      <main className="nn-layer mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-4 p-4">
        {/* The logo, the owner's own picture (2026-12-12), cut from the title art; it answers the theme's "Are you ready?". */}
        <h1 className="mb-2 mt-2 flex flex-col items-center" aria-label="NomNom Verse">
          <TitleLogo />
        </h1>
        <p className="nn-pixel nn-neon-acid rounded-[3px] bg-[#04060d]/85 px-2 py-1 !text-[9px]">STAGE ▸ {(REGIONS.find((r) => r.id === regionOf(shown))?.name ?? "").toUpperCase()} · {(CARD_BY_ID[`ks-bs-${shown}`]?.name ?? "").toUpperCase()}</p>
        <LoreWhisper />

        <section className="nn-panel nn-hot flex w-full flex-col gap-2 p-4" aria-label="Play against the AI">
          <p className="nn-plate nn-pixel nn-neon-acid !text-[11px]">1 PLAYER</p>
          <label className="flex items-center gap-2 text-sm">
            <span className="w-16 shrink-0">You</span>
            <select value={mine} onChange={(e) => setMine(e.target.value)} className={select} aria-label="Your deck">
              {decks.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm">
            <span className="w-16 shrink-0">The AI</span>
            <select value={theirs} onChange={(e) => setTheirs(e.target.value)} className={select} aria-label="The AI's deck">
              {decks.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
          <div className="flex gap-1" role="radiogroup" aria-label="How well the AI plays">
            {LEVELS.map((l) => (
              <button
                key={l.id}
                type="button"
                role="radio"
                aria-checked={level === l.id}
                title={l.about}
                onClick={() => chooseLevel(l.id)}
                className="nn-seg nn-pixel flex-1 px-1 py-2 !text-[9px]"
              >
                {l.label}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted">{LEVELS.find((l) => l.id === level)!.about}</p>
          <div className="flex gap-1" role="radiogroup" aria-label="How much of the game is on">
            {([1, 2, 3] as RulesStage[]).map((r) => (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={rules === r}
                onClick={() => setRules(r)}
                className="nn-seg nn-seg-sky nn-pixel flex-1 px-1 py-2 !text-[9px]"
              >
                {STAGE_NAME[r].toUpperCase()}
              </button>
            ))}
          </div>
          {kept && (
            <a
              href={`/play?${q({
                ...(kept.kind.deck ? { deck: kept.kind.deck } : {}),
                ...(kept.kind.vs ? { vs: kept.kind.vs } : {}),
                ...(kept.kind.hotseat ? { hotseat: "1" } : {}),
                ...(kept.kind.seat ? { seat: kept.kind.seat } : {}),
                ...(kept.kind.rules ? { rules: String(kept.kind.rules) } : {}),
                resume: "1",
              })}`}
              className={item}
              data-variant="ghost"
            >
              Resume match · {kept.kind.hotseat ? "2 players" : "vs the AI"}, {kept.actions.length} moves in
            </a>
          )}
          <a href={`/play?${q({ deck: mine, vs: theirs, ...(rules < 3 ? { rules: String(rules) } : {}) })}`} className={`${item}`} data-variant="primary">
            PRESS START
          </a>
        </section>

        <section className="nn-panel flex w-full flex-col gap-2 p-4" aria-label="Learn to play">
          <p className="nn-plate nn-pixel nn-neon-acid !text-[11px]">LEARN TO PLAY</p>
          <ol className="flex flex-col gap-1.5">
            {LESSONS.map((l) => {
              const next = l.n === Math.min(LESSONS.length, (done.length ? Math.max(...done) : 0) + 1) && !done.includes(l.n);
              return (
                <li key={l.n}>
                  <a href={`/play?tutorial=${l.n}`} className={`nn-menu-item ${next ? "on" : ""}`} aria-current={next ? "true" : undefined}>
                    <span className={`nn-badge ${done.includes(l.n) ? "nn-badge-done" : ""}`}>{done.includes(l.n) ? "✓" : l.n}</span>
                    <span className="nn-name min-w-0">
                      {l.name.toUpperCase()}
                      <small>{l.about}</small>
                    </span>
                  </a>
                </li>
              );
            })}
          </ol>
        </section>

        <div className="grid w-full grid-cols-3 gap-2">
          <a href={`/play?${q({ hotseat: "1", deck: mine, vs: theirs, ...(rules < 3 ? { rules: String(rules) } : {}) })}`} className={item} data-variant="ghost">
            2 players
          </a>
          <a href="/online" className={item} data-variant="ghost">
            Online
          </a>
          <a href="/decks" className={item} data-variant="ghost">
            Decks and cards
          </a>
        </div>
        <nav className="nn-linkplates flex flex-wrap justify-center gap-2" aria-label="More">
          <a href="/rules">RULES</a>
          {DEV_TOOLS && <a href="/train">TRAIN THE AI</a>}
          <a href="/replay">REPLAYS</a>
          <a href="/lore">LORE</a>
          <a href="/companion">COMPANION</a>
          {DEV_TOOLS && <a href="/sandbox">SANDBOX</a>}
          <a href="/credits">CREDITS</a>
        </nav>
        <p className="self-center rounded-[3px] bg-[#04060d]/85 px-3 py-1 text-center text-[12px] text-muted">An unofficial fan table. NomNom Verse and its cards are Senpai Studio's.</p>
      </main>
    </div>
  );
}
