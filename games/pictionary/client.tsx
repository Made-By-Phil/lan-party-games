import { useState } from "react";
import type { GameClientProps } from "lan-party/sdk";
import { SketchBoard, type PicState } from "./board.tsx";
import "./styles.css";

export default function PictionaryClient({ game }: GameClientProps) {
  const state = (game.state ?? {}) as PicState;
  const [guess, setGuess] = useState("");
  const drawer = state.drawerId === game.self?.id;
  const drawerName = game.players.find((p) => p.id === state.drawerId)?.name ?? "?";
  const submit = (event: React.FormEvent) => { event.preventDefault(); if (!guess.trim()) return; game.send({ type: "guess", guess }); setGuess(""); };
  return <main className="pc-client"><header><b>Round {state.turn}/{state.turns}</b><span>{drawer ? "Your turn to draw" : `${drawerName} is drawing`}</span></header>
    {drawer && state.phase === "draw" && <section className="pc-prompt card">Draw: <strong>{(game.you as { prompt?: string } | undefined)?.prompt}</strong></section>}
    {!game.sharedVisualPresent && <SketchBoard state={state} draw={drawer && state.phase === "draw" ? (stroke) => game.send({ type: "stroke", ...stroke }) : undefined} />}
    {!drawer && state.phase === "draw" && <form className="pc-guess" onSubmit={submit}><input value={guess} maxLength={80} onChange={(e) => setGuess(e.target.value)} placeholder="Type your guess" /><button className="primary big">Guess</button></form>}
    {state.phase !== "draw" && <h1>The answer was: {state.prompt}</h1>}<Scoreboard players={game.players} scores={state.scores ?? []} />
  </main>;
}
const Scoreboard = ({ players, scores }: { players: {id:string;name:string}[]; scores:number[] }) => <section className="pc-scores">{players.map((p, i) => <span key={p.id}>{p.name}: <b>{scores[i] ?? 0}</b></span>)}</section>;
