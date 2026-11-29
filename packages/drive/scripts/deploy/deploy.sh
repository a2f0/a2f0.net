#!/usr/bin/env bash
# Build Drive and publish it through the deploy guard to the drive Worker,
# which serves drive.a2f0.net. --dry-run builds and previews without
# publishing. Creating the Worker the first time is a separate bootstrap; see
# the package README's hosting notes.
#
# Usage: packages/drive/scripts/deploy/deploy.sh [--dry-run]

set -euo pipefail

PACKAGE_DIR="$(CDPATH='' cd -P -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd -P)"
# shellcheck source=scripts/deploy/common.sh
# shellcheck disable=SC1091
. "$PACKAGE_DIR/../../scripts/deploy/common.sh"

parse_dry_run 'Usage: packages/drive/scripts/deploy/deploy.sh [--dry-run]' "$@"

require_clean_checkout
load_cloudflare_deploy_env
cd "$PACKAGE_DIR"
without_cloudflare_credentials bun run build
run_deploy_guard drive ${dry_run:+"$dry_run"}
