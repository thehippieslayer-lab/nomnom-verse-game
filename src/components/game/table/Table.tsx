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
import { attackStyle } from "./attackFx";
import { audioSettings, onAudioSettings, setAudio, setMusic, unlockAudio } from "./audio";
import { PlaylistPanel, useNowPlaying } from "./Playlist";
import { SONGS } from "./songs";
import { fullArt } from "@/data/fullArt";
import { LORE, LoreBook, loreFor } from "@/components/lore/LoreBook";
import { FaceText } from "@/components/game/FaceText";
import { fpsOn, setFps } from "@/components/ui/fps";
import { faceOf } from "@/data/faces";
import { DebugConsole } from "@/components/game/DebugConsole";
import { Playmat, pointAt } from "@/components/game/Playmat";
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
import { AREAS, areaOf, nearestKey, nextArea, useCommands, type Area, type Command } from "./input";
import { ControlsPanel } from "./Controls";
import { CardBack } from "./CardBack";
import { chainOf, emptyChain, turnOwner, type Chain } from "./chain";
import { ChainView } from "./ChainView";
import { Hand, HandList } from "./Hand";
import { AllCards } from "./AllCards";
import { intents, targetsOf, type Intent } from "./intents";
import { useMatch } from "./useMatch";
import type { RemoteMatch } from "./useRemoteMatch";
import { useFlip } from "./useFlip";
import { downloadMatch, keepMatch, matchRecord } from "@/data/matches";
import { GameOver } from "./GameOver";
import { addTrainingGame } from "@/data/training";
import { STAGE_NAME, markLesson, type Coach } from "./tutorial";
import "./retro.css";
import { Popup } from "@/components/ui/Popup";
import { CardFace } from "@/components/ui/CardFace";
import { RegionBackdrop } from "./RegionBackdrop";
import { REGION, regionOfSynergy, type RegionId } from "@/data/regions";
import { laneSectors, sectorOf, sectorRules } from "@/engine/board";
import { whyNotTarget } from "@/engine/reach";
import { movePointsLeft } from "@/engine/legal";


/** A card slot's share of the board's width (Playmat: 75 of the mat's 963). */
const CARD_SHARE = 75 / 963;
/** How far the board zooms: 1 fits it whole. */
/** The zoom steps (owner, 2026-12-09): the whole board, half (one side), a quarter, one Lane's Sector. */
const ZOOM_STEPS = ["FULL", "HALF", "QUARTER", "LANE"] as const;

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
/** The two mats together, width over height (the mat 963 wide since 2026-12-09; it was 0.845 at 903). */
const MATS_RATIO = 0.901;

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

/**
 * Where the fighting is: the Sector the explorer whose turn it is has pushed furthest into (their lead Party member),
 * read through any rewrite (a Sector Tsunomigator made Water shows the harbor). Before anyone stands in the Dungeon,
 * their first Sector.
 */
function frontline(s: GameState, who: 0 | 1): { region: RegionId; sector: string } | null {
  const lead = s.inst.filter((i) => i.owner === who && i.loc === "party" && i.space >= 0).sort((a, b) => b.space - a.space)[0];
  const at = lead ? sectorOf(s, lead) : laneSectors(s, who)[0];
  if (!at) return null;
  const rules = card(sectorRules(s, at.owner, at.index));
  if (rules.virtual === "hidden") return null;
  const region = regionOfSynergy(rules.synergy);
  return region ? { region, sector: card(at.cardId).name } : null;
}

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
  const local = useMatch(initial, HUMAN, paused || !!remote, !hotseat && !remote, level, watch);
  const m = remote ?? local;
  const { state, view, legal, act } = m;
  // This match's pictures first (lib/preload.ts): its cards, their sprites, the road pieces between its Sectors.
  useEffect(() => preloadMatch(local.start), []); // eslint-disable-line react-hooks/exhaustive-deps
  // A lesson is done when every step of its coach is: remembered on this device for the title screen.
  const lessonDone = !!coach?.lesson && coach.steps.every((st) => st.done(view, m.history));
  // Training (owner, 2026-12-04): a match against the AI is kept to learn from when it ends; the person's seat teaches.
  const [recorded, setRecorded] = useState(false);
  useEffect(() => {
    if (state.winner === null || remote || recorded || coach) return;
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
  const matsRef = useRef<HTMLDivElement>(null);
  const sizerRef = useRef<HTMLDivElement>(null);
  const zoomLabel = useRef<HTMLSpanElement>(null);
  // Zoom in set steps (owner, 2026-12-09: "Instead of free zoom in and out, set the board to load so it's fully in
  // screen, then have set zoom points Full board zoomed out, half board zoom in, then quarter board and then down to
  // lanes. when zoomed in free scroll for moving view around the board"). The wheel and touchpad scroll the view; keys,
  // the buttons, or a pinch (Ctrl + wheel) take one step. No dragging.
  const boardRef = useRef<HTMLDivElement>(null);
  // The side columns folded away for a bigger board (owner, 2026-12-06), remembered on this device; [ and ] fold them.
  const [foldL, setFoldL] = useState(false);
  const [foldR, setFoldR] = useState(false);
  useEffect(() => {
    try {
      setFoldL(localStorage.getItem("nn-fold-l") === "1");
      setFoldR(localStorage.getItem("nn-fold-r") === "1");
    } catch {
      /* none kept */
    }
  }, []);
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
  const setFold = (side: "l" | "r", v: boolean) => {
    (side === "l" ? setFoldL : setFoldR)(v);
    try {
      localStorage.setItem(`nn-fold-${side}`, v ? "1" : "0");
    } catch {
      /* this visit only */
    }
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as Element | null)?.closest?.("input, textarea, select")) return;
      if (e.key === "[") setFold("l", !foldLRef.current);
      else if (e.key === "]") setFold("r", !foldRRef.current);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);  
  // Folding a column away (or back) zooms the board to fill its new width: the mats are taller than wide, so on a wide
  // screen the room a folded column gives is only used by zooming in (scroll up and down to see both sides).
  const folded = useRef<string | null>(null);
  useEffect(() => {
    const now = `${foldL}${foldR}`;
    if (folded.current === null) {
      folded.current = now;
      return;
    }
    if (folded.current === now) return;
    folded.current = now;
    const t = setTimeout(() => goStep(step.current, false), 60);
    return () => clearTimeout(t);
  }, [foldL, foldR]); // eslint-disable-line react-hooks/exhaustive-deps
  const foldLRef = useRef(false);
  const foldRRef = useRef(false);
  foldLRef.current = foldL;
  foldRRef.current = foldR;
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
    const mats = [...m.children] as HTMLElement[];
    const mat = mats.reduce((a, b) => (Math.abs(b.offsetTop + b.offsetHeight / 2 - c.y) < Math.abs(a.offsetTop + a.offsetHeight / 2 - c.y) ? b : a));
    const mh = mat.offsetHeight;
    if (n === 1) return { x: W / 2, y: mat.offsetTop + mh / 2, h: mh, w: W };
    if (n === 2) {
      const top = c.y < mat.offsetTop + mh / 2;
      return { x: c.x, y: mat.offsetTop + (top ? mh / 4 : (3 * mh) / 4), h: mh / 2, w: W / 2 };
    }
    // The Sectors of the nearer side, top to bottom, in board units (read through the current scale).
    const z = committed.current;
    const mr = m.getBoundingClientRect();
    const secs = [...mat.querySelectorAll<HTMLElement>('[data-key^="sector:"]')]
      .map((e) => e.getBoundingClientRect())
      .map((r) => ({ x: (r.left + r.width / 2 - mr.left) / z, y: (r.top + r.height / 2 - mr.top) / z, h: r.height / z }))
      .sort((a, b) => a.y - b.y);
    if (!secs.length) return { x: c.x, y: c.y, h: mh / 4, w: W / 4 };
    const pitch = secs.length > 1 ? (secs[secs.length - 1]!.y - secs[0]!.y) / (secs.length - 1) : secs[0]!.h;
    // Between the two sides: the view's middle is past the nearer side's outer Sectors.
    const between = c.y < secs[0]!.y - pitch / 2 || c.y > secs[secs.length - 1]!.y + pitch / 2 || c.y < mat.offsetTop || c.y > mat.offsetTop + mh;
    const sec = between ? secs[Math.floor(secs.length / 2)]! : secs.reduce((a, b) => (Math.abs(b.y - c.y) < Math.abs(a.y - c.y) ? b : a));
    return { x: sec.x, y: sec.y, h: pitch * 1.8, w: W / 3 };
  };
  /** Go to step `n` (0-3), easing there in a fifth of a second unless `ease` is false. */
  const goStep = (n: number, ease = true) => {
    const el = boardRef.current;
    const m = matsRef.current;
    const box = sizerRef.current;
    if (!el || !m || !box || !m.offsetWidth) return;
    n = Math.max(0, Math.min(ZOOM_STEPS.length - 1, n));
    const c0 = viewCentre();
    const v = stepView(n, c0);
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
  }, []);
  // The cards' stat overlays (LiveStats in Playmat.tsx) sit on the printed stats once a card is drawn big enough to read
  // them there, and stand out from its edge before that; --nn-z keeps the standing-out badges one size on screen.
  const markZoom = (m: HTMLElement, z: number) => {
    m.style.setProperty("--nn-z", String(z));
    m.classList.toggle("nn-zin", fitWRef.current * z * CARD_SHARE >= 150);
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
    const hit = [...m.fx].reverse().find((f) => f.target && (f.kind === "damage" || f.kind === "ko" || f.kind === "attack" || f.kind === "heal"))?.target;
    const moved = [...where].find(([id, w]) => before.has(id) ? before.get(id) !== w : before.size > 0)?.[0];
    const id = hit ?? moved;
    if (!id) return;
    const el = boardRef.current?.querySelector(`[data-key="inst:${CSS.escape(id)}"]`);
    if (!el) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ block: "center", inline: "center", behavior: calm ? "auto" : "smooth" });
  }, [view, m.fx, follow, HUMAN]);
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
    const measure = () => setFitW(Math.floor(Math.min(el.clientWidth, el.clientHeight * MATS_RATIO) - 2));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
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
  /** The decision pop-up set aside to look at the board. */
  const [peek, setPeek] = useState(false);
  // The place the player last pressed: the selected card's pop-up and arrow start there.
  const pressed = useRef<Element | null>(null);
  /** A card being looked at (tapped, not acting): its pop-up shows it large. */
  const [look, setLook] = useState<{ cardId: string; anchor: Element | null; instId?: string } | null>(null);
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
  // A declared Move's planned destination (owner, 2026-12-11: "tapping up or down highlights the spaces in a line drawn
  // to the currently selected space"): Up and Down move it, Confirm walks there.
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
  /** Choose a menu item: an action that lands nowhere happens; one with targets asks for its target. */
  const chooseItem = (it: MenuItem) => {
    // Move declares the Move and opens its pool of points; Up and Down then spend them a space at a time.
    const declareMove = it.intents.find((x) => x.action.type === "declare_move");
    if (declareMove) return doIntents([declareMove]);
    const keys = [...new Set(it.intents.map((x) => x.target).filter((x): x is string => !!x))];
    // An action that lands somewhere always asks for its target, even with only one (owner, 2026-12-09: Attack "allows
    // you to select a legal target within range"); one that lands nowhere just happens.
    if (!keys.length) return doIntents(it.intents);
    setPad({ mode: "target", verb: it.verb, keys });
    // A Move starts on the nearest space above (up the Lane); anything else on the nearest target.
    setCursor(nearestKey(keys, sel, it.verb === "Move" ? "up" : "next", where) ?? keys[0]!);
  };
  /** The one handler for every key and button on the table. */
  const command = (c: Command): boolean | void => {
    if (inspect) {
      if (c === "back" || c === "confirm" || c === "look") setInspect(null);
      return;
    }
    // Another pop-up (the menu's panels, a lore page) has the keys to itself.
    if (document.querySelector('[role=dialog]:not([aria-label="Decision"])')) return false;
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
      if (c === "confirm") return void (buttons[at] ?? buttons[0])?.click();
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
    // A declared Move (owner, 2026-12-11): Up and Down move a planned destination along the spaces the card can reach,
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
      if (c !== "up" && c !== "down") return;
      if (!mi || !steps.length) return;
      // Which way is up on screen is read from the Lane itself: the far mat is turned round.
      const lane = steps[0]!.key.split(":")[1];
      const y = (n: number) => where(`space:${lane}:${n}`)?.top ?? null;
      const y0 = y(0);
      const y1 = y(1);
      const upIsMore = y0 !== null && y1 !== null ? y1 < y0 : mi.owner === HUMAN;
      const more = (c === "up") === upIsMore;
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
    // A target for the chosen action. A Move walks up and down its Lane.
    if (sel && pad?.mode === "target") {
      if (c === "back") return setPad(null);
      if (c === "confirm") {
        const list = (targets.get(cursor ?? "") ?? []).filter((x) => x.verb === pad.verb);
        return list.length ? doIntents(list) : undefined;
      }
      // Left and Right go through the targets in turn (owner, 2026-12-09: "left and right arrows are for choosing
      // targets"); Up and Down go to the nearest one that way.
      const dir = c === "left" ? "prev" : c === "right" ? "next" : c;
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
  useCommands(state.winner === null, (c) => (curtainFor === null ? command(c) : false));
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
  // The stage: the region where the fighting is (or the one asked for), kept while the board says nothing new.
  const fighting = useMemo(() => frontline(view, turnOwner(state)), [view, state]);
  const lastPlace = useRef<{ region: RegionId; sector: string | null }>({ region: "jungle", sector: null });
  if (fighting) lastPlace.current = fighting;
  const place = stage ? { region: stage, sector: null } : lastPlace.current;
  // The side panel's card: whatever is pointed at, selected or opened now, else the last one; before any, the Sector
  // where the fighting is.
  const nowId = hover ?? (sel?.startsWith("inst:") ? view.inst.find((x) => x.id === sel.slice(5))?.cardId : sel?.startsWith("hand:") ? sel.slice(5) : undefined) ?? look?.cardId ?? null;
  // ...and which card in play it is, for its live numbers (owner, 2026-12-09: card info and visibility).
  const keyInst = (k: string | null | undefined) => (k?.startsWith("inst:") ? k.slice(5) : undefined);
  const nowInst = (hover ? keyInst(cursor) : (keyInst(sel) ?? look?.instId)) ?? null;
  useEffect(() => {
    if (nowId) setRead({ id: nowId, inst: nowInst });
  }, [nowId, nowInst]);
  const stageSectorId = place.sector ? (Object.values(CARD_BY_ID).find((c) => c.type === "sector" && c.name === place.sector)?.id ?? null) : null;
  // Where each card stood, for the next frame's KO animations; a Boss's attack, or a quake, shakes the board. Read once
  // per board change, not on every redraw: each read makes the browser lay the page out again.
  useLayoutEffect(() => {
    rememberPlaces();
  }, [view]);
  const shaken = useRef(0);
  useEffect(() => {
    if (!anim) return;
    // A Bugadon's bomb shakes the board hardest.
    const bomb = m.fx.find((f) => f.kind === "ko" && f.cardId && f.key > shaken.current && attackStyle(f.cardId).death === "bomb");
    if (bomb) {
      shaken.current = Math.max(...m.fx.map((f) => f.key));
      boardRef.current?.animate([{ transform: "translate(0,0)" }, { transform: "translate(-12px,6px)" }, { transform: "translate(10px,-8px)" }, { transform: "translate(-8px,5px)" }, { transform: "translate(6px,-3px)" }, { transform: "translate(0,0)" }], { duration: 700, delay: 300 });
      return;
    }
    const hit = m.fx.find((f) => f.kind === "attack" && f.by && f.key > shaken.current);
    if (!hit) return;
    shaken.current = Math.max(...m.fx.map((f) => f.key));
    const c = view.inst.find((x) => x.id === hit.by)?.cardId;
    const st = c ? attackStyle(c) : null;
    if (st && (st.boss || st.kind === "quake")) boardRef.current?.animate([{ transform: "translate(0,0)" }, { transform: "translate(-7px,3px)" }, { transform: "translate(6px,-4px)" }, { transform: "translate(-4px,2px)" }, { transform: "translate(0,0)" }], { duration: st.boss ? 600 : 380, delay: st.boss ? 150 : 250 });
  }, [m.fx, anim]); // eslint-disable-line react-hooks/exhaustive-deps
  // The music follows the fighting (owner, 2026-12-05: our own chiptune), from the first touch of the page.
  // The songs play from the playlist through the match; the backdrop shows the Sector of the song playing (owner,
  // 2026-12-05), or before any plays, the Sector where the fighting is.
  const stageNumber = stageSectorId ? Number(/^ks-bs-(\d+)$/.exec(stageSectorId)?.[1] ?? 0) : 0;
  const song = useNowPlaying();
  const backdropSector = song ?? (stageNumber >= 108 && stageNumber <= 130 ? stageNumber : null);
  const backdropRegion = song !== null ? (regionOfSynergy(CARD_BY_ID[`ks-bs-${song}`]?.synergy) ?? place.region) : place.region;
  useEffect(() => {
    setMusic("match");
  }, []);
  const [showPlaylist, setShowPlaylist] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const [fullView, setFullView] = useState<string | null>(null);
  const [loreOpen, setLoreOpen] = useState<string | null>(null);
  useEffect(() => {
    const go = () => unlockAudio();
    window.addEventListener("pointerdown", go);
    window.addEventListener("keydown", go);
    return () => {
      window.removeEventListener("pointerdown", go);
      window.removeEventListener("keydown", go);
      setMusic(null);
    };
  }, []);
  const [sound, setSound] = useState(audioSettings);
  useEffect(() => onAudioSettings(setSound), []);
  const [menuOpen, setMenuOpen] = useState(false);
  // All your cards at once (playtester, 2026-12-08): held open with Tab, or toggled from the CARDS button.
  const [allOpen, setAllOpen] = useState(false);
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.target as Element | null)?.closest?.("input, textarea, select")) return;
      if (e.key === "Tab") {
        e.preventDefault();
        if (!e.repeat) setAllOpen((o) => !o);
      } else if (e.key === "Escape") setAllOpen(false);
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, []);
  // The card the side panel shows: the last one pointed at, selected or opened.
  const [read, setRead] = useState<{ id: string; inst: string | null } | null>(null);
  // A click anywhere else closes the menu.
  useEffect(() => {
    if (!menuOpen) return;
    const close = () => setMenuOpen(false);
    const t = setTimeout(() => window.addEventListener("click", close), 0);
    return () => (clearTimeout(t), window.removeEventListener("click", close));
  }, [menuOpen]);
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
  const foe = view.players[HUMAN ^ 1]!;
  const myBoss = view.inst.find((i) => i.loc === "boss" && i.owner === HUMAN);
  const foeBoss = view.inst.find((i) => i.loc === "boss" && i.owner !== HUMAN);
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

  // Moving on: Next phase, what blocks it, the Rest a spent card needs (beside the board on a wide screen, in the bottom
  // row on a phone).
  const controls = (
    <>
      {pass && (
        <Button onClick={() => (act(pass.action), setSelected(null))} title="Pass the phase">
          {state.phase === "last_call" || state.phase === "end" ? "End turn" : "Next phase"} →
        </Button>
      )}
      {!mine && state.winner === null && <p className="nn-blink nn-neon-pink text-center text-xs">{state.players[decider(state)]!.name.toUpperCase()} IS PLAYING…</p>}
      {mine && !pass && !front && !state.window && !state.combat && blocker && <p className="text-center text-xs text-amber-200">{blocker}</p>}
      {mine && !pass && restIt && (
        <Button onClick={() => (act(restIt.action), setSelected(null))}>Rest {card(tired!.cardId).name}</Button>
      )}
    </>
  );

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
      <header style={{ zIndex: 60 }} className="nn-layer nn-topbar relative flex h-11 items-center gap-2 px-5 sm:gap-2">
        {/* KAIJU Corp.'s hazard stripe along the bottom of the bar. */}
        <span aria-hidden className="nn-hazard pointer-events-none absolute inset-x-0 -bottom-[6px] h-[4px] opacity-90" />
        {/* These are the other explorer's counts, not yours (yours are on your licence, left): a playtester read "0/5 XP"
            here as their own, so the group says whose it is. */}
        <p className="flex min-w-0 items-center gap-1.5 overflow-hidden text-[15px] tabular-nums" aria-label={`${foe.name}'s counts (your opponent)`}>
          <span className="nn-chip nn-pixel shrink-0 !text-[9px] text-[#ff5d8f]">FOE</span>
          <span className={`nn-chip nn-pixel !text-[11px] ${owner !== HUMAN && state.winner === null ? "nn-hot" : "nn-neon-cyan"}`}>
            {owner !== HUMAN && state.winner === null ? "▶ " : ""}
            {foe.name.toUpperCase()}
          </span>
          <span className="nn-chip text-[#8bd448]" title={`${foe.name}'s XP (maximum 5). Yours is on your licence.`}>{foe.xp}/5 XP</span>
          <span className="nn-chip text-[#ff8a5a]" title={`${foe.name}'s free DP. Yours is on your licence.`}>{foe.dpFree} DP</span>
          <span className="nn-chip hidden sm:inline-flex" title={`${foe.name}'s cards in hand · deck · Discard`}>
            Hand {foe.hand.length} · Deck {foe.deck.length} · Discard {foe.discard.length}
          </span>
        </p>
        {foeBoss && card(foeBoss.cardId).virtual !== "hidden" && <BossBar narrowHide inline name={card(foeBoss.cardId).name} left={heartsLeft(view, foeBoss)} max={stat(view, foeBoss, "hearts")} />}
        <div className="ml-auto flex items-center gap-1">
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
            </Button>
            <Button variant="ghost" className="!py-1" onClick={() => setMenuOpen((v) => !v)} aria-expanded={menuOpen} title="Speed, sound, saving, decks and a new game">
              Menu ▾
            </Button>
            {menuOpen && (
              <div className="nn-win nn-tablemenu absolute right-0 top-full z-50 mt-2 flex w-72 flex-col gap-2 text-[16px]" role="menu" aria-label="Menu" onClick={(e) => e.stopPropagation()}>
                {!hotseat && !remote && (
                  <label className="flex items-center justify-between gap-2">
                    <span>AI</span>
                    <select value={level} onChange={(e) => chooseLevel(e.target.value as Level)} className="nn-pixel border-2 border-[#f3973a] bg-[#17203a] px-1 py-1 !text-[9px] text-[#f4ead2]" aria-label="AI level">
                      <option value="easy">EASY</option>
                      <option value="normal">NORMAL</option>
                      <option value="hard">HARD</option>
                    </select>
                  </label>
                )}
                {!remote && (
                  <button type="button" className="flex justify-between text-left hover:text-[#f3973a]" onClick={() => m.setSpeed(m.speed === 1 ? 2 : m.speed === 2 ? 0.5 : 1)}>
                    <span>Opponent's speed</span>
                    <span>{m.speed === 0.5 ? "½×" : `${m.speed}×`}</span>
                  </button>
                )}
                {(["music", "sfx"] as const).map((k) => (
                  <label key={k} className="flex items-center gap-2">
                    <span className="w-14">{k === "music" ? "Music" : "Effects"}</span>
                    <input type="range" min={0} max={1} step={0.05} value={sound[k]} onChange={(e) => setAudio({ [k]: Number(e.target.value) })} className="flex-1 accent-[#f3973a]" />
                  </label>
                ))}
                <button type="button" className="text-left hover:text-[#f3973a]" onClick={() => (setLoreOpen(LORE[0]!.slug), setMenuOpen(false))} title="The NomNomicon's lore of the world">
                  Lore
                </button>
                <button type="button" className="text-left hover:text-[#f3973a]" onClick={() => (setShowControls(true), setMenuOpen(false))} title="Keyboard and controller mappings">
                  Controls
                </button>
                <button type="button" className="flex justify-between gap-2 text-left hover:text-[#f3973a]" onClick={() => (setShowPlaylist(true), setMenuOpen(false))} title="Songs on and off, shuffle or your own order">
                  <span>Playlist</span>
                  <span className="truncate text-[11px] text-muted">{song !== null ? `♪ ${SONGS[song]?.name}` : ""}</span>
                </button>
                <button type="button" className="flex justify-between text-left hover:text-[#f3973a]" onClick={toggleAnim}>
                  <span>Animations</span>
                  <span>{anim ? "on" : "off"}</span>
                </button>
                <label className="flex flex-col gap-1" title="How fast the touchpad and wheel scroll the board">
                  <span className="flex w-full justify-between">
                    <span>Board speed</span>
                    <span>{boardSpeed.toFixed(1)}×</span>
                  </span>
                  <input type="range" min={0.5} max={3} step={0.1} value={boardSpeed} onChange={(e) => setBoardSpeed(Number(e.target.value))} className="accent-[#f3973a]" aria-label="Board scroll speed" />
                </label>
                <button type="button" className="flex justify-between text-left hover:text-[#f3973a]" onClick={() => setFps(!fpsOn())} title="A frame-rate counter in the corner (F3)">
                  <span>FPS counter</span>
                  <span>F3</span>
                </button>
                <hr className="border-line" />
                {!remote && (
                  <button
                    type="button"
                    className="text-left hover:text-[#f3973a]"
                    title="Save this match as a file (it replays exactly; also a bug report)"
                    onClick={() => {
                      const r = matchRecord(m.start, m.history, `${state.players[0]!.name} v ${state.players[1]!.name}, turn ${state.turn}`);
                      keepMatch(r);
                      downloadMatch(r);
                      // Also kept to train the AI from (the person's seat teaches; at one screen, both).
                      addTrainingGame(m.start, m.history, hotseat ? [0, 1] : [HUMAN], r.title);
                    }}
                  >
                    Save this match
                  </button>
                )}
                <button type="button" className="text-left hover:text-[#f3973a]" onClick={() => setDebug((v) => !v)}>
                  Debug console
                </button>
                <a href="/decks" className="hover:text-[#f3973a]">Decks</a>
                {!remote && <a href="/online" className="hover:text-[#f3973a]">Online</a>}
                <a href="/" className="hover:text-[#f3973a]">Title screen</a>
                <hr className="border-line" />
                <button type="button" className="text-left font-semibold text-[#f3973a]" onClick={() => (setMenuOpen(false), onNewGame())}>
                  {remote ? "Back to the lobby" : "New game"}
                </button>
              </div>
            )}
          </span>
        </div>
      </header>

      <div
        className="nn-layer grid min-h-0 flex-1 grid-cols-1 gap-2 p-1 sm:p-2 lg:grid-cols-[var(--nn-left)_minmax(0,1fr)_var(--nn-right)]"
        style={{ ["--nn-left" as string]: foldL ? "34px" : "clamp(200px, 15vw, 240px)", ["--nn-right" as string]: foldR ? "34px" : "clamp(260px, 19vw, 300px)" }}
      >
        {/* The hand column, folded to a tab (owner, 2026-12-06: "the board is still a little small"): the board takes the room. */}
        {foldL && (
          <button type="button" onClick={() => setFold("l", false)} className="nn-panel hidden min-h-0 flex-col items-center gap-2 px-0 py-3 hover:brightness-125 lg:flex" title="Show your hand and turn ([)" aria-label="Show your hand">
            <span className="nn-pixel !text-[10px] text-[#f3973a]">»</span>
            <span className="nn-pixel !text-[9px] text-[#f2c47a] [writing-mode:vertical-rl]">YOUR HAND · {me.hand.length}</span>
          </button>
        )}
        {/* Wide screens (owner, 2026-12-04): the person's side beside the board, so the board can use the full height:
            their Boss and counts, moving on, and the hand as a readable list. */}
        <div className={`hidden min-h-0 flex-col gap-2 ${foldL ? "" : "lg:flex"}`}>
          <button type="button" onClick={() => setFold("l", true)} className="nn-pixel self-end rounded-[3px] bg-[#04060d]/85 px-2 py-1 !text-[9px] text-muted hover:text-[#ffe14d]" title="Fold this column away for a bigger board ([)">
            « FOLD
          </button>
          {myBoss && <BossBar name={card(myBoss.cardId).name} left={heartsLeft(view, myBoss)} max={stat(view, myBoss, "hearts")} />}
          <Seat name={me.name} xp={me.xp} dp={me.dpFree} deck={me.deck.length} discard={me.discard.length} boss={myBoss ? heartsLeft(view, myBoss) : null} active={owner === HUMAN && state.winner === null} />
          <div className="flex flex-col gap-1">{controls}</div>
          <div className="nn-panel flex min-h-0 flex-1 flex-col p-2">
            <p className="nn-plate nn-pixel mb-1.5 !text-[10px] text-[#f2c47a]">YOUR HAND · {me.hand.length}</p>
            <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
              <HandList cards={me.hand} sources={all.sources} selected={sel} onKey={onKey} onInspect={onLook} />
            </div>
          </div>
        </div>
        {/* The board: the other explorer's mat turned to face them, then the human's. */}
        <div className="relative min-h-0">
        <div ref={boardRef} style={{ scrollbarGutter: "stable both-edges" }} className="nn-board absolute inset-0 flex overflow-auto" aria-label="The board: + and - zoom in steps, the wheel scrolls">
          {/* The board is laid out once, at its base size, and a zoom only scales the picture (owner, 2026-12-09: "the board
              shouldn't actually be changing size and being redrawn when you zoom"); the frame around it takes the zoomed
              size so the view scrolls over it. Its scale and the frame's size are set directly (applyZoom), not here. */}
          <div ref={sizerRef} className="relative m-auto shrink-0">
            <div ref={matsRef} style={{ width: fitW || undefined, transformOrigin: "0 0" }} className={`nn-mats absolute left-0 top-0 flex flex-col gap-1 ${fitW * committed.current * CARD_SHARE >= 150 ? "nn-zin" : ""} ${pad?.mode === "target" ? "nn-aiming" : ""}`}>
              <Playmat state={view} owner={(HUMAN ^ 1) as 0 | 1} flipped onInspect={stableLook} pick={pick} fx={m.fx} focus={focus} />
              <Playmat state={view} owner={HUMAN} flipped={false} onInspect={stableLook} pick={pick} fx={m.fx} focus={focus} />
            </div>
          </div>
        </div>
          {/* The area jump (owner, 2026-12-10: "a button to quick toggle between field sections and your hand"): the
              cursor goes to the first card there and the side panel reads it; T or the left stick click does the same. */}
          <div className="nn-panel absolute bottom-2 left-2 z-20 flex items-center gap-1 px-1 py-1" role="group" aria-label="Jump to an area (T)">
            {AREAS.map((a) => {
              const on = areaOf(cursor, isMine) === a.id;
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => jumpArea(a.id)}
                  aria-pressed={on}
                  title={`Jump to ${a.id === "mine" ? "your cards in play" : a.id === "theirs" ? "their cards in play" : a.id === "hand" ? "your hand" : "the Sectors"} (T goes through them in turn)`}
                  className={`nn-pixel h-7 px-1.5 !text-[9px] hover:bg-[#28357a] hover:text-[#ffe14d] ${on ? "bg-[#ffe14d] text-[#04060d]" : "bg-[#17203a] text-[#f4ead2]"}`}
                >
                  {a.name}
                </button>
              );
            })}
          </div>
          <div className="nn-panel absolute bottom-2 right-2 z-20 flex items-center gap-1 px-1 py-1" aria-label="Zoom">
            <button type="button" className="nn-pixel h-7 w-7 bg-[#17203a] !text-[12px] text-[#f4ead2] hover:bg-[#f3973a] hover:text-black" onClick={() => goStep(step.current - 1)} title="Zoom out a step (-)" aria-label="Zoom out">
              −
            </button>
            <button type="button" className="nn-pixel h-7 min-w-[52px] bg-[#17203a] px-1 !text-[9px] text-[#f4ead2] hover:bg-[#f3973a] hover:text-black" onClick={() => goStep(0)} title="The whole board (0)" aria-label="The whole board">
              <span ref={zoomLabel}>FULL</span>
            </button>
            <button type="button" className="nn-pixel h-7 w-7 bg-[#17203a] !text-[12px] text-[#f4ead2] hover:bg-[#f3973a] hover:text-black" onClick={() => goStep(step.current + 1)} title="Zoom in a step (+)" aria-label="Zoom in">
              +
            </button>
            <button
              type="button"
              className={`nn-pixel h-7 px-1.5 !text-[9px] hover:bg-[#f3973a] hover:text-black ${follow ? "bg-[#2f8f1c] text-[#efffe0]" : "bg-[#17203a] text-[#f4ead2]"}`}
              onClick={toggleFollow}
              aria-pressed={follow}
              title="Follow: while zoomed in, keep what the other side does in view"
            >
              FOLLOW
            </button>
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
        {foldR && (
          <button type="button" onClick={() => setFold("r", false)} className="nn-panel hidden min-h-0 flex-col items-center gap-2 px-0 py-3 hover:brightness-125 lg:flex" title="Show the card and the play (])" aria-label="Show the side panel">
            <span className="nn-pixel !text-[10px] text-[#f3973a]">«</span>
            <span className="nn-pixel !text-[9px] text-[#f2c47a] [writing-mode:vertical-rl]">CARD · PLAY · LOG</span>
          </button>
        )}
        <aside className={`nn-panel relative min-h-0 flex-col gap-2 overflow-hidden p-3 lg:static lg:z-auto ${foldR ? "" : "lg:flex"} ${panel ? "fixed inset-x-2 bottom-[clamp(170px,26dvh,190px)] top-16 z-40 flex" : "hidden"}`}>
          <button type="button" onClick={() => setFold("r", true)} className="nn-pixel hidden self-start rounded-[3px] bg-[#04060d]/85 px-2 py-1 !text-[9px] text-muted hover:text-[#ffe14d] lg:block" title="Fold this panel away for a bigger board (])">
            FOLD »
          </button>
          {coach && <div className="hidden shrink-0 lg:block">{coachBox}</div>}
          {/* Reading a card (owner, 2026-12-04): the board and hand show the illustration; here, the whole face, for the
              card under the pointer, or the one selected or opened, kept until another takes its place (owner,
              2026-12-05: "this area can be better used"); before any, the Sector where the fighting is. A Sector reads
              turned the right way. Tap it to read it up close. */}
          {(() => {
            const id = read?.id ?? stageSectorId;
            const c = id ? CARD_BY_ID[id] : undefined;
            const live = read?.inst && read.id === id ? view.inst.find((x) => x.id === read.inst) : undefined;
            if (!c?.art || c.virtual === "hidden") return null;
            const sector = c.type === "sector";
            return (
              <div className="hidden max-h-[60%] min-h-0 shrink flex-col items-center gap-1 overflow-y-auto pr-1 lg:flex">
                <button type="button" onClick={() => (setInspect(id!), setInspectInst(live?.id ?? null))} className="block w-full" title="Read it up close">
                  {sector ? (
                    <span className="relative block aspect-[7/5] w-full overflow-hidden rounded-[10px] shadow-xl">
                      <img src={cardImage(c, "md")} alt={c.label ?? c.name} className="absolute left-1/2 top-1/2 w-[71.4%] max-w-none -translate-x-1/2 -translate-y-1/2 -rotate-90" />
                    </span>
                  ) : (
                    <img src={cardImage(c, "md")} alt={c.label ?? c.name} className={`mx-auto w-auto max-w-full rounded-[10px] shadow-xl ${live ? "max-h-[24dvh]" : "max-h-[38dvh]"}`} />
                  )}
                </button>
                {/* Its lore, from the NomNomicon (owner, 2026-12-05: "for more NomNom vibe"). */}
                {loreFor(c.id).map((e) => (
                  <button key={e.slug} type="button" onClick={() => setLoreOpen(e.slug)} className="flex items-center gap-2 text-[11px] text-muted hover:text-[#f3973a]" title="Read its lore">
                    <span>📖 Lore · <b className="text-[#f4ead2]">{e.title}</b></span>
                  </button>
                ))}
                {/* Its full art from the NomNomicon's Full Art Alley, and who drew it (owner, 2026-12-05). */}
                {fullArt(c) && (
                  <button type="button" onClick={() => setFullView(c.id)} className="flex items-center gap-2 text-[11px] text-muted hover:text-[#f3973a]" title="See the full art">
                    <img src={fullArt(c)!.src} alt="" className="h-8 w-6 rounded-[2px] object-cover" />
                    <span>
                      ★ Full art · by <b className="text-[#f4ead2]">{fullArt(c)!.artist}</b>
                    </span>
                  </button>
                )}
                {sector && state.stage === 1 && <span className="text-[11px] text-muted">Sector effects are off in Basics.</span>}
                {/* Its printed text as real text, large enough to read at any panel width (owner, 2026-12-08: "the
                    card info panel needs to display better with all the text visible and easy to read"); a Sector's
                    face is small turned sideways, and every other face's text is small at this size too. */}
                <div className="nn-readtext w-full text-left leading-snug">
                  <p className="nn-pixel !text-[10px] text-[#f2c47a]">{(c.label ?? c.name).toUpperCase()}</p>
                  {live && (
                    <div className="mt-1 flex flex-col gap-1.5">
                      <p className="text-muted">
                        {view.players[live.owner]!.name}'s {c.type}
                        {c.classLine ? ` · ${c.classLine}` : ""}
                      </p>
                      <LiveInfo state={view} inst={live} cardId={id!} />
                    </div>
                  )}
                  {!live && (() => {
                    // Its class and printed stats, as words, so nothing on the face is too small to read.
                    const f = faceOf(id!);
                    if (!f) return null;
                    const stats = [
                      f.hearts && `♥ ${f.hearts} Hearts`,
                      f.ap != null && `${f.ap} AP`,
                      f.move && `${f.move} Move`,
                      f.power && `${f.power} Power`,
                      f.utility && `${f.utility} Utility`,
                    ].filter(Boolean);
                    return (
                      <>
                        <p className="mt-1 text-muted">
                          {[f.type[0]!.toUpperCase() + f.type.slice(1), f.class].filter(Boolean).join(" · ")}
                        </p>
                        {stats.length > 0 && <p className="mt-0.5 font-semibold text-[#f4ead2]">{stats.join(" · ")}</p>}
                        {f.genes && f.genes.length > 0 && <p className="mt-0.5 text-[#8bd448]">Genes: {f.genes.map((g) => g.replace(/-/g, " ")).join(", ")}</p>}
                      </>
                    );
                  })()}
                  <FaceText cardId={id!} fallback={c.text} />
                </div>
              </div>
            );
          })()}
          <div>
            <p className="text-[13px] uppercase tracking-wide text-muted">
              Turn {state.turn || "–"} · {state.winner !== null ? "game over" : owner === HUMAN ? "your turn" : `${state.players[owner]!.name}'s turn`}
            </p>
            <div className="mt-1 grid grid-cols-2 gap-0.5">
              {PHASES.map((p) => (
                <span
                  key={p.id}
                  title={p.label}
                  className={`nn-pixel flex-1 truncate px-0 py-1 text-center !text-[9px] ${state.phase === p.id ? "bg-[#8bd448] text-[#06120d] shadow-[0_0_10px_rgba(139,212,72,0.8)]" : "bg-[#0f1730] text-muted"}`}
                >
                  {p.label}
                </span>
              ))}
            </div>
            <p className="nn-pixel nn-neon-acid mt-1.5 !text-[9px]">
              STAGE ▸ {REGION.get(place.region)!.name.toUpperCase()}
              {place.sector && <span className="ml-1 font-sans text-[12px] normal-case text-muted">· {place.sector}</span>}
            </p>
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
              {recorded && (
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
                  ...(!hotseat && !remote ? ([["ai", "AI log"]] as const) : []),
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
              {logMode === "ai" && ("aiLog" in m && m.aiLog.current) && (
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
            ) : logMode === "ai" ? (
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
        const left = r ? Math.min(window.innerWidth - 250, Math.max(8, r.right + 10)) : window.innerWidth / 2 - 120;
        const top = r ? Math.min(window.innerHeight - 60 - items.length * 34, Math.max(56, r.top)) : 120;
        const at = pad?.mode === "menu" ? pad.at : 0;
        const name = card(selCard).label ?? card(selCard).name;
        return (
          <div className="nn-panel nn-hot fixed z-[40] flex w-[240px] flex-col gap-1 p-2" style={{ left, top }} role="menu" aria-label={`${name}: actions`}>
            <p className="nn-pixel truncate !text-[9px] text-[#f2c47a]">{name}</p>
            {view.moving && sel === `inst:${view.moving}` ? (
              <p className="text-[13px] text-[#f4ead2]">
                Moving: <b className="text-[#8bd448]">{(() => { const mi = view.inst.find((x) => x.id === view.moving); return mi ? movePointsLeft(view, mi) : 0; })()}</b> move points left.
                <br />
                {plan === null ? "Up and Down pick a space (the path lights up). Enter or Space stops here." : "Enter or Space walks there. Back clears the path."}
              </p>
            ) : pad?.mode === "target" ? (
              <p className="text-[13px] text-[#f4ead2]">
                {pad.verb === "Move" ? "Move: Up and Down pick the space, Enter or Space goes there." : `${pad.verb}: Left and Right pick the target, Enter or Space confirms.`}
                <br />
                <span className="text-muted">Esc: back</span>
              </p>
            ) : (
              items.map((it, k) => (
                <button
                  key={`${it.verb}${k}`}
                  type="button"
                  role="menuitem"
                  onClick={() => chooseItem(it)}
                  className={`flex items-center justify-between gap-2 rounded px-2 py-1 text-left text-[13px] ${k === at ? "bg-[#f3973a] text-black" : "bg-[#17203a] text-[#f4ead2]"}`}
                  title={it.intents.map((x) => x.label).join("; ")}
                >
                  <span className="truncate">{it.verb}</span>
                  {new Set(it.intents.map((x) => x.target).filter(Boolean)).size > 1 && <span className="shrink-0 text-[11px] opacity-80">{new Set(it.intents.map((x) => x.target).filter(Boolean)).size} targets</span>}
                </button>
              ))
            )}
            {pad?.mode !== "target" && !view.moving && !items.length && <p className="text-[12px] text-muted">Nothing it can do now.</p>}
            {pad?.mode !== "target" && [...why].length > 0 && <p className="text-[11px] leading-snug text-muted">{[...why].map(([k, r]) => `${card(view.inst.find((i) => `inst:${i.id}` === k)!.cardId).name}: ${r}`).join(" · ")}</p>}
          </div>
        );
      })()}
      {/* The pop-up only when the side panel is folded away or off screen: otherwise the panel shows the card. */}
      {!sel && look && (foldR || !window.matchMedia("(min-width: 1024px)").matches) && (
        <CardPopover
          anchor={look.anchor}
          cardId={look.cardId}
          inst={look.instId ? view.inst.find((i) => i.id === look.instId) : undefined}
          state={view}
          onRead={() => (setInspect(look.cardId), setInspectInst(look.instId ?? null))}
          onClose={() => setLook(null)}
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
function BossBar({ name, left, max, narrowHide = false, inline = false }: { name: string; left: number; max: number; narrowHide?: boolean; inline?: boolean }) {
  const n = Math.min(Math.max(max, 1), 24);
  const lit = Math.round((left / Math.max(1, max)) * n);
  return (
    <div className={`shrink-0 gap-0.5 ${inline ? "nn-chip items-center !gap-2" : "flex-col"} ${narrowHide ? "hidden sm:flex" : "flex"}`} title={`${name}: ${left} of ${max} hearts`}>
      <p className={`nn-pixel !text-[9px] leading-snug ${inline ? "text-[#ff8a5a]" : "nn-chip max-w-full whitespace-normal text-[#ffb27a]"}`}>⚠ BOSS ▸ {name.toUpperCase()}{inline ? ` ${left}♥` : ""}</p>
      {/* The Boss's life as a KAIJU Corp. threat gauge: hearts in blocks, in a hazard-striped frame. */}
      <div key={left} className="nn-hazard flex w-fit animate-[nn-pop_0.4s_ease-out] p-[3px] shadow-[0_0_8px_rgba(255,90,31,0.4)]">
        <div className="flex gap-[2px] bg-[#06120d] p-[2px]">
        {Array.from({ length: n }, (_, k) => (
          <span key={k} className={`h-[10px] w-[6px] ${k < lit ? (lit <= n / 4 ? "bg-[#ff3b3b]" : lit <= n / 2 ? "bg-[#ff9a3c]" : "bg-[#8bd448]") : "bg-[#2a3346]"}`} />
        ))}
        </div>
      </div>
    </div>
  );
}

/** One explorer's counts: XP, free DP, deck, Discard, and their Boss's hearts. */
function Seat({ name, xp, dp, deck, discard, boss, active }: { name: string; xp: number; dp: number; deck: number; discard: number; boss: number | null; active: boolean }) {
  return (
    // A Kaiju Hunter's licence (the lore's KAIJU Corp. licenses its hunters): name on a plate, XP as a lit meter.
    <div className={`flex shrink-0 flex-col gap-0.5 px-4 py-1.5 ${active ? "nn-panel nn-hot" : ""}`}>
      <p className="nn-pixel !text-[9px] tracking-[0.15em] text-[#f2c47a]">KAIJU HUNTER LICENCE</p>
      <p className="nn-plate nn-pixel nn-neon-cyan !text-[10px]">
        {active ? "▶ " : ""}
        {name.toUpperCase()}
      </p>
      <p className="flex items-center gap-2 text-[14px] tabular-nums text-muted">
        <span key={`xp${xp}`} className="nn-meter animate-[nn-pop_0.5s_ease-out]" title={`XP ${xp} of 5`}>
          {Array.from({ length: 5 }, (_, k) => (
            <i key={k} className={k < xp ? "on" : ""} />
          ))}
        </span>
        <span className="text-[#8bd448]">{xp} XP</span>
        <span key={`dp${dp}`} className="inline-block animate-[nn-pop_0.5s_ease-out] text-[#ff5a1f]" title="Free DP">
          {dp} DP
        </span>
        {boss !== null && <span title="Boss hearts">Boss {boss}♥</span>}
      </p>
      <p className="text-[12px] tabular-nums text-subtle">
        Deck {deck} · Discard {discard}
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
