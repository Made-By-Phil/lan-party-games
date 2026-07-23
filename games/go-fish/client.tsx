// client.tsx — the UI in each player's hand. Thin by design: it renders the
// latest snapshot and sends intents; every rule lives on the server, and any
// action the server considers illegal is simply ignored there. The component
// remounts fresh each round and props are new on every broadcast, so plain
// useState is all the state management needed.
//
// Interaction is two thumb-sized taps: pick a rank from your hand, then tap
// the player to ask. No hover, no drag, nothing smaller than a fingertip.

import { useEffect, useState } from "react";
import type { GameClientProps } from "lan-party/sdk";
import { rankLabel, suitSymbol, type Card } from "./cards.ts";
import type { FishPublicState, FishYouState } from "./types.ts";
import { Books, moveText, Pond, Standings, useSeconds } from "./ui.tsx";
import "./styles.css"; // imported here only — the host bundles CSS globally

export default function GoFishClient({ game }: GameClientProps) {
  const state = (game.state ?? {}) as Partial<FishPublicState>;
  const you = (game.you ?? {}) as Partial<FishYouState>;
  const [asking, setAsking] = useState<number | null>(null); // rank picked, awaiting a target
  const myTurn = state.phase === "ask" && state.turnId === game.self?.id;
  // A new turn (or losing the turn) clears the half-built ask.
  useEffect(() => { if (!myTurn) setAsking(null); }, [myTurn, state.deadline]);
  const seconds = useSeconds(state.deadline);
  // Group the hand by rank — you ask for ranks, not cards, so that's the unit
  // you tap. Suits ride along as flavour.
  const groups: { rank: number; suits: string[] }[] = [];
  for (const card of you.hand ?? []) { const group = groups.find((entry) => entry.rank === card.rank); if (group) group.suits.push(suitSymbol[card.suit]); else groups.push({ rank: card.rank, suits: [suitSymbol[card.suit]] }); }
  const current = state.seats?.find((seat) => seat.id === state.turnId)?.name;
  const mySeat = state.seats?.find((seat) => seat.id === game.self?.id);
  const opponents = state.seats?.filter((seat) => seat.id !== game.self?.id) ?? [];
  const status = state.phase === "results" ? "Final standings" : state.phase === "reveal" ? moveText(state)
    : myTurn ? (asking === null ? "Pick a rank from your hand" : `Asking for ${rankLabel(asking)}s — tap a player`)
    : current ? `${current}’s turn` : "…";
  return <main className="gf-client">
    <header className="gf-top"><span>GO FISH</span>{state.phase === "ask" && <span className={seconds <= 5 ? "gf-low" : ""}>{seconds}s</span>}</header>
    <section className={`card gf-status${state.phase === "reveal" ? " gf-reveal" : ""}`}><h2>{status}</h2>
      {myTurn && <p className="muted">Ask for a rank you hold. Guess right and you go again.</p>}</section>
    {state.phase === "results" ? <Standings state={state} /> : <>
      <div className="gf-table">{opponents.map((seat) => {
        const askable = myTurn && asking !== null && seat.cards > 0;
        return <button key={seat.id} className={`gf-seat${seat.id === state.turnId ? " gf-current" : ""}${askable ? " gf-askable" : ""}`} disabled={!askable} onClick={() => { game.send({ type: "ask", target: seat.id, rank: asking }); setAsking(null); }}>
          <b>{seat.name}{seat.bot ? " 🤖" : ""}{seat.gone ? " 💤" : ""}</b><span className="gf-count">🂠 {seat.cards}</span><Books ranks={seat.books} />
        </button>;
      })}</div>
      <Pond state={state} />
      <div className="gf-hand">{groups.map((group) => <button key={group.rank} className={`gf-rank${asking === group.rank ? " gf-selected" : ""}`} disabled={!myTurn} onClick={() => setAsking(asking === group.rank ? null : group.rank)}><b>{rankLabel(group.rank)}</b><span>{group.suits.join("")}</span></button>)}</div>
      <div className="gf-mine"><span className="muted small">Your books:</span><Books ranks={mySeat?.books} /></div>
    </>}
  </main>;
}
