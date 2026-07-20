import { useEffect, useState } from "react";
import { horizontalCount, horizontalAt, verticalAt } from "./board.ts";

export const COLORS = ["#35c6f4", "#ff657c", "#71dc88", "#ffd15c", "#b991ff", "#ff9c52", "#ef73bd", "#b9c6d9"] as const;

export interface DotsState {
  phase?: string; columns?: number; rows?: number; lines?: number[]; boxes?: number[]; scores?: number[];
  turnId?: string | null; deadline?: number; boardNote?: string;
}

export const useSeconds = (deadline?: number): number => {
  const [, tick] = useState(0);
  useEffect(() => { const timer = setInterval(() => tick((value) => value + 1), 250); return () => clearInterval(timer); }, []);
  return Math.max(0, Math.ceil(((deadline ?? 0) - Date.now()) / 1000));
};

export const BoxBoard = ({ state, onLine }: { state: DotsState; onLine?: (line: number) => void }) => {
  const columns = state.columns ?? 5;
  const rows = state.rows ?? 5;
  const lines = state.lines ?? [];
  const boxes = state.boxes ?? [];
  const horizontal = horizontalCount({ columns, rows });
  const width = columns * 100;
  const height = rows * 100;
  const canPlay = Boolean(onLine);
  const edge = (line: number, x1: number, y1: number, x2: number, y2: number) => {
    const owner = lines[line] ?? -1;
    return <g key={line} className={owner < 0 && canPlay ? "db-edge db-open" : "db-edge"} onClick={() => owner < 0 && onLine?.(line)}>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={owner < 0 ? "transparent" : COLORS[owner % COLORS.length]} strokeWidth="10" strokeLinecap="round" />
      {owner < 0 && <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth="30" />}
    </g>;
  };
  return <svg className="db-board" viewBox={`-16 -16 ${width + 32} ${height + 32}`} aria-label="Dots and Boxes board">
    {boxes.map((owner, cell) => owner >= 0 && <rect key={`box-${cell}`} x={(cell % columns) * 100 + 8} y={Math.floor(cell / columns) * 100 + 8} width="84" height="84" rx="8" fill={`${COLORS[owner % COLORS.length]}42`} />)}
    {Array.from({ length: rows + 1 }, (_, y) => Array.from({ length: columns }, (_, x) => edge(horizontalAt({ columns, rows }, x, y), x * 100, y * 100, (x + 1) * 100, y * 100)))}
    {Array.from({ length: rows }, (_, y) => Array.from({ length: columns + 1 }, (_, x) => edge(horizontal + y * (columns + 1) + x, x * 100, y * 100, x * 100, (y + 1) * 100)))}
    {Array.from({ length: rows + 1 }, (_, y) => Array.from({ length: columns + 1 }, (_, x) => <circle key={`dot-${x}-${y}`} cx={x * 100} cy={y * 100} r="8" fill="#f5f7ff" />))}
  </svg>;
};

export const Scores = ({ players, state, activeId }: { players: { id: string; name: string }[]; state: DotsState; activeId?: string | null }) => <div className="db-scores">
  {players.map((player, index) => <span key={player.id} className={player.id === activeId ? "db-current" : ""}><i style={{ background: COLORS[index % COLORS.length] }} />{player.name} <b>{state.scores?.[index] ?? 0}</b></span>)}
</div>;
