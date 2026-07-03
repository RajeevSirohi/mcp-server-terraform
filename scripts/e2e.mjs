// End-to-end smoke test: exercises the compiled tool handlers against a real
// terraform binary using a null_resource workspace. Requires terraform on PATH.
// Run: node scripts/e2e.mjs
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const { tfInit } = await import("../dist/tools/tf-init.js");
const { tfValidate } = await import("../dist/tools/tf-validate.js");
const { tfPlan } = await import("../dist/tools/tf-plan.js");
const { tfApply } = await import("../dist/tools/tf-apply.js");
const { tfDrift } = await import("../dist/tools/tf-drift.js");
const { tfOutput } = await import("../dist/tools/tf-output.js");
const { tfDestroy } = await import("../dist/tools/tf-destroy.js");

const workdir = mkdtempSync(join(tmpdir(), "tf-e2e-"));
let failed = false;

function check(step, result, mustContain) {
  const text = result.content[0].text;
  if (mustContain && !text.includes(mustContain)) {
    console.error(`✗ ${step}: expected output to contain "${mustContain}"\n--- got ---\n${text}\n---`);
    failed = true;
  } else {
    console.log(`✓ ${step}`);
  }
}

try {
  writeFileSync(join(workdir, "main.tf"), `
terraform {
  required_providers {
    null = { source = "hashicorp/null", version = "~> 3.0" }
  }
}
resource "null_resource" "hello" {
  triggers = { message = "e2e" }
}
output "message" {
  value = null_resource.hello.triggers.message
}
`);

  check("init", await tfInit({ workdir }), "successfully initialized");
  check("validate", await tfValidate({ workdir }), "Success");
  check("plan shows summary", await tfPlan({ workdir }), "Plan Summary");
  check("apply preview gates", await tfApply({ workdir }), "confirmed=true");
  check("apply confirmed", await tfApply({ workdir, confirmed: true }), "Apply complete");
  check("output", await tfOutput({ workdir }), "e2e");
  check("no drift", await tfDrift({ workdir }), "No drift");
  check(
    "destroy preview gates",
    await tfDestroy({ workdir }),
    "confirmed=true"
  );
  check(
    "destroy confirmed",
    await tfDestroy({ workdir, confirmed: true }),
    "Destroy complete"
  );
} catch (err) {
  console.error("✗ e2e crashed:", err);
  failed = true;
} finally {
  try { rmSync(workdir, { recursive: true, force: true }); } catch { /* ignore */ }
}

process.exit(failed ? 1 : 0);
