// timer.ts — the one pending transition a turn-based phase machine needs.
// (This file is identical in the two canonical card games, blackjack and
// go-fish. Copy it into your own game.)
//
// A turn-based game is a state machine where at most ONE thing is scheduled
// to happen next: the turn clock runs out, the reveal pause ends, the results
// screen closes. Modelling that as a single re-armable slot buys two of the
// framework's timer duties outright:
//
// - "Cancel a phase's timer when that phase ends early, not only in
//   dispose()": arming the next transition replaces the previous one, so a
//   player acting before their deadline can never leave the old deadline
//   armed and firing into a later phase.
// - "Clear every timer in dispose()": the host calls dispose() when the
//   round ends for any reason — including an admin force-end — and nothing
//   else can release your timers. dispose() cancels the pending task and
//   turns every later arm() into a no-op, so a stray callback cannot fire
//   into a dead round.
//
// If your game genuinely needs concurrent timers (per-player clocks, respawn
// queues), keep a Set of handles and clear them all in dispose() instead —
// but most card games fit the single-slot model.

export interface PhaseTimer {
  /** Schedule the next transition, replacing whatever was scheduled before. */
  arm(ms: number, task: () => void): void;
  /** Unschedule without disposing (e.g. entering a phase with no deadline). */
  cancel(): void;
  /** Cancel and refuse all future arms. Call from your dispose(). */
  dispose(): void;
}

/**
 * Scale for SPECTACLE pauses — reveal pauses, dealer pacing, results screens.
 *
 * Those pauses make a round watchable for humans and are pure dead time for
 * automated tests, so an e2e harness sets LAN_PARTY_PACE (e.g. 0.02 in
 * tests/e2e/) and a three-minute scripted round finishes in seconds. Apply it
 * ONLY to pacing the game owns — never to turn clocks or bet windows, which
 * are gameplay (and often a game.json setting the party chose).
 *
 * It is deliberately an environment variable, not a setting: party knobs
 * change the game, this changes how fast the furniture moves. Read via
 * globalThis because games compile without @types/node (and this file may be
 * bundled client-side, where `process` does not exist at all).
 */
export function paceScale(): number {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.LAN_PARTY_PACE;
  const scale = Number(env ?? "1");
  return Number.isFinite(scale) && scale > 0 ? scale : 1;
}

export function phaseTimer(): PhaseTimer {
  let pending: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;
  const cancel = () => {
    if (pending) clearTimeout(pending);
    pending = null;
  };
  return {
    arm(ms, task) {
      if (disposed) return;
      cancel();
      pending = setTimeout(() => {
        pending = null;
        task();
      }, ms);
    },
    cancel,
    dispose() {
      disposed = true;
      cancel();
    },
  };
}
