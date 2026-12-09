/**
 * The chain on screen: what is being responded to at the bottom, each Response stacked above it (the top one
 * resolves first), the triggers waiting, and whose chance it is to respond. When the chain resolves it stays a
 * moment, marked "Resolved", so a person can see what just happened.
 */
import { Button } from "@/components/ui/button";
import { CARD_BY_ID, cardImage } from "@/data/cards";
import type { Chain, Link } from "./chain";

function Face({ id }: { id?: string }) {
  const art = id ? cardImage(CARD_BY_ID[id], "art") || undefined : undefined;
  return art ? <img src={art} alt="" className="aspect-[5/7] w-9 shrink-0 rounded-[4px] object-cover shadow" /> : <span className="aspect-[5/7] w-9 shrink-0 rounded-[4px] bg-raised" />;
}

function Row({ l, names, tag, tone }: { l: Link; names: [string, string]; tag: string; tone: string }) {
  return (
    <li className={`flex items-center gap-2 rounded-[8px] border bg-black/70 p-1.5 ${tone}`}>
      <Face id={l.cardId} />
      <div className="min-w-0">
        <p className="text-[10px] uppercase tracking-wide text-muted">
          {tag} · {names[l.who]}
        </p>
        <p className="text-xs leading-snug">{l.text}</p>
      </div>
    </li>
  );
}

export function ChainView({
  chain,
  resolved,
  names,
  human,
  myChance,
  onPass,
  passLabel,
}: {
  chain: Chain;
  resolved: boolean;
  names: [string, string];
  human: 0 | 1;
  /** The human may respond now. */
  myChance: boolean;
  onPass?: () => void;
  passLabel: string;
}) {
  const top = [...chain.responses].reverse();
  return (
    <div className={`nn-panel w-[min(260px,40vw)] p-3 transition-opacity ${resolved ? "opacity-60" : ""}`} aria-label="The chain">
      <div className="mb-1 flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wide nn-neon-pink">{resolved ? "Resolved" : "The chain"}</p>
        {chain.root && <p className="text-[10px] text-muted">{chain.root.step}</p>}
      </div>
      {top.length > 0 && <p className="mb-1 text-[10px] text-muted">Resolves top first ↓</p>}
      <ol className="flex flex-col gap-1">
        {top.map((l, k) => (
          <Row key={`r${k}`} l={l} names={names} tag={k === 0 ? "Response · resolves first" : "Response"} tone={l.who === human ? "border-sky-300/60" : "border-red-300/60"} />
        ))}
        {chain.root && <Row l={chain.root} names={names} tag="Responded to" tone="border-amber-300/70" />}
      </ol>
      {chain.triggers.length > 0 && (
        <>
          <p className="mb-1 mt-2 text-[10px] uppercase tracking-wide text-muted">Triggers waiting</p>
          <ol className="flex flex-col gap-1">
            {chain.triggers.map((l, k) => (
              <Row key={`t${k}`} l={l} names={names} tag={k === 0 ? "Next" : "Trigger"} tone="border-line" />
            ))}
          </ol>
        </>
      )}
      {!resolved && chain.priority !== null && (
        <div className={`mt-2 rounded-[8px] p-1.5 text-xs ${myChance ? "bg-sky-300/15 text-sky-100" : "bg-black/40 text-muted"}`}>
          {myChance ? (
            <>
              <p className="mb-1">Your chance to respond: tap a glowing card, or pass.</p>
              {onPass && (
                <Button className="w-full" variant="ghost" onClick={onPass}>
                  {passLabel}
                </Button>
              )}
            </>
          ) : (
            <p>{names[chain.priority]} may respond…</p>
          )}
        </div>
      )}
    </div>
  );
}
