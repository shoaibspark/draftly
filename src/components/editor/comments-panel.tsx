"use client";

import * as React from "react";
import {
  CheckCircle2Icon,
  Loader2Icon,
  MessageSquareIcon,
  MoreHorizontalIcon,
  PencilIcon,
  RotateCcwIcon,
  Trash2Icon,
} from "lucide-react";
import { toast } from "sonner";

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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { apiFetch } from "@/lib/client-api";
import { canCommentRole } from "@/lib/roles";
import type { DocumentComment, DocumentRole, PublicUser } from "@/lib/types";
import { cn, formatDateTime } from "@/lib/utils";

function CommentItem({
  comment,
  currentUser,
  role,
  canComment,
  busy,
  onToggleResolved,
  onSave,
  onDelete,
}: {
  comment: DocumentComment;
  currentUser: PublicUser;
  role: DocumentRole;
  canComment: boolean;
  busy: boolean;
  onToggleResolved: (comment: DocumentComment) => void;
  onSave: (comment: DocumentComment, content: string) => Promise<void>;
  onDelete: (comment: DocumentComment) => void;
}) {
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState(comment.content);
  const [saving, setSaving] = React.useState(false);

  const resolved = Boolean(comment.resolvedAt);
  const isAuthor = comment.author.id === currentUser.id;
  const canModerate = isAuthor || role === "OWNER";

  async function save() {
    const trimmed = draft.trim();
    if (!trimmed || trimmed === comment.content) {
      setEditing(false);
      setDraft(comment.content);
      return;
    }
    setSaving(true);
    try {
      await onSave(comment, trimmed);
      setEditing(false);
    } catch {
      // The panel already reported the failure; keep the editor open.
    } finally {
      setSaving(false);
    }
  }

  return (
    <li
      className={cn(
        "rounded-lg border border-border bg-card p-3",
        resolved && "bg-muted/30",
        busy && "opacity-60",
      )}
    >
      <div className="flex items-start gap-2.5">
        <UserAvatar
          name={comment.author.name}
          color={comment.author.avatarColor}
          className="mt-0.5 size-7"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="truncate text-sm font-medium">
              {comment.author.name}
              {isAuthor ? <span className="ml-1 font-normal text-muted-foreground">(you)</span> : null}
            </p>
            {resolved ? (
              <Badge variant="muted" className="gap-1 py-0 text-[10px]">
                <CheckCircle2Icon className="size-2.5" />
                Resolved
              </Badge>
            ) : null}
            <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">
              {formatDateTime(comment.createdAt)}
            </span>
          </div>

          {editing ? (
            <div className="mt-2 space-y-2">
              <textarea
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                rows={3}
                maxLength={2000}
                aria-label="Edit comment"
                className="w-full resize-none rounded-md border border-border bg-background px-2.5 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
              />
              <div className="flex justify-end gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setEditing(false);
                    setDraft(comment.content);
                  }}
                >
                  Cancel
                </Button>
                <Button size="sm" onClick={() => void save()} disabled={saving}>
                  {saving ? <Loader2Icon className="animate-spin" /> : null}
                  Save
                </Button>
              </div>
            </div>
          ) : (
            <p
              className={cn(
                "mt-1 text-sm leading-relaxed whitespace-pre-wrap",
                resolved && "text-muted-foreground",
              )}
            >
              {comment.content}
            </p>
          )}

          {!editing && (canComment || canModerate) ? (
            <div className="mt-1.5 flex items-center gap-1">
              {canComment ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                  disabled={busy}
                  onClick={() => onToggleResolved(comment)}
                >
                  {resolved ? (
                    <>
                      <RotateCcwIcon className="size-3.5" /> Reopen
                    </>
                  ) : (
                    <>
                      <CheckCircle2Icon className="size-3.5" /> Resolve
                    </>
                  )}
                </Button>
              ) : null}

              {canModerate ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Comment actions"
                      disabled={busy}
                      className="ml-auto size-7 text-muted-foreground"
                    >
                      <MoreHorizontalIcon />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-40">
                    <DropdownMenuItem
                      onSelect={() => {
                        setDraft(comment.content);
                        setEditing(true);
                      }}
                    >
                      <PencilIcon className="size-4" />
                      Edit
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onSelect={() => onDelete(comment)}>
                      <Trash2Icon className="size-4" />
                      Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </li>
  );
}

export function CommentsPanel({
  documentId,
  currentUser,
  role,
  open,
  onOpenChange,
}: {
  documentId: string;
  currentUser: PublicUser;
  role: DocumentRole;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [comments, setComments] = React.useState<DocumentComment[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [draft, setDraft] = React.useState("");
  const [posting, setPosting] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const canComment = canCommentRole(role);

  const load = React.useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const { comments: next } = await apiFetch<{ comments: DocumentComment[] }>(
          `/api/documents/${documentId}/comments`,
        );
        setComments(next);
      } catch (error) {
        if (!silent) {
          toast.error(error instanceof Error ? error.message : "Could not load comments.");
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [documentId],
  );

  React.useEffect(() => {
    if (!open) return;
    const handle = setTimeout(() => void load(), 0);
    // Keep the thread fresh while the panel stays open, without implying
    // live cursor-level collaboration.
    const interval = setInterval(() => void load(true), 20_000);
    return () => {
      clearTimeout(handle);
      clearInterval(interval);
    };
  }, [open, load]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const content = draft.trim();
    if (!content || posting) return;

    setPosting(true);
    try {
      const { comment } = await apiFetch<{ comment: DocumentComment }>(
        `/api/documents/${documentId}/comments`,
        { method: "POST", body: JSON.stringify({ content }) },
      );
      setComments((current) => [...current, comment]);
      setDraft("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not post the comment.");
    } finally {
      setPosting(false);
    }
  }

  async function toggleResolved(comment: DocumentComment) {
    setBusyId(comment.id);
    try {
      const { comment: updated } = await apiFetch<{ comment: DocumentComment }>(
        `/api/documents/${documentId}/comments/${comment.id}`,
        { method: "PATCH", body: JSON.stringify({ resolved: !comment.resolvedAt }) },
      );
      setComments((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update the comment.");
    } finally {
      setBusyId(null);
    }
  }

  async function saveComment(comment: DocumentComment, content: string) {
    setBusyId(comment.id);
    try {
      const { comment: updated } = await apiFetch<{ comment: DocumentComment }>(
        `/api/documents/${documentId}/comments/${comment.id}`,
        { method: "PATCH", body: JSON.stringify({ content }) },
      );
      setComments((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update the comment.");
      throw error;
    } finally {
      setBusyId(null);
    }
  }

  async function deleteComment(comment: DocumentComment) {
    setBusyId(comment.id);
    try {
      await apiFetch(`/api/documents/${documentId}/comments/${comment.id}`, {
        method: "DELETE",
      });
      setComments((current) => current.filter((item) => item.id !== comment.id));
      toast.success("Comment deleted");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete the comment.");
    } finally {
      setBusyId(null);
    }
  }

  const openCount = comments.filter((comment) => !comment.resolvedAt).length;
  const resolvedCount = comments.length - openCount;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        <SheetHeader className="border-b border-border pb-4">
          <SheetTitle className="flex items-center gap-2">
            <MessageSquareIcon className="size-4 text-muted-foreground" />
            Comments
          </SheetTitle>
          <SheetDescription>
            {comments.length === 0
              ? "Document-level feedback for everyone with access."
              : `${openCount} open · ${resolvedCount} resolved`}
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto p-4">
          {loading && comments.length === 0 ? (
            <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
              <Loader2Icon className="mr-2 size-4 animate-spin" />
              Loading comments...
            </div>
          ) : null}

          {!loading && comments.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border px-4 py-12 text-center">
              <MessageSquareIcon className="size-5 text-muted-foreground" />
              <p className="mt-3 text-sm font-medium">No comments yet</p>
              <p className="mt-1 max-w-[240px] text-xs leading-relaxed text-muted-foreground">
                {canComment
                  ? "Leave feedback for the author. Comments are visible to everyone with access."
                  : "The author hasn't received any feedback yet."}
              </p>
            </div>
          ) : null}

          {comments.length > 0 ? (
            <ul className="space-y-2.5">
              {comments.map((comment) => (
                <CommentItem
                  key={comment.id}
                  comment={comment}
                  currentUser={currentUser}
                  role={role}
                  canComment={canComment}
                  busy={busyId === comment.id}
                  onToggleResolved={(target) => void toggleResolved(target)}
                  onSave={saveComment}
                  onDelete={(target) => void deleteComment(target)}
                />
              ))}
            </ul>
          ) : null}
        </div>

        <div className="border-t border-border p-4">
          {canComment ? (
            <form onSubmit={(event) => void submit(event)} className="space-y-2">
              <textarea
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                rows={3}
                maxLength={2000}
                placeholder="Add a comment for the team..."
                aria-label="New comment"
                className="w-full resize-none rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
              />
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-muted-foreground">{draft.length}/2000</span>
                <Button type="submit" size="sm" disabled={!draft.trim() || posting}>
                  {posting ? <Loader2Icon className="animate-spin" /> : null}
                  Comment
                </Button>
              </div>
            </form>
          ) : (
            <p className="text-center text-xs text-muted-foreground">
              You have view-only access. Ask the owner for commenter access to join the
              discussion.
            </p>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
