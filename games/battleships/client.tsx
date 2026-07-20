import type { GameClientProps } from "lan-party/sdk";
import { Grid, type BattleshipsPrivate, type BattleshipsState, useSeconds } from "./ui.tsx";
import "./styles.css";

export default function BattleshipsClient({ game }: GameClientProps) {
  const state = (game.state ?? {}) as BattleshipsState; const secret = (game.you ?? {}) as BattleshipsPrivate;
  const mine = game.players.findIndex((player) => player.id === game.self?.id); const turnName = game.players.find((player) => player.id === state.turnId)?.name;
  const seconds = useSeconds(state.deadline); const ready = Boolean(state.placed?.[mine]); const myTurn = state.phase === "play" && state.turnId === game.self?.id;
  return <main className="bs-client"><header><b>BATTLESHIPS</b><span className={seconds <= 7 ? "bs-low" : ""}>{seconds}s</span></header>
    {state.phase === "setup" && <section className="card bs-status"><h2>{ready ? "Fleet ready" : "Ready your fleet"}</h2><p className="muted">Tap to auto-place your ships. The other captain cannot see them.</p>{!ready && <button className="primary big" onClick={() => game.send({ type: "randomize" })}>Auto-place fleet</button>}</section>}
    {state.phase === "play" && <section className="card bs-status"><h2>{myTurn ? "Fire!" : `${turnName ?? "?"} is lining up a shot`}</h2><p className="muted">Sunk ships: you {5 - (state.shipsRemaining?.[1 - mine] ?? 5)} · rival {5 - (state.shipsRemaining?.[mine] ?? 5)}</p></section>}
    {state.phase === "results" && <section className="card bs-status"><h2>All ships sunk!</h2></section>}
    <section className="bs-boards"><div><h3>Your waters</h3><Grid size={state.size} values={secret.board} board /></div><div><h3>Enemy waters</h3><Grid size={state.size} values={secret.yourShots} onCell={myTurn ? (cell) => game.send({ type: "fire", cell }) : undefined} /></div></section>
  </main>;
}
