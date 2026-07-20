import type { GameContext, GameServer } from "lan-party/sdk";
import { compare, deck, rankHand, type Card } from "./cards.ts";

const REVEAL_MS = 4_000;
const RESULTS_MS = 6_000;
type Phase = "play" | "showdown" | "results";
type Street = 0 | 1 | 2 | 3;

interface Seat {
  id: string;
  name: string;
  chips: number;
  hand: Card[];
  folded: boolean;
  bet: number;
  contributed: number;
}

const streetName = (street: Street): string => ["Pre-flop", "Flop", "Turn", "River"][street]!;

export default function createGame(ctx: GameContext): GameServer {
  const initialChips = ctx.settings.startingChips as number;
  const smallBlind = ctx.settings.smallBlind as number;
  const bigBlind = Math.max(smallBlind, ctx.settings.bigBlind as number);
  const maxHands = ctx.settings.hands as number;
  const turnMs = (ctx.settings.turnSeconds as number) * 1_000;
  const seats: Seat[] = ctx.players.map((player) => ({ id: player.id, name: player.name, chips: initialChips, hand: [], folded: false, bet: 0, contributed: 0 }));
  const absent = new Set<string>();
  let deckPile: Card[] = [];
  let community: Card[] = [];
  let handNumber = 0;
  let dealer = -1;
  let street: Street = 0;
  let currentBet = 0;
  let turn = 0;
  let pending = new Set<number>();
  let phase: Phase = "play";
  let deadline = 0;
  let revealed: { id: string; hand: Card[]; rank: number[] }[] = [];
  let potWinners: string[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;
  let ended = false;

  const clearTimer = () => { if (timer) clearTimeout(timer); timer = null; };
  const eligible = () => seats.map((seat, index) => ({ seat, index })).filter(({ seat }) => seat.chips > 0 && !absent.has(seat.id));
  const active = () => seats.map((seat, index) => ({ seat, index })).filter(({ seat }) => !seat.folded);
  const actionable = (index: number) => !seats[index]!.folded && seats[index]!.chips > 0;
  const nextFrom = (index: number, candidates: Set<number>) => {
    for (let step = 1; step <= seats.length; step += 1) { const candidate = (index + step) % seats.length; if (candidates.has(candidate)) return candidate; }
    return index;
  };
  const totalPot = () => seats.reduce((sum, seat) => sum + seat.contributed, 0);
  const commit = (index: number, amount: number) => { const seat = seats[index]!; const paid = Math.min(seat.chips, Math.max(0, amount)); seat.chips -= paid; seat.bet += paid; seat.contributed += paid; return paid; };
  const armTurn = () => { clearTimer(); deadline = Date.now() + turnMs; timer = setTimeout(() => { if (!ended && phase === "play") { takeAction(turn, "fold"); ctx.update(); } }, turnMs); };
  const endRound = () => {
    phase = "results"; clearTimer(); deadline = Date.now() + RESULTS_MS;
    timer = setTimeout(() => {
      if (ended) return;
      ended = true;
      const high = Math.max(...seats.map((seat) => seat.chips), 1);
      const names = seats.filter((seat) => seat.chips === high).map((seat) => seat.name);
      ctx.end({ pointsByPlayer: Object.fromEntries(seats.map((seat) => [seat.id, Math.round(100 * seat.chips / high)])), summary: `${names.join(" & ")} win${names.length === 1 ? "s" : ""} the table` });
    }, RESULTS_MS);
  };
  const payPots = () => {
    const levels = [...new Set(seats.map((seat) => seat.contributed).filter((amount) => amount > 0))].sort((a, b) => a - b);
    const winners = new Set<string>();
    let previous = 0;
    for (const level of levels) {
      const contributors = seats.filter((seat) => seat.contributed >= level);
      const pot = (level - previous) * contributors.length;
      previous = level;
      const contenders = seats.map((seat, index) => ({ seat, index })).filter(({ seat }) => !seat.folded && seat.contributed >= level);
      if (!contenders.length) continue;
      const best = contenders.reduce((bestRank, { seat }) => {
        const rank = rankHand([...seat.hand, ...community]);
        return !bestRank || compare(rank, bestRank) > 0 ? rank : bestRank;
      }, null as number[] | null)!;
      const tied = contenders.filter(({ seat }) => compare(rankHand([...seat.hand, ...community]), best) === 0);
      const share = Math.floor(pot / tied.length);
      let remainder = pot - share * tied.length;
      for (const contender of tied) { contender.seat.chips += share + (remainder-- > 0 ? 1 : 0); winners.add(contender.seat.id); }
    }
    return [...winners];
  };
  const revealAndAdvance = () => {
    clearTimer();
    const contenders = active();
    revealed = community.length === 5 ? contenders.map(({ seat }) => ({ id: seat.id, hand: seat.hand, rank: rankHand([...seat.hand, ...community]) })) : [];
    potWinners = contenders.length === 1 ? [contenders[0]!.seat.id] : payPots();
    if (contenders.length === 1) contenders[0]!.seat.chips += totalPot();
    phase = "showdown"; deadline = Date.now() + REVEAL_MS;
    timer = setTimeout(() => { if (ended) return; if (handNumber >= maxHands || eligible().length < 2) endRound(); else startHand(); ctx.update(); }, REVEAL_MS);
  };
  const advanceStreet = () => {
    if (active().length < 2 || street === 3) { revealAndAdvance(); return; }
    street = (street + 1) as Street;
    community.push(...deckPile.splice(0, street === 1 ? 3 : 1));
    seats.forEach((seat) => { seat.bet = 0; });
    currentBet = 0;
    pending = new Set(seats.map((_, index) => index).filter(actionable));
    if (!pending.size) { revealAndAdvance(); return; }
    turn = nextFrom(dealer, pending); armTurn();
  };
  const takeAction = (index: number, action: "fold" | "call" | "raise" | "all-in") => {
    if (phase !== "play" || index !== turn || !pending.has(index)) return;
    const seat = seats[index]!;
    if (action === "fold") { seat.folded = true; pending.delete(index); }
    else {
      const needed = Math.max(0, currentBet - seat.bet);
      if (action === "all-in") commit(index, seat.chips);
      else { commit(index, needed + (action === "raise" ? bigBlind : 0)); }
      pending.delete(index);
      if (seat.bet > currentBet) { currentBet = seat.bet; pending = new Set(seats.map((_, candidate) => candidate).filter((candidate) => candidate !== index && actionable(candidate))); }
    }
    if (active().length < 2) { revealAndAdvance(); return; }
    pending.forEach((candidate) => { if (!actionable(candidate)) pending.delete(candidate); });
    if (!pending.size) { advanceStreet(); return; }
    turn = nextFrom(index, pending); armTurn();
  };
  const startHand = () => {
    clearTimer();
    if (eligible().length < 2) { endRound(); return; }
    handNumber += 1; dealer = (dealer + 1) % seats.length;
    while (!eligible().some(({ index }) => index === dealer)) dealer = (dealer + 1) % seats.length;
    deckPile = deck(); community = []; street = 0; currentBet = 0; revealed = []; potWinners = [];
    seats.forEach((seat) => { seat.hand = [deckPile.pop()!, deckPile.pop()!]; seat.folded = seat.chips <= 0 || absent.has(seat.id); seat.bet = 0; seat.contributed = 0; });
    const inHand = seats.map((_, index) => index).filter(actionable);
    const small = nextFrom(dealer, new Set(inHand));
    const big = nextFrom(small, new Set(inHand));
    commit(small, smallBlind); commit(big, bigBlind); currentBet = seats[big]!.bet;
    pending = new Set(inHand.filter((index) => actionable(index)));
    turn = nextFrom(big, pending); phase = "play"; armTurn();
  };

  startHand();
  return {
    dispose() { ended = true; clearTimer(); },
    onAction(playerId, action) {
      if (!action || typeof action !== "object" || phase !== "play" || seats[turn]?.id !== playerId) return;
      const candidate = action as { type?: unknown };
      if (candidate.type === "fold" || candidate.type === "call" || candidate.type === "check" || candidate.type === "raise" || candidate.type === "all-in") takeAction(turn, candidate.type === "check" ? "call" : candidate.type);
    },
    onPlayerDisconnect(playerId) { absent.add(playerId); const index = seats.findIndex((seat) => seat.id === playerId); if (index >= 0 && phase === "play" && index === turn) takeAction(index, "fold"); },
    onPlayerReconnect(playerId) { absent.delete(playerId); },
    getPublicState() {
      return { phase, handNumber, maxHands, street, streetLabel: streetName(street), community, turnId: phase === "play" ? seats[turn]?.id ?? null : null, deadline, currentBet, smallBlind, bigBlind, pot: totalPot(), potWinners, revealed,
        seats: seats.map((seat) => ({ id: seat.id, name: seat.name, chips: seat.chips, folded: seat.folded, bet: seat.bet, cardCount: seat.hand.length, connected: !absent.has(seat.id) })) };
    },
    getPlayerState(playerId) { return { hand: seats.find((seat) => seat.id === playerId)?.hand ?? [] }; },
  };
}
