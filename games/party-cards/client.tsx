import type { GameClientProps } from "lan-party/sdk";
import { Scoreboard, SubmissionList, Timer, type PartyState } from "./ui.tsx";
import "./styles.css";

export default function PromptPartyClient({ game }: GameClientProps) {
  const state = (game.state ?? {}) as PartyState;
  const you = (game.you ?? {}) as { hand?: { id: string; text: string }[]; submitted?: boolean; voted?: boolean };
  const names = Object.fromEntries(game.players.map((player) => [player.id, player.name]));
  const amJudge = state.judgeId === game.self?.id;
  const isParticipant = state.mode !== "judge" || !amJudge;
  return <main className="pc-client"><header className="pc-top"><span>{state.phase === "mode" ? "CHOOSE THE FORMAT" : `ROUND ${state.round}/${state.rounds}`}</span><Timer deadline={state.deadline} /></header>
    {state.phase === "mode" && <ModePicker state={state} send={game.send} />}
    {state.phase !== "mode" && <><section className="pc-prompt card"><p>Prompt</p><h2>{state.prompt}</h2>
      {state.mode === "judge" && <small>{amJudge ? "You are judging this round — pick the winner." : `${names[state.judgeId ?? ""] ?? "?"} is judging this round.`}</small>}
      {state.mode === "vote" && <small>Everyone submits, then votes anonymously.</small>}</section>
      {state.phase === "submit" && <Hand hand={you.hand ?? []} submitted={Boolean(you.submitted)} sitOut={!isParticipant} send={game.send} />}
      {state.phase === "pick" && <Pick state={state} amJudge={amJudge} participant={isParticipant} submitted={Boolean(you.submitted)} voted={Boolean(you.voted)} send={game.send} />}
      {(state.phase === "reveal" || state.phase === "results") && <><SubmissionList state={state} names={names} disabled /><p className="pc-reveal">{state.phase === "results" ? "Final scores" : "The point goes to the highlighted card!"}</p></>}
    </>}
    <Scoreboard players={game.players} scores={state.scores} activeId={state.judgeId} />
  </main>;
}

const ModePicker = ({ state, send }: { state: PartyState; send: (action: unknown) => void }) => <section className="pc-mode card"><h2>How should we judge?</h2><p className="muted">Everyone gets one vote. Ties favour rotating judge.</p>
  <button className="primary big" onClick={() => send({ type: "mode", mode: "judge" })}>ROTATING JUDGE</button><p>One player sits out and picks the winning submission. The judge changes every round.</p>
  <button className="ghost big" onClick={() => send({ type: "mode", mode: "vote" })}>EVERYONE VOTES</button><p>Everyone submits and votes — never for their own card.</p>
  <small>{Object.keys(state.modeVotes ?? {}).length} player(s) have chosen.</small></section>;

const Hand = ({ hand, submitted, sitOut, send }: { hand: { id: string; text: string }[]; submitted: boolean; sitOut: boolean; send: (action: unknown) => void }) => {
  if (sitOut) return <section className="card center"><h3>You’re judging</h3><p className="muted">Wait for the anonymous submissions, then choose the winner.</p></section>;
  if (submitted) return <section className="card center"><h3>Card locked in</h3><p className="muted">Waiting for the other players…</p></section>;
  return <section><h3 className="pc-hand-title">Your hand — play one</h3><div className="pc-hand">{hand.map((card) => <button key={card.id} className="pc-white-card" onClick={() => send({ type: "submit", cardId: card.id })}>{card.text}</button>)}</div></section>;
};

const Pick = ({ state, amJudge, participant, submitted, voted, send }: { state: PartyState; amJudge: boolean; participant: boolean; submitted: boolean; voted: boolean; send: (action: unknown) => void }) => {
  const canPick = state.mode === "judge" ? amJudge : participant && submitted && !voted;
  const note = state.mode === "judge" ? (amJudge ? "Pick the winner" : "The judge is choosing…") : (voted ? "Vote locked in" : "Vote for the best card (not your own). ");
  return <section><h3 className="pc-pick-title">{note}</h3><SubmissionList state={state} names={{}} onPick={(submissionId) => send({ type: "pick", submissionId })} disabled={!canPick} /><p className="muted center">{state.votesCast ?? 0} vote(s) cast</p></section>;
};
