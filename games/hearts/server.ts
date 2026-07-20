import type { GameContext, GameServer } from "lan-party/sdk";
import { cardPoints, makeDeck, sortCards, type Card } from "./cards.ts";

const PASS_MS = 25_000;
const ROUND_MS = 5_000;
const RESULTS_MS = 6_000;
type Phase = "pass" | "play" | "round" | "results";
interface Seat { id: string; name: string; bot: boolean; hand: Card[]; score: number; roundPoints: number; }
interface Played { seat: number; card: Card; }

export default function createGame(ctx: GameContext): GameServer {
  const targetScore = ctx.settings.targetScore as number;
  const turnMs = (ctx.settings.turnSeconds as number) * 1000;
  const seats: Seat[] = Array.from({ length: 4 }, (_, index) => {
    const player = ctx.players[index];
    return player ? { id: player.id, name: player.name, bot: false, hand: [], score: 0, roundPoints: 0 } : { id: `bot-${index}`, name: `Bot ${index + 1}`, bot: true, hand: [], score: 0, roundPoints: 0 };
  });
  let phase: Phase = "pass";
  let round = 0;
  let passDirection = 1;
  let passes: Record<string, string[]> = {};
  let turn = 0;
  let trick: Played[] = [];
  let heartsBroken = false;
  let deadline = 0;
  let ended = false;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  let turnTimer: ReturnType<typeof setTimeout> | null = null;
  const clearTimers = () => { timers.forEach(clearTimeout); timers.clear(); };
  const clearTurn = () => { if (turnTimer) { clearTimeout(turnTimer); timers.delete(turnTimer); } turnTimer = null; };
  const later = (ms: number, task: () => void): ReturnType<typeof setTimeout> => { const timer = setTimeout(() => { timers.delete(timer); if (turnTimer === timer) turnTimer = null; if (!ended) task(); }, ms); timers.add(timer); return timer; };
  const seatFor = (id: string): Seat | undefined => seats.find((seat) => seat.id === id);
  const indexOf = (id: string): number => seats.findIndex((seat) => seat.id === id);
  const random = <T,>(items: T[]): T | undefined => items[Math.floor(Math.random() * items.length)];
  const legalCards = (seat: Seat): Card[] => {
    if (!trick.length) {
      const twoClubs = seat.hand.find((card) => card.id === "2C");
      if (round === 1 && twoClubs) return [twoClubs];
      const nonHearts = seat.hand.filter((card) => card.suit !== "H");
      return heartsBroken || !nonHearts.length ? seat.hand : nonHearts;
    }
    const lead = trick[0]!.card.suit;
    const follows = seat.hand.filter((card) => card.suit === lead);
    if (follows.length) return follows;
    if (round === 1) { const safe = seat.hand.filter((card) => cardPoints(card) === 0); if (safe.length) return safe; }
    return seat.hand;
  };
  const scoreRound = () => {
    const shooter = seats.find((seat) => seat.roundPoints === 26);
    if (shooter) seats.forEach((seat) => { seat.score += seat === shooter ? 0 : 26; });
    else seats.forEach((seat) => { seat.score += seat.roundPoints; });
  };
  const finish = () => {
    phase = "results"; deadline = Date.now() + RESULTS_MS;
    later(RESULTS_MS, () => {
      ended = true; clearTimers();
      const humans = seats.filter((seat) => !seat.bot);
      const best = Math.min(...humans.map((seat) => seat.score));
      const winners = humans.filter((seat) => seat.score === best).map((seat) => seat.name);
      ctx.end({ pointsByPlayer: Object.fromEntries(humans.map((seat) => [seat.id, Math.max(10, 100 - seat.score)])), summary: `${winners.join(" & ")} win${winners.length === 1 ? "s" : ""} with ${best} points` });
    });
  };
  const armPlay = () => {
    const seat = seats[turn]!;
    clearTurn(); deadline = Date.now() + turnMs;
    if (seat.bot) { turnTimer = later(650, () => { const card = random(legalCards(seat)); if (card) playCard(turn, card.id); ctx.update(); }); return; }
    turnTimer = later(turnMs, () => { const card = random(legalCards(seat)); if (card) playCard(turn, card.id); ctx.update(); });
  };
  const resolveTrick = () => {
    const lead = trick[0]!.card.suit;
    const winner = trick.filter((play) => play.card.suit === lead).reduce((best, play) => play.card.rank > best.card.rank ? play : best);
    const points = trick.reduce((total, play) => total + cardPoints(play.card), 0);
    seats[winner.seat]!.roundPoints += points;
    turn = winner.seat; trick = [];
    if (seats[0]!.hand.length === 0) {
      scoreRound(); phase = "round"; deadline = Date.now() + ROUND_MS;
      later(ROUND_MS, () => { if (seats.some((seat) => seat.score >= targetScore)) finish(); else startRound(); ctx.update(); });
      return;
    }
    armPlay();
  };
  const playCard = (seatIndex: number, cardId: string) => {
    if (phase !== "play" || seatIndex !== turn) return;
    clearTurn();
    const seat = seats[seatIndex]!;
    const card = seat.hand.find((candidate) => candidate.id === cardId);
    if (!card || !legalCards(seat).some((candidate) => candidate.id === cardId)) return;
    seat.hand = seat.hand.filter((candidate) => candidate.id !== cardId);
    if (card.suit === "H") heartsBroken = true;
    trick.push({ seat: seatIndex, card });
    if (trick.length === 4) { later(900, () => { resolveTrick(); ctx.update(); }); return; }
    turn = (turn + 1) % 4; armPlay();
  };
  const resolvePasses = () => {
    if (phase !== "pass") return;
    const outgoing = seats.map((seat) => (passes[seat.id] ?? []).map((id) => seat.hand.find((card) => card.id === id)).filter((card): card is Card => Boolean(card)));
    seats.forEach((seat, index) => { seat.hand = seat.hand.filter((card) => !outgoing[index]!.some((sent) => sent.id === card.id)); });
    seats.forEach((seat, index) => { seat.hand.push(...outgoing[(index - passDirection + 4) % 4]!); seat.hand = sortCards(seat.hand); });
    phase = "play"; turn = seats.findIndex((seat) => seat.hand.some((card) => card.id === "2C")); armPlay(); ctx.update();
  };
  const autoPass = (seat: Seat) => { if (!passes[seat.id]) passes[seat.id] = sortCards(seat.hand).slice(0, 3).map((card) => card.id); };
  const startRound = () => {
    round += 1; passDirection = [1, -1, 2, 0][(round - 1) % 4]!; passes = {}; trick = []; heartsBroken = false;
    const deck = makeDeck(); seats.forEach((seat, index) => { seat.hand = sortCards(deck.slice(index * 13, index * 13 + 13)); seat.roundPoints = 0; });
    if (passDirection === 0) { phase = "play"; turn = seats.findIndex((seat) => seat.hand.some((card) => card.id === "2C")); armPlay(); return; }
    phase = "pass"; deadline = Date.now() + PASS_MS; seats.filter((seat) => seat.bot).forEach(autoPass);
    later(PASS_MS, () => { seats.forEach(autoPass); resolvePasses(); });
  };

  startRound();
  return {
    dispose() { ended = true; clearTurn(); clearTimers(); },
    onAction(playerId, action) {
      if (ended || !action || typeof action !== "object") return;
      const candidate = action as { type?: unknown; cards?: unknown; cardId?: unknown };
      const seat = seatFor(playerId); if (!seat || seat.bot) return;
      if (phase === "pass" && candidate.type === "pass" && Array.isArray(candidate.cards) && candidate.cards.length === 3 && candidate.cards.every((id) => typeof id === "string")) {
        const ids = candidate.cards as string[];
        if (new Set(ids).size !== 3 || !ids.every((id) => seat.hand.some((card) => card.id === id))) return;
        passes[seat.id] = ids;
        if (seats.every((candidateSeat) => passes[candidateSeat.id])) resolvePasses();
        return;
      }
      if (phase === "play" && candidate.type === "play" && typeof candidate.cardId === "string" && seats[turn] === seat) playCard(turn, candidate.cardId);
    },
    onPlayerDisconnect(playerId) { if (phase === "pass") { const seat = seatFor(playerId); if (seat) autoPass(seat); if (seats.every((candidate) => passes[candidate.id])) resolvePasses(); } else if (phase === "play" && seats[turn]?.id === playerId) { const card = random(legalCards(seats[turn]!)); if (card) playCard(turn, card.id); } },
    getPublicState() { return { phase, round, passDirection, deadline, turnId: phase === "play" ? seats[turn]?.id : null, heartsBroken, trick: trick.map((play) => ({ seat: play.seat, card: play.card })), seats: seats.map((seat) => ({ id: seat.id, name: seat.name, bot: seat.bot, count: seat.hand.length, score: seat.score, roundPoints: seat.roundPoints })), passedCount: Object.keys(passes).length }; },
    getPlayerState(playerId) { const seat = seatFor(playerId); return { hand: seat ? sortCards(seat.hand) : [], passed: Boolean(passes[playerId]), legalCardIds: phase === "play" && seats[turn]?.id === playerId ? legalCards(seat!).map((card) => card.id) : [] }; },
  };
}
