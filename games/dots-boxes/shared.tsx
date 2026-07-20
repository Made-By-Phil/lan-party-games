import type { GameClientProps } from "lan-party/sdk";
import { BoxBoard, Scores, type DotsState, useSeconds } from "./ui.tsx";
import "./styles.css";

export default function DotsBoxesShared({ game }: GameClientProps) {
  const state = (game.state ?? {}) as DotsState;
  const seconds = useSeconds(state.deadline);
  const turnName = game.players.find((player) => player.id === state.turnId)?.name;
  return <main className="db-shared"><header className="db-tv-header"><span>DOTS & BOXES <small>{state.boardNote}</small></span><span className={seconds <= 7 ? "db-low" : ""}>{seconds}s</span></header>
    <h1>{state.phase === "results" ? "Final board" : `${turnName ?? "?"}’s turn`}</h1><BoxBoard state={state} /><Scores players={game.players} state={state} activeId={state.turnId} />
  </main>;
}
