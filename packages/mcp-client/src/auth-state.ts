/**
 * Persistent per-source auth flags, shared by every Smithers process
 * (dev server, scripts) via ~/.smithers/mcp-auth-state.json.
 *
 * Why this exists: OAuth-backed MCP children (context-a8c, fathom via
 * mcp-remote) launch an interactive browser login when their cached
 * tokens are dead. Background jobs respawn them on a timer, which
 * turned token expiry into login popups every 15 minutes (hit after
 * Katie's sabbatical, 2026-11). Once a source is flagged here, nothing
 * spawns it again until the user explicitly reconnects from
 * /settings → MCP health — so the interactive flow only ever runs
 * with the user present.
 */

import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/** Sources whose child process can trigger interactive OAuth. */
export type AuthGateLabel = "context-a8c" | "fathom";

export interface AuthFlag {
  status: "needs-reauth";
  marked_at: string;
  reason: string;
}

type AuthStateFile = Partial<Record<AuthGateLabel, AuthFlag>>;

const STATE_DIR = join(homedir(), ".smithers");
const STATE_PATH = join(STATE_DIR, "mcp-auth-state.json");

export function readAuthFlags(): AuthStateFile {
  try {
    return JSON.parse(readFileSync(STATE_PATH, "utf8")) as AuthStateFile;
  } catch {
    return {};
  }
}

export function needsReauth(label: AuthGateLabel): AuthFlag | null {
  return readAuthFlags()[label] ?? null;
}

export function markNeedsReauth(label: AuthGateLabel, reason: string): void {
  const state = readAuthFlags();
  // Keep the first marking's timestamp if already flagged.
  if (state[label]) return;
  state[label] = {
    status: "needs-reauth",
    marked_at: new Date().toISOString(),
    reason,
  };
  writeState(state);
}

export function clearNeedsReauth(label: AuthGateLabel): void {
  const state = readAuthFlags();
  if (!state[label]) return;
  delete state[label];
  writeState(state);
}

function writeState(state: AuthStateFile): void {
  try {
    mkdirSync(STATE_DIR, { recursive: true });
    const tmp = STATE_PATH + ".tmp";
    writeFileSync(tmp, JSON.stringify(state, null, 2) + "\n", "utf8");
    renameSync(tmp, STATE_PATH);
  } catch {
    // Flag persistence is best-effort — losing it means at worst one
    // more popup after a restart, never a crash.
  }
}

export class McpNeedsReauthError extends Error {
  override readonly name = "McpNeedsReauthError";
  constructor(public readonly label: AuthGateLabel, flag?: AuthFlag | null) {
    super(
      `${label} needs reauthentication (since ${flag?.marked_at ?? "unknown"}) — reconnect from /settings → MCP health`,
    );
  }
}
