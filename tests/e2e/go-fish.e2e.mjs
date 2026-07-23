// Scripted end-to-end round of Go Fish against the real lan-party server.
// Run:  node tests/e2e/go-fish.e2e.mjs   (expects ../lan-party checked out
// beside this repo; Node ≥ 22.6 strips the engine's types natively).
//
// Asserts the things unit tests can't: phase progression over the wire, a
// mid-turn disconnect not stalling the round, and game.over carrying sane
// pointsByPlayer. LAN_PARTY_PACE shrinks the spectacle pauses (reveal/results)
// so a full 13-book round takes seconds, not minutes — turn clocks don't
// matter because the script acts the moment it sees its turn.

import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

process.env.LAN_PARTY_PACE = "0.02";
const { startServer } = await import("../../../lan-party/src/server/index.ts");

const GAME = "lan-party/go-fish";
const GAMES_DIR = fileURLToPath(new URL("../../games", import.meta.url));
const fail = (msg) => { console.error("FAIL:", msg); process.exit(1); };
const s = await startServer({ port: 0, gamesDir: GAMES_DIR, allowShared: true, fresh: true, cwd: mkdtempSync(join(tmpdir(), "gofish-")), quiet: true });

let lastActivity = Date.now();
setInterval(() => { if (Date.now() - lastActivity > 20_000) fail("no progress for 20s — game stalled"); }, 2_000).unref();

let over = null;
let askCount = 0;
let revealSeen = false;
let disconnectedP2 = false;
const sockets = [];
const known = {}; // playerId -> ranks they asked for (public info)

const makeClient = (token, name) =>
  new Promise((resolve) => {
    const ws = new WebSocket(`ws://127.0.0.1:${s.port}/ws`);
    sockets.push(ws);
    const client = { token, ws, lastAsked: 0 };
    ws.addEventListener("open", () => { ws.send(JSON.stringify({ type: "join", token, name, role: "player" })); });
    ws.addEventListener("message", (event) => {
      lastActivity = Date.now();
      const msg = JSON.parse(event.data);
      if (msg.type === "joined") resolve(client);
      if (msg.type === "error") console.error("server error:", msg);
      if (msg.type === "game.over") { over = msg.results; }
      if (msg.type !== "game.state") return;
      const pub = msg.state ?? {};
      const move = pub.lastMove;
      if (move) { revealSeen = true; (known[move.askerId] ??= new Set()).add(move.rank); known[move.targetId]?.delete(move.rank); }
      if ((pub.totalBooks ?? 0) > 13) fail("more than 13 books");
      if (pub.seats?.some((seat) => seat.cards < 0)) fail("negative hand count");
      // Disconnect p2 once mid-game, on p2's own turn: the server must keep
      // playing for them for the rest of the round.
      if (token === "p2" && !disconnectedP2 && pub.phase === "ask" && pub.turnId === "p2" && (pub.totalBooks ?? 0) >= 2) {
        disconnectedP2 = true;
        console.log(`p2 disconnects mid-turn at ${pub.totalBooks} books, ask #${askCount}`);
        ws.close();
        return;
      }
      // Act on our turn, once per deadline.
      if (pub.phase !== "ask" || pub.turnId !== token || pub.deadline === client.lastAsked) return;
      const hand = msg.you?.hand ?? [];
      if (!hand.length) return;
      const target = pub.seats?.find((seat) => seat.id !== token && seat.cards > 0);
      if (!target) return;
      client.lastAsked = pub.deadline;
      const counts = new Map();
      for (const card of hand) counts.set(card.rank, (counts.get(card.rank) ?? 0) + 1);
      const informed = [...counts.keys()].find((rank) => known[target.id]?.has(rank));
      const best = Math.max(...counts.values());
      const rank = informed ?? [...counts.entries()].find(([, count]) => count === best)[0];
      askCount++;
      ws.send(JSON.stringify({ type: "game.action", action: { type: "ask", target: target.id, rank } }));
    });
  });

const p1 = await makeClient("p1", "Ana");
await makeClient("p2", "Ben");
p1.ws.send(JSON.stringify({ type: "lobby.admin", admin: { op: "setSetting", gameId: GAME, key: "bots", value: 0 } }));
p1.ws.send(JSON.stringify({ type: "lobby.admin", admin: { op: "setSetting", gameId: GAME, key: "turnSeconds", value: 8 } }));
p1.ws.send(JSON.stringify({ type: "lobby.admin", admin: { op: "startGame", gameId: GAME } }));

while (!over) await new Promise((resolve) => setTimeout(resolve, 100));

console.log("game.over:", JSON.stringify(over));
if (!revealSeen) fail("never saw a reveal phase");
if (!disconnectedP2) fail("disconnect scenario never triggered");
const points = over.pointsByPlayer ?? {};
const values = Object.values(points);
if (!("p1" in points) || !("p2" in points)) fail("pointsByPlayer missing a human");
if (Object.keys(points).length !== 2) fail("unexpected ids in pointsByPlayer");
if (Math.max(...values) !== 100) fail("winner did not land on 100");
if (values.some((value) => value < 0 || value > 100)) fail("points outside 0-100");
if (!over.summary?.includes("book")) fail("summary missing");
console.log(`PASS — ${askCount} scripted asks, disconnect survived, points ${JSON.stringify(points)}`);

// Close client sockets BEFORE the server, or s.close() waits on them forever;
// the timeout is a belt-and-braces exit so a hang can never block a pipeline.
for (const ws of sockets) { try { ws.close(); } catch {} }
await Promise.race([s.close(), new Promise((resolve) => setTimeout(resolve, 3_000))]);
process.exit(0);
