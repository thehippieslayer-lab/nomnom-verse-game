import { applyAction, createGame, getLegalActions } from "./engine.ts";
import { view } from "./view.ts";
import type { GameAction, GameState, MatchSetup } from "./types.ts";

function stable(s: GameState): string {
  return JSON.stringify({
    seed: s.seed,
    turn: s.turn,
    active: s.active,
    first: s.first,
    rolls: s.rolls,
    phase: s.phase,
    winner: s.winner,
    revealed: s.revealed,
    players: s.players.map((p) => ({
      deck: p.deck,
      hand: p.hand,
      discard: p.discard,
      xp: p.xp,
      dpFree: p.dpFree,
      kept: p.kept,
      mulligans: p.mulligans,
      starter: p.starter,
    })),
    inst: s.inst,
    activeAlly: s.activeAlly,
    combat: s.combat,
    window: s.window,
    queue: s.queue,
    queueResume: s.queueResume,
    stack: s.stack,
    nextInst: s.nextInst,
    firstTurnDrawSkip: s.firstTurnDrawSkip,
    dice: s.dice,
    nomsterCalled: s.nomsterCalled,
    effects: s.effects,
    counters: s.counters,
    // Unset in most states, so these leave older hashes as they were.
    rewrites: s.rewrites,
    moving: s.moving,
    moveSteps: s.moveSteps,
    moveFrom: s.moveFrom,
    moveLinePending: s.moveLinePending,
    moveAllow: s.moveAllow,
    // The rules stage of a lesson (unset in a full game, so those hashes stay as they were; audit 2026-12-21, item 5).
    stage: s.stage,
  });
}

function hash32(str: string): string {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

export const Kernel = {
  create: createGame,
  legal: getLegalActions,
  /** What one explorer may see (K12): the table and the AI read this, never the whole state. */
  view,
  apply: applyAction,
  hash(s: GameState): string {
    return hash32(stable(s));
  },
  replay(setup: MatchSetup, actions: GameAction[]): GameState {
    let s = createGame(setup);
    for (const a of actions) s = applyAction(s, a);
    return s;
  },
};

export type { GameAction, GameState, MatchSetup };
