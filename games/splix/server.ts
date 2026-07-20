import type { GameContext, GameServer } from "lan-party/sdk";
import { DIRS, RESULTS_MS, createSim, setDirection, stepSim, territoryFor, type Dir } from "./sim.ts";

interface Standing { id: string; place: number; points: number; territory: number; knockouts: number; }

export default function createGame(ctx: GameContext): GameServer {
  const roundMs = (ctx.settings.roundSeconds as number) * 1000;
  const sim = createSim(ctx.players);
  let phase: "play" | "results" = "play";
  let timeLeftMs = roundMs;
  let resultsLeftMs = RESULTS_MS;
  let standings: Standing[] | null = null;
  let ended = false;

  const decide = () => {
    phase = "results";
    const ranked = sim.riders.map((rider) => ({ rider, territory: territoryFor(sim, rider.seat) }))
      .sort((a, b) => b.territory - a.territory || b.rider.knockouts - a.rider.knockouts);
    standings = ranked.map((entry, i) => ({
      id: entry.rider.id, place: i + 1, territory: entry.territory, knockouts: entry.rider.knockouts,
      points: Math.max(10, Math.round(80 * entry.territory / (sim.land.length || 1)) + entry.rider.knockouts * 5),
    }));
  };

  return {
    onAction(playerId, action) {
      if (phase !== "play" || !action || typeof action !== "object") return;
      const candidate = action as { type?: unknown; dir?: unknown };
      if (candidate.type === "move" && typeof candidate.dir === "string" && (DIRS as readonly string[]).includes(candidate.dir)) {
        setDirection(sim, playerId, candidate.dir as Dir);
      }
    },
    tick(dtMs) {
      if (ended) return;
      if (phase === "play") {
        stepSim(sim, dtMs);
        timeLeftMs -= dtMs;
        if (timeLeftMs <= 0) decide();
        return;
      }
      resultsLeftMs -= dtMs;
      if (resultsLeftMs > 0) return;
      ended = true;
      ctx.end({ pointsByPlayer: Object.fromEntries((standings ?? []).map((s) => [s.id, s.points])), summary: "The grid has been claimed." });
    },
    onPlayerDisconnect(playerId) { setDirection(sim, playerId, "up"); },
    getPublicState() {
      return { phase, timeLeftMs: Math.max(0, Math.round(timeLeftMs)), w: 48, h: 30, land: sim.land, trails: sim.trails,
        riders: sim.riders.map(({ id, x, y, dir, alive, respawnMs, knockouts, seat }) => ({ id, x, y, dir, alive, respawnMs: Math.max(0, respawnMs), knockouts, seat })), standings };
    },
  };
}
