import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  type Mock,
  spyOn,
} from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

/** Privacy signals that must keep click tracking disabled even when GPC is overridden. */
export const OPT_OUT_SIGNALS = [
  "webdriver",
  "doNotTrack",
  "extension",
  "local",
] as const;

export type OptOutSignal = (typeof OPT_OUT_SIGNALS)[number];

/** Activates one opt-out signal in the Happy DOM test environment. */
export function applyOptOutSignal(signal: OptOutSignal) {
  if (signal === "webdriver" || signal === "doNotTrack") {
    Object.defineProperty(navigator, signal, {
      configurable: true,
      value: signal === "webdriver" ? true : "1",
    });
  } else if (signal === "extension") {
    document.documentElement.setAttribute("data-ct-disabled", "");
  } else {
    localStorage.setItem("ct:opt-out", "1");
  }
}

interface ClickTrackingHarnessOptions {
  /** Origin registered with Happy DOM before the suite runs. */
  originUrl: string;
  /** Location loaded before each test (defaults to `originUrl`). */
  pageUrl?: string;
  /** HTTP status returned by the stubbed collector endpoint. */
  responseStatus?: number;
  /** Suite-specific DOM setup or lazy module load run at the end of `beforeEach`. */
  onBeforeEach?: () => void | Promise<void>;
}

/**
 * Registers the shared Happy DOM lifecycle, production-mode `NODE_ENV` guard,
 * navigator opt-out baseline, collector `fetch` spy, and trusted click/flush
 * helpers used by click-tracking unit suites.
 */
export function setupClickTrackingHarness({
  originUrl,
  pageUrl = originUrl,
  responseStatus = 204,
  onBeforeEach,
}: ClickTrackingHarnessOptions) {
  const originalEnvironment = process.env.NODE_ENV;
  let send: Mock<typeof fetch> | undefined;

  const getSend = () => {
    if (!send) throw new Error("Click tracking fetch spy is not initialized");
    return send;
  };

  const harness = {
    stop: undefined as (() => void) | undefined,
    get send() {
      return getSend();
    },
    click(target: Element, options?: { preventDefault?: boolean }) {
      // Happy DOM supplies a real composed path. Only this isolated test event
      // is marked trusted; the production SDK still rejects synthetic clicks.
      const cancelable = options?.preventDefault === true;
      const event = new MouseEvent(
        "click",
        cancelable
          ? { bubbles: true, composed: true, cancelable: true }
          : { bubbles: true, composed: true },
      );
      Object.defineProperty(event, "isTrusted", { value: true });
      if (cancelable) event.preventDefault();
      target.dispatchEvent(event);
    },
    async flush() {
      window.dispatchEvent(new Event("pagehide"));
      await Promise.resolve();
    },
    batch() {
      const fetchSpy = getSend();
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(fetchSpy.mock.calls[0]?.[0]).toBe("https://ct.a2f0.net/v1/clicks");
      expect(fetchSpy.mock.calls[0]?.[1]?.credentials).toBe("omit");
      return JSON.parse(String(fetchSpy.mock.calls[0]?.[1]?.body));
    },
  };

  beforeAll(() => GlobalRegistrator.register({ url: originUrl }));
  afterAll(() => GlobalRegistrator.unregister());

  beforeEach(async () => {
    Object.assign(process.env, { NODE_ENV: "production" });
    window.location.href = pageUrl;
    send = spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(null, { status: responseStatus }),
    );
    document.body.replaceChildren();
    document.documentElement.removeAttribute("data-ct-disabled");
    localStorage.clear();
    for (const [name, value] of [
      ["webdriver", false],
      ["doNotTrack", "0"],
      ["globalPrivacyControl", true],
    ] as const) {
      Object.defineProperty(navigator, name, { configurable: true, value });
    }
    await onBeforeEach?.();
  });

  afterEach(() => {
    harness.stop?.();
    harness.stop = undefined;
    send?.mockRestore();
    if (originalEnvironment === undefined)
      Reflect.deleteProperty(process.env, "NODE_ENV");
    else Object.assign(process.env, { NODE_ENV: originalEnvironment });
  });

  return harness;
}
