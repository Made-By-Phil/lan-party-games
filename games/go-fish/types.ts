// types.ts — the shape of everything Go Fish puts on the wire, declared once.
//
// getPublicState() in server/index.ts RETURNS these types and both UIs consume
// them, so a client can never quietly read a field the server stopped sending
// (`npx tsc --noEmit` catches it). A hand-written copy of this shape on the
// client is how real games shipped rendering bugs.
//
// Just as important is what is ABSENT here: hands. Public state carries card
// COUNTS only — a hand itself exists only in FishYouState, which the host
// sends to its owner alone. Hidden information must be omitted from public
// state entirely, not sent and left unrendered.

import type { Card } from "./cards.ts";

export type FishPhase =
  | "ask"     // the turn player is choosing a target and a rank
  | "reveal"  // everyone watches the outcome; no actions are legal
  | "results";// final standings before ctx.end

/** How an ask resolved. */
export type AskOutcome =
  | "got"    // the target had the rank and handed every copy over — go again
  | "lucky"  // go fish, but the pond gave up the asked rank — go again
  | "fish";  // go fish, no luck — the turn passes

/** The last resolved ask, shown to everyone during the reveal phase. */
export interface FishMove {
  askerId: string;
  targetId: string;
  rank: number;
  outcome: AskOutcome;
  /** Cards handed over on a "got" (0 otherwise). */
  count: number;
  /** Ranks the asker completed into books on this move. */
  books: number[];
}

export interface FishSeatPublic {
  id: string;
  name: string;
  bot: boolean;
  /** Hand SIZE — never the hand. */
  cards: number;
  /** Completed books, by rank. Public: books are laid face-up on the table. */
  books: number[];
  /** Disconnected — the server plays for them until they return. */
  gone: boolean;
}

export interface FishPublicState {
  phase: FishPhase;
  /** Epoch ms when the phase auto-advances; clients render the countdown. */
  deadline: number;
  deckCount: number;
  totalBooks: number;
  lastMove: FishMove | null;
  /** Whose turn it is, only while asking (null in reveal/results). */
  turnId: string | null;
  seats: FishSeatPublic[];
}

/** Per-player private overlay — each seat sees only its own hand. */
export interface FishYouState {
  hand: Card[];
}
