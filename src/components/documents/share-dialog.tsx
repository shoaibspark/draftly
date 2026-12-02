"use client";

import * as React from "react";
import { CheckIcon, Loader2Icon, MailIcon, ShieldCheckIcon, UserMinusIcon, UsersIcon } from "lucide-react";
import { toast } from "sonner";

import { UserAvatar } from "@/components/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { apiFetch } from "@/lib/client-api";
import {
  PERMISSION_DESCRIPTION,
  PERMISSION_LABEL,
  SHARE_PERMISSIONS,
} from "@/lib/roles";
import type {
  DocumentCollaborator,
  DocumentDetail,
  PublicUser,
  SharePermission,
} from "@/lib/types";
import { cn } from "@/lib/utils";

type Permission = SharePermission;

function permissionAction(permission: Permission) {
  if (permission === "EDITOR") return "edit this document";
  if (permission === "COMMENTER") return "comment on this document";
  return "view this document";
}

function PermissionMenu({
  value,
  onChange,
  disabled,
}: {
  value: Permission;
  onChange: (permission: Permission) => void;
  disabled?: boolean;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild disabled={disabled}>
        <Button variant="outline" size="sm" className="h-8 w-[112px] justify-between font-normal">
          {PERMISSION_LABEL[value]}
          <svg viewBox="0 0 12 12" className="size-2.5 opacity-50" aria-hidden>
            <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>Permission</DropdownMenuLabel>
        {SHARE_PERMISSIONS.map((option) => (
          <DropdownMenuItem key={option} onSelect={() => onChange(option)}>
            <span className="flex-1">
              <span className="block text-sm">{PERMISSION_LABEL[option]}</span>
              <span className="block text-xs text-muted-foreground">
                {PERMISSION_DESCRIPTION[option]}
              </span>
            </span>
            {value === option ? <CheckIcon className="size-4" /> : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function ShareDialog({
  documentId,
  open,
  onOpenChange,
  canManage,
  onChanged,
}: {
  documentId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canManage: boolean;
  onChanged?: () => void;
}) {
  const [detail, setDetail] = React.useState<DocumentDetail | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<PublicUser[]>([]);
  const [searching, setSearching] = React.useState(false);
  const [pendingUser, setPendingUser] = React.useState<PublicUser | null>(null);
  const [permission, setPermission] = React.useState<Permission>("VIEWER");
  const [adding, setAdding] = React.useState(false);
  const [updatingShareId, setUpdatingShareId] = React.useState<string | null>(null);

  const loadDocument = React.useCallback(async () => {
    setLoading(true);
    try {
      const { document } = await apiFetch<{ document: DocumentDetail }>(
        `/api/documents/${documentId}`,
      );
      setDetail(document);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not load sharing settings.");
    } finally {
      setLoading(false);
    }
  }, [documentId]);

  React.useEffect(() => {
    if (!open) return;
    // Defer the fetch so the dialog paints immediately and state updates land
    // in an async callback rather than during the effect itself.
    const handle = setTimeout(() => void loadDocument(), 0);
    return () => clearTimeout(handle);
  }, [open, loadDocument]);

  function handleOpenChange(next: boolean) {
    if (!next) {
      setQuery("");
      setPendingUser(null);
      setPermission("VIEWER");
    }
    onOpenChange(next);
  }

  React.useEffect(() => {
    if (!open || !canManage) return;

    const handle = setTimeout(async () => {
      setSearching(true);
      try {
        const { users } = await apiFetch<{ users: PublicUser[] }>(
          `/api/users?q=${encodeURIComponent(query)}`,
        );
        setResults(users);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 200);

    return () => clearTimeout(handle);
  }, [query, open, canManage]);

  async function addCollaborator() {
    if (!pendingUser || adding) return;
    setAdding(true);
    try {
      await apiFetch(`/api/documents/${documentId}/shares`, {
        method: "POST",
        body: JSON.stringify({ email: pendingUser.email, permission }),
      });
      toast.success(`${pendingUser.name} can now ${permissionAction(permission)}`);
      setPendingUser(null);
      setQuery("");
      await loadDocument();
      onChanged?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not share the document.");
    } finally {
      setAdding(false);
    }
  }

  async function changePermission(share: DocumentCollaborator, next: Permission) {
    if (share.permission === next) return;
    setUpdatingShareId(share.shareId);
    try {
      await apiFetch(`/api/documents/${documentId}/shares/${share.shareId}`, {
        method: "PATCH",
        body: JSON.stringify({ permission: next }),
      });
      setDetail((current) =>
        current
          ? {
              ...current,
              collaborators: current.collaborators.map((item) =>
                item.shareId === share.shareId ? { ...item, permission: next } : item,
              ),
            }
          : current,
      );
      toast.success(`${share.user.name} is now ${PERMISSION_LABEL[next].toLowerCase()}`);
      onChanged?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update access.");
    } finally {
      setUpdatingShareId(null);
    }
  }

  async function removeCollaborator(share: DocumentCollaborator) {
    setUpdatingShareId(share.shareId);
    try {
      await apiFetch(`/api/documents/${documentId}/shares/${share.shareId}`, {
        method: "DELETE",
      });
      setDetail((current) =>
        current
          ? {
              ...current,
              collaborators: current.collaborators.filter(
                (item) => item.shareId !== share.shareId,
              ),
            }
          : current,
      );
      toast.success(`Removed ${share.user.name}`);
      onChanged?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not remove access.");
    } finally {
      setUpdatingShareId(null);
    }
  }

  const availableResults = results.filter(
    (user) =>
      user.id !== pendingUser?.id &&
      !detail?.collaborators.some((collaborator) => collaborator.user.id === user.id),
  );

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Share document</DialogTitle>
          <DialogDescription>
            {canManage
              ? "Invite a demo account and choose what they can do."
              : "People with access to this document. Only the owner can change permissions."}
          </DialogDescription>
        </DialogHeader>

        {loading && !detail ? (
          <div className="space-y-3">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-9 w-full" />
          </div>
        ) : null}

        {detail ? (
          <div className="space-y-5">
            {canManage ? (
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <MailIcon className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
                    <Input
                      value={query}
                      onChange={(event) => {
                        setQuery(event.target.value);
                        setPendingUser(null);
                      }}
                      placeholder="Search demo accounts by name or email"
                      className="pl-8"
                      aria-label="Search demo accounts"
                    />
                  </div>
                </div>

                {pendingUser ? (
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/40 p-2.5">
                    <UserAvatar
                      name={pendingUser.name}
                      color={pendingUser.avatarColor}
                      className="size-7"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{pendingUser.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {pendingUser.email}
                      </p>
                    </div>
                    <PermissionMenu value={permission} onChange={setPermission} />
                    <Button size="sm" onClick={() => void addCollaborator()} disabled={adding}>
                      {adding ? <Loader2Icon className="animate-spin" /> : null}
                      {adding ? "Adding" : "Add"}
                    </Button>
                  </div>
                ) : (
                  <Command shouldFilter={false} className="border border-border">
                    <CommandList className="max-h-44">
                      {searching && availableResults.length === 0 ? (
                        <div className="px-3 py-4 text-sm text-muted-foreground">Searching...</div>
                      ) : (
                        <CommandEmpty className="py-4 text-sm">No demo accounts found.</CommandEmpty>
                      )}
                      <CommandGroup heading={query ? "Results" : "Demo accounts"}>
                        {availableResults.map((user) => (
                          <CommandItem
                            key={user.id}
                            value={user.email}
                            onSelect={() => {
                              setPendingUser(user);
                              setPermission("VIEWER");
                            }}
                            className="gap-2.5 py-2"
                          >
                            <UserAvatar
                              name={user.name}
                              color={user.avatarColor}
                              className="size-6"
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm">{user.name}</span>
                              <span className="block truncate text-xs text-muted-foreground">
                                {user.email}
                              </span>
                            </span>
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                )}
              </div>
            ) : null}

            <div>
              <h3 className="mb-2 flex items-center gap-1.5 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                <UsersIcon className="size-3.5" />
                People with access
              </h3>
              <ul className="space-y-1">
                <li className="flex items-center gap-2.5 rounded-md px-1 py-2">
                  <UserAvatar
                    name={detail.owner.name}
                    color={detail.owner.avatarColor}
                    className="size-8"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {detail.owner.name}
                      {detail.role === "OWNER" ? (
                        <span className="ml-1 font-normal text-muted-foreground">(you)</span>
                      ) : null}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">{detail.owner.email}</p>
                  </div>
                  <Badge variant="muted" className="gap-1">
                    <ShieldCheckIcon className="size-3" />
                    Owner
                  </Badge>
                </li>

                {detail.collaborators.map((share) => (
                  <li
                    key={share.shareId}
                    className={cn(
                      "flex items-center gap-2.5 rounded-md px-1 py-2",
                      updatingShareId === share.shareId && "opacity-60",
                    )}
                  >
                    <UserAvatar
                      name={share.user.name}
                      color={share.user.avatarColor}
                      className="size-8"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{share.user.name}</p>
                      <p className="truncate text-xs text-muted-foreground">{share.user.email}</p>
                    </div>
                    {canManage ? (
                      <>
                        <PermissionMenu
                          value={share.permission}
                          disabled={updatingShareId === share.shareId}
                          onChange={(next) => void changePermission(share, next)}
                        />
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          className="text-muted-foreground hover:text-destructive"
                          aria-label={`Remove ${share.user.name}`}
                          disabled={updatingShareId === share.shareId}
                          onClick={() => void removeCollaborator(share)}
                        >
                          <UserMinusIcon />
                        </Button>
                      </>
                    ) : (
                      <Badge variant="outline">{PERMISSION_LABEL[share.permission]}</Badge>
                    )}
                  </li>
                ))}
              </ul>

              {detail.collaborators.length === 0 ? (
                <p className="rounded-md border border-dashed border-border px-3 py-4 text-sm text-muted-foreground">
                  {canManage
                    ? "This document is private. Add a teammate above to start collaborating."
                    : "Only the owner has access right now."}
                </p>
              ) : null}
            </div>

            <Separator />

                  <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
                    <ShieldCheckIcon className="mt-0.5 size-3.5 shrink-0" />
                    Viewers can read the document and its comments. Commenters can also add and
                    resolve comments. Editors can update the title and content. Only the owner can
                    manage access or delete the document.
                  </p>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
