import type { GameContext, GameServer } from "lan-party/sdk";

const RESULTS_MS = 6_000;
const PADDLE_H = 0.23;
const PADDLE_SPEED = 0.82;
const BALL_SPEED = 0.58;

type Direction = "up" | "down" | null;

export default function createGame(ctx: GameContext): GameServer {
  const winningScore = ctx.settings.winningScore as number;
  const paddles = [0.5, 0.5];
  const intents: Direction[] = [null, null];
  const connected = [true, true];
  const scores = [0, 0];
  let ball = { x: 0.5, y: 0.5, vx: BALL_SPEED, vy: 0.21 };
  let phase: "play" | "results" = "play";
  let deadline = 0;
  let resultTimer: ReturnType<typeof setTimeout> | null = null;
  let ended = false;

  const resetBall = (toward: number) => {
    ball = { x: 0.5, y: 0.5, vx: BALL_SPEED * toward, vy: (Math.random() * 0.42) - 0.21 };
  };
  const finish = () => {
    if (phase === "results") return;
    phase = "results";
    deadline = Date.now() + RESULTS_MS;
    resultTimer = setTimeout(() => {
      if (ended) return;
      ended = true;
      const best = Math.max(...scores);
      const winners = ctx.players.filter((_, index) => scores[index] === best).map((player) => player.name);
      ctx.end({ pointsByPlayer: Object.fromEntries(ctx.players.map((p, i) => [p.id, scores[i] === best ? 100 : Math.round(100 * scores[i]! / winningScore)])), summary: `${winners.join(" & ")} win${winners.length === 1 ? "s" : ""} ${scores[0]}–${scores[1]}` });
    }, RESULTS_MS);
  };
  const score = (winner: number) => {
    scores[winner] = (scores[winner] ?? 0) + 1;
    if (scores[winner] >= winningScore) finish();
    else resetBall(winner === 0 ? -1 : 1);
  };

  return {
    dispose() { ended = true; if (resultTimer) clearTimeout(resultTimer); },
    onAction(playerId, action) {
      if (phase !== "play" || !action || typeof action !== "object") return;
      const a = action as { type?: unknown; dir?: unknown };
      const index = ctx.players.findIndex((player) => player.id === playerId);
      if (index < 0 || a.type !== "move" || (a.dir !== "up" && a.dir !== "down" && a.dir !== null)) return;
      intents[index] = a.dir;
    },
    onPlayerDisconnect(playerId) { const index = ctx.players.findIndex((p) => p.id === playerId); if (index >= 0) { connected[index] = false; intents[index] = null; } },
    onPlayerReconnect(playerId) { const index = ctx.players.findIndex((p) => p.id === playerId); if (index >= 0) connected[index] = true; },
    tick(dtMs) {
      if (ended || phase !== "play") return;
      const dt = Math.min(dtMs, 100) / 1000;
      paddles.forEach((position, index) => { const delta = intents[index] === "up" ? -1 : intents[index] === "down" ? 1 : 0; paddles[index] = Math.max(PADDLE_H / 2, Math.min(1 - PADDLE_H / 2, position + delta * PADDLE_SPEED * dt)); });
      ball.x += ball.vx * dt; ball.y += ball.vy * dt;
      if (ball.y < 0 || ball.y > 1) { ball.y = Math.max(0, Math.min(1, ball.y)); ball.vy *= -1; }
      const hitPaddle = (index: number) => Math.abs(ball.y - paddles[index]!) <= PADDLE_H / 2;
      if (ball.vx < 0 && ball.x <= 0.055 && ball.x > 0.025 && hitPaddle(0)) { ball.x = 0.055; ball.vx = Math.abs(ball.vx) * 1.045; ball.vy += (ball.y - paddles[0]!) * 0.75; }
      if (ball.vx > 0 && ball.x >= 0.945 && ball.x < 0.975 && hitPaddle(1)) { ball.x = 0.945; ball.vx = -Math.abs(ball.vx) * 1.045; ball.vy += (ball.y - paddles[1]!) * 0.75; }
      if (ball.x < 0) score(1); else if (ball.x > 1) score(0);
    },
    getPublicState() { return { phase, paddles, ball, scores, connected, winningScore, deadline }; },
  };
}
