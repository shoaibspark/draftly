"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { FilePlus2Icon, SearchIcon, UploadIcon, XIcon } from "lucide-react";
import { toast } from "sonner";

import { DocumentList } from "@/components/documents/document-list";
import { ImportDialog } from "@/components/documents/import-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiFetch } from "@/lib/client-api";
import type { DocumentSummary, PublicUser } from "@/lib/types";

export function DashboardView({
  user,
  initialOwned,
  initialShared,
}: {
  user: PublicUser;
  initialOwned: DocumentSummary[];
  initialShared: DocumentSummary[];
}) {
  const router = useRouter();
  const [owned, setOwned] = React.useState(initialOwned);
  const [shared, setShared] = React.useState(initialShared);
  const [query, setQuery] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [creating, setCreating] = React.useState(false);
  const [importOpen, setImportOpen] = React.useState(false);
  const firstRender = React.useRef(true);

  const refresh = React.useCallback(async (search: string) => {
    setLoading(true);
    try {
      const [ownedResponse, sharedResponse] = await Promise.all([
        apiFetch<{ documents: DocumentSummary[] }>(
          `/api/documents?scope=owned&q=${encodeURIComponent(search)}`,
        ),
        apiFetch<{ documents: DocumentSummary[] }>(
          `/api/documents?scope=shared&q=${encodeURIComponent(search)}`,
        ),
      ]);
      setOwned(ownedResponse.documents);
      setShared(sharedResponse.documents);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not load documents.");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const handle = setTimeout(() => void refresh(query), 250);
    return () => clearTimeout(handle);
  }, [query, refresh]);

  async function createDocument() {
    if (creating) return;
    setCreating(true);
    try {
      const { document } = await apiFetch<{ document: DocumentSummary }>("/api/documents", {
        method: "POST",
        body: JSON.stringify({}),
      });
      router.push(`/documents/${document.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create a document.");
      setCreating(false);
    }
  }

  const searching = query.trim().length > 0;
  const total = owned.length + shared.length;

  return (
    <>
      <div className="mx-auto w-full max-w-6xl px-5 py-8 lg:px-10 lg:py-12">
        <header className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-[11px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
              Workspace
            </p>
            <h1 className="mt-1.5 text-2xl font-semibold tracking-tight sm:text-[1.7rem]">
              Welcome back, {user.name.split(" ")[0]}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Pick up where you left off, or start something new.
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Button variant="outline" onClick={() => setImportOpen(true)}>
              <UploadIcon />
              <span className="hidden sm:inline">Import</span>
              <span className="sm:hidden">Upload</span>
            </Button>
            <Button onClick={() => void createDocument()} disabled={creating}>
              <FilePlus2Icon />
              {creating ? "Creating..." : "New document"}
            </Button>
          </div>
        </header>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative w-full sm:max-w-sm">
            <SearchIcon className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search documents by title"
              className="pr-8 pl-8"
              aria-label="Search documents"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute top-2.5 right-2.5 text-muted-foreground hover:text-foreground"
                aria-label="Clear search"
              >
                <XIcon className="size-4" />
              </button>
            ) : null}
          </div>
          <p className="text-xs text-muted-foreground sm:ml-auto">
            {searching
              ? `${total} ${total === 1 ? "match" : "matches"}`
              : `${owned.length} owned · ${shared.length} shared`}
          </p>
        </div>

        <section className="mt-8">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-sm font-semibold tracking-tight">Your documents</h2>
            <span className="text-xs text-muted-foreground">{owned.length}</span>
          </div>
          <DocumentList
            documents={owned}
            loading={loading}
            onChanged={() => void refresh(query)}
            emptyTitle={searching ? "No owned documents match" : "Start with a blank page"}
            emptyDescription={
              searching
                ? "Try a different search, or create a new document with this title."
                : "Create a document or import an existing file. Everything you write is saved automatically."
            }
            emptyAction={
              searching ? null : (
                <div className="flex items-center gap-2">
                  <Button size="sm" onClick={() => void createDocument()} disabled={creating}>
                    <FilePlus2Icon />
                    New document
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setImportOpen(true)}>
                    <UploadIcon />
                    Import file
                  </Button>
                </div>
              )
            }
          />
        </section>

        <section className="mt-10">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-sm font-semibold tracking-tight">Shared with you</h2>
            <span className="text-xs text-muted-foreground">{shared.length}</span>
          </div>
          <DocumentList
            documents={shared}
            loading={loading}
            onChanged={() => void refresh(query)}
            emptyTitle={searching ? "No shared documents match" : "Nothing shared with you yet"}
            emptyDescription={
              searching
                ? "Try a different search term."
                : "When a teammate shares a document, it will appear here with your access level."
            }
          />
        </section>
      </div>

      <ImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        onImported={() => void refresh(query)}
      />
    </>
  );
}
