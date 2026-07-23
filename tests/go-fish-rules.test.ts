import { describe, expect, it } from "vitest";
import type { Card } from "../games/go-fish/cards.ts";
import { applyAsk, collectBooks, deal, gameOver, handSize, isValidAsk, nextTurnFrom, pointsFor, totalBooks, type SeatState, type TableState } from "../games/go-fish/server/rules.ts";
import { botChoose, type Known } from "../games/go-fish/server/bots.ts";

/** Deterministic rng so shuffles and bot picks are repeatable. */
const mulberry32 = (seed: number) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const c = (rank: number, suit: Card["suit"] = "C"): Card => ({ id: `${rank}${suit}`, suit, rank });
const seat = (id: string, hand: Card[], books: number[] = [], bot = false): SeatState => ({ id, name: id, bot, hand, books });
const table = (seats: SeatState[], deck: Card[] = [], turn = 0): TableState => ({ seats, deck, turn });

describe("deal", () => {
  it("gives 7 cards to small tables and 5 to big ones", () => {
    expect(handSize(2)).toBe(7);
    expect(handSize(3)).toBe(7);
    expect(handSize(4)).toBe(5);
    expect(handSize(6)).toBe(5);
  });

  it("conserves all 52 cards between hands and the pond", () => {
    const t = deal([seat("a", []), seat("b", []), seat("c", []), seat("d", [])], mulberry32(1));
    const held = t.seats.reduce((n, s) => n + s.hand.length + s.books.length * 4, 0);
    expect(held + t.deck.length).toBe(52);
    expect(t.seats.every((s) => s.hand.length > 0)).toBe(true);
  });
});

describe("collectBooks", () => {
  it("lays down four of a kind and clears them from the hand", () => {
    const s = seat("a", [c(7, "C"), c(7, "D"), c(7, "S"), c(7, "H"), c(9)]);
    expect(collectBooks(s)).toEqual([7]);
    expect(s.books).toEqual([7]);
    expect(s.hand.map((card) => card.rank)).toEqual([9]);
  });

  it("leaves partial sets alone", () => {
    const s = seat("a", [c(7, "C"), c(7, "D"), c(7, "S")]);
    expect(collectBooks(s)).toEqual([]);
    expect(s.hand).toHaveLength(3);
  });
});

describe("applyAsk", () => {
  it("hands over every matching card and lets the asker go again", () => {
    const t = table([seat("a", [c(7, "C"), c(2)]), seat("b", [c(7, "D"), c(7, "S"), c(5)])]);
    const result = applyAsk(t, 1, 7);
    expect(result.outcome).toBe("got");
    expect(result.count).toBe(2);
    expect(t.seats[0]!.hand.filter((card) => card.rank === 7)).toHaveLength(3);
    expect(t.seats[1]!.hand.map((card) => card.rank)).toEqual([5]);
    expect(t.turn).toBe(0);
  });

  it("completes a book from a successful ask", () => {
    const t = table([seat("a", [c(7, "C"), c(7, "D"), c(7, "S"), c(2)]), seat("b", [c(7, "H"), c(5)])]);
    const result = applyAsk(t, 1, 7);
    expect(result.books).toEqual([7]);
    expect(t.seats[0]!.books).toEqual([7]);
    expect(t.seats[0]!.hand.map((card) => card.rank)).toEqual([2]);
  });

  it("go fish: draws from the pond and passes the turn", () => {
    const t = table([seat("a", [c(7)]), seat("b", [c(5)])], [c(9)]);
    const result = applyAsk(t, 1, 7);
    expect(result.outcome).toBe("fish");
    expect(t.seats[0]!.hand.map((card) => card.rank).sort()).toEqual([7, 9]);
    expect(t.deck).toHaveLength(0);
    expect(t.turn).toBe(1);
  });

  it("a lucky catch of the asked rank keeps the turn", () => {
    const t = table([seat("a", [c(7, "C")]), seat("b", [c(5)])], [c(7, "D")]);
    const result = applyAsk(t, 1, 7);
    expect(result.outcome).toBe("lucky");
    expect(t.turn).toBe(0);
  });

  it("go fish on an empty pond still passes the turn", () => {
    const t = table([seat("a", [c(7)]), seat("b", [c(5)])], []);
    expect(applyAsk(t, 1, 7).outcome).toBe("fish");
    expect(t.seats[0]!.hand).toHaveLength(1);
    expect(t.turn).toBe(1);
  });

  it("refills a hand emptied by giving cards away", () => {
    const t = table([seat("a", [c(7, "C")]), seat("b", [c(7, "D")])], [c(9)]);
    applyAsk(t, 1, 7);
    expect(t.seats[1]!.hand.map((card) => card.rank)).toEqual([9]);
  });

  it("ends the asker's turn when a book empties their hand with a dry pond", () => {
    const t = table([seat("a", [c(7, "C"), c(7, "D"), c(7, "S")]), seat("b", [c(7, "H"), c(5)])], []);
    applyAsk(t, 1, 7);
    expect(t.seats[0]!.hand).toHaveLength(0);
    expect(t.turn).toBe(1);
  });
});

describe("isValidAsk", () => {
  const t = table([seat("a", [c(7)]), seat("b", [c(5)]), seat("c", [])]);
  it("accepts a rank the asker holds, aimed at a live opponent", () => {
    expect(isValidAsk(t, 0, 1, 7)).toBe(true);
  });
  it("rejects everything else", () => {
    expect(isValidAsk(t, 0, 1, 5)).toBe(false); // rank not held
    expect(isValidAsk(t, 0, 0, 7)).toBe(false); // asking yourself
    expect(isValidAsk(t, 0, 2, 7)).toBe(false); // target has no cards
    expect(isValidAsk(t, 0, 1, 7.5)).toBe(false); // junk rank
    expect(isValidAsk(t, 0, 1, 15)).toBe(false); // out of range
    expect(isValidAsk(t, 0, 9, 7)).toBe(false); // no such seat
  });
});

describe("nextTurnFrom", () => {
  it("skips seats with empty hands on every later turn", () => {
    const t = table([seat("a", [c(2)]), seat("b", []), seat("c", [c(3)])]);
    expect(nextTurnFrom(t, 0)).toBe(2);
    expect(nextTurnFrom(t, 2)).toBe(0);
  });
  it("returns -1 when nobody holds a card", () => {
    expect(nextTurnFrom(table([seat("a", []), seat("b", [])]), 0)).toBe(-1);
  });
});

describe("botChoose", () => {
  it("only asks for ranks it holds, from seats that have cards", () => {
    const rng = mulberry32(7);
    const t = table([seat("bot", [c(4), c(9)], [], true), seat("a", [c(2)]), seat("empty", [])]);
    for (let i = 0; i < 50; i++) {
      const choice = botChoose(t, 0, {}, rng)!;
      expect([4, 9]).toContain(choice.rank);
      expect(choice.target).toBe(1);
    }
  });

  it("targets a player known to hold the rank it wants", () => {
    const t = table([seat("bot", [c(9, "C"), c(9, "D")], [], true), seat("a", [c(2)]), seat("b", [c(3)])]);
    const known: Known = { b: [9] };
    for (let i = 0; i < 20; i++) {
      expect(botChoose(t, 0, known, mulberry32(i))).toEqual({ target: 2, rank: 9 });
    }
  });

  it("returns null with no cards or no targets", () => {
    expect(botChoose(table([seat("bot", [], [], true), seat("a", [c(2)])]), 0, {}, mulberry32(1))).toBeNull();
    expect(botChoose(table([seat("bot", [c(2)], [], true), seat("a", [])]), 0, {}, mulberry32(1))).toBeNull();
  });
});

describe("pointsFor", () => {
  it("puts the winner at 100 and scales the rest, at any seat count", () => {
    const points = pointsFor([seat("a", [], [2, 3, 4, 5, 6]), seat("b", [], [7, 8]), seat("c", [], [])]);
    expect(points).toEqual({ a: 100, b: 40, c: 0 });
  });
  it("gives a winning bot nothing in the party ledger", () => {
    const points = pointsFor([seat("bot:0", [], [2, 3, 4], true), seat("a", [], [5])]);
    expect(points).toEqual({ a: 33 });
    expect(points).not.toHaveProperty("bot:0");
  });
  it("survives a round with zero books", () => {
    expect(pointsFor([seat("a", [], [])])).toEqual({ a: 0 });
  });
});

describe("full game", () => {
  it.each([2, 3, 4, 6])("with %i seats, bots always finish all 13 books", (count) => {
    const rng = mulberry32(count * 101);
    const t = deal(Array.from({ length: count }, (_, i) => seat(`s${i}`, [])), rng);
    let guard = 0;
    while (!gameOver(t) && t.turn >= 0 && guard++ < 5000) {
      const choice = botChoose(t, t.turn, {}, rng);
      if (!choice) break;
      applyAsk(t, choice.target, choice.rank);
    }
    expect(guard).toBeLessThan(5000);
    expect(totalBooks(t)).toBe(13);
    expect(t.seats.every((s) => s.hand.length === 0)).toBe(true);
    expect(t.deck).toHaveLength(0);
  });
});
