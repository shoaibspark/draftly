"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { FileUpIcon, Loader2Icon, UploadCloudIcon } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { apiFetch } from "@/lib/client-api";
import type { DocumentSummary } from "@/lib/types";
import { cn } from "@/lib/utils";

const ACCEPTED = [".txt", ".md", ".markdown", ".docx"];
const MAX_BYTES = 5 * 1024 * 1024;

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ImportDialog({
  open,
  onOpenChange,
  onImported,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported?: () => void;
}) {
  const router = useRouter();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [file, setFile] = React.useState<File | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [dragging, setDragging] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);

  function resetState() {
    setFile(null);
    setError(null);
    setUploading(false);
  }

  function handleOpenChange(next: boolean) {
    if (!next) resetState();
    onOpenChange(next);
  }

  function chooseFile(candidate: File | undefined) {
    if (!candidate) return;
    setError(null);

    const extension = candidate.name.slice(candidate.name.lastIndexOf(".")).toLowerCase();
    if (!ACCEPTED.includes(extension)) {
      setError("Unsupported file type. Choose a .txt, .md, or .docx file.");
      setFile(null);
      return;
    }

    if (candidate.size === 0) {
      setError("That file is empty.");
      setFile(null);
      return;
    }

    if (candidate.size > MAX_BYTES) {
      setError("Files must be 5 MB or smaller.");
      setFile(null);
      return;
    }

    setFile(candidate);
  }

  async function importFile() {
    if (!file || uploading) return;
    setUploading(true);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const { document } = await apiFetch<{ document: DocumentSummary }>(
        "/api/documents/import",
        { method: "POST", body: formData },
      );

      toast.success(`Imported "${document.title}"`);
      resetState();
      onOpenChange(false);
      onImported?.();
      router.push(`/documents/${document.id}`);
    } catch (uploadError) {
      setError(
        uploadError instanceof Error ? uploadError.message : "The import failed. Please try again.",
      );
      toast.error("Import failed");
    } finally {
      setUploading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={uploading ? undefined : handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Import a document</DialogTitle>
          <DialogDescription>
            Convert a text, Markdown, or Word file into a new Draftly document.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div
            role="button"
            tabIndex={0}
            onClick={() => inputRef.current?.click()}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                inputRef.current?.click();
              }
            }}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              chooseFile(event.dataTransfer.files?.[0]);
            }}
            className={cn(
              "flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-border bg-muted/30 px-6 py-8 text-center transition-colors outline-none hover:bg-muted/50 focus-visible:ring-ring/40 focus-visible:ring-[3px]",
              dragging && "border-foreground/30 bg-muted/60",
            )}
          >
            <span className="grid size-10 place-items-center rounded-full border border-border bg-background shadow-xs">
              <UploadCloudIcon className="size-4.5 text-muted-foreground" />
            </span>
            <p className="mt-3 text-sm font-medium">
              {file ? file.name : "Drop a file here, or click to browse"}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {file ? formatBytes(file.size) : "TXT, Markdown, or DOCX · up to 5 MB"}
            </p>
            <input
              ref={inputRef}
              type="file"
              accept=".txt,.md,.markdown,.docx"
              className="sr-only"
              onChange={(event) => {
                chooseFile(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </div>

          {error ? (
            <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </p>
          ) : null}

          <div className="rounded-md border border-border bg-card px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
            <p className="font-medium text-foreground">Supported formats</p>
            <p className="mt-1">
              Plain text and Markdown import directly. Word documents keep basic
              headings, lists, and emphasis. Formatting beyond that is simplified.
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => handleOpenChange(false)} disabled={uploading}>
            Cancel
          </Button>
          <Button onClick={() => void importFile()} disabled={!file || uploading}>
            {uploading ? (
              <Loader2Icon className="animate-spin" />
            ) : (
              <FileUpIcon />
            )}
            {uploading ? "Importing..." : "Import document"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
