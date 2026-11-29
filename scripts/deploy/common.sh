# shellcheck shell=bash
# Shared by the deploy entrypoints: the tier scripts beside this file and each
# app's packages/<app>/scripts/deploy/deploy.sh. Not executable on its own; a
# caller with `set -euo pipefail` sources it and calls the functions as plain
# commands, never inside `if`, `&&` or `||`, so a failure stops the caller.

deploy_repo_root="$(CDPATH='' cd -P -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd -P)"

# Sets dry_run to --dry-run when every argument is --dry-run, or to empty when
# there are none; anything else prints the usage and exits 2. Callers pass it on as ${dry_run:+"$dry_run"}.
# shellcheck disable=SC2034 # dry_run is read by the caller.
parse_dry_run() {
  local usage="$1" argument
  shift
  dry_run=""
  for argument in "$@"; do
    case "$argument" in
      --dry-run) dry_run=--dry-run ;;
      -h | --help)
        echo "$usage"
        exit 0
        ;;
      *)
        echo "$usage" >&2
        exit 2
        ;;
    esac
  done
}

# The guard in deploy.ts refuses a dirty worktree too; checking first stops
# before a build that would be thrown away.
require_clean_checkout() {
  local changes
  # A git failure stops here rather than reading as a clean worktree.
  changes="$(git -C "$deploy_repo_root" status --porcelain --untracked-files=normal)" || return 1
  if [[ -n "$changes" ]]; then
    echo "Deploy only a committed, clean worktree: $deploy_repo_root" >&2
    return 1
  fi
}

# Prints one string value from a JSON file, or fails without printing the
# file's contents, which hold secrets.
read_deploy_secret() {
  bun -e '
    const [file, key] = process.argv.slice(-2);
    let value;
    try {
      value = JSON.parse(await Bun.file(file).text())[key];
    } catch {
      process.exit(1);
    }
    if (typeof value !== "string" || value === "") process.exit(1);
    process.stdout.write(value);
  ' "$1" "$2"
}

# The guard reads the scoped deploy token and account ID from
# CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID. CI sets both from the Actions
# secrets that Terraform copies from cloudflare_deploy_api_token and
# cloudflare_account_id in .secrets/prod/main.tfvars.json. Locally, with
# neither set, this exports the same two values from that file. Both set are
# kept; only one set is refused, so a token and an account from different
# places never pair up.
load_cloudflare_deploy_env() {
  local secrets_file="$deploy_repo_root/.secrets/prod/main.tfvars.json"
  local token account

  if [[ -n "${CLOUDFLARE_API_TOKEN:-}" && -n "${CLOUDFLARE_ACCOUNT_ID:-}" ]]; then
    echo "Using Cloudflare deploy credentials from CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID." >&2
    return 0
  fi
  if [[ -n "${CLOUDFLARE_API_TOKEN:-}" || -n "${CLOUDFLARE_ACCOUNT_ID:-}" ]]; then
    echo "Set both CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID, or neither to read them from .secrets/prod/main.tfvars.json." >&2
    return 1
  fi
  if [[ ! -f "$secrets_file" ]]; then
    echo "Missing .secrets/prod/main.tfvars.json: link .secrets to the a2f0.net folder of matrix-secrets, or set CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID." >&2
    return 1
  fi
  token="$(read_deploy_secret "$secrets_file" cloudflare_deploy_api_token)" || {
    echo "Set cloudflare_deploy_api_token in .secrets/prod/main.tfvars.json." >&2
    return 1
  }
  account="$(read_deploy_secret "$secrets_file" cloudflare_account_id)" || {
    echo "Set cloudflare_account_id in .secrets/prod/main.tfvars.json." >&2
    return 1
  }
  export CLOUDFLARE_API_TOKEN="$token" CLOUDFLARE_ACCOUNT_ID="$account"
  echo "Using Cloudflare deploy credentials from .secrets/prod/main.tfvars.json." >&2
}

# Builds run without Cloudflare credentials, as in CI; only the guard and the
# Wrangler it starts receive them. Leading NAME=VALUE arguments set variables
# for the command, as with env(1).
without_cloudflare_credentials() {
  env -u CLOUDFLARE_API_TOKEN -u CLOUDFLARE_ACCOUNT_ID \
    -u CLOUDFLARE_API_KEY -u CLOUDFLARE_EMAIL "$@"
}

# Publishes, or with --dry-run previews, one guarded target from
# scripts/deploy/deployPolicy.ts.
run_deploy_guard() {
  bun "$deploy_repo_root/scripts/deploy/deploy.ts" "$@"
}

# Runs one step of a tier deployment, timing it. A failed step stops the
# deployment and names itself.
deploy_step() {
  local label="$1" started="$SECONDS" status=0
  shift
  echo "==> $label"
  "$@" || status=$?
  if [[ "$status" -ne 0 ]]; then
    echo "Deployment stopped in [$label] (exit $status); later steps did not run." >&2
    exit "$status"
  fi
  echo "<== $label ($((SECONDS - started))s)"
}
