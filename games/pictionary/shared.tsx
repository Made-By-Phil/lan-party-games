import type { GameClientProps } from "lan-party/sdk";
import { SketchBoard, type PicState } from "./board.tsx";
import "./styles.css";
export default function PictionaryShared({ game }: GameClientProps) { const state = (game.state ?? {}) as PicState; const drawer = game.players.find((p) => p.id === state.drawerId)?.name ?? "?"; return <main className="pc-shared"><header><span>PICTIONARY</span><b>Round {state.turn}/{state.turns}</b><span>{state.phase === "draw" ? `${drawer} is drawing` : `Answer: ${state.prompt}`}</span></header><SketchBoard state={state} /><section className="pc-scores">{game.players.map((p,i) => <span key={p.id}>{p.name}: <b>{state.scores?.[i] ?? 0}</b></span>)}</section></main>; }
