import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { readFileSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { logOperation, redactArgs } from "../src/utils/audit-log.js";

let logPath: string;

beforeEach(() => {
  logPath = join(tmpdir(), `audit-test-${Date.now()}.jsonl`);
  process.env.AUDIT_LOG_PATH = logPath;
});

afterEach(() => {
  delete process.env.AUDIT_LOG_PATH;
  if (existsSync(logPath)) rmSync(logPath);
});

describe("redactArgs", () => {
  it("redacts var values but keeps names", () => {
    const result = redactArgs({ vars: ["db_password=hunter2", "region=us-east-1"] });
    expect(result.vars).toEqual(["db_password=<redacted>", "region=<redacted>"]);
  });

  it("handles vars without equals sign", () => {
    const result = redactArgs({ vars: ["malformed"] });
    expect(result.vars).toEqual(["<redacted>"]);
  });

  it("leaves non-var args untouched", () => {
    const result = redactArgs({ workdir: "/infra", confirmed: true });
    expect(result).toEqual({ workdir: "/infra", confirmed: true });
  });
});

describe("logOperation", () => {
  it("writes a JSON line with timestamp and outcome", () => {
    logOperation({
      tool: "tf_plan",
      workdir: "/infra",
      args: { workdir: "/infra" },
      outcome: "success",
      durationMs: 1234,
    });

    const lines = readFileSync(logPath, "utf8").trim().split("\n");
    expect(lines).toHaveLength(1);
    const record = JSON.parse(lines[0]);
    expect(record.tool).toBe("tf_plan");
    expect(record.outcome).toBe("success");
    expect(record.durationMs).toBe(1234);
    expect(record.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("appends multiple entries as separate lines", () => {
    logOperation({ tool: "tf_plan", args: {}, outcome: "success", durationMs: 1 });
    logOperation({ tool: "tf_apply", args: {}, outcome: "error", error: "boom", durationMs: 2 });

    const lines = readFileSync(logPath, "utf8").trim().split("\n");
    expect(lines).toHaveLength(2);
    expect(JSON.parse(lines[1]).error).toBe("boom");
  });

  it("redacts var values in logged args", () => {
    logOperation({
      tool: "tf_apply",
      args: { vars: ["secret_key=abc123"] },
      outcome: "success",
      durationMs: 5,
    });

    const record = JSON.parse(readFileSync(logPath, "utf8").trim());
    expect(record.args.vars).toEqual(["secret_key=<redacted>"]);
    expect(JSON.stringify(record)).not.toContain("abc123");
  });

  it("is a no-op when AUDIT_LOG_PATH is unset", () => {
    delete process.env.AUDIT_LOG_PATH;
    logOperation({ tool: "tf_plan", args: {}, outcome: "success", durationMs: 1 });
    expect(existsSync(logPath)).toBe(false);
  });
});
