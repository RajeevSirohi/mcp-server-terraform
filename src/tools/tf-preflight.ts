import { z } from "zod";
import { WorkdirParam } from "../models/common-parameters.js";
import { detectProviders, checkProviderAuth } from "../utils/provider-auth.js";

export const tfPreflightSchema = {
  name: "tf_preflight",
  description:
    "Check which cloud providers are used in a Terraform workspace and verify authentication status for each. Call this before plan or apply to catch credential issues early.",
  inputSchema: {
    type: "object",
    properties: {
      workdir: { type: "string", description: WorkdirParam.description },
    },
    required: ["workdir"],
  },
} as const;

const InputSchema = z.object({ workdir: WorkdirParam });

export async function tfPreflight(input: z.infer<typeof InputSchema>) {
  const providers = detectProviders(input.workdir);

  if (providers.length === 0) {
    return {
      content: [
        {
          type: "text" as const,
          text: "No known cloud providers detected in .tf files. No authentication checks needed.\n(Supported: azurerm, aws, google, kubernetes, helm)",
        },
      ],
    };
  }

  const statuses = checkProviderAuth(input.workdir);

  const lines = [`Provider authentication status for: ${input.workdir}`, ""];

  for (const s of statuses) {
    const icon = s.authenticated ? "✅" : "❌";
    lines.push(`${icon} ${s.displayName}: ${s.authenticated ? "authenticated" : "NOT authenticated"}`);
    if (!s.authenticated) {
      lines.push(`   → Run: ${s.loginCommand}`);
      if (s.installNote) lines.push(`   → ${s.installNote}`);
    }
  }

  const allOk = statuses.every((s) => s.authenticated);
  lines.push("");
  lines.push(allOk ? "All providers authenticated. Ready to run terraform." : "Fix the above before running terraform plan or apply.");

  return { content: [{ type: "text" as const, text: lines.join("\n") }] };
}
