// server.ts — Blackjack's authoritative game server. Five hands, everyone
// starts with 100 chips, open cards, dealer hits to 16 / stands on all 17s.
//
// This game and go-fish are the canonical card-game examples. Blackjack shows
// the FLAT layout (one file per concern, all at the top level); go-fish shows
// the same pattern grown into a server/ folder. The division of labour is
// identical in both:
//
//   cards.ts   pure card primitives (shared with the clients)
//   rules.ts   pure "what does it mean" logic — settlement, dealer policy
//   bots.ts    bot brains + the bot contract (namespaced ids, no ledger points)
//   types.ts   the public-state shape, declared once, returned by
//              getPublicState() and consumed by both UIs — so the client can
//              never drift from what the server actually sends
//   timer.ts   the one-pending-transition scheduler
//   server.ts  THIS file: seating, phase machine, timers, validation. It owns
//              all mutable state and decides WHEN things happen; the pure
//              modules decide WHAT they mean.
//
// The phase machine, one hand of blackjack:
//
//   betting ──all bets in──▶ turns ──last seat done──▶ dealer ──▶ payout
//      ▲                                                            │
//      └────────────── next hand (until TOTAL_HANDS) ───────────────┘
//                                                     └──▶ results ──▶ ctx.end
//
// Every transition is driven either by the last awaited action arriving or by
// the single armed timer — never both racing each other (see timer.ts).

import type { GameContext, GameServer } from "lan-party/sdk";
import { buildShoe, handValue, isBlackjack, type Card } from "./cards.ts";
import { botSeats, decideBet, decideMove, isBot, playerPoints } from "./bots.ts";
import { dealerShouldDraw, settleSeat } from "./rules.ts";
import { paceScale, phaseTimer } from "./timer.ts";
import {
  BET_OPTIONS,
  type HandResult,
  type Phase,
  type PublicState,
  type SeatStatus,
} from "./types.ts";

const START_CHIPS = 100;
const MAX_SEATS = 7; // matches maxPlayers in game.json
const MIN_BET = 5;
const DECKS = 4;
const RESHUFFLE_BELOW = 52; // rebuild the shoe before a deal when it runs low
const BET_MS = 20_000; // player-facing clocks never scale with PACE
const TURN_MS = 25_000;
// Spectacle pauses scale with LAN_PARTY_PACE so e2e tests run in seconds —
// see paceScale in timer.ts.
const PACE = paceScale();
const DEALER_STEP_MS = 700 * PACE; // pacing between dealer draws
const BOT_STEP_MS = 900 * PACE; // bots pause so the table can follow their play
const PAYOUT_MS = 3_500 * PACE; // how long the per-hand results stay up
const RESULTS_MS = 5_000 * PACE; // final standings before ctx.end

/**
 * The server's private view of a seat. Note it is a superset of the public
 * one: `connected` and the raw card objects live here, and getPublicState()
 * chooses what to project. Blackjack is played open so the projection is
 * nearly total — go-fish shows the hidden-hand version of this split.
 */
interface Seat {
  id: string;
  name: string;
  chips: number;
  bet: number;
  cards: Card[];
  status: SeatStatus;
  doubled: boolean;
  result: HandResult;
  net: number;
  connected: boolean;
}

export default function createGame(ctx: GameContext): GameServer {
  // Settings are read once at round start (the host locks them mid-round) and
  // arrive validated and clamped — no `?? default` needed here.
  const TOTAL_HANDS = ctx.settings.hands as number;

  const newSeat = (id: string, name: string): Seat => ({
    id,
    name,
    chips: START_CHIPS,
    bet: 0,
    cards: [],
    status: "betting",
    doubled: false,
    result: null,
    net: 0,
    connected: true,
  });

  // Humans take their seats first; bots fill what's left, up to the number the
  // party asked for. Seat order is the play order, so bots sit after players.
  const seats: Seat[] = ctx.players.map((p) => newSeat(p.id, p.name));
  const free = Math.max(0, MAX_SEATS - seats.length);
  for (const b of botSeats(ctx.settings.bots as number, free)) {
    seats.push(newSeat(b.id, b.name));
  }

  let phase: Phase = "betting";
  let hand = 1;
  let deadline: number | null = null; // epoch ms; clients render the countdown
  let shoe: Card[] = buildShoe(DECKS, Math.random);
  let dealerCards: Card[] = [];
  let holeHidden = true;
  let turnIdx = -1;
  let ended = false;
  const timer = phaseTimer(); // the single pending transition — see timer.ts

  function draw(): Card {
    let c = shoe.pop();
    if (!c) {
      shoe = buildShoe(DECKS, Math.random);
      c = shoe.pop()!;
    }
    return c;
  }

  // ---- hand lifecycle -----------------------------------------------------

  function startBetting(): void {
    phase = "betting";
    dealerCards = [];
    holeHidden = true;
    turnIdx = -1;
    let anyoneCanBet = false;
    for (const s of seats) {
      s.bet = 0;
      s.cards = [];
      s.doubled = false;
      s.result = null;
      s.net = 0;
      if (s.chips >= MIN_BET) {
        s.status = "betting";
        anyoneCanBet = true;
      } else {
        s.status = "out";
      }
    }
    if (!anyoneCanBet) return finishRound(); // whole table is broke — wrap up early
    deadline = Date.now() + BET_MS;
    timer.arm(BET_MS, () => {
      for (const s of seats) if (s.status === "betting") placeBet(s, MIN_BET);
      // Timer-driven mutation: the host doesn't know state changed unless we
      // say so. (Action-driven changes rebroadcast automatically.)
      ctx.update();
    });
    // "Never stall" applies to every hand, not just the one a player left in:
    // anyone already disconnected bets the minimum right now.
    for (const s of seats) {
      if (s.status === "betting" && !s.connected) placeBet(s, MIN_BET);
    }
    // Bots decide immediately — nobody is waiting on them to tap a button.
    for (const s of seats) {
      if (s.status === "betting" && isBot(s.id)) {
        placeBet(s, decideBet(s.chips, BET_OPTIONS));
      }
    }
  }

  function placeBet(s: Seat, amount: number): void {
    if (phase !== "betting" || s.status !== "betting") return;
    s.bet = amount;
    s.chips -= amount;
    s.status = "bet";
    maybeDeal();
  }

  /**
   * Deal as soon as the LAST bet lands instead of sitting out the clock. The
   * bet timer is still armed at this moment — deal() arming the next
   * transition is what disarms it (single-slot timer), which is exactly the
   * "cancel a phase's timer when the phase ends early" duty.
   */
  function maybeDeal(): void {
    if (phase !== "betting") return;
    if (seats.some((s) => s.status === "betting")) return;
    deal();
  }

  function deal(): void {
    if (shoe.length < RESHUFFLE_BELOW) shoe = buildShoe(DECKS, Math.random);
    const active = seats.filter((s) => s.status === "bet");
    // Casino order: one card around the table, dealer, second card around,
    // dealer's hole card.
    for (const s of active) s.cards = [draw()];
    dealerCards = [draw()];
    for (const s of active) s.cards.push(draw());
    dealerCards.push(draw()); // hole card — omitted from public state below
    holeHidden = true;
    for (const s of active) {
      s.status = isBlackjack(s.cards) ? "blackjack" : "playing";
    }
    phase = "turns";
    turnIdx = -1;
    advanceTurn(); // always ends by arming the next transition

  }

  function advanceTurn(): void {
    let i = turnIdx + 1;
    while (i < seats.length && seats[i]!.status !== "playing") i++;
    if (i >= seats.length) return startDealer();
    turnIdx = i;
    const s = seats[i]!;
    if (!s.connected) {
      // Auto-play the absent player's turn with a plausible move (a stand is
      // never a blunder) and keep the table moving.
      s.status = "stood";
      return advanceTurn();
    }
    armTurnTimer(s);
  }

  /**
   * Hand the turn to whoever is up. A bot thinks on a short timer; a human
   * gets the turn clock. Either way the move goes through applyTurnAction, so
   * there is no separate bot path to diverge from the rules — the classic
   * place divergence bugs live.
   */
  function armTurnTimer(s: Seat): void {
    if (isBot(s.id)) {
      deadline = Date.now() + BOT_STEP_MS;
      timer.arm(BOT_STEP_MS, () => {
        if (phase !== "turns" || seats[turnIdx] !== s || s.status !== "playing") return;
        const upcard = dealerCards[0]!;
        const canDouble = s.cards.length === 2 && s.chips >= s.bet;
        applyTurnAction(s, decideMove(s.cards, upcard, canDouble));
        ctx.update();
      });
      return;
    }
    deadline = Date.now() + TURN_MS;
    timer.arm(TURN_MS, () => {
      if (phase === "turns" && seats[turnIdx] === s && s.status === "playing") {
        s.status = "stood";
        advanceTurn();
        ctx.update();
      }
    });
  }

  /** The rules for one turn decision. Reached by a player action or by a bot. */
  function applyTurnAction(seat: Seat, type: "hit" | "stand" | "double"): void {
    if (type === "hit") {
      seat.cards.push(draw());
      const { total } = handValue(seat.cards);
      if (total > 21) {
        seat.status = "busted";
        advanceTurn();
      } else if (total === 21) {
        seat.status = "stood"; // nothing left to decide
        advanceTurn();
      } else {
        armTurnTimer(seat); // fresh clock for the next decision
      }
    } else if (type === "stand") {
      seat.status = "stood";
      advanceTurn();
    } else if (type === "double") {
      // Only as the first decision, and only if they can cover the raise.
      // This re-check matters even though the client greys the button out:
      // clients are untrusted input, period.
      if (seat.cards.length !== 2 || seat.chips < seat.bet) return;
      seat.chips -= seat.bet;
      seat.bet *= 2;
      seat.doubled = true;
      seat.cards.push(draw());
      seat.status = handValue(seat.cards).total > 21 ? "busted" : "stood";
      advanceTurn();
    }
  }

  function startDealer(): void {
    phase = "dealer";
    holeHidden = false; // the hole card enters public state only now
    deadline = null;
    dealerStep();
  }

  /** Draw the dealer out one card at a time so the TV can follow the sweat. */
  function dealerStep(): void {
    const anyoneStood = seats.some((s) => s.status === "stood");
    const mustDraw = dealerShouldDraw(dealerCards, anyoneStood);
    timer.arm(DEALER_STEP_MS, () => {
      if (mustDraw) {
        dealerCards.push(draw());
        dealerStep();
      } else {
        payout();
      }
      ctx.update();
    });
  }

  function payout(): void {
    phase = "payout";
    // The chips math lives in rules.ts where it is unit-tested; this loop just
    // applies the settlement to each seat that played.
    for (const s of seats) {
      if (s.bet === 0) continue; // sat out
      const settled = settleSeat(s.status, s.cards, s.bet, dealerCards);
      s.result = settled.result;
      s.net = settled.net;
      s.chips += settled.returned;
    }
    deadline = Date.now() + PAYOUT_MS;
    timer.arm(PAYOUT_MS, () => {
      if (hand >= TOTAL_HANDS) {
        finishRound();
      } else {
        hand++;
        startBetting();
      }
      ctx.update();
    });
  }

  /**
   * Hold a results phase before ctx.end so players actually see the final
   * standings — there is no shell-provided game-over screen.
   */
  function finishRound(): void {
    phase = "results";
    turnIdx = -1;
    deadline = Date.now() + RESULTS_MS;
    timer.arm(RESULTS_MS, () => {
      ended = true;
      // Bots rank in the standings the clients render, but score nothing in
      // the party ledger — playerPoints filters them out.
      const pointsByPlayer = playerPoints(seats, START_CHIPS);
      const top = Math.max(...seats.map((s) => s.chips));
      const winners = seats.filter((s) => s.chips === top);
      const summary =
        winners.length === 1
          ? `${winners[0]!.name} wins with ${top} chips`
          : `${winners.map((w) => w.name).join(" and ")} tie at ${top} chips`;
      ctx.end({ pointsByPlayer, summary });
    });
  }

  // Kick off hand 1 immediately.
  startBetting();

  // ---- GameServer ---------------------------------------------------------

  return {
    dispose() {
      ended = true;
      timer.dispose();
    },

    /**
     * `action` is EXACTLY what a client sent — a hostile client can send
     * anything at all. Every branch re-derives "is this legal right now"
     * from server state: right phase, right seat, right status, on-menu
     * amount. Anything that doesn't fit is silently ignored.
     */
    onAction(playerId, action) {
      if (ended || typeof action !== "object" || action === null) return;
      const type = (action as { type?: unknown }).type;
      const seat = seats.find((s) => s.id === playerId);
      if (!seat) return;

      if (type === "bet") {
        const amount = (action as { amount?: unknown }).amount;
        if (phase !== "betting" || seat.status !== "betting") return;
        if (typeof amount !== "number") return;
        if (!(BET_OPTIONS as readonly number[]).includes(amount)) return;
        if (amount > seat.chips) return;
        placeBet(seat, amount);
        return;
      }

      // Turn actions: only the seat whose turn it is.
      if (phase !== "turns") return;
      const current = seats[turnIdx];
      if (!current || current.id !== playerId || current.status !== "playing") return;

      if (type === "hit" || type === "stand" || type === "double") {
        applyTurnAction(seat, type);
      }
    },

    // Liveness is the game's job to track: the framework will not pause,
    // skip, or remove anyone. The `connected` flag set here is what makes
    // startBetting/advanceTurn skip an absent player on every later hand too.
    onPlayerDisconnect(playerId) {
      const seat = seats.find((s) => s.id === playerId);
      if (!seat || ended) return;
      seat.connected = false;
      if (phase === "betting" && seat.status === "betting") {
        placeBet(seat, MIN_BET);
      } else if (
        phase === "turns" &&
        seats[turnIdx] === seat &&
        seat.status === "playing"
      ) {
        seat.status = "stood";
        advanceTurn();
      }
    },

    onPlayerReconnect(playerId) {
      const seat = seats.find((s) => s.id === playerId);
      if (!seat || ended) return;
      seat.connected = true;
      ctx.update();
    },

    /**
     * Broadcast to every client after each action/tick. Returning the declared
     * PublicState type keeps the UIs honest (tsc catches drift). The one
     * secret in open blackjack — the dealer's hole card — is OMITTED while
     * hidden, not sent-and-not-rendered: anything in public state is on the
     * wire and in devtools.
     */
    getPublicState(): PublicState {
      const visibleDealer = holeHidden ? dealerCards.slice(0, 1) : dealerCards;
      return {
        phase,
        hand,
        totalHands: TOTAL_HANDS,
        deadline,
        turn: phase === "turns" && turnIdx >= 0 ? seats[turnIdx]!.id : null,
        dealer: {
          cards: visibleDealer,
          holeHidden: holeHidden && dealerCards.length > 1,
          total: handValue(visibleDealer).total,
        },
        players: seats.map((s) => {
          const hv = handValue(s.cards);
          return {
            id: s.id,
            name: s.name,
            chips: s.chips,
            bet: s.bet,
            cards: s.cards,
            total: hv.total,
            soft: hv.soft,
            status: s.status,
            doubled: s.doubled,
            result: s.result,
            net: s.net,
            connected: s.connected,
          };
        }),
      };
    },
  };
}
