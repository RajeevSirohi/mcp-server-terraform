# Changelog

## [Unreleased]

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
