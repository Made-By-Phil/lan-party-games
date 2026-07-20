import type { GameContext, GameServer } from "lan-party/sdk";
import { CATEGORIES, normalise, type Category } from "./categories.ts";

const RESULTS_MS = 6_000;

export default function createGame(ctx: GameContext): GameServer {
  const category = CATEGORIES[ctx.settings.category as Category];
  const legalWords = new Set(category.words.map(normalise));
  const turnMs = (ctx.settings.turnSeconds as number) * 1_000;
  const eliminated = new Set<string>();
  const disconnected = new Set<string>();
  const chain = [{ word: category.seed, playerId: null as string | null }];
  let turn = 0;
  let phase: "play" | "results" = "play";
  let deadline = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let ended = false;
  const clearTimer = () => { if (timer) clearTimeout(timer); timer = null; };
  const current = () => ctx.players[turn % ctx.players.length]!;
  const alive = () => ctx.players.filter((player) => !eliminated.has(player.id));
  const lastLetter = () => chain[chain.length - 1]!.word.replace(/ /g, "").slice(-1);
  const armTurn = () => {
    clearTimer(); deadline = Date.now() + turnMs;
    timer = setTimeout(() => { if (phase === "play") { eliminate(current().id, "ran out of time"); ctx.update(); } }, turnMs);
  };
  const finish = () => {
    phase = "results"; clearTimer(); deadline = Date.now() + RESULTS_MS;
    timer = setTimeout(() => {
      if (ended) return;
      ended = true;
      const standings = ctx.players.map((player) => ({ player, rank: eliminated.has(player.id) ? 0 : 1 }));
      const winner = standings.filter(({ rank }) => rank === 1).map(({ player }) => player.name);
      ctx.end({ pointsByPlayer: Object.fromEntries(standings.map(({ player, rank }) => [player.id, rank ? 100 : 0])), summary: `${winner.join(" & ")} win${winner.length === 1 ? "s" : ""} the ${category.title.toLowerCase()} chain!` });
    }, RESULTS_MS);
  };
  const advance = () => {
    if (alive().length <= 1) { finish(); return; }
    for (let steps = 0; steps < ctx.players.length; steps += 1) {
      turn = (turn + 1) % ctx.players.length;
      const id = current().id;
      if (!eliminated.has(id) && !disconnected.has(id)) { armTurn(); return; }
      if (!eliminated.has(id)) eliminated.add(id);
    }
    finish();
  };
  const eliminate = (playerId: string, reason: string) => { eliminated.add(playerId); chain.push({ word: `— ${ctx.players.find((player) => player.id === playerId)?.name ?? "Player"} ${reason} —`, playerId: null }); advance(); };
  armTurn();
  return {
    dispose() { ended = true; clearTimer(); },
    onAction(playerId, action) {
      if (phase !== "play" || playerId !== current().id || disconnected.has(playerId) || !action || typeof action !== "object") return;
      const candidate = action as { type?: unknown; word?: unknown };
      if (candidate.type !== "word" || typeof candidate.word !== "string") return;
      const word = normalise(candidate.word);
      const used = new Set(chain.map((entry) => entry.word));
      if (!word || !legalWords.has(word) || used.has(word) || word[0] !== lastLetter()) { eliminate(playerId, "missed the chain"); return; }
      chain.push({ word, playerId }); advance();
    },
    onPlayerDisconnect(playerId) { disconnected.add(playerId); if (phase === "play" && current().id === playerId) { eliminate(playerId, "left the game"); ctx.update(); } },
    onPlayerReconnect(playerId) { disconnected.delete(playerId); },
    getPublicState() { return { phase, category: category.title, chain, turnId: phase === "play" ? current().id : null, neededLetter: phase === "play" ? lastLetter() : null, eliminated: [...eliminated], deadline, winnerIds: phase === "results" ? alive().map((player) => player.id) : [] }; },
  };
}
