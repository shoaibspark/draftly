"use client";

import * as React from "react";
import { SearchIcon, XIcon } from "lucide-react";
import { toast } from "sonner";

import { DocumentList } from "@/components/documents/document-list";
import { Input } from "@/components/ui/input";
import { apiFetch } from "@/lib/client-api";
import type { DocumentSummary } from "@/lib/types";

export function LibraryView({
  title,
  description,
  initialDocuments,
  scope,
  searchable = true,
  emptyTitle,
  emptyDescription,
}: {
  title: string;
  description: string;
  initialDocuments: DocumentSummary[];
  scope: "shared" | "recent";
  searchable?: boolean;
  emptyTitle: string;
  emptyDescription: string;
}) {
  const [documents, setDocuments] = React.useState(initialDocuments);
  const [query, setQuery] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const firstRender = React.useRef(true);

  const refresh = React.useCallback(
    async (search: string) => {
      setLoading(true);
      try {
        const response = await apiFetch<{ documents: DocumentSummary[] }>(
          `/api/documents?scope=${scope}&q=${encodeURIComponent(search)}`,
        );
        setDocuments(response.documents);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Could not load documents.");
      } finally {
        setLoading(false);
      }
    },
    [scope],
  );

  React.useEffect(() => {
    if (!searchable) return;
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const handle = setTimeout(() => void refresh(query), 250);
    return () => clearTimeout(handle);
  }, [query, refresh, searchable]);

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 lg:px-10 lg:py-12">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1.5 max-w-xl text-sm text-muted-foreground">{description}</p>
      </header>

      <div className="mt-7 flex items-center gap-3">
        {searchable ? (
          <div className="relative w-full sm:max-w-sm">
            <SearchIcon className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by title"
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
        ) : null}
        <p className="ml-auto text-xs text-muted-foreground">{documents.length} documents</p>
      </div>

      <div className="mt-4">
        <DocumentList
          documents={documents}
          loading={loading}
          onChanged={() => void refresh(query)}
          emptyTitle={query ? "No documents match" : emptyTitle}
          emptyDescription={
            query ? "Try a different search term." : emptyDescription
          }
        />
      </div>
    </div>
  );
}
