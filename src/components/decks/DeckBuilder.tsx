/**
 * Phase D: the deck builder. D1 a card browser (all 167 faces; search and filters), D2 building and keeping decks,
 * D3 the deck's legality as it is built, D4 share codes. Decks are kept on this device; the starters are always there.
 */
import { Button } from "@/components/ui/button";
import { FaceText } from "@/components/game/FaceText";
import { geneIcon } from "@/components/game/icons";
import { GENE_RULES } from "@/data/geneRules";
import { CARDS, card, cardImage } from "@/data/cards";
import { faceOf } from "@/data/faces";
import { DECK_TYPES, checkDeck, limitGroup, roomFor, deckCode, deleteDeck, loadDecks, newDeckId, readDeckCode, saveDeck, type Deck } from "@/data/deckbook";
import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Popup } from "@/components/ui/Popup";
import { CardFace } from "@/components/ui/CardFace";
import { DeckCoach } from "./DeckCoach";

const TYPES = ["champion", "nomster", "item", "event", "relic", "transformation", "sector", "boss"] as const;
const SYNERGIES = ["City", "Jungle", "Water", "Tundra", "Mountain", "Desert"];
const RARITIES = ["C", "U", "R", "SR", "SDR", "AR", "PR"];
const PLAYABLE = CARDS.filter((c) => !c.virtual);

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={`nn-pixel px-1.5 py-1 !text-[9px] ${on ? "bg-[#8bd448] text-[#06120d]" : "bg-[#17203a] text-[#a9b8a3] ring-1 ring-[#3a4a86]/50"}`}>
      {children}
    </button>
  );
}

export function DeckBuilder() {
  const [decks, setDecks] = useState<Deck[]>([]);
  const [deck, setDeck] = useState<Deck | null>(null);
  const [dirty, setDirty] = useState(false);
  const [q, setQ] = useState("");
  const [types, setTypes] = useState<Set<string>>(new Set());
  const [syn, setSyn] = useState<string | null>(null);
  const [gene, setGene] = useState<string | null>(null);
  const [rarity, setRarity] = useState<string | null>(null);
  const [cost, setCost] = useState<number | null>(null);
  const [look, setLook] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [coaching, setCoaching] = useState(false);

  useEffect(() => {
    const all = loadDecks();
    setDecks(all);
    setDeck(all[0] ?? null);
  }, []);

  const shown = useMemo(() => {
    const words = q.trim().toLowerCase();
    return PLAYABLE.filter((c) => {
      if (types.size && !types.has(c.type)) return false;
      if (syn && c.synergy !== syn) return false;
      if (gene && !c.genetics.includes(gene as never)) return false;
      if (rarity && faceOf(c.id)?.rarity !== rarity) return false;
      if (cost !== null && (cost === 4 ? (c.callingCost ?? 0) < 4 : (c.callingCost ?? 0) !== cost)) return false;
      if (!words) return true;
      const face = faceOf(c.id);
      const hay = `${c.name} ${c.label ?? ""} ${c.classLine} ${face?.text.map((l) => `${l.label ?? ""} ${l.name ?? ""} ${l.text}`).join(" ") ?? ""} ${face?.flavor ?? ""}`.toLowerCase();
      return hay.includes(words);
    });
  }, [q, types, syn, gene, rarity, cost]);

  const check = deck ? checkDeck(deck) : null;
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const id of deck?.cards ?? []) m.set(id, (m.get(id) ?? 0) + 1);
    return m;
  }, [deck]);

  function edit(f: (d: Deck) => Deck) {
    if (!deck) return;
    if (deck.builtIn) {
      setNote("A starter deck cannot be changed: Copy it to make your own.");
      return;
    }
    setDeck(f(deck));
    setDirty(true);
  }

  /** Tap a card in the browser: into the deck, the Sector row or the Boss slot. */
  function add(id: string) {
    const t = card(id).type;
    if (t === "boss") edit((d) => ({ ...d, boss: id }));
    else if (t === "sector") edit((d) => (d.sectors.includes(id) || d.sectors.length >= 5 ? d : { ...d, sectors: [...d.sectors, id] }));
    else if (DECK_TYPES.has(t)) {
      if (deck && !deck.builtIn) {
        const r = roomFor(deck.cards, id);
        if (r.room === 0) {
          setNote(`${card(id).label ?? card(id).name}: its face allows ${r.limit} per deck${deck.cards.some((x) => x !== id && limitGroup(x) === limitGroup(id)) ? " (an alt art counts as the same card)" : ""}, and the deck has ${r.have}.`);
          return;
        }
      }
      edit((d) => ({ ...d, cards: [...d.cards, id] }));
    }
  }
  function removeOne(id: string) {
    edit((d) => {
      const k = d.cards.lastIndexOf(id);
      return k < 0 ? d : { ...d, cards: [...d.cards.slice(0, k), ...d.cards.slice(k + 1)] };
    });
  }

  function save() {
    if (!deck || deck.builtIn) return;
    if (saveDeck(deck)) {
      const all = loadDecks();
      setDecks(all);
      setDirty(false);
      setNote("Saved on this device.");
    } else setNote("This browser would not save (a private window?). Copy the deck's code to keep it.");
  }
  function copyOf(d: Deck) {
    setDeck({ ...d, id: newDeckId(), name: `${d.name} (copy)`, builtIn: undefined });
    setDirty(true);
  }
  function fresh() {
    setDeck({ id: newDeckId(), name: "New deck", cards: [], sectors: [], boss: "" });
    setDirty(true);
  }
  function importCode() {
    const code = window.prompt("Paste a deck code (it starts NN1.)");
    if (!code) return;
    const d = readDeckCode(code);
    if (!d) {
      setNote("That is not a deck code.");
      return;
    }
    setDeck({ ...d, id: newDeckId() });
    setDirty(true);
    setNote("Imported: Save to keep it.");
  }
  async function copyCode() {
    if (!deck) return;
    const code = deckCode(deck);
    try {
      await navigator.clipboard.writeText(code);
      setNote("Deck code copied.");
    } catch {
      window.prompt("The deck's code:", code);
    }
  }
  function remove() {
    if (!deck || deck.builtIn || !window.confirm(`Delete "${deck.name}" from this device?`)) return;
    deleteDeck(deck.id);
    const all = loadDecks();
    setDecks(all);
    setDeck(all[0] ?? null);
    setDirty(false);
  }

  const byType = (deck?.cards ?? []).reduce<Record<string, string[]>>((acc, id) => {
    const t = card(id).type;
    const list = (acc[t] ??= []);
    if (!list.includes(id)) list.push(id);
    return acc;
  }, {});

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 p-2 lg:grid-cols-[220px_minmax(0,1fr)_340px]">
      {/* The decks. */}
      <aside className="nn-panel flex min-h-0 flex-col gap-1.5 overflow-auto p-3">
        <p className="nn-pixel nn-neon-acid !text-[9px]">DECKS</p>
        {decks.map((d) => (
          <button
            key={d.id}
            type="button"
            onClick={() => {
              if (dirty && !window.confirm("Leave this deck without saving?")) return;
              setDeck(d);
              setDirty(false);
            }}
            className={`px-2 py-1 text-left text-sm ${deck?.id === d.id ? "bg-[#8bd448]/20 ring-1 ring-[#8bd448]" : "hover:bg-white/5"}`}
          >
            {d.name}
            <span className="block text-[11px] text-muted">
              {d.builtIn ? "starter · " : ""}
              {d.cards.length} cards · {checkDeck(d).ok ? "legal" : "not legal yet"}
            </span>
          </button>
        ))}
        <div className="mt-auto flex flex-col gap-1">
          <Button onClick={fresh}>New deck</Button>
          <Button variant="ghost" onClick={importCode}>
            Import a code
          </Button>
        </div>
      </aside>

      {/* D1: the card browser. */}
      <section className="nn-panel flex min-h-0 flex-col gap-2 overflow-hidden p-3" aria-label="Card browser">
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search names and text…"
            aria-label="Search cards by name or text"
            className="min-w-40 flex-1 border-2 border-[#3a4a86] bg-[#0f1730] px-2 py-1 text-base text-[#f4ead2]"
          />
          <span className="text-xs text-muted">{shown.length} cards</span>
        </div>
        <div className="flex flex-wrap gap-1">
          {TYPES.map((t) => (
            <Chip key={t} on={types.has(t)} onClick={() => setTypes((s) => (s.has(t) ? new Set([...s].filter((x) => x !== t)) : new Set([...s, t])))}>
              {t}
            </Chip>
          ))}
        </div>
        <div className="flex flex-wrap gap-1">
          {SYNERGIES.map((x) => (
            <Chip key={x} on={syn === x} onClick={() => setSyn(syn === x ? null : x)}>
              {x}
            </Chip>
          ))}
          <span className="mx-1" />
          {[0, 1, 2, 3, 4].map((n) => (
            <Chip key={n} on={cost === n} onClick={() => setCost(cost === n ? null : n)}>
              cost {n === 4 ? "4+" : n}
            </Chip>
          ))}
          <span className="mx-1" />
          {RARITIES.map((x) => (
            <Chip key={x} on={rarity === x} onClick={() => setRarity(rarity === x ? null : x)}>
              {x}
            </Chip>
          ))}
        </div>
        <div className="flex flex-wrap gap-1">
          {GENE_RULES.map((g) => (
            <button key={g.id} type="button" title={`${g.name}: ${g.text}`} onClick={() => setGene(gene === g.id ? null : g.id)} className={`rounded-full p-[2px] ${gene === g.id ? "bg-[#8bd448]" : "bg-white/80"}`}>
              {geneIcon(g.id) ? <img src={geneIcon(g.id)} alt={g.name} className="h-5 w-5" /> : g.name}
            </button>
          ))}
        </div>
        <div className="grid min-h-0 flex-1 grid-cols-[repeat(auto-fill,minmax(110px,1fr))] content-start gap-2 overflow-auto pr-1">
          {shown.map((c) => {
            const n = counts.get(c.id) ?? 0;
            const full = DECK_TYPES.has(c.type) && !!deck && roomFor(deck.cards, c.id).room === 0;
            const inSectors = deck?.sectors.includes(c.id);
            const isBoss = deck?.boss === c.id;
            return (
              <div key={c.id} className="relative">
                <button type="button" onClick={() => add(c.id)} onContextMenu={(e) => (e.preventDefault(), setLook(c.id))} title={`${c.label ?? c.name}: tap to add, right-click to read`} className="block w-full">
                  <img src={cardImage(c, "sm")} alt={c.label ?? c.name} loading="lazy" className={`aspect-[5/7] w-full rounded-[4px] object-cover ${n || inSectors || isBoss ? "ring-2 ring-[#8bd448]" : ""} ${full ? "opacity-60" : ""}`} />
                </button>
                {(n > 0 || inSectors || isBoss) && (
                  <span className="nn-pixel absolute right-1 top-1 bg-[#8bd448] px-1 !text-[9px] text-[#06120d]">{isBoss ? "BOSS" : inSectors ? "SECTOR" : `×${n}/${roomFor([], c.id).limit}`}</span>
                )}
                <button type="button" onClick={() => setLook(c.id)} className="absolute bottom-1 right-1 bg-black/70 px-1 text-[11px] text-[#f2c47a]" aria-label={`Read ${c.name}`}>
                  read
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* D2/D3/D4: the deck. */}
      <aside className="nn-panel flex min-h-0 flex-col gap-2 overflow-hidden p-3" aria-label="The deck">
        {deck ? (
          <>
            <input
              value={deck.name}
              disabled={deck.builtIn}
              onChange={(e) => edit((d) => ({ ...d, name: e.target.value }))}
              aria-label="Deck name"
              className="nn-pixel border-2 border-[#3a4a86] bg-[#0f1730] px-2 py-1 !text-[10px] text-[#8bd448] disabled:opacity-80"
            />
            <div className="flex items-center gap-2 text-sm">
              <span className="nn-pixel !text-[9px] text-muted">BOSS</span>
              {deck.boss ? (
                <button type="button" onClick={() => setLook(deck.boss)} className="text-left underline decoration-dotted">
                  {card(deck.boss).name}
                </button>
              ) : (
                <span className="text-muted">tap a Boss in the browser</span>
              )}
            </div>
            <div>
              <p className="nn-pixel !text-[9px] text-muted">SECTORS {deck.sectors.length}/5</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {deck.sectors.map((id) => (
                  <button key={id} type="button" onClick={() => edit((d) => ({ ...d, sectors: d.sectors.filter((x) => x !== id) }))} className="bg-[#17203a] px-1.5 py-0.5 text-xs ring-1 ring-[#3a4a86]/60" title="Take it out">
                    {card(id).name} ×
                  </button>
                ))}
              </div>
            </div>
            <p className="nn-pixel !text-[9px] text-muted">DECK {deck.cards.length} CARDS (40+)</p>
            <div className="min-h-0 flex-1 overflow-auto text-sm">
              {Object.entries(byType).map(([t, ids]) => (
                <div key={t} className="mb-1">
                  <p className="text-[11px] uppercase text-muted">
                    {t}s · {ids.reduce((n, id) => n + (counts.get(id) ?? 0), 0)}
                  </p>
                  {ids.map((id) => (
                    <div key={id} className="flex items-center gap-1">
                      <button type="button" onClick={() => removeOne(id)} className="w-5 bg-[#17203a] text-center" aria-label={`One fewer ${card(id).name}`}>
                        −
                      </button>
                      <button type="button" onClick={() => add(id)} disabled={!!deck && roomFor(deck.cards, id).room === 0} className="w-5 bg-[#17203a] text-center disabled:opacity-30" aria-label={`One more ${card(id).name}`}>
                        +
                      </button>
                      <span className="tabular-nums">{counts.get(id)}×</span>
                      <button type="button" onClick={() => setLook(id)} className="truncate text-left">
                        {card(id).label ?? card(id).name}
                      </button>
                      <span className="ml-auto text-[11px] text-muted">/{deck ? roomFor(deck.cards, id).limit : card(id).perDeck}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
            {check && (
              <div className={`p-2 text-xs ${check.ok ? "bg-[#8bd448]/15 text-[#c6ff7e]" : "bg-[#ff5a1f]/15 text-[#ffb08a]"}`} aria-label="Deck check">
                <p className="nn-pixel !text-[9px]">{check.ok ? "LEGAL ✓" : "NOT LEGAL YET"}</p>
                {check.problems.map((p) => (
                  <p key={p}>• {p}</p>
                ))}
                {check.readings.map((r) => (
                  <p key={r} className="text-muted">
                    ◦ {r}
                  </p>
                ))}
              </div>
            )}
            {note && <p className="text-xs text-[#f2c47a]">{note}</p>}
            <div className="grid grid-cols-2 gap-1">
              {deck.builtIn ? (
                <Button onClick={() => copyOf(deck)}>Copy to edit</Button>
              ) : (
                <Button onClick={save} disabled={!dirty}>
                  {dirty ? "Save" : "Saved"}
                </Button>
              )}
              <Button variant="ghost" onClick={copyCode}>
                Copy code
              </Button>
              <Button variant="ghost" className="col-span-2" onClick={() => setCoaching(true)} disabled={!deck.cards.length}>
                Coach
              </Button>
              {check?.ok && !dirty ? (
                <>
                  <Link to="/play" search={{ deck: deck.id }} className="nn-btn flex items-center justify-center" data-variant="primary">
                    Vs the AI
                  </Link>
                  <Link to="/play" search={{ deck: deck.id, hotseat: true }} className="nn-btn flex items-center justify-center" data-variant="ghost" title="Two people at one screen">
                    Hot-seat
                  </Link>
                </>
              ) : (
                <p className="col-span-2 text-center text-[11px] text-muted">{dirty ? "Save the deck to play it." : "A legal deck can be played."}</p>
              )}
              {!deck.builtIn && (
                <Button variant="danger" className="col-span-2" onClick={remove}>
                  Delete
                </Button>
              )}
            </div>
          </>
        ) : (
          <p className="text-sm text-muted">Loading decks…</p>
        )}
      </aside>

      {coaching && deck && (
        <Popup label={`Coach: ${deck.name}`} onClose={() => setCoaching(false)} z={40} className="nn-win flex max-h-[85vh] w-[min(46rem,94vw)] flex-col gap-3 overflow-auto">
          <h2 className="nn-name">
            Coach
            <small>{deck.name}</small>
          </h2>
          <DeckCoach deck={deck} onAdd={add} onLook={setLook} canAdd={!deck.builtIn} />
          <Button variant="ghost" onClick={() => setCoaching(false)}>
            Close
          </Button>
        </Popup>
      )}

      {look && (
        <Popup label={`Card: ${card(look).label ?? card(look).name}`} onClose={() => setLook(null)} z={50} className="nn-win flex flex-col gap-4 overflow-auto sm:flex-row sm:items-start">
            <CardFace card={card(look)} width={card(look).type === "sector" ? "min(26rem, 80vw)" : "min(20rem, 80vw)"} />
            <div className="flex min-w-0 flex-col gap-3 sm:w-80">
              <h2 className="nn-name">
                {card(look).label ?? card(look).name}
                <small>
                  {card(look).type} · {card(look).perDeck ? `${card(look).perDeck} per deck` : "1 per deck"}
                </small>
              </h2>
              <div className="nn-well">
                <FaceText cardId={look} fallback={card(look).text} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button onClick={() => (add(look), setLook(null))}>Add</Button>
                <Button variant="ghost" onClick={() => setLook(null)}>
                  Close
                </Button>
              </div>
            </div>
        </Popup>
      )}
    </div>
  );
}
