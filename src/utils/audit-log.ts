import { appendFileSync } from "node:fs";

export interface AuditEntry {
  tool: string;
  workdir?: string;
  args: Record<string, unknown>;
  outcome: "success" | "error";
  error?: string;
  durationMs: number;
}

// Redact values that may contain secrets. Var values are the main risk:
// ["db_password=hunter2"] becomes ["db_password=<redacted>"].
export function redactArgs(args: Record<string, unknown>): Record<string, unknown> {
  const redacted: Record<string, unknown> = { ...args };

  if (Array.isArray(redacted.vars)) {
    redacted.vars = redacted.vars.map((v) => {
      if (typeof v !== "string") return "<redacted>";
      const eq = v.indexOf("=");
      return eq === -1 ? "<redacted>" : `${v.slice(0, eq)}=<redacted>`;
    });
  }

  return redacted;
}

export function logOperation(entry: AuditEntry): void {
  const logPath = process.env.AUDIT_LOG_PATH;
  if (!logPath) return;

  const record = {
    timestamp: new Date().toISOString(),
    tool: entry.tool,
    workdir: entry.workdir,
    args: redactArgs(entry.args),
    outcome: entry.outcome,
    ...(entry.error ? { error: entry.error } : {}),
    durationMs: entry.durationMs,
  };

  try {
    appendFileSync(logPath, JSON.stringify(record) + "\n", "utf8");
  } catch {
    // Audit logging must never break tool execution — a full disk or bad
    // path should not turn into a tool outage. Failures are silent.
  }
}
