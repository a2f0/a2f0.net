import { afterAll, beforeAll, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import {
  LEGAL_DOCUMENT_URLS,
  LEGAL_TERMS_VERSION,
} from "@tearleads/client-sdk";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { AccountPanel } from "./AccountPanel";
import type { DriveHost } from "./host";

beforeAll(() => {
  GlobalRegistrator.register();
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
});
afterAll(() => GlobalRegistrator.unregister());

test("an unauthenticated saved connection can be paused from the identity dialog", async () => {
  let requested = true;
  const listeners = new Set<() => void>();
  const connect = mock(async () => undefined);
  const disconnect = mock(async () => {
    requested = false;
    for (const listener of listeners) listener();
  });
  const host = {
    apiBaseUrl: "https://api.example.test",
    client: {
      session: { isAuthenticated: false },
      identity: { signingFingerprint: "test-fingerprint" },
    },
    connection: {
      getSnapshot: () => requested,
      subscribe(listener: () => void) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    },
    needsRegistration: () => false,
    connect,
    disconnect,
  } as unknown as DriveHost;
  const element = document.createElement("div");
  document.body.append(element);
  const root = createRoot(element);
  try {
    await act(async () =>
      root.render(
        <AccountPanel
          host={host}
          onClose={() => undefined}
          reportError={() => undefined}
        />,
      ),
    );
    const button = element.querySelector<HTMLButtonElement>(".drive-primary");
    expect(button?.textContent).toBe("Pause connection");
    expect(button?.disabled).toBe(false);
    await act(async () => button?.click());
    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(connect).not.toHaveBeenCalled();
    expect(button?.textContent).toBe("Connect to Tearleads");
  } finally {
    await act(async () => root.unmount());
    element.remove();
  }
});

test("a new account connects only after its owner agrees to the current terms", async () => {
  const connect = mock(async () => undefined);
  const host = {
    apiBaseUrl: "https://api.example.test",
    client: {
      session: { isAuthenticated: false },
      identity: { signingFingerprint: "test-fingerprint" },
    },
    connection: { getSnapshot: () => false, subscribe: () => () => undefined },
    needsRegistration: () => true,
    connect,
  } as unknown as DriveHost;
  const element = document.createElement("div");
  document.body.append(element);
  const root = createRoot(element);
  try {
    await act(async () =>
      root.render(
        <AccountPanel
          host={host}
          onClose={() => undefined}
          reportError={() => undefined}
        />,
      ),
    );
    const button = element.querySelector<HTMLButtonElement>(".drive-primary");
    const agreement = element.querySelector<HTMLInputElement>(
      ".drive-agreement input",
    );
    expect(
      [
        ...element.querySelectorAll<HTMLAnchorElement>(".drive-agreement a"),
      ].map((link) => link.href),
    ).toEqual([
      LEGAL_DOCUMENT_URLS.termsOfService,
      LEGAL_DOCUMENT_URLS.privacyPolicy,
    ]);
    expect(agreement?.checked).toBe(false);
    expect(button?.disabled).toBe(true);
    await act(async () => button?.click());
    expect(connect).not.toHaveBeenCalled();
    await act(async () => agreement?.click());
    expect(button?.disabled).toBe(false);
    await act(async () => button?.click());
    expect(connect).toHaveBeenCalledWith(LEGAL_TERMS_VERSION);
  } finally {
    await act(async () => root.unmount());
    element.remove();
  }
});
