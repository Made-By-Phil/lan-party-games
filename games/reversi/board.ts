export const SIZE = 8;
export const EMPTY = -1;
export type Cell = -1 | 0 | 1;

const DIRECTIONS = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] as const;

export const cellAt = (x: number, y: number): number => y * SIZE + x;
export const initialBoard = (): Cell[] => {
  const board = new Array<Cell>(SIZE * SIZE).fill(EMPTY);
  board[cellAt(3, 3)] = 1; board[cellAt(4, 4)] = 1;
  board[cellAt(4, 3)] = 0; board[cellAt(3, 4)] = 0;
  return board;
};

export const flipsFor = (board: Cell[], player: 0 | 1, x: number, y: number): number[] => {
  if (x < 0 || y < 0 || x >= SIZE || y >= SIZE || board[cellAt(x, y)] !== EMPTY) return [];
  const opponent = player === 0 ? 1 : 0;
  const flips: number[] = [];
  for (const [dx, dy] of DIRECTIONS) {
    const line: number[] = [];
    let nx = x + dx; let ny = y + dy;
    while (nx >= 0 && ny >= 0 && nx < SIZE && ny < SIZE && board[cellAt(nx, ny)] === opponent) {
      line.push(cellAt(nx, ny)); nx += dx; ny += dy;
    }
    if (line.length > 0 && nx >= 0 && ny >= 0 && nx < SIZE && ny < SIZE && board[cellAt(nx, ny)] === player) flips.push(...line);
  }
  return flips;
};

export const legalMoves = (board: Cell[], player: 0 | 1): number[] => {
  const moves: number[] = [];
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (flipsFor(board, player, x, y).length) moves.push(cellAt(x, y));
  return moves;
};

export const discCounts = (board: Cell[]): [number, number] => [board.filter((cell) => cell === 0).length, board.filter((cell) => cell === 1).length];
