"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  EyeIcon,
  FileTextIcon,
  MoreHorizontalIcon,
  PencilIcon,
  Share2Icon,
  Trash2Icon,
  UsersIcon,
} from "lucide-react";

import { DeleteDocumentDialog } from "@/components/documents/delete-document-dialog";
import { RenameDocumentDialog } from "@/components/documents/rename-document-dialog";
import { ShareDialog } from "@/components/documents/share-dialog";
import { UserAvatar } from "@/components/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PERMISSION_LABEL, canEditRole } from "@/lib/roles";
import type { DocumentSummary } from "@/lib/types";
import { formatRelativeDate } from "@/lib/utils";

function SharingIndicator({ document }: { document: DocumentSummary }) {
  if (document.collaboratorCount === 0) {
    return <span className="text-xs text-muted-foreground">Private</span>;
  }

  return (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
      <UsersIcon className="size-3.5" />
      {document.collaboratorCount}
    </span>
  );
}

export function DocumentListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-2 rounded-lg border border-border bg-card p-2">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="flex items-center gap-3 px-2 py-3">
          <Skeleton className="size-9 rounded-md" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-3.5 w-48 max-w-[60%]" />
            <Skeleton className="h-3 w-28" />
          </div>
          <Skeleton className="hidden h-3 w-24 sm:block" />
          <Skeleton className="size-7 rounded-md" />
        </div>
      ))}
    </div>
  );
}

export function DocumentList({
  documents,
  loading,
  emptyTitle,
  emptyDescription,
  emptyAction,
  onChanged,
}: {
  documents: DocumentSummary[];
  loading?: boolean;
  emptyTitle: string;
  emptyDescription: string;
  emptyAction?: React.ReactNode;
  onChanged: () => void;
}) {
  const router = useRouter();
  const [shareTarget, setShareTarget] = React.useState<DocumentSummary | null>(null);
  const [renameTarget, setRenameTarget] = React.useState<DocumentSummary | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<DocumentSummary | null>(null);

  if (loading && documents.length === 0) {
    return <DocumentListSkeleton />;
  }

  if (documents.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-card/50 px-6 py-14 text-center">
        <div className="grid size-11 place-items-center rounded-full border border-border bg-background shadow-xs">
          <FileTextIcon className="size-5 text-muted-foreground" />
        </div>
        <h3 className="mt-4 text-sm font-medium">{emptyTitle}</h3>
        <p className="mt-1 max-w-sm text-sm leading-relaxed text-muted-foreground">
          {emptyDescription}
        </p>
        {emptyAction ? <div className="mt-4">{emptyAction}</div> : null}
      </div>
    );
  }

  return (
    <>
      <div className="overflow-hidden rounded-lg border border-border bg-card shadow-xs">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="min-w-[220px]">Name</TableHead>
              <TableHead className="hidden w-[190px] md:table-cell">Owner</TableHead>
              <TableHead className="hidden w-[150px] lg:table-cell">Last edited by</TableHead>
              <TableHead className="hidden w-[120px] sm:table-cell">Modified</TableHead>
              <TableHead className="hidden w-[90px] sm:table-cell">Access</TableHead>
              <TableHead className="w-[48px]">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {documents.map((document) => {
              const roleLabel =
                document.role === "OWNER" ? null : PERMISSION_LABEL[document.role];

              return (
                <TableRow
                  key={document.id}
                  className="cursor-pointer"
                  onClick={() => router.push(`/documents/${document.id}`)}
                >
                  <TableCell className="py-2.5">
                    <div className="flex items-center gap-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-md border border-border bg-muted/40">
                        <FileTextIcon className="size-4 text-muted-foreground" />
                      </span>
                      <span className="min-w-0">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium">{document.title}</span>
                          {roleLabel ? (
                            <Badge variant="muted" className="hidden shrink-0 sm:inline-flex">
                              {roleLabel}
                            </Badge>
                          ) : null}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-muted-foreground md:hidden">
                          {document.owner.name} · {formatRelativeDate(document.updatedAt)}
                        </span>
                      </span>
                    </div>
                  </TableCell>

                  <TableCell className="hidden md:table-cell">
                    <span className="flex items-center gap-2">
                      <UserAvatar
                        name={document.owner.name}
                        color={document.owner.avatarColor}
                        className="size-6"
                      />
                                            <span className="truncate text-sm text-muted-foreground">
                        {document.owner.name}
                      </span>
                    </span>
                  </TableCell>

                  <TableCell className="hidden lg:table-cell">
                    {document.lastEditedBy ? (
                      <span className="flex items-center gap-2">
                        <UserAvatar
                          name={document.lastEditedBy.name}
                          color={document.lastEditedBy.avatarColor}
                          className="size-6"
                        />
                        <span className="truncate text-sm text-muted-foreground">
                          {document.lastEditedBy.name}
                        </span>
                      </span>
                    ) : (
                      <span className="text-sm text-muted-foreground">—</span>
                    )}
                  </TableCell>

                  <TableCell className="hidden text-sm whitespace-nowrap text-muted-foreground sm:table-cell">
                    {formatRelativeDate(document.updatedAt)}
                  </TableCell>

                  <TableCell className="hidden sm:table-cell">
                    <SharingIndicator document={document} />
                  </TableCell>

                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Actions for ${document.title}`}
                          onClick={(event) => event.stopPropagation()}
                        >
                          <MoreHorizontalIcon />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        align="end"
                        className="w-48"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <DropdownMenuItem
                          onSelect={() => router.push(`/documents/${document.id}`)}
                        >
                          <EyeIcon className="size-4" />
                          Open document
                        </DropdownMenuItem>
                        {canEditRole(document.role) ? (
                          <DropdownMenuItem onSelect={() => setRenameTarget(document)}>
                            <PencilIcon className="size-4" />
                            Rename
                          </DropdownMenuItem>
                        ) : null}
                        {document.role === "OWNER" ? (
                          <DropdownMenuItem onSelect={() => setShareTarget(document)}>
                            <Share2Icon className="size-4" />
                            Share
                          </DropdownMenuItem>
                        ) : null}
                        {document.role === "OWNER" ? (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              variant="destructive"
                              onSelect={() => setDeleteTarget(document)}
                            >
                              <Trash2Icon className="size-4" />
                              Delete
                            </DropdownMenuItem>
                          </>
                        ) : null}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {shareTarget ? (
        <ShareDialog
          documentId={shareTarget.id}
          open={Boolean(shareTarget)}
          onOpenChange={(next) => !next && setShareTarget(null)}
          canManage
          onChanged={onChanged}
        />
      ) : null}

      {renameTarget ? (
        <RenameDocumentDialog
          document={renameTarget}
          open={Boolean(renameTarget)}
          onOpenChange={(next) => !next && setRenameTarget(null)}
          onRenamed={onChanged}
        />
      ) : null}

      {deleteTarget ? (
        <DeleteDocumentDialog
          document={deleteTarget}
          open={Boolean(deleteTarget)}
          onOpenChange={(next) => !next && setDeleteTarget(null)}
          onDeleted={onChanged}
        />
      ) : null}
    </>
  );
}
