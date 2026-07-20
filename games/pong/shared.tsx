import type { GameClientProps } from "lan-party/sdk";
import { PongArena, type PongState } from "./arena.tsx";
import "./styles.css";
export default function PongShared({ game }: GameClientProps) { return <main className="pg-shared"><PongArena state={(game.state ?? {}) as PongState} names={game.players.map((p) => p.name)} /></main>; }
