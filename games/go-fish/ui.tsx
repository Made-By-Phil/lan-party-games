// ui.tsx — React pieces both screens render. client.tsx (the phone in a
// player's hand) and shared.tsx (the TV) show mostly the same table, so the
// common parts live here once. Everything renders from FishPublicState — the
// type the server actually returns — cast as Partial because a client can
// mount before the first broadcast lands.

import { useEffect, useState } from "react";
import { rankLabel, rankPlural } from "./cards.ts";
import type { FishPublicState } from "./types.ts";

/**
 * Seconds until the phase deadline. Computed from the epoch-ms deadline the
 * server put in state — never from a duration. A re-render every 250ms keeps
 * the countdown honest even though props only arrive when state changes.
 */
export const useSeconds = (deadline?: number): number => {
  const [, tick] = useState(0);
  useEffect(() => { const timer = setInterval(() => tick((value) => value + 1), 250); return () => clearInterval(timer); }, []);
  return Math.max(0, Math.ceil(((deadline ?? 0) - Date.now()) / 1000));
};

/** The reveal-phase narration: "Ana asked Ben for 7s — got 2!" */
export const moveText = (state: Partial<FishPublicState>): string => {
  const move = state.lastMove;
  if (!move) return "";
  const name = (id: string) => state.seats?.find((seat) => seat.id === id)?.name ?? "?";
  const base = `${name(move.askerId)} asked ${name(move.targetId)} for ${rankPlural(move.rank)}`;
  const outcome = move.outcome === "got" ? ` — got ${move.count}!` : move.outcome === "lucky" ? ` — go fish… lucky catch, a ${rankLabel(move.rank)}!` : " — go fish.";
  const booked = move.books.length ? ` Book of ${move.books.map(rankPlural).join(" and ")} laid down!` : "";
  return base + outcome + booked;
};

/** A seat's laid-down books as rank badges (books are public information). */
export const Books = ({ ranks }: { ranks?: number[] }) => <span className="gf-books">{ranks?.length ? ranks.map((rank) => <i key={rank}>{rankLabel(rank)}</i>) : <em className="muted">—</em>}</span>;

/** The draw pile plus overall progress toward the 13 books that end the game. */
export const Pond = ({ state }: { state: Partial<FishPublicState> }) => <div className="gf-pond"><span>🌊</span><b>{state.deckCount ?? 0}</b><small>in the pond</small><span className="gf-pond-books">📚 {state.totalBooks ?? 0}/13 books</span></div>;

/** Results-phase standings. Bots are ranked here — the round's standings tell
 * the truth about who won, even though bots never touch the party ledger. */
export const Standings = ({ state }: { state: Partial<FishPublicState> }) => {
  const ranked = [...(state.seats ?? [])].sort((a, b) => b.books.length - a.books.length);
  return <div className="gf-standings">{ranked.map((seat, index) => <div key={seat.id} className={`gf-stand${index === 0 && seat.books.length ? " gf-winner" : ""}`}><span>{index === 0 && seat.books.length ? "🏆" : `${index + 1}.`}</span><span>{seat.name}{seat.bot ? " 🤖" : ""}</span><Books ranks={seat.books} /><b>{seat.books.length}</b></div>)}</div>;
};
