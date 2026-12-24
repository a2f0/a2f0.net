// Run in a separate Bun process: React detects input event support on import,
// so the DOM must exist before react-dom loads.
import { afterAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type {
  ContainerNode,
  LocalProjectionSnapshot,
} from "@tearleads/client-sdk";
import { act } from "react";
import type { DriveHost } from "../src/host";
import { makeDocumentSummary } from "./documentFixtures";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const { createRoot } = await import("react-dom/client");
const { Explorer } = await import("../src/Explorer");
afterAll(() => GlobalRegistrator.unregister());

const makeFolder = (
  id: string,
  parentId: string | null,
  name: string,
  overrides: Partial<ContainerNode> = {},
): ContainerNode => ({
  id,
  parentId,
  name,
  organizationId: "org",
  kind: "container",
  effectiveAccessLevel: "write",
  syncState: {
    status: "synced",
    category: null,
    lastError: null,
    refusalCode: null,
    pendingAttachmentBytes: 0,
    pendingAttachmentCount: 0,
    pendingUpdateCount: 0,
  },
  ...overrides,
});

const subscribe = () => () => undefined;

function makeExplorerHost(
  snapshot: LocalProjectionSnapshot,
  refreshLocalContainers: () => Promise<void> = async () => undefined,
) {
  return {
    client: {
      session: { isAuthenticated: false },
      runtime: { subscribe },
      documents: {
        open: () => ({ getSnapshot: () => ({ documentId: null }) }),
      },
    },
    contents: {
      view: {
        subscribe,
        getSnapshot: () => snapshot,
        setActiveContainer: () => undefined,
      },
      reconciler: {
        setActiveContainer: () => undefined,
        reconcileNow: async () => undefined,
      },
      containerStore: {
        refreshLocalContainers,
        createChild: async () => true,
        renameContainer: async () => true,
      },
    },
  } as unknown as DriveHost;
}

const findButton = (root: ParentNode, textOrLabel: string) => {
  const match = [...root.querySelectorAll("button")].find(
    (candidate) =>
      candidate.textContent?.trim() === textOrLabel ||
      candidate.getAttribute("aria-label") === textOrLabel,
  );
  if (!match) throw new Error(`Missing button: ${textOrLabel}`);
  return match;
};

test("Explorer renders loading, empty-state variants, folder table, and dialogs", async () => {
  const element = document.createElement("div");
  document.body.append(element);
  const root = createRoot(element);
  const renderExplorer = (host: DriveHost, activeId: string | null) =>
    act(async () =>
      root.render(
        <Explorer
          host={host}
          activeId={activeId}
          onNavigate={() => undefined}
          reportError={() => undefined}
        />,
      ),
    );

  try {
    // Loading state
    await renderExplorer(
      makeExplorerHost({
        ready: false,
        containers: [],
        linkedContainerIdsByDocumentId: new Map(),
        documentSummariesByContainerId: new Map(),
      }),
      null,
    );
    expect(element.textContent).toContain("Opening your files…");

    // Empty read-only root state
    await renderExplorer(
      makeExplorerHost({
        ready: true,
        containers: [],
        linkedContainerIdsByDocumentId: new Map(),
        documentSummariesByContainerId: new Map(),
      }),
      null,
    );
    expect(element.textContent).toContain("Room for your next idea.");
    expect(element.textContent).toContain(
      "Connect your identity to find your Tearleads folders.",
    );

    // Empty writable folder state
    const home = makeFolder("home", null, "/");
    await renderExplorer(
      makeExplorerHost({
        ready: true,
        containers: [home],
        linkedContainerIdsByDocumentId: new Map(),
        documentSummariesByContainerId: new Map(),
      }),
      "home",
    );
    expect(element.textContent).toContain(
      "Drop an idea into a note, or give your files a new home.",
    );
    expect(findButton(element, "Make your first note")).toBeTruthy();

    // Search empty state
    const searchInput = element.querySelector<HTMLInputElement>(
      "input[type='search']",
    );
    if (!searchInput) throw new Error("Missing search input");
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )?.set?.call(searchInput, "missing");
      searchInput.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(element.textContent).toContain("Nothing by that name.");
    expect(element.textContent).toContain(
      "Try a different search in this folder.",
    );

    // Table with writable pending folder, read-only error folder, and document
    const pendingChild = makeFolder("pending", "home", "Projects", {
      syncState: {
        status: "pending",
        category: null,
        lastError: null,
        refusalCode: null,
        pendingAttachmentBytes: 0,
        pendingAttachmentCount: 0,
        pendingUpdateCount: 1,
      },
    });
    const readOnlyChild = makeFolder("readonly", "home", "Archive", {
      effectiveAccessLevel: "read",
      syncState: {
        status: "error",
        category: null,
        lastError: "denied",
        refusalCode: null,
        pendingAttachmentBytes: 0,
        pendingAttachmentCount: 0,
        pendingUpdateCount: 0,
      },
    });
    const blockedChild = makeFolder("blocked", "home", "Receipts", {
      syncState: {
        status: "blocked",
        category: null,
        lastError: null,
        refusalCode: null,
        pendingAttachmentBytes: 0,
        pendingAttachmentCount: 0,
        pendingUpdateCount: 1,
      },
    });
    const refreshGate = Promise.withResolvers<void>();
    const tableHost = makeExplorerHost(
      {
        ready: true,
        containers: [home, pendingChild, readOnlyChild, blockedChild],
        linkedContainerIdsByDocumentId: new Map(),
        documentSummariesByContainerId: new Map([
          [
            "home",
            [makeDocumentSummary({ containerId: "home", title: "Plan" })],
          ],
        ]),
      },
      () => refreshGate.promise,
    );
    // Switching activeId clears search cleanly before verifying table rows.
    await renderExplorer(tableHost, null);
    await renderExplorer(tableHost, "home");

    expect(element.textContent).toContain("Projects");
    expect(element.textContent).toContain("Folder · Pending");
    expect(element.textContent).toContain("Archive");
    expect(element.textContent).toContain("Folder · Sync error");
    expect(element.textContent).toContain("Folder · Sync blocked");
    expect(element.textContent).toContain("Plan");
    expect(findButton(element, "Rename Projects").disabled).toBe(false);
    expect(findButton(element, "Rename Archive").disabled).toBe(true);

    // Dialog titles and submit labels for folder, note, and rename
    await act(async () => findButton(element, "New folder").click());
    expect(element.querySelector(".drive-dialog h2")?.textContent).toBe(
      "New folder",
    );
    expect(
      element.querySelector(".drive-dialog button[type='submit']")?.textContent,
    ).toBe("Create");
    await act(async () => findButton(element, "Cancel").click());

    await act(async () => findButton(element, "New note").click());
    expect(element.querySelector(".drive-dialog h2")?.textContent).toBe(
      "New note",
    );
    expect(
      element.querySelector(".drive-dialog button[type='submit']")?.textContent,
    ).toBe("Create");
    await act(async () => findButton(element, "Cancel").click());

    await act(async () => findButton(element, "Rename Projects").click());
    expect(element.querySelector(".drive-dialog h2")?.textContent).toBe(
      "Rename folder",
    );
    expect(
      element.querySelector(".drive-dialog button[type='submit']")?.textContent,
    ).toBe("Rename");
    await act(async () => findButton(element, "Cancel").click());

    // Busy disables rename buttons while a refresh is in flight.
    await act(async () => findButton(element, "Refresh files").click());
    expect(findButton(element, "Rename Projects").disabled).toBe(true);
    await act(async () => refreshGate.resolve());
    expect(findButton(element, "Rename Projects").disabled).toBe(false);
  } finally {
    await act(async () => root.unmount());
    element.remove();
  }
});
