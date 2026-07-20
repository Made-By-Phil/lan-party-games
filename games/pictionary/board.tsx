import { useRef } from "react";

export interface PicState { phase?: string; strokes?: { x1:number;y1:number;x2:number;y2:number }[]; drawerId?: string | null; scores?:number[]; deadline?:number; prompt?:string; turn?:number; turns?:number; }
export const SketchBoard = ({ state, draw }: { state: PicState; draw?: (stroke: {x1:number;y1:number;x2:number;y2:number}) => void }) => {
  const previous = useRef<{x:number;y:number} | null>(null);
  const point = (event: React.PointerEvent<SVGSVGElement>) => { const rect = event.currentTarget.getBoundingClientRect(); return { x: Math.max(0, Math.min(1000, (event.clientX - rect.left) / rect.width * 1000)), y: Math.max(0, Math.min(650, (event.clientY - rect.top) / rect.height * 650)) }; };
  const move = (event: React.PointerEvent<SVGSVGElement>) => { if (!draw || !previous.current) return; const next = point(event); draw({ x1: previous.current.x, y1: previous.current.y, x2: next.x, y2: next.y }); previous.current = next; };
  return <svg className={`pc-board${draw ? " pc-drawing" : ""}`} viewBox="0 0 1000 650" onPointerDown={(e) => { if (!draw) return; e.currentTarget.setPointerCapture(e.pointerId); previous.current = point(e); }} onPointerMove={move} onPointerUp={() => { previous.current = null; }} onPointerCancel={() => { previous.current = null; }}>
    <rect width="1000" height="650" fill="#fffdf5" />{(state.strokes ?? []).map((s, i) => <line key={i} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke="#202532" strokeWidth="10" strokeLinecap="round" />)}
  </svg>;
};
