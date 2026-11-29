# Testing helpers

Test helpers that more than one app's suite uses, exported by path, for
example `@a2f0/testing/axe`. Only tests may import them; the architecture check
rejects an import from shipped code.

- `axe`: audits the current page with axe-core in a WebdriverIO spec.
- `favicons`: registers a spec checking that pages link and serve the rendered
  icons.
- `clickTrackingHarness`: shared Happy DOM setup, collector spy, and opt-out
  helpers for click-tracking unit tests.
- `clickTrackingProbe`: intercepts CT requests in a local browser preview, so a
  spec can assert that clicks send nothing.
- `printResumeProbe`: stubs `#resumePrintFrame` printing and checks the printed
  light-theme PDF in WebdriverIO specs.
- `searchMetadata`: checks the canonical URL, link previews, error page, and
  robots.txt that every app's metadata spec covers.
- `standaloneClickTracking`: registers the Bun unit suite for a standalone
  app's click tracking: the demo, Drive, and the resume run it.
- `themeColor`: waits for the single `meta[name="theme-color"]` tag to match
  the active theme color in WebdriverIO specs.

Each app's suite runs these; `bun run --cwd packages/testing compile`
typechecks them.
