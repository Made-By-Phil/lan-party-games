import type { GameContext, GameServer } from "lan-party/sdk";
import { pickWord, type Topic } from "./words.ts";

const RESULTS_MS = 6_000;
const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

export default function createGame(ctx: GameContext): GameServer {
  const selected = pickWord(ctx.settings.topic as Topic);
  const turnMs = (ctx.settings.turnSeconds as number) * 1_000;
  const maxMistakes = ctx.settings.mistakes as number;
  const answer = selected.answer;
  const letters = new Set(answer.replace(/[^A-Z]/g, "").split(""));
  const guessed = new Set<string>();
  const disconnected = new Set<string>();
  let turn = 0;
  let phase: "play" | "results" = "play";
  let mistakes = 0;
  let deadline = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let ended = false;

  const clearTimer = () => { if (timer) clearTimeout(timer); timer = null; };
  const activePlayer = () => ctx.players[turn % ctx.players.length]!;
  const solved = () => [...letters].every((letter) => guessed.has(letter));
  const mask = () => answer.split("").map((char) => /[A-Z]/.test(char) ? (guessed.has(char) ? char : "_") : char).join(" ");
  const armTurn = () => {
    clearTimer();
    deadline = Date.now() + turnMs;
    timer = setTimeout(() => { if (phase === "play") { nextTurn(); ctx.update(); } }, turnMs);
  };
  const finish = () => {
    phase = "results"; clearTimer(); deadline = Date.now() + RESULTS_MS;
    timer = setTimeout(() => {
      if (ended) return;
      ended = true;
      const points = solved() ? 100 : 0;
      ctx.end({ pointsByPlayer: Object.fromEntries(ctx.players.map((player) => [player.id, points])), summary: solved() ? `Solved ${answer} with ${maxMistakes - mistakes} mistake${maxMistakes - mistakes === 1 ? "" : "s"} left!` : `The answer was ${answer}.` });
    }, RESULTS_MS);
  };
  const nextTurn = () => {
    if (phase !== "play") return;
    for (let steps = 0; steps < ctx.players.length; steps += 1) {
      turn = (turn + 1) % ctx.players.length;
      if (!disconnected.has(activePlayer().id)) { armTurn(); return; }
    }
    finish();
  };
  const guess = (letter: string) => {
    guessed.add(letter);
    if (!letters.has(letter)) mistakes += 1;
    if (solved() || mistakes >= maxMistakes) { finish(); return; }
    nextTurn();
  };
  armTurn();
  return {
    dispose() { ended = true; clearTimer(); },
    onAction(playerId, action) {
      if (phase !== "play" || !action || typeof action !== "object" || playerId !== activePlayer().id || disconnected.has(playerId)) return;
      const candidate = action as { type?: unknown; letter?: unknown };
      if (candidate.type !== "guess" || typeof candidate.letter !== "string") return;
      const letter = candidate.letter.toUpperCase();
      if (!alphabet.includes(letter) || guessed.has(letter)) return;
      guess(letter);
    },
    onPlayerDisconnect(playerId) { disconnected.add(playerId); if (phase === "play" && activePlayer().id === playerId) { nextTurn(); ctx.update(); } },
    onPlayerReconnect(playerId) { disconnected.delete(playerId); },
    getPublicState() { return { phase, topic: selected.topic, mask: mask(), guessed: [...guessed], mistakes, maxMistakes, turnId: phase === "play" ? activePlayer().id : null, deadline, answer: phase === "results" ? answer : null }; },
  };
}
