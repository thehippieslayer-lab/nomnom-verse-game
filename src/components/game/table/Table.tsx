/**
 * The table (phase T): two playmats facing each other, the human's hand along the bottom, the other explorer's hand
 * face down along the top, and a side panel with the phase, the selected card's actions, decisions and the play.
 *
 * A turn is played by touch: tap a card that glows (it can act), then a place that pulses (where the action lands),
 * or one of its buttons. Decisions the kernel asks come up as prompts with the cards shown. The table reads the
 * human's view (K12) and each action's events (K13); the other seat is the AI (A1).
 */
import { preloadMatch } from "@/lib/preload";
import { downloadText } from "@/data/aiLog";
import { AttackLayer, rememberPlaces } from "./AttackLayer";
import { TableMenu, type MenuActs, type MenuHandle } from "./TableMenu";
import { useBoardView } from "./useBoardView";
import { useStage } from "./useStage";
import { PlaylistPanel } from "./Playlist";
import { SONGS } from "./songs";
import { fullArt } from "@/data/fullArt";
import { LORE, LoreBook, loreFor } from "@/components/lore/LoreBook";
import { FaceText } from "@/components/game/FaceText";
import { DebugConsole } from "@/components/game/DebugConsole";
import { pointAt } from "@/components/game/Playmat";
import { RowBoard, rowGeometry } from "@/components/game/RowBoard";
import type { RowLayout } from "@/components/game/rowLayout";
import { Button } from "@/components/ui/button";
import { CARD_BY_ID, card, cardImage } from "@/data/cards";
import { decider, type Level } from "@/engine/ai";
import { heartsLeft } from "@/engine/engine";
import { logTail } from "@/engine/view";
import type { GameState } from "@/engine/types";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CardPopover, LiveInfo } from "./CardPopover";
import { GeneStrip } from "./GeneStrip";
import { genes as genesOf, stat } from "@/engine/stats";
import { Arrows, placeOf } from "./Arrows";
import { AREAS, DEFAULT_BINDINGS, areaOf, capOf, loadBindings, nearestKey, nextArea, useCommands, useDevice, type Area, type Command, type HintMode } from "./input";
import { Key, KeyHints } from "./Keys";
import { ControlsPanel } from "./Controls";
import { CardBack } from "./CardBack";
import { chainOf, emptyChain, turnOwner, type Chain } from "./chain";
import { ChainView } from "./ChainView";
import { Hand, HandList } from "./Hand";
import { AllCards } from "./AllCards";
import { intents, targetsOf, type Intent } from "./intents";
import { useMatch, type Kept } from "./useMatch";
import type { RemoteMatch } from "./useRemoteMatch";
import { useFlip } from "./useFlip";
import { downloadMatch, keepMatch, matchRecord } from "@/data/matches";
import { GameOver } from "./GameOver";
import { addTrainingGame } from "@/data/training";
import { DEV_TOOLS } from "@/edition";
import { STAGE_NAME, markLesson, type Coach } from "./tutorial";
import "./retro.css";
import { Popup } from "@/components/ui/Popup";
import { CardFace } from "@/components/ui/CardFace";
import { RegionBackdrop } from "./RegionBackdrop";
import { REGION, type RegionId } from "@/data/regions";
import { laneOf } from "@/engine/board";
import { whyNotTarget } from "@/engine/reach";
import { movePointsLeft } from "@/engine/legal";


/**
 * The board in one long row (owner, 2026-12-14: "Let's try flipping the whole board Horizontally"; then "we're going to
 * keep this horizontal layout"): RowBoard.tsx. Its width in its own units (the cards are 75 of them across), set once
 * the match's Sectors are known.
 */
let boardUnits = 1000;
/** How far the board zooms: 1 fits it whole. */
/** The zoom steps (owner, 2026-12-09): the whole board, half (one side), a quarter, one Lane's Sector. */
/**
 * The zoom steps. The row board (owner, 2026-12-14: "full board zoom need to be readable, half board zoom should have
 * the best visual effects, just lane zoom for up close looks at the sprite effects"): the whole board; one path with its
 * cards and the Sectors (half the board's height); a few Sectors of one path up close.
 */

/** One entry of a card's action menu: a kind of action, with every way of doing it (its targets). */
type MenuItem = { verb: string; intents: Intent[] };
/** The menu's order (owner, 2026-12-09: "move, attack, activated abilities, rest, item pack move"). */
const MENU_ORDER = ["Move", "Warp", "Attack", "Tame", "Dig", "Rest", "Level up"];
const ITEM_VERBS = /item|^Swap|^Attach/i;
function menuItems(list: Intent[]): MenuItem[] {
  const by = new Map<string, Intent[]>();
  // Actions with targets gather under their verb; the others each stand alone (an ability has its own name).
  for (const i of list) {
    const k = i.target ? i.verb : i.action.type === "activate" ? `${i.verb}\u0000${by.size}` : i.verb;
    by.set(k, [...(by.get(k) ?? []), i]);
  }
  const rank = (v: string) => {
    const n = MENU_ORDER.indexOf(v);
    if (n >= 0) return n < 3 ? n : n + 10;
    return ITEM_VERBS.test(v) ? 20 : 5;
  };
  return [...by].map(([k, intents]) => ({ verb: k.split("\u0000")[0]!, intents })).sort((a, b) => rank(a.verb) - rank(b.verb));
}
/**
 * The buttons round the board the cursor may visit (the bar, the side panels, the hand), each given a `data-navid` the
 * first time: keys `nav:<id>`. Not the board's own places (they have keys) nor anything in a pop-up.
 */
let navSeq = 0;
function guiButtons(): string[] {
  const out: string[] = [];
  for (const b of document.querySelectorAll<HTMLElement>("button:not([disabled]), a[href]")) {
    if (b.closest("[data-key], [role=dialog], [role=menu], .nn-board")) continue;
    if (b.offsetParent === null) continue;
    if (!b.dataset.navid) b.dataset.navid = String(++navSeq);
    out.push(`nav:${b.dataset.navid}`);
  }
  return out;
}
/** The card a board key shows (`inst:`, `hand:`, `sector:`), for reading. */
function cardOfKey(v: GameState, key: string): string | null {
  if (key.startsWith("inst:")) return v.inst.find((i) => i.id === key.slice(5))?.cardId ?? null;
  if (key.startsWith("hand:")) return key.slice(5);
  if (key.startsWith("sector:")) {
    const [, o, n] = key.split(":");
    return v.players[Number(o)]?.sectors[Number(n)] ?? null;
  }
  return null;
}

const PHASES: { id: GameState["phase"]; label: string }[] = [
  { id: "start", label: "Start" },
  { id: "waking", label: "Waking" },
  { id: "party", label: "Party" },
  { id: "nomster", label: "Nomster" },
  { id: "last_call", label: "Last Call" },
  { id: "end", label: "End" },
];

const HINT: Partial<Record<GameState["phase"], string>> = {
  party: "Act with your Party: Move, Attack, Call Champions and Items. Rest a Champion to gain XP.",
  nomster: "Call one Nomster and act with your Nomsters.",
  last_call: "Last chance to Call cards this turn.",
};


export function Table({
  initial,
  onNewGame,
  stage,
  seat = 0,
  paused = false,
  hotseat = false,
  watch = false,
  coach,
  remote,
  live,
}: {
  initial: () => GameState;
  onNewGame: () => void;
  stage?: RegionId;
  seat?: 0 | 1;
  paused?: boolean;
  /** P1: two people at one screen, no AI; the table shows whoever must decide, behind a curtain between them. */
  hotseat?: boolean;
  /** The AI plays both seats: watch the bots (and soak-test the table). */
  watch?: boolean;
  /** S3: a coach walking a new player through a turn (the tutorial). */
  coach?: Coach;
  /** P3: a match on the online server: the table draws this seat's view and sends its actions there. */
  remote?: RemoteMatch;
  /** Keep this match on the device as it is played, so a reload takes it up again (data/liveMatch.ts). */
  live?: Kept;
}) {
  // The seat the person at the screen plays (the AI the other). Hot-seat: the seat being shown now.
  const [viewer, setViewer] = useState<0 | 1>(seat);
  const HUMAN = remote ? remote.seat : hotseat ? viewer : seat;
  // A3: how well the AI plays (Easy: the first AI; Normal: A1; Hard: A2, looking ahead), kept on this device.
  const [level, setLevel] = useState<Level>(() => {
    try {
      const v = typeof localStorage === "undefined" ? null : localStorage.getItem("nn-level");
      return v === "easy" || v === "hard" ? v : "normal";
    } catch {
      return "normal";
    }
  });
  const chooseLevel = (v: Level) => {
    setLevel(v);
    try {
      localStorage.setItem("nn-level", v);
    } catch {
      /* kept for this visit */
    }
  };
  // Hooks cannot be skipped: online, the local match is made but held still (paused, no AI) and the remote one is used.
  const local = useMatch(initial, HUMAN, paused || !!remote, !hotseat && !remote, level, watch, remote ? undefined : live);
  const m = remote ?? local;
  const { state, view, legal, act } = m;
  // The row board's size follows the match's Sectors (their words widen some); fixed for the match.
  const rowRatioRef = useRef(2.5);
  const geomRef = useRef<RowLayout | null>(null);
  {
    const g = rowGeometry(view, HUMAN);
    geomRef.current = g;
    rowRatioRef.current = g.W / g.H;
    boardUnits = g.W;
  }
  // This match's pictures first (lib/preload.ts): its cards, their sprites, the road pieces between its Sectors.
  useEffect(() => preloadMatch(local.start), []); // eslint-disable-line react-hooks/exhaustive-deps
  // A lesson is done when every step of its coach is: remembered on this device for the title screen.
  const lessonDone = !!coach?.lesson && coach.steps.every((st) => st.done(view, m.history));
  // Training (owner, 2026-12-04): a match against the AI is kept to learn from when it ends; the person's seat teaches.
  const [recorded, setRecorded] = useState(false);
  useEffect(() => {
    // Kept only where there is a Train page to use it (the dev edition, src/edition.ts).
    if (!DEV_TOOLS || state.winner === null || remote || recorded || coach) return;
    const seats: (0 | 1)[] = hotseat ? [0, 1] : [HUMAN];
    setRecorded(addTrainingGame(m.start, m.history, seats, `${state.players[0]!.name} v ${state.players[1]!.name}, turn ${state.turn}`));
  }, [state.winner]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (lessonDone && coach?.lesson) markLesson(coach.lesson);
  }, [lessonDone, coach]);
  // The end of a match: the full-screen CONTINUE? (owner, 2026-12-06); the match kept on this device to watch again.
  const [overShut, setOverShut] = useState(false);
  const [savedEnd, setSavedEnd] = useState(false);
  useEffect(() => {
    if (state.winner === null) {
      setOverShut(false);
      setSavedEnd(false);
      return;
    }
    if (remote || savedEnd) return;
    setSavedEnd(keepMatch(matchRecord(m.start, m.history, `${state.players[0]!.name} v ${state.players[1]!.name}, turn ${state.turn}`)));
  }, [state.winner]); // eslint-disable-line react-hooks/exhaustive-deps
  const [selected, setSelected] = useState<string | null>(null);
  const [inspect, setInspect] = useState<string | null>(null);
  // The card in play being read up close, if it is one: its live numbers show beside its face.
  const [inspectInst, setInspectInst] = useState<string | null>(null);
  const [debug, setDebug] = useState(false);
  // The side panel's list: the play so far, the full log, or the AI's log (each of its decisions and why).
  const [logMode, setLogMode] = useState<"play" | "log" | "ai" | "genes">("play");
  const showLog = logMode === "log";
  const [hover, setHover] = useState<string | null>(null);
  /** On a phone the side panel is a sheet, open or closed. */
  const [panel, setPanel] = useState(false);
  // Animations on or off (remembered on this device); off too for anyone whose system asks for less motion.
  const [anim, setAnim] = useState(() => {
    try {
      if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return false;
      return typeof localStorage === "undefined" || localStorage.getItem("nn-anim") !== "off";
    } catch {
      return true;
    }
  });
  const toggleAnim = () =>
    setAnim((on) => {
      try {
        localStorage.setItem("nn-anim", on ? "off" : "on");
      } catch {
        /* a private window: the choice lasts this visit */
      }
      return !on;
    });
  // The board's view: its fit, zoom steps, scrolling and FOLLOW (useBoardView.ts).
  const { matsRef, sizerRef, zoomLabel, boardRef, boardSpeed, setBoardSpeed, committed, step, goStep, focusKeyRef, follow, toggleFollow, fitW } = useBoardView({ view, fx: m.fx, HUMAN, coach, geomRef, rowRatioRef });
  /** The decision pop-up set aside to look at the board. */
  const [peek, setPeek] = useState(false);
  // The place the player last pressed: the selected card's pop-up and arrow start there.
  const pressed = useRef<Element | null>(null);
  /** A card being looked at (tapped, not acting): its pop-up shows it large. */
  const [look, setLook] = useState<{ cardId: string; anchor: Element | null; instId?: string } | null>(null);
  // The card pop-up on hover (owner, 2026-12-14: "making the help and card info menu a pop up when you hover over card
  // faces. The pop up can be turned on or off with an in game board toggle"): one listener for the pointer entering and
  // leaving a card's face (no movement tracking); the toggle is remembered on this device.
  const [hoverInfo, setHoverInfo] = useState(true);
  useEffect(() => {
    try { if (localStorage.getItem("nn-hover-info") === "0") setHoverInfo(false); } catch { /* storage off */ }
  }, []);
  const toggleHoverInfo = () => setHoverInfo((on) => {
    try { localStorage.setItem("nn-hover-info", on ? "0" : "1"); } catch { /* storage off */ }
    if (on) setLook(null);
    return !on;
  });
  const viewRef = useRef(view);
  viewRef.current = view;
  /** The card a board key shows, for its pop-up: a card in play, a hand card or a Sector (face-down ones none). */
  const lookOfKey = (key: string): { cardId: string; instId?: string } | null => {
    const v = viewRef.current;
    if (key.startsWith("inst:")) {
      const i = v.inst.find((x) => x.id === key.slice(5));
      return i && card(i.cardId).virtual !== "hidden" ? { cardId: i.cardId, instId: i.id } : null;
    }
    if (key.startsWith("hand:")) return { cardId: key.slice(5) };
    const m = /^sector:(\d):(\d+)$/.exec(key);
    const sid = m ? v.players[Number(m[1])]?.sectors[Number(m[2])] : undefined;
    return sid && CARD_BY_ID[sid]?.virtual !== "hidden" ? { cardId: sid } : null;
  };
  useEffect(() => {
    if (!hoverInfo) return;
    let hide = 0;
    const cardOf = lookOfKey;
    const over = (e: PointerEvent) => {
      const t = e.target as Element | null;
      if (t?.closest?.("[data-popover]")) return void clearTimeout(hide);
      const el = t?.closest?.("[data-key]");
      const hit = el ? cardOf(el.getAttribute("data-key") ?? "") : null;
      if (!hit) return;
      clearTimeout(hide);
      setLook((cur) => (cur && cur.cardId === hit.cardId && cur.instId === hit.instId ? cur : { ...hit, anchor: el ?? null }));
    };
    const out = (e: PointerEvent) => {
      const to = e.relatedTarget as Element | null;
      if (to?.closest?.("[data-popover]")) return;
      const el = to?.closest?.("[data-key]");
      if (el && cardOf(el.getAttribute("data-key") ?? "")) return;
      clearTimeout(hide);
      hide = window.setTimeout(() => setLook(null), 180);
    };
    document.addEventListener("pointerover", over);
    document.addEventListener("pointerout", out);
    return () => (clearTimeout(hide), document.removeEventListener("pointerover", over), document.removeEventListener("pointerout", out));
  }, [hoverInfo]);
  useEffect(() => {
    const down = (e: PointerEvent) => {
      const t = e.target as Element | null;
      const el = t?.closest?.("[data-key], button");
      if (el && !el.closest("[data-popover]")) pressed.current = el;
      // A tap on empty table closes the card pop-up.
      if (!t?.closest?.("[data-popover], button, [data-key]")) setLook(null);
    };
    window.addEventListener("pointerdown", down, true);
    return () => window.removeEventListener("pointerdown", down, true);
  }, []);

  const mine = m.turnOf === HUMAN;
  const all = useMemo(() => intents(state, mine ? legal : []), [state, legal, mine]);

  // A Move declared: its spaces are the only choice, so the card is selected for the player.
  const forced = all.general.length === 0 && all.sources.size === 1 ? [...all.sources][0]! : null;
  const sel = selected && all.sources.has(selected) ? selected : forced;
  const selIntents = useMemo(() => (sel ? (all.bySource.get(sel) ?? []) : []), [sel, all]);
  const targets = useMemo(() => targetsOf(selIntents), [selIntents]);
  // The keyboard and controller (owner, 2026-12-09): a cursor over the board, a menu of the selected card's actions,
  // then a target to choose for one that lands somewhere. `pad` says which; the cursor is a `data-key`.
  const [pad, setPad] = useState<{ mode: "menu"; at: number; items?: MenuItem[] } | { mode: "target"; verb: string; keys: string[] } | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  focusKeyRef.current = cursor ?? sel ?? null;
  // Zoomed in, the card that is acting stays in view: its sprite on its path, where its Move and Attack play.
  useEffect(() => {
    if (!sel || step.current === 0) return;
    const el = matsRef.current?.querySelector(`[data-key="${CSS.escape(sel)}"][data-kind="marker"]`) ?? matsRef.current?.querySelector(`[data-key="${CSS.escape(sel)}"]`);
    el?.scrollIntoView({ block: "nearest", inline: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [sel, matsRef, step]); // the two refs never change (useBoardView): named for the linter, the effect runs on `sel`
  // The keyboard and controller read cards the same way: the card under the cursor opens its pop-up while INFO is on.
  useEffect(() => {
    if (!hoverInfo || !cursor) return;
    const hit = lookOfKey(cursor);
    if (!hit) return;
    const el = matsRef.current?.querySelector(`[data-key="${CSS.escape(cursor)}"]`) ?? document.querySelector(`[data-key="${CSS.escape(cursor)}"]`);
    setLook({ ...hit, anchor: el ?? null });
  }, [cursor, hoverInfo, matsRef]); // matsRef never changes
  // A declared Move's planned destination (owner, 2026-12-11: "tapping up or down highlights the spaces in a line drawn
  // to the currently selected space"; on the one-row board, owner 2026-12-15: "movement needs to be side to side now
  // not up and down"): Left and Right move it, Confirm walks there.
  const [plan, setPlan] = useState<number | null>(null);
  const items = useMemo(() => (pad?.mode === "menu" && pad.items ? pad.items : menuItems(selIntents)), [pad, selIntents]);
  const padTargets = pad?.mode === "target" ? pad.keys : null;

  useEffect(() => {
    if (selected && !all.sources.has(selected)) setSelected(null);
    setPad(null);
    setPeek(false);
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  function onLook(cardId: string) {
    const el = pressed.current;
    const key = el?.getAttribute("data-key") ?? "";
    setLook({ cardId, anchor: el, instId: key.startsWith("inst:") ? key.slice(5) : undefined });
    setSelected(null);
  }

  function onKey(key: string) {
    setLook(null);
    if (sel && targets.has(key)) {
      const list = targets.get(key)!;
      if (list.length === 1) {
        act(list[0]!.action);
        setSelected(null);
      } else setPad({ mode: "menu", at: 0, items: list.map((x) => ({ verb: x.label, intents: [x] })) });
      return;
    }
    if (all.sources.has(key)) setSelected(key === selected ? null : key);
  }

  // The Enemies near the selected card that it cannot Attack, each with the reason (a Digging Bugadon, say).
  const why = useMemo(() => {
    const out = new Map<string, string>();
    const a = sel?.startsWith("inst:") ? view.inst.find((i) => i.id === sel.slice(5)) : undefined;
    if (!a || a.owner !== HUMAN || (a.loc !== "party" && a.loc !== "nomster" && a.loc !== "boss") || a.space < 0) return out;
    for (const t of view.inst) {
      if (targets.has(`inst:${t.id}`)) continue;
      const r = whyNotTarget(view, a, t);
      if (r) out.set(`inst:${t.id}`, r);
    }
    return out;
  }, [sel, view, targets, HUMAN]);

  // An AI's play about to land is shown as a person's selection is: its card lit, its target ringed, an arrow between.
  const aiAim = !sel && "aim" in m ? m.aim : null;
  // The mats redraw only when what they show changes (owner, 2026-12-09: "this needs to be able to run on a just dual
  // core cpu"; measured: the table redrew about ten times a second while the AI played, both mats with it each time).
  // Their handlers keep one identity and call the newest code; the selection is made again only when it changes.
  const latest = useRef({ onKey, onLook });
  latest.current = { onKey, onLook };
  const stableKey = useCallback((k: string) => latest.current.onKey(k), []);
  const stableLook = useCallback((id: string) => latest.current.onLook(id), []);
  const pick = useMemo(
    () =>
      aiAim
        ? { sources: new Set([aiAim.source]), targets: new Set(aiAim.target ? [aiAim.target] : []), selected: aiAim.source, onKey: () => undefined, why: undefined }
        : { sources: all.sources, targets: new Set(padTargets ?? targets.keys()), selected: sel, onKey: stableKey, why },
    [aiAim, all.sources, targets, padTargets, sel, why, stableKey],
  );
  const anchor = aiAim ? placeOf(aiAim.source, "marker") ?? placeOf(aiAim.source, "card") : sel ? (pressed.current?.getAttribute("data-key") === sel && pressed.current.isConnected ? pressed.current : placeOf(sel, "card")) : null;

  /** Do one of the selected card's actions; more than one way to do it opens a menu of them. */
  const doIntents = (list: Intent[]) => {
    if (list.length === 1) {
      act(list[0]!.action);
      setSelected(null);
      setPad(null);
    } else if (list.length) setPad({ mode: "menu", at: 0, items: list.map((x) => ({ verb: x.label, intents: [x] })) });
  };
  // A card in play is chosen at its slot on the table, not at its sprite in the Lane (owner, 2026-12-10: "You select a
  // card from their respective slot on the table to take actions with and select for targets"); a Relic, which has no
  // slot, at its place on its Sector.
  const where = (k: string) => (k.startsWith("nav:") ? document.querySelector(`[data-navid="${k.slice(4)}"]`) : (placeOf(k, "card") ?? placeOf(k, "marker")))?.getBoundingClientRect() ?? null;
  /** The keys in one area of the table, for the area jump. */
  const areaKeys = (a: Area): string[] => {
    const q = a === "hand" ? "[data-key^='hand:']" : a === "sectors" ? "[data-key^='sector:']" : "[data-kind='card'][data-key^='inst:']";
    const keys = [...new Set([...document.querySelectorAll(q)].map((e) => e.getAttribute("data-key")!))];
    return a === "mine" || a === "theirs" ? keys.filter((k) => areaOf(k, isMine) === a) : keys;
  };
  const isMine = (id: string) => view.inst.find((x) => x.id === id)?.owner === HUMAN;
  /** Jump the cursor to the first card of an area (the next area after the cursor's own when none is named). */
  const jumpArea = (a?: Area) => {
    const to = a ?? nextArea(areaOf(cursor, isMine), (x) => areaKeys(x).length > 0);
    if (!to) return;
    const keys = areaKeys(to);
    if (keys.length) setCursor(nearestKey(keys, null, "next", where));
  };
  /** Which way is ahead on screen for a card's path: the near path runs right, the far one left (rowLayout). */
  const aheadOf = (key: string | null): "left" | "right" => {
    const id = key?.startsWith("inst:") ? key.slice(5) : null;
    const mi = id ? view.inst.find((x) => x.id === id) : undefined;
    return !mi || laneOf(mi) === HUMAN ? "right" : "left";
  };
  /** Choose a menu item: an action that lands nowhere happens; one with targets asks for its target. */
  const chooseItem = (it: MenuItem) => {
    // Move declares the Move and opens its pool of points; Left and Right then spend them a space at a time.
    const declareMove = it.intents.find((x) => x.action.type === "declare_move");
    if (declareMove) return doIntents([declareMove]);
    const keys = [...new Set(it.intents.map((x) => x.target).filter((x): x is string => !!x))];
    // An action that lands somewhere always asks for its target, even with only one (owner, 2026-12-09: Attack "allows
    // you to select a legal target within range"); one that lands nowhere just happens.
    if (!keys.length) return doIntents(it.intents);
    setPad({ mode: "target", verb: it.verb, keys });
    // A Move starts on the nearest space ahead along the path (the way its Party walks on screen); anything else on the
    // nearest target.
    setCursor(nearestKey(keys, sel, it.verb === "Move" ? aheadOf(sel) : "next", where) ?? keys[0]!);
  };
  /** The one handler for every key and button on the table. */
  const command = (c: Command, e?: KeyboardEvent): boolean | void => {
    // All your cards (Tab), and Back closing it or the menu first: through this one handler (trigger audit,
    // 2026-12-15: a second key listener did this, and Escape then also went on to Back here).
    if (c === "cards") {
      if (!e?.repeat) setAllOpen((o) => !o);
      return;
    }
    if (c === "back") {
      // Back closes the menu and the all-cards view when either is open, and then does nothing else.
      const menuWasOpen = menuRef.current?.close() ?? false;
      if (allOpen || menuWasOpen) {
        setAllOpen(false);
        return;
      }
    }
    if (inspect) {
      if (c === "back" || c === "confirm" || c === "look") setInspect(null);
      return;
    }
    // Another pop-up (the menu's panels, a lore page) has the keys to itself.
    // A card's pop-up is for reading and leaves the keys to the board (it follows the cursor on the row board).
    if (document.querySelector('[role=dialog]:not([aria-label="Decision"]):not([data-popover])')) return false;
    // Enter or Space on a focused button elsewhere (the menu bar, a pop-up) presses that button as usual.
    const focused = document.activeElement as HTMLElement | null;
    if (c === "confirm" && focused?.matches("button, a, [role=button]") && !focused.closest('[role=menu], [role=dialog][aria-label="Decision"]')) return false;
    if (c === "zoomIn") return goStep(step.current + 1);
    if (c === "zoomOut") return goStep(step.current - 1);
    if (c === "zoomFull") return goStep(0);
    // A decision over the board: its buttons, in turn; Back sets it aside to look at the board.
    const dialog = document.querySelector<HTMLElement>('[role=dialog][aria-label="Decision"]');
    if (dialog && !peek) {
      const buttons = [...dialog.querySelectorAll<HTMLButtonElement>("button:not([disabled])")].filter((b) => b.textContent?.trim() !== "Look at the board");
      const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
      if (c === "back") return setPeek(true);
      // With nothing focused, Confirm takes the first choice in words ("Keep hand"), not a card's picture shown
      // above the choices for reading (the mulligan's hand: a keys-only pass, 2026-12-14, stalled there).
      if (c === "confirm") return void (buttons[at] ?? buttons.find((b) => b.textContent?.trim()) ?? buttons[0])?.click();
      const by = c === "up" || c === "left" || c === "prev" ? -1 : c === "down" || c === "right" || c === "next" ? 1 : 0;
      if (by && buttons.length) buttons[(Math.max(0, at) + by + buttons.length) % buttons.length]!.focus();
      return;
    }
    if (c === "endPhase") {
      const pass = all.general.find((x) => x.action.type === "pass_phase") ?? respondPass;
      return pass ? void act(pass.action) : false;
    }
    if (c === "look") {
      const id = cursor ? cardOfKey(view, cursor) : null;
      if (id) {
        setInspect(id);
        setInspectInst(cursor?.startsWith("inst:") ? cursor.slice(5) : null);
      }
      return;
    }
    // Hotkeys for the selected card (owner, 2026-12-09: "When a Card is selected add hotkeys for Move, Attack, and its
    // activated abilities"); with the cursor on a card that can act, they select it too.
    if (c === "move" || c === "attack" || c.startsWith("ability")) {
      const who = sel ?? (cursor && all.sources.has(cursor) ? cursor : null);
      if (!who || (view.moving && who !== `inst:${view.moving}`)) return;
      const list = menuItems(all.bySource.get(who) ?? []);
      const abilities = list.filter((it) => it.intents.some((x) => x.action.type === "activate"));
      const it = c === "move" ? list.find((x) => x.verb === "Move") : c === "attack" ? list.find((x) => x.verb === "Attack") : abilities[Number(c.slice(7)) - 1];
      if (!it) return;
      if (who !== sel) setSelected(who);
      chooseItem(it);
      return;
    }
    // A declared Move (owner, 2026-12-11; side to side on the one-row board, 2026-12-15): Left and Right move a planned
    // destination along the spaces the card can reach,
    // the spaces on the way highlighted in a line; Confirm walks there (the points left stay for another walk); Confirm
    // with nothing planned, or Back, stops it where it stands (Back first clears a plan).
    if (view.moving && sel === `inst:${view.moving}`) {
      const stop = all.general.concat(selIntents).find((x) => x.action.type === "end_move");
      const mi = view.inst.find((x) => x.id === view.moving);
      const steps = selIntents.flatMap((x) => (x.action.type === "move" && x.target ? [{ x, space: x.action.space, key: x.target }] : []));
      const here = mi ? (mi.space < 0 ? -1 : mi.space) : -1;
      if (c === "back") {
        if (plan !== null) return setPlan(null);
        return stop ? void act(stop.action) : undefined;
      }
      if (c === "confirm") {
        const go = plan !== null ? steps.find((t) => t.space === plan) : undefined;
        setPlan(null);
        if (go) return void act(go.x.action);
        return stop ? void act(stop.action) : undefined;
      }
      if (c !== "left" && c !== "right") return;
      if (!mi || !steps.length) return;
      // Which way is right on screen is read from the path itself: the near path runs right, the far one left.
      const lane = steps[0]!.key.split(":")[1];
      const x = (n: number) => where(`space:${lane}:${n}`)?.left ?? null;
      const x0 = x(0);
      const x1 = x(1);
      const rightIsMore = x0 !== null && x1 !== null ? x1 > x0 : mi.owner === HUMAN;
      const more = (c === "right") === rightIsMore;
      const from = plan ?? here;
      const spaces = [...new Set([...steps.map((t) => t.space), here])].sort((a, b) => a - b);
      const next = more ? spaces.find((n) => n > from) : [...spaces].reverse().find((n) => n < from);
      if (next === undefined) return;
      setPlan(next === here ? null : next);
      const key = steps.find((t) => t.space === next)?.key;
      if (key) setCursor(key);
      return;
    }
    // The menu of the selected card's actions.
    if (sel && (pad?.mode ?? "menu") === "menu") {
      const at = pad?.mode === "menu" ? pad.at : 0;
      const own = pad?.mode === "menu" ? pad.items : undefined;
      const n = Math.max(1, items.length);
      if (c === "up" || c === "prev") return setPad({ mode: "menu", at: (at - 1 + n) % n, items: own });
      if (c === "down" || c === "next") return setPad({ mode: "menu", at: (at + 1) % n, items: own });
      if (c === "confirm") return items[at] ? chooseItem(items[at]!) : undefined;
      if (c === "back") {
        if (own) return setPad(null);
        setSelected(null);
        setPad(null);
      }
      return;
    }
    // A target for the chosen action. A Move walks side to side along its path.
    if (sel && pad?.mode === "target") {
      if (c === "back") return setPad(null);
      if (c === "confirm") {
        const list = (targets.get(cursor ?? "") ?? []).filter((x) => x.verb === pad.verb);
        return list.length ? doIntents(list) : undefined;
      }
      // Left and Right go through the targets in turn (owner, 2026-12-09: "left and right arrows are for choosing
      // targets"); Up and Down go to the nearest one that way. A Move's spaces lie in a row, so Left and Right go to the
      // nearest space that way on screen (owner, 2026-12-15).
      const dir = pad.verb === "Move" ? c : c === "left" ? "prev" : c === "right" ? "next" : c;
      if (dir === "up" || dir === "down" || dir === "next" || dir === "prev") setCursor(nearestKey(pad.keys, cursor, dir, where));
      return;
    }
    // Nothing selected: the cursor goes over the cards that can act (or, when none can, every card on the board).
    if (c === "back") {
      if (peek) return setPeek(false);
      setLook(null);
      return;
    }
    if (c === "confirm") {
      if (peek) return setPeek(false);
      if (cursor?.startsWith("nav:")) return void document.querySelector<HTMLElement>(`[data-navid="${cursor.slice(4)}"]`)?.click();
      if (cursor && all.sources.has(cursor)) {
        setSelected(cursor);
        setPad({ mode: "menu", at: 0 });
        return;
      }
      // A card that cannot act now, a Sector or an opponent's card: Choose reads it up close.
      const id = cursor ? cardOfKey(view, cursor) : null;
      if (id) {
        setInspect(id);
        setInspectInst(cursor?.startsWith("inst:") ? cursor.slice(5) : null);
      }
      return;
    }
    // Nothing selected (owner, 2026-12-09: "Arrow keys are for general menu and GUI navigation when a Card is not
    // selected"): the cursor goes over the whole screen, the cards that can act and the buttons round the board.
    // Next and Previous go through the cards only.
    // The arrows reach the whole table (owner, 2026-12-10: "easily move to different areas of the board to read sectors
    // and look at opponents cards in play"): every card in play, the Sectors, the hand, and the buttons round it.
    if (c === "area") return jumpArea();
    const table = [...new Set([...document.querySelectorAll("[data-key^='inst:'], [data-key^='sector:'], [data-key^='hand:']")].map((e) => e.getAttribute("data-key")!))];
    const cards = [...(all.sources.size ? all.sources : new Set(table.filter((k) => k.startsWith("inst:"))))];
    const pool = c === "next" || c === "prev" ? cards : [...table, ...guiButtons()];
    const from = cursor && pool.includes(cursor) ? cursor : null;
    setCursor(nearestKey(pool, from, c as "up" | "down" | "left" | "right" | "next" | "prev", where));
  };
  useCommands(state.winner === null, (c, e) => (curtainFor === null ? command(c, e) : false));
  // The cursor: a ring drawn by one style rule naming its key, so the board itself is not redrawn when it moves; the
  // view scrolls to keep it in sight, and the side panel reads its card.
  useEffect(() => {
    let tag = document.getElementById("nn-cursor-style");
    if (!tag) {
      tag = document.createElement("style");
      tag.id = "nn-cursor-style";
      document.head.appendChild(tag);
    }
    pointAt(cursor?.startsWith("inst:") ? cursor.slice(5) : null);
    const sel1 = cursor ? (cursor.startsWith("nav:") ? `[data-navid="${CSS.escape(cursor.slice(4))}"]` : `[data-key="${CSS.escape(cursor)}"]`) : "";
    tag.textContent = cursor ? `${sel1}{outline:3px solid #7dd3fc;outline-offset:2px;box-shadow:0 0 0 6px rgba(125,211,252,.3)}` : "";
    // Choosing a target: the card under the cursor names what will happen to it (owner, 2026-12-10: targets chosen at
    // the slot cards, made plain).
    if (cursor && pad?.mode === "target") tag.textContent += `.nn-aiming ${sel1}.nn-tgt[data-kind="card"]::after{content:"\\25B6  ${pad.verb.toUpperCase().replace(/"/g, "")}";background:#ffe14d;}`;
    if (!cursor) return;
    if (cursor.startsWith("nav:")) {
      // A button round the board: focused, so Enter or Space presses it.
      document.querySelector<HTMLElement>(sel1)?.focus({ preventScroll: false });
      return;
    }
    if ((document.activeElement as HTMLElement | null)?.matches?.("button")) (document.activeElement as HTMLElement).blur();
    (placeOf(cursor, "card") ?? placeOf(cursor, "marker"))?.scrollIntoView({ block: "nearest", inline: "nearest" });
    setHover(cardOfKey(view, cursor));
  }, [cursor, pad?.mode === "target" ? pad.verb : ""]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => document.getElementById("nn-cursor-style")?.remove(), []);
  // The planned Move's path: the spaces from the card to the planned one, lit by one style rule (no redraw).
  useEffect(() => {
    if (!view.moving) setPlan(null);
  }, [view.moving]);
  useEffect(() => {
    let tag = document.getElementById("nn-plan-style");
    if (!tag) {
      tag = document.createElement("style");
      tag.id = "nn-plan-style";
      document.head.appendChild(tag);
    }
    const mi = view.moving ? view.inst.find((x) => x.id === view.moving) : undefined;
    const lane = mi ? selIntents.find((x) => x.action.type === "move" && x.target)?.target?.split(":")[1] : undefined;
    if (!mi || plan === null || !lane) {
      tag.textContent = "";
      return;
    }
    const here = mi.space < 0 ? -1 : mi.space;
    const dir = plan > here ? 1 : -1;
    const keys: string[] = [];
    for (let n = here + dir; dir > 0 ? n <= plan : n >= plan; n += dir) keys.push(`[data-key="${CSS.escape(`space:${lane}:${n}`)}"]`);
    tag.textContent = keys.length ? `${keys.join(",")}{background:rgba(255,225,77,.45)!important;box-shadow:0 0 0 2px #ffe14d inset!important;}` : "";
  }, [plan, view.moving]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => document.getElementById("nn-plan-style")?.remove(), []);

  // The chain: shown while anything is being responded to or waits; kept a moment after it resolves.
  const chain = useMemo(() => chainOf(view), [view]);
  const [kept, setKept] = useState<Chain | null>(null);
  const lastChain = useRef<Chain | null>(null);
  useEffect(() => {
    if (!emptyChain(chain)) {
      lastChain.current = chain;
      setKept(null);
      return;
    }
    if (lastChain.current) {
      setKept(lastChain.current);
      lastChain.current = null;
      const t = setTimeout(() => setKept(null), 1800);
      return () => clearTimeout(t);
    }
  }, [chain]);
  const respondPass = all.general.find((i) => i.action.type === "pass_combat" || i.action.type === "pass_response");

  // The last Attack's two cards wear a red ring for a moment.
  const focus = useMemo(() => {
    const f = new Set<string>();
    for (const x of m.fx) if (x.kind === "attack") {
      if (x.target) f.add(`inst:${x.target}`);
      if (x.by) f.add(`inst:${x.by}`);
    }
    return f;
  }, [m.fx]);
  const rolls = m.fx.filter((x) => x.kind === "roll");

  // Genetics on the board, and the ones to light: the card pointed at, else the one selected or looked at.
  const genesInPlay = useMemo(() => {
    const out = new Set<string>();
    for (const i of view.inst) if ((i.loc === "party" || i.loc === "nomster" || i.loc === "boss") && card(i.cardId).virtual !== "hidden") for (const g of genesOf(view, i)) out.add(g);
    return out;
  }, [view]);

  // "Your turn" / "Amos's turn", shown as a turn begins.
  const [banner, setBanner] = useState<string | null>(null);
  const lastTurn = useRef(state.turn);
  useEffect(() => {
    if (state.turn !== lastTurn.current && state.turn > 0) {
      lastTurn.current = state.turn;
      setBanner(state.turn === 1 ? "Fight!" : state.active === HUMAN ? "Your hunt!" : `${state.players[state.active]!.name}'s hunt!`);
    }
  }, [state.turn, state.active, state.players]); // eslint-disable-line react-hooks/exhaustive-deps -- HUMAN is the current viewer seat; listing it would retrigger the turn banner mid-turn
  // The banner leaves on its own clock: a timer in the effect above was cancelled by every board change, which left
  // the finished banner standing (invisible) and the next turns' banners never animating.
  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), 1400);
    return () => clearTimeout(t);
  }, [banner]);

  const owner = turnOwner(state);
  // Hot-seat: the next decision is the other person's, and it is a real choice (a lone pass plays itself).
  const lonePass = legal.length === 1 && (legal[0]!.type === "pass_combat" || legal[0]!.type === "pass_response");
  const curtainFor = hotseat && m.turnOf !== null && m.turnOf !== viewer && !lonePass && state.winner === null ? m.turnOf : null;
  useFlip(matsRef, view, anim);
  // The stage: where the fighting is, the song and its backdrop, the music, the shake (useStage.ts).
  const { place, song, backdropRegion, backdropSector } = useStage({ view, state, stage, fx: m.fx, anim, boardRef });
  // Where each card stood, for the next frame's KO animations; a Boss's attack, or a quake, shakes the board. Read once
  // per board change, not on every redraw: each read makes the browser lay the page out again.
  useLayoutEffect(() => {
    rememberPlaces();
  }, [view]);
  const [showPlaylist, setShowPlaylist] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const [fullView, setFullView] = useState<string | null>(null);
  const [loreOpen, setLoreOpen] = useState<string | null>(null);
  // The menu keeps whether it is open and its sound sliders to itself (TableMenu.tsx); the table hands it what its
  // entries do, read at the click.
  const menuRef = useRef<MenuHandle>(null);
  // All your cards at once (playtester, 2026-12-08): held open with Tab, or toggled from the CARDS button.
  const [allOpen, setAllOpen] = useState(false);
  const litInst = sel?.startsWith("inst:") ? view.inst.find((i) => i.id === sel.slice(5)) : look?.instId ? view.inst.find((i) => i.id === look.instId) : undefined;
  const lit = new Set<string>(hover ? card(hover).genetics : litInst ? genesOf(view, litInst) : look ? card(look.cardId).genetics : []);
  const me = view.players[HUMAN]!;
  // The lesson's coach, step by step; each step ticks when the board shows it done.
  const coachBox = coach
    ? (() => {
        const done = coach.steps.map((st) => st.done(view, m.history));
        const at = done.findIndex((d) => !d);
        return (
          <div className="nn-panel nn-hot p-3 text-sm" aria-label="Tutorial" aria-live="polite">
            <div className="flex items-center justify-between gap-2">
              <p className="nn-pixel nn-neon-acid !text-[9px]">{coach.title}</p>
              <span className="flex gap-1" aria-label={`${done.filter(Boolean).length} of ${done.length} done`}>
                {done.map((d, k) => (
                  <span key={k} className={`nn-pixel flex h-4 w-4 items-center justify-center !text-[9px] ${d ? "bg-[#8bd448] text-[#06120d]" : k === at ? "bg-[#f3973a] text-[#06120d]" : "bg-[#17203a] text-muted"}`}>
                    {d ? "✓" : k + 1}
                  </span>
                ))}
              </span>
            </div>
            {at === 0 && <p className="mt-1 text-[13px] leading-snug text-[#c9c2dd]">{coach.intro}</p>}
            {at >= 0 ? <p className="mt-1.5 text-[15px] leading-snug text-[#f4ead2]">{coach.steps[at]!.text}</p> : <p className="mt-1.5 text-[15px] text-[#f2c47a]">{coach.outro}</p>}
          </div>
        );
      })()
    : null;
  const myBoss = view.inst.find((i) => i.loc === "boss" && i.owner === HUMAN);
  const pass = all.general.find((i) => i.action.type === "pass_phase");
  // Why the phase cannot end yet: a Champion Called this turn still waits on the Entrance.
  const waiting = view.inst.find((i) => i.owner === HUMAN && i.loc === "party" && i.space === -1 && i.enteredThisTurn);
  // Or the Ally acting this turn has spent its AP: it must Rest before play moves on.
  const tired = view.activeAlly ? view.inst.find((i) => i.id === view.activeAlly && !i.resting && (i.ap <= 0 || i.loc === "boss")) : undefined;
  const restIt = tired ? all.bySource.get(`inst:${tired.id}`)?.find((i) => i.action.type === "rest") : undefined;
  const blocker = waiting
    ? `Move ${card(waiting.cardId).name} off the Entrance first.`
    : tired
      ? `${card(tired.cardId).name} has used its AP: Rest it before moving on.`
      : state.moving
        ? "Finish the Move first."
        : null;
  // Setup steps and other moments with no card to start from (Response passes live on the chain).
  const generals = all.general.filter((i) => i.action.type !== "pass_phase" && i !== respondPass);
  const front = view.queue[0]?.who === HUMAN ? view.queue[0] : null;
  const selCard = sel?.startsWith("hand:")
    ? sel.slice(5)
    : sel?.startsWith("inst:")
      ? view.inst.find((i) => i.id === sel.slice(5))?.cardId
      : sel?.startsWith("sector:")
        ? view.players[Number(sel.split(":")[1]) as 0 | 1]!.sectors[Number(sel.split(":")[2])]
        : undefined;

  // The keys as they are bound on this device, for the caps on the controls and the hints line.
  const [binds, setBinds] = useState(DEFAULT_BINDINGS);
  useEffect(() => {
    // As the keys themselves do (useCommands): read now, and again whenever Controls saves a binding.
    const read = () => setBinds(loadBindings());
    read();
    window.addEventListener("nn-input", read);
    return () => window.removeEventListener("nn-input", read);
  }, []);
  // The device last used: a controller press turns every cap and hint to its buttons, a key press back.
  const device = useDevice();
  const cap = (c: Command) => capOf(binds, c, device);
  const onPad = device === "pad";
  const deciding = (front || generals.length > 0) && state.winner === null;
  const hintMode: HintMode =
    deciding && !peek ? "decision"
    : deciding ? "peek"
    : view.moving && sel === `inst:${view.moving}` ? "moving"
    : pad?.mode === "target" ? "target"
    : sel ? "menu"
    : mine ? "idle"
    : "waiting";
  // Moving on: Next phase, what blocks it, the Rest a spent card needs (beside the board on a wide screen, in the bottom
  // row on a phone).
  const controls = (
    <>
      {pass && (
        <Button onClick={() => (act(pass.action), setSelected(null))} title="Pass the phase">
          {state.phase === "last_call" || state.phase === "end" ? "End turn" : "Next phase"} →
          <Key k={cap("endPhase")} pad={onPad} />
        </Button>
      )}
      {!mine && state.winner === null && <p className="nn-blink nn-neon-pink text-center text-xs">{state.players[decider(state)]!.name.toUpperCase()} IS PLAYING…</p>}
      {mine && !pass && !front && !state.window && !state.combat && blocker && <p className="text-center text-xs text-amber-200">{blocker}</p>}
      {mine && !pass && restIt && (
        <Button onClick={() => (act(restIt.action), setSelected(null))}>Rest {card(tired!.cardId).name}</Button>
      )}
    </>
  );

  // What the menu's entries do, read by the menu at the click (TableMenu.tsx): set anew each redraw, in a ref the
  // menu is handed once, so the menu itself is redrawn only when one of its own props changes.
  const menuActs = useRef<MenuActs>(null as unknown as MenuActs);
  menuActs.current = {
    level: chooseLevel,
    speed: () => m.setSpeed(m.speed === 1 ? 2 : m.speed === 2 ? 0.5 : 1),
    lore: () => setLoreOpen(LORE[0]!.slug),
    controls: () => setShowControls(true),
    playlist: () => setShowPlaylist(true),
    anim: toggleAnim,
    boardSpeed: setBoardSpeed,
    save: () => {
      const r = matchRecord(m.start, m.history, `${state.players[0]!.name} v ${state.players[1]!.name}, turn ${state.turn}`);
      keepMatch(r);
      downloadMatch(r);
      // Also kept to train the AI from (the person's seat teaches; at one screen, both).
      if (DEV_TOOLS) addTrainingGame(m.start, m.history, hotseat ? [0, 1] : [HUMAN], r.title);
    },
    debug: () => setDebug((v) => !v),
    newGame: onNewGame,
  };

  return (
    <>
    <div
      className={`nn-retro flex h-dvh flex-col overflow-clip ${anim ? "" : "nn-still"}`}
      onContextMenu={(e) => {
        // Right-click closes what a click opened (owner, 2026-12-05): the card read up close, a card's pop-up, a
        // selection and its menu, the decision pop-up (set aside to see the board), the phone's side panel.
        if ((e.target as Element).closest("input, textarea, select")) return;
        e.preventDefault();
        if ("played" in m && m.played) m.dismissPlayed();
        else if (inspect) setInspect(null);
        else if (look || sel) {
          setLook(null);
          setSelected(null);
          setPad(null);
        } else if (panel) setPanel(false);
        else setPeek(true);
      }}
    >
      <RegionBackdrop region={backdropRegion} sector={backdropSector} />
      {state.winner !== null && !overShut && !coach && (
        <GameOver
          won={hotseat || state.winner === HUMAN}
          headline={hotseat ? `${state.players[state.winner]!.name.toUpperCase()} WINS!` : state.winner === HUMAN ? "HUNT COMPLETE!" : "GAME OVER"}
          sub={logTail(state, HUMAN, 1)[0]}
          onAgain={onNewGame}
          againLabel={remote ? "LOBBY" : "YES"}
          replay={savedEnd}
          onLook={() => setOverShut(true)}
        />
      )}
      {showPlaylist && <PlaylistPanel onClose={() => setShowPlaylist(false)} />}
      {showControls && <ControlsPanel onClose={() => setShowControls(false)} />}
      {allOpen && (
        <AllCards
          inPlay={view.inst.filter((i) => i.owner === HUMAN && (i.loc === "party" || i.loc === "nomster" || i.loc === "boss" || i.loc === "relic"))}
          hand={me.hand}
          heartsOf={(i) => heartsLeft(view, i)}
          onRead={(id) => (setAllOpen(false), setInspect(id), setInspectInst(null))}
          onClose={() => setAllOpen(false)}
        />
      )}
      {loreOpen && (
        <Popup label="Lore book" onClose={() => setLoreOpen(null)} className="relative mx-auto flex h-[92dvh] w-full max-w-6xl">
          <LoreBook initial={loreOpen} onClose={() => setLoreOpen(null)} />
          <button type="button" onClick={() => setLoreOpen(null)} className="nn-pixel absolute right-2 top-2 !text-[10px] hover:text-[#f3973a]" aria-label="Close the lore book">
            ✕
          </button>
        </Popup>
      )}
      {fullView && fullArt(CARD_BY_ID[fullView]) && (
        <Popup label={`Full art: ${CARD_BY_ID[fullView]!.name}`} onClose={() => setFullView(null)} dim="bg-black/80" className="flex flex-col items-center gap-2">
          <img src={fullArt(CARD_BY_ID[fullView])!.src} alt={CARD_BY_ID[fullView]!.name} className="max-h-[86dvh] max-w-full rounded-[12px] shadow-[0_0_40px_rgba(243,151,58,0.5)]" />
          <p className="nn-pixel !text-[10px] text-[#f4ead2]">
            {(CARD_BY_ID[fullView]!.label ?? CARD_BY_ID[fullView]!.name).toUpperCase()} · ART BY {fullArt(CARD_BY_ID[fullView])!.artist.toUpperCase()}
          </p>
        </Popup>
      )}
      <div className="nn-crt" aria-hidden />
      {/* P1: between two people at one screen, a curtain hides the table until the next player is looking. */}
      {curtainFor !== null && (
        <div className="fixed inset-0 z-[70] flex flex-col items-center justify-center gap-6 bg-[#0a1f14] p-6 text-center">
          <p className="nn-pixel nn-neon-acid !text-[14px]">PASS THE DEVICE</p>
          <p className="text-2xl">to {state.players[curtainFor]!.name}</p>
          <Button onClick={() => setViewer(curtainFor)}>I'm {state.players[curtainFor]!.name}: show my hand</Button>
        </div>
      )}
      {/* One slim bar (owner, 2026-12-05: "all of this needs to be condensed so the top area can go to the playmat"): the
          other explorer's counts and Boss on one line, Pause, and everything else under Menu. */}
      {/* No bar over the board (owner, 2026-12-14: "clean up the board GUI so that it optimizes the board state as the
          priority for visuals"): the opponent's counts and Boss are on the board beside their Boss, the menus in the box
          at the bottom right. */}

      <div
        className="nn-layer grid min-h-0 flex-1 grid-cols-1 gap-2 p-1 sm:p-2 lg:grid-cols-[minmax(0,1fr)_clamp(320px,24vw,400px)] lg:grid-rows-[auto_minmax(170px,1fr)]"
      >
        {/* Along the bottom (owner, 2026-12-14: "move hand back to the bottom screen"): the explorer's Boss, counts and
            moving on, then the hand as faces side by side; the turn and the log beside it (the aside, below). */}
        <div className="hidden min-h-0 gap-2 lg:col-start-1 lg:row-start-2 lg:flex lg:h-full lg:min-h-0">
          <div className="flex w-[240px] shrink-0 flex-col gap-1 overflow-y-auto">
            {myBoss && <BossBar big name={card(myBoss.cardId).name} left={heartsLeft(view, myBoss)} max={stat(view, myBoss, "hearts")} />}
            <Seat big hand={me.hand.length} name={me.name} xp={me.xp} dp={me.dpFree} deck={me.deck.length} discard={me.discard.length} boss={myBoss ? heartsLeft(view, myBoss) : null} active={owner === HUMAN && state.winner === null} />
          </div>
          <div className="nn-panel flex min-h-0 min-w-0 flex-1 flex-col p-2">
            <div className="mb-1.5 flex items-center gap-x-4">
              <p className="nn-plate nn-pixel shrink-0 !text-[11px] text-[#f2c47a]">YOUR HAND · {me.hand.length}</p>
              {/* No hints once the match is over: the keys are off then. */}
              {state.winner === null && <KeyHints mode={hintMode} binds={binds} device={device} />}
            </div>
            <div className="min-h-0 flex-1 overflow-x-auto overflow-y-hidden">
              <HandList row cards={me.hand} sources={all.sources} selected={sel} onKey={onKey} onInspect={onLook} />
            </div>
          </div>
        </div>
        {/* The board, the full width, in one row (RowBoard.tsx). */}
        {/* The board first (owner, 2026-12-14: "optimizes the board state as the priority for visuals"): its own shape across
            the full width, as tall as that makes it (up to the window less the bottom row's least); the bottom row takes
            the rest. */}
        <div className="relative min-h-0 w-full lg:col-span-2 lg:row-start-1 lg:max-h-[calc(100dvh-196px)]" style={{ aspectRatio: rowRatioRef.current }}>
        <div ref={boardRef} style={{ scrollbarGutter: "stable both-edges" }} className="nn-board absolute inset-0 flex overflow-auto" aria-label="The board: + and - zoom in steps, the wheel scrolls">
          {/* The board is laid out once, at its base size, and a zoom only scales the picture (owner, 2026-12-09: "the board
              shouldn't actually be changing size and being redrawn when you zoom"); the frame around it takes the zoomed
              size so the view scrolls over it. Its scale and the frame's size are set directly (applyZoom), not here. */}
          <div ref={sizerRef} className="relative m-auto shrink-0">
            <div ref={matsRef} style={{ width: fitW || undefined, transformOrigin: "0 0" }} className={`nn-mats absolute left-0 top-0 flex flex-col gap-1 ${(fitW * committed.current * 75) / boardUnits >= 150 ? "nn-zin" : ""} ${step.current === 0 ? "nn-zfull" : ""} ${(fitW * committed.current) / boardUnits >= 4.5 ? "nn-zread" : ""} ${pad?.mode === "target" ? "nn-aiming" : ""}`}>
              <RowBoard state={view} near={HUMAN} onInspect={stableLook} pick={pick} fx={m.fx} focus={focus} />
            </div>
          </div>
        </div>
          {/* An Event just played: its face, large, over the board for a moment (owner, 2026-12-05). */}
          {"played" in m && m.played && (
            <div key={m.played.key} className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center" role="status" aria-live="polite">
              <div className="nn-played pointer-events-auto flex flex-col items-center gap-2" onClick={m.dismissPlayed} title="Click to close">
                <p className="nn-burst -rotate-3">
                  <span className="nn-shout block text-center text-[clamp(22px,3vw,34px)]">
                    {(state.players[m.played.who]?.name ?? "").toUpperCase()} PLAYS
                    <br />
                    {(card(m.played.cardId).label ?? card(m.played.cardId).name).toUpperCase()}!
                  </span>
                </p>
                <img src={cardImage(card(m.played.cardId), "md")} alt={card(m.played.cardId).label ?? card(m.played.cardId).name} className="w-[min(300px,60vw)] rounded-[12px] shadow-[0_0_40px_rgba(243,151,58,0.7)] ring-4 ring-[#f3973a]" draggable={false} />
              </div>
            </div>
          )}
          {rolls.length > 0 && (
            <div className="pointer-events-none absolute right-4 top-1/2 z-20 flex -translate-y-1/2 flex-col gap-2">
              {rolls.map((r) => (
                <span key={r.key} className="flex h-14 w-14 animate-[nn-roll_0.5s_ease-out] items-center justify-center rounded-[10px] border-2 border-black bg-white text-3xl font-bold text-black shadow-2xl">
                  {r.amount}
                </span>
              ))}
            </div>
          )}
          {/* The stage: the region where the fighting is, named like an arcade level. */}
          {/* Beside the board where there is room (it would cover the far Boss on the mat); on a small screen the backdrop says it. */}
          <div className="nn-panel pointer-events-none absolute left-2 top-2 z-10 hidden max-w-[240px] px-3 py-1">
            <p className="nn-pixel nn-neon-acid !text-[9px]">STAGE ▸ {REGION.get(place.region)!.name.toUpperCase()}</p>
            {place.sector && <p className="text-[11px] leading-none text-muted">{place.sector}</p>}
          </div>
          {/* The lesson's coach on a small screen, over the board; on a wide one it heads the side panel instead, so it
              covers nothing (owner, 2026-12-08: "the tutorials are broken and don't display properly"). */}
          {coach && <div className="absolute bottom-2 left-2 z-20 w-[min(300px,70vw)] lg:hidden">{coachBox}</div>}
          {/* The chain: what is being responded to, the Responses on it, the triggers waiting. */}
          {(!emptyChain(chain) || kept) && state.winner === null && (
            <div className="absolute left-2 top-2 z-20 lg:hidden max-sm:bottom-1 max-sm:left-1 max-sm:top-auto max-sm:origin-bottom-left max-sm:scale-[0.62]">
              <ChainView
                chain={emptyChain(chain) ? kept! : chain}
                resolved={emptyChain(chain)}
                names={[state.players[0]!.name, state.players[1]!.name]}
                human={HUMAN}
                myChance={mine && !!respondPass}
                onPass={respondPass ? () => act(respondPass.action) : undefined}
                passLabel="Pass (no Response)"
              />
            </div>
          )}
          {/* A decision: over the board, with the cards it names. It can be set aside to look at the board. */}
          {(front || generals.length > 0) && state.winner === null && !peek && (
            <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-4">
              <div className={`nn-panel nn-hot flex max-h-full ${state.phase === "mulligan" || front?.options.some((o) => typeof o.value === "string" && (CARD_BY_ID[o.value] || view.inst.some((i) => i.id === o.value))) ? "w-[min(1200px,100%)]" : "w-[min(640px,100%)]"} flex-col gap-2 overflow-hidden p-5`} role="dialog" aria-label="Decision">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-base font-medium nn-neon-acid">{front ? front.prompt : generalPrompt(state)}</p>
                  <button type="button" onClick={() => setPeek(true)} className="shrink-0 text-xs text-muted underline">
                    Look at the board
                  </button>
                </div>
                {front ? (
                  <div className="flex min-h-0 flex-wrap justify-center gap-2 overflow-auto">
                    {front.options.map((o, k) => {
                      const v = typeof o.value === "string" ? o.value : null;
                      const face = v && CARD_BY_ID[v] ? v : v ? view.inst.find((i) => i.id === v)?.cardId : undefined;
                      const art = face ? cardImage(CARD_BY_ID[face], "md") || undefined : undefined;
                      return (
                        <button
                          key={k}
                          type="button"
                          onClick={() => act({ type: "choose", index: k })}
                          className={`flex flex-col items-center gap-1 rounded-[10px] border border-line bg-raised p-2 text-center text-sm hover:border-sky-300 hover:bg-sky-300/10 ${art ? "w-[clamp(104px,min(15vw,calc((100dvh-300px)*0.357)),240px)]" : "min-w-[120px]"}`}
                        >
                          {/* Large enough to read (owner, 2026-12-09: "the opening hand displays too small, you can't read your
                              cards. The same for mulligan"). */}
                          {art ? <img src={art} alt="" className="aspect-[5/7] w-full rounded-[8px] object-cover shadow" /> : null}
                          <span>{o.label}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <>
                  {/* The hand to keep or not, in the decision itself (owner, 2026-12-05: "I did not get a new hand or the
                      option to keep"), and why Keep is missing when it is (no card that can start). */}
                  {state.phase === "mulligan" && (
                    <div className="flex min-h-0 flex-1 flex-col gap-2">
                      <p className="text-[13px] text-muted">
                        {me.mulligans ? `Mulligans so far: ${me.mulligans}. ` : ""}Your hand of {me.hand.length}:
                      </p>
                      {/* Large enough to read (owner, 2026-12-09: "the opening hand displays too small, you can't read your
                          cards"); a click shows the card whole. */}
                      <div className="mx-auto flex min-h-0 max-w-[1040px] flex-1 flex-wrap content-start justify-center gap-2 overflow-auto" aria-label="Your hand">
                        {me.hand.map((id, k) => (
                          <button key={`${id}#${k}`} type="button" onClick={() => onLook(id)} className="w-[clamp(104px,min(15vw,calc((100dvh-300px)*0.357)),240px)] rounded-[8px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300" title={`${card(id).label ?? card(id).name}: click to read it whole`}>
                            <img src={cardImage(CARD_BY_ID[id]!, "md")} alt={card(id).label ?? card(id).name} className="aspect-[5/7] w-full rounded-[8px] object-cover shadow" />
                          </button>
                        ))}
                      </div>
                      {!generals.some((g) => g.action.type === "keep_hand") && (
                        <p className="text-[13px] text-[#ffb08a]">No Champion or Pathfinder in this hand, so it cannot be kept: one must start in your Party. Mulligan to draw again.</p>
                      )}
                      <p className="text-[12px] text-muted">A Mulligan shuffles this hand back, draws 8, then puts {(me.mulligans ?? 0) + 1} card{(me.mulligans ?? 0) ? "s" : ""} of your choice on the bottom of the deck.</p>
                    </div>
                  )}
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {generals.map((g, k) => (
                      <Button key={k} variant={/^Pass|Mulligan/.test(g.label) ? "ghost" : "primary"} onClick={() => act(g.action)}>
                        {g.label}
                      </Button>
                    ))}
                  </div>
                  </>
                )}
              </div>
            </div>
          )}
          {(front || generals.length > 0) && peek && (
            <button type="button" onClick={() => setPeek(false)} className="absolute bottom-3 left-1/2 z-30 -translate-x-1/2 rounded-full bg-sky-300 px-4 py-2 text-sm font-semibold text-black shadow-2xl">
              Back to the decision
            </button>
          )}
          {banner && (
            <div className="pointer-events-none absolute inset-x-0 top-1/2 z-40 flex -translate-y-1/2 justify-center">
              {/* A comic burst (owner, 2026-12-05: the GUI in NomNom's vibe): the hunters' world, shouted. */}
              <span key={`${state.turn}-${banner}`} className="nn-burst animate-[nn-float_1.3s_ease-out_forwards]">
                <span className="nn-shout block text-[clamp(34px,6vw,72px)]">{banner.toUpperCase()}</span>
              </span>
            </div>
          )}
        </div>

        {/* The side panel: phase, what the selected card can do, decisions, the play. */}
        {/* On a wide screen a column beside the board; on a phone a sheet opened from the hand row ("Log"). */}
        <aside className={`nn-panel relative min-h-0 flex-col gap-2 overflow-hidden p-3 lg:static lg:z-auto lg:col-start-2 lg:row-start-2 lg:flex lg:h-full lg:min-h-0 lg:overflow-y-auto ${panel ? "fixed inset-x-2 bottom-[clamp(170px,26dvh,190px)] top-16 z-40 flex" : "hidden"}`}>
          {/* The one box for the menus and help (owner, 2026-12-14: "Work the menus and help boxes into one box on the
              bottom right side of the screen"): the menu and its buttons, moving on, the zoom and the area jumps, then
              the turn, the lesson's coach and the play. */}
          {/* A lesson's coach first, where it is read (sandbox-wide passes, 2026-12-14: it sat under the fold). */}
          {coach && <div className="hidden shrink-0 lg:block">{coachBox}</div>}
          <div className="nn-ctl hidden shrink-0 flex-col gap-1.5 lg:flex">
        <div className="flex flex-wrap items-center gap-1">
          {remote ? (
            <span className={`nn-pixel px-1 !text-[9px] ${remote.opponentOnline ? "text-[#8bd448]" : "nn-blink text-[#ff5d8f]"}`} title="Is the other explorer connected?">
              {remote.opponentOnline ? "ONLINE" : "FOE AWAY"}
            </span>
          ) : (
            <Button variant="ghost" className="!py-1" onClick={() => m.setPaused(!m.paused)} title="Pause the opponent">
              {m.paused ? "Resume" : "Pause"}
            </Button>
          )}
          <span className="relative">
            <Button variant="ghost" className="!py-1" onClick={() => setAllOpen((v) => !v)} aria-pressed={allOpen} title="All your cards at once, large (Tab)">
              Cards
              <Key k={cap("cards")} pad={onPad} />
            </Button>
            <TableMenu ref={menuRef} acts={menuActs} hotseat={hotseat} remote={!!remote} level={level} speed={m.speed} songName={song !== null ? (SONGS[song]?.name ?? "") : ""} anim={anim} boardSpeed={boardSpeed} />
          </span>
        </div>
            <div className="flex flex-col gap-1">{controls}</div>
          <div className="flex flex-wrap items-center gap-1" aria-label="Zoom">
            <button type="button" className="nn-pixel h-8 w-8 bg-[#17203a] !text-[14px] text-[#f4ead2] hover:bg-[#f3973a] hover:text-black" onClick={() => goStep(step.current - 1)} title="Zoom out a step (-)" aria-label="Zoom out">
              −
            </button>
            <button type="button" className="nn-pixel h-8 min-w-[64px] bg-[#17203a] px-1 !text-[11px] text-[#f4ead2] hover:bg-[#f3973a] hover:text-black" onClick={() => goStep(0)} title="The whole board (0)" aria-label="The whole board">
              <span ref={zoomLabel}>FULL</span>
              <Key k={cap("zoomFull")} pad={onPad} />
            </button>
            <button type="button" className="nn-pixel h-8 w-8 bg-[#17203a] !text-[14px] text-[#f4ead2] hover:bg-[#f3973a] hover:text-black" onClick={() => goStep(step.current + 1)} title="Zoom in a step (+)" aria-label="Zoom in">
              +
            </button>
            <button
              type="button"
              className={`nn-pixel h-8 px-2 !text-[11px] hover:bg-[#f3973a] hover:text-black ${follow ? "bg-[#1f6b12] text-[#efffe0]" : "bg-[#17203a] text-[#f4ead2]"}`}
              onClick={toggleFollow}
              aria-pressed={follow}
              title="Follow: while zoomed in, keep what the other side does in view"
            >
              FOLLOW
            </button>
            <button
              type="button"
              className={`nn-pixel h-8 px-2 !text-[11px] hover:bg-[#f3973a] hover:text-black ${hoverInfo ? "bg-[#1f6b12] text-[#efffe0]" : "bg-[#17203a] text-[#f4ead2]"}`}
              onClick={toggleHoverInfo}
              aria-pressed={hoverInfo}
              title="Card info: show a card's pop-up while the pointer is on its face"
            >
              INFO
            </button>
          </div>
          {/* The area jump (owner, 2026-12-10: "a button to quick toggle between field sections and your hand"): the
              cursor goes to the first card there and the side panel reads it; T or the left stick click does the same. */}
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Jump to an area (T)">
            <Key k={cap("area")} pad={onPad} />
            {AREAS.map((a) => {
              const on = areaOf(cursor, isMine) === a.id;
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => jumpArea(a.id)}
                  aria-pressed={on}
                  title={`Jump to ${a.id === "mine" ? "your cards in play" : a.id === "theirs" ? "their cards in play" : a.id === "hand" ? "your hand" : "the Sectors"} (T goes through them in turn)`}
                  className={`nn-pixel h-8 px-1 !text-[11px] hover:bg-[#28357a] hover:text-[#ffe14d] ${on ? "bg-[#ffe14d] text-[#04060d]" : "bg-[#17203a] text-[#f4ead2]"}`}
                >
                  {a.name}
                </button>
              );
            })}
          </div>
          </div>
          {/* A card is read in its pop-up (owner, 2026-12-14: "the help and card info menu a pop up when you hover over
              card faces"). */}
          <div>
            <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-[13px] uppercase tracking-wide text-muted">
              <span>
                Turn {state.turn || "–"} · {state.winner !== null ? "game over" : owner === HUMAN ? "your turn" : `${state.players[owner]!.name}'s turn`}
              </span>
              {/* Where the fighting is, beside the turn (it had a line of its own, under the fold at 900px). */}
              <span className="nn-neon-acid" title={place.sector ?? undefined}>
                {REGION.get(place.region)!.name}
              </span>
            </p>
            <div className="mt-1 grid grid-cols-3 gap-0.5">
              {PHASES.map((p) => (
                <span
                  key={p.id}
                  title={p.label}
                  className={`nn-pixel flex-1 truncate px-0 py-1 text-center !text-[11px] ${state.phase === p.id ? "bg-[#8bd448] text-[#06120d] shadow-[0_0_10px_rgba(139,212,72,0.8)]" : "bg-[#0f1730] text-muted"}`}
                >
                  {p.label}
                </span>
              ))}
            </div>
            {(!emptyChain(chain) || kept) && state.winner === null && (
              <div className="mt-2 hidden lg:block">
                <ChainView
                  chain={emptyChain(chain) ? kept! : chain}
                  resolved={emptyChain(chain)}
                  names={[state.players[0]!.name, state.players[1]!.name]}
                  human={HUMAN}
                  myChance={mine && !!respondPass}
                  onPass={respondPass ? () => act(respondPass.action) : undefined}
                  passLabel="Pass (no Response)"
                />
              </div>
            )}
            {mine && owner === HUMAN && emptyChain(chain) && HINT[state.phase] && !front && <p className="mt-1 text-[13px] text-muted">{HINT[state.phase]}</p>}
          </div>

          {state.winner !== null && (
            <div className="nn-panel nn-hot p-3 text-center">
              <p className="nn-burst mx-auto inline-block">
                <span className="nn-shout block text-[34px]">{state.winner === HUMAN ? "HUNT COMPLETE!" : "GAME OVER"}</span>
              </p>
              {state.winner === HUMAN && <p className="nn-pixel nn-neon-acid mt-1 !text-[11px]">YOU WIN!</p>}
              {state.winner !== HUMAN && <p className="mt-1 text-sm">{state.players[state.winner]!.name} wins.</p>}
              <p className="mt-1 text-xs text-muted">{logTail(state, HUMAN, 1)[0]}</p>
              {DEV_TOOLS && recorded && (
                <p className="mt-1 text-[11px] text-[#8bd448]">
                  Kept for training the AI (<a href="/train" className="underline">Train</a>).
                </p>
              )}
              <p className="nn-pixel mt-2 !text-[9px] text-[#f2c47a]">CONTINUE?</p>
              <Button className="mt-1 w-full" onClick={onNewGame}>
                {remote ? "Back to the lobby" : "New game"}
              </Button>
            </div>
          )}

          {mine && state.phase === "starter" && <p className="text-xs text-sky-200">Tap a glowing card in your hand to start with it.</p>}

          {/* The play so far, newest first. */}
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="mb-1 flex items-center gap-1" role="tablist" aria-label="What the list shows">
              {(
                [
                  ["play", "Play"],
                  ["log", "Full log"],
                  ["genes", view.stage && view.stage < 3 ? "Rules" : "Genes"],
                  ...(DEV_TOOLS && !hotseat && !remote ? ([["ai", "AI log"]] as const) : []),
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={logMode === id}
                  onClick={() => setLogMode(id)}
                  className={`nn-pixel px-2 py-1.5 !text-[9px] ${logMode === id ? "bg-[#f3973a] text-[#06120d]" : "bg-[#17203a] text-muted"}`}
                >
                  {label.toUpperCase()}
                </button>
              ))}
              {DEV_TOOLS && logMode === "ai" && ("aiLog" in m && m.aiLog.current) && (
                <span className="ml-auto flex gap-2">
                  <button type="button" className="text-[10px] text-muted underline" onClick={() => { const l = "aiLog" in m ? m.aiLog.current : null; if (!l) return; downloadText(`nomnom-ai-log ${l.title}.md`, l.text()); }} title="Save this match's full AI log (every move, why, and the game's lines) as a text file">
                    Save
                  </button>
                  <a href="/ai-logs" target="_blank" rel="noreferrer" className="text-[10px] text-muted underline" title="Every match's AI log, kept on this device">
                    All logs
                  </a>
                </span>
              )}
            </div>
            {logMode === "genes" ? (
              <div className="min-h-0 flex-1 overflow-auto">
                {view.stage && view.stage < 3 ? (
                  <div className="p-1 text-[13px] leading-snug" aria-label="Rules in this match">
                    <p className="nn-pixel nn-neon-acid !text-[10px]">RULES · {STAGE_NAME[view.stage].toUpperCase()}</p>
                    <p className="mt-1.5">Genetics are off: cards have no Genes{view.stage === 1 ? ", and Sectors have no effects (each is just its spaces)" : ""}.</p>
                    <p className="mt-1 text-muted">{view.stage === 1 ? "Move, Attack, Rest, Call, Level up, Items, Events and card text." : "Sector effects are on: tap a Sector to read what it does to its Locals."}</p>
                  </div>
                ) : (
                  <GeneStrip inPlay={genesInPlay} lit={lit} />
                )}
              </div>
            ) : DEV_TOOLS && logMode === "ai" ? (
              <ul className="min-h-0 flex-1 overflow-auto text-[13px]" aria-label="The AI's decisions and why">
                {m.notes.length === 0 && <li className="py-1 text-muted">The AI's moves will show here, each with why it made it and what it passed over.</li>}
                {[...m.notes].reverse().map((n, k) => (
                  <li key={m.notes.length - k} className="border-b border-line/50 py-1">
                    <p>
                      <span className="text-muted">T{n.turn} · </span>
                      <span className="font-semibold text-red-200">{n.did}</span>
                    </p>
                    <ul className="ml-2 text-[12px] leading-snug">
                      {n.why.map((w) => (
                        <li key={w}>• {w}</li>
                      ))}
                      {n.next && <li className="text-[#8bd448]">→ Then: {n.next}</li>}
                      {n.passed.length > 0 && <li className="text-muted">Passed over: {n.passed.map((p) => `${p.did} (${p.by > 0.05 ? `−${p.by}` : "as good"})`).join("; ")}</li>}
                    </ul>
                  </li>
                ))}
              </ul>
            ) : (
            <ul className="min-h-0 flex-1 overflow-auto text-[13px] leading-snug">
              {(showLog ? logTail(state, HUMAN, 80).reverse().map((t, k) => ({ key: k, who: null as 0 | 1 | null, text: t })) : [...m.beats].reverse()).map((b) => (
                <li key={b.key} className={`border-b border-line/50 py-0.5 ${b.who === HUMAN ? "text-sky-200" : b.who === null ? "text-muted" : "text-red-200"}`}>
                  {b.who !== null && <span className="font-semibold">{state.players[b.who]!.name}: </span>}
                  {b.text}
                </li>
              ))}
            </ul>
            )}
          </div>
        </aside>
      </div>

      {/* The human: counts, hand, and moving on. */}
      {/* On a phone two rows: the counts and the buttons, then the hand across the width. Wider, one row. */}
      <footer className="nn-layer flex lg:hidden h-[clamp(170px,26dvh,190px)] flex-col gap-1 border-t-[3px] border-[#f3973a] bg-gradient-to-b from-[#0f1730]/40 to-[#0f1730]/85 px-2 pb-2 pt-1 shadow-[0_-3px_0_#06120d] sm:h-[clamp(120px,20dvh,190px)] sm:flex-row sm:items-end sm:gap-3 sm:px-3 sm:pt-0">
        <div className="flex items-start gap-1.5 sm:contents">
        <div className="relative z-20 flex shrink-0 flex-col gap-1 sm:order-1">
          {myBoss && <BossBar narrowHide name={card(myBoss.cardId).name} left={heartsLeft(view, myBoss)} max={stat(view, myBoss, "hearts")} />}
          <Seat name={me.name} xp={me.xp} dp={me.dpFree} deck={me.deck.length} discard={me.discard.length} boss={myBoss ? heartsLeft(view, myBoss) : null} active={owner === HUMAN && state.winner === null} />
        </div>
        <div className="relative z-20 ml-auto flex w-32 shrink-0 flex-col gap-1 sm:order-3 sm:ml-0 sm:w-36 sm:pb-2">
          <div className="flex gap-1 lg:hidden">
            <span className="nn-pixel flex-1 truncate bg-[#8bd448] px-1 py-1 text-center !text-[9px] text-[#06120d]">{PHASES.find((p) => p.id === state.phase)?.label ?? state.phase.replace(/_/g, " ")}</span>
            <button type="button" onClick={() => setPanel((v) => !v)} className="nn-pixel bg-[#17203a] px-1 !text-[9px] text-[#f2c47a] ring-1 ring-[#f3973a]">
              {panel ? "Close" : "Log"}
            </button>
          </div>
          {controls}
        </div>
        </div>
        <div className="min-h-0 min-w-0 flex-1 overflow-x-clip sm:order-2 sm:h-full">
          <Hand cards={me.hand} sources={all.sources} selected={sel} onKey={onKey} onInspect={onLook} />
        </div>
      </footer>

      {/* The selected card's actions, as a menu (owner, 2026-12-09: "When selecting a unit choose what kind of action, move,
          attack, activated abilities, rest, item pack move"): Up and Down choose, Enter (or A) picks, Esc (or B) backs out;
          a click works too. While a target is chosen the menu steps aside and names what is being chosen. */}
      {sel && selCard && (() => {
        const r = anchor?.isConnected ? anchor.getBoundingClientRect() : null;
        const left = r ? Math.min(window.innerWidth - 290, Math.max(8, r.right + 10)) : window.innerWidth / 2 - 120;
        const top = r ? Math.min(window.innerHeight - 60 - items.length * 42, Math.max(56, r.top)) : 120;
        const at = pad?.mode === "menu" ? pad.at : 0;
        const name = card(selCard).label ?? card(selCard).name;
        // While a Move walks or a target is chosen there is nothing to pick in the menu, only guidance: it sits in the
        // bottom-right box's corner, off the board (owner, 2026-12-15, batch 7: it covered the Sectors and units).
        const docked = (view.moving && sel === `inst:${view.moving}`) || pad?.mode === "target";
        const abilityItems = items.filter((it) => it.intents.some((x) => x.action.type === "activate"));
        const itemKey = (it: MenuItem, lit: boolean) => {
          const n = abilityItems.indexOf(it);
          const own = it.verb === "Move" ? cap("move") : it.verb === "Attack" ? cap("attack") : n >= 0 && n < 4 ? cap(`ability${n + 1}` as Command) : "";
          return own || (lit ? cap("confirm") : "");
        };
        return (
          <div className="nn-panel nn-hot fixed z-[40] flex w-[280px] flex-col gap-1 p-2" style={docked ? { right: 12, bottom: 12 } : { left, top }} data-docked={docked ? "" : undefined} role="menu" aria-label={`${name}: actions`}>
            <p className="nn-pixel truncate !text-[11px] text-[#f2c47a]">{name}</p>
            {view.moving && sel === `inst:${view.moving}` ? (
              <p className="text-[13px] text-[#f4ead2]">
                Moving: <b className="text-[#8bd448]">{(() => { const mi = view.inst.find((x) => x.id === view.moving); return mi ? movePointsLeft(view, mi) : 0; })()}</b> move points left.
                <br />
                {plan === null ? `${cap("left")} and ${cap("right")} pick a space (the path lights up). ${cap("confirm")} stops here.` : `${cap("confirm")} walks there. ${cap("back")} clears the path.`}
              </p>
            ) : pad?.mode === "target" ? (
              <p className="text-[13px] text-[#f4ead2]">
                {pad.verb === "Move" ? `Move: ${cap("left")} and ${cap("right")} pick the space, ${cap("confirm")} goes there.` : `${pad.verb}: ${cap("left")} and ${cap("right")} pick the target, ${cap("confirm")} confirms.`}
                <br />
                <span className="text-muted">{cap("back")}: back</span>
              </p>
            ) : (
              items.map((it, k) => (
                <button
                  key={`${it.verb}${k}`}
                  type="button"
                  role="menuitem"
                  onClick={() => chooseItem(it)}
                  className={`flex min-h-9 items-center justify-between gap-2 rounded px-2 py-1 text-left text-[16px] ${k === at ? "bg-[#f3973a] text-black" : "bg-[#17203a] text-[#f4ead2]"}`}
                  title={it.intents.map((x) => x.label).join("; ")}
                >
                  <span className="truncate">{it.verb}</span>
                  <span className="flex shrink-0 items-center gap-2">
                    {new Set(it.intents.map((x) => x.target).filter(Boolean)).size > 1 && <span className="text-[12px] opacity-80">{new Set(it.intents.map((x) => x.target).filter(Boolean)).size} targets</span>}
                    {/* Its own key (Move, Attack, the abilities in order), or Choose on the lit entry. */}
                    <Key k={itemKey(it, k === at)} light={k === at} pad={onPad} />
                  </span>
                </button>
              ))
            )}
            {pad?.mode !== "target" && !view.moving && !items.length && <p className="text-[12px] text-muted">Nothing it can do now.</p>}
            {pad?.mode !== "target" && [...why].length > 0 && <p className="text-[11px] leading-snug text-muted">{[...why].map(([k, r]) => `${card(view.inst.find((i) => `inst:${i.id}` === k)!.cardId).name}: ${r}`).join(" · ")}</p>}
          </div>
        );
      })()}
      {/* The pop-up only when the side panel is folded away or off screen: otherwise the panel shows the card. */}
      {!sel && look && hoverInfo && (
        <CardPopover
          anchor={look.anchor}
          cardId={look.cardId}
          inst={look.instId ? view.inst.find((i) => i.id === look.instId) : undefined}
          state={view}
          onRead={() => (setInspect(look.cardId), setInspectInst(look.instId ?? null))}
          onClose={() => setLook(null)}
          extra={
            <>
              {/* Its lore from the NomNomicon and its full art, as the side panel had them (owner, 2026-12-05). */}
              {loreFor(look.cardId).map((e) => (
                <button key={e.slug} type="button" onClick={() => setLoreOpen(e.slug)} className="self-start text-[11px] text-muted hover:text-[#f3973a]" title="Read its lore">
                  📖 Lore · <b className="text-[#f4ead2]">{e.title}</b>
                </button>
              ))}
              {fullArt(CARD_BY_ID[look.cardId]) && (
                <button type="button" onClick={() => setFullView(look.cardId)} className="self-start text-[11px] text-muted hover:text-[#f3973a]" title="See the full art">
                  ★ Full art · by <b className="text-[#f4ead2]">{fullArt(CARD_BY_ID[look.cardId])!.artist}</b>
                </button>
              )}
            </>
          }
        />
      )}
      <AttackLayer fx={m.fx} anim={anim} cardOf={(id) => view.inst.find((x) => x.id === id)?.cardId} />
      <Arrows
        source={anchor}
        verbOf={(k) => (aiAim ? aiAim.verb : pad?.mode === "target" ? pad.verb : targets.get(k)?.[0]?.verb)}
        fixedTarget={aiAim?.target ?? (pad?.mode === "target" ? cursor : null)}
        attacks={m.fx.filter((x) => x.kind === "attack" && x.by && x.target).map((x) => ({ key: x.key, by: x.by!, target: x.target! }))}
      />

      {debug && <DebugConsole state={state} history={m.history} onApply={act} onAi={() => undefined} />}

      {inspect && CARD_BY_ID[inspect] && (
        <Popup label={`Card: ${card(inspect).label ?? card(inspect).name}`} onClose={() => setInspect(null)} z={30} className="nn-win flex flex-col gap-4 overflow-auto sm:flex-row sm:items-start">
          {CARD_BY_ID[inspect]!.art ? (
            <CardFace card={CARD_BY_ID[inspect]!} width={CARD_BY_ID[inspect]!.type === "sector" ? "min(26rem, 80vw)" : "min(20rem, 80vw)"} />
          ) : (
            <span className="aspect-[5/7] w-48">
              <CardBack large />
            </span>
          )}
          <div className="flex min-w-0 flex-col gap-3 sm:w-80">
            <h2 className="nn-name">
              {card(inspect).label ?? card(inspect).name}
              <small>
                {card(inspect).type}
                {card(inspect).pathfinder ? " · Pathfinder" : ""}
              </small>
            </h2>
            {(() => {
              // A card in play: its live numbers first (owner, 2026-12-09: card info and visibility).
              const inst = inspectInst ? view.inst.find((x) => x.id === inspectInst && x.cardId === inspect) : undefined;
              return inst ? (
                <div className="flex flex-col gap-1.5 text-[15px]">
                  <LiveInfo state={view} inst={inst} cardId={inspect} />
                </div>
              ) : null;
            })()}
            <div className="nn-well">
              <FaceText cardId={inspect} fallback={card(inspect).text} />
            </div>
            <Button className="w-full" variant="ghost" onClick={() => setInspect(null)}>
              Close
            </Button>
          </div>
        </Popup>
      )}
    </div>
    </>
  );
}

/** A Boss's hearts as an arcade boss life bar: one block a heart, emptied as damage lands. */
function BossBar({ name, left, max, narrowHide = false, inline = false, big = false }: { name: string; left: number; max: number; narrowHide?: boolean; inline?: boolean; big?: boolean }) {
  const n = Math.min(Math.max(max, 1), 24);
  const lit = Math.round((left / Math.max(1, max)) * n);
  const tone = lit <= n / 4 ? "bg-[#ff3b3b]" : lit <= n / 2 ? "bg-[#ff9a3c]" : "bg-[#8bd448]";
  // `big`: beside the hand on a wide screen, sized to read like the opponent's on the board (owner, 2026-12-22: the
  // controls and counts easy to see): the name a size up, the hearts as a number, the gauge the column's width.
  if (big)
    return (
      <div className="flex shrink-0 flex-col gap-1" title={`${name}: ${left} of ${max} hearts`}>
        <p className="nn-chip !flex max-w-full items-baseline justify-between gap-2 !whitespace-normal">
          <span className="nn-pixel !text-[11px] leading-snug text-[#ffb27a]">⚠ BOSS ▸ {name.toUpperCase()}</span>
          <span className={`shrink-0 text-[20px] leading-none tabular-nums ${lit <= n / 4 ? "text-[#ff6b6b]" : "text-[#ffd0da]"}`}>{left}♥</span>
        </p>
        <div key={left} className="nn-hazard flex w-full animate-[nn-pop_0.4s_ease-out] p-[3px] shadow-[0_0_8px_rgba(255,90,31,0.4)]">
          <div className="flex w-full gap-[2px] bg-[#06120d] p-[2px]">
            {Array.from({ length: n }, (_, k) => (
              <span key={k} className={`h-[14px] flex-1 ${k < lit ? tone : "bg-[#2a3346]"}`} />
            ))}
          </div>
        </div>
      </div>
    );
  return (
    <div className={`shrink-0 gap-0.5 ${inline ? "nn-chip items-center !gap-2" : "flex-col"} ${narrowHide ? "hidden sm:flex" : "flex"}`} title={`${name}: ${left} of ${max} hearts`}>
      <p className={`nn-pixel !text-[9px] leading-snug ${inline ? "text-[#ff8a5a]" : "nn-chip max-w-full !whitespace-normal text-[#ffb27a]"}`}>⚠ BOSS ▸ {name.toUpperCase()}{inline ? ` ${left}♥` : ""}</p>
      {/* The Boss's life as a KAIJU Corp. threat gauge: hearts in blocks, in a hazard-striped frame. */}
      <div key={left} className="nn-hazard flex w-fit animate-[nn-pop_0.4s_ease-out] p-[3px] shadow-[0_0_8px_rgba(255,90,31,0.4)]">
        <div className="flex gap-[2px] bg-[#06120d] p-[2px]">
        {Array.from({ length: n }, (_, k) => (
          <span key={k} className={`h-[10px] w-[6px] ${k < lit ? tone : "bg-[#2a3346]"}`} />
        ))}
        </div>
      </div>
    </div>
  );
}

/** One explorer's counts: XP, free DP, deck, Discard, and their Boss's hearts. `big`: sized up beside the hand, with the
 *  hand's count (the Boss's hearts are on its gauge there). */
function Seat({ name, xp, dp, deck, discard, boss, active, big = false, hand }: { name: string; xp: number; dp: number; deck: number; discard: number; boss: number | null; active: boolean; big?: boolean; hand?: number }) {
  return (
    // A Kaiju Hunter's licence (the lore's KAIJU Corp. licenses its hunters): name on a plate, XP as a lit meter.
    <div className={`flex shrink-0 flex-col ${big ? "gap-1 px-3 py-2" : "gap-0.5 px-4 py-1.5"} ${active ? "nn-panel nn-hot" : ""}`}>
      <p className={`nn-pixel text-[#f2c47a] ${big ? "!text-[10px]" : "!text-[9px] tracking-[0.15em]"}`}>KAIJU HUNTER LICENCE</p>
      <p className={`nn-plate nn-pixel nn-neon-cyan ${big ? "!text-[12px]" : "!text-[10px]"}`}>
        {active ? "▶ " : ""}
        {name.toUpperCase()}
      </p>
      <p className={`flex items-center gap-2 tabular-nums text-muted ${big ? "text-[20px] leading-none" : "text-[14px]"}`}>
        <span key={`xp${xp}`} className={`nn-meter animate-[nn-pop_0.5s_ease-out] ${big ? "nn-meter-big" : ""}`} title={`XP ${xp} of 5`}>
          {Array.from({ length: 5 }, (_, k) => (
            <i key={k} className={k < xp ? "on" : ""} />
          ))}
        </span>
        <span className="text-[#8bd448]">{xp} XP</span>
        <span key={`dp${dp}`} className="inline-block animate-[nn-pop_0.5s_ease-out] text-[#ff5a1f]" title="Free DP">
          {dp} DP
        </span>
        {boss !== null && !big && <span title="Boss hearts">Boss {boss}♥</span>}
      </p>
      <p className={`tabular-nums text-subtle ${big ? "text-[15px] leading-tight" : "text-[12px]"}`}>
        {hand != null ? `Hand ${hand} · ` : ""}Deck {deck} · Discard {discard}
      </p>
    </div>
  );
}

/** What a phase-level decision is about. */
function generalPrompt(s: GameState): string {
  if (s.phase === "roll_order") return "Roll to see who chooses the turn order.";
  if (s.phase === "choose_first") return "You won the roll. Who goes first?";
  if (s.phase === "mulligan") return "Keep this hand, or shuffle it back and draw again?";
  if (s.phase === "reveal") return "Both sides are ready. Reveal the Dungeon.";
  if (s.combat) {
    const a = s.inst.find((i) => i.id === s.combat!.attackerId);
    const t = s.inst.find((i) => i.id === s.combat!.targetId);
    return `${a ? card(a.cardId).name : "A card"} Attacks ${t ? card(t.cardId).name : "a card"}. Respond? Tap a glowing card, or pass.`;
  }
  if (s.window) return "A Response window is open. Tap a glowing card to respond, or pass.";
  return "Your move.";
}
