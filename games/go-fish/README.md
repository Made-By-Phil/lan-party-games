# Go Fish — canonical card game, folder layout

This game and [blackjack](../blackjack/) are the reference implementations for
card games. They follow the same division of labour; blackjack keeps every
concern in one top-level file (the natural starting shape), Go Fish shows that
pattern grown into a `server/` folder — the host accepts `server.ts` *or*
`server/index.ts`, never both. Read
`../../../lan-party/docs/writing-a-game.md` for the framework rules the
comments refer to.

| file | role | why it's separate |
|---|---|---|
| `game.json` | manifest: seats, settings knobs, engine range | the host reads it; settings become `ctx.settings`, already validated |
| `cards.ts` | deck primitives — build/shuffle (rng injected), labels, sort | pure + import-free both ways, so server and clients share it |
| `types.ts` | the public/private state shapes, declared once | `getPublicState()` returns them, both UIs consume them — tsc catches drift, and what's *absent* (hands) documents the hidden information |
| `timer.ts` | single-slot phase timer | encodes the two timer duties (cancel-on-early-exit, clear-in-dispose); identical file in blackjack |
| `server/rules.ts` | the whole mechanic as pure functions | `(state, move) → state`, rng injected — whole games run in tests; also scoring, normalised so the winner lands on 100 |
| `server/bots.ts` | bot brain + public ask-memory + the bot contract | bots are the game's business: namespaced ids, same `applyAsk` path as humans, no party points; the brain doubles as auto-play for absent players |
| `server/index.ts` | seating, phase machine, action validation | owns all mutable state; decides WHEN, the pure modules decide WHAT |
| `client.tsx` / `shared.tsx` / `ui.tsx` | phone UI / TV UI / pieces both render | thin: render state, send intents, validate nothing locally |

Unlike open-handed blackjack, Go Fish has hidden information — see how
`getPublicState()` sends hand *counts* while `getPlayerState()` sends each
player only their own cards, and how `server/bots.ts` builds its memory from
public asks rather than peeking.

Tests live in the repo's root `tests/` directory (not in this folder) so the
engine's `validate` never sees them: `go-fish-rules.test.ts` drives complete
seeded games through the pure rules, and `tests/e2e/go-fish.e2e.mjs` plays a
scripted round against the real server — it sets `LAN_PARTY_PACE=0.02` so the
reveal/results pauses shrink and a full 13-book round finishes in seconds
(see `paceScale` in `timer.ts`).
