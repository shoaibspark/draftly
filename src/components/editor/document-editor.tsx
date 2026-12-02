"use client";

import * as React from "react";
import Link from "next/link";
import { EditorContent, useEditor } from "@tiptap/react";
import {
  ArrowLeftIcon,
  CheckIcon,
  ChevronRightIcon,
  CloudOffIcon,
  EyeIcon,
  Loader2Icon,
  Share2Icon,
} from "lucide-react";

import { ShareDialog } from "@/components/documents/share-dialog";
import { EditorToolbar } from "@/components/editor/editor-toolbar";
import { UserAvatar } from "@/components/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { createEditorExtensions } from "@/lib/editor-extensions";
import type { JSONContent } from "@tiptap/react";
import type { DocumentDetail } from "@/lib/types";
import { cn, formatRelativeDate, wordCountFromText } from "@/lib/utils";

type SaveStatus = "saved" | "dirty" | "saving" | "error";

type SavePayload = { title: string; content: JSONContent };

function textFromContent(node: JSONContent): string {
  if (typeof node.text === "string") return node.text;
  if (!Array.isArray(node.content)) return "";
  return node.content.map(textFromContent).join(" ");
}

async function sendSave(documentId: string, payload: SavePayload, version: number) {
  return fetch(`/api/documents/${documentId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ ...payload, version }),
  });
}

function SaveIndicator({
  status,
  error,
  onRetry,
  lastSavedAt,
}: {
  status: SaveStatus;
  error: string | null;
  onRetry: () => void;
  lastSavedAt: string;
}) {
  if (status === "saving") {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
        <Loader2Icon className="size-3.5 animate-spin" />
        Saving...
      </span>
    );
  }

  if (status === "error") {
    return (
      <button
        type="button"
        onClick={onRetry}
        title={error ?? undefined}
        className="inline-flex items-center gap-1.5 rounded-sm text-xs text-destructive hover:underline"
      >
        <CloudOffIcon className="size-3.5" />
        Save failed — retry
      </button>
    );
  }

  if (status === "dirty") {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
        Unsaved changes
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
      title={`Last saved ${new Date(lastSavedAt).toLocaleTimeString()}`}
    >
      <CheckIcon className="size-3.5" />
      Saved
    </span>
  );
}

export function DocumentEditor({ document }: { document: DocumentDetail }) {
  const canEdit = document.role !== "VIEWER";
  const isOwner = document.role === "OWNER";

  const [title, setTitle] = React.useState(document.title);
  const [status, setStatus] = React.useState<SaveStatus>("saved");
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = React.useState(document.updatedAt);
  const [wordCount, setWordCount] = React.useState(() =>
    wordCountFromText(textFromContent(document.content)),
  );
  const [shareOpen, setShareOpen] = React.useState(false);

  const titleRef = React.useRef(document.title);
  const versionRef = React.useRef(document.version);
  const savedRef = React.useRef(
    JSON.stringify({ title: document.title, content: document.content }),
  );
  const pendingRef = React.useRef<SavePayload | null>(null);
  const inFlightRef = React.useRef(false);
  const failedRef = React.useRef(false);
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const editorRef = React.useRef<ReturnType<typeof useEditor>>(null);
  const saveNowRef = React.useRef<() => void>(() => undefined);

  const flush = React.useCallback(async () => {
    if (inFlightRef.current || !pendingRef.current) return;

    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    const payload = pendingRef.current;
    pendingRef.current = null;

    if (JSON.stringify(payload) === savedRef.current) {
      setStatus("saved");
      return;
    }

    inFlightRef.current = true;
    setStatus("saving");
    setSaveError(null);

    try {
      let response = await sendSave(document.id, payload, versionRef.current);

      // Another tab or collaborator saved first. Re-sync the version and retry
      // with this editor's latest content rather than overwriting blindly.
      if (response.status === 409) {
        const latest = await fetch(`/api/documents/${document.id}`, {
          credentials: "same-origin",
        });
        if (latest.ok) {
          const data = (await latest.json()) as { document?: { version?: number } };
          if (data.document?.version) {
            versionRef.current = data.document.version;
            response = await sendSave(document.id, payload, versionRef.current);
          }
        }
      }

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        document?: DocumentDetail;
      };

      if (!response.ok || !data.document) {
        throw new Error(data.error ?? "Could not save changes.");
      }

      versionRef.current = data.document.version;
      savedRef.current = JSON.stringify(payload);
      setLastSavedAt(data.document.updatedAt);
      setStatus("saved");
    } catch (error) {
      pendingRef.current = pendingRef.current ?? payload;
      failedRef.current = true;
      setStatus("error");
      setSaveError(error instanceof Error ? error.message : "Could not save changes.");
    } finally {
      inFlightRef.current = false;
      if (!failedRef.current && pendingRef.current) {
        timerRef.current = setTimeout(() => saveNowRef.current(), 0);
      }
    }
  }, [document.id]);

  React.useEffect(() => {
    saveNowRef.current = () => void flush();
  }, [flush]);

  const scheduleSave = React.useCallback(() => {
    const currentEditor = editorRef.current;
    if (!currentEditor) return;

    pendingRef.current = {
      title: titleRef.current.trim() || "Untitled document",
      content: currentEditor.getJSON(),
    };
    failedRef.current = false;
    setStatus("dirty");

    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => saveNowRef.current(), 900);
  }, []);

  const editor = useEditor({
    extensions: createEditorExtensions({
      placeholder: "Start writing. Your changes save automatically.",
    }),
    content: document.content,
    editable: canEdit,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: "tiptap",
        "aria-label": "Document content",
      },
    },
    onUpdate: ({ editor: current }) => {
      setWordCount(wordCountFromText(current.getText()));
      scheduleSave();
    },
  });

  React.useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  React.useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  React.useEffect(() => {
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      if (status === "saving" || status === "dirty" || status === "error") {
        event.preventDefault();
        event.returnValue = "";
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void flush();
      }
    }

    window.addEventListener("beforeunload", handleBeforeUnload);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [status, flush]);

  function handleTitleChange(value: string) {
    setTitle(value);
    titleRef.current = value;
    scheduleSave();
  }

  function retrySave() {
    failedRef.current = false;
    const currentEditor = editorRef.current;
    if (currentEditor && !pendingRef.current) {
      pendingRef.current = {
        title: titleRef.current.trim() || "Untitled document",
        content: currentEditor.getJSON(),
      };
    }
    void flush();
  }

  return (
    <>
      <div className="min-h-svh bg-workspace">
        <div className="sticky top-14 z-20 border-b border-border bg-background/90 backdrop-blur lg:top-0">
          <div className="flex h-14 items-center gap-1.5 px-3 sm:px-5">
            <Button asChild variant="ghost" size="icon" aria-label="Back to documents">
              <Link href="/documents">
                <ArrowLeftIcon />
              </Link>
            </Button>

            <div className="flex min-w-0 items-center gap-1.5 text-sm">
              <Link
                href="/documents"
                className="hidden text-muted-foreground transition-colors hover:text-foreground sm:inline"
              >
                Documents
              </Link>
              <ChevronRightIcon className="hidden size-3.5 text-muted-foreground/60 sm:block" />
              <span className="max-w-[52vw] truncate font-medium sm:max-w-[260px]">
                {title.trim() || "Untitled document"}
              </span>
            </div>

            <div className="ml-auto flex shrink-0 items-center gap-2">
              {canEdit ? (
                <SaveIndicator
                  status={status}
                  error={saveError}
                  onRetry={retrySave}
                  lastSavedAt={lastSavedAt}
                />
              ) : (
                <Badge variant="muted" className="gap-1">
                  <EyeIcon className="size-3" />
                  View only
                </Badge>
              )}

              <Button variant="outline" size="sm" onClick={() => setShareOpen(true)}>
                <Share2Icon />
                <span className="hidden sm:inline">Share</span>
              </Button>
            </div>
          </div>

          {canEdit && editor ? (
            <div className="border-t border-border/60 px-2 py-1.5 sm:px-4">
              <EditorToolbar editor={editor} />
            </div>
          ) : null}
        </div>

        <div className="px-3 py-6 sm:px-6 lg:py-10">
          <div className="mx-auto w-full max-w-[840px]">
            <div className="rounded-lg border border-border bg-page shadow-sm">
              <div className="px-6 pt-8 pb-5 sm:px-12 sm:pt-12 lg:px-16">
                {canEdit ? (
                  <input
                    value={title}
                    onChange={(event) => handleTitleChange(event.target.value)}
                    onBlur={() => {
                      if (!titleRef.current.trim()) {
                        handleTitleChange("Untitled document");
                      }
                    }}
                    maxLength={200}
                    aria-label="Document title"
                    placeholder="Untitled document"
                    className="w-full rounded-sm bg-transparent text-[1.75rem] font-semibold tracking-tight outline-none placeholder:text-muted-foreground/40 focus-visible:ring-0 sm:text-[2.1rem]"
                  />
                ) : (
                  <h1 className="text-[1.75rem] font-semibold tracking-tight sm:text-[2.1rem]">
                    {title.trim() || "Untitled document"}
                  </h1>
                )}

                <div className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-2 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <UserAvatar
                      name={document.owner.name}
                      color={document.owner.avatarColor}
                      className="size-5"
                    />
                    {isOwner ? "You own this document" : `Owned by ${document.owner.name}`}
                  </span>
                  <span aria-hidden>·</span>
                  <span>Updated {formatRelativeDate(lastSavedAt)}</span>
                  <span aria-hidden>·</span>
                  <span>{wordCount} {wordCount === 1 ? "word" : "words"}</span>
                  {document.collaborators.length > 0 ? (
                    <>
                      <span aria-hidden>·</span>
                      <span>
                        {document.collaborators.length}{" "}
                        {document.collaborators.length === 1 ? "collaborator" : "collaborators"}
                      </span>
                    </>
                  ) : null}
                  {!canEdit ? (
                    <Badge variant="muted" className="ml-1 gap-1">
                      <EyeIcon className="size-3" />
                      Read-only access
                    </Badge>
                  ) : null}
                </div>
              </div>

              <div
                className={cn(
                  "draftly-editor px-6 pb-16 sm:px-12 lg:px-16",
                  !canEdit && "cursor-text",
                )}
              >
                <EditorContent editor={editor} />
              </div>
            </div>

            <p className="mt-4 text-center text-[11px] text-muted-foreground">
              {canEdit
                ? "Draftly saves your work automatically. Press ⌘S to save now."
                : `${document.owner.name} shared this document with you as a viewer.`}
            </p>
          </div>
        </div>
      </div>

      <ShareDialog
        documentId={document.id}
        open={shareOpen}
        onOpenChange={setShareOpen}
        canManage={isOwner}
      />
    </>
  );
}
