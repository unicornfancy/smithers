/**
 * Node-only side of the instrumentation hook.
 *
 * Loaded by `instrumentation.ts` when NEXT_RUNTIME === "nodejs", so
 * webpack only compiles its node:* imports for the Node runtime.
 *
 * Registers in-process background jobs when config opts in:
 *   - transcription_sync  → fires every N minutes (scheduleInterval)
 *   - hive_mind_sync      → fires every N minutes
 *
 * Schedule changes via /settings require a dev-server restart to
 * take effect — timers are computed once on register.
 */

import { loadConfig } from "@/lib/server/config";
import {
  runHiveMindSyncJob,
  runTeamCharterSyncJob,
  runTeamRosterSyncJob,
  runTranscriptionSyncJob,
  runZendeskStatusSyncJob,
  type JobResult,
} from "@/lib/server/scheduler-jobs";

let registered = false;

export async function setup(): Promise<void> {
  if (registered) return;
  registered = true;

  const cfg = await loadConfig();

  // --- Interval jobs (every N minutes) ---
  registerIntervalJob({
    label: "transcription sync",
    enabled: cfg.schedule?.transcription_sync?.enabled,
    intervalMinutes:
      cfg.schedule?.transcription_sync?.interval_minutes ?? 60,
    run: runTranscriptionSyncJob,
  });
  registerIntervalJob({
    label: "hive mind sync",
    enabled: cfg.schedule?.hive_mind_sync?.enabled,
    intervalMinutes: cfg.schedule?.hive_mind_sync?.interval_minutes ?? 30,
    run: runHiveMindSyncJob,
  });
  registerIntervalJob({
    label: "team roster sync",
    enabled: cfg.schedule?.team_roster_sync?.enabled,
    intervalMinutes:
      cfg.schedule?.team_roster_sync?.interval_minutes ?? 7 * 24 * 60,
    run: runTeamRosterSyncJob,
  });
  registerIntervalJob({
    label: "team charter sync",
    enabled: cfg.schedule?.team_charter_sync?.enabled,
    intervalMinutes:
      cfg.schedule?.team_charter_sync?.interval_minutes ?? 24 * 60,
    run: runTeamCharterSyncJob,
  });
  registerIntervalJob({
    label: "zendesk status sync",
    enabled: cfg.schedule?.zendesk_status_sync?.enabled,
    intervalMinutes:
      cfg.schedule?.zendesk_status_sync?.interval_minutes ?? 60,
    run: runZendeskStatusSyncJob,
  });
}

function registerIntervalJob(opts: {
  label: string;
  enabled: boolean | undefined;
  intervalMinutes: number;
  run: () => Promise<JobResult>;
}): void {
  if (!opts.enabled) {
    console.log(`[scheduler] ${opts.label} disabled — skipping registration`);
    return;
  }
  if (!Number.isFinite(opts.intervalMinutes) || opts.intervalMinutes < 1) {
    console.warn(
      `[scheduler] ${opts.label} invalid interval ${opts.intervalMinutes} — skipping`,
    );
    return;
  }
  const intervalMs = Math.round(opts.intervalMinutes * 60 * 1000);
  scheduleInterval(intervalMs, async () => {
    try {
      const result = await opts.run();
      if (result.ok) {
        console.log(
          `[scheduler] ${opts.label} ok · ${result.summary ?? ""} · ${result.duration_ms}ms`,
        );
      } else {
        console.warn(
          `[scheduler] ${opts.label} failed · ${result.error ?? ""} · ${result.duration_ms}ms`,
        );
      }
    } catch (err) {
      console.error(`[scheduler] ${opts.label} threw:`, err);
    }
  });
  console.log(
    `[scheduler] ${opts.label} registered for every ${opts.intervalMinutes} min`,
  );
}

/**
 * Fire `job` every `intervalMs` milliseconds. Uses setTimeout chain
 * rather than setInterval so an overrunning job doesn't pile up;
 * the next fire is queued only after the current one settles.
 */
function scheduleInterval(
  intervalMs: number,
  job: () => Promise<void> | void,
): void {
  function fireAndRescheduleNext() {
    void Promise.resolve(job()).finally(() => {
      setTimeout(fireAndRescheduleNext, intervalMs);
    });
  }
  // Initial tick after one interval — don't fire immediately on boot.
  setTimeout(fireAndRescheduleNext, intervalMs);
}

// Auto-run on import so instrumentation.ts can just `await import(...)`.
void setup();
