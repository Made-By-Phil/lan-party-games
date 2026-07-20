import type { GameContext, GameServer } from "lan-party/sdk";
import { PROMPTS, normaliseGuess } from "./words.ts";

const RESULTS_MS = 6_000;
interface Stroke { x1: number; y1: number; x2: number; y2: number; }

export default function createGame(ctx: GameContext): GameServer {
  const turns = ctx.players.length * (ctx.settings.rounds as number);
  const drawMs = (ctx.settings.drawSeconds as number) * 1000;
  const scores = new Array<number>(ctx.players.length).fill(0);
  const gone = new Set<string>();
  let turn = 0;
  let drawer = 0;
  let prompt = "";
  let strokes: Stroke[] = [];
  let correctId: string | null = null;
  let phase: "draw" | "reveal" | "results" = "draw";
  let deadline = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let ended = false;
  const clearTimer = () => { if (timer) clearTimeout(timer); timer = null; };
  const choosePrompt = () => PROMPTS[turn % PROMPTS.length]!;
  const arm = (ms: number, callback: () => void) => { clearTimer(); deadline = Date.now() + ms; timer = setTimeout(() => { if (!ended) { callback(); ctx.update(); } }, ms); };
  const startTurn = () => {
    phase = "draw"; correctId = null; strokes = []; drawer = turn % ctx.players.length; prompt = choosePrompt();
    if (gone.has(ctx.players[drawer]!.id)) { reveal(null); return; }
    arm(drawMs, () => reveal(null));
  };
  const finish = () => {
    phase = "results"; clearTimer(); deadline = Date.now() + RESULTS_MS;
    timer = setTimeout(() => { if (ended) return; ended = true; const high = Math.max(...scores, 1); const names = ctx.players.filter((_, i) => scores[i] === Math.max(...scores)).map((p) => p.name); ctx.end({ pointsByPlayer: Object.fromEntries(ctx.players.map((p, i) => [p.id, Math.round(100 * scores[i]! / high)])), summary: `${names.join(" & ")} top${names.length === 1 ? "s" : ""} the sketchbook` }); }, RESULTS_MS);
  };
  const reveal = (winnerId: string | null) => {
    if (phase !== "draw") return;
    phase = "reveal"; clearTimer(); deadline = Date.now() + 3_500;
    if (winnerId) { const guesser = ctx.players.findIndex((p) => p.id === winnerId); scores[guesser] = (scores[guesser] ?? 0) + 10; scores[drawer] = (scores[drawer] ?? 0) + 5; }
    timer = setTimeout(() => { if (ended) return; turn += 1; if (turn >= turns) finish(); else startTurn(); ctx.update(); }, 3_500);
  };
  startTurn();
  return {
    dispose() { ended = true; clearTimer(); },
    onAction(playerId, action) {
      if (ended || !action || typeof action !== "object" || phase !== "draw") return;
      const a = action as { type?: unknown; x1?: unknown; y1?: unknown; x2?: unknown; y2?: unknown; guess?: unknown };
      if (a.type === "stroke" && playerId === ctx.players[drawer]?.id) {
        const coords = [a.x1, a.y1, a.x2, a.y2];
        if (coords.every((n) => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1000) && strokes.length < 900) strokes.push({ x1: a.x1 as number, y1: a.y1 as number, x2: a.x2 as number, y2: a.y2 as number });
      }
      if (a.type === "guess" && playerId !== ctx.players[drawer]?.id && typeof a.guess === "string" && a.guess.length <= 80 && normaliseGuess(a.guess) === normaliseGuess(prompt)) reveal(playerId);
    },
    onPlayerDisconnect(playerId) { gone.add(playerId); if (phase === "draw" && playerId === ctx.players[drawer]?.id) reveal(null); },
    onPlayerReconnect(playerId) { gone.delete(playerId); },
    getPublicState() { return { phase, turn: turn + 1, turns, drawerId: ctx.players[drawer]?.id ?? null, strokes, scores, correctId, deadline, prompt: phase === "draw" ? undefined : prompt }; },
    getPlayerState(playerId) { return playerId === ctx.players[drawer]?.id && phase === "draw" ? { prompt } : {}; },
  };
}
