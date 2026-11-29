import {
  ArrowClockwiseIcon,
  FolderPlusIcon,
  PlusIcon,
  UploadSimpleIcon,
} from "@phosphor-icons/react";
import type { DocumentSummary } from "@tearleads/client-sdk";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { DocumentPanel } from "./DocumentPanel";
import {
  ExplorerContents,
  type ExplorerDialog,
  ExplorerItemDialog,
  ExplorerTopbar,
} from "./ExplorerContents";
import type { DriveHost } from "./host";
import { folderItems, folderName, folderPath } from "./model";
import { errorMessage } from "./profile";

export function Explorer({
  host,
  activeId,
  onNavigate,
  reportError,
}: {
  host: DriveHost;
  activeId: string | null;
  onNavigate(id: string | null): void;
  reportError(message: string): void;
}) {
  const snapshot = useSyncExternalStore(
    host.contents.view.subscribe,
    host.contents.view.getSnapshot,
  );
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<DocumentSummary | null>(null);
  const [dialog, setDialog] = useState<ExplorerDialog | null>(null);
  const [name, setName] = useState("");
  const upload = useRef<HTMLInputElement>(null);
  const active = snapshot.containers.find((node) => node.id === activeId);
  const canWrite = !!active && active.effectiveAccessLevel !== "read";
  const { folders, documents } = folderItems(snapshot, activeId, search);
  const path = folderPath(snapshot.containers, activeId);
  useEffect(() => {
    host.contents.view.setActiveContainer(activeId);
    host.contents.reconciler.setActiveContainer(activeId);
    setSearch("");
  }, [host, activeId]);
  useEffect(() => {
    // Remote listings contain encrypted document shells. Opening the current
    // folder's documents hydrates their titles and makes them searchable.
    const update = () => {
      if (!activeId) return;
      for (const document of snapshot.documentSummariesByContainerId.get(
        activeId,
      ) ?? []) {
        host.client.documents.open({
          localId: document.id,
          documentId: document.documentId,
          containerId: activeId,
        });
      }
    };
    update();
    return host.client.runtime.subscribe(update);
  }, [activeId, host, snapshot.documentSummariesByContainerId]);
  const run = async (operation: () => Promise<void>) => {
    setBusy(true);
    try {
      await operation();
    } catch (error) {
      reportError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };
  const beginCreate = (kind: "folder" | "note") => {
    setName("");
    setDialog(kind);
  };
  const create = async () => {
    if (!dialog || !name.trim()) return;
    const title = name.trim();
    if (dialog === "folder") {
      if (!activeId) return;
      if (!(await host.contents.containerStore.createChild(activeId, title)))
        throw new Error(
          "This folder could not be created. Check your access and try again.",
        );
    } else if (dialog === "note") {
      if (!activeId) return;
      const localId = crypto.randomUUID();
      const store = host.client.documents.open({
        localId,
        containerId: activeId,
      });
      await store.setText(title);
      setSelected({
        id: localId,
        documentId: store.getSnapshot().documentId,
        containerId: activeId,
        title,
        updatedAt: new Date().toISOString(),
      });
    } else if (
      !(await host.contents.containerStore.renameContainer(dialog.id, title))
    ) {
      throw new Error(
        "This folder could not be renamed. Check your access and try again.",
      );
    }
    setDialog(null);
  };
  const uploadFiles = async (files: readonly File[]) => {
    if (!activeId) return;
    for (const file of files) {
      const store = host.client.documents.open({
        localId: crypto.randomUUID(),
        containerId: activeId,
      });
      await store.setText(file.name);
      // One document per file. The SDK's explicit-slot operation acknowledges
      // local persistence, so the upload stays busy until its bytes are durable.
      const slotId = crypto.randomUUID();
      await store.replaceAttachment(slotId, {
        name: file.name,
        mimeType: file.type || null,
        bytes: file,
      });
      if (
        !store
          .getSnapshot()
          .attachments.some((attachment) => attachment.slotId === slotId)
      )
        throw new Error(
          `Could not save ${file.name}. Its document is available for retry.`,
        );
    }
  };
  return (
    <main className="drive-main">
      <ExplorerTopbar
        path={path}
        activeId={activeId}
        search={search}
        onNavigate={onNavigate}
        onSearch={setSearch}
      />
      <div className="drive-main-heading">
        <div>
          <p className="drive-eyebrow">YOUR LITTLE CORNER OF THE CLOUD</p>
          <h1>{active ? folderName(active) : "All drives"}</h1>
          <p>
            {activeId
              ? "A place for the things you’re working on."
              : "Your folders, ready when you are."}
          </p>
        </div>
        <button
          type="button"
          className="drive-primary"
          disabled={busy || !canWrite}
          onClick={() => upload.current?.click()}
        >
          <UploadSimpleIcon size={19} />
          Upload files
        </button>
        <input
          className="drive-sr-only"
          ref={upload}
          type="file"
          multiple
          tabIndex={-1}
          aria-label="Choose files to upload"
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            event.target.value = "";
            if (files.length) void run(() => uploadFiles(files));
          }}
        />
      </div>
      <div className="drive-tools">
        <div>
          <button
            type="button"
            className="drive-secondary"
            disabled={busy || !canWrite}
            onClick={() => beginCreate("folder")}
          >
            <FolderPlusIcon size={18} />
            New folder
          </button>
          <button
            type="button"
            className="drive-secondary"
            disabled={busy || !canWrite}
            onClick={() => beginCreate("note")}
          >
            <PlusIcon size={18} />
            New note
          </button>
        </div>
        <button
          type="button"
          className="drive-icon-button"
          disabled={busy}
          aria-label="Refresh files"
          onClick={() =>
            void run(async () => {
              await host.contents.containerStore.refreshLocalContainers();
              if (host.client.session.isAuthenticated)
                await host.contents.reconciler.reconcileNow();
            })
          }
        >
          <ArrowClockwiseIcon size={20} />
        </button>
      </div>
      <ExplorerContents
        ready={snapshot.ready}
        folders={folders}
        documents={documents}
        search={search}
        canWrite={canWrite}
        busy={busy}
        onNavigate={onNavigate}
        onCreateNote={() => beginCreate("note")}
        onRenameFolder={(folder) => {
          setName(folder.name);
          setDialog(folder);
        }}
        onSelectDocument={setSelected}
      />
      <footer className="drive-main-footer">
        <span>
          {folders.length + documents.length}{" "}
          {folders.length + documents.length === 1 ? "item" : "items"}
          {search ? " found" : ""}
        </span>
        <span>{busy ? "Working…" : "Encrypted on this device"}</span>
      </footer>
      {dialog && (
        <ExplorerItemDialog
          dialog={dialog}
          name={name}
          busy={busy}
          onNameChange={setName}
          onClose={() => setDialog(null)}
          onSubmit={() => void run(create)}
        />
      )}
      {selected && (
        <DocumentPanel
          key={selected.id}
          host={host}
          document={selected}
          onClose={() => setSelected(null)}
          reportError={reportError}
        />
      )}
    </main>
  );
}
