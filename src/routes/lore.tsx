import "@/components/game/table/retro.css";
import { LoreBook } from "@/components/lore/LoreBook";
import { RegionBackdrop } from "@/components/game/table/RegionBackdrop";
import { createFileRoute, Link } from "@tanstack/react-router";

/** The lore codex (owner, 2026-12-05: "for more NomNom vibe"): `/lore?e=<entry>` opens one entry. */
export const Route = createFileRoute("/lore")({
  component: Lore,
  validateSearch: (s: Record<string, unknown>) => ({ e: typeof s.e === "string" ? s.e : undefined }),
});

function Lore() {
  const { e } = Route.useSearch();
  return (
    <div className="nn-retro flex h-dvh flex-col">
      <RegionBackdrop region="jungle" sector={119} />
      <header className="nn-layer flex items-center gap-3 border-b-[3px] border-[#3a4a86] bg-[#0f1730]/90 px-3 py-2">
        <Link to="/" className="nn-chrome text-[14px] leading-none">
          LORE
        </Link>
        <nav className="nn-pixel ml-auto flex gap-3 !text-[9px] text-[#f2c47a]">
          <Link to="/">TITLE</Link>
          <Link to="/play">PLAY</Link>
          <Link to="/credits">CREDITS</Link>
        </nav>
      </header>
      <main className="nn-layer mx-auto flex min-h-0 w-full max-w-6xl flex-1 p-3">
        <LoreBook initial={e} />
      </main>
    </div>
  );
}
