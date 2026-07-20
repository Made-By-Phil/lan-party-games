import type { GameClientProps } from "lan-party/sdk";
import { ReversiBoard, Score, type ReversiState, useSeconds } from "./ui.tsx";
import "./styles.css";

export default function ReversiShared({ game }: GameClientProps) {
  const state = (game.state ?? {}) as ReversiState;
  const current = game.players.find((player) => player.id === state.turnId)?.name;
  const seconds = useSeconds(state.deadline);
  return <main className="rv-shared"><header className="rv-tv-top"><span>REVERSI</span><span className={seconds <= 8 ? "rv-low" : ""}>{seconds}s</span></header>
    <h1>{state.phase === "results" ? "Final board" : `${current ?? "?"}’s move`}</h1><ReversiBoard state={state} /><Score players={game.players} state={state} />
  </main>;
}
