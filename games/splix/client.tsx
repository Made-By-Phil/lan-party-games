import { useRef } from "react";
import type { GameClientProps } from "lan-party/sdk";
import { Gamepad, Thumbstick } from "lan-party/sdk/controls";
import { COLORS, SplixArena, type SplixState } from "./arena.tsx";
import { Clock, Results, rosterNames } from "./shared.tsx";
import "./styles.css";

export default function NeonClaimClient({ game }: GameClientProps) {
  const state = (game.state ?? {}) as SplixState & { phase?: string; timeLeftMs?: number; standings?: { id: string; place: number; points: number; territory: number; knockouts: number }[] | null };
  const sendRef = useRef(game.send); sendRef.current = game.send;
  const names = rosterNames(game.players);
  const me = (state.riders ?? []).find((rider) => rider.id === game.self?.id);
  const showArena = !game.sharedVisualPresent;
  const inResults = state.phase === "results";
  return <main className="sp-client"><header className="sp-phone-hud"><Clock timeLeftMs={state.timeLeftMs} />
    <span className="sp-me"><i style={{ background: COLORS[me?.seat ?? 0] }} />{game.self?.name} · {me?.knockouts ?? 0} KOs</span></header>
    {showArena && <div className="sp-arena"><SplixArena state={state} names={names} />
      {inResults && state.standings && <div className="sp-overlay"><Results standings={state.standings} names={names} /></div>}</div>}
    {inResults && !showArena && state.standings && <Results standings={state.standings} names={names} />}
    {!inResults && me && !me.alive && <div className="card center sp-wait"><h3>Recharging…</h3><p className="muted">Your turf is safe. Get ready to break out again.</p></div>}
    {!inResults && me?.alive && <Gamepad compact={showArena}><Thumbstick onChange={(dir) => { if (dir) sendRef.current({ type: "move", dir }); }} /></Gamepad>}
  </main>;
}
