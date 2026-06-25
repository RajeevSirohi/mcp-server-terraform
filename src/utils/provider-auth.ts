import { execFileSync, spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export interface ProviderAuthStatus {
  provider: string;
  displayName: string;
  authenticated: boolean;
  loginCommand: string;
  installNote?: string;
}

const PROVIDER_CONFIG: Record<string, {
  displayName: string;
  loginCommand: string;
  installNote: string;
  check: () => boolean;
}> = {
  azurerm: {
    displayName: "Azure (azurerm)",
    loginCommand: "az login",
    installNote: "Install Azure CLI: https://aka.ms/install-azure-cli",
    check: () => runCheck("az", ["account", "show"]),
  },
  aws: {
    displayName: "AWS (aws)",
    loginCommand: "aws configure  (or set AWS_ACCESS_KEY_ID + AWS_SECRET_ACCESS_KEY env vars)",
    installNote: "Install AWS CLI: https://docs.aws.amazon.com/cli/latest/userguide/install-cliv2.html",
    check: () => runCheck("aws", ["sts", "get-caller-identity"]),
  },
  google: {
    displayName: "Google Cloud (google)",
    loginCommand: "gcloud auth application-default login",
    installNote: "Install gcloud CLI: https://cloud.google.com/sdk/docs/install",
    check: () => runCheck("gcloud", ["auth", "application-default", "print-access-token"]),
  },
  kubernetes: {
    displayName: "Kubernetes (kubernetes)",
    loginCommand: "kubectl cluster-info  (ensure kubeconfig is set up)",
    installNote: "Install kubectl: https://kubernetes.io/docs/tasks/tools/",
    check: () => runCheck("kubectl", ["cluster-info"]),
  },
  helm: {
    displayName: "Helm (helm)",
    loginCommand: "kubectl cluster-info  (Helm uses the same kubeconfig as kubectl)",
    installNote: "Install Helm: https://helm.sh/docs/intro/install/",
    check: () => runCheck("kubectl", ["cluster-info"]),
  },
};

function runCheck(cmd: string, args: string[]): boolean {
  try {
    const result = spawnSync(cmd, args, { timeout: 5000, encoding: "utf8" });
    return result.status === 0;
  } catch {
    return false;
  }
}

export function detectProviders(workdir: string): string[] {
  const providers = new Set<string>();

  let files: string[];
  try {
    files = readdirSync(workdir).filter((f) => f.endsWith(".tf"));
  } catch {
    return [];
  }

  for (const file of files) {
    try {
      const content = readFileSync(join(workdir, file), "utf8");
      // Match: source = "hashicorp/azurerm" or 'hashicorp/aws' etc.
      const matches = content.matchAll(/source\s*=\s*["']hashicorp\/(\w+)['"]/g);
      for (const match of matches) {
        const provider = match[1].toLowerCase();
        if (PROVIDER_CONFIG[provider]) {
          providers.add(provider);
        }
      }
    } catch {
      // skip unreadable files
    }
  }

  return [...providers];
}

export function checkProviderAuth(workdir: string): ProviderAuthStatus[] {
  const providers = detectProviders(workdir);
  if (providers.length === 0) return [];

  return providers.map((provider) => {
    const config = PROVIDER_CONFIG[provider];
    const authenticated = config.check();
    return {
      provider,
      displayName: config.displayName,
      authenticated,
      loginCommand: config.loginCommand,
      installNote: config.installNote,
    };
  });
}

export function formatAuthError(statuses: ProviderAuthStatus[]): string {
  const failed = statuses.filter((s) => !s.authenticated);
  if (failed.length === 0) return "";

  const lines = [
    "⚠️  Authentication required before running Terraform.",
    "",
    "The following providers need credentials:",
    "",
  ];

  for (const s of failed) {
    lines.push(`  ${s.displayName}`);
    lines.push(`  Run this in your terminal:`);
    lines.push(`    ${s.loginCommand}`);
    if (s.installNote) {
      lines.push(`  (If the CLI is not installed: ${s.installNote})`);
    }
    lines.push("");
  }

  lines.push("Once authenticated, run this tool again.");
  return lines.join("\n");
}
