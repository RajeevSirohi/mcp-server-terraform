import { z } from "zod";
import { McpError, ErrorCode } from "@modelcontextprotocol/sdk/types.js";
import { WorkdirParam, WorkspaceParam } from "../models/common-parameters.js";
import { runTerraform, withWorkspace } from "../utils/terraform-runner.js";
import { checkProviderAuth, formatAuthError } from "../utils/provider-auth.js";

export const tfResourceSchema = {
  name: "tf_resource",
  description: `Resource-level state operations:
- import: Bring an existing cloud resource under Terraform management (requires address + id)
- taint: Mark a resource for recreation on next apply (requires address)
- untaint: Remove the taint mark (requires address)
- refresh: Sync state with real infrastructure (accepts drift into state)`,
  annotations: { destructiveHint: true },
  inputSchema: {
    type: "object",
    properties: {
      workdir: { type: "string", description: WorkdirParam.description },
      workspace: { type: "string", description: WorkspaceParam.description },
      operation: {
        type: "string",
        enum: ["import", "taint", "untaint", "refresh"],
        description: "Resource operation to perform",
      },
      address: {
        type: "string",
        description: "Resource address, e.g. aws_instance.web (required for import/taint/untaint)",
      },
      id: {
        type: "string",
        description: "Cloud provider resource ID for import, e.g. i-0abcd1234 or an Azure resource ID",
      },
    },
    required: ["workdir", "operation"],
  },
} as const;

const InputSchema = z.object({
  workdir: WorkdirParam,
  workspace: WorkspaceParam,
  operation: z.enum(["import", "taint", "untaint", "refresh"]),
  address: z.string().optional(),
  id: z.string().optional(),
});

export async function tfResource(input: z.infer<typeof InputSchema>) {
  const authError = formatAuthError(checkProviderAuth(input.workdir));
  if (authError) return { content: [{ type: "text" as const, text: authError }] };

  return withWorkspace(input.workdir, input.workspace, () => {
    let args: string[];

    switch (input.operation) {
      case "import":
        if (!input.address || !input.id) {
          throw new McpError(ErrorCode.InvalidRequest, "address and id are required for import");
        }
        args = ["import", "-no-color", input.address, input.id];
        break;

      case "taint":
        if (!input.address) {
          throw new McpError(ErrorCode.InvalidRequest, "address is required for taint");
        }
        args = ["taint", input.address];
        break;

      case "untaint":
        if (!input.address) {
          throw new McpError(ErrorCode.InvalidRequest, "address is required for untaint");
        }
        args = ["untaint", input.address];
        break;

      case "refresh":
        // Modern form of `terraform refresh` — updates state to match reality
        args = ["apply", "-refresh-only", "-auto-approve", "-no-color"];
        break;
    }

    const { stdout } = runTerraform({ workdir: input.workdir, args });
    return { content: [{ type: "text" as const, text: stdout || "(done)" }] };
  });
}
