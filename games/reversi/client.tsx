import type { GameClientProps } from "lan-party/sdk";
import { ReversiBoard, Score, type ReversiState, useSeconds } from "./ui.tsx";
import "./styles.css";

export default function ReversiClient({ game }: GameClientProps) {
  const state = (game.state ?? {}) as ReversiState;
  const myTurn = state.phase === "play" && state.turnId === game.self?.id;
  const current = game.players.find((player) => player.id === state.turnId)?.name;
  const passed = state.passedPlayerId ? game.players.find((player) => player.id === state.passedPlayerId)?.name : null;
  const seconds = useSeconds(state.deadline);
  return <main className="rv-client"><header className="rv-top"><span>REVERSI</span><span className={seconds <= 8 ? "rv-low" : ""}>{seconds}s</span></header>
    <section className="card rv-status"><h2>{state.phase === "results" ? "Game over" : myTurn ? "Your move" : `${current ?? "?"}’s move`}</h2><p className="muted">{passed ? `${passed} has no legal move and passes.` : myTurn ? "Tap a glowing square to trap and flip discs." : "Watch the board — your turn is coming."}</p></section>
    <ReversiBoard state={state} onPlace={myTurn ? (cell) => game.send({ type: "place", cell }) : undefined} /><Score players={game.players} state={state} />
  </main>;
}
