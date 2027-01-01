import { Sandbox } from "@/components/sandbox/Sandbox";
import "@/components/game/table/retro.css";
import { RegionBackdrop } from "@/components/game/table/RegionBackdrop";
import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/companion")({ component: Page });

/**
 * The table companion and the rules answer on a page of their own (owner, 2026-12-31: they are public; the Sandbox
 * they were built in is a dev tool). The same board to set up by hand, without the dev edition's parts (bug reports,
 * the layout editor, a run exported as a test).
 */
function Page() {
  return (
    <div className="nn-retro min-h-dvh">
      <RegionBackdrop region="city" />
      <header className="nn-layer flex items-center gap-3 border-b-[3px] border-[#3a4a86] bg-[#0f1730]/90 px-3 py-2">
        <h1 className="nn-chrome text-[14px] leading-none">TABLE COMPANION</h1>
        <p className="hidden text-sm text-muted sm:block">Set up a board from a game with the paper cards, ask what to play, and ask what a move would do.</p>
        <nav className="nn-pixel ml-auto flex gap-3 !text-[9px] text-[#f2c47a]">
          <Link to="/play">PLAY</Link>
          <Link to="/decks">DECKS</Link>
        </nav>
      </header>
      <div className="nn-layer">
        <Sandbox />
      </div>
    </div>
  );
}
