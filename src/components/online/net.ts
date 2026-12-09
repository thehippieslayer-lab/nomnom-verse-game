/**
 * P3: the browser's line to the online server (server/online.ts). The message shapes are the server's; this keeps one
 * WebSocket open, reconnects after a drop (and asks for its seat back), and hands each message to whoever listens.
 */
import type { GameAction, GameState } from "@/engine/types";
import { normalizeServer } from "./address";
export { normalizeServer };

export type LobbyRoom = { code: string; name: string; host: string };
export type ServerMsg =
  | { t: "lobby"; rooms: LobbyRoom[] }
  | { t: "joined"; code: string; seat: 0 | 1; token: string; roomName: string; open: boolean }
  | { t: "waiting"; code: string }
  | { t: "state"; seat: 0 | 1; view: GameState; legal: GameAction[]; log: string[]; opponentOnline: boolean }
  | { t: "opponent"; online: boolean }
  | { t: "error"; msg: string };
export type ClientMsg =
  | { t: "list" }
  | { t: "create"; name: string; roomName?: string; open: boolean; deck?: string }
  | { t: "join"; code: string; name: string; deck?: string }
  | { t: "rejoin"; code: string; token: string }
  | { t: "act"; action: GameAction }
  | { t: "leave" };

const KEY = "nn-server";
/** The server's address: set on this device, or built in (VITE_NN_SERVER), or the site the page came from. */
export function serverUrl(): string {
  try {
    const set = localStorage.getItem(KEY);
    if (set) return set;
  } catch {
    /* none set */
  }
  const built = (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_NN_SERVER;
  if (built) return built;
  if (typeof location === "undefined") return "";
  return `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`;
}
export function setServerUrl(url: string) {
  url = normalizeServer(url);
  try {
    if (url.trim()) localStorage.setItem(KEY, url.trim());
    else localStorage.removeItem(KEY);
  } catch {
    /* kept for this visit only */
  }
}

/** The seat to come back to after a reload or a drop. */
const SEAT = "nn-online-seat";
export type SavedSeat = { code: string; token: string };
export function savedSeat(): SavedSeat | null {
  try {
    const v = JSON.parse(localStorage.getItem(SEAT) ?? "null");
    return v && typeof v.code === "string" && typeof v.token === "string" ? v : null;
  } catch {
    return null;
  }
}
export function keepSeat(s: SavedSeat | null) {
  try {
    if (s) localStorage.setItem(SEAT, JSON.stringify(s));
    else localStorage.removeItem(SEAT);
  } catch {
    /* kept for this visit only */
  }
}

export type Status = "connecting" | "open" | "closed";

export class Connection {
  private ws: WebSocket | null = null;
  private listeners = new Set<(m: ServerMsg) => void>();
  private statusListeners = new Set<(s: Status) => void>();
  private retry = 0;
  private stopped = false;
  status: Status = "connecting";
  /** Sent again on every reconnect (the lobby list or the seat). */
  resume: ClientMsg | null = null;

  constructor(private url: string) {
    this.open();
  }
  private setStatus(s: Status) {
    this.status = s;
    for (const f of this.statusListeners) f(s);
  }
  private open() {
    this.setStatus("connecting");
    let ws: WebSocket;
    try {
      ws = new WebSocket(this.url);
    } catch {
      this.setStatus("closed");
      return;
    }
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0;
      this.setStatus("open");
      if (this.resume) ws.send(JSON.stringify(this.resume));
    };
    ws.onmessage = (e) => {
      let m: ServerMsg;
      try {
        m = JSON.parse(String(e.data));
      } catch {
        return;
      }
      for (const f of this.listeners) f(m);
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.setStatus("closed");
      if (this.stopped) return;
      // Back off: 1, 2, 4… up to 15 seconds.
      const wait = Math.min(15_000, 1000 * 2 ** this.retry++);
      setTimeout(() => !this.stopped && this.open(), wait);
    };
  }
  send(m: ClientMsg) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
  }
  on(f: (m: ServerMsg) => void) {
    this.listeners.add(f);
    return () => void this.listeners.delete(f);
  }
  onStatus(f: (s: Status) => void) {
    this.statusListeners.add(f);
    return () => void this.statusListeners.delete(f);
  }
  close() {
    this.stopped = true;
    this.ws?.close();
  }
}
