#!/usr/bin/env bash
# Deploy every production app from this checkout, as CI does for main, then
# smoke-test the hosts.
#
# Runs in order:
#   1. resume  → resume-prod Worker     (resume.a2f0.net)
#   2. website → resume-redirect Worker (a2f0.net)
#   3. demo    → demo Worker            (demo.a2f0.net)
#   4. drive   → drive Worker           (drive.a2f0.net)
#   5. verify  → scripts/deploy/verifyDeployment.sh prod
#
# Each app step is that package's scripts/deploy/deploy.sh: it builds the app,
# then publishes through the guard in scripts/deploy/deploy.ts, which previews
# the exact assets and checks the live Worker first. --dry-run builds and
# previews every app without publishing or verifying. Terraform owns the
# custom domains and runs separately (terraform/apply.sh).
#
# Usage: scripts/deploy/deployProduction.sh [--dry-run]

set -euo pipefail

REPO_ROOT="$(CDPATH='' cd -P -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd -P)"
# shellcheck source=scripts/deploy/common.sh
# shellcheck disable=SC1091
. "$REPO_ROOT/scripts/deploy/common.sh"

parse_dry_run 'Usage: scripts/deploy/deployProduction.sh [--dry-run]' "$@"

# Check the checkout and credentials once, before the first build.
require_clean_checkout
load_cloudflare_deploy_env

deploy_step resume "$REPO_ROOT/packages/resume/scripts/deploy/deploy.sh" prod ${dry_run:+"$dry_run"}
deploy_step website "$REPO_ROOT/packages/website/scripts/deploy/deploy.sh" ${dry_run:+"$dry_run"}
deploy_step demo "$REPO_ROOT/packages/demo/scripts/deploy/deploy.sh" ${dry_run:+"$dry_run"}
deploy_step drive "$REPO_ROOT/packages/drive/scripts/deploy/deploy.sh" ${dry_run:+"$dry_run"}

if [[ -n "$dry_run" ]]; then
  echo "Production preview finished; nothing was published."
else
  deploy_step verify without_cloudflare_credentials \
    "$REPO_ROOT/scripts/deploy/verifyDeployment.sh" prod
  echo "Production deployment finished."
fi
