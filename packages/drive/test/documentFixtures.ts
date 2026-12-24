import type { DocumentSnapshot, DocumentSummary } from "@tearleads/client-sdk";

// Pure data/DOM helpers — intentionally imports no `react` or `react-dom` so
// tests that must register Happy DOM before importing React keep their order.

export function makeDocumentSummary(
  overrides: Partial<DocumentSummary> = {},
): DocumentSummary {
  return {
    id: "local-note",
    documentId: "remote-note",
    containerId: "folder",
    title: "Original",
    updatedAt: "2026-10-11T00:00:00Z",
    ...overrides,
  };
}

export function makeDocumentSnapshot(
  overrides: Partial<DocumentSnapshot> = {},
): DocumentSnapshot {
  return {
    attachments: [],
    attachmentStorageKeyBySlotId: {},
    attachmentStatusBySlotId: {},
    canAttach: true,
    canWrite: true,
    currentAuthorId: null,
    documentId: "remote-note",
    documentKind: "note",
    effectiveAccessLevel: "write",
    fieldValidationIssues: [],
    icon: null,
    ready: true,
    rows: [],
    structuredFields: {},
    text: "Original",
    title: "Original",
    syncing: false,
    ...overrides,
  };
}

export function setTextareaValue(
  container: ParentNode,
  value: string,
): HTMLTextAreaElement {
  const editor = container.querySelector<HTMLTextAreaElement>("textarea");
  if (!editor) throw new Error("Note editor missing");
  Object.getOwnPropertyDescriptor(
    HTMLTextAreaElement.prototype,
    "value",
  )?.set?.call(editor, value);
  editor.dispatchEvent(new Event("input", { bubbles: true }));
  editor.dispatchEvent(new Event("change", { bubbles: true }));
  return editor;
}
