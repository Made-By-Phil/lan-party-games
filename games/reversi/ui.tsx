import { useEffect, useState } from "react";
import { SIZE, type Cell } from "./board.ts";

export interface ReversiState { phase?: string; board?: Cell[]; turnId?: string | null; deadline?: number; legalMoves?: number[]; counts?: [number, number]; lastMove?: number | null; passedPlayerId?: string | null; }

export const useSeconds = (deadline?: number): number => {
  const [, tick] = useState(0);
  useEffect(() => { const timer = setInterval(() => tick((value) => value + 1), 250); return () => clearInterval(timer); }, []);
  return Math.max(0, Math.ceil(((deadline ?? 0) - Date.now()) / 1000));
};

export const ReversiBoard = ({ state, onPlace }: { state: ReversiState; onPlace?: (cell: number) => void }) => {
  const board = state.board ?? [];
  const legal = new Set(state.legalMoves ?? []);
  return <div className="rv-board">{Array.from({ length: SIZE * SIZE }, (_, cell) => {
    const owner = board[cell] ?? -1;
    const playable = owner === -1 && legal.has(cell) && Boolean(onPlace);
    return <button key={cell} className={`rv-cell${playable ? " rv-playable" : ""}${state.lastMove === cell ? " rv-last" : ""}`} disabled={!playable} onClick={() => onPlace?.(cell)}>
      {owner >= 0 && <i className={owner === 0 ? "rv-dark" : "rv-light"} />}{owner < 0 && legal.has(cell) && <b />}
    </button>;
  })}</div>;
};

export const Score = ({ players, state }: { players: { id: string; name: string }[]; state: ReversiState }) => <div className="rv-score">
  {players.map((player, index) => <span key={player.id} className={state.turnId === player.id ? "rv-turn" : ""}><i className={index === 0 ? "rv-dark" : "rv-light"} />{player.name} <b>{state.counts?.[index] ?? 0}</b></span>)}
</div>;
