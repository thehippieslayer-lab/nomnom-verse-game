/**
 * T5: cards and markers glide instead of jumping. After each action the board redraws; this remembers where every
 * card and marker (`data-key` with a `data-kind`) sat before, then slides each one that moved from its old place to
 * its new one, and pops in each one that is new (a Call, a Nomster dropped, a card that came into play). The "FLIP"
 * technique: First, Last, Invert, Play. It runs for the AI's actions as for the person's.
 */
import { useLayoutEffect, useRef } from "react";

const SLIDE_MS = 380;

export function useFlip(container: React.RefObject<HTMLElement | null>, dep: unknown, enabled: boolean) {
  const last = useRef(new Map<string, { left: number; top: number }>());
  /** The board's own width when the places were last measured. */
  const lastWidth = useRef(0);
  useLayoutEffect(() => {
    const root = container.current;
    if (!root) return;
    const els = [...root.querySelectorAll<HTMLElement>("[data-key][data-kind]")];
    const now = new Map<string, { left: number; top: number }>();
    // Places are measured from the board itself, in its own units: scrolling or zooming the view moves nothing, so
    // nothing slides (owner, 2026-12-05: "the play area jumps around when actions happen").
    const box = root.getBoundingClientRect();
    // The board's scale on screen (a zoom scales the laid-out board; Table.tsx applyZoom).
    const zoom = root.offsetWidth ? box.width / root.offsetWidth || 1 : 1;
    // Inside the far mat (turned 180°), or on a card turned to face its owner, a slide runs the other way (an odd number
    // of half-turns, the card's own included: its own turn applies before the slide).
    const turns = (el: HTMLElement) => {
      let n = 0;
      for (let e: HTMLElement | null = el; e && e !== root; e = e.parentElement) if (e.classList.contains("rotate-180")) n++;
      return n % 2 ? -1 : 1;
    };
    // Places kept from a board of another size (the first fit to the window, a window resize) say nothing about where
    // a card was: sliding from them threw every card across the board on the next action (found 2026-12-31 while
    // placing a mark on a card that had not moved). Such a round only measures.
    const seenBefore = last.current.size > 0 && lastWidth.current === root.offsetWidth;
    lastWidth.current = root.offsetWidth;
    // Every write first, then every read: a write between two reads makes the browser lay out the whole board again
    // for each card (owner, 2026-12-07: "the game stutters if there are other tasks happening on my computer"; this
    // was about a hundred layouts an action, now one).
    for (const el of els) {
      if (el.style.transition) el.style.transition = "";
      if (el.style.transform) el.style.transform = "";
    }
    const places = els.map((el) => el.getBoundingClientRect());
    for (let k = 0; k < els.length; k++) {
      const el = els[k]!;
      const id = `${el.getAttribute("data-kind")}|${el.getAttribute("data-key")}`;
      // Where it sits now, before any slide is applied.
      const v = places[k]!;
      const r = { left: (v.left - box.left) / zoom, top: (v.top - box.top) / zoom };
      now.set(id, r);
      if (!enabled || !seenBefore) continue;
      const was = last.current.get(id);
      if (!was) {
        el.animate(
          [
            { transform: "scale(0.4)", opacity: 0 },
            { transform: "scale(1.12)", opacity: 1, offset: 0.7 },
            { transform: "scale(1)", opacity: 1 },
          ],
          { duration: 420, easing: "ease-out" },
        );
        continue;
      }
      const sign = turns(el);
      const dx = (was.left - r.left) * sign;
      const dy = (was.top - r.top) * sign;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "translate(0, 0)" }], { duration: SLIDE_MS, easing: "cubic-bezier(.2,.8,.2,1)" });
    }
    last.current = now;
  }, [dep, enabled, container]);
}
