/**
 * The layout editor (owner, 2026-12-14: "update the dev sandbox so that I can move, edit, and resize any of the boxes by
 * hand"; answers: the board's pieces and the screen's boxes, and Save exports a file for Claude to fold in). A dev tool:
 * here dragging is fine (the game itself stays keys and controller). Pick a box, drag it to move it, drag its corner to
 * resize it, type its numbers, or nudge it with the arrows (Shift: 10). The board redraws as you go. Export downloads
 * the whole arrangement as one JSON file.
 */
import { RowBoard, rowGeometry } from "@/components/game/RowBoard";
import { layoutBoxes, type Box } from "@/components/game/rowLayout";
import type { GameState } from "@/engine/types";
import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";

/** The screen around the board as the table lays it out at 1600x900 (percent of the window): the editor's start. */
const SCREEN: Record<string, Box> = {
  board: [1, 1, 98, 70],
  licence: [0.5, 72.5, 15.5, 27],
  hand: [16.5, 72.5, 58, 27],
  menu: [75.5, 72.5, 24, 27],
};
const SCREEN_NAMES: Record<string, string> = { board: "The board", licence: "Your licence", hand: "Your hand", menu: "Menus and help" };

/** What a board box's name means, in words. */
function boxName(k: string, near: 0 | 1): string {
  const [a, b, c] = k.split(".");
  if (a === "sector") return `Sector S${Number(c) + 1} (${Number(b) === near ? "yours" : "theirs"})`;
  if (a === "strip") return `${Number(b) === near ? "Your" : "Their"} path`;
  const whose = Number(a) === near ? "Your" : "Their";
  const n = c !== undefined ? Number(c) + 1 : "";
  return { party: `${whose} P${n}`, items: `${whose} Items ${n}`, nomster: `${whose} N${n}`, boss: `${whose} Boss`, entrance: `${whose} Entrance`, info: `${whose} info box` }[b!] ?? k;
}

type Drag = { key: string; mode: "move" | "size"; x: number; y: number; start: Box };

/** One editable surface: boxes over a picture, in its own units (`W` across, `H` down). */
function Surface({ W, H, boxes, changed, sel, onSel, onBox, children, label }: { W: number; H: number; boxes: Record<string, Box>; changed: Set<string>; sel: string | null; onSel: (k: string) => void; onBox: (k: string, b: Box) => void; children?: React.ReactNode; label: (k: string) => string }) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const unit = () => (ref.current ? W / ref.current.clientWidth : 1);
  const down = (e: RPointerEvent, key: string, mode: Drag["mode"]) => {
    e.stopPropagation();
    e.preventDefault();
    (e.target as Element).setPointerCapture(e.pointerId);
    onSel(key);
    drag.current = { key, mode, x: e.clientX, y: e.clientY, start: boxes[key]! };
  };
  const move = (e: RPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const u = unit(), dx = Math.round((e.clientX - d.x) * u * 10) / 10, dy = Math.round((e.clientY - d.y) * u * 10) / 10;
    const [x, y, w, h] = d.start;
    onBox(d.key, d.mode === "move" ? [x + dx, y + dy, w, h] : [x, y, Math.max(4, w + dx), Math.max(4, h + dy)]);
  };
  return (
    <div ref={ref} className="relative w-full select-none" style={{ aspectRatio: `${W} / ${H}` }} onPointerMove={move} onPointerUp={() => (drag.current = null)}>
      {children}
      {/* The big boxes (the paths) underneath, the small ones on top, so every box can be picked. */}
      {Object.entries(boxes).sort((a, b) => b[1][2] * b[1][3] - a[1][2] * a[1][3]).map(([k, [x, y, w, h]]) => (
        <div
          key={k}
          onPointerDown={(e) => down(e, k, "move")}
          title={label(k)}
          className={`absolute cursor-move border ${sel === k ? "z-20 border-2 border-[#ffe14d] bg-[#ffe14d]/15" : changed.has(k) ? "z-10 border-[#8bd448] bg-[#8bd448]/10" : "z-10 border-[#8ec5ff]/60 hover:bg-[#8ec5ff]/10"}`}
          style={{ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%`, width: `${(w / W) * 100}%`, height: `${(h / H) * 100}%` }}
        >
          {sel === k && <span className="pointer-events-none absolute left-0 top-0 -translate-y-full whitespace-nowrap bg-[#ffe14d] px-1 text-[10px] font-semibold text-black">{label(k)}</span>}
          <span onPointerDown={(e) => down(e, k, "size")} className="absolute -bottom-1 -right-1 h-3 w-3 cursor-nwse-resize border border-black bg-[#ffe14d]" title="Drag to resize" />
        </div>
      ))}
    </div>
  );
}

export function LayoutEditor({ state, near = 0 }: { state: GameState; near?: 0 | 1 }) {
  const base = useMemo(() => rowGeometry(state, near), [state, near]);
  const original = useMemo(() => layoutBoxes(base), [base]);
  const [board, setBoard] = useState<Record<string, Box>>({});
  const [screen, setScreen] = useState<Record<string, Box>>({});
  const [sel, setSel] = useState<{ where: "board" | "screen"; key: string } | null>(null);
  const shownBoard = useMemo(() => ({ ...original, ...board }), [original, board]);
  const shownScreen = { ...SCREEN, ...screen };
  const set = (where: "board" | "screen", k: string, b: Box) => (where === "board" ? setBoard((m) => ({ ...m, [k]: b })) : setScreen((m) => ({ ...m, [k]: b })));
  const selBox = sel ? (sel.where === "board" ? shownBoard[sel.key] : shownScreen[sel.key]) : null;

  // Arrows nudge the picked box (Shift: 10 units); not while typing in a field.
  useEffect(() => {
    if (!sel) return;
    const key = (e: KeyboardEvent) => {
      if ((e.target as Element | null)?.closest?.("input, textarea, select")) return;
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!d) return;
      e.preventDefault();
      e.stopPropagation();
      const step = e.shiftKey ? 10 : sel.where === "screen" ? 0.25 : 1;
      const b = (sel.where === "board" ? shownBoard : shownScreen)[sel.key]!;
      set(sel.where, sel.key, [b[0] + d[0]! * step, b[1] + d[1]! * step, b[2], b[3]]);
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  });

  const exportFile = () => {
    const file = {
      kind: "nomnom-layout",
      made: new Date().toISOString(),
      note: "Boxes moved by hand in the sandbox's layout editor: board boxes in board units (rowLayout), screen boxes in percent of the window. Only the changed ones; send this to Claude to fold into the game.",
      board: { W: base.W, H: base.H, changed: board, original: Object.fromEntries(Object.keys(board).map((k) => [k, original[k]])) },
      screen: { changed: screen, original: Object.fromEntries(Object.keys(screen).map((k) => [k, SCREEN[k]])) },
    };
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(file, null, 1)], { type: "application/json" }));
    a.download = `nomnom-layout-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  const changedCount = Object.keys(board).length + Object.keys(screen).length;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        <span className="text-muted">Pick a box, drag it to move it, drag its yellow corner to resize it, or type its numbers; the arrows nudge it (Shift: 10).</span>
        <span className="ml-auto text-muted">{changedCount} changed</span>
        <button type="button" className="rounded border border-line px-2 py-1 hover:border-[#f3973a]" onClick={() => (setBoard({}), setScreen({}), setSel(null))} disabled={!changedCount}>
          Reset all
        </button>
        <button type="button" className="rounded bg-[#f3973a] px-2 py-1 font-semibold text-black disabled:opacity-40" onClick={exportFile} disabled={!changedCount}>
          Export layout file
        </button>
      </div>

      {/* The picked box's numbers; the bar is always there so picking a box moves nothing on the page. */}
      {!(sel && selBox) && <div className="flex min-h-[42px] items-center rounded border border-line p-2 text-[13px] text-muted">No box picked.</div>}
      {sel && selBox && (
        <div className="flex min-h-[42px] flex-wrap items-center gap-2 rounded border border-[#ffe14d]/60 p-2 text-[13px]">
          <b className="text-[#ffe14d]">{sel.where === "board" ? boxName(sel.key, near) : SCREEN_NAMES[sel.key]}</b>
          {(["x", "y", "w", "h"] as const).map((n, i) => (
            <label key={n} className="flex items-center gap-1">
              {n}
              <input
                type="number"
                step={sel.where === "screen" ? 0.25 : 1}
                value={Math.round(selBox[i]! * 100) / 100}
                onChange={(e) => {
                  const b = [...selBox] as [number, number, number, number];
                  b[i] = Number(e.target.value);
                  set(sel.where, sel.key, b);
                }}
                className="w-20 rounded border border-line bg-[#0f1730] px-1"
              />
            </label>
          ))}
          <span className="text-muted">{sel.where === "board" ? "board units" : "% of the window"}</span>
          <button
            type="button"
            className="ml-auto rounded border border-line px-2 py-0.5 hover:border-[#f3973a]"
            onClick={() => (sel.where === "board" ? setBoard(({ [sel.key]: _, ...m }) => m) : setScreen(({ [sel.key]: _, ...m }) => m))}
          >
            Reset this box
          </button>
        </div>
      )}

      <h3 className="nn-pixel !text-[9px] text-[#f2c47a]">THE BOARD ({Math.round(base.W)} x {Math.round(base.H)} units)</h3>
      <Surface W={base.W} H={base.H} boxes={shownBoard} changed={new Set(Object.keys(board))} sel={sel?.where === "board" ? sel.key : null} onSel={(k) => setSel({ where: "board", key: k })} onBox={(k, b) => set("board", k, b)} label={(k) => boxName(k, near)}>
        <div className="pointer-events-none absolute inset-0">
          <RowBoard state={state} near={near} onInspect={() => undefined} boxes={board} />
        </div>
      </Surface>

      <h3 className="nn-pixel !text-[9px] text-[#f2c47a]">THE SCREEN (16:9, percent of the window)</h3>
      <Surface W={100} H={56.25} boxes={Object.fromEntries(Object.entries(shownScreen).map(([k, [x, y, w, h]]) => [k, [x, (y * 56.25) / 100, w, (h * 56.25) / 100] as Box]))} changed={new Set(Object.keys(screen))} sel={sel?.where === "screen" ? sel.key : null} onSel={(k) => setSel({ where: "screen", key: k })} onBox={(k, [x, y, w, h]) => set("screen", k, [x, (y * 100) / 56.25, w, (h * 100) / 56.25])} label={(k) => SCREEN_NAMES[k] ?? k}>
        <div className="absolute inset-0 rounded border border-line bg-[#0b1024]" />
        {Object.entries(shownScreen).map(([k, [x, y, w, h]]) => (
          <div key={`n${k}`} className="pointer-events-none absolute flex items-center justify-center text-[12px] text-[#f4ead2]/80" style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%` }}>
            {SCREEN_NAMES[k]}
          </div>
        ))}
      </Surface>
    </div>
  );
}
