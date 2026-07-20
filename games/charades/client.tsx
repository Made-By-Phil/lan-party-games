import type { GameClientProps } from "lan-party/sdk";
import "./styles.css";
export default function CharadesClient({ game }: GameClientProps) {
  const state = game.state as { phase: string; round: number; totalRounds: number; actorId: string; actorName: string; category: string; deadline: number; scores: Record<string, number> };
  const you = game.you as { prompt?: string | null }; const actor = state.actorId === game.self?.id;
  return <main className="ch-client"><p>ROUND {state.round}/{state.totalRounds} · {state.category}</p><section className="card center"><h2>{actor ? "You’re acting!" : `${state.actorName} is acting`}</h2>{actor ? <><strong className="ch-prompt">{you?.prompt}</strong><button className="ghost big" onClick={() => game.send({ type: "skip" })}>SKIP</button></> : <button className="primary big" onClick={() => game.send({ type: "correct" })}>WE GOT IT!</button>}</section><Scores players={game.players} scores={state.scores} /></main>;
}
const Scores = ({ players, scores }: { players: { id: string; name: string }[]; scores: Record<string, number> }) => <div className="ch-scores">{players.map((p) => <span key={p.id}>{p.name} <b>{scores[p.id] ?? 0}</b></span>)}</div>;
