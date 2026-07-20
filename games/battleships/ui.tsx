import { useEffect, useState } from "react";

export interface BattleshipsState { phase?: "setup" | "play" | "results"; size?: number; turnId?: string | null; deadline?: number; shots?: number[][]; placed?: boolean[]; shipsRemaining?: number[]; }
export interface BattleshipsPrivate { board?: number[]; yourShots?: number[]; }

export const useSeconds = (deadline?: number) => { const [, setTick] = useState(0); useEffect(() => { const timer = setInterval(() => setTick((value) => value + 1), 250); return () => clearInterval(timer); }, []); return Math.max(0, Math.ceil(((deadline ?? 0) - Date.now()) / 1000)); };

export const Grid = ({ size = 8, values = [], board, onCell }: { size?: number; values?: number[]; board?: boolean; onCell?: (cell: number) => void }) => <div className="bs-grid" style={{ gridTemplateColumns: `repeat(${size}, 1fr)` }}>{Array.from({ length: size * size }, (_, cell) => {
  const value = values[cell] ?? -1; const ship = board && value >= 0; const fired = !board && value >= 0;
  return <button key={cell} disabled={!onCell || fired} className={`bs-cell${ship ? " bs-ship" : ""}${fired ? value === 1 ? " bs-hit" : " bs-miss" : ""}`} onClick={() => onCell?.(cell)}>{fired && (value === 1 ? "✹" : "·")}</button>;
})}</div>;
