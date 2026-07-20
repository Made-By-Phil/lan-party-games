export type Suit = "C" | "D" | "S" | "H";
export interface Card { id: string; suit: Suit; rank: number; }

export const SUITS: Suit[] = ["C", "D", "S", "H"];
export const suitSymbol: Record<Suit, string> = { C: "♣", D: "♦", S: "♠", H: "♥" };
export const cardLabel = (card: Card): string => `${card.rank === 14 ? "A" : card.rank === 13 ? "K" : card.rank === 12 ? "Q" : card.rank === 11 ? "J" : card.rank}${suitSymbol[card.suit]}`;
export const cardPoints = (card: Card): number => card.suit === "H" ? 1 : card.suit === "S" && card.rank === 12 ? 13 : 0;
export const makeDeck = (): Card[] => {
  const cards: Card[] = [];
  for (const suit of SUITS) for (let rank = 2; rank <= 14; rank++) cards.push({ id: `${rank}${suit}`, suit, rank });
  for (let i = cards.length - 1; i > 0; i--) { const swap = Math.floor(Math.random() * (i + 1)); [cards[i], cards[swap]] = [cards[swap]!, cards[i]!]; }
  return cards;
};

export const sortCards = (cards: Card[]): Card[] => [...cards].sort((a, b) => SUITS.indexOf(a.suit) - SUITS.indexOf(b.suit) || a.rank - b.rank);
