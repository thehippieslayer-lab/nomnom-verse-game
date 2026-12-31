/* eslint-disable react-refresh/only-export-components -- rowGeometry is shared with the table that draws this board */
/**
 * The board in one long row (owner, 2026-12-14: "Let's try flipping the whole board Horizontally"; the layout chosen:
 * all ten Sectors in a row, each side's path running across, each side's cards along its own edge; "the sector cards
 * sit horizontal on this board, translate their pins to the top and bottoms of the cards for the lanes"). Geometry in
 * rowLayout.ts; the pieces (slot cards, sprites, Sector faces, lands) are the column board's own (Playmat.tsx).
 * Everything on it reads upright: nothing is turned round for the far seat.
 */
import { CardBack } from "@/components/game/table/CardBack";
import type { Fx } from "@/components/game/table/useMatch";
import { CARD_BY_ID, card, cardImage } from "@/data/cards";
import { faceOf } from "@/data/faces";
import { laneOf, laneSectors } from "@/engine/board";
import { heartsLeft } from "@/engine/engine";
import { stat } from "@/engine/stats";
import type { GameState, Inst } from "@/engine/types";
import { memo, useMemo } from "react";
import { Marker, Marks, PieceTag, PATHS, SectorFace, SlotCard, bandLook, primaryOf, ring, sectorNo, wellOf, type Pick } from "./Playmat";
import TRANSITIONS from "@/data/transitions.json";
import { ART, JOIN_MID, JOIN_ROWS, LAND_ROWS, landTiles, rowLayout, sectorWidth, spaceBox, withBoxes, type Box, type Filled, type RowLayout, stackSide } from "./rowLayout";

/** The drawn joins between two Sectors' lands (scripts/pixel-draw/joins.py), the originals turned to the sideways
 * paths (owner, 2026-12-14: "I want the old ones we had edited and flipped to fit the new board"), as
 * "<ahead>-<behind>" card numbers. */
const DRAWN = new Set<string>(TRANSITIONS);

/** The board's layout for a match, in its own units (the table fits it to the window and zooms by it). */
export function rowGeometry(state: GameState, near: 0 | 1): RowLayout {
  return rowLayout(near, widthsOf(state), filledOf(state));
}
/** Which card slots hold a card, per side (owner, 2026-12-15: "give the empty slot room to filled cards"). */
function filledOf(state: GameState): Filled {
  const at = (o: 0 | 1, loc: string, n: number) => state.inst.some((i) => i.owner === o && i.loc === loc && (loc === "boss" || i.slot === n));
  const side = (o: 0 | 1) => ({ party: [0, 1, 2].map((n) => at(o, "party", n)), nomster: [0, 1, 2, 3, 4, 5].map((n) => at(o, "nomster", n)), boss: at(o, "boss", 0) });
  return { 0: side(0), 1: side(1) };
}
/** The filled slots as one key, so the board is laid out again only when a slot fills or empties. */
const filledKey = (f: Filled) => JSON.stringify(f);
function widthsOf(state: GameState): Record<0 | 1, number[]> {
  const w = (sid: string) => sectorWidth(faceOf(sid)?.text.map((l) => l.text) ?? []);
  return { 0: state.players[0]!.sectors.map(w), 1: state.players[1]!.sectors.map(w) };
}

/** How the pieces on a space share it: their height as a share of the space's, and whether their numbers show. */
function rowSpace(count: number, w: number, h: number): { size: number; stats: boolean } {
  const per = count <= 1 ? 0.5 : count === 2 ? 0.4 : 0.3;
  return { size: Math.min(per * 100, ((w * 0.9) / Math.max(1, count)) / h * 100 * 1.6), stats: count <= (w < 50 ? 1 : 2) };
}

function RowBoardView({ state, near, onInspect, pick, fx, focus, boxes }: { state: GameState; near: 0 | 1; onInspect: (id: string) => void; pick?: Pick; fx?: Fx[]; focus?: Set<string>; /** Boxes moved by hand in the sandbox's layout editor, by name (rowLayout layoutBoxes). */ boxes?: Record<string, Box> }) {
  const fk = filledKey(filledOf(state));
  const L = useMemo(() => withBoxes(rowLayout(near, widthsOf(state), JSON.parse(fk) as Filled), boxes ?? {}), [near, state.players[0]!.sectors, state.players[1]!.sectors, boxes, fk]); // eslint-disable-line react-hooks/exhaustive-deps
  // A card standing tall has its plate beside it: the plate's width as a share of the card's.
  const plateOf = (o: 0 | 1, key: string, box: Box) => {
    const p = L.bands[o].plates[key];
    return p ? (p[2] / box[2]) * 100 : undefined;
  };
  const at = ([x, y, w, h]: Box) => ({ left: `${(x / L.W) * 100}%`, top: `${(y / L.H) * 100}%`, width: `${(w / L.W) * 100}%`, height: `${(h / L.H) * 100}%` });
  const bodies = state.inst.filter((i) => i.loc === "party" || i.loc === "nomster" || i.loc === "boss");
  // A Boss stands beside the end of the path it guards, not on its last space (the stands, below).
  const on = (lane: 0 | 1, space: number) => bodies.filter((b) => b.loc !== "boss" && laneOf(b) === lane && b.space === space);
  const sectorAt = (owner: 0 | 1, index: number) => L.sectors.find((s) => s.owner === owner && s.index === index)!;
  const slot = (box: Box, body: Inst | undefined, key: string, side?: number) => (
    <div key={key} className="absolute p-[0.3%] [container-type:size]" style={at([box[0], box[1], box[2], box[3]])}>
      {body && <SlotCard inst={body} state={state} upright={false} onInspect={onInspect} pick={pick} fx={fx} focus={focus} plateSide={side} />}
    </div>
  );

  return (
    <div style={{ aspectRatio: `${L.W} / ${L.H}` }} className={`nn-rowboard relative w-full select-none overflow-hidden rounded-[12px] bg-[#0b1024] ${pick?.selected && pick.targets.size ? "nn-picking" : ""}`} aria-label="The board">
      <div aria-hidden className="pointer-events-none absolute inset-[-2%] bg-cover bg-center blur-[3px] brightness-[0.3]" style={{ backgroundImage: "url(/playmat.webp)" }} />
      {/* Each side in its owner's colour, cool for the near seat below and warm for the far one above. */}
      <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: "linear-gradient(rgba(200,50,60,0.16), transparent 40%, transparent 60%, rgba(40,100,200,0.16))" }} />

      {/* The sockets along each edge. */}
      {([0, 1] as const).flatMap((o) => {
        const b = L.bands[o];
        return [
          ...b.party.map((x, k) => ({ x, label: `P${k + 1}` })),
          ...b.items.map((x) => ({ x, label: "ITEMS" })),
          ...b.nomster.map((x, k) => ({ x, label: `N${k + 1}` })),
          { x: b.boss, label: "BOSS" },
          { x: b.entrance, label: "ENTRANCE" },
        ].filter(({ x }) => x[2] > 0).map(({ x, label }, k) => (
          // Whose slot it is, by colour: the near explorer's blue, the far one's red (their cards share an edge now).
          <div key={`sock${o}-${k}`} aria-hidden className={`nn-socket pointer-events-none absolute ${label === "ENTRANCE" ? "nn-socket-flat" : ""} ${o === near ? "nn-socket-near" : "nn-socket-far"}`} style={at(x)}>
            <span className="nn-socket-plate">{label}</span>
          </div>
        ));
      })}

      {/* The two paths: under each Sector its land, turned to run the way its Party walks. */}
      {L.strips.flatMap((st) =>
        L.sectors.map((s) => {
          const sid = state.players[s.owner]!.sectors[s.index]!;
          const n = sectorNo(sid);
          const look = bandLook(sid);
          return (
            <div
              key={`land${st.lane}-${s.owner}-${s.index}`}
              aria-hidden
              className={`nn-land nn-land-h pointer-events-none absolute ${st.dir === -1 ? "nn-land-l" : ""}`}
              style={{
                ...at([s.slot[0] - 3, st.box[1], s.slot[2] + 6, st.box[3]]),
                ["--land" as string]: n >= 108 && n <= 130 ? `url(/backdrops/${n}.png)` : "none",
                ["--path" as string]: PATHS.has(n) ? `url(/board/path/${n}.png)` : "none",
                ["--rail-bg" as string]: look.background,
                ["--accent" as string]: look.accent,
                // The art across the path at the paths' one scale (320 columns in the strip's height, cqh); along it a
                // whole number of repeats of its 180 rows (rowLayout landTiles), so the land ends on the art's last row.
                ["--art-w" as string]: `${((320 * ART) / st.box[3]) * 100}cqh`,
                ["--art-h" as string]: `${100 / landTiles(s.slot[2] + 6)}cqw`,
              }}
            />
          );
        }),
      )}

      {/* The drawn joins (owner, 2026-12-07: "put them on the board"; redrawn for the one-row board, owner 2026-12-23:
          "redraw all the sector joins"): ground meeting ground, seen from above like the paths. A strip is JOIN_ROWS
          rows of the lands' art along the path, JOIN_MID of them over the end of the land ahead; its file stands the
          land ahead at the top, so it is turned a quarter right on the near path (ahead is to the right) and a quarter
          left on the far one. Where a land's art repeats, and between two of the same Sector, the land's own seam lies
          at the land's scale and does not move. */}
      {L.strips.flatMap((st) =>
        L.sectors.flatMap((a, i) => {
          const na = sectorNo(state.players[a.owner]!.sectors[a.index]!);
          const x0 = a.slot[0] - 3, len = a.slot[2] + 6, tiles = landTiles(len);
          const own = len / tiles / LAND_ROWS;
          const list: { id: string; key: string; edge: number; row: number; still: boolean }[] = [];
          for (let j = 1; j < tiles; j++) list.push({ id: `seam${i}-${j}`, key: `${na}-${na}`, edge: x0 + (len * j) / tiles, row: own, still: true });
          const b = L.sectors[i + 1];
          if (b) {
            const nb = sectorNo(state.players[b.owner]!.sectors[b.index]!);
            const edge = (a.slot[0] + a.slot[2] + b.slot[0]) / 2;
            if (na === nb) list.push({ id: `join${i}`, key: `${na}-${na}`, edge, row: own, still: true });
            else list.push({ id: `join${i}`, key: st.dir === 1 ? `${nb}-${na}` : `${na}-${nb}`, edge, row: ART, still: false });
          }
          return list.filter((j) => DRAWN.has(j.key)).map((j) => {
            // The whole 312 columns across the path; along it, JOIN_ROWS rows of `row` board units each.
            const across = 312 * ART, tall = JOIN_ROWS * j.row;
            // Its row JOIN_MID on the boundary: the strip's middle lies that much off it, toward the land behind.
            const cx = j.edge - st.dir * (JOIN_ROWS / 2 - JOIN_MID) * j.row;
            const clip: Box = [cx - tall / 2 - 1, st.box[1], tall + 2, st.box[3]];
            return (
              <div key={`${j.id}-${st.lane}`} aria-hidden className="pointer-events-none absolute overflow-hidden" style={at(clip)}>
                <div
                  className={`nn-join absolute ${j.still ? "nn-join-still" : ""}`}
                  style={{
                    left: `${((clip[2] / 2 - across / 2) / clip[2]) * 100}%`,
                    top: `${((clip[3] / 2 - tall / 2) / clip[3]) * 100}%`,
                    width: `${(across / clip[2]) * 100}%`,
                    height: `${(tall / clip[3]) * 100}%`,
                    rotate: `${st.dir * 90}deg`,
                    ["--join" as string]: `url(/board/trans/${j.key}.png)`,
                  }}
                />
              </div>
            );
          });
        }),
      )}

      {/* The Sectors, on their sides, numbered from each explorer's Entrance. */}
      {L.sectors.map((s) => {
        const sid = state.players[s.owner]!.sectors[s.index]!;
        const c = CARD_BY_ID[sid];
        const key = `sector:${s.owner}:${s.index}`;
        return (
          <div key={key} className="absolute" style={at(s.slot)}>
            <button
              type="button"
              onClick={() => (pick && (pick.sources.has(key) || pick.targets.has(key)) ? pick.onKey(key) : onInspect(sid))}
              title={`${c?.label ?? c?.name ?? ""}${state.stage === 1 ? " (Sector effects are off in Basics)" : ""}`}
              data-key={key}
              className={`absolute inset-0 overflow-hidden rounded-[4px] ${ring(key, pick)}`}
            >
              {c?.virtual === "hidden" ? (
                <span className="absolute inset-[6%] block overflow-hidden rounded-[4px]"><CardBack wide /></span>
              ) : c && <SectorFace cardId={sid} name={c.label ?? c.name} upright={false} basics={state.stage === 1} ends />}
            </button>
            <span aria-hidden className="nn-rail-badge pointer-events-none absolute left-0 top-0 -translate-x-[30%] -translate-y-[30%] scale-75" style={{ ["--accent" as string]: bandLook(sid).accent }}>
              {s.index + 1}
            </span>
            {/* Relics lie under the Sector (rulebook p.11). */}
            <div className="pointer-events-none absolute bottom-[4%] right-[3%] flex gap-[4%]">
              {state.inst
                .filter((r) => r.loc === "relic" && r.sector?.owner === s.owner && r.sector.index === s.index)
                .map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    data-relic={r.id}
                    data-key={`inst:${r.id}`}
                    data-kind="marker"
                    onClick={() => (pick && (pick.sources.has(`inst:${r.id}`) || pick.targets.has(`inst:${r.id}`)) ? pick.onKey(`inst:${r.id}`) : onInspect(r.cardId))}
                    title={`${card(r.cardId).name} (Relic, ${state.players[r.owner]!.name})`}
                    className={`pointer-events-auto relative rounded-[3px] px-[3px] text-[clamp(6px,0.9vw,10px)] font-semibold leading-tight tabular-nums shadow ${r.owner === 0 ? "bg-accent text-accent-fg" : "bg-danger text-fg"} ${ring(`inst:${r.id}`, pick, focus)}`}
                  >
                    R {heartsLeft(state, r)}♥
                    <Marks id={r.id} fx={fx} upright={false} />
                  </button>
                ))}
            </div>
          </div>
        );
      })}

      {/* Each path's spaces, standing over the pins on the card's edge. */}
      {L.strips.flatMap((st) =>
        laneSectors(state, st.lane).flatMap((ls, _i, all) => {
          const lastSpace = Math.max(...all.map((x) => x.first + x.spaces - 1));
          const s = sectorAt(ls.owner, ls.index);
          const sid = state.players[ls.owner]!.sectors[ls.index]!;
          return Array.from({ length: ls.spaces }, (_, k) => {
            const sp = ls.first + k;
            const key = `space:${st.lane}:${sp}`;
            const target = pick?.targets.has(key);
            const here = on(st.lane, sp);
            const box = spaceBox(s.card, st.box, ls.spaces, k, st.dir);
            const lay = rowSpace(here.length, box[2], box[3]);
            // Several on one space: their tags in one stack beside it, inside the path (rowLayout stackSide).
            const stackAt = here.length > 1 ? `nn-tagstack-${stackSide(sp, lastSpace, st.dir, (x) => on(st.lane, x).length > 0)}` : "";
            const well = wellOf(sid, st.lane === ls.owner);
            return (
              <div
                key={key}
                data-space={`${st.lane}:${sp}`}
                data-key={key}
                onClick={target ? () => pick!.onKey(key) : undefined}
                style={{ ...at(box), containerType: "size", ["--glow" as string]: primaryOf(sid) }}
                className={`nn-space absolute flex min-h-0 flex-wrap content-center items-center justify-center gap-[1px] hover:z-30 ${target ? "nn-space-on nn-tgt-space pointer-events-auto cursor-pointer" : "pointer-events-none"}`}
              >
                {well && <span aria-hidden className="nn-pit" style={{ backgroundImage: well, ["--well" as string]: well }} />}
                {here.map((b) => (
                  <Marker
                    key={b.id}
                    inst={b}
                    state={state}
                    upright={false}
                    pick={pick}
                    fx={fx}
                    focus={focus}
                    size={lay.size}
                    stats={lay.stats}
                    stacked={here.length > 1}
                    // A space at the whole-board zoom is narrower than a tag: beside an occupied space the tag takes
                    // its short form and every other space's steps down a row, so neighbours' tags do not cover each other.
                    tag={on(st.lane, sp - 1).length || on(st.lane, sp + 1).length ? { short: true, row: sp & 1 } : undefined}
                  />
                ))}
                {/* Several on one space: their tags in one stack beside it (stackAt, above), off the sprites, the Sectors and the card slots. */}
                {here.length > 1 && (
                  <span className={`nn-tagstack ${stackAt}`}>
                    {here.map((b) => <PieceTag key={b.id} inst={b} state={state} short />)}
                  </span>
                )}
              </div>
            );
          });
        }),
      )}

      {/* Each Boss on its stand: above the far path's end for the near explorer's, below the near path's end for the
          other's (owner, 2026-12-23), leaning toward the path it guards. */}
      {([0, 1] as const).map((o) => {
        const boss = bodies.find((b) => b.loc === "boss" && b.owner === o);
        if (!boss) return null;
        const box = L.bands[o].stand;
        // Half the stand's height on a full-width stand; a crowded row narrows the stand and the sprite with it.
        const lay = { size: Math.min(50, (box[2] / box[3]) * 56), stats: true };
        const above = box[1] < L.rows.row;
        return (
          <div key={`stand${o}`} data-stand={o} className={`nn-stand pointer-events-none absolute flex justify-center ${above ? "items-end pb-[1.6%]" : "items-start pt-[0.5%]"}`} style={{ ...at(box), containerType: "size" }}>
            {/* Its tag in the short form: the stand is at the board's edge, where a long name would be cut. */}
            <Marker inst={boss} state={state} upright={false} pick={pick} fx={fx} focus={focus} size={lay.size} stats={lay.stats} stacked={false} tag={{ short: true, row: 0 }} />
          </div>
        );
      })}

      {/* Each explorer's Entrance, at their own end of their path. */}
      {([0, 1] as const).map((o) => {
        const key = `space:${o}:-1`;
        const target = pick?.targets.has(key);
        return (
          <div
            key={key}
            className={`absolute flex flex-wrap items-center justify-center gap-[2%] rounded-[3px] ${target ? "nn-space-on nn-tgt cursor-pointer" : ""}`}
            style={{ ...at(L.bands[o].entrance), containerType: "size" }}
            data-space={`${o}:-1`}
            data-key={key}
            onClick={target ? () => pick!.onKey(key) : undefined}
          >
            {on(o, -1).map((b) => (
              <Marker key={b.id} inst={b} state={state} upright={false} pick={pick} fx={fx} focus={focus} size={40} />
            ))}
          </div>
        );
      })}

      {/* The opponent's info box beside their Boss (owner, 2026-12-14: "Move the opponents boss health bar so it's closer
          to their boss on the board with an info box like the players"); the near explorer's licence is under the board. */}
      <FoeInfo state={state} who={(near ^ 1) as 0 | 1} at={at(L.bands[(near ^ 1) as 0 | 1].info)} />

      {/* Each explorer's cards: the Party with their Items, the Nomsters and the Boss (Deck and Discard counts are in each
          explorer's panel and the top bar, not on the board). */}
      {([0, 1] as const).map((o) => {
        const b = L.bands[o];
        const mine = bodies.filter((i) => i.owner === o);
        return (
          <div key={`band${o}`}>
            {b.party.map((box, n) => {
              const body = mine.find((i) => i.loc === "party" && i.slot === n);
              return (
                <div key={`p${n}`}>
                  <div className="absolute p-[0.3%] [container-type:size]" style={at(box)}>
                    {body ? (
                      <SlotCard inst={body} state={state} upright={false} onInspect={onInspect} pick={pick} fx={fx} focus={focus} plateSide={plateOf(o, `party.${n}`, box)} />
                    ) : (
                      o === state.active && pick?.targets.has(`slot:party:${n}`) && (
                        <button type="button" data-key={`slot:party:${n}`} onClick={() => pick.onKey(`slot:party:${n}`)} title="Call here" aria-label="Call here" className="nn-tgt nn-call h-full w-full rounded-[6px] text-[clamp(7px,1.1vw,12px)] font-semibold">
                          {/* An empty slot is a thin outline on a packed edge: a plus where the words do not fit. */}
                          {box[2] < 50 ? "+" : "Call here"}
                        </button>
                      )
                    )}
                  </div>
                  <div className="absolute flex flex-col items-center justify-start gap-[3%] p-[2%]" style={at(b.items[n]!)}>
                    {(body?.gear ?? []).map((g) => {
                      const c = CARD_BY_ID[g.cardId];
                      if (!c) return null;
                      return (
                        <button key={g.id} type="button" onClick={() => onInspect(g.cardId)} title={`${c.label ?? c.name} (${g.role})`} className={`relative w-full overflow-hidden rounded-[4px] border ${g.role === "packed" ? "border-dashed border-muted opacity-60" : g.role === "hex" ? "border-danger" : "border-line"}`}>
                          <img src={cardImage(c, "art")} alt={c.label ?? c.name} draggable={false} className="block aspect-[5/3] w-full object-cover" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
            {b.nomster.map((box, n) => slot(box, mine.find((i) => i.loc === "nomster" && i.slot === n), `n${o}-${n}`, plateOf(o, `nomster.${n}`, box)))}
            {slot(b.boss, mine.find((i) => i.loc === "boss"), `b${o}`, plateOf(o, "boss", b.boss))}
          </div>
        );
      })}
    </div>
  );
}

/** The board, redrawn only when its state, selection, effects or focus change. */
export const RowBoard = memo(RowBoardView);

/**
 * The opponent's licence on the board, beside their Boss: who they are and whether it is their turn, their XP as the
 * lit meter, free DP, hand, deck and Discard, and their Boss's hearts as the arcade life bar, one block a heart. Sized by
 * its own box (cqw), so it reads with the board at every zoom.
 */
function FoeInfo({ state, who, at }: { state: GameState; who: 0 | 1; at: Record<string, string> }) {
  const p = state.players[who]!;
  const boss = state.inst.find((i) => i.loc === "boss" && i.owner === who);
  const bc = boss ? card(boss.cardId) : null;
  const left = boss ? heartsLeft(state, boss) : 0;
  const max = boss ? Math.max(1, stat(state, boss, "hearts")) : 1;
  const n = Math.min(max, 24), lit = Math.round((left / max) * n);
  const active = state.active === who && state.winner === null;
  return (
    <div className={`nn-foeinfo nn-panel pointer-events-none absolute flex flex-col justify-center gap-[3px] px-2 py-1 ${active ? "nn-hot" : ""}`} style={{ ...at, containerType: "inline-size" }} aria-label={`${p.name}'s counts (your opponent)`}>
      <p className="nn-pixel m-0 !text-[length:max(9px,3.6cqw)] tracking-[0.12em] text-[#ff5d8f]">FOE LICENCE</p>
      <p className="nn-plate nn-pixel m-0 truncate !text-[length:max(10px,4.2cqw)] text-[#ffb3c8]">{active ? "▶ " : ""}{p.name.toUpperCase()}</p>
      <p className="m-0 flex items-center gap-[3cqw] text-[length:max(12px,6cqw)] tabular-nums">
        <span className="nn-meter" title={`XP ${p.xp} of 5`}>
          {Array.from({ length: 5 }, (_, k) => <i key={k} className={k < p.xp ? "on" : ""} />)}
        </span>
        <span className="text-[#8bd448]">{p.xp} XP</span>
        <span className="text-[#ff5a1f]" title="Free DP">{p.dpFree} DP</span>
      </p>
      <p className="m-0 truncate text-[length:max(11px,5cqw)] tabular-nums text-muted">Hand {p.hand.length} · Deck {p.deck.length} · Discard {p.discard.length}</p>
      {bc && bc.virtual !== "hidden" && (
        <div className="flex flex-col gap-[1.5cqw]" title={`${bc.name}: ${left} of ${max} hearts`}>
          <p className="nn-pixel m-0 truncate !text-[length:max(9px,3.6cqw)] text-[#ffb27a]">⚠ BOSS ▸ {bc.name.toUpperCase()} {left}♥</p>
          <div className="nn-hazard flex w-full p-[1.2cqw]">
            <div className="flex w-full gap-[0.8cqw] bg-[#06120d] p-[0.8cqw]">
              {Array.from({ length: n }, (_, k) => (
                <span key={k} className={`h-[4cqw] flex-1 ${k < lit ? (lit <= n / 4 ? "bg-[#ff3b3b]" : lit <= n / 2 ? "bg-[#ff9a3c]" : "bg-[#8bd448]") : "bg-[#2a3346]"}`} />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
