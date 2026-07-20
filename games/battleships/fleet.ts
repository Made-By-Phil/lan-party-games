export const fleetFor = (size: number) => size === 8 ? [4, 3, 3, 2, 2] : [5, 4, 3, 3, 2];

export const cellsFor = (start: number, horizontal: boolean, length: number, size: number): number[] | null => {
  if (!Number.isInteger(start) || start < 0 || start >= size * size) return null;
  const x = start % size; const y = Math.floor(start / size);
  if (horizontal && x + length > size) return null;
  if (!horizontal && y + length > size) return null;
  return Array.from({ length }, (_, index) => start + (horizontal ? index : index * size));
};

export const randomFleet = (size: number, random = Math.random): number[] => {
  const board = new Array<number>(size * size).fill(-1);
  for (const [ship, length] of fleetFor(size).entries()) {
    for (;;) {
      const cells = cellsFor(Math.floor(random() * board.length), random() < 0.5, length, size);
      if (!cells || cells.some((cell) => board[cell] !== -1)) continue;
      for (const cell of cells) board[cell] = ship;
      break;
    }
  }
  return board;
};
