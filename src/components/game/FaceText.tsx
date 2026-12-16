import { faceOf, iconId, iconName, type FaceLine } from "@/data/faces";
import { GENE_RULE } from "@/data/geneRules";
import { GENE_RULINGS, TERMS, type TermRuling } from "@/data/terms";
import { createContext, useContext, useState, type ReactNode } from "react";

import { TRIGGERS, shorten } from "./boardText";
import { iconUrl } from "./icons";

/**
 * T7: a rule to show, picked by tapping a term or a gene symbol in the text: "term:<id>" or "gene:<id>". FaceText
 * shows the rule under the text it was tapped in.
 */
const Tap = createContext<((rule: string) => void) | null>(null);

/** The rule terms, longest first, with the pattern that finds each in card text (from the knowledge web). */
const MATCHERS = TERMS.filter((t) => t.match)
  .map((t) => ({ id: t.id, re: new RegExp(t.match!, "g") }))
  .sort((a, b) => b.id.length - a.id.length);
const GENE_WORDS = [...GENE_RULE.values()].map((g) => ({ id: g.id, re: new RegExp(`\\b${g.name.replace(/ /g, "\\s")}\\b`, "g") }));

function Symbol({ token }: { token: string }) {
  const tap = useContext(Tap);
  const id = iconId(token);
  const url = id && iconUrl(id);
  const name = iconName(token);
  const [kind, v] = token.split(":");
  const rule = kind === "gene" && v ? `gene:${v}` : null;
  const img = url ? <img src={url} alt={name} title={name} className="mx-0.5 inline-block h-[1.15em] w-auto align-[-0.2em]" draggable={false} /> : <span className="font-mono text-xs">[{name}]</span>;
  if (!rule || !tap) return img;
  return (
    <button type="button" onClick={() => tap(rule)} title={`${name}: what it does`} className="rounded-full ring-amber-300 hover:ring-2">
      {img}
    </button>
  );
}

/** Plain words: rule terms and gene names become buttons that show their rule. */
function Words({ text }: { text: string }) {
  const tap = useContext(Tap);
  if (!tap) return <>{text}</>;
  const hits: { at: number; end: number; rule: string }[] = [];
  for (const { id, re } of [...GENE_WORDS.map((g) => ({ id: `gene:${g.id}`, re: g.re })), ...MATCHERS.map((m) => ({ id: `term:${m.id}`, re: m.re }))]) {
    re.lastIndex = 0;
    for (const m of text.matchAll(re)) {
      const at = m.index!;
      const end = at + m[0].length;
      if (!hits.some((h) => at < h.end && end > h.at)) hits.push({ at, end, rule: id });
    }
  }
  hits.sort((a, b) => a.at - b.at);
  const out: ReactNode[] = [];
  let at = 0;
  for (const h of hits) {
    if (h.at > at) out.push(text.slice(at, h.at));
    out.push(
      <button key={h.at} type="button" onClick={() => tap(h.rule)} className="underline decoration-dotted decoration-amber-300/80 underline-offset-2 hover:text-amber-200">
        {text.slice(h.at, h.end)}
      </button>,
    );
    at = h.end;
  }
  if (at < text.length) out.push(text.slice(at));
  return <>{out}</>;
}

/** Text with its {symbol} tokens drawn as the printed icons. */
function Inline({ text }: { text: string }) {
  const out: ReactNode[] = [];
  let at = 0;
  for (const m of text.matchAll(/\{([^}]+)\}/g)) {
    if (m.index! > at) out.push(<Words key={`w${at}`} text={text.slice(at, m.index)} />);
    out.push(<Symbol key={m.index} token={m[1]} />);
    at = m.index! + m[0].length;
  }
  if (at < text.length) out.push(<Words key={`w${at}`} text={text.slice(at)} />);
  return <>{out}</>;
}

/** The rule for a tapped term or gene: its text, the rulebook page, and the owner's rulings on it. */
export function RuleCard({ rule, onClose }: { rule: string; onClose: () => void }) {
  const [kind, id] = rule.split(":") as [string, string];
  let name = id;
  let text = "";
  let page: string | null = null;
  let rulings: TermRuling[] = [];
  if (kind === "gene") {
    const g = GENE_RULE.get(id);
    name = g?.name ?? id;
    text = g?.text ?? "";
    rulings = GENE_RULINGS[id] ?? [];
  } else {
    const t = TERMS.find((x) => x.id === id);
    name = t?.name ?? id;
    text = t?.text ?? "";
    page = t?.page ?? null;
    rulings = t?.rulings ?? [];
  }
  return (
    <div className="mt-2 rounded-[6px] border border-amber-300/60 bg-black/50 p-2 text-xs" role="note" aria-label={`Rule: ${name}`}>
      <div className="flex items-start justify-between gap-2">
        <p className="font-semibold text-amber-200">
          {name}
          {page ? <span className="ml-1 font-normal text-muted">(rulebook {page})</span> : null}
        </p>
        <button type="button" onClick={onClose} className="leading-none text-muted" aria-label="Close the rule">
          ×
        </button>
      </div>
      <p className="mt-0.5">{text}</p>
      {rulings.length > 0 && (
        <ul className="mt-1 list-disc pl-4 text-muted">
          {rulings.slice(0, 4).map((r, k) => (
            <li key={k}>
              {r.text}
              {r.date ? ` (owner, ${r.date})` : ""}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Label({ line }: { line: FaceLine }) {
  if (!line.label) return null;
  // Level lines print a green label, triggers a black one; a Sector's synergy label is its icon.
  const tone = line.kind === "level" ? "bg-[#1f8a3b] text-white" : line.kind === "trigger" ? "bg-black text-white" : "";
  return (
    <span className={`mr-1 inline-block rounded px-1 font-mono text-xs leading-5 ${tone}`}>
      <Inline text={line.label} />
    </span>
  );
}

/** A card's rules text as its face prints it: labels, AP pills and symbols, then the flavor line. */
export function FaceText({ cardId, fallback, flavor = true }: { cardId: string; fallback?: string; flavor?: boolean }) {
  const face = faceOf(cardId);
  const [rule, setRule] = useState<string | null>(null);
  if (!face) return fallback ? <p className="mt-2 text-sm">{fallback}</p> : null;
  return (
    <Tap.Provider value={(r) => setRule((cur) => (cur === r ? null : r))}>
    <div className="mt-2 space-y-1.5 text-sm">
      {face.text.map((l, i) => (
        <p key={i}>
          <Label line={l} />
          {l.trigger && <span className="mr-1 inline-block rounded bg-black px-1 font-mono text-xs leading-5 text-white">{l.trigger}</span>}
          {Array.from({ length: l.ap ?? 0 }, (_, k) => (
            <Symbol key={k} token="ap" />
          ))}
          {l.name && (
            <b className="font-medium">
              <Inline text={l.name} />:{" "}
            </b>
          )}
          <Inline text={l.text} />
        </p>
      ))}
      {rule && <RuleCard rule={rule} onClose={() => setRule(null)} />}
      {flavor && face.flavor && <p className="pt-1 text-xs italic text-muted">{face.flavor}</p>}
    </div>
    </Tap.Provider>
  );
}

/**
 * A card's rules lines for the board (owner, 2026-12-14: Sectors readable zoomed out; "Make icons and short hand for
 * things like Rest, Enter, and Local effects"): each line in the board's shorthand (boardText.ts), trigger labels as
 * glyph tags, symbols as icons, no flavor, no tapping; sized by the parent's font size (em).
 */
export function BoardText({ cardId }: { cardId: string }) {
  const face = faceOf(cardId);
  if (!face) return null;
  const tag = (lab: string, k: string) => {
    const t = TRIGGERS[lab];
    return t ? (
      <span key={k} title={t.word} aria-label={t.word} className="mr-[0.25em] inline-block min-w-[1.25em] rounded-[0.2em] bg-black px-[0.15em] text-center leading-[1.05] text-[#ffd23a]">{t.glyph}</span>
    ) : (
      <span key={k} className="mr-[0.25em] inline-block rounded-[0.2em] bg-black px-[0.2em] leading-[1.05] text-white">{lab}</span>
    );
  };
  return (
    <>
      {face.text.map((l, i) => (
        <p key={i} className="m-0">
          {l.label && (l.label.startsWith("{") ? <span className="mr-[0.2em]"><Inline text={l.label.replace(/:$/, "")} /></span> : tag(l.label, "l"))}
          {l.trigger && tag(l.trigger, "t")}
          {l.name && <b className="font-normal text-[#ffe9a8]"><Inline text={shorten(l.name)} />: </b>}
          <Inline text={shorten(l.text)} />
        </p>
      ))}
    </>
  );
}
