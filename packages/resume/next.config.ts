export default {
  output: "export",
  transpilePackages: ["@a2f0/shared"],
  agentRules: false,
  // Without this, `next dev` still writes an AGENTS.md about security upgrades.
  experimental: { agentUpgrade: false },
  compiler: {
    styledComponents: true,
  },
  // Inlined into the server and browser bundles alike. lib/deployTier.ts
  // validates it as the pages render, so an unknown tier fails the build.
  env: {
    RESUME_DEPLOY_TIER: process.env.RESUME_DEPLOY_TIER ?? "",
  },
};
