import { useEffect, useRef } from "react";

export const COLORS = ["#39d7ff", "#ff5d7a", "#72ea91", "#ffd34f", "#ba88ff", "#ff9b54", "#f776b7", "#c8d2e5"] as const;

export interface SplixState {
  w?: number; h?: number; land?: number[]; trails?: number[];
  riders?: { id: string; x: number; y: number; dir: string; alive: boolean; seat: number; knockouts?: number }[];
}

export const SplixArena = ({ state, names }: { state: SplixState; names: Record<string, string> }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const w = state.w ?? 48;
  const h = state.h ?? 30;
  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext("2d");
    if (canvas && context && state.land && state.trails) drawArena(context, state, names, w, h);
  });
  return <canvas ref={ref} className="sp-canvas" width={w * 20} height={h * 20} />;
};

const drawArena = (context: CanvasRenderingContext2D, state: SplixState, names: Record<string, string>, w: number, h: number): void => {
  const size = 20;
  context.fillStyle = "#0b1020";
  context.fillRect(0, 0, w * size, h * size);
  for (let cell = 0; cell < w * h; cell++) {
    const x = cell % w;
    const y = Math.floor(cell / w);
    const owner = state.land![cell]!;
    if (owner >= 0) {
      context.fillStyle = `${COLORS[owner % COLORS.length]}33`;
      context.fillRect(x * size, y * size, size, size);
    }
    const trail = state.trails![cell]!;
    if (trail >= 0) {
      context.fillStyle = COLORS[trail % COLORS.length]!;
      context.fillRect(x * size + 3, y * size + 3, size - 6, size - 6);
    }
  }
  for (const rider of state.riders ?? []) {
    if (!rider.alive) continue;
    const color = COLORS[rider.seat % COLORS.length]!;
    const cx = (rider.x + 0.5) * size;
    const cy = (rider.y + 0.5) * size;
    context.fillStyle = "#080b15";
    context.beginPath(); context.arc(cx, cy, 8, 0, Math.PI * 2); context.fill();
    context.fillStyle = color;
    context.beginPath(); context.arc(cx, cy, 6, 0, Math.PI * 2); context.fill();
    context.font = "bold 11px system-ui";
    context.textAlign = "center";
    context.lineWidth = 3;
    context.strokeStyle = "#080b15";
    context.strokeText(names[rider.id] ?? "?", cx, cy - 11);
    context.fillStyle = "#fff";
    context.fillText(names[rider.id] ?? "?", cx, cy - 11);
  }
};
