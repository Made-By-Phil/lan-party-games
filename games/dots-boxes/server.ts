import type { GameContext, GameServer } from "lan-party/sdk";
import { boxCount, completedBoxes, layoutFor, totalLines, type BoardSize } from "./board.ts";

const RESULTS_MS = 6_000;

export default function createGame(ctx: GameContext): GameServer {
  const layout = layoutFor(ctx.players.length, ctx.settings.boardSize as BoardSize);
  const turnMs = (ctx.settings.turnSeconds as number) * 1000;
  const lines = new Array<number>(totalLines(layout)).fill(-1);
  const boxes = new Array<number>(boxCount(layout)).fill(-1);
  const scores = new Array<number>(ctx.players.length).fill(0);
  let turn = 0;
  let deadline = 0;
  let phase: "play" | "results" = "play";
  let timer: ReturnType<typeof setTimeout> | null = null;
  let ended = false;

  const clearTimer = () => { if (timer) clearTimeout(timer); timer = null; };
  const armTurn = () => {
    clearTimer(); deadline = Date.now() + turnMs;
    timer = setTimeout(() => { if (phase === "play" && !ended) { const line = lines.findIndex((owner) => owner === -1); if (line >= 0) { claim(line); ctx.update(); } } }, turnMs);
  };
  const advance = () => { turn = (turn + 1) % ctx.players.length; armTurn(); };
  const finish = () => {
    phase = "results"; clearTimer(); deadline = Date.now() + RESULTS_MS;
    timer = setTimeout(() => {
      if (ended) return;
      ended = true;
      const maxScore = Math.max(...scores);
      const winners = ctx.players.filter((_, index) => scores[index] === maxScore).map((player) => player.name);
      ctx.end({ pointsByPlayer: Object.fromEntries(ctx.players.map((player, index) => [player.id, Math.round((scores[index]! / boxes.length) * 100)])), summary: `${winners.join(" & ")} win${winners.length === 1 ? "s" : ""} with ${maxScore} box${maxScore === 1 ? "" : "es"}` });
    }, RESULTS_MS);
  };
  const claim = (line: number) => {
    if (line < 0 || line >= lines.length || lines[line] !== -1 || phase !== "play") return;
    lines[line] = turn;
    const scored = completedBoxes(layout, lines, line).filter((box) => boxes[box] === -1);
    for (const box of scored) boxes[box] = turn;
    scores[turn] = (scores[turn] ?? 0) + scored.length;
    if (boxes.every((owner) => owner !== -1)) finish();
    else if (scored.length === 0) advance();
    else armTurn();
  };

  armTurn();
  return {
    dispose() { ended = true; clearTimer(); },
    onAction(playerId, action) {
      if (ended || phase !== "play" || !action || typeof action !== "object") return;
      const candidate = action as { type?: unknown; line?: unknown };
      if (candidate.type !== "line" || !Number.isInteger(candidate.line) || ctx.players[turn]?.id !== playerId) return;
      claim(candidate.line as number);
    },
    onPlayerDisconnect(playerId) {
      if (ctx.players[turn]?.id === playerId && phase === "play") { const line = lines.findIndex((owner) => owner === -1); if (line >= 0) claim(line); }
    },
    getPublicState() {
      return { phase, columns: layout.columns, rows: layout.rows, lines, boxes, scores, turnId: ctx.players[turn]?.id ?? null, deadline,
        boardNote: `${layout.columns} × ${layout.rows} board for ${ctx.players.length} players` };
    },
  };
}
