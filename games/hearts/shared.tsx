import type { GameClientProps } from "lan-party/sdk";
import { SeatScores, Trick, type HeartsState, useSeconds } from "./ui.tsx";
import "./styles.css";

export default function HeartsShared({ game }: GameClientProps) {
  const state = (game.state ?? {}) as HeartsState;
  const current = state.seats?.find((seat) => seat.id === state.turnId)?.name;
  const seconds = useSeconds(state.deadline);
  return <main className="ht-shared"><header className="ht-tv-top"><span>HEARTS <small>avoid points · take the fewest</small></span><span className={seconds <= 7 ? "ht-low" : ""}>{seconds}s</span></header>
    <h1>{state.phase === "results" ? "Final scores" : state.phase === "round" ? "Hand complete" : state.phase === "pass" ? "Passing cards" : `${current ?? "?"}’s turn`}</h1>
    <Trick state={state} /><p className="ht-tv-note">{state.phase === "pass" ? `${state.passedCount}/4 players have passed cards` : state.heartsBroken ? "Hearts are broken" : "Hearts have not been broken"}</p>
    <SeatScores state={state} activeId={state.turnId} />
  </main>;
}
