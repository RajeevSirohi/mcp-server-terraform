import { McpError, ErrorCode } from "@modelcontextprotocol/sdk/types.js";
import { detectProviders } from "../utils/provider-auth.js";

export const TF_DIAGNOSE_PROMPT = {
  name: "tf-diagnose",
  description: "Systematically diagnose a Terraform plan or apply failure",
  arguments: [
    { name: "workdir", description: "Path to the Terraform working directory", required: true },
    { name: "error", description: "The error message or symptom to investigate", required: false },
  ],
};

export const TF_LOGIN_PROMPT = {
  name: "tf-login",
  description: "Detect cloud providers in a Terraform workspace and guide the user through authentication",
  arguments: [
    { name: "workdir", description: "Path to the Terraform working directory", required: true },
  ],
};

export function getTfLoginPrompt(workdir: string): string {
  if (!workdir) throw new McpError(ErrorCode.InvalidRequest, "workdir is required");

  const providers = detectProviders(workdir);

  const loginSteps: Record<string, string> = {
    azurerm: `**Azure** (azurerm provider detected)
   1. Open a terminal
   2. Run: \`az login\`
   3. A browser window will open — sign in with your Azure account
   4. Verify with: \`az account show\``,
    aws: `**AWS** (aws provider detected)
   Option A — CLI credentials:
   1. Run: \`aws configure\`
   2. Enter your Access Key ID, Secret Access Key, region, and output format
   Option B — environment variables:
   \`\`\`
   $env:AWS_ACCESS_KEY_ID="your-key"
   $env:AWS_SECRET_ACCESS_KEY="your-secret"
   $env:AWS_DEFAULT_REGION="us-east-1"
   \`\`\`
   3. Verify with: \`aws sts get-caller-identity\``,
    google: `**Google Cloud** (google provider detected)
   1. Run: \`gcloud auth application-default login\`
   2. A browser window will open — sign in with your Google account
   3. Verify with: \`gcloud auth application-default print-access-token\``,
    kubernetes: `**Kubernetes** (kubernetes provider detected)
   1. Ensure your kubeconfig is set up: \`kubectl cluster-info\`
   2. If using AKS: \`az aks get-credentials --resource-group <rg> --name <cluster>\`
   3. If using EKS: \`aws eks update-kubeconfig --name <cluster>\``,
    helm: `**Helm** (helm provider detected)
   Helm uses the same kubeconfig as kubectl — follow the Kubernetes steps above.`,
  };

  if (providers.length === 0) {
    return `No known cloud providers were detected in: ${workdir}

Supported providers: azurerm, aws, google, kubernetes, helm

Make sure your .tf files are in that directory and contain a \`required_providers\` block.`;
  }

  const steps = providers.map((p) => loginSteps[p] ?? `**${p}**: No specific login guidance available.`);

  return `# Authentication Setup for Terraform Workspace

Directory: ${workdir}
Detected providers: ${providers.join(", ")}

Please follow the steps below for each provider, then run \`tf_preflight\` to verify all credentials are working.

---

${steps.join("\n\n---\n\n")}

---

Once all steps are complete, run \`tf_preflight\` on your workspace to confirm everything is authenticated, then proceed with \`tf_plan\`.`;
}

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
