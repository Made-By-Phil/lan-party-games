// Scripted end-to-end round of Blackjack against the real lan-party server.
// Run:  node tests/e2e/blackjack.e2e.mjs   (expects ../lan-party checked out
// beside this repo; Node ≥ 22.6 strips the engine's types natively).
//
// Asserts phase progression across all four hands, a mid-turn disconnect not
// stalling the table, bots staying out of the party ledger, and sane points.
// LAN_PARTY_PACE shrinks dealer pacing and payout/results screens; the bet
// and turn clocks don't matter because the script acts on sight.

import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

process.env.LAN_PARTY_PACE = "0.02";
const { startServer } = await import("../../../lan-party/src/server/index.ts");

const GAME = "lan-party/blackjack";
const GAMES_DIR = fileURLToPath(new URL("../../games", import.meta.url));
const fail = (msg) => { console.error("FAIL:", msg); process.exit(1); };
const s = await startServer({ port: 0, gamesDir: GAMES_DIR, allowShared: true, fresh: true, cwd: mkdtempSync(join(tmpdir(), "bj-")), quiet: true });

let lastActivity = Date.now();
setInterval(() => { if (Date.now() - lastActivity > 20_000) fail("no progress for 20s — game stalled"); }, 2_000).unref();

let over = null;
const phasesSeen = new Set();
let disconnectedP2 = false;
let handsSeen = 0;
const sockets = [];

const makeClient = (token, name) =>
  new Promise((resolve) => {
    const ws = new WebSocket(`ws://127.0.0.1:${s.port}/ws`);
    sockets.push(ws);
    const client = { token, ws, betHand: 0, actedKey: "" };
    ws.addEventListener("open", () => { ws.send(JSON.stringify({ type: "join", token, name, role: "player" })); });
    ws.addEventListener("message", (event) => {
      lastActivity = Date.now();
      const msg = JSON.parse(event.data);
      if (msg.type === "joined") resolve(client);
      if (msg.type === "game.over") { over = msg.results; }
      if (msg.type !== "game.state") return;
      const pub = msg.state ?? {};
      phasesSeen.add(pub.phase);
      handsSeen = Math.max(handsSeen, pub.hand ?? 0);
      const me = pub.players?.find((player) => player.id === token);
      if (!me) return;
      // p2 walks away mid-hand 2: the table must keep moving (auto min-bet,
      // auto-stand) for the rest of the round.
      if (token === "p2" && !disconnectedP2 && pub.hand === 2 && pub.phase === "turns" && pub.turn === "p2") {
        disconnectedP2 = true;
        console.log("p2 disconnects on their turn in hand 2");
        ws.close();
        return;
      }
      if (pub.phase === "betting" && me.status === "betting" && client.betHand !== pub.hand) {
        client.betHand = pub.hand;
        ws.send(JSON.stringify({ type: "game.action", action: { type: "bet", amount: 10 } }));
      }
      if (pub.phase === "turns" && pub.turn === token && me.status === "playing") {
        // One action per decision point: a new card (or a new hand) is a new
        // decision even if two broadcasts land within the same millisecond.
        const key = `${pub.hand}:${me.cards.length}`;
        if (client.actedKey === key) return;
        client.actedKey = key;
        const action = me.total < 17 ? "hit" : "stand";
        ws.send(JSON.stringify({ type: "game.action", action: { type: action } }));
      }
    });
  });

const p1 = await makeClient("p1", "Ana");
await makeClient("p2", "Ben");
p1.ws.send(JSON.stringify({ type: "lobby.admin", admin: { op: "setSetting", gameId: GAME, key: "hands", value: 4 } }));
p1.ws.send(JSON.stringify({ type: "lobby.admin", admin: { op: "setSetting", gameId: GAME, key: "bots", value: 1 } }));
p1.ws.send(JSON.stringify({ type: "lobby.admin", admin: { op: "startGame", gameId: GAME } }));

while (!over) await new Promise((resolve) => setTimeout(resolve, 100));

console.log("game.over:", JSON.stringify(over));
for (const phase of ["betting", "turns", "dealer", "payout", "results"]) {
  if (!phasesSeen.has(phase)) fail(`never saw phase ${phase}`);
}
if (handsSeen !== 4) fail(`expected 4 hands, saw ${handsSeen}`);
if (!disconnectedP2) fail("disconnect scenario never triggered");
const points = over.pointsByPlayer ?? {};
if (!("p1" in points) || !("p2" in points)) fail("pointsByPlayer missing a human");
if ("bot:0" in points) fail("bot leaked into the party ledger");
if (Object.values(points).some((value) => value < 0)) fail("negative points");
console.log(`PASS — 4 hands, all phases, disconnect survived, points ${JSON.stringify(points)}`);

// Close client sockets BEFORE the server, or s.close() waits on them forever;
// the timeout is a belt-and-braces exit so a hang can never block a pipeline.
for (const ws of sockets) { try { ws.close(); } catch {} }
await Promise.race([s.close(), new Promise((resolve) => setTimeout(resolve, 3_000))]);
process.exit(0);
