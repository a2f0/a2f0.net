import { expect, test } from "bun:test";
import {
  applyOptOutSignal,
  OPT_OUT_SIGNALS,
  setupClickTrackingHarness,
} from "./clickTrackingHarness";

type StartClickTracking = () => (() => void) | undefined;

/** A standalone app and the tracking entrypoint its browser bundle calls. */
export interface StandaloneApp {
  /** The CT app dimension, also the subdomain of a2f0.net it serves. */
  app: string;
  /**
   * Imports the tracking module, as `() => import("./clickTracking")`. The
   * suite imports it once the first test has set up a production build's
   * page that allows tracking, so tracking the import itself started fails
   * the inert-import test, which runs first.
   */
  load: () => Promise<{ startClickTracking: StartClickTracking }>;
}

const PRIVATE_CONTROLS_HTML =
  '<a href="/private-file?token=secret" aria-label="Download private file" title="private file title" id="private-file-id" name="private-file-name">Private file</a><button aria-label="Rename private folder" title="private folder title" id="private-folder-id" name="private-folder-name">Private title</button><input value="recovery words"><textarea>Secret note</textarea><select><option>Private folder</option></select><div contenteditable="true">Secret note</div><div data-ct-ignore><button>Hidden action</button></div>';

/**
 * Registers the privacy suite every standalone app's click tracking must pass:
 * inert imports, the exact production origin, fixed dimensions without
 * private content, honoured opt-outs, excluded fields, and clean remounts.
 */
export const testStandaloneClickTracking = ({ app, load }: StandaloneApp) => {
  const host = `${app}.a2f0.net`;
  let startClickTracking: StartClickTracking | undefined;
  const start = () => {
    if (!startClickTracking)
      throw new Error("The tracking module is not loaded");
    return startClickTracking();
  };

  const harness = setupClickTrackingHarness({
    originUrl: `https://${host}/`,
    pageUrl: `https://${host}/private?secret=value#private`,
    onBeforeEach: async () => {
      document.body.innerHTML = PRIVATE_CONTROLS_HTML;
      startClickTracking ??= (await load()).startClickTracking;
    },
  });

  function click(selector: string) {
    const target = document.querySelector(selector);
    if (!target) throw new Error(`Missing test control: ${selector}`);
    harness.click(target, { preventDefault: true });
  }

  test("imports stay inert until explicit standalone initialization", async () => {
    click("button");
    await harness.flush();
    expect(harness.send).not.toHaveBeenCalled();
    harness.stop = start();
    click("button");
    await harness.flush();
    expect(harness.batch().events).toHaveLength(1);
  });

  test("only a production build on the exact standalone HTTPS origin starts", async () => {
    for (const environment of ["test", "development"]) {
      Object.assign(process.env, { NODE_ENV: environment });
      expect(start()).toBeUndefined();
    }
    Object.assign(process.env, { NODE_ENV: "production" });
    for (const origin of [
      "http://localhost:4000",
      "https://a2f0.net",
      "https://staging.a2f0.net",
      `http://${host}`,
      `https://${host}:444`,
      `https://${host}.example.com`,
    ]) {
      window.location.href = origin;
      expect(start()).toBeUndefined();
    }
    click("button");
    await harness.flush();
    expect(harness.send).not.toHaveBeenCalled();
  });

  test("GPC override captures real controls with fixed dimensions and no private content", async () => {
    harness.stop = start();
    click("a");
    click("button");
    await harness.flush();
    const sent = harness.batch();
    expect(sent).toMatchObject({ site: "a2f0-net", environment: "production" });
    expect(sent.events).toHaveLength(2);
    for (const [index, target] of ["a", "button"].entries()) {
      expect(sent.events[index]).toMatchObject({
        app,
        page: "/",
        target,
        label: null,
      });
      expect(Object.keys(sent.events[index]).sort()).toEqual([
        "app",
        "id",
        "label",
        "page",
        "target",
        "timestamp",
      ]);
    }
    expect(JSON.stringify(sent)).not.toMatch(
      /private|secret|recovery|token|file/i,
    );
  });

  test.each([...OPT_OUT_SIGNALS])(
    "%s still prevents collection",
    async (signal) => {
      applyOptOutSignal(signal);
      harness.stop = start();
      click("button");
      await harness.flush();
      expect(harness.send).not.toHaveBeenCalled();
    },
  );

  test("editable fields, ignored descendants, and synthetic clicks are excluded", async () => {
    harness.stop = start();
    for (const selector of [
      "input",
      "textarea",
      "select",
      "[contenteditable]",
      "[data-ct-ignore] button",
    ])
      click(selector);
    document.body.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await harness.flush();
    expect(harness.send).not.toHaveBeenCalled();
    click("button");
    await harness.flush();
    expect(harness.batch().events).toHaveLength(1);
  });

  test("cleanup drops pending clicks and remounting installs one listener", async () => {
    harness.stop = start();
    click("button");
    harness.stop?.();
    harness.stop = start();
    click("button");
    await harness.flush();
    expect(harness.batch().events).toHaveLength(1);
    harness.stop?.();
    click("button");
    await harness.flush();
    expect(harness.send).toHaveBeenCalledTimes(1);
  });
};
