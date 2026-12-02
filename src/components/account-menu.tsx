"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CheckIcon, ChevronsUpDown, LogOutIcon } from "lucide-react";
import { toast } from "sonner";

import { UserAvatar } from "@/components/user-avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { apiFetch } from "@/lib/client-api";
import type { DemoAccount, PublicUser } from "@/lib/types";
import { cn } from "@/lib/utils";

export function AccountMenu({
  user,
  accounts,
  collapsed = false,
}: {
  user: PublicUser;
  accounts: DemoAccount[];
  collapsed?: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = React.useState<string | null>(null);

  async function switchAccount(account: DemoAccount) {
    if (account.id === user.id) return;
    setPending(account.id);

    try {
      await apiFetch("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: account.email }),
      });
      toast.success(`Now signed in as ${account.name}`);
      router.replace("/documents");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not switch accounts.");
    } finally {
      setPending(null);
    }
  }

  async function signOut() {
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
      router.replace("/login");
      router.refresh();
    } catch {
      toast.error("Could not sign out. Please try again.");
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "flex w-full items-center gap-2.5 rounded-md p-1.5 text-left transition-colors hover:bg-sidebar-accent focus-visible:ring-ring/40 focus-visible:ring-[3px] focus-visible:outline-none",
          collapsed && "justify-center",
        )}
        aria-label="Account menu"
      >
        <UserAvatar name={user.name} color={user.avatarColor} />
        {!collapsed ? (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-foreground">
                {user.name}
              </span>
              <span className="block truncate text-xs text-muted-foreground">
                {user.email}
              </span>
            </span>
            <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
          </>
        ) : null}
      </DropdownMenuTrigger>

      <DropdownMenuContent side="top" align="start" className="w-64">
        <DropdownMenuLabel>Signed in as</DropdownMenuLabel>
        <div className="flex items-center gap-2.5 px-2 pb-2">
          <UserAvatar name={user.name} color={user.avatarColor} className="size-9" />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{user.name}</p>
            <p className="truncate text-xs text-muted-foreground">{user.email}</p>
          </div>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Switch demo account</DropdownMenuLabel>
        <DropdownMenuGroup>
          {accounts.map((account) => (
            <DropdownMenuItem
              key={account.id}
              disabled={pending !== null || account.id === user.id}
              onSelect={() => void switchAccount(account)}
              className="gap-2.5 py-2"
            >
              <UserAvatar name={account.name} color={account.avatarColor} className="size-6" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm">{account.name}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {account.title ?? account.email}
                </span>
              </span>
              {account.id === user.id ? <CheckIcon className="size-4 text-muted-foreground" /> : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={() => void signOut()}>
          <LogOutIcon className="size-4" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
