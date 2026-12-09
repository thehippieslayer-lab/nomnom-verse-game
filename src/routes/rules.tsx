import { Button } from "@/components/ui/button";
import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/rules")({ component: Rules });

function Rules() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-12">
      <p className="text-xs uppercase tracking-wide text-muted">Printed law</p>
      <h1 className="mt-2 text-3xl font-medium">How the table runs</h1>
      <ol className="mt-8 list-decimal space-y-4 pl-5 text-muted">
        <li>40+ card deck, 5 sectors, 1 boss. Draw 8. Soft mulligan. Starter champion or Pathfinder rests in party slot 1.</li>
        <li>Turn: Start effects → Waking (wake resting, draw 1 except turn 1) → Party → Nomster → Last Call (items/events only) → End.</li>
        <li>XP is the party resource, capped at 5. Overflow is thrown away. Resting a champion yields XP equal to its calling cost.</li>
        <li>DP is held on nomsters in play, max 5 in play. Recovered when they leave.</li>
        <li>Pathfinder = yellow pips and the reminder. Not a card type. Call as champion (XP) or nomster (DP).</li>
        <li>AP is the large blue pips on the gold text-box header. Inner blues are activate costs. Champions, bosses, nomsters, transformations have card AP. Items do not.</li>
        <li>KO the enemy boss, or wipe their party, to win.</li>
      </ol>
      <Link to="/play" className="mt-10 inline-block">
        <Button>To the table</Button>
      </Link>
    </main>
  );
}
