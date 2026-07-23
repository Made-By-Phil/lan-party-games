// cards.ts — card primitives for Go Fish. Pure data + pure functions with no
// DOM and no Node imports, so the server (rules) and the clients (rendering)
// can both use it.
//
// Go Fish reasons about ranks structurally — "give me all your sevens", four
// of a rank make a book — so ranks are NUMBERS (2..14, ace high) and suits are
// cosmetic. Blackjack only cares about a card's value and keeps ranks as
// strings; see blackjack/cards.ts for that variant of this file.

export type Suit = "C" | "D" | "S" | "H";
export interface Card { id: string; suit: Suit; rank: number; }

export const SUITS: Suit[] = ["C", "D", "S", "H"];
export const suitSymbol: Record<Suit, string> = { C: "♣", D: "♦", S: "♠", H: "♥" };

/** "A", "K", "Q", "J" or the number itself. */
export const rankLabel = (rank: number): string => rank === 14 ? "A" : rank === 13 ? "K" : rank === 12 ? "Q" : rank === 11 ? "J" : String(rank);
/** For prose: "Aces", "Kings", "7s" — asks read aloud on the TV. */
export const rankPlural = (rank: number): string => rank === 14 ? "Aces" : rank === 13 ? "Kings" : rank === 12 ? "Queens" : rank === 11 ? "Jacks" : `${rank}s`;

/**
 * A shuffled 52-card deck (Fisher–Yates).
 *
 * The rng is injected (the server passes Math.random) so tests can pass a
 * seeded one and replay exact deals — a shuffle that calls Math.random itself
 * makes every interesting case untestable.
 */
export const makeDeck = (rng: () => number): Card[] => {
  const cards: Card[] = [];
  for (const suit of SUITS) for (let rank = 2; rank <= 14; rank++) cards.push({ id: `${rank}${suit}`, suit, rank });
  for (let i = cards.length - 1; i > 0; i--) { const swap = Math.floor(rng() * (i + 1)); [cards[i], cards[swap]] = [cards[swap]!, cards[i]!]; }
  return cards;
};

/** Rank-grouped order — the natural way to hold a Go Fish hand. */
export const sortCards = (cards: Card[]): Card[] => [...cards].sort((a, b) => a.rank - b.rank || SUITS.indexOf(a.suit) - SUITS.indexOf(b.suit));
