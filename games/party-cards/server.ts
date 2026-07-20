import type { GameContext, GameServer } from "lan-party/sdk";
import { ANSWERS, PROMPTS } from "./cards.ts";

type Mode = "judge" | "vote";
type Phase = "mode" | "submit" | "pick" | "reveal" | "results";
interface Card { id: string; text: string; }
interface Submission { id: string; playerId: string; text: string; }

const MODE_MS = 15_000;
const SUBMIT_MS = 30_000;
const PICK_MS = 25_000;
const REVEAL_MS = 6_000;
const RESULTS_MS = 6_000;
const HAND_SIZE = 7;

const shuffle = <T,>(values: readonly T[]): T[] => {
  const copy = [...values];
  for (let i = copy.length - 1; i > 0; i--) {
    const swap = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[swap]] = [copy[swap]!, copy[i]!];
  }
  return copy;
};

export default function createGame(ctx: GameContext): GameServer {
  const configuredFormat = ctx.settings.format as "choice" | Mode;
  const totalRounds = ctx.settings.rounds as number;
  const hands: Record<string, Card[]> = Object.fromEntries(ctx.players.map((player) => [player.id, []]));
  const scores: Record<string, number> = Object.fromEntries(ctx.players.map((player) => [player.id, 0]));
  let answerDeck = shuffle(ANSWERS);
  let serial = 0;
  let phase: Phase = configuredFormat === "choice" ? "mode" : "submit";
  let mode: Mode = configuredFormat === "vote" ? "vote" : "judge";
  let modeVotes: Record<string, Mode> = {};
  let round = 0;
  let judgeIndex = 0;
  let prompt = "";
  let submissions: Submission[] = [];
  let votes: Record<string, string> = {};
  let winnerId: string | null = null;
  let deadline = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let ended = false;

  const clearTimer = () => { if (timer) clearTimeout(timer); timer = null; };
  const setDeadline = (ms: number, callback: () => void) => {
    clearTimer(); deadline = Date.now() + ms; timer = setTimeout(callback, ms);
  };
  const draw = (): Card => {
    if (answerDeck.length === 0) answerDeck = shuffle(ANSWERS);
    return { id: `card-${serial++}`, text: answerDeck.pop()! };
  };
  const fillHands = () => { for (const hand of Object.values(hands)) while (hand.length < HAND_SIZE) hand.push(draw()); };
  const judge = () => ctx.players[judgeIndex % ctx.players.length]!;
  const participants = () => mode === "judge" ? ctx.players.filter((player) => player.id !== judge().id) : ctx.players;
  const moveToPick = () => {
    submissions = shuffle(submissions);
    votes = {};
    phase = "pick";
    setDeadline(PICK_MS, resolvePick);
    ctx.update();
  };
  const submitFor = (playerId: string, cardId?: string) => {
    if (submissions.some((submission) => submission.playerId === playerId)) return;
    const hand = hands[playerId];
    if (!hand?.length) return;
    const index = cardId ? hand.findIndex((card) => card.id === cardId) : Math.floor(Math.random() * hand.length);
    const card = hand.splice(index >= 0 ? index : 0, 1)[0];
    if (card) submissions.push({ id: `submission-${card.id}`, playerId, text: card.text });
  };
  const beginRound = () => {
    round += 1;
    prompt = shuffle(PROMPTS)[0]!;
    submissions = [];
    votes = {};
    winnerId = null;
    phase = "submit";
    fillHands();
    setDeadline(SUBMIT_MS, () => { participants().forEach((player) => submitFor(player.id)); moveToPick(); });
    ctx.update();
  };
  const resolvePick = () => {
    if (phase !== "pick" || ended) return;
    let winningSubmission: Submission | undefined;
    if (mode === "judge") {
      winningSubmission = submissions[0];
    } else {
      const counts: Record<string, number> = {};
      for (const pick of Object.values(votes)) counts[pick] = (counts[pick] ?? 0) + 1;
      const top = Math.max(0, ...Object.values(counts));
      const tied = submissions.filter((submission) => counts[submission.id] === top);
      winningSubmission = tied[Math.floor(Math.random() * tied.length)] ?? submissions[0];
    }
    winnerId = winningSubmission?.playerId ?? null;
    if (winnerId) scores[winnerId] = (scores[winnerId] ?? 0) + 1;
    phase = "reveal";
    setDeadline(REVEAL_MS, () => {
      if (round >= totalRounds) { phase = "results"; setDeadline(RESULTS_MS, finish); }
      else { if (mode === "judge") judgeIndex = (judgeIndex + 1) % ctx.players.length; beginRound(); }
      ctx.update();
    });
    ctx.update();
  };
  const finish = () => {
    if (ended) return;
    ended = true;
    clearTimer();
    const high = Math.max(...Object.values(scores));
    const names = ctx.players.filter((player) => scores[player.id] === high).map((player) => player.name);
    ctx.end({ pointsByPlayer: Object.fromEntries(ctx.players.map((player) => [player.id, (scores[player.id] ?? 0) * 20])), summary: `${names.join(" & ")} win${names.length === 1 ? "s" : ""} Prompt Party` });
  };
  const resolveMode = () => {
    const judgeVotes = Object.values(modeVotes).filter((value) => value === "judge").length;
    const voteVotes = Object.values(modeVotes).filter((value) => value === "vote").length;
    mode = voteVotes > judgeVotes ? "vote" : "judge";
    beginRound();
  };

  if (configuredFormat === "choice") setDeadline(MODE_MS, resolveMode);
  else beginRound();
  return {
    dispose() { ended = true; clearTimer(); },
    onAction(playerId, action) {
      if (ended || !action || typeof action !== "object") return;
      const candidate = action as { type?: unknown; mode?: unknown; cardId?: unknown; submissionId?: unknown };
      if (!ctx.players.some((player) => player.id === playerId)) return;
      if (phase === "mode" && candidate.type === "mode" && (candidate.mode === "judge" || candidate.mode === "vote")) { modeVotes[playerId] = candidate.mode; ctx.update(); return; }
      if (phase === "submit" && candidate.type === "submit" && participants().some((player) => player.id === playerId) && typeof candidate.cardId === "string") {
        const hasCard = hands[playerId]?.some((card) => card.id === candidate.cardId);
        if (!hasCard) return;
        submitFor(playerId, candidate.cardId);
        if (participants().every((player) => submissions.some((submission) => submission.playerId === player.id))) moveToPick();
        return;
      }
      if (phase !== "pick" || candidate.type !== "pick" || typeof candidate.submissionId !== "string") return;
      const target = submissions.find((submission) => submission.id === candidate.submissionId);
      if (!target || target.playerId === playerId) return;
      if (mode === "judge") {
        if (playerId !== judge().id) return;
        votes[playerId] = target.id; resolvePick(); return;
      }
      if (!participants().some((player) => player.id === playerId) || votes[playerId]) return;
      votes[playerId] = target.id;
      if (participants().every((player) => votes[player.id])) resolvePick();
    },
    onPlayerDisconnect() { /* deadlines auto-submit and auto-resolve; a disconnect never stalls a round. */ },
    getPublicState() {
      const publicSubmissions = submissions.map((submission) => ({ id: submission.id, text: submission.text, playerId: phase === "reveal" || phase === "results" ? submission.playerId : null }));
      return { phase, mode, modeVotes, round, rounds: totalRounds, prompt, deadline, judgeId: mode === "judge" ? judge().id : null,
        submittedCount: submissions.length, participantCount: participants().length, submissions: publicSubmissions, votesCast: Object.keys(votes).length, winnerId, scores };
    },
    getPlayerState(playerId) {
      return { hand: hands[playerId] ?? [], submitted: submissions.some((submission) => submission.playerId === playerId), voted: Boolean(votes[playerId]) };
    },
  };
}
