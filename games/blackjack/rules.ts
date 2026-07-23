// rules.ts — the pure table rules of Blackjack: dealer policy and settlement.
//
// This is the file the docs mean by "unit-test the function that decides who
// wins". Everything here is a pure function of cards and chips — no timers, no
// sockets, no seats — so tests/blackjack-rules.test.ts can pin the payout
// table down exactly. server.ts orchestrates WHEN these run; this file decides
// WHAT they mean.

import { handValue, isBlackjack, type Card } from "./cards.ts";
import type { HandResult, SeatStatus } from "./types.ts";

/** What one seat's hand is worth once the dealer is done. */
export interface Settlement {
  result: HandResult;
  /** Chip profit or loss for the results screen: +bet, +ceil(1.5·bet), 0, -bet. */
  net: number;
  /** Chips to hand back to the seat (stake plus winnings; 0 on a loss). */
  returned: number;
}

/**
 * Settle one seat against the dealer's finished hand. Call it only for seats
 * that actually bet this hand.
 *
 * The classic rules encoded here, in order:
 * - A busted player loses even when the dealer also busts — the player busted
 *   first. This asymmetry IS the house edge; don't "fix" it.
 * - A natural (two-card 21) pushes against a dealer natural, and otherwise
 *   pays 3:2, rounded up so odd bets aren't quietly taxed.
 * - A dealer natural beats any non-natural hand, including a drawn 21.
 * - Otherwise: beat the dealer's total or watch them bust to win even money;
 *   equal totals push and the stake comes back.
 */
export function settleSeat(
  status: SeatStatus,
  cards: readonly Card[],
  bet: number,
  dealerCards: readonly Card[],
): Settlement {
  const dealerBJ = isBlackjack(dealerCards);
  if (status === "busted") return { result: "lose", net: -bet, returned: 0 };
  if (status === "blackjack") {
    if (dealerBJ) return { result: "push", net: 0, returned: bet };
    const prize = Math.ceil(bet * 1.5);
    return { result: "blackjack", net: prize, returned: bet + prize };
  }
  // Everything else that reaches settlement stood (stand, resolved double,
  // auto-stand for a disconnected player — they are all just a final total).
  if (dealerBJ) return { result: "lose", net: -bet, returned: 0 };
  const total = handValue(cards).total;
  const dealerTotal = handValue(dealerCards).total;
  if (dealerTotal > 21 || total > dealerTotal) return { result: "win", net: bet, returned: bet * 2 };
  if (total === dealerTotal) return { result: "push", net: 0, returned: bet };
  return { result: "lose", net: -bet, returned: 0 };
}

/**
 * House dealer policy: hit to 16, stand on all 17s (soft included).
 *
 * The dealer also stops when nobody stood — every bet is already decided by a
 * bust or a natural, so drawing out the hand would be dead air at the party.
 */
export function dealerShouldDraw(dealerCards: readonly Card[], anyoneStood: boolean): boolean {
  return anyoneStood && handValue(dealerCards).total < 17;
}
