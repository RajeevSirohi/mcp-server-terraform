import { McpError, ErrorCode } from "@modelcontextprotocol/sdk/types.js";

export const TF_DIAGNOSE_PROMPT = {
  name: "tf-diagnose",
  description: "Systematically diagnose a Terraform plan or apply failure",
  arguments: [
    { name: "workdir", description: "Path to the Terraform working directory", required: true },
    { name: "error", description: "The error message or symptom to investigate", required: false },
  ],
};

export function getTfDiagnosePrompt(workdir: string, error?: string): string {
  if (!workdir) throw new McpError(ErrorCode.InvalidRequest, "workdir is required");

  return `You are diagnosing a Terraform issue in: ${workdir}
${error ? `\nReported error/symptom: ${error}\n` : ""}
Follow these steps in order:

1. **Validate configuration**
   - Run tf_validate on ${workdir}
   - Fix any syntax or reference errors before proceeding

2. **Check provider versions**
   - Run tf_init with upgrade=false to confirm providers are initialized
   - Note any version constraint conflicts in the output

3. **Run a plan**
   - Run tf_plan on ${workdir}
   - Carefully read the diff: look for unexpected destroys, unknown values, or dependency cycles

4. **Inspect state**
   - Run tf_state with operation=list to see what's currently tracked
   - If resources appear stuck or misconfigured, run tf_state show for the specific address

5. **Check outputs**
   - Run tf_output to verify expected values exist and are not null/unknown

6. **Report findings**
   - Summarize what you found at each step
   - Identify the root cause with the specific .tf file and line if possible
   - Suggest the minimal fix required`;
}
