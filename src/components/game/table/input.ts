/**
 * One input handler for the table (owner, 2026-12-09: "this is actually more of a keyboard/controller game"; "all the
 * dragging and dropping and mouse tracking is making it run waaay too slow"). Keys and controller buttons become a
 * handful of commands; the table answers each command in one place. No pointer is tracked.
 *
 * Bindings: a key (KeyboardEvent.key, lower case) or a controller button (the standard gamepad layout's index) per
 * command, kept on this device; the menu edits them (`saveBindings`).
 */
import { useEffect, useRef, useSyncExternalStore } from "react";

export type Command =
  | "up"
  | "down"
  | "left"
  | "right"
  | "confirm"
  | "back"
  | "next"
  | "prev"
  | "zoomIn"
  | "zoomOut"
  | "zoomFull"
  | "endPhase"
  | "look"
  | "area"
  | "move"
  | "attack"
  | "ability1"
  | "ability2"
  | "ability3"
  | "ability4"
  | "cards";

/** What each command is called in the menu, in the order the menu lists them. */
export const COMMANDS: { id: Command; name: string }[] = [
  { id: "up", name: "Up (menus and the screen)" },
  { id: "down", name: "Down (menus and the screen)" },
  { id: "left", name: "Left (the screen; the previous target; a moving card steps left)" },
  { id: "right", name: "Right (the screen; the next target; a moving card steps right)" },
  { id: "confirm", name: "Choose" },
  { id: "move", name: "Move (the selected card)" },
  { id: "attack", name: "Attack (the selected card)" },
  { id: "ability1", name: "Its 1st activated ability" },
  { id: "ability2", name: "Its 2nd activated ability" },
  { id: "ability3", name: "Its 3rd activated ability" },
  { id: "ability4", name: "Its 4th activated ability" },
  { id: "back", name: "Back / cancel" },
  { id: "next", name: "Next card that can act" },
  { id: "prev", name: "Previous card that can act" },
  { id: "zoomIn", name: "Zoom in a step" },
  { id: "zoomOut", name: "Zoom out a step" },
  { id: "zoomFull", name: "The whole board" },
  { id: "endPhase", name: "End the phase" },
  { id: "look", name: "Read the card under the cursor" },
  { id: "area", name: "Jump to the next area: your hand, your field, the Sectors, their field" },
  { id: "cards", name: "All your cards at once (open and close)" },
];

export type Bindings = { keys: Record<Command, string[]>; pad: Record<Command, number[]> };

/** Standard gamepad: 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 Back, 9 Start, 10-11 the stick clicks, 12-15 the d-pad. */
export const DEFAULT_BINDINGS: Bindings = {
  keys: {
    up: ["arrowup", "w"],
    down: ["arrowdown", "s"],
    left: ["arrowleft", "a"],
    right: ["arrowright", "d"],
    confirm: ["enter", " "],
    back: ["escape", "backspace"],
    next: ["e"],
    prev: ["q"],
    zoomIn: ["+", "="],
    zoomOut: ["-", "_"],
    zoomFull: ["0"],
    endPhase: ["p"],
    look: ["r"],
    area: ["t"],
    move: ["m"],
    attack: ["f"],
    ability1: ["1"],
    ability2: ["2"],
    ability3: ["3"],
    ability4: ["4"],
    cards: ["tab"],
  },
  pad: {
    up: [12],
    down: [13],
    left: [14],
    right: [15],
    confirm: [0],
    back: [1],
    next: [5],
    prev: [4],
    zoomIn: [7],
    zoomOut: [6],
    zoomFull: [8],
    endPhase: [9],
    look: [11],
    area: [10],
    move: [2],
    attack: [3],
    ability1: [],
    ability2: [],
    ability3: [],
    ability4: [],
    cards: [],
  },
};

const STORE = "nn-input";

export function loadBindings(): Bindings {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) ?? "null") as Partial<Bindings> | null;
    if (!raw) return DEFAULT_BINDINGS;
    return { keys: { ...DEFAULT_BINDINGS.keys, ...raw.keys }, pad: { ...DEFAULT_BINDINGS.pad, ...raw.pad } };
  } catch {
    return DEFAULT_BINDINGS;
  }
}

export function saveBindings(b: Bindings) {
  try {
    localStorage.setItem(STORE, JSON.stringify(b));
  } catch {
    /* this visit only */
  }
  window.dispatchEvent(new Event("nn-input"));
}

/** The command a key press stands for, if any. Shift+Tab is "prev". */
export function commandOfKey(b: Bindings, e: Pick<KeyboardEvent, "key" | "shiftKey">): Command | null {
  const k = e.key.toLowerCase();
  if (k === "tab" && e.shiftKey) return "prev";
  for (const c of COMMANDS) if (b.keys[c.id].includes(k)) return c.id;
  return null;
}

/** The commands the pressed buttons stand for, from the buttons down now and those down at the last look. */
export function commandsOfPad(b: Bindings, now: boolean[], before: boolean[]): Command[] {
  const out: Command[] = [];
  for (const c of COMMANDS) if (b.pad[c.id].some((i) => now[i] && !before[i])) out.push(c.id);
  return out;
}

/** What the person last used: the keyboard, or a controller. The caps and hints show that device's names (Keys.tsx). */
export type Device = "keys" | "pad";
let device: Device = "keys";
const deviceWatchers = new Set<() => void>();
/** Note the device a command came from; the caps redraw only when it changes. */
export function usedDevice(d: Device): void {
  if (d === device) return;
  device = d;
  for (const w of deviceWatchers) w();
}
/** The device last used, live. */
export function useDevice(): Device {
  return useSyncExternalStore(
    (w) => (deviceWatchers.add(w), () => void deviceWatchers.delete(w)),
    () => device,
    () => "keys" as Device,
  );
}

/**
 * Listen for commands while `on`. One keydown listener; a controller is read once a frame only while one is
 * connected. A held d-pad direction repeats after 0.35 s, every 0.12 s.
 */
export function useCommands(on: boolean, handle: (c: Command, e?: KeyboardEvent) => boolean | void) {
  const latest = useRef(handle);
  latest.current = handle;
  useEffect(() => {
    if (!on) return;
    let b = loadBindings();
    const rebind = () => (b = loadBindings());
    const key = (e: KeyboardEvent) => {
      const t = e.target as Element | null;
      if (t?.closest?.("input, textarea, select, [contenteditable]")) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const c = commandOfKey(b, e);
      if (!c) return;
      usedDevice("keys");
      if (latest.current(c, e) !== false) e.preventDefault();
    };
    let frame = 0;
    let before: boolean[] = [];
    const held = new Map<number, number>();
    const poll = (t: number) => {
      const pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p && p.connected);
      if (!pad) {
        frame = 0;
        return;
      }
      const now = pad.buttons.map((x) => x.pressed);
      for (const c of commandsOfPad(b, now, before)) {
        usedDevice("pad");
        latest.current(c);
      }
      // A held direction repeats.
      for (const i of [12, 13, 14, 15]) {
        if (!now[i]) held.delete(i);
        else if (!before[i]) held.set(i, t + 350);
        else if (t >= (held.get(i) ?? Infinity)) {
          held.set(i, t + 120);
          const c = COMMANDS.find((x) => b.pad[x.id].includes(i));
          if (c) latest.current(c.id);
        }
      }
      before = now;
      frame = requestAnimationFrame(poll);
    };
    const connected = () => {
      if (!frame) frame = requestAnimationFrame(poll);
    };
    window.addEventListener("keydown", key);
    window.addEventListener("nn-input", rebind);
    window.addEventListener("gamepadconnected", connected);
    if ([...(navigator.getGamepads?.() ?? [])].some((p) => p?.connected)) connected();
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("nn-input", rebind);
      window.removeEventListener("gamepadconnected", connected);
      cancelAnimationFrame(frame);
    };
  }, [on]);
}

/**
 * The nearest of `keys` from `from` in a direction, by where they sit on screen (read on the key press only). With no
 * `from`, the first in reading order. Keys are `data-key` values on the table.
 */
export function nearestKey(keys: string[], from: string | null, dir: "up" | "down" | "left" | "right" | "next" | "prev", where: (key: string) => DOMRect | null): string | null {
  const placed = keys.map((k) => ({ k, r: where(k) })).filter((x): x is { k: string; r: DOMRect } => !!x.r);
  if (!placed.length) return null;
  const mid = (r: DOMRect) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
  const order = [...placed].sort((a, b) => mid(a.r).y - mid(b.r).y || mid(a.r).x - mid(b.r).x);
  const at = from ? placed.find((p) => p.k === from) : undefined;
  if (!at) return order[0]!.k;
  if (dir === "next" || dir === "prev") {
    const i = order.findIndex((p) => p.k === at.k);
    return order[(i + (dir === "next" ? 1 : order.length - 1)) % order.length]!.k;
  }
  const o = mid(at.r);
  let best: { k: string; score: number } | null = null;
  for (const p of placed) {
    if (p.k === at.k) continue;
    const c = mid(p.r);
    const dx = c.x - o.x;
    const dy = c.y - o.y;
    const along = dir === "up" ? -dy : dir === "down" ? dy : dir === "left" ? -dx : dx;
    const across = dir === "up" || dir === "down" ? Math.abs(dx) : Math.abs(dy);
    if (along <= 2) continue;
    // Straight ahead counts more than off to the side.
    const score = along + across * 2.5;
    if (!best || score < best.score) best = { k: p.k, score };
  }
  return best?.k ?? at.k;
}

/** Controller buttons by index on the standard layout, as the menu names them. */
export const PAD_NAMES = ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "Back", "Start", "L stick", "R stick", "D-pad up", "D-pad down", "D-pad left", "D-pad right", "Home"];

/** A key as the menu shows it. */
export function keyLabel(k: string): string {
  const named: Record<string, string> = { " ": "Space", arrowup: "↑", arrowdown: "↓", arrowleft: "←", arrowright: "→", escape: "Esc", enter: "Enter", backspace: "Backspace", tab: "Tab" };
  return named[k] ?? (k.length === 1 ? k.toUpperCase() : k[0]!.toUpperCase() + k.slice(1));
}

/**
 * Bind `key` to `cmd` in slot `slot` (0: main, 1: second); `null` clears the slot. A key belongs to one command: it is
 * taken off any other first, so two commands never answer one key.
 */
export function bindKey(b: Bindings, cmd: Command, slot: 0 | 1, key: string | null): Bindings {
  const keys = { ...b.keys };
  const k = key?.toLowerCase() ?? null;
  if (k) for (const c of COMMANDS) keys[c.id] = keys[c.id].filter((x) => x !== k);
  const mine = [...keys[cmd]];
  if (k) mine[slot] = k;
  else mine.splice(slot, 1);
  keys[cmd] = mine.filter((x, i) => !!x && mine.indexOf(x) === i);
  return { ...b, keys };
}

/** Bind controller button `button` to `cmd` (replacing its button); `null` clears it. One button, one command. */
export function bindPad(b: Bindings, cmd: Command, button: number | null): Bindings {
  const pad = { ...b.pad };
  if (button !== null) for (const c of COMMANDS) pad[c.id] = pad[c.id].filter((x) => x !== button);
  pad[cmd] = button === null ? [] : [button];
  return { ...b, pad };
}

/**
 * The areas of the table the area key jumps between (owner, 2026-12-10: "Add a button to quick toggle between field
 * sections and your hand. On keyboard/controller you need to be able to easily move to different areas of the board
 * to read sectors and look at opponents cards in play"), in the order it visits them.
 */
export type Area = "hand" | "mine" | "sectors" | "theirs";
export const AREAS: { id: Area; name: string }[] = [
  { id: "hand", name: "HAND" },
  { id: "mine", name: "YOURS" },
  { id: "sectors", name: "SECTORS" },
  { id: "theirs", name: "THEIRS" },
];

/** The area a key on the table is in: a card in hand, a Sector, or a card in play (yours or theirs). */
export function areaOf(key: string | null, isMine: (instId: string) => boolean): Area | null {
  if (!key) return null;
  if (key.startsWith("hand:")) return "hand";
  if (key.startsWith("sector:")) return "sectors";
  if (key.startsWith("inst:")) return isMine(key.slice(5)) ? "mine" : "theirs";
  return null;
}

/** The area after `from` that has anything in it (the first such when `from` is none), or null when all are empty. */
export function nextArea(from: Area | null, has: (a: Area) => boolean): Area | null {
  const at = from ? AREAS.findIndex((a) => a.id === from) : -1;
  for (let k = 1; k <= AREAS.length; k++) {
    const a = AREAS[(at + k) % AREAS.length]!.id;
    if (has(a)) return a;
  }
  return null;
}

/** What the person at the table is doing, for the key hints (Keys.tsx). */
export type HintMode = "waiting" | "decision" | "peek" | "moving" | "target" | "menu" | "idle";

/** A controller button as a cap reads: short, the d-pad as "D" and its arrow, the sticks' clicks as LS and RS. */
const PAD_CAPS = ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "Back", "Start", "LS", "RS", "D↑", "D↓", "D←", "D→", "Home"];
export function padCap(button: number): string {
  return PAD_CAPS[button] ?? `B${button}`;
}

/**
 * The first key bound to a command, as its cap reads ("P", "Tab", "←"), or on a controller its first button ("A",
 * "Start", "D←"); empty when none is bound for that device.
 */
export function capOf(b: Bindings, c: Command, d: Device = "keys"): string {
  if (d === "pad") {
    const n = b.pad[c]?.[0];
    return n == null ? "" : padCap(n);
  }
  const k = b.keys[c]?.[0];
  return k ? keyLabel(k) : "";
}

/**
 * The keys that matter now, and what each does (owner, 2026-12-22: the controls must be easy to see and use; nothing on
 * screen said which key did what). Read from the bindings, so a rebound key shows as it is bound; a command with no
 * key is left out. `d`: the device last used, so a controller player reads their buttons (the starting layout binds no
 * button to the abilities or to all-cards, so those go unnamed there).
 */
export function hintsFor(mode: HintMode, b: Bindings, d: Device = "keys"): { keys: string[]; does: string }[] {
  const k = (...cs: Command[]) => cs.map((c) => capOf(b, c, d)).filter(Boolean);
  const all: Record<HintMode, [Command[], string][]> = {
    waiting: [[["cards"], "all cards"], [["look"], "read"], [["zoomOut", "zoomIn"], "zoom"]],
    decision: [[["left", "right"], "pick"], [["confirm"], "choose"], [["back"], "look at the board"]],
    moving: [[["left", "right"], "pick a space"], [["confirm"], "walk there, or stop"], [["back"], "clear the path, or stop"]],
    target: [[["left", "right"], "pick the target"], [["confirm"], "confirm"], [["back"], "back"]],
    // Each entry of the menu wears its own key (Move, Attack, the abilities), so the line names only how to pick.
    menu: [[["up", "down"], "pick"], [["confirm"], "do it"], [["back"], "back"]],
    // A decision set aside to look at the board: Choose or Back returns to it.
    peek: [[["confirm", "back"], "back to the choice"], [["prev", "next"], "prev / next card"], [["look"], "read"], [["cards"], "all cards"]],
    // The most used first: a narrow screen shows as many as fit on the line.
    idle: [[["prev", "next"], "prev / next card"], [["confirm"], "choose"], [["endPhase"], "end phase"], [["area"], "area"], [["look"], "read"], [["cards"], "all cards"]],
  };
  return all[mode].map(([cs, does]) => ({ keys: k(...cs), does })).filter((h) => h.keys.length);
}
