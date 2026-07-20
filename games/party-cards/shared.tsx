import type { GameClientProps } from "lan-party/sdk";
import { Scoreboard, SubmissionList, Timer, type PartyState } from "./ui.tsx";
import "./styles.css";

export default function PromptPartyShared({ game }: GameClientProps) {
  const state = (game.state ?? {}) as PartyState;
  const names = Object.fromEntries(game.players.map((player) => [player.id, player.name]));
  const judge = state.judgeId ? names[state.judgeId] : null;
  return <main className="pc-shared"><header className="pc-tv-top"><span>PROMPT PARTY</span><Timer deadline={state.deadline} /></header>
    {state.phase === "mode" ? <section className="pc-tv-mode card"><h1>Choose the format on your device</h1><p>Rotating judge or everyone votes.</p><p>{Object.keys(state.modeVotes ?? {}).length} / {game.players.length} ready</p></section> : <>
      <section className="pc-tv-prompt"><p>ROUND {state.round} / {state.rounds} · {state.mode === "judge" ? `${judge} is judging` : "EVERYONE VOTES"}</p><h1>{state.prompt}</h1></section>
      {state.phase === "submit" && <div className="pc-tv-wait">Cards arriving… {state.submittedCount}/{state.participantCount}</div>}
      {(state.phase === "pick" || state.phase === "reveal" || state.phase === "results") && <SubmissionList state={state} names={names} disabled />}
      {state.phase === "pick" && <p className="pc-tv-wait">{state.mode === "judge" ? `${judge} is picking a winner` : `${state.votesCast} vote(s) cast`}</p>}
    </>}
    <Scoreboard players={game.players} scores={state.scores} activeId={state.judgeId} />
  </main>;
}
