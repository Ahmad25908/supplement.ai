// When is a "running" pipeline step really dead?
// The longest AI route may run 300 s (maxDuration). If a step still says "running" well after that, the request was
// killed (timeout, crash, deploy) and never wrote "done" or "failed". Such a step must not block a new run.
// Pure, so it can be unit tested.
export const STALE_AFTER_MS = 6 * 60 * 1000;

export function isStale(startedAt: string | Date, now: number = Date.now()): boolean {
  const t = new Date(startedAt).getTime();
  if (Number.isNaN(t)) return true; // unreadable timestamp: never let it block forever
  return now - t > STALE_AFTER_MS;
}

type Step = { status: string; created_at: string };

// True when some step of this claim is genuinely still running (started recently).
export function hasLiveRun(steps: Step[], now: number = Date.now()): boolean {
  return steps.some((s) => s.status === "running" && !isStale(s.created_at, now));
}
