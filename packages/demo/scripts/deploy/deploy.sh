#!/usr/bin/env bash
# Publish the graffiti demo through the deploy guard to the demo Worker, which
# serves demo.a2f0.net. The guard builds the demo itself, with Cloudflare
# credentials removed, so its preview and the publish use the same dist/.
# --dry-run builds and previews without publishing.
#
# Usage: packages/demo/scripts/deploy/deploy.sh [--dry-run]

set -euo pipefail

PACKAGE_DIR="$(CDPATH='' cd -P -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd -P)"
# shellcheck source=scripts/deploy/common.sh
# shellcheck disable=SC1091
. "$PACKAGE_DIR/../../scripts/deploy/common.sh"

parse_dry_run 'Usage: packages/demo/scripts/deploy/deploy.sh [--dry-run]' "$@"

require_clean_checkout
load_cloudflare_deploy_env
cd "$PACKAGE_DIR"
run_deploy_guard demo ${dry_run:+"$dry_run"}
