/**
 * P3: a match played on the online server. The same shape as useMatch, so the table draws it the same way, but the
 * state is this seat's view as the server sends it, the legal actions are the server's, and an action is sent, not
 * applied here. Nothing plays itself but a pass with nothing else to choose.
 */
import { soundsFor } from "./audio";
import type { Connection, ServerMsg } from "@/components/online/net";
import { decider, type AiNote } from "@/engine/ai";
import type { GameEvent } from "@/engine/journal";
import type { GameAction, GameState } from "@/engine/types";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Beat, Fx } from "./useMatch";

type StateMsg = Extract<ServerMsg, { t: "state" }>;

export function useRemoteMatch(conn: Connection, first: StateMsg) {
  const [msg, setMsg] = useState<StateMsg>(first);
  const [fx, setFx] = useState<Fx[]>([]);
  const [beats, setBeats] = useState<Beat[]>([]);
  const [opponentOnline, setOpponentOnline] = useState(first.opponentOnline);
  const seq = useRef(0);
  const sent = useRef(false);
  const last = useRef(first);

  useEffect(
    () =>
      conn.on((m) => {
        if (m.t === "opponent") setOpponentOnline(m.online);
        if (m.t === "error") sent.current = false;
        if (m.t !== "state") return;
        sent.current = false;
        setOpponentOnline(m.opponentOnline);
        // Who just acted: whoever was deciding before this state.
        const who = decider(last.current.view);
        const wasOver = last.current.view.winner !== null;
        const prevInst = last.current.view.inst;
        last.current = m;
        soundsFor(null, m.view.events ?? [], new Set(m.view.inst.filter((i) => i.loc === "boss").map((i) => i.id)), m.view.winner, m.seat, wasOver, (id) => (m.view.inst.find((i) => i.id === id) ?? prevInst.find((i) => i.id === id))?.cardId);
        setMsg(m);
        if (m.log.length) setBeats((b) => [...b, ...m.log.map((text) => ({ key: ++seq.current, who, text }))].slice(-30));
        const marks = (m.view.events ?? []).flatMap((e: GameEvent): Fx[] => {
          const key = ++seq.current;
          if (e.type === "damage") return [{ key, kind: "damage", target: e.target, amount: e.amount }];
          if (e.type === "heal") return [{ key, kind: "heal", target: e.target, amount: e.amount }];
          if (e.type === "ko") return [{ key, kind: "ko", target: e.target, cardId: e.cardId }];
          if (e.type === "roll") return [{ key, kind: "roll", amount: e.value }];
          if (e.type === "attack") return [{ key, kind: "attack", target: e.target, by: e.attacker }];
        if (e.type === "gene") return [{ key, kind: "gene", target: e.who, gene: e.gene }];
        if (e.type === "slayer") return [{ key, kind: "slayer", target: e.target, by: e.by }];
          return [];
        });
        if (marks.length) {
          setFx((f) => [...f, ...marks]);
          const keys = new Set(marks.map((x) => x.key));
          setTimeout(() => setFx((f) => f.filter((x) => !keys.has(x.key))), 2200);
        }
      }),
    [conn],
  );

  const act = useCallback(
    (a: GameAction): boolean => {
      if (sent.current) return false;
      sent.current = true;
      conn.send({ t: "act", action: a });
      return true;
    },
    [conn],
  );

  // A combat step or a Response window with nothing to choose but a pass: passed on its own.
  const { legal } = msg;
  useEffect(() => {
    const only = legal.length === 1 ? legal[0]! : null;
    if (!only || (only.type !== "pass_combat" && only.type !== "pass_response")) return;
    const t = setTimeout(() => act(only), 250);
    return () => clearTimeout(t);
  }, [legal, act]);

  const state: GameState = msg.view;
  const turnOf = state.winner === null ? (legal.length ? msg.seat : (msg.seat ^ 1) as 0 | 1) : null;
  return {
    state,
    start: state,
    view: state,
    legal,
    act,
    history: [] as GameAction[],
    fx,
    beats,
    notes: [] as AiNote[],
    turnOf,
    paused: false,
    setPaused: (_: boolean) => undefined,
    speed: 1,
    setSpeed: (_: number) => undefined,
    seat: msg.seat,
    opponentOnline,
  };
}
export type RemoteMatch = ReturnType<typeof useRemoteMatch>;
