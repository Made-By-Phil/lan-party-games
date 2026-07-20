import type { GameClientProps } from "lan-party/sdk";
import "./styles.css";
export default function CharadesShared({ game }: GameClientProps) { const s = game.state as { round: number; totalRounds: number; actorName: string; category: string; scores: Record<string, number> }; return <main className="ch-shared"><p>ROUND {s.round}/{s.totalRounds} · {s.category}</p><h1>{s.actorName} is acting</h1><p className="ch-rules">No words. No sounds. Make it count.</p><div className="ch-scores">{game.players.map((p) => <span key={p.id}>{p.name} <b>{s.scores[p.id] ?? 0}</b></span>)}</div></main>; }
