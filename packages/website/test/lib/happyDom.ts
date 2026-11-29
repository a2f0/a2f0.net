import { afterAll, beforeAll } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

const ignore = () => undefined;

/**
 * Registers Happy DOM with React `act` enabled and a no-op `ResizeObserver`
 * fallback (missing from Happy DOM) for the current Bun test file.
 */
export function registerHappyDom() {
  beforeAll(() => {
    GlobalRegistrator.register();
    // happy-dom has no ResizeObserver; the window layer observes its surface.
    globalThis.ResizeObserver ??= class {
      disconnect = ignore;
      observe = ignore;
      unobserve = ignore;
    };
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  });

  afterAll(() => GlobalRegistrator.unregister());
}

/** Finds a button within `scope` by its trimmed text content or `aria-label`. */
export function findButton(
  name: string,
  scope: ParentNode = document,
): HTMLButtonElement {
  const match = [...scope.querySelectorAll("button")].find(
    (candidate) =>
      candidate.textContent?.trim() === name ||
      candidate.getAttribute("aria-label") === name,
  );
  if (!match) throw new Error(`No button named ${name}`);
  return match;
}

/** Clears theme attributes and persisted theme choice written during a test. */
export function clearThemeStorage(storageKey: string) {
  localStorage.removeItem(storageKey);
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("data-theme-scheme");
}
