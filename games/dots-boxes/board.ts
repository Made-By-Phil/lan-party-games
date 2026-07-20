export interface BoardLayout { columns: number; rows: number; }
export type BoardSize = "auto" | "compact" | "large";

export const layoutFor = (playerCount: number, size: BoardSize): BoardLayout => {
  if (size === "compact") return { columns: 4, rows: 4 };
  if (size === "large") return { columns: 8, rows: 6 };
  if (playerCount <= 2) return { columns: 5, rows: 5 };
  if (playerCount <= 4) return { columns: 6, rows: 5 };
  if (playerCount <= 6) return { columns: 7, rows: 5 };
  return { columns: 8, rows: 5 };
};

export const horizontalCount = (layout: BoardLayout): number => layout.columns * (layout.rows + 1);
export const verticalCount = (layout: BoardLayout): number => (layout.columns + 1) * layout.rows;
export const totalLines = (layout: BoardLayout): number => horizontalCount(layout) + verticalCount(layout);
export const boxCount = (layout: BoardLayout): number => layout.columns * layout.rows;
export const horizontalAt = (layout: BoardLayout, x: number, y: number): number => y * layout.columns + x;
export const verticalAt = (layout: BoardLayout, x: number, y: number): number => horizontalCount(layout) + y * (layout.columns + 1) + x;
export const boxAt = (layout: BoardLayout, x: number, y: number): number => y * layout.columns + x;

export const completedBoxes = (layout: BoardLayout, lines: number[], line: number): number[] => {
  const horizontal = horizontalCount(layout);
  const boxes: number[] = [];
  const isDrawn = (edge: number): boolean => lines[edge] !== -1;
  const check = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= layout.columns || y >= layout.rows) return;
    if (isDrawn(horizontalAt(layout, x, y)) && isDrawn(horizontalAt(layout, x, y + 1)) && isDrawn(verticalAt(layout, x, y)) && isDrawn(verticalAt(layout, x + 1, y))) boxes.push(boxAt(layout, x, y));
  };
  if (line < horizontal) {
    const x = line % layout.columns;
    const y = Math.floor(line / layout.columns);
    check(x, y - 1); check(x, y);
  } else {
    const vertical = line - horizontal;
    const x = vertical % (layout.columns + 1);
    const y = Math.floor(vertical / (layout.columns + 1));
    check(x - 1, y); check(x, y);
  }
  return boxes;
};
