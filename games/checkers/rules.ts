export type Piece = -1 | 0 | 1 | 2 | 3;
export interface Move { from: number; to: number; capture?: number; }

export const initialBoard = (): Piece[] => Array.from({ length: 64 }, (_, cell) => { const row = Math.floor(cell / 8); const dark = (row + cell % 8) % 2 === 1; return dark && row < 3 ? 1 : dark && row > 4 ? 0 : -1; });
const owner = (piece: Piece) => piece >= 0 ? piece % 2 : -1;
const directions = (piece: Piece): number[] => piece >= 2 ? [-1, 1] : owner(piece) === 0 ? [-1] : [1];
const step = (cell: number, dx: number, dy: number): number | null => { const x = cell % 8 + dx; const y = Math.floor(cell / 8) + dy; return x < 0 || x > 7 || y < 0 || y > 7 ? null : y * 8 + x; };
export const movesFrom = (board: Piece[], player: number, from: number, capturesOnly = false): Move[] => {
  const piece = board[from] ?? -1; if (owner(piece) !== player) return [];
  const moves: Move[] = [];
  for (const dy of directions(piece)) for (const dx of [-1, 1]) { const middle = step(from, dx, dy); if (middle === null) continue; const landing = step(from, dx * 2, dy * 2); if (landing !== null && owner(board[middle] ?? -1) === 1 - player && board[landing] === -1) moves.push({ from, to: landing, capture: middle }); if (!capturesOnly && board[middle] === -1) moves.push({ from, to: middle }); }
  return moves;
};
export const legalMoves = (board: Piece[], player: number, onlyFrom?: number | null): Move[] => { const pieces = onlyFrom === null || onlyFrom === undefined ? board.map((_, index) => index) : [onlyFrom]; const captures = pieces.flatMap((cell) => movesFrom(board, player, cell, true)); return captures.length ? captures : onlyFrom === null || onlyFrom === undefined ? pieces.flatMap((cell) => movesFrom(board, player, cell)) : []; };
export const applyMove = (board: Piece[], move: Move): Piece[] => { const next = [...board]; let piece = next[move.from]!; next[move.from] = -1; if (move.capture !== undefined) next[move.capture] = -1; if ((piece === 0 && move.to < 8) || (piece === 1 && move.to >= 56)) piece = (piece + 2) as Piece; next[move.to] = piece; return next; };
export const countPieces = (board: Piece[], player: number) => board.filter((piece) => owner(piece) === player).length;
