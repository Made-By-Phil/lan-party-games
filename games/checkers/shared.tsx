import type { GameClientProps } from "lan-party/sdk";
import { Board, Score, type CheckersState, useSeconds } from "./ui.tsx";
import "./styles.css";
export default function CheckersShared({ game }: GameClientProps) { const state = (game.state ?? {}) as CheckersState; const turn = game.players.find((player) => player.id === state.turnId)?.name; const seconds = useSeconds(state.deadline); return <main className="ck-shared"><header><b>CHECKERS</b><span className={seconds <= 7 ? "ck-low" : ""}>{seconds}s</span></header><h1>{state.phase === "results" ? "Final board" : `${turn ?? "?"}’s move`}</h1><Board state={state} /><Score players={game.players} state={state} /></main>; }
