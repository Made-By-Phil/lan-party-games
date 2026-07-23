// server/index.ts — Go Fish's authoritative game server.
//
// This game and blackjack are the canonical card-game examples. Blackjack
// shows the FLAT layout (one file per concern at the top level); Go Fish shows
// the same pattern grown into a server/ folder — the host accepts either
// server.ts or server/index.ts, and the division of labour is identical:
//
//   ../cards.ts      pure card primitives (shared with the clients)
//   ../types.ts      the public-state shape, declared once; getPublicState()
//                    returns it, both UIs consume it — tsc catches drift
//   ../timer.ts      the one-pending-transition scheduler
//   ./rules.ts       pure "what does it mean" logic — asks, books, scoring
//   ./bots.ts        bot brains + the bot contract
//   THIS file        seating, phase machine, timers, action validation. It
//                    owns all mutable state and decides WHEN things happen;
//                    the pure modules decide WHAT they mean.
//
// The phase machine, one full game of Go Fish:
//
//        ┌── asker goes again ("got"/"lucky") ──┐
//        ▼                                      │
//    ask ──resolve──▶ reveal (blocking pause) ──┤
//        ▲                                      └── turn passes ("fish") ──┐
//        └──────────────────────────────────────────────────────────────────┘
//                    reveal ──all 13 books down──▶ results ──▶ ctx.end
//
// The reveal pause exists so the table can read what just happened — and it is
// a real PHASE, entered synchronously when the ask resolves, not a timer over
// a still-live ask phase. A shipped game paused with the old phase live and a
// fast player legally acted twice; onAction's guards were correct, the state
// they guarded was stale.

import type { GameContext, GameServer } from "lan-party/sdk";
import { sortCards } from "../cards.ts";
import { paceScale, phaseTimer } from "../timer.ts";
import type { FishMove, FishPhase, FishPublicState, FishYouState } from "../types.ts";
import { applyAsk, deal, gameOver, isValidAsk, pointsFor, totalBooks, type TableState } from "./rules.ts";
import { botChoose, botSeats, clearRank, noteRank, type Known } from "./bots.ts";

const MAX_SEATS = 6; // matches maxPlayers in game.json
// Spectacle pauses scale with LAN_PARTY_PACE so e2e tests run in seconds —
// see paceScale in timer.ts. The turn clock (a party setting) never scales.
const PACE = paceScale();
const REVEAL_MS = 2_600 * PACE; // long enough to read "X asked Y…", short enough to keep pace
const RESULTS_MS = 6_000 * PACE; // final standings before ctx.end
const AUTO_MS = 900 * PACE; // bots (and absent players) "think" briefly so the table can follow

export default function createGame(ctx: GameContext): GameServer {
  // Settings arrive validated and clamped, read once at round start.
  const turnMs = (ctx.settings.turnSeconds as number) * 1000;

  // Humans seat first (seat order is play order); bots fill what's left, and
  // a lone human always gets at least one opponent.
  const humans = ctx.players.slice(0, MAX_SEATS);
  const table: TableState = deal([
    ...humans.map((player) => ({ id: player.id, name: player.name, bot: false })),
    ...botSeats(ctx.settings.bots as number, MAX_SEATS - humans.length, 2 - humans.length),
  ], Math.random);

  const known: Known = {}; // public ask-memory, fed to bots and auto-play
  const gone = new Set<string>(); // disconnected players — auto-played until they return
  let phase: FishPhase = "ask";
  let deadline = 0; // epoch ms; clients render the countdown themselves
  let lastMove: FishMove | null = null;
  let ended = false;
  const timer = phaseTimer(); // the single pending transition — see timer.ts

  function showResults(): void {
    // Hold a results phase before ctx.end so players actually see the final
    // standings — there is no shell-provided game-over screen.
    phase = "results";
    deadline = Date.now() + RESULTS_MS;
    timer.arm(RESULTS_MS, () => {
      ended = true;
      timer.dispose();
      const best = Math.max(0, ...table.seats.map((seat) => seat.books.length));
      const winners = table.seats.filter((seat) => seat.books.length === best).map((seat) => seat.name);
      // pointsFor filters bots: they rank in the standings the clients render,
      // but score nothing in the party ledger. The summary may still name one.
      ctx.end({ pointsByPlayer: pointsFor(table.seats), summary: `${winners.join(" & ")} win${winners.length === 1 ? "s" : ""} with ${best} book${best === 1 ? "" : "s"}` });
    });
  }

  /** Resolve an already-validated ask and enter the blocking reveal pause. */
  function doAsk(target: number, rank: number): void {
    const asker = table.seats[table.turn]!;
    const targetSeat = table.seats[target]!;
    const result = applyAsk(table, target, rank);
    // Update the public ask-memory exactly as a human listener would:
    // the target just gave up (or proved they lack) every copy of the rank;
    // the asker revealed they hold it — unless it just left in a book;
    // a booked rank is out of every hand for good.
    clearRank(known, targetSeat.id, rank);
    if (result.books.includes(rank)) clearRank(known, asker.id, rank); else noteRank(known, asker.id, rank);
    result.books.forEach((made) => table.seats.forEach((seat) => clearRank(known, seat.id, made)));
    lastMove = { askerId: asker.id, targetId: targetSeat.id, rank, outcome: result.outcome, count: result.count, books: result.books };
    // Enter the reveal phase NOW, synchronously — onAction rejects everything
    // that arrives before the timer moves us on. Arming also replaces the
    // still-pending turn clock (single-slot timer), so an early ask can never
    // leave the old deadline firing into this pause.
    phase = "reveal";
    deadline = Date.now() + REVEAL_MS;
    timer.arm(REVEAL_MS, () => { if (gameOver(table) || table.turn < 0) showResults(); else armTurn(); ctx.update(); });
  }

  /** Auto-play for bots, timeouts, and the disconnected — same rules, same path. */
  function autoAsk(): void {
    const choice = botChoose(table, table.turn, known, Math.random);
    if (choice) doAsk(choice.target, choice.rank); else showResults();
  }

  function armTurn(): void {
    // By conservation an unreachable 13th book can't happen, but check the
    // stuck case anyway: turn player holding the only cards with a dry pond.
    if (gameOver(table) || table.turn < 0 || !table.seats.some((seat, index) => index !== table.turn && seat.hand.length)) { showResults(); return; }
    const seat = table.seats[table.turn]!;
    // A disconnected player is auto-played on THIS and every later turn —
    // "never stall" means the whole round, not just the turn they left on.
    const auto = seat.bot || gone.has(seat.id);
    phase = "ask";
    deadline = Date.now() + (auto ? AUTO_MS : turnMs);
    timer.arm(auto ? AUTO_MS : turnMs, () => { autoAsk(); ctx.update(); });
  }

  armTurn();
  return {
    dispose() { ended = true; timer.dispose(); },

    /**
     * `action` is EXACTLY what a client sent — validate everything: shape,
     * phase, whose turn, then isValidAsk for the game-legal part. Anything
     * that doesn't fit is silently ignored.
     */
    onAction(playerId, action) {
      if (ended || phase !== "ask" || typeof action !== "object" || action === null) return;
      const candidate = action as { type?: unknown; target?: unknown; rank?: unknown };
      if (candidate.type !== "ask" || typeof candidate.target !== "string" || typeof candidate.rank !== "number") return;
      const seat = table.seats[table.turn];
      if (!seat || seat.id !== playerId || seat.bot) return;
      const target = table.seats.findIndex((other) => other.id === candidate.target);
      if (target < 0 || !isValidAsk(table, table.turn, target, candidate.rank)) return;
      doAsk(target, candidate.rank); // arming the reveal replaces the turn clock
    },

    // Liveness is the game's job to track — the framework will not pause,
    // skip, or remove anyone. The `gone` set is what makes armTurn auto-play
    // an absent player on every later turn too.
    onPlayerDisconnect(playerId) {
      gone.add(playerId);
      if (phase === "ask" && table.seats[table.turn]?.id === playerId) {
        deadline = Date.now() + AUTO_MS;
        timer.arm(AUTO_MS, () => { autoAsk(); ctx.update(); });
      }
    },
    onPlayerReconnect(playerId) { gone.delete(playerId); },

    /**
     * Broadcast to everyone. Hands appear as COUNTS only — the cards
     * themselves are omitted, not hidden client-side. Books are face-up on a
     * real table, so those are public by rank.
     */
    getPublicState(): FishPublicState {
      return {
        phase, deadline, deckCount: table.deck.length, totalBooks: totalBooks(table), lastMove,
        turnId: phase === "ask" ? table.seats[table.turn]?.id ?? null : null,
        seats: table.seats.map((seat) => ({ id: seat.id, name: seat.name, bot: seat.bot, cards: seat.hand.length, books: seat.books, gone: gone.has(seat.id) })),
      };
    },

    /** The private overlay: each player's own hand, and nothing else. */
    getPlayerState(playerId): FishYouState {
      const seat = table.seats.find((candidate) => candidate.id === playerId);
      return { hand: seat ? sortCards(seat.hand) : [] };
    },
  };
}
