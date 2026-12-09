/**
 * Custom keyboard and controller mappings (owner, 2026-12-09: "add custom keyboard and controller mapping options in
 * the menu"). Each command has two keys and one controller button. Choose a slot, then press the key or button for it;
 * Esc cancels, Delete clears the slot. Kept on this device (input.ts).
 */
import { useEffect, useRef, useState } from "react";
import { Popup } from "@/components/ui/Popup";
import { bindKey, bindPad, COMMANDS, DEFAULT_BINDINGS, keyLabel, loadBindings, PAD_NAMES, saveBindings, type Bindings, type Command } from "./input";

type Slot = { cmd: Command; kind: "key"; slot: 0 | 1 } | { cmd: Command; kind: "pad" };

export function ControlsPanel({ onClose }: { onClose: () => void }) {
  const [b, setB] = useState<Bindings>(() => loadBindings());
  const [wait, setWait] = useState<Slot | null>(null);
  const [pad, setPad] = useState<string | null>(null);
  const save = (next: Bindings) => {
    setB(next);
    saveBindings(next);
  };

  // A controller, if one is plugged in (or wakes up when a button is pressed).
  useEffect(() => {
    const look = () => setPad([...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected)?.id ?? null);
    look();
    window.addEventListener("gamepadconnected", look);
    window.addEventListener("gamepaddisconnected", look);
    return () => {
      window.removeEventListener("gamepadconnected", look);
      window.removeEventListener("gamepaddisconnected", look);
    };
  }, []);

  // Waiting for a key: caught before anything else on the page hears it.
  const latest = useRef(b);
  latest.current = b;
  useEffect(() => {
    if (!wait || wait.kind !== "key") return;
    const key = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (["Shift", "Control", "Alt", "Meta"].includes(e.key)) return;
      if (e.key === "Escape") return setWait(null);
      save(bindKey(latest.current, wait.cmd, wait.slot, e.key === "Delete" ? null : e.key));
      setWait(null);
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [wait]);
  // Waiting for a controller button: the first one newly pressed.
  useEffect(() => {
    if (!wait || wait.kind !== "pad") return;
    let frame = 0;
    let before: boolean[] | null = null;
    const poll = () => {
      const p = [...(navigator.getGamepads?.() ?? [])].find((x) => x?.connected);
      const now = p ? p.buttons.map((x) => x.pressed) : [];
      if (before) {
        const hit = now.findIndex((x, i) => x && !before![i]);
        if (hit >= 0) {
          save(bindPad(latest.current, wait.cmd, hit));
          setWait(null);
          return;
        }
      }
      before = now;
      frame = requestAnimationFrame(poll);
    };
    frame = requestAnimationFrame(poll);
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" && e.key !== "Delete") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.key === "Delete") save(bindPad(latest.current, wait.cmd, null));
      setWait(null);
    };
    window.addEventListener("keydown", key, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", key, true);
    };
  }, [wait]);

  const same = (s: Slot) => !!wait && wait.cmd === s.cmd && wait.kind === s.kind && (s.kind === "pad" || (wait.kind === "key" && wait.slot === s.slot));
  const cell = (s: Slot, text: string) => (
    <button
      type="button"
      onClick={() => setWait(same(s) ? null : s)}
      className={`min-w-[84px] rounded px-2 py-1 text-[12px] ${same(s) ? "animate-pulse bg-[#f3973a] text-black" : "bg-[#17203a] text-[#f4ead2] hover:ring-1 hover:ring-[#f3973a]"}`}
      title={s.kind === "pad" ? "Choose, then press a controller button (Delete clears, Esc cancels)" : "Choose, then press a key (Delete clears, Esc cancels)"}
    >
      {same(s) ? (s.kind === "pad" ? "Press a button" : "Press a key") : text || "—"}
    </button>
  );

  return (
    <Popup label="Controls" onClose={() => (wait ? setWait(null) : onClose())} className="nn-panel flex max-h-[90dvh] w-[min(640px,96vw)] flex-col gap-3 overflow-auto p-5">
      <div className="flex items-start justify-between gap-2">
        <h2 className="nn-pixel !text-[12px] text-[#f2c47a]">CONTROLS</h2>
        <span className="text-right text-[12px] text-muted">{pad ? `Controller: ${pad.slice(0, 40)}` : "No controller found (press any of its buttons to wake it)"}</span>
      </div>
      <table className="w-full border-separate border-spacing-y-1 text-[13px]">
        <thead>
          <tr className="text-left text-[11px] text-muted">
            <th className="font-normal">Command</th>
            <th className="font-normal">Key</th>
            <th className="font-normal">Second key</th>
            <th className="font-normal">Controller</th>
          </tr>
        </thead>
        <tbody>
          {COMMANDS.map((c) => (
            <tr key={c.id}>
              <td className="pr-2 text-[#f4ead2]">{c.name}</td>
              <td>{cell({ cmd: c.id, kind: "key", slot: 0 }, b.keys[c.id][0] ? keyLabel(b.keys[c.id][0]!) : "")}</td>
              <td>{cell({ cmd: c.id, kind: "key", slot: 1 }, b.keys[c.id][1] ? keyLabel(b.keys[c.id][1]!) : "")}</td>
              <td>{cell({ cmd: c.id, kind: "pad" }, b.pad[c.id][0] !== undefined ? (PAD_NAMES[b.pad[c.id][0]!] ?? `Button ${b.pad[c.id][0]}`) : "")}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-[11px] text-muted">A key or button belongs to one command: giving it to another takes it off the first. Kept on this computer.</p>
      <div className="flex justify-between gap-2">
        <button type="button" className="nn-btn !w-auto !px-3 !py-2 !text-[10px]" onClick={() => save(DEFAULT_BINDINGS)}>
          Reset to defaults
        </button>
        <button type="button" className="nn-btn !w-auto !px-3 !py-2 !text-[10px]" onClick={onClose}>
          Done
        </button>
      </div>
    </Popup>
  );
}
