import { useEffect, useState } from "react";
import { cardLabel, suitSymbol, type Card } from "./cards.ts";

export interface HeartsState {
  phase?: string; round?: number; passDirection?: number; deadline?: number; turnId?: string | null; heartsBroken?: boolean;
  trick?: { seat: number; card: Card }[]; seats?: { id: string; name: string; bot: boolean; count: number; score: number; roundPoints: number }[]; passedCount?: number;
}

export const useSeconds = (deadline?: number): number => {
  const [, tick] = useState(0);
  useEffect(() => { const timer = setInterval(() => tick((value) => value + 1), 250); return () => clearInterval(timer); }, []);
  return Math.max(0, Math.ceil(((deadline ?? 0) - Date.now()) / 1000));
};

export const CardFace = ({ card, selected, playable, onClick }: { card: Card; selected?: boolean; playable?: boolean; onClick?: () => void }) => <button className={`ht-card${card.suit === "H" || card.suit === "D" ? " ht-red" : ""}${selected ? " ht-selected" : ""}${playable ? " ht-playable" : ""}`} disabled={!onClick} onClick={onClick}><b>{cardLabel(card)}</b><span>{suitSymbol[card.suit]}</span></button>;

export const SeatScores = ({ state, activeId }: { state: HeartsState; activeId?: string | null }) => <div className="ht-scores">{state.seats?.map((seat, index) => <span key={seat.id} className={seat.id === activeId ? "ht-current" : ""}><i>{index < 2 ? "●" : "◆"}</i>{seat.name}{seat.bot ? " 🤖" : ""} <b>{seat.score}</b></span>)}</div>;

export const Trick = ({ state }: { state: HeartsState }) => <div className="ht-trick">{state.trick?.map((play) => <div key={play.seat} className={`ht-trick-card ht-seat-${play.seat}`}><CardFace card={play.card} /></div>)}</div>;
