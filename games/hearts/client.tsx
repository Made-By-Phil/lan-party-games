import { useEffect, useState } from "react";
import type { GameClientProps } from "lan-party/sdk";
import { CardFace, SeatScores, Trick, type HeartsState, useSeconds } from "./ui.tsx";
import "./styles.css";

export default function HeartsClient({ game }: GameClientProps) {
  const state = (game.state ?? {}) as HeartsState;
  const you = (game.you ?? {}) as { hand?: { id: string; suit: "C" | "D" | "S" | "H"; rank: number }[]; passed?: boolean; legalCardIds?: string[] };
  const [selected, setSelected] = useState<string[]>([]);
  useEffect(() => setSelected([]), [state.round, state.phase]);
  const myTurn = state.phase === "play" && state.turnId === game.self?.id;
  const current = state.seats?.find((seat) => seat.id === state.turnId)?.name;
  const seconds = useSeconds(state.deadline);
  const direction = state.passDirection === 1 ? "left" : state.passDirection === -1 ? "right" : "across";
  const toggle = (id: string) => setSelected((cards) => cards.includes(id) ? cards.filter((card) => card !== id) : cards.length < 3 ? [...cards, id] : cards);
  return <main className="ht-client"><header className="ht-top"><span>HEARTS · HAND {state.round}</span><span className={seconds <= 7 ? "ht-low" : ""}>{seconds}s</span></header>
    <section className="card ht-status"><h2>{state.phase === "results" ? "Final scores" : state.phase === "round" ? "Scoring the hand…" : state.phase === "pass" ? `Pass three cards ${direction}` : myTurn ? "Your turn" : `${current ?? "?"}’s turn`}</h2>
      <p className="muted">{state.phase === "pass" ? `${state.passedCount}/4 hands are ready.` : myTurn ? "Follow suit if you can. Avoid hearts and the queen of spades." : ""}</p></section>
    <Trick state={state} />
    {state.phase === "pass" && <div className="ht-action"><p>Choose {3 - selected.length} more card{selected.length === 2 ? "" : "s"}.</p><button className="primary big" disabled={selected.length !== 3 || you.passed} onClick={() => game.send({ type: "pass", cards: selected })}>{you.passed ? "Cards passed" : "PASS 3 CARDS"}</button></div>}
    {state.phase === "play" && !myTurn && <p className="muted center">Your hand is ready below.</p>}
    <div className="ht-hand">{you.hand?.map((card) => <CardFace key={card.id} card={card} selected={selected.includes(card.id)} playable={myTurn && you.legalCardIds?.includes(card.id)} onClick={state.phase === "pass" && !you.passed ? () => toggle(card.id) : myTurn && you.legalCardIds?.includes(card.id) ? () => game.send({ type: "play", cardId: card.id }) : undefined} />)}</div>
    <SeatScores state={state} activeId={state.turnId} />
  </main>;
}
