/**
 * P3: online play. One small Node program: it serves the game's pages (the single-page build in dist/client, as the
 * desktop app does) and runs the lobby and the matches over a WebSocket at /ws.
 *
 * The rules engine runs here, not in the browsers (ENGINE_BLUEPRINT: the table reads views). Each player sends the
 * action they choose; the server checks it is theirs to make and is legal, applies it, and sends each player only their
 * view of the match (K12): their hand, never the other's, no deck order, no dice seed. So nobody can see or cheat past
 * what the table would show them.
 *
 * Lobby: a player creates a room (public, listed for anyone to join, or private, joined by its code) and brings a deck
 * (a share code from /decks, or a starter). When the second player joins, the match starts. A player who drops can come
 * back to their seat: the browser keeps the room's seat token.
 *
 *   node --experimental-strip-types server/online.ts          (PORT=8787, WEB=dist/client by default)
 */
import { createServer } from "node:http";
import { randomBytes, randomInt } from "node:crypto";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { WebSocketServer, type WebSocket } from "ws";
import { decider } from "../src/engine/ai.ts";
import { Kernel } from "../src/engine/kernel.ts";
import type { GameAction, GameState } from "../src/engine/types.ts";
import { logSince } from "../src/engine/view.ts";
import { logCount } from "../src/engine/query.ts";
import { STARTER_DECKS, checkDeck, readDeckCode, type Deck } from "../src/data/deckbook.ts";

const PORT = Number(process.env.PORT ?? 8787);
const WEB = process.env.WEB ?? "dist/client";

type Seat = { name: string; token: string; ws: WebSocket | null; deck: Omit<Deck, "id"> };
export type Room = {
  code: string;
  name: string;
  open: boolean;
  created: number;
  seats: [Seat | null, Seat | null];
  state: GameState | null;
  /** How far each seat has been sent the log: the state's logCount at its last push (not a length: the log holds 80 lines). */
  sent: [number, number];
  touched: number;
};

const rooms = new Map<string, Room>();
/** Who is looking at the lobby (sent its list as it changes). */
const watching = new Set<WebSocket>();

// ---- Messages ----

export type ClientMsg =
  | { t: "list" }
  | { t: "create"; name: string; roomName?: string; open: boolean; deck?: string }
  | { t: "join"; code: string; name: string; deck?: string }
  | { t: "rejoin"; code: string; token: string }
  | { t: "act"; action: GameAction }
  | { t: "leave" };

export type LobbyRoom = { code: string; name: string; host: string };
export type ServerMsg =
  | { t: "lobby"; rooms: LobbyRoom[] }
  | { t: "joined"; code: string; seat: 0 | 1; token: string; roomName: string; open: boolean }
  | { t: "waiting"; code: string }
  | { t: "state"; seat: 0 | 1; view: GameState; legal: GameAction[]; log: string[]; opponentOnline: boolean }
  | { t: "opponent"; online: boolean }
  | { t: "error"; msg: string };

function send(ws: WebSocket | null | undefined, m: ServerMsg) {
  if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify(m));
}

const CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // no I or O, easy to read aloud
function newCode(): string {
  for (;;) {
    const c = Array.from({ length: 4 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join("");
    if (!rooms.has(c)) return c;
  }
}

function deckFrom(code: string | undefined, fallback: Deck): Omit<Deck, "id"> {
  const d = code ? readDeckCode(code) : null;
  return d && checkDeck(d).ok ? d : fallback;
}

function lobbyList(): LobbyRoom[] {
  return [...rooms.values()].filter((r) => r.open && !r.state && r.seats[0] && !r.seats[1]).map((r) => ({ code: r.code, name: r.name, host: r.seats[0]!.name }));
}
function lobbyChanged() {
  const m: ServerMsg = { t: "lobby", rooms: lobbyList() };
  for (const ws of watching) send(ws, m);
}

/** Each seat's view of the match, the actions it may take now, and the log lines it has not seen. */
function push(r: Room) {
  const s = r.state;
  if (!s) return;
  const legal = Kernel.legal(s);
  const who = s.winner === null && legal.length ? decider(s) : null;
  for (const seat of [0, 1] as const) {
    const st = r.seats[seat];
    if (!st?.ws) continue;
    send(st.ws, {
      t: "state",
      seat,
      view: Kernel.view(s, seat),
      legal: who === seat ? legal : [],
      log: logSince(s, r.sent[seat], seat),
      opponentOnline: !!r.seats[seat ^ 1]?.ws,
    });
    r.sent[seat] = logCount(s);
  }
}

function start(r: Room) {
  const [a, b] = r.seats as [Seat, Seat];
  r.state = Kernel.create({
    seed: randomInt(2 ** 31),
    names: [a.name, b.name],
    decks: [[...a.deck.cards], [...b.deck.cards]],
    sectors: [[...a.deck.sectors], [...b.deck.sectors]],
    bosses: [a.deck.boss, b.deck.boss],
  });
  r.sent = [0, 0];
  push(r);
  lobbyChanged();
}

// ---- One connection ----

type Conn = { room: Room | null; seat: 0 | 1 | null };

function cleanName(n: unknown): string {
  const s = String(n ?? "").replace(/[^\p{L}\p{N} _.'-]/gu, "").trim().slice(0, 20);
  return s || "Explorer";
}

export function handle(ws: WebSocket, c: Conn, m: ClientMsg) {
  if (m.t === "list") {
    watching.add(ws);
    send(ws, { t: "lobby", rooms: lobbyList() });
    return;
  }
  if (m.t === "create") {
    const code = newCode();
    const token = randomBytes(16).toString("hex");
    const r: Room = {
      code,
      name: cleanName(m.roomName) || `${cleanName(m.name)}'s table`,
      open: !!m.open,
      created: Date.now(),
      seats: [{ name: cleanName(m.name), token, ws, deck: deckFrom(m.deck, STARTER_DECKS[0]!) }, null],
      state: null,
      sent: [0, 0],
      touched: Date.now(),
    };
    rooms.set(code, r);
    Object.assign(c, { room: r, seat: 0 });
    watching.delete(ws);
    send(ws, { t: "joined", code, seat: 0, token, roomName: r.name, open: r.open });
    send(ws, { t: "waiting", code });
    lobbyChanged();
    return;
  }
  if (m.t === "join") {
    const r = rooms.get(String(m.code ?? "").toUpperCase().trim());
    if (!r) return send(ws, { t: "error", msg: "No table with that code." });
    if (r.seats[1] || r.state) return send(ws, { t: "error", msg: "That table is full." });
    const token = randomBytes(16).toString("hex");
    r.seats[1] = { name: cleanName(m.name), token, ws, deck: deckFrom(m.deck, STARTER_DECKS[1]!) };
    r.touched = Date.now();
    Object.assign(c, { room: r, seat: 1 });
    watching.delete(ws);
    send(ws, { t: "joined", code: r.code, seat: 1, token, roomName: r.name, open: r.open });
    start(r);
    return;
  }
  if (m.t === "rejoin") {
    const r = rooms.get(String(m.code ?? "").toUpperCase());
    const seat = r ? r.seats.findIndex((x) => x && x.token === m.token) : -1;
    if (!r || seat < 0) return send(ws, { t: "error", msg: "That seat is gone (the table closed)." });
    const st = r.seats[seat]!;
    if (st.ws && st.ws !== ws) st.ws.close();
    st.ws = ws;
    r.touched = Date.now();
    Object.assign(c, { room: r, seat });
    watching.delete(ws);
    send(ws, { t: "joined", code: r.code, seat: seat as 0 | 1, token: st.token, roomName: r.name, open: r.open });
    if (r.state) {
      r.sent[seat as 0 | 1] = 0;
      push(r);
    } else send(ws, { t: "waiting", code: r.code });
    send(r.seats[seat ^ 1]?.ws, { t: "opponent", online: true });
    return;
  }
  if (m.t === "act") {
    const r = c.room;
    if (!r?.state || c.seat === null) return send(ws, { t: "error", msg: "You are not at a table." });
    const s = r.state;
    if (s.winner !== null) return;
    const legal = Kernel.legal(s);
    if (!legal.length || decider(s) !== c.seat) return send(ws, { t: "error", msg: "It is not your move." });
    const want = JSON.stringify(m.action);
    const a = legal.find((x) => JSON.stringify(x) === want);
    if (!a) return send(ws, { t: "error", msg: "That move is not legal now." });
    r.state = Kernel.apply(s, a);
    r.touched = Date.now();
    push(r);
    return;
  }
  if (m.t === "leave") {
    const r = c.room;
    if (r) {
      if (!r.state) rooms.delete(r.code);
      else {
        const st = r.seats[c.seat!];
        if (st) st.ws = null;
        send(r.seats[(c.seat! ^ 1) as 0 | 1]?.ws, { t: "opponent", online: false });
      }
      lobbyChanged();
    }
    Object.assign(c, { room: null, seat: null });
  }
}

function dropped(ws: WebSocket, c: Conn) {
  watching.delete(ws);
  const r = c.room;
  if (!r || c.seat === null) return;
  const st = r.seats[c.seat];
  if (st?.ws === ws) st.ws = null;
  send(r.seats[(c.seat ^ 1) as 0 | 1]?.ws, { t: "opponent", online: false });
}

/** Tables nobody is at go: a waiting table after 10 minutes, a match after an hour. */
function sweep() {
  const now = Date.now();
  for (const r of rooms.values()) {
    const anyone = r.seats.some((x) => x?.ws);
    if (!anyone && now - r.touched > (r.state ? 60 : 10) * 60_000) rooms.delete(r.code);
  }
  lobbyChanged();
}

// ---- The server ----

type Handler = (dir: string | string[]) => (req: unknown, res: unknown) => void;

/**
 * `opts.handler`: the page server to use (the desktop app passes its own, with any patch first); `opts.host`: the
 * address to listen on (all of the computer's by default, so others on the network can reach it).
 */
export function startServer(port = PORT, web: string | string[] = WEB, opts: { handler?: Handler; host?: string } = {}) {
  const handler = opts.handler ?? (createRequire(import.meta.url)("../electron/serve.cjs") as { handler: Handler }).handler;
  const dirs = Array.isArray(web) ? web : [web];
  const pages = dirs.some((d) => existsSync(d)) ? handler(web) : null;
  const server = createServer((req, res) => {
    if (req.url === "/health") return void res.writeHead(200, { "Content-Type": "text/plain" }).end("ok");
    if (pages) return pages(req, res);
    res.writeHead(404, { "Content-Type": "text/plain" }).end("The game's pages are not built here (npm run desktop builds them).");
  });
  const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 64 * 1024 });
  // The WebSocket server repeats the HTTP server's errors (a port in use): answered by the listen promise below.
  wss.on("error", () => undefined);
  wss.on("connection", (ws) => {
    const c: Conn = { room: null, seat: null };
    ws.on("message", (data) => {
      let m: ClientMsg;
      try {
        m = JSON.parse(String(data));
      } catch {
        return;
      }
      try {
        handle(ws, c, m);
      } catch (e) {
        send(ws, { t: "error", msg: `The server could not do that: ${String((e as Error).message ?? e)}` });
      }
    });
    ws.on("close", () => dropped(ws, c));
  });
  const timer = setInterval(sweep, 60_000);
  server.on("close", () => clearInterval(timer));
  return new Promise<{ port: number; close: () => void }>((resolve, reject) => {
    // A port in use (another copy hosting) is an error the caller can answer (the desktop app tries another).
    server.once("error", (e) => {
      clearInterval(timer);
      wss.close();
      reject(e);
    });
    server.listen({ port, host: opts.host }, () => {
      const p = (server.address() as { port: number }).port;
      resolve({
        port: p,
        close: () => {
          for (const ws of wss.clients) ws.terminate();
          wss.close();
          server.close();
        },
      });
    });
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  startServer().then(({ port }) => console.log(`NomNom Verse online: http://localhost:${port} (lobby at /online, WebSocket at /ws)`));
}
