#!/usr/bin/env bash
# Deploy the staging tier from this checkout, as CI does for the staging
# branch, then smoke-test it. Staging is the resume alone, built so that every
# response stays out of search.
#
# Runs in order:
#   1. resume → resume-staging Worker (staging.a2f0.net)
#   2. verify → scripts/deploy/verifyDeployment.sh staging
#
# --dry-run builds and previews without publishing or verifying.
#
# Usage: scripts/deploy/deployStaging.sh [--dry-run]

set -euo pipefail

REPO_ROOT="$(CDPATH='' cd -P -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd -P)"
# shellcheck source=scripts/deploy/common.sh
# shellcheck disable=SC1091
. "$REPO_ROOT/scripts/deploy/common.sh"

parse_dry_run 'Usage: scripts/deploy/deployStaging.sh [--dry-run]' "$@"

# The resume's script checks the worktree and credentials before building.
deploy_step resume "$REPO_ROOT/packages/resume/scripts/deploy/deploy.sh" staging ${dry_run:+"$dry_run"}

if [[ -n "$dry_run" ]]; then
  echo "Staging preview finished; nothing was published."
else
  deploy_step verify without_cloudflare_credentials \
    "$REPO_ROOT/scripts/deploy/verifyDeployment.sh" staging
  echo "Staging deployment finished."
fi
