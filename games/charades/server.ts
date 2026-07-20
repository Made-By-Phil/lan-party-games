import type { GameContext, GameServer } from "lan-party/sdk";
import { WORDS } from "./words.ts";

const RESULTS_MS = 6_000;
export default function createGame(ctx: GameContext): GameServer {
  const totalRounds = ctx.settings.rounds as number;
  const turnMs = (ctx.settings.turnSeconds as number) * 1000;
  const scores: Record<string, number> = Object.fromEntries(ctx.players.map((player) => [player.id, 0]));
  const connected = new Set(ctx.players.map((player) => player.id));
  let round = 0; let actorIndex = 0; let phase: "act" | "results" = "act";
  let prompt: readonly [string, string] = WORDS[0]!; let deadline = 0; let timer: ReturnType<typeof setTimeout> | null = null; let ended = false;
  const clear = () => { if (timer) clearTimeout(timer); timer = null; };
  const start = () => {
    clear(); round += 1; actorIndex = (round - 1) % ctx.players.length; prompt = WORDS[Math.floor(Math.random() * WORDS.length)]!;
    deadline = Date.now() + turnMs; timer = setTimeout(advance, turnMs); ctx.update();
  };
  const finish = () => { phase = "results"; clear(); deadline = Date.now() + RESULTS_MS; timer = setTimeout(() => {
    ended = true; const best = Math.max(1, ...Object.values(scores)); const winners = ctx.players.filter((player) => scores[player.id] === best).map((player) => player.name);
    ctx.end({ pointsByPlayer: Object.fromEntries(ctx.players.map((player) => [player.id, Math.round((scores[player.id] ?? 0) * 100 / best)])), summary: `${winners.join(" & ")} win${winners.length === 1 ? "s" : ""} Charades` });
  }, RESULTS_MS); };
  const advance = () => { if (ended) return; clear(); if (round >= totalRounds) { finish(); ctx.update(); } else start(); };
  start();
  return {
    dispose() { ended = true; clear(); },
    onAction(playerId, action) {
      if (ended || phase !== "act" || !action || typeof action !== "object") return;
      const candidate = action as { type?: unknown };
      const actor = ctx.players[actorIndex]!;
      if (candidate.type === "correct" && playerId !== actor.id && connected.has(playerId)) { scores[actor.id] = (scores[actor.id] ?? 0) + 1; scores[playerId] = (scores[playerId] ?? 0) + 1; advance(); }
      if (candidate.type === "skip" && playerId === actor.id) advance();
    },
    onPlayerDisconnect(playerId) { connected.delete(playerId); if (ctx.players[actorIndex]?.id === playerId && phase === "act") advance(); },
    onPlayerReconnect(playerId) { connected.add(playerId); },
    getPublicState() { const actor = ctx.players[actorIndex]!; return { phase, round, totalRounds, actorId: actor.id, actorName: actor.name, category: prompt[0], deadline, scores }; },
    getPlayerState(playerId) { return { prompt: playerId === ctx.players[actorIndex]?.id && phase === "act" ? prompt[1] : null }; },
  };
}
