import { afterEach, beforeEach, expect, mock, spyOn, test } from "bun:test";
import type { ScreensaverControls } from "@tearleads/windowing";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

import { registerHappyDom } from "../../test/lib/happyDom";
import {
  SCREENSAVER_STORAGE_KEY,
  type ScreensaverPreference,
  useAvailableScreensaver,
  useScreensaverPreference,
  WebsiteScreensaverProvider,
} from "./WebsiteScreensaverProvider";

let root: Root | undefined;
let container: HTMLDivElement;
let preference: ScreensaverPreference;
let controls: ScreensaverControls | null;

function Probe() {
  preference = useScreensaverPreference();
  controls = useAvailableScreensaver();
  return <span>{preference.choice}</span>;
}

registerHappyDom();

beforeEach(() => {
  localStorage.clear();
  container = document.createElement("div");
  document.body.append(container);
  stubGraphics("Apple GPU");
});
afterEach(async () => {
  await act(async () => root?.unmount());
  root = undefined;
  container.remove();
  mock.restore();
  localStorage.clear();
});

// Exercises the real provider on a browser with the given WebGL renderer, or
// with no WebGL, without starting any 2D canvas work.
function stubGraphics(renderer: string | null) {
  const webgl = { getExtension: () => null, getParameter: () => renderer };
  spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(((
    type: string,
  ) => (type === "webgl" && renderer ? webgl : null)) as never);
}

async function mount() {
  root = createRoot(container);
  await act(async () => {
    root?.render(
      <WebsiteScreensaverProvider>
        <Probe />
      </WebsiteScreensaverProvider>,
    );
  });
}

test.each([null, "removed-screensaver", "", "lasers", "constructor"])(
  "defaults to Lasers for saved preference %s without writing a choice",
  async (saved) => {
    if (saved !== null) localStorage.setItem(SCREENSAVER_STORAGE_KEY, saved);
    await mount();
    expect(preference.choice).toBe("lasers");
    expect(localStorage.getItem(SCREENSAVER_STORAGE_KEY)).toBe(saved);
  },
);

test.each(["galaxy", "matrix-rain"] as const)(
  "persists %s and restores it when the desktop remounts",
  async (choice) => {
    await mount();
    await act(async () => preference.setChoice(choice));
    expect(localStorage.getItem(SCREENSAVER_STORAGE_KEY)).toBe(choice);
    await act(async () => root?.unmount());
    await mount();
    expect(preference.choice).toBe(choice);
    await act(async () => preference.setChoice("lasers"));
    expect(localStorage.getItem(SCREENSAVER_STORAGE_KEY)).toBe("lasers");
  },
);

test("reset forgets even an explicitly saved default", async () => {
  localStorage.setItem(SCREENSAVER_STORAGE_KEY, "galaxy");
  await mount();
  await act(async () => preference.resetChoice());
  expect(preference.choice).toBe("lasers");
  expect(localStorage.getItem(SCREENSAVER_STORAGE_KEY)).toBeNull();
  await act(async () => preference.setChoice("lasers"));
  await act(async () => preference.resetChoice());
  expect(localStorage.getItem(SCREENSAVER_STORAGE_KEY)).toBeNull();
});

test("blocked storage does not prevent choosing or resetting a screensaver", async () => {
  const unavailable = () => {
    throw new DOMException("Storage blocked", "SecurityError");
  };
  spyOn(Storage.prototype, "getItem").mockImplementation(unavailable);
  spyOn(Storage.prototype, "setItem").mockImplementation(unavailable);
  spyOn(Storage.prototype, "removeItem").mockImplementation(unavailable);
  await mount();
  expect(preference.choice).toBe("lasers");
  await act(async () => preference.setChoice("galaxy"));
  expect(preference.choice).toBe("galaxy");
  await act(async () => preference.resetChoice());
  expect(preference.choice).toBe("lasers");
});

test("every choice mounts only on start and leaves through the shared provider", async () => {
  await mount();
  const canvases = {
    lasers: ".laser-screensaver",
    galaxy: ".galaxy-screensaver",
    "matrix-rain": ".matrix-rain-screensaver",
  } as const;
  for (const [choice, selector] of Object.entries(canvases) as [
    keyof typeof canvases,
    string,
  ][]) {
    await act(async () => preference.setChoice(choice));
    expect(document.querySelector("canvas")).toBeNull();
    await act(async () => controls?.start());
    expect(document.querySelector(selector)).not.toBeNull();
    await act(async () => controls?.stop());
    expect(document.querySelector("canvas")).toBeNull();
  }
});

test.each([null, "Google SwiftShader"])(
  "renderer %s offers no screensaver but keeps the saved choice",
  async (renderer) => {
    stubGraphics(renderer);
    localStorage.setItem(SCREENSAVER_STORAGE_KEY, "galaxy");
    await mount();
    expect(container.textContent).toBe("galaxy");
    expect(controls).toBeNull();
    expect(localStorage.getItem(SCREENSAVER_STORAGE_KEY)).toBe("galaxy");
  },
);

test("reduced motion withdraws the screensaver live without remounting the desktop", async () => {
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  let reduced = true;
  Object.defineProperty(query, "matches", { get: () => reduced });
  spyOn(window, "matchMedia").mockReturnValue(query);
  const change = (next: boolean) =>
    act(async () => {
      reduced = next;
      query.dispatchEvent(new Event("change"));
    });

  await mount();
  const desktop = container.querySelector("span");
  expect(desktop).not.toBeNull();
  expect(controls).toBeNull();
  await change(false);
  expect(controls).not.toBeNull();
  await change(true);
  expect(controls).toBeNull();
  expect(container.querySelector("span")).toBe(desktop);
});
