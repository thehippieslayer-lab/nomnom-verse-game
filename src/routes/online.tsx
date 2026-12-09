import "@/components/game/table/retro.css";
import { Table } from "@/components/game/table/Table";
import { RegionBackdrop } from "@/components/game/table/RegionBackdrop";
import { useRemoteMatch } from "@/components/game/table/useRemoteMatch";
import { Connection, keepSeat, savedSeat, serverUrl, setServerUrl, type LobbyRoom, type ServerMsg, type Status } from "@/components/online/net";
import { Button } from "@/components/ui/button";
import { STARTER_DECKS, checkDeck, deckCode, loadDecks, type Deck } from "@/data/deckbook";
import type { GameState } from "@/engine/types";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";

/**
 * P3: online play. The lobby lists open tables to join; a private table is joined by its code (or a link with it,
 * `/online?join=CODE`). The match runs on the server (server/online.ts); this page draws this seat's view.
 */
export const Route = createFileRoute("/online")({
  component: Online,
  validateSearch: (search: Record<string, unknown>): { join?: string } => (typeof search.join === "string" ? { join: search.join } : {}),
});

type StateMsg = Extract<ServerMsg, { t: "state" }>;
type Seat = { code: string; seat: 0 | 1; token: string; roomName: string; open: boolean };

function readName(): string {
  try {
    return localStorage.getItem("nn-name") ?? "";
  } catch {
    return "";
  }
}

function Online() {
  const search = Route.useSearch();
  // Everything here reads this device (name, decks, server, seat): only once the page is live (no hydration mismatch).
  const [live, setLive] = useState(false);
  useEffect(() => setLive(true), []);
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (live) {
      // The desktop app's "Host a game" opens this page with its own server (?server=).
      const given = new URLSearchParams(location.search).get("server");
      if (given) setServerUrl(given);
      setUrl(serverUrl());
    }
  }, [live]);
  const [conn, setConn] = useState<Connection | null>(null);
  useEffect(() => {
    if (!url) return;
    const c = new Connection(url);
    setConn(c);
    return () => c.close();
  }, [url]);

  const [status, setStatus] = useState<Status>("connecting");
  const [rooms, setRooms] = useState<LobbyRoom[]>([]);
  const [seat, setSeat] = useState<Seat | null>(null);
  const [first, setFirst] = useState<StateMsg | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!conn) return;
    const saved = savedSeat();
    conn.resume = saved ? { t: "rejoin", ...saved } : { t: "list" };
    const offStatus = conn.onStatus(setStatus);
    const off = conn.on((m) => {
      if (m.t === "lobby") setRooms(m.rooms);
      if (m.t === "joined") {
        setSeat(m);
        setError(null);
        keepSeat({ code: m.code, token: m.token });
        conn.resume = { t: "rejoin", code: m.code, token: m.token };
      }
      if (m.t === "state") setFirst((f) => f ?? m);
      if (m.t === "error") {
        setError(m.msg);
        // A seat that is gone: back to the lobby.
        if (/gone/.test(m.msg)) {
          keepSeat(null);
          conn.resume = { t: "list" };
          setSeat(null);
          setFirst(null);
          conn.send({ t: "list" });
        }
      }
    });
    // The socket may have opened before anyone listened: catch up.
    setStatus(conn.status);
    if (conn.status === "open") conn.send(conn.resume);
    return () => {
      off();
      offStatus();
    };
  }, [conn]);

  const leave = () => {
    conn?.send({ t: "leave" });
    keepSeat(null);
    if (conn) conn.resume = { t: "list" };
    setSeat(null);
    setFirst(null);
    conn?.send({ t: "list" });
  };

  if (conn && seat && first) return <OnlineTable key={seat.code + seat.seat} conn={conn} first={first} onLeave={leave} />;
  return (
    <div className="nn-retro flex min-h-dvh flex-col">
      <RegionBackdrop region="mountain" />
      <header className="nn-layer flex items-center gap-3 border-b-[3px] border-[#3a4a86] bg-[#0f1730]/90 px-3 py-2">
        <p className="nn-chrome text-[14px] leading-none">ONLINE</p>
        <p className={`nn-pixel !text-[9px] ${status === "open" ? "text-[#8bd448]" : "nn-blink text-[#ff5d8f]"}`}>{status === "open" ? "CONNECTED" : status === "connecting" ? "CONNECTING…" : "NO SERVER"}</p>
        <nav className="nn-pixel ml-auto flex gap-3 !text-[9px] text-[#f2c47a]">
          <Link to="/play">PLAY</Link>
          <Link to="/decks">DECKS</Link>
        </nav>
      </header>
      <main className="nn-layer mx-auto flex w-full max-w-3xl flex-col gap-3 p-4">
        {error && <p className="nn-panel border-[#ff5d8f] p-2 text-sm text-[#ffb3c8]">{error}</p>}
        {!live || !conn ? null : seat ? (
          <Waiting seat={seat} onLeave={leave} />
        ) : (
          <Lobby conn={conn} rooms={rooms} status={status} joinCode={search.join} />
        )}
        {live && <ServerSetting url={url} onChange={(u) => (setServerUrl(u), setUrl(serverUrl()))} status={status} />}
      </main>
    </div>
  );
}

function OnlineTable({ conn, first, onLeave }: { conn: Connection; first: StateMsg; onLeave: () => void }) {
  const remote = useRemoteMatch(conn, first);
  const [initial] = useState<GameState>(() => first.view);
  return <Table initial={() => initial} onNewGame={onLeave} remote={remote} />;
}

function Lobby({ conn, rooms, status, joinCode }: { conn: Connection; rooms: LobbyRoom[]; status: Status; joinCode?: string }) {
  const [name, setName] = useState(readName);
  const decks = useMemo(() => loadDecks().filter((d) => checkDeck(d).ok), []);
  const [deckId, setDeckId] = useState<string>(STARTER_DECKS[0]!.id);
  const [code, setCode] = useState((joinCode ?? "").toUpperCase());
  const [open, setOpen] = useState(true);
  const deck: Deck | undefined = decks.find((d) => d.id === deckId);
  const keepName = (n: string) => {
    setName(n);
    try {
      localStorage.setItem("nn-name", n);
    } catch {
      /* kept for this visit */
    }
  };
  const ready = status === "open";
  const deckField = deck ? deckCode(deck) : undefined;
  return (
    <>
      <section className="nn-panel flex flex-col gap-2 p-4">
        <p className="nn-pixel nn-neon-acid !text-[11px]">EXPLORER</p>
        <label className="flex items-center gap-2 text-sm">
          Name
          <input value={name} maxLength={20} onChange={(e) => keepName(e.target.value)} placeholder="Explorer" className="flex-1 border-2 border-[#3a4a86] bg-[#17203a] px-2 py-1 text-[#f4ead2]" />
        </label>
        <label className="flex items-center gap-2 text-sm">
          Deck
          <select value={deckId} onChange={(e) => setDeckId(e.target.value)} className="flex-1 border-2 border-[#3a4a86] bg-[#17203a] px-2 py-1 text-[#f4ead2]">
            {decks.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
      </section>

      {joinCode ? null : (
        <section className="nn-panel flex flex-col gap-2 p-4">
          <p className="nn-pixel nn-neon-acid !text-[11px]">NEW TABLE</p>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={open} onChange={(e) => setOpen(e.target.checked)} />
            List it in the lobby (otherwise only people with its code can join)
          </label>
          <Button disabled={!ready} onClick={() => conn.send({ t: "create", name, open, deck: deckField })}>
            Open a table
          </Button>
        </section>
      )}

      <section className="nn-panel flex flex-col gap-2 p-4">
        <p className="nn-pixel nn-neon-acid !text-[11px]">JOIN BY CODE</p>
        <div className="flex gap-2">
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4))}
            placeholder="ABCD"
            aria-label="Table code"
            className="nn-pixel w-28 border-2 border-[#3a4a86] bg-[#17203a] px-2 py-1 text-center !text-[14px] tracking-[0.3em] text-[#f4ead2]"
          />
          <Button disabled={!ready || code.length !== 4} onClick={() => conn.send({ t: "join", code, name, deck: deckField })}>
            Join
          </Button>
        </div>
      </section>

      <section className="nn-panel flex flex-col gap-2 p-4">
        <p className="nn-pixel nn-neon-acid !text-[11px]">OPEN TABLES</p>
        {rooms.length === 0 ? (
          <p className="text-sm text-muted">No open tables right now. Open one, or share a code with a friend.</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {rooms.map((r) => (
              <li key={r.code} className="flex items-center gap-2 border-b border-[#2b3a5e] py-1">
                <span className="flex-1">
                  {r.name} <span className="text-xs text-muted">· {r.host}</span>
                </span>
                <Button disabled={!ready} onClick={() => conn.send({ t: "join", code: r.code, name, deck: deckField })}>
                  Join
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function Waiting({ seat, onLeave }: { seat: Seat; onLeave: () => void }) {
  const link = typeof location === "undefined" ? "" : `${location.origin}/online?join=${seat.code}`;
  const [copied, setCopied] = useState(false);
  return (
    <section className="nn-panel flex flex-col items-center gap-3 p-6 text-center">
      <p className="nn-pixel nn-neon-acid !text-[11px]">{seat.roomName.toUpperCase()}</p>
      <p className="text-sm">Waiting for a challenger. Share this code{seat.open ? " (the table is also listed in the lobby)" : ""}:</p>
      <p className="nn-pixel nn-neon-pink !text-[32px] tracking-[0.3em]">{seat.code}</p>
      <p className="break-all text-xs text-muted">{link}</p>
      <div className="flex gap-2">
        <Button
          onClick={() => {
            navigator.clipboard?.writeText(link).then(() => setCopied(true), () => undefined);
          }}
        >
          {copied ? "Copied" : "Copy link"}
        </Button>
        <Button variant="ghost" onClick={onLeave}>
          Close the table
        </Button>
      </div>
      <p className="nn-blink nn-pixel !text-[9px] text-[#f2c47a]">WAITING…</p>
    </section>
  );
}

function ServerSetting({ url, onChange, status }: { url: string; onChange: (u: string) => void; status: Status }) {
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(url);
  if (!edit)
    return (
      <p className="text-xs text-muted">
        Server: {url} {status === "closed" && "(not answering)"}{" "}
        <button className="underline" onClick={() => (setV(url), setEdit(true))}>
          change
        </button>
        <br />
        On the same wifi as a friend hosting from the desktop app (Online &gt; Host a game): change this to the address their app shows.
      </p>
    );
  return (
    <div className="flex items-center gap-2 text-xs">
      <input value={v} onChange={(e) => setV(e.target.value)} placeholder="192.168.1.5 (the host's address) or wss://example.com/ws" className="flex-1 border-2 border-[#3a4a86] bg-[#17203a] px-2 py-1 text-[#f4ead2]" />
      <Button onClick={() => (onChange(v), setEdit(false))}>Save</Button>
      <Button variant="ghost" onClick={() => (onChange(""), setEdit(false))}>
        Default
      </Button>
    </div>
  );
}
