#!/usr/bin/env bash
# Deploy every production app from this checkout, then smoke-test the hosts.
#
# Runs in order:
#   1. build    → every workspace at once with Turbo, as CI does
#   2. preview  → each target through the guard, publishing nothing
#   3. publish  → resume-prod (resume.a2f0.net), resume-redirect (a2f0.net),
#                 demo (demo.a2f0.net), and drive (drive.a2f0.net)
#   4. verify   → scripts/deploy/verifyDeployment.sh prod
#
# Nothing publishes until every app has built and previewed, so a failure in
# those steps leaves production as it was. Each publish runs the guard in
# scripts/deploy/deploy.ts, which repeats its preview and checks the live
# Worker first. --dry-run stops after the previews. Terraform owns the custom
# domains and runs separately (terraform/apply.sh). To deploy one app, use its
# packages/<app>/scripts/deploy/deploy.sh.
#
# Usage: scripts/deploy/deployProduction.sh [--dry-run]

set -euo pipefail

REPO_ROOT="$(CDPATH='' cd -P -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd -P)"
# shellcheck source=scripts/deploy/common.sh
# shellcheck disable=SC1091
. "$REPO_ROOT/scripts/deploy/common.sh"

parse_dry_run 'Usage: scripts/deploy/deployProduction.sh [--dry-run]' "$@"

# The guard targets, in CI's publishing order.
targets=(resume-prod website demo drive)

require_clean_checkout
load_cloudflare_deploy_env
cd "$REPO_ROOT"

deploy_step build without_cloudflare_credentials \
  RESUME_DEPLOY_TIER=production bun run build
for target in "${targets[@]}"; do
  deploy_step "preview $target" run_deploy_guard "$target" --dry-run
done

if [[ -n "$dry_run" ]]; then
  echo "Production preview finished; nothing was published."
  exit 0
fi

for target in "${targets[@]}"; do
  deploy_step "publish $target" run_deploy_guard "$target"
done
deploy_step verify without_cloudflare_credentials \
  "$REPO_ROOT/scripts/deploy/verifyDeployment.sh" prod
echo "Production deployment finished."
