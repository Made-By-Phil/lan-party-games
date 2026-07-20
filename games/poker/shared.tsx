import type { GameClientProps } from "lan-party/sdk";
import { label, type Card } from "./cards.ts";
import "./styles.css";

export default function PokerShared({ game }: GameClientProps) {
  const state = game.state as any;
  const current = state.seats.find((seat: any) => seat.id === state.turnId);
  return <main className="pk-shared"><h1>Texas Hold’em</h1><h2>{state.phase === "play" ? `${current?.name ?? "?"} to act` : state.phase === "showdown" ? "Showdown" : "Final stacks"}</h2><div className="pk-pot">POT {state.pot ?? 0} · {state.streetLabel}</div><div className="pk-community">{state.community.map((card: Card) => <span className="pk-card" key={card.id}>{label(card)}</span>)}</div><div className="pk-table">{state.seats.map((seat: any) => <span key={seat.id}>{seat.name} · {seat.chips} chips {seat.folded ? "FOLD" : ""}</span>)}</div>{state.phase === "showdown" && <div className="pk-showdown">{state.revealed?.map((seat: any) => <span key={seat.id}>{game.players.find((player) => player.id === seat.id)?.name}: {seat.hand.map((card: Card) => <i className="pk-card" key={card.id}>{label(card)}</i>)}</span>)}</div>}</main>;
}
