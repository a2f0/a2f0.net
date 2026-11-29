import { afterEach, expect, test } from "bun:test";
import {
  chmod,
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { spawn } from "bun";

// The deploy entrypoints run from a copy of their layout. Stub bun, git and
// curl record each call, so no build, guard, or network request runs; bun -e
// (the secrets reader) goes to the real Bun. The minimal PATH also runs the
// scripts under the system bash, which is 3.2 on macOS.
const repository = resolve(import.meta.dir, "../..");
const APPS = ["resume", "website", "demo", "drive"] as const;
const SCRIPTS = [
  "scripts/deploy/common.sh",
  "scripts/deploy/deployProduction.sh",
  "scripts/deploy/deployStaging.sh",
  "scripts/deploy/verifyDeployment.sh",
  ...APPS.map((app) => `packages/${app}/scripts/deploy/deploy.sh`),
];
const SECRETS = JSON.stringify({
  cloudflare_account_id: "file-account",
  cloudflare_api_token: "terraform-token",
  cloudflare_deploy_api_token: "file-token",
});
const OK = "HTTP/2 200\r\ncontent-type: text/html\r\n\r\n";
const NOINDEX = "HTTP/2 200\r\nx-robots-tag: noindex, nofollow\r\n\r\n";
const PROD_HOSTS = [
  "resume.a2f0.net",
  "a2f0.net",
  "demo.a2f0.net",
  "drive.a2f0.net",
];

const STUBS = {
  bun: `#!/bin/sh
if [ "$1" = -e ]; then exec "$REAL_BUN" "$@"; fi
directory=\${PWD#"$FIXTURE"}
directory=\${directory#/}
arguments=$(printf '%s' "$*" | sed "s|$FIXTURE/||g")
printf '%s\\n' "\${directory:-.}|$arguments|\${CLOUDFLARE_API_TOKEN-unset}|\${CLOUDFLARE_ACCOUNT_ID-unset}|\${RESUME_DEPLOY_TIER-unset}" >> "$CALLS"
[ "$arguments" != "\${FAIL_ON-}" ] || exit 1
`,
  git: `#!/bin/sh
[ -z "\${GIT_BROKEN-}" ] || { echo 'fatal: not a git repository' >&2; exit 128; }
[ -z "\${DIRTY-}" ] || echo ' M changed.ts'
`,
  curl: `#!/bin/sh
for url; do :; done
printf 'curl|%s|%s\\n' "$url" "\${CLOUDFLARE_API_TOKEN-unset}" >> "$CALLS"
host=\${url#https://}
host=\${host%/}
[ -f "$RESPONSES/$host" ] || { echo 'curl: (7) Failed to connect' >&2; exit 7; }
cat "$RESPONSES/$host"
`,
};

const cleanup: string[] = [];
afterEach(async () => {
  for (const directory of cleanup.splice(0))
    await rm(directory, { recursive: true, force: true });
});

async function fixture({
  secrets = SECRETS as string | null,
  responses = {} as Record<string, string>,
} = {}) {
  const root = await realpath(
    await mkdtemp(resolve(tmpdir(), "a2f0-deploy-scripts-")),
  );
  cleanup.push(root);
  for (const script of SCRIPTS) {
    const target = resolve(root, script);
    await mkdir(dirname(target), { recursive: true });
    await copyFile(resolve(repository, script), target);
    // Keep the checked-in mode: the tier scripts execute the app scripts.
    await chmod(target, (await stat(resolve(repository, script))).mode);
  }
  if (secrets !== null) {
    await mkdir(resolve(root, ".secrets/prod"), { recursive: true });
    await writeFile(resolve(root, ".secrets/prod/main.tfvars.json"), secrets);
  }
  const bin = resolve(root, "bin");
  await mkdir(bin);
  for (const [name, body] of Object.entries(STUBS)) {
    await writeFile(resolve(bin, name), body);
    await chmod(resolve(bin, name), 0o755);
  }
  const responseDirectory = resolve(root, "responses");
  await mkdir(responseDirectory);
  for (const [host, body] of Object.entries(responses))
    await writeFile(resolve(responseDirectory, host), body);
  const calls = resolve(root, "calls");
  await writeFile(calls, "");

  return async (
    script: string,
    args: string[] = [],
    env: Record<string, string> = {},
  ) => {
    // Never inherit the developer's environment, which may hold real
    // Cloudflare credentials.
    const child = spawn([resolve(root, script), ...args], {
      cwd: root,
      env: {
        PATH: `${bin}:/usr/bin:/bin`,
        HOME: root,
        CALLS: calls,
        FIXTURE: root,
        REAL_BUN: process.execPath,
        RESPONSES: responseDirectory,
        ...env,
      },
      stdout: "pipe",
      stderr: "pipe",
    });
    const [stdout, stderr, status] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
      child.exited,
    ]);
    const recorded = (await readFile(calls, "utf8")).split("\n");
    return { status, stdout, stderr, calls: recorded.filter(Boolean) };
  };
}

const build = (app: string, tier = "unset") =>
  `packages/${app}|run build|unset|unset|${tier}`;
const guard = (
  app: string,
  target: string,
  dryRun = false,
  token = "file-token",
  account = "file-account",
) =>
  `packages/${app}|scripts/deploy/deploy.ts ${target}${dryRun ? " --dry-run" : ""}|${token}|${account}|unset`;

test("each app builds without Cloudflare credentials and hands them only to the guard", async () => {
  const cases = [
    {
      script: "resume",
      args: ["staging"],
      calls: [build("resume", "staging"), guard("resume", "resume-staging")],
    },
    {
      script: "resume",
      args: ["prod", "--dry-run"],
      calls: [
        build("resume", "production"),
        guard("resume", "resume-prod", true),
      ],
    },
    {
      script: "website",
      args: [],
      calls: [build("website"), guard("website", "website")],
    },
    {
      script: "drive",
      args: ["--dry-run"],
      calls: [build("drive"), guard("drive", "drive", true)],
    },
    // The guard builds the demo itself, with credentials removed.
    { script: "demo", args: [], calls: [guard("demo", "demo")] },
  ];
  for (const { script, args, calls } of cases) {
    const run = await fixture();
    const result = await run(
      `packages/${script}/scripts/deploy/deploy.sh`,
      args,
    );
    expect(result.stderr).toContain(
      "Using Cloudflare deploy credentials from .secrets/prod/main.tfvars.json.",
    );
    expect(result.calls).toEqual(calls);
    expect(result.status).toBe(0);
  }
});

test("credentials set in the environment win, but only as a pair", async () => {
  const run = await fixture();
  const both = await run("packages/demo/scripts/deploy/deploy.sh", [], {
    CLOUDFLARE_API_TOKEN: "env-token",
    CLOUDFLARE_ACCOUNT_ID: "env-account",
  });
  expect(both.calls).toEqual([
    guard("demo", "demo", false, "env-token", "env-account"),
  ]);
  expect(both.status).toBe(0);

  const halves: Record<string, string>[] = [
    { CLOUDFLARE_API_TOKEN: "env-token" },
    { CLOUDFLARE_ACCOUNT_ID: "env-account" },
  ];
  for (const env of halves) {
    const run = await fixture();
    const result = await run(
      "packages/website/scripts/deploy/deploy.sh",
      [],
      env,
    );
    expect(result.stderr).toContain(
      "Set both CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID",
    );
    expect(result.calls).toEqual([]);
    expect(result.status).not.toBe(0);
  }
});

test("missing or unreadable secrets stop before building, without printing them", async () => {
  const cases = [
    { secrets: null, message: "Missing .secrets/prod/main.tfvars.json" },
    {
      secrets: JSON.stringify({ cloudflare_account_id: "file-account" }),
      message: "Set cloudflare_deploy_api_token",
    },
    {
      secrets: JSON.stringify({ cloudflare_deploy_api_token: "file-token" }),
      message: "Set cloudflare_account_id",
    },
    {
      secrets: '{"cloudflare_deploy_api_token": "leaked-value",',
      message: "Set cloudflare_deploy_api_token",
    },
  ];
  for (const { secrets, message } of cases) {
    const run = await fixture({ secrets });
    const result = await run("packages/drive/scripts/deploy/deploy.sh");
    expect(result.stderr).toContain(message);
    expect(result.stdout + result.stderr).not.toContain("leaked-value");
    expect(result.calls).toEqual([]);
    expect(result.status).not.toBe(0);
  }
});

test("a dirty or unreadable checkout stops before building", async () => {
  for (const [env, message] of [
    [{ DIRTY: "1" }, "Deploy only a committed, clean worktree"],
    // A failing git must not read as a clean worktree.
    [{ GIT_BROKEN: "1" }, "fatal: not a git repository"],
  ] as const) {
    for (const script of [
      "packages/website/scripts/deploy/deploy.sh",
      "scripts/deploy/deployProduction.sh",
    ]) {
      const run = await fixture();
      const result = await run(script, [], env);
      expect(result.stderr).toContain(message);
      expect(result.calls).toEqual([]);
      expect(result.status).not.toBe(0);
    }
  }
});

test("entrypoints accept only their documented arguments", async () => {
  const run = await fixture();
  for (const [script, args] of [
    ["packages/resume/scripts/deploy/deploy.sh", []],
    ["packages/resume/scripts/deploy/deploy.sh", ["production"]],
    ["packages/resume/scripts/deploy/deploy.sh", ["prod", "--force"]],
    ["packages/website/scripts/deploy/deploy.sh", ["prod"]],
    ["scripts/deploy/deployProduction.sh", ["--skip-build"]],
    ["scripts/deploy/deployStaging.sh", ["staging"]],
    ["scripts/deploy/verifyDeployment.sh", ["production"]],
    ["scripts/deploy/verifyDeployment.sh", ["prod", "staging"]],
  ] as const) {
    const result = await run(script, [...args]);
    expect(result.stderr).toStartWith("Usage: ");
    expect(result.status).toBe(2);
  }
  const help = await run("scripts/deploy/deployProduction.sh", ["--help"]);
  expect(help.stdout).toBe(
    "Usage: scripts/deploy/deployProduction.sh [--dry-run]\n",
  );
  expect(help.status).toBe(0);
  // The fixture's call log is shared: nothing was built, published or fetched.
  expect(help.calls).toEqual([]);
});

// The production script builds every workspace from the root, as CI does,
// then previews every target before publishing any.
const PROD_TARGETS = ["resume-prod", "website", "demo", "drive"];
const ROOT_BUILD = ".|run build|unset|unset|production";
const rootGuard = (target: string, dryRun = false) =>
  `.|scripts/deploy/deploy.ts ${target}${dryRun ? " --dry-run" : ""}|file-token|file-account|unset`;
const PROD_PREVIEWS = [
  ROOT_BUILD,
  ...PROD_TARGETS.map((target) => rootGuard(target, true)),
];

test("the production deployment builds and previews everything before publishing, then verifies", async () => {
  const responses = Object.fromEntries(PROD_HOSTS.map((host) => [host, OK]));
  const deploy = await (await fixture({ responses }))(
    "scripts/deploy/deployProduction.sh",
  );
  expect(deploy.calls).toEqual([
    ...PROD_PREVIEWS,
    ...PROD_TARGETS.map((target) => rootGuard(target)),
    // Verification runs without the credentials the guard received.
    ...PROD_HOSTS.map((host) => `curl|https://${host}/|unset`),
  ]);
  expect(deploy.stdout).toContain("Production deployment finished.");
  expect(deploy.status).toBe(0);

  const preview = await (await fixture({ responses }))(
    "scripts/deploy/deployProduction.sh",
    ["--dry-run"],
  );
  expect(preview.calls).toEqual(PROD_PREVIEWS);
  expect(preview.stdout).toContain(
    "Production preview finished; nothing was published.",
  );
  expect(preview.status).toBe(0);
});

test("a failed step stops the production deployment and names itself", async () => {
  const cases = [
    // A failed build or preview publishes nothing.
    { failOn: "run build", step: "build", calls: [ROOT_BUILD] },
    {
      failOn: "scripts/deploy/deploy.ts drive --dry-run",
      step: "preview drive",
      calls: PROD_PREVIEWS,
    },
    {
      failOn: "scripts/deploy/deploy.ts website",
      step: "publish website",
      calls: [...PROD_PREVIEWS, rootGuard("resume-prod"), rootGuard("website")],
    },
  ];
  for (const { failOn, step, calls } of cases) {
    const run = await fixture();
    const result = await run("scripts/deploy/deployProduction.sh", [], {
      FAIL_ON: failOn,
    });
    expect(result.calls).toEqual(calls);
    expect(result.stderr).toContain(
      `Deployment stopped in [${step}] (exit 1); later steps did not run.`,
    );
    expect(result.status).toBe(1);
  }
});

test("the staging deployment publishes the staging resume, then verifies it", async () => {
  const responses = { "staging.a2f0.net": NOINDEX };
  const deploy = await (await fixture({ responses }))(
    "scripts/deploy/deployStaging.sh",
  );
  expect(deploy.calls).toEqual([
    build("resume", "staging"),
    guard("resume", "resume-staging"),
    "curl|https://staging.a2f0.net/|unset",
  ]);
  expect(deploy.status).toBe(0);

  const preview = await (await fixture({ responses }))(
    "scripts/deploy/deployStaging.sh",
    ["--dry-run"],
  );
  expect(preview.calls).toEqual([
    build("resume", "staging"),
    guard("resume", "resume-staging", true),
  ]);
  expect(preview.status).toBe(0);
});

test("verification checks every host's final answer and search rules", async () => {
  const verify = async (tier: string, responses: Record<string, string>) =>
    (await fixture({ responses }))("scripts/deploy/verifyDeployment.sh", [
      tier,
    ]);
  const prod = (host: string, body: string | null) =>
    Object.fromEntries(
      PROD_HOSTS.flatMap((name) =>
        name !== host ? [[name, OK]] : body === null ? [] : [[name, body]],
      ),
    );

  const passed = await verify("prod", prod("a2f0.net", OK));
  expect(passed.stdout).toContain("All 4 prod hosts passed verification.");
  expect(passed.calls).toHaveLength(4);
  expect(passed.status).toBe(0);

  // curl keeps a retried attempt's headers; only the last response counts.
  const retried = await verify(
    "prod",
    prod("demo.a2f0.net", `HTTP/2 503\r\n\r\n${OK}`),
  );
  expect(retried.status).toBe(0);

  for (const [host, body, message] of [
    [
      "a2f0.net",
      "HTTP/2 301\r\nlocation: https://resume.a2f0.net/\r\n\r\n",
      "FAIL: https://a2f0.net/ answered 301, not 200.",
    ],
    [
      "resume.a2f0.net",
      NOINDEX,
      "FAIL: https://resume.a2f0.net/ asks to be left out of search.",
    ],
    ["drive.a2f0.net", null, "FAIL: https://drive.a2f0.net/ did not respond."],
  ] as const) {
    const failed = await verify("prod", prod(host, body));
    expect(failed.stderr).toContain(message);
    expect(failed.stderr).toContain("1 of 4 prod hosts failed verification.");
    // A failure does not hide the other hosts' results.
    expect(failed.calls).toHaveLength(4);
    expect(failed.status).toBe(1);
  }

  // Staging needs both directives, in any spelling of the header.
  for (const robots of [
    "x-robots-tag: noindex, nofollow",
    "X-Robots-Tag: nofollow,noindex",
  ]) {
    const body = `HTTP/2 200\r\n${robots}\r\n\r\n`;
    expect((await verify("staging", { "staging.a2f0.net": body })).status).toBe(
      0,
    );
  }
  for (const body of [OK, "HTTP/2 200\r\nx-robots-tag: noindex\r\n\r\n"]) {
    const indexable = await verify("staging", { "staging.a2f0.net": body });
    expect(indexable.stderr).toContain(
      "FAIL: https://staging.a2f0.net/ lacks X-Robots-Tag: noindex, nofollow.",
    );
    expect(indexable.status).toBe(1);
  }
});
