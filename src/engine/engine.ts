// The kernel's entry points. K10 split the engine into one module per concern (ENGINE_BLUEPRINT §10):
// query, gear, reach, setup, legal, respond, actions, choices, combat, events, primitives and turn.
export { createGame } from "./setup.ts";
export { getLegalActions } from "./legal.ts";
export { applyAction } from "./actions.ts";
export { heartsLeft } from "./query.ts";
