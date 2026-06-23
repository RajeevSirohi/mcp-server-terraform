import { z } from "zod";
import { McpError, ErrorCode } from "@modelcontextprotocol/sdk/types.js";
import { WorkdirParam, WorkspaceParam } from "../models/common-parameters.js";
import { runTerraform, withWorkspace } from "../utils/terraform-runner.js";

export const tfStateSchema = {
  name: "tf_state",
  description: `Manage Terraform state. Supports the following operations:
- list: List all resources in state
- show: Show attributes of a specific resource
- mv: Move/rename a resource in state (use with care)
- rm: Remove a resource from state without destroying it (destructive)`,
  annotations: { destructiveHint: true },
  inputSchema: {
    type: "object",
    properties: {
      workdir: { type: "string", description: WorkdirParam.description },
      workspace: { type: "string", description: WorkspaceParam.description },
      operation: {
        type: "string",
        enum: ["list", "show", "mv", "rm"],
        description: "State operation to perform",
      },
      address: {
        type: "string",
        description: "Resource address for show/rm/mv source, e.g. aws_instance.web",
      },
      destination: {
        type: "string",
        description: "Destination address for mv operation only",
      },
    },
    required: ["workdir", "operation"],
  },
} as const;

const InputSchema = z.object({
  workdir: WorkdirParam,
  workspace: WorkspaceParam,
  operation: z.enum(["list", "show", "mv", "rm"]),
  address: z.string().optional(),
  destination: z.string().optional(),
});

export async function tfState(input: z.infer<typeof InputSchema>) {
  return withWorkspace(input.workdir, input.workspace, () => {
    let args: string[];

    switch (input.operation) {
      case "list":
        args = ["state", "list", "-no-color"];
        break;

      case "show":
        if (!input.address) {
          throw new McpError(ErrorCode.InvalidRequest, "address is required for state show");
        }
        args = ["state", "show", "-no-color", input.address];
        break;

      case "mv":
        if (!input.address || !input.destination) {
          throw new McpError(ErrorCode.InvalidRequest, "address and destination are required for state mv");
        }
        args = ["state", "mv", input.address, input.destination];
        break;

      case "rm":
        if (!input.address) {
          throw new McpError(ErrorCode.InvalidRequest, "address is required for state rm");
        }
        args = ["state", "rm", input.address];
        break;
    }

    const { stdout } = runTerraform({ workdir: input.workdir, args });
    return { content: [{ type: "text" as const, text: stdout || "(empty state)" }] };
  });
}
