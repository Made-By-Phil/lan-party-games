import { useState } from "react";
import type { GameClientProps } from "lan-party/sdk";
import "./styles.css";
type State = { phase?: "play" | "results"; category?: string; chain?: { word: string; playerId: string | null }[]; turnId?: string | null; neededLetter?: string | null; eliminated?: string[]; winnerIds?: string[] };

export default function LetterChainClient({ game }: GameClientProps) {
  const state = (game.state ?? {}) as State;
  const [word, setWord] = useState("");
  const mine = state.turnId === game.self?.id;
  const playerName = game.players.find((player) => player.id === state.turnId)?.name;
  const submit = () => { if (!word.trim()) return; game.send({ type: "word", word }); setWord(""); };
  return <main className="lc-client"><header><b>LETTER CHAIN</b><span>{state.category}</span></header><section className="card lc-turn"><p>{state.phase === "results" ? "Chain complete!" : mine ? "Your turn" : `${playerName ?? "Someone"}’s turn`}</p><h1>{state.neededLetter ?? "—"}</h1><small>Next word starts with this letter</small></section>{mine && state.phase === "play" && <form className="lc-entry" onSubmit={(event) => { event.preventDefault(); submit(); }}><input autoFocus value={word} onChange={(event) => setWord(event.target.value)} placeholder={`A ${state.category?.toLowerCase() ?? "word"} starting with ${state.neededLetter}`} /><button className="primary" type="submit">PLAY</button></form>}<section className="lc-chain">{(state.chain ?? []).slice().reverse().map((entry, index) => <div key={`${entry.word}-${index}`} className={entry.playerId ? "" : "lc-out"}><b>{entry.word}</b>{entry.playerId && <small>{game.players.find((player) => player.id === entry.playerId)?.name}</small>}</div>)}</section><p className="muted center">Out: {(state.eliminated ?? []).map((id) => game.players.find((player) => player.id === id)?.name).filter(Boolean).join(", ") || "Nobody"}</p></main>;
}
