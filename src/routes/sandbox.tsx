import { Sandbox } from "@/components/sandbox/Sandbox";
import "@/components/game/table/retro.css";
import { RegionBackdrop } from "@/components/game/table/RegionBackdrop";
import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/sandbox")({ component: Page });

/** A board to set up by hand and test cards on, rather than playing random games. */
function Page() {
  return (
    <div className="nn-retro min-h-dvh">
      <RegionBackdrop region="city" />
      <header className="nn-layer flex items-center gap-3 border-b-[3px] border-[#3a4a86] bg-[#0f1730]/90 px-3 py-2">
        <h1 className="nn-chrome text-[14px] leading-none">CARD SANDBOX</h1>
        <p className="hidden text-sm text-muted sm:block">Set up any board, play it by the rules, and report what is wrong.</p>
        <nav className="nn-pixel ml-auto flex gap-3 !text-[9px] text-[#f2c47a]">
          <Link to="/play">PLAY</Link>
          <Link to="/decks">DECKS</Link>
          <Link to="/debug">ENGINE</Link>
        </nav>
      </header>
      <div className="nn-layer">
        <Sandbox />
      </div>
    </div>
  );
}
