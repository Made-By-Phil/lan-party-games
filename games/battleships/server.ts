import type { GameContext, GameServer } from "lan-party/sdk";
import { fleetFor, randomFleet } from "./fleet.ts";

const RESULTS_MS = 6_000;
type Phase = "setup" | "play" | "results";

export default function createGame(ctx: GameContext): GameServer {
  const size = Number(ctx.settings.boardSize);
  const fleet = fleetFor(size); const turnMs = (ctx.settings.turnSeconds as number) * 1000;
  const boards = ctx.players.map(() => new Array<number>(size * size).fill(-1));
  const shots = ctx.players.map(() => new Array<number>(size * size).fill(-1));
  const placed = ctx.players.map(() => false); const offline = new Set<string>();
  let phase: Phase = "setup"; let turn = 0; let deadline = Date.now() + turnMs; let ended = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const clearTimer = () => { if (timer) clearTimeout(timer); timer = null; };
  const arm = (ms: number, callback: () => void) => { clearTimer(); deadline = Date.now() + ms; timer = setTimeout(callback, ms); };
  const playerIndex = (id: string) => ctx.players.findIndex((player) => player.id === id);
  const shipLeft = (owner: number) => fleet.map((_, ship) => {
    const shipCells = boards[owner]!.map((value, cell) => value === ship ? cell : -1).filter((cell) => cell >= 0);
    return shipCells.some((cell) => shots[1 - owner]![cell] !== 1);
  });
  const end = (winner: number | null) => {
    phase = "results"; arm(RESULTS_MS, () => { if (ended) return; ended = true; ctx.end({ pointsByPlayer: Object.fromEntries(ctx.players.map((player, index) => [player.id, winner === null ? 50 : index === winner ? 100 : 0])), summary: winner === null ? "The fleets are even." : `${ctx.players[winner]!.name} sank every ship!` }); });
  };
  const startPlay = () => { phase = "play"; turn = 0; armTurn(); };
  const finishSetup = () => { if (!placed.every(Boolean)) return; startPlay(); };
  const autoPlace = (index: number) => { if (placed[index]) return; boards[index] = randomFleet(size); placed[index] = true; };
  const armSetup = () => arm(turnMs, () => { if (phase !== "setup" || ended) return; placed.forEach((done, index) => { if (!done) autoPlace(index); }); finishSetup(); ctx.update(); });
  const autoShot = () => {
    const target = 1 - turn; const options = shots[turn]!.map((value, cell) => value === -1 ? cell : -1).filter((cell) => cell >= 0);
    if (options.length) fire(options[Math.floor(Math.random() * options.length)]!);
  };
  const armTurn = () => arm(offline.has(ctx.players[turn]?.id ?? "") ? 250 : turnMs, () => { if (phase !== "play" || ended) return; autoShot(); ctx.update(); });
  const fire = (cell: number) => {
    if (phase !== "play" || shots[turn]![cell] !== -1) return;
    const target = 1 - turn; shots[turn]![cell] = boards[target]![cell]! >= 0 ? 1 : 0;
    if (boards[target]!.every((ship, index) => ship < 0 || shots[turn]![index] === 1)) { end(turn); return; }
    turn = target; armTurn();
  };
  armSetup();
  return {
    dispose() { ended = true; clearTimer(); },
    onAction(playerId, action) {
      if (ended || !action || typeof action !== "object") return;
      const a = action as { type?: unknown; start?: unknown; horizontal?: unknown; cell?: unknown };
      const index = playerIndex(playerId); if (index < 0) return;
      if (phase === "setup" && a.type === "randomize") { autoPlace(index); finishSetup(); return; }
      if (phase === "play" && a.type === "fire" && index === turn && Number.isInteger(a.cell) && (a.cell as number) >= 0 && (a.cell as number) < size * size) fire(a.cell as number);
    },
    onPlayerDisconnect(playerId) { offline.add(playerId); const index = playerIndex(playerId); if (phase === "setup" && index >= 0) { autoPlace(index); finishSetup(); } if (phase === "play" && index === turn) autoShot(); },
    onPlayerReconnect(playerId) { offline.delete(playerId); },
    getPublicState() { return { phase, size, turnId: phase === "play" ? ctx.players[turn]?.id ?? null : null, deadline, shots, placed, shipsRemaining: [shipLeft(0).filter(Boolean).length, shipLeft(1).filter(Boolean).length] }; },
    getPlayerState(playerId) { const index = playerIndex(playerId); return index < 0 ? undefined : { board: boards[index], yourShots: shots[index] }; },
  };
}
