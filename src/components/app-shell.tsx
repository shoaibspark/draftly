"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ClockIcon,
  FileTextIcon,
  MenuIcon,
  PanelLeftCloseIcon,
  PanelLeftIcon,
  PlusIcon,
  UsersIcon,
} from "lucide-react";
import { toast } from "sonner";

import { AccountMenu } from "@/components/account-menu";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { apiFetch } from "@/lib/client-api";
import type { DemoAccount, PublicUser } from "@/lib/types";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/documents", label: "My Documents", icon: FileTextIcon },
  { href: "/shared", label: "Shared with me", icon: UsersIcon },
  { href: "/recent", label: "Recent", icon: ClockIcon },
];

const SIDEBAR_STORAGE_KEY = "draftly-sidebar-collapsed";
const sidebarListeners = new Set<() => void>();

function subscribeSidebarState(listener: () => void) {
  sidebarListeners.add(listener);
  const handleStorage = (event: StorageEvent) => {
    if (event.key === SIDEBAR_STORAGE_KEY) listener();
  };
  window.addEventListener("storage", handleStorage);
  return () => {
    sidebarListeners.delete(listener);
    window.removeEventListener("storage", handleStorage);
  };
}

function getSidebarState() {
  return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true";
}

function getServerSidebarState() {
  return false;
}

function setSidebarCollapsed(value: boolean) {
  window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(value));
  sidebarListeners.forEach((listener) => listener());
}

function DraftlyMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "grid size-8 shrink-0 place-items-center rounded-[9px] bg-primary text-primary-foreground shadow-sm",
        className,
      )}
      aria-hidden
    >
      <svg viewBox="0 0 24 24" fill="none" className="size-4.5">
        <path
          d="M6 4.5h8.25L19 9.25V19.5H6V4.5Z"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path d="M13.5 4.75v4.5h4.5" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M9 13h7M9 16h4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    </span>
  );
}

function NewDocumentButton({
  collapsed,
  onCreated,
}: {
  collapsed?: boolean;
  onCreated?: () => void;
}) {
  const router = useRouter();
  const [creating, setCreating] = React.useState(false);

  async function createDocument() {
    if (creating) return;
    setCreating(true);
    try {
      const { document } = await apiFetch<{ document: { id: string } }>("/api/documents", {
        method: "POST",
        body: JSON.stringify({}),
      });
      onCreated?.();
      router.push(`/documents/${document.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create a document.");
    } finally {
      setCreating(false);
    }
  }

  if (collapsed) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            size="icon"
            className="mx-auto"
            onClick={() => void createDocument()}
            disabled={creating}
            aria-label="New document"
          >
            <PlusIcon />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="right">New document</TooltipContent>
      </Tooltip>
    );
  }

  return (
    <Button
      className="w-full justify-start gap-2 shadow-sm"
      onClick={() => void createDocument()}
      disabled={creating}
    >
      <PlusIcon />
      {creating ? "Creating..." : "New document"}
    </Button>
  );
}

function SidebarNav({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  return (
    <nav className="flex flex-col gap-1">
      {NAV_ITEMS.map((item) => {
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        const link = (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              "group flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground",
              active && "bg-sidebar-accent font-medium text-sidebar-foreground",
              collapsed && "justify-center px-0",
            )}
          >
            <item.icon className="size-4 shrink-0" />
            {!collapsed ? <span>{item.label}</span> : null}
          </Link>
        );

        if (!collapsed) return link;

        return (
          <Tooltip key={item.href}>
            <TooltipTrigger asChild>{link}</TooltipTrigger>
            <TooltipContent side="right">{item.label}</TooltipContent>
          </Tooltip>
        );
      })}
    </nav>
  );
}

function SidebarContent({
  user,
  accounts,
  collapsed,
  onNavigate,
  onToggleCollapse,
}: {
  user: PublicUser;
  accounts: DemoAccount[];
  collapsed: boolean;
  onNavigate?: () => void;
  onToggleCollapse?: () => void;
}) {
  return (
    <div className="flex h-full flex-col gap-6 p-3">
      <div
        className={cn(
          "flex gap-2",
          collapsed
            ? "flex-col items-center pt-1"
            : "items-center justify-between px-1.5 pt-1",
        )}
      >
        <Link
          href="/documents"
          onClick={onNavigate}
          className="flex min-w-0 items-center gap-2.5 outline-none"
        >
          <DraftlyMark />
          {!collapsed ? (
            <span className="text-[17px] font-semibold tracking-tight">Draftly</span>
          ) : null}
        </Link>

        {onToggleCollapse ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={onToggleCollapse}
                className="shrink-0 text-muted-foreground"
                aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              >
                {collapsed ? <PanelLeftIcon /> : <PanelLeftCloseIcon />}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">
              {collapsed ? "Expand sidebar" : "Collapse sidebar"}
            </TooltipContent>
          </Tooltip>
        ) : null}
      </div>

      <NewDocumentButton collapsed={collapsed} onCreated={onNavigate} />

      <SidebarNav collapsed={collapsed} onNavigate={onNavigate} />

      <div className="mt-auto flex flex-col gap-2">
        <div className={cn("flex", collapsed ? "justify-center" : "justify-start")}>
          <ThemeToggle collapsed={collapsed} />
        </div>
        <div className="border-t border-sidebar-border pt-2">
          <AccountMenu user={user} accounts={accounts} collapsed={collapsed} />
        </div>
      </div>
    </div>
  );
}

export function AppShell({
  user,
  demoAccounts,
  children,
}: {
  user: PublicUser;
  demoAccounts: DemoAccount[];
  children: React.ReactNode;
}) {
  const collapsed = React.useSyncExternalStore(
    subscribeSidebarState,
    getSidebarState,
    getServerSidebarState,
  );
  const [mobileOpen, setMobileOpen] = React.useState(false);

  function toggleCollapsed() {
    setSidebarCollapsed(!collapsed);
  }

  return (
    <TooltipProvider>
      <div className="flex min-h-svh bg-workspace">
        <aside
          className={cn(
            "sticky top-0 hidden h-svh shrink-0 border-r border-sidebar-border bg-sidebar transition-[width] duration-200 lg:block",
            collapsed ? "w-[68px]" : "w-[260px]",
          )}
        >
          <SidebarContent
            user={user}
            accounts={demoAccounts}
            collapsed={collapsed}
            onToggleCollapse={toggleCollapsed}
          />
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-background/85 px-4 backdrop-blur lg:hidden">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Open navigation">
                  <MenuIcon />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-[280px] p-0" showCloseButton={false}>
                <SheetHeader className="sr-only">
                  <SheetTitle>Navigation</SheetTitle>
                  <SheetDescription>Workspace navigation and account</SheetDescription>
                </SheetHeader>
                <SidebarContent
                  user={user}
                  accounts={demoAccounts}
                  collapsed={false}
                  onNavigate={() => setMobileOpen(false)}
                />
              </SheetContent>
            </Sheet>

            <Link href="/documents" className="flex items-center gap-2">
              <DraftlyMark className="size-7 rounded-lg" />
              <span className="text-base font-semibold tracking-tight">Draftly</span>
            </Link>
          </header>

          <main className="min-w-0 flex-1">{children}</main>
        </div>
      </div>
    </TooltipProvider>
  );
}
