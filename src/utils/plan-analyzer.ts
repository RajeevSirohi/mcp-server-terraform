import { runTerraform } from "./terraform-runner.js";

// Static monthly cost estimates for always-on resources that commonly cause
// bill shock when left running. Rough on-demand US-region figures — the point
// is the warning, not billing precision.
const COSTLY_RESOURCES: Record<string, string> = {
  aws_nat_gateway: "~$32/month + data processing",
  aws_lb: "~$16/month + LCU charges",
  aws_alb: "~$16/month + LCU charges",
  aws_elb: "~$18/month",
  aws_eks_cluster: "~$73/month (control plane alone)",
  aws_db_instance: "~$12+/month (instance-size dependent)",
  aws_rds_cluster: "~$40+/month",
  aws_elasticache_cluster: "~$12+/month",
  aws_elasticache_replication_group: "~$25+/month",
  aws_redshift_cluster: "~$180+/month",
  aws_msk_cluster: "~$150+/month",
  aws_directory_service_directory: "~$70+/month",
  azurerm_kubernetes_cluster: "~$73/month (standard tier control plane)",
  azurerm_application_gateway: "~$180+/month",
  azurerm_firewall: "~$900+/month",
  azurerm_mssql_database: "~$15+/month (tier dependent)",
  azurerm_postgresql_flexible_server: "~$15+/month",
  azurerm_nat_gateway: "~$32/month + data processing",
  google_container_cluster: "~$73/month (control plane, non-autopilot)",
  google_sql_database_instance: "~$10+/month",
};

export interface ResourceChange {
  address: string;
  type: string;
  actions: string[]; // e.g. ["create"], ["delete"], ["delete", "create"] = replace
}

export interface PlanSummary {
  create: number;
  update: number;
  delete: number;
  replace: number;
  destroyed: string[]; // addresses being deleted or replaced
  expensive: { address: string; note: string }[];
}

export function parseResourceChanges(showJson: string): ResourceChange[] {
  let parsed: { resource_changes?: unknown[] };
  try {
    parsed = JSON.parse(showJson);
  } catch {
    return [];
  }
  const changes = parsed.resource_changes ?? [];
  return changes
    .map((c) => {
      const rc = c as { address?: string; type?: string; change?: { actions?: string[] } };
      return {
        address: rc.address ?? "",
        type: rc.type ?? "",
        actions: rc.change?.actions ?? [],
      };
    })
    .filter((c) => c.address);
}

export function summarizeChanges(changes: ResourceChange[]): PlanSummary {
  const summary: PlanSummary = {
    create: 0,
    update: 0,
    delete: 0,
    replace: 0,
    destroyed: [],
    expensive: [],
  };

  for (const c of changes) {
    const isReplace = c.actions.includes("create") && c.actions.includes("delete");
    if (isReplace) {
      summary.replace++;
      summary.destroyed.push(c.address);
    } else if (c.actions.includes("delete")) {
      summary.delete++;
      summary.destroyed.push(c.address);
    } else if (c.actions.includes("create")) {
      summary.create++;
    } else if (c.actions.includes("update")) {
      summary.update++;
    }

    // Flag expensive resources being created (or replaced — still ends up running)
    if (c.actions.includes("create") && COSTLY_RESOURCES[c.type]) {
      summary.expensive.push({ address: c.address, note: COSTLY_RESOURCES[c.type] });
    }
  }

  return summary;
}

export function formatSummary(summary: PlanSummary): string {
  const lines = [
    "── Plan Summary ──",
    `+ ${summary.create} create, ~ ${summary.update} update, - ${summary.delete} destroy, ± ${summary.replace} replace`,
  ];

  if (summary.destroyed.length > 0) {
    lines.push("");
    lines.push("🔥 DESTRUCTIVE — these resources will be destroyed:");
    for (const addr of summary.destroyed) {
      lines.push(`   - ${addr}`);
    }
  }

  if (summary.expensive.length > 0) {
    lines.push("");
    lines.push("💸 EXPENSIVE — always-on resources being created:");
    for (const e of summary.expensive) {
      lines.push(`   ⚠ ${e.address} (${e.note} if left running)`);
    }
    lines.push("   Remember to tf_destroy when you're done experimenting.");
  }

  return lines.join("\n");
}

// Runs `terraform show -json <planFile>` and returns the formatted summary.
// Returns empty string if analysis fails — the human-readable plan text is
// still shown, so analysis failure should never block the tool.
export function analyzePlanFile(workdir: string, planFile: string): string {
  try {
    const { stdout } = runTerraform({
      workdir,
      args: ["show", "-json", planFile],
    });
    const changes = parseResourceChanges(stdout);
    if (changes.length === 0) return "";
    return formatSummary(summarizeChanges(changes));
  } catch {
    return "";
  }
}
