import "server-only";

import { NextResponse } from "next/server";

const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

function hostnameOf(hostHeader: string): string {
  // "[::1]:3000" keeps its brackets; "localhost:3000" drops the port.
  if (hostHeader.startsWith("[")) {
    return hostHeader.slice(0, hostHeader.indexOf("]") + 1);
  }
  return hostHeader.split(":")[0] ?? "";
}

/**
 * The /api/agent routes are for the local `smithers` CLI, not browsers.
 * The dev server binds every interface, so refuse anything that isn't
 * addressed to loopback, and anything a web page could have sent
 * (cross-site fetch or a DNS-rebound hostname).
 */
export function rejectIfNotLocal(request: Request): NextResponse | null {
  const host = hostnameOf(request.headers.get("host") ?? "");
  if (!LOCAL_HOSTNAMES.has(host)) {
    return NextResponse.json(
      { ok: false, reason: "not-local", message: "Agent API is loopback-only" },
      { status: 403 },
    );
  }
  const site = request.headers.get("sec-fetch-site");
  const origin = request.headers.get("origin");
  if ((site && site !== "same-origin" && site !== "none") || origin) {
    return NextResponse.json(
      { ok: false, reason: "not-local", message: "Agent API refuses browser-originated requests" },
      { status: 403 },
    );
  }
  return null;
}

export function agentError(
  status: number,
  reason: string,
  message?: string,
): NextResponse {
  return NextResponse.json({ ok: false, reason, message }, { status });
}

export async function readJsonBody(
  request: Request,
): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) return null;
    return body as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function stringField(
  body: Record<string, unknown>,
  key: string,
): string | undefined {
  const v = body[key];
  return typeof v === "string" && v.trim() ? v.trim() : undefined;
}
