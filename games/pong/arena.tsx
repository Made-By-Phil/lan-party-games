import type { CSSProperties } from "react";

export interface PongState { phase?: string; paddles?: number[]; ball?: { x: number; y: number }; scores?: number[]; winningScore?: number; deadline?: number; }
export const PongArena = ({ state, names }: { state: PongState; names: string[] }) => <div className="pg-arena">
  <div className="pg-score"><span>{names[0] ?? "Player 1"} {state.scores?.[0] ?? 0}</span><b>FIRST TO {state.winningScore ?? "?"}</b><span>{state.scores?.[1] ?? 0} {names[1] ?? "Player 2"}</span></div>
  <div className="pg-court"><i className="pg-line" />
    {[0, 1].map((index) => <i key={index} className={`pg-paddle pg-paddle-${index}`} style={{ top: `${(state.paddles?.[index] ?? .5) * 100}%` } as CSSProperties} />)}
    <i className="pg-ball" style={{ left: `${(state.ball?.x ?? .5) * 100}%`, top: `${(state.ball?.y ?? .5) * 100}%` } as CSSProperties} />
  </div>
  {state.phase === "results" && <div className="pg-result">Game over</div>}
</div>;
