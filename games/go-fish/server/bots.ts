// bots.ts — bot players for Go Fish.
//
// Bots are entirely this game's business — the framework has no bot player
// type and no seating for them (see the docs' Bots section). The contract this
// file implements:
// - ids are namespaced ("bot:0") so they can never collide with a player's
//   opaque token;
// - bots take moves through the exact same applyAsk state machine as humans —
//   a separate bot path is where divergence bugs live;
// - bots rank in the round's standings but score nothing in the party ledger
//   (rules.ts pointsFor filters them out).
//
// The brain is a pure decision function of the visible table plus public
// memory, so the interesting cases are testable without a host or a timer.

import type { TableState } from "./rules.ts";

/** Bot ids are namespaced so they can never collide with a player's token. */
export const BOT_PREFIX = "bot:";
export const isBot = (id: string): boolean => id.startsWith(BOT_PREFIX);

const BOT_NAMES = ["Captain Cod", "Sardine Sam", "Molly Mackerel", "Barnacle Bob", "Tuna Tina"];

/**
 * Seats to add so the table holds `wanted` bots, capped by the free seats and
 * floored at `atLeast` — Go Fish needs an opponent, so a lone player gets a
 * bot even with the setting at 0.
 */
export const botSeats = (wanted: number, freeSeats: number, atLeast: number): { id: string; name: string; bot: true }[] => {
  const count = Math.max(0, Math.min(Math.max(wanted, atLeast), freeSeats, BOT_NAMES.length));
  return Array.from({ length: count }, (_, index) => ({ id: `${BOT_PREFIX}${index}`, name: BOT_NAMES[index]!, bot: true }));
};

/**
 * Public memory: ranks each seat is KNOWN to hold, learned the same way a
 * human at the table learns them — everyone hears what everyone asks for.
 * The server updates this after each move (see index.ts); nothing here peeks
 * at a hidden hand, so bots stay honest.
 */
export type Known = Record<string, number[]>;
export const noteRank = (known: Known, id: string, rank: number) => { const list = known[id] ?? (known[id] = []); if (!list.includes(rank)) list.push(rank); };
export const clearRank = (known: Known, id: string, rank: number) => { known[id] = (known[id] ?? []).filter((held) => held !== rank); };

/**
 * Pick a plausible ask: a rank we hold, aimed at whoever is publicly known to
 * hold it, else the rank we hold most of (closest to a book) at a random live
 * target. Null only when no legal ask exists.
 *
 * This doubles as the auto-play for timed-out and disconnected humans — the
 * docs warn against `legalMoves[0]`-style auto-play, and "the move a decent
 * bot would make" is the plausible alternative.
 */
export const botChoose = (table: TableState, seatIndex: number, known: Known, rng: () => number): { target: number; rank: number } | null => {
  const seat = table.seats[seatIndex];
  if (!seat?.hand.length) return null;
  const targets = table.seats.map((candidate, index) => ({ candidate, index })).filter(({ candidate, index }) => index !== seatIndex && candidate.hand.length > 0);
  if (!targets.length) return null;
  const pick = <T,>(items: T[]): T => items[Math.floor(rng() * items.length)]!;
  const counts = new Map<number, number>();
  for (const card of seat.hand) counts.set(card.rank, (counts.get(card.rank) ?? 0) + 1);
  // A guaranteed hit beats a guess: any (rank we hold) × (seat known to hold it).
  const informed = [...counts.keys()].flatMap((rank) => targets.filter(({ candidate }) => known[candidate.id]?.includes(rank)).map(({ index }) => ({ target: index, rank })));
  if (informed.length) return pick(informed);
  const best = Math.max(...counts.values());
  const ranks = [...counts.entries()].filter(([, count]) => count === best).map(([rank]) => rank);
  return { target: pick(targets).index, rank: pick(ranks) };
};
