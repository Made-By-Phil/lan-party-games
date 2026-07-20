import type { GameClientProps } from "lan-party/sdk";
import { label, type Card } from "./cards.ts";
import "./styles.css";

const CardView = ({ card }: { card: Card }) => <span className={`pk-card ${card.suit === "H" || card.suit === "D" ? "pk-red" : ""}`}>{label(card)}</span>;

export default function PokerClient({ game }: GameClientProps) {
  const state = game.state as any;
  const you = game.you as { hand?: Card[] } | undefined;
  const mine = state.turnId === game.self?.id;
  return <main className="pk-client">
    <header>HAND {state.handNumber}/{state.maxHands} · {state.streetLabel}</header>
    <div className="pk-pot">POT {state.pot ?? 0} · blinds {state.smallBlind}/{state.bigBlind}</div>
    <div className="pk-community">{state.community.map((card: Card) => <CardView key={card.id} card={card} />)}</div>
    <div className="pk-table">{state.seats.map((seat: any) => <span className={seat.id === state.turnId ? "pk-turn" : ""} key={seat.id}>{seat.name} · {seat.chips}{seat.bet ? ` (${seat.bet} in)` : ""} {seat.folded ? "FOLD" : ""}</span>)}</div>
    <div className="pk-hand">{you?.hand?.map((card) => <CardView key={card.id} card={card} />)}</div>
    {state.phase === "showdown" && <div className="pk-showdown">{state.revealed?.map((seat: any) => <span key={seat.id}>{game.players.find((player) => player.id === seat.id)?.name}: {seat.hand.map((card: Card) => <CardView key={card.id} card={card} />)}</span>)}</div>}
    {mine && state.phase === "play" && <div className="pk-actions"><button className="danger big" onClick={() => game.send({ type: "fold" })}>FOLD</button><button className="ghost big" onClick={() => game.send({ type: "call" })}>CHECK / CALL</button><button className="primary big" onClick={() => game.send({ type: "raise" })}>RAISE +{state.bigBlind}</button><button className="ghost big" onClick={() => game.send({ type: "all-in" })}>ALL IN</button></div>}
  </main>;
}
