#!/usr/bin/env bash
# Build the resume for one tier and publish it through the deploy guard:
#   staging → resume-staging Worker (staging.a2f0.net), kept out of search
#   prod    → resume-prod Worker    (resume.a2f0.net)
# --dry-run builds and previews without publishing. The guard refuses either
# tier's export for the other (docs/deployment.md#search-indexing).
#
# Usage: packages/resume/scripts/deploy/deploy.sh <staging|prod> [--dry-run]

set -euo pipefail

PACKAGE_DIR="$(CDPATH='' cd -P -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd -P)"
# shellcheck source=scripts/deploy/common.sh
# shellcheck disable=SC1091
. "$PACKAGE_DIR/../../scripts/deploy/common.sh"

usage='Usage: packages/resume/scripts/deploy/deploy.sh <staging|prod> [--dry-run]'
case "${1:-}" in
  staging) build_tier=staging ;;
  prod) build_tier=production ;;
  -h | --help)
    echo "$usage"
    exit 0
    ;;
  *)
    echo "$usage" >&2
    exit 2
    ;;
esac
tier="$1"
shift
parse_dry_run "$usage" "$@"

require_clean_checkout
load_cloudflare_deploy_env
cd "$PACKAGE_DIR"
without_cloudflare_credentials RESUME_DEPLOY_TIER="$build_tier" bun run build
run_deploy_guard "resume-$tier" ${dry_run:+"$dry_run"}
