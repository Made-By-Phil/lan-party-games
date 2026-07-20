import type { GameClientProps } from "lan-party/sdk";
import { BoxBoard, Scores, type DotsState, useSeconds } from "./ui.tsx";
import "./styles.css";

export default function DotsBoxesClient({ game }: GameClientProps) {
  const state = (game.state ?? {}) as DotsState;
  const myTurn = state.phase === "play" && state.turnId === game.self?.id;
  const turnName = game.players.find((player) => player.id === state.turnId)?.name;
  const seconds = useSeconds(state.deadline);
  return <main className="db-client"><header className="db-top"><span>{state.boardNote}</span><span className={seconds <= 7 ? "db-low" : ""}>{seconds}s</span></header>
    <section className="db-status card"><h2>{state.phase === "results" ? "Board complete!" : myTurn ? "Your turn — draw a line" : `${turnName ?? "?"}’s turn`}</h2>
      {myTurn && <p className="muted">Complete a box to keep your turn.</p>}</section>
    <BoxBoard state={state} onLine={myTurn ? (line) => game.send({ type: "line", line }) : undefined} />
    <Scores players={game.players} state={state} activeId={state.turnId} />
  </main>;
}
