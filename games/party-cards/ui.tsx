import { useEffect, useState } from "react";

export interface PartyState {
  phase?: string; mode?: "judge" | "vote"; modeVotes?: Record<string, string>; round?: number; rounds?: number;
  prompt?: string; deadline?: number; judgeId?: string | null; submittedCount?: number; participantCount?: number;
  submissions?: { id: string; text: string; playerId: string | null }[]; votesCast?: number; winnerId?: string | null; scores?: Record<string, number>;
}

export const useRemaining = (deadline?: number): number => {
  const [, refresh] = useState(0);
  useEffect(() => { const timer = setInterval(() => refresh((value) => value + 1), 250); return () => clearInterval(timer); }, []);
  return Math.max(0, Math.ceil(((deadline ?? 0) - Date.now()) / 1000));
};

export const Timer = ({ deadline }: { deadline?: number }) => <span className="pc-timer">{useRemaining(deadline)}s</span>;

export const Scoreboard = ({ players, scores, activeId }: { players: { id: string; name: string }[]; scores?: Record<string, number>; activeId?: string | null }) => (
  <div className="pc-scoreboard">{[...players].sort((a, b) => (scores?.[b.id] ?? 0) - (scores?.[a.id] ?? 0)).map((player) =>
    <span key={player.id} className={player.id === activeId ? "pc-active" : ""}>{player.name} <b>{scores?.[player.id] ?? 0}</b></span>)}</div>
);

export const SubmissionList = ({ state, names, onPick, disabled }: { state: PartyState; names: Record<string, string>; onPick?: (id: string) => void; disabled?: boolean }) => (
  <div className="pc-submissions">{state.submissions?.map((submission, index) => {
    const winner = state.winnerId && submission.playerId === state.winnerId;
    return <button key={submission.id} className={`pc-submission${winner ? " pc-winner" : ""}`} disabled={disabled || !onPick} onClick={() => onPick?.(submission.id)}>
      <span className="pc-card-number">{index + 1}</span><span>{submission.text}</span>
      {submission.playerId && <small>{winner ? "★ " : ""}{names[submission.playerId] ?? "?"}</small>}
    </button>;
  })}</div>
);
