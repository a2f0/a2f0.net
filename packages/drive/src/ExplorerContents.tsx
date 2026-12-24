import {
  CaretRightIcon,
  FileTextIcon,
  FolderSimpleIcon,
  HouseIcon,
  MagnifyingGlassIcon,
  PencilSimpleIcon,
} from "@phosphor-icons/react";
import type { ContainerNode, DocumentSummary } from "@tearleads/client-sdk";
import { Dialog } from "./Dialog";
import { folderName, formatDate } from "./model";

export type ExplorerDialog = "folder" | "note" | ContainerNode;

export function ExplorerTopbar({
  path,
  activeId,
  search,
  onNavigate,
  onSearch,
}: {
  path: readonly ContainerNode[];
  activeId: string | null;
  search: string;
  onNavigate(id: string | null): void;
  onSearch(query: string): void;
}) {
  return (
    <div className="drive-topbar">
      <nav aria-label="Folder path" className="drive-breadcrumbs">
        <button
          type="button"
          onClick={() => onNavigate(null)}
          aria-label="All drives"
        >
          <HouseIcon size={18} />
        </button>
        {path.map((node) => (
          <span key={node.id}>
            <CaretRightIcon size={12} />
            <button
              type="button"
              onClick={() => onNavigate(node.id)}
              aria-current={node.id === activeId ? "page" : undefined}
            >
              {folderName(node)}
            </button>
          </span>
        ))}
        {!activeId && <span>All drives</span>}
      </nav>
      <label className="drive-search">
        <MagnifyingGlassIcon size={18} />
        <span className="drive-sr-only">Search this folder</span>
        <input
          type="search"
          placeholder="Search this folder"
          value={search}
          onChange={(event) => onSearch(event.target.value)}
        />
      </label>
    </div>
  );
}

export function ExplorerContents({
  ready,
  folders,
  documents,
  search,
  canWrite,
  busy,
  onNavigate,
  onCreateNote,
  onRenameFolder,
  onSelectDocument,
}: {
  ready: boolean;
  folders: readonly ContainerNode[];
  documents: readonly DocumentSummary[];
  search: string;
  canWrite: boolean;
  busy: boolean;
  onNavigate(id: string): void;
  onCreateNote(): void;
  onRenameFolder(folder: ContainerNode): void;
  onSelectDocument(document: DocumentSummary): void;
}) {
  if (!ready) {
    return (
      <div className="drive-empty" role="status">
        <FolderSimpleIcon size={42} />
        <h2>Opening your files…</h2>
      </div>
    );
  }
  if (folders.length + documents.length === 0) {
    return (
      <div className="drive-empty">
        <div className="drive-empty-icon">
          <FolderSimpleIcon size={52} weight="duotone" />
        </div>
        <h2>{search ? "Nothing by that name." : "Room for your next idea."}</h2>
        <p>
          {search
            ? "Try a different search in this folder."
            : canWrite
              ? "Drop an idea into a note, or give your files a new home."
              : "Connect your identity to find your Tearleads folders."}
        </p>
        {!search && canWrite && (
          <button
            className="drive-text-button"
            type="button"
            onClick={onCreateNote}
          >
            Make your first note <CaretRightIcon size={14} />
          </button>
        )}
      </div>
    );
  }
  return (
    <div className="drive-table-wrap">
      <table className="drive-table">
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Type</th>
            <th scope="col">Modified</th>
            <th scope="col">
              <span className="drive-sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {folders.map((folder) => (
            <tr key={folder.id}>
              <td>
                <button
                  className="drive-file-name"
                  type="button"
                  onClick={() => onNavigate(folder.id)}
                >
                  <span className="drive-file-icon drive-folder-icon">
                    <FolderSimpleIcon size={24} weight="duotone" />
                  </span>
                  <span>{folderName(folder)}</span>
                </button>
              </td>
              <td>
                Folder
                {folder.syncState.status === "pending" ? " · Pending" : ""}
                {folder.syncState.status === "error" ? " · Sync error" : ""}
                {folder.syncState.status === "blocked" ? " · Sync blocked" : ""}
              </td>
              <td>{formatDate(folder.updatedAt)}</td>
              <td>
                <button
                  type="button"
                  className="drive-icon-button"
                  disabled={busy || folder.effectiveAccessLevel === "read"}
                  aria-label={`Rename ${folderName(folder)}`}
                  onClick={() => onRenameFolder(folder)}
                >
                  <PencilSimpleIcon size={17} />
                </button>
              </td>
            </tr>
          ))}
          {documents.map((document) => (
            <tr key={document.id}>
              <td>
                <button
                  className="drive-file-name"
                  type="button"
                  onClick={() => onSelectDocument(document)}
                >
                  <span className="drive-file-icon">
                    <FileTextIcon size={23} />
                  </span>
                  <span>{document.title || "Untitled note"}</span>
                </button>
              </td>
              <td>
                {document.documentKind && document.documentKind !== "note"
                  ? document.documentKind
                  : "Document"}
              </td>
              <td>{formatDate(document.updatedAt)}</td>
              <td />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ExplorerItemDialog({
  dialog,
  name,
  busy,
  onNameChange,
  onClose,
  onSubmit,
}: {
  dialog: ExplorerDialog;
  name: string;
  busy: boolean;
  onNameChange(value: string): void;
  onClose(): void;
  onSubmit(): void;
}) {
  return (
    <Dialog
      title={
        dialog === "folder"
          ? "New folder"
          : dialog === "note"
            ? "New note"
            : "Rename folder"
      }
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        <label htmlFor="drive-item-name">
          {dialog === "note" ? "Title" : "Folder name"}
        </label>
        <input
          id="drive-item-name"
          value={name}
          onChange={(event) => onNameChange(event.target.value)}
          required
          maxLength={200}
          disabled={busy}
        />
        <div className="drive-dialog-actions">
          <button
            type="button"
            className="drive-secondary"
            disabled={busy}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="drive-primary"
            disabled={busy || !name.trim()}
          >
            {busy
              ? "Saving…"
              : typeof dialog === "object"
                ? "Rename"
                : "Create"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
