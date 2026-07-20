import type { GameContext, GameServer } from "lan-party/sdk";
import { applyMove, countPieces, initialBoard, legalMoves, type Move, type Piece } from "./rules.ts";

const RESULTS_MS = 6_000;
export default function createGame(ctx: GameContext): GameServer {
  let board = initialBoard(); let turn = 0; let forcedFrom: number | null = null; let phase: "play" | "results" = "play"; let deadline = 0; let ended = false;
  const offline = new Set<string>(); const turnMs = (ctx.settings.turnSeconds as number) * 1000; let timer: ReturnType<typeof setTimeout> | null = null;
  const clear = () => { if (timer) clearTimeout(timer); timer = null; };
  const finish = (winner: number | null) => { phase = "results"; clear(); deadline = Date.now() + RESULTS_MS; timer = setTimeout(() => { if (ended) return; ended = true; ctx.end({ pointsByPlayer: Object.fromEntries(ctx.players.map((player, index) => [player.id, winner === null ? 50 : index === winner ? 100 : 0])), summary: winner === null ? "A draw." : `${ctx.players[winner]!.name} wins!` }); }, RESULTS_MS); };
  const options = () => legalMoves(board, turn, forcedFrom);
  const arm = () => { clear(); const delay = offline.has(ctx.players[turn]?.id ?? "") ? 250 : turnMs; deadline = Date.now() + delay; timer = setTimeout(() => { if (phase !== "play" || ended) return; const legal = options(); if (legal.length) play(legal[Math.floor(Math.random() * legal.length)]!); ctx.update(); }, delay); };
  const checkEnd = () => { const opponent = 1 - turn; if (countPieces(board, opponent) === 0 || legalMoves(board, opponent).length === 0) { finish(turn); return true; } return false; };
  const play = (move: Move) => {
    if (!options().some((candidate) => candidate.from === move.from && candidate.to === move.to && candidate.capture === move.capture)) return;
    board = applyMove(board, move);
    if (move.capture !== undefined && legalMoves(board, turn, move.to).some((candidate) => candidate.capture !== undefined)) { forcedFrom = move.to; arm(); return; }
    forcedFrom = null; if (checkEnd()) return; turn = 1 - turn; arm();
  };
  arm();
  return {
    dispose() { ended = true; clear(); },
    onAction(playerId, action) { if (phase !== "play" || ended || !action || typeof action !== "object" || ctx.players[turn]?.id !== playerId) return; const a = action as { type?: unknown; from?: unknown; to?: unknown }; if (a.type !== "move" || !Number.isInteger(a.from) || !Number.isInteger(a.to) || (a.from as number) < 0 || (a.from as number) > 63 || (a.to as number) < 0 || (a.to as number) > 63) return; const move = options().find((candidate) => candidate.from === a.from && candidate.to === a.to); if (move) play(move); },
    onPlayerDisconnect(playerId) { offline.add(playerId); if (phase === "play" && ctx.players[turn]?.id === playerId) { const legal = options(); if (legal.length) play(legal[Math.floor(Math.random() * legal.length)]!); } },
    onPlayerReconnect(playerId) { offline.delete(playerId); },
    getPublicState() { return { phase, board: board as Piece[], turnId: ctx.players[turn]?.id ?? null, deadline, forcedFrom, legalMoves: phase === "play" ? options().map((move) => ({ from: move.from, to: move.to })) : [], counts: [countPieces(board, 0), countPieces(board, 1)] }; },
  };
}
