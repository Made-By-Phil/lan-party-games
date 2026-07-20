import type { GameClientProps } from "lan-party/sdk";
import "./styles.css";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
type State = { phase?: "play" | "results"; topic?: string; mask?: string; guessed?: string[]; mistakes?: number; maxMistakes?: number; turnId?: string | null; deadline?: number; answer?: string | null };

export default function HangmanClient({ game }: GameClientProps) {
  const state = (game.state ?? {}) as State;
  const me = state.turnId === game.self?.id;
  const name = game.players.find((player) => player.id === state.turnId)?.name;
  return <main className="hm-client"><header><b>HANGMAN</b><span>{state.topic}</span></header><section className="card hm-board"><div className="hm-drawing" aria-label={`${state.mistakes ?? 0} mistakes`}><span className="hm-pole">┌─┐<br />│ {state.mistakes! > 0 ? "◉" : ""}<br />│{state.mistakes! > 1 ? "/" : ""}{state.mistakes! > 2 ? "│" : ""}{state.mistakes! > 3 ? "\\" : ""}<br />│{state.mistakes! > 4 ? "/" : ""} {state.mistakes! > 5 ? "\\" : ""}<br />┴</span></div><p className="hm-word">{state.answer ?? state.mask}</p><p>{state.phase === "results" ? (state.answer ? "Round complete" : "") : me ? "Your turn — choose a letter!" : `${name ?? "Someone"} is guessing`}</p><small>{state.mistakes ?? 0} / {state.maxMistakes ?? 0} mistakes</small></section><section className="hm-keys">{LETTERS.map((letter) => <button key={letter} disabled={!me || state.guessed?.includes(letter) || state.phase !== "play"} onClick={() => game.send({ type: "guess", letter })}>{letter}</button>)}</section></main>;
}
