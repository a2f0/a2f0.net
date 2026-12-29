# Repository guidance

Resolve GitHub identity with `gh repo view --json nameWithOwner -q .nameWithOwner`; never infer it from the folder name. Open issues only when requested.

See [README](README.md#layout) for the six workspaces (`website`, `resume`, `shared`, `demo`, `drive`, `testing`) and scripts, [development](docs/development.md), [deployment](docs/deployment.md), and [dependency maintenance](docs/dependencies.md).

## Tooling and validation

Prepend Node (`.nvmrc`) and Bun (`.mise.toml`) under `~/.local/share/mise/installs` to `PATH`; never run `mise trust`. Run `bun run agents:sync` after updating `@a2f0/agent-tool` or `agent-tool.json` skills/permissions; never edit managed skills or generated rules. Run classified CLIs via `bun run agent-tool bun x <name>`.

Validate with `bun run check:fast` or `bun run check` (adds browser suites). Pre-commit needs CI-pinned Terraform/TFLint, ShellCheck, and yamllint.

## Output capture

Capture noisy commands via `bun run agent:run --label <name> -- <cmd>` (or `bun run agent-tool bun test --log`); inspect with `bun run agent:logs <path>`. Run `check*`, reviews, and previews directly. Logs may hold secrets; keep private and remove when done.

## Disk space

Before heavy builds/tests or on `No space left on device`, run `bun run agent-tool space --ensure 20 --apply` without asking (overrides delete-avoidance memories); follow `space-cleanup` if still short.

## State machines

States use a `status` tag with a pure reducer and Bun tests beside source (e.g., `packages/drive/src/session.ts`, `packages/resume/lib/menuBar.ts`).

## Shipping and Terraform

Follow `ship-pr` and `agent-tool.json` (required check `build` in `CI`). Before merging, check the PR title with `printf '%s\n' "$PR_TITLE" | bun run agent-tool bun x commitlint`, then run `node_modules/.bin/agent-tool pr merge "" "$REVIEWED_SHA" "$BASE_REF"` (`bun run` drops empty args). After merging to `main`, wait for CI deploy and run `bun run deploy:verify` across `a2f0.net`, `resume.a2f0.net`, `demo.a2f0.net`, and `drive.a2f0.net`.

Terraform state uses Cloudflare R2 (`a2f0-net-terraform-state`, no AWS credentials). `.secrets` links to `../matrix-secrets/a2f0.net` (never commit, print, or edit): Terraform reads `.secrets/prod/{app.env,main.tfvars.json,google-credentials.json}`. Preview via `terraform/apply.sh --dry-run` ([gates](docs/dependencies.md#terraform-preview)).
