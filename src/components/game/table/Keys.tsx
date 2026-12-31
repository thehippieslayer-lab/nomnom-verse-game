// Key caps and the key hints line (owner, 2026-12-22: "work on the ui and controls so they are easy to see and use"):
// each control wears the key that presses it, and one line says the keys that matter for what you are doing now.
import { memo } from "react";
import { hintsFor, type Bindings, type Device, type HintMode } from "./input";

/** A key as a small cap beside a label. Nothing when the command has no key. */
export function Key({ k, light = false, pad = false }: { k: string; light?: boolean; pad?: boolean }) {
  if (!k) return null;
  return (
    // `light`: the cap sits on a light or lit plate (the menu's chosen entry), so its own plate is light too.
    // `pad`: a controller's button, drawn round.
    <kbd className={`nn-key ${light ? "nn-key-light" : ""} ${pad ? "nn-key-pad" : ""}`} aria-hidden>
      {k}
    </kbd>
  );
}

/** The keys that matter now, in one line. Drawn again only when the mode, the bindings or the device change (the redraw budget). */
export const KeyHints = memo(function KeyHints({ mode, binds, device = "keys" }: { mode: HintMode; binds: Bindings; device?: Device }) {
  return (
    <p className="nn-keyhints" role="group" aria-label={device === "pad" ? "Controller buttons" : "Keys"}>
      {hintsFor(mode, binds, device).map((h) => (
        <span key={h.does}>
          {h.keys.map((k) => (
            <kbd key={k} className={`nn-key ${device === "pad" ? "nn-key-pad" : ""}`}>
              {k}
            </kbd>
          ))}
          {h.does}
        </span>
      ))}
    </p>
  );
});
