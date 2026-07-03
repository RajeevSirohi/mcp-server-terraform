#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ListPromptsRequestSchema,
  GetPromptRequestSchema,
  McpError,
  ErrorCode,
} from "@modelcontextprotocol/sdk/types.js";

import { tfInitSchema, tfInit } from "./tools/tf-init.js";
import { tfValidateSchema, tfValidate } from "./tools/tf-validate.js";
import { tfPlanSchema, tfPlan } from "./tools/tf-plan.js";
import { tfApplySchema, tfApply } from "./tools/tf-apply.js";
import { tfDestroySchema, tfDestroy } from "./tools/tf-destroy.js";
import { tfOutputSchema, tfOutput } from "./tools/tf-output.js";
import { tfStateSchema, tfState } from "./tools/tf-state.js";
import { tfWorkspaceSchema, tfWorkspace } from "./tools/tf-workspace.js";
import { tfPreflightSchema, tfPreflight } from "./tools/tf-preflight.js";
import { tfDriftSchema, tfDrift } from "./tools/tf-drift.js";
import { tfResourceSchema, tfResource } from "./tools/tf-resource.js";
import { logOperation } from "./utils/audit-log.js";
import { TF_DIAGNOSE_PROMPT, getTfDiagnosePrompt, TF_LOGIN_PROMPT, getTfLoginPrompt } from "./prompts/index.js";

// --- Tool classification ---

const readonlyTools = [tfValidateSchema, tfPlanSchema, tfOutputSchema, tfPreflightSchema, tfDriftSchema];

const destructiveTools = [tfApplySchema, tfDestroySchema, tfStateSchema, tfResourceSchema];

const allTools = [
  ...readonlyTools,
  ...destructiveTools,
  tfInitSchema,
  tfWorkspaceSchema,
];

// --- Env var safety modes (mirrors mcp-server-kubernetes pattern) ---
// ALLOW_ONLY_READONLY_TOOLS=true   → validate/plan/output only
// ALLOW_ONLY_NON_DESTRUCTIVE_TOOLS=true → blocks apply/destroy/state-rm
// ALLOWED_TOOLS=tf_plan,tf_output  → explicit allowlist

const allowOnlyReadonlyTools = process.env.ALLOW_ONLY_READONLY_TOOLS === "true";
const allowOnlyNonDestructiveTools = process.env.ALLOW_ONLY_NON_DESTRUCTIVE_TOOLS === "true";
const explicitlyAllowedToolNames = process.env.ALLOWED_TOOLS
  ? new Set(process.env.ALLOWED_TOOLS.split(",").map((t) => t.trim()))
  : null;

function isToolAllowed(name: string): boolean {
  if (explicitlyAllowedToolNames) return explicitlyAllowedToolNames.has(name);
  if (allowOnlyReadonlyTools) return readonlyTools.some((t) => t.name === name);
  if (allowOnlyNonDestructiveTools) return !destructiveTools.some((t) => t.name === name);
  return true;
}

// --- Server setup ---

const server = new Server(
  { name: "mcp-server-terraform", version: "0.1.0" },
  { capabilities: { tools: {}, prompts: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => {
  const tools = allTools.filter((t) => isToolAllowed(t.name));
  return { tools };
});

async function dispatchTool(name: string, input: Record<string, unknown>) {
  switch (name) {
    case "tf_init":
      return tfInit(input as Parameters<typeof tfInit>[0]);
    case "tf_validate":
      return tfValidate(input as Parameters<typeof tfValidate>[0]);
    case "tf_plan":
      return tfPlan(input as Parameters<typeof tfPlan>[0]);
    case "tf_apply":
      return tfApply(input as Parameters<typeof tfApply>[0]);
    case "tf_destroy":
      return tfDestroy(input as Parameters<typeof tfDestroy>[0]);
    case "tf_output":
      return tfOutput(input as Parameters<typeof tfOutput>[0]);
    case "tf_state":
      return tfState(input as Parameters<typeof tfState>[0]);
    case "tf_workspace":
      return tfWorkspace(input as Parameters<typeof tfWorkspace>[0]);
    case "tf_preflight":
      return tfPreflight(input as Parameters<typeof tfPreflight>[0]);
    case "tf_drift":
      return tfDrift(input as Parameters<typeof tfDrift>[0]);
    case "tf_resource":
      return tfResource(input as Parameters<typeof tfResource>[0]);
    default:
      throw new McpError(ErrorCode.MethodNotFound, `Unknown tool: ${name}`);
  }
}

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: input = {} } = request.params;

  if (!isToolAllowed(name)) {
    throw new McpError(
      ErrorCode.InvalidRequest,
      `Tool '${name}' is not allowed in the current safety mode.`
    );
  }

  const started = Date.now();
  try {
    const result = await dispatchTool(name, input);
    logOperation({
      tool: name,
      workdir: input["workdir"] as string | undefined,
      args: input,
      outcome: "success",
      durationMs: Date.now() - started,
    });
    return result;
  } catch (err) {
    logOperation({
      tool: name,
      workdir: input["workdir"] as string | undefined,
      args: input,
      outcome: "error",
      error: err instanceof Error ? err.message : String(err),
      durationMs: Date.now() - started,
    });
    throw err;
  }
});

server.setRequestHandler(ListPromptsRequestSchema, async () => ({
  prompts: [TF_DIAGNOSE_PROMPT, TF_LOGIN_PROMPT],
}));

server.setRequestHandler(GetPromptRequestSchema, async (request) => {
  const { name, arguments: args = {} } = request.params;
  const workdir = (args["workdir"] as string) ?? "";

  if (name === "tf-login") {
    return {
      description: TF_LOGIN_PROMPT.description,
      messages: [{ role: "user", content: { type: "text", text: getTfLoginPrompt(workdir) } }],
    };
  }

  if (name === "tf-diagnose") {
    const error = args["error"] as string | undefined;
    return {
      description: TF_DIAGNOSE_PROMPT.description,
      messages: [{ role: "user", content: { type: "text", text: getTfDiagnosePrompt(workdir, error) } }],
    };
  }

  throw new McpError(ErrorCode.MethodNotFound, `Unknown prompt: ${name}`);
});

// --- Start ---

const transport = new StdioServerTransport();
await server.connect(transport);

const mode = allowOnlyReadonlyTools
  ? "readonly"
  : allowOnlyNonDestructiveTools
  ? "non-destructive"
  : "full";

console.error(`mcp-server-terraform started (mode: ${mode})`);
