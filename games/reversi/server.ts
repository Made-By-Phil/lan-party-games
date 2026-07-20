import type { GameContext, GameServer } from "lan-party/sdk";
import { SIZE, discCounts, flipsFor, initialBoard, legalMoves, type Cell } from "./board.ts";

const RESULTS_MS = 6_000;

export default function createGame(ctx: GameContext): GameServer {
  const turnMs = (ctx.settings.turnSeconds as number) * 1000;
  const board = initialBoard();
  let turn: 0 | 1 = 0;
  let phase: "play" | "results" = "play";
  let deadline = 0;
  let lastMove: number | null = null;
  let passedPlayerId: string | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let ended = false;

  const clearTimer = () => { if (timer) clearTimeout(timer); timer = null; };
  const other = (player: 0 | 1): 0 | 1 => player === 0 ? 1 : 0;
  const finish = () => {
    phase = "results"; clearTimer(); deadline = Date.now() + RESULTS_MS;
    timer = setTimeout(() => {
      if (ended) return;
      ended = true;
      const counts = discCounts(board);
      const high = Math.max(...counts);
      const winners = ctx.players.filter((_, index) => counts[index] === high).map((player) => player.name);
      ctx.end({ pointsByPlayer: Object.fromEntries(ctx.players.map((player, index) => [player.id, Math.round((counts[index]! / 64) * 100)])), summary: `${winners.join(" & ")} win${winners.length === 1 ? "s" : ""} ${counts[0]}–${counts[1]}` });
    }, RESULTS_MS);
  };
  const armTurn = () => {
    const moves = legalMoves(board, turn);
    if (moves.length === 0) {
      const next = other(turn);
      if (legalMoves(board, next).length === 0) { finish(); return; }
      passedPlayerId = ctx.players[turn]!.id;
      turn = next;
    }
    clearTimer(); deadline = Date.now() + turnMs;
    timer = setTimeout(() => {
      if (phase !== "play" || ended) return;
      const move = legalMoves(board, turn)[0];
      if (move !== undefined) { place(move); ctx.update(); }
    }, turnMs);
  };
  const place = (cell: number) => {
    const x = cell % SIZE; const y = Math.floor(cell / SIZE);
    const flips = flipsFor(board, turn, x, y);
    if (!flips.length) return;
    board[cell] = turn;
    for (const flipped of flips) board[flipped] = turn;
    lastMove = cell; passedPlayerId = null; turn = other(turn); armTurn();
  };

  armTurn();
  return {
    dispose() { ended = true; clearTimer(); },
    onAction(playerId, action) {
      if (ended || phase !== "play" || !action || typeof action !== "object") return;
      const candidate = action as { type?: unknown; cell?: unknown };
      if (candidate.type !== "place" || !Number.isInteger(candidate.cell) || ctx.players[turn]?.id !== playerId) return;
      const cell = candidate.cell as number;
      if (cell < 0 || cell >= board.length) return;
      place(cell);
    },
    onPlayerDisconnect(playerId) {
      if (ctx.players[turn]?.id !== playerId || phase !== "play") return;
      const move = legalMoves(board, turn)[0];
      if (move !== undefined) place(move);
    },
    getPublicState() {
      const counts = discCounts(board);
      return { phase, board: board as Cell[], turnId: ctx.players[turn]?.id ?? null, deadline, legalMoves: phase === "play" ? legalMoves(board, turn) : [], counts, lastMove, passedPlayerId };
    },
  };
}
