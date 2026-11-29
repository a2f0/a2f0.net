#!/usr/bin/env bash
# Build the apex website and publish it through the deploy guard to the
# resume-redirect Worker, which serves a2f0.net. --dry-run builds and previews
# without publishing.
#
# Usage: packages/website/scripts/deploy/deploy.sh [--dry-run]

set -euo pipefail

PACKAGE_DIR="$(CDPATH='' cd -P -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd -P)"
# shellcheck source=scripts/deploy/common.sh
# shellcheck disable=SC1091
. "$PACKAGE_DIR/../../scripts/deploy/common.sh"

parse_dry_run 'Usage: packages/website/scripts/deploy/deploy.sh [--dry-run]' "$@"

require_clean_checkout
load_cloudflare_deploy_env
cd "$PACKAGE_DIR"
without_cloudflare_credentials bun run build
run_deploy_guard website ${dry_run:+"$dry_run"}
