/**
 * The lore codex (owner, 2026-12-05: "for more NomNom vibe: read all the lore and pull images from
 * thenomnomicon.com/category/lore/"): the 29 lore posts of the NomNomicon, each with its text, its pictures and the cards
 * it is about, grouped as the world is (hunters and heroes, Nomsters and Kaiju, the races, the world). Made by
 * scripts/lore.py into src/data/lore.json and public/lore/. Shown at /lore, and over the table from a card's side panel.
 */
/* eslint-disable react-refresh/only-export-components -- loreFor, heroOf, and loreLines are also used on the title screen and card views */
import { CARD_BY_ID, cardImage } from "@/data/cards";
import { fullArt } from "@/data/fullArt";
import LORE_JSON from "@/data/lore.json";
import { useEffect, useMemo, useState } from "react";
import { Popup } from "@/components/ui/Popup";

export type LoreEntry = {
  slug: string;
  title: string;
  date: string;
  url: string;
  kind: string;
  cards: number[];
  text: { h: boolean; t: string }[];
  images: { src: string; from: string }[];
};

export const LORE = LORE_JSON as LoreEntry[];
const KINDS = ["Hunters & Heroes", "Nomsters & Kaiju", "Races", "The World"];
const cardOf = (n: number) => CARD_BY_ID[`ks-bs-${n}`];

/** The lore entries about a card (by its number). */
export function loreFor(cardId: string | undefined): LoreEntry[] {
  const n = Number(/ks-bs-(\d+)/.exec(cardId ?? "")?.[1] ?? 0);
  return n ? LORE.filter((e) => e.cards.includes(n)) : [];
}

/** The entry's main picture: its own first picture, else the full art or face of its first card. */
export function heroOf(e: LoreEntry): string | null {
  if (e.images[0]) return e.images[0].src;
  for (const n of e.cards) {
    const c = cardOf(n);
    if (c) return fullArt(c)?.src ?? cardImage(c, "md");
  }
  return null;
}

/** Short lines of lore, for the title screen. */
export function loreLines(): { line: string; slug: string; title: string }[] {
  const out: { line: string; slug: string; title: string }[] = [];
  for (const e of LORE) {
    for (const p of e.text) {
      if (p.h) continue;
      for (const s of p.t.replace(/[“”"]/g, "").split(/(?<=[.!?])\s+/)) {
        const t = s.trim();
        if (t.length >= 40 && t.length <= 150 && !/Discord|Kickstarter|Patreon|Art by|Artwork|@|http|Press Start/i.test(t)) out.push({ line: t, slug: e.slug, title: e.title });
      }
    }
  }
  return out;
}

export function LoreBook({ initial, onClose }: { initial?: string; onClose?: () => void }) {
  const [slug, setSlug] = useState(initial && LORE.some((e) => e.slug === initial) ? initial : LORE[0]!.slug);
  const [zoom, setZoom] = useState<string | null>(null);
  const e = LORE.find((x) => x.slug === slug)!;
  const groups = useMemo(() => KINDS.map((k) => ({ k, list: LORE.filter((x) => x.kind === k) })), []);
  useEffect(() => {
    if (!onClose) return;
    const key = (ev: KeyboardEvent) => ev.key === "Escape" && (zoom ? setZoom(null) : onClose());
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose, zoom]);
  const hero = heroOf(e);
  return (
    <div className="flex h-full min-h-0 w-full flex-col gap-3 lg:flex-row">
      {/* The entries, by part of the world. */}
      <nav className="nn-panel flex max-h-[30dvh] min-h-0 shrink-0 flex-col gap-2 overflow-y-auto p-3 lg:max-h-none lg:w-72" aria-label="Lore entries">
        <p className="nn-plate nn-pixel nn-neon-acid !text-[10px]">THE NOMNOMICON</p>
        {groups.map(({ k, list }) => (
          <div key={k}>
            <p className="nn-pixel mb-1 !text-[9px] text-[#f2c47a]">{k.toUpperCase()}</p>
            <ul className="flex flex-col gap-0.5">
              {list.map((x) => {
                const h = heroOf(x);
                return (
                  <li key={x.slug}>
                    <button type="button" onClick={() => setSlug(x.slug)} className={`flex w-full items-center gap-2 px-1 py-0.5 text-left text-[13px] ${x.slug === slug ? "bg-[#8bd448] text-[#06120d]" : "hover:text-[#f3973a]"}`}>
                      {h && <img src={h} alt="" loading="lazy" className="h-7 w-7 shrink-0 rounded-[3px] object-cover" />}
                      <span className="truncate">{x.title}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      {/* The entry. */}
      <article className="nn-panel min-h-0 flex-1 overflow-y-auto p-4">
        <div className="flex flex-col gap-4 md:flex-row">
          {hero && (
            <button type="button" onClick={() => setZoom(hero)} className="shrink-0 self-start" title="See it large">
              <img src={hero} alt={e.title} className="w-full max-w-[320px] rounded-[10px] border-4 border-[#f3973a] shadow-[6px_6px_0_#000] md:w-[280px]" />
            </button>
          )}
          <div className="min-w-0 flex-1">
            <p className="nn-pixel !text-[9px] text-[#f2c47a]">{e.kind.toUpperCase()}</p>
            <h2 className="nn-pixel mt-1 !text-[16px] leading-snug text-[#f4ead2]">{e.title.toUpperCase()}</h2>
            <div className="mt-3 flex flex-col gap-2 text-[15px] leading-relaxed">
              {e.text.map((p, k) =>
                p.h ? (
                  <h3 key={k} className="nn-pixel mt-2 !text-[10px] text-[#8bd448]">
                    {p.t.replace(/[–-]/g, "").trim().toUpperCase()}
                  </h3>
                ) : (
                  <p key={k} className="whitespace-pre-line">
                    {p.t}
                  </p>
                ),
              )}
              {!e.text.length && <p className="text-muted">This entry is told in its pictures: open them to read.</p>}
            </div>
          </div>
        </div>
        {e.images.length > 1 && (
          <ul className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
            {e.images.slice(1).map((im) => (
              <li key={im.src}>
                <button type="button" onClick={() => setZoom(im.src)} className="block w-full" title="See it large">
                  <img src={im.src} alt="" loading="lazy" className="aspect-square w-full rounded-[6px] object-cover" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {e.cards.length > 0 && (
          <div className="mt-4">
            <p className="nn-pixel !text-[9px] text-[#f2c47a]">ITS CARDS</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {e.cards.map((n) => {
                const c = cardOf(n);
                if (!c) return null;
                return (
                  <li key={n}>
                    <button type="button" onClick={() => setZoom(cardImage(c, "md"))} title={c.label ?? c.name}>
                      <img src={cardImage(c, "sm")} alt={c.label ?? c.name} loading="lazy" className="h-28 w-auto rounded-[6px]" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        <p className="mt-4 text-[12px] text-muted">
          From{" "}
          <a href={e.url} target="_blank" rel="noreferrer" className="underline hover:text-[#f3973a]">
            the NomNomicon
          </a>{" "}
          ({e.date}), lore shared by the NomNom team. NomNom Verse and its world are Senpai Studio's.
        </p>
      </article>
      {zoom && (
        <Popup label="Card, up close" onClose={() => setZoom(null)} z={80} dim="bg-black/85">
          <img src={zoom} alt="" className="max-h-[92dvh] max-w-full rounded-[10px]" />
        </Popup>
      )}
    </div>
  );
}
