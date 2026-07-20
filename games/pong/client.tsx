import type { GameClientProps } from "lan-party/sdk";
import { Gamepad, Thumbstick } from "lan-party/sdk/controls";
import { PongArena, type PongState } from "./arena.tsx";
import "./styles.css";

export default function PongClient({ game }: GameClientProps) {
  const state = (game.state ?? {}) as PongState;
  const names = game.players.map((p) => p.name);
  const index = game.players.findIndex((p) => p.id === game.self?.id);
  return <main className="pg-client">
    {!game.sharedVisualPresent && <PongArena state={state} names={names} />}
    {state.phase === "play" ? <><p className="pg-instruction">You are {index === 0 ? "the left" : "the right"} paddle. Move up and down!</p><Gamepad><Thumbstick onChange={(dir) => game.send({ type: "move", dir: dir === "up" || dir === "down" ? dir : null })} /></Gamepad></> : <h1>Final score: {state.scores?.join(" – ")}</h1>}
  </main>;
}
