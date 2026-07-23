// shared.tsx — the TV in the room, read from a couch: big type, no
// interaction. It receives public state ONLY (no `you` overlay exists here),
// which is why it can show every seat's card count and books but never a hand
// — the server simply doesn't send hands to this screen. displayMode is
// "adaptive": with no TV present the game plays fine on phones alone.

import type { GameClientProps } from "lan-party/sdk";
import type { FishPublicState } from "./types.ts";
import { Books, moveText, Pond, Standings, useSeconds } from "./ui.tsx";
import "./styles.css";

export default function GoFishShared({ game }: GameClientProps) {
  const state = (game.state ?? {}) as Partial<FishPublicState>;
  const current = state.seats?.find((seat) => seat.id === state.turnId)?.name;
  const seconds = useSeconds(state.deadline);
  return <main className="gf-shared">
    <header className="gf-tv-top"><span>GO FISH <small>collect books of four</small></span>{state.phase === "ask" && <span className={seconds <= 5 ? "gf-low" : ""}>{seconds}s</span>}</header>
    <h1>{state.phase === "results" ? "Final standings" : state.phase === "reveal" ? moveText(state) : current ? `${current} is asking…` : "…"}</h1>
    {state.phase === "results" ? <Standings state={state} /> : <>
      <div className="gf-table gf-tv-table">{state.seats?.map((seat) => <div key={seat.id} className={`gf-seat${seat.id === state.turnId ? " gf-current" : ""}`}>
        <b>{seat.name}{seat.bot ? " 🤖" : ""}{seat.gone ? " 💤" : ""}</b><span className="gf-count">🂠 {seat.cards}</span><Books ranks={seat.books} />
      </div>)}</div>
      <Pond state={state} />
    </>}
  </main>;
}
