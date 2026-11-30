/**
 * Thin wrapper around the official MCP SDK's stdio transport. Each
 * instance owns a long-lived child process (e.g. `npx -y
 * @automattic/mcp-context-a8c`) and routes tool calls through it.
 *
 * Design notes:
 * - The first call lazy-connects; subsequent calls reuse the
 *   connection. Spawning npx is slow (~1s) and we don't want to
 *   pay that on every request.
 * - Failures during connect bubble up to the caller, which decides
 *   whether to fall back to mock data or surface the error.
 * - The wrapper is intentionally generic — any stdio-launched MCP
 *   server can be wrapped, not just context-a8c.
 */

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

import {
  markNeedsReauth,
  needsReauth,
  McpNeedsReauthError,
  type AuthGateLabel,
} from "./auth-state";

export interface StdioMcpOptions {
  /** Human label for logs / errors (e.g. "context-a8c"). */
  label: string;
  /** Executable to spawn. */
  command: string;
  /** Arguments for the executable. */
  args: readonly string[];
  /** Environment overrides. Inherited from process.env by default. */
  env?: Record<string, string>;
  /** Optional cwd. */
  cwd?: string;
  /**
   * Set for children whose spawn can trigger an interactive OAuth
   * browser login (context-a8c, fathom's mcp-remote). Gated children:
   * (1) refuse to spawn while flagged needs-reauth, (2) treat a hung
   * connect as "OAuth flow pending" — flag + kill, so token expiry
   * costs at most one popup instead of one per scheduler tick.
   */
  authGate?: AuthGateLabel;
  /**
   * True only for the user-initiated reconnect flow (/settings →
   * MCP health → Reconnect): bypasses the needs-reauth gate and
   * waits long enough for the user to complete the browser login.
   */
  interactiveAuth?: boolean;
  /** Connect timeout (ms). Only applied when authGate is set. */
  connectTimeoutMs?: number;
}

/** A healthy token-backed connect is ~1-2s; OAuth-pending hangs on the browser callback. */
const DEFAULT_CONNECT_TIMEOUT_MS = 15_000;
const INTERACTIVE_CONNECT_TIMEOUT_MS = 180_000;

export class StdioMcpClient {
  private client: Client | null = null;
  private connecting: Promise<Client> | null = null;

  constructor(private readonly opts: StdioMcpOptions) {}

  /**
   * Get the underlying MCP Client, connecting on first call. Concurrent
   * calls during the first connect share the same in-flight Promise so
   * we don't spawn the subprocess twice.
   */
  async getClient(): Promise<Client> {
    if (this.client) return this.client;
    if (this.connecting) return this.connecting;
    if (this.opts.authGate && !this.opts.interactiveAuth) {
      const flag = needsReauth(this.opts.authGate);
      if (flag) throw new McpNeedsReauthError(this.opts.authGate, flag);
    }
    this.connecting = this.connect();
    try {
      this.client = await this.connecting;
      return this.client;
    } finally {
      this.connecting = null;
    }
  }

  /**
   * Convenience for the common case: name + arguments → parsed JSON
   * payload. context-a8c (and most MCPs) wrap responses as a
   * `content[0].text` JSON string; we unwrap and parse it here so
   * callers work with typed objects.
   *
   * Throws when the response has no text content. Returns null when
   * text is present but isn't JSON — that's a common shape for
   * upstream errors like "Project not found", and the caller usually
   * wants to degrade to an empty result rather than crash.
   */
  async callJsonTool<T>(
    name: string,
    args: Record<string, unknown>,
  ): Promise<T | null> {
    const client = await this.getClient();
    const result = await client.callTool({ name, arguments: args });
    const content = (result.content ?? []) as Array<{ type: string; text?: string }>;
    const text = content.find((c) => c.type === "text")?.text;
    if (typeof text !== "string") {
      throw new Error(
        `MCP tool "${name}" on ${this.opts.label} returned no text content`,
      );
    }
    try {
      return JSON.parse(text) as T;
    } catch {
      // Plain-text responses (usually upstream errors): caller decides.
      // Log once per (tool, prefix) so we can see what the MCP is
      // actually saying — null-on-non-JSON otherwise silently swallows
      // "Tool not found" / "Permission denied" / "Project not found".
      const preview = text.slice(0, 200).replace(/\s+/g, " ").trim();
      console.warn(
        `[mcp ${this.opts.label}] tool "${name}" returned plain text: ${preview}`,
      );
      // Auth-required errors are user-actionable, not "no data" —
      // bubble them up so the activity feed shows a visible degraded
      // notice with the connect URL instead of silently rendering empty.
      if (/please connect your .+ account at https?:\/\//i.test(text)) {
        // Explicit reauth demand from the provider — flag gated
        // sources so background work stops poking it.
        if (this.opts.authGate) {
          markNeedsReauth(this.opts.authGate, text.slice(0, 200).trim());
        }
        throw new Error(text.trim());
      }
      return null;
    }
  }

  /** Tear down the subprocess. Safe to call multiple times. */
  async close(): Promise<void> {
    const client = this.client;
    this.client = null;
    if (client) {
      await client.close().catch(() => {
        /* ignore — process may already be gone */
      });
    }
  }

  private async connect(): Promise<Client> {
    const transport = new StdioClientTransport({
      command: this.opts.command,
      args: [...this.opts.args],
      env: this.opts.env,
      cwd: this.opts.cwd,
    });
    const client = new Client(
      { name: "smithers", version: "0.0.1" },
      { capabilities: {} },
    );
    if (!this.opts.authGate) {
      await client.connect(transport);
      return client;
    }

    const timeoutMs =
      this.opts.connectTimeoutMs ??
      (this.opts.interactiveAuth
        ? INTERACTIVE_CONNECT_TIMEOUT_MS
        : DEFAULT_CONNECT_TIMEOUT_MS);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timedOut = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error(`connect timed out after ${timeoutMs}ms`));
      }, timeoutMs);
    });
    try {
      await Promise.race([client.connect(transport), timedOut]);
      return client;
    } catch (err) {
      await client.close().catch(() => {});
      await transport.close().catch(() => {});
      if (!this.opts.interactiveAuth) {
        // A hung connect here is almost always the child waiting on
        // its OAuth browser callback — flag it so nothing respawns it.
        markNeedsReauth(
          this.opts.authGate,
          `connect did not complete (${err instanceof Error ? err.message : String(err)}) — OAuth login likely pending`,
        );
        throw new McpNeedsReauthError(this.opts.authGate);
      }
      throw err;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}
