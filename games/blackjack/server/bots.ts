// Bot players for Blackjack.
//
// Reference implementation of the framework's bot contract: bots are entirely
// this game's business. They fill empty seats, they play by the same state
// machine as humans, they rank in the round's standings — and they score
// nothing in the party ledger. Nothing here is imported from the SDK.
//
// Everything is a pure function of the visible table, so the interesting cases
// are testable without a host, a socket, or a timer.

import { handValue, type Card } from "../cards.ts";

/** Bot ids are namespaced so they can never collide with a player's token. */
export const BOT_PREFIX = "bot:";

export const isBot = (id: string): boolean => id.startsWith(BOT_PREFIX);

const BOT_NAMES = ["Ada", "Baxter", "Cleo", "Dijkstra", "Echo", "Fermat"];

export interface BotSeat {
  id: string;
  name: string;
}

/** Seats to add so the table holds `wanted` bots, capped by the free seats. */
export function botSeats(wanted: number, freeSeats: number): BotSeat[] {
  const n = Math.max(0, Math.min(wanted, freeSeats, BOT_NAMES.length));
  return Array.from({ length: n }, (_, i) => ({
    id: `${BOT_PREFIX}${i}`,
    name: `${BOT_NAMES[i]} 🤖`,
  }));
}

export type BotMove = "hit" | "stand" | "double";

/**
 * Basic strategy, minus splits (this table has no split). Decides from what a
 * human at the table can see: their own cards and the dealer's upcard.
 *
 * `canDouble` is false once a hand has more than two cards, so the caller does
 * not have to special-case the reply.
 */
export function decideMove(
  cards: readonly Card[],
  dealerUpcard: Card,
  canDouble: boolean,
): BotMove {
  const { total, soft } = handValue(cards);
  const up = upcardValue(dealerUpcard);

  if (total >= 21) return "stand";

  if (soft) {
    // Soft hands: the ace absorbs one bust, so hit far more freely.
    if (total >= 19) return "stand";
    if (total === 18) return up >= 9 ? "hit" : "stand";
    if (canDouble && total >= 15 && up >= 4 && up <= 6) return "double";
    return "hit";
  }

  if (canDouble) {
    if (total === 11) return "double";
    if (total === 10 && up <= 9) return "double";
    if (total === 9 && up >= 3 && up <= 6) return "double";
  }
  if (total >= 17) return "stand";
  if (total >= 13) return up >= 7 ? "hit" : "stand";
  if (total === 12) return up >= 4 && up <= 6 ? "stand" : "hit";
  return "hit";
}

/** Ace counts as 11 for the upcard; face cards as 10. */
function upcardValue(card: Card): number {
  if (card.r === "A") return 11;
  if (card.r === "K" || card.r === "Q" || card.r === "J") return 10;
  return Number(card.r);
}

/**
 * How much a bot bets. Scales with the stack so a bot that is winning presses a
 * little, and one that is nearly out does not shove everything on one hand.
 * `options` is the same menu players get, so bots can never bet off-menu.
 */
export function decideBet(chips: number, options: readonly number[]): number {
  const affordable = options.filter((o) => o <= chips);
  if (affordable.length === 0) return Math.min(chips, options[0] ?? 0);
  const target = chips * 0.15;
  // Closest affordable option to the target, preferring the smaller on a tie.
  return affordable.reduce((best, o) =>
    Math.abs(o - target) < Math.abs(best - target) ? o : best,
  );
}

/**
 * Points for the party ledger: real players only. A bot has no seat in the
 * lobby, no name in the scoreboard, and no history — a point awarded to one
 * would have nowhere to land.
 */
export function playerPoints(
  seats: readonly { id: string; chips: number }[],
  startChips: number,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of seats) {
    if (isBot(s.id)) continue;
    out[s.id] = Math.max(0, s.chips - startChips);
  }
  return out;
}
