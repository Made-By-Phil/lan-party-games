import { describe, expect, it } from "vitest";
import type { Card } from "../games/blackjack/cards.ts";
import { botSeats, decideBet, decideMove, isBot, playerPoints } from "../games/blackjack/bots.ts";

/** Cards are only ever read for rank here, so the suit is arbitrary. */
const c = (r: string): Card => ({ r, s: "♠" });
const hand = (...ranks: string[]) => ranks.map(c);

describe("botSeats", () => {
  it("fills the requested number of seats", () => {
    expect(botSeats(3, 7).map((b) => b.id)).toEqual(["bot:0", "bot:1", "bot:2"]);
  });

  it("never takes more seats than the table has", () => {
    expect(botSeats(5, 2)).toHaveLength(2);
    expect(botSeats(3, 0)).toHaveLength(0);
  });

  it("ignores a nonsense count instead of misbehaving", () => {
    expect(botSeats(-1, 7)).toHaveLength(0);
    expect(botSeats(999, 7).length).toBeLessThanOrEqual(7);
  });

  it("namespaces ids so they cannot collide with a player token", () => {
    for (const b of botSeats(4, 7)) expect(isBot(b.id)).toBe(true);
    // Player ids are opaque client tokens; none of them are bots.
    expect(isBot("a3f9-1e77-crypto-uuid")).toBe(false);
    expect(isBot("robot")).toBe(false);
  });
});

describe("decideMove", () => {
  it("stands on hard 17 and above", () => {
    expect(decideMove(hand("10", "7"), c("9"), false)).toBe("stand");
    expect(decideMove(hand("K", "9"), c("A"), false)).toBe("stand");
  });

  it("hits low totals regardless of the upcard", () => {
    expect(decideMove(hand("5", "3"), c("6"), false)).toBe("hit");
    expect(decideMove(hand("2", "4"), c("K"), false)).toBe("hit");
  });

  it("stands on stiff hands only when the dealer is weak", () => {
    // 16 vs 6: dealer is likely to bust, so don't risk it.
    expect(decideMove(hand("10", "6"), c("6"), false)).toBe("stand");
    // 16 vs 10: dealer is strong, 16 loses on its own — take the card.
    expect(decideMove(hand("10", "6"), c("10"), false)).toBe("hit");
  });

  it("treats 12 as the exception it is", () => {
    expect(decideMove(hand("10", "2"), c("2"), false)).toBe("hit");
    expect(decideMove(hand("10", "2"), c("4"), false)).toBe("stand");
  });

  it("doubles 11, and only when doubling is still allowed", () => {
    expect(decideMove(hand("6", "5"), c("6"), true)).toBe("double");
    expect(decideMove(hand("6", "5"), c("6"), false)).toBe("hit");
  });

  it("plays soft hands without fear of busting", () => {
    expect(decideMove(hand("A", "6"), c("9"), false)).toBe("hit"); // soft 17
    expect(decideMove(hand("A", "8"), c("9"), false)).toBe("stand"); // soft 19
    expect(decideMove(hand("A", "7"), c("10"), false)).toBe("hit"); // soft 18 vs strong
    expect(decideMove(hand("A", "7"), c("3"), false)).toBe("stand"); // soft 18 vs weak
  });

  it("never asks for a card on 21 or a busted hand", () => {
    expect(decideMove(hand("K", "A"), c("5"), false)).toBe("stand");
    expect(decideMove(hand("K", "Q", "5"), c("5"), false)).toBe("stand");
  });

  it("only ever returns a move the table accepts", () => {
    const options = ["hit", "stand", "double"];
    for (const a of ["A", "2", "5", "9", "10", "K"]) {
      for (const b of ["A", "3", "6", "8", "J"]) {
        for (const up of ["A", "2", "7", "10"]) {
          expect(options).toContain(decideMove(hand(a, b), c(up), true));
        }
      }
    }
  });
});

describe("decideBet", () => {
  const OPTIONS = [5, 10, 25, 50] as const;

  it("bets from the menu players get, never off it", () => {
    for (const chips of [5, 12, 40, 100, 1000]) {
      expect(OPTIONS).toContain(decideBet(chips, OPTIONS) as 5 | 10 | 25 | 50);
    }
  });

  it("never bets more than the stack", () => {
    for (const chips of [5, 7, 20, 60]) {
      expect(decideBet(chips, OPTIONS)).toBeLessThanOrEqual(chips);
    }
  });

  it("scales with the stack", () => {
    expect(decideBet(1000, OPTIONS)).toBeGreaterThan(decideBet(30, OPTIONS));
  });

  it("still returns something when nothing is affordable", () => {
    // Short stack: the table will take the minimum, not a crash.
    expect(decideBet(1, OPTIONS)).toBe(1);
  });
});

describe("playerPoints", () => {
  const seats = [
    { id: "player-token-1", chips: 150 },
    { id: "bot:0", chips: 400 },
    { id: "player-token-2", chips: 60 },
  ];

  it("scores players on what they won", () => {
    expect(playerPoints(seats, 100)).toEqual({ "player-token-1": 50, "player-token-2": 0 });
  });

  it("gives a bot nothing, however well it played", () => {
    // A bot has no seat in the lobby and no history — a point has nowhere to land.
    expect(playerPoints(seats, 100)).not.toHaveProperty("bot:0");
  });

  it("never awards negative points", () => {
    expect(playerPoints([{ id: "p", chips: 10 }], 100).p).toBe(0);
  });
});
