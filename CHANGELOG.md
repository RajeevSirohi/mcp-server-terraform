# Changelog

## [0.2.0] - Unreleased

### Added
- **Plan risk & cost summary** — every plan and apply preview is analyzed via
  `terraform show -json`; destroyed resources are called out and expensive
  always-on resources (NAT gateways, load balancers, EKS/AKS/GKE, RDS,
  Azure Firewall, etc.) are flagged with rough monthly costs
- `tf_drift` — detect resources changed outside Terraform (refresh-only plan)
- `tf_resource` — import, taint, untaint, refresh operations
- Audit logging via `AUDIT_LOG_PATH` (JSON lines, var values redacted)
- GitHub Actions CI: build/test matrix (node 18/20/22, ubuntu + windows) and
  e2e smoke test against a real terraform binary
- npm publish workflow on version tags

### Fixed
- Removed hardcoded Windows paths from package.json scripts

## [0.1.0]

### Added
- `tf_init` — initialize Terraform working directory
- `tf_validate` — validate configuration syntax
- `tf_plan` — run plan and return human-readable diff
- `tf_apply` — apply with two-step confirmation flow
- `tf_destroy` — destroy with two-step confirmation flow
- `tf_output` — read output values from state
- `tf_state` — list, show, move, remove state entries
- `tf_workspace` — list, show, select, create workspaces
- `/tf-diagnose` prompt for systematic failure diagnosis
- Safety modes via `ALLOW_ONLY_READONLY_TOOLS`, `ALLOW_ONLY_NON_DESTRUCTIVE_TOOLS`, `ALLOWED_TOOLS`
- Dangerous flag blocking (`-chdir`, inline `-backend-config` secrets)
