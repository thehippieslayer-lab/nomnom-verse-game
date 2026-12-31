// The board's view on the table: fitted whole to the window, the zoom steps (FULL, HALF, LANE), the wheel and touchpad
// scrolling it, FOLLOW keeping the acting body in sight, and the size marks the cards' overlays read. Split out of
// Table.tsx on 2026-12-30 (docs/nomnom/audits/STRUCTURE-2026-12-30.md, step 2), moved as it was: the table asks for a
// step and reads a few values; all the measuring is here.
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { RowLayout } from "@/components/game/rowLayout";
import type { GameState } from "@/engine/types";

export const ZOOM_STEPS: readonly string[] = ["FULL", "HALF", "LANE"];

type Fx = { target?: string; kind: string };

export function useBoardView({ view, fx, HUMAN, coach, geomRef, rowRatioRef }: {
  /** The match as the viewer sees it. */
  view: GameState;
  /** What just happened on the board (damage, a KO, an Attack, a heal), newest last: FOLLOW goes to the newest. */
  fx: readonly Fx[];
  /** The seat at this screen. */
  HUMAN: 0 | 1;
  /** A lesson is running (the view starts on Ralph). */
  coach: unknown;
  /** The board's layout in its own units, and its width over its height. */
  geomRef: RefObject<RowLayout | null>;
  rowRatioRef: RefObject<number>;
}) {
  /** The board's width in its own units. */
  const units = () => geomRef.current?.W ?? 1000;
  const matsRef = useRef<HTMLDivElement>(null);
  const sizerRef = useRef<HTMLDivElement>(null);
  const zoomLabel = useRef<HTMLSpanElement>(null);
  // Zoom in set steps (owner, 2026-12-09: "Instead of free zoom in and out, set the board to load so it's fully in
  // screen, then have set zoom points Full board zoomed out, half board zoom in, then quarter board and then down to
  // lanes. when zoomed in free scroll for moving view around the board"). The wheel and touchpad scroll the view; keys,
  // the buttons, or a pinch (Ctrl + wheel) take one step. No dragging.
  const boardRef = useRef<HTMLDivElement>(null);
  // The side panel's width, dragged at its left edge (playtester, 2026-12-08: "right side menu should be resizable, i
  // still couldn't really read the cards on laptop"), remembered on this device; 0 is the default width.
  // How fast the touchpad and wheel scroll the board (0.5 to 3), from the menu, remembered on this device.
  const [boardSpeed, setBoardSpeedState] = useState(1);
  const speedRef = useRef(1);
  speedRef.current = boardSpeed;
  useEffect(() => {
    try {
      const v = Number(localStorage.getItem("nn-board-speed"));
      if (v >= 0.5 && v <= 3) setBoardSpeedState(v);
    } catch {
      /* none kept */
    }
  }, []);
  const setBoardSpeed = (v: number) => {
    setBoardSpeedState(v);
    try {
      localStorage.setItem("nn-board-speed", String(v));
    } catch {
      /* this visit only */
    }
  };
  // The board loads whole in the window (owner, 2026-12-09: "set the board to load so it's fully in screen").
  useLayoutEffect(() => {
    const el = boardRef.current;
    if (!el) return;
    requestAnimationFrame(() => goStep(0, false));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  /** The scale the board is drawn at now (1: whole in the window), and the zoom step it is on. */
  const committed = useRef(1);
  const step = useRef(0);
  const easing = useRef(0);
  /** Where on the board (in its own, unscaled units) the middle of the view is. */
  const viewCentre = () => {
    const el = boardRef.current!;
    const box = sizerRef.current!;
    const z = committed.current;
    return { x: (el.scrollLeft + el.clientWidth / 2 - box.offsetLeft) / z, y: (el.scrollTop + el.clientHeight / 2 - box.offsetTop) / z };
  };
  /**
   * What a step shows, around the middle of the view: the whole board; the side (mat) nearest it; the half of that mat
   * nearest it; or one Sector with its two Lanes. The Lane step snaps to the nearest Sector, or, when the view sits
   * between the two sides, to the middle Sector of the five on the nearer side (owner, 2026-12-09). Board units.
   */
  const stepView = (n: number, c: { x: number; y: number }): { x: number; y: number; h: number; w: number } => {
    const m = matsRef.current!;
    const W = m.offsetWidth;
    const H = m.offsetHeight;
    if (n <= 0) return { x: W / 2, y: H / 2, h: H, w: W };
    const g = geomRef.current;
    if (g) {
      // Board units to the board's own pixels.
      const k = W / g.W;
      const r = g.rows;
      const lower = c.y / k > r.row + 90 / 2;
      if (n === 1) {
        // HALF: the path nearer the view's middle, with its edge of cards and the Sectors.
        const y0 = lower ? r.row - 14 : 0, y1 = lower ? g.H : r.row + 90 + 14;
        return { x: c.x, y: ((y0 + y1) / 2) * k, h: (y1 - y0) * k, w: W / 2 };
      }
      // LANE: that path and its Sectors, a few Sectors across, for the sprites up close.
      const y0 = lower ? r.row - 6 : r.topStrip - 34, y1 = lower ? r.botStrip + 86 + 34 : r.row + 90 + 6;
      return { x: c.x, y: ((y0 + y1) / 2) * k, h: (y1 - y0) * k, w: W / 4 };
    }
    return { x: W / 2, y: H / 2, h: H, w: W };
  };
  /** Go to step `n` (0-3), easing there in a fifth of a second unless `ease` is false. */
  /** The card the zoom goes to: the cursor's, else the selected one (set each render, below the cursor's state). */
  const focusKeyRef = useRef<string | null>(null);
  const goStep = (n: number, ease = true) => {
    const el = boardRef.current;
    const m = matsRef.current;
    const box = sizerRef.current;
    if (!el || !m || !box || !m.offsetWidth) return;
    n = Math.max(0, Math.min(ZOOM_STEPS.length - 1, n));
    const c0 = viewCentre();
    // Zooming in on the row board goes to the card under the cursor, or the one selected, when there is one: HALF then
    // shows the path that card walks (owner, 2026-12-14: half board for the effects, lane for the sprites up close).
    const fk = n > 0 ? focusKeyRef.current : null;
    const fel = fk ? m.querySelector(`[data-key="${CSS.escape(fk)}"]`) : null;
    const fr = fel?.getBoundingClientRect(), mr = m.getBoundingClientRect();
    const v = stepView(n, fr ? { x: (fr.left + fr.width / 2 - mr.left) / committed.current, y: (fr.top + fr.height / 2 - mr.top) / committed.current } : c0);
    // The whole board fits the window; a closer step fills the window's height with what it shows (the board is taller
    // than wide, so each step shows the full width of its Lanes and scrolls sideways if the window is narrow).
    const z = n === 0 ? Math.min(el.clientWidth / v.w, el.clientHeight / v.h) : el.clientHeight / v.h;
    step.current = n;
    if (zoomLabel.current) zoomLabel.current.textContent = ZOOM_STEPS[n]!;
    cancelAnimationFrame(easing.current);
    const zc = committed.current;
    const finish = () => {
      m.style.transform = `scale(${z})`;
      box.style.width = `${m.offsetWidth * z}px`;
      box.style.height = `${m.offsetHeight * z}px`;
      el.scrollLeft = v.x * z + box.offsetLeft - el.clientWidth / 2;
      el.scrollTop = v.y * z + box.offsetTop - el.clientHeight / 2;
      m.style.willChange = "";
      committed.current = z;
      markZoom(m, z);
    };
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!ease || calm) return finish();
    // While it eases the board is one picture on the graphics card, scaled and slid: nothing is laid out or redrawn
    // until it lands.
    m.style.willChange = "transform";
    const sx = el.scrollLeft - box.offsetLeft + el.clientWidth / 2;
    const sy = el.scrollTop - box.offsetTop + el.clientHeight / 2;
    const t0 = performance.now();
    const frame = (t: number) => {
      const k = Math.min(1, (t - t0) / 200);
      const e = 1 - (1 - k) * (1 - k);
      const zz = zc + (z - zc) * e;
      const cx = c0.x + (v.x - c0.x) * e;
      const cy = c0.y + (v.y - c0.y) * e;
      // Board point (cx, cy) drawn at the middle of the view.
      m.style.transform = `translate(${sx - cx * zz}px, ${sy - cy * zz}px) scale(${zz})`;
      if (k < 1) easing.current = requestAnimationFrame(frame);
      else finish();
    };
    easing.current = requestAnimationFrame(frame);
  };
  // The frame keeps the board's scaled size when the board's own size changes (a resize, a card arriving).
  useLayoutEffect(() => {
    const m = matsRef.current;
    const box = sizerRef.current;
    if (!m || !box) return;
    const fit = () => {
      if (m.style.willChange) return;
      markZoom(m, committed.current);
      m.style.transform = `scale(${committed.current})`;
      box.style.width = `${m.offsetWidth * committed.current}px`;
      box.style.height = `${m.offsetHeight * committed.current}px`;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(m);
    return () => ro.disconnect();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- markZoom reads only refs; set up once
  // The cards' stat overlays (LiveStats in Playmat.tsx) sit on the printed stats once a card is drawn big enough to read
  // them there, and stand out from its edge before that; --nn-z keeps the standing-out badges one size on screen.
  const markZoom = (m: HTMLElement, z: number) => {
    m.style.setProperty("--nn-z", String(z));
    m.classList.toggle("nn-zin", (fitWRef.current * z * 75) / units() >= 150);
    // The whole board in view: plates and pop-out numbers keep only what reads at that size (retro.css .nn-zfull).
    m.classList.toggle("nn-zfull", step.current === 0);
    // Close enough that a Sector's own print reads (its rules about 2.4 of the mat's pixels tall, 11px on screen): the
    // readable overlays step aside (owner, 2026-12-14: overlay the card's text "when it becomes unreadable").
    m.classList.toggle("nn-zread", (fitWRef.current * z) / units() >= 4.5);
  };
  // B7 (owner's plan, 2026-12-07): "follow": while zoomed in, the board keeps what the other side is doing in view,
  // scrolling to the body that just moved, attacked or was hit. Off by default; remembered.
  const [follow, setFollow] = useState(() => {
    try {
      return localStorage.getItem("nn-follow") === "1";
    } catch {
      return false;
    }
  });
  const toggleFollow = () =>
    setFollow((f) => {
      try {
        localStorage.setItem("nn-follow", f ? "0" : "1");
      } catch {
        /* a private window */
      }
      return !f;
    });
  const seenAt = useRef(new Map<string, string>());
  useEffect(() => {
    const where = new Map(view.inst.map((i) => [i.id, `${i.loc}:${i.space ?? ""}:${i.slot ?? ""}`]));
    const before = seenAt.current;
    seenAt.current = where;
    if (!follow || view.active === HUMAN || step.current === 0) return;
    // the body to watch: the newest hit or roll, else one that just moved or arrived
    const hit = [...fx].reverse().find((f) => f.target && (f.kind === "damage" || f.kind === "ko" || f.kind === "attack" || f.kind === "heal"))?.target;
    const moved = [...where].find(([id, w]) => before.has(id) ? before.get(id) !== w : before.size > 0)?.[0];
    const id = hit ?? moved;
    if (!id) return;
    // On the row board the sprite on its path, where the effects play; else its card.
    const el = boardRef.current?.querySelector(`[data-key="inst:${CSS.escape(id)}"][data-kind="marker"]`) ?? boardRef.current?.querySelector(`[data-key="inst:${CSS.escape(id)}"]`);
    if (!el) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ block: "center", inline: "center", behavior: calm ? "auto" : "smooth" });
  }, [view, fx, follow, HUMAN]);
  // A lesson starts looking at Ralph, whom it is about.
  useEffect(() => {
    if (!coach) return;
    const t = setTimeout(() => {
      const el = boardRef.current?.querySelector('[data-key="inst:ralph"]');
      el?.scrollIntoView({ block: "center", inline: "center" });
    }, 400);
    return () => clearTimeout(t);
  }, [coach]);
  // The board's width when it fits whole (zoom 1): as wide as its column, or as tall as it, whichever is less.
  const [fitW, setFitW] = useState(0);
  const fitWRef = useRef(0);
  fitWRef.current = fitW;
  useLayoutEffect(() => {
    const el = boardRef.current;
    if (!el) return;
    const ratio = rowRatioRef.current;
    const measure = () => setFitW(Math.floor(Math.min(el.clientWidth, el.clientHeight * ratio) - 2));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [rowRatioRef]); // a ref: it never changes
  useEffect(() => {
    const el = boardRef.current;
    if (!el) return;
    // The wheel and a touchpad scroll the view (Shift + wheel: sideways); a pinch or Ctrl + wheel takes one zoom step per
    // gesture. Scaled by the Board speed setting. No dragging and no pointer tracking (owner, 2026-12-09).
    let pinch = 0;
    let pinchAt = 0;
    const wheel = (e: WheelEvent) => {
      // Over a list that scrolls (a pop-up), the wheel scrolls it.
      if ((e.target as Element | null)?.closest?.("[data-popover], [role=dialog]")) return;
      e.preventDefault();
      const k = speedRef.current;
      const px = e.deltaMode === 1 ? 30 : e.deltaMode === 2 ? el.clientHeight : 1;
      if (e.ctrlKey) {
        const now = performance.now();
        if (now - pinchAt > 400) pinch = 0;
        pinchAt = now;
        pinch += e.deltaY * px;
        if (Math.abs(pinch) > 40) {
          goStep(step.current + (pinch < 0 ? 1 : -1));
          pinch = 0;
          pinchAt = now + 300;
        }
        return;
      }
      const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
      const dy = e.shiftKey && !e.deltaX ? 0 : e.deltaY;
      el.scrollLeft += dx * px * k * 1.6;
      el.scrollTop += dy * px * k * 1.6;
    };
    // A resize keeps the step, fitted to the new window.
    let last = `${el.clientWidth}x${el.clientHeight}`;
    const ro = new ResizeObserver(() => {
      const now = `${el.clientWidth}x${el.clientHeight}`;
      if (now === last) return;
      last = now;
      goStep(step.current, false);
    });
    ro.observe(el);
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      ro.disconnect();
      el.removeEventListener("wheel", wheel);
      cancelAnimationFrame(easing.current);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return { matsRef, sizerRef, zoomLabel, boardRef, boardSpeed, setBoardSpeed, committed, step, goStep, focusKeyRef, follow, toggleFollow, fitW };
}
