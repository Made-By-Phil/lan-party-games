import type { GameClientProps } from "lan-party/sdk";
import { COLORS, SplixArena, type SplixState } from "./arena.tsx";
import "./styles.css";

interface Standing { id: string; place: number; points: number; territory: number; knockouts: number; }

export const rosterNames = (players: { id: string; name: string }[]): Record<string, string> =>
  Object.fromEntries(players.map((player) => [player.id, player.name]));

export const Clock = ({ timeLeftMs }: { timeLeftMs?: number }) => {
  const total = Math.max(0, Math.ceil((timeLeftMs ?? 0) / 1000));
  return <span className={`sp-clock${total <= 20 ? " urgent" : ""}`}>{Math.floor(total / 60)}:{String(total % 60).padStart(2, "0")}</span>;
};

export const Results = ({ standings, names }: { standings: Standing[]; names: Record<string, string> }) => (
  <div className="card sp-results"><h2>Grid claimed</h2><ol>
    {standings.map((standing, index) => <li key={standing.id}>
      <span className="sp-rank">#{standing.place}</span><span className="sp-swatch" style={{ background: COLORS[index % COLORS.length] }} />
      <strong>{names[standing.id] ?? "?"}</strong><span className="sp-result-stat">{Math.round(standing.territory / 14.4)}%</span><span>+{standing.points}</span>
    </li>)}
  </ol></div>
);

export default function NeonClaimShared({ game }: GameClientProps) {
  const state = (game.state ?? {}) as SplixState & { phase?: string; timeLeftMs?: number; standings?: Standing[] | null };
  const names = rosterNames(game.players);
  return <main className="sp-shared"><header className="sp-hud"><Clock timeLeftMs={state.timeLeftMs} />
    <span className="sp-title">NEON CLAIM <small>close loops · steal space</small></span>
    <span className="sp-live">{(state.riders ?? []).filter((rider) => rider.alive).length} RIDERS LIVE</span></header>
    <div className="sp-arena"><SplixArena state={state} names={names} />
      {state.phase === "results" && state.standings && <div className="sp-overlay"><Results standings={state.standings} names={names} /></div>}</div>
  </main>;
}
