import { DeckBuilder } from "@/components/decks/DeckBuilder";
import "@/components/game/table/retro.css";
import { RegionBackdrop } from "@/components/game/table/RegionBackdrop";
import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/decks")({ component: Page });

/** Phase D: browse the cards and build decks (kept on this device). */
function Page() {
  return (
    <div className="nn-retro flex h-dvh flex-col overflow-clip">
      <RegionBackdrop region="city" />
      <header className="nn-layer flex items-center gap-3 border-b-[3px] border-[#f3973a] bg-[#0f1730]/90 px-3 py-2">
        <p className="nn-chrome text-[14px] leading-none">DECKS</p>
        <p className="hidden text-sm text-muted sm:block">Tap a card to add it. A Sector goes to the Sectors, a Boss becomes the Boss.</p>
        <nav className="nn-pixel ml-auto flex gap-3 !text-[8px] text-[#f2c47a]">
          <Link to="/play">PLAY</Link>
          <Link to="/rules">RULES</Link>
        </nav>
      </header>
      <div className="nn-layer flex min-h-0 flex-1 flex-col">
        <DeckBuilder />
      </div>
    </div>
  );
}
