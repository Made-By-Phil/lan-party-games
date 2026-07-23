import { describe, expect, it } from "vitest";
import type { Card } from "../games/blackjack/cards.ts";
import { dealerShouldDraw, settleSeat } from "../games/blackjack/rules.ts";

/** Only ranks matter to settlement, so the suit is arbitrary. */
const c = (r: string): Card => ({ r, s: "♠" });
const hand = (...ranks: string[]) => ranks.map(c);

const DEALER_20 = hand("10", "K");
const DEALER_17 = hand("10", "7");
const DEALER_BUST = hand("10", "6", "9");
const DEALER_BJ = hand("A", "K");

describe("settleSeat", () => {
  it("pays even money for beating the dealer", () => {
    expect(settleSeat("stood", hand("10", "K", "A"), 10, DEALER_20)).toEqual({
      result: "win", net: 10, returned: 20,
    });
  });

  it("pays even money when the dealer busts", () => {
    expect(settleSeat("stood", hand("10", "2"), 25, DEALER_BUST)).toEqual({
      result: "win", net: 25, returned: 50,
    });
  });

  it("a busted player loses even when the dealer busts too", () => {
    // The player busted first — this asymmetry is the house edge.
    expect(settleSeat("busted", hand("10", "6", "9"), 10, DEALER_BUST)).toEqual({
      result: "lose", net: -10, returned: 0,
    });
  });

  it("pushes equal totals and returns the stake", () => {
    expect(settleSeat("stood", hand("10", "K"), 15, DEALER_20)).toEqual({
      result: "push", net: 0, returned: 15,
    });
  });

  it("loses to a higher dealer total", () => {
    expect(settleSeat("stood", hand("10", "7"), 5, DEALER_20)).toEqual({
      result: "lose", net: -5, returned: 0,
    });
  });

  it("pays a natural 3:2, rounded up on odd bets", () => {
    expect(settleSeat("blackjack", DEALER_BJ, 10, DEALER_20)).toEqual({
      result: "blackjack", net: 15, returned: 25,
    });
    expect(settleSeat("blackjack", DEALER_BJ, 5, DEALER_17)).toEqual({
      result: "blackjack", net: 8, returned: 13, // ceil(7.5), not a quiet 7
    });
  });

  it("pushes natural against natural", () => {
    expect(settleSeat("blackjack", DEALER_BJ, 10, hand("A", "Q"))).toEqual({
      result: "push", net: 0, returned: 10,
    });
  });

  it("dealer natural beats a drawn 21", () => {
    expect(settleSeat("stood", hand("7", "7", "7"), 10, DEALER_BJ)).toEqual({
      result: "lose", net: -10, returned: 0,
    });
  });

  it("a doubled bet settles like any stood hand — bet is already doubled", () => {
    expect(settleSeat("stood", hand("6", "5", "10"), 20, DEALER_20)).toEqual({
      result: "win", net: 20, returned: 40,
    });
  });
});

describe("dealerShouldDraw", () => {
  it("hits to 16", () => {
    expect(dealerShouldDraw(hand("10", "6"), true)).toBe(true);
  });

  it("stands on all 17s, hard and soft", () => {
    expect(dealerShouldDraw(DEALER_17, true)).toBe(false);
    expect(dealerShouldDraw(hand("A", "6"), true)).toBe(false); // soft 17
  });

  it("never draws out a hand nobody can win", () => {
    // Everyone busted or has a natural: every bet is decided already.
    expect(dealerShouldDraw(hand("2", "3"), false)).toBe(false);
  });
});
