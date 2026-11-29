import {
  CloudIcon,
  FolderSimpleIcon,
  HardDrivesIcon,
  KeyIcon,
} from "@phosphor-icons/react";
import { ThemeSwitch } from "@tearleads/windowing";
import { useEffect, useState, useSyncExternalStore } from "react";
import { AccountPanel } from "./AccountPanel";
import { Explorer } from "./Explorer";
import type { DriveHost } from "./host";
import { folderName, rootFolders } from "./model";

export function Brand() {
  return (
    <div className="drive-brand">
      <span className="drive-brand-icon">
        <FolderSimpleIcon size={26} weight="fill" />
      </span>
      <span>
        drive<span className="drive-brand-dot">.</span>
      </span>
      <span className="drive-brand-by">a2f0</span>
    </div>
  );
}

export function Workspace({
  host,
  reportError,
}: {
  host: DriveHost;
  reportError(message: string): void;
}) {
  const session = useSyncExternalStore(
    host.client.session.subscribe,
    () => host.client.session.snapshot,
  );
  const snapshot = useSyncExternalStore(
    host.contents.view.subscribe,
    host.contents.view.getSnapshot,
  );
  const online = useSyncExternalStore(
    host.client.network.subscribe,
    () => host.client.network.online,
  );
  const blocked = useSyncExternalStore(
    host.client.syncBillingGate.subscribe,
    () => host.client.syncBillingGate.isBlocked,
  );
  // Keep the initial selection automatic until the user navigates. A recovered
  // root may arrive after the first empty local projection is already ready.
  const [selection, setActiveId] = useState<string | null | undefined>(
    undefined,
  );
  const activeId =
    selection === undefined
      ? (snapshot.containers.find((node) => node.id === session.containerId)
          ?.id ?? null)
      : selection;
  const [account, setAccount] = useState(false);
  const roots = rootFolders(snapshot.containers);
  useEffect(() => {
    if (
      snapshot.ready &&
      selection &&
      !snapshot.containers.some((node) => node.id === selection)
    )
      setActiveId(null);
  }, [snapshot, selection]);
  return (
    <>
      <aside className="drive-sidebar">
        <Brand />
        <nav aria-label="Drive navigation">
          <span className="drive-sidebar-label">WORKSPACE</span>
          <button
            type="button"
            className={activeId === null ? "is-active" : ""}
            onClick={() => setActiveId(null)}
          >
            <HardDrivesIcon size={19} />
            All drives<span className="drive-nav-count">{roots.length}</span>
          </button>
          <span className="drive-sidebar-label drive-folders-label">
            YOUR DRIVES
          </span>
          {roots.map((root) => (
            <button
              type="button"
              key={root.id}
              className={activeId === root.id ? "is-active" : ""}
              onClick={() => setActiveId(root.id)}
            >
              <FolderSimpleIcon size={19} />
              <span className="drive-nav-name">{folderName(root)}</span>
            </button>
          ))}
        </nav>
        <div className="drive-sidebar-bottom">
          <div className="drive-connection">
            <CloudIcon size={21} />
            <div>
              <strong>
                {blocked
                  ? "Sync needs attention"
                  : session.isAuthenticated
                    ? online
                      ? "Connected to Tearleads"
                      : "Working offline"
                    : "On this device"}
              </strong>
              <p>
                {blocked
                  ? "Check your organization’s sync plan."
                  : session.isAuthenticated
                    ? "Your encrypted workspace"
                    : "Connect when you’re ready."}
              </p>
            </div>
            <span
              className={`drive-status-dot ${session.isAuthenticated && online && !blocked ? "is-online" : ""}`}
            />
          </div>
          <button
            type="button"
            className="drive-account-button"
            onClick={() => setAccount(true)}
          >
            <KeyIcon size={18} />
            <span>Your identity</span>
          </button>
          <div className="drive-sidebar-foot">
            <a
              href="https://app.tearleads.com"
              target="_blank"
              rel="noreferrer"
            >
              Open Tearleads ↗
            </a>
            <ThemeSwitch className="drive-theme-switch" />
          </div>
        </div>
      </aside>
      <Explorer
        host={host}
        activeId={activeId}
        onNavigate={setActiveId}
        reportError={reportError}
      />
      {account && (
        <AccountPanel
          host={host}
          onClose={() => setAccount(false)}
          reportError={reportError}
        />
      )}
    </>
  );
}
