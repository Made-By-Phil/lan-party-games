// rules.ts — the pure rules of Go Fish. Every function here is
// (state, move) → state with no timers, sockets, or randomness beyond an
// injected rng, so tests/go-fish-rules.test.ts can drive whole games
// deterministically. server/index.ts orchestrates WHEN these run; this file
// decides WHAT they mean.
//
// The rules encoded, for reference (classic American Go Fish):
// - 7 cards each for 2–3 players, 5 for more; leftovers are the "pond".
// - On your turn, name another player and a rank YOU HOLD at least one of.
//   If they have any, they hand all of them over and you go again.
// - Otherwise you "go fish": draw one card. Drawing the very rank you asked
//   for keeps your turn; anything else passes it left.
// - Four of a rank is a "book" — laid down immediately, face up.
// - An emptied hand refills one card from the pond; the game ends when all
//   13 books are down. Most books wins.

import { makeDeck, type Card } from "../cards.ts";
import type { AskOutcome } from "../types.ts";

export interface SeatInfo { id: string; name: string; bot: boolean; }
export interface SeatState extends SeatInfo { hand: Card[]; books: number[]; }
export interface TableState { seats: SeatState[]; deck: Card[]; turn: number; }
export interface AskResult { outcome: AskOutcome; count: number; books: number[]; }

export const handSize = (seatCount: number): number => seatCount <= 3 ? 7 : 5;

/** Pull every completed four-of-a-rank out of the hand. Returns the new books. */
export const collectBooks = (seat: SeatState): number[] => {
  const made = [...new Set(seat.hand.map((card) => card.rank))].filter((rank) => seat.hand.filter((card) => card.rank === rank).length === 4);
  if (made.length) { seat.books.push(...made); seat.hand = seat.hand.filter((card) => !made.includes(card.rank)); }
  return made;
};

/**
 * A player with no cards draws one so they stay in the game. Only askers and
 * targets can lose their last card, and both are refilled inside applyAsk, so
 * "seat has an empty hand" always implies "the pond is empty" — nextTurnFrom
 * relies on that invariant when it skips people.
 */
const refill = (table: TableState, seat: SeatState) => { if (!seat.hand.length && table.deck.length) seat.hand.push(table.deck.shift()!); };

export const deal = (seats: SeatInfo[], rng: () => number): TableState => {
  const deck = makeDeck(rng);
  const size = handSize(seats.length);
  const table: TableState = { seats: seats.map((seat) => ({ ...seat, hand: deck.splice(0, size), books: [] })), deck, turn: 0 };
  // A dealt hand can already contain four of a kind — those books count.
  table.seats.forEach((seat) => { collectBooks(seat); refill(table, seat); });
  return table;
};

export const totalBooks = (table: TableState): number => table.seats.reduce((total, seat) => total + seat.books.length, 0);

/** All 52 cards conserve, so 13 books down means nobody holds anything. */
export const gameOver = (table: TableState): boolean => totalBooks(table) === 13;

/**
 * The next seat that can actually play, skipping empty hands — a skipped
 * player stays skipped on every later pass, not just this one. -1 when nobody
 * holds a card (which, by conservation, means the game is over).
 */
export const nextTurnFrom = (table: TableState, from: number): number => {
  for (let step = 1; step <= table.seats.length; step++) { const index = (from + step) % table.seats.length; if (table.seats[index]!.hand.length) return index; }
  return -1;
};

/**
 * Whether an ask is legal: a rank the asker holds (you may not fish for what
 * you don't have), aimed at another seat that has cards. The rank bounds check
 * matters because this validates raw client input — `rank` may be 7.5, -1, or
 * 9999 from a hostile client.
 */
export const isValidAsk = (table: TableState, asker: number, target: number, rank: number): boolean =>
  Number.isInteger(rank) && rank >= 2 && rank <= 14 && asker !== target &&
  Boolean(table.seats[asker]?.hand.some((card) => card.rank === rank)) && Boolean(table.seats[target]?.hand.length);

/**
 * Resolve the turn player asking `target` for `rank` — the entire mechanic of
 * Go Fish in one function. Advances `table.turn` unless the asker earned
 * another go ("got" or "lucky", and still holding cards to ask with).
 */
export const applyAsk = (table: TableState, target: number, rank: number): AskResult => {
  const askerSeat = table.seats[table.turn]!;
  const targetSeat = table.seats[target]!;
  const matching = targetSeat.hand.filter((card) => card.rank === rank);
  let outcome: AskResult["outcome"] = "fish";
  if (matching.length) { outcome = "got"; targetSeat.hand = targetSeat.hand.filter((card) => card.rank !== rank); askerSeat.hand.push(...matching); }
  else { const drawn = table.deck.shift(); if (drawn) { askerSeat.hand.push(drawn); if (drawn.rank === rank) outcome = "lucky"; } }
  const books = collectBooks(askerSeat);
  refill(table, askerSeat); refill(table, targetSeat);
  // A book (or a give-away) can empty a hand with the pond dry — no cards
  // means no ask, so the turn moves on even after a lucky catch.
  const again = outcome !== "fish" && askerSeat.hand.length > 0;
  if (!again) table.turn = nextTurnFrom(table, table.turn);
  return { outcome, count: matching.length, books };
};

/**
 * Party points, normalised so the WINNER lands on 100 at any seat count and
 * any settings — never split a fixed pool between players (an 8-seat win
 * would pay ~12) and never let a setting scale the score. Bots rank in the
 * round's standings but score nothing in the party ledger, so they are
 * filtered here, not zeroed.
 */
export const pointsFor = (seats: SeatState[]): Record<string, number> => {
  const best = Math.max(0, ...seats.map((seat) => seat.books.length));
  return Object.fromEntries(seats.filter((seat) => !seat.bot).map((seat) => [seat.id, best ? Math.round((100 * seat.books.length) / best) : 0]));
};
