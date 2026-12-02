"use client";

import * as React from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import { HistoryIcon, Loader2Icon, RotateCcwIcon } from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { apiFetch } from "@/lib/client-api";
import { createEditorExtensions } from "@/lib/editor-extensions";
import type {
  DocumentVersionDetail,
  DocumentVersionSummary,
} from "@/lib/types";
import { cn, formatDateTime, formatRelativeDate } from "@/lib/utils";
import type { JSONContent } from "@tiptap/react";

function VersionPreview({ content }: { content: JSONContent }) {
  const editor = useEditor({
    extensions: createEditorExtensions(),
    content,
    editable: false,
    immediatelyRender: false,
  });

  return (
    <div className="draftly-editor px-1 py-2">
      <EditorContent editor={editor} />
    </div>
  );
}

export function VersionHistoryDialog({
  documentId,
  canRestore,
  open,
  onOpenChange,
  onRestored,
}: {
  documentId: string;
  canRestore: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRestored: () => void;
}) {
  const [versions, setVersions] = React.useState<DocumentVersionSummary[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [selected, setSelected] = React.useState<DocumentVersionSummary | null>(null);
  const [detail, setDetail] = React.useState<DocumentVersionDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = React.useState(false);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [restoring, setRestoring] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const { versions: next } = await apiFetch<{ versions: DocumentVersionSummary[] }>(
        `/api/documents/${documentId}/versions`,
      );
      setVersions(next);
      setSelected((current) => current ?? next[0] ?? null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not load version history.");
    } finally {
      setLoading(false);
    }
  }, [documentId]);

  React.useEffect(() => {
    if (!open) return;
    const handle = setTimeout(() => void load(), 0);
    return () => clearTimeout(handle);
  }, [open, load]);

  const activeDetail = detail && selected && detail.id === selected.id ? detail : null;

  React.useEffect(() => {
    if (!open || !selected) return;

    let cancelled = false;
    const versionId = selected.id;

    const handle = setTimeout(() => {
      setLoadingDetail(true);
      apiFetch<{ version: DocumentVersionDetail }>(
        `/api/documents/${documentId}/versions/${versionId}`,
      )
        .then(({ version }) => {
          if (!cancelled) setDetail(version);
        })
        .catch((error: unknown) => {
          if (!cancelled) {
            toast.error(error instanceof Error ? error.message : "Could not load this version.");
          }
        })
        .finally(() => {
          if (!cancelled) setLoadingDetail(false);
        });
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [open, documentId, selected]);

  async function restore() {
    if (!selected || restoring) return;
    setRestoring(true);
    try {
      await apiFetch(`/api/documents/${documentId}/versions/${selected.id}/restore`, {
        method: "POST",
      });
      toast.success(`Restored version ${selected.versionNumber} as a new version`);
      setConfirmOpen(false);
      onOpenChange(false);
      onRestored();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not restore this version.");
    } finally {
      setRestoring(false);
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <HistoryIcon className="size-4 text-muted-foreground" />
              Version history
            </DialogTitle>
            <DialogDescription>
              Snapshots are saved automatically after meaningful changes. Restoring a
              version adds a new entry and keeps the existing history.
            </DialogDescription>
          </DialogHeader>

          {loading && versions.length === 0 ? (
            <div className="flex items-center justify-center py-16 text-sm text-muted-foreground">
              <Loader2Icon className="mr-2 size-4 animate-spin" />
              Loading versions...
            </div>
          ) : null}

          {!loading && versions.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border px-4 py-12 text-center">
              <p className="text-sm font-medium">No snapshots yet</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Keep editing. Draftly saves a snapshot after meaningful changes.
              </p>
            </div>
          ) : null}

          {versions.length > 0 ? (
            <div className="grid min-h-[320px] gap-4 md:grid-cols-[230px_1fr]">
              <ul className="max-h-[340px] space-y-1 overflow-y-auto md:max-h-[420px]">
                {versions.map((version) => (
                  <li key={version.id}>
                    <button
                      type="button"
                      onClick={() => setSelected(version)}
                      className={cn(
                        "w-full rounded-md border border-transparent px-2.5 py-2 text-left transition-colors hover:bg-accent",
                        selected?.id === version.id && "border-border bg-accent",
                      )}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium">Version {version.versionNumber}</span>
                        <span className="text-[11px] text-muted-foreground">
                          {formatRelativeDate(version.createdAt)}
                        </span>
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                        {version.title}
                      </span>
                      <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                        {version.author.name}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>

              <div className="flex min-h-0 flex-col rounded-lg border border-border bg-page">
                <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">
                      {activeDetail?.title ?? selected?.title ?? "Version"}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {activeDetail
                        ? `${activeDetail.author.name} · ${formatDateTime(activeDetail.createdAt)}`
                        : "Preview"}
                    </p>
                  </div>
                  {canRestore ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="shrink-0"
                      disabled={!activeDetail || loadingDetail}
                      onClick={() => setConfirmOpen(true)}
                    >
                      <RotateCcwIcon />
                      Restore
                    </Button>
                  ) : null}
                </div>

                <div className="max-h-[300px] flex-1 overflow-y-auto px-4 py-2">
                  {loadingDetail && !activeDetail ? (
                    <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
                      <Loader2Icon className="mr-2 size-4 animate-spin" />
                      Loading preview...
                    </div>
                  ) : null}
                  {activeDetail ? (
                    <div className="pointer-events-none">
                      <VersionPreview key={activeDetail.id} content={activeDetail.content} />
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Restore version {selected?.versionNumber}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              The document will return to this snapshot&apos;s title and content. The
              current state is saved as another version first, so you can come back to it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={restoring}>Cancel</AlertDialogCancel>
            <Button onClick={() => void restore()} disabled={restoring}>
              {restoring ? <Loader2Icon className="animate-spin" /> : null}
              {restoring ? "Restoring..." : "Restore version"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
