import type { GameClientProps } from "lan-party/sdk";
import { Grid, type BattleshipsState, useSeconds } from "./ui.tsx";
import "./styles.css";

export default function BattleshipsShared({ game }: GameClientProps) { const state = (game.state ?? {}) as BattleshipsState; const seconds = useSeconds(state.deadline); const turn = game.players.find((player) => player.id === state.turnId)?.name; return <main className="bs-shared"><header><b>BATTLESHIPS</b><span className={seconds <= 7 ? "bs-low" : ""}>{seconds}s</span></header><h1>{state.phase === "setup" ? "Captains ready their fleets" : state.phase === "results" ? "Fleet destroyed!" : `${turn ?? "?"} takes aim`}</h1><section className="bs-boards">{game.players.map((player, index) => <div key={player.id}><h2>{player.name} <small>{state.shipsRemaining?.[index] ?? 0} ships afloat</small></h2><Grid size={state.size} values={state.shots?.[1 - index]} /></div>)}</section></main>; }
