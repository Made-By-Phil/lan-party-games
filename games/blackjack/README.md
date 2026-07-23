# Blackjack — canonical card game, flat layout

This game and [go-fish](../go-fish/) are the reference implementations for
card games. They follow the same division of labour; blackjack keeps every
concern in one top-level file (the natural starting shape), go-fish shows the
same pattern grown into a `server/` folder. Start from whichever shape fits,
and read `../../../lan-party/docs/writing-a-game.md` for the framework rules
the comments refer to.

| file | role | why it's separate |
|---|---|---|
| `game.json` | manifest: seats, settings knobs, engine range | the host reads it; settings become `ctx.settings`, already validated |
| `cards.ts` | deck primitives — build/shuffle (rng injected), hand value | pure + import-free both ways, so server and clients share it |
| `types.ts` | the public-state shape, declared once | `getPublicState()` returns it, both UIs consume it — tsc catches drift |
| `rules.ts` | settlement + dealer policy, pure functions | "unit-test the function that decides who wins" — see `tests/blackjack-rules.test.ts` |
| `bots.ts` | bot strategy + the bot contract | bots are the game's business: namespaced ids, same state machine as humans, no party points |
| `timer.ts` | single-slot phase timer | encodes the two timer duties (cancel-on-early-exit, clear-in-dispose); identical file in go-fish |
| `server.ts` | seating, phase machine, action validation | owns all mutable state; decides WHEN, the pure modules decide WHAT |
| `client.tsx` / `shared.tsx` / `ui.tsx` | phone UI / TV UI / pieces both render | thin: render state, send actions, trust nothing they compute locally |

Tests live in the repo's root `tests/` directory (not in this folder) so the
engine's `validate` never sees them: `blackjack-rules.test.ts` pins the payout
table, `blackjack-bots.test.ts` pins the strategy, and
`tests/e2e/blackjack.e2e.mjs` plays a scripted round against the real server —
it sets `LAN_PARTY_PACE=0.02` so dealer pacing and payout screens shrink and
four hands finish in about a second (see `paceScale` in `timer.ts`).
